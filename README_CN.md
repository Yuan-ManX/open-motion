<div align="center">
  <img src="./assets/readme/openmotion-mark.gif" width="76" height="76" alt="OpenMotion">
  <h1>OpenMotion</h1>
  <p><strong>说出创意，让每一帧动起来。</strong></p>
  <p>开源的 AI 原生动效编辑器。用一句话搭建场景，每个图层、每个关键帧都能继续编辑。</p>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-20252d?style=flat-square" alt="MIT 许可证"></a>
  <a href="https://github.com/Yuan-ManX/open-motion/stargazers"><img src="https://img.shields.io/github/stars/Yuan-ManX/open-motion?style=flat-square&amp;color=ff893b" alt="GitHub Stars"></a>
  <p><strong><a href="https://github.com/Yuan-ManX/open-motion">给 OpenMotion 点星</a></strong> · <a href="https://yuan-manx.github.io/open-motion/">探索官网</a> · <a href="https://github.com/Yuan-ManX/open-motion/issues">分享动效创意</a> · <a href="./README.md">English</a></p>
</div>

![OpenMotion 编辑器中的 Agent 执行计划、标题选区、图层列表与多轨时间轴](./assets/readme/studio.webp)

<p align="center"><a href="https://yuan-manx.github.io/open-motion/#studio">体验六秒片头</a> · <a href="#motion-lab">看动效作品</a> · <a href="#快速开始">本地运行</a></p>

## 从一句话到可编辑的时间轴

> 让标题用 700 毫秒弹跳入场，副标题晚半拍出现。

**Motion Agent** 把这段描述拆成图层和动画步骤。你可以在对话里跟进执行计划，也可以随时接手，在画布上移动标题，在时间轴上推迟副标题的入场。想让回弹轻一点？保留 700 毫秒的时长，只改缓动曲线。

### 同一组关键帧，三种节奏

![Pulse 动画对比，三组光柱分别以 0、50、100 毫秒的间隔依次启动](./assets/readme/pulse.webp)

**Pulse** 的每组光柱都用两秒完成一次循环。只改变相邻图层的启动间隔，左侧就像一次同步呼吸，中间形成一道宽波，右侧的波峰则走得更慢。这段动图录自 OpenMotion 导出的 HTML。

- **场景模板** · 试试首图里的「万花镜绽放」。让六片花瓣同时打开，再逐片错开，观察花朵如何旋转展开。
- **Motion DNA** · 比较图层的时序、缓动和变换，把喜欢的动作迁移到另一个组件。
- **智能时间轴** · 查看时长和缓动建议，在项目健康面板检查哪些元素同时入场。

### 给单个图层打光

![Solstice 编辑器实拍，右侧 Shader Studio 控制日食边缘的光晕](./assets/readme/shader.webp)

在 **Solstice** 中，选中日食图层，调高 **Neon Glow** 的强度。暗面边缘亮起来，轨道和文字保持原样。**Shader Studio** 的图层预览、画布和 HTML 导出使用同一套 CSS 效果。

## Motion Lab

[![三联动效，从左到右为幻彩轨道、琉璃螺旋和日冕耀斑](./assets/readme/motion-lab.webp)](https://yuan-manx.github.io/open-motion/#lab)

<p align="center">幻彩轨道　·　琉璃螺旋　·　日冕耀斑</p>

[打开全部九组实验](https://yuan-manx.github.io/open-motion/#lab)，单独调节速度与强度。试着把「琉璃螺旋」放慢到 0.5 倍速，看每条曲线如何交错。

[![ECHO 六秒片头，标题、光环和颗粒分布在三条轨道上](./assets/readme/tour.webp)](https://yuan-manx.github.io/open-motion/#studio)

**[拆解 ECHO 片头](https://yuan-manx.github.io/open-motion/#studio)** · 暂停播放，隐藏光环，再逐帧前进。看看当背景变得安静，标题在哪一帧开始抓住你的视线。

## 把作品带到哪里？

| 创作目标 | 交付方式 |
| --- | --- |
| 为产品首页制作动态标题 | 独立 HTML 预览，或导出 CSS、React、Framer |
| 将动效交给应用团队 | 导出 JSON 或 Lottie，在目标播放器中核对效果 |
| 制作片头、演示与循环动图 | 渲染 MP4、WebM 或 GIF |
| 让下一组作品延续相同节奏 | 将动效打包为可复用的 Motion Skill |

## 快速开始

无需 API 密钥即可浏览模板，用内置 Mock Agent 试用预设指令。

<details>
<summary>本地运行编辑器 · Node.js 22.12+ 与 npm</summary>

```bash
git clone https://github.com/Yuan-ManX/open-motion.git
cd open-motion
npm ci
npm run dev
```

打开[编辑器](http://localhost:6001/)。前端监听 6000，浏览器通过 6001 访问。如需接入模型，将 [`.env.example`](./.env.example) 复制为 `.env`，填写服务配置后重启。请勿提交密钥。

视频渲染需要 Chrome 或 Chromium 及 FFmpeg。渲染过程离线运行，请先内嵌远程媒体。

</details>

## 路线图

接下来希望简化多轨批量编辑，让原版与减少动态效果的版本可以并排预览，并补充不同导出格式的兼容性示例。

## 参与贡献

欢迎在 [Issues](https://github.com/Yuan-ManX/open-motion/issues) 中反馈问题并附上复现步骤，或通过 [Pull Request](https://github.com/Yuan-ManX/open-motion/pulls) 分享模板、改进编辑器或完善翻译。涉及动效变化时，附一段简短录屏更方便大家对比。

[MIT 许可证](./LICENSE)
