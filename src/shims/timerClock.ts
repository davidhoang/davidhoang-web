import { Timer } from 'three-core';

/**
 * Drop-in replacement for {@link THREE.Clock} backed by {@link THREE.Timer}.
 * Lives under shims (not utils) so site-wide chunks never pull three via the alias.
 * Matches the Clock API that @react-three/fiber still expects (r183 deprecation).
 */
export class TimerClock {
  autoStart: boolean;
  startTime = 0;
  oldTime = 0;
  elapsedTime = 0;
  running = false;

  private readonly timer: Timer;

  constructor(autoStart = true) {
    this.autoStart = autoStart;
    this.timer = new Timer();
    // Intentionally omit timer.connect(document): legacy Clock had no visibility
    // listener, and R3F never disposes its internal Clock on unmount.
  }

  start(): void {
    this.timer.reset();
    this.startTime = performance.now();
    this.oldTime = this.startTime;
    this.elapsedTime = 0;
    this.running = true;
  }

  stop(): void {
    this.getElapsedTime();
    this.running = false;
    this.autoStart = false;
  }

  getElapsedTime(): number {
    this.getDelta();
    return this.elapsedTime;
  }

  getDelta(): number {
    if (this.autoStart && !this.running) {
      this.start();
      return 0;
    }

    if (!this.running) {
      return 0;
    }

    this.timer.update();
    const diff = this.timer.getDelta();
    this.oldTime = performance.now();
    this.elapsedTime += diff;
    return diff;
  }

  dispose(): void {
    this.timer.dispose();
  }
}