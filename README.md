<div align="center">
  <img src="./assets/readme/openmotion-mark.gif" width="76" height="76" alt="">
  <h1>OpenMotion</h1>
  <p><strong>An open-source, AI-native editor for motion graphics and video.</strong><br>
  Ask the Agent to storyboard a film, reshoot one scene or adjust a single keyframe.</p>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-20252d?style=flat-square" alt="MIT license"></a>
  <a href="https://github.com/Yuan-ManX/open-motion/stargazers"><img src="https://img.shields.io/github/stars/Yuan-ManX/open-motion?style=flat-square&amp;color=ff893b" alt="GitHub stars"></a>
  <p><strong><a href="https://github.com/Yuan-ManX/open-motion">Star&nbsp;OpenMotion</a></strong> · <a href="https://yuan-manx.github.io/open-motion/">Website</a> · <a href="#motion-gallery">Gallery</a> · <a href="#quick-start">Quick&nbsp;start</a> · <a href="https://github.com/Yuan-ManX/open-motion/issues">Share&nbsp;an&nbsp;idea</a> · <a href="./README_CN.md">简体中文</a></p>
</div>

![Editing Helix in OpenMotion. The Agent moves and scales the pearl at keyframe 6, then the editor plays the revised shot.](./assets/showcase/editor-en.webp)

<p align="center"><strong>Helix</strong> · One keyframe moves the pearl. All 24 rings keep their paths.</p>

## Quick start

