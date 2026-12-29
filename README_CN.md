<div align="center">
  <img src="./assets/readme/openmotion-mark.gif" width="76" height="76" alt="">
  <h1>OpenMotion</h1>
  <p><strong>开源的 AI 原生动效与视频编辑器</strong><br>
  让智能体编排整支短片，重拍一个镜头，或只调整一个关键帧。</p>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-20252d?style=flat-square" alt="MIT 许可证"></a>
  <a href="https://github.com/Yuan-ManX/open-motion/stargazers"><img src="https://img.shields.io/github/stars/Yuan-ManX/open-motion?style=flat-square&amp;color=ff893b" alt="GitHub Stars"></a>
  <p><strong><a href="https://github.com/Yuan-ManX/open-motion">给 OpenMotion 点星</a></strong> · <a href="https://yuan-manx.github.io/open-motion/">探索官网</a> · <a href="#动效作品">动效作品</a> · <a href="#快速开始">快速开始</a> · <a href="https://github.com/Yuan-ManX/open-motion/issues">分享创意</a> · <a href="./README.md">English</a></p>
</div>

![在 OpenMotion 中编辑 Helix，智能体调整小球第 6 个关键帧的位置和缩放，随后回放修改后的镜头](./assets/showcase/editor-zh.webp)

<p align="center"><strong>Helix</strong> · 只改小球的一个关键帧，24 个圆环仍沿原来的轨迹运动。</p>

## 为什么选择 OpenMotion

在 OpenMotion 里，一段创意描述可以变成一组可编辑的分镜。每个镜头都有自己的图层、时序和特效。智能体和画布操作的是同一份工程。你可以先让智能体换一个结尾，再亲手拖动轨迹上的控制点，直接从这条时间线导出成片。

