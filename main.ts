// FIRST NOTE badge presentation — entry builder.
//
// Takes the real SYMPHONY Detail Passport screenshot (assets/profile-detail.png),
// crops the passport from the top through the Soundcheck stamps and their
// caption line, scales it onto a 1024x1024 navy canvas with a thin gold
// frame, and stamps a two-line pixel caption underneath:
//   FIRST NOTE · DAY 1 EARNED · PASSPORT NO. 921
//   MELODY D4 · E4 · E5 · A5 · C5 · C5 · E4 · D4
//
// Zero dependencies: PNG decode/encode is hand-rolled on top of node:zlib.
// Output is /output/entry.png and is byte-for-byte deterministic.

import { inflateSync, deflateSync, crc32 } from "node:zlib";
import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  readdirSync,
  rmSync,
  chmodSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// ---------------------------------------------------------------- PNG decode

interface Raster {
  width: number;
  height: number;
  // RGBA, row-major, no padding
  data: Uint8Array;
}

function decodePng(buf: Buffer): Raster {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  for (let i = 0; i < 8; i++) {
    if (buf[i] !== sig[i]) throw new Error("not a PNG file");
  }
  let pos = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  const idat: Buffer[] = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString("ascii", pos + 4, pos + 8);
    const body = buf.subarray(pos + 8, pos + 8 + len);
    if (type === "IHDR") {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      bitDepth = body[8];
      colorType = body[9];
      interlace = body[12];
    } else if (type === "IDAT") {
      idat.push(Buffer.from(body));
    } else if (type === "IEND") {
      break;
    }
    pos += 12 + len;
  }
  if (bitDepth !== 8) throw new Error("only 8-bit PNGs are supported");
  if (interlace !== 0) throw new Error("interlaced PNGs are not supported");
  const channels = colorType === 6 ? 4 : colorType === 2 ? 3 : 0;
  if (channels === 0) throw new Error("only RGB/RGBA PNGs are supported");

  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  const out = new Uint8Array(width * height * 4);
  const line = new Uint8Array(stride);
  let prev = new Uint8Array(stride);
  let p = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[p++];
    line.set(raw.subarray(p, p + stride));
    p += stride;
    if (filter === 1) {
      for (let i = channels; i < stride; i++) {
        line[i] = (line[i] + line[i - channels]) & 0xff;
      }
    } else if (filter === 2) {
      for (let i = 0; i < stride; i++) line[i] = (line[i] + prev[i]) & 0xff;
    } else if (filter === 3) {
      for (let i = 0; i < stride; i++) {
        const a = i >= channels ? line[i - channels] : 0;
        line[i] = (line[i] + ((a + prev[i]) >> 1)) & 0xff;
      }
    } else if (filter === 4) {
      for (let i = 0; i < stride; i++) {
        const a = i >= channels ? line[i - channels] : 0;
        const b = prev[i];
        const c = i >= channels ? prev[i - channels] : 0;
        const pa = Math.abs(b - c);
        const pb = Math.abs(a - c);
        const pc = Math.abs(a + b - 2 * c);
        const pr = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
        line[i] = (line[i] + pr) & 0xff;
      }
    } else if (filter !== 0) {
      throw new Error("unknown PNG filter " + filter);
    }
    for (let x = 0; x < width; x++) {
      const s = x * channels;
      const d = (y * width + x) * 4;
      out[d] = line[s];
      out[d + 1] = line[s + 1];
      out[d + 2] = line[s + 2];
      out[d + 3] = channels === 4 ? line[s + 3] : 255;
    }
    prev = Uint8Array.from(line);
  }
  return { width, height, data: out };
}

// ---------------------------------------------------------------- PNG encode

function pngChunk(type: string, body: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(body.length, 0);
  const name = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([name, body])), 0);
  return Buffer.concat([len, name, body, crc]);
}

