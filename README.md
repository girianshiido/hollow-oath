# Hollow Oath

Hollow Oath is a single-player illustrated dark-fantasy RPG. The interface, guide, spells and encounters are in English. It is built for a portrait phone screen, with keyboard and mouse controls on desktop. Game text selection, double-tap zoom and pinch zoom are disabled; character-name fields remain editable and menus can scroll.

- Four classes with different starting attributes and growth per level. Choose a character name when beginning or rename it under Armory → Character. Tap the avatar there to enlarge it.
- Thirty-two waves, 1,024 encounters and 32 illustrated guardians.
- Every fourth wave ends with a chapter guardian: a brief automatic entrance, a dedicated orchestral score, increased endurance and three to five named phases. Each phase changes the guardian's move pattern, seal and weakness. Attack Speed is unchanged. Chapter special moves prepare for three seconds; a ↯ marks the action that can interrupt them, even through the wrong seal (normal damage remains guarded and MP is spent). A ! still marks the seal-breaking action. The final boss has its own score. Introductions pause combat and the timer, can be skipped with Begin battle, and survive reloads. Version-eight saves migrate old chapter fights while retaining the remaining boss-HP fraction, currencies and earned progress.
- Twelve roadside encounters per new adventure, selected from eighteen scenes with six original illustrations. They appear between fights in waves 2, 4, 7, 9, 12, 14, 17, 19, 22, 24, 27 and 30. Their order and precise encounter positions vary by adventure and survive saving/importing. Combat and the active-play timer pause while choosing. Each offers three paths, including free departure, with explicit costs and effects. Temporary road blessings last eight victories: +15% steel damage, +15% spell damage, −12% incoming damage or +12% attack speed; a new blessing replaces the old one. Help given to travellers can bring gold at the next roadside encounter. The final encounter settles promises immediately. No equipment shop or spell workshop opens on the road. Choices and remaining blessings persist after defeat; a resolved encounter cannot be farmed by repeating a wave. Options → Roadside encounters lets you reread your choices. Existing saves receive future encounters without replaying passed positions. See [art prompts and saved assets](ROAD_ART.md).
- Illustrated Chronicle interludes conclude chapters after waves 4, 8, 12, 16, 20, 24 and 28. The defeated guardian fades to black; a full-page illustration and a class-specific record pause combat and the active timer until Continue the journey. A dedicated original interlude loops while reading. The eighth chapter is integrated into the existing final epilogue. Tap the book and chapter title at the top of the arena to reread unlocked entries, with Options as a secondary route. Twelve illustrations include alternate views at four milestones, stable for each adventure. Interlude progress and read status survive reload/export. Old saves keep past chapters unlocked without replaying them. See [illustrations](JOURNAL_ART.md).
- A new illustrated creature joins the regular encounters every four waves, from Wickstalker in wave 4 to Glaivehorn Sentinel in wave 32. Earlier arrivals return in rotating palettes.
- Each of the eight newer creature families has six individually named palettes. The final arrival's two appearances also use different names. Classic creatures use eight stable named aspects, so one name never represents several palette rotations of the same sprite. Boss identities and all combat statistics are preserved.
- Automatic combat with separate clocks for the hero and enemy. Speed measures attacks per second. Attack rolls vary by ±12%, and monster families have distinct physical and magical defenses.
- Each weapon rank below the current wave halves outgoing steel and spell damage: rank 12 in wave 13 gives 50% power, then 25% in wave 14. Equipping a current-rank weapon restores full offensive power. Healing and Aegis are unaffected. The arena and Character page show this ratio. All equipment, including weapons, is sold at its full listed price. Previous weapons stay in your collection without a trade-in credit.
- Six equal action buttons directly select steel, Ember Bolt, Mend, Rime Lance, Storm Sigil and a chosen fifth spell. The sixth button stays empty and inactive through the first four waves. After the first chapter interlude, choose Aegis, Haste, Arcane Surge or Battle Fury permanently for that adventure. Every class can choose any power. Preview before binding; leaving the choice screen saves without selecting a power. Hold a spell (or right-click / Shift+Enter) to pause and inspect its description, current level and MP cost. Keys 1–6 select actions. Locked spells remain visible with unlock instructions. Low MP returns to steel. Mend spends the full spell cost whenever any HP is missing, even for a tiny wound. It keeps healing while HP remain below maximum and enough MP remain. Reaching full HP or insufficient MP selects steel and leaves Mend off until explicitly selected again; there is no automatic sword/heal stance.
- Ember Bolt is available from level 1. Mend unlocks at 2, Rime Lance at 4 and Storm Sigil at 7. Seals are broken by the indicated spell or a steel strike. Guardians change seals and weaknesses at HP thresholds, with up to five phases. Only one action has the active frame; a ! marks the action needed for a seal; underlevelled arrivals never face a seal requiring a locked spell.
- Each wave has its own repeatable seal locations and order. Wave 1 introduces a single seal, waves 2–8 use three different seals and waves 9–32 use five checks covering all four strikes. Starting in wave 5, one non-boss enemy per wave has an elemental immunity. Essence remains at encounters 7, 19, 27 and 32. The eight creatures introduced every four waves have their own moves, weaknesses and resistances across all palettes. A save from an earlier release finishes the current enemy on the original rules.
- Some foes take 70% less damage from an element, are immune to it, or take 50% more damage from a weakness. The arena displays these affinities. The original spells can still break every seal.
- Recovery camp shows the opponent, the fatal hit and damage when recorded, plus a weapon comparison. A better weapon in your collection can be equipped directly. The Shop compares each offer with the equipped item using the same rounding and rank penalty as combat. Purchases stay at full price. Select Auto-equip purchases to wear them immediately or use Equip later.
- Marked foes grant 1 Arcane Essence and guardians grant 3 on every victory, including repeated attempts after defeat. The Workshop and Shop open only after a defeat, before retrying. Spend Essence to improve the four core spells and your chosen fifth spell up to level 10. There are no wave gates for spell upgrades. Advancing from levels 1–9 costs 4, 5, 6, 8, 10, 13, 16, 20 and 25 Essence respectively (107 total to raise a level-1 spell to level 10). The fifth spell starts at level 1 at no Essence cost when chosen. Repeating waves can fund further upgrades, with no campaign-wide currency cap of 192. Higher levels increase MP costs; the highest learned level is always used. Thunder Verdict has been retired; old purchases and upgrades are refunded in Essence, and historical casts still count toward achievements.
- Aegis reduces physical and magical damage by 30% for five enemy attacks at level 1, rising to 45% for eight attacks at level 10. Casting returns to steel. Charges survive spell changes and encounters; a new wave clears them. Remaining charges cannot stack or be refreshed.
- Combat is shown in first person. Enemy spells fly from the monster toward the foreground above the controls. Your Mend lights up your HP bar. Enemy healing appears over the monster.
- Ordinary enemy spells use the normal Speed clock and strike without an additional preparation turn. Boss spells and special attacks keep a visible 1.8-second preparation; ordinary heavy blows prepare for 1 second. Preparing enemies cannot attack until the prepared action resolves. Rime can delay a preparation by at most 0.6 seconds total. Enemy frost delays the next player action, and lightning pierces some magic defense. Some bosses cast Mend at most twice or drain life based on actual HP lost, so Aegis also reduces their recovery. Total enemy recovery is capped at 18% of maximum HP per encounter, and healing cannot restore a cleared phase.
- Existing saves migrate when loaded. They retain their hero, equipment, battle and XP and receive Essence for already cleared guardians.
- After 45 active seconds against the same enemy, a gold dot on Options offers **Retreat to camp** if your weapon is at least two ranks behind the wave. Confirming ends both streaks, forfeits clean-wave credit, and opens the recovery camp. You keep all rewards and retry from encounter 1. Retreats never increase fall achievements. The encounter clock survives saves and excludes menus, entry delays and chapter introductions.
- The enemy's next move and interrupt prompt have their own row above the controls. The fifth spell shows remaining charges. Tap an active support spell to inspect its effect. Low-MP warnings take priority over weapon power and queued achievement notices.
- Ordinary victories advance immediately after the defeat animation; chapter guardians open their Chronicle interlude before the next wave. HP carries between encounters and refills when starting a wave. Falling restarts the current wave at encounter 1 and preserves experience, gold and gear. The final boss leads to a musical epilogue and a class-specific ending illustration. Loading a completed save replays the ending.
- Open the armory with the top-left button. The Shop opens after a defeat, before retrying. Its Auto-equip purchases checkbox can equip each purchase immediately. It sells weapons, armor, shields, helmets, boots and rings, with names and relic titles tailored to your class. Some guardians drop relics. The top-right button opens the pause menu.
- The title theme starts automatically when the browser allows it. If prompted, tap the title artwork to start music without opening a menu. Each pair of chapters has a continuous battle theme. The score changes for chapter guardians, Chronicle interludes, defeat and the ending. A silent prologue follows character naming. Open the pause menu to mute music and effects, adjust music and sound-effect volumes independently, or hear a test strike. Setting either volume to zero silences that channel; Mute all sound silences both. Legacy volume settings initialize both channels. The settings are saved on this browser. See [sound credits](AUDIO.md).
- Local autosaves with no fixed number of files. Delete old saves from Load Game. Use Export backup in the pause menu and Import a backup on the Load Game screen to move an oath between devices or browsers.

