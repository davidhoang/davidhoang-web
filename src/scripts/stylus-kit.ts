import {
  MAX_POINTS_PER_STROKE,
  MAX_HIGHLIGHT_LENGTH,
  MAX_MARKS,
  marksStorageKey,
  findTextQuote,
  isTextHighlight,
  readStylusMarks,
  saveStylusMarks,
  type StylusMark,
  type StylusPoint,
  type StylusStroke,
  type StylusTextHighlight,
  type StylusTool,
} from '../utils/stylusMarks';

const SEEN_COOKIE = 'dh_stylus_seen';
const SEEN_SESSION_KEY = 'dh-stylus-seen';
const INTERACTIVE_TARGETS =
  'a, button, input, textarea, select, summary, iframe, [contenteditable], [role="button"], [role="link"], [role="tab"], [data-writing-graph], .co-canvas, .poc-infinite-grid';
const HIGHLIGHT_EXCLUDED =
  'button, input, textarea, select, summary, iframe, [contenteditable], [role="button"], [role="tab"], [data-writing-graph], .co-canvas, .poc-infinite-grid';
const HIGHLIGHT_BLOCKS = 'p, li, h1, h2, h3, h4, h5, h6, blockquote, figcaption';
const NON_TEXT_MEDIA = 'img, picture, svg, video, audio, canvas, object, embed';
const MARKS_HIGHLIGHT = 'stylus-text-marks';
const PREVIEW_HIGHLIGHT = 'stylus-text-preview';

interface TextGesture {
  root: Element;
  path: number[];
  anchor: number;
  focus: number;
  link: HTMLAnchorElement | null;
}

function supportsTextHighlights(): boolean {
  return typeof CSS !== 'undefined' && typeof Highlight !== 'undefined' && !!CSS.highlights?.set;
}

function elementPath(main: Element, element: Element): number[] {
  const path: number[] = [];
  for (let current = element; current !== main && current.parentElement; current = current.parentElement) {
    path.unshift(Array.from(current.parentElement.children).indexOf(current));
  }
  return path;
}

function elementAtPath(main: Element, path: number[]): Element | null {
  let element: Element | null = main;
  for (const index of path) element = element?.children.item(index) ?? null;
  return element;
}

function textOffsetAtPoint(root: Element, x: number, y: number): number | null {
  const doc = document as Document & {
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
  };
  const caret = doc.caretPositionFromPoint?.(x, y);
  const legacy = document as unknown as { caretRangeFromPoint?: (x: number, y: number) => Range | null };
  const range = caret ? null : legacy.caretRangeFromPoint?.(x, y);
  const node = caret?.offsetNode ?? range?.startContainer;
  const offset = caret?.offset ?? range?.startOffset;
  if (!node || offset === undefined || !root.contains(node)) return null;
  try {
    const before = document.createRange();
    before.selectNodeContents(root);
    before.setEnd(node, offset);
    return before.toString().length;
  } catch {
    return null;
  }
}

function textRange(root: Element, start: number, end: number): Range | null {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let position = 0;
  let startNode: Text | null = null;
  let endNode: Text | null = null;
  let startOffset = 0;
  let endOffset = 0;
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    const next = position + node.length;
    if (!startNode && start <= next) {
      startNode = node;
      startOffset = Math.max(0, start - position);
    }
    if (end <= next) {
      endNode = node;
      endOffset = Math.max(0, end - position);
      break;
    }
    position = next;
  }
  if (!startNode || !endNode) return null;
  const range = document.createRange();
  range.setStart(startNode, startOffset);
  range.setEnd(endNode, endOffset);
  return range;
}

function isTextAtPoint(root: Element, offset: number, x: number, y: number): boolean {
  const length = root.textContent?.length ?? 0;
  if (!length) return false;
  const range = textRange(root, Math.max(0, offset - 1), Math.min(length, offset + 1));
  return !!range && Array.from(range.getClientRects()).some((rect) =>
    x >= rect.left - 8 && x <= rect.right + 8 && y >= rect.top - 5 && y <= rect.bottom + 5);
}

