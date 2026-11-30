import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import {
  type CallToolRequest,
  CallToolRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { onTestFinished, test } from '@rstest/core';

for (const lan of [false, true])
  test(lan
    ? 'Default listener accepts the configured token without logging it'
    : 'CLI serves a PhysiClaw MCP session over Connect', async () => {
    const calls: CallToolRequest['params'][] = [];
    const meta = {
      width: 100,
      height: 200,
      coordinate_space: 'phone_screen_normalized',
    };
    const image = {
      type: 'image',
      mimeType: 'image/png',
      data: 'iVBORw0KGgoAAAANSUhEUgAAAGQAAADICAAAAAA7VxsdAAAAKklEQVR4nO3BMQEAAADCoPVPbQlPoAAAAAAAAAAAAAAAAAAAAAAAAADgZ07oAAFuUb5aAAAAAElFTkSuQmCC',
      _meta: { 'physiclaw/observation': meta },
    };
    const mcp = new Server(
      { name: 'test-rig', version: '1' },
      { capabilities: { tools: {} } },
    );
    let capturing = false;
    let onSwipe: (() => void) | undefined;
    mcp.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
      calls.push(params);
      if (capturing)
        return {
          isError: true,
          content: [{ type: 'text', text: 'PhysiClaw is busy' }],
        };
      if (params.name === 'peek') {
        capturing = true;
        await new Promise((resolve) => setTimeout(resolve, 75));
        capturing = false;
        return { content: [image] };
      }
      if (params.name === 'swipe' && onSwipe) {
        const trigger = onSwipe;
        onSwipe = undefined;
        trigger();
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      if (params.name === 'unlock_phone')
        return {
          content: [{ type: 'text', text: 'Failed to find passcode keypad' }],
        };
      if (params.name === 'force_quit')
        return {
          isError: true,
          content: [{ type: 'text', text: 'stylus offline' }],
        };
      return { content: [{ type: 'text', text: 'ok' }] };
    });
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: () => 'test-session',
      enableJsonResponse: true,
    });
    await mcp.connect(transport);
    const http = createServer(
      (req, res) => void transport.handleRequest(req, res),
    );
    await new Promise<void>((resolve) => http.listen(0, '127.0.0.1', resolve));
    onTestFinished(async () => {
      await mcp.close();
      http.closeAllConnections();
      await new Promise<void>((resolve) => http.close(() => resolve()));
    });

    const token = 'integration-test-token';
    const cli = spawn(
      process.execPath,
      [
        resolve('dist/cli.js'),
        '--mcp-url',
        `http://127.0.0.1:${(http.address() as AddressInfo).port}/mcp`,
        ...(lan ? [] : ['--host', '127.0.0.1']),
        '--port',
        '0',
      ],
      {
        stdio: ['ignore', 'pipe', 'inherit'],
        env: { ...process.env, MIDSCENE_CONNECT_TOKEN: lan ? token : '' },
      },
    );
    const exited = once(cli, 'exit');
    onTestFinished(async () => {
      cli.kill();
      await exited;
    });
    const lines = createInterface({ input: cli.stdout });
    let url;
    const output = [];
    for await (const line of lines) {
      output.push(line);
      const match =
        /npx @midscene\/connect playground --url (http:\/\/[^\s/]+:\d+)( --token <token>)?$/.exec(
          line.trim(),
        );
      if (match) {
        url = match[1];
        break;
      }
    }
    assert.ok(url, 'CLI should print a copyable Playground command');
    if (lan) {
      assert.ok(!output.join('\n').includes(token));
      const info = `http://127.0.0.1:${new URL(url).port}/api/info`;
      assert.equal((await fetch(info)).status, 401);
      assert.equal(
        (await fetch(info, { headers: { Authorization: `Bearer ${token}` } }))
          .status,
        200,
      );
      cli.kill();
      await exited;
      return;
    }
    const get = async (path: string) =>
      (await fetch(`${url}/api/${path}`)).json();
    const post = async (path: string, body = {}) => {
      const response = await fetch(`${url}/api/${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      return response.json();
    };
    const info = await get('info');
    assert.deepEqual(info.primitives.sort(), [
      'backButton',
      'doubleClick',
      'homeButton',
      'longPress',
      'swipe',
      'tap',
    ]);
    assert.deepEqual(
      info.actions.map((action: { name: string }) => action.name).sort(),
      ['forceQuit', 'sendToClipboard', 'unlockPhone'],
    );
    const [dimensions, first, second, home] = await Promise.all([
      get('size'),
      get('screenshot'),
      get('screenshot'),
      post('primitives/homeButton'),
    ]);
    assert.deepEqual(dimensions, { width: 100, height: 200 });
    assert.equal(first.height, 200);
    assert.equal(second.height, 200);
    assert.equal(home.ok, true);
    assert.equal(calls.filter((call) => call.name === 'peek').length, 1);
    const point = { x: 25, y: 80 };
    for (const [primitive, tool] of [
      ['tap', 'tap'],
      ['doubleClick', 'double_tap'],
      ['longPress', 'long_press'],
    ]) {
      assert.equal((await post(`primitives/${primitive}`, { point })).ok, true);
      assert.deepEqual(calls.at(-1), {
        name: tool,
        arguments: { bbox: [0.245, 0.3975, 0.255, 0.4025] },
      });
    }
    let peekDuringSwipe: Promise<unknown> | undefined;
    onSwipe = () => {
      peekDuringSwipe = get('screenshot');
    };
    await post('primitives/swipe', {
      from: point,
      to: { x: 26, y: 180 },
      duration: 300,
      repeat: 2,
    });
    assert.ok(peekDuringSwipe);
    await peekDuringSwipe;
    assert.deepEqual(
      calls
        .slice(-3)
        .map((call) =>
          call.name === 'swipe'
            ? [
                call.name,
                call.arguments?.direction,
                call.arguments?.size,
                call.arguments?.speed,
              ]
            : [call.name],
        ),
      [
        ['swipe', 'down', 'l', 'fast'],
        ['swipe', 'down', 'l', 'fast'],
        ['peek'],
      ],
    );
    for (const [primitive, tool] of [
      ['homeButton', 'home_screen'],
      ['backButton', 'go_back'],
    ]) {
      await post(`primitives/${primitive}`);
      assert.equal(calls.at(-1)?.name, tool);
    }
    assert.equal(
      (await post('actions/sendToClipboard', { text: '你好' })).result,
      'ok',
    );
    assert.deepEqual(calls.at(-1), {
      name: 'send_to_clipboard',
      arguments: { text: '你好' },
    });
    assert.match((await post('actions/forceQuit')).error, /stylus offline/);
    assert.match((await post('actions/unlockPhone')).error, /passcode keypad/);
    for (const [duration, speed] of [
      [undefined, 'medium'],
      [100, 'fast'],
      [1200, 'slow'],
    ]) {
      const response = await post('primitives/swipe', {
        from: point,
        to: { x: 26, y: 200 },
        duration,
      });
      assert.equal(response.ok, true);
      assert.equal(calls.at(-1)?.arguments?.speed, speed);
      assert.equal(calls.at(-1)?.arguments?.size, 'l');
    }
    for (const [primitive, tool, duration] of [
      ['tap', 'tap', 80],
      ['longPress', 'long_press', 500],
    ]) {
      assert.equal(
        (await post(`primitives/${primitive}`, { point, duration })).ok,
        true,
      );
      assert.deepEqual(calls.at(-1), {
        name: tool,
        arguments: { bbox: [0.245, 0.3975, 0.255, 0.4025] },
      });
    }
    const count = calls.length;
    assert.match(
      (await post('primitives/tap', { point: { x: 100, y: 0 } })).error,
      /outside/,
    );
    assert.match(
      (await post('primitives/longPress', { point, duration: -1 })).error,
      /duration/,
    );
    assert.equal(calls.length, count);
    meta.coordinate_space = 'camera';
    assert.match((await get('screenshot')).error, /phone_screen_normalized/);
  });

test('CLI rejects non-HTTP MCP URLs', async () => {
  const cli = spawn(
    process.execPath,
    [resolve('dist/cli.js'), '--mcp-url', 'localhost:8048/mcp'],
    { stdio: ['ignore', 'pipe', 'pipe'] },
  );
  let output = '';
  cli.stdout.on('data', (chunk) => {
    output += chunk;
  });
  cli.stderr.on('data', (chunk) => {
    output += chunk;
  });
  const [code] = await once(cli, 'exit');
  assert.equal(code, 1);
  assert.match(output, /http:\/\/ or https:\/\//);
});
