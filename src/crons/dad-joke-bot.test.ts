import { describe, expect, it } from "bun:test";
import { FakeScheduler } from "../../test/fake-scheduler.ts";
import { WebhookBotMock } from "../../test/webhook-bot-mock.ts";
import type { Bot } from "../discord/bot.ts";
import { DadJokeBot } from "./dad-joke-bot.ts";

const apiDownMessage =
  "Sorry folks, no dad joke today. The joke API is down, so you're spared.";

function scenario(
  request: (request: Request) => Promise<Response>,
  options: {
    bot?: Bot;
    wait?: () => Promise<void>;
  } = {},
) {
  const webhook = new WebhookBotMock("dad");
  const delays: number[] = [];
  const wait = options.wait ?? (() => Promise.resolve());
  const bot = new DadJokeBot(
    options.bot ?? webhook,
    { url: "https://dad-jokes.p.rapidapi.com/random", key: "fake" },
    request,
    (ms) => {
      delays.push(ms);
      return wait();
    },
    new FakeScheduler(),
  );

  return { bot, webhook, delays };
}

describe(DadJokeBot.name, () => {
  it("sends the setup and waits twenty seconds before sending the punchline", async () => {
    const paused = Promise.withResolvers<void>();
    const resume = Promise.withResolvers<void>();
    const requests: Request[] = [];
    const { bot, webhook, delays } = scenario(
      (request) => {
        requests.push(request);
        return Promise.resolve(
          Response.json({
            body: [{ setup: " Question? ", punchline: "Answer!" }],
          }),
        );
      },
      {
        wait: () => {
          paused.resolve();
          return resume.promise;
        },
      },
    );

    const delivery = bot.run();
    await paused.promise;
    expect(webhook.messages).toEqual(["Question?"]);
    resume.resolve();
    await delivery;

    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe("https://dad-jokes.p.rapidapi.com/random");
    expect(requests[0].headers.get("X-Rapidapi-Key")).toBe("fake");
    expect(requests[0].headers.get("X-Rapidapi-Host")).toBe(
      "dad-jokes.p.rapidapi.com",
    );
    expect(requests[0].signal.aborted).toBe(false);
    expect(webhook.messages).toEqual(["Question?", "Answer!"]);
    expect(delays).toEqual([20_000]);
  });

  describe("when RapidAPI fails", () => {
    it.each([
      [
        "a provider error",
        () =>
          Response.json(
            { success: false, error: "unavailable" },
            { status: 500 },
          ),
      ],
      [
        "an HTTP error with a joke payload",
        () =>
          Response.json(
            { body: [{ setup: "Question?", punchline: "Answer!" }] },
            { status: 500 },
          ),
      ],
      [
        "an oversized setup",
        () =>
          Response.json({
            body: [{ setup: "a".repeat(2001), punchline: "Answer!" }],
          }),
      ],
      ["a missing body", () => Response.json({})],
      ["an empty list", () => Response.json({ body: [] })],
      [
        "a blank punchline",
        () =>
          Response.json({ body: [{ setup: "Incomplete", punchline: " " }] }),
      ],
      ["invalid JSON", () => new Response("unavailable")],
      [
        "a timeout",
        () => {
          throw new DOMException("timeout", "TimeoutError");
        },
      ],
    ] as const)(
      "posts the API-down message without waiting after %s",
      async (_, response) => {
        const { bot, webhook, delays } = scenario(() =>
          Promise.resolve().then(response),
        );

        await bot.run();

        expect(webhook.messages).toEqual([apiDownMessage]);
        expect(delays).toEqual([]);
      },
    );
  });

  describe("when Discord delivery fails", () => {
    it("propagates the error without waiting or sending the API-down message", async () => {
      const sent: string[] = [];
      const failingBot: Bot = {
        send: (content) => {
          sent.push(content);
          return Promise.reject(new Error("webhook failed"));
        },
      };
      const { bot, delays } = scenario(
        () =>
          Promise.resolve(
            Response.json({
              body: [{ setup: "Question?", punchline: "Answer!" }],
            }),
          ),
        { bot: failingBot },
      );

      await expect(bot.run()).rejects.toThrow("webhook failed");

      expect(sent).toEqual(["Question?"]);
      expect(delays).toEqual([]);
    });
  });
});