The Achievements page on the title screen and in Options shares progress across all adventures on this device. Totals accumulate across files and records keep their best result. Deleting a save keeps its achievements. Timed challenges require a new game and count active combat, transitions and failed attempts. Menus and defeat screens pause the timer. Existing saves credit milestones supported by their saved data.

**Bestiary** on the title screen collects the creatures encountered across all saves on this device. The first sighting unlocks an entry, even on a lost fight. Filter the list by monsters or bosses and open a card to replay the encounter, inspect poses or cycle through its discovered colours. Practice does not affect progression. The game keeps the furthest position reached by each adventure across retries, backups and deletion. For older files it can reconstruct the route through the saved encounter, any later recorded Essence claims and roadside choices, and completed waves from archived achievements. Earlier attempts with no surviving record cannot always be reconstructed.

**Jukebox** on the title screen plays all ten original tracks in sequence. Tap a title, skip, pause, seek or repeat the current track at its original loop points. Music volume is shared with the game. The sound effects volume is independent. Leaving the jukebox returns to the title theme.

### Standalone art previews

[The Living Bestiary](https://girianshiido.github.io/hollow-oath/?sprite-test=all) shows all 32 creatures and 32 bosses in a separate practice loop. Use the arrows or open the top-right menu to jump to a fight. Pause to inspect each pose, choose ½ speed for slow motion, Original to compare the previous illustration, or FX to hide effects and damage numbers. The [four-fight showcase](https://girianshiido.github.io/hollow-oath/?sprite-test=bestiary) is still available. Both previews use a temporary level-12 Vanguard with fresh HP and MP for each encounter. Neither writes saves or achievements.

All 1,024 campaign encounters use the same illustrations and combat clock as the gallery. The campaign keeps its own enemy stats, palettes, timers, immunities and phase rules. System reduced motion keeps a static resting pose during combat.

An isolated [Crypt Pikeman sprite rehearsal](https://girianshiido.github.io/hollow-oath/?sprite-test=pikeman) repeats the same monster 32 times using standing, attack and hit frames. It has no saved progression or rewards. Its options offer original-image comparison, pause, half speed, still-frame inspection and effect visibility. The campaign uses the newer six-pose version. See [frame assets and image prompts](SPRITE_REHEARSAL.md).

## Run locally

Install Node.js 22.18 or later. In this directory:

```sh
pnpm install --frozen-lockfile
pnpm dev
```

The development server prints a local URL. For a production build and a preview of the installed game:

```sh
pnpm test
pnpm build
pnpm preview
```

The production build also writes `release/Hollow-Oath.html`, a self-contained edition you can open directly in a desktop browser. It contains the game and all its art.

Publish the contents of `dist/` on a static HTTPS host, including GitHub Pages. Relative asset URLs and the service worker support hosting at a repository subpath. Offline play becomes available after the service worker finishes downloading the game. The pause menu reports the offline cache state. Use **Check for updates** on the title screen or in Options to download a new release, then **Install update** to save the current game and reload. Publishing a new release preserves the local files on the same web address.

GitHub Actions builds and deploys the game after each push to `main`. The repository's Pages publishing source is set to **GitHub Actions**.

The manifest has the unique application identity `/hollow-oath/` so it cannot collide with other games on the same GitHub Pages origin. The title screen and Options include **Install game**. On Android/desktop, it uses the browser’s native installation dialog when available, with manual instructions as a fallback. On iPhone/iPad, it explains Safari → Share → Add to Home Screen (and Open as Web App if shown). The button hides in standalone mode or after an installation event. It does not claim success until the browser reports installation. Installation availability and confirmation remain controlled by the browser. Chrome’s manual menu may say Install and create shortcut → Install or Add to Home screen, depending on its version. Existing players can export a save in Options and import it through Load Game if the installed app has separate storage (notably on iOS).

## Implementation

`src/content.ts` defines class growth, spells, encounters and gear. `src/engine.ts` handles battle timing, rewards and wave transitions. `src/saves.ts` validates and reads versioned saves. `src/main.ts` and `src/style.css` implement the screens and controls. `src/graphics.ts` draws combat effects on a Canvas overlay. `scripts/build-sw.mjs` creates a content-versioned offline cache. See [ART.md](ART.md) for the illustration prompts.

## Tactical regression checks

`pnpm test` checks combat clocks, multi-phase seals, limited boss recovery, Aegis charges, ten-level upgrades and legacy-save migration. Run `node scripts/simulate-tactics.mjs` for deterministic full-campaign tactical simulations with all four classes. These use an automated strategy and are not human completion-time estimates. `node scripts/benchmark-encounters.mjs` measures retaliation and hit counts for fixed level/wave/equipment scenarios. Ordinary enemies gain up to 30% additional HP progressively from wave 4; their strength depends on their wave, never the hero’s level.

Version-nine saves track cumulative Essence earnings, including repeated marked encounters. Earlier saves retain their Essence balance, learned spell levels, gold and equipment. Existing upgrades keep their original purchase cost; the new prices apply to future purchases only.

## Permanent fifth spell

All powers use one hero action to activate, then select steel. They cannot stack or refresh active charges. Changing action or reading menus keeps charges. Ordinary encounters keep remaining charges; a new wave or retry clears them. They never bypass seals, immunity or weapon-rank penalties.

| Power | Level 1 | Level 10 | Activation MP, levels 1 → 10 |
| --- | --- | --- | --- |
| Aegis | −30% damage / 5 incoming hits | −45% / 8 incoming hits | 8 → 19 |
| Haste | +35% Speed / 8 hero actions | +57.5% / 11 hero actions | 9 → 20 |
| Arcane Surge | +45% spell power / 4 offensive spells, +2 MP each | +85.5% / 7 offensive spells, +4 MP each | 10 → 21 |
| Battle Fury | +40% steel power / 5 steel attempts | +76% / 8 steel attempts | 9 → 20 |

Arcane Surge leaves Mend unchanged. Empowered offensive attempts still spend their additional MP and charges when guarded or immune. Haste changes only the hero clock. The active effect records the rank at activation, so upgrades apply to the next cast. Workshop upgrades use the same increasing Essence prices as other spells. Only the chosen power appears in combat and the Workshop.

Version-ten saves preserve pending interludes, the permanent choice and active effects. Versions 1–9 retain names, identity, currencies, gear, upgrades and achievement history. Old Aegis levels are held until selection, then transferred to the chosen spell. Its former 5-Essence learning fee is refunded once. An advanced unfinished save opens the choice before combat or recovery camp resumes. Earlier saves keep the fifth slot empty until Chapter I is completed.

Run `node scripts/simulate-tactics.mjs --road-choices --all-powers` for all sixteen class/power campaign simulations. These are automated tactical runs, not estimates of human completion times.