function expandedTextSelection(content: string, first: number, last: number): { start: number; end: number } {
  let start = Math.min(first, last);
  let end = Math.max(first, last);
  const word = (character: string | undefined) => !!character && /[\p{L}\p{N}]/u.test(character);
  while (start > 0 && word(content[start - 1])) start -= 1;
  while (end < content.length && word(content[end])) end += 1;
  while (start < end && /\s/u.test(content[start])) start += 1;
  while (end > start && /\s/u.test(content[end - 1])) end -= 1;
  return { start, end };
}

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
  private marks: StylusMark[];
  private tool: StylusTool | null = null;
  private pointerId: number | null = null;
  private activeStroke: StylusStroke | null = null;
  private activeText: TextGesture | null = null;
  private activeTextRange: Range | null = null;
  private frame = 0;
  private seen = false;
  private suppressedPenClick: { link: HTMLAnchorElement; until: number } | null = null;

  constructor(kit: HTMLElement) {
    this.kit = kit;
    this.status = kit.querySelector<HTMLElement>('[data-stylus-status]')!;
    this.undoButton = kit.querySelector<HTMLButtonElement>('[data-stylus-undo]')!;
    this.clearButton = kit.querySelector<HTMLButtonElement>('[data-stylus-clear]')!;
    this.marks = this.storage ? readStylusMarks(this.storage, this.pathname) : [];
    this.seen = hasSeenStylus();
    kit.hidden = !this.seen && this.marks.length === 0;
    this.updateControls();
    this.refreshTextHighlights();
    if (this.marks.some((mark) => !isTextHighlight(mark)) ||
        (!supportsTextHighlights() && this.marks.length)) this.ensureCanvas();

    const signal = this.abort.signal;
    document.addEventListener('pointerover', this.onPointerSeen, { capture: true, signal });
    document.addEventListener('pointerdown', this.onPointerDown, { capture: true, signal });
    document.addEventListener('pointermove', this.onPointerMove, { capture: true, signal });
    document.addEventListener('pointerup', this.onPointerEnd, { capture: true, signal });
    document.addEventListener('pointercancel', this.onPointerEnd, { capture: true, signal });
    document.addEventListener('click', this.onClick, { capture: true, signal });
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
        this.status.textContent = this.tool === 'highlight'
          ? 'Highlight selected. Drag your pencil over words.'
          : this.tool === 'sketch'
            ? 'Sketch selected. Draw on this page with your pencil.'
            : 'Drawing turned off.';
      }, { signal });
    });
    this.undoButton.addEventListener('click', () => {
      this.marks.pop();
      this.persist();
      this.updateControls();
      this.refreshTextHighlights();
      this.scheduleRender();
      this.status.textContent = 'Last mark removed.';
    }, { signal });
    this.clearButton.addEventListener('click', () => {
      this.pointerId = null;
      this.activeStroke = null;
      this.activeText = null;
      this.activeTextRange = null;
      this.marks = [];
      this.persist();
      this.updateControls();
      this.refreshTextHighlights();
      this.scheduleRender();
      this.status.textContent = 'Marks cleared from this page.';
    }, { signal });
  }

  destroy(): void {
    this.abort.abort();
    this.touchAbort?.abort();
    if (supportsTextHighlights()) {
      CSS.highlights.delete(MARKS_HIGHLIGHT);
      CSS.highlights.delete(PREVIEW_HIGHLIGHT);
    }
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
    const excluded = this.tool === 'highlight' ? HIGHLIGHT_EXCLUDED : INTERACTIVE_TARGETS;
    if (!main?.contains(event.target) || event.target.closest(excluded)) return;
    if (Array.from(event.changedTouches).some((touch) =>
      (touch as Touch & { touchType?: string }).touchType === 'stylus')) {
      event.preventDefault();
    }
  };

  private onClick = (event: MouseEvent): void => {
    const suppression = this.suppressedPenClick;
    if (!suppression || performance.now() > suppression.until || !(event.target instanceof Element)) return;
    if (event.target.closest('a') !== suppression.link) return;
    const pointerType = (event as PointerEvent).pointerType;
    if (pointerType ? pointerType !== 'pen' : event.detail === 0) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    this.suppressedPenClick = null;
  };

  private onPointerDown = (event: PointerEvent): void => {
    if (event.pointerType !== 'pen') return;
    this.onPointerSeen(event);
    if (!this.tool || this.pointerId !== null) return;
    this.suppressedPenClick = null;
    const target = event.target;
    const main = document.getElementById('main-content');
    if (!(target instanceof Element) || !main?.contains(target)) return;
    if (this.tool === 'highlight') {
      if (target.closest(HIGHLIGHT_EXCLUDED) || target.closest(NON_TEXT_MEDIA)) return;
      const writingBody = target.closest('.writing-post__prose');
      if (!writingBody && !target.closest(HIGHLIGHT_BLOCKS)) return;
      const root = writingBody ?? target.closest('.prose-content, .note-content') ?? main;
      const anchor = textOffsetAtPoint(root, event.clientX, event.clientY);
      if (anchor === null || !isTextAtPoint(root, anchor, event.clientX, event.clientY)) return;
      event.preventDefault();
      event.stopPropagation();
      this.pointerId = event.pointerId;
      this.activeText = { root, path: elementPath(main, root), anchor, focus: anchor, link: target.closest('a') };
      return;
    }
    if (target.closest(INTERACTIVE_TARGETS)) return;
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
    if (event.pointerId !== this.pointerId) return;
    if (this.activeText) {
      event.preventDefault();
      event.stopPropagation();
      this.updateTextGesture(event);
      return;
    }
    if (!this.activeStroke) return;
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
    if (event.pointerId !== this.pointerId) return;
    if (this.activeText) {
      event.preventDefault();
      event.stopPropagation();
      if (event.type === 'pointerup') {
        const { link } = this.activeText;
        if (link) this.suppressedPenClick = { link, until: performance.now() + 500 };
        this.updateTextGesture(event);
        this.finishTextGesture();
      } else {
        this.activeText = null;
        this.activeTextRange = null;
        this.refreshTextHighlights();
      }
      this.pointerId = null;
      return;
    }
    if (!this.activeStroke) return;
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
    this.marks.push(this.activeStroke);
    if (this.marks.length > MAX_MARKS) this.marks.shift();
    this.pointerId = null;
    this.activeStroke = null;
    this.persist();
    this.updateControls();
    this.scheduleRender();
  };

  private updateTextGesture(event: PointerEvent): void {
    const gesture = this.activeText;
    if (!gesture) return;
    const focus = textOffsetAtPoint(gesture.root, event.clientX, event.clientY);
    if (focus === null) return;
    gesture.focus = focus;
    const start = Math.min(gesture.anchor, focus);
    const end = Math.max(gesture.anchor, focus);
    this.activeTextRange = end > start ? textRange(gesture.root, start, end) : null;
    this.refreshTextHighlights();
  }

  private finishTextGesture(): void {
    const gesture = this.activeText;
    this.activeText = null;
    this.activeTextRange = null;
    if (!gesture) return;
    const content = gesture.root.textContent ?? '';
    const { start, end } = expandedTextSelection(content, gesture.anchor, gesture.focus);
    if (end <= start) {
      this.refreshTextHighlights();
      return;
    }
    if (end - start > MAX_HIGHLIGHT_LENGTH) {
      this.status.textContent = 'Select a shorter passage to highlight.';
      this.refreshTextHighlights();
      return;
    }
    const quote = content.slice(start, end);
    const mark: StylusTextHighlight = {
      tool: 'highlight',
      text: {
        path: gesture.path,
        start,
        end,
        quote,
        prefix: content.slice(Math.max(0, start - 40), start),
        suffix: content.slice(end, end + 40),
      },
    };
    this.marks.push(mark);
    if (this.marks.length > MAX_MARKS) this.marks.shift();
    this.persist();
    this.updateControls();
    this.refreshTextHighlights();
    this.status.textContent = 'Passage highlighted. It will stay with the text on this page.';
  }

  private resolvedTextRange(mark: StylusTextHighlight): Range | null {
    const main = document.getElementById('main-content');
    if (!main) return null;
    const scope = elementAtPath(main, mark.text.path);
    for (const root of scope && scope !== main ? [scope, main] : [main]) {
      const match = findTextQuote(root.textContent ?? '', mark.text);
      if (match) return textRange(root, match.start, match.end);
    }
    return null;
  }

  private refreshTextHighlights(): void {
    if (!supportsTextHighlights()) {
      if (this.marks.some(isTextHighlight) || this.activeTextRange) this.ensureCanvas();
      this.scheduleRender();
      return;
    }
    const ranges = this.marks.filter(isTextHighlight).flatMap((mark) => {
      const range = this.resolvedTextRange(mark);
      return range ? [range] : [];
    });
    CSS.highlights.set(MARKS_HIGHLIGHT, new Highlight(...ranges));
    if (this.activeTextRange) CSS.highlights.set(PREVIEW_HIGHLIGHT, new Highlight(this.activeTextRange));
    else CSS.highlights.delete(PREVIEW_HIGHLIGHT);
  }

  private onStorage = (event: StorageEvent): void => {
    if (!this.storage || event.key !== marksStorageKey(this.pathname)) return;
    this.marks = readStylusMarks(this.storage, this.pathname);
    if (this.marks.length) {
      this.kit.hidden = false;
      if (this.marks.some((mark) => !isTextHighlight(mark)) || !supportsTextHighlights()) this.ensureCanvas();
    }
    this.updateControls();
    this.refreshTextHighlights();
    this.scheduleRender();
  };

  private persist(): void {
    if (!this.storage || !saveStylusMarks(this.storage, this.pathname, this.marks)) {
      this.status.textContent = 'Marks could not be saved on this browser.';
    }
  }

  private updateControls(): void {
    this.kit.querySelectorAll<HTMLButtonElement>('[data-stylus-tool]').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.stylusTool === this.tool));
    });
    this.undoButton.disabled = this.marks.length === 0;
    this.clearButton.disabled = this.marks.length === 0;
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

    if (!supportsTextHighlights()) {
      const ranges = this.marks.filter(isTextHighlight).flatMap((mark) => {
        const range = this.resolvedTextRange(mark);
        return range ? [range] : [];
      });
      if (this.activeTextRange) ranges.push(this.activeTextRange);
      ctx.save();
      ctx.fillStyle = highlightColor;
      ctx.globalAlpha = highlightAlpha;
      for (const range of ranges) {
        for (const rect of range.getClientRects()) ctx.fillRect(rect.left, rect.top, rect.width, rect.height);
      }
      ctx.restore();
    }

    for (const stroke of [...this.marks.filter((mark): mark is StylusStroke => !isTextHighlight(mark)),
      ...(this.activeStroke ? [this.activeStroke] : [])]) {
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
let controllerKit: HTMLElement | null = null;
let controllerPathname: string | null = null;
function initStylusKit(): void {
  const kit = document.querySelector<HTMLElement>('[data-stylus-kit]');
  if (controller && kit === controllerKit && location.pathname === controllerPathname) return;
  controller?.destroy();
  controller = null;
  controllerKit = kit;
  controllerPathname = location.pathname;
  if (kit) controller = new StylusKitController(kit);
}

document.addEventListener('astro:page-load', initStylusKit);
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initStylusKit, { once: true });
else initStylusKit();
