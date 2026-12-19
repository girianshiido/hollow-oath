import {discoveries} from './discoveries.ts';
import {showCollection} from './collection.ts';
import {showJukebox} from './jukebox.ts';
import {Creature, CreatureSheets} from './creature-art.ts';
import {mountBestiary} from './bestiary-view.ts';
import { arenaMusic } from './score.ts';
import { Atmosphere } from './scenery.ts';
import { compareGear, weaponAdvice } from './camp.ts';
import { ACHIEVEMENTS, ACHIEVEMENT_GROUPS, emptyProfile, mergeProfile, profileFromRun } from './achievements.ts';
import { audioActive, audioSettings, backgroundAudio, configureAudio, playSound, setMusic, stopSounds, unlockAudio, preloadMusic } from './audio.ts';
import {chapterBoss,chapterInfo} from './chapters.ts';
import {canRetreat, retreatToCamp, RETREAT_SECONDS, RETREAT_RANK_GAP, chapterCounter,enemyPreparation,finishChapterIntro} from './engine.ts';
import { offlineStatus, renderUpdates, updateGame } from './updates.ts';
import './style.css';
import { CHAPTERS, journalArt, journalUnlocked, journalUnread, journalVoice } from './journal.ts';
import {BOON_TEXT, ROAD_WAVES, roadArrival, roadDetail, roadFee, roadScene, resolveRoad} from './journey.ts';
import { installGameGestures } from './gestures.ts';
import { installInstructions, renderInstall, requestInstall } from './install.ts';
import {
  CHARACTER_NAME_LIMIT, ELEMENT_NAMES, ENEMY_MOVES, aegisProtection, spellBoost, MAX_SPELL_RANK, encounter, gearBonus, gearId, gearName, GEAR_NAMES, GEAR_SLOTS,
  HEROES, HERO_IDS, normalizeCharacterName, SEALS, spellCost, SPELLS, SPELL_IDS, STAT_NAMES, WAVES, xpGoal,
  CORE_SPELL_IDS, SUPPORT_IDS, isSupport, enchantmentEffect, type SupportId,
  type Gear, type GearSlot, type HeroId, type SpellId, type Stats
} from './content.ts';
import { actionSpellCost, needsSupportChoice, chooseSupport, finishInterlude, activeSeal, enemyAffinity, enemyStage, nextEnemyMove, availableEssence, Battle, buyGear, buySpell, canShop, equipGear, knownRank, newRun, newRunId, preparedSpellCost, resumeWave, stats, workshopPrice, purchasePrice, weaponRank, wavePower, type BattleEvent, type Run } from './engine.ts';
import { Effects, showPlayerHeal, strikeColor } from './graphics.ts';
import { icon } from './icons.ts';
import {mountSpriteTest} from './sprite-test.ts';
import { achievementHistory, decode, deleteSlot, listSlots, readSlot, serialize, writeSlot, type Save } from './saves.ts';

const app = document.querySelector<HTMLDivElement>('#app')!;
const embeddedArt = (globalThis as typeof globalThis & {HOLLOW_ART?: Record<string, string>}).HOLLOW_ART;
const art = (name: string) => embeddedArt?.[name] ?? new URL('art/' + name + '.webp', document.baseURI).href;
const find = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const number = new Intl.NumberFormat('en-US', {maximumFractionDigits: 1});
const fmt = (x: number) => number.format(x);
const ratioText = (power: number) => power * 100 < .1 ? 'below 0.1%' : fmt(power * 100) + '%';
const powerText = (run: Run) => ratioText(wavePower(run));
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const savedDate = new Intl.DateTimeFormat('en', {dateStyle: 'medium', timeStyle: 'short'});
const escapeHtml = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
const symbol = (text: string) => '<span aria-hidden="true">' + text + '</span>';
let hero: HeroId = 'vanguard';
let slot = '';
let createSlot = false;
let leaveExtra:(()=>void)|undefined;
let screen = 'title';
let battle: Battle | undefined;
let unlocked = new Set<string>();
let history = {other: emptyProfile(), prior: emptyProfile()};
let recordsDirty = false;
let effects: Effects | undefined;
let creature: Creature | undefined;
let sheets: CreatureSheets | undefined;
let atmosphere: Atmosphere | undefined;
let dialogKind = '';
let gearTab = 'stats';
let shopTier = 1;
const AUTO_EQUIP_KEY = 'hollow-oath.auto-equip';
let autoEquip = false;
try { autoEquip = localStorage.getItem(AUTO_EQUIP_KEY) === 'true'; }
catch { /* Use the default if storage is unavailable. */ }
let dialogOpener: HTMLElement | null = null;
let toastTimer = 0;
const combatNotices: {text: string; seconds: number}[] = [];
let feedback = '';
let feedbackUntil = 0;
let longTimer = 0;
let suppressTap = false;
let actionPointer: {id: number; x: number; y: number} | undefined;
let saved = true;
let dirty = false;
let nextSave = 0;
let nextHud = 0;
let lastFrame = 0;
let displaySeal = '';
let displayPhase = '';
let rewardLine = '';
let paceHint = '';
let chapterKey='', chapterElapsed=0, chapterFrame=0, chapterReady=false;
let interludeAt = 0;
let supportPreview: SupportId | null = null;
const combatSpells = (run: Run): SpellId[] => [...CORE_SPELL_IDS, ...(run.support ? [run.support] : [])];
const spellIcon = (id: SpellId) => icon(id === 'aegis' ? 'shield' : id);
const current = (): Run => battle!.run;

function mount(name: string, body: string): void {
  leaveExtra?.();
  leaveExtra=undefined;
  stopSounds();
  const changingScreen = screen !== name;
  screen = name;
  if (name === 'prologue') setMusic('silent');
  else if (name === 'epilogue' || name === 'ending') setMusic('ending');
  else if (name === 'interlude' || name === 'attunement') setMusic('interlude');
  else if (name !== 'arena') setMusic('title');
  atmosphere?.dispose();
  atmosphere = undefined;
  effects?.dispose();
  effects = undefined;
  creature = undefined;
  sheets = undefined;
  dialogKind = '';
  app.innerHTML = body + '<dialog id="sheet" class="sheet" aria-labelledby="sheet-title"></dialog><div id="toast" class="toast" role="status"></div>';
  const dialog = find<HTMLDialogElement>('sheet');
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    dialogKind = '';
    lastFrame = 0;
    restoreSceneMusic();
    if (dialogOpener?.isConnected) dialogOpener.focus({preventScroll: true});
    dialogOpener = null;
  });
  dialog.addEventListener('cancel', event => {
    if (dialogKind === 'road-choice') { event.preventDefault(); return; }
    if (!['portrait', 'rename', 'journal-art', 'journal-entry', 'journal-list', 'road-memory', 'road-log'].includes(dialogKind)) return;
    event.preventDefault();
    close();
  });
  dialog.addEventListener('keydown', event => {
    if (event.key === 'Escape' && dialogKind === 'road-choice') {event.preventDefault(); event.stopPropagation(); return;}
    if (event.key !== 'Escape' || !(dialogKind.startsWith('journal-') || dialogKind.startsWith('road-'))) return;
    event.preventDefault();
    event.stopPropagation();
    close();
  });
  dialog.addEventListener('click', event => {
    if (event.target === dialog) {
      const rect = dialog.getBoundingClientRect();
      const {clientX: x, clientY: y} = event;
      if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) close();
    }
  });
  app.querySelector<HTMLElement>('main')?.focus({preventScroll: true});
  if (changingScreen) window.scrollTo(0, 0);
}

function title(): void {
  battle = undefined;
  storyRun = undefined;
  mount('title', `<main class="frame title-screen" tabindex="-1">
    <div class="title-plate" aria-hidden="true" style="--cover:url(&quot;${art('title')}&quot;)"></div>
    <div class="title-atmosphere" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></div>
    <div class="folio"><span>AN ILLUSTRATED DARK FANTASY</span><i></i><button class="title-sound" id="title-sound" data-action="title-sound">Enable sound</button></div>
    <div class="title-center">
      <p class="title-kicker">THE CHRONICLE OF THE HOLLOW</p>
      <h1>HOLLOW<span>OATH</span></h1>
      <div class="title-rule" aria-hidden="true">${icon('mark')}</div>
      <p class="title-note" id="title-note">Break the seals. Outlive the dark.</p>
      <div class="title-actions">
        <button class="primary" data-action="new">New Game ${icon('next')}</button>
        <button class="secondary" data-action="load">Load Game ${symbol('◇')}</button>
        <nav class="title-extras" aria-label="Collection">
          <button class="secondary" data-action="bestiary">${icon('book')} Bestiary</button>
          <button class="secondary" data-action="jukebox">${icon('music')} Jukebox</button>
        </nav>
        <button class="secondary" data-action="install"><span>Install game</span>${icon('install')}</button>
      </div>
    </div>
    <footer class="title-footer">
      <div class="title-bottom">
        <button class="text-action" data-action="help">How to play</button>
        <button class="text-action" data-action="achievements">Achievements</button>
        <button class="text-action" id="update-game" data-action="update" hidden><span>Check for updates</span></button>
      </div>
      <p id="update-status" class="update-status" role="status"></p>
    </footer>
  </main>`);
  renderUpdates();
  renderInstall();
  startTitleSound();
}

function openBestiary():void {
  const best=achievementHistory().other.best;
  const entries=discoveries(Math.max(best.furthest,best.waves*32));
  function browse(filter='all',focus=''){
    mount('collection','<main class="frame library" tabindex="-1"></main>');
    showCollection(app.querySelector('main')!,art,entries,filter,focus,(index,category)=>{
      const list=entries.filter(e=>category==='all'||e.boss===(category==='boss'));
      const original=document.title;
      screen='inspection';
      void mountBestiary(app,art,false,{list,index,exit:key=>{
        document.title=original;
        browse(category,key);
      }});
    });
  }
  browse();
}

function startTitleSound(): void {
  // resume() can remain pending until the next trusted input. Never gate
  // navigation on that promise, and retry within the gesture itself.
  void unlockAudio().then(renderTitleSound);
  renderTitleSound();
}

function renderTitleSound(): void {
  const button = document.querySelector('#title-sound');
  if (!button) return;
  const {muted, musicVolume} = audioSettings();
  const active = audioActive();
  button.textContent = active ? 'Mute all sound' : 'Enable sound';
  const hint = find('title-note');
  const needsTap = !active && !muted && musicVolume > 0;
  hint.toggleAttribute('data-tap', needsTap);
  hint.textContent = needsTap ? 'Tap anywhere for music' : 'Break the seals. Outlive the dark.';
}
async function toggleTitleSound(): Promise<void> {
  const {muted, musicVolume, effectsVolume} = audioSettings();
  if (audioActive()) configureAudio(true, musicVolume, effectsVolume);
  else {
    const silent = !musicVolume && !effectsVolume;
    if (muted || silent) configureAudio(false, silent ? 60 : musicVolume, silent ? 60 : effectsVolume);
    await unlockAudio();
  }
  renderTitleSound();
}

function heroScreen(): void {
  const h = HEROES[hero];
  mount('hero', `<main class="frame hero-screen" tabindex="-1" style="--hero:${h.color}">
    <header class="selection-head"><button class="round" data-action="title" aria-label="Back to title">${icon('back')}</button>
      <span>THE OATHBOUND</span></header>
    <div class="hero-display">
      <figure class="hero-portrait"><img src="${art(hero)}" alt="Portrait of the ${h.name}"><span>${icon('mark')} OATH / 0${HERO_IDS.indexOf(hero) + 1}</span></figure>
      <div class="hero-info">
        <div class="hero-name"><span class="kicker">${h.role}</span><h1>${h.name}</h1><p>${h.text}</p></div>
        <div class="hero-metrics">${heroMetric('Steel', h.base.atk, 30)}${heroMetric('Sorcery', h.base.mag, 32)}${heroMetric('Speed', h.base.spd, 1.6)}</div>
      </div>
    </div>
    <nav class="hero-roster" aria-label="Classes">${HERO_IDS.map(id => `<button data-action="hero" data-id="${id}" aria-pressed="${id === hero}" style="--tint:${HEROES[id].color}">
      <img src="${art(id)}" alt=""><span>${HEROES[id].name}</span></button>`).join('')}</nav>
    <button class="primary oath-button" data-action="start">Swear the Oath ${icon('next')}</button>
  </main>`);
}

