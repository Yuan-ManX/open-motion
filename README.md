<div align="center">
  <img src="./assets/readme/openmotion-mark.gif" width="128" height="128" alt="OpenMotion M">
  <h1>OpenMotion</h1>
  <p><strong>The open-source, AI-native motion design platform</strong></p>
  <p>Turn a creative direction into motion you can edit frame by frame, ship, and reuse.</p>
  <p><a href="#core-capabilities">Core capabilities</a> · <a href="#quick-start">Quick start</a> · <a href="#roadmap">Roadmap</a> · <a href="#contributing">Contributing</a> · <a href="./README_CN.md">简体中文</a></p>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-20252d?style=flat-square" alt="MIT license"></a>
  <a href="https://github.com/Yuan-ManX/open-motion/stargazers"><img src="https://img.shields.io/github/stars/Yuan-ManX/open-motion?style=flat-square&amp;color=ff893b" alt="GitHub stars"></a>
</div>

<br>

![OpenMotion studio with the Agent conversation, live canvas, layer inspector, and timeline](./assets/readme/studio.webp)

## Why OpenMotion

“Make the cards feel lighter, bring the headline in half a beat later, and give me a reduced-motion version.” In OpenMotion, you can give that direction to the Motion Agent. It works with the layers, keyframes, and timing in your project. Refine the result on the live canvas, then ship it to the browser or package it for another project.

| Use case | What you can do |
| --- | --- |
| **Product and interaction design** | Animate hero sections, loading states, and transitions with consistent easing and rhythm. |
| **Brand and motion design** | Build compositions with typography, paths, particles, and shaders, then explore different motion treatments. |
| **Frontend handoff** | Preview in the browser and choose web code, animation data, or video for delivery. |
| **Agent workflows** | Save a motion treatment as a reusable skill and connect external agents through MCP. |

## Core capabilities

### Motion Agent and editable canvas

Create and revise motion in natural language. Multi-step requests can produce a plan, with tool calls and progress visible in the editor. The resulting layers stay on the timeline, where you can inspect individual tracks, tune keyframes and easing, or roll back using checkpoints.

### A browser-native motion engine

Refine a composition with the live canvas, layer panel, and multitrack timeline. Shape movement with motion blur, trim paths, repeaters, and time remapping. Build scenes with text animation, shaders, and particles, then scrub through entrances, holds, and exits.

![OpenMotion live canvas and template gallery](./assets/readme/templates.webp)

*Preview motion in the template gallery and apply it to the canvas and timeline.*

### Variants, Motion DNA, and quality checks

- **Explore variants.** Try different durations, directions, intensities, and easing curves from the same starting point.
- **Transfer a motion style.** Motion DNA describes the easing, timing, and transforms of a component so you can compare it with another or transfer its motion style.
- **Choreograph layers.** Sequence entrances and stagger timing across a composition.
- **Review motion quality.** Inspect timing conflicts, visual density, and accessibility risks to inform the next editing pass.

![OpenMotion project health dashboard](./assets/readme/health.webp)

### Deliver and reuse motion

| Destination | Workflow |
| --- | --- |
| Websites and apps | Export HTML, CSS, React, or Framer for your target workflow. |
| Animation data | Export Lottie or JSON for downstream tools that support those formats. |
| Video and demos | Render MP4, WebM, or GIF using Chrome and FFmpeg. |
| Other projects and agents | Package a motion treatment as a skill or connect an external agent through MCP. |

![OpenMotion export dialog](./assets/readme/export.webp)

## Quick start

Requires **Node.js 22.5+** and npm.

```bash
git clone https://github.com/Yuan-ManX/open-motion.git
cd open-motion
npm install
npm run dev
```

Open [localhost:4000](http://localhost:4000). The API runs on port `7000` by default.

The built-in Mock agent runs offline with no API key.

To use an OpenAI-compatible model, set `OPENAI_API_KEY` in the environment before starting the app. Set `OPENAI_BASE_URL` and `MODEL` if your provider requires them. See the [environment configuration](./.env.example) for more settings, including Chrome configuration for video rendering.

### Make your first motion

1. Choose a template such as **Aurora Borealis** under **Assets → Templates** to load a scene.
2. Send `create a hero title, animate it in, apply a bounce easing and set the duration to 700ms` in the Agent panel to watch it add a layer and set its easing and duration.
3. Scrub the timeline and select a layer to inspect its keyframes. Open **Intel → Health** to review the project or **Export** to choose a delivery format.

### First-run questions

<details>
<summary>What can I try without a model API key?</summary>

Browse templates, edit and preview projects locally, and try supported conversational commands with the built-in Mock agent. Connect a model provider for more flexible natural-language requests.
</details>

<details>
<summary>Which format should I choose for a website or presentation?</summary>

Start with HTML, CSS, or React for a website or app. Try Lottie when your destination supports a Lottie player. For playback in a slide deck or social post, choose MP4, WebM, or GIF and configure the rendering dependencies listed in the environment example.
</details>

## Roadmap

These are proposed product directions. Join the discussion in Issues to help shape their priority.

| Direction | What we want to improve |
| --- | --- |
| **First-run experience** | More guided examples that take a new creator from prompt to export. |
| **Precision editing** | Smoother multitrack navigation, curve editing, and batch operations in complex scenes. |
| **Motion quality** | Easier previews and comparisons for reduced-motion variants, findings, and suggested edits. |
| **Delivery and reuse** | More export compatibility examples, shareable templates and skills, and practical MCP integration examples. |

## Contributing

- **Report an issue.** Include reproduction steps, your browser and Node.js versions, and a short recording or sample project when the issue involves motion. [Open an issue](https://github.com/Yuan-ManX/open-motion/issues)
- **Share motion.** Contribute a template, motion recipe, or reusable skill. Include a preview, a use case, and the controls users can adjust.
- **Improve the studio.** Editor UX, agent behavior, export compatibility, and bilingual docs are all welcome. Describe the affected workflow and how you verified it. For visual changes, attach a before-and-after preview. [Open a pull request](https://github.com/Yuan-ManX/open-motion/pulls)

## License

OpenMotion is available under the [MIT License](./LICENSE).
