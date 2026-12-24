import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { constants } from "node:fs";
import { access, stat } from "node:fs/promises";
import { delimiter, isAbsolute, join } from "node:path";
import { logger } from "./logger.js";

let _puppeteerOk: boolean | null = null;

/** Lazily check whether a usable puppeteer-core + browser is available. */
export async function hasPuppeteer(): Promise<boolean> {
  if (_puppeteerOk !== null) return _puppeteerOk;
  try {
    const puppeteer = await import("puppeteer-core");
    const exe = await findBrowserExecutable();
    _puppeteerOk = !!(puppeteer && exe);
    if (!_puppeteerOk) logger.warn("Video export disabled: no browser executable found for puppeteer.");
    return _puppeteerOk;
  } catch {
    _puppeteerOk = false;
    logger.warn("Video export disabled: puppeteer-core not installed.");
    return false;
  }
}

async function executable(file: string): Promise<boolean> {
  try {
    await access(file, constants.X_OK);
    return (await stat(file)).isFile();
  } catch {
    return false;
  }
}

export async function hasFfmpeg(): Promise<boolean> {
  return (await getFfmpegPath()) !== null;
}

const run = promisify(execFile);
let ffmpeg: Promise<string | null> | undefined;

async function findFfmpeg(): Promise<string | null> {
  const name = process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg";
  const configured = process.env.FFMPEG_BIN;
  const bundled = await import("ffmpeg-static").then(m => m.default, () => null);
  const dirs = (process.env.PATH ?? "").split(delimiter).filter(isAbsolute);
  const candidates = configured ? [configured] : [bundled, ...dirs.map(dir => join(dir, name))];
  for (const file of new Set(candidates)) {
    if (!file || !await executable(file)) continue;
    try {
      // A package can be installed without its binary or with incompatible libraries.
      const { stdout } = await run(file, ["-version"], { timeout: 3000, windowsHide: true });
      if (stdout.startsWith("ffmpeg version ")) return file;
    } catch {
      continue;
    }
  }
  return null;
}

export function getFfmpegPath(): Promise<string | null> {
  return ffmpeg ??= findFfmpeg();
}

/** Public accessor for the discovered browser executable path (or null). */
export async function getBrowserPath(): Promise<string | null> {
  return findBrowserExecutable();
}

async function findBrowserExecutable(): Promise<string | null> {
  const configured = process.env.CHROME_PATH;
  if (configured) return await executable(configured) ? configured : null;
  const candidates = [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/snap/bin/chromium",
  ];
  for (const file of candidates) {
    if (await executable(file)) return file;
  }
  return null;
}

export async function hasNodeSqlite(): Promise<boolean> {
  try {
    const m = await import("node:sqlite");
    return !!m.DatabaseSync;
  } catch {
    return false;
  }
}
