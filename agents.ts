import { geminiFiles, readGemini } from "./gemini.js";
import { createReadStream, readdirSync, existsSync } from "node:fs";
import { createInterface } from "node:readline";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import {
  aggregateWrappedSnapshot, collectJsonlFiles, excerpt, parseSessionFile, resolveAgentDir,
} from "./analyzer.js";
import type { CachedSession, CachedPrompt, TokenUsage } from "./types.js";

export const agents = ["pi", "omp", "codex", "claude", "gemini", "antigravity"] as const;
export type Agent = typeof agents[number];

function roots(agent: Agent, home: string, env: NodeJS.ProcessEnv) {
  if (agent === "antigravity") {
    return ["antigravity", "antigravity-cli"].map(app => join(home, ".gemini", app, "brain"));
  }
  if (agent === "codex") {
    const base = env.CODEX_HOME || join(home, ".codex");
    return [join(base, "sessions"), join(base, "archived_sessions")];
  }
  if (agent === "gemini") return [join(env.GEMINI_CLI_HOME || home, ".gemini", "tmp")];
  if (agent === "claude") return [join(env.CLAUDE_CONFIG_DIR || join(home, ".claude"), "projects")];
  const override = agent === "pi"
    ? { PI_CONFIG_DIR: env.PI_CONFIG_DIR, PI_CODING_AGENT_DIR: env.PI_CODING_AGENT_DIR }
    : { OMP_CONFIG_DIR: env.OMP_CONFIG_DIR };
  const base = Object.values(override).some(Boolean)
    ? resolveAgentDir({ home, env: override })
    : join(home, "." + agent, "agent");
  return [join(base, "sessions")];
}

const zero = (): TokenUsage => ({ input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 });
const amount = (n: unknown) => typeof n === "number" && Number.isSafeInteger(n) && n > 0 ? n : 0;

function prompt(ts: number, raw: string, followUp: boolean): CachedPrompt {
  const text = excerpt(raw);
  return { ts, text, words: raw.trim().split(/\s+/).length, calls: 0, followUp };
}

function blankSession(file: ReturnType<typeof collectJsonlFiles>[number], agent: Agent, year: number): CachedSession {
  return {
    ...file, id: basename(file.filePath), project: agent, title: "", years: [year],
    firstTs: 0, lastTs: 0, assistantTurns: 0, toolCalls: 0, toolErrors: 0,
    compactions: 0, generationMs: 0, tokens: zero(), models: {}, prompts: [],
  };
}

async function geminiSession(path: string, year: number) {
  const { file, id, messages } = await readGemini(path);
  const s = blankSession(file, "gemini", year);
  s.id = id;
  for (const m of messages) {
    const ts = Date.parse(m.timestamp);
    if (new Date(ts).getFullYear() !== year) continue;
    if (m.type === "user") {
      const text = Array.isArray(m.content)
        ? m.content.map(c => typeof c === "string" ? c : c?.text).join(" ")
        : m.content;
      if (typeof text === "string" && text.trim()) s.prompts.push(prompt(ts, text, s.prompts.length > 0));
    } else if (m.type === "gemini") {
      s.assistantTurns++;
      const calls = Array.isArray(m.toolCalls) ? m.toolCalls.length : 0;
      s.toolCalls += calls;
      const last = s.prompts.at(-1);
      if (last) last.calls += calls;
      s.tokens.total += amount(m.tokens?.total);
      s.tokens.input += amount(m.tokens?.input);
      s.tokens.output += amount(m.tokens?.output);
      s.tokens.cacheRead += amount(m.tokens?.cached);
    }
  }
  s.firstTs = s.prompts[0]?.ts ?? 0;
  s.lastTs = s.prompts.at(-1)?.ts ?? 0;
  return s;
}

