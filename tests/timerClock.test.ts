import { describe, expect, it, vi } from 'vitest';
import { TimerClock } from '../src/shims/timerClock';

describe('TimerClock', () => {
  it('starts on first getDelta when autoStart is true', () => {
    const clock = new TimerClock(true);
    expect(clock.getDelta()).toBe(0);
    expect(clock.running).toBe(true);
  });

  it('returns zero delta while stopped', () => {
    const clock = new TimerClock(false);
    clock.running = false;
    expect(clock.getDelta()).toBe(0);
  });

  it('accumulates elapsed time while running', () => {
    vi.useFakeTimers();
  try {
      const clock = new TimerClock(true);
      clock.start();
      vi.advanceTimersByTime(100);
      const delta = clock.getDelta();
      expect(delta).toBeGreaterThan(0);
      expect(clock.elapsedTime).toBeGreaterThan(0);
    } finally {
      vi.useRealTimers();
    }
  });
});