import {cellFor, sheetFor, type Pose, PoseClock} from './bestiary.ts';
import type {Battle} from './engine.ts';

type Art = (name:string)=>string;
type Frames = Map<string,HTMLImageElement>;

// Only keep the current fight and its successor decoded, including in the gallery.
export class CreatureSheets {
  private cache = new Map<string, Promise<HTMLImageElement>>();
  private art:Art;
  constructor(art:Art){this.art=art;}

  private load(name:string) {
    const cached=this.cache.get(name);
    if(cached)return cached;
    const image=new Image();
    image.src=this.art(name);
    const loading=image.decode().then(()=>image);
    this.cache.set(name,loading);
    return loading;
  }

  async prepare(key:string,next?:string,compare=false) {
    const names=(art:string)=>{
      const sheet=sheetFor(art);
      return [sheet,...(sheet==='demo-crown'?['demo-fallen']:[]),...(compare?[art]:[])];
    };
    const active=names(key), pending=next?names(next):[];
    for(const k of this.cache.keys())if(!active.includes(k)&&!pending.includes(k))this.cache.delete(k);
    const ready=Promise.all(active.map(async name=>[name,await this.load(name)] as const));
    for(const k of pending)void this.load(k).catch(()=>this.cache.delete(k));
    try {return new Map(await ready);}
    catch {
      // A missing sheet must never prevent combat or leave the chapter curtain up.
      const fallback:Frames=new Map();
      try {fallback.set(key,await this.load(key));}catch { /* Both versions unavailable. */ }
      return fallback;
    }
  }
}

export function paintCell(canvas:HTMLCanvasElement, images:Frames, key:string, pose:Pose|'Original') {
  const ctx=canvas.getContext('2d')!;
  const cell=cellFor(sheetFor(key),pose==='Original'?'Rest':pose);
  const img=pose==='Original'?undefined:images.get(cell.sheet);
  const scale=canvas.width/544;
  ctx.clearRect(0,0,canvas.width,canvas.height);
  if(img) {
    ctx.drawImage(img,cell.x,cell.y,cell.size,cell.size,(16+cell.dx)*scale,(16+cell.dy)*scale,512*scale,512*scale);
  }else{
    const original=images.get(key);
    if(!original)return;
    const ratio=480*scale/Math.max(original.width,original.height);
    const w=original.width*ratio,h=original.height*ratio;
    ctx.drawImage(original,(canvas.width-w)/2,(canvas.height-h)/2,w,h);
  }
  canvas.dataset.pose=img?pose:'Original';
}

const hovering=new Set(['foe-12','foe-15','foe-18','foe-20','foe-23','newcomer-2','newcomer-6','newcomer-7',
  'boss-8','boss-13','boss-14','boss-16','boss-24','boss-27','boss-28']);
export function movement(canvas:HTMLCanvasElement,key:string,clock:PoseClock,motion:boolean,original=false) {
  const hit=clock.time-clock.hurtAt, attack=clock.time-clock.attackAt;
  const advance=motion&&attack<290?Math.sin(Math.PI*attack/290):0;
  const flinch=motion&&hit>=0&&hit<205?Math.sin(Math.PI*hit/205):0;
  const floating=motion&&hovering.has(key)&&clock.time<clock.deathAt?Math.sin(clock.time/510)*1.2:0;
  const breathe=original&&motion?Math.sin(clock.time/1300)*.8:0;
  canvas.style.transform=`translateY(${floating+breathe+advance*.85-flinch*.6}%) scale(${1+advance*.034})`;
  canvas.style.setProperty('--flash',String(1+flinch*.45));
}

export class Creature {
  clock:PoseClock;
  private canvas:HTMLCanvasElement;
  private key:string;
  private drawn?:Pose;
  private images?:Frames;
  private ready:Promise<Frames>;

  constructor(canvas:HTMLCanvasElement, sheets:CreatureSheets, battle:Battle, next?:string) {
    const {foe,run}=battle;
    this.clock=new PoseClock(foe.boss?900:720);
    if(run.foeHp===0)this.clock.deathAt=run.wait*1000-this.clock.duration;
    this.canvas=canvas;
    this.key=foe.art;
    canvas.setAttribute('aria-label',foe.name);
    canvas.style.setProperty('--hue',foe.hue+'deg');
    canvas.getContext('2d')!.clearRect(0,0,canvas.width,canvas.height);
    delete canvas.dataset.pose;
    canvas.dataset.creature=foe.art;
    this.ready=sheets.prepare(this.key,next);
    void this.ready.then(images=>{this.images=images;});
  }

  async portrait(canvas:HTMLCanvasElement) {
    const images=await this.ready;
    if(canvas.isConnected)paintCell(canvas,images,this.key,'Rest');
  }

  draw(battle:Battle,reduced:boolean) {
    const pose=reduced ? 'Rest' : this.clock.pose(battle);
    if(this.images && pose!==this.drawn) {
      paintCell(this.canvas,this.images,this.key,pose);
      this.drawn=pose;
    }
    const opacity=String(reduced ? (battle.run.foeHp?1:0) : this.clock.opacity);
    if(this.canvas.style.opacity!==opacity)this.canvas.style.opacity=opacity;
    movement(this.canvas,this.key,this.clock,!reduced);
  }
}
