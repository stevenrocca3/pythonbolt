"""Compile src/lessons/*.txt + src/unlocks.txt + src/neetcode150.json into js/content.js.

Usage: python3 tools/build.py [path/to/NeetCode_150_Tracker.xlsx]
Passing the tracker spreadsheet refreshes src/neetcode150.json from it first.
"""
import html
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
PROBLEMS = SRC / "neetcode150.json"

PARTS = [
    "Start here",
    "Python fundamentals",
    "Functions & collections",
    "Pattern idioms",
    "Objects & recursion",
    "Graphs",
    "Dynamic programming & math",
    "Finish",
]

SECTIONS = {"theory", "tip", "exercise", "setup", "starter", "task", "check", "solution"}


# ---------- lesson source parsing ----------

def parse_lessons(text):
    lessons = []
    cur = sec = None
    buf = []

    def flush():
        if cur is None or sec is None:
            return
        body = "\n".join(buf).strip("\n")
        if sec == "task":
            cur["tasks"].append({"text": body, "check": "", "solution": ""})
        elif sec in ("check", "solution"):
            cur["tasks"][-1][sec] = body
        else:
            cur[sec] = body

    for line in text.splitlines():
        if line.startswith("=== "):
            flush()
            cur = {"id": line[4:].strip(), "tasks": []}
            lessons.append(cur)
            sec, buf = "meta", []
        elif line.startswith("--- ") and line[4:].strip() in SECTIONS:
            if sec == "meta":
                for m in buf:
                    if m.strip():
                        k, v = m.split(":", 1)
                        cur[k.strip()] = v.strip()
            else:
                flush()
            sec, buf = line[4:].strip(), []
        else:
            buf.append(line)
    flush()
    return lessons


# ---------- tiny markdown ----------

def inline(s):
    codes = []

    def stash(m):
        codes.append(f"<code>{html.escape(m.group(1))}</code>")
        return f"\x00{len(codes) - 1}\x00"

    s = re.sub(r"`([^`]+)`", stash, s)
    s = html.escape(s, quote=False)
    s = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", s)
    s = re.sub(r"(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])", r"<em>\1</em>", s)
    s = re.sub(r"\[([^\]]+)\]\(([^)]+)\)", r'<a href="\2" target="_blank" rel="noopener">\1</a>', s)
    return re.sub(r"\x00(\d+)\x00", lambda m: codes[int(m.group(1))], s)


def code_block(lines):
    # ⟦ ⟧ markers vanish when rendered; pad before trailing comments so they stay aligned.
    fixed = []
    for line in lines:
        i = line.find("  #")
        n = line.count("⟦", 0, i) + line.count("⟧", 0, i) if i > 0 else 0
        fixed.append(line[:i] + " " * n + line[i:] if n else line)
    body = html.escape("\n".join(fixed), quote=False)
    body = body.replace("⟦", "<mark>").replace("⟧", "</mark>")
    return f'<pre class="syntax"><code>{body}</code></pre>'


def table(rows):
    cells = [[c.strip() for c in r.strip().strip("|").split("|")] for r in rows]
    cells = [r for r in cells if not all(re.fullmatch(r":?-{2,}:?", c) for c in r)]
    head = "".join(f"<th>{inline(c)}</th>" for c in cells[0])
    body = "".join("<tr>" + "".join(f"<td>{inline(c)}</td>" for c in r) + "</tr>" for r in cells[1:])
    return f'<div class="table-wrap"><table><thead><tr>{head}</tr></thead><tbody>{body}</tbody></table></div>'