function heroMetric(label: string, value: number, max: number): string {
  return `<div><span>${label}</span><span class="metric"><i style="width:${value / max * 100}%"></i></span></div>`;
}
function slotLabel(data: Save | null): string {
  if (!data) return '<strong>Unreadable save</strong>';
  const r = data.run;
  const where = r.phase === 'victory' ? 'Oath fulfilled' : 'Wave ' + r.wave + ' · Encounter ' + r.step;
  return `<strong>${escapeHtml(r.name)}</strong>
    <small>${HEROES[r.hero].name} · Lv. ${fmt(r.level)} · ${where}</small><small>${savedDate.format(data.updated)}</small>`;
}
function slotScreen(): void {
  const entries = listSlots();
  mount('slots', `<main class="frame record-screen" tabindex="-1">
    <header class="selection-head"><button class="round" data-action="title" aria-label="Back to title">${icon('back')}</button><span>HOLLOW OATH</span></header>
    <div class="record-body"><p class="kicker">THE ARCHIVE</p><h1>Load Game</h1>
    <p>${entries.length ? 'Your oaths are saved on this device.' : 'No saved games yet.'}</p>
    <div class="slot-list">${entries.map(({id, data}, index) => `<div class="file-entry">
      <button class="file-row" data-action="load-slot" data-id="${id}" ${data ? '' : 'disabled'}>
        ${data ? `<img class="file-portrait" src="${art(data.run.hero)}" alt="">` : icon('bag')}
        <span>${slotLabel(data)}</span>${icon('next')}</button>
      <button class="compact delete-file" data-action="delete-slot" data-id="${id}"
        aria-label="Delete save ${index + 1}${data ? ' for ' + HEROES[data.run.hero].name : ''}">Delete</button></div>`).join('')}</div>
    <button class="text-action" data-action="import">Import a backup</button>
    </div>
  </main>`);
}

function restoreSceneMusic(): void {
  if (screen === 'interlude' || screen === 'attunement') setMusic('interlude');
  else if (screen === 'epilogue' || screen === 'ending') setMusic('ending');
  else if (screen === 'prologue') setMusic('silent');
  else if (screen === 'arena' && battle) setMusic(arenaMusic(current(), battle.foe.chapter));
  else setMusic('title');
}

function openDialog(kind: string, heading: string, body: string, kicker = 'HOLLOW OATH'): void {
  const dialog = find<HTMLDialogElement>('sheet');
  const journalNavigation = kind.startsWith('journal-') || dialogKind.startsWith('journal-') || kind.startsWith('road-') || dialogKind.startsWith('road-');
  dialogKind = kind;
  if (kind.startsWith('journal-')) setMusic('interlude');
  else if (journalNavigation) restoreSceneMusic();
  dialog.classList.toggle('journal-expanded', kind === 'journal-art');
  dialog.innerHTML = `<div class="sheet-inner"><header><div><p class="kicker">${kicker}</p><h2 id="sheet-title">${heading}</h2></div>
    <button class="round" data-action="close" aria-label="Close">${icon('close')}</button></header>${body}</div>`;
  if (!dialog.open) {
    dialogOpener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    stopSounds();
    dialog.showModal();
    if (battle) save();
  }
  if (journalNavigation) {
    dialog.querySelector<HTMLButtonElement>('header button')?.focus({preventScroll: true});
    dialog.scrollTop = 0;
  }
}
function close(): void {
  if (dialogKind === 'road-choice') { toast('Choose a path, or continue without an offering.'); return; }
  if (dialogKind === 'road-memory') { roadLog(); return; }
  if (dialogKind === 'road-log') { options(); return; }
  if (dialogKind === 'journal-art') { journalEntry(journalIndex); return; }
  if (dialogKind === 'journal-entry') { journalView(); return; }
  if (dialogKind === 'journal-list' && journalFromOptions) { options(); return; }
  if (dialogKind === 'portrait' || dialogKind === 'rename') {
    const opener = dialogKind === 'portrait' ? 'view-portrait' : 'rename-character';
    gearView();
    find(opener).focus({preventScroll: true});
  } else {
    dialogKind = '';
    lastFrame = 0;
    find<HTMLDialogElement>('sheet').close();
  }
}

function help(): void {
  openDialog('help', 'The field guide', `<div class="guide">
    <p><strong>First-person view.</strong> You face the monster. Enemy spells fly towards you at the bottom of the screen. Mend restores your HP in the top panel.</p>
    <p><strong>Auto combat.</strong> Both sides strike independently. Twice the Speed means twice the attack rate. Steel tests Defense. Sorcery tests Magic Defense. Attack damage varies by ±12%. Each weapon rank below the wave halves offensive power; a weapon at the current wave rank restores full power. This affects both steel and damaging spells, while Mend and Aegis keep their normal effects.</p>
    <p><strong>Six actions.</strong> Tap the sword or one of five spells to select automatic attacks. Hold a spell to pause and read its level, cost and effects. On a keyboard, keys 1–6 select actions; Shift+Enter on a spell opens details. Low MP returns you to steel. The fifth spell slot stays empty through wave 4. After Chapter I, permanently choose Aegis, Haste, Arcane Surge or Battle Fury for this adventure. Support spells cast once and return to steel; their charges remain when you change actions. Upgrade your chosen power at the Workshop after a defeat.</p>
    <p><strong>The Chronicle.</strong> After each chapter guardian, an illustrated interlude pauses combat until you continue. Tap the chapter title and book at the top of the arena to reread unlocked entries. Reading never consumes buff charges or combat time.</p>
    <p><strong>Chapter guardians.</strong> Every fourth wave ends with a cinematic entrance, a dedicated score and three to five named phases. The entrance ends automatically or with Begin battle. Attack Speed stays unchanged. Special moves prepare for three seconds: the ↯ marker identifies the action that interrupts the preparation, even through a different seal. MP is still spent and normal damage still obeys the seal. The ! marker identifies the seal-breaking action. Save mana for changing phases, or use Aegis to soften a blow.</p>
    <p><strong>Affinities and seals.</strong> Enemies may resist an element, be immune to it or take extra damage from a weakness.  Read the prompt above a protected foe. A seal ignores mismatched attacks even if you outlevel the enemy. Bosses change seals and weaknesses as their HP falls, up to five phases. The matching action is marked with !. Dangerous enemy attacks have a visible preparation time; Aegis can soften them. Some bosses heal or drain life, with limited total recovery. Save your mana for the right strike.</p>
    <p><strong>Survive the wave.</strong> Each wave has 31 foes and a boss. HP carries between fights. Mend spends its full MP cost whenever any HP is missing. It returns to steel at full HP or insufficient MP and stays off until selected again. Mend and level gains can restore HP. Falling returns you to the first encounter of the current wave with full HP and MP, and you keep XP, gold and gear.</p>
    <p><strong>Long fights.</strong> If your weapon is at least ${RETREAT_RANK_GAP} ranks behind, you can retreat from Options after ${RETREAT_SECONDS} seconds against the same enemy. You keep your rewards and visit camp before restarting the wave. Retreat ends both streaks and forfeits a clean wave. It does not earn fall achievements.</p>
    <p><strong>Wave tactics.</strong> Seal positions and elements change between waves. Learn the order on a retry. From wave 5, one ordinary foe per wave is immune to an element. Look for its weakness. The creatures introduced every four waves share a fighting style across all their colors.</p>
    <p><strong>The armory.</strong> In the Shop, green gains and red losses compare the item with your equipped gear. Weapon power affects both steel and offensive spells. Every purchase stays in your collection. Use Equip or turn on Auto-equip purchases. Equip gear anytime in the left menu. The Shop and Workshop open only after a defeat, before you retry. Each wave opens a new gear rank. Some bosses drop relics. Marked foes and guardians award Arcane Essence on every victory, including repeated attempts. Spend it at the Workshop to learn spells or raise their level. Spells always cast at the highest level learned, up to level 10 without wave restrictions. Each successive upgrade costs more Essence and more MP per cast. The next wave begins with full HP and MP.</p>
    ${screen === 'arena' ? '<button class="secondary wide" data-action="options">Back to options</button>' : ''}
  </div>`);
}

let storyRun: Run | undefined;
let storyEnding = false;
let storyPage = 0;
function beginStory(run: Run, ending: boolean): void {
  storyRun = run;
  storyEnding = ending;
  storyPage = 0;
  lastFrame = 0;
  showStory();
}
function storyPages(run: Run, ending: boolean): {heading: string; text: string}[] {
  return ending ? [
    {heading: 'The last shadow falls.', text: `${run.name} has defeated the Hollow King. The crown reaches for another voice, but the guardians’ names and the complete promise have survived. Their watch is over.`},
    {heading: 'The kingdom breathes again.', text: 'Thirty-two links break above the throne. The guardians are released, and the eclipse opens to the dawn. Roads and windows fill with light; the kingdom can begin to heal.'},
    {heading: 'An oath fulfilled.', text: `${journalVoice(run.hero, CHAPTERS[7])} Wherever the story is told, they will remember the name ${run.name}.`}
  ] : [
    {heading: 'A kingdom beneath the eclipse.', text: 'Long ago, a king bound thirty-two guardians to his crown and led his people through a night of ruin. The people survived. The sun never returned. Now the guardians haunt the roads they once kept safe.'},
    {heading: 'One oath remains.', text: `${run.name} steps into the dark. Beyond the fallen sanctuaries, fragments of the first promise remain. Find the guardians’ names. Discover what binds them. Every return brings the dawn closer.`}
  ];
}
function showStory(): void {
  const pages = storyPages(storyRun!, storyEnding), page = pages[storyPage]!;
  const final = storyPage === pages.length - 1;
  mount(storyEnding ? 'epilogue' : 'prologue', `<main class="story-screen" tabindex="-1" aria-labelledby="story-heading">
    <div class="story-copy">
      <p class="kicker">${storyEnding ? 'THE OATH FULFILLED' : 'HOLLOW OATH'} · ${storyPage + 1} / ${pages.length}</p>
      <h1 id="story-heading">${escapeHtml(page.heading)}</h1>
      <p class="story-text">${escapeHtml(page.text)}</p>
      <button class="secondary wide" data-action="story-next">${final ? storyEnding ? 'See the dawn' : 'Enter the Hollow' : 'Continue'} ${icon('next')}</button>
    </div>
  </main>`);
}
function advanceStory(): void {
  if (!storyRun || (screen !== 'prologue' && screen !== 'epilogue')) return;
  if (++storyPage < storyPages(storyRun, storyEnding).length) { showStory(); return; }
  const run = storyRun;
  if (!storyEnding) { storyRun = undefined; startArena(run); return; }
  run.journalRead |= 128;
  save();
  mount('ending', `<main class="ending-screen" tabindex="-1" aria-labelledby="ending-title" style="--hero-glow:${HEROES[run.hero].color}">
    <img class="ending-art" src="${art('ending-' + run.hero)}" alt="${escapeHtml(run.name)}, the ${HEROES[run.hero].name}, overlooking the saved kingdom at dawn">
    <div class="ending-shade" aria-hidden="true"></div>
    <div class="title-atmosphere ending-atmosphere" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></div>
    <div class="ending-inscription"><p class="kicker">THE DAWN REMEMBERS</p><h1 id="ending-title">The End</h1><p>${escapeHtml(run.name)} · ${HEROES[run.hero].name}</p><button class="text-action" data-action="journal">Read the Chronicle</button></div>
    <button class="secondary" data-action="exit">Return to Title ${icon('next')}</button>
  </main>`);
}

