// Keep the Pi entry point in TypeScript. npm packages need JavaScript for
// standalone Node because Node does not strip types inside node_modules.
import { cpSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";

mkdirSync("dist", { recursive: true });
for (const file of readdirSync(".")) {
  if (file.endsWith(".ts")) {
    writeFileSync("dist/" + file.replace(/\.ts$/, ".js"), stripTypeScriptTypes(readFileSync(file, "utf8")));
  }
}
cpSync("fonts", "dist/fonts", { recursive: true });
