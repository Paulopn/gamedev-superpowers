# Measure performance

**Contents:** Use frame time, not FPS · Measure for a fixed time · CPU or GPU · Allocations and garbage · First-use hitches · Stress: scale the load · Read each profiler as text · Vet the number before reporting it · Order of attack: cheapest cut first · Sources

"It lags" becomes a table of numbers: how long each frame took, how often a frame was far worse than usual, and what the CPU, the GPU and the garbage collector did. Take the same measurement before and after a change, on the same machine, with the same scene.

Recipes for each engine's counters: [Godot](engines/godot.md), [Unity](engines/unity.md), [Unreal](engines/unreal.md), [web](engines/web.md).

## Use frame time, not FPS

FPS is an average over a second. A single 200 ms freeze barely moves it, and players feel it at once. Frame time is the time one frame took, in milliseconds. It adds up, so you can say "this change saved 3 ms".

| Frame rate | Budget per frame |
| --- | --- |
| 30 fps | 33.3 ms |
| 60 fps | 16.7 ms |
| 120 fps | 8.3 ms |
| 144 fps | 6.9 ms |

Android's game-loop docs use the same figure: a 16.7 ms refresh period at 60 fps. A game that drops from 60 to 30 fps has added 16.7 ms, the same as adding one whole frame of work.

## Measure for a fixed time

1. Warm up: run the scene for a couple of seconds and ignore it (shaders compile, caches fill).
2. Record `frame_ms` for every frame for N seconds (10 to 30 is enough).
3. Report: median, p99, max, and the count of frames above 2× the median.

Frame sources:

- Godot: `var t := Time.get_ticks_usec()`; each `_process`, `frame_ms = (t - last) / 1000.0`.
- Unity: `Time.unscaledDeltaTime * 1000`. Or the Performance Testing package ([Unity recipes](engines/unity-recipes.md)).
- Unreal: the CSV Profiler's per-frame rows ([Unreal recipes](engines/unreal-recipes.md)).
- Web: differences between `requestAnimationFrame` timestamps ([web recipes](engines/web-recipes.md)).

```python
# frame_stats.py  usage: python frame_stats.py frames.csv   (one column or a column named frame_ms; ms per frame)
import sys
import numpy as np

raw = np.genfromtxt(sys.argv[1], delimiter=",", names=True)
ms = raw["frame_ms"] if raw.dtype.names and "frame_ms" in raw.dtype.names else np.atleast_1d(raw[raw.dtype.names[0]])
ms = ms[~np.isnan(ms)]
med = np.median(ms)
print(f"frames {len(ms)}  median {med:.2f} ms ({1000/med:.0f} fps)  p95 {np.percentile(ms,95):.2f}  "
      f"p99 {np.percentile(ms,99):.2f}  max {ms.max():.2f}")
print(f"frames over 2x median: {int((ms > 2*med).sum())}   over 1.5x the 60fps budget (25 ms): {int((ms > 25).sum())}")
```

How to read it:

- Median high: the game is slow all the time. Go to CPU versus GPU below.
- Median fine, p99 and max high: hitches. Something runs now and then. The count of frames over 2× the median says how often. Look at what happens on those frames (log the frame number and the game event next to each).
- Everything good in a window of 10 s but bad over 2 minutes: memory or garbage growth.

Turn vsync off while you measure speed, or the frame time will snap to 16.7 ms. Godot has `--disable-vsync`. In Unity, `QualitySettings.vSyncCount = 0`. Then restore it.

## CPU or GPU

A frame is limited by whichever side finishes last.

