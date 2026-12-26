import type { Finish } from "./collection.js";

const byte = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
const rgb = (r: number, g: number, b: number) => (byte(r) << 16) | (byte(g) << 8) | byte(b);

// The geometry is independent of the surface. Sampling in normalized card
// coordinates keeps previews, the terminal and full-size exports aligned.
export function compose(base: Uint32Array, w: number, h: number, seed: number) {
  const mode = (seed >>> 20) % 6;
  if (mode === 0) return base;
  const out = new Uint32Array(base.length);
  const left = seed & 1 ? 1 : -1;
  const tilt = left * (0.14 + ((seed >>> 4) % 15) / 100);
  const c = Math.cos(tilt),
    s = Math.sin(tilt);
  for (let i = 0; i < base.length; i++) {
    const x = ((i % w) + 0.5) / w - 0.5;
    const y = (Math.floor(i / w) + 0.5) / h - 0.44;
    let u = x,
      v = y,
      light = 1;
    switch (mode) {
      case 1: // Cinematic close-up with a displaced focal point.
        u = x * 0.59 + left * 0.14;
        v = y * 0.59 - 0.03;
        break;
      case 2: // Tilted plate
        u = (x * c - y * s * 1.39) * 0.68;
        v = (y * c + (x * s) / 1.39) * 0.68;
        break;
      case 3: // Twin subjects, mirrored across a narrow seam
        u = (Math.abs(x) - 0.245) * 1.72 * left;
        v = Math.min(0.55, Math.max(-0.44, y * 1.65));
        light = Math.max(0, 1 - Math.max(0, Math.abs(y) - 0.17) * 5);
        break;
      case 4: // Reflected waterline
        v = 0.13 - Math.abs(y - 0.1);
        if (y > 0.1) {
          u = x * 0.94 + 0.02 * Math.sin(y * 276 + Math.sin(x * 24));
          light = 0.46 + 0.18 * Math.cos(y * 344);
        }
        break;
      case 5: {
        // Inset medallion on an enlarged field
        const r = Math.hypot(x, y * 1.39);
        if (r < 0.355) {
          u = x * 1.36;
          v = y * 1.36;
        } else {
          u = x * 0.58;
          v = y * 0.58;
          light = 0.36;
        }
        if (Math.abs(r - 0.36) < 0.002 || Math.abs(r - 0.374) < 0.0015) light = 2.8;
        break;
      }
    }
    const ix = Math.min(w - 1, Math.max(0, Math.floor((u + 0.5) * w)));
    const iy = Math.min(h - 1, Math.max(0, Math.floor((v + 0.44) * h)));
    const color = base[iy * w + ix];
    out[i] =
      light === 1 ? color : rgb((color >> 16) * light, ((color >> 8) & 255) * light, (color & 255) * light);
  }
  return out;
}

export function finishPixels(
  grid: Uint32Array,
  w: number,
  h: number,
  finish: Finish,
  seed: number,
  back = false,
) {
  if (finish === "holographic") return grid;
  const phase = (seed % 500) * 0.012;
  for (let i = 0; i < grid.length; i++) {
    const j = back ? Math.min(i, grid.length - 1 - i) : i;
    const x = ((j % w) + 0.5) / w,
      y = (Math.floor(j / w) + 0.5) / h;
    const color = grid[i],
      r = color >> 16,
      g = (color >> 8) & 255,
      b = color & 255;
    const l = (r * 0.28 + g * 0.56 + b * 0.16) / 255;
    const d = x * 0.78 + y * 0.62;
    switch (finish) {
      case "gold":
      case "silver": {
        const sheen = Math.sin(d * 19 + phase + Math.sin(y * 14) * 0.7);
        const level = Math.pow(l, 0.92) * (1.22 + 0.3 * sheen) + 0.11 * Math.pow(sheen, 14);
        const white = Math.max(0, level - 0.66) * 320;
        grid[i] =
          finish === "gold"
            ? rgb(307 * level, 202 * level + white * 0.35, 54 * level + white)
            : rgb(220 * level + white * 0.3, 242 * level, 270 * level + 8);
        break;
      }
      case "prismatic": {
        const a = d * 13 + phase + Math.sin(y * 7);
        const k = 24 + 77 * l;
        grid[i] = rgb(
          r * 0.74 + k * (1 + Math.cos(a)),
          g * 0.74 + k * (1 + Math.cos(a - 2.09)),
          b * 0.74 + k * (1 + Math.cos(a + 2.09)),
        );
        break;
      }
      case "cosmos": {
        const gx = Math.floor(x * 19),
          gy = Math.floor(y * 27);
        const n = (Math.imul(gx + 579, 134775813) ^ Math.imul(gy + seed, 1103515245)) >>> 0;
        const dx = Math.abs(x * 19 - gx - 0.2 - (0.6 * ((n >> 8) & 255)) / 255);
        const dy = Math.abs(y * 27 - gy - 0.2 - (0.6 * ((n >> 16) & 255)) / 255);
        const star = (n % 5 === 0 ? 1 : 0.24) * Math.exp(-(dx + dy) * 9 - Math.min(dx, dy) * 62) * 600;
        grid[i] = rgb(r * 0.78 + star + 12, g * 0.75 + star, b * 0.98 + star + 28);
        break;
      }
      case "shattered-glass": {
        const u = x * 6 + y * 2,
          v = y * 7 - x * 1.8;
        const f = u - Math.floor(u),
          m = v - Math.floor(v);
        const facet = Math.sin(phase + Math.floor(u) * 36 + Math.floor(v) * 13 + (f > m ? 3 : 0));
        const edge = Math.min(f, m, Math.abs(f - m)) < 0.009 ? 84 : 0;
        grid[i] = rgb(r * (1 + facet * 0.25) + edge, g + edge + 12, b * (1 - facet * 0.23) + edge + 18);
        break;
      }
      case "etched": {
        const k = l * (0.96 + 0.44 * Math.sin(237 * d + 15 * l + phase));
        grid[i] = rgb(200 * k + r * 0.25, 222 * k + g * 0.21, 209 * k + b * 0.24);
        break;
      }
      case "midnight": {
        const k = Math.pow(l, 1.85);
        grid[i] = rgb(r * 0.18 + 124 * k, g * 0.24 + 164 * k, b * 0.36 + 187 * k + 7);
        break;
      }
    }
  }
  return grid;
}
