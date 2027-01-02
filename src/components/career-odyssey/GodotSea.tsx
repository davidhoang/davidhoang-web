import { useEffect, useRef, useState, type ComponentProps } from 'react';
import type CareerArchipelagoScene from './CareerArchipelagoScene';

type SceneProps = ComponentProps<typeof CareerArchipelagoScene> & { reading: boolean };
type Engine = { startGame(): Promise<void>; requestQuit(): void };
type Loader = {
  new (options: {
    canvas: HTMLCanvasElement;
    executable: string;
    args: string[];
    canvasResizePolicy: number;
    focusCanvas: boolean;
    persistentPaths: string[];
    onProgress: (received: number, total: number) => void;
    onExit: () => void;
  }): Engine;
  isWebGLAvailable(version: number): boolean;
};

const base = '/odyssey-godot/voyage';
const host = window as Window & { Engine?: Loader; careerSea?: object };
let loader: Promise<Loader> | undefined;
function loadEngine() {
  return loader ??= new Promise<Loader>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = base + '.js';
    script.onload = () => host.Engine ? resolve(host.Engine) : reject(new Error('Missing Godot loader'));
    script.onerror = () => reject(new Error('Unavailable Godot export'));
    document.head.append(script);
  });
}

const directions: Record<string, keyof SceneProps['controls']> = {
  w: 'forward', arrowup: 'forward', s: 'backward', arrowdown: 'backward',
  a: 'left', arrowleft: 'left', d: 'right', arrowright: 'right',
};

export default function GodotSea(props: SceneProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const callbacks = useRef(props);
  callbacks.current = props;
  const [status, setStatus] = useState('Preparing the boat…');
  const [error, setError] = useState<Error>();
  if (error) throw error;

  useEffect(() => {
    const surface = canvas.current!;
    const stage = surface.closest<HTMLElement>('.co-world')!;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const compact = window.matchMedia('(max-height: 540px), (max-width: 767px) and (max-height: 700px)');
    const sidePanel = window.matchMedia('(max-height: 540px) and (min-width: 500px)');
    const pressed = new Set<string>();
    let disposed = false;
    let engine: Engine | undefined;
    const fail = () => {
      if (!disposed) setError(new Error('Unable to start the sea view'));
    };
    const timeout = window.setTimeout(fail, 45000);
    const active = (key: keyof SceneProps['controls']) =>
      Number(callbacks.current.controls[key] || pressed.has(key));
    // Godot reads input on its physics tick. Only discrete events and chart
    // positions cross back into React. No per-frame React render is needed.
    const bridge = {
      pick: 0, x: 0, y: 0,
      get target() { return callbacks.current.destinationId ?? ''; },
      get steer() { return active('right') - active('left'); },
      get throttle() { return active('forward') - active('backward'); },
      get chart() { return callbacks.current.viewMode === 'map'; },
      get reduced() { return motion.matches; },
      get compact() { return compact.matches; },
      get sidePanel() { return sidePanel.matches && callbacks.current.reading; },
      ready() {
        window.clearTimeout(timeout);
        if (!disposed) setStatus('');
      },
      select(id: string) {
        pressed.clear();
        if (!disposed) callbacks.current.onSelect(id);
      },
      arrive(id: string) {
        pressed.clear();
        if (!disposed) callbacks.current.onArrive(id);
      },
      position(x: number, z: number) { if (!disposed) callbacks.current.onPosition?.(x, z); },
    };
    host.careerSea = bridge;
    const resize = () => {
      const { width, height } = stage.getBoundingClientRect();
      const density = Math.min(window.devicePixelRatio, 1.5, 1550 / Math.max(width, height));
      const w = Math.max(1, Math.round(width * density));
      const h = Math.max(1, Math.round(height * density));
      if (surface.width !== w) surface.width = w;
      if (surface.height !== h) surface.height = h;
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(stage);
    const select = (e: PointerEvent) => {
      stage.focus({ preventScroll: true });
      const rect = stage.getBoundingClientRect();
      bridge.x = (e.clientX - rect.left) / rect.width;
      bridge.y = (e.clientY - rect.top) / rect.height;
      bridge.pick++;
    };
    const key = (e: KeyboardEvent) => {
      const direction = directions[e.key.toLowerCase()];
      if (!direction || e.altKey || e.metaKey || e.ctrlKey) return;
      e.preventDefault();
      if (e.type === 'keydown') {
        if (e.repeat) return;
        pressed.add(direction);
        callbacks.current.onManual?.();
      } else pressed.delete(direction);
    };
    const clear = () => pressed.clear();
    stage.addEventListener('pointerdown', select);
    stage.addEventListener('keydown', key);
    stage.addEventListener('keyup', key);
    stage.addEventListener('blur', clear);
    window.addEventListener('blur', clear);
    document.addEventListener('visibilitychange', clear);
    surface.addEventListener('webglcontextlost', fail);

    loadEngine().then(async (Godot) => {
      if (disposed) return;
      // This export uses neither workers nor audio worklets. Check only the
      // APIs the embedded player uses, including on a local device preview.
      if (!Godot.isWebGLAvailable(2) || !window.WebAssembly || !window.fetch) return fail();
      engine = new Godot({
        canvas: surface, executable: base, canvasResizePolicy: 0, focusCanvas: false,
        args: ['--audio-driver', 'Dummy'],
        persistentPaths: [], onExit: fail,
        onProgress: (received, total) => {
          if (total > 0 && !disposed) setStatus((current) => current && 'Preparing the boat… ' + Math.round(received / total * 100) + '%');
        },
      });
      await engine.startGame();
      if (disposed) engine.requestQuit();
    }).catch(fail);
    return () => {
      disposed = true;
      clearTimeout(timeout);
      stage.removeEventListener('pointerdown', select);
      stage.removeEventListener('keydown', key);
      stage.removeEventListener('keyup', key);
      stage.removeEventListener('blur', clear);
      window.removeEventListener('blur', clear);
      document.removeEventListener('visibilitychange', clear);
      surface.removeEventListener('webglcontextlost', fail);
      observer.disconnect();
      if (host.careerSea === bridge) delete host.careerSea;
      engine?.requestQuit();
    };
  }, []);

  return <>
    <canvas ref={canvas} id="odyssey-sea" tabIndex={-1} aria-hidden="true" />
    {status && <div className="co-load-screen" role="status">{status}</div>}
  </>;
}
