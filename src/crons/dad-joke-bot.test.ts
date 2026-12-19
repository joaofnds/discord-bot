import { beforeEach, describe, expect, it } from "bun:test";
import { FakeClock } from "../../test/fake-clock.ts";
import { FakeHttpService } from "../../test/fake-http-service.ts";
import { FakeScheduler } from "../../test/fake-scheduler.ts";
import { WebhookBotMock } from "../../test/webhook-bot-mock.ts";
import type { Bot } from "../discord/bot.ts";
import time from "../lib/time.ts";
import { DadJokeBot } from "./dad-joke-bot.ts";

describe(DadJokeBot.name, () => {
  const apiDownMessage =
    "Sorry folks, no dad joke today. The joke API is down, so you're spared.";

  let webhook: WebhookBotMock;
  let http: FakeHttpService;
  let clock: FakeClock;
  let bot: DadJokeBot;

  beforeEach(() => {
    webhook = new WebhookBotMock("dad");
    http = new FakeHttpService();
    clock = new FakeClock();
    bot = new DadJokeBot(
      webhook,
      { url: "https://dad-jokes.p.rapidapi.com/random", key: "fake" },
      http,
      clock,
      new FakeScheduler(),
    );
  });

  it("sends the setup and waits twenty seconds before sending the punchline", async () => {
    const timeline: Array<{ content: string; at: Date }> = [];
    const timedBot: Bot = {
      send: (content) => {
        timeline.push({ content, at: clock.now() });
        return Promise.resolve();
      },
    };
    const timedDadBot = new DadJokeBot(
      timedBot,
      { url: "https://dad-jokes.p.rapidapi.com/random", key: "fake" },
      http,
      clock,
      new FakeScheduler(),
    );
    http.respondWith(
      Response.json({
        body: [{ setup: " Question? ", punchline: "Answer!" }],
      }),
    );

    await timedDadBot.run();

    expect(http.requests).toHaveLength(1);
    const request = http.requests[0];
    const headers = new Headers(request.options?.headers);
    expect(request.method).toBe("GET");
    expect(request.url).toBe("https://dad-jokes.p.rapidapi.com/random");
    expect(headers.get("X-Rapidapi-Key")).toBe("fake");
    expect(headers.get("X-Rapidapi-Host")).toBe("dad-jokes.p.rapidapi.com");
    expect(request.options?.signal?.aborted).toBe(false);
    expect(timeline).toEqual([
      { content: "Question?", at: new Date(0) },
      { content: "Answer!", at: new Date(20 * time.Second) },
    ]);
    expect(clock.sleeps).toEqual([20 * time.Second]);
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
    ] as const)(
      "posts the API-down message without waiting after %s",
      async (_, response) => {
        http.respondWith(response());

        await bot.run();

        expect(webhook.messages).toEqual([apiDownMessage]);
        expect(clock.sleeps).toEqual([]);
      },
    );

    it("posts the API-down message without waiting after a timeout", async () => {
      http.failWith(new DOMException("timeout", "TimeoutError"));

      await bot.run();

      expect(webhook.messages).toEqual([apiDownMessage]);
      expect(clock.sleeps).toEqual([]);
    });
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
      const botWithFailingWebhook = new DadJokeBot(
        failingBot,
        { url: "https://dad-jokes.p.rapidapi.com/random", key: "fake" },
        http,
        clock,
        new FakeScheduler(),
      );
      http.respondWith(
        Response.json({
          body: [{ setup: "Question?", punchline: "Answer!" }],
        }),
      );

      await expect(botWithFailingWebhook.run()).rejects.toThrow(
        "webhook failed",
      );

      expect(sent).toEqual(["Question?"]);
      expect(clock.sleeps).toEqual([]);
    });
  });
});
