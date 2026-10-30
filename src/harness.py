"""PythonBOLT check harness.

Runs inside Pyodide (browser) and in tools/verify.py (offline). Learner code runs
in a fresh namespace seeded by the lesson's setup; then one task's check code runs
against that namespace with a few helpers (need, expect, cases, printed, _src).
"""
import copy
import io
import json
import traceback
from contextlib import redirect_stdout

_USER = "<your code>"


def _short(x, limit=140):
    r = repr(x)
    return r if len(r) <= limit else r[: limit - 3] + "..."


def _helpers(ns, out, src):
    def need(*names):
        for n in names:
            if n not in ns:
                raise AssertionError(f"I can't find `{n}` yet. Did you define it, spelled exactly like that?")

    def expect(got, want, what):
        if got != want:
            raise AssertionError(f"{what} should be {_short(want)}, but it is {_short(got)}.")

    def call(fn, args, label):
        shown = ", ".join(_short(a, 60) for a in args)
        try:
            with redirect_stdout(io.StringIO()):
                return fn(*copy.deepcopy(args))
        except RecursionError:
            raise AssertionError(f"{label}({shown}) hit Python's recursion limit. Is your base case reachable?")
        except Exception as e:
            raise AssertionError(f"{label}({shown}) crashed with {type(e).__name__}: {e}")

    def cases(fn, tests, norm=None, tol=None):
        if isinstance(fn, str):
            need(fn)
            label, fn = fn, ns[fn]
        else:
            label = getattr(fn, "__name__", "your function")
        if not callable(fn):
            raise AssertionError(f"`{label}` should be a function.")
        for args, want in tests:
            if not isinstance(args, tuple):
                args = (args,)
            got = call(fn, args, label)
            if tol is not None:
                ok = isinstance(got, (int, float)) and abs(got - want) <= tol
            else:
                try:
                    ok = (norm(got) == norm(want)) if norm else got == want
                except Exception:
                    ok = False
            if not ok:
                shown = ", ".join(_short(a, 60) for a in args)
                raise AssertionError(f"{label}({shown}) returned {_short(got)}, expected {_short(want)}.")

    def nested_sorted(x):
        return sorted(sorted(g) for g in x)

    return {
        "need": need,
        "expect": expect,
        "cases": cases,
        "call": call,
        "nested_sorted": nested_sorted,
        "printed": lambda: out.getvalue(),
        "_src": src,
    }


def _format_error(e):
    if isinstance(e, SyntaxError) and e.filename == _USER:
        return f"SyntaxError on line {e.lineno}: {e.msg}"
    frames = [f for f in traceback.extract_tb(e.__traceback__) if f.filename == _USER]
    where = f" (line {frames[-1].lineno})" if frames else ""
    return f"{type(e).__name__}{where}: {e}"


def pb_run(setup, code, check):
    """Return a JSON string: {stdout, error, ok, msg}. ok is None when there is no check."""
    ns = {"__name__": "__main__"}
    out = io.StringIO()
    res = {"stdout": "", "error": None, "ok": None, "msg": ""}
    exec(setup, ns)
    try:
        with redirect_stdout(out):
            exec(compile(code, _USER, "exec"), ns)
    except BaseException as e:  # noqa: BLE001 - surface every learner error
        res["stdout"] = out.getvalue()[-20000:]
        res["error"] = _format_error(e)
        res["ok"] = False if check else None
        return json.dumps(res)
    res["stdout"] = out.getvalue()[-20000:]
    if check:
        scope = dict(ns)
        scope.update(_helpers(ns, out, code))
        try:
            with redirect_stdout(io.StringIO()):
                exec(check, scope)
            res["ok"] = True
        except AssertionError as e:
            res["ok"] = False
            res["msg"] = str(e) or "Not quite. Compare your result with the task."
        except Exception as e:  # noqa: BLE001
            res["ok"] = False
            res["msg"] = f"Checking your answer raised {type(e).__name__}: {e}"
    return json.dumps(res)
