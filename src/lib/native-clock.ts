import { Clock } from "./clock.ts";

export class NativeClock implements Clock {
  now(): Date {
    return new Date();
  }

  sleep(ms: number): Promise<void> {
    return Bun.sleep(ms);
  }
}
