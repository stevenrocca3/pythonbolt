(function () {
  const { parts, lessons, problems, harness } = window.PB;
  lessons.forEach((l, i) => (l.index = i));
  const lessonById = Object.fromEntries(lessons.map((l) => [l.id, l]));
  const $ = (sel, root = document) => root.querySelector(sel);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  // ---------- progress (per-browser convenience; everything works without it) ----------
  const KEY = "pythonbolt:v1";
  const state = (() => {
    try {
      const s = JSON.parse(localStorage.getItem(KEY));
      if (s && s.lessons && s.done) return s;
    } catch (e) {}
    return { lessons: {}, done: {} };
  })();
  const save = () => {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
  };
  const prog = (id) => state.lessons[id] || (state.lessons[id] = { solved: [], code: null, visited: false });
  const solvedCount = (l) => l.tasks.filter((_, i) => prog(l.id).solved[i]).length;
  const isComplete = (l) => (l.tasks.length ? solvedCount(l) === l.tasks.length : prog(l.id).visited);
  const status = (l) => (isComplete(l) ? "done" : solvedCount(l) || prog(l.id).code ? "started" : "new");
  const firstUnsolved = (l) => l.tasks.findIndex((_, i) => !prog(l.id).solved[i]);
  const shortNum = (l) => (l.kind === "intro" ? "i" : l.kind === "end" ? "X" : l.label.replace("Lesson ", ""));

  // ---------- theme ----------
  const THEME_KEY = "pythonbolt:theme";
  const applyTheme = (t) => (t ? document.documentElement.setAttribute("data-theme", t) : document.documentElement.removeAttribute("data-theme"));
  try { applyTheme(localStorage.getItem(THEME_KEY)); } catch (e) {}
  $("#themeBtn").addEventListener("click", () => {
    const dark = document.documentElement.getAttribute("data-theme") === "dark" ||
      (!document.documentElement.getAttribute("data-theme") && matchMedia("(prefers-color-scheme: dark)").matches);
    const next = dark ? "light" : "dark";
    applyTheme(next);
    try { localStorage.setItem(THEME_KEY, next); } catch (e) {}
  });

  // ---------- python runtime ----------
  const statusEl = $("#pyStatus");
  const STATUS_TEXT = { idle: "Python idle", loading: "Loading Python…", ready: "Python ready", running: "Running…", error: "Python failed to load" };
  const runner = new window.PBRunner(harness, (s) => {
    statusEl.dataset.state = s;
    statusEl.lastElementChild.textContent = STATUS_TEXT[s];
  });
  statusEl.dataset.state = "idle";

  // ---------- mobile drawer ----------
  const sidebar = $("#sidebar");
  const setDrawer = (open) => {
    document.body.classList.toggle("drawer-open", open);
    $("#menuBtn").setAttribute("aria-expanded", String(open));
  };
  $("#menuBtn").addEventListener("click", () => setDrawer(!document.body.classList.contains("drawer-open")));
  $("#scrim").addEventListener("click", () => setDrawer(false));

  // ---------- sidebar ----------
  function renderSidebar(currentId) {
    const counted = lessons.filter((l) => l.kind !== "intro" && l.kind !== "end");
    const done = counted.filter(isComplete).length;
    const resume = counted.find((l) => !isComplete(l));
    let html = `<div class="side-progress">
      <div class="side-progress-row"><strong>${done}</strong> of ${counted.length} lessons complete</div>
      <div class="bar"><span style="width:${(100 * done) / counted.length}%"></span></div>
      ${resume ? `<a class="resume" href="#/lesson/${resume.id}">Resume: ${esc(resume.label)} ›</a>` : ""}
    </div>`;
    parts.forEach((name, p) => {
      const inPart = lessons.filter((l) => l.part === p);
      if (!inPart.length) return;
      html += `<h4>${p >= 1 && p <= 6 ? `<span>Part ${p}</span>` : ""}${esc(name)}</h4><ol>`;
      for (const l of inPart) {
        html += `<li><a href="#/lesson/${l.id}" class="side-link is-${status(l)}${l.id === currentId ? " is-current" : ""}${l.kind === "review" ? " is-review" : ""}"${l.id === currentId ? ' aria-current="page"' : ""}>
          <span class="side-num">${isComplete(l) ? "✓" : shortNum(l)}</span><span class="side-title">${esc(l.title)}</span></a></li>`;
      }
      html += `</ol>`;
    });
    sidebar.innerHTML = html;
    const cur = $(".is-current", sidebar);
    if (cur && cur.scrollIntoView && sidebar.scrollHeight > sidebar.clientHeight) cur.scrollIntoView({ block: "nearest" });
  }

  // ---------- shared pieces ----------
  const highlight = (root) => {
    if (!window.CodeMirror || !CodeMirror.runMode) return;
    root.querySelectorAll("code.py-hl").forEach((el) => CodeMirror.runMode(el.textContent, "python", el));
  };

  function problemRow(p) {
    const owner = lessonById[p.lesson];
    const locked = !isComplete(owner);
    const done = !!state.done[p.id];
    return `<li class="prob${done ? " is-done" : ""}${locked ? " is-locked" : ""}">
      <label class="prob-check"><input type="checkbox" data-pid="${p.id}"${done ? " checked" : ""} aria-label="Mark ${esc(p.name)} solved"></label>
      <a href="${esc(p.url)}" target="_blank" rel="noopener"><span class="prob-id">${p.id}</span>${esc(p.name)}</a>
      <span class="pill pill-${p.diff.toLowerCase()}">${p.diff}</span>
      ${locked ? `<span class="lock" title="Finish ${esc(owner.label)} first">🔒 ${esc(owner.label)}</span>` : `<span class="cat">${esc(p.cat)}</span>`}
    </li>`;
  }

  function renderRoadmap() {
    const counted = lessons.filter((l) => l.kind !== "intro" && l.kind !== "end");
    const unlocked = problems.filter((p) => isComplete(lessonById[p.lesson])).length;
    const solved = problems.filter((p) => state.done[p.id]).length;
    let html = `<div class="stats">
      <div><b>${counted.filter(isComplete).length}</b><span>of ${counted.length} lessons</span></div>
      <div><b>${unlocked}</b><span>of 150 problems unlocked</span></div>
      <div><b>${solved}</b><span>of 150 problems solved</span></div>
    </div>
    <label class="toggle"><input type="checkbox" id="hideDone"${state.hideDone ? " checked" : ""}> Hide solved problems</label>`;
    for (let p = 1; p <= 6; p++) {
      html += `<h2 class="rm-part"><span>Part ${p}</span> ${esc(parts[p])}</h2>`;
      for (const l of lessons.filter((x) => x.part === p)) {
        const probs = l.unlocks.map((id) => problems[id - 1]);
        const shown = state.hideDone ? probs.filter((x) => !state.done[x.id]) : probs;
        html += `<div class="rm-lesson is-${status(l)}">
          <a class="rm-head" href="#/lesson/${l.id}"><span class="side-num">${isComplete(l) ? "✓" : shortNum(l)}</span>${esc(l.title)}
          <small>${probs.length ? `unlocks ${probs.length}` : l.kind === "review" ? "review" : "foundation"}</small></a>
          ${shown.length ? `<ul class="probs">${shown.map(problemRow).join("")}</ul>` : ""}
        </div>`;
      }
    }
    return `<section class="roadmap">${html}</section>`;
  }

  function bindRoadmap(root, rerender) {
    root.addEventListener("change", (e) => {
      const t = e.target;
      if (t.dataset.pid) {
        state.done[t.dataset.pid] = t.checked;
        if (!t.checked) delete state.done[t.dataset.pid];
      } else if (t.id === "hideDone") {
        state.hideDone = t.checked;
      } else return;
      save();
      rerender();
    });
  }

  // ---------- views ----------
  const content = $("#content");
  let cm = null;

  function showRoadmap() {
    renderSidebar(null);
    content.innerHTML = `<article class="lesson wide"><div class="eyebrow">NeetCode 150</div><h1>The roadmap</h1>
      <p class="lede">Every NeetCode 150 problem, placed under the PythonBOLT lesson that gives you the Python it needs. Problems unlock as you finish lessons. Tick them off as you solve them.</p>
      <div id="rm">${renderRoadmap()}</div></article>`;
    const rm = $("#rm");
    bindRoadmap(rm, () => (rm.innerHTML = renderRoadmap()));
  }

  function showLesson(l) {
    const p = prog(l.id);
    if (!l.tasks.length && !p.visited) {
      p.visited = true;
      save();
    }
    renderSidebar(l.id);
    const prev = lessons[l.index - 1];
    const next = lessons[l.index + 1];
    const partName = parts[l.part];

    let ex = "";
    if (l.tasks.length) {
      const setupLines = l.setup ? l.setup.split("\n").length : 0;
      ex = `<section class="exercise" id="exercise" aria-labelledby="exTitle">
        <header class="ex-head"><h2 id="exTitle">Exercise</h2><span class="ex-count" id="exCount"></span></header>
        <div class="ex-intro">${l.exercise}</div>
        ${l.setup ? `<details class="given"${setupLines <= 12 ? " open" : ""}>
          <summary>Given data &amp; helpers <small>${setupLines} line${setupLines === 1 ? "" : "s"}, already run before your code</small></summary>
          <pre><code class="py-hl">${esc(l.setup)}</code></pre></details>` : ""}
        <div class="ex-grid">
          <div class="ex-main">
            <div class="editor-wrap">
              <div class="editor-bar"><span class="file">solution.py</span>
                <div class="editor-actions">
                  <button class="btn ghost" id="resetBtn" type="button">Reset</button>
                  <button class="btn primary" id="runBtn" type="button">Run <kbd>⌘↵</kbd></button>
                </div>
              </div>
              <div id="editor"></div>
            </div>
            <div class="output" id="output" aria-live="polite" hidden></div>
          </div>
          <div class="ex-side">
            <ol class="tasks" id="tasks"></ol>
            <div class="stuck" id="stuck"></div>
            <p class="gate" id="gate"></p>
          </div>
        </div>
      </section>`;
    }

    const probs = l.unlocks.map((id) => problems[id - 1]);
    const unlocks = probs.length ? `<section class="unlocks">
      <h2>Unlocks on NeetCode</h2>
      <p>Finish this lesson and you'll have all the Python ${probs.length === 1 ? "this problem needs" : `these ${probs.length} problems need`}.</p>
      <ul class="probs">${probs.map(problemRow).join("")}</ul></section>` : "";

    const nav = `<nav class="lesson-nav" id="lessonNav"></nav>`;

    content.innerHTML = `<article class="lesson">
      <div class="eyebrow">${esc(l.label)}${l.part >= 1 && l.part <= 6 ? ` · Part ${l.part}: ${esc(partName)}` : ""}</div>
      <h1>${esc(l.title)}</h1>
      <section class="theory">${l.theory}</section>
      ${l.tip ? `<aside class="tip"><h3>Did you know?</h3>${l.tip}</aside>` : ""}
      ${ex}
      ${unlocks}
      ${l.kind === "end" ? `<h2 class="end-rm">Your NeetCode 150 roadmap</h2><div id="rm">${renderRoadmap()}</div>` : ""}
      ${nav}
    </article>`;
    highlight(content);

    const renderNav = () => {
      const complete = isComplete(l);
      $("#lessonNav").innerHTML = `
        ${prev ? `<a class="nav-prev" href="#/lesson/${prev.id}">‹ ${esc(prev.title)}</a>` : "<span></span>"}
        ${next ? (complete
          ? `<a class="btn primary nav-next" href="#/lesson/${next.id}">Continue to ${esc(next.label)} ›</a>`
          : `<span class="nav-gate">Solve all tasks to continue <a href="#/lesson/${next.id}">or skip ›</a></span>`)
          : `<a class="btn primary nav-next" href="#/roadmap">Open the roadmap ›</a>`}`;
    };
    renderNav();

    bindUnlocks(content);
    if (l.kind === "end") bindRoadmap($("#rm"), () => ($("#rm").innerHTML = renderRoadmap()));
    if (l.tasks.length) mountExercise(l, renderNav);
  }

  // checkbox handling for the per-lesson "unlocks" list
  function bindUnlocks(root) {
    const list = $(".unlocks", root);
    if (!list) return;
    list.addEventListener("change", (e) => {
      const id = e.target.dataset.pid;
      if (!id) return;
      if (e.target.checked) state.done[id] = true;
      else delete state.done[id];
      save();
      e.target.closest(".prob").classList.toggle("is-done", e.target.checked);
    });
  }

  function makeEditor(host, value, onRun, onChange) {
    if (window.CodeMirror) {
      const ed = CodeMirror(host, {
        value,
        mode: "python",
        lineNumbers: true,
        indentUnit: 4,
        tabSize: 4,
        matchBrackets: true,
        autoCloseBrackets: true,
        viewportMargin: Infinity,
        extraKeys: {
          Tab: (c) => (c.somethingSelected() ? c.indentSelection("add") : c.replaceSelection("    ", "end")),
          "Shift-Tab": (c) => c.indentSelection("subtract"),
          "Cmd-Enter": onRun,
          "Ctrl-Enter": onRun,
        },
      });
      ed.on("change", onChange);
      return { get: () => ed.getValue(), set: (v) => ed.setValue(v), focus: () => ed.focus() };
    }
    const ta = document.createElement("textarea");
    ta.className = "fallback-editor";
    ta.spellcheck = false;
    ta.value = value;
    ta.addEventListener("input", onChange);
    ta.addEventListener("keydown", (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") onRun();
      if (e.key === "Tab") {
        e.preventDefault();
        ta.setRangeText("    ", ta.selectionStart, ta.selectionEnd, "end");
      }
    });
    host.appendChild(ta);
    return { get: () => ta.value, set: (v) => (ta.value = v), focus: () => ta.focus() };
  }

  function mountExercise(l, renderNav) {
    const p = prog(l.id);
    const out = $("#output");
    const runBtn = $("#runBtn");
    let saveTimer;

    cm = makeEditor($("#editor"), p.code ?? l.starter, run, () => {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => {
        p.code = cm.get();
        save();
      }, 400);
    });
    runner.start().catch(() => {});

    function renderTasks() {
      const cur = firstUnsolved(l);
      $("#exCount").textContent = `${solvedCount(l)} / ${l.tasks.length} tasks`;
      $("#tasks").innerHTML = l.tasks.map((t, i) => {
        const cls = p.solved[i] ? "is-done" : i === cur ? "is-current" : "is-todo";
        return `<li class="task ${cls}"${i === cur ? ' aria-current="step"' : ""}><span class="tnum">${p.solved[i] ? "✓" : i + 1}</span><span class="ttext">${t.text}</span></li>`;
      }).join("");
      const stuck = $("#stuck");
      if (cur >= 0) {
        stuck.innerHTML = `<details><summary>Stuck? Read task ${cur + 1}'s solution</summary><pre><code class="py-hl">${esc(l.tasks[cur].solution)}</code></pre></details>`;
        highlight(stuck);
      } else {
        stuck.innerHTML = "";
      }
      $("#gate").textContent = cur >= 0 ? "Solve all tasks to continue to the next lesson." : "";
      $("#gate").hidden = cur < 0;
    }
    renderTasks();

    let resetArmed = false;
    $("#resetBtn").addEventListener("click", (e) => {
      if (!resetArmed) {
        resetArmed = true;
        e.target.textContent = "Click again to reset";
        setTimeout(() => {
          resetArmed = false;
          e.target.textContent = "Reset";
        }, 2500);
        return;
      }
      resetArmed = false;
      e.target.textContent = "Reset";
      cm.set(l.starter);
      p.code = null;
      save();
      out.hidden = true;
    });
    runBtn.addEventListener("click", run);

    async function run() {
      if (runBtn.disabled) return;
      const code = cm.get();
      p.code = code;
      save();
      runBtn.disabled = true;
      out.hidden = false;
      out.innerHTML = `<div class="out-status">${statusEl.dataset.state === "ready" ? "Running…" : "Loading Python (first run only, a few seconds)…"}</div>`;

      let res;
      const passed = [];
      try {
        let i = firstUnsolved(l);
        res = await runner.run(l.setup, code, i >= 0 ? l.tasks[i].check : "");
        let last = res;
        while (last.ok && i >= 0) {
          p.solved[i] = true;
          passed.push(i);
          i = firstUnsolved(l);
          if (i < 0) break;
          last = await runner.run(l.setup, code, l.tasks[i].check);
        }
        if (!passed.length) res = last;
      } catch (err) {
        res = { error: "Python couldn't load. Check your internet connection and reload the page.", stdout: "" };
      }
      save();
      runBtn.disabled = false;
      renderOutput(res, passed);
      renderTasks();
      renderNav();
      renderSidebar(l.id);
    }

    function renderOutput(res, passed) {
      let html = "";
      if (res.timeout) {
        html += `<div class="out-error"><strong>Time limit exceeded.</strong> Your code ran for over ${window.PBRunner.LIMIT_MS / 1000}s and was stopped. Look for an infinite loop, or a step that's slower than it needs to be.</div>`;
      }
      if (res.stdout) html += `<div class="out-label">Output</div><pre class="out-stdout">${esc(res.stdout)}</pre>`;
      if (res.error) html += `<div class="out-error"><pre>${esc(res.error)}</pre></div>`;
      if (passed.length) {
        const nums = passed.map((i) => i + 1);
        const label = nums.length === 1 ? `Task ${nums[0]} complete` : `Tasks ${nums[0]}–${nums[nums.length - 1]} complete`;
        const cur = firstUnsolved(l);
        html += `<div class="out-ok">✓ ${label}${cur >= 0 ? `. On to task ${cur + 1}.` : ". Every task is done. Nice work!"}</div>`;
      } else if (res.ok === false && !res.timeout) {
        html += res.error
          ? `<div class="out-fail">Fix the error above, then run again.</div>`
          : `<div class="out-fail">✗ ${esc(res.msg).replace(/`([^`]+)`/g, "<code>$1</code>")}</div>`;
      } else if (!res.stdout && !res.error && !res.timeout) {
        html += `<div class="out-status">Ran with no output.</div>`;
      }
      out.innerHTML = html;
    }
  }

  // ---------- router ----------
  function route() {
    setDrawer(false);
    const h = location.hash.replace(/^#\/?/, "");
    if (h === "roadmap") {
      document.title = "Roadmap · PythonBOLT";
      showRoadmap();
    } else {
      const id = h.startsWith("lesson/") ? h.slice(7) : "intro";
      const l = lessonById[id] || lessons[0];
      document.title = `${l.title} · PythonBOLT`;
      showLesson(l);
    }
    $("#roadmapLink").classList.toggle("is-active", h === "roadmap");
    window.scrollTo(0, 0);
    content.focus({ preventScroll: true });
  }
  window.addEventListener("hashchange", route);
  route();
})();
