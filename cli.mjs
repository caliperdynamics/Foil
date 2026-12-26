#!/usr/bin/env node
import { parseArgs } from "node:util";
import { homedir } from "node:os";
import { join } from "node:path";
import { constants, copyFileSync, mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { agents, analyzeAgents } from "./dist/agents.js";
import { buildFallbackStory } from "./dist/story.js";
import { applyCard } from "./dist/hybrid.js";
import { FINISHES, finishOf, reroll } from "./dist/collection.js";
import { saveCard, finishSheet, resolveExportDir } from "./dist/export.js";
import { saveCardVideo } from "./dist/video.js";

const help = `foil --agent pi|omp|codex|claude|antigravity|gemini  or  foil --all
  --year YYYY         Local calendar year (defaults to this year)
  --out DIR           Export folder (defaults to Downloads)
  --format png|video|both   Default video. Video falls back to GIF without FFmpeg.
  --summary           Print aggregate JSON without saving a card
  --design            Read a design JSON object from stdin
  --finish NAME       Choose a finish without changing the artwork
  --list-finishes     List available finishes
  --preview-finishes  Save a PNG comparison instead of rendering video
  --edition ID        Reuse a saved CLI card without scanning history
  --reroll            Change the artwork and edition, keeping the profile
  foil install-skill codex|claude|antigravity|gemini`;

async function run() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      agent: { type: "string" },
      all: { type: "boolean" },
      year: { type: "string" },
      format: { type: "string", default: "video" },
      out: { type: "string" },
      "list-finishes": { type: "boolean" },
      "preview-finishes": { type: "boolean" },
      finish: { type: "string" },
      edition: { type: "string" },
      reroll: { type: "boolean" },
      design: { type: "boolean" },
      summary: { type: "boolean" },
      help: { type: "boolean", short: "h" },
    },
  });
  if (values.help || process.argv.length === 2) return console.log(help);
  if (values["list-finishes"]) return console.log(FINISHES.join("\n"));
  if (values.finish !== undefined && !FINISHES.includes(values.finish))
    throw Error("Choose a finish from " + FINISHES.join(", "));
  if (positionals.length) {
    const [cmd, host] = positionals;
    if (
      positionals.length !== 2 ||
      cmd !== "install-skill" ||
      !["codex", "claude", "antigravity", "gemini"].includes(host)
    )
      throw Error(help);
    const home = homedir();
    const paths = {
      codex: join(home, ".agents", "skills", "foil"),
      antigravity: join(home, ".agents", "skills", "foil"),
      claude: join(process.env.CLAUDE_CONFIG_DIR || join(home, ".claude"), "skills", "foil"),
      gemini: join(process.env.GEMINI_CLI_HOME || home, ".gemini", "commands"),
    };
    const dir = paths[host];
    const name = host === "gemini" ? "foil.toml" : "SKILL.md";
    mkdirSync(dir, { recursive: true });
    const file = join(dir, name);
    const source =
      host === "gemini" ? "gemini/foil.toml" : (host === "antigravity" ? "codex" : host) + "/foil/SKILL.md";
    const bundled = new URL("./skills/" + source, import.meta.url);
    if (existsSync(file) && readFileSync(file).equals(readFileSync(bundled))) {
      return console.log("Already installed " + file);
    }
    copyFileSync(bundled, file, constants.COPYFILE_EXCL);
    console.log("Installed " + file);
    return;
  }
  if (
    !["png", "video", "both"].includes(values.format) ||
    (values.summary && (values.design || values["preview-finishes"] || values.reroll))
  )
    throw Error(help);
  if (values.edition !== undefined) {
    const id = values.edition.toUpperCase();
    if (
      !/^[0-9A-F]{8}$/.test(id) ||
      values.agent ||
      values.all ||
      values.year ||
      values.design ||
      values.summary
    )
      throw Error("Use --edition with just the eight-character ID and output options.");
    const file = join(cacheDir, id + ".json");
    if (!existsSync(file)) throw Error("No saved CLI edition " + id + " on this machine.");
    const { hero, stats, promptCount } = JSON.parse(readFileSync(file, "utf8"));
    if (hero.edition !== id || !Number.isSafeInteger(promptCount) || promptCount < 0)
      throw Error("Invalid saved edition");
    return output({ ...stats, prompts: { length: promptCount } }, hero, values);
  }
  if (values.all ? values.agent !== undefined : !agents.includes(values.agent)) throw Error(help);
  const year = Number(values.year ?? new Date().getFullYear());
  if (!Number.isInteger(year) || year < 1000 || year > 9999) throw Error(help);
  const selected = values.all ? agents : [values.agent];
  const stats = await analyzeAgents(selected, year);
  const local = buildFallbackStory(stats);
  if (!local.hero) throw Error("No local prompts found for " + selected.join(", ") + " in " + year + ".");
  const byAgent = Object.fromEntries(selected.map((a) => [a, 0]));
  for (const p of stats.prompts) byAgent[p.session.split(":")[0]]++;
  const summary = {
    year,
    prompts: stats.prompts.length,
    promptsByAgent: byAgent,
    sessions: stats.sessions,
    activeDays: stats.activeDays,
    longestStreak: stats.longestStreak,
    tokens: stats.metadata.tokens.total || null,
    toolCalls: stats.metadata.toolCalls,
    traits: local.hero.attributes,
    archetype: local.hero.personality,
  };
  if (values.summary) return console.log(JSON.stringify(summary, null, 2));
  let hero = local.hero;
  if (values.design) {
    if (process.stdin.isTTY) throw Error("Pipe a design JSON object to --design.");
    let raw = "";
    process.stdin.setEncoding("utf8");
    for await (const chunk of process.stdin) {
      raw += chunk;
      if (raw.length > 8192) throw Error("Design too long.");
    }
    const design = JSON.parse(raw);
    hero = applyCard(local, JSON.stringify({ ...design, art: local.hero.art })).hero;
  }
  return output(stats, hero, values);
}

