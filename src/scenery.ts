// One landscape per chapter. The framing, reflected light and weather follow
// the four locations on the way to its guardian.
type Weather = 'motes' | 'leaves' | 'rain' | 'snow' | 'embers' | 'stars' | 'petals';
type Sky = readonly [weather: Weather, light: string, particles: string, focus: number, hue: number];
const landscapes = ['arena-0', 'arena-1', 'arena-2', 'prison', 'fen', 'caldera', 'arena-3', 'throne'];
const skies: readonly Sky[] = [
  ['leaves', '#82dba0', '#ffe084', 42, 0], ['motes', '#a8a2ff', '#d2dcff', 62, 52],
  ['motes', '#ffbc57', '#ffdc7f', 32, -63], ['rain', '#56bffa', '#ade8ff', 50, 37],
  ['embers', '#ff652c', '#ffc355', 36, 0], ['snow', '#79beff', '#edfcff', 60, 186],
  ['petals', '#ed5479', '#ff90af', 45, -30], ['stars', '#a484f4', '#eee2ff', 55, -110],
  ['motes', '#ffa03a', '#ffdf95', 64, 162], ['snow', '#beedff', '#e3ffff', 42, 0],
  ['stars', '#cf78ff', '#ffd6fd', 33, 54], ['rain', '#5bcaca', '#b4faff', 50, -30],
  ['embers', '#ff6635', '#ffc466', 58, -35], ['snow', '#7edcff', '#ddfbff', 42, 130],
  ['embers', '#ed952d', '#fff393', 64, -12], ['motes', '#ffce67', '#fff7b2', 50, 0],
  ['motes', '#32e7ac', '#b5ff72', 39, 0], ['rain', '#ffb357', '#ffdcac', 65, -88],
  ['petals', '#fa68c1', '#ff96df', 46, 114], ['stars', '#6eafff', '#91ecff', 54, 41],
  ['embers', '#ff3417', '#ffb054', 40, -7], ['stars', '#91cfff', '#a4f6ff', 58, 187],
  ['motes', '#ffb437', '#ffe27f', 66, 21], ['embers', '#ef7031', '#ffe094', 49, 0],
  ['stars', '#9d6aff', '#dfc0ff', 68, 0], ['rain', '#50daac', '#9affd5', 37, -120],
  ['embers', '#ff975d', '#ffde8a', 60, 90], ['motes', '#ff557b', '#ffae9b', 42, 44],
  ['leaves', '#5bf3b3', '#aaffb5', 38, 136], ['petals', '#e03147', '#ff7183', 65, -5],
  ['stars', '#729aff', '#c4faff', 43, -48], ['motes', '#ffcc75', '#ffea97', 50, 0]
];

export function scenery(wave: number) {
  const [weather, light, particles, focus, hue] = skies[wave - 1]!;
  return {art: landscapes[Math.floor((wave - 1) / 4)]!, weather, light, particles, focus, hue};
}

// Use fixed, evenly distributed seeds. Weather must never consume combat rolls.
const fract = (v: number) => v - Math.floor(v);
const field = Array.from({length: 84}, (_, i) => ({
  u: fract(.5 + i * .754877666), v: fract(.5 + i * .569840291),
  depth: .35 + .65 * fract(i * .414214), phase: i * 2.4
}));
const speed = {snow: .092, rain: .89, leaves: .11, petals: .09, motes: -.044, embers: -.17, stars: -.016};

export class Atmosphere {
  private wave = 0;
  private sky = scenery(1);
  private elapsed = 0;
  private previous = 0;
  private ctx: CanvasRenderingContext2D | null;
  private observer: ResizeObserver;
  private glow = document.createElement('canvas');

