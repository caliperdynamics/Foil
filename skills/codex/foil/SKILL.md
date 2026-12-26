---
name: foil
description: Generate a collectible Foil trading card from Codex history only when the user explicitly requests a Foil card.
---

Run `foil --agent codex --summary`. Use `--all` in place of `--agent codex` only for an explicit combined card request. Include the same optional `--year YYYY` on both commands. If the CLI is missing, explain that Foil must be installed. If there are no prompts, report that without trying other histories.

Use the aggregate traits and counts to write a specific engineering archetype (up to 32 characters) and a second-person profile (up to 220 characters). Stick to observed patterns. Avoid invented details, personal identifiers, repository names and quotes. Never inspect the raw session logs. Choose a motif from cathedral, astrolabe, topography, lattice, vortex, horizon, circuit, wavefield, portal, constellation, monolith or prism.

Pass your design via a quoted heredoc, replacing the example values. Default to both formats unless a single format is requested.

```sh
foil --agent codex --design --format both <<'JSON'
{"archetype":"Systems Architect","description":"You set precise boundaries before you build.","motif":"cathedral"}
JSON
```

Return the archetype and links to the actual exported files. Mention GIF fallback if applicable. Do not publish them.
