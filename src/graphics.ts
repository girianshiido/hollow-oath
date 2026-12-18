import { HEROES, SEALS, type HeroId, type Strike } from './content.ts';

type BladeVariant = 0 | 1 | 2;
type Effect = {kind: Strike | 'haste' | 'surge' | 'fury' | 'hurt' | 'seal' | 'guard' | 'ward' | 'enemy-heal' | 'drain' | 'enemy-ember' | 'enemy-rime' | 'enemy-storm' | 'enemy-drain'; start: number; seeds: number[]; blade: BladeVariant};
const COLORS: Record<Effect['kind'], string> = {
  steel: '#ffe6ba', ember: '#ff924c', rime: '#9fe9ff', storm: '#d1adff', haste: '#ffe1a0', surge: '#d4adff', fury: '#ffa58b',
  hurt: '#ff604d', seal: '#ffe4a3', guard: '#ffe4a3', ward: '#9fe6c0', 'enemy-heal': '#9effc1', drain: '#ed92bf', 'enemy-ember': '#ff924c', 'enemy-rime': '#9fe9ff', 'enemy-storm': '#d1adff', 'enemy-drain': '#ed92bf'
};

const BLADE_DURATION: Record<HeroId, number> = {
  vanguard: 440, hexweaver: 355, nightblade: 335, oathkeeper: 530
};
const BLADE_ANGLES: Record<HeroId, readonly [number, number, number]> = {
  vanguard: [0, -.7, .64], hexweaver: [0, .53, -.55],
  nightblade: [0, .68, -.44], oathkeeper: [0, -.72, .78]
};
function drawBlade(ctx: CanvasRenderingContext2D, hero: HeroId, variant: BladeVariant, x: number, y: number,
  size: number, t: number, color: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  ctx.rotate(BLADE_ANGLES[hero][variant]);
  ctx.shadowColor = color;
  ctx.shadowBlur = 13;
  const fade = 1 - t;
  ctx.lineWidth = 0.01 * fade;
  ctx.beginPath();
  switch (hero) {
    case 'vanguard': {
      // A heavy diagonal cut with a broad, incandescent leading edge.
      const drop = Math.min(1, t * 5) * .14;
      if (variant === 2) {
        ctx.moveTo(-.39, .04 + drop);
        ctx.quadraticCurveTo(.04, -.36 + drop, .32, -.11 + drop);
      } else {
        ctx.moveTo(-.29, -.35 + drop);
        ctx.quadraticCurveTo(-.04, -.25 + drop, .29, .29 + drop);
      }
      ctx.lineWidth = .034 * fade;
      ctx.stroke();
      ctx.shadowBlur = 3;
      ctx.lineWidth = .009 * fade;
      ctx.strokeStyle = '#fff4d7';
      ctx.stroke();
      break;
    }
    case 'hexweaver': {
      // A slender rapier thrust and a violet diamond on impact.
      const reach = Math.min(1, t * 5) * .34;
      ctx.moveTo(-.44 + reach, .20 - reach * .42);
      if (variant === 2) ctx.quadraticCurveTo(-.14 + reach, -.19, .11 + reach, -.034 - reach * .42);
      else ctx.lineTo(.11 + reach, -.034 - reach * .42);
      ctx.stroke();
      const r = .045 + t * .15;
      ctx.translate(.12, -.045);
      ctx.rotate(-.4);
      ctx.beginPath();
      ctx.moveTo(0, -r); ctx.lineTo(r, 0); ctx.lineTo(0, r); ctx.lineTo(-r, 0); ctx.closePath();
      ctx.lineWidth = .004 * fade;
      ctx.stroke();
      break;
    }
    case 'nightblade': {
      // Two crossing cuts, with the return cut arriving just behind the first.
      const dash = Math.min(1, t * 6) * .13;
      ctx.moveTo(-.30 + dash, .22);
      ctx.quadraticCurveTo(-.01 + dash, -.12, .26 + dash, -.22);
      ctx.stroke();
      if (t >= .12) {
        ctx.beginPath();
        ctx.moveTo(-.29 - dash, -.16);
        if (variant === 2) ctx.quadraticCurveTo(-.01 - dash, -.23, .28 - dash, -.33);
        else ctx.quadraticCurveTo(-.01 - dash, .13, .28 - dash, .21);
        ctx.lineWidth = .007 * fade;
        ctx.stroke();
      }
      break;
    }
    case 'oathkeeper': {
      // A rising crescent followed by a short halo along the blade path.
      const lift = Math.min(1, t * 4) * .17;
      if (variant === 1) ctx.scale(-1, 1);
      ctx.moveTo(-.36, .20 - lift);
      ctx.quadraticCurveTo(.22, .38 - lift, variant === 2 ? .38 : .27, -.28 - lift);
      ctx.lineWidth = .018 * fade;
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(.06, .14 - lift, .09 + t * .30, .035 + t * .13, -.45, 0, Math.PI * 2);
      ctx.lineWidth = .004 * fade;
      ctx.stroke();
      break;
    }
  }
  ctx.restore();
}

