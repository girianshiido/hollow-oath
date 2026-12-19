import { fieldMusic, sceneMusic } from './score.ts';

const SOUNDS = {
  steel: ['steel-1', 'steel-2', 'steel-3'],
  hurt: ['hurt'],
  ember: ['ember'],
  rime: ['rime'],
  storm: ['storm'],
  heal: ['heal'],
  block: ['block'],
  seal: ['seal'],
  reward: ['reward'],
  fallen: ['fallen']
} as const;
type Cue = keyof typeof SOUNDS;
const LEVELS: Record<Cue, number> = {
  steel: 0.65, hurt: 0.63, ember: 0.83, rime: 0.78, storm: 0.72,
  heal: 0.69, block: 0.45, seal: 0.61, reward: 0.69, fallen: 0.7
};
const MUSIC = {
  title: {file: 'music-title', gain: 0.34},
  ...fieldMusic,
  ...sceneMusic
} as const;
export type MusicScene = keyof typeof MUSIC;
let scene: MusicScene | 'silent' = 'title';
let pendingScene: MusicScene | undefined;
let requestedOffset = 0;
let advanceTrack: (()=>void)|undefined;

let failedScene: MusicScene | undefined;
let fieldBookmark: {scene: MusicScene; offset: number} | undefined;
let music: {scene: MusicScene; started: number; source: AudioBufferSourceNode; gain: GainNode} | undefined;

const KEY = 'hollow-oath.audio';
const embedded = (globalThis as typeof globalThis & {HOLLOW_AUDIO?: Record<string, string>}).HOLLOW_AUDIO;
const supportsOgg = Boolean(document.createElement('audio').canPlayType('audio/ogg; codecs="vorbis"'));
let context: AudioContext | undefined;
let master: GainNode | undefined;
let musicBus: GainNode | undefined;
let effectsBus: GainNode | undefined;
const buffers = new Map<string, Promise<AudioBuffer | undefined>>();
const voices = new Set<AudioBufferSourceNode>();
const lastPlayed = new Map<Cue, number>();
const clampVolume = (value: number, fallback = 60) => Number.isFinite(value) ? Math.round(Math.max(0, Math.min(100, value))) : fallback;
let settings = {muted: false, musicVolume: 60, effectsVolume: 60};
try {
  const stored = JSON.parse(localStorage.getItem(KEY) ?? 'null');
  if (typeof stored?.muted === 'boolean') settings.muted = stored.muted;
  const legacy = clampVolume(stored?.volume);
  settings.musicVolume = clampVolume(stored?.musicVolume, legacy);
  settings.effectsVolume = clampVolume(stored?.effectsVolume, legacy);
} catch { /* Keep defaults if storage is unavailable. */ }

export const audioSettings = () => settings;

export function configureAudio(muted: boolean, musicVolume: number, effectsVolume: number): void {
  settings = {muted, musicVolume: clampVolume(musicVolume, settings.musicVolume), effectsVolume: clampVolume(effectsVolume, settings.effectsVolume)};
  try { localStorage.setItem(KEY, JSON.stringify(settings)); }
  catch { /* Audio settings still apply to the current session. */ }
  if (muted || settings.effectsVolume === 0) stopSounds();
  if (context) {
    master?.gain.setTargetAtTime(muted ? 0 : 1, context.currentTime, .015);
    musicBus?.gain.setTargetAtTime(settings.musicVolume / 100, context.currentTime, .015);
    effectsBus?.gain.setTargetAtTime(settings.effectsVolume / 100, context.currentTime, .015);
    void refreshMusic();
  }
}

