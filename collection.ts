import { createHash } from "node:crypto";
import type { Hero } from "./types.js";

export const MOTIFS = [
  "cathedral",
  "astrolabe",
  "topography",
  "lattice",
  "vortex",
  "horizon",
  "circuit",
  "wavefield",
  "portal",
  "constellation",
  "monolith",
  "prism",
  "black-hole",
  "supernova",
  "eclipse",
  "nebula",
  "pulsar",
  "twin-suns",
  "attractor",
  "fractal-bloom",
  "mobius",
  "voronoi",
  "hypercube",
  "spirograph",
  "brutalism",
  "citadel",
  "staircase",
  "station",
  "megastructure",
  "valley",
  "jellyfish",
  "neurons",
  "crystals",
  "mycelium",
  "iris",
  "coral",
] as const;

// Deep field, midtone, primary, secondary, accent.
export const INKS = {
  malachite: "082626 125047 70ffc3 c6ab58 fff1ac",
  lapis: "11183c 233883 6bacff ffbd5c b4faff",
  orchid: "2d1035 69205c ff99e1 b596ff ffea9a",
  paprika: "35130c 792918 ff8243 ff3866 ffd673",
  lagoon: "052738 145069 56edff 37f3a4 eafa87",
  porcelain: "142035 405679 f9faff 7eafff ff8d75",
  amethyst: "231241 4a2882 c1a5ff ec65ff 76faff",
  lichen: "1c2812 405433 bff979 68b071 ffd88c",
  sakura: "361229 782f4d ffbaca e44a73 fff6be",
  peacock: "052b35 175562 5cf8ce 7759ff efa0ff",
  frostfire: "14253b 284a73 a7e9ff ff6035 ffc85e",
  marigold: "302005 67440a ffd047 fe7937 fff6bc",
  aubergine: "220f36 461f52 d995fc 92eb69 f7dfbd",
  denim: "091a38 17365b 73ceff a59fff e0ffff",
  cinnabar: "360a12 721c25 ff6255 912cff ffe4b4",
  spearmint: "0b2b22 18503d 86ffbe 69bafa fff8eb",
  sandstone: "302321 695044 ffe3b2 c96c5b 99f9ef",
  ultramarine: "090e3e 1e2893 819aff 47fff1 f8ff69",
  lemonade: "272505 514d11 fdff74 f95f99 fffadc",
  auburn: "2f120e 572623 ffa060 d45041 7effcb",
} as const;
export const PALETTE_IDS = [
  "cyberpunk",
  "solar-noir",
  "jade-circuit",
  "ultraviolet",
  "glacial-forge",
  "crimson-protocol",
  "acid-matrix",
  "cobalt-gold",
  "ember-rose",
  "monochrome-chrome",
  "sunset-synth",
  "bioluminescent",
  ...(Object.keys(INKS) as (keyof typeof INKS)[]),
] as const;

export const FINISHES = [
  "holographic",
  "prismatic",
  "gold",
  "silver",
  "cosmos",
  "shattered-glass",
  "etched",
  "midnight",
] as const;
export type Finish = (typeof FINISHES)[number];
export function finishOf(hero: Hero): Finish {
  return hero.finish ?? FINISHES[(hero.seed >>> 16) % FINISHES.length];
}
export function artFor(seed: number) {
  return {
    motif: MOTIFS[(seed >>> 0) % MOTIFS.length],
    palette: PALETTE_IDS[(seed >>> 8) % PALETTE_IDS.length],
  };
}
export function reroll(hero: Hero, nonce: number): Hero {
  const edition = createHash("sha256")
    .update("remix/" + hero.edition + "/" + nonce)
    .digest("hex")
    .slice(0, 8)
    .toUpperCase();
  const seed = parseInt(edition, 16);
  const art = artFor(seed);
  if (art.motif === hero.motif) art.motif = MOTIFS[(MOTIFS.indexOf(hero.motif) + 1) % MOTIFS.length];
  if (art.palette === hero.palette)
    art.palette = PALETTE_IDS[(PALETTE_IDS.indexOf(hero.palette) + 1) % PALETTE_IDS.length];
  return { ...hero, ...art, seed, edition };
}

type Color = readonly [number, number, number];
export const glints: Record<Finish, [Color, Color, Color, Color]> = {
  holographic: [
    [166, 148, 214],
    [110, 204, 212],
    [235, 190, 118],
    [242, 118, 108],
  ],
  prismatic: [
    [246, 65, 156],
    [64, 240, 255],
    [255, 235, 92],
    [146, 68, 255],
  ],
  gold: [
    [130, 63, 8],
    [245, 175, 42],
    [255, 252, 181],
    [225, 139, 33],
  ],
  silver: [
    [99, 116, 140],
    [206, 232, 250],
    [255, 255, 255],
    [175, 183, 209],
  ],
  cosmos: [
    [64, 40, 130],
    [130, 101, 253],
    [235, 241, 255],
    [74, 153, 234],
  ],
  "shattered-glass": [
    [186, 248, 255],
    [110, 175, 255],
    [250, 232, 255],
    [88, 247, 228],
  ],
  etched: [
    [102, 122, 111],
    [191, 217, 177],
    [232, 245, 230],
    [98, 140, 124],
  ],
  midnight: [
    [10, 16, 30],
    [45, 64, 100],
    [131, 149, 199],
    [47, 48, 82],
  ],
};