function startArena(run: Run, isNew = false): void {
  chapterKey='';chapterElapsed=chapterFrame=0;chapterReady=false;interludeAt=0;
  createSlot = isNew;
  if(run.furthest===0)run.furthest=1;
  battle = new Battle(run, battleEvent);
  history = achievementHistory(run.runId);
  const profile = currentProfile();
  unlocked = new Set(ACHIEVEMENTS.filter(item => item.progress(profile) >= item.target).map(item => item.id));
  recordsDirty = false;
  dirty = false;
  nextSave = nextHud = lastFrame = 0;
  displaySeal = displayPhase = '';
  rewardLine = '';
  paceHint = '';
  feedback = '';
  if (screen !== 'interlude' && screen !== 'attunement') combatNotices.length = 0;
  mount('arena', `<main class="frame arena" tabindex="-1">
    <div id="world" class="world" aria-hidden="true"><canvas id="weather"></canvas></div>
    <header class="battle-head">
      <button class="round" data-action="gear" aria-label="Armory" title="Character and equipment">${icon('bag')}</button>
      <button class="wave-title" data-action="journal" aria-label="Open the Chronicle"><span class="kicker" id="wave-index"></span><strong id="wave-name"></strong><span class="chapter-book">${icon('book')} Chronicle</span></button>
      <button class="round" id="pause-button" data-action="options" aria-label="Options" title="Options">${icon('dots')}</button>
    </header>
    <section class="vitals" aria-label="Character status">
      <div class="identity"><span id="identity"></span><span class="coin">◆ <b id="gold"></b></span></div>
      <div class="meter-row"><span>HP</span><div class="meter hp"><i id="hp-fill"></i></div><b id="hp"></b></div>
      <div class="meter-row"><span>MP</span><div class="meter mp"><i id="mp-fill"></i></div><b id="mp"></b></div>
      <div class="road-boon" id="road-boon"></div>
      <div class="xp-rule" id="xp" role="progressbar" aria-label="Level experience"><i id="xp-fill"></i></div>
    </section>
    <section class="enemy-header" aria-label="Enemy">
      <span id="enemy-kind" class="kicker"></span><h1 id="enemy-name"></h1>
      <div class="enemy-meter meter" id="enemy-meter" role="progressbar" aria-label="Enemy HP"><i id="enemy-fill"></i></div>
      <div id="seal" class="seal" role="status"></div>
      <div id="chapter-phase" class="chapter-phase" hidden></div>
      <p id="affinity" class="affinity"></p>
    </section>
    <div class="battle-art" id="battle-art">
      <div class="sigil" aria-hidden="true">${icon('mark')}</div>
      <div class="ground" aria-hidden="true"></div>
      <div class="enemy-figure" id="figure"><canvas id="enemy" class="enemy-image" role="img" width="544" height="544"></canvas></div>
      <canvas id="fx" aria-hidden="true"></canvas><div id="numbers" aria-hidden="true"></div>
    </div>
    <footer class="battle-foot">
      <div class="tally"><span id="step"></span><div id="pips" aria-hidden="true"></div><span>32</span></div>
      <div id="enemy-intent" class="enemy-intent" role="status"></div>
      <div class="combat-line" id="combat-line" role="status">Auto combat active</div>
      <div class="combat-controls" role="group" aria-label="Automatic combat actions">
        <button class="combat-button" data-action="steel" id="steel" aria-label="Sword · Physical attack" aria-keyshortcuts="1" style="--spell:#eac180">${icon('steel')}<small id="weapon-power">ATK</small></button>
        ${combatSpells(run).map((id, i) => `<button class="combat-button spell-slot" data-action="ability" data-id="${id}" id="action-${id}" aria-describedby="actions-help" aria-keyshortcuts="${i + 2}" style="--spell:${SPELLS[id].color}">${spellIcon(id)}<small id="cost-${id}"></small>${isSupport(id) ? '<span id="charges" class="charges"></span>' : ''}<span class="action-lock" aria-hidden="true">${icon('lock')}</span></button>`).join('')}${!run.support ? '<button class="combat-button empty-power" id="action-support" data-action="sealed-power" aria-label="Fifth spell: unlocked after Chapter I" aria-keyshortcuts="6"><span class="sr-only">Unlocked after Chapter I</span></button>' : ''}
      </div>
      <span class="sr-only" id="actions-help">Tap to select automatic casting. Hold a spell, right-click it or press Shift+Enter on it for details and pause combat. Only the underlined action is selected. A ! breaks a seal. A ↯ interrupts an attack. The number on a support icon shows remaining charges. Keys 1 to 6 select actions.</span>
    </footer>
    <div id="outcome" hidden></div>
    <div id="chapter-curtain" class="chapter-curtain" hidden></div>
  </main>`);
  atmosphere = new Atmosphere(find<HTMLCanvasElement>('weather'));
  effects = new Effects(find<HTMLCanvasElement>('fx'), run.hero);
  bindActions();
  displayEncounter();
  updateHud();
  save();
  if (run.interlude !== null) showInterlude();
  else if (needsSupportChoice(run)) showSupportChoice();
}

function bindActions(): void {
  for (const button of app.querySelectorAll<HTMLButtonElement>('.spell-slot')) {
    const id = button.dataset.id as SpellId;
    button.addEventListener('contextmenu', event => { event.preventDefault(); spellInfo(id); });
    button.addEventListener('keydown', event => {
      if (event.shiftKey && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); spellInfo(id); }
    });
    button.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;
      clearTimeout(longTimer);
      suppressTap = false;
      actionPointer = {id: event.pointerId, x: event.clientX, y: event.clientY};
      button.setPointerCapture(event.pointerId);
      longTimer = window.setTimeout(() => { suppressTap = true; spellInfo(id); }, 440);
    });
    button.addEventListener('pointermove', event => {
      if (actionPointer?.id === event.pointerId && Math.hypot(event.clientX - actionPointer.x, event.clientY - actionPointer.y) > 12) {
        suppressTap = true; clearTimeout(longTimer);
      }
    });
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(name, () => { clearTimeout(longTimer); actionPointer = undefined; });
  }
}
function displayEncounter(): void {
  const r = current(), foe = battle!.foe;
  document.querySelector('.arena')?.classList.toggle('chapter-arena',Boolean(foe.chapter));
  if (r.phase === 'fight') setMusic(arenaMusic(r, foe.chapter));
  if(chapterBoss(r.wave) && r.step>=30 && r.step<32)preloadMusic(r.wave===32?'final':'chapter');
  atmosphere?.enter(r.wave, art);
  find('wave-index').textContent = 'WAVE ' + String(r.wave).padStart(2, '0') + ' / 32';
  find('wave-name').textContent = WAVES[r.wave - 1]![0];
  find('step').textContent = String(r.step).padStart(2, '0');
  find('pips').innerHTML = Array.from({length: 32}, (_, i) => `<i class="${i + 1 < r.step ? 'done' : i + 1 === r.step ? 'now' : ''}"></i>`).join('');
  find('enemy-name').textContent = foe.name;
  const trait = enemyAffinity(r, foe);
  find('affinity').textContent = trait
    ? (trait.immune ? 'Immune to ' : 'Resists ') + ELEMENT_NAMES[trait.resists] + ' · Weak to ' + ELEMENT_NAMES[trait.weak]
    : '';
  find('enemy-kind').textContent = foe.boss ? 'WAVE GUARDIAN' : (availableEssence(r, foe) ? 'ESSENCE-BEARER' : foe.seals.length ? 'SEALED FOE' : foe.arcane ? 'ARCANE FOE' : 'ENCOUNTER');
  if (foe.pattern) find('enemy-kind').textContent = (foe.seals.length ? 'SEALED · ' : '') + foe.pattern.toUpperCase();
  find('enemy-kind').classList.toggle('boss', foe.boss);
  const next = r.step<32 ? encounter(r.wave,r.step+1) : r.wave<32 ? encounter(r.wave+1,1) : undefined;
  creature = new Creature(find<HTMLCanvasElement>('enemy'), sheets ??= new CreatureSheets(art), battle!, next?.art);
  find('figure').className = 'enemy-figure entering';
  if (r.step === 1 && r.wave > 1 && wavePower(r) < 1) {
    combatNotices.push({text: 'Rank ' + r.wave + ' weapon restores full power', seconds: 2.7});
  }
  displaySeal = '';
  find('seal').replaceChildren();
  find('numbers').replaceChildren();
}
function chapterEntrance(now:number): void {
  const r=current(),key=r.runId+':'+r.wave,node=find('chapter-curtain');
  if(chapterKey!==key || node.hidden) {
    chapterKey=key;chapterElapsed=chapterFrame=0;chapterReady=false;
    const chapter=chapterInfo(r.wave);
    node.innerHTML=`<div class="chapter-halo" aria-hidden="true"></div><canvas class="chapter-portrait" role="img" aria-label="${battle!.foe.name}" width="544" height="544"></canvas><div class="chapter-inscription"><p class="kicker">CHAPTER ${r.wave/4} / 8 · ${chapter.title}</p><h2>${battle!.foe.name}</h2><p>${chapter.line}</p><button class="text-action" data-action="chapter-begin">Begin battle ${icon('next')}</button></div>`;
    node.hidden=false;
    const portrait=node.querySelector('canvas')!;
    void creature!.portrait(portrait).then(()=>{if(portrait.isConnected && chapterKey===key)chapterReady=true;});
  }
  if(!chapterReady){chapterFrame=0;return;}
  if(chapterFrame)chapterElapsed+=Math.min(.25,(now-chapterFrame)/1000);
  chapterFrame=now;
  if(chapterElapsed>=2.8)chapterBegin();
}
function chapterBegin(): void {
  if(!battle || !current().chapterIntro)return;
  finishChapterIntro(current());find('chapter-curtain').hidden=true;
  chapterFrame=chapterElapsed=lastFrame=0;
  save();
}

