# Piecework

A visual day planner with a focus timer that turns your attention into art.

- **Today** lays out your day as colour-and-emoji blocks on a timeline (or as Morning · Day · Evening), with a "now" line and tasks still open from earlier days.
- **To-do** holds everything, each task with its steps (subtasks) and notes.
- **Focus** is a pomodoro timer (focus, short break, long break) with adjustable clock ticking. Every focused minute drops one random tile of a hidden painting into place, from a pile of 100 or more. Clues unlock at 25%, 50% and 75%, so you can guess the painting before it's done.
- **Notes for next time**: when a round ends you write where you stopped. That note greets you at the start of your next session on that task. If the round ended a while ago (the page was closed), you get a small card asking if you want to leave a note, with no break to start.
- **Your museum** is every painting you've solved, hung in a 3D building you walk through: doors that open, a skylit main hall, then a satire wing of public-domain political cartoons (which you can switch off). Your most-focused painting gets the centre wall and a rope, and each wall label carries the day it joined and its focused minutes. Walk with the on-screen sticks or WASD; tap a painting for its curator's notes. A flat view with an autoplay tour is there for reduced motion and devices without WebGL, and every tile in it remembers which task paid for it.
- **Status**: every task is To do, On it or Done bro. Set it at the top of the task sheet. Starting a focus round on a task sets it to On it, and tasks you're on show an "On it" tag and sort to the top.
- **Desk**: give a task to the researcher and it comes back as a cited, visual report.
- **Ask** (bottom-right pill) is a chat with the pod's `assistant` agent. Type several to-dos at once ("tomorrow: call Rohan 30m, deck for Friday, gym 7pm") and they land on Today and To-do as soon as it replies. It can also mark tasks done and log focus minutes.

## What's in the bundle

| Resource | What it does |
| --- | --- |
| `tables/tasks` | One row per to-do: title, emoji, hue, day, `start_min`, minutes, `subtasks` and `notes` (JSON), done, `status` (`todo` / `doing` / `done`), `done_at`, focused minutes. `done` stays the source of truth for finished; `status` adds "on it". RLS: you see only your own rows. |
| `tables/focus_logs` | One row per stretch of focus (`source` is `timer` or `manual`), task optional. RLS. |
| `tables/profile` | One row per person holding a `snapshot` JSON: paintings, settings, the running timer. RLS. |
| `tables/preferences` | One row per person: the first-day tour (`tour`: status, step, quests done or skipped, pieces paid), the `skills` they want suggested, `updates` (morning plan, evening wrap, Friday review, helper badge, only-when-changed, pause-when-away), plus `timezone` and `last_open_at`. RLS. Nothing reads `updates` yet: sending is not wired. |
| `tables/jobs` | One row per piece of work handed to the researcher: the task, its brief, live progress steps and the finished report. RLS. |
| `agents/assistant` | Turns free text into `tasks` rows, sets status (to do, on it, done), logs focus minutes in `focus_logs`. Grants: `tasks` and `focus_logs` read and write, nothing else. It doesn't depend on the app, so it can later be put on WhatsApp or another surface as is. |
| `agents/researcher`, `scout`, `checker` | The Desk's research team: the researcher plans and writes, scouts read the web in parallel and return quoted evidence, the checker tries to break the draft before you see it. |
| `skills/` | Notes the assistant loads on demand: citing sources, slides, documents, diagrams, inbox triage, daily updates. |
| `apps/piecework` | The Vite + React app (`source/`). The 3D museum is `source/src/museum3d`, loaded only when you open it. |

How the app and the agent share data: the app keeps everything in an in-memory store (`src/lib/store.ts`) and writes through to the tables (`src/lib/sync.ts`). When the assistant writes, the app re-reads `tasks` and `focus_logs` after each tool result and at the end of each reply, then merges them in without writing back (`refreshFromPod`). New row ids join the sync's known set, so later edits update those rows instead of creating copies.

