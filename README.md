<div align="center">

<img src="docs/media/gameplay.jpg" width="720" alt="Overprint: Pinky on a pink bridge and Teal on a purple step, on Issue 1 page 8, Press Day">

# ⊕ O V E R P R I N T ⊕

### *A two-ink co-op puzzle-platformer, printed inside a risograph zine.*

<a href="https://gorzawebk.github.io/Overprint/"><img src="https://img.shields.io/badge/Read%20it-play%20now-F2589E?style=for-the-badge" alt="Read it: play now"></a>
<img src="https://img.shields.io/badge/Genre-co--op%20puzzle--platformer-4AA8B3?style=for-the-badge" alt="Genre: co-op puzzle-platformer">
<img src="https://img.shields.io/badge/Input-keyboard%20·%20gamepad%20·%20touch-463A6F?style=for-the-badge" alt="Input: keyboard · gamepad · touch">
<img src="https://img.shields.io/badge/Built%20with-vanilla%20JS%20%2B%20Canvas-24211F?style=for-the-badge&logo=javascript&logoColor=white" alt="Built with: vanilla JS + Canvas">

<sub>▲ Issue 1, page 8: Press Day. Swap in a gameplay GIF at <code>docs/media/gameplay.gif</code> when you record one.</sub>

⊕ ─── pink ─── ⊕ ─── teal ─── ⊕

</div>

Two little ink blots live inside a photocopied, stapled, handed-round zine. **Pinky** can only stand on pink ink. **Teal** can only stand on teal ink. Where the two inks overprint they make purple, and purple holds them both. Get both blots to the stapled spine of every page at the same time.

Play together on one keyboard, with two gamepads, or on your own and swap between the blots. There's no clock, no lives and no score to lose: restart any page instantly and undo your last shift whenever you like. Everything you see and hear is made in code: the paper grain, the halftone, the misregistration, the lettering and every sound. The game loads no image, font or audio files and makes no network requests.

## ⊕ I. The pages

<table>
<tr><td align="center" valign="top"><img src="docs/media/title.jpg" width="360" alt="The cover of the zine"><br><sub>The cover</sub></td><td align="center" valign="top"><img src="docs/media/gameplay.jpg" width="360" alt="A page being played"><br><sub>A page in play</sub></td></tr>
</table>

Four issues of eight pages each, plus a **misprint** page per issue that opens when you've found 16 of that issue's 24 registration marks. That's 36 pages.

| Issue | Title | What's new |
| --- | --- | --- |
| No.1 | First Pressing | the ink rule, purple, falling through, levers, pull-cords |
| No.2 | Stamp Club | rubber stamps, wet ink, staples that hold gates, rollers and lifts |
| No.3 | Halftone Weather | crumbling halftone dots, paper folds, the paper cutter |
| No.4 | Back Matter | page-turn corners that swap the inks, and a finale with everything |

Issue 1 teaches one idea per page. The last page of every issue is a set piece that puts everything so far together.

## ⊕ II. Controls

| Action | Pinky (player 1) | Teal (player 2) | One player | Touch | Gamepad |
| --- | --- | --- | --- | --- | --- |
| Move | A / D | ← / → | either set | ◀ ▶ tabs | stick or d-pad |
| Jump | W | ↑ | W or ↑ | ▲ JUMP | A |
| Use lever / press stamp | S | ↓ | S or ↓ | ✦ USE | X (or B) |
| Swap blot | | | Tab or Q | ⇄ SWAP | Y |
| Undo last shift | Z | Z | Z | ↶ in the margin | LB |
| Restart page | R | R | R | ↻ in the margin | Back |
| Pause | Esc or P | Esc or P | Esc or P | Ⅱ in the margin | Start |
| Sound on/off | M | M | M | ♪ in the margin | |

Every key can be rebound in the **Colophon** (two keys per action, saved in the browser). Two gamepads give one blot each. In one-player mode the blot you're not controlling stands still. Menus work with the mouse, Tab/Enter, or the d-pad and A/B.

## ⊕ III. How to play

