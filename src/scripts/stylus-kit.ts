import {
  MAX_POINTS_PER_STROKE,
  MAX_HIGHLIGHT_LENGTH,
  MAX_HIGHLIGHT_NOTE_LENGTH,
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
const SELECTED_HIGHLIGHT = 'stylus-text-selected';

interface TextGesture {
  root: Element;
  path: number[];
  anchor: number;
  focus: number;
  link: HTMLAnchorElement | null;
}

interface SelectedText {
  index: number;
  root: Element;
  path: number[];
  start: number;
  end: number;
}

interface HandleGesture {
  side: 'start' | 'end';
  originalStart: number;
  originalEnd: number;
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
  while (start > 0 && isWordCharacter(content[start - 1])) start -= 1;
  while (end < content.length && isWordCharacter(content[end])) end += 1;
  while (start < end && /\s/u.test(content[start])) start += 1;
  while (end > start && /\s/u.test(content[end - 1])) end -= 1;
  return { start, end };
}

function isWordCharacter(character: string | undefined): boolean {
  return !!character && /[\p{L}\p{N}]/u.test(character);
}

function adjacentWordBoundary(content: string, offset: number, side: 'start' | 'end', direction: -1 | 1): number {
  let at = offset;
  if (side === 'start' && direction === -1) {
    at -= 1;
    while (at >= 0 && !isWordCharacter(content[at])) at -= 1;
    while (at > 0 && isWordCharacter(content[at - 1])) at -= 1;
    return at;
  }
  if (side === 'start') {
    while (at < content.length && isWordCharacter(content[at])) at += 1;
    while (at < content.length && !isWordCharacter(content[at])) at += 1;
    return at;
  }
  if (direction === -1) {
    at -= 1;
    while (at >= 0 && isWordCharacter(content[at])) at -= 1;
    while (at >= 0 && !isWordCharacter(content[at])) at -= 1;
    return at + 1;
  }
  while (at < content.length && !isWordCharacter(content[at])) at += 1;
  while (at < content.length && isWordCharacter(content[at])) at += 1;
  return at;
}

function textMark(root: Element, path: number[], start: number, end: number, note?: string): StylusTextHighlight {
  const content = root.textContent ?? '';
  return {
    tool: 'highlight',
    text: {
      path,
      start,
      end,
      quote: content.slice(start, end),
      prefix: content.slice(Math.max(0, start - 40), start),
      suffix: content.slice(end, end + 40),
      ...(note ? { note } : {}),
    },
  };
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
  private readonly editor: HTMLElement;
  private readonly editorMenu: HTMLElement;
  private readonly noteButton: HTMLButtonElement;
  private readonly notePanel: HTMLElement;
  private readonly noteInput: HTMLTextAreaElement;
  private readonly startHandle: HTMLButtonElement;
  private readonly endHandle: HTMLButtonElement;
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
  private selectedText: SelectedText | null = null;
  private handleGesture: HandleGesture | null = null;
  private frame = 0;
  private seen = false;
  private suppressedPenClick: { link: HTMLAnchorElement; until: number } | null = null;
  private selectedLinkTap: { pointerId: number; link: HTMLAnchorElement } | null = null;

  constructor(kit: HTMLElement) {
    this.kit = kit;
    this.status = kit.querySelector<HTMLElement>('[data-stylus-status]')!;
    this.undoButton = kit.querySelector<HTMLButtonElement>('[data-stylus-undo]')!;
    this.clearButton = kit.querySelector<HTMLButtonElement>('[data-stylus-clear]')!;
    this.editor = document.querySelector<HTMLElement>('[data-stylus-highlight-editor]')!;
    this.editorMenu = this.editor.querySelector<HTMLElement>('[data-stylus-highlight-menu]')!;
    this.noteButton = this.editor.querySelector<HTMLButtonElement>('[data-stylus-note]')!;
    this.notePanel = this.editor.querySelector<HTMLElement>('[data-stylus-note-panel]')!;
    this.noteInput = this.editor.querySelector<HTMLTextAreaElement>('[data-stylus-note-input]')!;
    this.startHandle = this.editor.querySelector<HTMLButtonElement>('[data-stylus-handle="start"]')!;
    this.endHandle = this.editor.querySelector<HTMLButtonElement>('[data-stylus-handle="end"]')!;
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
    window.addEventListener('scroll', this.onLayoutChange, { passive: true, signal });
    window.addEventListener('resize', this.onResize, { signal });
    window.addEventListener('storage', this.onStorage, { signal });
    window.addEventListener('load', this.onLayoutChange, { signal });
    document.addEventListener('theme-changed', this.onLayoutChange, { signal });
    document.addEventListener('keydown', this.onKeyDown, { signal });
    void document.fonts?.ready.then(this.onLayoutChange);
    kit.querySelectorAll<HTMLButtonElement>('[data-stylus-tool]').forEach((button) => {
      button.addEventListener('click', () => {
        const next = button.dataset.stylusTool as StylusTool;
        this.closeTextEditor();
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
      this.closeTextEditor();
      this.marks.pop();
      const saved = this.persist();
      this.updateControls();
      this.refreshTextHighlights();
      this.scheduleRender();
      this.status.textContent = saved ? 'Last mark removed.' : 'Last mark removed here, but the change could not be saved.';
    }, { signal });
    this.clearButton.addEventListener('click', () => {
      this.closeTextEditor();
      this.pointerId = null;
      this.activeStroke = null;
      this.activeText = null;
      this.activeTextRange = null;
      this.marks = [];
      const saved = this.persist();
      this.updateControls();
      this.refreshTextHighlights();
      this.scheduleRender();
      this.status.textContent = saved ? 'Marks cleared from this page.' : 'Marks cleared here, but the change could not be saved.';
    }, { signal });
    this.editor.querySelector<HTMLButtonElement>('[data-stylus-delete]')!.addEventListener('click', () => {
      const index = this.selectedText?.index;
      if (index === undefined) return;
      this.marks.splice(index, 1);
      this.closeTextEditor();
      const saved = this.persist();
      this.updateControls();
      this.refreshTextHighlights();
      this.status.textContent = saved ? 'Highlight deleted.' : 'Highlight deleted here, but the change could not be saved.';
    }, { signal });
    this.editor.querySelector<HTMLButtonElement>('[data-stylus-done]')!.addEventListener('click', () => {
      const noteOpen = !this.notePanel.hidden;
      if (noteOpen) this.saveSelectedNote();
      this.closeTextEditor();
      if (!noteOpen) this.status.textContent = 'Highlight editing finished.';
    }, { signal });
    this.noteButton.addEventListener('click', () => {
      const open = this.notePanel.hidden;
      this.notePanel.hidden = !open;
      this.noteButton.setAttribute('aria-expanded', String(open));
      this.editorMenu.classList.toggle('is-note-open', open);
      this.positionTextEditor();
      if (open) this.noteInput.focus();
    }, { signal });
    this.editor.querySelector<HTMLButtonElement>('[data-stylus-save-note]')!.addEventListener('click', () => {
      this.saveSelectedNote();
      this.notePanel.hidden = true;
      this.noteButton.setAttribute('aria-expanded', 'false');
      this.editorMenu.classList.remove('is-note-open');
      this.positionTextEditor();
      this.noteButton.focus();
    }, { signal });
    for (const handle of [this.startHandle, this.endHandle]) {
      handle.addEventListener('keydown', (event) => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault();
        this.moveHandleByWord(handle.dataset.stylusHandle as 'start' | 'end', event.key === 'ArrowLeft' ? -1 : 1);
      }, { signal });
    }
  }

  destroy(): void {
    this.abort.abort();
    this.touchAbort?.abort();
    this.closeTextEditor();
    if (supportsTextHighlights()) {
      CSS.highlights.delete(MARKS_HIGHLIGHT);
      CSS.highlights.delete(PREVIEW_HIGHLIGHT);
      CSS.highlights.delete(SELECTED_HIGHLIGHT);
    }
    if (this.frame) cancelAnimationFrame(this.frame);
    this.canvas?.remove();
  }

  private onKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || !this.selectedText) return;
    event.preventDefault();
    this.closeTextEditor();
    this.status.textContent = 'Highlight editing finished.';
  };

  private onLayoutChange = (): void => {
    this.scheduleRender();
    this.positionTextEditor();
  };

  private onResize = (): void => {
    this.resizeCanvas();
    this.positionTextEditor();
  };

  private closeTextEditor(): void {
    if (!this.selectedText) return;
    if (this.handleGesture) this.pointerId = null;
    this.selectedText = null;
    this.handleGesture = null;
    this.editor.hidden = true;
    this.notePanel.hidden = true;
    this.noteButton.setAttribute('aria-expanded', 'false');
    this.editorMenu.classList.remove('is-note-open');
    this.updateControls();
    this.refreshTextHighlights();
  }

  private openTextEditor(index: number): void {
    const mark = this.marks[index];
    if (!mark || !isTextHighlight(mark)) return;
    const resolved = this.resolveTextMark(mark);
    const main = document.getElementById('main-content');
    if (!resolved || !main) return;
    this.selectedText = {
      index,
      root: resolved.root,
      path: elementPath(main, resolved.root),
      start: resolved.start,
      end: resolved.end,
    };
    this.noteInput.value = mark.text.note ?? '';
    this.notePanel.hidden = true;
    this.noteButton.setAttribute('aria-expanded', 'false');
    this.editorMenu.classList.remove('is-note-open');
    this.editor.hidden = false;
    this.updateControls();
    this.positionTextEditor();
    this.refreshTextHighlights();
    this.status.textContent = 'Highlight selected. Drag the handles to adjust it, or delete it.';
  }

  private positionTextEditor(): void {
    const selected = this.selectedText;
    if (!selected) return;
    const range = textRange(selected.root, selected.start, selected.end);
    const rects = range ? Array.from(range.getClientRects()) : [];
    if (!rects.length) {
      this.closeTextEditor();
      return;
    }
    const first = rects[0];
    const last = rects[rects.length - 1];
    const startRect = textRange(selected.root, selected.start, selected.start)?.getBoundingClientRect() ?? first;
    const endRect = textRange(selected.root, selected.end, selected.end)?.getBoundingClientRect() ?? last;
    const placeHandle = (button: HTMLButtonElement, rect: DOMRect) => {
      button.style.left = `${Math.max(22, Math.min(innerWidth - 22, rect.left))}px`;
      button.style.top = `${rect.bottom}px`;
      button.style.visibility = rect.bottom < 0 || rect.top > innerHeight ? 'hidden' : 'visible';
    };
    placeHandle(this.startHandle, startRect);
    placeHandle(this.endHandle, endRect);
    const visible = rects.find((rect) => rect.bottom > 0 && rect.top < innerHeight);
    this.editorMenu.style.visibility = visible ? 'visible' : 'hidden';
    if (!visible) return;
    const menuWidth = this.editorMenu.offsetWidth;
    const menuHeight = this.editorMenu.offsetHeight;
    const left = Math.max(8, Math.min(innerWidth - menuWidth - 8, visible.left + visible.width / 2 - menuWidth / 2));
    const above = visible.top - menuHeight - 12;
    const top = above >= 8 ? above : Math.min(innerHeight - menuHeight - 8, visible.bottom + 12);
    this.editorMenu.style.left = `${left}px`;
    this.editorMenu.style.top = `${Math.max(8, top)}px`;
  }

  private hitTextMark(x: number, y: number): number | null {
    for (let index = this.marks.length - 1; index >= 0; index -= 1) {
      const mark = this.marks[index];
      if (!isTextHighlight(mark)) continue;
      const range = this.resolvedTextRange(mark);
      if (range && Array.from(range.getClientRects()).some((rect) =>
        x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom)) return index;
    }
    return null;
  }

  private updateHandleGesture(event: PointerEvent): void {
    const selected = this.selectedText;
    const gesture = this.handleGesture;
    if (!selected || !gesture) return;
    const offset = textOffsetAtPoint(selected.root, event.clientX, event.clientY);
    if (offset === null) return;
    const content = selected.root.textContent ?? '';
    const word = expandedTextSelection(content, offset, offset);
    if (word.end <= word.start) return;
    if (gesture.side === 'start') {
      if (word.start >= selected.end || selected.end - word.start > MAX_HIGHLIGHT_LENGTH) return;
      selected.start = word.start;
    } else {
      if (word.end <= selected.start || word.end - selected.start > MAX_HIGHLIGHT_LENGTH) return;
      selected.end = word.end;
    }
    this.refreshTextHighlights();
    this.positionTextEditor();
  }

  private moveHandleByWord(side: 'start' | 'end', direction: -1 | 1): void {
    const selected = this.selectedText;
    if (!selected) return;
    const content = selected.root.textContent ?? '';
    const next = adjacentWordBoundary(content, selected[side], side, direction);
    if (side === 'start') {
      if (next < 0 || next >= selected.end || selected.end - next > MAX_HIGHLIGHT_LENGTH) return;
      selected.start = next;
    } else {
      if (next <= selected.start || next > content.length || next - selected.start > MAX_HIGHLIGHT_LENGTH) return;
      selected.end = next;
    }
    const previous = this.marks[selected.index];
    this.marks[selected.index] = textMark(selected.root, selected.path, selected.start, selected.end,
      isTextHighlight(previous) ? previous.text.note : undefined);
    const saved = this.persist();
    this.refreshTextHighlights();
    this.positionTextEditor();
    this.status.textContent = saved ? 'Highlight adjusted.' : 'Highlight adjusted here, but the change could not be saved.';
  }

  private finishHandleGesture(event: PointerEvent): void {
    const selected = this.selectedText;
    const gesture = this.handleGesture;
    if (!selected || !gesture) return;
    if (event.type === 'pointercancel') {
      selected.start = gesture.originalStart;
      selected.end = gesture.originalEnd;
    } else {
      this.updateHandleGesture(event);
      if (selected.start !== gesture.originalStart || selected.end !== gesture.originalEnd) {
        const previous = this.marks[selected.index];
        this.marks[selected.index] = textMark(selected.root, selected.path, selected.start, selected.end,
          isTextHighlight(previous) ? previous.text.note : undefined);
        const saved = this.persist();
        this.status.textContent = saved ? 'Highlight adjusted.' : 'Highlight adjusted here, but the change could not be saved.';
      }
    }
    this.handleGesture = null;
    this.pointerId = null;
    this.refreshTextHighlights();
    this.positionTextEditor();
  }

  private saveSelectedNote(): void {
    const selected = this.selectedText;
    if (!selected) return;
    const previous = this.marks[selected.index];
    if (!isTextHighlight(previous)) return;
    const note = this.noteInput.value.trim().slice(0, MAX_HIGHLIGHT_NOTE_LENGTH);
    const updated: StylusTextHighlight = { tool: 'highlight', text: { ...previous.text, note } };
    if (!note) delete updated.text.note;
    this.marks[selected.index] = updated;
    const saved = this.persist();
    this.status.textContent = saved
      ? note ? 'Note saved with this highlight.' : 'Note removed from this highlight.'
      : 'Note changed here, but it could not be saved on this browser.';
  }

  private onPointerSeen = (event: PointerEvent): void => {
    if (event.pointerType !== 'pen' || this.seen) return;
    this.seen = true;
    this.kit.hidden = false;
    rememberStylus();
  };

  private onStylusTouch = (event: TouchEvent): void => {
    if ((!this.tool && !this.selectedText) || !(event.target instanceof Element)) return;
    const editingHandle = !!event.target.closest('[data-stylus-handle]');
    const main = document.getElementById('main-content');
    const excluded = this.tool === 'highlight' ? HIGHLIGHT_EXCLUDED : INTERACTIVE_TARGETS;
    if (!editingHandle && (!this.tool || !main?.contains(event.target) || event.target.closest(excluded))) return;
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
    const target = event.target;
    const handle = target instanceof Element ? target.closest<HTMLButtonElement>('[data-stylus-handle]') : null;
    if (handle && this.selectedText && this.pointerId === null) {
      event.preventDefault();
      event.stopPropagation();
      this.pointerId = event.pointerId;
      this.handleGesture = {
        side: handle.dataset.stylusHandle as 'start' | 'end',
        originalStart: this.selectedText.start,
        originalEnd: this.selectedText.end,
      };
      try { handle.setPointerCapture(event.pointerId); } catch { /* Synthetic pointer events have no active capture. */ }
      return;
    }
    if (event.pointerType !== 'pen') {
      if (this.selectedText && !(target instanceof Element && this.editor.contains(target))) this.closeTextEditor();
      return;
    }
    this.onPointerSeen(event);
    if (this.pointerId !== null) return;
    this.suppressedPenClick = null;
    const main = document.getElementById('main-content');
    if (!(target instanceof Element) || !main?.contains(target)) return;
    const hit = this.tool === 'sketch' ? null : this.hitTextMark(event.clientX, event.clientY);
    if (hit !== null) {
      event.preventDefault();
      event.stopPropagation();
      const link = target.closest('a');
      if (link) this.selectedLinkTap = { pointerId: event.pointerId, link };
      this.openTextEditor(hit);
      return;
    }
    this.closeTextEditor();
    if (!this.tool) return;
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
    if (this.handleGesture) {
      event.preventDefault();
      event.stopPropagation();
      this.updateHandleGesture(event);
      return;
    }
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
    if (event.pointerId === this.selectedLinkTap?.pointerId) {
      event.preventDefault();
      event.stopPropagation();
      if (event.type === 'pointerup') {
        this.suppressedPenClick = { link: this.selectedLinkTap.link, until: performance.now() + 500 };
      }
      this.selectedLinkTap = null;
      return;
    }
    if (event.pointerId !== this.pointerId) return;
    if (this.handleGesture) {
      event.preventDefault();
      event.stopPropagation();
      this.finishHandleGesture(event);
      return;
    }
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
    this.marks.push(textMark(gesture.root, gesture.path, start, end));
    if (this.marks.length > MAX_MARKS) this.marks.shift();
    const saved = this.persist();
    this.updateControls();
    this.refreshTextHighlights();
    this.status.textContent = saved
      ? 'Passage highlighted. It will stay with the text on this page.'
      : 'Passage highlighted here, but it could not be saved on this browser.';
  }

  private resolveTextMark(mark: StylusTextHighlight): {
    root: Element; start: number; end: number; range: Range;
  } | null {
    const main = document.getElementById('main-content');
    if (!main) return null;
    const scope = elementAtPath(main, mark.text.path);
    for (const root of scope && scope !== main ? [scope, main] : [main]) {
      const match = findTextQuote(root.textContent ?? '', mark.text);
      const range = match && textRange(root, match.start, match.end);
      if (match && range) return { root, start: match.start, end: match.end, range };
    }
    return null;
  }

  private resolvedTextRange(mark: StylusTextHighlight): Range | null {
    return this.resolveTextMark(mark)?.range ?? null;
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
    const selected = this.selectedText;
    const selectedRange = selected && textRange(selected.root, selected.start, selected.end);
    if (selectedRange) CSS.highlights.set(SELECTED_HIGHLIGHT, new Highlight(selectedRange));
    else CSS.highlights.delete(SELECTED_HIGHLIGHT);
  }

  private onStorage = (event: StorageEvent): void => {
    if (!this.storage || event.key !== marksStorageKey(this.pathname)) return;
    this.closeTextEditor();
    this.marks = readStylusMarks(this.storage, this.pathname);
    if (this.marks.length) {
      this.kit.hidden = false;
      if (this.marks.some((mark) => !isTextHighlight(mark)) || !supportsTextHighlights()) this.ensureCanvas();
    }
    this.updateControls();
    this.refreshTextHighlights();
    this.scheduleRender();
  };

  private persist(): boolean {
    const saved = !!this.storage && saveStylusMarks(this.storage, this.pathname, this.marks);
    if (!saved) {
      this.status.textContent = 'Marks could not be saved on this browser.';
    }
    return saved;
  }

  private updateControls(): void {
    this.kit.querySelectorAll<HTMLButtonElement>('[data-stylus-tool]').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.stylusTool === this.tool));
    });
    this.undoButton.disabled = this.marks.length === 0;
    this.clearButton.disabled = this.marks.length === 0;
    if ((this.tool || this.selectedText) && !this.touchAbort) {
      // iPad Safari may pan on Pencil drag even when pointer events are cancelled.
      // Listen while a tool or highlight editor is active, and cancel only stylus touches.
      this.touchAbort = new AbortController();
      const options = { capture: true, passive: false, signal: this.touchAbort.signal };
      document.addEventListener('touchstart', this.onStylusTouch, options);
      document.addEventListener('touchmove', this.onStylusTouch, options);
    } else if (!this.tool && !this.selectedText && this.touchAbort) {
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
      if (this.selectedText) {
        const selectedRange = textRange(this.selectedText.root, this.selectedText.start, this.selectedText.end);
        if (selectedRange) ranges.push(selectedRange);
      }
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
