<div align="center">
  <img src="./assets/readme/openmotion-brand.webp" width="520" alt="OpenMotion">
  <h1>AI 原生动效设计平台</h1>
  <p><strong>用语言导演动效，在画布上精修，交付到真实网页。</strong></p>
  <p>OpenMotion 是一个开源工作台，用于创建、编辑和交付浏览器原生动效。</p>
  <p>
    <a href="#快速开始">快速开始</a> ·
    <a href="#创作流程">创作流程</a> ·
    <a href="./README.md">English</a>
  </p>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-20252d?style=flat-square" alt="MIT 许可证"></a>
  <a href="https://github.com/Yuan-ManX/open-motion/stargazers"><img src="https://img.shields.io/github/stars/Yuan-ManX/open-motion?style=flat-square&amp;color=ff893b" alt="GitHub Stars"></a>
</div>

<br>

![OpenMotion 工作台，包含 Agent 对话、实时画布、图层面板和时间轴](./assets/readme/studio.webp)

## 创作流程

**描述 → 预览 → 精修 → 交付**

OpenMotion 把 Motion Agent、浏览器运行时和时间轴放在同一个工作台里。Agent 操作的是可编辑的图层、关键帧和节奏。你可以在画布上直接看效果，自己微调细节，也可以让 Agent 继续修改。

| 步骤 | 你可以做什么 |
| --- | --- |
| **描述** | 从一句话或一个模板起步。多步骤编辑可以先查看 Agent 的计划，再跟踪执行进度。 |
| **预览** | 在浏览器里播放作品、拖动时间轴，检查单个图层的表现。 |
| **精修** | 手动调节关键帧、缓动和时序，也可以对比变体、迁移动效风格，或检查无障碍与时序问题。 |
| **交付** | 导出 HTML、CSS、React、Framer、Lottie 或 JSON，也可以渲染视频，或把动效封装成可复用的 Agent Skill。 |

## 工作台能力

![OpenMotion 模板库，展示可实时预览的动效模板](./assets/readme/templates.webp)

- **浏览器原生动效引擎。** 支持运动模糊、修剪路径、重复器、时间重映射、文字动画和着色器特效。
- **动效智能。** Motion DNA 提取缓动、时序和变换等特征，可用于比较组件，并把一个动画的运动风格迁移到另一个组件。
- **可编程的工作台。** 检查点支持回滚，全文搜索帮助定位项目内容。外部 Agent 可以通过模型上下文协议（MCP）调用运行时。

## 快速开始

需要 **Node.js 22.5+** 和 npm。

```bash
git clone https://github.com/Yuan-ManX/open-motion.git
cd open-motion
npm install
npm run dev
```

打开 [localhost:4000](http://localhost:4000)。API 默认运行在 `7000` 端口。

在 Agent 面板点选 **Build a hero scene**，体验一次多步骤编辑。也可以打开 **Assets → Templates**，把动效预设应用到画布。内置 Mock Agent 可以离线运行，无需 API 密钥。

如需接入 OpenAI 兼容模型，在启动前设置环境变量 `OPENAI_API_KEY`。按服务商要求设置 `OPENAI_BASE_URL` 和 `MODEL`。视频渲染所需的 Chrome 配置等选项见[环境变量示例](./.env.example)。

## 项目结构

| 模块 | 源码 |
| --- | --- |
| React 编辑器、画布与时间轴 | [`web/src`](./web/src) |
| Agent 编排与动效原语 | [`agent`](./open-motion/src/agent) · [`motion`](./open-motion/src/motion) |
| SQLite 持久化与全文搜索 | [`db`](./open-motion/src/db) |
| 导出管线与 MCP 传输层 | [`export`](./open-motion/src/export) · [`mcp`](./open-motion/src/mcp) |

运行 `npm run typecheck` 检查前后端类型，或运行 `npm run build` 构建两个工作区。

## 参与贡献

欢迎分享可复现的 Bug、动效模板，或改进编辑器与 Agent。功能提议和 Bug 可以提交到 [Issues](https://github.com/Yuan-ManX/open-motion/issues)。提交 Pull Request 时，请简述改动，有视觉变化时附上预览。

OpenMotion 采用 [MIT 许可证](./LICENSE)。
