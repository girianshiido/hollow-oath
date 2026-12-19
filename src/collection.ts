import {encounter} from './content.ts';
import type {Discovery} from './discoveries.ts';
import {icon} from './icons.ts';

export function libraryHeader(title:string,subtitle:string) {
  return `<header class="library-head">
    <button class="round" data-action="title" aria-label="Return to title">${icon('back')}</button>
    <div><p class="kicker">${subtitle}</p><h1>${title}</h1></div>
    ${icon('mark')}
  </header>`;
}

export function showCollection(root:HTMLElement,art:(name:string)=>string,entries:Discovery[],
  filter:string,focus:string,open:(index:number,filter:string)=>void){
  const bosses=entries.filter(e=>e.boss).length;
  root.innerHTML=libraryHeader('Bestiary','Hollow Oath · Field notes')+`
    <nav class="shelves" aria-label="Creature types">
      <button data-filter="all">All <b>${entries.length}/64</b></button>
      <button data-filter="foe">Monsters <b>${entries.length-bosses}/32</b></button>
      <button data-filter="boss">Bosses <b>${bosses}/32</b></button>
    </nav>
    <p class="library-note">Discoveries from all adventures on this device.</p>
    <div class="specimens"></div>`;
  const grid=root.querySelector<HTMLElement>('.specimens')!;
  function render(){
    for(const b of root.querySelectorAll<HTMLButtonElement>('[data-filter]'))
      b.setAttribute('aria-pressed',String(filter===b.dataset.filter));
    const list=entries.filter(e=>filter==='all'||e.boss===(filter==='boss'));
    grid.innerHTML=list.map(({art:key,boss,forms},i)=>{
      const first=forms[0]!, foe=encounter(first.wave,first.step);
      return `<button data-entry="${key}" data-index="${i}" class="specimen ${boss?'guardian':''}">
        <span class="kicker">${boss?'Boss':'Wave'} ${String(first.wave).padStart(2,'0')}</span>
        <img loading="lazy" src="${art(key)}" alt="" style="filter:hue-rotate(${foe.hue}deg)">
        <strong>${foe.name}</strong>
        <small>${forms.length>1?forms.length+' variants':'View poses'} ${icon('next')}</small>
      </button>`;
    }).join('') || `<div class="library-empty">${icon('book')}
       <h2>${filter==='boss'?'No bosses encountered':'The first page awaits'}</h2>
       <p>${filter==='boss'?'Reach the last encounter of a wave to discover its guardian.':'Enter a battle to record a creature here. You do not have to defeat it.'}</p>
       <button class="secondary" data-action="title">Return to title ${icon('back')}</button></div>`;
  }
  render();
  if(focus){
    const card=grid.querySelector<HTMLButtonElement>(`[data-entry="${focus}"]`);
    card?.focus({preventScroll:true});
    card?.scrollIntoView({block:'center'});
  }
  root.addEventListener('click',event=>{
    const button=(event.target as Element).closest('button');
    if(button?.dataset.filter){filter=button.dataset.filter;render();}
    if(button?.dataset.entry)open(Number(button.dataset.index),filter);
  });
}
