# mus0161 — music team hand-off (2026-12-22)

**Base for both patches: `f70dfeb`** (0.16.0 on origin/main). Apply in order: test patch first, then the version patch.
Work started on `7c72488` (0.15.1). Rebasing onto 0.16.0 hit two conflicts, both resolved: `history.md` (kept both sections) and the hub `BUILD` line (kept 0.16.0's comment and set `BUILD='0.16.1'`).

## Patches
1. `mus0161-test.patch` = `f70dfeb..d1b909d` (commit in my scratch clone; not pushed). Commit summary:
   `test: pin the urgent-list order and the current-chord marimba guess (islands 42a/b, edge 37a/b)`
   - Covers 01-team item 25. Touches only `jelly/tools/test_islands.js` (§42a/b), `jelly/tools/test_edge.js` (§37a/b) and `history.md`. The game is unchanged and BUILD stays 0.16.0.
2. `mus0161.patch` = `d1b909d..341c344`. Commit summary:
   `jelly 0.16.1: the other audio engine is built while idle on the map, so the first hop's tap no longer builds it or renders its click on demand`
   - `fling-audio.js.part` / `loop-audio.js.part`:
     - New `API.prebuild()` builds the AudioContext and Engine, then suspends them (held). It schedules no music and plays no sound. The first ui note (m84 / k86) is pre-rendered through the normal WQ slices.
     - `E.theme` while not running treats the song as the first song: direct kit, no fade.
     - `start()` keeps the old order exactly. `mk()` is just the old build code pulled out into a function.
   - `hub.js.part`:
     - `prebuildIdle(dt)` builds one engine at a time. It needs: on the map, not hopping, no drag, no camera slide, no celebration, no panel open, at least 2 s of idle, and the current engine's boot pre-render batch finished.
     - `showMap` resets the idle timer. BUILD is 0.16.1 (provisional; the integrator assigns the final number).
   - New tests: islands §42c/d, edge §37c. `index.html` was rebuilt.
   - No new strings, so no L10N keys.

## Verified (all on the f70dfeb base unless noted)
- Fresh clone of origin at `f70dfeb`: the test patch, then the version patch, each pass `git apply --check`, `build.py --check` ("index.html up to date") and `node --check`. The resulting tree is identical to my game commit.
- **Round 1** (full suites, 4 suites at once):
  - Test patch alone: islands 614/615, edge 317/317. The red one is §39c, an existing 0.15.1 test. Its first landing note was 3.71 ms late against a 3 ms limit, with CPU not full. That build's game code is exactly 0.16.0, so this is a pre-existing flake (see Open).
  - Both patches: islands 618/618, edge 320/320. FP092, LOOP090 and DRIFT091 are green.
- **Round 3, standard** (0.16.1, islands×3 + edge×3 at once, load peak 22): islands 618/618/**617**, edge 320×3. The red one is §39c again: same page, same 3.71 ms, CPU idle 25.7%. §42a–d, §37a–c and the fingerprints are green in all three.
- **Round 3, heavier** (12 suites at once: both builds ×(islands×3 + edge×3); load average peak 55):
  - 0.16.1: islands 618/618/617, edge 320×3.
  - Test patch alone: islands 615/614/615, edge 317×3.
  - Both reds are §34 "switching songs while pre-rendering is paused" (0.11.2). It counts a red when it renders notes on demand while CPU idle is 26–28%, just above the 25% "busy" cutoff. Since it hit both builds, it is load, not this change.
  - §42a–d, §37a–c, 39c and the fingerprints were green in every copy.
- **Round 2, mutation table**: run on the 0.15.1 base. The game-code hunks rebased with no conflict, so it was not re-run. Twelve variants (C, X, F1, L1, F2, F3, F8, H4–H8); each is caught only by the intended test. The table is in history.md "## 0.16.1".
- **Perf A/B** (base = 0.15.1, fix = 0.16.1 on the old base; same batch; quiet machine; `PERF.lock` held). Click handler JS time at 4× CPU throttle:
  - loop→wind (first fling engine): 77.8–82.8 ms → 14.6–32.7 (median 79.4 → 15.8). At 6×: 114–167 → 23–31.
  - fling→loop: 99–103 → 12–15.
  - On-demand ui renders in the tap: 1 → 0.
  - Base composition: `Engine()` ≈ 44 ms (`impulse()` 16 ms + convolver) plus the ui note ≈ 25–46 ms.
  - Hop right after map load (no idle): unchanged, 72–96 ms, which is the old path.
  - Boot is unchanged (same code path).
  - **Cost**: one 61–121 ms task (median ≈ 78) while idle on the map; 103–120 ms at 6×. The cost is moved, not removed.
  - **Cookie first beat on a cold engine**: late 4 notes / 90–209 ms → 2–3 notes / 29–69 ms. That part shares the root cause. The remainder (`forced`=4 in both versions) is a different cause: the cookie song's first bar can't be pre-rendered within 0.15 s at 4×. It is not fixed (one change per version).

## Not done / not verified
- Real devices (iOS Safari, Android) are not tested. The AudioContext is created without a gesture, and `resume()` still happens inside the tap.
- Memory cost of the early-built engine was not measured.
- Whether the idle-map hitch is visible on a real phone was not checked.
- Perf §10 was not run (left to the integrator).
- `HANDOFF.md` and `01-team.md` were not touched (integrator's files).

## How to reproduce (scratch tools; they are gone with the container, re-create from history.md if needed)
- Suites (from `jelly/`): `SKIP_PERF=1 node tools/test_islands.js <out>` and `node tools/test_edge.js <out>`.
  - The tests read `jelly/index.html` live. Use a frozen copy per build, and don't rebuild while a suite is running.
- Perf: Playwright with CDP `Emulation.setCPUThrottlingRate` 4/6. Tap the island button with `touchscreen.tap`.
  - Wrap `JFAUDIO`/`GLAUDIO` `island/start/sfx/mood/prep/prebuild` with `performance.now()` and count `stats().warm.demand` around `sfx`.
  - Take the trace task with `ThreadControllerImpl::RunTask` containing the click, plus a CPU profile.
  - Base waits until the current engine's warm is done + 5 s. Fix waits until `prebuild` and its warm are done + 1.2 s.
  - Probe bug found and fixed: v1 referenced a Node variable inside `page.evaluate`, so it always waited the full 300 s. v1 samples are reported separately.

## Open
- §39c fails occasionally on the first landing note, always at exactly 3.71 ms. Seen 4 times: 2 in mutation runs, once in R1 on the test-only build (pure 0.16.0 game code) and once in R3 on 0.16.1. Three of the four were on the same page (fling→door, boot batch paused). Guess: the audio clock jumps 3 quanta. Neither patch causes it. Suggest a test-team todo. **This means neither R1 nor R3 is fully green.**
- §34's CPU cutoff of idle < 25% lets near-saturated runs count as "not busy".
- Possible next step for the cookie lateness: pre-render the first bar of the destination song, or start later. Either one changes timing, so it is a separate version.
