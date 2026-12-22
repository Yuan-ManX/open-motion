<div align="center">
  <img src="./assets/readme/openmotion-mark.gif" width="76" height="76" alt="OpenMotion">
  <h1>OpenMotion</h1>
  <p><strong>用一句话起稿，逐帧打磨动效。</strong></p>
  <p>开源的 AI 原生动效编辑器，适合制作动态标题、数据动画和 3D 片头。<br>和智能体一起搭建场景，再亲手调整图层、关键帧和镜头轨迹。</p>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-20252d?style=flat-square" alt="MIT 许可证"></a>
  <a href="https://github.com/Yuan-ManX/open-motion/stargazers"><img src="https://img.shields.io/github/stars/Yuan-ManX/open-motion?style=flat-square&amp;color=ff893b" alt="GitHub Stars"></a>
  <p><strong><a href="https://github.com/Yuan-ManX/open-motion">给 OpenMotion 点星</a></strong> · <a href="https://yuan-manx.github.io/open-motion/">探索官网</a> · <a href="https://github.com/Yuan-ManX/open-motion/issues">分享动效创意</a> · <a href="./README.md">English</a></p>
</div>

![OpenMotion 中文编辑器中的 Orbit 项目，左侧为智能体对话，右侧为 29 个图层，下方时间轴显示错开的关键帧](./assets/readme/editor-zh.webp)

<p align="center"><a href="#用一句话编排-20-个圆环">试做轨道动效</a>　·　<a href="#从分镜到七秒短片">看七秒短片</a>　·　<a href="#快速开始">快速开始</a></p>

## 用一句话编排 20 个圆环

在 **Orbit（轨道）** 里，一颗光点沿着旋转的圆环游走。试着只改圆环的启动时间，让它们从中心向外展开。 在编辑器起始页选择「二次创作 轨道」，在动效草稿中输入下面这句话。

> 让圆环从中心向外依次启动，间隔 80 毫秒，线性

点击「编排」再点「预览」。最中间的一对圆环先动，另外九对依次跟上，最外侧的一对晚 720 毫秒启动。标题和其余八个图层的节奏保持原样。

![编排面板选中 20 条圆环轨道，按中心向外的顺序分成 10 组，每组间隔 80 毫秒](./assets/readme/sequence-zh.webp)

点击「对比」，拖动分隔线查看前后差异。「保留方案」会把新节奏存为第二版草稿。点击「创建项目」，就能在画布上继续编辑全部 29 个图层，单独移动某个关键帧，或调整一段动作的缓动曲线。

**一起调整多条轨道。** 按住 Shift 点击轨道名称，试着输入「从中心向外依次错开，间隔 80 毫秒」。先预览，确认后整组应用，一次就能撤销。锁定轨道保持原位。

**分享节奏。** 在草稿编排或时间轴中，将预设保存为「波纹 80」。点击「分享」，勾选需要的预设并下载。在另一台设备上打开时序文件，核对名称后导入。选中轨道，在智能体中输入「使用预设 波纹 80」即可在本机预览。

**让智能体接手下一步。** 接入模型后，选中标题，试着说「让这个标题用 700 毫秒轻轻弹入」。点击「审核」，确认选中的图层和操作步骤，再点「执行计划」。

## 从分镜到七秒短片

**《Phase》（相位）** 由三个镜头组成。圆环像扇面一样展开，十二根光柱依次升起，最后一道光扫过旋转的镀铬绳结。下面的动图由 OpenMotion 直接渲染，你可以打开[原始分镜文件](./assets/readme/phase.video.json)继续创作。

![七秒短片 Phase，依次呈现环形线条、柱状数据动画和旋转的 3D 金属绳结](./assets/readme/phase.webp)

<p align="center"><strong>Signal</strong>　0–2 秒　　·　　<strong>Pulse</strong>　2–4 秒　　·　　<strong>Form</strong>　4–7 秒</p>

### 只重拍最后三秒

1. 在「代码转视频」中点击「↑ 代码 / JSON」，打开仓库里的 [phase.video.json](./assets/readme/phase.video.json)，再点「应用更改」。
2. 选中 **Form**，切换到「仅分镜 3」，输入下方指令。
3. 点击「更新分镜」，拖动分隔线比较同一帧的两个版本。你可以应用更改，也可以保留原版。前两个镜头和第 4 秒的切换点都保持不变。

> 换成金色螺旋，环绕 180°，加上扫光。

