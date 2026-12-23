# Determinism: same input, same result

**Contents:** Three things that must be fixed · Record input, replay input · State hashes: find the first frame where two runs differ · Compare the same run at different frame rates · When runs differ and you did not expect it · Sources

A check only means something if you can run it twice and get the same answer. This page is about making a run repeatable, then using that to find where two runs split apart.

## Three things that must be fixed

1. **Random numbers.** Use one seeded generator, and give it a seed you print at the start of the run. Never read the clock to seed it in a test.
2. **Time.** Step with a fixed `dt`. Do not read wall-clock time inside game logic.
3. **Input.** Feed the game a recorded list of "on frame N, press X". Do not poll a real device.

Engine switches for the second one:

| Engine | Fixed time |
| --- | --- |
| Godot | `--fixed-fps 60` on the command line, and `Engine.physics_ticks_per_second` |
| Unity | `Time.captureDeltaTime = 1f / 60f` (frames advance by that much game time); call `Physics.Simulate(step)` yourself with `Physics.simulationMode = SimulationMode.Script` |
| Unreal | `-deterministic` (shortcut for `-UseFixedTimeStep -FixedSeed`), `-fps=60` sets the fixed tick rate. It does not make `FMath::Rand` repeat, so seed an `FRandomStream` yourself |
| Web | Call your own `step(dt)` from the test. Do not wait on `requestAnimationFrame` |

Details are in the engine pages: [Godot](engines/godot.md), [Unity](engines/unity.md), [Unreal](engines/unreal.md), [web](engines/web.md).

## Record input, replay input

Store inputs as frame numbers, not times. Frames survive a change in frame rate. Times do not.

```json
[
  { "frame": 30, "action": "jump", "pressed": true },
  { "frame": 36, "action": "jump", "pressed": false },
  { "frame": 60, "action": "right", "pressed": true }
]
```

Replay loop, in any language: on each fixed step, apply every event whose `frame` equals the step count, then run one update. In Godot that is `Input.action_press` or `action_release` before `await get_tree().physics_frame`: `is_action_pressed` sees it in that step and `is_action_just_pressed` in the next one. In Unity with the Input System it is `Press` and `Release` on a test device. In a web page it is your own `__game.input(action, pressed)` hook.

Let the game write the same format while a person plays. Then a bug report becomes a file you can replay.

## State hashes: find the first frame where two runs differ

Each step, hash the parts of the state that matter, and write one line:

```
frame,hash
0,9f2c1a77
1,4be08d03
```

Run twice and compare the files. The first row that differs is the frame the runs split. Then log the full state for that frame in both runs and diff the fields.

```python
# first_diff.py  usage: python first_diff.py run_a.csv run_b.csv
import csv, sys
a = list(csv.reader(open(sys.argv[1])))[1:]
b = list(csv.reader(open(sys.argv[2])))[1:]
for i, (ra, rb) in enumerate(zip(a, b)):
    if ra != rb:
        print(f"first difference at row {i}: {ra} vs {rb}")
        break
else:
    print("identical" if len(a) == len(b) else f"same prefix; lengths {len(a)} vs {len(b)}")
```

Hash tips:

- Hash numbers as they are, bit for bit, or round them to a fixed precision first (say 3 decimals) if you want to ignore noise. Say which one you chose.
- Hash in a fixed order. Iterating a hash map or a set can change order from run to run.
- Start with a coarse hash (all positions). If runs differ, add finer ones (per object) and rerun.

## Compare the same run at different frame rates

This catches code that is tied to frame rate: `x += speed` instead of `x += speed * dt`, smoothing with a fixed factor, timers that count frames.

1. Run the same input list at 30, 60 and 144 steps per second. Convert the frame numbers in the replay by `frame * rate / 60`.
2. Sample the state at the same game times, such as every 0.5 s.
3. Compare positions. Small drift is normal for Euler integration. A drift that grows with the step size, or a different final result (a jump that clears a gap at 60 but not at 30), is a bug.

```python
import numpy as np
# each file: t,x,y sampled at the same t values
a, b = np.loadtxt("run60.csv", delimiter=",", skiprows=1), np.loadtxt("run144.csv", delimiter=",", skiprows=1)
err = np.abs(a[:, 1:] - b[:, 1:]).max(axis=0)
print("max position difference (units):", err)
```

Pick a tolerance from the game: half a pixel, a few millimetres, whatever a player could not notice.

## When runs differ and you did not expect it

Look for these first:

- A random call that is not on the seeded generator (`Math.random`, `Random.Range` on the global state, `randf()` after something else consumed numbers).
- Physics run with a variable step. Unity and Godot both step physics on their own clock unless you fix it.
- Iteration order over unordered collections.
- Floating point across machines. The same code can give different last digits on different CPUs or compilers. Compare on one machine, or allow a tolerance.
- Things that depend on load order or async loading finishing at different frames.
- Multithreaded code that adds numbers in a different order.

## Sources

- https://docs.godotengine.org/en/stable/tutorials/editor/command_line_tutorial.html
- https://docs.godotengine.org/en/stable/classes/class_randomnumbergenerator.html
- https://docs.unity.com/en-us/engine/current/script-reference/unityengine/time/capturedeltatime
- https://docs.unity.com/en-us/engine/current/script-reference/unityengine/physics/simulate
- https://dev.epicgames.com/documentation/en-us/unreal-engine/unreal-engine-command-line-arguments-reference
