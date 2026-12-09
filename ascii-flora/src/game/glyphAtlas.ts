/**
 * Pre-baked sparse ASCII glyph mask atlas for ultra-fast, razor-sharp
 * full-color ASCII rendering directly into an ImageData Uint32Array on pitch-black (#000000).
 */

export interface BakedGlyph {
  /** Precomputed pixel index offsets relative to cell top-left in target canvas stride */
  offsets: Int32Array;
  /** Anti-aliased coverage alpha (0..255) per stroke pixel */
  alphas: Uint8Array;
  count: number;
}

export class AsciiGlyphAtlas {
  public readonly cellW: number;
  public readonly cellH: number;
  public readonly canvasW: number;
  public readonly canvasH: number;
  private readonly glyphs: Array<BakedGlyph | null> = new Array(128).fill(null);

  constructor(cellW: number, cellH: number, canvasW: number, canvasH: number, fontFamily: string) {
    this.cellW = cellW;
    this.cellH = cellH;
    this.canvasW = canvasW;
    this.canvasH = canvasH;
    this.bakeAll(fontFamily);
  }

  private bakeAll(fontFamily: string): void {
    const off = document.createElement('canvas');
    off.width = this.cellW;
    off.height = this.cellH;
    const ctx = off.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    const fontSize = Math.round(this.cellH * 0.94);
    ctx.font = `600 ${fontSize}px ${fontFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const cx = this.cellW * 0.5;
    const cy = this.cellH * 0.53;

    for (let code = 33; code <= 126; code++) {
      ctx.clearRect(0, 0, this.cellW, this.cellH);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(String.fromCharCode(code), cx, cy);

      const data = ctx.getImageData(0, 0, this.cellW, this.cellH).data;
      const tempOffsets: number[] = [];
      const tempAlphas: number[] = [];

      for (let y = 0; y < this.cellH; y++) {
        const rowStride = y * this.canvasW;
        for (let x = 0; x < this.cellW; x++) {
          const alpha = data[(y * this.cellW + x) * 4 + 3];
          if (alpha > 14) {
            // Boost subtle anti-aliased strokes slightly for vivid legibility on pitch black
            const boosted = alpha > 190 ? 255 : Math.min(255, Math.round(alpha * 1.18));
            tempOffsets.push(rowStride + x);
            tempAlphas.push(boosted);
          }
        }
      }

      this.glyphs[code] = {
        offsets: Int32Array.from(tempOffsets),
        alphas: Uint8Array.from(tempAlphas),
        count: tempOffsets.length,
      };
    }
  }

  /**
   * Blits the entire ASCII frame buffer onto pixels32 (ABGR little-endian on pitch-black #000000).
   */
  public blitGrid(
    pixels32: Uint32Array,
    cols: number,
    rows: number,
    charBuf: Uint8Array,
    rBuf: Uint8Array,
    gBuf: Uint8Array,
    bBuf: Uint8Array
  ): void {
    // Pitch-black opaque background (#000000)
    pixels32.fill(0xff000000);

    const cw = this.cellW;
    const ch = this.cellH;
    const stride = this.canvasW;
    const totalPixels = pixels32.length;

    for (let row = 0; row < rows; row++) {
      const cellRowOffset = row * cols;
      const baseYOffset = row * ch * stride;

      for (let col = 0; col < cols; col++) {
        const idx = cellRowOffset + col;
        const code = charBuf[idx];
        if (code <= 32 || code > 126) continue;

        const glyph = this.glyphs[code];
        if (!glyph || glyph.count === 0) continue;

        const r = rBuf[idx];
        const g = gBuf[idx];
        const b = bBuf[idx];
        if ((r | g | b) === 0) continue;

        const cellBase = baseYOffset + col * cw;
        const offsets = glyph.offsets;
        const alphas = glyph.alphas;
        const count = glyph.count;

        for (let k = 0; k < count; k++) {
          const pIdx = cellBase + offsets[k];
          if (pIdx >= totalPixels) continue;
          const a = alphas[k];
          if (a === 255) {
            pixels32[pIdx] = 0xff000000 | (b << 16) | (g << 8) | r;
          } else {
            const rr = (r * a) >> 8;
            const gg = (g * a) >> 8;
            const bb = (b * a) >> 8;
            pixels32[pIdx] = 0xff000000 | (bb << 16) | (gg << 8) | rr;
          }
        }
      }
    }
  }
}
