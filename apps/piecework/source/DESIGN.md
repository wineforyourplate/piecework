# Piecework: design

**Status:** local prototype, 12 Nov 2026. It runs on localhost with browser storage. Nothing is on the pod yet.

## Thesis

Piecework is for one person who plans their day visually and works in focus rounds. It turns tasks into a calm, colour-coded day. A pomodoro timer pays out **one tile of a hidden painting for every focused minute**, dropped at random from a face-up pile, with clues along the way. Solved paintings hang in your museum, and every tile remembers which task paid for it.

- **Hero moment:** the Focus screen. Above the timer, the painting sits on the easel. This minute's piece is outlined with a moving dashed line and sharpens second by second, then clicks into place with a soft wooden snap.
- **First 30 seconds:** Today opens with today's blocks on a timeline (or in Morning, Day and Evening). The easel card shows how far along the painting is.
- **Primary scenario:** open a task, read the note you left last time, start focus, tick steps, end the round, leave a note for next time, take a break.

## What we took from the reference app, and what we changed

We studied the reference planner's UX (private notes live in the research folder, outside this bundle). We kept these interaction mechanics:
- every task gets a colour and an emoji;
- a timeline sized by duration with a "now" line;
- a calmer Morning, Day and Evening view;
- the task's emoji at the centre of focus;
- a visual timer that empties;
- one tap from any task into focus;
- strong defaults with every sound under the user's control.

Things we do differently, on purpose:
- **Real work and break cycles.** Focus, short break and long break run every N rounds.
- **Steps (subtasks) everywhere.** They show on the timeline block as a progress bar, inline in To-do, and as a checklist during focus and at the end of a round.
- **Notes for next time.** At the end of every round we ask "Where did you stop?" The note greets you, pinned like a sticky note, the next time you focus on that task. Older notes stay in the task's history.
- **Carry-over without guilt.** Open tasks from earlier days show on Today with how old they are ("3 days"). One button brings them into today.
- **The puzzle reward** replaces streaks. Stopping early never takes pieces back.

## Visual direction

The task side is soft paper with pastel blocks. The art side is a dark gallery wall with gilt frames and museum plaques.
- **Colours:**
  - paper `#fbf7f2`
  - ink `#2a2233`
  - plum accent `#6b4fd8`
  - wall `#2b2530`
  - gold `#c9a45c`
  - seven pastel task hues, each paired with a dark text colour for contrast (lav, peach, mint, sky, butter, rose, sage)
- **Type:** Nunito (rounded) for the interface. Fraunces (a serif) for day headings and everything about art: titles, plaques and curator's notes.
- **Signature:** the jigsaw easel. Pieces are SVG paths from our own seeded generator. Corners come first, then the border, then the middle, the way people actually do puzzles.
- **Motion:**
  - the live piece's dashed outline moves;
  - each new piece flashes gold once;
  - sheets pop in;
  - everything respects `prefers-reduced-motion`.

## The puzzle rules

- Ten templates, smallest to largest:

  | Painting | Pieces |
  | --- | --- |
  | Sunflowers | 12 |
  | Great Wave | 25 |
  | Pearl Earring | 30 |
  | The Kiss | 36 |
  | Wanderer | 42 |
  | Starry Night | 48 |
  | Mona Lisa | 60 |
  | Water Lilies | 81 |
  | La Grande Jatte | 96 |
  | Birth of Venus | 150 |

- One painting is on the easel at a time, and pieces from every task stack onto it.
- Switching paintings keeps the old one's pieces, so you can come back to it.
- Each painting has four curator's notes, which unlock at 25, 50, 75 and 100%.
- A finished painting gets a full-screen reveal with three next picks, then hangs on the wall. Hover any piece to see "Minute 23 · Pitch deck · Tue 10:42".

## Timer

- **Time is measured from timestamps.** The state is planned length, banked time and a running-since time, so the timer survives reloads, sleep and background tabs.
- **Pieces pay out from a global loop**, so they arrive on any screen. The pill at the bottom shows the timer from anywhere.
- **Ticking is synthesised with Web Audio**, so no sound files ship. There are six clock voices (wall clock, pocket watch, metronome, wood block, grandfather, soft tap). You can set the volume, the speed (0.5, 1 or 2 ticks a second), a tick-tock alternation, and whether it ticks always or only in the last 5 or 1 minutes.
- **Ticks are scheduled ahead** on the audio clock, further ahead when the tab is hidden.
- **The demo speed** (in Settings) makes one minute last 10 or 3 seconds, to show the reveal quickly.