The app starts every message to the assistant with a context line (today's date, the time, the timezone) and hides it in the chat. Other surfaces can send the same line; without it the agent assumes Asia/Kolkata.

## Setup

You need the Lemma CLI (logged in) and Node.js 20+ with npm. Pass `--server`, `--org` and `--pod` on every call if you use more than one Lemma server.

```bash
lemma --server <server> --org <org-id> pods create piecework
```

```bash
lemma --server <server> --org <org-id> --pod <pod-id> pods import . --dry-run
```

```bash
lemma --server <server> --org <org-id> --pod <pod-id> pods import .
```

No connectors and no secrets. There is no seed: the tables hold your real day, so never import example data into them. Open the app with `?demo` to see an example day without saving anything.

## Run it locally

```bash
cd apps/piecework/source
npm install
npm run dev -- --port 5199
```

Open http://127.0.0.1:5199. The dev server signs you in with the Lemma CLI's token (set `VITE_LEMMA_DEV_TOKEN_CMD` in `.env.development.local` to name your server, for example `lemma --server <server> auth print-token`). The API doesn't accept localhost origins, so point the dev proxy at it with `LEMMA_DEV_PROXY_TARGET` in the same file.

## Deploy

`.env.local` holds the production values the build needs (your pod's `VITE_LEMMA_*` settings).

```bash
cd apps/piecework/source
lemma --server <server> --org <org-id> --pod <pod-id> apps deploy piecework . --yes
```

## Smoke test

1. Ask the agent directly. This writes real rows, so delete them afterwards.

   ```bash
   lemma --server <server> --org <org-id> --pod <pod-id> agents chat assistant "[context: today 2026-11-12 (Thu), now 14:05, timezone Asia/Kolkata (+05:30)] test: call Rohan 30m at 4pm, deck for Friday with steps outline and charts, gym 7pm"
   ```

   Expect a one-line reply and three `tasks` rows: Call Rohan (today, `start_min` 960, 30 min), Deck (Friday, two subtasks), Gym (today, `start_min` 1140).
2. In the app, tap **Ask**, send the same list and check that the three tasks show up on Today and To-do without a reload. Tick one, and the network tab shows a `PATCH` to that row (not a new `POST`).
3. Send "done with gym, 40 min". Gym moves to Done, and `focus_logs` gets a 40-minute `manual` row linked to it.
4. First-day tour: open the app with `?demo&tour` (nothing is saved to the pod; the dump quest uses a stand-in for the assistant and the help quest doesn't start a real job). Walk the six quests: a few tiles drop into the mystery painting after each (six quests reach the first clue), ✕ leaves the rest as a "First day" list on Today, and Settings › General › Replay starts it again.
5. Museum: open `?demo#/gallery`. The doors read "Your museum" with the number of works and focused minutes, then open onto the main hall. Tap to step inside, walk to a painting and tap it for its notes. **Flat view** (top left) shows the flat hall with its **Walk in** button.
6. Delete the test rows:

   ```bash
   lemma --server <server> --org <org-id> --pod <pod-id> records delete tasks <id> --yes
   ```

## Credits

Painting images are public-domain works served by Wikimedia Commons. The jigsaw cut, the timer and the ticking sounds are this project's own code; the ticks are synthesised with the Web Audio API, so no audio files ship. The Ask mascot is Arch from the Lemma cast, loaded from lemma.work at runtime and not bundled.

- **3D museum:** `apps/piecework/source/src/museum3d/vendor` comes from [justdataplease/art-history-museum](https://github.com/justdataplease/art-history-museum) (MIT, licence in that folder), with its music, voice guide, films and settings removed. Built on three.js and React Three Fiber.
- **Navbar:** the liquid navbar is by [Guglielmo Giannattasio](https://21st.dev/@gughigug/components/liquid-glass-navbar) (MIT, via 21st.dev), restyled in Piecework's colours.
