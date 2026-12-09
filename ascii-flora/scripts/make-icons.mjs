/**
 * Generates the PWA icon set (192, 512, maskable 512) as real PNG files
 * with zero dependencies — a tiny hand-rolled PNG encoder + pixel-art
 * ASCII flower drawn on a near-black garden background.
 *
 * Run: node scripts/make-icons.mjs
 */
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = resolve(__dirname, '..', 'public', 'icons');

// ---------- PNG encoding ----------

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePNG(size, rgb) {
  // rgb: Uint8Array of size*size*3
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type: truecolor RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = 1 + size * 3;
  const raw = Buffer.alloc(size * stride);
  for (let y = 0; y < size; y++) {
    const rowStart = y * stride;
    raw[rowStart] = 0; // filter: none
    rgb.copy(raw, rowStart + 1, y * size * 3, (y + 1) * size * 3);
  }

  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------- Pixel-art flower ----------

const LOGICAL = 32; // logical grid resolution, nearest-neighbor upscaled
const BG = [8, 14, 10];
const PETAL = [250, 204, 21];
const PETAL_LIGHT = [253, 224, 71];
const CENTER = [122, 62, 22];
const CENTER_DARK = [87, 44, 15];
const STEM = [74, 222, 128];
const STEM_DARK = [52, 160, 96];
const LEAF = [134, 239, 172];

function sampleLogical(lx, ly) {
  // lx, ly in logical grid space [0, LOGICAL)
  const cx = 16;
  const cy = 11.5;
  const dx = lx - cx;
  const dy = ly - cy;
  const dist = Math.hypot(dx, dy);
  const theta = Math.atan2(dy, dx);

  // Flower head: 8-fold symmetric petals
  if (dist < 7.2) {
    if (dist < 2.6) {
      return dist < 1.4 ? CENTER_DARK : CENTER;
    }
    const petalMask = Math.cos(theta * 8);
    if (petalMask > -0.25) {
      return petalMask > 0.55 && dist > 5.2 ? PETAL_LIGHT : PETAL;
    }
    return BG;
  }

  // Stem
  if (Math.abs(lx - 16) <= 0.75 && ly >= 17 && ly <= 30) {
    return Math.abs(lx - 15.6) <= 0.4 ? STEM_DARK : STEM;
  }

  // Leaves
  const leafL = Math.hypot((lx - 12.6) * 1.4, ly - 23.5);
  const leafR = Math.hypot((lx - 19.4) * 1.4, ly - 26.5);
  if (leafL < 2.2 || leafR < 2.2) return LEAF;

  return BG;
}

function renderIcon(size, { maskable = false } = {}) {
  const rgb = Buffer.alloc(size * size * 3);
  const artScale = maskable ? 0.66 : 1.0; // maskable keeps art inside the safe zone
  const offset = (1 - artScale) / 2;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (x / size - offset) / artScale;
      const ny = (y / size - offset) / artScale;
      let r = BG[0];
      let g = BG[1];
      let b = BG[2];

      if (nx >= 0 && nx < 1 && ny >= 0 && ny < 1) {
        const lx = Math.floor(nx * LOGICAL);
        const ly = Math.floor(ny * LOGICAL);
        const [pr, pg, pb] = sampleLogical(lx, ly);
        r = pr;
        g = pg;
        b = pb;
      }

      const idx = (y * size + x) * 3;
      rgb[idx] = r;
      rgb[idx + 1] = g;
      rgb[idx + 2] = b;
    }
  }

  return encodePNG(size, rgb);
}

// ---------- Write files ----------

mkdirSync(OUT_DIR, { recursive: true });

const targets = [
  { file: 'icon-192.png', size: 192, maskable: false },
  { file: 'icon-512.png', size: 512, maskable: false },
  { file: 'icon-maskable-512.png', size: 512, maskable: true },
];

for (const t of targets) {
  const png = renderIcon(t.size, { maskable: t.maskable });
  writeFileSync(resolve(OUT_DIR, t.file), png);
  console.log(`wrote public/icons/${t.file} (${png.length} bytes)`);
}