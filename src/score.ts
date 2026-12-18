import type { Run } from './engine.ts';

// Loop inside the encoded audio. Extra music at either end keeps codec
// padding outside the splice, including on browsers decoding AAC.
function fieldTrack(file: string, frames: number) {
  return {file, gain: .28, loopStart: .25, loopEnd: .25 + frames / 48000};
}
export const fieldMusic = {
  battle: fieldTrack('music-battle', 10240008),
  battle2: fieldTrack('music-battle-2', 9216000),
  battle3: fieldTrack('music-battle-3', 9924913),
  battle4: fieldTrack('music-battle-4', 9452298)
};
// The two fanfares play once. Both codecs contain one extra second
// so the splice falls after the reverb overlap and before encoder padding.
function sceneLoop(file: string, introFrames: number, frames: number, gain: number) {
  return {file, gain, loopStart: .5 + introFrames / 48000, loopEnd: .5 + frames / 48000};
}
export const sceneMusic = {
  chapter: sceneLoop('music-chapter', 288000, 4896000, .31),
  final: sceneLoop('music-final-boss', 320000, 6080005, .31),
  interlude: sceneLoop('music-interlude', 0, 2592000, .32),
  defeat: {file: 'music-defeat', gain: .32},
  ending: {file: 'music-ending', gain: .34}
};

const regions = ['battle', 'battle2', 'battle3', 'battle4'] as const;

export function arenaMusic({wave, phase}: Pick<Run, 'wave' | 'phase'>, guardian = false) {
  if (phase === 'fallen') return 'defeat';
  if (phase === 'victory') return 'ending';
  if (guardian) {
    if (phase === 'clear') return 'interlude';
    return wave === 32 ? 'final' : 'chapter';
  }
  return regions[Math.floor((wave - 1) / 8)]!;
}
