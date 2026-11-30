#!/usr/bin/env node
import * as ui from '@clack/prompts';
import { serveDevice } from '@midscene/connect/server';
import clipboard from 'clipboardy';
import { Command } from 'commander';
import { defaultMcpUrl, physiclawDevice } from './device.js';

import { getConnectOrigin, parsePort, shellArgument } from './utils.js';

async function main() {
  const options = new Command()
    .name('midscene-physiclaw')
    .description('Connect a PhysiClaw MCP device to Midscene.')
    .option('--mcp-url <url>', 'PhysiClaw MCP endpoint', defaultMcpUrl)
    .option('--host <host>', 'Connect listen address', '0.0.0.0')
    .option('--port <port>', 'Connect listen port', parsePort, 5820)
    .allowExcessArguments(false)
    .parse()
    .opts<{ mcpUrl: string; host: string; port: number }>();
  const mcpUrl = new URL(options.mcpUrl);
  if (mcpUrl.protocol !== 'http:' && mcpUrl.protocol !== 'https:')
    throw new Error('PhysiClaw MCP URL must use http:// or https://.');
  const interactive = process.stdin.isTTY && process.stdout.isTTY;
  ui.intro('Midscene PhysiClaw');
  const progress = interactive ? ui.spinner() : undefined;
  progress?.start('Connecting to PhysiClaw');
  let service;
  try {
    service = await serveDevice(physiclawDevice, {
      host: options.host,
      port: options.port,
      token: process.env.MIDSCENE_CONNECT_TOKEN || undefined,
      options: { mcpUrl: mcpUrl.href },
    });
  } catch (error) {
    progress?.stop('Connection failed', 1);
    throw error;
  }
  progress?.stop('Connected to PhysiClaw');
  if (service.token && !interactive && !process.env.MIDSCENE_CONNECT_TOKEN) {
    await service.close();
    throw new Error(
      'Set MIDSCENE_CONNECT_TOKEN to run an authenticated listener without an interactive terminal.',
    );
  }
  const connectOrigin = await getConnectOrigin(service.url);
  ui.log.info(
    [
      `PhysiClaw MCP     ${mcpUrl.origin}${mcpUrl.pathname}`,
      `Midscene Connect  ${connectOrigin}`,
    ].join('\n'),
  );
  const command = `npx @midscene/connect playground --url ${shellArgument(connectOrigin)}`;
  const example = service.token ? `${command} --token <token>` : command;
  if (interactive) ui.note(example, 'Try it in Playground');
  else console.log(example);

  let closing = false;
  const close = async () => {
    if (closing) return;
    closing = true;
    try {
      await service.close();
    } finally {
      process.exit(0);
    }
  };
  process.once('SIGINT', close);
  process.once('SIGTERM', close);
  if (interactive) {
    while (true) {
      const key = await ui.selectKey({
        message: 'Shortcuts',
        options: [
          { value: 'c', label: 'Copy Playground command' },
          ...(service.token ? [{ value: 't', label: 'Reveal token' }] : []),
        ],
      });
      if (ui.isCancel(key)) {
        await close();
        return;
      }
      if (key === 't') {
        ui.log.info(`Token  ${service.token}`);
      } else if (key === 'c') {
        try {
          await clipboard.write(
            service.token
              ? `${command} --token ${shellArgument(service.token)}`
              : command,
          );
          ui.log.success('Playground command copied');
        } catch {
          ui.log.warn('Clipboard unavailable. Copy the command shown above.');
        }
      }
    }
  } else if (service.token) {
    ui.log.info('Use MIDSCENE_CONNECT_TOKEN on the Playground computer.');
  }
}

main().catch((error) => {
  ui.log.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
