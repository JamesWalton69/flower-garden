import {
  ALL_SPECIES_STYLE,
  BUCKET_SIZE,
  EYE_HEIGHT,
  FlowerEntity,
  GardenWorld,
  GrassTuft,
  LanternArch,
  LightingPalette,
  TreeEntity,
  WATER_LEVEL,
} from './types';
import {
  bucketKey,
  clamp,
  fbm2D,
  getWindAt,
  lerp,
  smoothstep,
} from './math';
import {
  getBridgeSurfaceHeight,
  getPathFactor,
  getPondFactor,
  getTerrainHeight,
} from './worldGen';
import { AsciiGlyphAtlas } from './glyphAtlas';

const SHADE_RAMP = ' .,:;-~=+*o%#&@';
const FOLIAGE_RAMP = '.,:;*+o%&@#';
const STONE_RAMP = '.,:;-=+oO#';
const WATER_RAMP = ' .,-~=*+';

// Precomputed deterministic star directions on upper celestial hemisphere
interface StarPoint {
  x: number;
  y: number;
  z: number;
  phase: number;
  charCode: number;
  tint: [number, number, number];
}

const STARS: StarPoint[] = (() => {
  const list: StarPoint[] = [];
  const chars = ['.', '.', ',', "'", '+', '*'];
  let s = 918273;
  const rand = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < 240; i++) {
    const az = rand() * Math.PI * 2;
    const el = 0.06 + Math.pow(rand(), 1.35) * 1.42;
    const cosEl = Math.cos(el);
    const warm = rand();
    const tint: [number, number, number] =
      warm < 0.25
        ? [255, 224, 178]
        : warm < 0.6
        ? [214, 232, 255]
        : [236, 244, 255];
    list.push({
      x: Math.cos(az) * cosEl,
      y: Math.sin(el),
      z: Math.sin(az) * cosEl,
      phase: rand() * Math.PI * 2,
      charCode: chars[Math.floor(rand() * chars.length)].charCodeAt(0),
      tint,
    });
  }
  return list;
})();

