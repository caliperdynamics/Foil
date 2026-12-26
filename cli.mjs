#!/usr/bin/env node
import { parseArgs } from "node:util";
import { homedir } from "node:os";
import { join } from "node:path";
import { constants, copyFileSync, mkdirSync } from "node:fs";
import { agents, analyzeAgents } from "./dist/agents.js";
import { buildFallbackStory } from "./dist/story.js";
import { applyCard } from "./dist/hybrid.js";
import { saveCard } from "./dist/export.js";
import { saveCardVideo } from "./dist/video.js";

const help = `foil --agent pi|omp|codex|claude|gemini  or  foil --all
  --year YYYY         Local calendar year (defaults to this year)
  --out DIR           Export folder (defaults to Downloads)
  --format png|video|both   Default video. Video falls back to GIF without FFmpeg.
  --summary           Print aggregate JSON without saving a card
  --design            Read a design JSON object from stdin
  foil install-skill codex|claude|gemini`;

async function run() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: {
    agent: { type: "string" }, all: { type: "boolean" }, year: { type: "string" },
    format: { type: "string", default: "video" }, out: { type: "string" },
    design: { type: "boolean" }, summary: { type: "boolean" }, help: { type: "boolean", short: "h" },
  }});
  if (values.help || process.argv.length === 2) return console.log(help);
  if (positionals.length) {
    const [cmd, host] = positionals;
    if (positionals.length !== 2 || cmd !== "install-skill" || !["codex", "claude", "gemini"].includes(host)) throw Error(help);
    const home = homedir();
    const paths = {
      codex: join(home, ".agents", "skills", "foil"),
      claude: join(process.env.CLAUDE_CONFIG_DIR || join(home, ".claude"), "skills", "foil"),
      gemini: join(process.env.GEMINI_CLI_HOME || home, ".gemini", "commands"),
    };
    const dir = paths[host];
    const name = host === "gemini" ? "foil.toml" : "SKILL.md";
    mkdirSync(dir, { recursive: true });
    const file = join(dir, name);
    const source = host === "gemini" ? "gemini/foil.toml" : host + "/foil/SKILL.md";
    copyFileSync(new URL("./skills/" + source, import.meta.url), file, constants.COPYFILE_EXCL);
    console.log("Installed " + file);
    return;
  }
  if (values.all ? values.agent !== undefined : !agents.includes(values.agent)) throw Error(help);
  const year = Number(values.year ?? new Date().getFullYear());
  if (!Number.isInteger(year) || year < 1000 || year > 9999 || !["png", "video", "both"].includes(values.format)
      || values.design && values.summary) throw Error(help);
  const selected = values.all ? agents : [values.agent];
  const stats = await analyzeAgents(selected, year);
  const local = buildFallbackStory(stats);
  if (!local.hero) throw Error("No local prompts found for " + selected.join(", ") + " in " + year + ".");
  const byAgent = Object.fromEntries(selected.map(a => [a, 0]));
  for (const p of stats.prompts) byAgent[p.session.split(":")[0]]++;
  const summary = { year, prompts: stats.prompts.length, promptsByAgent: byAgent,
    sessions: stats.sessions, activeDays: stats.activeDays, longestStreak: stats.longestStreak,
    tokens: stats.metadata.tokens.total || null, toolCalls: stats.metadata.toolCalls,
    traits: local.hero.attributes, archetype: local.hero.personality };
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
  console.log(hero.personality + " · " + year + " · " + stats.sessions + " sessions · " + stats.prompts.length + " prompts");
  if (values.format !== "video") console.log(saveCard(stats, hero, values.out));
  if (values.format !== "png") console.log((await saveCardVideo(stats, hero, values.out)).path);
}
run().catch(error => { console.error(error.message); process.exitCode = 1; });
