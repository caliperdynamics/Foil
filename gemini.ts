import { readdirSync } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { createReadStream } from "node:fs";

type Message = {
  id: string; timestamp: string; type: string;
  content?: string | (string | { text?: string })[];
  tokens?: { total?: number; input?: number; output?: number; cached?: number };
  toolCalls?: unknown[];
};

// Match only top-level chats. The same tmp directory can contain unrelated
// project files, internal state and nested subagent conversations.
export function geminiFiles(root: string) {
  function list(dir: string) {
    try { return readdirSync(dir, { withFileTypes: true }); }
    catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw e;
    }
  }
  return list(root).filter(p => p.isDirectory()).flatMap(p => {
    const dir = join(root, p.name, "chats");
    return list(dir).filter(f => f.isFile() && /^session-.*\.jsonl?$/.test(f.name)).map(f => join(dir, f.name));
  });
}

export async function readGemini(filePath: string) {
  const { mtimeMs, size } = await stat(filePath);
  let id = filePath;
  const messages = new Map<string, Message>();
  function record(m: Message) {
    if (typeof m?.id === "string") messages.set(m.id, m);
  }
  function checkpoint(data: { messages?: Message[]; sessionId?: string }) {
    if (typeof data?.sessionId === "string") id = data.sessionId;
    if (Array.isArray(data?.messages)) {
      messages.clear();
      data.messages.forEach(record);
    }
  }
  if (filePath.endsWith(".json")) {
    const text = await readFile(filePath, "utf8");
    try { checkpoint(JSON.parse(text)); } catch (e) { if (!(e instanceof SyntaxError)) throw e; }
  } else {
    const input = createReadStream(filePath);
    try {
      for await (const line of createInterface({ input, crlfDelay: Infinity })) {
        let row;
        try { row = JSON.parse(line); } catch { continue; }
        if (!row) continue;
        checkpoint(row.$set ?? row);
        if (row.$patch) {
          const patch = row.$patch;
          if (Array.isArray(patch.removeIds)) for (const key of patch.removeIds) messages.delete(key);
          const updates = Array.isArray(patch.updates) ? patch.updates : [patch];
          for (const update of updates) {
            const m = messages.get(update?.id);
            if (m && update.content !== undefined) m.content = update.content;
          }
        } else if (row.$rewindTo && messages.has(row.$rewindTo)) {
          let remove = false;
          for (const key of messages.keys()) {
            if (remove) messages.delete(key);
            if (key === row.$rewindTo) remove = true;
          }
        } else record(row);
      }
    } finally { input.destroy(); }
  }
  return { file: { filePath, mtimeMs, size }, id, messages: messages.values() };
}
