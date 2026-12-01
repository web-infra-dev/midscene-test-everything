<p align="center">
  <img alt="Midscene Test Everything" width="160" src="https://github.com/user-attachments/assets/f60de3c1-dd6f-4213-97a1-85bf7c6e79e4"><br />
</p>

<h1 align="center">Midscene PhysiClaw</h1>

<p align="center">
  <strong>Drive a real phone with Midscene and a PhysiClaw robotic stylus.</strong><br />
  Bridge a calibrated PhysiClaw MCP rig to Midscene Connect for visual Playground debugging and natural-language E2E tests.
</p>

<p align="center">
  <a href="../../README.md">Midscene Test Everything</a> ·
  English / <a href="./README.zh.md">简体中文</a>
</p>

## 🔌 How It Works

```text
 Midscene Playground / SDK / CLI
             ▲    │
 Screenshots │    │ Actions
             │    ▼
┌────────────────────────────┐      Streamable HTTP (MCP)      ┌───────────────────┐
│   Midscene Connect (HTTP)  │ ──────────────────────────────► │   PhysiClaw MCP   │
│    @midscene/physiclaw     │ ◄────────────────────────────── │ (Camera + Stylus) │
└────────────────────────────┘                                 └─────────┬─────────┘
                                                                         │ Physical touch & vision
                                                                         ▼
                                                                   ┌───────────┐
                                                                   │   Phone   │
                                                                   └───────────┘
```

- **Midscene:** Provides vision grounding, live Playground debugging, natural-language assertions (`aiAct` / `aiAssert`), and HTML test reports.
- **`@midscene/physiclaw`:** Exposes one calibrated rig as a [Midscene Connect](https://github.com/web-infra-dev/midscene/tree/main/packages/connect) device and translates screenshots and touch gestures into MCP tool calls.
- **PhysiClaw MCP:** Handles camera capture, screen calibration, and robotic stylus motion on the [PhysiClaw](https://github.com/physiclaw/PhysiClaw) rig.

## 📋 Prerequisites

- **PhysiClaw rig:** Install [PhysiClaw](https://github.com/physiclaw/PhysiClaw), connect the phone, camera, and robotic stylus, and complete screen calibration.
- **Node.js:** `20.19+` (20.x), `22.12+` (22.x), or `24+` (`node --version`).
- **Model credentials:** Configure vision model credentials on the Midscene side before running natural-language tasks in Playground or via the SDK.

## ⚡ Quick Start

### 1. Start PhysiClaw MCP

On the computer connected to the rig, start the PhysiClaw MCP server and complete the first-time calibration wizard if you haven't already:

```sh
physiclaw mcp --no-ocr --no-icons
```

`--no-ocr --no-icons` disables PhysiClaw's built-in OCR and icon detection so `peek` returns frames much faster (Midscene uses its own vision model for grounding). If the MCP service is already running, continue to step 2.

### 2. Start the Adapter

In another terminal, start `@midscene/physiclaw`:

```sh
npx @midscene/physiclaw
```

```text
┌  Midscene PhysiClaw
◇  Connected to PhysiClaw
│  PhysiClaw MCP     http://127.0.0.1:8048/mcp
│  Midscene Connect  http://192.168.1.20:5820
│
◇  Try it in Playground
│  npx @midscene/connect playground --url http://192.168.1.20:5820 --token <token>
│
◆  Shortcuts
│  c  Copy Playground command
│  t  Reveal token
└
```

Press **`c`** to copy the Playground command with the active session token, then paste it into another terminal to open Playground. Press **`t`** to print the token.

<details>
<summary>CLI options &amp; headless / CI usage</summary>

| Option / Env | Default | Description |
| --- | --- | --- |
| `--mcp-url <url>` | `http://127.0.0.1:8048/mcp` | PhysiClaw MCP Streamable HTTP endpoint |
| `--host <host>` | `0.0.0.0` | Listen address for Midscene Connect (`127.0.0.1` disables token auth for local-only use) |
| `--port <port>` | `5820` | Listen port for Midscene Connect |
| `MIDSCENE_CONNECT_TOKEN` | Auto-generated on non-loopback | Bearer token required when running on a non-loopback host in a non-interactive terminal (e.g. CI or background process) |

Example for a remote rig or headless run:

```sh
MIDSCENE_CONNECT_TOKEN=your-secret npx @midscene/physiclaw \
  --mcp-url http://192.168.1.50:8048/mcp \
  --port 5820
```

</details>

<details>
<summary>Run from a repository checkout</summary>

See the [contributing guide](../../CONTRIBUTING.md) to set up pnpm, then build and run from the repository root:

```sh
pnpm install --frozen-lockfile
pnpm --filter @midscene/physiclaw build
node packages/physiclaw/dist/cli.js
```

</details>

## 🧪 First Test

### Interactive Playground

Place the unlocked iPhone on its Home Screen, open Playground using the copied command, and run:

1. `Open Settings and go to General` — watch where the stylus lands on the screen.
2. Assert that `The page title is "General"`.

> [!TIP]
> On a brand-new rig setup, verify taps near both the center and the edges of the screen before running long test suites.

### Programmatic E2E Test

```ts
import { agentOverConnectProtocol } from '@midscene/connect';

const agent = await agentOverConnectProtocol({
  url: 'http://192.168.1.20:5820',
  token: process.env.MIDSCENE_CONNECT_TOKEN,
});

try {
  await agent.aiAct('Open Settings and go to General');
  await agent.aiAssert('The page title is "General"');
} finally {
  await agent.destroy();
}
```

## 🎯 Supported Actions

| Action | Behavior on the phone |
| --- | --- |
| **Tap, double tap, long press** | Mapped to `tap`, `double_tap`, and `long_press`. Tap and long press use fixed hardware hold times (~80 ms and ~1.2 s respectively). |
| **Swipe** | Approximates the requested path with a cardinal direction (`up`, `down`, `left`, `right`) and the closest of five stroke lengths. Supports `repeat` and selects the closest speed preset for the requested `duration` (defaulting to `medium`). |
| **Home & Back** | Returns to the Home Screen (`home_screen`) or triggers the iOS left-edge back gesture (`go_back`). |
| **Custom actions** | `sendToClipboard` copies text to the phone clipboard for pasting; `forceQuit` closes the current app; `unlockPhone` unlocks a test phone configured for PhysiClaw's unlock tool. |

## 🛠️ Troubleshooting

| Symptom | What to check |
| --- | --- |
| **Slow or repeated `peek` calls during preview** | Make sure PhysiClaw was started with `physiclaw mcp --no-ocr --no-icons` so `peek` skips OCR and icon detection. Playground continuously polls for preview frames while open — close Playground when not actively previewing. |
| **Missing screen coordinates or offset taps** | Verify that `peek` returns an image with valid `width`/`height` and `coordinate_space: "phone_screen_normalized"` in `physiclaw/observation` metadata, then re-check alignment in PhysiClaw's calibration workflow. |
| **Startup fails in CI or non-interactive shell** | Listening on `0.0.0.0` requires authentication. Set `MIDSCENE_CONNECT_TOKEN`, or pass `--host 127.0.0.1` for local-only access. |
| **Requests fail after restarting `physiclaw mcp`** | The adapter holds a single MCP session opened at startup. Restart `@midscene/physiclaw` after restarting `physiclaw mcp`. |
