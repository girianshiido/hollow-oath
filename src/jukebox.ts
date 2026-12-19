import {audioSettings,configureAudio,musicPosition,playlistMode,setMusic,unlockAudio,type MusicScene} from './audio.ts';
import {libraryHeader} from './collection.ts';
import {icon} from './icons.ts';

const tracks=[
  ['title','When the Bells Remember','Title','title'],
  ['battle','Beneath the Briars','Waves 1–8','arena-0'],
  ['battle2','The Glass Procession','Waves 9–16','arena-2'],
  ['battle3','A Hunt in Seven Shadows','Waves 17–24','fen'],
  ['battle4','No Crown Endures','Waves 25–32','arena-3'],
  ['chapter','The Iron Litany','Chapter guardians','caldera'],
  ['final','The Last Unbinding','Final guardian','throne'],
  ['interlude','Ink on Still Water','Chronicle','road-mirror'],
  ['defeat','A Place by the Embers','Recovery camp','road-forge'],
  ['ending','The Bells of Home','Epilogue','road-garden']
] as const satisfies readonly (readonly [MusicScene,string,string,string])[];

const time=(s:number)=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');
const num=(n:number)=>String(n+1).padStart(2,'0');

export function showJukebox(root:HTMLElement,art:(name:string)=>string){
  const get=<T extends HTMLElement=HTMLElement>(selector:string)=>root.querySelector<T>(selector)!;
  const button=(cmd:string,label:string)=>`<button class="round" data-player="${cmd}" aria-label="${label}">${icon(cmd)}</button>`;
  root.innerHTML=libraryHeader('Jukebox','Hollow Oath · Original score')+`
    <div class="record-player">
      <section class="deck">
        <div class="sleeve">
          <div class="kicker" id="track-scene"></div>
          <h2 id="track-name" aria-live="polite"></h2>
        </div>
        <div class="playhead"><span id="elapsed"></span><input aria-label="Seek" id="seek" type="range" min="0" step=".1" value="0"><span id="length"></span></div>
        <div class="transport">
          ${button('previous','Previous track')}${button('play','Play')}${button('skip','Next track')}
          ${button('repeat','Repeat current track')}
        </div>
        <div class="playhead volume"><label for="level">Music</label><input id="level" type="range" min="0" max="100" value="${audioSettings().musicVolume}"><output for="level"></output></div>
        <p id="play-state" role="status"></p>
      </section>
      <nav class="playlist" aria-label="Soundtrack">
        ${tracks.map(([,name,where],i)=>`<button data-track="${i}"><span>${num(i)}</span><strong>${name}<small>${where}</small></strong>${icon('music')}</button>`).join('')}
      </nav>
    </div>`;
  const play=get<HTMLButtonElement>('[data-player=play]'),repeat=get('[data-player=repeat]');
  const seek=get<HTMLInputElement>('#seek'), volume=get<HTMLInputElement>('#level');
  let i=0,paused=audioSettings().muted||!audioSettings().musicVolume,loop=false;
  let offset=0,duration=0,seeking=false,loadTimer=0;
  if(paused)setMusic('silent');
  const advance=()=>choose(i+1);
  playlistMode(advance);

  function update(){
    const pos=musicPosition();
    if(!paused && !loadTimer && pos.duration && !seeking){
      offset=pos.offset;
      duration=pos.duration;
    }
    const muted=audioSettings().muted||!audioSettings().musicVolume;
    const label=muted?'Enable sound':paused?'Play':pos.failed?'Retry':'Pause';
    if(play.getAttribute('aria-label')!==label){
      play.setAttribute('aria-label',label);
      play.innerHTML=icon(label==='Pause'?'pause':'play');
    }
    const status=muted?'Sound off · Tap play to enable':pos.failed?'Track unavailable · Tap to retry':paused?'Paused':
      !pos.duration||loadTimer?'Loading…':loop?'Repeating this track':'Playing all tracks';
    const state=get('#play-state');
    if(state.textContent!==status)state.textContent=status;
    get('output').textContent=volume.value+'%';
    if(!seeking){
      seek.disabled=!duration;
      seek.max=String(duration);
      seek.value=String(offset);
      get('#elapsed').textContent=time(offset);
      get('#length').textContent=duration?time(duration):'–:––';
    }
  }
  function display(){
    const [,name,where,cover]=tracks[i]!;
    get('.sleeve').style.backgroundPosition=i===0?'center 8%':'center 45%';
    get('.sleeve').style.setProperty('--sleeve',`url("${art(cover)}")`);
    get('#track-name').textContent=name;
    get('#track-scene').textContent=num(i)+' · '+where;
    repeat.setAttribute('aria-pressed',String(loop));
    for(const row of root.querySelectorAll<HTMLButtonElement>('[data-track]')){
      row.setAttribute('aria-current',String(Number(row.dataset.track)===i));
      if(row.getAttribute('aria-current')==='true')row.scrollIntoView({block:'nearest'});
    }
    update();
  }
  function start(delay=0){
    clearTimeout(loadTimer);
    loadTimer=0;
    paused=false;
    const playNow=()=>{loadTimer=0;setMusic(tracks[i]![0],offset);};
    if(delay){
      setMusic('silent');
      loadTimer=window.setTimeout(playNow,delay);
    }else playNow();
    void unlockAudio();
  }
  function choose(index:number){
    i=(index+tracks.length)%tracks.length;
    offset=duration=0;
    seeking=false;
    start(100);
    display();
  }
  function pause(){
    if(!loadTimer)offset=musicPosition().offset;
    clearTimeout(loadTimer);
    loadTimer=0;
    paused=true;
    setMusic('silent');
  }
  root.addEventListener('click',event=>{
    const b=(event.target as Element).closest('button');
    if(!b)return;
    const {player,track}=b.dataset;
    if(track!==undefined){choose(Number(track));return;}
    if(player==='previous')choose(i-1);
    if(player==='skip')choose(i+1);
    if(player==='repeat'){loop=!loop;playlistMode(loop?undefined:advance);repeat.setAttribute('aria-pressed',String(loop));}
    if(player==='play'){
      const {muted,musicVolume,effectsVolume}=audioSettings();
      if(muted||!musicVolume){
        volume.value=String(musicVolume||60);
        configureAudio(false,volume.valueAsNumber,effectsVolume);
        start();
      }else if(paused||musicPosition().failed)start();
      else pause();
    }
    update();
  });
  volume.addEventListener('input',()=>{
    const level=volume.valueAsNumber;
    if(!level&&!paused)pause();
    configureAudio(audioSettings().muted,level,audioSettings().effectsVolume);
    update();
  });
  seek.addEventListener('input',()=>{seeking=true;get('#elapsed').textContent=time(seek.valueAsNumber);});
  seek.addEventListener('change',()=>{
    seeking=false;
    offset=Math.min(seek.valueAsNumber,Math.max(0,duration-.2));
    if(!paused)start();
    update();
  });
  display();
  const timer=window.setInterval(update,200);
  return ()=>{clearInterval(timer);clearTimeout(loadTimer);setMusic('silent');playlistMode();};
}
