import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { getBrowserPath } from "../utils/env.js";
import { logger } from "../utils/logger.js";

export interface RecordOptions {
  html: string;
  width: number;
  height: number;
  fps: number;
  durationMs: number;
  framesDir: string;
}

/** Sample the animation clock explicitly so browser load never changes the output rate. */
export async function recordFrames(opts: RecordOptions): Promise<string[]> {
  const exe = await getBrowserPath();
  if (!exe) throw new Error("recorder: no browser executable found");

  const puppeteer = (await import("puppeteer-core")).default;
  mkdirSync(opts.framesDir, { recursive: true });

  const browser = await puppeteer.launch({
    executablePath: exe,
    headless: true,
    args: ["--disable-gpu", "--hide-scrollbars"],
  });

  const frames: string[] = [];
  const count = Math.max(1, Math.round(opts.durationMs * opts.fps / 1000));

  try {
    const page = await browser.newPage();
    await page.setJavaScriptEnabled(false);
    await page.setViewport({
      width: opts.width,
      height: opts.height,
      deviceScaleFactor: 1,
    });
    await page.setOfflineMode(true);
    await page.setContent(opts.html, { waitUntil: "load", timeout: 15000 });

    await page.evaluate(async () => {
      await document.fonts.ready;
      for (const animation of document.getAnimations()) animation.pause();
      for (const media of document.querySelectorAll("video,audio")) (media as HTMLMediaElement).pause();
    });
    for (let i = 0; i < count; i++) {
      await page.evaluate(async (time) => {
        for (const animation of document.getAnimations()) animation.currentTime = time;
        for (const video of document.querySelectorAll("video")) {
          if (!Number.isFinite(video.duration) || video.duration <= 0) continue;
          const delay = parseFloat(getComputedStyle(video).animationDelay) || 0;
          const seconds = Math.max(0, time / 1000 - delay);
          const target = video.loop ? seconds % video.duration : Math.min(seconds, video.duration);
          if (Math.abs(video.currentTime - target) < .0001) continue;
          await new Promise<void>(resolve => {
            const done = () => {
              clearTimeout(timer);
              video.removeEventListener("seeked", done);
              resolve();
            };
            const timer = setTimeout(done, 1000);
            video.addEventListener("seeked", done);
            video.currentTime = target;
          });
        }
      }, i * 1000 / opts.fps);
      const path = join(opts.framesDir, `frame_${String(i).padStart(6, "0")}.png`);
      await page.screenshot({path, type:"png", optimizeForSpeed:true});
      frames.push(path);
    }
    logger.info("recorder captured frames", {count, fps:opts.fps});
  } finally {
    await browser.close().catch(() => {
      /* ignore */
    });
  }

  return frames;
}
