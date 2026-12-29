import {
  MAX_POINTS_PER_STROKE,
  MAX_STROKES,
  marksStorageKey,
  readStylusMarks,
  saveStylusMarks,
  type StylusPoint,
  type StylusStroke,
  type StylusTool,
} from '../utils/stylusMarks';

const SEEN_COOKIE = 'dh_stylus_seen';
const SEEN_SESSION_KEY = 'dh-stylus-seen';
const INTERACTIVE_TARGETS =
  'a, button, input, textarea, select, summary, iframe, [contenteditable], [role="button"], [role="link"], [role="tab"], [data-writing-graph], .co-canvas, .poc-infinite-grid';

function hasSeenStylus(): boolean {
  try { if (document.cookie.split(';').some((part) => part.trim() === `${SEEN_COOKIE}=1`)) return true; }
  catch { /* Cookies are optional. */ }
  try { return sessionStorage.getItem(SEEN_SESSION_KEY) === '1'; }
  catch { return false; }
}

function rememberStylus(): void {
  try {
    const secure = location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `${SEEN_COOKIE}=1; Path=/; Max-Age=2592000; SameSite=Lax${secure}`;
  } catch { /* The kit still works if cookies are blocked. */ }
  try { sessionStorage.setItem(SEEN_SESSION_KEY, '1'); } catch { /* Session storage is optional. */ }
}

function documentPoint(event: PointerEvent): StylusPoint {
  return {
    x: Math.round((event.clientX + window.scrollX) * 10) / 10,
    y: Math.round((event.clientY + window.scrollY) * 10) / 10,
    pressure: event.pressure > 0 ? Math.round(event.pressure * 100) / 100 : 0.5,
  };
}

function anchorFor(target: Element, main: Element): StylusStroke['anchor'] {
  const block = target.closest('p, li, h1, h2, h3, h4, h5, h6, blockquote, figcaption, figure');
  let element = block && main.contains(block) ? block : target;
  const path: number[] = [];
  while (element !== main && element.parentElement) {
    const parent = element.parentElement;
    path.unshift(Array.from(parent.children).indexOf(element));
    element = parent;
  }
  if (element !== main) return undefined;
  const rect = (block && main.contains(block) ? block : target).getBoundingClientRect();
  return { path, x: rect.left + scrollX, y: rect.top + scrollY };
}

class StylusKitController {
  private readonly kit: HTMLElement;
  private canvas: HTMLCanvasElement | null = null;
  private context: CanvasRenderingContext2D | null = null;
  private readonly status: HTMLElement;
  private readonly undoButton: HTMLButtonElement;
  private readonly clearButton: HTMLButtonElement;
  private readonly abort = new AbortController();
  private touchAbort: AbortController | null = null;
  private readonly pathname = location.pathname;
  private readonly storage: Storage | null = (() => {
    try { return window.localStorage; } catch { return null; }
  })();
  private strokes: StylusStroke[];
  private tool: StylusTool | null = null;
  private pointerId: number | null = null;
  private activeStroke: StylusStroke | null = null;
  private frame = 0;
  private seen = false;

  constructor(kit: HTMLElement) {
    this.kit = kit;
    this.status = kit.querySelector<HTMLElement>('[data-stylus-status]')!;
    this.undoButton = kit.querySelector<HTMLButtonElement>('[data-stylus-undo]')!;
    this.clearButton = kit.querySelector<HTMLButtonElement>('[data-stylus-clear]')!;
    this.strokes = this.storage ? readStylusMarks(this.storage, this.pathname) : [];
    this.seen = hasSeenStylus();
    kit.hidden = !this.seen && this.strokes.length === 0;
    this.updateControls();
    if (this.strokes.length) this.ensureCanvas();

    const signal = this.abort.signal;
    document.addEventListener('pointerover', this.onPointerSeen, { capture: true, signal });
    document.addEventListener('pointerdown', this.onPointerDown, { capture: true, signal });
    document.addEventListener('pointermove', this.onPointerMove, { capture: true, signal });
    document.addEventListener('pointerup', this.onPointerEnd, { capture: true, signal });
    document.addEventListener('pointercancel', this.onPointerEnd, { capture: true, signal });
    window.addEventListener('scroll', this.scheduleRender, { passive: true, signal });
    window.addEventListener('resize', this.resizeCanvas, { signal });
    window.addEventListener('storage', this.onStorage, { signal });
    window.addEventListener('load', this.scheduleRender, { signal });
    document.addEventListener('theme-changed', this.scheduleRender, { signal });
    void document.fonts?.ready.then(this.scheduleRender);
    kit.querySelectorAll<HTMLButtonElement>('[data-stylus-tool]').forEach((button) => {
      button.addEventListener('click', () => {
        const next = button.dataset.stylusTool as StylusTool;
        this.tool = this.tool === next ? null : next;
        this.updateControls();
        this.status.textContent = this.tool
          ? `${next === 'sketch' ? 'Sketch' : 'Highlight'} selected. Use a stylus to mark this page.`
          : 'Drawing turned off.';
      }, { signal });
    });
    this.undoButton.addEventListener('click', () => {
      this.strokes.pop();
      this.persist();
      this.updateControls();
      this.scheduleRender();
      this.status.textContent = 'Last mark removed.';
    }, { signal });
    this.clearButton.addEventListener('click', () => {
      this.pointerId = null;
      this.activeStroke = null;
      this.strokes = [];
      this.persist();
      this.updateControls();
      this.scheduleRender();
      this.status.textContent = 'Marks cleared from this page.';
    }, { signal });
  }

