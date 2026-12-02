<p align="center">
  <img alt="Midscene Test Everything" width="160" src="https://github.com/user-attachments/assets/f60de3c1-dd6f-4213-97a1-85bf7c6e79e4"><br />
</p>

<h1 align="center">Screen Relay</h1>

<p align="center">
  <strong>Test local, remote, or virtual desktop apps with Midscene</strong><br />
  Connects a desktop to Midscene's GUI Agent through <a href="https://github.com/web-infra-dev/midscene/tree/main/packages/connect">Midscene Connect</a>, using <a href="https://github.com/vercel-labs/screen-relay">screen-relay</a> to capture screenshots and send mouse and keyboard input.
</p>

<p align="center">
  <a href="../../README.md">Midscene Test Everything</a> ·
  English / <a href="./README.zh.md">简体中文</a>
</p>

## 🔌 How it works

```text
Test machine / CI                               Target desktop (local / remote / virtual)
                                                +---------------------------------------+
Midscene GUI Agent                              |                                       |
        | Midscene Connect                      |                                       |
        v                                       |                                       |
@midscene/screen-relay  --- mouse & keyboard -->| screen-relay <--> desktop app         |
                        <-- screenshots --------|                                       |
                                                +---------------------------------------+
```

## 📋 Requirements

- **Desktop under test**: Linux, macOS, or Windows with Node.js `22+` and the app you want to test (or a headless Linux virtual desktop in CI). Run `npx screen-relay@0.1.5 install --yes` on this machine once to install the desktop components. On macOS, grant screen recording and accessibility permissions to the terminal.
- **Test machine**: Node.js `22.12+` (22.x) or `24+`. To run Agent scripts, configure a vision model in your test project's `.env` file (see [Model setup](https://midscenejs.com/model-api-setup)).

## ⚡ Quick start

### 1. Share the desktop

```sh
npx screen-relay@0.1.5 up -d
```

- **Same machine**: use the printed **Viewer URL** (typically `http://127.0.0.1:8080/#token=...`) directly.
- **Remote machine**: `screen-relay` listens on loopback by default. Forward port 8080 from the test machine with `ssh -N -L 8080:127.0.0.1:8080 user@desktop-host`, or expose `screen-relay` over HTTPS. Keep the `#token=...` fragment intact.

### 2. Connect from the test machine

```sh
npx @midscene/screen-relay --relay-url '<viewer-url>'
```

You can also pass the URL via `MIDSCENE_SCREEN_RELAY_URL` (recommended in CI or shared shells to keep `#token=...` out of command history) and change the Connect port with `--port <port>` (default `5820`).

Use `--host <host>` to set the Connect API listen address (default `127.0.0.1`). Set its bearer token with `--token <token>`. On non-loopback addresses, Connect generates and prints a token by default. The Viewer URL carries the credential for the remote desktop.

Keep the terminal open and use the printed **Connect URL** in your scripts. To preview the desktop, run `npx @midscene/connect playground --url http://127.0.0.1:5820` in another terminal.

<details>
<summary>Run from a repository checkout</summary>

See the [contributing guide](../../CONTRIBUTING.md) to set up pnpm, then build and run from the repo root:

```sh
pnpm install --frozen-lockfile
pnpm --filter @midscene/screen-relay... -r build
pnpm --filter @midscene/screen-relay exec midscene-screen-relay --relay-url '<viewer-url>'
```

</details>

## 🧪 Run a test

Open a browser on the desktop under test. In your test project, run `npm install @midscene/connect` and save the script as `desktop-test.mjs`.

```js
import { agentOverConnectProtocol } from '@midscene/connect';

const agent = await agentOverConnectProtocol({ url: 'http://127.0.0.1:5820' });
try {
  await agent.aiAct('Click the browser address bar, enter https://example.com and press Enter');
  await agent.aiAssert('The page displays the heading Example Domain');
} finally {
  await agent.destroy();
}
```

```sh
node --env-file=.env desktop-test.mjs
```

Press Ctrl+C in the adapter terminal to close the Connect service. Run `npx screen-relay@0.1.5 down` on the desktop to stop sharing it.

## 🛠️ Troubleshooting

| Symptom | What to check |
| --- | --- |
| The test machine cannot reach a remote desktop at `127.0.0.1:8080` | If the relay listens on remote loopback, run `ssh -N -L 8080:127.0.0.1:8080 user@desktop-host` on the test machine. Keep the tunnel open and connect to `http://127.0.0.1:8080/#token=...` (keeping the original token). |
| Screenshots work, but input fails with `Another controller holds control` or `A viewer took control` | A viewer can take control automatically when the desktop is idle. Select **Release control** in the viewer or close it, then retry. |
| A Mac shows a black screen or ignores input | In **System Settings → Privacy & Security** on the Mac under test, grant screen recording and accessibility permissions to the terminal running the relay, then restart the relay. |
