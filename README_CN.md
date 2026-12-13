<div align="center">
  <img src="./assets/readme/openmotion-mark.gif" width="76" height="76" alt="OpenMotion">
  <h1>OpenMotion</h1>
  <p><strong>说出创意，让每一帧动起来。</strong></p>
  <p>开源的 AI 原生动效编辑器。用一句话描述场景，在浏览器里精调图层与关键帧。</p>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-20252d?style=flat-square" alt="MIT 许可证"></a>
  <a href="https://github.com/Yuan-ManX/open-motion/stargazers"><img src="https://img.shields.io/github/stars/Yuan-ManX/open-motion?style=flat-square&amp;color=ff893b" alt="GitHub Stars"></a>
  <p><strong><a href="https://github.com/Yuan-ManX/open-motion">给 OpenMotion 点星</a></strong> · <a href="https://yuan-manx.github.io/open-motion/">探索官网</a> · <a href="https://github.com/Yuan-ManX/open-motion/issues">分享动效创意</a> · <a href="./README.md">English</a></p>
</div>

![OpenMotion 编辑器中的 Agent 执行计划、标题选区、图层列表与多轨时间轴](./assets/readme/studio.webp)

## 在编辑器里创作

> 让标题用 700 毫秒弹跳入场，副标题晚半拍出现。

**Motion Agent** 会根据描述创建可编辑的图层。你可以在对话中查看执行计划，再拖动副标题轨道，决定它何时出现。想让回弹更轻柔，调整缓动曲线即可，入场时长仍是 700 毫秒。

- **场景模板** · 打开「万花镜绽放」，错开六片花瓣的入场时间，让它们依次舒展。
- **Motion DNA** · 比较不同图层的时序、缓动和变换，把喜欢的动作迁移到其他组件。
- **智能时间轴** · 查看时长与缓动建议，结合健康面板检查哪些图层同时入场、容易分散注意力。

### Shader Studio

![Solstice 场景中，日食图层已应用 Neon Glow 光晕效果](./assets/readme/shader.webp)

在「Solstice」中，调高 **Neon Glow** 的强度，只有日食边缘会变亮，轨道和文字保持原样。**Layer output** 预览的 CSS 效果也会用于画布和 HTML 导出。

### 导出与复用

| 使用场景 | 交付形式 |
| --- | --- |
| 网页与应用 | HTML、CSS、React、Framer |
| 动画数据 | JSON、Lottie |
| 视频与循环动图 | MP4、WebM、GIF |
| 跨项目复用 | 可复用的动效技能（Motion Skill） |

## 交互演示

点击预览图，在浏览器里直接体验。

<table>
  <tr>
    <td width="50%" valign="top"><a href="https://yuan-manx.github.io/open-motion/#studio"><img src="./assets/readme/tour.webp" alt="ECHO"></a></td>
    <td width="50%" valign="top"><a href="https://yuan-manx.github.io/open-motion/#lab"><img src="./assets/readme/lab.webp" alt="Motion Lab"></a></td>
  </tr>
  <tr>
    <td><strong>ECHO</strong> · 逐帧浏览六秒片头，单独开关标题、光环和颗粒图层。</td>
    <td><strong>Motion Lab</strong> · 探索九组动效，调节速度与强度，观察画面变化。</td>
  </tr>
</table>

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

打开[编辑器](http://localhost:4000/)。如需接入模型，将 [`.env.example`](./.env.example) 复制为 `.env`，填写服务配置后重启。请勿提交密钥。

视频渲染需要 Chrome 或 Chromium 及 FFmpeg。渲染过程离线运行，请先内嵌远程媒体。

</details>

## 路线图

接下来希望简化多轨批量编辑，让原版与减少动态效果的版本可以并排预览，并补充不同导出格式的兼容性示例。

## 参与贡献

欢迎在 [Issues](https://github.com/Yuan-ManX/open-motion/issues) 中反馈问题并附上复现步骤，或通过 [Pull Request](https://github.com/Yuan-ManX/open-motion/pulls) 分享模板、改进编辑器或完善翻译。涉及动效变化时，附一段简短录屏更方便大家对比。

[MIT 许可证](./LICENSE)
