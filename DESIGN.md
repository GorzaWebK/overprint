# Overprint: design notes

Decisions made while building the game, where the brief left room.

## Staying clear of the other games

Before writing any code I read the public repos on both accounts: Skyhook, Foundry Arena, Redline, Orb Dash, Hop Across, Leadlight, Blueprint Heist, Felt Links, Needle Drop, Paper Tides, Fossil Fixers, Wobbleworks (GorzaWebK); Borderfall, Gravity.io, Idle Island (GorzaWebA). I also found two not on the list:

- **Stuntrun** (GorzaWebA): low-poly 3D stunt racing at a desert stunt show, Barlow Condensed and Alfa Slab One.
- **Brain Break Lab** (GorzaWebK): the classroom site that hosts the activities in iframes. It's a hub, not a game.

What that meant for Overprint:

- **Palette.** Needle Drop already uses hot pink (`#FF3EA5`, `#ff48b0`) on dark navy, and Orb Dash uses neon magenta. The real riso "Fluorescent Pink" is `#FF48B0`, the same as Needle Drop, so Overprint's pink is a cooler `#F2589E`. The teal (`#4AA8B3`) was chosen so that a real multiply blend with that pink gives a dark purple (about `#463A6F`). The overlap is never painted by hand. Paper is an off-white recycled tone and black is a soft `#24211F`. There are no dark backgrounds except the desk around the sheet.
- **Fonts.** The other games use web fonts (Patrick Hand, Permanent Marker, Cormorant, Barlow, Grenze, Orbitron and others). Overprint loads none: headlines are a block letterform drawn in code (`src/render/letters.js`), and body text is the system typewriter face (Courier New, or Cousine on Chromebooks).
- **Menus.** No dark panels, no rounded pill buttons, no glass. Every screen is a sheet of paper: the cover has a corner staple, contents has dot leaders and page numbers, settings is a colophon, and pause is a sticky note slapped on the page. Buttons are boxed typewriter labels with an off-register ink block behind them that "overprints" in the second ink on hover.
- **HUD.** No bars or counters across the top. The three registration marks are print marks in the page corners, the page title sits in the top margin, the folio sits bottom right, and colour bars run down the right margin like a real print sheet.
- **Not a rhythm game.** The duplicator hum is ambience at a fixed slow pace. Nothing in play is timed to sound, and it all plays the same muted.

## Rules I had to pin down

- **Purple is just both inks.** The collision rule is one line: you're solid against black, or against any cell that has your ink in it. Purple has both, so it needs no special case (`src/core/inks.js`).
- **A shift is instant in the rules and animated on screen.** While a plate slides (0.34 s) the simulation pauses, so nobody falls during the animation. Afterwards, a blot inside fresh ink is popped up onto the nearest free spot (up to 3 squares). That's what makes **lifts** work: a 2-thick plate rising under a blot carries it up. Rollers with `dy` are used as lifts in Issues 2 and 3.
- **Levers and cords have two positions; rollers cycle.** A plate's offset is the sum of every device on it times that device's position. **Undo** (Z) steps back through device positions only. It doesn't take back stamps, which stops stamps being undone for free.
- **Hidden ink.** Black with ink under it (`%`, `&`, `@` in level files) lets a lever slide a bridge out from under a ledge. Under multiply the hidden ink shows as a slightly richer black, a fair hint.
- **Page-turn corners** swap which plate prints in which colour. Plates keep their positions and devices keep moving the same physical plate. Stamps don't swap: they're pressed on top.
- **Stamps** go in front of you and one square down (to build a bridge), or straight in front if that's already solid (to make a step). They don't move with plates.
- **Wet ink** stays slippery until it's first touched, then dries 4 s later. Fresh stamps are wet for 3 s. Waiting always fixes it, so there's still no time pressure.
- **Halftone** crumbles after about half a second of standing and grows back 4 s later, but never inside a blot.
- **Paper folds** are one-way platforms for both blots. You can jump up through them but can't drop down (Down is "use").
- **The paper cutter** is the only hazard. It snips just that blot back to its own start, with paper confetti and a "SNIP!". Falling off the bottom of the page does the same. Nothing else resets.
- **Staples** are pressure plates: a gate stays open while someone stands on the staple, and a gate never shuts on top of a blot. In one-player mode you park one blot on the staple and swap.
- **The goal.** Both blots must be in the spine cells at once. This is checked every step, so the second blot can arrive mid-hop.
- **Marks count when the page is bound.** Marks collected on a page you don't finish aren't saved.

## Structure and unlocking

- Pages unlock in reading order (each needs the previous one finished). Misprint pages need 16 of that issue's 24 marks. `?all` unlocks everything for testing.
- Difficulty: Issue 1 is one idea per page. Every page has a short note in the top margin, and early pages print the controls in the bottom margin (switchable in the colophon). Misprint pages are the hardest, but every one is checked by the solver.

## The solver (`tools/solve.mjs`, `src/core/solver.js`)

A breadth-first search over device positions, stamps pressed, and where each blot is parked. Blots park at levers, staples, the spine, wherever they pressed a stamp, and on top of thick plates that something lifts. Movement isn't guessed: each move is a short scripted input (walk, walk off, jump and steer, short hop) played through **the game's own physics** from a standing start. So any route the solver finds is one a player can do. The solver is conservative: it moves one blot at a time and treats wet ink as dry and halftone as solid, both of which only need patience in the game. It also checks that every registration mark can be reached, counting marks grabbed in mid-air or on the way to a fall. While building the levels it caught several real mistakes: steps stacked so blots bonk their heads, a staple that trapped the holder, 4-square gaps that turn out to be jumpable, and solid black left in the middle of a pit.

## Technical choices

- Fixed 60 Hz physics step with an accumulator, capped at 5 steps per frame, so slow laptops play the same game.
- Each ink plate is drawn once to its own canvas (ragged edges, halftone that fades below top surfaces on one page-wide dot grid, speckle) and then laid down every frame with `multiply`, slightly off-register, with a slow half-pixel drift. Plates are only redrawn when halftone crumbles or the page turns.
- The page is a 1120 × 630 sheet (16:9) with the 32 × 18 play area inset, so print marks and margins have room. The whole stage scales to fit the window or iframe. Canvas resolution follows the real pixel size, capped at 2.5× for Chromebooks.
- Faint mirrored "show-through" text from the back of the sheet fills empty paper. It's grey only, so it never looks like ink you can stand on.
- Colour-blind inks: a yellow and blue pair that stays apart for common colour blindness, with dots knocked out of the first ink and stripes out of the second. The overlap shows both patterns.
- Saves live in localStorage under `overprint.save.v1`, wrapped in try/catch. Account codes copy the Wobbleworks approach: `OP1.` + `z`(deflate-raw) or `j`(plain) base64url + an 8-hex FNV-1a checksum. Loading merges, keeping the best of both copies.
- The level editor is a separate chunk loaded only at `?editor`. **Try it** opens `?play=editor` in a new tab with the page from the editor.
