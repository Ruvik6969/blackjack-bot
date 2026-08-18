import { Bot, GrammyError, HttpError, InlineKeyboard } from 'grammy';
import { env, isHttps } from './env.js';
import { health, startHealthServer } from './health.js';
import { pickLanguage, t } from './messages.js';

/**
 * The bot is deliberately tiny: it is the door to the Mini App and nothing else.
 * All of the analysis lives in the web app.
 */
const bot = new Bot(env.botToken);

function keyboard(language: ReturnType<typeof pickLanguage>): InlineKeyboard {
  const label = t(language).openButton;
  // Telegram only accepts https URLs for web_app buttons. During local development
  // over plain http the button falls back to a normal link so the bot still works.
  return isHttps(env.webAppUrl)
    ? new InlineKeyboard().webApp(label, env.webAppUrl)
    : new InlineKeyboard().url(label, env.webAppUrl);
}

bot.command('start', async (ctx) => {
  const language = pickLanguage(ctx.from?.language_code);
  await ctx.reply(t(language).start, {
    parse_mode: 'HTML',
    reply_markup: keyboard(language),
    link_preview_options: { is_disabled: true },
  });
});

bot.command('help', async (ctx) => {
  const language = pickLanguage(ctx.from?.language_code);
  await ctx.reply(t(language).help, {
    parse_mode: 'HTML',
    reply_markup: keyboard(language),
    link_preview_options: { is_disabled: true },
  });
});

bot.on('message:text', async (ctx) => {
  const language = pickLanguage(ctx.from?.language_code);
  await ctx.reply(t(language).unknown, { reply_markup: keyboard(language) });
});

bot.catch(async (error) => {
  const ctx = error.ctx;
  const cause = error.error;
  if (cause instanceof GrammyError) {
    console.error(`Telegram API rejected the request: ${cause.description}`);
  } else if (cause instanceof HttpError) {
    console.error('Could not reach Telegram:', cause.message);
  } else {
    console.error('Unhandled bot error:', cause);
  }
  health.lastError = cause instanceof Error ? cause.message : String(cause);
  try {
    const language = pickLanguage(ctx.from?.language_code);
    await ctx.reply(t(language).error);
  } catch {
    // The original update may no longer be answerable; the log above is the record.
  }
});

async function main(): Promise<void> {
  if (!isHttps(env.webAppUrl)) {
    console.warn(
      `WEBAPP_URL is "${env.webAppUrl}", which is not https.\n` +
        'Telegram only opens Mini Apps over https, so the button will open a normal link instead.\n' +
        'For local testing run an https tunnel (see README, "Running the bot") and set WEBAPP_URL to that address.',
    );
  } else {
    // Put the app behind the chat menu button as well, so it is reachable at any time.
    await bot.api.setChatMenuButton({
      menu_button: { type: 'web_app', text: t('en').menuButton, web_app: { url: env.webAppUrl } },
    });
  }

  await bot.api.setMyCommands([
    { command: 'start', description: 'Open Blackjack Assistant' },
    { command: 'help', description: 'How the assistant works' },
  ]);

  const me = await bot.api.getMe();
  health.username = me.username;
  console.log(`Bot @${me.username} is running. Mini App URL: ${env.webAppUrl}`);

  const healthServer = env.healthPort === null ? null : startHealthServer(env.healthPort);
  if (healthServer) console.log(`Health endpoint on :${env.healthPort}/health`);

  const stop = async (): Promise<void> => {
    console.log('Stopping bot...');
    health.polling = false;
    // Close the health socket before exiting, so the runtime never tears down a
    // handle that is still open.
    healthServer?.close();
    // Let Telegram finish the current getUpdates call so no update is lost mid-flight.
    await bot.stop();
    process.exit(0);
  };
  process.once('SIGINT', () => void stop());
  process.once('SIGTERM', () => void stop());

  await bot.start({
    drop_pending_updates: true,
    onStart: () => {
      health.polling = true;
      health.startedAt = Date.now();
      health.lastError = null;
      console.log('Long polling started.');
    },
  });
}

main().catch((error: unknown) => {
  if (error instanceof GrammyError && error.error_code === 401) {
    console.error(
      'Telegram rejected the bot token (401 Unauthorized).\n' +
        'Check BOT_TOKEN in .env against the token @BotFather gave you — /mybots then "API Token".',
    );
    process.exit(1);
  }
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
