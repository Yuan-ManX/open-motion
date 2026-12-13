<div align="center">
  <h1>OpenMotion</h1>
  <p><strong>说出创意，让每一帧动起来。</strong></p>
  <p>OpenMotion 是开源的 AI 原生动效设计平台。用一句话描述场景，再在浏览器里逐层调整画面、曲线与关键帧。</p>
  <p><a href="https://yuan-manx.github.io/open-motion/">官网</a> · <a href="#动效工作室">编辑器</a> · <a href="#motion-lab">Motion Lab</a> · <a href="#快速开始">快速开始</a> · <a href="#路线图">路线图</a> · <a href="#参与贡献">参与贡献</a> · <a href="./README.md">English</a></p>
</div>

![OpenMotion 编辑器中的 Agent 执行计划、标题选区、图层列表与多轨时间轴](./assets/readme/studio.webp)

**万花镜绽放 · Kaleidoscope Bloom**　左侧是 Agent 的执行计划，中央是可编辑的画布。选中一片花瓣，在右侧查看图层，再拖动下方的播放头，观察六片花瓣如何依次展开。

## 动效工作室

### 用 Agent 编排场景

> 创建一个主标题，用弹跳缓动让它入场，时长设为 700 毫秒。

在 Agent 面板选择 **Build a hero scene**，就能试用这组指令。Agent 会创建标题图层并设置入场效果。如果回弹太急，可以保留 700 毫秒的总时长，在曲线编辑器中把落点调柔和。

如果片头有两行文字，试试 **Layer cascade**。在标题和副标题的入场点之间来回拖动播放头，将第二条轨道稍稍后移，让观众先读完主标题。

### 从模板开始，编排自己的节奏

![模板库与实时画布](./assets/readme/templates.webp)

打开 **Assets → Templates** 选择场景。拉开花瓣之间的延迟，花朵就会依次舒展；把起点对齐，花瓣便会同时绽放。通过 **Motion DNA** 比较图层间的缓动和变换，再将喜欢的动作迁移到其他组件。

### Shader Studio · 光与纹理

在 **Solstice** 中，选中的日食图层位于八道轨道环上方。调节 **Neon Glow → Intensity**，就能改变暗面边缘的光晕，同时保留轨道线和下方的文字。

<p align="center"><img src="./assets/readme/shader.webp" width="820" alt="Solstice 编辑器实拍，Eclipse 图层已应用 Neon Glow"></p>

在 **Design → Shader** 中切换 **Neon Glow** 与 **Dot Grid**，对比光晕与网点质感。点击 **Apply CSS Effect** 将效果保存到图层。**Layer output** 展示画布与 HTML 导出使用的 CSS 效果，**GLSL study** 是独立的实验预览。

### 检查动效节奏

当多个元素同时抢占注意力时，先用 **Motion → Smart** 查看时长与缓动建议，再到 **Intel → Health** 观察动效在整个场景中的分布。试一版减少动态效果的方案，看看信息的先后顺序是否依然清晰。

<p align="center"><img src="./assets/readme/health.webp" width="680" alt="项目健康检查面板"></p>

## 导出与复用

将独立 HTML 预览交给同事，用视频展示最终效果，或者把这套动效打包成技能，留给下一个项目。

| 使用场景 | 格式 | 交付前检查 |
| --- | --- | --- |
| 网站或应用 | HTML、CSS、React、Framer | 用 HTML 独立预览，再到目标应用里检查响应式布局。 |
| 动画数据 | JSON、Lottie | 不同格式支持的效果有所差异，请在目标播放器中核对缓动和视觉效果。 |
| 演示或社交媒体 | MP4、WebM、GIF | 需要 Chrome 或 Chromium 和 FFmpeg。视频渲染离线运行，请先内嵌远程媒体。 |
| 跨项目复用 | Motion Skill | 将动效打包为可复用技能，标明哪些参数可以调整。 |

<details>
<summary>查看导出面板</summary>

<p align="center"><img src="./assets/readme/export.webp" width="380" alt="导出格式与渲染选项"></p>