- **设计动态片头**　[Motion Studies](#动效作品) 用遮罩扫过文字，让小球穿行于 24 个圆环之间，再用 25 根柱条排出一列波浪。
- **讲解一个概念**　[代码转视频](#代码转视频) 把源码、动态图表和 3D 演示编排在同一条时间线上。
- **试拍另一个版本**　保留剪辑点，[只改一个镜头](#让智能体只改一个镜头)，或[重新安排图层的出场节奏](#节奏实验室)。
- **逐帧核对成片**　[对照画布和导出视频](#逐帧审片)，发出离线审片页，再把收到的批注导回对应帧。

## 快速开始

在浏览器里[体验 Motion Lab](https://yuan-manx.github.io/open-motion/#lab)，或在本地改编三份示例工程，**无需 API 密钥**。

<details>
<summary><strong>在本地运行编辑器</strong> · 需要 Node.js 22.12+ 和 npm</summary>

[下载源码](https://github.com/Yuan-ManX/open-motion/archive/refs/heads/main.zip)并解压。在项目根目录依次运行 `npm ci` 和 `npm run dev`，然后打开[编辑器](http://localhost:6001/)。

编辑器默认使用英文，点击地球图标可切换到简体中文、日本語、한국어 或 Español。渲染视频需要 Chrome 或 Chromium 和 FFmpeg。

</details>

1. 从起始页进入「代码转视频 → 脚本 → ↑ 代码 / JSON」。
2. 在 [assets/showcase](./assets/showcase/) 中选择一个 **.video.json** 工程文件，点击「应用更改 → 分镜」。
3. 留在「分镜」中尝试下方的改法。完成后点击「创建项目」，即可在画布上继续编辑整支短片的图层和关键帧。

<details>
<summary><strong>复现首屏 Helix 动效</strong> · 只改一个关键帧</summary>

1. 打开 [Motion Studies](./assets/showcase/studies.video.json)，选中 **Helix**，在「图层」中选择 **Pearl** 轨道。
2. 点击第 6 个关键帧，将智能体的编辑范围切换到「关键帧 6」。
3. 输入「X 64，Y -32，缩放 1.25」，点击「优化」。用「对比」查看小球的运动轨迹发生了什么变化。

</details>

## 动效作品

**Motion Studies** 用 10 秒串起三组循环动效。**Phase** 从线条动画切到数据图表，最后以 3D 标题收尾。点击动图下方的工程名可查看源文件。

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="./assets/showcase/offset.webp" alt="三行文字交错滑动，斜向遮罩经过的区域随之反色"><br>
      <strong>Offset</strong> · 动态排版<br>
      改写遮罩下的 <strong>Row 2</strong> 文字。<br>
      <a href="./assets/showcase/studies.video.json">Motion Studies</a> · 分镜 1
    </td>
    <td width="50%" valign="top">
      <img src="./assets/showcase/helix.webp" alt="蓝色小球在 24 个发光圆环交织成的曲面中运动"><br>
      <strong>Helix</strong> · 运动轨迹<br>
      选中 <strong>Pearl</strong>，在「路径」上拖动控制点。<br>
      <a href="./assets/showcase/studies.video.json">Motion Studies</a> · 分镜 2
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="./assets/showcase/cascade.webp" alt="25 根绿色柱条依次起伏、旋转和缩放，形成行进的波浪"><br>
      <strong>Cascade</strong> · 动画节奏<br>
      试试「时序 → 涟漪」，让波浪从中心展开。<br>
      <a href="./assets/showcase/studies.video.json">Motion Studies</a> · 分镜 3
    </td>
    <td width="50%" valign="top">
      <img src="./assets/showcase/phase.webp" alt="七秒短片 Phase 中的镀铬绳结、环形线条与十二列数据图表"><br>
      <strong>Phase</strong> · 动效短片<br>
      保留前两镜，<a href="#让智能体只改一个镜头">换一个 3D 结尾</a>。<br>
      <a href="./assets/showcase/phase.video.json">Phase</a> · 分镜 1–3
    </td>
  </tr>
</table>

## 代码转视频

**Orbit** 把三行提纲变成一支 **9 秒的科普短片**。两行公式描出圆，柱状图展示一个点绕行一圈时的高度变化，最后让五个镀铬圆环在三维空间里转起来。

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="./assets/showcase/orbit.webp" alt="两行圆周运动公式逐行显现，接着用柱状图展示一圈内 13 个采样点的高度"><br>
      <strong>Altitude</strong> · 代码与数据<br>
      修改「数值」，改变柱条的起伏。<br>
      <a href="./assets/showcase/orbit.video.json">Orbit</a> · 分镜 1–2
    </td>
    <td width="50%" valign="top">
      <img src="./assets/showcase/halo.webp" alt="镜头绕五个镀铬圆环旋转 180 度，紫色高光沿金属表面移动"><br>
      <strong>Halo</strong> · 3D 运镜<br>
      把「轨道」调到 −180°，让镜头反向环绕。<br>
      <a href="./assets/showcase/orbit.video.json">Orbit</a> · 分镜 3
    </td>
  </tr>
</table>

<details>
<summary><strong>用三行文字生成 Orbit</strong> · 展开复制分镜提纲</summary>

在未接入模型的本地模式下，从起始页打开「代码转视频」。选中「完整视频」，将下面三行粘贴到「智能体」输入框，点击「生成分镜」。

```text
代码：Orbit | x = r * cos(t) | y = r * sin(t)
图表：Altitude | 50 75 93 100 93 75 50 25 7 0 7 25 50
三维：Halo | 镀铬圆环，环绕 180°，#9575ff，3秒
```

每行生成一个 3 秒的独立镜头。图表使用第二行给出的数值。公式只作为文字展示，不会执行。

</details>

**用自己的代码做讲解**　从「↑ 代码 / JSON」导入一小段源码，编辑器会按每镜最多八行拆分，并保留原始行号。可以给难懂的几行多留几秒，接着插入图表解释结果。源码会出现在成片中，请选用可公开分享的片段。

## 让智能体只改一个镜头

### 换个结尾

打开 [Phase](./assets/showcase/phase.video.json)，选中 **Form**，把编辑范围切到「仅分镜 3」。让智能体重拍最后 3 秒。

> 把绳结换成金色螺旋，环绕 180°，加上扫光。

![在第 144 帧拖动分隔线，镀铬绳结逐渐显出另一版的金色螺旋，右侧列出模型、灯光和镜头的变化](./assets/showcase/review-zh.webp)

点击「更新分镜」，在第 144 帧拖动分隔线对比两个版本。剪辑点仍在第 4 秒，全片仍是 7 秒。看完再决定「保留原版」或「应用更改」。

### 插入一张动态标题卡

打开 **Motion Studies**，选中 **Cascade**，点击「+ 动效」。输入「脉冲 “ECHO” 4秒」，点击「添加动效」。新标题成为第 4 个镜头，全片从 10 秒变成 14 秒，前三镜的时长和动作都保持原样。

如果想用这张标题卡衔接前两镜，插入前选中 **Offset** 即可。新镜头会紧跟在所选分镜之后。

### 接入自己的模型

上面的示例使用本地控件和固定格式的指令。想自由描述创作意图，可以在「API 设置」中接入 OpenAI、Anthropic、Gemini、兼容 OpenAI 的服务，或通过 Ollama 使用本地模型。

在画布的智能体面板中，试着把主体、节奏和需要保留的部分一起说清楚。

> 先让主标题入场，200 毫秒后再出现副标题。标志始终保持静止，最后一帧的构图停留一秒。

点击「审核」查看计划步骤和当前选区，确认修改范围后再点击「执行计划」。具体生成效果取决于所用模型。

## 走进编辑器

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="./assets/showcase/canvas-zh.webp" alt="Phase 时间线上选中了 Form，左侧是智能体，右侧是当前分镜的图层列表"><br>
      <strong>画布与时间线</strong><br>
      拖动播放头或点选图层，智能体会跟随你的选择。
    </td>
    <td width="50%" valign="top">
      <img src="./assets/showcase/mask-zh.webp" alt="在 Offset 中拖动多边形遮罩的四个顶点"><br>
      <strong>特效与遮罩</strong><br>
      分别调整遮罩形状与特效强度的关键帧，或逐层调节着色器。
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="./assets/showcase/rhythm-zh.webp" alt="时序面板中仅选中 Cascade 分镜，正在预览涟漪预设"><br>
      <strong>多图层时序</strong><br>
      从中心、两侧、首层或末层依次启动。预览节奏变化后，再应用到选中的分镜。
    </td>
    <td width="50%" valign="top">
      <img src="./assets/showcase/camera-zh.webp" alt="Halo 的 3D 舞台，画面下方可切换材质，右侧可编辑镜头路径"><br>
      <strong>3D 运镜与灯光</strong><br>
      设定环绕角度，为俯仰、缩放和主光设置关键帧。导出前检查主体最靠近画面边缘的一帧。
    </td>
  </tr>
</table>

**试试这两个细节**

- 在 **Offset** 的「特效」中开关「反色」，观察遮罩覆盖的区域。换一帧，拖动遮罩的一个顶点，再对比斜边扫过文字的路线。
- 在 **Halo** 中依次试用「推进」「揭幕」「扫光」。每种动作都会替换当前镜头路径。选好一种后，点击运镜关键帧，调节主光，让圆环边缘的高光亮起来。

## 节奏实验室

![三组柱条分别同时启动、间隔 50 毫秒启动和间隔 100 毫秒启动](./assets/readme/pulse.webp)

<p align="center"><strong>0 ms</strong> · 同时起伏 &nbsp; / &nbsp; <strong>50 ms</strong> · 快速传递 &nbsp; / &nbsp; <strong>100 ms</strong> · 逐个展开</p>

把 [Pulse 时序预设](./assets/showcase/pulse.timing.json) 用到 [Phase](./assets/showcase/phase.video.json) 的 12 根柱条上。三个版本的镜头时长都是 2 秒。相邻柱条间隔 50 毫秒时，最后一根比第一根晚 550 毫秒启动。间隔调到 100 毫秒，首尾就相差 1.1 秒。

1. 选中 **Pulse**，进入「时序 → 分享 → 打开时序文件」，选择 **pulse.timing.json**，导入三组预设。
2. 切换 **Pulse 0**、**Pulse 50** 和 **Pulse 100**。点击「对比」查看原来的节奏，选好后点击「应用」。
3. 下次想复用时，选中「仅分镜 2」，告诉智能体「应用预设 Pulse 50」。

预设保存在当前浏览器里。通过「保存预设」和「分享」，可以单独分享节奏，无需发送画面素材。

## 逐帧审片

正常播放时很难察觉的偏差，往往在剪辑点最明显。「对比成片」可以把编码后的 MP4 或 WebM 和开始渲染时的画布放在一起，逐帧检查。

![在每秒 24 帧的 Motion Studies 中切换并排和滑动对比，时间轴上标出了三条批注的位置](./assets/showcase/playback-zh.webp)

1. **检查剪辑点**　将 **Motion Studies** 以 24 fps 导出为 MP4。打开「对比成片 → 滑动对比」，在 **Offset** 的移动遮罩上拖动分隔线。
2. **标记具体帧**　停在第 32 帧，打开「逐帧批注」，写下「让斜向遮罩再停两帧，给标题留一点时间」。点击批注即可回到这一帧。
3. **发送审片页**　选择「离线审片 → 保存 HTML」。审片页包含完整视频和当前参考帧，也可附上未解决的批注。视频大小上限为 32 MB。
4. **收回反馈**　审片人用浏览器打开 HTML，添加批注后点击「下载反馈」。在对应成片中选择「逐帧批注 → 导入反馈」，就能逐条定位和处理。

## 导出与复用

| 用途 | 交付方式 |
| --- | --- |
| 短片与社交视频 | 在分镜中选择 16:9、9:16 或 1:1 画幅。导出 MP4、WebM，或用 GIF 展示短循环。 |
| 网页与交互原型 | 导出独立 HTML。分享前可对比减少动态效果后的版本。 |
| 界面动效 | 按目标界面选择 CSS、React、Framer 或 Lottie。 |
| 3D 制作 | 导入 GLB 模型。可以只导出模型，也可以用「动画 GLB」带走运镜与灯光动画。 |
| 下一个 OpenMotion 项目 | 在「脚本 → ↓ JSON」中保存可编辑分镜，单独分享时序预设，或把项目打包为可复用的技能。 |

## 项目使用问答

<details>
<summary><strong>想试另一个版本，怎样保留原片？</strong></summary>

在「项目」中搜索工程，打开项目菜单，选择「复制副本」。给副本改名，再尝试不同画幅或结尾。也可以在「历史记录」中按最近的智能体对话找回工程。

</details>

<details>
<summary><strong>要和别人协作，应该分享哪个文件？</strong></summary>

想让对方继续编辑分镜，发 **.video.json**。只想分享节奏，发 **.timing.json**。需要逐帧反馈时，发「离线审片」生成的 HTML，请对方把下载的反馈 JSON 发回来。

</details>

<details>
<summary><strong>哪些快捷键适合精细剪辑？</strong></summary>

在主时间轴上，按 <kbd>P</kbd> 播放或暂停，按 <kbd>,</kbd> 和 <kbd>.</kbd> 前后逐帧移动，按 <kbd>M</kbd> 添加标记。选中图层后按 <kbd>S</kbd> 在播放头处分割。用 <kbd>⌘</kbd> / <kbd>Ctrl</kbd> + <kbd>K</kbd> 打开命令面板。

</details>

## 路线图与参与贡献

我们正在探索用**区间批注**标出整段转场的问题，以及用**可复用的运镜轨迹**让一组 3D 镜头保持一致的运动节奏。

[提出需求或反馈问题](https://github.com/Yuan-ManX/open-motion/issues) · [贡献模板、翻译或编辑器改进](https://github.com/Yuan-ManX/open-motion/pulls) · [MIT 许可证](./LICENSE)

分享动效时，欢迎附上循环动图、可编辑分镜和一个值得尝试的改法。反馈播放问题时，请注明帧号、帧率和导出格式，方便其他人复现。

## ⭐ Star 增长趋势

<p align="center">
  <a href="https://star-history.com/#Yuan-ManX/open-motion&amp;Date">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=Yuan-ManX/open-motion&amp;type=Date&amp;theme=dark">
      <img src="https://api.star-history.com/svg?repos=Yuan-ManX/open-motion&amp;type=Date" width="800" alt="Yuan-ManX/open-motion 的 GitHub Star 数量随时间变化的趋势图">
    </picture>
  </a>
</p>

<p align="center"><a href="https://github.com/Yuan-ManX/open-motion"><strong>给 OpenMotion 点星</strong></a> · <a href="https://github.com/Yuan-ManX/open-motion/stargazers">查看支持者</a></p>
