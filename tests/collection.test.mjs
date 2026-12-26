import { test } from "node:test";
import assert from "node:assert/strict";
import { stripVTControlCharacters as plain } from "node:util";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { artFor, FINISHES, MOTIFS, PALETTE_IDS } from "../dist/collection.js";
import { renderField, renderBackField } from "../dist/avatar.js";
import { character } from "../dist/character.js";
import extension from "../dist/index.js";

const hero = { motif: "horizon", seed: 1243, palette: "jade-circuit" };
test("all collectible motifs, layouts, finishes and back designs are reproducible", () => {
  assert.equal(MOTIFS.length, 36);
  assert.equal(PALETTE_IDS.length, 32);
  const hash = (grid) => Buffer.from(grid.buffer).toString("base64");
  const subjects = new Set(MOTIFS.map((motif) => hash(renderField({ ...hero, motif }, 72, 100))));
  assert.equal(subjects.size, 36);
  const treatments = new Set(FINISHES.map((finish) => hash(renderField({ ...hero, finish }, 72, 100))));
  assert.equal(treatments.size, 8);
  const layouts = new Set();
  for (let mode = 0; mode < 6; mode++) {
    const h = { ...hero, seed: mode * 1048576 + 91, finish: "holographic" };
    const image = renderField(h, 72, 100);
    assert.deepEqual(image, renderField(h, 72, 100));
    layouts.add(hash(image));
    assert.equal(renderBackField(h, 72, 100).length, 7200);
  }
  assert.equal(layouts.size, 6);
});
test("one archetype reaches the full collection", () => {
  const motifs = new Set(),
    palettes = new Set();
  for (let i = 0; i < 2048; i++) {
    const card = character(
      { scopeLabel: "2026", prompts: [{ ts: i, words: 12, calls: 2 }], longestStreak: 1 },
      { kind: 0, attributes: [25, 30, 40, 50].map((value) => ({ value })) },
    );
    assert.equal(card.personality, "Systems Logician");
    assert.equal(card.motif, artFor(card.seed).motif);
    motifs.add(card.motif);
    palettes.add(card.palette);
  }
  assert.equal(motifs.size, 36);
  assert.equal(palettes.size, 32);
});
test("Pi picker previews, cancels and applies without changing edition", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "foil-picker-"));
  const previous = process.env.PI_CODING_AGENT_DIR;
  process.env.PI_CODING_AGENT_DIR = dir;
  t.after(() => {
    if (previous === undefined) delete process.env.PI_CODING_AGENT_DIR;
    else process.env.PI_CODING_AGENT_DIR = previous;
    rmSync(dir, { recursive: true, force: true });
  });
  mkdirSync(join(dir, "sessions"));
  writeFileSync(
    join(dir, "sessions", "test.jsonl"),
    JSON.stringify({
      type: "message",
      timestamp: new Date().toISOString(),
      message: { role: "user", content: "Why?" },
    }) + "\n",
  );
  let handler;
  extension({
    registerCommand: (_, cmd) => {
      handler = cmd.handler;
    },
  });
  let ran = false;
  await handler("", {
    hasUI: true,
    ui: {
      custom: async (make) => {
        const deck = make({ requestRender() {} }, { fg: (_, s) => s }, null, () => {});
        try {
          await new Promise((r) => setImmediate(r));
          const render = () => deck.render(72).map(plain);
          const original = render();
          const before = original[0];
          deck.handleInput("f");
          deck.handleInput("\x1b[C");
          const after = render()[0];
          assert.notEqual(before, after);
          deck.handleInput("\x1b");
          assert.equal(render()[0], before);
          deck.handleInput("f");
          deck.handleInput("\x1b[C");
          deck.handleInput("\r");
          assert.equal(render()[0], after);
          assert.equal(render().at(-2), original.at(-2));
          ran = true;
        } finally {
          deck.dispose();
        }
      },
    },
  });
  assert.ok(ran);
});
