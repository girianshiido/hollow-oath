import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {arenaMusic,fieldMusic,sceneMusic} from '../src/score.ts';
import {encounter} from '../src/content.ts';

test('Each pair of chapters has one continuous score, with guardian and camp overrides', () => {
  for (let wave = 1; wave <= 32; wave++) {
    const field = ['battle','battle2','battle3','battle4'][Math.floor((wave-1)/8)];
    for (let step = 1; step <= 32; step++) {
      const {chapter} = encounter(wave, step);
      const combat = chapter ? (wave === 32 ? 'final' : 'chapter') : field;
      assert.equal(arenaMusic({wave, phase:'fight'}, chapter), combat);
      assert.equal(arenaMusic({wave, phase:'fallen'}, chapter), 'defeat');
      assert.equal(arenaMusic({wave, phase:'clear'}, chapter), chapter ? 'interlude' : field);
    }
  }
  assert.equal(arenaMusic({wave:32,phase:'victory'},true),'ending');
});

test('Loop markers match four full rendered scores and their mobile fallback files', () => {
  const report = JSON.parse(readFileSync(new URL('../music/battle-report.json', import.meta.url)));
  assert.equal(report.length,4);
  const files = new Set();
  for (const [i,track] of Object.values(fieldMusic).entries()) {
    assert.equal(track.loopStart,.25);
    assert.equal(Math.round((track.loopEnd-track.loopStart)*48000),report[i].frames);
    assert.ok(track.loopEnd>180 && track.loopEnd<241);
    files.add(track.file);
    for(const ext of ['ogg','m4a']){
      const data = readFileSync(new URL('../public/audio/'+track.file+'.'+ext,import.meta.url));
      assert.ok(data.length>1000000);
      assert.equal(ext==='ogg'?data.toString('ascii',0,4):data.toString('ascii',4,8),ext==='ogg'?'OggS':'ftyp');
      const measured=report[i].audio[ext];
      assert.ok(measured.jump<.06 && measured.spliceRms>.001 && measured.truePeak < -1);
    }
  }
  assert.equal(files.size,4);
});

test('Guardian fanfares play once, Chronicles loop and resolved cadences fade before restarting', () => {
  const report = JSON.parse(readFileSync(new URL('../music/scene-report.json', import.meta.url)));
  assert.equal(report.length, 5);
  for (const [name, cue] of Object.entries(sceneMusic)) {
    const data = report.find(row => row.file === cue.file);
    assert.equal(data.sampleRate, 48000);
    const slug = data.title.toLowerCase().replaceAll(' ', '-');
    const midi = readFileSync(new URL('../music/'+slug+'.mid', import.meta.url));
    assert.equal(midi.readUInt16BE(10), data.parts + 1);
    for (const ext of ['ogg', 'm4a']) {
      const file = readFileSync(new URL('../public/audio/'+cue.file+'.'+ext, import.meta.url));
      assert.ok(file.length > 500000);
      const measured = data.audio[ext];
      assert.ok(measured.truePeak < -1);
      if (['defeat','ending'].includes(name)) {
        assert.equal(data.introFrames, null);
        assert.equal(cue.loopStart, undefined);
        assert.ok(measured.tailPeak < .001);
      } else {
        assert.equal(Math.round((cue.loopStart-.5)*48000), data.introFrames);
        assert.equal(Math.round((cue.loopEnd-.5)*48000), data.frames);
        assert.equal(cue.loopStart > 5, name !== 'interlude');
        assert.ok(measured.jump < .06 && measured.spliceRms > .001);
      }
    }
  }
});
