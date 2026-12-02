<p align="center">
  <img alt="Midscene Test Everything" width="160" src="https://github.com/user-attachments/assets/f60de3c1-dd6f-4213-97a1-85bf7c6e79e4"><br />
</p>

<h1 align="center">Screen Relay</h1>

<p align="center">
  <strong>用 Midscene 测试本机、远程或虚拟桌面应用</strong><br />
  底层基于 <a href="https://github.com/vercel-labs/screen-relay">screen-relay</a> 获取桌面截图、发送键鼠输入，并通过 <a href="https://github.com/web-infra-dev/midscene/tree/main/packages/connect">Midscene Connect</a> 接入 Midscene GUI Agent。
</p>

<p align="center">
  <a href="../../README.zh.md">Midscene Test Everything</a> ·
  <a href="./README.md">English</a> / 简体中文
</p>

## 🔌 工作原理

```text
测试机 / CI                                     被测桌面（本机 / 远程 / 虚拟桌面）
                                                +----------------------------------+
Midscene GUI Agent                              |                                  |
        | Midscene Connect                      |                                  |
        v                                       |                                  |
@midscene/screen-relay  --- 键鼠指令 ---------->| screen-relay <--> 桌面应用       |
                        <-- 屏幕截图 -----------|                                  |
                                                +----------------------------------+
```

## 📋 环境准备

- **被测桌面**：Linux、macOS 或 Windows，安装 Node.js `22+` 和被测应用（也可用于 CI 中的无头 Linux 虚拟桌面）。首次在被测机器上运行 `npx screen-relay@0.1.5 install --yes` 安装桌面组件。macOS 还需为终端授予录屏和辅助功能权限。
- **测试机**：安装 Node.js `22.12+`（22.x）或 `24+`。运行 Agent 脚本时，在测试项目的 `.env` 中配置视觉模型，详见[模型配置指南](https://midscenejs.com/zh/model-api-setup)。

## ⚡ 快速开始

### 1. 在被测桌面启动共享

```sh
npx screen-relay@0.1.5 up -d
```

- **同机测试**：直接使用终端打印的 **Viewer URL**（通常为 `http://127.0.0.1:8080/#token=...`）。
- **跨机测试**：`screen-relay` 默认仅监听回环地址。可在测试机通过 `ssh -N -L 8080:127.0.0.1:8080 user@desktop-host` 转发端口，或将 `screen-relay` 通过 HTTPS 暴露；如果地址带有 `#token=...`，请完整保留。

### 2. 在测试机接入桌面

```sh
npx @midscene/screen-relay --relay-url '<viewer-url>'
```

也可以通过环境变量 `MIDSCENE_SCREEN_RELAY_URL` 传入地址（在 CI 或共享终端中更安全，避免 `#token=...` 留在命令历史中），或用 `--port <端口>` 修改监听端口（默认 `5820`）。

`--host <地址>` 指定 Connect API 的监听地址（默认 `127.0.0.1`）。可用 `--token <token>` 指定访问凭据；监听非回环地址时，Connect 默认生成并打印 token。访问远程桌面的凭据仍由 Viewer URL 提供。

保持终端运行，测试脚本中填写终端输出的 **Connect URL**。要预览桌面，可在另一终端运行 `npx @midscene/connect playground --url http://127.0.0.1:5820`。

<details>
<summary>从本地仓库源码运行</summary>

参考[贡献指南](../../CONTRIBUTING.md)配置好 pnpm 后，在仓库根目录构建并运行：

```sh
pnpm install --frozen-lockfile
pnpm --filter @midscene/screen-relay... -r build
pnpm --filter @midscene/screen-relay exec midscene-screen-relay --relay-url '<viewer-url>'
```

</details>

## 🧪 运行测试

在被测桌面打开浏览器。在测试项目运行 `npm install @midscene/connect`，将以下脚本保存为 `desktop-test.mjs`。

```js
import { agentOverConnectProtocol } from '@midscene/connect';

const agent = await agentOverConnectProtocol({ url: 'http://127.0.0.1:5820' });
try {
  await agent.aiAct('点击浏览器地址栏，输入 https://example.com 并回车');
  await agent.aiAssert('网页正文中显示了 Example Domain 标题');
} finally {
  await agent.destroy();
}
```

```sh
node --env-file=.env desktop-test.mjs
```

测试结束后，在适配器终端按 Ctrl+C 关闭 Connect 服务。在被测桌面运行 `npx screen-relay@0.1.5 down` 停止共享。

## 🛠️ 故障排查

| 现象 | 检查方法 |
| --- | --- |
| 测试机连不上远程桌面的 `127.0.0.1:8080` | 如果 relay 只监听远程回环地址，在测试机运行 `ssh -N -L 8080:127.0.0.1:8080 user@desktop-host` 并保持连接，再将 Viewer URL 的地址替换为 `http://127.0.0.1:8080/#token=...`（保留原 token）。 |
| 有截图，但键鼠操作报 `Another controller holds control` 或 `A viewer took control` | 检查是否有 Viewer 持有控制权。空闲时打开 Viewer 也可能自动取得控制权，点击 **Release control** 或关闭页面后重试。 |
| macOS 上画面黑屏或输入无响应 | 在被测 Mac 的「系统设置 → 隐私与安全性」中，给启动 relay 的终端授予录屏和辅助功能权限，然后重启 relay。 |
