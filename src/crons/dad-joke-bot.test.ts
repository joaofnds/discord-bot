import { describe, expect, it } from "bun:test";
import { FakeScheduler } from "../../test/fake-scheduler.ts";
import { WebhookBotMock } from "../../test/webhook-bot-mock.ts";
import { DadJokes, fallbackJokes } from "../lib/dad-jokes.ts";
import { DadJokeBot } from "./dad-joke-bot.ts";

const first = {
  pick<T>(items: readonly T[]) {
    return items[0];
  },
};

function scenario(
  request: (request: Request) => Promise<Response>,
  wait: () => Promise<void> = () => Promise.resolve(),
) {
  const webhook = new WebhookBotMock("dad");
  const jokes = new DadJokes(
    "https://dad-jokes.p.rapidapi.com/random",
    "fake",
    request,
    first,
  );
  const delays: number[] = [];
  const bot = new DadJokeBot(
    webhook,
    jokes,
    (ms) => {
      delays.push(ms);
      return wait();
    },
    new FakeScheduler(),
  );
  return { bot, webhook, delays };
}

describe(DadJokeBot.name, () => {
  it("sends the provider setup and waits twenty seconds for the punchline", async () => {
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
      () => {
        paused.resolve();
        return resume.promise;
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
    expect(webhook.messages).toEqual(["Question?", "Answer!"]);
    expect(delays).toEqual([20000]);
  });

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
      () => Response.json({ body: [{ setup: "Incomplete", punchline: " " }] }),
    ],
    ["invalid JSON", () => new Response("unavailable")],
    [
      "a timeout",
      () => {
        throw new DOMException("timeout", "TimeoutError");
      },
    ],
  ] as const)("sends one complete local joke after %s", async (_, response) => {
    const { bot, webhook, delays } = scenario(() =>
      Promise.resolve().then(response),
    );
    await bot.run();
    expect(webhook.messages).toEqual([
      fallbackJokes[0].setup,
      fallbackJokes[0].punchline,
    ]);
    expect(delays).toEqual([20000]);
  });
});
