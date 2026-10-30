"""Verify every exercise: the starter code must FAIL each task's check, and the
cumulative solutions (task 1..i) must PASS task i's check.

Usage: python3 tools/verify.py [lesson-id ...]
"""
import json
import multiprocessing as mp
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "src"))
sys.path.insert(0, str(ROOT / "tools"))

from build import SRC, parse_lessons  # noqa: E402
from harness import pb_run  # noqa: E402

TIMEOUT = 20


def _run(q, setup, code, check):
    q.put(json.loads(pb_run(setup, code, check)))


def run(setup, code, check):
    q = mp.Queue()
    p = mp.Process(target=_run, args=(q, setup, code, check))
    p.start()
    p.join(TIMEOUT)
    if p.is_alive():
        p.terminate()
        return {"ok": False, "msg": "TIMEOUT", "error": None}
    return q.get()


def main(only):
    lessons = []
    for f in sorted((SRC / "lessons").glob("*.txt")):
        lessons += parse_lessons(f.read_text())
    failures = 0
    for l in lessons:
        if only and l["id"] not in only:
            continue
        setup, starter = l.get("setup", ""), l.get("starter", "")
        sols = []
        for i, t in enumerate(l["tasks"], 1):
            tag = f"{l['id']} task {i}"
            if not t["check"] or not t["solution"]:
                print(f"FAIL {tag}: missing check or solution")
                failures += 1
                continue
            r = run(setup, starter, t["check"])
            if r["ok"]:
                print(f"FAIL {tag}: starter already passes")
                failures += 1
            sols.append(t["solution"])
            r = run(setup, "\n\n".join(sols), t["check"])
            if not r["ok"]:
                print(f"FAIL {tag}: solution fails -> {r['error'] or r['msg']}")
                failures += 1
        print(f"ok   {l['id']} ({len(l['tasks'])} tasks)")
    print("ALL GOOD" if not failures else f"{failures} failure(s)")
    return failures


if __name__ == "__main__":
    sys.exit(1 if main(set(sys.argv[1:])) else 0)
