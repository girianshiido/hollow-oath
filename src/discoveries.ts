import {encounter, ENCOUNTER_COUNT, WAVE_COUNT} from './content.ts';
import {sheetFor, type Subject} from './bestiary.ts';

export interface Discovery {
  art:string;
  boss:boolean;
  forms:Subject[];
}

export function discoveries(last:number):Discovery[] {
  const entries=new Map<string,Discovery>();
  const seen=new Set<string>();
  for(let n=0;n<Math.min(last,WAVE_COUNT*ENCOUNTER_COUNT);n++){
    const wave=1+Math.floor(n/ENCOUNTER_COUNT), step=1+n%ENCOUNTER_COUNT;
    const {art,boss,hue,arcane}=encounter(wave,step);
    const key=art+':'+hue;
    if(seen.has(key))continue;
    seen.add(key);
    const entry=entries.get(art)??{art,boss,forms:[] as Subject[]};
    entry.forms.push({wave,step,sky:wave,sheet:sheetFor(art),hp:boss?535:300,speed:boss?.76:.66,
      moves:boss?['steel','storm','steel','ember']:arcane?['ember','rime','storm']:['steel','heavy','steel']});
    entries.set(art,entry);
  }
  return [...entries.values()];
}