  destroy(): void {
    this.abort.abort();
    this.touchAbort?.abort();
    if (this.frame) cancelAnimationFrame(this.frame);
    this.canvas?.remove();
  }

  private onPointerSeen = (event: PointerEvent): void => {
    if (event.pointerType !== 'pen' || this.seen) return;
    this.seen = true;
    this.kit.hidden = false;
    rememberStylus();
  };

  private onStylusTouch = (event: TouchEvent): void => {
    if (!this.tool || !(event.target instanceof Element)) return;
    const main = document.getElementById('main-content');
    if (!main?.contains(event.target) || event.target.closest(INTERACTIVE_TARGETS)) return;
    if (Array.from(event.changedTouches).some((touch) =>
      (touch as Touch & { touchType?: string }).touchType === 'stylus')) {
      event.preventDefault();
    }
  };

  private onPointerDown = (event: PointerEvent): void => {
    if (event.pointerType !== 'pen') return;
    this.onPointerSeen(event);
    if (!this.tool || this.pointerId !== null) return;
    const target = event.target;
    const main = document.getElementById('main-content');
    if (!(target instanceof Element) || !main?.contains(target) || target.closest(INTERACTIVE_TARGETS)) return;
    if (!this.ensureCanvas()) {
      this.status.textContent = 'Drawing is unavailable in this browser.';
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    this.pointerId = event.pointerId;
    this.activeStroke = { tool: this.tool, points: [documentPoint(event)], anchor: anchorFor(target, main) };
    this.scheduleRender();
  };

  private onPointerMove = (event: PointerEvent): void => {
    this.onPointerSeen(event);
    if (event.pointerId !== this.pointerId || !this.activeStroke) return;
    event.preventDefault();
    event.stopPropagation();
    const coalesced = event.getCoalescedEvents?.();
    const events = coalesced?.length ? coalesced : [event];
    for (const pointEvent of events) {
      const points = this.activeStroke.points;
      if (points.length >= MAX_POINTS_PER_STROKE) break;
      const next = documentPoint(pointEvent);
      const last = points[points.length - 1];
      if (Math.hypot(next.x - last.x, next.y - last.y) >= 1.5) points.push(next);
    }
    this.scheduleRender();
  };

  private onPointerEnd = (event: PointerEvent): void => {
    if (event.pointerId !== this.pointerId || !this.activeStroke) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.type === 'pointerup') {
      const next = documentPoint(event);
      const points = this.activeStroke.points;
      const last = points[points.length - 1];
      if (points.length < MAX_POINTS_PER_STROKE && Math.hypot(next.x - last.x, next.y - last.y) >= 1.5) {
        points.push(next);
      }
    }
    this.strokes.push(this.activeStroke);
    if (this.strokes.length > MAX_STROKES) this.strokes.shift();
    this.pointerId = null;
    this.activeStroke = null;
    this.persist();
    this.updateControls();
    this.scheduleRender();
  };

  private onStorage = (event: StorageEvent): void => {
    if (!this.storage || event.key !== marksStorageKey(this.pathname)) return;
    this.strokes = readStylusMarks(this.storage, this.pathname);
    if (this.strokes.length) {
      this.kit.hidden = false;
      this.ensureCanvas();
    }
    this.updateControls();
    this.scheduleRender();
  };

  private persist(): void {
    if (!this.storage || !saveStylusMarks(this.storage, this.pathname, this.strokes)) {
      this.status.textContent = 'Marks could not be saved on this browser.';
    }
  }

