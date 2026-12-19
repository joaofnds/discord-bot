import { Client, Events, GatewayIntentBits } from "discord.js";
import { Abbrev } from "./chain/abbrev.ts";
import { BotAuthorGuard } from "./chain/bot-author-guard.ts";
import { DeleteReply } from "./chain/delete-reply.ts";
import { GitHubIssue } from "./chain/github-issue.ts";
import { linkChain } from "./chain/link-chain.ts";
import { MP3 } from "./chain/mp3.ts";
import { PragTip } from "./chain/pragtip.ts";
import { Repeat } from "./chain/repeat.ts";
import { Reply } from "./chain/reply.ts";
import { Say } from "./chain/say.ts";
import { Timeout } from "./chain/timeout.ts";
import { XKCD } from "./chain/xkcd.ts";
import {
  handleMp3Autocomplete,
  handleMp3Command,
  initializeMyinstants,
  initializeSoundCloud,
} from "./commands/mp3.ts";
import { registerCommands } from "./commands/register.ts";
import { SayCommand } from "./commands/say.ts";
import { Config } from "./config.ts";
import { livefireTextChannelID, purpurinaTextChannelID } from "./const.ts";
import { AccountantBot } from "./crons/accountant-bot.ts";
import { ClaudeStatusBot } from "./crons/claude-status-bot.ts";
import { DadJokeBot } from "./crons/dad-joke-bot.ts";
import { DevDadJokeBot } from "./crons/dev-dad-joke-bot.ts";
import { PragTipBot } from "./crons/prag-tip-bot.ts";
import { RatesBot } from "./crons/rates-bot.ts";
import { Stanley5pmCron } from "./crons/stanley-5pm.ts";
import { SundayBot } from "./crons/sunday-bot.ts";
import { Wed4pmCron } from "./crons/wed-4pm.ts";
import { ClientWrapper } from "./discord/client-wrapper.ts";
import { WebhookBot } from "./discord/webhook-bot.ts";
import { ClaudeStatusAPI } from "./lib/claude-status-api.ts";
import { BunScheduler } from "./lib/bun-scheduler.ts";
import { ExchangeRates } from "./lib/exchange-rates.ts";
import { FetchHttpService } from "./lib/fetch-http-service.ts";
import { FishSpeech } from "./lib/fish-speech.ts";
import { NativeClock } from "./lib/native-clock.ts";
import { MyinstantsAPI } from "./lib/myinstants-api.ts";
import { MathRandom } from "./lib/random.ts";
import { JimpSlicer } from "./lib/slicer.ts";
import { SoundCloudAPI } from "./lib/soundcloud-api.ts";
import time from "./lib/time.ts";
import { XKCDAPI } from "./lib/xkcd-api.ts";

const config = Config.fromEnv();
const clock = new NativeClock();
const http = new FetchHttpService();
const say = new SayCommand(new FishSpeech(config.fishApiKey, fetch));
const random = new MathRandom();
const scheduler = new BunScheduler();
const soundcloudApi = new SoundCloudAPI(
  config.soundcloudUserId,
  config.soundcloudClientId,
);
const myinstantsApi = new MyinstantsAPI();
initializeSoundCloud(soundcloudApi);
initializeMyinstants(myinstantsApi);

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
});

const messageCreateChain = linkChain(
  new BotAuthorGuard(),
  new Abbrev(),
  new Timeout(10 * time.Minute),
  new Repeat(),
  new Reply({ random, randomFolk: config.randomFolk }),
  new PragTip(),
  new XKCD(new XKCDAPI(random), new JimpSlicer()),
  new GitHubIssue("https://github.com/livefire-dev/lf-lms/issues", [
    livefireTextChannelID,
    purpurinaTextChannelID,
  ]),
);

const messageDeleteChain = linkChain(new BotAuthorGuard(), new DeleteReply());

const interactionCreateChain = linkChain(
  new MP3(handleMp3Autocomplete, handleMp3Command),
  new Say(say),
);

const crons = [
  new PragTipBot(new WebhookBot(config.pragTipBotURL), random, scheduler),
  new RatesBot(
    new WebhookBot(config.trillionaireDadBotURL),
    new WebhookBot(config.billionaireDadBotURL),
    new WebhookBot(config.richDadBotURL),
    new WebhookBot(config.poorDadBotURL),
    new WebhookBot(config.brokeDadBotURL),
    new ExchangeRates(config.openExchangeRatesAppID),
    scheduler,
  ),
  new DadJokeBot(
    new WebhookBot(config.dadBotURL),
    { url: config.rapidAPIURL, key: config.rapidAPIKey },
    http,
    clock,
    scheduler,
  ),
  new DevDadJokeBot(
    new WebhookBot(config.dadBotURL),
    "https://v2.jokeapi.dev/joke/Programming",
    scheduler,
  ),
  new SundayBot(new WebhookBot(config.sundayBotURL), scheduler),
  new Stanley5pmCron(
    new ClientWrapper(client),
    new WebhookBot(config.stanleyBotURL),
    scheduler,
  ),
  new Wed4pmCron(new WebhookBot(config.wed4pmBot), scheduler),
  new AccountantBot(new WebhookBot(config.accountantBotURL), scheduler),
  new ClaudeStatusBot(
    new ClaudeStatusAPI(),
    new WebhookBot(config.claudeOutageBotURL),
    clock,
    random,
    scheduler,
  ),
];

function exit(code: number) {
  crons.forEach((cron) => cron.stop());
  void client.destroy();
  process.exit(code);
}

await client
  .on(Events.ClientReady, async () => {
    await registerCommands(config.token, config.applicationId, config.guildId);
    crons.forEach((cron) => cron.start());
    console.log("bot is ready");
  })
  .on(Events.InteractionCreate, async (interaction) => {
    await interactionCreateChain.handle(interaction);
  })
  .on(Events.MessageCreate, async (m) => await messageCreateChain.handle(m))
  .on(Events.MessageDelete, async (m) => await messageDeleteChain.handle(m))
  .on(Events.ShardDisconnect, () => {
    console.error("received shard disconnect, exiting...");
    exit(1);
  })
  .login(config.token);

for (const signal of ["SIGINT", "SIGTERM", "SIGABRT"] as const) {
  process.on(signal, () => {
    console.log(`received ${signal}, exiting...`);
    exit(0);
  });
}
