<div align="center">
  <img src="./assets/readme/openmotion-mark.gif" width="128" height="128" alt="OpenMotion M">
  <h1>OpenMotion</h1>
  <p><strong>开源 · AI 原生动效设计平台</strong></p>
  <p>从一句创意到一段可以逐帧编辑、发布和复用的动效。</p>
  <p><a href="#核心能力">核心能力</a> · <a href="#快速开始">快速开始</a> · <a href="#路线图">路线图</a> · <a href="#参与贡献">参与贡献</a> · <a href="./README.md">English</a></p>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-20252d?style=flat-square" alt="MIT 许可证"></a>
  <a href="https://github.com/Yuan-ManX/open-motion/stargazers"><img src="https://img.shields.io/github/stars/Yuan-ManX/open-motion?style=flat-square&amp;color=ff893b" alt="GitHub Stars"></a>
</div>

<br>

![OpenMotion 工作台，包含 Agent 对话、实时画布、图层面板和时间轴](./assets/readme/studio.webp)

## 为什么是 OpenMotion

“让卡片更轻一点，标题晚半拍，再给减少动态效果的用户一版。”在 OpenMotion 里，这类创意反馈可以直接交给 Motion Agent。Agent 在同一个工程里处理图层、关键帧和时序，你可以边看实时画布边调整，也可以把满意的效果交付到网页或封装起来复用。

| 使用场景 | 可以在 OpenMotion 里完成什么 |
| --- | --- |
| **产品与交互设计** | 给产品首屏、加载状态或界面切换做动效，统一缓动和节奏。 |
| **品牌与动效设计** | 用文字、路径、粒子或着色器搭建画面，探索同一个构图的不同运动风格。 |
| **前端交付** | 在浏览器中预览效果，根据目标选择网页代码、动画数据或视频。 |
| **Agent 工作流** | 用可复用的 Skill 保留动效方案，通过 MCP 将工作台接入外部 Agent。 |

## 核心能力

### Motion Agent 与可编辑画布

用自然语言创建或修改动效。多步骤请求可以拆成计划，界面会显示工具调用与进度。生成的图层继续留在时间轴上，可以检查单层、微调缓动和关键帧，或借助检查点回滚。

### 面向浏览器的动效引擎

实时画布、图层面板和多轨时间轴支持手动精修。可以用运动模糊、修剪路径、重复器与时间重映射控制运动，也可以用文字动画、着色器和粒子搭建画面。用拖动时间轴检查入场、停顿和退场之间的节奏。

![OpenMotion 的实时画布与模板库](./assets/readme/templates.webp)

*从模板库预览动效，再应用到画布和时间轴。*

### 变体、Motion DNA 与质量检查

- **探索变体。** 从同一个动效出发，尝试不同的时长、方向、强度和缓动。
- **迁移风格。** Motion DNA 用缓动、时序和变换描述组件的运动特征，支持比较组件与迁移运动风格。
- **组织节奏。** 通过编排调整图层间的先后关系和错峰节奏。
- **检查质量。** 查找时序冲突、视觉密度和无障碍风险，让每轮修改都有具体的检查依据。

![OpenMotion 项目健康面板](./assets/readme/health.webp)

### 从作品到可复用的动效

| 目标 | 工作方式 |
| --- | --- |
| 网页与应用 | 导出 HTML、CSS、React 或 Framer，按交付场景选择格式。 |
| 动画数据 | 导出 Lottie 或 JSON，供支持相应格式的下游工具使用。 |
| 视频与演示 | 使用 Chrome 和 FFmpeg 渲染 MP4、WebM 或 GIF。 |
| 其他项目与 Agent | 将动效封装为 Skill，也可通过 MCP 连接外部 Agent。 |

![OpenMotion 导出对话框](./assets/readme/export.webp)

## 快速开始

需要 **Node.js 22.5+** 和 npm。

```bash
git clone https://github.com/Yuan-ManX/open-motion.git
cd open-motion
npm install
npm run dev
```

打开 [localhost:4000](http://localhost:4000)。API 默认运行在 `7000` 端口。

内置 Mock Agent 可以离线运行，无需 API 密钥。

如需接入 OpenAI 兼容模型，在启动前设置环境变量 `OPENAI_API_KEY`。按服务商要求设置 `OPENAI_BASE_URL` 和 `MODEL`。视频渲染所需的 Chrome 配置等选项见[环境变量示例](./.env.example)。

### 体验第一段动效

1. 在 **Assets → Templates** 中选择一个动效模板，例如 **Aurora Borealis**，载入场景。
2. 在 Agent 面板发送 `create a hero title, animate it in, apply a bounce easing and set the duration to 700ms`，查看 Agent 创建图层、设置弹跳缓动并调整时长。
3. 拖动时间轴，选中一个图层检查关键帧。打开 **Intel → Health** 查看项目指标，也可以从 **Export** 选择交付格式。

### 初次使用常见问题

<details>
<summary>没有模型密钥，可以体验哪些操作？</summary>

可以本地浏览模板、编辑和预览项目，也可以用内置 Mock Agent 体验预设的对话指令。需要更灵活的自然语言交互时，可以接入模型服务。
</details>

<details>
<summary>给网页和给演示文稿交付的格式怎么选？</summary>

给网页或应用交付时，可以先看 HTML、CSS 或 React。希望在兼容播放器中保留动画数据时可选 Lottie。需要在演示文稿或社交媒体中直接播放时，选 MP4、WebM 或 GIF，并按环境变量示例配置渲染依赖。
</details>

## 路线图

以下是开放讨论的产品方向，欢迎通过 Issues 一起细化优先级。

| 方向 | 希望解决的问题 |
| --- | --- |
| **首次创作** | 用更多带引导的示例，让新用户快速走完从提示词到导出的完整流程。 |
| **精细编辑** | 改善复杂场景中的多轨导航、曲线调节和批量操作。 |
| **动效质量** | 让减少动态效果的变体、排查结果和修改建议更容易预览与比较。 |
| **交付与复用** | 扩充导出兼容性示例，丰富可分享的模板与 Skill，完善 MCP 接入示例。 |

## 参与贡献

- **反馈问题。** 在 [Issues](https://github.com/Yuan-ManX/open-motion/issues) 里附上复现步骤、浏览器和 Node.js 版本。如果问题涉及动效，欢迎附上短录屏或示例工程。
- **分享动效。** 可以贡献模板、动效配方或可复用的 Skill。附一张预览，并说明适用场景与可调整的参数。
- **提出改进。** 欢迎改进编辑体验、Agent 行为、导出兼容性以及双语文档。提交 [Pull Request](https://github.com/Yuan-ManX/open-motion/pulls) 时请说明受影响的工作流、验证方式，视觉改动请附前后对比。

## 许可证

OpenMotion 使用 [MIT 许可证](./LICENSE)。
