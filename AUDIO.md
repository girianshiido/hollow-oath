# Sound credits

The following OpenGameArt sounds are used under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

| Hollow Oath cues | Source | Artist |
| --- | --- | --- |
| Three sword strikes, blocked strike and defeat | [20 Sword Sound Effects (Attacks and Clashes)](https://opengameart.org/content/20-sword-sound-effects-attacks-and-clashes) | StarNinjas |
| Ember Bolt | [Fireball](https://lpc.opengameart.org/content/fireball-1) | Julien Matthey |
| Rime Lance and seal break | [Ice spells](https://lpc.opengameart.org/content/ice-spells) | bart |
| Storm Sigil | [Spell sounds](https://lpc.opengameart.org/content/spell-sounds) | Augmentality (Brandon Morris) |
| Mend | [Cure Magic](https://opengameart.org/content/cure-magic) | Someoneman |
| Incoming hit and reward | [Rpg Sound Effect Pack](https://opengameart.org/content/rpg-sound-effect-pack) | Delta12 Studio |

Cues were edited for timing and levels, with EQ and pitch adjustments as needed. The game includes twelve short Ogg Vorbis files, with matching AAC encodes for older Safari versions. The offline cache and portable HTML include the sound effects.

## Original score

Ten original instrumental pieces were rendered from the MIDI scores in `music/` using FluidSynth 2.6 and the local `MuseScore_General_HQ.sf2` soundfont. The stereo masters run at 48 kHz. The game uses Ogg Vorbis, with AAC versions for browsers that cannot decode Ogg.

| Scene | Piece | Playback |
| --- | --- | --- |
| Title | When the Bells Remember | 116 seconds. Piano, bells, English horn, strings and choir, with a fade before the restart. |
| Waves 1–8 | Beneath the Briars | 3:33.33 · D minor · 4/4. Horn calls and answering strings. |
| Waves 9–16 | The Glass Procession | 3:12.00 · C minor · 6/8. Piano, celesta and harp. |
| Waves 17–24 | A Hunt in Seven Shadows | 3:26.77 · E minor · 7/8. Clarinet with plucked strings, grouped 3+2+2. |
| Waves 25–32 | No Crown Endures | 3:16.92 · D minor · 4/4. Low brass, bells and choir, with themes from the title and first region. |
| Chapter guardians, waves 4–28 | The Iron Litany | 1:42 · G minor · 4/4. Horn calls, cellos, drums and choir. A six-second fanfare precedes a 96-second loop. |
| Final guardian, wave 32 | The Last Unbinding | 2:06.67 · D minor · 12/8. The title motif passes from strings to horns and piano. A 6.67-second fanfare precedes a two-minute loop. |
| Chronicle and awakening | Ink on Still Water | 54 seconds · F major · 6/8. Piano, English horn and flute over a harp pattern. Continuous loop. |
| Defeat | A Place by the Embers | 1:10.59 · D minor · 3/4. Piano and cello with low strings and a solitary bell. Fades before restarting. |
| Epilogue and ending | The Bells of Home | 2:26.31 · D major · 4/4. The opening call returns in major, grows into a full orchestral statement, then fades back to piano. |

## Scene music

Run `python3 scripts/compose_scenes.py` to recreate the five editable MIDI scores above. Then run `python3 scripts/render-scenes.py stems` and `python3 scripts/render-scenes.py mix` with the field score dependencies below. The mixer writes stereo game files to `public/audio`, listening copies to `release/Scenes` and measurements to `music/scene-report.json`. Earlier MIDI scores and their scripts are retained for reference. The older render scripts would overwrite the current game files.

For each continuous loop, FluidSynth plays through the return into the next phrase. The mixer blends the first 400 ms after that return into the equivalent opening passage. Web Audio loops half a second inside the matching passages, clear of encoder padding. The two fanfares only play on entry. The defeat and ending cues have seven-second fades and restart from the beginning. The prologue remains silent. The ending cue continues from the victory epilogue through The End.

## Field music

The approved title score is in `music/when-the-bells-remember.mid`. For the four field themes, run `python3 scripts/compose_battles.py`, then `python3 scripts/render-battles.py stems` and `python3 scripts/render-battles.py mix` on the production Mac. The renderer uses numpy, FluidSynth, the HQ SoundFont (override with HOLLOW_FONT), FFmpeg, a C compiler and libsndfile. Render intermediates and one-cycle MP3 listening copies go in `release/Combat`.

The mix uses the second of two continuous passes, overlapping the final 60 ms with the lead-in to that pass. The encoded cue contains a further half second of the same music. Web Audio wraps 250 ms inside that repeated audio to the corresponding point 250 ms into the cue, keeping codec padding out of the loop. The cycle duration is the number of frames in `music/battle-report.json` divided by 48,000. Each mix targets −16.3 LUFS. In the same play session, returning from a Chronicle, defeat or chapter boss resumes the field cue if the region is unchanged. Returning to the title clears the music position.
