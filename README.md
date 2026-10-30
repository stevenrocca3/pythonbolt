# PythonBOLT

Learn Python for NeetCode with simple, interactive exercises. It's a SQLBolt-style course: 43 short lessons, 195 auto-checked tasks, and every NeetCode 150 problem mapped to the lesson that unlocks it.

## Run it

```sh
cd pythonbolt
python3 -m http.server 8765
# open http://127.0.0.1:8765
```

Python runs in your browser (Pyodide in a Web Worker, with a 6s limit per run). It needs an internet connection the first time, to load Pyodide and CodeMirror from CDNs. Progress is saved in your browser's localStorage.

## Layout

| Path | What |
| --- | --- |
| `src/lessons/*.txt` | lesson source: theory (mini-markdown), tip, exercise, setup, starter, tasks with checks and solutions |
| `src/unlocks.txt` | lesson id → NeetCode 150 problem numbers |
| `src/harness.py` | check runner used in the browser and by the verifier |
| `src/neetcode150.json` | the 150 problems (refresh with `tools/build.py path/to/tracker.xlsx`) |
| `tools/build.py` | compiles everything into `js/content.js` |
| `tools/verify.py` | proves every starter fails and every cumulative solution passes |
| `js/app.js`, `js/runner.js`, `css/style.css` | the site |

## Editing lessons

1. Edit the relevant `src/lessons/*.txt`. Sections start with `=== lesson-id` and `--- section`. In code fences, wrap new syntax in `⟦ ⟧` to highlight it.
2. `python3 tools/build.py`
3. `python3 tools/verify.py [lesson-id ...]` must print `ALL GOOD`.

Check helpers available in a task's `check`: `need(*names)`, `expect(got, want, label)`, `cases(fn_name, [(args, want), ...], norm=None, tol=None)`, `call(fn, args, label)`, `nested_sorted`, `printed()`, and `_src` (the learner's code).