function meter(id: string, value: number, max: number): void {
  find(id + '-fill').style.width = Math.max(0, Math.min(100, value / max * 100)) + '%';
}
function updateHud(): void {
  if (screen !== 'arena' || !battle) return;
  const r = battle.run, s = battle.player, foe = battle.foe;
  find('identity').textContent = r.name + ' · LV ' + fmt(r.level);
  find('hp').textContent = fmt(Math.ceil(r.hp)) + ' / ' + fmt(s.hp);
  find('mp').textContent = fmt(Math.floor(r.mp + 1e-8)) + ' / ' + fmt(s.mp);
  find('gold').textContent = fmt(r.gold);
  meter('hp', r.hp, s.hp);
  meter('mp', r.mp, s.mp);
  meter('xp', r.xp, xpGoal(r.level));
  meter('enemy', r.foeHp, foe.hp);
  find('xp').setAttribute('aria-valuenow', String(r.xp));
  find('xp').setAttribute('aria-valuemax', String(xpGoal(r.level)));
  find('enemy-meter').setAttribute('aria-valuenow', String(r.foeHp));
  find('enemy-meter').setAttribute('aria-valuemax', String(foe.hp));
  find('steel').setAttribute('aria-pressed', String(r.mode === 'steel'));
  for (const id of combatSpells(r)) {
    const rank = knownRank(r, id), button = find('action-' + id);
    button.setAttribute('aria-pressed', String(r.mode === 'magic' && r.spell === id));
    button.dataset.locked = String(!rank);
    button.classList.toggle('locked', !rank);
    button.classList.toggle('low-mana', Boolean(rank && r.mp + 1e-8 < actionSpellCost(r, id)));
    button.setAttribute('aria-label', spellLabel(r, id) + (rank ? ' · ' + actionSpellCost(r, id) + ' MP' : ' · Locked, hold for details'));
    find('cost-' + id).textContent = rank ? actionSpellCost(r, id) + ' MP' : r.level < SPELLS[id].level ? 'LV ' + SPELLS[id].level : 'Learn';
  }
  if (r.support) {
    const charges = r.empower?.left ?? r.ward;
    find('charges').textContent = charges ? String(charges) : '';
    if (charges) find('action-' + r.support).setAttribute('aria-label', spellLabel(r, r.support) + ' · ' + charges + ' charges remaining');
  }
  const boon = r.journey.boon;
  find('road-boon').textContent = boon ? BOON_TEXT[boon.kind] + ' · ' + boon.left + ' victories left' : '';
  const intent = find('enemy-intent'), next = r.intent ?? nextEnemyMove(r, foe);
  const live = r.phase === 'fight' && r.foeHp > 0;
  const counter=chapterCounter(r,foe);
  const move = ENEMY_MOVES[next];
  const warning = counter ? move.name + ' · ↯ ' + (counter === 'steel' ? 'Steel' : SPELLS[counter].name) + ' interrupts' : move.warning;
  const intentText = !live ? '' : r.intent ? warning : 'Next · ' + move.name;
  if (intent.textContent !== intentText) intent.textContent = intentText;
  intent.classList.toggle('casting', live && Boolean(r.intent));
  intent.style.setProperty('--intent', ENEMY_MOVES[next].color);
  find('figure').classList.toggle('preparing', Boolean(r.intent));
  find('figure').style.setProperty('--intent', ENEMY_MOVES[next].color);
  intent.style.setProperty('--cast', String(r.intent ? Math.min(1, r.castWait / enemyPreparation(foe,r.intent)) : 0));
  const trait = enemyAffinity(r, foe);
  find('affinity').textContent = trait ? (trait.immune ? 'Immune to ' : 'Resists ') + ELEMENT_NAMES[trait.resists] + ' · Weak to ' + ELEMENT_NAMES[trait.weak] : '';
  if (foe.boss) find('enemy-kind').textContent = (foe.chapter?'CHAPTER '+r.wave/4:'WAVE GUARDIAN')+' · PHASE ' + (enemyStage(r, foe) + 1) + '/' + foe.seals.length;
  const phaseNode=find('chapter-phase');phaseNode.hidden=!foe.chapter;
  if(foe.chapter) {
    const stage=enemyStage(r,foe),phase=chapterInfo(r.wave).phases[stage]!;
    if(phaseNode.dataset.phase!==r.wave+':'+stage){
      find('world').style.setProperty('--intensity', String(.18 + .55 * stage / (foe.seals.length - 1)));
      phaseNode.innerHTML=`<span>${phase}</span><div class="chapter-marks" aria-label="Phase ${stage+1} of ${foe.seals.length}">${foe.seals.map((_,i)=>`<i class="${i<stage?'done':i===stage?'now':''}"></i>`).join('')}</div>`;
      phaseNode.dataset.phase=r.wave+':'+stage;
    }
  }
  for(const button of app.querySelectorAll<HTMLElement>('.combat-button'))button.classList.toggle('counter',Boolean(counter && (button.id==='steel'?counter==='steel':button.dataset.id===counter)));
  const seal = r.phase === 'fight' ? activeSeal(r, foe) : undefined;
  for (const button of app.querySelectorAll<HTMLElement>('.combat-button')) button.classList.toggle('recommended', Boolean(seal && (button.id === 'steel' ? seal === 'steel' : button.dataset.id === seal)));
  const sealKey = seal ? seal + ':' + r.broken : '';
  if (sealKey !== displaySeal) {
    const el = find('seal');
    el.innerHTML = seal ? `${icon('shield')} <b>${SEALS[seal].name}</b><span>${SEALS[seal].hint}</span>` : '';
    if (seal) el.style.setProperty('--seal', SEALS[seal].color);
    displaySeal = sealKey;
  }
  if (displayPhase !== r.phase) {
    displayPhase = r.phase;
    outcome();
  }
  const power = wavePower(r);
  const retreat = canRetreat(r);
  find('pause-button').classList.toggle('retreat-ready', retreat);
  find('pause-button').setAttribute('aria-label', retreat ? 'Options · Retreat available' : 'Options');
  find('weapon-power').textContent = power < .001 ? '<0.1%' : power < 1 ? powerText(r) : 'ATK';
  find('steel').setAttribute('aria-label', 'Sword · Weapon rank ' + weaponRank(r) + ' · ' + powerText(r) + ' offensive power');
  find('steel').classList.toggle('underpowered', power < 1);
  const line = find('combat-line');
  const alert = performance.now() < feedbackUntil ? feedback : '';
  const notice = !alert && !paceHint && !rewardLine && !r.intent && !seal && live ? combatNotices[0] : undefined;
  const status = retreat ? 'Retreat available in Options' : power < 1 ? 'Weapon rank ' + weaponRank(r) + '/' + r.wave + ' · ' + powerText(r) + ' power' :
    (r.mode === 'steel' ? 'Auto combat · Steel ready' : 'Auto combat · ' + preparedSpellCost(r) + ' MP per cast');
  const text = alert || paceHint || rewardLine || notice?.text || status;
  if (line.textContent !== text) line.textContent = text;
  line.classList.toggle('highlight', Boolean(alert || notice || retreat));
  line.classList.toggle('notice', Boolean(notice));
}
function outcome(): void {
  const r = current(), el = find('outcome');
  if (r.phase === 'victory') {
    // The animation clock finishes the last defeat before the epilogue.
    return;
  }
  setMusic(arenaMusic(r, battle!.foe.chapter));
  el.hidden = r.phase === 'fight' || r.phase === 'clear';
  el.className = 'outcome';
  if (el.hidden) { el.innerHTML = ''; return; }
  renderCamp();
  el.querySelector<HTMLElement>('[data-action="resume-wave"]')?.focus({preventScroll: true});
}

function campAdvice(r: Run): string {
  const advice = weaponAdvice(r);
  if (!advice) {
    const foe = battle!.foe;
    const seal = activeSeal(r, foe);
    const counter = r.finalBlow && chapterCounter({...r, intent:r.finalBlow.move}, foe);
    const magic = r.finalBlow && !['steel','heavy'].includes(r.finalBlow.move);
    const tip = counter ? 'Interrupt ' + ENEMY_MOVES[r.finalBlow!.move].name + ' with ' + (counter === 'steel' ? 'steel' : SPELLS[counter].name) + '.' :
      seal ? SEALS[seal].hint + ' to break the seal.' :
      !r.finalBlow ? 'Review your gear before retrying.' :
      magic ? 'Raise Magic defense against this spell.' : 'Raise Defense against physical hits.';
    return `<strong>Weapon rank ${weaponRank(r)} · Full power</strong><span>${tip}</span>`;
  }
  const {gear, cost, owned} = advice;
  const improvement = gear.tier > weaponRank(r)
    ? `Power ${powerText(r)} → ${ratioText(compareGear(r, gear).power)}`
    : 'Higher attack and magic attack';
  const action = owned ? `<button class="compact" data-action="equip-owned" data-id="${gearId(gear)}">Equip</button>` :
    `<span class="camp-cost">${cost > r.gold ? fmt(cost - r.gold) + ' gold short' : '◆ ' + fmt(cost)}</span>`;
  return `<div><strong>${gearName(gear, r.hero)} · R${gear.tier}</strong>
    <span>${owned ? 'Owned' : 'Shop'} · ${improvement}</span></div>${action}`;
}

function renderCamp(): void {
  const r = current();
  if (!canShop(r)) return;
  const foe = battle!.foe, hit = r.finalBlow;
  const cause = r.retreated ? 'You withdrew from battle.' : hit ?
    `<b>${ENEMY_MOVES[hit.move].name}</b> · −${fmt(hit.damage)} HP` : 'You fell in battle.';
  find('outcome').innerHTML = `<div class="outcome-card" role="region" aria-label="Recovery camp">
    <p class="kicker">WAVE ${r.wave} · ENCOUNTER ${r.step} / 32</p>
    <h2>${r.retreated ? 'Back at Camp' : 'Oath Unbroken'}</h2>
    <div class="camp-foe"><canvas id="camp-portrait" width="160" height="160" aria-hidden="true" style="filter:hue-rotate(${foe.hue}deg)"></canvas>
      <div><strong>${foe.name}</strong><span>${cause}</span></div></div>
    <p class="camp-kept">XP, gold, Essence and gear kept</p>
    <div class="camp-advice">${campAdvice(r)}</div>
    <div class="camp-links">
      <button class="secondary" data-action="visit-shop"><strong>${icon('bag')} Shop</strong><span>◆ ${fmt(r.gold)} gold</span></button>
      <button class="secondary" data-action="visit-workshop"><strong>${icon('book')} Workshop</strong><span>◆ ${fmt(r.essence)} Essence</span></button>
    </div>
    <button class="primary" data-action="resume-wave">Retry Wave ${r.wave} ${icon('next')}</button>
    <div class="camp-exit"><button class="text-action" data-action="achievements">Achievements</button>
    <button class="text-action" data-action="exit">Return to Title</button></div>
  </div>`;
  void creature?.portrait(find<HTMLCanvasElement>('camp-portrait'));
}

function reportAction(message: string): void {
  feedback = message;
  feedbackUntil = performance.now() + 2100;
}

