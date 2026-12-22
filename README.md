<div align="center">
  <img src="./assets/readme/openmotion-mark.gif" width="76" height="76" alt="OpenMotion">
  <h1>OpenMotion</h1>
  <p><strong>Describe it. Direct every frame.</strong></p>
  <p>An open-source, AI-native motion editor for animated type, data stories and 3D titles.<br>Draft with the Agent, then fine-tune the layers, keyframes and camera moves yourself.</p>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-20252d?style=flat-square" alt="MIT license"></a>
  <a href="https://github.com/Yuan-ManX/open-motion/stargazers"><img src="https://img.shields.io/github/stars/Yuan-ManX/open-motion?style=flat-square&amp;color=ff893b" alt="GitHub stars"></a>
  <p><strong><a href="https://github.com/Yuan-ManX/open-motion">Star OpenMotion</a></strong> · <a href="https://yuan-manx.github.io/open-motion/">Website</a> · <a href="https://github.com/Yuan-ManX/open-motion/issues">Share a motion idea</a> · <a href="./README_CN.md">简体中文</a></p>
</div>

![Orbit in OpenMotion with the Agent conversation, a 29-layer composition and staggered keyframes on the timeline](./assets/readme/editor-en.webp)

<p align="center"><a href="#animate-20-rings-with-one-prompt">Try the timing exercise</a>　·　<a href="#turn-a-storyboard-into-a-short-film">Watch the short film</a>　·　<a href="#quick-start">Quick start</a></p>

## Animate 20 rings with one prompt

In **Orbit**, a point of light traces a path around a set of rotating rings. Choose **Remix Orbit** on the start screen and try this direction.

> Stagger the rings from the center out, 80 ms apart, evenly.

Choose **Sequence → Preview**. The middle pair starts first. Nine pairs follow, so the outermost pair starts 720 ms later. The title and the other eight layers keep their original timing.

![Sequence editor showing 20 selected ring tracks, a center-out start order and a total spread of 720 ms](./assets/readme/sequence-en.webp)

Use **Compare** to drag between versions. **Keep take** saves the new timing as a second draft. Choose **Create project** to put all 29 layers on the canvas, where you can move a single keyframe or change the easing.

**Retime a group.** Shift-click track names, then try “Stagger from the center out, 80 ms apart.” Preview the change before applying it. Locked tracks stay put, and one undo restores the group.

**Share a rhythm.** Save a preset as “Ripple 80” in Sequence or the timeline. Select **Share** to download your choice of presets. In another browser, open the timing file, review the names and import. Select tracks and type “Use preset Ripple 80” in the Agent to preview it locally.

**Direct the Agent.** Connect a model, select the title and ask, “Bring this in with a soft bounce over 700 ms.” Choose **Review** to check the selected layer and proposed steps before you **Run plan**.

## Turn a storyboard into a short film

**Phase** runs for seven seconds. Rings fan out, twelve bars rise in sequence and a beam of light sweeps across a chrome knot. This loop was rendered from the [editable storyboard](./assets/readme/phase.video.json).

![Phase, a seven-second OpenMotion render with animated rings, a bar chart and a rotating chrome knot](./assets/readme/phase.webp)

<p align="center"><strong>Signal</strong>　0–2 s　　·　　<strong>Pulse</strong>　2–4 s　　·　　<strong>Form</strong>　4–7 s</p>

### Reshoot the last three seconds

1. In **Code to video → ↑ Code / JSON**, open [phase.video.json](./assets/readme/phase.video.json) from the repository and choose **Apply changes**.
2. Select **Form**, switch to **Scene 3 only** and enter the direction below.
3. Choose **Update scene** and drag the divider to compare both versions at the same frame. Apply the change or keep the original. The first two shots and the cut at 4 seconds stay in place.

> Gold coil, orbit 180°, light sweep.

![The review slider reveals a gold coil in place of the chrome knot at frame 144, with the shot duration locked](./assets/readme/compare-en.webp)

**Give two shots the same rhythm.** Open **Scene timing → Ripple**. Watch the rings in **Signal** and the bars in **Pulse** enter from the center out. Compare the takes, then apply both in one step. The cuts and the 3D camera in **Form** stay in place. One undo restores both shots.

<details>
<summary><strong>Inside the 3D stage</strong> · Storyboard, lighting and camera path</summary>

![The Form shot in Code to video with all three scene thumbnails, camera keys and material controls](./assets/readme/stage-en.webp)

Scrub to a camera key and adjust tilt, zoom or the key light. Change the easing between keys, check framing along the path and loop just this shot. Start with a built-in shape or import a compatible GLB mesh.

</details>

### Check playback across browsers

Open **Phase** as a project. Type “Compare reduced motion at frame 144” in the Agent panel and choose **Compare reduced motion**. Scrub the original while the comparison holds on the chrome knot at six seconds.

- **Standalone HTML** · Choose **Use current frame → Save to project**. Viewers who prefer reduced motion see the saved pose. The animation plays normally for other viewers. Embedded media has its own playback controls.
- **MP4 and WebM** · Render 168 frames at 24 fps. Open **Compare export** and use **Split view** to check the canvas against the encoded video.
- **Offline review** · Pause at frame 144 and choose **Offline review → Save HTML**. Open the file in another browser. Drag the divider to compare the saved frame with local playback. The page includes the full video (up to 32 MB) and its audio.
- **Frame notes** · Mark the frame where the light should peak. Notes stay in your browser unless you select **Include open notes**. Reviewers can add their own notes offline and choose **Download feedback**. Use **Import feedback** on the same render to jump straight to each frame.

## More ways to create

| Start with | What you can do |
| --- | --- |
| **A code snippet** | Turn up to 64 lines of source into animated scenes with line numbers. Change the transitions and switch between landscape, portrait and square. Importing code never runs it. |
| **A layer** | Add a shader, tune its glow and preview it on the canvas. [See a lighting study](./assets/readme/shader.webp). |
| **An existing project** | Find a project by name and duplicate it to try a new direction. Revisit draft takes to compare earlier edits. |
| **A finished sequence** | Render MP4, WebM or GIF, or share standalone HTML. For UI motion, export CSS, React, Framer, JSON or Lottie and check the result in the target player. |

[Explore Motion Lab](https://yuan-manx.github.io/open-motion/#lab) · [Step through the ECHO title sequence](https://yuan-manx.github.io/open-motion/#studio) · [Compare three timing patterns](./assets/readme/pulse.webp)

## Quick start

You can retime **Orbit** and remix **Phase** locally **without an API key**. The editor starts in English. Use the globe menu for **简体中文 · 日本語 · 한국어 · Español**. Your choice is remembered in this browser.

<details>
<summary><strong>Run locally</strong> · Node.js 22.12+ and npm</summary>

[Download the source](https://github.com/Yuan-ManX/open-motion/archive/refs/heads/main.zip) and unzip it, or clone the repository. From the project root, run `npm ci` and then `npm run dev`. Open the [editor](http://localhost:6001/).

- **AI generation** — Connect a model in **Settings** for custom scenes and open-ended edits. The built-in Mock agent handles preset requests.
- **Video rendering** — Install Chrome or Chromium and FFmpeg. Embed remote media before rendering offline.

</details>

## Roadmap & contributing

Next we’re exploring notes on frame ranges and reusable camera moves for 3D shots.

[Suggest a feature or report a bug](https://github.com/Yuan-ManX/open-motion/issues) · [Contribute a template, translation or editor change](https://github.com/Yuan-ManX/open-motion/pulls) · [MIT license](./LICENSE)

For a motion change, include a short before-and-after clip and the steps to reproduce it.
