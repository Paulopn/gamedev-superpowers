# Verify in Godot 4

**Contents:** Run without a window · A probe scene: press jump, log every physics frame · Make it repeatable · Screenshots need rendering · Frame time · Test frameworks · Common traps · Sources

Run the game from the command line, press buttons from code, write numbers to a file and read them back. Checked against the Godot 4 stable docs (the pages say 4.8). What is marked **ran** was run on Godot 4.8 stable on Windows 11 (the official editor binary, small 2D and 3D test projects), and the text says what happened. The rest is from the docs, so run each of those once before you trust it.

## Run without a window

```
godot --headless --path . --import
godot --headless --path . --scene res://tests/jump_probe.tscn --fixed-fps 60 --quit-after 300
```

- Run `--import` on a fresh checkout and again after you add a `class_name` (ran). Without it, a script that names the class does not parse, and the run still exits 0. `--import` does not check your scripts: it exited 0 and printed no error for a script that does not parse (ran).
- `--headless` is the same as `--display-driver headless --audio-driver Dummy` (ran). It turns off all rendering and window management. Use it for physics, logic and numbers.
- `--path` is the folder with `project.godot`. `--scene` picks the scene to start (ran).
- `--quit-after N` quits after N iterations, and `--quit` after the first one (ran). These are process frames, not physics steps (ran). At 60 physics ticks, 60 frames ran 119 steps with `--fixed-fps 30`, 60 with 60 and 30 with 120. Headless without `--fixed-fps`, 300 frames ran 123 steps. Leave N well above what the probe needs: when the limit came first, the run exited 0 with a shorter CSV (ran).
- `--fixed-fps 60` gives every frame exactly 1/60 s of game time and turns off real-time sync (ran). Match it to `Engine.physics_ticks_per_second` (default 60) so one frame is one physics step. 600 frames took 1 ms headless and 4.3 s without the flag (ran). A window with vsync on still waits for the screen (3.6 s at 165 Hz, 0.2 s with `--disable-vsync`, ran).
- Pass your own arguments after `--` (or `++`) and read them with `OS.get_cmdline_user_args()`. Without the separator the list is empty (ran). Unknown engine arguments are ignored without a warning, so a typo does nothing and tells you nothing: `--fixed-fp 60` and `--fixed-fps=60` both left the frame rate free (ran). A typo in `--quit-after` removes the time limit.
- `--script res://x.gd` (`-s`) runs a script that extends `SceneTree` or `MainLoop` instead of a scene, with autoloads loaded (ran). A scene is easier to wire to your real nodes.

### Exit code 0 does not mean the probe finished

| Case (ran) | With `--quit-after` | Without it |
| --- | --- | --- |
| The probe calls `get_tree().quit()` or `quit(1)` | 0 or 1 | 0 or 1 |
| The probe script does not parse | **0** | hangs |
| A runtime error or a failed `assert` stops the function before `quit()` | **0** | hangs |
| The frame limit comes before the probe's `quit()` | **0** | |
| The player's script does not parse | **0**, and the probe still wrote its CSV | |
| The `--scene` file is missing | 1 | 1 |
| No `--scene` and no main scene, or `-s` with a script that extends `Node` | hangs | |

- In the last row, 4.8 calls `OS.alert` before the main loop that `--quit-after` counts (`main/main.cpp`). Put a time limit on the process too.
- Pass a run only when all of these hold: exit code 0, no `SCRIPT ERROR` in stderr, and the probe's own last line in stdout. Delete the old CSV first: a probe that fails to parse leaves the previous one unchanged (ran).
- On Windows, run the `_console.exe` that ships beside the editor binary. PowerShell starting the plain `.exe` directly returned at once, and `$LASTEXITCODE` still held the previous command's code (ran). The `_console.exe` waited and returned the right code. A cmd batch file and Git Bash waited for both. Commands fed to an interactive cmd did not wait for the plain `.exe`.

## A probe scene: press jump, log every physics frame

Make `tests/jump_probe.tscn` with a root `Node`, your player scene as a child named `Player`, a floor under it, and this script on the root. It assumes a `CharacterBody2D` and an input action called `jump`. The script ran as printed and wrote 180 rows.

```gdscript
extends Node

const FRAMES := 180
const OUT := "user://jump.csv"

func _ready() -> void:
	var player: CharacterBody2D = $Player
	var f := FileAccess.open(OUT, FileAccess.WRITE)
	f.store_line("frame,t,x,y,vy,on_floor")
	for i in FRAMES:
		if i == 30:
			Input.action_press("jump")
		if i == 36:
			Input.action_release("jump")
		await get_tree().physics_frame
		f.store_line("%d,%.4f,%.3f,%.3f,%.3f,%d" % [
			i, i / float(Engine.physics_ticks_per_second),
			player.global_position.x, player.global_position.y,
			player.velocity.y, int(player.is_on_floor())])
	f.close()
	print("wrote ", ProjectSettings.globalize_path(OUT))
	get_tree().quit()
```

