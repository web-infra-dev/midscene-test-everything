import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';
import type { DeviceDefinition } from '@midscene/connect/server';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { CallToolResultSchema } from '@modelcontextprotocol/sdk/types.js';
import {
  type Point,
  type ScreenSize,
  pointToBox,
  swipeArgs,
  validateDuration,
} from './gestures.js';

const { version } = createRequire(import.meta.url)('../package.json');

function isScreenSize(
  value: unknown,
): value is ScreenSize & { coordinate_space: string } {
  if (typeof value !== 'object' || !value) return false;
  return (
    'coordinate_space' in value &&
    value.coordinate_space === 'phone_screen_normalized' &&
    'width' in value &&
    typeof value.width === 'number' &&
    Number.isSafeInteger(value.width) &&
    value.width > 0 &&
    'height' in value &&
    typeof value.height === 'number' &&
    Number.isSafeInteger(value.height) &&
    value.height > 0
  );
}

export const defaultMcpUrl = 'http://127.0.0.1:8048/mcp';

export const physiclawDevice: DeviceDefinition<{ mcpUrl?: string }> = {
  name: 'PhysiClaw',
  pointerType: 'touch',
  description:
    'A phone operated by a robotic stylus. Swipes approximate the requested path and duration using cardinal directions and preset distances and speeds. Tap and long press use fixed hardware hold times.',
  options: { type: 'object', properties: { mcpUrl: { type: 'string' } } },
  async connect({ mcpUrl = defaultMcpUrl } = {}) {
    const client = new Client({ name: 'midscene-physiclaw', version });
    await client.connect(new StreamableHTTPClientTransport(new URL(mcpUrl)));
    let lastSize: ScreenSize | undefined;

    let tail = Promise.resolve();
    let pendingFrame: Promise<Buffer> | undefined;
    let lastPeekStarted = Number.NEGATIVE_INFINITY;

    // The camera and actuators share one upstream rig lock.
    function enqueue<T>(operation: () => Promise<T>) {
      const result = tail.then(operation);
      tail = result.then(
        () => {},
        () => {},
      );
      return result;
    }

    async function request(name: string, args: Record<string, unknown> = {}) {
      const result = await client.request(
        { method: 'tools/call', params: { name, arguments: args } },
        CallToolResultSchema,
      );
      if (result.isError) {
        const detail = result.content.find((item) => item.type === 'text');
        throw new Error(`${name}: ${detail?.text ?? 'PhysiClaw tool failed'}`);
      }
      return result.content;
    }

    function call(name: string, args?: Record<string, unknown>) {
      // A screenshot requested after an action must observe the new state.
      pendingFrame = undefined;
      return enqueue(() => request(name, args));
    }

    async function capture() {
      const wait = 1000 - (performance.now() - lastPeekStarted);
      if (wait > 0) await delay(wait);
      lastPeekStarted = performance.now();
      const image = (await request('peek')).find(
        (item) => item.type === 'image',
      );
      const frame = image?._meta?.['physiclaw/observation'];
      if (!image?.data || !isScreenSize(frame)) {
        lastSize = undefined;
        throw new Error(
          'PhysiClaw peek must return a screen image with phone_screen_normalized dimensions',
        );
      }
      lastSize = { width: frame.width, height: frame.height };
      return Buffer.from(image.data, 'base64');
    }

    function screenshot() {
      if (!pendingFrame) {
        const frame = enqueue(capture).finally(() => {
          if (pendingFrame === frame) pendingFrame = undefined;
        });
        pendingFrame = frame;
      }
      return pendingFrame;
    }

    async function size() {
      if (!lastSize) await screenshot();
      return lastSize!;
    }

    async function press(
      tool: string,
      point: Point,
      { duration }: { duration?: number } = {},
    ) {
      validateDuration(duration);
      await call(tool, { bbox: pointToBox(point, await size()) });
    }

    async function custom(name: string, args?: Record<string, unknown>) {
      const message = (await call(name, args)).find(
        (item) => item.type === 'text',
      )?.text;
      if (
        name === 'unlock_phone' &&
        message?.includes('Failed to find passcode keypad')
      )
        throw new Error(message);
      return message;
    }

    return {
      screenshot,
      size,
      destroy: () => client.close(),
      actions: {
        tap: (point, options) => press('tap', point, options),
        doubleClick: (point) => press('double_tap', point),
        longPress: (point, options) => press('long_press', point, options),
        async swipe(
          from: Point,
          to: Point,
          { duration, repeat = 1 }: { duration?: number; repeat?: number } = {},
        ) {
          if (!Number.isSafeInteger(repeat) || repeat < 1)
            throw new Error('Swipe repeat must be a positive integer');
          const args = swipeArgs(from, to, await size(), duration);
          pendingFrame = undefined;
          await enqueue(async () => {
            for (let i = 0; i < repeat; i++) await request('swipe', args);
          });
        },
        homeButton: async () => {
          await call('home_screen');
        },
        backButton: async () => {
          await call('go_back');
        },
        sendToClipboard: {
          description: 'Copy text to the phone clipboard for pasting.',
          params: {
            type: 'object',
            properties: {
              text: { type: 'string', minLength: 1, maxLength: 10000 },
            },
            required: ['text'],
          },
          call: ({ text }: { text: string }) =>
            custom('send_to_clipboard', { text }),
        },
        forceQuit: {
          description: 'Force quit the current app.',
          call: () => custom('force_quit'),
        },
        unlockPhone: {
          description: 'Unlock the configured PhysiClaw test phone.',
          call: () => custom('unlock_phone'),
        },
      },
    };
  },
};