## Navigation

- **Navigation is one floating glass pill at the bottom, on every screen size.** There is no side rail and no tab bar.
- **Tabs:** Today, To-do, Focus, Log, Gallery. Settings joins the pill on wide screens; on phones it's the gear on Log.
- **Each tab plays a small scene when tapped:** Today pops, To-do waves, Focus spins, Log drips, Gallery hops.
- **The pill switches to dark water on Focus and Gallery,** the gallery-wall pages.
- **Source:** "Liquid Navbar (Waterline)" by Guglielmo Giannattasio (guglielmogiannattasio.it), from 21st.dev (`@gughigug/liquid-glass-navbar`).
  - It's vendored unchanged in `src/components/ui/liquid-glass-navbar.tsx`.
  - Our fonts and colours come from `.pw-nav` in `styles.css`.
  - It draws the water with a small WebGL shader and falls back to a CSS drop without WebGL.
  - **Licence to confirm** before the app ships publicly.

## The museum in 3D (3 Dec 2026)

The museum tab (`#/gallery`) is a building you walk through: wooden doors that open, a skylit main hall, then the satire wing through a doorway. Your most-focused painting in the main hall hangs alone on the centre wall behind a rope. Each frame's wall label ends with the day it joined and its focused minutes, and tapping a painting opens its curator's notes. On a phone you walk with the left stick, look with the right, and double-tap the floor to go there. On a computer you click, then use the mouse and WASD.

- **Code:** `src/museum3d/vendor` is from [justdataplease/art-history-museum](https://github.com/justdataplease/art-history-museum) (MIT, licence kept in `src/museum3d/vendor/LICENSE`), taken at commit `cecb7ce`. Its music, voice guide, films corner, hidden effects studio and settings card are removed (stubs keep the same exports). `src/museum3d/index.tsx` turns finished canvases into its rooms.
- **Loading:** three.js and the museum load as their own chunk only when the museum opens, and the app fetches that chunk in the background a few seconds after start when there's something hung. The doors show "Hanging the collection" until the first room's paintings are in, and carry a way back to Piecework.
- **Flat view** (`#/gallery/flat`): the original flat hall with its auto tour, the satire wing switch and the hover-a-piece close-up. It's the default for `prefers-reduced-motion`, a browser without WebGL 2, and an empty museum. It has a "Walk in" button.
- **While walking** the navbar, timer pill and Ask are hidden; the museum brings its own controls.

## Planned resource map (when this moves onto the pod)

| UI | Table / resource | Notes |
| --- | --- | --- |
| Tasks, timeline, To-do | `tasks` (title, emoji, hue, day, start_min, minutes, done, done_at, focused_min) | RLS: private to the owner |
| Steps | `subtasks` (task_id, title, done, position) | |
| Notes | `notes` (task_id, text, for_next, seen_at) | the next-session note is the newest unseen one with `for_next` |
| Easel and wall | `canvases` (painting_id, started_at, done_at) + `pieces` (canvas_id, piece_index, task_id, task_title, at) | |
| Rounds | `sessions` (task_id, mode, planned_min, focused_min, started_at, ended_at) | feeds future stats |
| Settings | `profile` (rhythm, tick prefs) | one row per person |
| Paintings | static in the app (`src/lib/paintings.ts`) | public-domain images from Wikimedia Commons |

`src/lib/store.ts` is the only module that writes. Each action (`addTask`, `toggleSubtask`, `addNote`, `earnPiece`, …) maps one-to-one onto a record call, so the screens don't change when it moves onto the pod.

## Open questions

- The working name, "Piecework", and whether it ships as its own pod or as part of a personal pod.
- Whether to bundle the painting images rather than hotlinking Commons.
- Stats ("Me" tab), recurring tasks, drag to reorder, and AI step breakdown.

- **Week date picker** (task sheet → When): a week at a time with arrows, after the layout of kavikatiyar's date-picker on 21st.dev. Written here in Piecework's tokens; no code was copied.
