<div align="center">
  <img src="./assets/readme/openmotion-brand.webp" width="520" alt="OpenMotion">
  <h1>The AI-native motion design platform</h1>
  <p><strong>Direct with language. Design in motion. Ship to the web.</strong></p>
  <p>An open-source studio for creating, editing, and shipping browser-native motion.</p>
  <p>
    <a href="#quick-start">Quick start</a> ·
    <a href="#the-workflow">Workflow</a> ·
    <a href="./README_CN.md">简体中文</a>
  </p>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-20252d?style=flat-square" alt="MIT license"></a>
  <a href="https://github.com/Yuan-ManX/open-motion/stargazers"><img src="https://img.shields.io/github/stars/Yuan-ManX/open-motion?style=flat-square&amp;color=ff893b" alt="GitHub stars"></a>
</div>

<br>

![OpenMotion studio with the Agent conversation, live canvas, layer inspector, and timeline](./assets/readme/studio.webp)

## The workflow

**Describe → Preview → Refine → Ship**

OpenMotion puts the Motion Agent, browser runtime, and timeline in one workspace. The agent works with editable layers, keyframes, and timing. You can watch changes on the live canvas, refine them by hand, or ask the agent for another pass.

| Step | What you can do |
| --- | --- |
| **Describe** | Start with a prompt or a template. Review the agent’s plan for multi-step edits and follow its progress. |
| **Preview** | Play the composition in the browser, scrub the timeline, and inspect individual layers. |
| **Refine** | Adjust keyframes, easing, and timing. Compare variations, transfer motion style, or check for accessibility and timing issues. |
| **Ship** | Export HTML, CSS, React, Framer, Lottie, or JSON. Render video or package motion as a reusable agent skill. |

## Inside the studio

![OpenMotion template gallery with live animation previews](./assets/readme/templates.webp)

- **Browser-native motion engine.** Compose with motion blur, trim paths, repeaters, time remapping, text animation, and shader effects.
- **Motion intelligence.** Motion DNA describes how a component moves through its easing, timing, and transforms. Use it to compare components and transfer the feel of one animation to another.
- **A programmable workspace.** Checkpoints support rollback, full-text search helps you find project content, and the Model Context Protocol (MCP) gives external agents a way to work with the runtime.

## Quick start

Requires **Node.js 22.5+** and npm.

```bash
git clone https://github.com/Yuan-ManX/open-motion.git
cd open-motion
npm install
npm run dev
```

Open [localhost:4000](http://localhost:4000). The API runs on port `7000` by default.

Try **Build a hero scene** in the Agent panel to see a multi-step edit, or open **Assets → Templates** and apply a motion preset to the canvas. The built-in Mock agent runs offline with no API key.

To use an OpenAI-compatible model, set `OPENAI_API_KEY` in the environment before starting the app. Set `OPENAI_BASE_URL` and `MODEL` if your provider requires them. See the [environment configuration](./.env.example) for more settings, including Chrome configuration for video rendering.

## Under the hood

| Area | Source |
| --- | --- |
| React editor, canvas, and timeline | [`web/src`](./web/src) |
| Agent orchestration and motion primitives | [`agent`](./open-motion/src/agent) · [`motion`](./open-motion/src/motion) |
| SQLite persistence and full-text search | [`db`](./open-motion/src/db) |
| Export pipeline and MCP transports | [`export`](./open-motion/src/export) · [`mcp`](./open-motion/src/mcp) |

Run `npm run typecheck` to check both workspaces and `npm run build` to build them.

## Contributing

Share a reproducible bug, a motion preset, or an improvement to the editor or agent. Open an [issue](https://github.com/Yuan-ManX/open-motion/issues) for proposals and bug reports, or submit a pull request with a short description and a preview for visual changes.

OpenMotion is released under the [MIT License](./LICENSE).
