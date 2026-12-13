<div align="center">
  <img src="./assets/readme/openmotion-mark.gif" width="76" height="76" alt="OpenMotion">
  <h1>OpenMotion</h1>
  <p><strong>Describe it. Direct every frame.</strong></p>
  <p>An open-source, AI-native motion editor. Describe a scene, then fine-tune its layers and keyframes in your browser.</p>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-20252d?style=flat-square" alt="MIT license"></a>
  <a href="https://github.com/Yuan-ManX/open-motion/stargazers"><img src="https://img.shields.io/github/stars/Yuan-ManX/open-motion?style=flat-square&amp;color=ff893b" alt="GitHub stars"></a>
  <p><strong><a href="https://github.com/Yuan-ManX/open-motion">Star OpenMotion</a></strong> · <a href="https://yuan-manx.github.io/open-motion/">Explore the website</a> · <a href="https://github.com/Yuan-ManX/open-motion/issues">Share a motion idea</a> · <a href="./README_CN.md">简体中文</a></p>
</div>

![The OpenMotion editor with an Agent plan, a selected title, a layer stack and a multitrack timeline](./assets/readme/studio.webp)

## Inside the editor

> Bring the title in with a 700 ms bounce. Let the subtitle follow a beat later.

The **Motion Agent** turns a direction like this into editable layers. Follow the plan in chat, then drag the subtitle track to change its entrance. To soften the bounce without changing the duration, adjust the easing curve.

- **Templates** · Open *Kaleidoscope Bloom* and stagger the six petals to make them unfold in sequence.
- **Motion DNA** · Compare timing, easing and transforms across layers, then transfer a movement to another component.
- **Smart Timeline** · Review timing suggestions and use the health panel to spot competing entrances.

### Shader Studio

![Solstice in Shader Studio with Neon Glow applied to the eclipse](./assets/readme/shader.webp)

In *Solstice*, the glow belongs to the eclipse layer. Turn up **Neon Glow** to brighten the rim without changing the orbital rings or lettering. **Layer output** previews the CSS effect used on the canvas and in exported HTML.

### Export and reuse

| Destination | Formats |
| --- | --- |
| Web and apps | HTML, CSS, React, Framer |
| Animation data | JSON, Lottie |
| Video and loops | MP4, WebM, GIF |
| Other projects | Reusable motion skills |

## Interactive demos

Click either preview to try it in your browser.

<table>
  <tr>
    <td width="50%" valign="top"><a href="https://yuan-manx.github.io/open-motion/#studio"><img src="./assets/readme/tour.webp" alt="ECHO"></a></td>
    <td width="50%" valign="top"><a href="https://yuan-manx.github.io/open-motion/#lab"><img src="./assets/readme/lab.webp" alt="Motion Lab"></a></td>
  </tr>
  <tr>
    <td><strong>ECHO</strong> · Scrub a six-second title sequence and toggle each layer.</td>
    <td><strong>Motion Lab</strong> · Explore nine studies and vary their speed and intensity.</td>
  </tr>
</table>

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

Open the [editor](http://localhost:4000/). To connect a model, copy [`.env.example`](./.env.example) to `.env`, enter your provider settings and restart. Keep your keys private.

Video rendering runs offline with Chrome or Chromium and FFmpeg. Embed remote media first.

</details>

## Roadmap

We’re exploring faster multitrack editing, side-by-side reduced-motion previews and more export compatibility examples.

## Contributing

[Open an issue](https://github.com/Yuan-ManX/open-motion/issues) with steps to reproduce a problem, or [submit a pull request](https://github.com/Yuan-ManX/open-motion/pulls) with a template, editor improvement or translation. A short preview helps reviewers see changes in motion.

[MIT License](./LICENSE)