</details>

## 交互作品展

[![ECHO 六秒片头，展示标题、光环和颗粒三条独立轨道](./assets/readme/tour.webp)](https://yuan-manx.github.io/open-motion/#studio)

**[在官网体验 ECHO](https://yuan-manx.github.io/open-motion/#studio)** · 拖动这段六秒片头的时间轴，隐藏光环，再逐帧前进。试着观察光线经过标题时，文字还留给观众多少阅读时间。

## Motion Lab

在官网[体验九组交互动效](https://yuan-manx.github.io/open-motion/#lab)。分别调节**速度**和**强度**，暂停整个画面，或者放大单个作品。把「琉璃螺旋」放慢到 0.5 倍速，再对比「流光残影」的轮廓变化。

[![Motion Lab 九组实验，包括幻彩轨道、日冕耀斑、琉璃螺旋与光谱棱镜](./assets/readme/lab.webp)](https://yuan-manx.github.io/open-motion/#lab)

官网支持英语、简体中文、日语、韩语和西班牙语。动效工作室演示与 Motion Lab 都可以直接在浏览器体验，创建和保存自己的项目请使用编辑器。

## 快速开始

直接在浏览器中体验[工作室演示](https://yuan-manx.github.io/open-motion/#studio)和 [Motion Lab](https://yuan-manx.github.io/open-motion/#lab)。创建和保存自己的项目时，可在本地运行编辑器。内置 Mock Agent 支持预设指令，无需 API 密钥。

<details>
<summary>本地运行编辑器 · Node.js 22.12+ 与 npm</summary>

```bash
git clone https://github.com/Yuan-ManX/open-motion.git
cd open-motion
npm ci
npm run dev
```

打开[编辑器](http://localhost:4000/)并创建项目。[后端健康检查](http://localhost:7000/api/health)应返回 `status: ok`。

</details>

<details>
<summary>接入模型或 MCP 客户端</summary>

将仓库根目录的 [`.env.example`](./.env.example) 复制为 `.env`，按需填写并重启应用。请勿将密钥放入提交或截图。

| 目标 | 配置方式 |
| --- | --- |
| 使用 OpenAI 兼容模型 | 设置 `OPENAI_API_KEY`。使用自定义服务时，按需填写 `OPENAI_BASE_URL` 和 `MODEL`。 |
| 使用 Anthropic 或 Gemini | 设置 `ANTHROPIC_API_KEY` 或 `GEMINI_API_KEY`。同时配置多个服务时，用 `LLM_PROVIDER` 指定服务。 |
| 使用本地模型 | 启动 Ollama，设置 `OLLAMA_BASE_URL`、`OLLAMA_MODEL` 和 `LLM_PROVIDER=ollama`。 |
| 排查视频导出问题 | 查看健康检查结果中的 `puppeteer` 与 `ffmpeg`。如果无法自动找到浏览器，请设置 `CHROME_PATH`。 |

**MCP** · 本地 MCP 客户端可通过 `npm -w @openmotion/server run mcp:stdio` 启动服务。编辑器连接外部 MCP 服务器的功能默认关闭，需要同时设置 `OPENMOTION_API_KEY` 和 `ENABLE_EXTERNAL_MCP=true`。stdio 服务可以启动本机命令，仅向可信操作者开放。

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

<div align="center">
  <img src="./assets/readme/openmotion-mark.gif" width="76" height="76" alt="OpenMotion">
  <br>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-20252d?style=flat-square" alt="MIT 许可证"></a>
  <a href="https://github.com/Yuan-ManX/open-motion/stargazers"><img src="https://img.shields.io/github/stars/Yuan-ManX/open-motion?style=flat-square&amp;color=ff893b" alt="GitHub Stars"></a>
</div>

**[给 OpenMotion 点星](https://github.com/Yuan-ManX/open-motion)** · [探索官网](https://yuan-manx.github.io/open-motion/) · [分享动效创意](https://github.com/Yuan-ManX/open-motion/issues)
