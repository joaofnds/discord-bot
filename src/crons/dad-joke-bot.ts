import { CronJob, Scheduler } from "../lib/cron.ts";
import { DadJokes } from "../lib/dad-jokes.ts";
import { Bot } from "../discord/bot.ts";

export class DadJokeBot implements Disposable {
  private readonly cron: CronJob;

  constructor(
    private readonly bot: Bot,
    private readonly jokes: Pick<DadJokes, "get">,
    private readonly sleep: (ms: number) => Promise<void>,
    scheduler: Scheduler,
  ) {
    this.cron = new CronJob(
      {
        cronTime: "0 11 * * 1-5",
        timeZone: "America/Sao_Paulo",
        onTick: this.run.bind(this),
      },
      scheduler,
    );
  }

  start() {
    this.cron.start();
  }

  stop() {
    this.cron.stop();
  }

  [Symbol.dispose](): void {
    this.stop();
  }

  async run() {
    const { setup, punchline } = await this.jokes.get();
    await this.bot.send(setup);
    await this.sleep(20_000);
    await this.bot.send(punchline);
  }
}