function pop(text: string, color: string, position = ''): void {
  // One legible result per lane, even when two effects resolve on the same tick.
  const lane = position || 'outgoing';
  const previous = find('numbers').querySelector<HTMLElement>('.' + lane);
  if (previous?.dataset.combined && (text === 'GUARDED' || text === 'SEAL BROKEN')) {
    delete previous.dataset.combined;
    return;
  }
  previous?.remove();
  const node = document.createElement('span');
  node.className = 'float ' + lane;
  if (text.startsWith('INTERRUPTED ·')) node.dataset.combined = 'true';
  node.textContent = text;
  node.style.color = color;
  find('numbers').append(node);
  window.setTimeout(() => node.remove(), 800);
}
function battleEvent(event: BattleEvent): void {
  dirty = recordsDirty = true;
  creature?.clock.react(event);
  switch (event.type) {
    case 'hit':
      if (!reduced.matches) effects?.add(event.strike);
      if (event.affinity === 'immune') {
        void playSound('block');
        pop('IMMUNE', '#d2c9bb', 'seal-float');
        break;
      }
      void playSound(event.strike);
      pop('−' + fmt(event.damage) + (event.affinity === 'weak' ? '!' : ''), strikeColor(event.strike));
      if (event.affinity === 'resisted') pop('RESISTED', '#d2c9bb', 'seal-float');
      break;
    case 'intent':
      break;
    case 'interrupt': {
      void playSound('seal');
      const seal = activeSeal(current(), battle!.foe);
      const result = !seal ? '' : seal === event.strike ? ' · SEAL BROKEN' : ' · SEAL INTACT';
      pop('INTERRUPTED' + result, SEALS[event.strike].color, 'seal-float');
      break;
    }
    case 'chapter-phase': {
      // Phase number and name are already visible in the enemy header.
      const stage=find('battle-art');
      stage.classList.remove('chapter-shift');
      if(!reduced.matches){void stage.offsetWidth;stage.classList.add('chapter-shift');}
      break;
    }
    case 'enemy-heal':
      void playSound('heal');
      if (!reduced.matches) effects?.add(event.drain ? 'drain' : 'enemy-heal');
      pop('Foe +' + fmt(event.amount) + ' HP', '#9effc1', 'enemy-heal-number');
      break;
    case 'hurt':
      void playSound(event.move === 'steel' || event.move === 'heavy' ? 'hurt' : event.move === 'drain' ? 'hurt' : event.move === 'mend' ? 'heal' : event.move);
      if (!reduced.matches && event.arcane) effects?.add('enemy-' + (event.move === 'drain' ? 'drain' : event.move) as 'enemy-ember' | 'enemy-rime' | 'enemy-storm' | 'enemy-drain');
      const effectsTaken = [event.move === 'rime' ? 'SLOWED' : '', event.blocked ? 'AEGIS −' + fmt(event.blocked) : ''].filter(Boolean);
      if (effectsTaken.length) pop(effectsTaken.join(' · '), '#9fe6c0', 'seal-float');
      if (!reduced.matches && !event.arcane) effects?.add('hurt');
      pop('−' + fmt(event.damage) + ' HP', event.arcane ? '#e6adff' : '#ff9584', 'player-damage');
      break;
    case 'seal':
      void playSound('seal');
      if (!reduced.matches) effects?.add('seal');
      pop('SEAL BROKEN', '#ffe2a8', 'seal-float');
      paceHint = '';
      break;
    case 'block': {
      if (!reduced.matches) {
        effects?.add(event.attempt);
        effects?.add('guard');
      }
      void playSound('block');
      const seal = event.strike;
      paceHint = seal !== 'steel' && SPELLS[seal].level > current().level ?
        'Unlock ' + SPELLS[seal].name + ' at Lv. ' + SPELLS[seal].level : SEALS[seal].hint + ' to break the seal';
      pop('GUARDED', SEALS[seal].color, 'seal-float');
      break;
    }
    case 'heal':
      void playSound('heal');
      showPlayerHeal(find('hp-fill'), fmt(event.amount));
      break;
    case 'ward':
      void playSound('heal');
      if (!reduced.matches) effects?.add('ward');
      pop('AEGIS · ' + fmt(event.amount) + ' HITS', '#a4ffc0', 'incoming');
      break;
    case 'empower':
      void playSound('heal');
      if (!reduced.matches && event.spell !== 'aegis') effects?.add(event.spell);
      pop(SPELLS[event.spell].name.toUpperCase() + ' · ' + event.amount, SPELLS[event.spell].color, 'incoming');
      break;
    case 'empty':
      reportAction('Low MP · Switched to steel');
      break;
    case 'level':
      void playSound('reward');
      combatNotices.push({text: 'Level ' + fmt(event.level) + (event.spells.length ? ' · Learned ' + event.spells.map(id => SPELLS[id].name).join(', ') : ' · Stats increased'), seconds: 2.7});
      break;
    case 'kill':
      if (current().interlude !== null) app.querySelector('.arena')?.classList.add('chapter-concluding');
      if (current().phase === 'victory') history = achievementHistory(current().runId);
      paceHint = '';
      if (event.essence || event.loot || battle?.foe.boss) void playSound('reward');
      if (event.loot) combatNotices.push({text: 'Relic found · ' + gearName(event.loot, current().hero), seconds: 3.3});
      rewardLine = '+' + fmt(event.xp) + ' XP · +' + fmt(event.gold) + ' gold' + (event.loot ? ' · Relic: ' + gearName(event.loot, current().hero) : '') + (event.essence ? ' · +' + event.essence + ' Essence' : '');
      if (current().phase === 'clear') rewardLine = 'Guardian slain · ' + rewardLine;
      save();
      break;
    case 'enter':
      rewardLine = '';
      paceHint = '';
      displayEncounter();
      save();
      break;
    case 'armed':
      if (!reduced.matches) effects?.add('guard');
      break;
    case 'fallen':
      void playSound('fallen');
      save();
      break;
  }
}
function spellLabel(run: Run, id: SpellId): string {
  const rank = knownRank(run, id);
  return SPELLS[id].name + (rank ? ' Lvl ' + rank : '');
}
function supportSummary(id: SupportId, rank: number, remaining?: number): string {
  if (id === 'aegis') {
    const effect = aegisProtection(rank);
    return '−' + Math.round(effect.reduction * 100) + '% damage / ' + (remaining ?? effect.charges) + ' incoming hits';
  }
  const effect = enchantmentEffect(id, rank);
  return '+' + Math.round((effect.multiplier - 1) * 100) + '% ' + (id === 'haste' ? 'Speed / ' : id === 'surge' ? 'spell power / ' : 'steel power / ') + (remaining ?? effect.charges) + (id === 'haste' ? ' actions' : id === 'surge' ? ' offensive spells · +' + effect.surcharge + ' MP each' : ' steel strikes');
}
function sealedPower(): void {
  openDialog('sealed-power', 'An oath still sleeping', `<p class="sheet-foot">Your fifth spell awakens after Chapter I, once the guardian of wave 4 has fallen. Choose one of four powers. That choice is permanent for this adventure.</p><button class="secondary wide" data-action="close">Return to combat ${icon('next')}</button>`);
}
function showInterlude(): void {
  const run = current(), chapter = CHAPTERS.find(c => c.wave === run.interlude);
  if (!chapter || chapter.wave === 32) return;
  lastFrame = 0;
  mount('interlude', `<main class="chapter-interlude" aria-labelledby="interlude-title" tabindex="-1">
    <div class="interlude-illustration"><img src="${art(journalArt(run, chapter))}" alt="${chapter.title}"><div class="interlude-vignette"></div><span class="kicker">CHAPTER ${chapter.wave / 4} · GUARDIAN VANQUISHED</span></div>
    <article class="interlude-copy"><p class="kicker">THE CHRONICLE</p><h1 id="interlude-title">${chapter.title}</h1>${chapter.text.map(text => '<p>' + escapeHtml(text.replaceAll('{name}', run.name)) + '</p>').join('')}<aside><span class="kicker">${escapeHtml(run.name)} · ${HEROES[run.hero].name}</span><p>${escapeHtml(journalVoice(run.hero, chapter))}</p></aside></article>
    <footer class="interlude-footer"><p class="kicker">NEXT · CHAPTER ${chapter.wave / 4 + 1} · ${WAVES[chapter.wave]![0]}</p><button class="primary wide" data-action="interlude-next">Continue the journey ${icon('next')}</button><button class="text-action" data-action="exit">Save &amp; return to title</button></footer>
  </main>`);
  save();
}
function showSupportChoice(preview: SupportId | null = null): void {
  if (!needsSupportChoice(current()) || current().interlude !== null) return;
  const run = current(), rank = run.spellRanks.aegis ?? 1;
  supportPreview = preview;
  mount('attunement', `<main class="attunement-screen" aria-labelledby="attunement-title" tabindex="-1">
    <header class="attunement-heading"><p class="kicker">CHAPTER II · THE FIFTH SPELL</p><h1 id="attunement-title">Choose your awakening</h1><p>Four paths answer your oath. Bind one power to ${escapeHtml(run.name)}.</p></header>
    <div class="power-choices" role="group" aria-label="Permanent spell choices">${SUPPORT_IDS.map(id => `<button class="power-choice" data-action="support-preview" data-id="${id}" aria-pressed="${preview === id}" style="--spell:${SPELLS[id].color}"><span class="power-icon">${spellIcon(id)}</span><span><strong>${SPELLS[id].name}</strong><small>${supportSummary(id, rank)}</small><small>Lvl ${rank} · ${spellCost(id, rank)} MP to activate</small></span></button>`).join('')}</div>
    <section class="power-preview" aria-live="polite">${preview ? `<p class="kicker">${SPELLS[preview].name} · PREVIEW</p><p>${SPELLS[preview].text}</p><p>At level 10: ${supportSummary(preview, 10)}. Activation: ${spellCost(preview, 10)} MP.</p><p>Uses one action, then selects steel. Cannot stack or refresh active charges. Charges last across ordinary encounters and reset at a new wave or retry.</p>` : '<p>Select a power to preview its effects. Every class can choose any path.</p>'}${rank > 1 ? `<p class="inherited-rank">Your previous Aegis upgrades carry over: the chosen power starts at level ${rank}.</p>` : ''}</section>
    <footer class="power-footer"><p class="permanent-choice">This choice is permanent for this adventure.<br>You can choose a different power in a new game.</p><button class="primary wide" data-action="support-confirm" ${preview ? '' : 'disabled'}>${preview ? 'Bind ' + SPELLS[preview].name : 'Choose a power above'} ${icon('next')}</button>${preview ? '<button class="text-action" data-action="compare-powers">Compare all four powers</button>' : ''}<button class="text-action" data-action="exit">Decide later · Save &amp; return to title</button></footer>
  </main>`);
  if (preview) {
    const panel = app.querySelector<HTMLElement>('.power-preview')!;
    panel.tabIndex = -1;
    panel.focus({preventScroll: true});
    panel.scrollIntoView({block: 'start'});
  }
  save();
}
function spellInfo(id: SpellId): void {
  if (!battle || screen !== 'arena') return;
  const r = current(), spell = SPELLS[id], rank = knownRank(r, id), shown = Math.max(1, rank);
  const remaining = r.empower?.left ?? r.ward;
  const detail = isSupport(id) ? (remaining ? 'Active · ' + supportSummary(id, shown, remaining) : supportSummary(id, shown)) + '. Cast once, then return to steel. Charges survive action changes and ordinary encounters. Cannot stack or refresh active charges.' :
    id === 'mend' ? `Healing ×${spellBoost(shown).toFixed(2)}. Casts at full MP cost whenever any HP is missing, even for a small wound. Automatically selects steel after reaching full HP or when MP are insufficient. It stays off until you select it again.` :
    `Power ×${spellBoost(shown).toFixed(2)} of the base spell.${id === 'rime' ? ' Delays enemy attacks; a prepared spell can be delayed by at most 0.6 seconds in total.' : ''}`;
  const unlock = rank ? '' : r.level < spell.level ? `Reach character level ${spell.level}.${spell.price ? ' Then learn it at the Workshop after a defeat.' : ' Learned automatically.'}` : 'Learn this spell at the Workshop after a defeat for ' + spell.price + ' Arcane Essence.';
  openDialog('spell-info', spellLabel(r, id), `<div class="spell-detail" style="--spell:${spell.color}"><div class="spell-symbol">${icon(id === 'aegis' ? 'shield' : id)}</div><p>${spell.text}</p><p>${detail}</p><p><strong>${rank ? 'Current level: ' + rank + ' / 10' : 'Not learned · Level 1 preview'} · ${rank ? actionSpellCost(r, id) : spellCost(id, shown)} MP</strong></p>${unlock ? '<p>' + unlock + '</p>' : ''}<p class="sheet-foot">Combat is paused. Closing this page keeps your selected action.</p><button class="secondary wide" data-action="close">Return to combat ${icon('next')}</button></div>`, 'SPELL DETAILS');
}
function selectSpell(id: SpellId): void {
  if (!battle || current().phase !== 'fight') return;
  if (!knownRank(current(), id)) { spellInfo(id); return; }
  if (isSupport(id) && (current().ward > 0 || current().empower)) { spellInfo(id); return; }
  current().spell = id;
  mode('magic');
}
function mode(value: 'steel' | 'magic'): void {
  if (!battle || current().phase !== 'fight') return;
  const r = current();
  if (value === 'magic' && r.spell === 'mend' && r.hp >= battle.player.hp) {
    reportAction('HP already full · Steel selected');
    r.mode = 'steel';
  } else if (value === 'magic' && r.mp + 1e-8 < preparedSpellCost(r)) {
    reportAction('Need ' + preparedSpellCost(r) + ' MP for ' + spellLabel(r, r.spell));
    r.mode = 'steel';
  } else {
    feedback = '';
    r.mode = value;
    paceHint = '';
  }
  save();
  updateHud();
}
function toast(message: string): void {
  const el = find('toast');
  el.textContent = message;
  el.classList.add('shown');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.classList.remove('shown'), 2700);
}

function save(): void {
  if (!battle) return;
  saved = writeSlot(slot, battle.run, createSlot);
  if (saved) createSlot = false;
  dirty = false;
  nextSave = performance.now() + 2400;
}
function statText(key: keyof Stats, value: number): string {
  if (key === 'spd') return value.toFixed(2) + '/s';
  if (key === 'regen') return value.toFixed(2) + ' MP/s';
  return fmt(value);
}
function bonusText(gear: Gear): string {
  return Object.entries(gearBonus(gear)).map(([stat, n]) => {
    const key = stat as keyof Stats;
    return '+' + statText(key, n) + ' ' + STAT_NAMES[key];
  }).join(' · ');
}
function shopItem(r: Run, slot: GearSlot): string {
  const gear: Gear = {slot, tier:shopTier, relic:false};
  const item = compareGear(r, gear);
  const price = purchasePrice(r, gear), name = gearName(gear, r.hero);
  const deltas = item.changes.map(({key, delta}) => {
    const sign = delta > 0 ? '+' : '−';
    const value = Math.abs(delta);
    const change = value < .01 ? '&lt;0.01/s' : statText(key, value);
    return `<span class="${delta > 0 ? 'gain' : 'loss'}">${sign}${change} ${STAT_NAMES[key]}</span>`;
  });
  if (slot === 'weapon' && item.power !== wavePower(r)) {
    deltas.unshift(`<span class="${item.power > wavePower(r) ? 'gain' : 'loss'}">Power ${powerText(r)} → ${ratioText(item.power)}</span>`);
  }
  const button = item.equipped ? '<span class="worn">Equipped</span>' :
    item.owned ? `<button class="compact" data-action="equip-owned" data-id="${gearId(gear)}" aria-label="Equip ${name}">Equip</button>` :
    `<button class="compact" data-action="buy" data-id="${slot}" ${r.gold < price ? 'disabled' : ''} aria-label="Buy ${name} for ${price} gold">◆ ${fmt(price)}</button>`;
  return `<div class="gear-row shop-item" data-slot="${slot}">
    <div><small class="gear-kind">${GEAR_NAMES[slot]}${item.owned && !item.equipped ? ' · Owned' : ''}</small>
      <strong>${name}</strong><small>${bonusText(gear)}</small>
      ${item.equipped ? '' : '<small class="changes">' + (deltas.join(' · ') || 'No change') + '</small>'}
    </div><div class="shop-price">${button}${!item.owned && r.gold < price ? '<small>' + fmt(price - r.gold) + ' short</small>' : ''}</div>
  </div>`;
}