```
              PAPER     PINK     TEAL    PURPLE    BLACK
             ┌─ ─ ─┐  ┌─────┐  ┌─────┐  ┌─────┐  ┌─────┐
             │     │  │▒▒▒▒▒│  │░░░░░│  │▓▓▓▓▓│  │█████│
             └─ ─ ─┘  └─────┘  └─────┘  └─────┘  └─────┘
  Pinky  ●      ✕        ✓        ✕        ✓        ✓
  Teal   ●      ✕        ✕        ✓        ✓        ✓
```

- **The ink rule.** You can stand on and bump into your own colour, purple and black. You fall straight through the other blot's colour and through bare paper.
- **Registration shifts.** Levers, pull-cords and rollers slide a whole ink layer a few squares, like a wonky print run. Platforms appear, vanish or turn purple. A plate rising under a blot carries it up, which makes lifts.
- **Rubber stamps** press a square of your ink in front of you (some pages give you a few). Stamps never move and never change colour, even when the page turns. Stamping on the other colour makes purple.
- **Wet ink** is shiny and slippery. It dries a few seconds after someone steps on it.
- **Halftone dots** crumble if you stand on them, then grow back.
- **Paper folds** hold you from above; jump up through them from below.
- **Staples** hold a gate (or the cutter) open while someone stands on them.
- **The paper cutter** snips you back to the start of the page. No harm done.
- **Page corners** turn the page: everything pink prints teal and everything teal prints pink.
- **Registration marks ⊕**: three per page. They fill the print marks in the page corners.

## ⊕ IV. Adding pages

Pages are plain data in `src/levels/issue1.js` … `issue4.js`, listed in `src/levels/index.js`. Each page is a 32 × 18 grid of characters:

```js
{
  id: '5-1', issue: 5, page: 1, title: 'My Page',
  note: 'Printed in the top margin.',
  hint: 'Shown in the bottom margin (optional)',
  stamps: { pinky: 1, teal: 0 },
  parts: {
    a: { type: 'lever', plate: 'teal', dx: 3, dy: 0 },    // 2 positions
    c: { type: 'cord',  plate: 'pink', dx: 0, dy: -3 },   // 2 positions
    r: { type: 'roller', plate: 'teal', dx: 0, dy: -2, steps: 3 }, // cycles
    d: { type: 'turn' },                                 // page-turn corner
    s: { type: 'staple', opens: 'G' }, G: { type: 'gate' }, K: { type: 'cutter' },
  },
  map: [ /* 18 strings of 32 characters */ ],
}
```

| Char | Meaning | Char | Meaning |
| --- | --- | --- | --- |
| `.` | bare paper | `#` | black key plate (solid for both) |
| `P` `T` `B` | pink, teal, both (purple) | `p` `t` | pink / teal halftone (crumbles) |
| `w` `v` | wet pink / wet teal | `=` | paper fold (one-way) |
| `%` `&` `@` | black with pink / teal / both hidden underneath | `^` | paper cutter blade |
| `\|` | stapled spine (the goal) | `+` | registration mark (exactly 3) |
| `1` `2` | Pinky / Teal start | any other | a part from `parts` |

The easiest way is the **level editor** at [`?editor`](https://gorzawebk.github.io/Overprint/?editor): paint the grid, describe parts, press **Check with solver**, **Try it**, then **Copy as JS** and paste it into an issue file. `npm test` checks every file is valid and `npm run solve` proves every page can be finished.

## ⊕ V. Running it locally

```bash
npm install
npm run dev        # http://localhost:5178
npm test           # unit tests: ink rule, shifts & undo, account codes, level files
npm run solve      # breadth-first search proves all 36 pages can be finished
npm run build      # static site in dist/
npm run preview    # serve dist/
```

`?page=2-4` jumps straight to a page, and `?all` opens every page in the contents (handy for testing).

Pushing to `main` runs the tests and the solver, builds, and deploys to GitHub Pages (`.github/workflows/deploy.yml`; set **Settings → Pages → Source** to **GitHub Actions**).

## ⊕ VI. Saving

Progress, settings and keys are kept in the browser. To carry them to another device, open **Colophon → Account code**, pick a nickname (please don't use your real name) and copy or download your code. It's the same format as the other games: `OP1.<payload>.<checksum>`. There are no accounts, logins, ads or tracking.

<div align="center">

⊕ ─── printed in two inks, stapled by hand ─── ⊕

</div>