// Store only the finished design and printed statistics, never the input logs,
// prompt samples, workspace paths or model credentials.
const cacheDir = join(homedir(), ".cache", "foil", "editions-v1");
async function output(stats, hero, values) {
  if (values.reroll) hero = reroll(hero, Math.floor(Math.random() * 0x100000000));
  if (values.finish) hero = { ...hero, finish: values.finish };
  const card = {
    hero,
    promptCount: stats.prompts.length,
    stats: {
      scopeLabel: stats.scopeLabel,
      sessions: stats.sessions,
      activeDays: stats.activeDays,
      metadata: { tokens: { total: stats.metadata?.tokens.total ?? 0 } },
    },
  };
  mkdirSync(cacheDir, { recursive: true, mode: 0o700 });
  const cacheFile = join(cacheDir, hero.edition + ".json");
  if (!existsSync(cacheFile)) writeFileSync(cacheFile, JSON.stringify(card), { mode: 0o600, flag: "wx" });
  console.log(hero.personality + " · " + stats.scopeLabel + " · #" + hero.edition + " · " + finishOf(hero));
  console.log(
    "Change finish: foil --edition " +
      hero.edition +
      " --finish " +
      (finishOf(hero) === "gold" ? "silver" : "gold"),
  );
  if (values["preview-finishes"]) {
    const dir = values.out || resolveExportDir();
    mkdirSync(dir, { recursive: true });
    const file = join(dir, "foil-" + hero.edition + "-finishes-" + Date.now() + ".png");
    writeFileSync(file, finishSheet(hero), { flag: "wx" });
    return console.log(file);
  }
  if (values.format !== "video") console.log(saveCard(stats, hero, values.out));
  if (values.format !== "png") console.log((await saveCardVideo(stats, hero, values.out)).path);
}
run().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
