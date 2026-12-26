import { Resvg } from "@resvg/resvg-js";
import type { ArtMotif } from "./types.js";
import type { PaletteSpec, RGB3 } from "./avatar.js";

type Point = [number, number];
const { sin, cos, PI, exp } = Math;
const tau = PI * 2;
const pt = (a: number, r: number): Point => [r * cos(a), r * sin(a)];
const css = (c: RGB3) => "rgb(" + c.map(Math.round).join(",") + ")";

// Draw vector engravings on a normalized 1000-unit plate, then light the ink
// with a small separable bloom. All geometry is generated from the edition.
export function engrave(
  motif: ArtMotif,
  p: {
    w: number;
    h: number;
    seed: number;
    pal: PaletteSpec;
    spread: number;
    echo: number;
    contrast: number;
    alignment: number;
  },
  pixels: Uint32Array,
) {
  const { w, h, pal, spread, echo, alignment, contrast } = p;
  let n = p.seed;
  const rand = () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296;
  const phase = rand() * tau,
    a = css(pal.primary),
    b = css(pal.secondary),
    c = css(pal.accent);
  const paper = css(pal.highlight),
    ink = css(pal.void),
    mid = css(pal.mid);
  const paths: string[] = [];
  function path(points: Point[], color = a, width = 2, alpha = 1, fill = "none") {
    paths.push(
      `<path d="M${points.map(([x, y]) => x.toFixed(2) + "," + y.toFixed(2)).join(" ")}" fill="${fill}" stroke="${color}" stroke-width="${width}" opacity="${alpha}"/>`,
    );
  }
  function dot(x: number, y: number, r: number, color = a, alpha = 1) {
    paths.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="${color}" opacity="${alpha}"/>`);
  }
  function curve(fn: (t: number) => Point, color = a, width = 2, opacity = 1, steps = 240) {
    path(
      Array.from({ length: steps + 1 }, (_, i) => fn((i * tau) / steps)),
      color,
      width,
      opacity,
    );
  }
  const ring = (r: number, color = a, width = 2, alpha = 1) => curve((t) => pt(t, r), color, width, alpha);
  const count = 5 + Math.floor(echo * 6);
  for (let i = 0; i < 460; i++)
    dot(rand() * 1000 - 500, rand() * 1400 - 600, rand() ** 4 * 2 + 0.4, paper, rand() * 0.72);
  switch (motif) {
    case "black-hole":
    case "eclipse":
    case "twin-suns":
    case "pulsar":
    case "supernova":
    case "nebula": {
      const radius = 145 + 72 * spread;
      if (motif === "nebula") {
        for (let j = 0; j < 170; j++) {
          const q = rand() * tau;
          curve(
            (t) => pt(t + q * 0.28, 235 + 90 * sin(3 * t + phase) + 50 * cos(5 * t + q) + 22 * sin(t * 13 + q)),
            j % 2 ? a : b,
            2,
            0.16,
          );
        }
        break;
      }
      const burst = motif === "supernova";
      for (let i = 0; i < 420; i++) {
        const t = rand() * tau;
        const start = burst ? 34 : radius;
        path(
          [pt(t, start), pt(t, start + (burst ? 480 : 130) * rand() ** 3)],
          i % 3 ? a : c,
          1 + rand() * 3,
          0.45,
        );
      }
      dot(0, 0, burst ? 45 : radius, burst ? paper : ink);
      ring(burst ? 65 : radius, a, 7);
      if (motif === "eclipse") {
        for (let i = 0; i < 10; i++) ring(radius + i * 9, i % 2 ? b : c, 2, 0.68 - i * 0.05);
        dot(-52, -19, radius, ink);
        dot(radius * 0.81, radius * 0.58, 12, paper);
      } else if (motif === "twin-suns") {
        dot(0, 0, radius, a);
        for (let j = -10; j <= 10; j++) {
          const y = (j * radius) / 11,
            x = Math.sqrt(radius * radius - y * y);
          path(
            [
              [-x, y],
              [x, y],
            ],
            mid,
            4 + j * 0.35,
          );
        }
        dot(165, 117, 123, ink);
        dot(165, 117, 114, b);
      } else if (motif === "pulsar") {
        for (let j = -24; j <= 24; j++)
          path(
            [
              [j * 2, -720],
              [0, 0],
              [-j * 2, 720],
            ],
            j % 4 ? a : paper,
            3,
            0.38,
          );
        for (let i = 1; i <= 8; i++) curve((t) => [i * 52 * cos(t), i * 16 * sin(t)], b, 3, 0.75);
      } else if (motif === "black-hole") {
        for (let j = 0; j < 90; j++) {
          const r = radius + rand() * 380;
          curve(
            (t) => [
              r * cos(t),
              r * 0.15 * sin(t) - (sin(t) < 0 ? exp(-(((r * cos(t)) / radius) ** 2) * 1.35) * radius : 0),
            ],
            j % 5 ? b : paper,
            2,
            0.6,
          );
        }
      } else for (let i = 1; i < 6; i++) ring(i * 75, c, 2, 0.46);
      break;
    }
    case "attractor": {
      let x = 0.1,
        y = 0,
        z = 0;
      for (let i = 0; i < 18000; i++) {
        const dx = 10 * (y - x),
          dy = x * (27 + spread * 3 - z) - y,
          dz = x * y - z * 2.666;
        x += dx * 0.005;
        y += dy * 0.005;
        z += dz * 0.005;
        if (i > 250) dot(x * 20, (z - 25) * 19, 1.7, y > 0 ? a : b, 0.63);
      }
      break;
    }
    case "fractal-bloom":
      for (let i = 640; i > 0; i--) {
        const [x, y] = pt(i * 2.399963 + phase, Math.sqrt(i) * 15);
        dot(x, y, 4 + Math.sqrt(i) * 0.6, i % count === 0 ? c : i > 280 ? a : b, 0.87);
        dot(x, y, 2 + Math.sqrt(i) * 0.48, ink, 0.84);
      }
      break;
    case "mobius":
      for (let j = -46; j <= 46; j++)
        curve(
          (t) => [
            (290 + 2.7 * j * cos(t / 2)) * cos(t),
            (200 + 2 * j * cos(t / 2)) * sin(t) + j * 2.6 * sin(t / 2),
          ],
          j < 0 ? a : b,
          2,
          0.84,
        );
      break;
    case "voronoi": {
      const sites = Array.from({ length: 34 }, () => [rand() * 1100 - 550, rand() * 1100 - 550]);
      for (const [x, y] of sites) {
        let cell: Point[] = [
          [-510, -550],
          [510, -550],
          [510, 550],
          [-510, 550],
        ];
        for (const [u, v] of sites) {
          if (x === u && y === v) continue;
          const dist = ([i, j]: Point) => (i - (x + u) / 2) * (u - x) + (j - (y + v) / 2) * (v - y);
          const clipped: Point[] = [];
          cell.forEach((P, k) => {
            const Q = cell[(k + 1) % cell.length],
              d = dist(P),
              e = dist(Q);
            if (d <= 0) clipped.push(P);
            if (d <= 0 !== e <= 0)
              clipped.push([P[0] + ((Q[0] - P[0]) * d) / (d - e), P[1] + ((Q[1] - P[1]) * d) / (d - e)]);
          });
          cell = clipped;
        }
        if (cell.length)
          for (let i = 1; i < 8; i++)
            path(
              [...cell, cell[0]].map(([u, v]) => [x + ((u - x) * i) / 8, y + ((v - y) * i) / 8]),
              i % 3 ? a : b,
              2,
              0.76,
            );
      }
      break;
    }
    case "hypercube": {
      const vertices: Point[] = Array.from({ length: 16 }, (_, i) => {
        const k = i & 8 ? 1 : 0.51;
        return [
          ((i & 1 ? 241 : -241) + (i & 4 ? 114 : -114)) * k,
          ((i & 2 ? 241 : -241) + (i & 4 ? 100 : -100)) * k,
        ];
      });
      vertices.forEach((v, i) => {
        for (let j = 1; j <= 8; j *= 2)
          if (!(i & j)) path([v, vertices[i + j]], j === 8 ? c : i & 8 ? a : b, 5);
        dot(...v, 8, paper);
      });
      break;
    }
    case "spirograph":
      for (let j = 0; j < 28; j++)
        curve(
          (t) => [219 * cos(t) + (90 + j * 4) * cos(count * t), 219 * sin(t) - (90 + j * 4) * sin(count * t)],
          j % 3 ? a : b,
          1.9,
          0.8,
          520,
        );
      break;
    case "station":
    case "iris":
      for (let j = 0; j < 32; j++) {
        const t = (tau * j) / 32;
        if (motif === "iris")
          path([pt(t, 116), pt(t + 0.7, 346), pt(t + 1, 350), pt(t + 0.2, 116)], j % 4 ? a : c, 3, 0.86, mid);
        else {
          path([pt(t, 70), pt(t, 350)], j % 4 ? mid : b, j % 4 ? 4 : 14);
          path([pt(t, 280), pt(t + 0.15, 280), pt(t + 0.15, 340), pt(t, 340), pt(t, 280)], a, 3, 0.95, ink);
        }
      }
      for (const r of [80, 110, 360, 380]) ring(r, a, 3);
      if (motif === "station") dot(0, 0, 55, b);
      break;
    case "brutalism":
    case "citadel":
    case "staircase":
    case "megastructure":
    case "valley": {
      const valley = motif === "valley",
        city = motif === "citadel",
        stair = motif === "staircase";
      dot(valley ? 0 : 124, -139, 211, b, 0.95);
      for (let j = 0; j < 30; j++) {
        const x = (j - 14.5) * (stair ? 25 : 39),
          r = stair ? 82 : 27 + rand() * 39;
        if (city && Math.abs(x) > 368) continue;
        const y = stair
          ? 292 - 20 * j
          : valley
            ? 245 - Math.abs(x) * 0.95 - rand() * 124
            : city
              ? Math.abs(x) * 0.86 - 320 + rand() * 100
              : motif === "brutalism"
                ? Math.floor(rand() * 6) * 86 - 280
                : -290 + Math.abs(x) * 0.58;
        const h2 = stair ? y + 24 : city ? 190 - Math.abs(x) * 0.33 : 650;
        path(
          [
            [x - r, y],
            [x, y - r * 0.48],
            [x + r, y],
            [x, y + r * 0.48],
            [x - r, y],
          ],
          a,
          2,
          1,
          mid,
        );
        path(
          [
            [x - r, y],
            [x, y + r * 0.48],
            [x, h2],
            [x - r, h2],
            [x - r, y],
          ],
          a,
          2,
          1,
          ink,
        );
        path(
          [
            [x + r, y],
            [x, y + r * 0.48],
            [x, h2],
            [x + r, h2],
            [x + r, y],
          ],
          b,
          2,
          1,
          mid,
        );
        for (let k = y + r * 0.5; k < h2; k += 16)
          if (rand() > 0.45)
            path(
              [
                [x + 4, k],
                [x + r * 0.73, k - r * 0.3],
              ],
              c,
              2,
              0.8,
            );
      }
      if (city)
        for (let j = 0; j < 30; j++)
          path(
            [
              [(rand() - 0.5) * 510, 170],
              [(rand() - 0.5) * 360, 320 + rand() * 180],
            ],
            a,
            2,
            0.5,
          );
      if (motif === "megastructure")
        for (let i = 0; i < 14; i++) curve((t) => [462 * cos(t), 100 * sin(t) + i * 6], c, 2, 0.7);
      break;
    }
    case "jellyfish":
      for (let i = 0; i < 58; i++) {
        const x = (rand() - 0.5) * 405;
        curve((t) => [x + t * 12 + sin(3 * t + phase + x) * t * 7, t * 94 - 44], i % 3 ? a : b, 2, 0.62);
      }
      for (let j = 0; j < 46; j++)
        curve(
          (t) => [260 * cos(t), -40 - (sin(t) > 0 ? 244 - j * 3 : 37) * sin(t) + 9 * sin(12 * t)],
          j % 4 ? a : c,
          2,
          0.73,
        );
      break;
    case "crystals":
      for (let i = 0; i < 18; i++) {
        const t = (rand() - 0.5) * 2.3,
          [x, y] = pt(t - PI / 2, 276 + rand() * 390);
        const l: Point = [x * 0.8 - 38, y * 0.8 + 238],
          r: Point = [x * 0.8 + 38, y * 0.8 + 238],
          tip: Point = [x, y + 238];
        path([[0, 298], l, tip, r, [0, 298]], a, 3, 0.88, mid);
        path([[0, 298], tip, r, [0, 298]], c, 2, 0.64, ink);
      }
      break;
    case "neurons":
    case "mycelium":
    case "coral": {
      const coral = motif === "coral",
        neuron = motif === "neurons";
      function branch(x: number, y: number, t: number, len: number, depth: number) {
        if (!depth) return;
        const u = x + len * cos(t),
          v = y + len * sin(t);
        path(
          [
            [x, y],
            [u, v],
          ],
          depth > 3 ? a : b,
          coral ? depth * 1.7 : 2,
          0.82,
        );
        if (neuron || (coral && depth === 1)) dot(u, v, depth + 1, c, 0.78);
        branch(u, v, t + rand() * 0.88, len * 0.8, depth - 1);
        branch(u, v, t - rand() * 0.88, len * 0.8, depth - 1);
      }
      const roots = coral ? 5 : neuron ? 9 : 18;
      for (let i = 0; i < roots; i++)
        branch(
          0,
          coral ? 350 : 0,
          coral ? -PI / 2 + (i - 2) * 0.37 : (i * tau) / roots,
          coral ? 189 : 115,
          coral ? 8 : neuron ? 6 : 7,
        );
      break;
    }
  }
  const tilt = ["brutalism", "citadel", "valley", "megastructure"].includes(motif)
    ? 0
    : (alignment - 0.5) * 34 + rand() * 12 - 6;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="-500 -610 1000 1389">
    <g transform="rotate(${tilt})" stroke-linejoin="round">${paths.join("")}</g></svg>`;
  const data = new Resvg(svg, { font: { loadSystemFonts: false } }).render().pixels;
  const blur = new Float32Array(w * h);
  const radius = Math.max(1, Math.round(w / 45));
  for (let y = 0; y < h; y++) {
    let sum = 0;
    for (let x = -radius; x < w; x++) {
      if (x + radius < w) sum += data[4 * (y * w + x + radius) + 3];
      if (x > radius) sum -= data[4 * (y * w + x - radius - 1) + 3];
      if (x >= 0) blur[y * w + x] = sum / (2 * radius + 1);
    }
  }
  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let y = -radius; y < h; y++) {
      if (y + radius < h) sum += blur[(y + radius) * w + x];
      if (y > radius) sum -= blur[(y - radius - 1) * w + x];
      if (y < 0) continue;
      const i = y * w + x,
        alpha = data[4 * i + 3] / 255;
      const fog = exp(-7 * ((x / w - 0.5) ** 2 + (y / h - 0.44) ** 2));
      const glow = (sum / (2 * radius + 1) / 255) * (0.18 + contrast * 0.36);
      let color = 0;
      for (let k = 0; k < 3; k++) {
        const sky = pal.void[k] + pal.mid[k] * fog * 0.63;
        const light = sky * (1 - alpha) + data[i * 4 + k] + pal.primary[k] * glow;
        color = color * 256 + Math.min(255, Math.round(light));
      }
      pixels[i] = color;
    }
  }
}
