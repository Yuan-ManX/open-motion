<div align="center">
  <h1>OpenMotion</h1>
  <p><strong>Describe it. Direct every frame.</strong></p>
  <p>OpenMotion is an open-source, AI-native motion design studio. Describe a scene, then edit its layers, curves and keyframes in the browser.</p>
  <p><a href="https://yuan-manx.github.io/open-motion/">Website</a> · <a href="#inside-the-studio">Editor</a> · <a href="#motion-lab">Motion Lab</a> · <a href="#quick-start">Quick start</a> · <a href="#roadmap">Roadmap</a> · <a href="#contributing">Contributing</a> · <a href="./README_CN.md">简体中文</a></p>
</div>

![The OpenMotion editor with an Agent plan, a selected title, a layer stack and a multitrack timeline](./assets/readme/studio.webp)

**Kaleidoscope Bloom** · Follow the Agent’s plan on the left. Select a petal on the canvas, inspect its layer on the right, and drag the playhead below to see how the six petals unfold.

## Inside the studio

### Direct the Agent

> Create a hero title, animate it in, apply a bounce easing and set the duration to 700ms.

Choose **Build a hero scene** in the Agent panel to try this direction. The Agent creates a title layer and sets its entrance. If the bounce feels too sharp, open the graph editor and soften the landing while keeping the 700 ms duration.

For a two-line lockup, try **Layer cascade**. Scrub between the title and subtitle entrances. Move the second track later to give the headline a beat of its own.

### From a template to your own rhythm

![Template gallery beside the live canvas](./assets/readme/templates.webp)

Open **Assets → Templates** and pick a scene. Change the delay between petals for a rolling bloom, or align their start times for a single burst. Use **Motion DNA** to compare easing and transforms across layers, then transfer the movement to another component.

### Shader Studio · Light and texture

In **Solstice**, the selected eclipse layer sits above eight orbital rings. Adjust **Neon Glow → Intensity** to light its rim while keeping the orbits and lettering untouched.

<p align="center"><img src="./assets/readme/shader.webp" width="820" alt="Solstice in the editor with the Eclipse layer selected and Neon Glow applied"></p>

Open **Design → Shader** and compare **Neon Glow** with **Dot Grid**. Choose **Apply CSS Effect** to save the look on the layer. **Layer output** previews the CSS used on the canvas and in exported HTML. **GLSL study** is a separate experimental view.

### Review the timing

When several elements compete for attention, check **Motion → Smart** for duration and easing suggestions. Open **Intel → Health** to review the distribution of motion across the scene. Try a reduced-motion version and check that the order of information stays clear.

<p align="center"><img src="./assets/readme/health.webp" width="680" alt="Project health dashboard"></p>

## Export and reuse

Send a standalone HTML preview to a teammate, render a clip for a presentation, or package the movement as a skill for your next project.

| Destination | Format | Check before delivery |
| --- | --- | --- |
| Website or app | HTML, CSS, React, Framer | Start with HTML for a standalone preview. Test responsive layout in the destination app. |
| Animation data | JSON, Lottie | Check effects and easing in the target player. Format support varies. |
| Presentation or social post | MP4, WebM, GIF | Use Chrome or Chromium and FFmpeg. Embed remote media before offline rendering. |
| Another project | Motion skill | Package a reusable treatment and document the controls that should vary. |

<details>
<summary>Explore the export controls</summary>

<p align="center"><img src="./assets/readme/export.webp" width="380" alt="Export formats and render controls"></p>

</details>

## Interactive showcase

[![ECHO, a six-second title sequence with separate title, ring and grain tracks](./assets/readme/tour.webp)](https://yuan-manx.github.io/open-motion/#studio)

**[Play ECHO in the studio tour](https://yuan-manx.github.io/open-motion/#studio)** · Scrub the six-second sequence, hide the rings, then step forward one frame at a time. Watch how long the title stays readable as the light moves behind it.

## Motion Lab

[Explore nine interactive studies](https://yuan-manx.github.io/open-motion/#lab) on the website. Change **Speed** and **Intensity** independently, pause the grid, or expand a single study. Try slowing **Glass helix** to 0.5×, then compare its silhouette with **Afterimage**.

[![Nine Motion Lab studies including Chromatic orbit, Solar flare, Glass helix and Spectral prism](./assets/readme/lab.webp)](https://yuan-manx.github.io/open-motion/#lab)

The website offers English, Simplified Chinese, Japanese, Korean, and Spanish. The studio tour and Motion Lab run in the browser. Use the editor for your own projects.

## Quick start

Try the [studio tour](https://yuan-manx.github.io/open-motion/#studio) and [Motion Lab](https://yuan-manx.github.io/open-motion/#lab) in your browser. To create and save your own work, run the editor locally. The built-in Mock agent supports starter commands without an API key.

<details>
<summary>Run the editor locally · Node.js 22.12+ and npm</summary>

```bash
git clone https://github.com/Yuan-ManX/open-motion.git
cd open-motion
npm ci
npm run dev
```

Open the [editor](http://localhost:4000/) and create a project. The [API health check](http://localhost:7000/api/health) should return `status: ok`.

</details>

<details>
<summary>Connect a model or MCP client</summary>

Copy [`.env.example`](./.env.example) to `.env` at the repository root. Fill in only the values you need and restart the app. Keep credentials out of commits and screenshots.

| Goal | Configuration |
| --- | --- |
| Use an OpenAI-compatible model | Set `OPENAI_API_KEY`. Add `OPENAI_BASE_URL` and `MODEL` for a custom endpoint. |
| Use Anthropic or Gemini | Set `ANTHROPIC_API_KEY` or `GEMINI_API_KEY`. Use `LLM_PROVIDER` to select a provider when several are configured. |
| Use a local model | Set `OLLAMA_BASE_URL`, `OLLAMA_MODEL`, and `LLM_PROVIDER=ollama` for a running Ollama instance. |
| Troubleshoot video | Check `puppeteer` and `ffmpeg` in the health response. Set `CHROME_PATH` if browser discovery fails. |

**MCP** · Run `npm -w @openmotion/server run mcp:stdio` for a local MCP client. Connecting the editor to external MCP servers is disabled by default. It requires both `OPENMOTION_API_KEY` and `ENABLE_EXTERNAL_MCP=true`. Only enable it for trusted operators because stdio servers can launch local commands.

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

<div align="center">
  <img src="./assets/readme/openmotion-mark.gif" width="76" height="76" alt="OpenMotion">
  <br>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-20252d?style=flat-square" alt="MIT license"></a>
  <a href="https://github.com/Yuan-ManX/open-motion/stargazers"><img src="https://img.shields.io/github/stars/Yuan-ManX/open-motion?style=flat-square&amp;color=ff893b" alt="GitHub stars"></a>
</div>

**[Star OpenMotion](https://github.com/Yuan-ManX/open-motion)** · [Explore the website](https://yuan-manx.github.io/open-motion/) · [Share a motion idea](https://github.com/Yuan-ManX/open-motion/issues)
