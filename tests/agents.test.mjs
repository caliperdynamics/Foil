import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { analyzeAgents, agents } from "../dist/agents.js";

function sample(t) {
  const home = mkdtempSync(join(tmpdir(), "foil-test-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  function log(path, rows) {
    const file = join(home, path + ".jsonl");
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, rows.map(r => JSON.stringify({ timestamp: "2026-04-01T12:00:00", ...r })).join("\n") + "\n{");
  }
  const usage = n => ({ type: "event_msg", payload: { type: "token_count", info: { total_token_usage: { total_tokens: n } } } });
  const codex = [
    { type: "session_meta", payload: { id: "same" } },
    { ...usage(500), timestamp: "2025-12-31T23:59:59" },
    { type: "response_item", payload: { type: "message", role: "user", content: [{ type: "input_text", text: "duplicate" }] } },
    { type: "event_msg", payload: { type: "user_message", message: "why sample-private?" } },
    { type: "response_item", payload: { type: "function_call" } },
    usage(520), usage(520), usage(550),
  ];
  log(".codex/sessions/2026/04/01/rollout-test", codex);
  log(".codex/archived_sessions/duplicate", codex);
  log(".codex/sessions/sub", [{ type:"session_meta", payload:{source:{subagent:{}}} }, codex[3]]);
  const assistant = output_tokens => ({ type: "assistant", message: { id: "part", usage: { input_tokens: 7, output_tokens, cache_read_input_tokens: 3 } } });
  log(".claude/projects/test/main", [
    { type: "user", sessionId: "same", message: { content: [{ type: "text", text: "only fix this" }] } },
    { type: "user", message: { content: [{ type: "tool_result", content: "ignore" }] } },
    { type: "user", isMeta: true, message: { content: "internal" } },
    assistant(1), assistant(5),
  ]);
  log(".gemini/tmp/demo/chats/session-one", [
    { sessionId: "same" },
    { id: "1", type: "user", content: [{ text: "What is this?" }] },
    { id: "2", type: "gemini", tokens: {total: 12}, toolCalls: [{id: "tool"}] },
  ]);
  for (const source of ["pi","omp"]) log("." + source + "/agent/sessions/test", [
    {type:"session",id:"same"},
    {type:"message",timestamp:"2025-10-10T12:00:00",message:{role:"assistant",usage:{totalTokens:1000}}},
    {type:"message",message:{role:"user", content:"Check this."}},
  ]);
  return { home, log, cli: (args, input) => spawnSync(process.execPath, ["cli.mjs", ...args], {
    env: { HOME: home, PATH: process.env.PATH }, input, encoding:"utf8",
  }) };
}

test("all agents share one calendar and keep separate session identities", async t => {
  const {home} = sample(t);
  const stats = await analyzeAgents(agents, 2026, home, {});
  assert.equal(stats.sessions, 5);
  assert.equal(stats.activeDays, 1);
  assert.equal(stats.prompts.length, 5);
  assert.equal(stats.metadata.tokens.total, 77);
  assert.equal(stats.metadata.toolCalls, 2);
  assert.equal(stats.metadata.assistantTurns, 2);
});
test("summary omits private text and refuses ambiguous sources and empty years", t => {
  const {cli} = sample(t);
  const result = cli(["--all","--summary","--year","2026"]);
  assert.equal(result.status, 0, result.stderr);
  assert.doesNotMatch(result.stdout,/sample-private|only fix this/);
  assert.deepEqual(JSON.parse(result.stdout).promptsByAgent, {pi:1,omp:1,codex:1,claude:1,gemini:1,antigravity:0});
  assert.equal(cli(["--all","--agent","codex"]).status, 1);
  assert.equal(cli(["--agent","claude","--year","2020"]).status, 1);
});
test("skill installs are explicit and never overwrite existing skills", t => {
  const {cli,home} = sample(t);
  assert.equal(cli(["install-skill","gemini"]).status, 0);
  assert.match(readFileSync(join(home, ".gemini/commands/foil.toml"), "utf8"), /foil --agent gemini/);
  for (const host of ["codex","claude"]) {
    assert.equal(cli(["install-skill",host]).status, 0);
    const dest = join(home,host === "claude" ? ".claude" : ".agents","skills/foil/SKILL.md");
    assert.ok(readFileSync(dest,"utf8").includes("foil --agent " + host));
    assert.equal(cli(["install-skill",host]).status, 0);
    writeFileSync(dest, "custom skill");
    assert.equal(cli(["install-skill",host]).status, 1);
    assert.equal(readFileSync(dest,"utf8"),"custom skill");
  }
});
test("Codex design renders a genuine spread", t => {
  const {cli, home} = sample(t);
  const result = cli(["--agent","codex","--year","2026","--design","--format","png","--out",home],
    JSON.stringify({ archetype:"Test Pilot",description:"You ask why.",motif:"prism" }));
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout,/Test Pilot/);
  const png = readFileSync(result.stdout.trim().split("\n").at(-1));
  assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)], [2280,1620]);
});

