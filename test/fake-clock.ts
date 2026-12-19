import { Clock } from "../src/lib/clock.ts";

interface PendingSleep {
  readonly wakeAt: number;
  readonly resolve: () => void;
}

export class FakeClock implements Clock {
  private nowValue: Date;
  private pending: PendingSleep[] = [];
  private sleepWaiters: Array<() => void> = [];
  readonly sleeps: number[] = [];

  constructor(nowValue: Date = new Date(0)) {
    this.nowValue = nowValue;
  }

  now(): Date {
    return this.nowValue;
  }

  sleep(ms: number): Promise<void> {
    this.sleeps.push(ms);

    if (ms <= 0) {
      return Promise.resolve();
    }

    return new Promise((resolve) => {
      this.pending.push({
        wakeAt: this.nowValue.getTime() + ms,
        resolve,
      });
      this.pending.sort((a, b) => a.wakeAt - b.wakeAt);

      const waiters = this.sleepWaiters;
      this.sleepWaiters = [];
      for (const notify of waiters) {
        notify();
      }
    });
  }

  waitForSleep(): Promise<void> {
    if (this.pending.length > 0) {
      return Promise.resolve();
    }

    return new Promise((resolve) => {
      this.sleepWaiters.push(resolve);
    });
  }

  tick(): void {
    this.tickBy(1);
  }

  tickBy(ms: number): void {
    this.nowValue = new Date(this.nowValue.getTime() + ms);
    const current = this.nowValue.getTime();

    while (this.pending.length > 0 && this.pending[0].wakeAt <= current) {
      const due = this.pending.shift();
      due?.resolve();
    }
  }

  flush(): void {
    const last = this.pending[this.pending.length - 1];
    if (!last) {
      return;
    }

    this.tickBy(last.wakeAt - this.nowValue.getTime());
  }

  reset(nowValue: Date = new Date(0)): void {
    this.nowValue = nowValue;
    this.pending = [];
    this.sleepWaiters = [];
    this.sleeps.length = 0;
  }
}
