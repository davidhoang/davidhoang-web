import { isLowDataMode } from '../utils/lowData';

// Source rectangle, then the pivot between the feet. Some swings extend below the floor.
type Pose = readonly [x: number, y: number, width: number, height: number, pivot: number, belowFeet?: number];
const poses = {
  launch: [4, 12, 65, 76, 29],
  soar: [79, 19, 90, 68, 40],
  reach: [181, 18, 100, 70, 47],
  descend: [290, 8, 97, 80, 52],
  land: [402, 32, 83, 56, 30],
  guard: [102, 127, 59, 95, 28],
  claws: [170, 109, 127, 113, 61],
  throw: [312, 153, 77, 69, 34],
  windUp: [3, 422, 103, 115, 70],
  chop: [119, 412, 107, 125, 40],
  sweep: [238, 443, 126, 112, 42, 18],
  blades: [373, 465, 144, 71, 69],
} as const satisfies Record<string, Pose>;

const axe: Pose[] = [
  [457, 104, 48, 30, 24], [457, 142, 48, 47, 24],
  [457, 196, 47, 34, 23], [402, 163, 32, 9, 16],
];

async function loadSheet(src: string) {
  const image = new Image();
  image.src = src;
  await image.decode();
  const sheet = document.createElement('canvas');
  sheet.width = image.naturalWidth;
  sheet.height = image.naturalHeight;
  const ctx = sheet.getContext('2d')!;
  ctx.drawImage(image, 0, 0);
  // The supplied sheet uses one flat teal background. Key it once at native resolution.
  const pixels = ctx.getImageData(0, 0, sheet.width, sheet.height);
  const data = pixels.data;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i] === data[0] && data[i + 1] === data[1] && data[i + 2] === data[2]) data[i + 3] = 0;
  }
  ctx.putImageData(pixels, 0, 0);
  return sheet;
}

// Choreography in 60 Hz game ticks. Hold poses for several ticks while the body
// travels along an arc, then plant the feet for the wind-up and follow-through.
function drawAttack(ctx: CanvasRenderingContext2D, sheet: HTMLCanvasElement, tick: number) {
  const { width, height } = ctx.canvas;
  const floor = height - 21;
  const first = width * 0.22;
  const second = width * 0.58;
  const finish = second + Math.min(56, width * 0.13);
  ctx.clearRect(0, 0, width, height);

  function draw([sx, sy, w, h, pivot, below = 0]: Pose, x: number, y: number) {
    ctx.drawImage(sheet, sx, sy, w, h, Math.round(x - pivot), Math.round(y - h + below), w, h);
  }

  function body(pose: Pose, x: number, lift = 0) {
    ctx.globalAlpha = 0.17;
    ctx.beginPath();
    ctx.ellipse(x, floor, 27 - lift * 0.25, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    draw(pose, x, floor - lift);
  }

  function jump(from: number, to: number, t: number, rise: number) {
    const pose = t < 0.2 ? poses.launch : t < 0.43 ? poses.soar : t < 0.72 ? poses.reach : poses.descend;
    body(pose, from + (to - from) * t, 4 * rise * t * (1 - t));
  }

  if (tick < 36) jump(-60, first, tick / 36, 50);
  else if (tick < 44) body(poses.land, first);
  else if (tick < 54) body(poses.guard, first);
  else if (tick < 61) body(poses.claws, first);
  else if (tick < 76) body(poses.throw, first);
  else if (tick < 83) body(poses.land, first);
  else if (tick < 114) jump(first, second, (tick - 83) / 31, 36);
  else if (tick < 120) body(poses.land, second);
  else if (tick < 133) body(poses.windUp, second);
  else if (tick < 140) body(poses.chop, second + (finish - second) * (tick - 133) / 14);
  else if (tick < 148) body(poses.sweep, second + (finish - second) * (tick - 133) / 14);
  else if (tick < 161) body(poses.blades, finish);
  else if (tick < 168) body(poses.land, finish);
  else jump(finish, width + 65, (tick - 168) / 42, 54);

  if (tick >= 61 && tick < 108) {
    const t = tick - 61;
    const blade = axe[Math.floor(t / 3) % axe.length];
    draw(blade, first + 48 + (width - first) * t / 46, floor - 55 + blade[3] / 2);
  }
}

export function initCarnage(canvas: HTMLCanvasElement, signal: AbortSignal) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let sheet: Promise<HTMLCanvasElement> | undefined;
  let frame = 0;
  let run = 0;

  function stop() {
    run++;
    cancelAnimationFrame(frame);
    canvas.hidden = true;
  }

  async function play(src: string) {
    if (reduced.matches || isLowDataMode() || document.hidden) return;
    stop();
    const id = run;
    const atlas = await (sheet ??= loadSheet(src)).catch(() => undefined);
    if (id !== run || !atlas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const scale = innerWidth >= 1000 && innerHeight >= 720 ? 2 : 1;
    canvas.width = Math.ceil(innerWidth / scale);
    canvas.height = 160;
    ctx.imageSmoothingEnabled = false;
    const start = performance.now();
    const animate = (now: number) => {
      const tick = Math.floor((now - start) * 60 / 1000);
      if (tick >= 210) return stop();
      drawAttack(ctx, atlas, tick);
      frame = requestAnimationFrame(animate);
    };
    animate(start);
    canvas.hidden = false;
  }

  reduced.addEventListener('change', stop, { signal });
  document.addEventListener('visibilitychange', stop, { signal });
  signal.addEventListener('abort', stop, { once: true });
  return { play, stop };
}