function gearView(message = ''): void {

  const sheet = find<HTMLDialogElement>('sheet');
  const previousScroll = message && sheet.open ? sheet.scrollTop : 0;
  const r = current(), s = stats(r);
  const shopOpen = canShop(r);
  if ((gearTab === 'shop' || gearTab === 'workshop') && !shopOpen) gearTab = 'stats';
  const tabs = [['stats', 'Character'], ['equip', 'Equipment'], ['shop', shopOpen ? 'Shop' : 'Shop closed'], ['workshop', 'Workshop']];
  let body = '';
  if (gearTab === 'stats') {
    body = `<div class="character-strip">
      <button class="portrait-trigger" id="view-portrait" data-action="portrait" aria-label="Enlarge ${HEROES[r.hero].name} portrait">
        <img src="${art(r.hero)}" alt=""><span>${icon('zoom')}</span>
      </button><span><strong>${escapeHtml(r.name)}</strong><small>${HEROES[r.hero].name} · Lv. ${fmt(r.level)}<br>${fmt(r.xp)} / ${fmt(xpGoal(r.level))} XP</small></span>
      <button class="compact rename-character" id="rename-character" data-action="rename">Rename</button></div>
      <dl class="stat-grid">${Object.entries(STAT_NAMES).map(([key, name]) => `<div><dt>${name}</dt><dd>${statText(key as keyof Stats, s[key as keyof Stats])}</dd></div>`).join('')}</dl>
      <p class="sheet-foot">Weapon rank ${weaponRank(r)} / Wave ${r.wave} · ${powerText(r)} offensive power. Each missing weapon rank halves steel and spell damage. Upgrade your weapon at the recovery camp.</p>
      <p class="sheet-foot">Fifth spell: ${r.support ? spellLabel(r,r.support)+' · Bound for this adventure' : 'Awakens after Chapter I'}</p>
      <p class="sheet-foot">${fmt(r.kills)} foes slain · ${fmt(r.deaths)} falls · ${fmt(r.inventory.length)} gear owned</p><p class="sheet-foot">${fmt(r.essence)} Arcane Essence</p>`;
  } else if (gearTab === 'equip') {
    body = `<div class="gear-list">${GEAR_SLOTS.map(g => {
      const items = r.inventory.filter(item => item.slot === g).sort((a, b) => b.tier - a.tier || Number(b.relic) - Number(a.relic));
      const equipped = items.find(item => r.equipped[g] === gearId(item));
      return `<label class="gear-row"><span><strong>${GEAR_NAMES[g]}</strong><small>${equipped ? bonusText(equipped) : 'No bonuses equipped'}</small></span>
        <select data-equip="${g}" aria-label="${GEAR_NAMES[g]}"><option value="">Unequipped</option>${items.map(item => `<option value="${gearId(item)}" ${item === equipped ? 'selected' : ''}>${gearName(item, r.hero)} · Rank ${item.tier}</option>`).join('')}</select></label>`;
    }).join('')}</div>`;
  } else if (gearTab === 'workshop') {
    body = `<div class="sheet-caption"><span>ARCANE WORKSHOP</span><span class="coin">◆ ${fmt(r.essence)} Essence</span></div>
      <div class="gear-list">${combatSpells(r).map(id => {
        const s = SPELLS[id], rank = knownRank(r, id), price = workshopPrice(r, id);
        const status = r.level < s.level ? 'Lv. ' + s.level : price === undefined ? 'Max level' : '◆ ' + price;
        const action = (rank ? 'Upgrade ' : 'Learn ') + s.name;
        const effect=isSupport(id) ? supportSummary(id,Math.max(1,rank))+(price!==undefined&&rank?' → '+supportSummary(id,rank+1):'') : (id==='mend'?'Healing':'Spell power')+': ×'+spellBoost(Math.max(1,rank)).toFixed(2)+(price!==undefined&&rank?' → ×'+spellBoost(rank+1).toFixed(2):'');
        return `<div class="gear-row"><span><strong>${spellLabel(r, id)}</strong>
          <small>${s.text}</small>
          <small>${effect}</small>
          <small>${rank ? 'Current: '+spellCost(id,rank)+' MP per cast' : 'Level 1: '+spellCost(id,1)+' MP per cast'}${price !== undefined && rank ? ' → Next: '+spellCost(id,rank+1)+' MP' : ''}</small></span>
          <button class="compact" data-action="buy-spell" data-id="${id}" ${price === undefined || r.essence < price ? 'disabled' : ''} aria-label="${price === undefined ? status : action + ' for ' + price + ' Arcane Essence'}">${status}</button></div>`;
      }).join('')}</div><p class="sheet-foot">${r.support ? 'Permanent power: ' + SPELLS[r.support].name + '. ' : 'The fifth spell awakens after Chapter I. '}Max spell level ${MAX_SPELL_RANK}. Upgrades are permanent and always cast at the highest learned level: stronger effects also use more MP. Marked foes give 1 Essence and guardians give 3 on every victory, including retries.</p>`;
  } else {
    body = `<label class="auto-equip"><input type="checkbox" id="auto-equip" ${autoEquip ? 'checked' : ''}> Auto-equip purchases</label>
      <div class="sheet-caption"><label>GEAR RANK <select id="shop-rank">${Array.from({length: r.wave}, (_, i) => `<option ${shopTier === i + 1 ? 'selected' : ''}>${i + 1}</option>`).join('')}</select></label><span class="coin">◆ ${fmt(r.gold)} gold</span></div>
      <p class="compare-note">Changes vs. equipped gear</p>
      <div class="gear-list">${GEAR_SLOTS.map(slot => shopItem(r, slot)).join('')}</div>
      <p class="sheet-foot">Every purchase stays in your collection. Equip an owned item for free.</p>`;
  }
  openDialog('gear', 'The Armory', `<div class="gear-tabs" role="group" aria-label="Armory pages">${tabs.map(([id, name]) =>
    `<button data-action="gear-tab" data-id="${id}" aria-pressed="${gearTab === id}" ${(id === 'shop' || id === 'workshop') && !shopOpen ? 'disabled' : ''}>${name}</button>`).join('')}</div>${shopOpen ? '' : '<p class="shop-note">The Shop and Workshop open after a defeat, before you retry.</p>'}${message ? '<div class="camp-message" role="status">' + escapeHtml(message) + '</div>' : ''}${body}`, shopOpen ? 'RECOVERY CAMP' : 'EQUIPMENT');
  if (shopOpen && (gearTab === 'shop' || gearTab === 'workshop')) {
    sheet.querySelector('.sheet-inner')?.classList.add('camp-store');
    sheet.scrollTop = previousScroll;
  }
}
let journalIndex = 0;
let journalFromOptions = false;
function roadView(): void {
  if (!battle || current().journey.pending === null) return;
  const r=current(), index=r.journey.pending!, scene=roadScene(r,index), arrival=roadArrival(r,index);
  openDialog('road-choice',scene.title,`<article class="road-story"><img class="road-image" src="${art('road-'+scene.art)}" alt="${scene.title}"><p>${scene.text}</p>${arrival?'<p class="road-arrival">'+escapeHtml(arrival.text)+' This gift arrives when you choose your path.</p>':''}</article><div class="road-choices">${scene.choices.map((choice,i)=>`<button class="secondary road-choice" data-action="road-choose" data-id="${i}" ${choice.cost==='gold' && r.gold+(arrival?.gold??0)<roadFee(index)?'disabled':''}><strong>${choice.label}</strong><small>${roadDetail(index,choice)}</small></button>`).join('')}</div><p class="sheet-foot">Combat is paused · ◆ ${fmt(r.gold)} gold · HP ${fmt(Math.ceil(r.hp))} · MP ${fmt(Math.floor(r.mp))}</p><button class="text-action" data-action="exit">Save &amp; return to title</button>`,'A MOMENT ON THE ROAD · WAVE '+r.wave);
  find<HTMLDialogElement>('sheet').querySelector<HTMLButtonElement>('header button')!.hidden=true;
  find('sheet').scrollTop=0;
  find('sheet').querySelector<HTMLButtonElement>('.road-choice:not([disabled])')?.focus({preventScroll:true});
}
function roadRecord(index: number, memory=false): void {
  const r=current(), record=r.journey.choices.find(c=>c.slot===index);
  if(!record)return;
  const scene=roadScene(r,index), choice=scene.choices[record.option]!, arrival=roadArrival(r,index);
  openDialog(memory?'road-memory':'road-result',scene.title,`<article class="road-story"><img class="road-image" src="${art('road-'+scene.art)}" alt="${scene.title}"><p class="kicker">${choice.label}</p><p>${choice.result}</p><p class="sheet-foot">${roadDetail(index,choice)}</p>${arrival?'<p class="road-arrival">'+escapeHtml(arrival.text)+'</p>':''}</article><button class="primary wide" data-action="${memory?'road-log':'close'}">${memory?'Back to encounters':'Continue the journey'} ${icon('next')}</button>`,'THE ROAD REMEMBERS · WAVE '+ROAD_WAVES[index]);
  find('sheet').scrollTop=0;
  find('sheet').querySelector<HTMLButtonElement>('header button')?.focus({preventScroll:true});
  requestAnimationFrame(() => { if (dialogKind === (memory?'road-memory':'road-result')) find('sheet').scrollTop=0; });
}
function roadLog(): void {
  const r=current();
  openDialog('road-log','Roadside encounters',`<p class="sheet-foot">The people and places you stopped for. Your choices are remembered for this adventure.</p><div class="journal-list">${r.journey.choices.map(c=>{const scene=roadScene(r,c.slot);return `<button class="journal-card" data-action="road-memory" data-id="${c.slot}"><img src="${art('road-'+scene.art)}" alt="" loading="lazy"><span><small>WAVE ${ROAD_WAVES[c.slot]}</small><strong>${scene.title}</strong><em>${scene.choices[c.option]!.label}</em></span></button>`;}).join('')||'<p class="sheet-foot">No encounters recorded yet. Keep following the road.</p>'}</div><button class="secondary wide" data-action="options">Back to options ${icon('back')}</button>`,'YOUR JOURNEY');
  find('sheet').scrollTop=0;
}
function journalView(): void {
  if (!battle) return;
  const r = current();
  openDialog('journal-list', 'The Chronicle', `<p class="sheet-foot">Memories recovered along this adventure. Reading pauses combat.</p><div class="journal-list">${CHAPTERS.map((chapter,index) => {
    const unlocked = journalUnlocked(r, chapter.wave);
    return `<button class="journal-card" data-action="journal-entry" data-id="${index}" ${unlocked ? '' : 'disabled'}>${unlocked ? `<img src="${art(journalArt(r,chapter))}" alt="" loading="lazy">` : `<span class="journal-locked">${icon('lock')}</span>`}<span><small>AFTER WAVE ${chapter.wave}</small><strong>${unlocked ? chapter.title : 'Undiscovered memory'}</strong>${unlocked && !(r.journalRead & (1<<index)) ? '<em>Unread</em>' : ''}</span></button>`;
  }).join('')}</div><button class="secondary wide" data-action="close">${journalFromOptions ? 'Back to options' : 'Return'} ${icon('back')}</button>`, 'THE THIRTY-TWO GUARDIANS');
}
function journalEntry(index: number): void {
  if (!battle || !Number.isInteger(index) || index < 0 || index >= CHAPTERS.length) return;
  const chapter = CHAPTERS[index]!, r = current();
  if (!journalUnlocked(r,chapter.wave)) return;
  journalIndex = index;
  r.journalRead |= 1 << index;
  save();
  openDialog('journal-entry', chapter.title, `<article class="journal-entry"><button class="journal-image" data-action="journal-art" aria-label="Enlarge illustration"><img src="${art(journalArt(r,chapter))}" alt="${chapter.title}"><span>${icon('zoom')} View illustration</span></button>${chapter.text.map(text=>'<p>'+escapeHtml(text.replaceAll('{name}',r.name))+'</p>').join('')}<aside><span class="kicker">${HEROES[r.hero].name.toUpperCase()} · PERSONAL RECORD</span><p>${escapeHtml(journalVoice(r.hero,chapter))}</p></aside></article><button class="secondary wide" data-action="close">Back to Chronicle ${icon('back')}</button>`, 'AFTER WAVE ' + chapter.wave);
  find('sheet').scrollTop = 0;
}
function journalZoom(): void {
  if (!battle) return;
  const chapter = CHAPTERS[journalIndex]!;
  openDialog('journal-art', chapter.title, `<figure class="journal-large"><img src="${art(journalArt(current(),chapter))}" alt="${chapter.title}"></figure><button class="secondary wide" data-action="close">Back to the memory ${icon('back')}</button>`, 'ILLUSTRATED CHRONICLE');
  find('sheet').scrollTop = 0;
}

