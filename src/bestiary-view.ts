import type {Discovery} from './discoveries.ts';
import {CORE_SPELL_IDS, SPELLS, spellCost, encounter} from './content.ts';
import {type BattleEvent} from './engine.ts';
import {Effects, showPlayerHeal, strikeColor} from './graphics.ts';
import {icon} from './icons.ts';
import {playSound, setMusic, stopSounds, unlockAudio} from './audio.ts';
import {Atmosphere} from './scenery.ts';
import {CreatureSheets, movement, paintCell} from './creature-art.ts';
import {roster, POSES, PoseClock, previewBattle, SUBJECTS, type Pose} from './bestiary.ts';

const actions = ['steel', ...CORE_SPELL_IDS] as const;
const button = (cmd:string, label:string, symbol:string) =>
  `<button class="round" data-demo="${cmd}" aria-label="${label}">${icon(symbol)}</button>`;

interface Collection {list:Discovery[]; index:number; exit:(key:string)=>void}

/** Isolated practice with either the developer showcase or a list of discoveries. */
export async function mountBestiary(app:HTMLDivElement, art:(name:string)=>string,full=false,collection?:Collection) {
  const subjects=collection?.list.map(e=>e.forms[0]!) ?? (full?roster():SUBJECTS);
  const lifecycle=new AbortController();
  const {signal}=lifecycle;
  document.title = 'Hollow Oath · The Living Bestiary';
  const get = <T extends HTMLElement = HTMLElement>(id:string) => document.getElementById(id) as T;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  app.innerHTML = `<main class="frame arena bestiary" tabindex="-1">
    <div class="world"><canvas id="weather" aria-hidden="true"></canvas></div>
    <header class="battle-head">${button('exit',collection?'Back to bestiary':'Return to title','back')}
      <div class="wave-title"><span class="kicker">${collection?'Field notes':'Hollow Oath · Preview'}</span><strong>The Living Bestiary</strong></div>
      ${button('options','Preview options','dots')}</header>
    ${collection?`<div class="variant-bar"><span id="demo-region"></span><button data-demo="variant" hidden></button></div>`:''}
    <section class="vitals" ${collection?'hidden':''}>
      <div class="identity"><span>Vanguard · LV 12</span><span>Practice wave</span></div>
      ${['hp','mp'].map(key=>`<div class="meter-row"><span>${key.toUpperCase()}</span><div class="meter ${key}"><i id="demo-${key}"></i></div><b id="demo-${key}-text"></b></div>`).join('')}
    </section>
    <section class="enemy-header">
      ${button('previous','Previous creature','back')}
      <div><span class="kicker" id="demo-count">Preparing the wave</span>
      <h1 id="demo-name">Briar Abbey</h1><div class="enemy-meter meter"><i id="demo-life"></i></div></div>
      ${button('next','Next creature','next')}
    </section>
    <div class="battle-art">
      <div class="ground"></div><div class="enemy-figure" id="demo-stage">
        <canvas id="demo-sprite" width="544" height="544" role="img"></canvas>
      </div>
      <canvas id="demo-fx" aria-hidden="true"></canvas><div id="demo-numbers" aria-hidden="true"></div>
    </div>
    <footer class="battle-foot">
      <div id="demo-caption" class="combat-line">Loading illustrations…</div>
      <nav class="demo-tools" aria-label="Playback">
        <button data-demo="pause">Pause</button>
        <button data-demo="slow" aria-pressed="false">½ speed</button>
        <button data-demo="original" aria-pressed="false">Original</button>
      </nav>
      <div class="combat-controls" id="demo-actions" role="group" aria-label="Combat actions">
      ${actions.map(id=>`<button class="combat-button" data-demo="action" data-spell="${id}" style="--spell:${id==='steel'?'#edc887':SPELLS[id].color}" aria-label="${id==='steel'?'Steel':SPELLS[id].name}">${icon(id)}<small>${id==='steel'?'ATK':spellCost(id,1)+' MP'}</small></button>`).join('')}
      <button class="combat-button" data-demo="effects" aria-pressed="true" aria-label="Weapon and spell effects">${icon('mark')}<small>FX</small></button></div>
      <div class="demo-stills" id="demo-stills" hidden></div>
    </footer>
  </main>
  <dialog class="sheet" id="demo-menu" aria-labelledby="demo-heading"><div class="sheet-inner">
    <header><div><p class="kicker">Practice wave</p><h2 id="demo-heading">The Living Bestiary</h2></div>${button('close','Close','close')}</header>
    <p class="sheet-foot">${collection?'Choose a discovery to replay its fight. Switch variants above the name.':'Choose a creature to restart its fight. Your HP and MP refill between encounters.'} Practice leaves your saves and achievements unchanged.</p>
    ${collection?'':`<a class="text-action" href="?sprite-test=${full?'bestiary':'all'}">${full?'Original four fights':'Browse all 64 creatures'}</a>`}
    <div class="options-list" id="demo-list"></div>
    <p class="sheet-foot">Pause to inspect each pose. Original shows the original single illustration. Switch FX off for a clear view of the animation.</p>
    <button class="text-action" data-demo="exit">${collection?'Back to bestiary':'Return to title'}</button>
  </div></dialog>`;
  const root = app.querySelector('main')!;
  const toggle = (id:string) => app.querySelector<HTMLButtonElement>(`[data-demo="${id}"]`)!;
  const canvas = get<HTMLCanvasElement>('demo-sprite');
  const stage = get('demo-stage'), caption = get('demo-caption'), dialog = get<HTMLDialogElement>('demo-menu');
  const numbers = get('demo-numbers'), stills = get('demo-stills'), toolbar = get('demo-actions');
  const fx = new Effects(get<HTMLCanvasElement>('demo-fx'),'vanguard');
  const sky = new Atmosphere(get<HTMLCanvasElement>('weather'));
  const all = subjects.map(s => encounter(s.wave,s.step));
  get('demo-list').innerHTML = all.map((foe,i)=>`<button class="secondary wide" data-demo="jump" data-index="${i}">${i+1} · ${foe.name} ${icon('next')}</button>`).join('');
  const sheets=new CreatureSheets(art);
  let images=new Map<string,HTMLImageElement>(), request=0;
  let variant=0, index=0, subject=subjects[0]!, clock=new PoseClock();
  let battle=previewBattle(subject, event);
  let slow=false, original=false, effects=true, ready=false, paused=false;
  let weatherTime=0, manual:Pose|null=null, last=0, raf=0, drawn='', hudAt=-100, shown='';

  function pop(text:string,color:string,lane:string){
    const node=document.createElement('span');
    node.className='float '+lane;
    node.style.color=color;
    node.textContent=text;
    numbers.querySelector('.'+lane)?.remove();
    numbers.append(node);
    window.setTimeout(()=>node.remove(),slow?1600:800);
  }
  function event(e:BattleEvent){
    clock.react(e);
    const paint=effects && !reduced.matches;
    if(e.type==='hit'){
      void playSound(e.strike);
      if(paint)fx.add(e.strike,clock.time);
      if(effects)pop('−'+e.damage,strikeColor(e.strike),'outgoing');
    }else if(e.type==='hurt'){
      const spell=e.move==='ember'||e.move==='storm'||e.move==='rime'?e.move:null;
      void playSound(spell??'hurt');
      if(paint)fx.add(spell ? 'enemy-'+spell as 'enemy-ember'|'enemy-rime'|'enemy-storm' : 'hurt',clock.time);
      if(effects)pop('−'+e.damage+' HP',spell?'#e6adff':'#ff9584','player-damage');
    }else if(e.type==='heal'){
      void playSound('heal');
      if(collection && effects)pop('+'+e.amount+' HP','#9effc1','player-damage');
      else showPlayerHeal(get('demo-hp'),String(e.amount),paint);
    }
  }
  function clearEffects(){
    numbers.replaceChildren();
    fx.draw(Infinity);
    root.querySelectorAll('.player-heal,.heal-glow').forEach(el=>el.remove());
  }
  function playbackControls(){
    toggle('pause').textContent=paused?'Resume':'Pause';
    stills.hidden=!paused||original;
    toolbar.hidden=paused&&!original;
  }
  async function select(next:number,form=0){
    const token=++request;
    ready=false;
    index=(next+subjects.length)%subjects.length;
    caption.textContent='Loading illustrations…';
    const frames=await sheets.prepare(all[index]!.art,all[(index+1)%all.length]!.art,true);
    if(request!==token||signal.aborted)return;
    images=frames;
    ready=true;
    const forms=collection?.list[index]?.forms;
    variant=forms?form%forms.length:0;
    subject=forms?.[variant]??subjects[index]!;
    if(forms){
      get('demo-region').textContent='Wave '+subject.wave+' · Encounter '+subject.step;
      toggle('variant').hidden=forms.length<2;
      toggle('variant').textContent='Variant '+(variant+1)+' / '+forms.length+' ›';
    }
    clock=new PoseClock();
    battle=previewBattle(subject,event);
    clearEffects();
    last=0; drawn=''; shown=''; hudAt=-100; manual=null; paused=false;
    playbackControls();
    const foe=battle.foe;
    get('demo-count').textContent=(foe.boss?'Boss':'Encounter')+' · '+String(index+1).padStart(2,'0')+' / '+String(subjects.length).padStart(2,'0');
    get('demo-name').textContent=foe.name;
    canvas.setAttribute('aria-label',foe.name);
    canvas.style.setProperty('--hue',(collection?foe.hue:0)+'deg');
    sky.enter(subject.sky,art);
    setMusic(collection?'title':foe.boss?'chapter':'battle');
    stills.innerHTML=POSES.slice(0,foe.boss?(foe.art==='boss-1'?7:8):6).map((p,n)=>`<button data-demo="pose" data-pose="${p}" title="${p}" aria-label="${p}">${n+1}</button>`).join('');
    render();
  }
  function paint(pose:Pose){
    const key=original?'Original':pose;
    if(drawn===key)return;
    drawn=key;
    paintCell(canvas,images,battle.foe.art,key);
  }
  function render(){
    const {foe,run,player}=battle;
    const pose=manual??clock.pose(battle);
    paint(pose);
    movement(canvas,foe.art,clock,!manual&&!reduced.matches,original);
    canvas.style.opacity=String(manual?1:clock.opacity);
    if(pose!==shown||clock.time-hudAt>=60||!last){
      hudAt=clock.time; shown=pose;
      for(const k of ['hp','mp'] as const){
        get('demo-'+k).style.width=(100*run[k]/player[k])+'%';
        get('demo-'+k+'-text').textContent=Math.floor(run[k])+' / '+player[k];
      }
      get('demo-life').style.width=(100*run.foeHp/foe.hp)+'%';
      const desc=pose==='Weakened'?'Weakened':pose==='Invocation'?'Invocation':pose==='Fallen'?'Defeated':pose==='Windup'?'Preparing':pose==='Attack'?(foe.arcane?'Casting':'Attacking'):pose==='Recoil'?'Hit':'At rest';
      const label=original?'Original artwork':manual?'Pose '+(POSES.indexOf(manual)+1)+' · '+manual:paused?'Paused · '+pose:desc;
      if(caption.textContent!==label)caption.textContent=label;
      for(const b of toolbar.querySelectorAll<HTMLButtonElement>('[data-spell]')){
        b.setAttribute('aria-pressed',String(b.dataset.spell===(run.mode==='steel'?'steel':run.spell)));
      }
    }
    if(paused)for(const b of stills.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.pose===pose));
  }
  function close(){dialog.close(); last=0;}
  function leave(){
    if(!collection){
      const url=new URL(location.href);
      url.searchParams.delete('sprite-test');
      location.assign(url.href);
      return;
    }
    lifecycle.abort();
    cancelAnimationFrame(raf);
    observer.disconnect();
    sky.dispose();
    fx.dispose();
    stopSounds();
    collection.exit(all[index]!.art);
  }
  app.addEventListener('click',e=>{
    const b=(e.target as Element).closest<HTMLButtonElement>('[data-demo]');
    if(!b)return;
    if(b.dataset.demo==='exit'){leave();return;}
    if(!ready)return;
    void unlockAudio();
    switch(b.dataset.demo){
      case 'options':stopSounds();dialog.showModal();return;
      case 'close':close();break;
      case 'jump':close();select(Number(b.dataset.index));return;
      case 'variant':select(index,variant+1);return;
      case 'previous':select(index-1);return;
      case 'next':select(index+1);return;
      case 'pause':paused=!paused;manual=null;if(paused){stopSounds();clearEffects();}break;
      case 'pose':manual=b.dataset.pose as Pose;break;
      case 'slow':slow=!slow;b.setAttribute('aria-pressed',String(slow));root.classList.toggle('half-speed',slow);break;
      case 'original':original=!original;b.setAttribute('aria-pressed',String(original));break;
      case 'effects':effects=!effects;b.setAttribute('aria-pressed',String(effects));clearEffects();break;
      case 'action':{
        const id=b.dataset.spell as typeof actions[number];
        if(id==='steel')battle.run.mode='steel';
        else{battle.run.spell=id;battle.run.mode='magic';}
        break;
      }
    }
    last=0;
    playbackControls();
    render();
  },{signal});
  window.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!dialog.open)leave();
  },{signal});
  const fit=()=>{
    const size=Math.min(stage.clientWidth,stage.clientHeight);
    canvas.style.width=canvas.style.height=size+'px';
  };
  const observer=new ResizeObserver(fit);
  observer.observe(stage);fit();
  root.focus();
  await select(collection?.index??0);
  if(signal.aborted)return;
  function frame(now:number){
    raf=requestAnimationFrame(frame);
    if(!ready||paused||dialog.open||document.hidden){last=0;return;}
    const ms=last?Math.min(125,now-last)*(slow?.5:1):0;
    last=now;
    clock.advance(ms);
    if(!Number.isFinite(clock.deathAt))battle.tick(ms/1000);
    if(clock.finished){if(collection)select(index,variant);else select(index+1);return;}
    weatherTime+=ms;
    if(!reduced.matches)sky.draw(weatherTime);
    fx.draw(clock.time);
    render();
  }
  dialog.addEventListener('close',()=>{last=0;});
  document.addEventListener('visibilitychange',()=>{last=0;},{signal});
  window.addEventListener('pagehide',()=>{cancelAnimationFrame(raf);stopSounds();},{signal});
  window.addEventListener('pageshow',e=>{if(e.persisted){last=0;raf=requestAnimationFrame(frame);}},{signal});
  raf=requestAnimationFrame(frame);
}