- `Input.action_press(action, strength = 1.0)` and `Input.action_release(action)` set the action state. They do not fire `_input()` or `_unhandled_input()` (ran). If your code listens there, send an event with `Input.parse_input_event()` instead. The event is not applied at the call: both callbacks and the action state get it before the next physics step (ran).
- After `action_press()` in this loop, `is_action_pressed()` is true in the step about to run, and `is_action_just_pressed()` only in the step after (ran; `core/input/input.cpp`). With the press at `i == 30`, a jump that reads `is_action_pressed()` first shows in `vy` on row 30, and one that reads `is_action_just_pressed()` on row 31.
- `SceneTree.physics_frame` is emitted just before `_physics_process()` runs on the nodes (ran). So the numbers you read after the `await` are from the step before, and row 0 is from before any step. Keep that offset in mind when you count frames.
- Keyboard events: set `keycode` or `physical_keycode` on an `InputEventKey`, plus `pressed`. Set the one your `InputMap` entry uses: an event with only `physical_keycode` did not match an action bound by `keycode`, and the reverse (ran). For named actions, `InputEventAction` has `action`, `pressed` and `strength` (ran). The snippet below ran as printed.

```gdscript
var ev := InputEventKey.new()
ev.physical_keycode = KEY_SPACE
ev.pressed = true
Input.parse_input_event(ev)
```

Read the CSV next: [feel.md](../feel.md) has the maths for arcs and windows.

## Make it repeatable

- Fix the physics rate: `Engine.physics_ticks_per_second` (int, default 60). `Engine.max_physics_steps_per_frame` (default 8) caps catch-up steps on a slow frame, and the game loses that time (ran). With `--fixed-fps` the cap is not applied: `--fixed-fps 5` ran 12 steps in each frame (ran).
- `--fixed-fps 60` kept one step of 1/60 s per frame with 50 ms added to every frame. Without it each frame ran 3 steps and about 0.05 s (ran).
- `Engine.time_scale` speeds the game up by making each step longer, not by adding steps: at 20 a physics step got `delta` 0.333 (ran; `main/main.cpp`). That changes the result: the same jump peaked at 85 px at scale 1 and 95 px at 4 (ran). To finish a probe sooner, keep the scale at 1 and use `--fixed-fps`. If you must scale, the docs suggest raising `physics_ticks_per_second` with it (not run).
- Seed randomness: `var rng := RandomNumberGenerator.new(); rng.seed = 12345`. For the global `randf()` and `Array.pick_random()`, call `seed(12345)` (ran). Set the seed before you restore a saved `state`: the other order did not restore it (ran). See [determinism.md](../determinism.md).

## Screenshots need rendering

`--headless` draws nothing (ran). `Engine.get_frames_drawn()` returns 0 there, and `get_image()` returned `null` with an error. `frame_post_draw` never fired, so the snippet below waited until `--quit-after` ended the run: exit 0, no file, no error (ran). Run with a real display, or a virtual one such as `xvfb-run` on Linux (not run), and drop `--headless`. The snippet ran in a window:

```gdscript
await RenderingServer.frame_post_draw
var img := get_viewport().get_texture().get_image()
img.save_png("user://shot.png")
```

- `get_image()` copies from the GPU and the docs warn against doing it every frame. Take a few shots, not hundreds.
- `Image.save_png(path)` writes the file (ran). `user://` is the project's user data folder. Print `ProjectSettings.globalize_path()` to learn the real path. Delete the old picture before the run.
- For a sequence, use Movie Maker: `godot --path . --write-movie out.avi --fixed-fps 30 --quit-after 300` (ran: 300 frames). Use a `.png` name to get one numbered PNG per frame plus a WAV. Relative paths resolve inside the project folder, also when you start the command elsewhere (ran).
- Movie Maker with `--headless` crashed and left an empty `.avi`. So did a target folder that does not exist, with a window (ran, three times each, exit code 3221225477). Check the exit code and the file size.
- Compare screenshots in [visual.md](../visual.md).

## Frame time

Time your own code with the clock (ran):

```gdscript
var t0 := Time.get_ticks_usec()
# ... work ...
var ms := (Time.get_ticks_usec() - t0) / 1000.0
```

`Performance.get_monitor()` reads the built-in counters (these lines ran):

```gdscript
Performance.get_monitor(Performance.TIME_PROCESS)             # longest process frame of the last second, seconds
Performance.get_monitor(Performance.TIME_PHYSICS_PROCESS)     # longest physics step of the last second, seconds
Performance.get_monitor(Performance.OBJECT_COUNT)
Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME)  # 0 headless
```

