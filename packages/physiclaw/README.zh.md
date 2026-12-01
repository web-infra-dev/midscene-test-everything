<p align="center">
  <img alt="Midscene Test Everything" width="160" src="https://github.com/user-attachments/assets/f60de3c1-dd6f-4213-97a1-85bf7c6e79e4"><br />
</p>

<h1 align="center">Midscene PhysiClaw</h1>

<p align="center">
  <strong>用 Midscene 操控 PhysiClaw 机械臂，在真实手机上运行界面测试。</strong><br />
  将已标定的 PhysiClaw MCP 设备接入 Midscene Connect，支持 Playground 可视化调试与自然语言端到端测试。
</p>

<p align="center">
  <a href="../../README.zh.md">Midscene Test Everything</a> ·
  <a href="./README.md">English</a> / 简体中文
</p>

## 🔌 工作原理

```text
 Midscene Playground / SDK / CLI
             ▲    │
    屏幕截图 │    │ 触控与动作
             │    ▼
┌────────────────────────────┐      Streamable HTTP (MCP)      ┌───────────────────┐
│   Midscene Connect (HTTP)  │ ──────────────────────────────► │   PhysiClaw MCP   │
│    @midscene/physiclaw     │ ◄────────────────────────────── │  （相机 + 机械臂） │
└────────────────────────────┘                                 └─────────┬─────────┘
                                                                         │ 物理点击与视觉观察
                                                                         ▼
                                                                   ┌───────────┐
                                                                   │   真机    │
                                                                   └───────────┘
```

- **Midscene**：提供视觉定位、Playground 实时调试、自然语言断言（`aiAct` / `aiAssert`）与 HTML 测试报告。
- **`@midscene/physiclaw`**：将一台已标定的设备暴露为 [Midscene Connect](https://github.com/web-infra-dev/midscene/tree/main/packages/connect) 服务，把截图与触控手势转为 MCP 工具调用。
- **PhysiClaw MCP**：负责 [PhysiClaw](https://github.com/physiclaw/PhysiClaw) 的相机取图、屏幕标定与机械臂运动控制。

## 📋 环境要求

- **PhysiClaw 硬件环境：** 安装 [PhysiClaw](https://github.com/physiclaw/PhysiClaw)，连接好手机、相机与机械臂，并完成屏幕标定。
- **Node.js：** `20.19+`（20.x）、`22.12+`（22.x）或 `24+`（`node --version`）。
- **模型凭据：** 在 Midscene 侧配置好视觉模型凭据，以便在 Playground 或 SDK 中执行自然语言任务。

## ⚡ 快速开始

### 1. 启动 PhysiClaw MCP

在连接硬件的电脑上启动 PhysiClaw MCP 服务，如为首次使用请先按向导完成屏幕标定：

```sh
physiclaw mcp --no-ocr --no-icons
```

Midscene 使用自身的视觉模型定位元素，加上 `--no-ocr --no-icons` 可关闭 PhysiClaw 侧的 OCR 与图标检测，显著加快 `peek` 取图速度。如果 MCP 服务已在运行，直接进入下一步。

### 2. 启动适配器

另开一个终端，运行 `@midscene/physiclaw`：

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

按 **`c`** 复制包含本次会话 token 的完整命令，在另一终端粘贴运行即可打开 Playground；按 **`t`** 可在终端查看当前 token。

<details>
<summary>命令行参数与无交互（CI / 后台）模式</summary>

| 参数 / 环境变量 | 默认值 | 说明 |
| --- | --- | --- |
| `--mcp-url <url>` | `http://127.0.0.1:8048/mcp` | PhysiClaw MCP 的 Streamable HTTP 地址 |
| `--host <host>` | `0.0.0.0` | Midscene Connect 监听地址（设为 `127.0.0.1` 时仅本机访问且无需 token） |
| `--port <port>` | `5820` | Midscene Connect 监听端口 |
| `MIDSCENE_CONNECT_TOKEN` | 非回环地址默认自动生成 | 在无交互终端（如 CI 或后台进程）监听非本机地址时必须显式提供 |

连接远程设备或无交互运行示例：

```sh
MIDSCENE_CONNECT_TOKEN=your-secret npx @midscene/physiclaw \
  --mcp-url http://192.168.1.50:8048/mcp \
  --port 5820
```

</details>

<details>
<summary>从仓库源码运行</summary>

先参考[贡献指南](../../CONTRIBUTING.md)配置 pnpm，然后在仓库根目录构建并运行：

```sh
pnpm install --frozen-lockfile
pnpm --filter @midscene/physiclaw build
node packages/physiclaw/dist/cli.js
```

</details>

## 🧪 第一次测试

### 使用 Playground 交互调试

将已解锁的 iPhone 放在主屏幕，使用复制的命令打开 Playground，依次尝试：

1. 输入「打开设置，进入通用」，观察机械臂的实际落点。
2. 断言「当前页面标题是通用」。

> [!TIP]
> 首次搭建硬件环境时，建议先分别验证屏幕中心和靠近边缘位置的点击精度，再运行长流程测试。

### 编写端到端测试代码

```ts
import { agentOverConnectProtocol } from '@midscene/connect';

const agent = await agentOverConnectProtocol({
  url: 'http://192.168.1.20:5820',
  token: process.env.MIDSCENE_CONNECT_TOKEN,
});

try {
  await agent.aiAct('打开设置，进入通用');
  await agent.aiAssert('当前页面标题是通用');
} finally {
  await agent.destroy();
}
```

## 🎯 支持的操作

| 操作 | 真机行为 |
| --- | --- |
| **点击、双击、长按** | 分别映射为 `tap`、`double_tap`、`long_press`。点击和长按使用固定硬件按压时长（分别约 80 毫秒和 1.2 秒）。 |
| **滑动** | 按主方向（上 / 下 / 左 / 右）和最接近的五档预设距离近似目标路径；支持重复滑动（`repeat`），有 `duration` 要求时自动选择最接近的速度档，省略时默认中速。 |
| **主屏幕、返回** | 回到主屏幕（`home_screen`），或触发 iOS 左边缘右滑返回手势（`go_back`）。 |
| **自定义动作** | `sendToClipboard` 将文本写入手机剪贴板供粘贴；`forceQuit` 强制退出当前应用；`unlockPhone` 解锁已在 PhysiClaw 中配置好解锁流程的测试手机。 |

## 🛠️ 常见问题

| 现象 | 排查方式 |
| --- | --- |
| **预览时 `peek` 较慢或持续触发** | 请确认启动命令带有 `--no-ocr --no-icons` 以跳过 PhysiClaw 的 OCR 和图标检测；Playground 打开时会持续轮询画面，不需要实时预览时关闭即可。 |
| **提示缺少屏幕坐标或点击偏移** | 检查 `peek` 返回图像的 `physiclaw/observation` 元数据是否包含有效宽高以及 `coordinate_space: "phone_screen_normalized"`，并重新通过 PhysiClaw 标定流程核对画面与手机位置。 |
| **在 CI 或非交互终端启动失败** | 默认监听 `0.0.0.0` 会启用鉴权，请设置环境变量 `MIDSCENE_CONNECT_TOKEN`，或传入 `--host 127.0.0.1` 仅限本机访问。 |
| **重启 `physiclaw mcp` 后调用失败** | 适配器在启动时建立单次 MCP 会话。重启 `physiclaw mcp` 后请同步重启 `@midscene/physiclaw`。 |
