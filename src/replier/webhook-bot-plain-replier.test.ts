import { describe, expect, it } from "bun:test";
import { Bot } from "../discord/bot.ts";
import { WebhookBotPlanReplier } from "./webhook-bot-plain-replier.ts";

describe(WebhookBotPlanReplier.name, () => {
  it("handles failed webhook delivery without replying in the channel", () => {
    const failingBot: Bot = {
      send: () => Promise.reject(new Error("delivery failed")),
    };
    const replier = new WebhookBotPlanReplier(failingBot, "hello", /hi/);

    const reply = replier.reply("hi");

    expect(reply).toBeUndefined();
  });
});