- The two time monitors are not this frame's cost. They change once a second, hold the maximum of that second and read 0 during the first (ran; `main/main.cpp`). A 50 ms stall showed only at the next update. `TIME_PROCESS` also covers the rendering server's sync and draw. For a number per frame, log `Time.get_ticks_usec()` yourself.
- Headless without `--fixed-fps` sleeps between frames (6.9 ms here; `core/os/os.cpp`), so the interval between frames is not their cost.
- In a window, `--disable-vsync` took the median frame from 6.07 ms (165 Hz screen) to 0.29 ms (ran).
- `MEMORY_STATIC` is not in release builds, and some monitors read 0 there (not run). Add your own with `Performance.add_custom_monitor(id, callable)` and read it with `Performance.get_custom_monitor(id)` (ran). For reading frame times, see [performance.md](../performance.md).

## Test frameworks

Run `--import` first: before it, neither framework ran a test (ran). GUT exited 0 and gdUnit4 exited 1.

**GUT** (Godot 4 needs GUT 9.x; ran with 9.6.1):

```
godot --headless --path . -s addons/gut/gut_cmdln.gd -gdir=res://test -gexit
```

`-gdir` lists the test folders. Add `-ginclude_subdirs` for the folders inside them. `-gexit` quits when done: without it a headless run still quit and a window stayed open (ran). A failing test, or a runtime error in a test, gives exit code 1 (ran).

Exit code 0 did **not** mean the tests passed in these cases (ran):

- `-gdir` was wrong or held no tests (`Nothing was run`).
- A test file did not parse. GUT skipped it, and with another file present printed `All tests passed!`.
- A failing test sat in a subfolder and `-ginclude_subdirs` was missing.
- A test made no assertion (counted as risky).

So also check that stderr has no `Parse Error` and that the summary's `Tests` count is what you expect.

**gdUnit4** (v6 and up needs Godot 4.5+; ran with 6.2.3). Set `GODOT_BIN` to the path of the Godot binary, then:

```
./addons/gdUnit4/runtest.sh -a test
```

On Windows use `runtest.cmd` (both ran, `runtest.sh` in Git Bash). `-a` adds a test suite or folder, subfolders included. A window opens.

| Case (ran) | Exit code |
| --- | --- |
| Every test passed | 0 |
| A failed assertion or a runtime error | 100 |
| Warnings, such as an orphan node | 101 |
| `--headless` without `--ignoreHeadlessMode` | 103 |
| A test file does not parse | 105 |
| No test found: wrong or empty folder (`No test cases found`) | **0** |
| A test made no assertion | **0** |

To run without a window: `runtest.cmd --headless --ignoreHeadlessMode -a test`. Put the flags there, not in `GODOT_BIN`, which must be a bare path (ran). gdUnit4 warns that tests of UI input do not work headless (its message, not checked).

## Common traps

- A probe that reads `is_on_floor()` before the first physics step sees `false` (ran). A player spawned above the floor stays `false` until it lands: 40 px took 17 steps. Wait for `is_on_floor()`, with a frame limit, before you press.
- Killing the process loses what was not flushed: a 10-line CSV came out empty and a 5,000-line one lost 51 lines (ran). Quitting, also after a script error, kept every line without `close()`. Call `f.flush()` as you go if a time limit may kill the run.
- A scene started with `--scene` still runs autoloads (ran). One that changed scene removed the probe after one row, and one that paused the tree froze the player while the probe logged all 180 rows. Both runs exited 0.

## Sources

- https://docs.godotengine.org/en/stable/tutorials/editor/command_line_tutorial.html
- https://docs.godotengine.org/en/stable/tutorials/animation/creating_movies.html
- https://docs.godotengine.org/en/stable/classes/class_input.html
- https://docs.godotengine.org/en/stable/classes/class_inputeventkey.html
- https://docs.godotengine.org/en/stable/classes/class_inputeventaction.html
- https://docs.godotengine.org/en/stable/classes/class_engine.html
- https://docs.godotengine.org/en/stable/classes/class_scenetree.html
- https://docs.godotengine.org/en/stable/classes/class_displayserver.html
- https://docs.godotengine.org/en/stable/classes/class_viewport.html
- https://docs.godotengine.org/en/stable/classes/class_texture2d.html
- https://docs.godotengine.org/en/stable/classes/class_image.html
- https://docs.godotengine.org/en/stable/classes/class_performance.html
- https://docs.godotengine.org/en/stable/classes/class_time.html
- https://docs.godotengine.org/en/stable/classes/class_fileaccess.html
- https://docs.godotengine.org/en/stable/classes/class_randomnumbergenerator.html
- https://docs.godotengine.org/en/stable/classes/class_os.html
- https://gut.readthedocs.io/en/latest/Command-Line.html
- https://godot-gdunit-labs.github.io/gdUnit4/latest/advanced_testing/cmd/
- Engine source, 4.8-stable, at https://github.com/godotengine/godot/tree/4.8-stable: `main/main.cpp` (`--quit-after`, `OS.alert` at startup, `time_scale`, the time monitors), `core/input/input.cpp` (`action_press`), `core/os/os.cpp` (frame delay)