![在第 144 帧拖动分隔线，对比原版镀铬绳结与新版金色螺旋，分镜时长保持锁定](./assets/readme/compare-zh.webp)

**让两个镜头共用一种节奏。** 打开「分镜时序 → 涟漪」，看 **Signal** 的圆环和 **Pulse** 的柱条从中心向两侧依次入场。对比后一次应用到两镜，剪辑点和 **Form** 的 3D 运镜保持原样。撤销一次即可还原两镜。

<details>
<summary><strong>走进 3D 舞台</strong> · 查看分镜、灯光和镜头轨迹</summary>

![代码转视频工作台中的 Form 分镜，展示三张分镜缩略图、运镜关键帧和材质控制](./assets/readme/stage-zh.webp)

选中镜头关键帧，调整俯仰、缩放和主光方向。可以修改关键帧之间的缓动，检查运镜途中模型是否出画，再单独循环播放这一镜。除了内置几何体，也可以导入兼容的 GLB 网格。

</details>

### 在不同浏览器中核对画面

将 **Phase** 创建为项目。在智能体输入框中输入「对比减少动态效果，第 144 帧」，选择「对比减少动态效果」。拖动原版进度条时，另一侧会停留在第 6 秒的镀铬绳结上。

- **独立 HTML**　选择「使用当前帧」，再点「保存到项目」。开启了减少动态效果的观众会看到选定的静帧，其他观众看到完整动画。内嵌媒体单独控制播放。
- **MP4 和 WebM**　以每秒 24 帧渲染全部 168 帧。点击「对比成片」，打开「滑动对比」核对画布与编码后的视频。
- **离线审片**　暂停在第 144 帧，选择「离线审片 → 保存 HTML」。在另一款浏览器中打开文件，拖动分隔线对比保存的参考帧与本机播放画面。文件包含完整视频（最大 32 MB）和已有音轨。
- **逐帧批注**　在扫光应该最亮的那一帧写下意见。批注默认保存在当前浏览器，勾选「包含未解决的批注」才会随审片页分享。审片人可以离线追加意见，点击「下载反馈」发回文件。在同一版导出中点击「导入反馈」，即可逐条跳到对应帧。

## 更多创作方式

| 从哪里开始 | 可以做什么 |
| --- | --- |
| **一段代码** | 导入最多 64 行源代码，自动拆成带行号的动画分镜。可更换转场，在横屏、竖屏和方形画幅间切换。导入的代码只作为文字展示，不会执行。 |
| **一个图层** | 加上着色器，调整发光强度，在画布中预览。[查看日食光效示例](./assets/readme/shader.webp)。 |
| **一个已有项目** | 按名称找到项目，复制一份尝试新方向。还可以在动效草稿中对比不同版本。 |
| **一段完成的动效** | 渲染 MP4、WebM 或 GIF，也可以分享独立 HTML。界面动效可导出 CSS、React、Framer、JSON 或 Lottie，交付前请在目标环境核对效果。 |

[探索 Motion Lab](https://yuan-manx.github.io/open-motion/#lab) · [逐帧拆解 ECHO 片头](https://yuan-manx.github.io/open-motion/#studio) · [比较三种入场节奏](./assets/readme/pulse.webp)

## 快速开始

在本地调整 **Orbit** 的入场节奏、修改 **Phase** 的第三镜，都**无需 API 密钥**。编辑器默认使用英文，点击右上角地球图标可切换 **简体中文、日本語、한국어、Español**，浏览器会记住你的选择。

<details>
<summary><strong>本地运行</strong> · 需要 Node.js 22.12+ 和 npm</summary>

[下载源码](https://github.com/Yuan-ManX/open-motion/archive/refs/heads/main.zip)并解压，或克隆仓库。在项目根目录依次运行 `npm ci` 和 `npm run dev`，然后打开[编辑器](http://localhost:6001/)。

- **AI 创作**　内置 Mock 智能体可以处理预设指令。要生成自定义场景或自由描述修改需求，请在「设置」中接入模型。
- **视频渲染**　需要 Chrome 或 Chromium 以及 FFmpeg。离线渲染前请先内嵌远程媒体。

</details>

## 路线图与参与贡献

接下来计划探索区间批注和跨分镜复用 3D 运镜。

[提出需求或反馈问题](https://github.com/Yuan-ManX/open-motion/issues) · [贡献模板、翻译或编辑器改进](https://github.com/Yuan-ManX/open-motion/pulls) · [MIT 许可证](./LICENSE)

如果改动涉及动效，欢迎附上修改前后的短片和复现步骤，方便大家对比。