export class Ascii3DRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private atlas!: AsciiGlyphAtlas;
  private imageData!: ImageData;
  private pixels32!: Uint32Array;

  public cols = 160;
  public rows = 56;
  private cellW = 8;
  private cellH = 14;
  private canvasW = 1280;
  private canvasH = 784;

  // Adaptive quality: 1.0 = full crispness, lower = chunkier cells & fewer
  // glyph cells per frame (dramatically cheaper fill on weak mobile GPUs).
  private qualityScale = 1;
  private baseCellW = 8;
  private baseCellH = 14;
  private lastViewportW = 1280;
  private lastViewportH = 784;

  // Frame buffers (zero-GC pre-allocated typed arrays)
  private depthBuf!: Float32Array;
  private charBuf!: Uint8Array;
  private rBuf!: Uint8Array;
  private gBuf!: Uint8Array;
  private bBuf!: Uint8Array;

  // Camera basis cached per frame
  private camX = 0;
  private camY = 0;
  private camZ = 0;
  private fwdX = 0;
  private fwdY = 0;
  private fwdZ = -1;
  private rightX = 1;
  private rightY = 0;
  private rightZ = 0;
  private upX = 0;
  private upY = 1;
  private upZ = 0;
  private focalX = 1;
  private focalY = 1;
  private halfCols = 80;
  private halfRows = 28;
  private aspectCell = 0.56;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) {
      throw new Error('Could not initialize 2D rendering context');
    }
    this.ctx = ctx;
    this.resize(window.innerWidth, window.innerHeight);
  }

  public resize(viewportW: number, viewportH: number): void {
    const w = Math.max(320, Math.floor(viewportW));
    const h = Math.max(240, Math.floor(viewportH));

    this.lastViewportW = w;
    this.lastViewportH = h;

    // Choose dense crisp monospace cell dimensions scaled gracefully to screen size
    const isNarrow = w < 640;
    this.baseCellW = isNarrow ? 7 : w >= 1200 ? 8 : 7;
    this.baseCellH = isNarrow ? 13 : w >= 1200 ? 14 : 13;

    this.applyGridSize(w, h);
  }

  /**
   * Adaptive quality controller hook. scale in [0.55, 1]:
   * larger cells => fewer glyph cells => far less per-frame fill work.
   * Safe to call every frame; no-ops when the quantized scale is unchanged.
   */
  public setQualityScale(scale: number): void {
    const clamped = clamp(scale, 0.55, 1);
    // Quantize to 5% steps so we never thrash the glyph atlas
    const quantized = Math.round(clamped * 20) / 20;
    if (Math.abs(quantized - this.qualityScale) < 0.001) return;
    this.qualityScale = quantized;
    this.applyGridSize(this.lastViewportW, this.lastViewportH);
  }

  public getQualityScale(): number {
    return this.qualityScale;
  }

  private applyGridSize(w: number, h: number): void {
    // Quality < 1 inflates the glyph cell so the same viewport fits fewer,
    // chunkier — and much cheaper to draw — characters.
    this.cellW = Math.max(5, Math.round(this.baseCellW / this.qualityScale));
    this.cellH = Math.max(9, Math.round(this.baseCellH / this.qualityScale));

    this.cols = clamp(Math.floor(w / this.cellW), 46, 210);
    this.rows = clamp(Math.floor(h / this.cellH), 28, 78);

    this.canvasW = this.cols * this.cellW;
    this.canvasH = this.rows * this.cellH;

    this.canvas.width = this.canvasW;
    this.canvas.height = this.canvasH;

    this.imageData = this.ctx.createImageData(this.canvasW, this.canvasH);
    this.pixels32 = new Uint32Array(this.imageData.data.buffer);

    const total = this.cols * this.rows;
    this.depthBuf = new Float32Array(total);
    this.charBuf = new Uint8Array(total);
    this.rBuf = new Uint8Array(total);
    this.gBuf = new Uint8Array(total);
    this.bBuf = new Uint8Array(total);

    this.halfCols = this.cols * 0.5;
    this.halfRows = this.rows * 0.5;
    this.aspectCell = this.cellW / this.cellH;

    this.atlas = new AsciiGlyphAtlas(
      this.cellW,
      this.cellH,
      this.canvasW,
      this.canvasH,
      '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace'
    );
  }

  public rebuildFontAtlas(): void {
    this.atlas = new AsciiGlyphAtlas(
      this.cellW,
      this.cellH,
      this.canvasW,
      this.canvasH,
      '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace'
    );
  }

  private setCamera(world: GardenWorld): void {
    const p = world.player;
    this.camX = p.x;
    this.camY = p.y + EYE_HEIGHT + p.bobAmount;
    this.camZ = p.z;

    const sinY = Math.sin(p.yaw);
    const cosY = Math.cos(p.yaw);
    const sinP = Math.sin(p.pitch);
    const cosP = Math.cos(p.pitch);

    this.fwdX = sinY * cosP;
    this.fwdY = sinP;
    this.fwdZ = -cosY * cosP;

    this.rightX = cosY;
    this.rightY = 0;
    this.rightZ = sinY;

    // up = right x forward
    this.upX = this.rightY * this.fwdZ - this.rightZ * this.fwdY;
    this.upY = this.rightZ * this.fwdX - this.rightX * this.fwdZ;
    this.upZ = this.rightX * this.fwdY - this.rightY * this.fwdX;

    // 68-degree vertical FOV corrected for character cell aspect ratio
    const tanHalfV = 0.675;
    this.focalY = this.halfRows / tanHalfV;
    this.focalX = this.focalY / this.aspectCell;
  }

  private plotCell(
    cx: number,
    cy: number,
    depth: number,
    charCode: number,
    r: number,
    g: number,
    b: number
  ): void {
    if (cx < 0 || cx >= this.cols || cy < 0 || cy >= this.rows) return;
    const idx = cy * this.cols + cx;
    if (depth < this.depthBuf[idx]) {
      this.depthBuf[idx] = depth;
      this.charBuf[idx] = charCode;
      this.rBuf[idx] = r < 0 ? 0 : r > 255 ? 255 : r | 0;
      this.gBuf[idx] = g < 0 ? 0 : g > 255 ? 255 : g | 0;
      this.bBuf[idx] = b < 0 ? 0 : b > 255 ? 255 : b | 0;
    }
  }

  private addGlowCell(
    cx: number,
    cy: number,
    depth: number,
    charCode: number,
    r: number,
    g: number,
    b: number
  ): void {
    if (cx < 0 || cx >= this.cols || cy < 0 || cy >= this.rows) return;
    const idx = cy * this.cols + cx;
    if (depth <= this.depthBuf[idx] + 0.4) {
      if (this.charBuf[idx] <= 32) {
        this.charBuf[idx] = charCode;
        this.rBuf[idx] = clamp(r, 0, 255) | 0;
        this.gBuf[idx] = clamp(g, 0, 255) | 0;
        this.bBuf[idx] = clamp(b, 0, 255) | 0;
      } else {
        this.rBuf[idx] = Math.min(255, this.rBuf[idx] + (r >> 1));
        this.gBuf[idx] = Math.min(255, this.gBuf[idx] + (g >> 1));
        this.bBuf[idx] = Math.min(255, this.bBuf[idx] + (b >> 1));
      }
    }
  }

  /**
   * Projects a 3D world point into screen cell space + camera-forward depth.
   * Returns null if behind near plane.
   */
  private project(wx: number, wy: number, wz: number): [number, number, number] | null {
    const dx = wx - this.camX;
    const dy = wy - this.camY;
    const dz = wz - this.camZ;

    const z = dx * this.fwdX + dy * this.fwdY + dz * this.fwdZ;
    if (z <= 0.16) return null;

    const x = dx * this.rightX + dy * this.rightY + dz * this.rightZ;
    const y = dx * this.upX + dy * this.upY + dz * this.upZ;

    const sx = this.halfCols + (x * this.focalX) / z;
    const sy = this.halfRows - (y * this.focalY) / z;
    return [sx, sy, z];
  }

  private drawLine3D(
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    r: number,
    g: number,
    b: number,
    overrideChar?: number
  ): void {
    const pa = this.project(ax, ay, az);
    const pb = this.project(bx, by, bz);
    if (!pa || !pb) return;

    const x0 = pa[0];
    const y0 = pa[1];
    const z0 = pa[2];
    const x1 = pb[0];
    const y1 = pb[1];
    const z1 = pb[2];

    if (
      (x0 < -4 && x1 < -4) ||
      (x0 > this.cols + 4 && x1 > this.cols + 4) ||
      (y0 < -4 && y1 < -4) ||
      (y0 > this.rows + 4 && y1 > this.rows + 4)
    ) {
      return;
    }

    const dx = x1 - x0;
    const dy = y1 - y0;
    const steps = Math.min(64, Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)))));

    let charCode = overrideChar ?? 124; // '|'
    if (overrideChar === undefined) {
      const adx = Math.abs(dx);
      const ady = Math.abs(dy);
      if (ady < adx * 0.42) charCode = 45; // '-'
      else if (adx < ady * 0.35) charCode = 124; // '|'
      else charCode = dx * dy > 0 ? 92 : 47; // '\' or '/'
    }

    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const cx = Math.round(x0 + dx * t);
      const cy = Math.round(y0 + dy * t);
      const cz = z0 + (z1 - z0) * t;
      this.plotCell(cx, cy, cz, charCode, r, g, b);
    }
  }

  private drawShadedBlob3D(
    wx: number,
    wy: number,
    wz: number,
    worldRadius: number,
    baseR: number,
    baseG: number,
    baseB: number,
    light: LightingPalette,
    ramp: string,
    glow = 0,
    seed = 0
  ): void {
    const proj = this.project(wx, wy, wz);
    if (!proj) return;
    const [sx, sy, z] = proj;
    if (z > 64) return;

    const radX = (worldRadius * this.focalX) / z;
    const radY = (worldRadius * this.focalY) / z;
    if (radX < 0.35 && radY < 0.35) {
      const fog = Math.exp(-z * 0.022);
      const c = ramp.charCodeAt(Math.min(ramp.length - 1, Math.max(1, Math.floor(fog * ramp.length))));
      this.plotCell(Math.round(sx), Math.round(sy), z, c, baseR * fog, baseG * fog, baseB * fog);
      return;
    }

    const minX = Math.max(0, Math.floor(sx - radX));
    const maxX = Math.min(this.cols - 1, Math.ceil(sx + radX));
    const minY = Math.max(0, Math.floor(sy - radY));
    const maxY = Math.min(this.rows - 1, Math.ceil(sy + radY));
    if (minX > maxX || minY > maxY) return;

    const invRx = 1 / Math.max(0.5, radX);
    const invRy = 1 / Math.max(0.5, radY);
    const fog = Math.exp(-z * 0.019);

    // Compute approximate light direction in screen-relative basis for crisp 3D volumetric shading
    const keyDir = light.dayFactor > 0.25 ? light.sunDir : light.moonDir;
    const lx = keyDir[0] * this.rightX + keyDir[2] * this.rightZ;
    const ly = keyDir[1];
    const lz = -(keyDir[0] * this.fwdX + keyDir[1] * this.fwdY + keyDir[2] * this.fwdZ);

    const ambR = light.ambientRgb[0] / 255;
    const ambG = light.ambientRgb[1] / 255;
    const ambB = light.ambientRgb[2] / 255;
    const sunR = light.sunRgb[0] / 255;
    const sunG = light.sunRgb[1] / 255;
    const sunB = light.sunRgb[2] / 255;
    const nightGlow = glow * (0.25 + light.nightFactor * 1.15 + light.twilightFactor * 0.4);

    for (let cy = minY; cy <= maxY; cy++) {
      const ny = (sy - cy) * invRy;
      const ny2 = ny * ny;
      for (let cx = minX; cx <= maxX; cx++) {
        const nx = (cx - sx) * invRx;
        const r2 = nx * nx + ny2;
        if (r2 > 1.0) continue;

        // Organic jagged leaf edge dithering
        const hash = ((cx * 73 + cy * 137 + seed) & 31) / 31;
        if (r2 > 0.72 + hash * 0.28) continue;

        const nz = Math.sqrt(Math.max(0, 1 - r2));
        const ndl = Math.max(0, nx * lx + ny * ly + nz * lz);
        const rim = Math.pow(1 - nz, 2) * 0.28;
        const shade = clamp(0.24 + ndl * 0.88 + rim + nightGlow * 0.45, 0.14, 1.35);

        const cellZ = z - nz * worldRadius * 0.75;
        const rampIdx = clamp(
          Math.floor((shade * 0.78 + hash * 0.16) * (ramp.length - 1)),
          1,
          ramp.length - 1
        );

        const litR = baseR * (ambR * 0.65 + sunR * ndl * 0.95 + nightGlow) * fog;
        const litG = baseG * (ambG * 0.65 + sunG * ndl * 0.95 + nightGlow) * fog;
        const litB = baseB * (ambB * 0.65 + sunB * ndl * 0.95 + nightGlow) * fog;

        this.plotCell(cx, cy, cellZ, ramp.charCodeAt(rampIdx), litR, litG, litB);
      }
    }
  }

  public render(world: GardenWorld, isPlaying: boolean): void {
    this.setCamera(world);
    this.depthBuf.fill(999);
    this.charBuf.fill(32);

    const light = world.lighting;

    // 1. 3D Sky Dome: Sun/Moon, Twinkling Starfield, Drifting Clouds & Horizon Mountain Silhouette
    this.renderSkyAndHorizon(world, light);

    // 2. True 3D Heightfield Terrain, Winding Limestone Pathways & Shimmering Lotus Pond
    this.renderTerrainAndWater(world, light);

    // 3. Curved Cedar Pond Footbridge, Crossroads Signpost & Stone Lantern Archways
    this.renderBridge(world, light);
    this.renderCrossroadsSignpost(world, light);
    for (let i = 0; i < world.arches.length; i++) {
      this.renderLanternArch(world.arches[i], world.time, light);
    }

    // 4. Composite 3D Trees (Trunks, Limbs, Shaded Foliage Clusters & Swaying Willow Curtains)
    this.renderTrees(world, light);

    // 5. Dense Swaying 3D Grass & Towering 3D Flowers (Spatially Bucket-Culled!)
    this.renderGrassAndFlowers(world, light);

    // 6. Diegetic 3D Ground Planting Ring when playing
    if (isPlaying && world.aimTarget.valid) {
      this.renderPlantingRing(world);
    }

    // 7. Ambient 3D Koi Fish, Butterflies, Glowing Fireflies & Drifting Pollen / Cherry Petals
    this.renderPondKoi(world, light);
    this.renderWildlifeAndPollen(world, light);

    // 8. Blit ASCII frame buffer to Canvas ImageData in a single fast pass
    this.atlas.blitGrid(
      this.pixels32,
      this.cols,
      this.rows,
      this.charBuf,
      this.rBuf,
      this.gBuf,
      this.bBuf
    );
    this.ctx.putImageData(this.imageData, 0, 0);
  }

  private renderSkyAndHorizon(world: GardenWorld, light: LightingPalette): void {
    const { cols, rows, halfCols, halfRows, focalX, focalY } = this;
    const time = world.time;

    // Precompute sun & moon screen projections
    const sunD = light.sunDir;
    const moonD = light.moonDir;

    for (let cx = 0; cx < cols; cx++) {
      const rxOff = (cx - halfCols) / focalX;

      // Compute ray yaw for horizon mountain silhouette
      const colDirX = this.fwdX + rxOff * this.rightX;
      const colDirZ = this.fwdZ + rxOff * this.rightZ;
      const az = Math.atan2(colDirX, -colDirZ);

      // Layered distant rolling valley mountains along the horizon
      const ridgeElev =
        0.045 +
        Math.sin(az * 3.0 + 0.6) * 0.038 +
        Math.sin(az * 7.0 - 1.2) * 0.022 +
        Math.cos(az * 13.0 + 2.1) * 0.011;

      for (let cy = 0; cy < rows; cy++) {
        const ryOff = (halfRows - cy) / focalY;
        const dx = this.fwdX + rxOff * this.rightX + ryOff * this.upX;
        const dy = this.fwdY + rxOff * this.rightY + ryOff * this.upY;
        const dz = this.fwdZ + rxOff * this.rightZ + ryOff * this.upZ;
        const invLen = 1 / (Math.hypot(dx, dy, dz) || 1);
        const ndx = dx * invLen;
        const ndy = dy * invLen;
        const ndz = dz * invLen;

        if (ndy < -0.02) continue;

        // Distant mountain silhouette band just above horizon
        if (ndy < ridgeElev && ndy >= -0.02) {
          const ridgeFrac = (ridgeElev - ndy) / Math.max(0.02, ridgeElev + 0.02);
          const idx = cy * cols + cx;
          const isCrest = ridgeElev - ndy < 0.012;
          const mChar = isCrest
            ? ((cx + cy) % 3 === 0 ? 94 : (cx % 2 === 0 ? 47 : 92)) // ^ / \
            : ridgeFrac < 0.45
            ? 58 // :
            : 46; // .
          const depthTint = 0.28 + ridgeFrac * 0.35;
          this.charBuf[idx] = mChar;
          this.rBuf[idx] = clamp(light.horizonRgb[0] * depthTint * 0.72, 8, 220) | 0;
          this.gBuf[idx] = clamp(light.horizonRgb[1] * depthTint * 0.85, 14, 220) | 0;
          this.bBuf[idx] = clamp(light.horizonRgb[2] * depthTint * 0.92, 16, 230) | 0;
          continue;
        }

        // Delicate horizon atmospheric mist band (keeps upper sky pitch black!)
        if (ndy >= ridgeElev && ndy < 0.24) {
          const band = 1 - smoothstep(ridgeElev, 0.24, ndy);
          // Subtle drifting clouds in the lower-mid sky
          const cloudU = az * 2.4 + time * 0.016;
          const cloudV = ndy * 8.5;
          const cloudNoise = fbm2D(cloudU, cloudV);
          if (cloudNoise > 0.56) {
            const cStrength = smoothstep(0.56, 0.78, cloudNoise) * (0.45 + band * 0.55);
            const cloudChars = ['.', ':', '-', '~', '='];
            const ci = clamp(Math.floor(cStrength * cloudChars.length), 0, cloudChars.length - 1);
            const idx = cy * cols + cx;
            const cDim = 0.42 + light.dayFactor * 0.35 + light.twilightFactor * 0.45;
            this.charBuf[idx] = cloudChars[ci].charCodeAt(0);
            this.rBuf[idx] = clamp(light.horizonRgb[0] * cDim * 1.15, 0, 235) | 0;
            this.gBuf[idx] = clamp(light.horizonRgb[1] * cDim * 1.05, 0, 235) | 0;
            this.bBuf[idx] = clamp(light.horizonRgb[2] * cDim * 1.1, 0, 240) | 0;
          }
        } else if (ndy >= 0.24 && ndy < 0.72) {
          // Sparse high wispy cirrus clouds
          const cloudU = az * 1.9 + time * 0.012 + 4.3;
          const cloudV = ndy * 5.2;
          const cn = fbm2D(cloudU, cloudV);
          if (cn > 0.64) {
            const cStrength = smoothstep(0.64, 0.84, cn);
            const idx = cy * cols + cx;
            const cChar = cStrength > 0.62 ? 126 : cStrength > 0.3 ? 45 : 46; // ~ - .
            const cScale = (0.3 + light.dayFactor * 0.35 + light.twilightFactor * 0.42) * cStrength;
            this.charBuf[idx] = cChar;
            this.rBuf[idx] = clamp(light.horizonRgb[0] * cScale * 1.25, 0, 225) | 0;
            this.gBuf[idx] = clamp(light.horizonRgb[1] * cScale * 1.12, 0, 225) | 0;
            this.bBuf[idx] = clamp(light.horizonRgb[2] * cScale * 1.18, 0, 230) | 0;
          }
        }
      }
    }

    // Project 3D Twinkling Stars during twilight & night
    if (light.starAlpha > 0.05) {
      for (let i = 0; i < STARS.length; i++) {
        const st = STARS[i];
        const z = st.x * this.fwdX + st.y * this.fwdY + st.z * this.fwdZ;
        if (z <= 0.1) continue;
        const x = st.x * this.rightX + st.y * this.rightY + st.z * this.rightZ;
        const y = st.x * this.upX + st.y * this.upY + st.z * this.upZ;
        const sx = Math.round(halfCols + (x * focalX) / z);
        const sy = Math.round(halfRows - (y * focalY) / z);
        if (sx < 0 || sx >= cols || sy < 0 || sy >= rows) continue;
        const twinkle = 0.62 + 0.38 * Math.sin(time * 2.6 + st.phase);
        const alpha = Math.min(1, light.starAlpha * twinkle * 1.2);
        const idx = sy * cols + sx;
        if (this.charBuf[idx] <= 32 || this.charBuf[idx] === 46) {
          this.charBuf[idx] = st.charCode;
          this.rBuf[idx] = Math.min(255, (st.tint[0] * alpha) | 0);
          this.gBuf[idx] = Math.min(255, (st.tint[1] * alpha) | 0);
          this.bBuf[idx] = Math.min(255, (st.tint[2] * alpha) | 0);
        }
      }
    }

    // Project 3D Sun disk & warm rays
    if (sunD[1] > -0.1) {
      const sz = sunD[0] * this.fwdX + sunD[1] * this.fwdY + sunD[2] * this.fwdZ;
      if (sz > 0.15) {
        const sx = halfCols + ((sunD[0] * this.rightX + sunD[2] * this.rightZ) * focalX) / sz;
        const sy = halfRows - ((sunD[0] * this.upX + sunD[1] * this.upY + sunD[2] * this.upZ) * focalY) / sz;
        const radX = 4.6;
        const radY = 2.6;
        for (let oy = -4; oy <= 4; oy++) {
          for (let ox = -7; ox <= 7; ox++) {
            const cx = Math.round(sx + ox);
            const cy = Math.round(sy + oy);
            if (cx < 0 || cx >= cols || cy < 0 || cy >= rows) continue;
            const d = Math.hypot(ox / radX, oy / radY);
            if (d > 1.75) continue;
            const idx = cy * cols + cx;
            if (d < 0.58) {
              this.charBuf[idx] = 64; // '@'
              this.rBuf[idx] = 255;
              this.gBuf[idx] = Math.min(255, Math.round(light.sunRgb[1] * 1.05));
              this.bBuf[idx] = Math.min(255, Math.round(light.sunRgb[2] * 0.92));
            } else if (d < 0.95) {
              this.charBuf[idx] = 35; // '#'
              this.rBuf[idx] = 255;
              this.gBuf[idx] = Math.round(light.sunRgb[1] * 0.92);
              this.bBuf[idx] = Math.round(light.sunRgb[2] * 0.68);
            } else if (d < 1.35) {
              this.charBuf[idx] = (ox + oy) % 2 === 0 ? 42 : 43; // * +
              this.rBuf[idx] = Math.round(light.sunRgb[0] * 0.65);
              this.gBuf[idx] = Math.round(light.sunRgb[1] * 0.55);
              this.bBuf[idx] = Math.round(light.sunRgb[2] * 0.35);
            } else if (((ox + oy) & 1) === 0) {
              this.charBuf[idx] = 46; // .
              this.rBuf[idx] = Math.round(light.sunRgb[0] * 0.35);
              this.gBuf[idx] = Math.round(light.sunRgb[1] * 0.28);
              this.bBuf[idx] = Math.round(light.sunRgb[2] * 0.2);
            }
          }
        }
      }
    }

    // Project 3D Crescent Moon when above horizon
    if (moonD[1] > -0.05) {
      const mz = moonD[0] * this.fwdX + moonD[1] * this.fwdY + moonD[2] * this.fwdZ;
      if (mz > 0.15) {
        const mx = halfCols + ((moonD[0] * this.rightX + moonD[2] * this.rightZ) * focalX) / mz;
        const my = halfRows - ((moonD[0] * this.upX + moonD[1] * this.upY + moonD[2] * this.upZ) * focalY) / mz;
        const mVis = smoothstep(-0.05, 0.2, moonD[1]) * (0.4 + light.nightFactor * 0.6);
        for (let oy = -3; oy <= 3; oy++) {
          for (let ox = -5; ox <= 5; ox++) {
            const cx = Math.round(mx + ox);
            const cy = Math.round(my + oy);
            if (cx < 0 || cx >= cols || cy < 0 || cy >= rows) continue;
            const d1 = Math.hypot(ox / 3.2, oy / 1.9);
            const d2 = Math.hypot((ox - 1.45) / 2.7, (oy + 0.15) / 1.65);
            const idx = cy * cols + cx;
            if (d1 < 0.92 && d2 > 0.72) {
              this.charBuf[idx] = d1 < 0.62 ? 64 : 40; // '@' / '('
              this.rBuf[idx] = (224 * mVis) | 0;
              this.gBuf[idx] = (238 * mVis) | 0;
              this.bBuf[idx] = (255 * mVis) | 0;
            } else if (d1 < 1.35 && ((ox + oy) & 1) === 0 && this.charBuf[idx] <= 32) {
              this.charBuf[idx] = 46; // .
              this.rBuf[idx] = (110 * mVis) | 0;
              this.gBuf[idx] = (142 * mVis) | 0;
              this.bBuf[idx] = (205 * mVis) | 0;
            }
          }
        }
      }
    }
  }

  /**
   * Bottom-up 3D heightfield column raymarching (Voxel Space perspective projection).
   * Gives genuine undulating 3D hills, sunken shimmering ponds, and cobbled garden paths with exact Z-depth!
   */
  private renderTerrainAndWater(world: GardenWorld, light: LightingPalette): void {
    const { cols, rows, halfCols, halfRows, focalX, focalY } = this;
    const time = world.time;

    const keyDir = light.dayFactor > 0.22 ? light.sunDir : light.moonDir;
    const ambR = light.ambientRgb[0] / 255;
    const ambG = light.ambientRgb[1] / 255;
    const ambB = light.ambientRgb[2] / 255;
    const sunR = light.sunRgb[0] / 255;
    const sunG = light.sunRgb[1] / 255;
    const sunB = light.sunRgb[2] / 255;

    for (let cx = 0; cx < cols; cx++) {
      const rxOff = (cx - halfCols) / focalX;
      // Column horizontal ground ray direction in XZ plane
      const rayX = this.fwdX + rxOff * this.rightX;
      const rayZ = this.fwdZ + rxOff * this.rightZ;
      const horizLen = Math.hypot(rayX, rayZ) || 1;
      const dirX = rayX / horizLen;
      const dirZ = rayZ / horizLen;

      // Cosine correction so radial distance maps cleanly to camera-forward Z
      const cosAngle = dirX * this.fwdX + dirZ * this.fwdZ;
      if (cosAngle <= 0.1) continue;

      let highestRow = rows; // Bottom-up occlusion horizon per column
      let dist = 0.42;
      let step = 0.095;

      while (dist < 56 && highestRow > 0) {
        const wx = this.camX + dirX * dist;
        const wz = this.camZ + dirZ * dist;
        const groundH = getTerrainHeight(wx, wz);
        const isWater = groundH < WATER_LEVEL;
        const surfH = isWater ? WATER_LEVEL : groundH;

        const dzCam = dist * cosAngle;
        const dyWorld = surfH - this.camY;

        // Exact perspective projection accounting for camera pitch
        const viewZ = dzCam + dyWorld * this.fwdY;
        if (viewZ > 0.25) {
          const viewY =
            (wx - this.camX) * this.upX + dyWorld * this.upY + (wz - this.camZ) * this.upZ;
          const projRow = Math.floor(halfRows - (viewY * focalY) / viewZ);

          if (projRow < highestRow) {
            const topRow = Math.max(0, projRow);
            const fog = Math.exp(-viewZ * 0.029);

            // Compute terrain/water surface color & organic ASCII glyph once per visible span
            let r = 0;
            let g = 0;
            let b = 0;
            let charCode = 46;

            if (isWater) {
              // Shimmering animated water surface with ripples, lily pads & koi glints
              const wave1 = Math.sin(wx * 2.4 + wz * 1.1 + time * 2.9);
              const wave2 = Math.cos(wx * 1.5 - wz * 2.7 - time * 2.2);
              const ripple = (wave1 + wave2) * 0.5;
              const depthWater = clamp((WATER_LEVEL - groundH) * 1.2, 0.1, 1);

              // Specular glint from sun/moon
              const spec = Math.pow(
                clamp(0.42 + ripple * 0.52 + (keyDir[0] * dirX + keyDir[2] * dirZ) * 0.35, 0, 1),
                4
              );

              // Subtle golden koi shimmer beneath clear pond water
              const koiWave = Math.sin(wx * 0.8 + time * 1.3) * Math.cos(wz * 0.9 - time * 1.1);
              const isKoi = koiWave > 0.94 && depthWater > 0.35;

              const wIdx = clamp(
                Math.floor((0.32 + ripple * 0.32 + spec * 0.65) * (WATER_RAMP.length - 1)),
                1,
                WATER_RAMP.length - 1
              );
              charCode = isKoi ? 126 : WATER_RAMP.charCodeAt(wIdx);

              if (isKoi) {
                r = 255 * fog;
                g = 166 * fog;
                b = 58 * fog;
              } else {
                const shimmer = 0.58 + ripple * 0.25 + spec * 1.2;
                r = (light.waterTint[0] * shimmer + light.sunRgb[0] * spec * 0.72) * fog;
                g = (light.waterTint[1] * shimmer + light.sunRgb[1] * spec * 0.72) * fog;
                b = (light.waterTint[2] * (shimmer + 0.12) + light.sunRgb[2] * spec * 0.72) * fog;
              }
            } else {
              // Land surface: limestone pathway vs lush mossy meadow soil
              const pathF = getPathFactor(wx, wz);
              const pondRim = getPondFactor(wx, wz);

              // Cheap directional slope normal
              const hx = getTerrainHeight(wx + 0.55, wz) - groundH;
              const hz = getTerrainHeight(wx, wz + 0.55) - groundH;
              const nx = -hx;
              const ny = 0.55;
              const nz = -hz;
              const nLen = Math.hypot(nx, ny, nz) || 1;
              const ndl = clamp(
                (nx * keyDir[0] + ny * keyDir[1] + nz * keyDir[2]) / nLen,
                0.08,
                1
              );

              const micro = fbm2D(wx * 1.45, wz * 1.45);
              const tileHash = Math.abs(Math.floor(wx * 3.1) * 17 + Math.floor(wz * 3.1) * 31) % 11;

              let baseR: number;
              let baseG: number;
              let baseB: number;

              if (pathF > 0.48) {
                // Warm cobbled limestone pathway — gently toned so foreground flowers pop cleanly
                const paver = (tileHash % 5) * 8 - 16;
                baseR = 148 + paver;
                baseG = 136 + paver * 0.9;
                baseB = 110 + paver * 0.75;
                const sIdx = clamp(
                  Math.floor((0.18 + ndl * 0.44 + micro * 0.3) * (STONE_RAMP.length - 1)),
                  0,
                  STONE_RAMP.length - 1
                );
                charCode = STONE_RAMP.charCodeAt(sIdx);
              } else if (pathF > 0.34) {
                // Carved stone kerbstone border clearly framing the winding path
                baseR = 178;
                baseG = 170;
                baseB = 146;
                charCode = tileHash % 2 === 0 ? 111 : 58; // 'o' or ':'
              } else if (pondRim > 0.12) {
                // Damp mossy riverstones along pond shore
                baseR = 68 + micro * 38;
                baseG = 132 + micro * 48;
                baseB = 82 + micro * 28;
                charCode = micro > 0.58 ? 59 : micro > 0.38 ? 44 : 46; // ; , .
              } else {
                // Rich organic botanical meadow floor (emerald, clover, moss)
                const lush = fbm2D(wx * 0.22 + 9.1, wz * 0.22 - 4.4);
                baseR = 28 + lush * 48 + micro * 16;
                baseG = 98 + lush * 68 + micro * 28;
                baseB = 34 + lush * 24 + micro * 12;
                const gChars = [46, 44, 59, 39, 34, 118, 119, 58]; // . , ; ' " v w :
                const gi = clamp(
                  Math.floor((micro * 0.75 + ndl * 0.25) * gChars.length),
                  0,
                  gChars.length - 1
                );
                charCode = gChars[gi];
              }

              const litR = baseR * (ambR * 0.62 + sunR * ndl * 0.88);
              const litG = baseG * (ambG * 0.62 + sunG * ndl * 0.88);
              const litB = baseB * (ambB * 0.62 + sunB * ndl * 0.88);
              r = litR * fog;
              g = litG * fog;
              b = litB * fog;
            }

            const cr = clamp(r, 0, 255) | 0;
            const cg = clamp(g, 0, 255) | 0;
            const cb = clamp(b, 0, 255) | 0;

            const spanHeight = highestRow - topRow;
            for (let row = topRow; row < highestRow; row++) {
              const idx = row * cols + cx;
              if (viewZ < this.depthBuf[idx]) {
                this.depthBuf[idx] = viewZ;
                if (spanHeight > 1 && !isWater) {
                  // Subtle per-cell micro-dither breaks up foreground vertical span uniformity
                  const hBit = (cx * 31 + row * 17) & 7;
                  const rowShade = 0.88 + (hBit / 7) * 0.18;
                  const altChar =
                    hBit === 0 ? 46 : hBit === 3 ? 44 : hBit === 6 ? 58 : charCode;
                  this.charBuf[idx] = altChar;
                  this.rBuf[idx] = Math.min(255, (cr * rowShade) | 0);
                  this.gBuf[idx] = Math.min(255, (cg * rowShade) | 0);
                  this.bBuf[idx] = Math.min(255, (cb * rowShade) | 0);
                } else {
                  this.charBuf[idx] = charCode;
                  this.rBuf[idx] = cr;
                  this.gBuf[idx] = cg;
                  this.bBuf[idx] = cb;
                }
              }
            }
            highestRow = topRow;
          }
        }

        dist += step;
        step *= 1.044; // Finer foreground perspective detail while keeping long 3D horizons fast
      }
    }
  }

  private renderBridge(world: GardenWorld, light: LightingPalette): void {
    const br = world.bridge;
    const lit = 0.5 + light.dayFactor * 0.55 + light.twilightFactor * 0.2;
    const woodR = 178 * lit;
    const woodG = 122 * lit;
    const woodB = 72 * lit;
    const railR = 204 * lit;
    const railG = 148 * lit;
    const railB = 88 * lit;

    const halfW = br.width * 0.5;
    const segments = 18;
    let prevL: [number, number, number] | null = null;
    let prevR: [number, number, number] | null = null;

    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const z = lerp(br.zStart, br.zEnd, t);
      const y = getBridgeSurfaceHeight(br.x, z) ?? WATER_LEVEL + 0.5;

      // Cross cedar deck planks
      this.drawLine3D(br.x - halfW, y, z, br.x + halfW, y, z, woodR, woodG, woodB, 61); // '='

      // Vertical posts every 3 planks
      if (i % 3 === 0) {
        this.drawLine3D(br.x - halfW, y - 0.15, z, br.x - halfW, y + 0.92, z, railR, railG, railB, 72); // 'H'
        this.drawLine3D(br.x + halfW, y - 0.15, z, br.x + halfW, y + 0.92, z, railR, railG, railB, 72);
      }

      // Curved handrails
      const curL: [number, number, number] = [br.x - halfW, y + 0.88, z];
      const curR: [number, number, number] = [br.x + halfW, y + 0.88, z];
      if (prevL && prevR) {
        this.drawLine3D(prevL[0], prevL[1], prevL[2], curL[0], curL[1], curL[2], railR, railG, railB);
        this.drawLine3D(prevR[0], prevR[1], prevR[2], curR[0], curR[1], curR[2], railR, railG, railB);
      }
      prevL = curL;
      prevR = curR;
    }
  }

  private renderCrossroadsSignpost(world: GardenWorld, light: LightingPalette): void {
    // Handcrafted wooden garden signpost near the meadow path junction
    const sx = 2.45;
    const sz = 12.6;
    const dist = Math.hypot(sx - this.camX, sz - this.camZ);
    if (dist > 30) return;

    const sy = getTerrainHeight(sx, sz);
    const fog = Math.exp(-dist * 0.02);
    const lit = (0.48 + light.dayFactor * 0.56) * fog;
    const postR = 156 * lit;
    const postG = 108 * lit;
    const postB = 64 * lit;
    const boardR = 216 * lit;
    const boardG = 182 * lit;
    const boardB = 126 * lit;

    // Cedar vertical post
    this.drawLine3D(sx, sy, sz, sx, sy + 2.05, sz, postR, postG, postB, 72); // 'H'
    // Directional wooden arrow boards pointing North (Pond), East (Giants), West (Conservatory)
    this.drawLine3D(sx - 0.1, sy + 1.82, sz, sx + 0.65, sy + 1.82, sz - 0.18, boardR, boardG, boardB, 61);
    this.drawLine3D(sx + 0.1, sy + 1.5, sz, sx - 0.62, sy + 1.5, sz - 0.12, boardR, boardG, boardB, 61);
    // Warm miniature lantern atop post
    const topProj = this.project(sx, sy + 2.15, sz);
    if (topProj) {
      const glow = 0.8 + light.nightFactor * 0.4;
      this.plotCell(
        Math.round(topProj[0]),
        Math.round(topProj[1]),
        topProj[2] - 0.05,
        42, // '*'
        255 * glow * fog,
        220 * glow * fog,
        120 * glow * fog
      );
    }
  }

  private renderPondKoi(world: GardenWorld, light: LightingPalette): void {
    // 7 animated golden & vermilion koi swimming in organic loops inside Whispering Lotus Pond
    const time = world.time;
    const vis = (0.65 + light.dayFactor * 0.35) * (1 - light.nightFactor * 0.18);
    for (let i = 0; i < 7; i++) {
      const ang = time * (0.28 + (i % 3) * 0.08) + i * 1.15;
      const radX = 3.2 + (i % 3) * 1.9;
      const radZ = 2.6 + ((i + 1) % 3) * 1.4;
      const kx = Math.cos(ang) * radX;
      const kz = -10 + Math.sin(ang * 1.2) * radZ;
      const ky = WATER_LEVEL + 0.02;

      const proj = this.project(kx, ky, kz);
      if (!proj) continue;
      const [sx, sy, z] = proj;
      if (z > 28) continue;

      const fog = Math.exp(-z * 0.025) * vis;
      const cx = Math.round(sx);
      const cy = Math.round(sy);
      const isCrimson = i % 2 === 0;
      const r = (isCrimson ? 255 : 255) * fog;
      const g = (isCrimson ? 112 : 196) * fog;
      const b = (isCrimson ? 56 : 64) * fog;

      // Iconic swimming ASCII fish: ><> or <><
      const dirRight = -Math.sin(ang) * this.rightX + Math.cos(ang * 1.2) * this.rightZ >= 0;
      if (z < 16) {
        this.plotCell(cx, cy, z - 0.08, dirRight ? 60 : 62, r, g, b); // < or >
        this.plotCell(cx - 1, cy, z - 0.08, dirRight ? 62 : 60, r * 0.9, g * 0.9, b * 0.9);
        this.plotCell(cx + 1, cy, z - 0.08, dirRight ? 62 : 60, r, g * 1.05, b);
      } else {
        this.plotCell(cx, cy, z - 0.08, 126, r, g, b);
      }
    }
  }

  private renderLanternArch(arch: LanternArch, time: number, light: LightingPalette): void {
    const dist = Math.hypot(arch.x - this.camX, arch.z - this.camZ);
    if (dist > 54) return;

    const cosA = Math.cos(arch.yaw);
    const sinA = Math.sin(arch.yaw);
    const hw = arch.width * 0.5;
    const lx = arch.x - cosA * hw;
    const lz = arch.z - sinA * hw;
    const rx = arch.x + cosA * hw;
    const rz = arch.z + sinA * hw;

    const fog = Math.exp(-dist * 0.02);
    const lit = (0.42 + light.dayFactor * 0.58) * fog;
    const stoneR = 178 * lit;
    const stoneG = 182 * lit;
    const stoneB = 166 * lit;

    // Two thick stone pillars (double-stroke for architectural presence)
    this.drawLine3D(lx, arch.y, lz, lx, arch.y + arch.height, lz, stoneR, stoneG, stoneB, 35); // '#'
    this.drawLine3D(rx, arch.y, rz, rx, arch.y + arch.height, rz, stoneR, stoneG, stoneB, 35);
    this.drawLine3D(
      lx + cosA * 0.14,
      arch.y,
      lz + sinA * 0.14,
      lx + cosA * 0.14,
      arch.y + arch.height,
      lz + sinA * 0.14,
      stoneR * 0.85,
      stoneG * 0.92,
      stoneB * 0.8,
      72
    );
    this.drawLine3D(
      rx - cosA * 0.14,
      arch.y,
      rz - sinA * 0.14,
      rx - cosA * 0.14,
      arch.y + arch.height,
      rz - sinA * 0.14,
      stoneR * 0.85,
      stoneG * 0.92,
      stoneB * 0.8,
      72
    );

    // Arched stone lintel + vine drape
    const archSteps = 9;
    let px = lx - cosA * 0.45;
    let py = arch.y + arch.height;
    let pz = lz - sinA * 0.45;
    for (let i = 1; i <= archSteps; i++) {
      const t = i / archSteps;
      const nx = lerp(lx - cosA * 0.45, rx + cosA * 0.45, t);
      const nz = lerp(lz - sinA * 0.45, rz + sinA * 0.45, t);
      const ny = arch.y + arch.height + Math.sin(t * Math.PI) * 0.62;
      this.drawLine3D(px, py, pz, nx, ny, nz, stoneR * 1.06, stoneG * 1.08, stoneB, 61); // '='
      px = nx;
      py = ny;
      pz = nz;
    }

    // Two warm glowing lanterns suspended under the archway
    const glowPulse = 0.86 + 0.14 * Math.sin(time * 3.1 + arch.x);
    const lanternBoost = (0.7 + light.nightFactor * 0.65 + light.twilightFactor * 0.45) * glowPulse;
    const positions: Array<[number, number, number]> = [
      [lx + cosA * 0.55, arch.y + arch.height - 0.35, lz + sinA * 0.55],
      [rx - cosA * 0.55, arch.y + arch.height - 0.35, rz - sinA * 0.55],
    ];

    for (const [gx, gy, gz] of positions) {
      const proj = this.project(gx, gy, gz);
      if (!proj) continue;
      const cx = Math.round(proj[0]);
      const cy = Math.round(proj[1]);
      const z = proj[2];
      this.plotCell(cx, cy, z, 64, 255 * lanternBoost, 214 * lanternBoost, 108 * lanternBoost); // '@'
      // Warm halo glow
      const hr = 220 * lanternBoost * 0.45;
      const hg = 152 * lanternBoost * 0.45;
      const hb = 52 * lanternBoost * 0.45;
      this.addGlowCell(cx - 1, cy, z, 42, hr, hg, hb);
      this.addGlowCell(cx + 1, cy, z, 42, hr, hg, hb);
      this.addGlowCell(cx, cy - 1, z, 43, hr, hg, hb);
      this.addGlowCell(cx, cy + 1, z, 43, hr, hg, hb);
    }
  }

  private renderTrees(world: GardenWorld, light: LightingPalette): void {
    const time = world.time;

    for (let i = 0; i < world.trees.length; i++) {
      const tr = world.trees[i];
      const dx = tr.x - this.camX;
      const dz = tr.z - this.camZ;
      const distSq = dx * dx + dz * dz;
      if (distSq > 62 * 62) continue;

      // Cheap frustum check against forward vector
      const dot = dx * this.fwdX + dz * this.fwdZ;
      if (dot < -tr.canopyRadius - 2) continue;

      this.renderSingleTree(tr, time, light, Math.sqrt(distSq));
    }
  }

  private renderSingleTree(
    tr: TreeEntity,
    time: number,
    light: LightingPalette,
    dist: number
  ): void {
    const [wx, wz] = getWindAt(tr.x, tr.z, time);
    const swayX = wx * 0.28;
    const swayZ = wz * 0.28;
    const fog = Math.exp(-dist * 0.017);
    const lit = (0.4 + light.dayFactor * 0.65) * fog;

    // Bark palette
    const barkR = (tr.kind === 'cherry' ? 116 : 124) * lit;
    const barkG = (tr.kind === 'cherry' ? 76 : 86) * lit;
    const barkB = (tr.kind === 'cherry' ? 72 : 56) * lit;

    const topX = tr.x + swayX * 0.35;
    const topY = tr.y + tr.trunkHeight;
    const topZ = tr.z + swayZ * 0.35;

    // Tapered composite trunk (3 vertical ribbons for chunky 3D silhouette)
    this.drawLine3D(tr.x, tr.y, tr.z, topX, topY, topZ, barkR, barkG, barkB, 72); // 'H'
    if (dist < 38) {
      const off = tr.trunkRadius * 0.55;
      this.drawLine3D(
        tr.x - off * this.rightX,
        tr.y,
        tr.z - off * this.rightZ,
        topX - off * 0.45 * this.rightX,
        topY,
        topZ - off * 0.45 * this.rightZ,
        barkR * 0.8,
        barkG * 0.8,
        barkB * 0.8,
        35
      );
      this.drawLine3D(
        tr.x + off * this.rightX,
        tr.y,
        tr.z + off * this.rightZ,
        topX + off * 0.45 * this.rightX,
        topY,
        topZ + off * 0.45 * this.rightZ,
        barkR * 1.15,
        barkG * 1.12,
        barkB * 1.05,
        73
      );
    }

    // Foliage color palette per botanical tree species
    let colA: [number, number, number];
    let colB: [number, number, number];
    switch (tr.kind) {
      case 'cherry':
        colA = [255, 148, 194];
        colB = [255, 206, 228];
        break;
      case 'willow':
        colA = [62, 178, 102];
        colB = [132, 224, 128];
        break;
      case 'ginkgo':
        colA = [248, 198, 48];
        colB = [255, 236, 112];
        break;
      case 'cypress':
        colA = [36, 124, 74];
        colB = [64, 158, 92];
        break;
    }

    if (tr.kind === 'cypress') {
      // Sculptural tiered evergreen spire
      const tiers = 5;
      for (let t = 0; t < tiers; t++) {
        const frac = t / (tiers - 1);
        const cy = tr.y + tr.trunkHeight * (0.36 + frac * 0.82);
        const rad = tr.canopyRadius * (1.05 - frac * 0.62);
        this.drawShadedBlob3D(
          tr.x + swayX * (0.4 + frac),
          cy,
          tr.z + swayZ * (0.4 + frac),
          rad,
          lerp(colA[0], colB[0], frac),
          lerp(colA[1], colB[1], frac),
          lerp(colA[2], colB[2], frac),
          light,
          FOLIAGE_RAMP,
          0,
          tr.seed + t * 17
        );
      }
      return;
    }

    // Broad spreading branches + multi-lobe 3D canopy clusters
    const lobes = dist < 34 ? 5 : 3;
    for (let l = 0; l < lobes; l++) {
      const ang = (l / lobes) * Math.PI * 2 + tr.phase;
      const reach = tr.canopyRadius * (l === 0 ? 0.15 : 0.62);
      const bx = topX + Math.cos(ang) * reach + swayX * 0.7;
      const by = topY + (l === 0 ? tr.canopyRadius * 0.42 : (l % 2 === 0 ? 0.35 : -0.15));
      const bz = topZ + Math.sin(ang) * reach + swayZ * 0.7;

      if (l > 0 && dist < 32) {
        this.drawLine3D(topX, topY - 0.5, topZ, bx, by - 0.3, bz, barkR, barkG, barkB);
      }

      const tintMix = (l % 3) * 0.35;
      this.drawShadedBlob3D(
        bx,
        by,
        bz,
        tr.canopyRadius * (l === 0 ? 0.62 : 0.52),
        lerp(colA[0], colB[0], tintMix),
        lerp(colA[1], colB[1], tintMix),
        lerp(colA[2], colB[2], tintMix),
        light,
        FOLIAGE_RAMP,
        0,
        tr.seed + l * 29
      );

      // Hanging swaying willow vine curtains!
      if (tr.kind === 'willow' && l > 0 && dist < 36) {
        for (let v = 0; v < 2; v++) {
          const va = ang + (v - 0.5) * 0.6;
          const vx = topX + Math.cos(va) * (tr.canopyRadius * 0.88);
          const vz = topZ + Math.sin(va) * (tr.canopyRadius * 0.88);
          const vTopY = by - 0.2;
          const vBotY = Math.max(tr.y + 0.55, vTopY - 2.6 - (v % 2) * 0.7);
          const tipSway = Math.sin(time * 2.1 + va * 3) * 0.45 + wx * 0.35;
          this.drawLine3D(
            vx,
            vTopY,
            vz,
            vx + tipSway,
            vBotY,
            vz + wz * 0.3,
            colB[0] * lit * 0.9,
            colB[1] * lit * 1.05,
            colB[2] * lit * 0.88,
            58 // ':'
          );
        }
      }
    }
  }

  private renderGrassAndFlowers(world: GardenWorld, light: LightingPalette): void {
    const pbx = Math.floor(this.camX / BUCKET_SIZE);
    const pbz = Math.floor(this.camZ / BUCKET_SIZE);
    const bucketRange = 7; // ~42m lush visibility radius

    for (let bz = pbz - bucketRange; bz <= pbz + bucketRange; bz++) {
      for (let bx = pbx - bucketRange; bx <= pbx + bucketRange; bx++) {
        // Bucket-center frustum culling
        const centerX = (bx + 0.5) * BUCKET_SIZE - this.camX;
        const centerZ = (bz + 0.5) * BUCKET_SIZE - this.camZ;
        const fwdDot = centerX * this.fwdX + centerZ * this.fwdZ;
        if (fwdDot < -BUCKET_SIZE * 1.2 || fwdDot > 42) continue;

        const sideDot = Math.abs(centerX * this.rightX + centerZ * this.rightZ);
        if (sideDot > Math.max(8, fwdDot * 1.35 + BUCKET_SIZE)) continue;

        const key = bucketKey(bx, bz);

        // Render swaying grass tufts in this bucket (up to 24m)
        if (fwdDot < 24) {
          const gList = world.grassBuckets.get(key);
          if (gList) {
            for (let i = 0; i < gList.length; i++) {
              this.renderGrassTuft(world.grass[gList[i]], world.time, light);
            }
          }
        }

        // Render towering 3D flowers in this bucket
        const fList = world.flowerBuckets.get(key);
        if (fList) {
          for (let i = 0; i < fList.length; i++) {
            this.renderFlower(world.flowers[fList[i]], world.time, light);
          }
        }
      }
    }
  }

  private renderGrassTuft(gr: GrassTuft, time: number, light: LightingPalette): void {
    const dx = gr.x - this.camX;
    const dz = gr.z - this.camZ;
    const zApprox = dx * this.fwdX + dz * this.fwdZ;
    if (zApprox <= 0.35 || zApprox > 23) return;

    const [wx, wz] = getWindAt(gr.x, gr.z, time);
    const swayX = wx * 0.24 + gr.bendX * 0.55;
    const swayZ = wz * 0.24 + gr.bendZ * 0.55;

    const fog = Math.exp(-zApprox * 0.042);
    const lit = (0.45 + light.dayFactor * 0.65) * fog;
    const baseR = clamp((58 + gr.hueShift * 0.8) * lit, 8, 255);
    const baseG = clamp((176 + gr.hueShift) * lit, 22, 255);
    const baseB = clamp((58 - gr.hueShift * 0.3) * lit, 8, 255);

    const bladeCount = zApprox < 10 ? gr.blades : Math.min(2, gr.blades);
    for (let b = 0; b < bladeCount; b++) {
      const ang = gr.phase + b * 2.1;
      const spread = 0.14;
      const bx0 = gr.x + Math.cos(ang) * spread * 0.4;
      const bz0 = gr.z + Math.sin(ang) * spread * 0.4;
      const bx1 = bx0 + Math.cos(ang) * spread + swayX;
      const by1 = gr.y + gr.height * (0.82 + (b % 2) * 0.22);
      const bz1 = bz0 + Math.sin(ang) * spread + swayZ;

      this.drawLine3D(bx0, gr.y, bz0, bx1, by1, bz1, baseR, baseG, baseB);
    }
  }

  private renderFlower(fl: FlowerEntity, time: number, light: LightingPalette): void {
    const dx = fl.x - this.camX;
    const dz = fl.z - this.camZ;
    const zApprox = dx * this.fwdX + dz * this.fwdZ;
    if (zApprox <= 0.25 || zApprox > 40) return;

    const style = ALL_SPECIES_STYLE[fl.species];
    const [wx, wz] = getWindAt(fl.x, fl.z, time);

    // Sprout-to-bloom growth curves for newly planted flowers
    const stemGrow = smoothstep(0, 0.72, fl.growth);
    const bloomGrow = smoothstep(0.42, 1.0, fl.growth);
    const h = fl.height * (0.12 + stemGrow * 0.88);
    if (h <= 0.06) return;

    // Combine natural lean, traveling wind ripple, and tactile player parting bend!
    const windAmt = (0.14 + fl.height * 0.085) * (0.8 + 0.2 * Math.sin(time * 2.2 + fl.phase));
    const totalBendX = fl.leanX + wx * windAmt + fl.bendX * (0.55 + fl.height * 0.24);
    const totalBendZ = fl.leanZ + wz * windAmt + fl.bendZ * (0.55 + fl.height * 0.24);
    const bendDroop = Math.min(h * 0.35, (totalBendX * totalBendX + totalBendZ * totalBendZ) * 0.14);

    const fog = Math.exp(-zApprox * 0.025);
    const ambR = light.ambientRgb[0] / 255;
    const ambG = light.ambientRgb[1] / 255;
    const ambB = light.ambientRgb[2] / 255;
    const sunR = light.sunRgb[0] / 255;
    const sunG = light.sunRgb[1] / 255;
    const sunB = light.sunRgb[2] / 255;
    const keyFactor = 0.55 + light.dayFactor * 0.6 + light.twilightFactor * 0.22;

    const stemR = style.stemRgb[0] * (ambR * 0.65 + sunR * 0.65) * fog;
    const stemG = style.stemRgb[1] * (ambG * 0.65 + sunG * 0.72) * fog;
    const stemB = style.stemRgb[2] * (ambB * 0.65 + sunB * 0.6) * fog;

    // 1. Curved 3D spline stem (4 segments when close, 2 at distance)
    const segs = zApprox < 14 ? 4 : 2;
    let prevX = fl.x;
    let prevY = fl.y;
    let prevZ = fl.z;

    let midX = fl.x;
    let midY = fl.y + h * 0.48;
    let midZ = fl.z;

    for (let s = 1; s <= segs; s++) {
      const t = s / segs;
      const curve = t * t;
      const nx = fl.x + totalBendX * curve;
      const ny = fl.y + h * t - bendDroop * curve;
      const nz = fl.z + totalBendZ * curve;

      this.drawLine3D(prevX, prevY, prevZ, nx, ny, nz, stemR, stemG, stemB);
      if (s === Math.ceil(segs * 0.5)) {
        midX = nx;
        midY = ny;
        midZ = nz;
      }
      prevX = nx;
      prevY = ny;
      prevZ = nz;
    }

    const tipX = prevX;
    const tipY = prevY;
    const tipZ = prevZ;

    // 2. 3D Stem Leaves (or floating emerald lily pad for Moonlight Lotus!)
    if (style.shape === 'lotus') {
      // Wide floating lily pad beneath lotus
      this.drawShadedBlob3D(
        fl.x,
        fl.y + 0.04,
        fl.z,
        fl.headRadius * 1.55,
        36,
        164,
        88,
        light,
        '.,;oO@',
        0.1,
        fl.id
      );
    } else if (zApprox < 17 && stemGrow > 0.35) {
      const leafReach = 0.24 + fl.height * 0.1;
      const cosL = Math.cos(fl.phase);
      const sinL = Math.sin(fl.phase);
      this.drawLine3D(
        midX,
        midY,
        midZ,
        midX + cosL * leafReach,
        midY + 0.14,
        midZ + sinL * leafReach,
        stemR * 1.18,
        stemG * 1.24,
        stemB * 1.05,
        47 // '/'
      );
      this.drawLine3D(
        midX,
        midY - 0.1,
        midZ,
        midX - cosL * leafReach,
        midY + 0.05,
        midZ - sinL * leafReach,
        stemR * 1.12,
        stemG * 1.18,
        stemB,
        92 // '\'
      );
    }

    if (bloomGrow <= 0.04) return;

    // 3. Architectural 3D Blossom Head!
    const rad = fl.headRadius * (0.2 + bloomGrow * 0.8);
    const bloomFlash = fl.growth < 0.98 ? 1.35 : 1.0;
    const bioGlow = style.bioluminescent * (0.15 + light.nightFactor * 1.35 + light.twilightFactor * 0.5);

    const pr = clamp(style.petalRgb[0] + fl.tintShift, 20, 255) * bloomFlash;
    const pg = clamp(style.petalRgb[1] + fl.tintShift * 0.6, 20, 255) * bloomFlash;
    const pb = clamp(style.petalRgb[2] - fl.tintShift * 0.4, 20, 255) * bloomFlash;

    const tr = clamp(style.tipRgb[0] + fl.tintShift * 0.5, 30, 255) * bloomFlash;
    const tg = clamp(style.tipRgb[1] + fl.tintShift * 0.4, 30, 255) * bloomFlash;
    const tb = clamp(style.tipRgb[2], 30, 255) * bloomFlash;

    const cr = style.centerRgb[0] * bloomFlash;
    const cg = style.centerRgb[1] * bloomFlash;
    const cb = style.centerRgb[2] * bloomFlash;

    if (style.shape === 'spire' || style.shape === 'plume' || style.shape === 'bell') {
      // Tall cascading floral spire (Delphinium, Lavender, Foxglove)
      const tiers = zApprox < 14 ? 5 : 3;
      const span = style.shape === 'plume' ? h * 0.42 : h * 0.52;
      for (let t = 0; t < tiers; t++) {
        const u = t / Math.max(1, tiers - 1);
        const by = tipY - u * span;
        const curveFrac = Math.pow(1 - u * 0.45, 2);
        const bx = fl.x + totalBendX * curveFrac + Math.cos(fl.phase + t * 1.8) * rad * 0.45;
        const bz = fl.z + totalBendZ * curveFrac + Math.sin(fl.phase + t * 1.8) * rad * 0.45;
        const tierRad = rad * (0.52 + u * 0.55);
        this.drawShadedBlob3D(
          bx,
          by,
          bz,
          tierRad,
          lerp(tr, pr, u),
          lerp(tg, pg, u),
          lerp(tb, pb, u),
          light,
          style.shape === 'bell' ? '.,;voU%@' : '.,:+*o%&@',
          style.bioluminescent,
          fl.id + t * 13
        );
      }
      return;
    }

    if (zApprox < 13.5 && (style.shape === 'disc' || style.shape === 'cup' || style.shape === 'lotus' || style.shape === 'orchid')) {
      // Close-up rich 3D multi-petal botanical geometry!
      const petalCount =
        style.shape === 'disc'
          ? 12
          : style.shape === 'lotus'
          ? 8
          : style.shape === 'orchid'
          ? 6
          : 7;

      const petalChars =
        style.shape === 'disc'
          ? [42, 87, 89, 118] // * W Y v
          : style.shape === 'lotus'
          ? [40, 41, 42, 64] // ( ) * @
          : style.shape === 'orchid'
          ? [42, 88, 89, 43] // * X Y +
          : [64, 37, 38, 40]; // @ % & (

      const litMult = (ambR * 0.55 + sunR * keyFactor * 0.65 + bioGlow) * fog;
      const litMultG = (ambG * 0.55 + sunG * keyFactor * 0.65 + bioGlow) * fog;
      const litMultB = (ambB * 0.55 + sunB * keyFactor * 0.65 + bioGlow) * fog;

      // Soft inner petal crown base so close-up blossoms feel full and painterly
      this.drawShadedBlob3D(
        tipX,
        tipY,
        tipZ,
        rad * (style.shape === 'disc' ? 0.94 : 0.78),
        pr * 0.9,
        pg * 0.88,
        pb * 0.86,
        light,
        style.shape === 'disc' ? '.,:*+vYW' : '.,:+*o%&@',
        Math.max(0.22, style.bioluminescent),
        fl.id + 5
      );

      for (let p = 0; p < petalCount; p++) {
        const ang = fl.phase + (p / petalCount) * Math.PI * 2;
        const cosA = Math.cos(ang);
        const sinA = Math.sin(ang);

        // Orient sunflower discs slightly forward/upward; lotuses & poppies cupped upward
        const cupLift =
          style.shape === 'lotus'
            ? 0.28
            : style.shape === 'cup'
            ? 0.22
            : style.shape === 'orchid'
            ? (p % 2 === 0 ? 0.35 : -0.18)
            : 0.08 * sinA;

        const px = tipX + (this.rightX * cosA + this.fwdX * sinA * 0.35) * rad * 1.18;
        const py = tipY + (sinA * (style.shape === 'disc' ? 0.88 : 0.38) + cupLift) * rad;
        const pz = tipZ + (this.rightZ * cosA + this.fwdZ * sinA * 0.35) * rad * 1.18;

        // Draw radiating petal stroke + lush petal tip
        this.drawLine3D(
          tipX,
          tipY,
          tipZ,
          px,
          py,
          pz,
          pr * litMult,
          pg * litMultG,
          pb * litMultB,
          petalChars[p % petalChars.length]
        );

        const tipProj = this.project(px, py, pz);
        if (tipProj) {
          this.plotCell(
            Math.round(tipProj[0]),
            Math.round(tipProj[1]),
            tipProj[2] - 0.03,
            petalChars[(p + 1) % petalChars.length],
            tr * litMult,
            tg * litMultG,
            tb * litMultB
          );
        }
      }

      // 3D Stamen / Seed Disc Core (warm minimum glow floor so seed disc never becomes a black hole)
      this.drawShadedBlob3D(
        tipX,
        tipY,
        tipZ,
        rad * (style.shape === 'disc' ? 0.56 : 0.38),
        cr,
        cg,
        cb,
        light,
        style.shape === 'disc' ? '.,:o8#%@' : '.,:+*@',
        Math.max(0.32, style.bioluminescent * 1.25),
        fl.id
      );
    } else {
      // Medium-to-far distance volumetric shaded blossom head
      this.drawShadedBlob3D(
        tipX,
        tipY,
        tipZ,
        rad * 1.08,
        pr,
        pg,
        pb,
        light,
        SHADE_RAMP,
        style.bioluminescent,
        fl.id
      );
      if (zApprox < 22) {
        const cProj = this.project(tipX, tipY, tipZ);
        if (cProj) {
          this.plotCell(
            Math.round(cProj[0]),
            Math.round(cProj[1]),
            cProj[2] - rad * 0.8,
            42, // '*'
            cr * (0.65 + bioGlow) * fog,
            cg * (0.65 + bioGlow) * fog,
            cb * (0.65 + bioGlow) * fog
          );
        }
      }
    }

    // Subtle night bioluminescent aura around Moonlight Lotuses & Starlight Orchids
    if (bioGlow > 0.45 && zApprox < 22) {
      const proj = this.project(tipX, tipY, tipZ);
      if (proj) {
        const cx = Math.round(proj[0]);
        const cy = Math.round(proj[1]);
        const z = proj[2];
        const gr = tr * bioGlow * 0.32 * fog;
        const gg = tg * bioGlow * 0.32 * fog;
        const gb = tb * bioGlow * 0.36 * fog;
        this.addGlowCell(cx - 2, cy, z, 46, gr, gg, gb);
        this.addGlowCell(cx + 2, cy, z, 46, gr, gg, gb);
        this.addGlowCell(cx, cy - 1, z, 46, gr, gg, gb);
      }
    }
  }

  private renderPlantingRing(world: GardenWorld): void {
    const { x, y, z, canPlantHere } = world.aimTarget;
    const style = ALL_SPECIES_STYLE[world.selectedSpecies];
    const pulse = 0.72 + 0.28 * Math.sin(world.time * 4.5);
    const pts = 10;
    const ringRad = 0.48 + 0.06 * Math.sin(world.time * 3.5);
    const rgb: [number, number, number] = canPlantHere ? style.tipRgb : [110, 184, 224];

    for (let i = 0; i < pts; i++) {
      const ang = (i / pts) * Math.PI * 2 + world.time * 0.8;
      const rx = x + Math.cos(ang) * ringRad;
      const rz = z + Math.sin(ang) * ringRad;
      const ry = Math.max(getTerrainHeight(rx, rz), WATER_LEVEL) + 0.06;
      const proj = this.project(rx, ry, rz);
      if (!proj) continue;
      this.plotCell(
        Math.round(proj[0]),
        Math.round(proj[1]),
        proj[2] - 0.12,
        canPlantHere ? (i % 2 === 0 ? 43 : 46) : 126, // + . or ~ on water
        rgb[0] * pulse,
        rgb[1] * pulse,
        rgb[2] * pulse
      );
    }

    const centerProj = this.project(x, y + 0.08, z);
    if (centerProj) {
      this.plotCell(
        Math.round(centerProj[0]),
        Math.round(centerProj[1]),
        centerProj[2] - 0.14,
        canPlantHere ? 42 : 111, // '*' or 'o'
        rgb[0],
        rgb[1],
        rgb[2]
      );
    }
  }

  private renderWildlifeAndPollen(world: GardenWorld, light: LightingPalette): void {
    // 1. 3D Wing-Flapping Butterflies
    if (light.butterflyAlpha > 0.08) {
      for (let i = 0; i < world.butterflies.length; i++) {
        const b = world.butterflies[i];
        const proj = this.project(b.x, b.y, b.z);
        if (!proj) continue;
        const [sx, sy, z] = proj;
        if (z > 32) continue;

        const cx = Math.round(sx);
        const cy = Math.round(sy);
        const fog = Math.exp(-z * 0.025) * light.butterflyAlpha;
        const flap = Math.sin(b.wingPhase);
        const r = b.rgb[0] * fog;
        const g = b.rgb[1] * fog;
        const bl = b.rgb[2] * fog;

        if (z < 12) {
          // Multi-cell wing-flapping butterfly silhouette: \o/ <-> -o- <-> /o\
          const leftWing = flap > 0.35 ? 92 : flap < -0.35 ? 47 : 45; // \ / -
          const rightWing = flap > 0.35 ? 47 : flap < -0.35 ? 92 : 45; // / \ -
          this.plotCell(cx, cy, z, 111, b.accentRgb[0] * fog, b.accentRgb[1] * fog, b.accentRgb[2] * fog); // 'o'
          this.plotCell(cx - 1, cy, z, leftWing, r, g, bl);
          this.plotCell(cx + 1, cy, z, rightWing, r, g, bl);
        } else {
          const ch = flap > 0.25 ? 87 : flap < -0.25 ? 118 : 120; // W v x
          this.plotCell(cx, cy, z, ch, r, g, bl);
        }
      }
    }

    // 2. 3D Bioluminescent Fireflies (emerge at Golden Hour, Twilight & Starlit Night!)
    if (light.fireflyAlpha > 0.05) {
      for (let i = 0; i < world.fireflies.length; i++) {
        const f = world.fireflies[i];
        const proj = this.project(f.x, f.y, f.z);
        if (!proj) continue;
        const [sx, sy, z] = proj;
        if (z > 38) continue;

        const pulse = 0.48 + 0.52 * Math.pow(Math.sin(world.time * 2.8 + f.phase) * 0.5 + 0.5, 2);
        const alpha = Math.min(1.2, light.fireflyAlpha * pulse * Math.exp(-z * 0.016) * 1.25);
        if (alpha < 0.08) continue;

        const cx = Math.round(sx);
        const cy = Math.round(sy);
        const coreChar = pulse > 0.66 ? 64 : 42; // @ or *
        this.plotCell(cx, cy, z - 0.1, coreChar, f.rgb[0] * alpha, f.rgb[1] * alpha, f.rgb[2] * alpha);

        // Soft glowing ASCII halo bleed onto adjacent pitch-black cells
        if (z < 24 && pulse > 0.45) {
          const hr = f.rgb[0] * alpha * 0.55;
          const hg = f.rgb[1] * alpha * 0.55;
          const hb = f.rgb[2] * alpha * 0.55;
          this.addGlowCell(cx - 1, cy, z, 43, hr, hg, hb);
          this.addGlowCell(cx + 1, cy, z, 43, hr, hg, hb);
          this.addGlowCell(cx, cy - 1, z, 46, hr, hg, hb);
          this.addGlowCell(cx, cy + 1, z, 46, hr, hg, hb);
          if (z < 12) {
            this.addGlowCell(cx - 2, cy, z, 46, hr * 0.55, hg * 0.55, hb * 0.55);
            this.addGlowCell(cx + 2, cy, z, 46, hr * 0.55, hg * 0.55, hb * 0.55);
          }
        }
      }
    }

    // 3. Drifting Pollen & Falling Cherry Petals
    for (let i = 0; i < world.pollen.length; i++) {
      const pt = world.pollen[i];
      const proj = this.project(pt.x, pt.y, pt.z);
      if (!proj) continue;
      const [sx, sy, z] = proj;
      if (z > 24) continue;

      const fade = pt.isBurst
        ? 1 - smoothstep(pt.maxLife * 0.6, pt.maxLife, pt.life)
        : 0.65 + 0.35 * Math.sin(world.time * 3 + i);
      const vis = fade * Math.exp(-z * 0.04) * (0.45 + light.dayFactor * 0.55 + (pt.isBurst ? 0.5 : 0));
      this.plotCell(
        Math.round(sx),
        Math.round(sy),
        z - 0.05,
        pt.charCode,
        pt.rgb[0] * vis,
        pt.rgb[1] * vis,
        pt.rgb[2] * vis
      );
    }
  }
}
