// Runs learner code in Pyodide inside a Web Worker, so an infinite loop can be
// killed (terminate + respawn) without freezing the page.
(function () {
  const PYODIDE = "https://cdn.jsdelivr.net/pyodide/v0.26.4/full/";
  const LIMIT_MS = 6000;

  function workerSource(harness) {
    return `
importScripts(${JSON.stringify(PYODIDE + "pyodide.js")});
let run;
const ready = loadPyodide({ indexURL: ${JSON.stringify(PYODIDE)} }).then((py) => {
  py.runPython(${JSON.stringify(harness)});
  run = py.globals.get("pb_run");
  postMessage({ type: "ready" });
}).catch((e) => postMessage({ type: "fail", error: String(e) }));

onmessage = async (e) => {
  await ready;
  const { id, setup, code, check } = e.data;
  try {
    postMessage({ type: "result", id, result: JSON.parse(run(setup, code, check)) });
  } catch (err) {
    postMessage({ type: "result", id, result: { stdout: "", error: String(err), ok: check ? false : null, msg: "" } });
  }
};`;
  }

  class Runner {
    constructor(harness, onStatus) {
      this.url = URL.createObjectURL(new Blob([workerSource(harness)], { type: "text/javascript" }));
      this.onStatus = onStatus;
      this.seq = 0;
      this.worker = null;
    }

    start() {
      if (this.worker) return this.ready;
      this.onStatus("loading");
      this.worker = new Worker(this.url);
      this.ready = new Promise((resolve, reject) => {
        this.worker.onmessage = (e) => {
          const m = e.data;
          if (m.type === "ready") {
            this.onStatus("ready");
            resolve();
          } else if (m.type === "fail") {
            this.onStatus("error");
            reject(new Error(m.error));
          } else if (m.type === "result" && this.pending && m.id === this.pending.id) {
            clearTimeout(this.pending.timer);
            const done = this.pending.resolve;
            this.pending = null;
            this.onStatus("ready");
            done(m.result);
          }
        };
        this.worker.onerror = (e) => {
          this.onStatus("error");
          reject(new Error(e.message || "Python failed to load"));
        };
      });
      return this.ready;
    }

    async run(setup, code, check) {
      await this.start();
      if (this.pending) return { stdout: "", error: "Still running the previous code.", ok: null, msg: "" };
      return new Promise((resolve) => {
        const id = ++this.seq;
        const timer = setTimeout(() => {
          this.pending = null;
          this.worker.terminate();
          this.worker = null;
          this.start().catch(() => {});
          resolve({ timeout: true, stdout: "", error: null, ok: check ? false : null, msg: "" });
        }, LIMIT_MS);
        this.pending = { id, resolve, timer };
        this.onStatus("running");
        this.worker.postMessage({ id, setup, code, check });
      });
    }
  }

  Runner.LIMIT_MS = LIMIT_MS;
  window.PBRunner = Runner;
})();
