import { z } from "zod";
import { Bot } from "../discord/bot.ts";
import { Clock } from "../lib/clock.ts";
import { CronJob, Scheduler } from "../lib/cron.ts";
import { HttpService } from "../lib/http-service.ts";
import time from "../lib/time.ts";

export class DadJokeBot implements Disposable {
  private static readonly jokeResponseSchema = z.object({
    body: z
      .array(
        z.object({
          setup: z.string().trim().min(1).max(2000),
          punchline: z.string().trim().min(1).max(2000),
        }),
      )
      .nonempty(),
  });

  private readonly cron: CronJob;

  constructor(
    private readonly bot: Bot,
    private readonly rapidAPI: { url: string; key: string },
    private readonly http: HttpService,
    private readonly clock: Clock,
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
    let joke: { setup: string; punchline: string };

    try {
      joke = await this.fetchJoke();
    } catch (error) {
      console.warn("[DadJokeBot] RapidAPI request failed:", error);
      await this.bot.send(
        "Sorry folks, no dad joke today. The joke API is down, so you're spared.",
      );
      return;
    }

    await this.bot.send(joke.setup);
    await this.clock.sleep(20 * time.Second);
    await this.bot.send(joke.punchline);
  }

  private async fetchJoke() {
    const response = await this.http.get(this.rapidAPI.url, {
      headers: {
        "X-Rapidapi-Key": this.rapidAPI.key,
        "X-Rapidapi-Host": "dad-jokes.p.rapidapi.com",
      },
      signal: AbortSignal.timeout(10 * time.Second),
    });

    if (!response.ok) {
      throw new Error(`RapidAPI returned HTTP ${response.status}`);
    }

    const {
      body: [joke],
    } = DadJokeBot.jokeResponseSchema.parse(await response.json());

    return joke;
  }
}
