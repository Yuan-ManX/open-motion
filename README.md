<div align="center">
  <img src="./assets/readme/openmotion-mark.gif" width="76" height="76" alt="OpenMotion">
  <h1>OpenMotion</h1>
  <p><strong>Describe it. Direct every frame.</strong></p>
  <p>An open-source, AI-native motion editor. Describe a scene, then take control of every layer and keyframe.</p>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-20252d?style=flat-square" alt="MIT license"></a>
  <a href="https://github.com/Yuan-ManX/open-motion/stargazers"><img src="https://img.shields.io/github/stars/Yuan-ManX/open-motion?style=flat-square&amp;color=ff893b" alt="GitHub stars"></a>
  <p><strong><a href="https://github.com/Yuan-ManX/open-motion">Star OpenMotion</a></strong> · <a href="https://yuan-manx.github.io/open-motion/">Explore the website</a> · <a href="https://github.com/Yuan-ManX/open-motion/issues">Share a motion idea</a> · <a href="./README_CN.md">简体中文</a></p>
</div>

![The OpenMotion editor with an Agent plan, a selected title, a layer stack and a multitrack timeline](./assets/readme/studio.webp)

<p align="center"><a href="https://yuan-manx.github.io/open-motion/#studio">Play the six-second demo</a> · <a href="#motion-lab">Explore Motion Lab</a> · <a href="#quick-start">Run the editor</a></p>

## From a prompt to an editable timeline

> Bring the title in with a 700 ms bounce. Let the subtitle follow a beat later.

The **Motion Agent** breaks the request into layers and animation steps. Follow the plan in chat, then take over on the canvas. Move the title, drag the subtitle track a little later, or soften the bounce in the curve editor while keeping the 700 ms duration.

### Same keyframes, three rhythms

![Pulse animation with adjacent bars starting 0, 50 and 100 milliseconds apart](./assets/readme/pulse.webp)

Every bar in **Pulse** follows the same two-second loop. Only the delay between neighboring layers changes. The bars breathe together on the left, form a broad wave in the middle, and carry a slower crest across the right. This recording comes from an OpenMotion HTML export.

- **Templates** · Try *Kaleidoscope Bloom* from the editor screenshot. Open all six petals together, then stagger their entrances to make the flower unfurl.
- **Motion DNA** · Compare timing, easing and transforms across layers, then transfer a movement to another component.
- **Smart Timeline** · Review duration and easing suggestions. Use the health panel to spot elements competing for attention.

### Light a single layer

![Solstice in the editor with Shader Studio controlling the glow around the eclipse](./assets/readme/shader.webp)

Select the eclipse in **Solstice** and turn up **Neon Glow**. The rim brightens while the rings and lettering stay untouched. The **Shader Studio** layer preview, canvas and HTML export share the same CSS effect.

## Motion Lab

[![Three animated studies showing Chromatic orbit, Glass helix and Solar flare](./assets/readme/motion-lab.webp)](https://yuan-manx.github.io/open-motion/#lab)

<p align="center">Chromatic orbit　·　Glass helix　·　Solar flare</p>

[Explore all nine studies](https://yuan-manx.github.io/open-motion/#lab) and adjust speed and intensity independently. Slow *Glass helix* to 0.5× to follow the individual curves as they cross.

[![ECHO title sequence with separate tracks for the title, rings and grain](./assets/readme/tour.webp)](https://yuan-manx.github.io/open-motion/#studio)

**[Step through ECHO](https://yuan-manx.github.io/open-motion/#studio)** · Pause the six-second sequence, hide the rings and advance one frame at a time. With the background quiet, when does the title first catch your eye?

## Where will your motion go?

| What you’re making | How to deliver it |
| --- | --- |
| A product landing page | Preview standalone HTML or export CSS, React or Framer |
| An animation for an app | Export JSON or Lottie and check playback in the target player |
| A title sequence, demo or loop | Render MP4, WebM or GIF |
| A series with a shared rhythm | Package the treatment as a reusable motion skill |

## Quick start

Explore templates and try preset commands with the built-in Mock agent. No API key is required.

<details>
<summary>Run the editor locally · Node.js 22.12+ and npm</summary>

```bash
git clone https://github.com/Yuan-ManX/open-motion.git
cd open-motion
npm ci
npm run dev
```

Open the [editor](http://localhost:6001/). The dev server listens on port 6000 and provides port 6001 for browsers. To connect a model, copy [`.env.example`](./.env.example) to `.env`, enter your provider settings and restart. Keep your keys private.

Video rendering runs offline with Chrome or Chromium and FFmpeg. Embed remote media first.

</details>

## Roadmap

We’re exploring faster multitrack editing, side-by-side reduced-motion previews and more export compatibility examples.

## Contributing

[Open an issue](https://github.com/Yuan-ManX/open-motion/issues) with steps to reproduce a problem, or [submit a pull request](https://github.com/Yuan-ManX/open-motion/pulls) with a template, editor improvement or translation. A short preview helps reviewers see changes in motion.

[MIT License](./LICENSE)