function portrait(): void {
  const {hero} = current();
  openDialog('portrait', escapeHtml(current().name), `
    <figure class="portrait-large"><img src="${art(hero)}" alt="Portrait of the ${HEROES[hero].name}"></figure>
    <button class="text-action" id="portrait-return" data-action="close">Back to Character</button>`, 'CHARACTER PORTRAIT');
  find('portrait-return').focus({preventScroll: true});
}

function nameDialog(isNew: boolean): void {
  const selected = isNew ? hero : current().hero;
  const fallback = HEROES[selected].defaultName;
  openDialog(isNew ? 'name' : 'rename', isNew ? 'Name your character' : 'Rename your character', `
    <form id="character-name-form" class="character-name-form">
      <label for="character-name">Character name</label>
      <input type="text" id="character-name" value="${escapeHtml(isNew ? fallback : current().name)}"
        maxlength="${CHARACTER_NAME_LIMIT}" autocomplete="off" spellcheck="false" dir="auto">
      <p class="sheet-foot">Default name · ${fallback}</p>
      <p id="name-status" class="update-status" role="status"></p>
      <button class="primary wide" type="submit">${isNew ? 'Begin adventure' : 'Save name'} ${icon('next')}</button>
      <button class="text-action" type="button" data-action="default-name">Use default name</button>
    </form>`, HEROES[selected].name.toUpperCase());
  const input = find<HTMLInputElement>('character-name');
  input.focus({preventScroll: true});
  input.select();
}

function elapsedLabel(seconds: number): string {
  const full = Math.floor(seconds);
  return Math.floor(full / 60) + 'm ' + String(full % 60).padStart(2, '0') + 's';
}
function currentProfile() {
  const profile = emptyProfile();
  mergeProfile(profile, history.other);
  if (battle) {
    const active = profileFromRun(battle.run);
    mergeProfile(active, history.prior, true);
    mergeProfile(profile, active);
  }
  return profile;
}
function notifyAchievements(): void {
  recordsDirty = false;
  const profile = currentProfile();
  const gained = ACHIEVEMENTS.filter(item => !unlocked.has(item.id) && item.progress(profile) >= item.target);
  if (!gained.length) return;
  for (const item of gained) unlocked.add(item.id);
  combatNotices.push({text: '★ Unlocked · ' + gained[0]!.name + (gained.length > 1 ? ' +' + (gained.length - 1) : ''), seconds: 3.3});
}
function achievements(): void {
  history = achievementHistory(battle?.run.runId);
  const profile = currentProfile();
  const elapsed = battle?.run.chronicle.activeSeconds;
  const count = ACHIEVEMENTS.filter(item => item.progress(profile) >= item.target).length;
  openDialog('achievements', 'Achievements', `<div class="sheet-caption"><span>${count} / ${ACHIEVEMENTS.length} UNLOCKED</span><span>ALL ADVENTURES</span></div>
    <p class="chronicle-note">${profile.fastest !== null ? 'Best campaign time · ' + elapsedLabel(profile.fastest) :
      'Timed challenges count from the start of a new game.'}
      ${elapsed != null && !battle?.run.chronicle.finished ? '<br>Current game · ' + elapsedLabel(elapsed) : ''}</p>
    <div class="achievement-groups">${ACHIEVEMENT_GROUPS.map((group, index) => {
      const entries = ACHIEVEMENTS.filter(item => item.group === group);
      const complete = entries.filter(item => item.progress(profile) >= item.target).length;
      return `<details class="achievement-group" ${index === 0 ? 'open' : ''}>
        <summary>${group}<span>${complete} / ${entries.length}</span></summary>
        ${group === 'Classes' ? '<p class="achievement-group-note">Class victories count across all your adventures.</p>' : ''}
        ${entries.map(item => {
          const value = Math.min(item.progress(profile), item.target);
          const earned = value >= item.target;
          const status = earned ? 'Unlocked' : item.minutes ? 'Locked' :
            fmt(value) + ' / ' + fmt(item.target);
          return `<div class="achievement-item ${earned ? 'earned' : ''}">
            <span class="achievement-icon">${icon(earned ? 'mark' : 'lock')}</span>
            <div><strong>${item.name}</strong><small>${item.description}</small>
            ${item.minutes ? '' : `<progress aria-label="${item.name} progress" max="${item.target}" value="${value}"></progress>`}</div>
            <span class="achievement-status">${status}</span></div>`;
        }).join('')}</details>`;
    }).join('')}</div>
    <p class="sheet-foot">Time counts during active battles and transitions, including lost attempts. It pauses in menus and on the defeat screen.</p>
    <button class="text-action" data-action="${battle ? 'options' : 'close'}">${battle ? 'Back to options' : 'Back to title'}</button>`, 'OATH RECORD');
}

function confirmRetreat(): void {
  const r = current();
  if (!canRetreat(r)) return;
  openDialog('retreat', 'Retreat to camp?', `<div class="guide">
    <p>Your rank ${weaponRank(r)} weapon leaves you at <strong>${powerText(r)} power</strong> in wave ${r.wave}.</p>
    <p>End this attempt at encounter ${r.step} and return to the Shop and Workshop. You keep all XP, gold, Essence and gear.</p>
    <p>Both streaks end. Your next attempt starts at ${r.wave}–1 and cannot earn a clean wave. Retreat does not count towards fall achievements.</p>
    <button class="primary wide" data-action="close">Keep fighting ${icon('next')}</button>
    <button class="secondary wide retreat" data-action="retreat-confirm">Confirm retreat to camp</button>
  </div>`, 'WAVE ' + r.wave + ' · ENCOUNTER ' + r.step);
  find('sheet').scrollTop = 0;
}
function options(): void {
  const sound = audioSettings();
  openDialog('options', 'Game paused', `<div class="options-list">
    <button class="primary wide" data-action="close">Resume ${icon('next')}</button>
    ${canRetreat(current()) ? `<button class="secondary wide retreat" data-action="retreat">Retreat to camp ${icon('back')}</button>` : ''}
    <fieldset class="audio-settings">
      <legend>Music and sound effects</legend>
      <label class="audio-mute"><input type="checkbox" id="mute-sound" ${sound.muted ? 'checked' : ''}> Mute all sound</label>
      ${(['music', 'effects'] as const).map(kind => {
        const value = kind === 'music' ? sound.musicVolume : sound.effectsVolume;
        return `<div class="audio-volume"><label for="${kind}-volume">${kind === 'music' ? 'Music' : 'Sound effects'}</label><output id="${kind}-volume-value" for="${kind}-volume">${value}%</output>
          <input type="range" id="${kind}-volume" min="0" max="100" value="${value}" ${sound.muted ? 'disabled' : ''}></div>`;
      }).join('')}
      <button class="compact" id="preview-sound" data-action="sound-preview" ${sound.muted || !sound.effectsVolume ? 'disabled' : ''}>Test sound effects</button>
    </fieldset>
    <button class="secondary wide" data-action="install"><span>Install game</span>${icon('install')}</button>
    <button class="secondary wide" data-action="achievements">Achievements ${icon('mark')}</button>
    <button class="secondary wide" data-action="journal">Chronicle${journalUnread(current()) ? ' · ' + journalUnread(current()) + ' unread' : ''} ${icon('book')}</button>
    <button class="secondary wide" data-action="road-log">Roadside encounters · ${current().journey.choices.length} ${icon('book')}</button>
    <button class="secondary wide" data-action="help">How to play ${icon('book')}</button>
    <button class="secondary wide" id="update-game" data-action="update" hidden><span>Check for updates</span>${icon('next')}</button>
    <p id="update-status" class="update-status" role="status"></p>
    <button class="secondary wide" data-action="export">Export backup ${icon('bag')}</button>
    <button class="secondary wide" data-action="exit">Save &amp; return to title ${icon('back')}</button>
    <p class="sheet-foot">${saved ? 'Auto-save is active on this device.' : 'Auto-save is unavailable. Export a backup to keep this oath.'}</p>
    <p class="sheet-foot" id="offline-state">${offlineStatus()}</p>
  </div>`);
  renderUpdates();
  renderInstall();
}

async function installGame(): Promise<void> {
  const result = await requestInstall();
  if (result === 'busy' || result === 'installed') return;
  if (result === 'accepted') {
    if (dialogKind === 'install') close();
    toast('Installation requested. Follow your browser to finish.');
    return;
  }
  if (result === 'dismissed') {
    toast('Installation canceled. You can install later from the browser menu.');
    return;
  }
  const guide = installInstructions();
  openDialog('install', guide.heading, `<div class="guide install-guide">
    <p>Add Hollow Oath to your Home Screen to play in its own app window.</p>
    <ol>${guide.steps.map(step => '<li>' + escapeHtml(step) + '</li>').join('')}</ol>
    <p>${guide.note}</p>
    <button class="primary wide" data-action="install" data-install-prompt-only hidden><span>Install now</span>${icon('install')}</button>
    <p class="sheet-foot" id="offline-state">${offlineStatus()}</p>
    <p class="sheet-foot">Already playing? Use Options → Export backup before installing. If your saves are not shown in the app, use Load Game → Import a backup to continue your adventure.</p>
    <button class="secondary wide" data-action="close">Back ${icon('back')}</button>
  </div>`, 'PLAY AS AN APP');
  renderInstall();
}

function exportSave(): void {
  const url = URL.createObjectURL(new Blob([serialize(current())], {type: 'application/json'}));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'hollow-oath-' + current().hero + '.json';
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 3000);
}
function importSave(): void {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json,application/json';
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    if (!file) return;
    let data: Save | null = null;
    try { if (file.size < 350_000) data = decode(await file.text()); }
    catch { /* Read failures use the same message as invalid backups. */ }
    if (!data) { toast('This is not a valid Hollow Oath backup.'); return; }
    if (!writeSlot(newRunId(), data.run)) { toast('This device could not store the imported oath.'); return; }
    slotScreen();
    toast('Backup restored as a new save.');
  });
  input.click();
}
function confirmDelete(id: string): void {
  const data = readSlot(id);
  const name = data ? escapeHtml(data.run.name) + ' · Wave ' + data.run.wave : 'Unreadable save';
  openDialog('delete', 'Delete this save?', `<p class="guide">${name}. This removes the playable save from this device. Your achievements and bestiary entries will stay on this device.</p>
    <button class="secondary wide" data-action="delete-confirm" data-id="${id}">Delete save</button>
    <button class="text-action" data-action="close" autofocus>Keep save</button>
    <p class="update-status" id="delete-status" role="status"></p>`, 'THE ARCHIVE');
}