function load(name: string): Promise<AudioBuffer | undefined> {
  const existing = buffers.get(name);
  if (existing) return existing;
  async function decode(extension: 'ogg' | 'm4a'): Promise<AudioBuffer> {
    const filename = name + '.' + extension;
    const response = await fetch(embedded?.[filename] ?? new URL('audio/' + filename, document.baseURI));
    if (!response.ok) throw new Error('Audio unavailable');
    return context!.decodeAudioData(await response.arrayBuffer());
  }
  // Four uncompressed stereo tracks would occupy over 290 MiB on a phone.
  // Keep the current cue and one preloaded or recently used music buffer.
  if (name.startsWith('music-')) {
    const currentFile = scene === 'silent' ? undefined : MUSIC[scene].file;
    for (const key of buffers.keys()) {
      if (key.startsWith('music-') && key !== currentFile) buffers.delete(key);
    }
  }
  const ready = (supportsOgg ? decode('ogg').catch(() => decode('m4a')) : decode('m4a'))
    .catch(() => { buffers.delete(name); return undefined; });
  buffers.set(name, ready);
  return ready;
}

export const audioActive = () => context?.state === 'running' && !settings.muted && (settings.musicVolume > 0 || settings.effectsVolume > 0);

export async function unlockAudio(): Promise<void> {
  if (settings.muted || (!settings.musicVolume && !settings.effectsVolume) || document.hidden) return;
  const Audio = window.AudioContext ?? (window as Window & {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
  if (!Audio) return;
  try {
    if (!context) {
      context = new Audio();
      master = context.createGain();
      master.gain.value = 1;
      musicBus = context.createGain();
      musicBus.gain.value = settings.musicVolume / 100;
      musicBus.connect(master);
      effectsBus = context.createGain();
      effectsBus.gain.value = settings.effectsVolume / 100;
      effectsBus.connect(master);
      master.connect(context.destination);
      // Decode the theme while the browser waits for a gesture, so a first
      // tap can start it immediately even when autoplay was denied.
      if (scene === 'title') preloadMusic('title');
      for (const name of Object.values(SOUNDS).flat()) void load(name);
    }
    if (context.state !== 'running') await context.resume();
    void refreshMusic();
  } catch { /* The game remains playable when audio is unavailable. */ }
}

// In playlist mode let Web Audio end the source at the authored loop point.
// Disable the old callback on every explicit stop (pause, seek, navigation).
export function playlistMode(advance?:()=>void) {
  advanceTrack=advance;
  if(!music || !context)return;
  const {source,started}=music;
  if(advance && source.loop) {
    const {offset}=musicPosition();
    const end=source.loopEnd||source.buffer!.duration;
    source.loop=false;
    // A looping track may have wrapped many times before switching modes.
    music.started=context.currentTime-offset;
    source.stop(music.started+end);
  } else if(!advance && !source.loop){
    // A scheduled stop cannot be cancelled. Replace the source at its playhead.
    setMusic(music.scene,context.currentTime-started);
  }
}

// The player and campaign share the same decoder, loop points and volume.
export function musicPosition() {
  if(!music || !context)return {offset:requestedOffset,duration:0,failed:failedScene===scene};
  const {source,started}=music;
  const duration=source.loopEnd||source.buffer!.duration;
  const seconds=context.currentTime-started;
  const offset=seconds<duration?seconds:source.loopStart+(seconds-source.loopStart)%(duration-source.loopStart);
  return {offset,duration,failed:false};
}

export function setMusic(next: MusicScene | 'silent',offset?:number): void {
  if (scene === next && offset===undefined) return;
  failedScene=undefined;
  requestedOffset=offset??0;
  scene = next;
  if(offset!==undefined)fieldBookmark=undefined;
  if (next === 'title' || next === 'silent' || next === 'ending') fieldBookmark = undefined;
  if (music && context) {
    const at = context.currentTime;
    if (offset===undefined && music.scene in fieldMusic && (next === 'defeat' || next === 'interlude' || next === 'chapter' || next === 'final')) {
      const {loopStart, loopEnd} = music.source;
      const elapsed = at - music.started;
      if (loopEnd > loopStart) {
        fieldBookmark = {scene: music.scene, offset: elapsed < loopEnd ? elapsed :
          loopStart + (elapsed - loopStart) % (loopEnd - loopStart)};
      }
    }
    music.gain.gain.cancelScheduledValues(at);
    music.gain.gain.setTargetAtTime(0, at, 0.065);
    if (next === 'silent') music.gain.gain.setValueAtTime(0, at);
    const immediate=next==='silent'||offset!==undefined;
    music.source.stop(immediate ? at : at + 0.30);
    music = undefined;
  }
  void refreshMusic();
}

export function preloadMusic(next: MusicScene): void {
  if(context && settings.musicVolume>0 && !settings.muted)void load(MUSIC[next].file);
}
async function refreshMusic(): Promise<void> {
  const requested = scene;
  if (requested === 'silent' || !context || !musicBus || !settings.musicVolume || !audioActive() || document.hidden ||
      music?.scene === requested || pendingScene === requested) return;
  pendingScene = requested;
  const track = MUSIC[requested];
  const buffer = await load(track.file);
  if (pendingScene === requested) pendingScene = undefined;
  if(!buffer && requested===scene)failedScene=requested;
  if (!buffer || !context || !musicBus || !settings.musicVolume || !audioActive() || document.hidden ||
      requested !== scene || music?.scene === requested) return;
  const source = context.createBufferSource();
  const gain = context.createGain();
  const at = context.currentTime;
  source.buffer = buffer;
  source.loop = !advanceTrack;
  if ('loopStart' in track) {
    source.loopStart=track.loopStart;
    source.loopEnd=Math.min(buffer.duration,track.loopEnd);
  }
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(track.gain, at + 0.24);
  source.connect(gain);
  gain.connect(musicBus);
  source.onended = () => {
    source.disconnect();
    gain.disconnect();
    if(music?.source===source && advanceTrack){
      music=undefined;
      advanceTrack();
    }
  };
  const offset = fieldBookmark?.scene === requested ? fieldBookmark.offset :
    Math.min(requestedOffset,(source.loopEnd||buffer.duration)-.01);
  failedScene=undefined;
  requestedOffset=0;
  if (requested in fieldMusic) fieldBookmark = undefined;
  music = {scene: requested, started: at - offset, source, gain};
  source.start(at, offset);
  if(advanceTrack && source.loopEnd)source.stop(at+source.loopEnd-offset);
}

let revision = 0;
export function stopSounds(): void {
  revision++;
  for (const voice of voices) voice.stop();
  voices.clear();
  lastPlayed.clear();
}

export function backgroundAudio(): void {
  if (document.hidden) {
    stopSounds();
    void context?.suspend().catch(() => {});
  } else if (context) void unlockAudio();
}

export async function playSound(cue: Cue, preview = false): Promise<void> {
  if (!context || !effectsBus || settings.muted || !settings.effectsVolume || document.hidden) return;
  const now = performance.now();
  if (now - (lastPlayed.get(cue) ?? -Infinity) < (cue === 'block' ? 550 : 110)) return;
  lastPlayed.set(cue, now);
  const names = SOUNDS[cue];
  const version = revision;
  const buffer = await load(names[Math.floor(Math.random() * names.length)]!);
  if (!buffer || revision !== version || context.state !== 'running' ||
      settings.muted || !settings.effectsVolume || document.hidden || (!preview && performance.now() - now > 320)) return;
  if (voices.size >= 5) {
    const oldest = voices.values().next().value;
    if (oldest) { oldest.stop(); voices.delete(oldest); }
  }
  const voice = context.createBufferSource();
  const volume = context.createGain();
  voice.buffer = buffer;
  voice.playbackRate.value = 0.96 + Math.random() * 0.08;
  volume.gain.value = LEVELS[cue];
  voice.connect(volume);
  volume.connect(effectsBus!);
  voices.add(voice);
  voice.onended = () => { voices.delete(voice); voice.disconnect(); volume.disconnect(); };
  voice.start();
}