  private canvas: HTMLCanvasElement;
  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.glow.width = this.glow.height = 32;
    this.observer = new ResizeObserver(() => {
      const grid = Math.min(1.5, window.devicePixelRatio || 1);
      canvas.width = Math.round(canvas.clientWidth * grid);
      canvas.height = Math.round(canvas.clientHeight * grid);
      this.previous = 0;
    });
    this.observer.observe(canvas);
  }

  dispose(): void { this.observer.disconnect(); }

  enter(wave: number, art: (key: string) => string): void {
    if (wave === this.wave) return;
    this.wave = wave;
    this.sky = scenery(wave);
    const sky = this.sky, world = this.canvas.parentElement!;
    world.style.setProperty('--arena-art', 'url("' + art(sky.art) + '")');
    world.style.setProperty('--focus', sky.focus + '%');
    world.style.setProperty('--sky', String(sky.hue));
    world.style.setProperty('--glow', sky.light);
    const brush = this.glow.getContext('2d');
    if (!brush) return;
    brush.clearRect(0, 0, 32, 32);
    const gradient = brush.createRadialGradient(16, 16, 0, 16, 16, 16);
    gradient.addColorStop(0, '#fffde4');
    gradient.addColorStop(.15, sky.particles);
    gradient.addColorStop(.32, sky.light + '88');
    gradient.addColorStop(1, sky.light + '00');
    brush.fillStyle = gradient;
    brush.fillRect(0, 0, 32, 32);
  }

  // Called only by the active battle loop. Limit repainting and resume without
  // a jump after pausing, opening a sheet or leaving the browser.
  draw(now: number): void {
    const {ctx, canvas, sky} = this;
    if (!ctx || now - this.previous < 40) return;
    this.elapsed += Math.min(65, now - this.previous) / 1000;
    this.previous = now;
    const t = this.elapsed, {width: w, height: h} = canvas;
    const scale = Math.min(w, h) / 305, kind = sky.weather;
    const count = kind === 'rain' ? 84 : kind === 'snow' ? 65 : kind === 'leaves' || kind === 'petals' ? 32 : 54;
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = ctx.fillStyle = sky.particles;
    for (let i = 0; i < count; i++) {
      const {u, v, depth, phase} = field[i]!;
      const angle = phase + t * (depth + .55);
      const y = fract(v + t * speed[kind] * depth);
      const drift = kind === 'rain' ? -.18 * y : .047 * Math.sin(angle) + .09 * y;
      const x = fract(u + drift);
      const px = x * w, py = y * h, r = scale * depth;
      const alpha = Math.min(1, Math.abs(x - .5) * 3 + .22) * Math.sqrt(depth);
      ctx.globalAlpha = alpha * (.78 + .22 * Math.sin(angle * 2));
      if (kind === 'rain') {
        ctx.globalAlpha = alpha * .5;
        ctx.lineWidth = r;
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px - w * .005 * depth, py + h * .028 * depth); ctx.stroke();
      } else if (kind === 'petals' || kind === 'leaves') {
        ctx.save(); ctx.translate(px, py); ctx.rotate(angle);
        ctx.scale(5 * r, (kind === 'petals' ? 4 : 2.7) * r * Math.cos(angle * 1.6));
        ctx.beginPath(); ctx.moveTo(-1, 0);
        ctx.bezierCurveTo(-.25, -1.65, 1, -.65, 1, 0);
        ctx.quadraticCurveTo(.6, 1.25, -1, 0); ctx.fill(); ctx.restore();
      } else if (kind === 'snow') {
        ctx.beginPath(); ctx.arc(px, py, 1.65 * r, 0, Math.PI * 2); ctx.fill();
      } else {
        const radius = r * (kind === 'embers' ? 6 : 10);
        ctx.drawImage(this.glow, px - radius, py - radius, 2 * radius, 2 * radius);
        if (kind === 'stars') {
          ctx.fillRect(px - radius * .55, py - r * .5, radius * 1.1, r);
          ctx.fillRect(px - r * .5, py - radius * .85, r, radius * 1.7);
        }
        if (kind === 'embers') ctx.fillRect(px, py, 1.4 * r, 5 * r);
      }
    }
  }
}