function encodePng(img: Raster): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(img.width, 0);
  ihdr.writeUInt32BE(img.height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  const stride = img.width * 4;
  const raw = Buffer.alloc((stride + 1) * img.height);
  for (let y = 0; y < img.height; y++) {
    raw[y * (stride + 1)] = 0; // filter: none
    raw.set(
      img.data.subarray(y * stride, (y + 1) * stride),
      y * (stride + 1) + 1,
    );
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", deflateSync(raw, { level: 9 })),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

// ------------------------------------------------------------- pixel drawing

type Rgb = [number, number, number];

function fillRect(
  img: Raster,
  x: number,
  y: number,
  w: number,
  h: number,
  color: Rgb,
): void {
  for (let yy = Math.max(0, y); yy < Math.min(img.height, y + h); yy++) {
    for (let xx = Math.max(0, x); xx < Math.min(img.width, x + w); xx++) {
      const d = (yy * img.width + xx) * 4;
      img.data[d] = color[0];
      img.data[d + 1] = color[1];
      img.data[d + 2] = color[2];
      img.data[d + 3] = 255;
    }
  }
}

function strokeRect(
  img: Raster,
  x: number,
  y: number,
  w: number,
  h: number,
  t: number,
  color: Rgb,
): void {
  fillRect(img, x, y, w, t, color);
  fillRect(img, x, y + h - t, w, t, color);
  fillRect(img, x, y, t, h, color);
  fillRect(img, x + w - t, y, t, h, color);
}

// Area-weighted downscale of a source rectangle into a target rectangle.
// Fixed sampling grid + fixed rounding, so repeated runs agree byte for byte.
function blitScaled(
  dst: Raster,
  src: Raster,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
): void {
  const xRatio = sw / dw;
  const yRatio = sh / dh;
  for (let ty = 0; ty < dh; ty++) {
    const srcY0 = sy + ty * yRatio;
    const srcY1 = sy + (ty + 1) * yRatio;
    const yStart = Math.floor(srcY0);
    const yEnd = Math.ceil(srcY1);
    for (let tx = 0; tx < dw; tx++) {
      const srcX0 = sx + tx * xRatio;
      const srcX1 = sx + (tx + 1) * xRatio;
      const xStart = Math.floor(srcX0);
      const xEnd = Math.ceil(srcX1);
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      let wSum = 0;
      for (let yy = yStart; yy < yEnd; yy++) {
        const wy = Math.min(srcY1, yy + 1) - Math.max(srcY0, yy);
        if (wy <= 0) continue;
        for (let xx = xStart; xx < xEnd; xx++) {
          const wx = Math.min(srcX1, xx + 1) - Math.max(srcX0, xx);
          if (wx <= 0) continue;
          const wgt = wx * wy;
          const s = (yy * src.width + xx) * 4;
          r += src.data[s] * wgt;
          g += src.data[s + 1] * wgt;
          b += src.data[s + 2] * wgt;
          a += src.data[s + 3] * wgt;
          wSum += wgt;
        }
      }
      const d = ((dy + ty) * dst.width + (dx + tx)) * 4;
      dst.data[d] = Math.round(r / wSum);
      dst.data[d + 1] = Math.round(g / wSum);
      dst.data[d + 2] = Math.round(b / wSum);
      dst.data[d + 3] = Math.round(a / wSum);
    }
  }
}

// ----------------------------------------------------------------- 5x7 font

const GLYPHS: Record<string, string[]> = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
  D: ["11100", "10010", "10001", "10001", "10001", "10010", "11100"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  I: ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
  "3": ["11111", "00010", "00100", "00010", "00001", "10010", "01110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10010", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
  ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
  "·": ["00000", "00000", "00000", "01100", "01100", "00000", "00000"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
};

function drawText(
  img: Raster,
  text: string,
  cx: number,
  y: number,
  scale: number,
  color: Rgb,
): void {
  const advance = 6 * scale;
  const totalWidth = text.length * advance - scale;
  let x = Math.round(cx - totalWidth / 2);
  for (const ch of text) {
    const glyph = GLYPHS[ch];
    if (!glyph) throw new Error("no glyph for character: " + ch);
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 5; col++) {
        if (glyph[row][col] === "1") {
          fillRect(img, x + col * scale, y + row * scale, scale, scale, color);
        }
      }
    }
    x += advance;
  }
}

// --------------------------------------------------------------------- main

const CANVAS = 1024;
// Source crop: the whole passport card from its top edge down to just below
// the Soundcheck stamps caption (which ends near y=2010 in the source; the
// VERS box further down starts near y=2063 and is left out).
const CROP = { x: 0, y: 0, w: 1860, h: 2040 };
const IMG_H = 916;
const IMG_W = Math.round((IMG_H * CROP.w) / CROP.h); // 807
const IMG_X = Math.round((CANVAS - IMG_W) / 2);
const IMG_Y = 14;

const NAVY: Rgb = [10, 18, 48];
const GOLD: Rgb = [212, 175, 55];
const GOLD_SOFT: Rgb = [232, 197, 90];
const PALE: Rgb = [169, 180, 216];

function main(): void {
  const here = dirname(fileURLToPath(import.meta.url));
  const src = decodePng(readFileSync(join(here, "assets", "profile-detail.png")));
  if (src.width !== CROP.w || src.height < CROP.h) {
    throw new Error(
      "unexpected screenshot size " + src.width + "x" + src.height,
    );
  }

  const canvas: Raster = {
    width: CANVAS,
    height: CANVAS,
    data: new Uint8Array(CANVAS * CANVAS * 4),
  };
  fillRect(canvas, 0, 0, CANVAS, CANVAS, NAVY);

  // Passport screenshot, framed in gold.
  strokeRect(canvas, IMG_X - 7, IMG_Y - 7, IMG_W + 14, IMG_H + 14, 2, GOLD);
  blitScaled(
    canvas,
    src,
    CROP.x,
    CROP.y,
    CROP.w,
    CROP.h,
    IMG_X,
    IMG_Y,
    IMG_W,
    IMG_H,
  );

  // Caption under the frame.
  drawText(
    canvas,
    "FIRST NOTE · DAY 1 EARNED · PASSPORT NO. 921",
    CANVAS / 2,
    950,
    3,
    GOLD_SOFT,
  );
  drawText(
    canvas,
    "MELODY D4 · E4 · E5 · A5 · C5 · C5 · E4 · D4",
    CANVAS / 2,
    982,
    3,
    PALE,
  );

  // Prepare /output: create if needed, clear its contents (never the
  // directory itself), then write the entry.
  const outDir = "/output";
  mkdirSync(outDir, { recursive: true });
  for (const name of readdirSync(outDir)) {
    const target = join(outDir, name);
    try {
      rmSync(target, { recursive: true, force: true });
    } catch {
      chmodSync(target, 0o777);
      rmSync(target, { recursive: true, force: true });
    }
  }
  writeFileSync(join(outDir, "entry.png"), encodePng(canvas));
  console.log("wrote /output/entry.png (" + IMG_W + "x" + IMG_H + " passport)");
}

main();
