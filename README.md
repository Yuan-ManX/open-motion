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

## Why OpenMotion

OpenMotion turns a brief into a storyboard you can keep editing. Each shot has its own layers, timing and effects. The Agent and the canvas work on the same project, so you can ask for a different ending, drag a point on a motion path and render the result without rebuilding the sequence.

- **Design a title sequence.** [Motion Studies](#motion-gallery) pairs kinetic type with a moving mask, a pearl with 24 orbiting rings, and 25 bars with a traveling wave.
- **Explain an idea.** [Code to video](#code-to-video) puts source lines, animated charts and a 3D demonstration on one timeline.
- **Try a different take.** [Direct one shot](#direct-a-scene-with-the-agent) or [change the rhythm](#timing-lab) while keeping the cuts in place.
- **Review the actual render.** [Compare frames](#review-a-render), send an offline review copy and bring notes back to the timeline.

## Quick start

[Explore Motion Lab](https://yuan-manx.github.io/open-motion/#lab) in your browser, or edit all three sample projects locally **without an API key**.

<details>
<summary><strong>Run the editor locally</strong> · Node.js 22.12+ and npm</summary>

[Download the source](https://github.com/Yuan-ManX/open-motion/archive/refs/heads/main.zip) and unzip it. In the project folder, run `npm ci` followed by `npm run dev`. Open the [editor](http://localhost:6001/).

The editor starts in English. The globe menu also offers 简体中文, 日本語, 한국어 and Español. Video rendering requires Chrome or Chromium and FFmpeg.

</details>

1. Open **Code to video → Script → ↑ Code / JSON** on the start screen.
2. Select a **.video.json** file from [assets/showcase](./assets/showcase/), then choose **Apply changes → Scenes**.
3. Stay in **Scenes** to try the edits below. When you're ready, choose **Create project** to open the whole sequence on the canvas with its layers and keyframes.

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

**Bring your own snippet.** Import a short source file via **↑ Code / JSON**. OpenMotion splits it into shots of up to eight lines and keeps the original line numbers. You can give a dense block more screen time or follow it with a chart. The code appears in the finished video, so use a snippet you can share.

## Direct a scene with the Agent

### Try a second ending

Open [Phase](./assets/showcase/phase.video.json) and select **Form → Scene 3 only**. Give the Agent a new direction for the final three seconds.

> Gold coil, orbit 180°, light sweep.

![A comparison at frame 144 reveals a gold coil in place of the chrome knot. The review panel lists the changes to the model, lighting and camera.](./assets/showcase/review-en.webp)

Choose **Update scene** and drag the divider at frame 144. The cut still lands at four seconds and the film still runs for seven. Choose **Keep original** or **Apply changes**.

### Insert a title card

Open **Motion Studies**, select **Cascade** and choose **+ Motion**. Enter **Pulse “ECHO” 4s** and select **Add motion**. The new title card takes the film from 10 to 14 seconds. The first three shots keep their original timing.

To make the same title an interlude, select **Offset** before inserting it. The new shot goes directly after the selected scene.

### Bring your own model

The examples above use local controls and structured prompts. For open-ended direction, connect a provider in **API Settings**. OpenMotion supports OpenAI, Anthropic, Gemini, OpenAI-compatible endpoints and local models through Ollama.

Try a brief in the canvas Agent with a clear subject, timing and constraint.

> Bring in the headline first. Let the subtitle follow 200 ms later. Keep the logo still and hold the final layout for a second.

Choose **Review** to inspect the proposed steps and the current selection. Use **Run plan** when the scope looks right. The exact result depends on your model.

## Inside the editor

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
  <tr>
    <td width="50%" valign="top">
      <img src="./assets/showcase/rhythm-en.webp" alt="The Ripple preset applied to Cascade with the other two shots unchecked"><br>
      <strong>Timing across layers</strong><br>
      Start at the center, the edges or either end. Preview the new rhythm before applying it to selected scenes.
    </td>
    <td width="50%" valign="top">
      <img src="./assets/showcase/camera-en.webp" alt="Halo in the 3D stage with material swatches, camera path and key light controls"><br>
      <strong>3D camera and lighting</strong><br>
      Set the orbit, then keyframe tilt, zoom and light. Check the tightest framing before export.
    </td>
  </tr>
</table>

**Two edits to try**

- In **Offset → Effects**, toggle **Invert** to see what the mask contributes. Move a corner at a different frame, then compare the sweep against the original.
- In **Halo**, try **Push in**, **Reveal** and **Light sweep**. Each replaces the camera path. Pick a move, select a camera key and adjust the light to bring out the edge of the rings.

## Timing lab

![Three sets of bars moving together, then with 50 and 100 millisecond gaps between starts](./assets/readme/pulse.webp)

<p align="center"><strong>0 ms</strong> · All at once &nbsp; / &nbsp; <strong>50 ms</strong> · A quick ripple &nbsp; / &nbsp; <strong>100 ms</strong> · A longer sweep</p>

Try the [Pulse timing presets](./assets/showcase/pulse.timing.json) on the twelve columns in [Phase](./assets/showcase/phase.video.json). The shot lasts two seconds in all three versions. With a 50 ms gap, the last column starts 550 ms after the first. At 100 ms, it starts 1.1 seconds later.

1. Select **Pulse → Timing → Share → Open timing file**. Choose **pulse.timing.json** and import all three presets.
2. Switch between **Pulse 0**, **Pulse 50** and **Pulse 100**. Choose **Compare** to check the original timing, then **Apply**.
3. To recall the rhythm later, select **Scene 2 only** and tell the Agent **Use preset Pulse 50**.

Presets stay in the current browser. **Save preset → Share** lets you pass the timing to another editor without sending the artwork.

## Review a render

Two versions can look close in playback and still differ at a cut. **Compare export** pairs the encoded MP4 or WebM with the canvas as it looked when you started the render.

![Reviewing Motion Studies at 24 fps. The editor switches between side-by-side and split views, with three notes pinned to frames on the timeline.](./assets/showcase/playback-en.webp)

1. **Check the cut.** Export **Motion Studies** as an MP4 at 24 fps. Choose **Compare export → Split view** and drag the divider across the moving mask in **Offset**.
2. **Mark a frame.** Pause at frame 32 and open **Frame notes**. Add “Hold the diagonal mask for two more frames.” Selecting the note takes you back to that frame.
3. **Send a review copy.** Choose **Offline review → Save HTML**. The file includes the full video, the reference frame and, optionally, unresolved notes. The video limit is 32 MB.
4. **Import the notes.** Reviewers open the HTML in a browser, add comments and choose **Download feedback**. Use **Frame notes → Import feedback** on the matching render to jump to each comment and resolve it.

## Export and reuse

| Destination | What to take with you |
| --- | --- |
| Short film or social post | Choose 16:9, 9:16 or 1:1 in the storyboard. Render MP4 or WebM, or export a GIF for a short loop. |
| Website or prototype | Export standalone HTML. Preview the reduced-motion version before sharing. |
| Interface animation | Export CSS, React, Framer or Lottie for the target interface. |
| 3D workflow | Import a GLB mesh. Export the model alone or use **Motion GLB** to include camera and light animation. |
| Another OpenMotion project | Save the editable video script with **Script → ↓ JSON**, share a timing preset or package the project as a reusable Skill. |

## Working with projects

<details>
<summary><strong>How do I keep the original while exploring a new direction?</strong></summary>

Search in **Projects**, open the project menu and choose **Duplicate**. Rename the copy before trying a different aspect ratio or ending. Use **History** to find projects by their recent Agent conversations.

</details>

<details>
<summary><strong>Which file should I share?</strong></summary>

Send **.video.json** to someone who wants to edit the storyboard. Send **.timing.json** to share the rhythm alone. For frame-specific feedback, send the HTML from **Offline review** and ask for the feedback JSON in return.

</details>

<details>
<summary><strong>Which shortcuts help with precise edits?</strong></summary>

On the main timeline, press <kbd>P</kbd> to play or pause, <kbd>,</kbd> and <kbd>.</kbd> to step a frame, and <kbd>M</kbd> to add a marker. Press <kbd>S</kbd> to split a selected layer at the playhead. Open the command palette with <kbd>⌘</kbd> / <kbd>Ctrl</kbd> + <kbd>K</kbd>.

</details>

## Roadmap and contributions

Two directions we’re exploring are **range notes** for feedback that spans a transition and **reusable camera moves** for matching shots across a 3D sequence.

[Discuss an idea or report a bug](https://github.com/Yuan-ManX/open-motion/issues) · [Contribute a template, translation or editor change](https://github.com/Yuan-ManX/open-motion/pulls) · [MIT license](./LICENSE)

Sharing a motion study? Include a short loop, the editable scene and one change worth trying. For a playback issue, include the frame number, frame rate and export format so others can reproduce it.

## ⭐ Star History

<p align="center">
  <a href="https://star-history.com/#Yuan-ManX/open-motion&amp;Date">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=Yuan-ManX/open-motion&amp;type=Date&amp;theme=dark">
      <img src="https://api.star-history.com/svg?repos=Yuan-ManX/open-motion&amp;type=Date" width="800" alt="GitHub stars for Yuan-ManX/open-motion over time">
    </picture>
  </a>
</p>

<p align="center"><a href="https://github.com/Yuan-ManX/open-motion"><strong>Star OpenMotion</strong></a> · <a href="https://github.com/Yuan-ManX/open-motion/stargazers">Meet the stargazers</a></p>
