# Skill design: what the evidence says and what we built

December 2026. This file records the research behind the two-skill plugin (`gamedev`, `game-verify`), the decisions it led to, what was rejected and what is still unknown.

## The question

What is known about making a coding agent do better work through instructions, skills, retrieved knowledge and research tools, and which of it applies to a plugin that helps with game development?

Two measured problems started it. On a four-request game task, an agent with the old skill made more distinct mistakes than the same agent with no skill (one run per arm, so a clue and not a result): it opened the right lesson and still applied one lever, never stated what the outcome should measure, ignored interactions and shipped over a failure its own check had found. And with the old plugin installed in Claude Code, the skill was invoked in 3 of 12 vague game requests, because the request looked simple.

## How the sources were read

Every row below comes from the source itself, fetched and read in this session: the paper's HTML or abstract page, the vendor's post or the documentation page. Nothing is cited from memory or from a search snippet. Where only the abstract was read, the row says so. Quotations are short phrases. One source could not be fetched (OpenAI's GPT-5-Codex prompting guide, 404 at two addresses) and is not cited.

Strength is my judgement of how far a finding carries to this plugin:

- **Strong:** a controlled measurement on coding agents with several models or many tasks.
- **Medium:** a controlled measurement that is small, old or on a neighbouring task.
- **Weak:** one run, one model, a single author or a setting far from ours.
- **Vendor:** reported by the company that makes the product, without a method we can check. Useful for how the product behaves, weak for effect sizes.

## Findings

### Do skills and context files help

| # | Claim | Evidence | Source | Strength |
| --- | --- | --- | --- | --- |
| F1 | Curated skills help on average, least in software engineering | 87 tasks, 18 model and harness configurations: pass rate 33.9% to 50.5% (+16.6 points, range +4.1 to +25.7). Software engineering +11.6, among the lowest domains | SkillsBench, https://arxiv.org/html/2602.12670 | Strong |
| F2 | A skill can make a task worse | 13 of 87 tasks got worse with skills (largest drop 7.4 points). Named failure patterns: a heavy pipeline crowds out a simpler solution, the skill "displaces a stronger native strategy", and the skill points at a tool the agent cannot debug. Common cause: one "correct" pipeline with no statement of when it applies and no light fallback | SkillsBench, same | Strong |
| F3 | Short skills beat long ones | Gain by length: compact +19.0, standard +21.5, detailed +14.5, comprehensive +0.7 points. One skill +18.0, four or more +10.1 | SkillsBench, same | Strong |
| F4 | Skills help where the agent lacks a procedure, not where it has strong priors | Gains are largest for procedures and verifier-facing detail the agent cannot infer, small or negative when the model already knows the domain. Skills the model wrote for itself scored 8.1 to 11.5 points below no skill in three configurations | SkillsBench, same | Strong |
| F5 | Repository context files do not raise success and raise cost | SWE-bench Lite and 138 new tasks; Claude Code with Sonnet 4.5, Codex with GPT-5.2 and GPT-5.1 mini, Qwen3: generated files -0.5% and -2% resolved (not significant), cost +20% and +23%; developer-written files +2.4% (p = 21%), no gain for Claude Code. Instructions were followed: more tests, more exploration, 10 to 22% more reasoning tokens. Overviews did not help find files faster | Evaluating AGENTS.md, https://arxiv.org/html/2602.11988 | Strong |
| F6 | Context strategy does not move correctness much | 17 tasks, 288 runs, Claude Code with Sonnet 4.6 and Codex with GPT-5.5: differences bounded within 10 to 15 points; agents failed on implementation skill, not on missing repository knowledge | https://arxiv.org/html/2607.27250 | Medium (small) |
| F7 | Rule-heavy prompts help older models and hurt newer ones | A rule-based prompt helped gpt-4o and hurt gpt-5 on the same tasks | The Prompting Inversion, https://arxiv.org/abs/2510.22251 | Weak (single author, abstract read) |
| F8 | Adherence falls as instructions pile up | Best models follow 68% of 500 instructions; reasoning models hold until about 150; earlier instructions are favoured | IFScale, https://arxiv.org/html/2507.11538 | Medium (synthetic task) |
| F9 | Thoroughness wording causes over-search on small tasks | Vendor guidance for GPT-5: prompts that push thoroughness made the model search too much on easy tasks, and contradictory instructions are costly | OpenAI GPT-5 prompting guide, https://github.com/openai/openai-cookbook/blob/main/examples/gpt-5/gpt-5_prompting_guide.ipynb | Vendor |

### Triggering

| # | Claim | Evidence | Source | Strength |
| --- | --- | --- | --- | --- |
| T1 | Skills are often not invoked at all | Next.js 16 tasks whose APIs were absent from training data: the skill was never invoked in 56% of cases, and the skill arm scored the same as baseline (53%). An explicit instruction in AGENTS.md raised invocation above 95% and pass rate to 79%. An 8 KB compressed docs index placed in AGENTS.md reached 100% | Vercel, https://vercel.com/blog/agents-md-outperforms-skills-in-our-agent-evals | Vendor (one framework, method described) |
| T2 | Wording of the trigger changes the work, not only whether it fires | "You MUST invoke the skill" made the agent anchor on documentation patterns and miss project context. "Explore project first, then invoke skill" did better | Vercel, same | Vendor |
| T3 | Claude under-triggers skills and uses them for tasks it finds hard | Anthropic's own skill for writing skills says Claude tends to "undertrigger", advises descriptions that are a little "pushy", says Claude consults skills for tasks it cannot easily handle alone, and prefers explaining why to writing MUST | skill-creator, https://github.com/anthropics/skills/blob/main/skills/skill-creator/SKILL.md | Vendor |
| T4 | In Claude Code the description is what the model sees, and it can be cut | `description` plus `when_to_use` is truncated at 1,536 characters. The skill listing gets about 1% of the context window, and descriptions are shortened or dropped when many skills are installed: "Put the key use case first". `when_to_use` and `paths` exist only in Claude Code | https://code.claude.com/docs/en/skills.md | Vendor (product documentation) |
| T5 | Other loaders reject frontmatter outside the open format | The Agent Skills format defines `name`, `description`, `license`, `compatibility`, `metadata` and `allowed-tools` | https://agentskills.io/specification | Specification |
| T6 | In Codex the skill name carries the trigger | Since CLI 0.176.0 descriptions are left out of the initial skill list by default and the model selects a skill when its name matches the task; the guidance is to give a skill a name that describes the task. The list has a budget of about 2% of context | https://developers.openai.com/codex/skills | Vendor (product documentation) |
| T7 | A plugin can add context at session start in both products | Claude Code: plugins ship `hooks/hooks.json`; plain text printed by a `SessionStart` or `UserPromptSubmit` command hook is added to the model's context; the command runs through `sh -c` on macOS and Linux, Git Bash on Windows, and PowerShell when Git Bash is absent. Codex loads the same `hooks/hooks.json`, sets `CLAUDE_PLUGIN_ROOT` for compatibility and adds `SessionStart` output as developer context | https://code.claude.com/docs/en/hooks.md, https://code.claude.com/docs/en/plugins-reference.md, https://developers.openai.com/codex/hooks | Vendor (product documentation) |
| T8 | Hooks have costs the description does not | Codex requires the user to review and trust plugin hooks before they run, asks again when a bundled script changes, and plugins with lifecycle hooks are not eligible for its public plugin directory. A `bin/` folder makes claude.ai and Cowork refuse a plugin | https://developers.openai.com/codex/hooks, https://developers.openai.com/codex/plugins/build, https://code.claude.com/docs/en/plugins-reference.md | Vendor (product documentation) |
| T9 | A widely used skill collection relies on a session hook | obra/superpowers injects its entry skill with a `SessionStart` hook (matcher `startup|clear|compact`) through a wrapper script that carries workarounds for several platforms | https://github.com/obra/superpowers (hooks/hooks.json, hooks/run-hook.cmd) | Example, not a measurement |

### Anchoring, planning and underspecified requests

| # | Claim | Evidence | Source | Strength |
| --- | --- | --- | --- | --- |
| A1 | A weak plan is worse than no plan | SWE-agent, 21,120 trajectories, four models: a standard plan helps, but "A subpar plan hurts performance even more than no plan at all". Extra early phases that do not match the model's own strategy degrade results; periodic reminders help | From Plan to Action, https://arxiv.org/abs/2604.12147 | Strong (abstract and results read) |
| A2 | Extra context distracts as well as helps | Canonical documents help (GPT-4o +27.4% on SWE-bench with the right documents), but "most models can be easily distracted or disturbed by additional contexts" | CodeRAG-Bench, https://arxiv.org/html/2406.14497 | Medium (2024 models) |
| A3 | Longer input and distractors lower accuracy | 18 models degrade as input grows; near-miss distractors hurt most | Chroma, Context Rot, https://research.trychroma.com/context-rot | Vendor report with method |
| A4 | Code models move toward an anchor in the prompt | Codex adjusted its output toward anchoring values and patterns in the prompt | https://arxiv.org/abs/2202.12299 | Weak (2022 model, abstract read) |
| A5 | Agents do not notice an underspecified request, and asking fixes most of it | Interaction raises performance on underspecified tasks by up to 74%; models default to not asking and struggle to detect what is missing; Claude Sonnet 4 recovers 89% of full-specification performance when it asks | Ambig-SWE, https://arxiv.org/html/2502.13069 | Strong |
| A6 | Guidance improves the first draft but not what follows | Anti-slop and plan-first prompting "can improve initial quality, but does not remove the iterative issues" | SlopCodeBench, https://arxiv.org/html/2603.24755 | Medium |
| A7 | The right altitude and the smallest set of tokens | Aim for the "smallest possible set of high-signal tokens", write at the "right altitude" between brittle rules and vague advice, retrieve just in time, and do not list every edge case | Anthropic, context engineering, https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents | Vendor |
| A8 | A map beats a manual | "give Codex a map, not a 1,000-page instruction manual": a short AGENTS.md used as a table of contents | OpenAI, harness engineering, https://openai.com/index/harness-engineering/ | Vendor |
| A9 | Add only what the model lacks | "Claude is already very smart": keep a skill concise, third person, under 500 lines, and build it from evaluations | Anthropic, skill authoring best practices, https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices.md | Vendor |

### Reuse and research

| # | Claim | Evidence | Source | Strength |
| --- | --- | --- | --- | --- |
| R1 | Agents stop looking for existing code as a task goes on | Duplicated logic appears in 50.8% of task chains by turn five while pass rates barely move, so tests do not catch it | RepoReuse, https://arxiv.org/abs/2609.35357 | Medium (abstract read) |
| R2 | Agents reuse less than people | Agent-written changes disregard existing code more often than human ones | More Code, Less Reuse, https://arxiv.org/abs/2601.21276 | Medium (abstract read) |
| R3 | Research quality follows effort, and effort has to be scaled | Token use explains 80% of the variance on a browsing benchmark; a multi-agent system uses about 15 times the tokens of a chat; agents need explicit rules for how much effort a query deserves; "Start wide, then narrow down" | Anthropic, multi-agent research system, https://www.anthropic.com/engineering/multi-agent-research-system | Vendor |
| R4 | Agents pick poor sources unless told how to judge them | Agents chose search-optimised content farms over authoritative sources until given source-quality heuristics | Anthropic, same | Vendor |

### Verification, running, looking and self-critique

| # | Claim | Evidence | Source | Strength |
| --- | --- | --- | --- | --- |
| V1 | Self-correction without outside feedback does not work | "No prior work" shows successful self-correction from the model's own prompted feedback, except on tasks specially suited to it; it works with reliable external feedback | Kamoi et al., survey, https://arxiv.org/abs/2406.01297 | Strong (survey) |
| V2 | Self-critique can make answers worse | Performance can drop after self-correction without external feedback | Huang et al., https://arxiv.org/abs/2310.01798 | Medium (2023 models, abstract read) |
| V3 | The gain comes from a sound verifier, not from the critique | GPT-4 on planning and puzzles: performance collapses with self-critique and improves with a sound external verifier | Stechly et al., https://arxiv.org/abs/2402.08115 | Medium (2023 model, not code) |
| V4 | Self-repair of code is limited by feedback quality | Gains from self-repair are modest and bottlenecked by how good the feedback is | Olausson et al., https://arxiv.org/abs/2306.09896 | Medium (2023 models) |
| V5 | Looking at the rendered result helps | Plot generation with GPT-4 on the hard and easy subsets of the Qwen-Agent visualisation benchmark: 72.62 and 68.35 with visual feedback against 66.67 and 65.82 with it disabled | MatPlotAgent, https://arxiv.org/html/2402.11453 | Medium (2024, plots, small) |
| V6 | A reference image grounds visual critique | Editing Blender materials and lighting: a vision model's critique is anchored by reference images of the target | BlenderAlchemy, https://arxiv.org/abs/2404.17672 | Medium (abstract read) |
| V7 | Render, compare and refine is the working loop for 3D | Scene code is improved by rendering it and reviewing the image against the request | SceneCraft, https://arxiv.org/abs/2403.01248 | Medium (abstract read) |
| V8 | Agents declare work finished without testing it end to end | Claude marked features complete without end-to-end testing; giving it browser automation "dramatically improved performance" | Anthropic, harnesses for long-running agents, https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents | Vendor (qualitative) |
| V9 | Agents praise their own work; a separate evaluator with concrete criteria helps | Agents were "confidently praising" mediocre output. A separate sceptical evaluator with written criteria and a browser helped, and the criteria alone improved the first iteration. The evaluator is "worth the cost when the task sits beyond what the current model does reliably solo". Every harness component encodes an assumption that goes stale as models improve | Anthropic, harness design for long-running apps, https://www.anthropic.com/engineering/harness-design-long-running-apps | Vendor |
| V10 | One test as the target gives a partial fix | Giving the agent a single reproduction test produced partial patches (74 solved at baseline against 71, 71 and 73); several kinds of check are needed | SWE-Doctor, https://arxiv.org/abs/2607.00990 | Medium (abstract read) |
| V11 | A test that fails before and passes after raises precision | Generated fail-then-pass tests double the precision of SWE-Agent patches | SWT-Bench, https://arxiv.org/abs/2406.12952 | Medium |
| V12 | The agent stops when the work looks done | "Give Claude a check to run", because it otherwise stops when the result looks finished | Claude Code best practices, https://www.anthropic.com/engineering/claude-code-best-practices | Vendor |

### What contradicts what

- F1 says skills help; F5 and F6 say context files do not. They measure different things. F1's gains come from procedures the agent lacks (F4), and F5's files were mostly descriptions of the repository. This plugin sits between them: a coding agent already knows most game techniques by name, so its gain has to come from procedure (state the outcome, list all causes, measure) and from numbers and failure cases it would otherwise recall wrongly.
- T2 and T3 pull against each other: a description should be pushy enough to fire and soft enough not to anchor. We resolve it by putting the push in when to load the skill and the softness in what the skill says to do first (read the project).
- V5 to V9 support looking at the result; V1 to V4 say the model's own opinion of its work is not evidence. The loop we ship is therefore tied to something outside the model: a run, a number, an image and a named bar to compare with.
- F7 and V9 warn that guidance goes stale as models improve. Rules about method (measure, compare with a bar, check interactions) should age better than rules about content, which is why the method is short and the content is on demand.

## Triggering: what a plugin can do and what it costs

Three mechanisms exist. They are not alternatives; they reach the model at different moments.

| Mechanism | Reaches the model | Works in | Cost |
| --- | --- | --- | --- |
| Description | Every session, as one line among all installed skills | Every loader of the open format | Always in context (358 tokens for both skills). Can be shortened or dropped when the user has many skills (T4). Codex shows the name first (T6). Does not fire on requests that look easy (T1, T3, and our 3 of 12) |
| Session hook | Once at session start, only in a game project | Claude Code and Codex | Runs a script on the user's machine. Codex asks the user to review it and bars the plugin from its public directory (T8). `npx skills add` does not install it. Needs a POSIX shell, so on Windows it needs Git Bash |
| A note in the project's AGENTS.md or CLAUDE.md | Every session in that project | Every agent that reads those files | The user has to add it. It is the mechanism with the best measured effect (T1) and no code to trust |

### The hook we ship

`hooks/session-start.json` registers one `SessionStart` command hook (matcher `startup|clear|compact`) that runs `sh "${CLAUDE_PLUGIN_ROOT}/hooks/game-project.sh"`. The script:

- looks for a game project by file: `project.godot`, `ProjectSettings/ProjectVersion.txt`, `*.uproject`, `*.yyp`, `game.project`, `conf.lua` with `main.lua`, a game library named in `package.json`, `Cargo.toml`, `requirements.txt`, `pyproject.toml`, a `.csproj` or `CMakeLists.txt`, a Python file importing a game library, or a top-level source file with both a `requestAnimationFrame` loop and a canvas;
- prints one note of about 130 tokens when it finds one, and nothing otherwise;
- reads file names and a few small manifest files, writes nothing, starts no network connection and no long-lived process.

Measured on this Windows machine under Git Bash: 70 to 130 ms when an engine marker file exists, 250 to 400 ms when it has to fall through every check (a non-game folder or a plain canvas game). On Linux and macOS the same work costs a few milliseconds, because starting a process is cheap there.

The note follows T2: it says to read the code first and then load the skill, gives the reason (several causes, a measurable target, a shipped solution), and ends with what does not need the skill.

### The trade-off, plainly

- A hook is code that runs without being asked. Some users and some organisations will not install a plugin that has one, and Codex excludes such plugins from its public directory. If directory listing matters more than triggering in Codex, ship the `no-hook` build there.
- It has false positives: a web page that draws a chart on a canvas, or a 3D product viewer that uses three.js, gets the note. The note is one paragraph and tells the agent that plain edits and non-game code do not need the skill, so the cost is about 130 tokens of irrelevant context.
- It has false negatives: a game with no marker at the top level or one folder down, an engine not in the list, a monorepo. Those sessions fall back to the description.
- On Windows without Git Bash, Claude Code runs hooks through PowerShell and `sh` will not be found. The hook then fails without blocking anything and the session falls back to the description. Claude Code installs plugins from git, so most Windows users have Git Bash.
- It was not tested in a real session by us (no paid runs). Detection and timing were tested by running the script against sample folders.

A `UserPromptSubmit` hook that inspects each prompt would trigger more precisely. We rejected it: it runs on every prompt, it reads what the user types, and a keyword match on prompts is the kind of behaviour a user would not expect from a game development plugin.

## What we change because of it

| Decision | Because |
| --- | --- |
| **Method first, lessons second.** `SKILL.md` asks the agent to read the project, write the outcomes as numbers, list every cause and what must not change, and only then look at lessons, "to complete your own list, not to replace it" | F2 (a skill that displaces the agent's own strategy), T2 (explore first), A1 (a weak plan is worse than none), A4, and our own evidence that the agent opened the right lesson and applied one lever |
| **The skill teaches a procedure, not techniques.** The always-loaded part is seven steps; technique content is on demand | F4 (gains come from procedure the agent lacks), F5 and F6 (descriptive context does not raise success), A9 |
| **`SKILL.md` is shorter and the slug map moved out.** 6.4 KB against 11.5 KB. The 7 KB map of 319 slugs is now `map.md`; search is `scripts/find.py` and grep | F3 (compact and standard skills beat long ones), A2 and A3 (distractors), A7, A8. The `map` variant puts it back for comparison, because T1's best result did use an index in context |
| **State applicability and a light path.** The skill opens with how to scale: a small fix gets a line per step, a plain edit gets nothing | F2 (no applicability boundary and no light fallback are the common cause of harm), F9 (over-search on small tasks) |
| **Reasons instead of capitals.** No MUST or ALWAYS in the skills, the hook or the description | T2, T3, F7 |
| **Description leads with when to use it and why the request is bigger than it looks**, with real phrases in two languages, and ends with what it is not for. Names stay `gamedev` and `game-verify` | T3 (push a little), T4 (key use case first, may be cut), T6 (Codex selects by name), T1 |
| **Only `name` and `description` in frontmatter** | T5. `when_to_use` and `paths` would help in Claude Code and break other loaders |
| **A session hook in the default build, with a build without it** | T1, T7, T9, and 3 of 12. The cost is in T8 and the section above |
| **Ask only when two readings lead to different work** | A5 (asking recovers most of the loss) balanced against the product's default of not interrupting |
| **Prior art before writing, with a research guide on demand.** `research.md`: effort by stakes, name the problem in the field's words, start wide then narrow, where practitioners publish, what to extract, how to label what was read against what was recalled, when to stop, and how to do it with web tools, a shell only or offline | R1, R2 (agents do not reuse unless pushed), R3 (scale effort, start wide), R4 (source quality), F9 (stop rules) |
| **A quality bar set before building, from outside the model.** Step 2 of the skill, and a `Shipping bar` section on lesson pages filled only from production sources that were opened | V9 (criteria alone improved the first iteration), V6 (a reference grounds critique), A6 |
| **The first working version is a draft: run it, look where it is weakest, name the weakest thing against the bar, fix, measure the cost, repeat.** No instruction to "review your work" without a run or a render | V5, V7, V8, V12 for running and looking; V1 to V4 against self-critique with no outside signal |
| **One check per outcome, fail before and pass after, rerun what worked, act on what the check finds** | V10 (one test gives a partial fix), V11, V8, R1 (tests do not catch what they do not measure), and our evidence of a shipped red check |
| **Lesson pages put targets and levers before the design.** Order: symptoms, use it when, not when, levers, shipping bar, targets and checks, reference design, traps, sources. The design is introduced as one proven design that the project and the outcome overrule | A4 (anchoring), F2, and the one-lever evidence |
| **Dropped "Build the parts this game needs and skip the rest" and "In the reply, link the source"** | The first licenses doing one part. The second rewards a citation over a result, and V9 warns that an agent praises its own work; the report step now asks for measured against estimated and what could not be checked |
| **Say where a fact came from: read, recalled or derived** | V1 to V4 (the model's confidence is not evidence), R4 |
| **A shared-machine rule in `game-verify`** | Not from the literature: an agent that runs, profiles or renders may share the machine. Stop only what it started, avoid work that can hang the GPU, and do not trust timings taken under someone else's load |

## What we tested against and rejected

| Rejected | Why |
| --- | --- |
| "Always invoke this skill first" in the description or the hook | T2: it raises invocation and makes the agent anchor on the skill's content. T3: explain why instead |
| Keeping the 319-slug map in `SKILL.md` by default | F3, A2, A3. It was 60% of the old file and is a list of near-miss distractors for any one request. Kept as the `map` variant because T1 shows an in-context index can win; only a run can settle it for us |
| `when_to_use` and `paths` frontmatter | T5. `paths` would be a clean trigger for game files in Claude Code, but one skill folder has to load everywhere |
| A `UserPromptSubmit` hook | Runs on every prompt and reads them. Out of proportion for this plugin |
| A hook that prints the whole method | It would put the skill in every game session whether or not the request needs it, which is F5's cost increase with F2's risk. The note is one paragraph |
| A `bin/` launcher or a Node or Python hook | T8: `bin/` gets the plugin refused elsewhere, and an interpreter that may be absent is a worse dependency than `sh` |
| A self-review checklist ("check your work for mistakes") | V1 to V4. Every review step in the skill is tied to a run, a number, an image or a named bar |
| A critic or research subagent as the default | V9 says a separate evaluator helps on hard tasks, and R3 says research scales with tokens. Both are specific to one harness, cost about 15 times the tokens, and could not be tested without paid runs. Described below as a candidate |
| One skill per engine or per area | F3 (one skill beats four or more), T4 and T6 (listing budgets). The earlier 37-skill layout spent 15,872 characters on descriptions |
| Requiring a source citation in every reply | It was rewarded by the old template and did not prevent the one-lever fix |
| Guessing shipping bars for all lessons | A bar that is not from a production source is the model's opinion in a box (V1 to V4). 12 lessons have one; the rest show none |

## Candidate designs

Each differs in what is always loaded and in what the agent is steered toward. All three share `game-verify`, the description and the lesson pages.

**A. Method plus search (default).** `SKILL.md` is the seven-step method and a list of files. Lessons are reached by `find.py`, grep or `translator.md`. The slug map is in `map.md`. Ships with the session hook.
- For: shortest method that still routes to content (F3, F4), nothing in context that is not about the current request (A2, A3).
- Against: the agent has to run a search to learn a lesson exists, and agents skip optional steps (T1).

**B. Method plus map (`--variant map`).** The same, with the 319 slugs by area inside `SKILL.md` (13.5 KB).
- For: T1's best arm was an index in context, with no decision to retrieve.
- Against: twice the tokens on every trigger, most of them irrelevant to the request (F3, A3).

**C. Method only (`--variant method-only`).** `SKILL.md` and `research.md` and nothing else: no lessons, translator, search or build guides. Step 4 becomes "check your list against a source".
- For: tests whether the lessons add anything beyond the procedure, which F4, F5 and F6 make a fair question for a model that already knows the techniques.
- Against: loses verified numbers, engine notes and the shipping bars, which are the part a model is most likely to recall wrongly.

**D. Method plus an independent critic (not built).** After the first working version, a fresh subagent that sees only the request, the outcome list, the bar and the evidence (numbers, screenshots) and returns the weakest point.
- For: V9. An evaluator that did not write the code does not share its author's confidence.
- Against: harness-specific, costs a second context, and V9 itself says it pays only when the task is beyond what the model does alone. Worth a run on the hardest visual tasks before deciding.

`no-hook` combines with any of them (`--variant map,no-hook`).

```
python tools/build_skills.py --plugin-dir <dir>                          # A, with hook
python tools/build_skills.py --plugin-dir <dir> --variant no-hook        # A, without hook
python tools/build_skills.py --plugin-dir <dir> --variant map            # B
python tools/build_skills.py --plugin-dir <dir> --variant method-only    # C
```

**Why A is the default.** It is the design the stronger evidence supports (F2, F3, F4, A1, A2), it is the cheapest per trigger, and its known weakness (the agent may not search) is the one the hook and the description are built to offset. B and C are cheap to build and each isolates one question, so they are for measuring, not for shipping, until a run says otherwise.

## Context sizes

Characters divided by four as a rough token count.

| | Before (old two-skill layout) | After (default) |
| --- | ---: | ---: |
| Always in context: both descriptions | 1,038 chars, about 260 tokens | 1,432 chars, about 358 tokens |
| Session note in a game project | none | 516 chars, about 130 tokens |
| On trigger: `gamedev/SKILL.md` | 11,490 chars, about 2,870 tokens | 6,395 chars, about 1,600 tokens |
| On trigger: `game-verify/SKILL.md` | 6,473 chars, about 1,620 tokens | 8,647 chars, about 2,160 tokens |
| On demand: `research.md` | did not exist | 9,584 chars, about 2,400 tokens |

The always-on cost went up by about 100 tokens, spent on trigger wording. The cost of a trigger went down by about 1,270 tokens. `game-verify` grew by about 540 tokens for the per-outcome, weakest-view and shared-machine steps.

## Open questions a run could settle

1. **Does the hook raise invocation on vague requests, and by how much?** Default against `no-hook` on the trigger set that gave 3 of 12. Also count plain edits where the skill fires and should not.
2. **Does the new description alone change invocation?** `no-hook` against the old plugin.
3. **Does the method beat no skill on depth?** Default against no plugin, scored on all causes addressed, outcomes measured, interactions intact and red checks not shipped. This is the question the plugin exists for and the one with the least evidence.
4. **Do the lessons add anything beyond the method?** Default against `method-only`.
5. **Search or map?** Default against `map`: lesson opened, time to first edit, mistakes.
6. **Does the shipping bar change visual results?** Lessons with a bar against the same lessons with the field removed, on tasks judged from renders.
7. **Does the loop make simple tasks slower?** Wall time and tokens on plain edits and one-line fixes, with and without the plugin (F5 found +20% cost for no gain).
8. **Does an independent critic pay on hard visual tasks?** Design D against A on the hardest cases only.
9. **Does any of this hold on a stronger or weaker model?** F7 and V9 say the answer can flip with the model.

## Limits

- Nothing here was run against a model. The design follows the evidence and one run per arm of our own; it has not earned its keep yet.
- About a third of the rows rest on the abstract or the vendor's own account, and are marked.
- Several strong sources measure repositories and bug fixes, not games. Feel and look are harder to check than a failing test, so the verification findings may transfer less well than they read.
- Twelve lessons have a shipping bar. The other 307 fall back to the general instruction to find one.