const TAU = Math.PI * 2;
type Brush = CanvasRenderingContext2D;

function light(ctx: Brush, x: number, y: number, radius: number, color: string): void {
  const halo = ctx.createRadialGradient(x, y, 0, x, y, radius);
  halo.addColorStop(0, '#fffde9');
  halo.addColorStop(.24, color);
  halo.addColorStop(1, color + '00');
  ctx.fillStyle = halo;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

// The spell drawings use a unit square centred on their target. An enemy
// casts towards the bottom of the screen, the player casts towards the foe.
function bolt(ctx: Brush, t: number, ice: boolean, incoming: boolean, seeds: number[]): void {
  const travel = Math.min(1, t / .30);
  const burst = Math.max(0, (t - .30) / .70);
  const color = ice ? '#4acbff' : '#ff5714';
  ctx.save();
  ctx.rotate(incoming ? -Math.PI / 2 : .86);
  if (!incoming) ctx.translate(.54 * (1 - travel), 0);
  // Collapse the directional trail into the point of contact. The old
  // open paths closed across the head, leaving a straight edge in the flash.
  const trail = Math.max(0, 1 - burst / .18);
  const tail = .32 * trail * (incoming ? travel : 1);
  if (tail > .005) {
    ctx.save();
    ctx.globalAlpha *= trail;
    for (let j = -1; j <= 1; j++) {
      ctx.save();
      ctx.rotate(j * (ice ? .085 : .16 + .07 * Math.sin(t * 19)));
      const length = tail * (j === 0 ? 1 : .76);
      ctx.translate(length * .44, 0);
      ctx.scale(length * .56, ice ? .019 : .033);
      const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      glow.addColorStop(0, ice ? '#9afaffbb' : '#ffae37e0');
      glow.addColorStop(.52, ice ? '#49baffa0' : '#ff67018a');
      glow.addColorStop(1, color + '00');
      ctx.fillStyle = glow;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    }
    ctx.restore();
  }
  light(ctx, 0, 0, .095 + burst * .14, color);
  if (ice && trail > 0) {
    ctx.save();
    ctx.globalAlpha *= trail;
    ctx.scale(trail, trail);
    ctx.fillStyle = '#d7fdff'; ctx.beginPath();
    ctx.moveTo(-.12, 0); ctx.lineTo(.055, -.038); ctx.lineTo(.16, 0); ctx.fill();
    ctx.fillStyle = '#54aaff'; ctx.beginPath();
    ctx.moveTo(-.12, 0); ctx.lineTo(.048, .038); ctx.lineTo(.16, 0); ctx.fill();
    ctx.restore();
  }
  if (burst < .65) {
    ctx.save();
    ctx.globalAlpha *= 1 - burst / .65;
    light(ctx, 0, 0, .048 + .19 * burst, ice ? '#b9ffff' : '#ffcf52');
    ctx.restore();
  }
  if (!ice) {
    ctx.strokeStyle = '#ffae32'; ctx.lineWidth = .006;
    for (let j = 0; j < 3; j++) {
      const angle = j * TAU / 3 + t * 9;
      ctx.beginPath(); ctx.arc(0, 0, .05 + .22 * burst, angle, angle + 1.4); ctx.stroke();
    }
  }
  ctx.restore();
  if (burst <= 0) return;
  for (let i = 0; i < seeds.length; i++) {
    const s = seeds[i]!;
    ctx.save(); ctx.rotate(i * TAU / seeds.length + s * .23);
    ctx.translate(.04 + Math.sqrt(burst) * (.11 + s * .24), 0);
    if (ice) {
      ctx.rotate(burst * s * 4);
      ctx.fillStyle = i % 2 ? '#f0ffff' : '#5cdaff';
      ctx.beginPath(); ctx.moveTo(-.03, 0); ctx.lineTo(.01, -.013);
      ctx.lineTo(.03 + .03 * s, 0); ctx.lineTo(.01, .006); ctx.fill();
    } else {
      light(ctx, 0, 0, (.012 + .06 * s) * (1 - burst), '#ff6912');
    }
    ctx.restore();
  }
}

function lightning(ctx: Brush, t: number, seeds: number[], start = -.49): void {
  ctx.lineJoin = 'round';
  ctx.beginPath();
  let x = 0;
  ctx.moveTo(x, start);
  for (let j = 1; j <= 10; j++) {
    const y = start * (1 - j / 10);
    x = (seeds[j]! - .5) * .22 * (1 - j / 10);
    ctx.lineTo(x, y);
    if (j === 3 || j === 6 || j === 8) {
      const dx = (j === 6 ? -1 : 1) * (.11 + seeds[j + 1]! * .13);
      ctx.lineTo(x + dx * .65, y + .048); ctx.lineTo(x + dx * .49, y + .055);
      ctx.lineTo(x + dx, y + .13); ctx.moveTo(x, y);
    }
  }
  for (const [width, tint] of [[.06, '#903eff3a'], [.022, '#be6effba'], [.007, '#fffaff']] as const) {
    ctx.strokeStyle = tint; ctx.lineWidth = width; ctx.stroke();
  }
  light(ctx, 0, 0, .13, '#ae68ff');
  ctx.strokeStyle = '#dcadff'; ctx.lineWidth = .005;
  ctx.rotate(t * 1.8);
  for (let i = 0; i < 3; i++) {
    ctx.rotate(TAU / 3);
    ctx.beginPath(); ctx.arc(0, 0, .08 + t * .24, 0, 1.7); ctx.stroke();
  }
}

// The player is the camera. The enemy casts from its torso into the
// foreground. Use the actual stage height so the path also fits tall phones.
export function incomingPath(t: number, height: number, size: number) {
  const travel = Math.min(1, t / .5);
  const depth = travel * (.43 + .57 * travel);
  return {travel, y: height * (.44 + .46 * depth), scale: size * (.35 + 1.26 * depth)};
}

function incomingSpell(ctx: Brush, e: Effect, t: number, w: number, h: number, size: number): void {
  const {travel, y, scale} = incomingPath(t, h, size);
  const x = w / 2, burst = Math.max(0, t * 2 - 1);
  ctx.globalAlpha = 1 - burst;
  ctx.save();
  ctx.translate(x, y);
  if (e.kind === 'enemy-storm') {
    ctx.scale(size, size);
    lightning(ctx, t, e.seeds, (.44 * h - y) / size);
  } else if (e.kind === 'enemy-drain') {
    light(ctx, 0, 0, scale * .095, '#eb307b');
  } else {
    ctx.scale(scale, scale);
    bolt(ctx, .30 * travel + .70 * burst, e.kind === 'enemy-rime', true, e.seeds);
  }
  ctx.restore();
  if (burst > 0) {
    // A coloured impact on the near edge, well clear of action buttons.
    const color = COLORS[e.kind];
    const glow = ctx.createRadialGradient(x, h, 0, x, h, size * (.24 + .47 * burst));
    glow.addColorStop(0, color + 'c0'); glow.addColorStop(1, color + '00');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
  }
}

// Keep the player's gain in the hero HUD, independently of incoming damage
// and enemy restoration. Repeated casts replace the last number in place.
export function showPlayerHeal(fill: HTMLElement, amount: string, animate = true): void {
  const identity = fill.closest('.vitals')!.querySelector('.identity')!;
  const label = document.createElement('span');
  label.className = 'player-heal';
  label.textContent = '+' + amount + ' HP';
  label.setAttribute('role', 'status');
  identity.querySelector('.player-heal')?.remove();
  identity.insertBefore(label, identity.lastElementChild);
  const glow = document.createElement('span');
  glow.className = 'heal-glow';
  glow.setAttribute('aria-hidden', 'true');
  if (animate) {
    fill.querySelector('.heal-glow')?.remove();
    fill.append(glow);
  }
  window.setTimeout(() => { label.remove(); glow.remove(); }, 900);
}

function restoration(ctx: Brush, t: number, seeds: number[]): void {
  ctx.lineWidth = .006;
  for (let i = 0; i < 2; i++) {
    ctx.beginPath(); ctx.ellipse(0, .09 - t * i * .24, .16 + t * .18, .045 + t * .05, 0, 0, TAU);
    ctx.stroke();
  }
  for (let i = 0; i < 10; i++) {
    const s = seeds[i]!;
    const x = .27 * Math.sin(2.4 * i + t * 1.5), y = .17 - s * .16 - t * (.16 + s * .28);
    light(ctx, x, y, .032 + .028 * s, '#32ed98');
    const r = .012 + .012 * s;
    ctx.fillStyle = '#e0fff1';
    ctx.fillRect(x - r, y - .004, r * 2, .008);
    ctx.fillRect(x - .004, y - r, .008, r * 2);
  }
}

function sparks(ctx: Brush, t: number, e: Effect, color: string): void {
  const seal = e.kind === 'seal';
  ctx.rotate(e.blade * .6);
  if (seal) {
    ctx.lineWidth = .009;
    for (let j = 0; j < 8; j++) {
      ctx.rotate(TAU / 8); ctx.beginPath();
      ctx.arc(0, 0, .125 + .29 * t, t * .2, .77 - t * .25);
      ctx.stroke();
    }
  }
  light(ctx, 0, 0, .08 * (1 - t), color);
  for (let j = 0; j < e.seeds.length; j++) {
    const s = e.seeds[j]!;
    const d = Math.sqrt(t) * (.11 + .31 * s);
    ctx.rotate(TAU / e.seeds.length);
    ctx.fillStyle = j % 3 ? color : '#fffade';
    ctx.beginPath(); ctx.moveTo(d, 0); ctx.lineTo(d - .02, -.006);
    ctx.lineTo(d - (.025 + .065 * s) * (1 - t), 0); ctx.lineTo(d - .02, .004); ctx.fill();
  }
}

export class Effects {
  private canvas: HTMLCanvasElement;
  private hero: HeroId;
  private nextBlade: BladeVariant = 0;
  private sequence = 0;
  private ctx: CanvasRenderingContext2D | null;
  private effects: Effect[] = [];
  private width = 0;
  private height = 0;
  private observer: ResizeObserver;

  constructor(canvas: HTMLCanvasElement, hero: HeroId) {
    this.canvas = canvas;
    this.hero = hero;
    this.ctx = canvas.getContext('2d');
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas);
    this.resize();
  }
  dispose(): void { this.observer.disconnect(); }
  resize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = this.canvas.clientWidth;
    this.height = this.canvas.clientHeight;
    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
    this.ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  add(kind: Effect['kind'], start = performance.now()): void {
    // Keep visual variation independent of damage and loot rolls.
    const phase = ++this.sequence * .618034;
    const seeds = Array.from({length: 16}, (_, i) => Math.abs(Math.sin(phase + i * 41.3) * 43758.55) % 1);
    this.effects.push({kind, start, seeds, blade: this.nextBlade});
    if (kind === 'steel') this.nextBlade = ((this.nextBlade + 1) % 3) as BladeVariant;
  }
  draw(now: number): void {
    const {ctx, width: w, height: h, effects} = this;
    if (!ctx || !effects.length || !w || !h) return;
    ctx.clearRect(0, 0, w, h);
    const size = Math.min(w, h);
    for (let i = effects.length - 1; i >= 0; i--) {
      const e = effects[i]!;
      const incoming = e.kind.startsWith('enemy-') && e.kind !== 'enemy-heal';
      const duration = incoming ? 580 : ['enemy-heal', 'drain', 'ward'].includes(e.kind) ? 800 : e.kind === 'steel' ? BLADE_DURATION[this.hero] : 490;
      const t = Math.max(0, (now - e.start) / duration);
      if (t >= 1) { effects.splice(i, 1); continue; }
      const x = w * .5, y = h * .49;
      const a = 1 - t;
      const color = e.kind === 'steel' ? HEROES[this.hero].color : COLORS[e.kind];
      ctx.save();
      ctx.lineCap = 'round';
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.globalAlpha = a;
      if (incoming) {
        incomingSpell(ctx, e, t, w, h, size);
      } else if (e.kind === 'haste' || e.kind === 'surge' || e.kind === 'fury') {
        ctx.translate(x, h * .72);
        ctx.lineWidth = 2 * a; ctx.shadowColor = color; ctx.shadowBlur = 14;
        for (let j = 0; j < 3; j++) {
          ctx.beginPath();
          if (e.kind === 'haste') {
            const yy = (j - 1) * size * .10 - t * size * .14;
            ctx.moveTo(-size * .12, yy + size * .06); ctx.lineTo(0, yy); ctx.lineTo(size * .12, yy + size * .06);
          } else if (e.kind === 'surge') {
            ctx.ellipse(0, 0, size * (.07 + j * .045 + t * .08), size * .06, t * 3 + j, 0, Math.PI * 2);
          } else {
            ctx.moveTo(-size * .15 + j * size * .07, size * .12);
            ctx.lineTo(size * .02 + j * size * .07, -size * (.10 + t * .12));
          }
          ctx.stroke();
        }
        ctx.restore(); continue;
      } else if (e.kind === 'ward') {
        ctx.translate(x, h * .73); ctx.scale(size * .24, size * .24);
        ctx.lineWidth = .022; ctx.shadowColor = color; ctx.shadowBlur = 12;
        ctx.beginPath(); ctx.moveTo(0, -.8); ctx.lineTo(.6, -.5); ctx.lineTo(.5, .25); ctx.quadraticCurveTo(.3, .6, 0, .8); ctx.quadraticCurveTo(-.3, .6, -.5, .25); ctx.lineTo(-.6, -.5); ctx.closePath(); ctx.stroke();
        ctx.restore(); continue;
      } else if (e.kind === 'drain') {
        // Life Drain returns health to the caster after the outgoing hit.
        if (t > .36) {
          const u = (t - .36) / .64;
          ctx.globalAlpha = Math.sin(Math.PI * u);
          for (const side of [-1, 1]) {
            light(ctx, x + side * size * .14 * Math.sin(Math.PI * u), h * (.9 - .46 * u), size * .07, color);
          }
        }
      } else if (e.kind === 'hurt') {
        // Fade to transparency on all four canvas boundaries.
        for (const side of [.1, .9]) {
          ctx.save(); ctx.translate(w * side, h * .59); ctx.scale(w * .1, h * .4);
          const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
          glow.addColorStop(0, '#ff342688'); glow.addColorStop(1, '#ff332600');
          ctx.fillStyle = glow; ctx.fillRect(-1, -1, 2, 2);
          ctx.restore();
        }
      } else {
        if (e.kind === 'steel') drawBlade(ctx, this.hero, e.blade, x, y, size, t, color);
        ctx.translate(x, y);
        ctx.scale(size, size);
        switch (e.kind) {
          case 'guard': {
            const r = .25 - .1 * Math.min(1, t * 3);
            ctx.lineWidth = .008;
            ctx.beginPath();
            for (let j = 0; j < 6; j++) ctx.lineTo(r * Math.sin(j * TAU / 6), r * Math.cos(j * TAU / 6));
            ctx.closePath(); ctx.stroke();
            ctx.fillStyle = '#ffcb5933'; ctx.fill();
            break;
          }
          case 'steel': case 'seal': sparks(ctx, t, e, color); break;
          case 'enemy-heal': restoration(ctx, t, e.seeds); break;
          case 'storm': lightning(ctx, t, e.seeds); break;
          case 'ember': case 'rime':
            bolt(ctx, t, e.kind === 'rime', false, e.seeds);
            break;
        }
      }
      ctx.restore();
    }
  }
}
export const strikeColor = (strike: Strike) => SEALS[strike].color;
