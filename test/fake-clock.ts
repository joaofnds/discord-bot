import { Clock } from "../src/lib/clock.ts";

export class FakeClock implements Clock {
  private nowValue: Date;
  readonly sleeps: number[] = [];

  constructor(nowValue: Date = new Date(0)) {
    this.nowValue = nowValue;
  }

  now(): Date {
    return this.nowValue;
  }

  sleep(ms: number): Promise<void> {
    this.sleeps.push(ms);
    this.tickBy(ms);
    return Promise.resolve();
  }

  tick(): void {
    this.tickBy(1);
  }

  tickBy(ms: number): void {
    this.nowValue = new Date(this.nowValue.getTime() + ms);
  }
}