// Only consume human turns, tool counts and usage. Never forward tool output or
// session metadata into the card profile. Keep the latest cumulative counters
// even before Jan 1 so the first in-year Codex event contributes only its delta.
async function readLog(agent: "codex" | "claude", file: ReturnType<typeof collectJsonlFiles>[number], year: number) {
  const s = blankSession(file, agent, year);
  const seen = new Set<string>();
  const responses = new Map<string, TokenUsage>();
  const fallback: CachedPrompt[] = [];
  let previous = zero();
  let humanEvents = false;
  const input = createReadStream(file.filePath);
  const lines = createInterface({ input, crlfDelay: Infinity });
  try {
    for await (const line of lines) {
      let row;
      try { row = JSON.parse(line); } catch { continue; } // Including an unfinished final line.
      if (!row || typeof row !== "object") continue;
      const ts = Date.parse(row.timestamp);
      const inYear = new Date(ts).getFullYear() === year;
      const add = (value: unknown, list = s.prompts) => {
        if (inYear && typeof value === "string" && value.trim()) list.push(prompt(ts, value, list.length > 0));
      };
      const call = () => {
        s.toolCalls++;
        const last = s.prompts.at(-1) ?? fallback.at(-1);
        if (last) last.calls++;
      };
      if (agent === "codex") {
        const p = row.payload;
        if (!p) continue;
        if (row.type === "session_meta") {
          if (p.source?.subagent || p.source === "subagent") return;
          if (typeof p.id === "string") s.id = p.id;
        } else if (row.type === "event_msg" && p.type === "user_message") {
          humanEvents = true;
          add(p.message);
        } else if (row.type === "event_msg" && p.type === "token_count") {
          const u = p.info?.total_token_usage;
          if (!u || typeof u.total_tokens !== "number") continue;
          const current = { input: amount(u.input_tokens), output: amount(u.output_tokens),
            cacheRead: amount(u.cached_input_tokens), cacheWrite: 0, total: amount(u.total_tokens) };
          if (inYear) {
            for (const k of Object.keys(current) as (keyof TokenUsage)[]) {
              s.tokens[k] += Math.max(0, current[k] - previous[k]);
            }
          }
          previous = current;
        } else if (inYear && row.type === "response_item") {
          if (p.type === "message" && p.role === "user" && !humanEvents && Array.isArray(p.content)) {
            const text = p.content.filter((c: any) => c?.type === "input_text").map((c: any) => c.text).join("\n");
            if (!/^\s*(?:<|# AGENTS\.md instructions)/.test(text)) add(text, fallback);
          }
          if (p.type === "message" && p.role === "assistant") s.assistantTurns++;
          if (p.type === "function_call" || p.type === "custom_tool_call") call();
        }
        continue;
      }
      if (row.isSidechain || row.isMeta || !inYear) continue;
      if (typeof row.sessionId === "string") s.id = row.sessionId;
      if (row.uuid && seen.has(row.uuid)) continue;
      if (row.uuid) seen.add(row.uuid);
      const msg = row.message;
      if (!msg) continue;
      const blocks: Array<{ type?: string; text?: string; is_error?: boolean }> = Array.isArray(msg.content) ? msg.content : [];
      if (row.type === "user") {
        if (blocks.some(b => b?.type === "tool_result")) {
          s.toolErrors += blocks.filter(b => b?.type === "tool_result" && b.is_error).length;
          continue;
        }
        const text = typeof msg.content === "string" ? msg.content :
          blocks.filter(b => b?.type === "text").map(b => b.text).join("\n");
        if (!/^\s*<(?:local-command|command-|system-reminder|task-notification)/.test(text)) add(text);
      } else if (row.type === "assistant") {
        for (const b of blocks) if (b?.type === "tool_use") call();
        // Claude can emit multiple content blocks with one response ID.
        const key = msg.id || row.requestId || row.uuid || String(responses.size);
        const u = msg.usage;
        if (!u && responses.has(key)) continue;
        const input = amount(u?.input_tokens), output = amount(u?.output_tokens);
        const cacheRead = amount(u?.cache_read_input_tokens), cacheWrite = amount(u?.cache_creation_input_tokens);
        responses.set(key, { input, output, cacheRead, cacheWrite, total: input + output + cacheRead + cacheWrite });
      }
    }
  } finally {
    lines.close();
    input.destroy();
  }
  if (!humanEvents && agent === "codex") s.prompts = fallback;
  if (!s.prompts.length) return;
  s.firstTs = s.prompts[0].ts;
  s.lastTs = s.prompts.at(-1)!.ts;
  if (agent === "claude") {
    s.assistantTurns = responses.size;
    for (const usage of responses.values()) {
      for (const key of Object.keys(usage) as (keyof TokenUsage)[]) s.tokens[key] += usage[key];
    }
  }
  return s;
}

// Both Antigravity surfaces can record the same indexed steps. Keep only the
// fields needed for a card. Full transcripts supersede truncated copies.
async function* antigravitySessions(root: string, year: number) {
  if (!existsSync(root)) return;
  for (const dir of readdirSync(root, { withFileTypes: true })) {
    if (!dir.isDirectory()) continue;
    const base = join(root, dir.name, ".system_generated", "logs");
    const steps = new Map<number, { user?: CachedPrompt; calls: number; total: number }>();
    for (const name of ["transcript.jsonl", "transcript_full.jsonl"]) {
      const path = join(base, name);
      if (!existsSync(path)) continue;
      const stream = createReadStream(path);
      try {
        for await (const line of createInterface({ input: stream, crlfDelay: Infinity })) {
          let row;
          try { row = JSON.parse(line); } catch { continue; }
          if (!Number.isSafeInteger(row?.step_index)) continue;
          const ts = Date.parse(row.created_at);
          if (new Date(ts).getFullYear() !== year) continue;
          if (row.type === "USER_INPUT" && typeof row.content === "string" && row.content.trim()) {
            steps.set(row.step_index, { user: prompt(ts,row.content,false), calls:0, total:0 });
          } else if (row.type === "PLANNER_RESPONSE") {
            const calls = Array.isArray(row.tool_calls) ? row.tool_calls.length : 0;
            const total = amount(row.total_tokens) || amount(row.input_tokens) + amount(row.output_tokens);
            steps.set(row.step_index, { calls, total });
          }
        }
      } finally { stream.destroy(); }
    }
    const session = blankSession({filePath:base,mtimeMs:0,size:0}, "antigravity",year);
    session.id = dir.name;
    for (const [,step] of [...steps].sort(([a],[b])=>a-b)) {
      if (step.user) {
        step.user.followUp = session.prompts.length > 0;
        session.prompts.push(step.user);
      } else {
        session.assistantTurns++;
        session.tokens.total += step.total;
        session.toolCalls += step.calls;
        const last = session.prompts.at(-1);
        if (last) last.calls += step.calls;
      }
    }
    if (session.prompts.length) {
      session.firstTs = session.prompts[0].ts;
      session.lastTs = session.prompts.at(-1)!.ts;
      yield session;
    }
  }
}

export async function analyzeAgents(selected: readonly Agent[], year: number, home = homedir(), env = process.env) {
  const start = performance.now();
  const sessions = new Map<string, CachedSession>();
  let totalFiles = 0;
  for (const agent of selected) {
    for (const root of roots(agent, home, env)) {
      function include(s: CachedSession) {
        const id = agent + ":" + s.id;
        if ((sessions.get(id)?.prompts.length ?? -1) < s.prompts.length) sessions.set(id, { ...s, id });
      }
      if (agent === "pi" || agent === "omp") {
        for (const file of collectJsonlFiles(root)) {
          totalFiles++;
          const session = await parseSessionFile(file.filePath, file.mtimeMs, file.size, year);
          if (session) include(session);
        }
      } else if (agent === "antigravity") {
        for await (const session of antigravitySessions(root, year)) {
          totalFiles++;
          include(session);
        }
      } else if (agent === "gemini") {
        for (const file of geminiFiles(root)) {
          totalFiles++;
          include(await geminiSession(file, year));
        }
      } else {
        for (const file of collectJsonlFiles(root)) {
          if (agent === "claude" && /[\\/]subagents[\\/]|[\\/]agent-[^/]+\.jsonl$/.test(file.filePath)) continue;
          totalFiles++;
          const session = await readLog(agent, file, year);
          if (session) include(session);
        }
      }
    }
  }
  const stats = aggregateWrappedSnapshot({
    sessions: [...sessions.values()], availableYears: [year], totalFiles,
    filesParsed: totalFiles, scanMs: performance.now() - start, cacheHits: 0, filesSkippedByScope: 0,
  }, { year });
  return stats;
}
