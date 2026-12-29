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

## 快速开始

在浏览器里[体验 Motion Lab](https://yuan-manx.github.io/open-motion/#lab)，或在本地改编三份示例工程。以下示例均**无需 API 密钥**。

<details>
<summary><strong>在本地运行编辑器</strong> · 需要 Node.js 22.12+ 和 npm</summary>

[下载源码](https://github.com/Yuan-ManX/open-motion/archive/refs/heads/main.zip)并解压。在项目根目录依次运行 `npm ci` 和 `npm run dev`，然后打开[编辑器](http://localhost:6001/)。

编辑器默认使用英文，点击地球图标可切换到简体中文、日本語、한국어 或 Español。在「API 设置」中接入模型后，就能用自然语言自由创作。渲染视频需要 Chrome 或 Chromium 和 FFmpeg。

</details>

1. 从起始页进入「代码转视频 → 脚本 → ↑ 代码 / JSON」。
2. 在 [assets/showcase](./assets/showcase/) 中选择一个 **.video.json** 工程文件，点击「应用更改 → 分镜」。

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

想做自己的代码讲解视频，可以从「↑ 代码 / JSON」导入源文件。编辑器会自动拆分镜头，每镜最多八行，并保留原始行号。

## 让智能体只改一个镜头

打开 [Phase](./assets/showcase/phase.video.json)，选中 **Form**，把编辑范围切到「仅分镜 3」。让智能体重拍最后 3 秒。

> 把绳结换成金色螺旋，环绕 180°，加上扫光。

![在第 144 帧拖动分隔线，镀铬绳结逐渐显出另一版的金色螺旋，右侧列出模型、灯光和镜头的变化](./assets/showcase/review-zh.webp)

点击「更新分镜」，在第 144 帧拖动分隔线对比两个版本。剪辑点仍在第 4 秒，全片仍是 7 秒。看完再决定「保留原版」或「应用更改」。

## 从画布到交付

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
</table>

- **视频** · 切换横屏、竖屏或方形画幅，渲染 MP4、WebM 或 GIF。对照画布检查成片，离线收集逐帧批注。
- **网页与界面** · 分享独立 HTML，或将界面动效导出为 CSS、React、Framer 或 Lottie。
- **3D** · 导入 GLB 模型，为镜头和主光设置动画，再导出带动画的 GLB。

## 路线图与参与贡献

接下来计划探索跨多帧的区间批注，以及能在不同 3D 分镜之间复用的运镜轨迹。

[提出需求或反馈问题](https://github.com/Yuan-ManX/open-motion/issues) · [贡献模板、翻译或编辑器改进](https://github.com/Yuan-ManX/open-motion/pulls) · [MIT 许可证](./LICENSE)

欢迎分享一段循环动图和对应的可编辑分镜，方便其他人接着改编。