| Engine | Where to read it |
| --- | --- |
| Unreal | `stat unit` prints Frame, Game, Draw, RHIT and GPU times. The largest one after Frame is the limit. `stat GPU` breaks the GPU time into passes |
| Unity | `FrameTimingManager.GetLatestTimings` gives `cpuFrameTime` and `gpuFrameTime` for each frame (a few frames late), as in the sample in the script reference |
| Godot | `Performance.TIME_PROCESS` and `TIME_PHYSICS_PROCESS` give the longest process frame and physics step of the last second, updated once a second, so do not subtract them from one frame's time. Time your own code with `Time.get_ticks_usec()` ([Godot recipes](engines/godot-recipes.md)) |
| Web | Compare script time per frame (`performance.now()` around your update and draw calls) with the rAF interval. The gap is the browser and GPU |

Rule of thumb: if CPU time is close to the frame time, shrink the CPU work. If GPU time is close to the frame time and the CPU has room, shrink resolution, overdraw, shadows or draw calls ([visual.md](visual.md) shows overdraw views). A quick test: lower the resolution. If the frame time falls, the GPU was the limit.

## Allocations and garbage

Hitches that repeat every few seconds and get worse over time are often garbage collection.

- Unity: `ProfilerRecorder.StartNew(ProfilerCategory.Memory, "GC Allocated In Frame")` and `"GC Allocation In Frame Count"`. In steady state, a gameplay frame should show 0 bytes. Dev builds and the editor only.
- Godot: `Performance.OBJECT_COUNT` and `MEMORY_STATIC` (not in release builds). Record them every second. A number that only goes up is a leak.
- Web: Three.js `renderer.info.memory.geometries` and `.textures`. A count that grows while the scene is the same means objects are never disposed.
- Method for any engine: log the counter at the start and end of a 60 s run in a loop that should be steady. Growth means a leak. Spikes in frame time that match drops in memory mean collection.

## First-use hitches

The first time something appears, the game may compile a shader, load an asset or build a cache.

1. Run the scenario (spawn the boss, open the menu, cast the spell).
2. Run it again in the same session.
3. Compare the max frame time of the two runs.

```python
import numpy as np
a, b = np.loadtxt("run1.csv", skiprows=1), np.loadtxt("run2.csv", skiprows=1)
print(f"run 1 max {a.max():.1f} ms, run 2 max {b.max():.1f} ms")
```

A big spike in run 1 that is gone in run 2 is a first-use cost. A spike in both is plain work. After a fix (warm up the shader, load ahead of time), run 1 should look like run 2.

## Stress: scale the load

Measure at 100, 200, 400 and 800 of the thing (enemies, bullets, lights, particles).

```python
import numpy as np
n  = np.array([100, 200, 400, 800])
ms = np.array([2.1, 3.0, 5.2, 16.9])       # median frame ms from each run
slope = np.polyfit(n, ms, 1)[0]
late  = (ms[-1] - ms[-2]) / (n[-1] - n[-2])     # ms per object between the two biggest runs
early = (ms[1] - ms[0]) / (n[1] - n[0])         # ms per object between the two smallest runs
print(f"{slope:.4f} ms per object overall; late slope / early slope = {late / early:.1f} (1 is linear, above 1.5 grows faster than linear)")
```

A straight line means a fixed cost per object. A curve that bends up points at pairs (every object against every other). It is the one to fix first, and a faster loop will not help. Find the count where the median crosses the budget. That is the number to compare after the fix.

## Read each profiler as text

- Unity: a Performance Testing run writes median, min, max and percentiles into the NUnit XML from `-testResults`. `Profiler.logFile` writes a binary capture that you open in the Profiler window (no text).
- Unreal: `stat unit` and `stat fps` are on-screen text. The CSV Profiler writes one row per frame to `Saved/Profiling/CSV`. Unreal Insights traces open in the Insights window.
- Godot: `Performance.get_monitor(...)` returns plain numbers you can print or log.
- Web: `PerformanceObserver` with `long-animation-frame` entries gives JSON for frames over 50 ms. It is Chromium-only and experimental.

Best habit: log numbers to a CSV from inside the game, then run the Python above. It works in every engine and gives you before and after in the same format.

## Vet the number before reporting it

