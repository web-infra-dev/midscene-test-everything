#!/usr/bin/env node
import { styleText } from 'node:util';
import { serveDevice } from '@midscene/connect/server';
import { Command } from 'commander';
import esp32Device from './device.js';
import { getBoardIdentity, resolveDevice } from './esp32agent.js';

async function main() {
  const values = new Command()
    .name('ios-esp32')
    .description('Connect an iPhone to Midscene through an ESP32 board')
    .option(
      '--device <id>',
      'Board ID (also ESP32AGENT_DEVICE); omit to discover boards',
    )
    .option('--host <host>', 'Listen address', '127.0.0.1')
    .option('--port <port>', 'Listen port', Number, 5820)
    .option(
      '--stale-retry-ms <ms>',
      'Additional screenshot retry time in milliseconds',
      Number,
      10_000,
    )
    .allowExcessArguments(false)
    .parse()
    .opts<{
      device?: string;
      host: string;
      port: number;
      staleRetryMs: number;
    }>();

  const board = await resolveDevice(values.device);
  const served = await serveDevice(esp32Device, {
    host: values.host,
    port: values.port,
    options: { device: board.id, staleRetryMs: values.staleRetryMs },
  });
  const { url, token } = served;

  const stop = () => {
    served.close().finally(() => process.exit(0));
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);

  const interactive = process.stdout.isTTY;
  const row = (label: string, value: string) =>
    `  ${styleText('bold', label.padEnd(9))}${value}`;

  if (interactive) {
    console.log(
      `\n  ${styleText('bold', 'Midscene Connect')}\n  ${styleText('cyan', url)}\n`,
    );
    console.log(row('Docs', `${url}/api/docs/`));
    console.log(row('Token', token ?? 'Not required on localhost'));
  } else {
    console.log(`Connect URL: ${url}`);
    console.log(`API docs: ${url}/api/docs/`);
    console.log(`Connect token: ${token ?? 'not required (loopback)'}`);
  }

  const info = board.name
    ? board
    : await getBoardIdentity(board.id).catch(() => undefined);
  const identity = [info?.id || board.id, info?.name]
    .filter(Boolean)
    .join(' · ');
  console.log(
    interactive ? `\n${row('Device', identity)}\n` : `Device: ${identity}`,
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