def md(text):
    if not text:
        return ""
    out, lines, i = [], text.splitlines(), 0
    while i < len(lines):
        line = lines[i]
        if line.startswith("```"):
            j = i + 1
            while j < len(lines) and not lines[j].startswith("```"):
                j += 1
            out.append(code_block(lines[i + 1 : j]))
            i = j + 1
        elif line.startswith("|"):
            j = i
            while j < len(lines) and lines[j].startswith("|"):
                j += 1
            out.append(table(lines[i:j]))
            i = j
        elif re.match(r"(- |\d+\. )", line):
            tag = "ul" if line.startswith("- ") else "ol"
            items = []
            while i < len(lines) and re.match(r"(- |\d+\. )", lines[i]):
                items.append(re.sub(r"^(- |\d+\. )", "", lines[i]))
                i += 1
            out.append(f"<{tag}>" + "".join(f"<li>{inline(x)}</li>" for x in items) + f"</{tag}>")
        elif line.startswith("### "):
            out.append(f"<h3>{inline(line[4:])}</h3>")
            i += 1
        elif not line.strip():
            i += 1
        else:
            para = []
            while i < len(lines) and lines[i].strip() and not re.match(r"(```|\||- |\d+\. |### )", lines[i]):
                para.append(lines[i])
                i += 1
            out.append(f"<p>{inline(' '.join(para))}</p>")
    return "\n".join(out)


# ---------- NeetCode problems ----------

def load_problems(xlsx):
    import openpyxl

    ws = openpyxl.load_workbook(xlsx, read_only=True)["NeetCode 150"]
    probs = []
    for row in ws.iter_rows(min_row=2, values_only=True):
        if row[0] is None:
            continue
        probs.append({"id": int(row[0]), "name": row[1], "url": row[2], "cat": row[3], "diff": row[4]})
    return probs


def load_unlocks():
    mapping = {}
    for line in (SRC / "unlocks.txt").read_text().splitlines():
        if line.strip() and not line.startswith("#"):
            lid, nums = line.split(":", 1)
            mapping[lid.strip()] = [int(n) for n in nums.replace(",", " ").split()]
    return mapping


def build(xlsx=None):
    lessons = []
    for f in sorted((SRC / "lessons").glob("*.txt")):
        lessons += parse_lessons(f.read_text())
    ids = [l["id"] for l in lessons]
    assert len(ids) == len(set(ids)), "duplicate lesson ids"

    unlocks = load_unlocks()
    unknown = set(unlocks) - set(ids)
    assert not unknown, f"unlocks.txt names unknown lessons: {unknown}"
    seen = sorted(n for v in unlocks.values() for n in v)
    assert seen == list(range(1, 151)), "every NeetCode problem 1-150 must be mapped exactly once"

    if xlsx:
        PROBLEMS.write_text(json.dumps(load_problems(xlsx), indent=1) + "\n")
    problems = json.loads(PROBLEMS.read_text())
    lesson_of = {n: lid for lid, ns in unlocks.items() for n in ns}
    for p in problems:
        p["lesson"] = lesson_of[p["id"]]

    num = 0
    out = []
    for l in lessons:
        kind = l.get("kind", "lesson")
        if kind in ("lesson", "review"):
            num += 1
            label = f"Lesson {num}"
        else:
            label = {"intro": "Introduction", "end": "Lesson X"}[kind]
        out.append({
            "id": l["id"],
            "label": label,
            "title": l["title"],
            "kind": kind,
            "part": int(l["part"]),
            "theory": md(l.get("theory", "")),
            "tip": md(l.get("tip", "")),
            "exercise": md(l.get("exercise", "")),
            "setup": l.get("setup", ""),
            "starter": l.get("starter", ""),
            "tasks": [{"text": inline(t["text"]), "check": t["check"], "solution": t["solution"]} for t in l["tasks"]],
            "unlocks": unlocks.get(l["id"], []),
        })

    data = {
        "parts": PARTS,
        "lessons": out,
        "problems": problems,
        "harness": (SRC / "harness.py").read_text(),
    }
    js = "// Generated by tools/build.py. Edit src/ and rebuild.\nwindow.PB = " + json.dumps(data, ensure_ascii=False) + ";\n"
    (ROOT / "js" / "content.js").write_text(js)
    tasks = sum(len(l["tasks"]) for l in out)
    print(f"built {len(out)} lessons, {tasks} tasks, {len(problems)} problems -> js/content.js")
    return lessons


if __name__ == "__main__":
    build(Path(sys.argv[1]) if len(sys.argv) > 1 else None)