[Explore Motion Lab](https://yuan-manx.github.io/open-motion/#lab) in your browser, or open the three sample projects locally. **No API key needed** for the examples below.

<details>
<summary><strong>Run the editor locally</strong> · Node.js 22.12+ and npm</summary>

[Download the source](https://github.com/Yuan-ManX/open-motion/archive/refs/heads/main.zip) and unzip it. In the project folder, run `npm ci` followed by `npm run dev`. Open the [editor](http://localhost:6001/).

The editor starts in English. The globe menu also offers 简体中文, 日本語, 한국어 and Español. Connect a model in **API Settings** for free-form prompts. Video rendering requires Chrome or Chromium and FFmpeg.

</details>

1. Open **Code to video → Script → ↑ Code / JSON** on the start screen.
2. Select a **.video.json** file from [assets/showcase](./assets/showcase/), then choose **Apply changes → Scenes**.

<details>
<summary><strong>Recreate the Helix edit</strong> · One keyframe</summary>

1. Open [Motion Studies](./assets/showcase/studies.video.json). Select **Helix → Layers** and choose the **Pearl** track.
2. Click the sixth keyframe and set the Agent’s scope to **Key 6**.
3. Enter **X 64, Y -32, scale 1.25** and select **Refine**. Use **Compare** to see how the new position changes the arc.

</details>

## Motion gallery

**Motion Studies** packs three loops into ten seconds. **Phase** cuts from line art to data to a 3D title. Each preview links to its editable project.

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="./assets/showcase/offset.webp" alt="Three rows of type slide in opposite directions under a diagonal mask that inverts the colors"><br>
      <strong>Offset</strong> · Kinetic type<br>
      Edit <strong>Row 2</strong> under the moving mask.<br>
      <a href="./assets/showcase/studies.video.json">Motion Studies</a> · Scene 1
    </td>
    <td width="50%" valign="top">
      <img src="./assets/showcase/helix.webp" alt="A blue pearl moves inside a shifting lattice of 24 luminous rings"><br>
      <strong>Helix</strong> · Motion paths<br>
      Select <strong>Pearl → Path</strong> and drag a point.<br>
      <a href="./assets/showcase/studies.video.json">Motion Studies</a> · Scene 2
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="./assets/showcase/cascade.webp" alt="A wave runs through 25 green bars as they rise, rotate and shrink"><br>
      <strong>Cascade</strong> · Rhythm<br>
      Try <strong>Timing → Ripple</strong> for a wave that starts in the center.<br>
      <a href="./assets/showcase/studies.video.json">Motion Studies</a> · Scene 3
    </td>
    <td width="50%" valign="top">
      <img src="./assets/showcase/phase.webp" alt="The seven-second film Phase cycles through a chrome knot, animated line art and a twelve-column chart"><br>
      <strong>Phase</strong> · Short film<br>
      Keep two shots and <a href="#direct-a-scene-with-the-agent">change the ending</a>.<br>
      <a href="./assets/showcase/phase.video.json">Phase</a> · Scenes 1–3
    </td>
  </tr>
</table>

## Code to video

**Orbit** turns a three-line outline into a **nine-second explainer**. Two equations describe a circle, a chart tracks a point’s height through one revolution, and five chrome rings bring the idea into 3D.

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="./assets/showcase/orbit.webp" alt="Two lines defining a circle give way to a chart of 13 height samples over one revolution"><br>
      <strong>Altitude</strong> · Code and data<br>
      Edit <strong>Values</strong> to reshape the chart.<br>
      <a href="./assets/showcase/orbit.video.json">Orbit</a> · Scenes 1–2
    </td>
    <td width="50%" valign="top">
      <img src="./assets/showcase/halo.webp" alt="Five polished rings turn through 180 degrees, reflecting violet light"><br>
      <strong>Halo</strong> · 3D camera<br>
      Set <strong>Orbit</strong> to −180° to reverse the move.<br>
      <a href="./assets/showcase/orbit.video.json">Orbit</a> · Scene 3
    </td>
  </tr>
</table>

<details>
<summary><strong>Build Orbit from three lines</strong> · Copy the original outline</summary>

With no model connected, open a fresh **Code to video** workspace. Select **Full video**, paste the outline into **Agent** and choose **Build scenes**.

```text
Code: Orbit | x = r * cos(t) | y = r * sin(t)
Chart: Altitude | 50 75 93 100 93 75 50 25 7 0 7 25 50
3D: Halo | chrome rings, orbit 180°, #9575ff, 3s
```

Each line creates a separate three-second scene. The chart uses the supplied values. OpenMotion displays the formula as text and never runs it.

</details>

For a walkthrough of your own code, import a source file via **↑ Code / JSON**. OpenMotion splits it into shots of up to eight lines and keeps the original line numbers.

## Direct a scene with the Agent

Open [Phase](./assets/showcase/phase.video.json) and select **Form → Scene 3 only**. Give the Agent a new direction for the final three seconds.

> Gold coil, orbit 180°, light sweep.

![A comparison at frame 144 reveals a gold coil in place of the chrome knot. The review panel lists the changes to the model, lighting and camera.](./assets/showcase/review-en.webp)

Choose **Update scene** and drag the divider at frame 144. The cut still lands at four seconds and the film still runs for seven. Choose **Keep original** or **Apply changes**.

## From canvas to delivery

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="./assets/showcase/canvas-en.webp" alt="The Phase timeline with Form selected, the Agent on the left and the current scene’s layers on the right"><br>
      <strong>Canvas and timeline</strong><br>
      Scrub to a shot or pick a layer. The Agent follows your selection.
    </td>
    <td width="50%" valign="top">
      <img src="./assets/showcase/mask-en.webp" alt="Editing the four corners of the animated polygon mask in Offset"><br>
      <strong>Effects and masks</strong><br>
      Animate a mask and its effect strength separately. Tune shaders per layer.
    </td>
  </tr>
</table>

- **Video** · Reframe for landscape, portrait or square. Render MP4, WebM or GIF, compare the render with the canvas and collect frame notes offline.
- **Web and UI** · Share standalone HTML or export interface motion as CSS, React, Framer or Lottie.
- **3D** · Import a GLB model, animate the camera and key light, then export the scene as an animated GLB.

## Roadmap and contributions

We’re exploring notes that span a range of frames and camera moves you can reuse across 3D shots.

[Discuss an idea or report a bug](https://github.com/Yuan-ManX/open-motion/issues) · [Contribute a template, translation or editor change](https://github.com/Yuan-ManX/open-motion/pulls) · [MIT license](./LICENSE)

Sharing a motion study? Include a short loop and the editable scene so others can try their own take.
