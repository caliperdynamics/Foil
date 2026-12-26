import { stripVTControlCharacters } from "node:util";

// Matches ANSI CSI/OSC escape sequences so we can preserve colors while measuring/truncating text.
const ANSI_RE = /\x1b(?:\[[0-?]*[ -/]*[@-~]|\][^\x07\x1b]*(?:\x07|\x1b\\)|[@-Z\\-_])/g;

function charWidth(cp: number): number {
  if (cp <= 0x1f || (cp >= 0x7f && cp <= 0x9f)) return 0;
  // Common combining marks & variation selectors
  if (
    (cp >= 0x0300 && cp <= 0x036f) ||
    (cp >= 0x1ab0 && cp <= 0x1aff) ||
    (cp >= 0x200b && cp <= 0x200f) ||
    (cp >= 0xfe00 && cp <= 0xfe0f)
  ) {
    return 0;
  }
  // Wide CJK / fullwidth / emoji blocks
  if (
    cp >= 0x1100 &&
    (cp <= 0x115f ||
      cp === 0x2329 ||
      cp === 0x232a ||
      (cp >= 0x2e80 && cp <= 0xa4cf && cp !== 0x303f) ||
      (cp >= 0xac00 && cp <= 0xd7a3) ||
      (cp >= 0xf900 && cp <= 0xfaff) ||
      (cp >= 0xfe10 && cp <= 0xfe19) ||
      (cp >= 0xfe30 && cp <= 0xfe6f) ||
      (cp >= 0xff00 && cp <= 0xff60) ||
      (cp >= 0xffe0 && cp <= 0xffe6) ||
      (cp >= 0x1f300 && cp <= 0x1faff) ||
      (cp >= 0x20000 && cp <= 0x3fffd))
  ) {
    return 2;
  }
  return 1;
}

export function visibleWidth(text: string): number {
  const plain = stripVTControlCharacters(text);
  let width = 0;
  for (const ch of plain) {
    width += charWidth(ch.codePointAt(0) ?? 0);
  }
  return width;
}

export function truncateToWidth(text: string, maxWidth: number, ellipsis = "…"): string {
  if (maxWidth <= 0) return "";
  if (visibleWidth(text) <= maxWidth) return text;

  const ellW = visibleWidth(ellipsis);
  const budget = Math.max(0, maxWidth - ellW);
  let out = "";
  let col = 0;
  let sawAnsi = false;
  let i = 0;

  while (i < text.length) {
    if (text[i] === "\x1b") {
      ANSI_RE.lastIndex = i;
      const m = ANSI_RE.exec(text);
      if (m && m.index === i) {
        out += m[0];
        sawAnsi = true;
        i += m[0].length;
        continue;
      }
    }
    const cp = text.codePointAt(i)!;
    const ch = String.fromCodePoint(cp);
    const w = charWidth(cp);
    if (col + w > budget) break;
    out += ch;
    col += w;
    i += ch.length;
  }

  return out + (ellW <= maxWidth ? ellipsis : "") + (sawAnsi ? "\x1b[0m" : "");
}

