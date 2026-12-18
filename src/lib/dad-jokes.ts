import { z } from "zod";
import { Random } from "./random.ts";

const line = z.string().trim().min(1).max(2000);
const responseSchema = z.object({
  body: z.array(z.object({ setup: line, punchline: line })).nonempty(),
});

export const fallbackJokes = [
  {
    setup: "What did the ocean say to the beach?",
    punchline: "Nothing. It just waved.",
  },
  {
    setup: "Why did the scarecrow win an award?",
    punchline: "He was outstanding in his field.",
  },
  {
    setup: "What do you call a factory that makes OK products?",
    punchline: "A satisfactory.",
  },
  { setup: "Why did the bicycle fall over?", punchline: "It was two-tired." },
  {
    setup: "How does a penguin build its house?",
    punchline: "Igloos it together.",
  },
];

export class DadJokes {
  constructor(
    private readonly url: string,
    private readonly key: string,
    private readonly request: (request: Request) => Promise<Response>,
    private readonly random: Pick<Random, "pick">,
  ) {}

  async get() {
    const request = new Request(this.url, {
      headers: {
        "X-Rapidapi-Key": this.key,
        "X-Rapidapi-Host": "dad-jokes.p.rapidapi.com",
      },
      signal: AbortSignal.timeout(10_000),
    });
    try {
      const response = await this.request(request);
      if (!response.ok) return this.fallback(`HTTP ${response.status}`);
      const result = responseSchema.safeParse(await response.json());
      if (!result.success) return this.fallback("invalid joke");
      return result.data.body[0];
    } catch (error) {
      return this.fallback(
        error instanceof Error ? error.name : "request failed",
      );
    }
  }

  private fallback(reason: string) {
    console.warn(`[DadJokeBot] RapidAPI: ${reason}. Using a local joke.`);
    return this.random.pick(fallbackJokes);
  }
}
