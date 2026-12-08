import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from '@rstest/core';
import { DeviceConnection } from '../dist/device-connection.js';
import { DeviceConfigStore } from '../dist/hardware/config/store.js';
import { SimulatorInputSession } from '../dist/hardware/input/simulator-session.js';
import { SimulatorScreenSession } from '../dist/hardware/screen/simulator.js';

const screen = {
  getFrame: async () => ({
    jpeg: Buffer.from([0xff, 0xd8, 0xff, 0xd9]),
    width: 400,
    height: 800,
    sequence: 1,
    receivedAt: Date.now(),
  }),
  close: async () => {},
};

test('SimulatorInputSession maps tap, home, back, and unicode text actions', async () => {
  const sent: Record<string, unknown>[] = [];
  const pasted: { udid: string; text: string }[] = [];
  const input = new SimulatorInputSession(
    'SIM-UDID-1',
    {
      send: async (command) => {
        sent.push(command);
      },
      close: async () => {},
    },
    async (udid, text) => {
      pasted.push({ udid, text });
    },
  );

  await input.execute({ type: 'tap', point: { x: 200, y: 400 } }, screen);
  assert.deepEqual(sent.slice(0, 2), [
    { op: 'touch', phase: 'down', x: 0.5, y: 0.5, edge: 0 },
    { op: 'touch', phase: 'up', x: 0.5, y: 0.5, edge: 0 },
  ]);

  sent.length = 0;
  await input.execute({ type: 'home' }, screen);
  assert.deepEqual(sent, [
    { op: 'button', button: 'home', down: true },
    { op: 'button', button: 'home', down: false },
  ]);

  sent.length = 0;
  await input.execute({ type: 'back' }, screen);
  assert.equal(sent[0].op, 'touch');
  assert.equal(sent[0].phase, 'down');
  assert.equal(sent[0].edge, 2);
  assert.equal(sent.at(-1)?.phase, 'up');

  sent.length = 0;
  await input.execute({ type: 'typeText', text: '你好' }, screen);
  assert.deepEqual(pasted, [{ udid: 'SIM-UDID-1', text: '你好' }]);
  assert.deepEqual(sent, [
    { op: 'key', code: 0xe3, down: true },
    { op: 'key', code: 25, down: true },
    { op: 'key', code: 25, down: false },
    { op: 'key', code: 0xe3, down: false },
  ]);
});

test('SimulatorInputSession visits every corner in swipePath and propagates lift errors', async () => {
  const sent: Record<string, unknown>[] = [];
  const input = new SimulatorInputSession('SIM-UDID-1', {
    send: async (command) => {
      sent.push(command);
    },
    close: async () => {},
  });

  await input.execute(
    {
      type: 'swipePath',
      points: [
        { x: 100, y: 200 },
        { x: 300, y: 200 },
        { x: 300, y: 600 },
      ],
      durationMs: 120,
    },
    screen,
  );
  assert.ok(
    sent.some(
      (cmd) =>
        cmd.op === 'touch' &&
        cmd.phase === 'move' &&
        cmd.x === 0.75 &&
        cmd.y === 0.25,
    ),
    'expected swipePath to visit the corner waypoint',
  );

  const failingLift = new SimulatorInputSession('SIM-UDID-1', {
    send: async (command) => {
      if (command.phase === 'up') throw new Error('lift failed');
    },
    close: async () => {},
  });
  await assert.rejects(
    failingLift.execute({ type: 'tap', point: { x: 200, y: 400 } }, screen),
    /lift failed/,
  );
});

test('DeviceConnection snapshot reports simulator udid and omits stale USB/Bluetooth fields', () => {
  const conn = new DeviceConnection({} as never);
  // Simulate form payload carrying stale fields from another source tab.
  (conn as unknown as { input: Record<string, unknown> }).input = {
    source: 'simulator',
    deviceId: 'usb-phone-1',
    bluetoothPeerId: 'bt-peer-1',
    udid: 'SIM-UDID-1',
  };
  const snapshot = conn.getSnapshot();
  assert.equal(snapshot.source, 'simulator');
  assert.equal(snapshot.sourceId, 'SIM-UDID-1');
  assert.equal(snapshot.bluetoothPeerId, undefined);
});

test('SimulatorScreenSession caches frames unless fresh is requested', async () => {
  let calls = 0;
  const session = new SimulatorScreenSession('SIM-UDID-1', async () => {
    calls++;
    return {
      jpeg: Buffer.from([0xff, 0xd8, calls, 0xff, 0xd9]),
      width: 390,
      height: 844,
    };
  });
  const first = await session.getFrame({ fresh: true });
  const cached = await session.getFrame();
  const second = await session.getFrame({ fresh: true });
  assert.equal(calls, 2);
  assert.equal(first.sequence, 1);
  assert.equal(cached.sequence, 1);
  assert.equal(second.sequence, 2);
});

test('DeviceConfigStore saves and resolves simulator devices by udid', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ios-airlink-sim-store-'));
  try {
    const store = new DeviceConfigStore(dir);
    await store.load();
    const resolved = store.resolve({
      name: 'iPhone 16',
      screen: { source: 'simulator', udid: 'SIM-UDID-1' },
    });
    await store.save(resolved);

    const reloaded = new DeviceConfigStore(dir);
    await reloaded.load();
    const again = reloaded.resolve({
      screen: { source: 'simulator', udid: 'SIM-UDID-1' },
    });
    assert.equal(again.id, resolved.id);
    assert.deepEqual(again.screen, { source: 'simulator', udid: 'SIM-UDID-1' });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
