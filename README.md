# Ikonoku

A cyberpunk arcade Sudoku puzzle game that replaces digits with 9 unique Resurrect 64 color blocks.

## Overview

Ikonoku reimagines classic 9×9 Sudoku as a pure visual logic puzzle. Fill every row, column, and 3×3 region so each contains all 9 distinct color blocks exactly once—no numbers or math required. Puzzles are generated with guaranteed unique solutions across Easy, Medium, and Hard difficulties.

The game renders on a full-viewport, HiDPI-aware HTML5 Canvas that adapts automatically between landscape (side-by-side board and 3×3 color palette) and portrait layouts (5+4 or single-row color palette). All sound effects are synthesized locally with the Web Audio API and require zero external assets or libraries.

### Key Features

- **Uniquely solvable puzzles**: Backtracking generator with an MRV uniqueness check guarantees a single valid solution for Easy, Medium, and Hard boards.
- **Visual conflict feedback**: Invalid placements flash red and highlight every conflicting tile across the row, column, and 3×3 box; initial clues remain locked with visual and audio feedback.
- **Flexible clearing & navigation**: Clear player-placed tiles by holding them for 2 seconds (with a radial progress ring) or pressing `Backspace` / `Delete`, and navigate seamlessly between the board and palette with mouse, touch, or keyboard.
- **Adaptive responsive UI**: Dynamic layouts for desktop, tablet, mobile portrait, and mobile landscape, complete with top-bar `MENU` and `SFX` controls.
- **Self-contained Web Audio SFX**: C-major pentatonic color-mapped chimes on selection and placement, unit-completion flourishes for finished rows/columns/boxes, conflict buzzes, locked-clue thuds, hold-clear progress ticks, clear sweeps, and a victory fanfare, with a persisted mute toggle.
- **Zero external dependencies**: Pure HTML5, CSS, and vanilla JavaScript with an inline SVG favicon.

## File Structure

```text
ikonoku/
├── index.html   # Full-viewport HTML5 shell, inline SVG favicon, and styles
├── game.js      # Puzzle generator, layout engine, rendering, pointer/keyboard input, and Web Audio SFX
├── .gitignore   # Git ignore rules for local tooling and test artifacts
└── README.md    # Project documentation
```

## How to Play

1. Open `index.html` in any modern web browser (or serve the directory locally via HTTP).
2. Press an action key, click, or tap on the title screen, then choose **Easy**, **Medium**, or **Hard**.
3. Select one of the 9 color blocks from the palette (or press `1`–`9`), then place it into an empty grid cell.
4. Invalid placements are rejected and highlighted with their conflicting row, column, or 3×3 box tiles.
5. Clear any tile you placed by holding it for 2 seconds or pressing **Backspace** / **Delete** (initial puzzle clues cannot be cleared).
6. Fill all 81 cells to complete the puzzle, or use **MENU** / **Esc** to switch difficulties and **SFX** / **M** to toggle audio.

### Controls

| Action | Keyboard | Mouse / Touch |
| --- | --- | --- |
| Start / Play again | Action key (`Enter` / `Space`) | Click / Tap |
| Select difficulty | `Arrow Keys` + `Enter` / `Space` | Click / Tap difficulty card |
| Navigate grid or palette | `Arrow Keys` | Click / Tap |
| Switch grid / palette focus | `Tab` (`Esc` exits palette) | Click / Tap |
| Pick color | `1`–`9`, or palette arrows + `Enter` / `Space` | Click / Tap color swatch |
| Place selected color | `Enter` or `Space` | Click / Tap empty cell |
| Clear placed tile | `Backspace` or `Delete` | Hold player-filled tile for 2s |
| Menu / Back | `Esc` | Top-bar `MENU` button |
| Mute / Unmute SFX | `M` | Top-bar `SFX` button |

## Color Palette

This game strictly uses the **Resurrect 64** palette (64 colors) from [Lospec](https://lospec.com/palette-list/resurrect-64):

`#2e222f`, `#3e3546`, `#625565`, `#966c6c`, `#ab947a`, `#694f62`, `#7f708a`, `#9babb2`, `#c7dcd0`, `#ffffff`, `#6e2727`, `#b33831`, `#ea4f36`, `#f57d4a`, `#ae2334`, `#e83b3b`, `#fb6b1d`, `#f79617`, `#f9c22b`, `#7a3045`, `#9e4539`, `#cd683d`, `#e6904e`, `#fbb954`, `#4c3e24`, `#676633`, `#a2a947`, `#d5e04b`, `#fbff86`, `#165a4c`, `#239063`, `#1ebc73`, `#91db69`, `#cddf6c`, `#313638`, `#374e4a`, `#547e64`, `#92a984`, `#b2ba90`, `#0b5e65`, `#0b8a8f`, `#0eaf9b`, `#30e1b9`, `#8ff8e2`, `#323353`, `#484a77`, `#4d65b4`, `#4d9be6`, `#8fd3ff`, `#45293f`, `#6b3e75`, `#905ea9`, `#a884f3`, `#eaaded`, `#753c54`, `#a24b6f`, `#cf657f`, `#ed8099`, `#831c5d`, `#c32454`, `#f04f78`, `#f68181`, `#fca790`, `#fdcbb0`
