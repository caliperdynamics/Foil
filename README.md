# Pi Foil

**Your year in code. In mint condition.**

Remember collecting trading cards as a kid? Now you get to be on one.

Foil turns a year of your coding agent history into a personalized holographic trading card, complete with your engineering archetype, unique artwork, and a slightly concerning token count.

Works with **Pi** and **Oh My Pi**.

[![Watch a Foil pack open to reveal a set of cards and the First-Principles Engineer](assets/launch-cover.webp)](https://raw.githubusercontent.com/caliperdynamics/pi-foil/main/assets/foil-arcade.mp4)

[▶ Watch the pack opening with sound · 11 seconds](https://raw.githubusercontent.com/caliperdynamics/pi-foil/main/assets/foil-arcade.mp4)

## Pull your card

**Pi**

```sh
pi install https://github.com/caliperdynamics/pi-foil
```

Run `/reload` in Pi or open a new session, then enter `/foil`.

**Oh My Pi**

```sh
omp plugin install github:caliperdynamics/pi-foil
```

Open `omp` and enter `/foil`. The built-in `/wrapped` command stays available.

Foil uses your selected model. No separate API key is needed. [See what goes to the model](#privacy).

## What did you pull?

![Three example cards showing a blue Systems Architect skyline, a gold Stack Strategist sunset and a turquoise Rapid Prototyper vortex](assets/gallery.webp)

These examples use synthetic session stats. Foil draws each card from 12 motifs, 12 color palettes and five card back designs. Press **R** to try another design.

## Flip, save and share

![A holographic First-Principles Engineer card and its animated geometric back](assets/preview.webp)

| Key | Action |
| --- | --- |
| Space | Flip the card |
| S | Save a video or a PNG with both sides |
| R | Generate another design |
| P | Pause or resume the animation |
| Esc | Close Foil |

Install [FFmpeg](https://ffmpeg.org/) for a 10-second MP4 at 30 fps. Without it, Foil saves an animated GIF. The 2280 × 1620 PNG works either way.

<details>
<summary>Export settings and FFmpeg installation</summary>

On macOS, run `brew install ffmpeg`. On Ubuntu or Debian, run `sudo apt install ffmpeg`.

Look for `pi-foil-<edition>` in Downloads. Foil tries Desktop and then the current directory if needed. Set `PI_FOIL_OUT_DIR` to choose another folder.

</details>

## Privacy

**On your machine.** Foil scans the current year's session logs in `~/.pi/agent/sessions` or `~/.omp/agent/sessions`. It caches session summaries, including prompt excerpts, in the agent directory under `tmp/foil-cache.json` and generated designs under `tmp/foil-designs/`.

**Sent to your selected model.** To generate a card, Foil sends a summary that includes up to 240 scrubbed prompt excerpts and activity data such as token counts, tool errors, model names and peak hours. If you use a hosted model, that data goes to its provider. Filtering can miss sensitive details. Without an available model, Foil uses local rules.

Review the profile and stats on your card before sharing it.

<details>
<summary>Local development and installation from source</summary>

```sh
git clone https://github.com/caliperdynamics/pi-foil.git
cd pi-foil
npm install
npm test
```

Try the extension from the checkout with `pi -e ./index.ts` or `omp -e .`, then run `/foil`. Set `PI_CODING_AGENT_DIR` to use a custom agent directory.

</details>

## License

[MIT](LICENSE). Saira and Saira Condensed are distributed under the [SIL Open Font License 1.1](fonts/OFL.txt).