test("CLI defaults to video and uses the Foil filename", t => {
  const {cli, home} = sample(t);
  const result = cli(["--agent","codex","--year","2026","--out",home]);
  assert.equal(result.status, 0, result.stderr);
  const path = result.stdout.trim().split("\n").at(-1);
  assert.match(path, /[/\\]foil-[A-F0-9]{8}\.(mp4|gif)$/);
  assert.ok(readFileSync(path).length > 1000);
});

test("card shows the exact token count with complete labels", async t => {
  const {home} = sample(t);
  const {buildSpreadSvg} = await import("../dist/export.js");
  const {buildFallbackStory} = await import("../dist/story.js");
  const stats = await analyzeAgents(agents,2026,home,{});
  const {hero} = buildFallbackStory(stats);
  stats.sessions = 479;
  stats.activeDays = 70;
  stats.prompts.length = 4016;
  stats.metadata.tokens.total = 4178123456;
  const svg = buildSpreadSvg(stats,hero,false);
  assert.match(svg,/479 SESSIONS · 70 DAYS<\/tspan>/);
  assert.match(svg,/4,016 PROMPTS · 4,178,123,456 TOKENS<\/tspan>/);
  assert.ok(/>FOIL · [A-Z-]+ · 2026</.test(svg));
});

test("Antigravity merges indexed transcript steps and ignores duplicate desktop/CLI copies", t => {
  const {cli,log} = sample(t);
  const root = ".gemini/antigravity/brain/demo/.system_generated/logs/transcript";
  const step = { step_index:0, created_at:"2026-04-03T10:00:00Z", type:"USER_INPUT",content:"why sample-private?" };
  const reply = {step_index:1, created_at:step.created_at,type:"PLANNER_RESPONSE",input_tokens:100,output_tokens:45,tool_calls:[{}]};
  log(root,[step,reply]);
  log(root+"_full",[reply,step,reply]);
  log(root.replace("antigravity","antigravity-cli"),[step]);
  const result = cli(["--agent","antigravity","--summary","--year","2026"]);
  assert.equal(result.status,0,result.stderr);
  const stats=JSON.parse(result.stdout);
  assert.equal(stats.sessions,1);
  assert.equal(stats.prompts,1);
  assert.equal(stats.tokens,145);
  assert.equal(stats.toolCalls,1);
  assert.doesNotMatch(result.stdout,/sample-private/);
  assert.equal(cli(["install-skill","antigravity"]).status,0);
  assert.equal(cli(["install-skill","codex"]).status,0);
});

test("finish preview and re-export reuse only a cached design, without history", t => {
  const {home,cli}=sample(t);
  assert.equal(cli(["--list-finishes"]).stdout.trim().split("\n").length,8);
  assert.equal(cli(["--edition","../bad","--finish","gold"]).status,1);
  assert.equal(cli(["--all","--finish","fake"]).status,1);
  const preview=cli(["--agent","codex","--year","2026","--preview-finishes","--out",home]);
  assert.equal(preview.status,0,preview.stderr);
  const id=preview.stdout.match(/#([\dA-F]{8})/)[1];
  const cache=readFileSync(join(home,".cache/foil/editions-v1",id+".json"),"utf8");
  assert.doesNotMatch(cache,/sample-private|\.codex|topProjects|promptCount.*"prompts"/);
  rmSync(join(home,".codex"), {recursive:true});
  const gold=cli(["--edition",id,"--finish","gold","--format","png","--out",home]);
  assert.equal(gold.status,0,gold.stderr);
  assert.ok(gold.stdout.includes("#"+id+" · gold"));
  assert.ok(readFileSync(gold.stdout.trim().split("\n").at(-1)).length>1000);
  const other=cli(["--edition",id,"--reroll","--preview-finishes","--out",home]);
  assert.equal(other.status,0,other.stderr);
  assert.ok(!other.stdout.includes(id));
});