A before-and-after timing is the easiest proof to get wrong by accident: a warm shader cache, thermal throttling, a culled scene, or an untuned build can fake a speedup. Check these before reporting or acting on a number (for a quick ballpark, one run is fine if you say it is one run and still check errors and that the work ran; a choice between designs is never a ballpark):

1. **Write the claim first.** State the exact sentence you intend to report ("p50 frame time at 5,000 units drops from 21 ms to under 16.7 ms") and inspect the probe to see what it times, counts, and ignores.
2. **Name the limiter ("why not double?").** Find what bounds the frame in a separate profiler or counter run (profilers add overhead, so do not report numbers from the profiled run). A guess from reading code is not a limiter. If a change did not move frame time, the limiter explains why.
3. **Compare tuned sides.** Run before and after the same way players run it: same build type (standalone/release, not editor), same resolution, camera, vsync off, and warm-up state. An untuned side compares configurations, not code.
4. **Sanity-check against limits.** Do the arithmetic. Cutting a pass that took 10% of the frame can lower total frame time by at most ~10% (about 11% speedup). A bigger jump means something else stopped running, cached out, or broke.
5. **Check errors and correctness.** Log console errors, shader warnings, dropped physics steps, and rendered output counts alongside frame time. Fast rejections, broken shaders, or skipped updates look fast on a timer.
6. **Alternate runs for repeatability.** Run each side at least 5 times, alternating (`A, B, A, B, ...`) so thermal throttling, background OS work, and caches favor neither. Report the **median and range**. A gap smaller than the run-to-run spread is **no measurable difference**.
7. **Confirm the work actually happened.** Verify the measured objects were on screen (not frustum-culled), shaders compiled, draw calls and entity counts matched the target, and headless mode did not report 0 ms GPU time.

**Report a clear verdict:** lead with **faster**, **slower**, **no measurable difference**, or **inconclusive**, with the unit, run count, range, and limiter (for example: *"faster: p50 21.4 ms -> 11.2 ms, median of 5 alternating runs, range 10.9–11.6 ms after, now bound by shadow-map rendering on GPU"*). Report **inconclusive** when you cannot name the limiter, a side ran untuned, or you could not check that the work ran without errors.

## Order of attack: cheapest cut first

Once the profile names the limiter, try cuts in this order and stop as soon as the frame fits its budget:

1. **Don't do it.** Cut work whose output is invisible, culled, or overwritten before use.
2. **Don't do it again.** Cache static bounds, materials, lookups, or baked lighting instead of recomputing every frame.
3. **Do it less.** Replace O(n²) scans with a spatial grid, lower update rate for distant AI, reduce draw calls with instancing, or use LODs.
4. **Do it later.** Preload or stream chunks and warm shaders ahead of time instead of stalling on first spawn.
5. **Do it when they are not looking.** Spread heavy rebuilds across frames (time slicing) or hide them behind transitions.
6. **Do it concurrently.** Move independent CPU work to jobs or workers only after algorithmic and draw-call costs are already under control.
7. **Do it cheaper.** Micro-optimize shaders, memory layouts, or tight inner loops last.

## Sources

- https://developer.android.com/games/develop/gameloops
- https://docs.unity.com/en-us/engine/current/manual/analysis/profiler/counters-reference
- https://docs.unity.com/en-us/engine/6000.5/script-reference/unityengine/frametiming
- https://docs.unity.com/en-us/engine/current/script-reference/unityengine/frametimingmanager
- https://docs.godotengine.org/en/stable/classes/class_performance.html
- https://docs.godotengine.org/en/stable/tutorials/editor/command_line_tutorial.html
- https://dev.epicgames.com/documentation/unreal-engine/stat-commands-in-unreal-engine
- https://threejs.org/docs/pages/WebGLRenderer.html
- https://developer.mozilla.org/en-US/docs/Web/API/PerformanceLongAnimationFrameTiming
