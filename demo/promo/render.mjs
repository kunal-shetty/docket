// Renders demo/promo/index.html frame by frame (deterministic: window.render(t)) and encodes an MP4 with music.
// Usage:
//   node render.mjs                       full video → public/docket-promo.mp4
//   node render.mjs --stills 2,10,18      PNG stills at those seconds → stills/
// Env: PW_PATH = path to a playwright package dir if it isn't resolvable from here.
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PW_PATH || "playwright");

const FPS = 30, TOTAL = 68, WORKERS = 6;
const url = pathToFileURL(path.join(here, "index.html")).href;
const args = process.argv.slice(2);
const stillsArg = args.includes("--stills") ? args[args.indexOf("--stills") + 1] : null;

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || "chrome" });
async function openPage() {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  await page.goto(url, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  return page;
}

if (stillsArg) {
  const out = path.join(here, "stills");
  fs.mkdirSync(out, { recursive: true });
  const page = await openPage();
  for (const s of stillsArg.split(",").map(Number)) {
    await page.evaluate((t) => window.render(t), s);
    await page.screenshot({ path: path.join(out, `t${String(s).padStart(5, "0")}.png`) });
  }
  await browser.close();
  console.log("stills →", out);
  process.exit(0);
}

const framesDir = path.join(here, "frames");
fs.rmSync(framesDir, { recursive: true, force: true });
fs.mkdirSync(framesDir, { recursive: true });
const N = FPS * TOTAL;
let next = 0, done = 0;
const t0 = Date.now();
await Promise.all(
  Array.from({ length: WORKERS }, async () => {
    const page = await openPage();
    while (next < N) {
      const f = next++;
      await page.evaluate((t) => window.render(t), f / FPS);
      await page.screenshot({ path: path.join(framesDir, `f${String(f).padStart(5, "0")}.jpg`), type: "jpeg", quality: 93 });
      if (++done % 150 === 0) console.log(`${done}/${N} frames, ${((Date.now() - t0) / 1000).toFixed(0)}s`);
    }
    await page.close();
  }),
);
await browser.close();

const music = path.join(here, "music.wav");
execFileSync(process.execPath, [path.join(here, "music.mjs"), music], { stdio: "inherit" });
const outFile = path.join(here, "..", "..", "public", "docket-promo.mp4");
execFileSync(
  "ffmpeg",
  ["-y", "-v", "error", "-framerate", String(FPS), "-i", path.join(framesDir, "f%05d.jpg"), "-i", music,
    "-c:v", "libx264", "-preset", "slow", "-crf", "18", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k",
    "-shortest", "-movflags", "+faststart", outFile],
  { stdio: "inherit" },
);
console.log("video →", outFile);