app.addEventListener('submit', event => {
  if (!(event.target instanceof HTMLFormElement) || event.target.id !== 'character-name-form') return;
  event.preventDefault();
  const name = normalizeCharacterName(find<HTMLInputElement>('character-name').value);
  if (name === null) {
    find('name-status').textContent = 'Use up to ' + CHARACTER_NAME_LIMIT + ' characters and omit control characters.';
    return;
  }
  if (dialogKind === 'name') {
    const run = newRun(hero, name);
    run.furthest=0; // No creature has appeared during the prologue.
    slot = run.runId;
    createSlot = true;
    battle = new Battle(run, battleEvent);
    save();
    beginStory(run, false);
  } else if (dialogKind === 'rename') {
    const run = current();
    const previous = run.name;
    run.name = name || HEROES[run.hero].defaultName;
    save();
    if (!saved) {
      run.name = previous;
      find('name-status').textContent = 'This device could not save the new name.';
      return;
    }
    updateHud();
    close();
  }
});

app.addEventListener('input', event => {
  const input = event.target;
  if (!(input instanceof HTMLInputElement)) return;
  if (!['mute-sound', 'music-volume', 'effects-volume'].includes(input.id)) return;
  const muted = find<HTMLInputElement>('mute-sound').checked;
  const music = find<HTMLInputElement>('music-volume'), effects = find<HTMLInputElement>('effects-volume');
  configureAudio(muted, music.valueAsNumber, effects.valueAsNumber);
  void unlockAudio();
  music.disabled = effects.disabled = muted;
  find('music-volume-value').textContent = music.value + '%';
  find('effects-volume-value').textContent = effects.value + '%';
  find<HTMLButtonElement>('preview-sound').disabled = muted || effects.valueAsNumber === 0;
});
app.addEventListener('change', event => {
  const input = event.target;
  if (input instanceof HTMLInputElement && input.id === 'auto-equip') {
    autoEquip = input.checked;
    try { localStorage.setItem(AUTO_EQUIP_KEY, String(autoEquip)); }
    catch { /* Keep the preference for the current session. */ }
    return;
  }
  if (!(input instanceof HTMLSelectElement) || !battle) return;
  if (input.dataset.equip) {
    const gear = current().inventory.find(item => gearId(item) === input.value);
    equipGear(current(), gear, input.dataset.equip as GearSlot);
    battle.refresh();
    save();
    updateHud();
    renderCamp();
    const key = input.dataset.equip;
    gearView();
    document.querySelector<HTMLSelectElement>('select[data-equip="' + key + '"]')?.focus();
  }
  if (input.id === 'shop-rank') {
    shopTier = Number(input.value);
    gearView();
    find('shop-rank').focus();
  }
});
app.addEventListener('click', event => {
  const target = (event.target as Element).closest<HTMLButtonElement>('button[data-action]');
  if (!target && screen === 'title' && !audioActive()) startTitleSound();
  if (!target || target.disabled) return;
  const {action, id} = target.dataset;
  if (action !== 'title-sound') void unlockAudio().then(renderTitleSound);
  switch (action) {
    case 'interlude-next':
      if (finishInterlude(current())) { save(); if (needsSupportChoice(current())) showSupportChoice(); else startArena(current()); }
      break;
    case 'compare-powers':
      app.querySelector<HTMLElement>('.power-choice[aria-pressed="true"]')?.focus({preventScroll: true});
      window.scrollTo(0, 0);
      break;
    case 'support-preview': if (SUPPORT_IDS.includes(id as SupportId)) showSupportChoice(id as SupportId); break;
    case 'support-confirm':
      if (supportPreview && chooseSupport(current(), supportPreview)) { save(); startArena(current()); }
      break;
    case 'sealed-power': sealedPower(); break;
    case 'story-next': advanceStory(); break;
    case 'chapter-begin': chapterBegin(); break;
    case 'install': void installGame(); break;
    case 'title': title(); break;
    case 'title-sound': void toggleTitleSound(); break;
    case 'bestiary': openBestiary(); break;
    case 'jukebox':
      mount('jukebox','<main class="frame library jukebox" tabindex="-1"></main>');
      leaveExtra=showJukebox(app.querySelector('main')!,art);
      break;
    case 'new': heroScreen(); break;
    case 'load': slotScreen(); break;
    case 'delete-slot': confirmDelete(id!); break;
    case 'delete-confirm':
      if (deleteSlot(id!)) {
        slotScreen();
        toast('Save deleted. Achievements and discoveries kept.');
      } else find('delete-status').textContent = 'This device could not preserve your achievements. The save is still here.';
      break;
    case 'load-slot': {
      slot = id!;
      const data = readSlot(slot);
      if (data) startArena(data.run);
      break;
    }
    case 'hero':
      hero = id as HeroId;
      heroScreen();
      app.querySelector<HTMLElement>('button[data-id="' + hero + '"]')?.focus({preventScroll: true});
      break;
    case 'start': nameDialog(true); break;
    case 'rename': nameDialog(false); break;
    case 'default-name': {
      const input = find<HTMLInputElement>('character-name');
      input.value = HEROES[dialogKind === 'name' ? hero : current().hero].defaultName;
      input.focus();
      break;
    }
    case 'help': help(); break;
    case 'close': close(); break;
    case 'options': options(); break;
    case 'retreat': confirmRetreat(); break;
    case 'retreat-confirm':
      if (dialogKind === 'retreat' && retreatToCamp(current())) {
        dialogOpener = null;
        close();
        save();
        updateHud();
      }
      break;
    case 'journal': journalFromOptions = dialogKind === 'options'; journalView(); break;
    case 'journal-entry': journalEntry(Number(id)); break;
    case 'journal-art': journalZoom(); break;
    case 'road-log': roadLog(); break;
    case 'road-memory': roadRecord(Number(id),true); break;
    case 'road-choose': {
      const index=current().journey.pending;
      if(index!==null && resolveRoad(current(),Number(id))) {battle!.refresh(); save(); updateHud(); roadRecord(index);}
      break;
    }
    case 'achievements': achievements(); break;
    case 'visit-workshop':
    case 'visit-shop':
    case 'gear':
      gearTab = action === 'gear' || !canShop(current()) ? 'stats' : action === 'visit-shop' ? 'shop' : 'workshop';
      shopTier = current().wave;
      gearView();
      break;
    case 'portrait': portrait(); break;
    case 'gear-tab':
      gearTab = id!;
      gearView();
      app.querySelector<HTMLElement>('button[data-action="gear-tab"][data-id="' + gearTab + '"]')?.focus();
      break;
    case 'buy-spell': {
      const spell = id as SpellId;
      if (buySpell(current(), spell)) {
        save();
        renderCamp();
        gearView(spellLabel(current(), spell));
        notifyAchievements();
      }
      break;
    }
    case 'equip-owned': {
      const r = current();
      const item = r.inventory.find(gear => gearId(gear) === id);
      if (!canShop(r) || !item) break;
      equipGear(r, item, item.slot);
      battle!.refresh();
      save();
      updateHud();
      renderCamp();
      if (dialogKind === 'gear') gearView('Equipped ' + gearName(item, r.hero));
      else find('outcome').querySelector<HTMLElement>('[data-action="visit-shop"]')?.focus({preventScroll:true});
      break;
    }
    case 'buy': {
      const gear = {slot: id as GearSlot, tier: shopTier, relic: false};
      if (buyGear(current(), gear)) {
        if (autoEquip) {
          equipGear(current(), gear, gear.slot);
          battle!.refresh();
        }
        save();
        updateHud();
        renderCamp();
        gearView((autoEquip ? 'Equipped ' : 'Purchased ') + gearName(gear, current().hero));
        notifyAchievements();
      }
      break;
    }
    case 'steel': mode('steel'); break;
    case 'ability':
      if (!suppressTap || event.detail === 0) selectSpell(id as SpellId);
      suppressTap = false;
      break;
    case 'resume-wave':
      resumeWave(current());
      battle!.refresh();
      rewardLine = paceHint = feedback = '';
      displayEncounter();
      updateHud();
      save();
      lastFrame = 0;
      break;
    case 'exit': save(); title(); break;
    case 'sound-preview': void playSound('steel', true); break;
    case 'update': void updateGame(battle ? () => { save(); return saved; } : undefined); break;
    case 'export': exportSave(); break;
    case 'import': importSave(); break;
  }
});

window.addEventListener('keydown', event => {
  if (event.repeat || dialogKind || event.altKey || event.ctrlKey || event.metaKey) return;
  if (screen === 'title' && !audioActive() && !(event.target instanceof HTMLButtonElement)) startTitleSound();
  if ((screen==='collection'||screen==='jukebox') && event.key==='Escape') {title();return;}
  if (screen !== 'arena') return;
  void unlockAudio();
  if (event.key === '1') mode('steel');
  const index = Number(event.key) - 2;
  if (index >= 0 && index < 5 && Number.isInteger(index)) {
    const id = combatSpells(current())[index];
    if (!id) sealedPower();
    else if (event.shiftKey) spellInfo(id); else selectSpell(id);
  }
  if (event.key === 'Escape') options();
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && screen === 'title') startTitleSound();
  else backgroundAudio();
  lastFrame = 0;
  if (document.hidden && battle) save();
});
window.addEventListener('pagehide', () => { if (battle) save(); });

function frame(now: number): void {
  requestAnimationFrame(frame);
  if (screen !== 'arena' || !battle || dialogKind || document.hidden) { lastFrame = chapterFrame = 0; return; }
  const dt=lastFrame?Math.max(0,Math.min(now-lastFrame,150)):0;
  if (battle.run.phase!=='fallen') creature?.clock.advance(dt);
  if (battle.run.phase==='victory') {
    lastFrame=now;
    creature?.draw(battle,reduced.matches);
    effects?.draw(now);
    if (!creature || creature.clock.finished || reduced.matches) {
      save();
      beginStory(battle.run,true);
    }
    return;
  }
  if (battle.run.interlude !== null) {
    lastFrame=now;
    creature?.draw(battle,reduced.matches);
    if (!interludeAt) interludeAt = now + 850;
    effects?.draw(now);
    if (now >= interludeAt) showInterlude();
    return;
  }
  if (needsSupportChoice(current())) { showSupportChoice(); return; }
  if (battle.run.chapterIntro) {lastFrame=0;chapterEntrance(now);return;}
  if (battle.run.journey.pending !== null) {lastFrame=0; roadView(); return;}
  if (lastFrame && (battle.run.phase === 'fight' || battle.run.phase === 'clear')) {
    const elapsed = (now - lastFrame) / 1000;
    const notice = combatNotices[0];
    if (notice && find('combat-line').textContent === notice.text) {
      notice.seconds -= elapsed;
      if (notice.seconds <= 0) combatNotices.shift();
    }
    battle.tick(Math.min(elapsed, 0.15), elapsed);
    dirty = true;
    if (battle.run.journey.pending !== null) {lastFrame=0; roadView(); return;}
  }
  lastFrame = now;
  creature?.draw(battle,reduced.matches);
  if (recordsDirty) notifyAchievements();
  if (!reduced.matches && battle.run.phase === 'fight') atmosphere?.draw(now);
  effects?.draw(now);
  if (now >= nextHud) {
    updateHud();
    nextHud = now + 72;
  }
  if (dirty && now >= nextSave) save();
}
installGameGestures();
const rehearsal = new URLSearchParams(location.search).get('sprite-test');
if(rehearsal==='bestiary'||rehearsal==='all'){screen='rehearsal';void mountBestiary(app,art,rehearsal==='all');}
else if(rehearsal==='pikeman')void mountSpriteTest(app);
else {title();requestAnimationFrame(frame);}