  private updateControls(): void {
    this.kit.querySelectorAll<HTMLButtonElement>('[data-stylus-tool]').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.stylusTool === this.tool));
    });
    this.undoButton.disabled = this.strokes.length === 0;
    this.clearButton.disabled = this.strokes.length === 0;
    if (this.tool && !this.touchAbort) {
      // iPad Safari may pan on Pencil drag even when pointer events are cancelled.
      // Listen only while a tool is selected, and cancel only stylus touches.
      this.touchAbort = new AbortController();
      const options = { capture: true, passive: false, signal: this.touchAbort.signal };
      document.addEventListener('touchstart', this.onStylusTouch, options);
      document.addEventListener('touchmove', this.onStylusTouch, options);
    } else if (!this.tool && this.touchAbort) {
      this.touchAbort.abort();
      this.touchAbort = null;
    }
  }

  private ensureCanvas(): boolean {
    if (this.canvas && this.context) return true;
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) return false;
    canvas.className = 'stylus-ink-layer';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.append(canvas);
    this.canvas = canvas;
    this.context = context;
    this.resizeCanvas();
    return true;
  }

  private resizeCanvas = (): void => {
    if (!this.canvas || !this.context) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(window.innerWidth * ratio);
    this.canvas.height = Math.round(window.innerHeight * ratio);
    this.context.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.scheduleRender();
  };

  private scheduleRender = (): void => {
    if (this.frame || !this.context) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.render();
    });
  };

  private render(): void {
    const ctx = this.context;
    if (!ctx) return;
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    const root = document.documentElement;
    const styles = getComputedStyle(root);
    const sketchColor = styles.getPropertyValue('--color-text').trim();
    const highlightColor = root.getAttribute('data-e-ink') === 'true'
      ? sketchColor
      : styles.getPropertyValue('--color-highlighter').trim();
    const highlightAlpha = root.getAttribute('data-e-ink') === 'true'
      ? 0.16
      : root.getAttribute('data-theme') === 'dark' ? 0.3 : 0.46;

    for (const stroke of [...this.strokes, ...(this.activeStroke ? [this.activeStroke] : [])]) {
      const points = stroke.points;
      if (!points.length) continue;
      let offsetX = 0;
      let offsetY = 0;
      if (stroke.anchor) {
        let anchor: Element | undefined = document.getElementById('main-content') || undefined;
        for (const index of stroke.anchor.path) anchor = anchor?.children.item(index) || undefined;
        if (anchor) {
          const rect = anchor.getBoundingClientRect();
          offsetX = rect.left + scrollX - stroke.anchor.x;
          offsetY = rect.top + scrollY - stroke.anchor.y;
        }
      }
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = stroke.tool === 'highlight' ? highlightColor : sketchColor;
      ctx.fillStyle = ctx.strokeStyle;
      ctx.globalAlpha = stroke.tool === 'highlight' ? highlightAlpha : 1;
      if (stroke.tool === 'highlight') {
        ctx.lineWidth = 18;
        ctx.beginPath();
        ctx.moveTo(points[0].x + offsetX - scrollX, points[0].y + offsetY - scrollY);
        for (let i = 1; i < points.length; i += 1) {
          ctx.lineTo(points[i].x + offsetX - scrollX, points[i].y + offsetY - scrollY);
        }
        if (points.length === 1) ctx.lineTo(points[0].x + offsetX - scrollX + 0.1, points[0].y + offsetY - scrollY);
        ctx.stroke();
      } else if (points.length === 1) {
        ctx.beginPath();
        ctx.arc(points[0].x + offsetX - scrollX, points[0].y + offsetY - scrollY, 1.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        for (let i = 1; i < points.length; i += 1) {
          ctx.lineWidth = 1.2 + points[i].pressure * 2.4;
          ctx.beginPath();
          ctx.moveTo(points[i - 1].x + offsetX - scrollX, points[i - 1].y + offsetY - scrollY);
          ctx.lineTo(points[i].x + offsetX - scrollX, points[i].y + offsetY - scrollY);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }
}

let controller: StylusKitController | null = null;
function initStylusKit(): void {
  controller?.destroy();
  controller = null;
  const kit = document.querySelector<HTMLElement>('[data-stylus-kit]');
  if (kit) controller = new StylusKitController(kit);
}

document.addEventListener('astro:page-load', initStylusKit);
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initStylusKit, { once: true });
else initStylusKit();
