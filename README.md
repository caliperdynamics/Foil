# Foil

**Your year in code. In mint condition.**

Remember collecting trading cards as a kid? Now you get to be on one.

Foil turns a year of your coding agent history into a personalized holographic trading card, featuring your engineering archetype, original artwork, and your stats for the year.

Works with **Pi**, **Oh My Pi**, **Codex**, **Claude Code** and **Antigravity**. Pull a card for one agent or combine all five.

<p align="center">
  <img src="assets/pack.webp" width="400" alt="A Foil pack opens to reveal one Rapid Prototyper card in four finishes before friends compare their cards">
</p>

## Pull your card

### Codex, Claude Code and Antigravity

Install the CLI with Node.js 22.19+ and register the command for your agent. Run only the install lines you need.

```sh
npm install -g --install-links github:caliperdynamics/foil
foil install-skill codex
foil install-skill claude
foil install-skill antigravity
```

Start a new session. Use **`$foil`** in Codex, **`/foil`** in Claude Code or ask Antigravity to **use the Foil skill with my Antigravity history**. Codex and Antigravity share one skill file. For Antigravity, check that `foil --agent antigravity --summary` finds your local transcripts first.

The skill asks the current model to write a profile from aggregate stats. The CLI renders the artwork locally. Installers leave existing commands untouched.

### Standalone and combined cards

After installing the CLI, run any of these in a terminal. The standalone CLI works offline and uses local rules for the profile.

```sh
foil --all --format both
foil --agent codex
foil --agent claude --format video
foil --agent antigravity --summary
foil --agent pi --year 2026
foil --agent omp --out ./cards
```

The default is a 10-second MP4 for this calendar year, or an animated GIF without FFmpeg. Use `--format png` for a still image. The standalone CLI selects one of eight local archetypes. For a model-written combined profile, invoke the skill and ask for a card across all agents. Use `--summary` to check counts before rendering. Combined cards count each active day once. Usage totals depend on the records each agent retains and can include cached tokens or overlapping histories. They are not billing totals.

### Pi and Oh My Pi

**Pi**

```sh
pi install https://github.com/caliperdynamics/foil
```

Run `/reload` in Pi or open a new session, then enter `/foil`.

**Oh My Pi**

```sh
omp plugin install github:caliperdynamics/foil
```

Open `omp` and enter `/foil`. The built-in `/wrapped` command stays available.

The Pi extensions use your selected model. No separate API key is needed. [See what goes to the model](#privacy).

## What did you pull?

![Three example cards showing a blue Systems Architect skyline, a gold Stack Strategist sunset and a turquoise Rapid Prototyper vortex](assets/gallery.webp)

These examples use synthetic session stats. Each edition draws from 36 motifs, 32 palettes, six compositions and 16 card backs. Two people with the same archetype can pull different artwork.

## Choose a finish

Every card comes with a finish. Changing it keeps your artwork, profile, stats and edition number.

![The same sunset in holographic, prismatic, gold, silver, cosmos, shattered-glass, etched and midnight finishes](assets/finishes.webp)

- **Pi and Oh My Pi** — Press **F**, preview with **← →**, then press **Enter** to apply or **Esc** to cancel. Press **S** to save.
- **Codex, Claude Code and Antigravity** — Ask for a gold card up front, or say “Show me all finishes for that card” and then “Make that one midnight.”
- **Terminal** — Use the eight-character ID printed by the CLI to change an existing card. Replace the sample ID below with yours.

```sh
foil --list-finishes
foil --all --preview-finishes
foil --edition 34DB6599 --finish gold
foil --edition 34DB6599 --reroll
```

Use `--reroll` for new artwork and a new edition. Use `--finish` for a different treatment of the same edition. All finishes are available to everyone.

## Flip, save and share

![A holographic First-Principles Engineer card and its animated geometric back](assets/preview.webp)

| Pi / Oh My Pi | Action |
| --- | --- |
| Space | Flip the card |
| S | Save a video or a PNG with both sides |
| F | Preview finishes |
| R | Generate another design |
| P | Pause or resume the animation |
| Esc | Close Foil |

Install [FFmpeg](https://ffmpeg.org/) for a 10-second MP4 at 30 fps. Without it, Foil saves an animated GIF. The 2280 × 1620 PNG works either way.

<details>
<summary>Export settings and FFmpeg installation</summary>

On macOS, run `brew install ffmpeg`. On Ubuntu or Debian, run `sudo apt install ffmpeg`.

Look for `foil-<edition>` in Downloads. Foil tries Desktop and then the current directory if needed. Set `FOIL_OUT_DIR` to choose another folder.

</details>

## Privacy

**CLI and skills.** The CLI scans only the agent you select unless you pass `--all`. It reads local Codex rollout logs in `~/.codex/{sessions,archived_sessions}`, Claude Code transcripts in `~/.claude/projects`, Antigravity desktop and CLI transcripts in `~/.gemini/antigravity/brain` and `~/.gemini/antigravity-cli/brain`, legacy chats in `~/.gemini/tmp/*/chats`, and the Pi directories below. It respects `CODEX_HOME`, `CLAUDE_CONFIG_DIR` and `GEMINI_CLI_HOME`. Cloud-only and deleted sessions are unavailable. The CLI writes no prompt cache and makes no model calls. The bundled skills show your agent aggregate counts and behavior scores, without prompt excerpts. Your agent may send that summary to its model provider.

**Pi and Oh My Pi extensions.** Foil scans the current year's session logs in `~/.pi/agent/sessions` or `~/.omp/agent/sessions`. It caches session summaries, including prompt excerpts, in the agent directory under `tmp/foil-cache.json` and generated designs under `tmp/foil-designs/`.

**Pi model access.** To generate a card, the extension sends a summary that includes up to 240 scrubbed prompt excerpts and activity data such as token counts, tool errors, model names and peak hours. If you use a hosted model, that data goes to its provider. Filtering can miss sensitive details. Without an available model, Foil uses local rules.

**Saved editions.** CLI previews and exports save the card design, profile and displayed counts under `~/.cache/foil/editions-v1/`. This lets `--edition` work offline without reading any session logs. Removing a saved record disables re-export for that edition. Pi overlay exports and older files do not create these records.

**Antigravity coverage.** Foil reads local `transcript.jsonl` and `transcript_full.jsonl` files where available. It skips conversations stored only in other formats. Check your counts with `--summary` before sharing.

Review the profile and stats on your card before sharing it.

<details>
<summary>Local development and installation from source</summary>

```sh
git clone https://github.com/caliperdynamics/foil.git
cd foil
npm install
npm test
```

Try the extension from the checkout with `pi -e ./index.ts` or `omp -e .`, then run `/foil`. Set `PI_CODING_AGENT_DIR` to use a custom agent directory.

</details>

## License

[MIT](LICENSE). Saira and Saira Condensed are distributed under the [SIL Open Font License 1.1](fonts/OFL.txt).