export function wrapTextWithAnsi(text: string, maxWidth: number): string[] {
  const limit = Math.max(1, maxWidth);
  const leadingAnsi = text.match(/^((?:\x1b\[[0-?]*[ -/]*[@-~])+)/)?.[1] ?? "";
  const trailingReset = leadingAnsi ? "\x1b[0m" : "";
  const plain = stripVTControlCharacters(text);

  const paragraphs = plain.split(/\r?\n/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (!words.length) {
      lines.push("");
      continue;
    }
    let cur = "";
    let curW = 0;
    for (const word of words) {
      const wW = visibleWidth(word);
      if (!cur) {
        if (wW <= limit) {
          cur = word;
          curW = wW;
        } else {
          // Hard-split single overlong token
          let chunk = "";
          let chunkW = 0;
          for (const ch of word) {
            const cw = charWidth(ch.codePointAt(0) ?? 0);
            if (chunkW + cw > limit && chunk) {
              lines.push(leadingAnsi + chunk + trailingReset);
              chunk = ch;
              chunkW = cw;
            } else {
              chunk += ch;
              chunkW += cw;
            }
          }
          cur = chunk;
          curW = chunkW;
        }
      } else if (curW + 1 + wW <= limit) {
        cur += " " + word;
        curW += 1 + wW;
      } else {
        lines.push(leadingAnsi + cur + trailingReset);
        cur = word;
        curW = wW;
      }
    }
    if (cur) lines.push(leadingAnsi + cur + trailingReset);
  }
  return lines.length ? lines : [""];
}

const LOCK_MASK = 64 | 128; // Caps Lock + Num Lock
const CTRL_MOD = 4;

export function isKeyRelease(data: string): boolean {
  if (!data || data.includes("\x1b[200~")) return false;
  return (
    data.includes(":3u") ||
    data.includes(":3~") ||
    data.includes(":3A") ||
    data.includes(":3B") ||
    data.includes(":3C") ||
    data.includes(":3D") ||
    data.includes(":3H") ||
    data.includes(":3F")
  );
}

interface ParsedKittyKey {
  codepoint: number;
  modifier: number;
  eventType: number; // 1=press, 2=repeat, 3=release
}

function parseKittyKey(data: string): ParsedKittyKey | null {
  const csiU = data.match(/^\x1b\[(\d+)(?::\d*)?(?::\d+)?(?:;(\d+))?(?::(\d+))?u$/);
  if (csiU) {
    const codepoint = parseInt(csiU[1], 10);
    const modValue = csiU[2] ? parseInt(csiU[2], 10) : 1;
    const eventType = csiU[3] ? parseInt(csiU[3], 10) : 1;
    return { codepoint, modifier: (modValue - 1) & ~LOCK_MASK, eventType };
  }
  const arrow = data.match(/^\x1b\[1;(\d+)(?::(\d+))?([ABCD])$/);
  if (arrow) {
    const modValue = parseInt(arrow[1], 10);
    const eventType = arrow[2] ? parseInt(arrow[2], 10) : 1;
    const map: Record<string, number> = { A: -1, B: -2, C: -3, D: -4 };
    return { codepoint: map[arrow[3]], modifier: (modValue - 1) & ~LOCK_MASK, eventType };
  }
  return null;
}

/**
 * Decodes a single printable ASCII character from either raw input ("p")
 * or a Kitty CSI-u sequence ("\x1b[112;1:1u"). Returns "" for releases or non-char keys.
 */
export function decodeKeyChar(data: string): string {
  if (!data || isKeyRelease(data)) return "";
  if (data.length === 1 && data >= " " && data <= "~") return data;
  const k = parseKittyKey(data);
  if (!k || k.eventType === 3) return "";
  // Allow unmodified or Shift-only printable ASCII
  if ((k.modifier & ~1) !== 0) return "";
  if (k.codepoint >= 32 && k.codepoint <= 126) {
    const ch = String.fromCharCode(k.codepoint);
    return (k.modifier & 1) ? ch.toUpperCase() : ch;
  }
  return "";
}

export function matchesKey(data: string, keyName: string): boolean {
  if (!data || isKeyRelease(data)) return false;
  const k = parseKittyKey(data);

  switch (keyName) {
    case "escape":
      return data === "\x1b" || (k !== null && k.codepoint === 27 && k.modifier === 0);
    case "ctrl+c":
      return data === "\x03" || (k !== null && (k.codepoint === 99 || k.codepoint === 67) && k.modifier === CTRL_MOD);
    case "enter":
      return (
        data === "\r" ||
        data === "\n" ||
        (k !== null && (k.codepoint === 13 || k.codepoint === 57414) && k.modifier === 0)
      );
    case "space":
      return data === " " || (k !== null && k.codepoint === 32 && k.modifier === 0);
    case "tab":
      return data === "\t" || (k !== null && k.codepoint === 9 && k.modifier === 0);
    case "backspace":
      return data === "\x7f" || data === "\x08" || (k !== null && k.codepoint === 127 && k.modifier === 0);
    case "up":
      return (
        data === "\x1b[A" ||
        data === "\x1bOA" ||
        (k !== null && (k.codepoint === -1 || k.codepoint === 57419) && k.modifier === 0)
      );
    case "down":
      return (
        data === "\x1b[B" ||
        data === "\x1bOB" ||
        (k !== null && (k.codepoint === -2 || k.codepoint === 57420) && k.modifier === 0)
      );
    case "right":
      return (
        data === "\x1b[C" ||
        data === "\x1bOC" ||
        (k !== null && (k.codepoint === -3 || k.codepoint === 57418) && k.modifier === 0)
      );
    case "left":
      return (
        data === "\x1b[D" ||
        data === "\x1bOD" ||
        (k !== null && (k.codepoint === -4 || k.codepoint === 57417) && k.modifier === 0)
      );
    default:
      return data === keyName || decodeKeyChar(data) === keyName;
  }
}
