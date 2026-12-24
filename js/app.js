/* =====================================================================
   Carino Learn — platform logic
   A multi-course learning site. Courses register themselves into
   window.COURSES (see js/courses/*.js). This file builds the slice-menu
   chooser, renders the selected course and tracks per-course progress
   (ticked by the learner, kept in this browser, exportable as JSON).
   The navbar is the shared carino-navbar.js. No frameworks.
   ===================================================================== */

(() => {
  "use strict";

  const $  = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) =>
    String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  /* i18n: chrome strings go through the site dictionary (i18n.js). It loads
     deferred, so guard — English falls through untouched either way. */
  const tt = (s) => (typeof window.t === "function" ? window.t(s) : s);

  /* tiny inline markdown: `code`, **bold** and *italic* (input is escaped first).
     Code spans are set aside first, so a * inside `…` never pairs with another.
     *italic* needs a word on both sides of the stars, so "2 * 3" and globs stay. */
  const md = (s) => {
    const codes = [];
    return esc(s)
      .replace(/`([^`]+)`/g, (m, c) => "\u0000" + (codes.push(c) - 1) + "\u0000")
      .replace(/\*\*((?:[^*]|\*(?!\*))+?)\*\*/g, "<b>$1</b>")   // bold may hold an *italic*
      .replace(/(^|[\s(>"'\u2014\u2013/-])\*([^*\s](?:[^*]*[^*\s])?)\*(?=[\s.,;:!?)<"'\u2014\u2013/-]|$)/g, "$1<i>$2</i>")
      .replace(/\u0000(\d+)\u0000/g, (m, i) => "<code>" + codes[i] + "</code>");
  };

  const ICONS = {
    cpu: '<rect x="4" y="4" width="16" height="16" rx="2"></rect><rect x="9" y="9" width="6" height="6"></rect><line x1="9" y1="1" x2="9" y2="4"></line><line x1="15" y1="1" x2="15" y2="4"></line><line x1="9" y1="20" x2="9" y2="23"></line><line x1="15" y1="20" x2="15" y2="23"></line><line x1="20" y1="9" x2="23" y2="9"></line><line x1="20" y1="14" x2="23" y2="14"></line><line x1="1" y1="9" x2="4" y2="9"></line><line x1="1" y1="14" x2="4" y2="14"></line>',
    terminal: '<polyline points="4 17 10 11 4 5"></polyline><line x1="12" y1="19" x2="20" y2="19"></line>',
    tool: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"></path>',
    server: '<rect x="2" y="2" width="20" height="8" rx="2"></rect><rect x="2" y="14" width="20" height="8" rx="2"></rect><line x1="6" y1="6" x2="6.01" y2="6"></line><line x1="6" y1="18" x2="6.01" y2="18"></line>',
    globe: '<circle cx="12" cy="12" r="10"></circle><line x1="2" y1="12" x2="22" y2="12"></line><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path>',
    browser: '<rect x="2" y="3" width="20" height="18" rx="2"></rect><line x1="2" y1="8" x2="22" y2="8"></line><line x1="6" y1="5.5" x2="6.01" y2="5.5"></line><line x1="9" y1="5.5" x2="9.01" y2="5.5"></line>',
    regex: '<path d="M4 20v-4"></path><path d="M4 12V4"></path><path d="M4 12h4"></path><path d="M15 5l6 3.5-6 3.5V5z"></path><path d="M12 8.5H8"></path><circle cx="6" cy="19" r="1.4"></circle><path d="M17 15l4 4M21 15l-4 4"></path>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path><polyline points="9 12 11 14 15 10"></polyline>',
    pulse: '<polyline points="22 12 18 12 15 21 9 3 6 12 2 12"></polyline>',
    lock: '<rect x="3" y="11" width="18" height="11" rx="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path>',
    ram: '<rect x="2" y="7" width="20" height="10" rx="1.5"></rect><line x1="6" y1="10" x2="6" y2="14"></line><line x1="10" y1="10" x2="10" y2="14"></line><line x1="14" y1="10" x2="14" y2="14"></line><line x1="18" y1="10" x2="18" y2="14"></line><line x1="5" y1="17" x2="5" y2="20"></line><line x1="12" y1="17" x2="12" y2="20"></line><line x1="19" y1="17" x2="19" y2="20"></line>',
    branch: '<line x1="6" y1="3" x2="6" y2="15"></line><circle cx="18" cy="6" r="3"></circle><circle cx="6" cy="18" r="3"></circle><path d="M18 9a9 9 0 0 1-9 9"></path>',
    atom: '<circle cx="12" cy="12" r="1.6"></circle><ellipse cx="12" cy="12" rx="10" ry="4.2"></ellipse><ellipse cx="12" cy="12" rx="10" ry="4.2" transform="rotate(60 12 12)"></ellipse><ellipse cx="12" cy="12" rx="10" ry="4.2" transform="rotate(120 12 12)"></ellipse>',
    speech: '<path d="M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path><line x1="8" y1="8" x2="16" y2="8"></line><line x1="8" y1="12" x2="13" y2="12"></line>',
    layers: '<polygon points="12 2 2 7 12 12 22 7 12 2"></polygon><polyline points="2 17 12 22 22 17"></polyline><polyline points="2 12 12 17 22 12"></polyline>',
    topology: '<circle cx="18" cy="5" r="3"></circle><circle cx="6" cy="12" r="3"></circle><circle cx="18" cy="19" r="3"></circle><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"></line><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"></line>',
  };
  const svg = (name) =>
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ICONS.cpu}</svg>`;

  /* ---------- progress (per course) ---------- */
  /* keys use the fleet 'learn.' prefix; legacy 'carino-learn-*' keys migrate.
     Every access is guarded: private windows and blocked storage throw, and
     the page must keep working (ticks then last only until reload). */
  const keyFor = (id) => `learn.${id}`;
  const memory = {};                       // fallback when storage is unavailable
  let storeOK = true;
  function storeFailed() {
    if (!storeOK) return;
    storeOK = false;
    showAlert("warn", tt("Progress can't be saved in this browser. Your ticks last until you close the page."), true);
  }
  const doneFor = (id) => {
    if (memory[id]) return new Set(memory[id]);
    try {
      let raw = localStorage.getItem(keyFor(id));
      if (raw == null) {
        const legacy = localStorage.getItem(`carino-learn-${id}`);
        if (legacy != null) { localStorage.setItem(keyFor(id), legacy); raw = legacy; }
      }
      const arr = JSON.parse(raw);
      return new Set(Array.isArray(arr) ? arr : []);
    }
    catch { return new Set(); }
  };
  /* GNU was one course of 28 stages until December 2026. Its stages 12-27
     are now stages 0-15 of GNU system: move ticks saved under the old numbers. */
  const splitGnu = (prog) => {
    const old = (prog.gnu || []).map(Number);
    const hi = old.filter((n) => n >= 12).map((n) => n - 12);
    if (!hi.length) return false;
    prog.gnu = old.filter((n) => n < 12);
    prog["gnu-system"] = [...new Set([...(prog["gnu-system"] || []).map(Number), ...hi])].sort((a, b) => a - b);
    return true;
  };
  const saveDone = (id, set) => {
    memory[id] = [...set];
    try { localStorage.setItem(keyFor(id), JSON.stringify([...set])); delete memory[id]; }
    catch { storeFailed(); }
  };

  /* ---------- page alerts (Branding .alert) ---------- */
  function showAlert(kind, text, sticky) {
    const host = $("#pageAlerts");
    if (!host) return;
    const el = document.createElement("div");
    el.className = "alert " + kind;
    el.setAttribute("role", kind === "err" || kind === "warn" ? "alert" : "status");
    el.textContent = text;
    host.appendChild(el);
    if (!sticky) setTimeout(() => el.remove(), 6000);
  }
  const labFailed = (mount, err, what) => {
    console.warn(what, err);
    mount.innerHTML = `<div class="alert err">${esc(tt("This lab couldn't start. The reading still works."))}</div>`;
  };

  /* =================================================================== */
  /* Syntax highlighting (lang-aware, HTML-safe)                         */
  /* =================================================================== */
  const ASM_INS = new Set((
    "mov movzx movsx lea push pop add sub inc dec imul mul and or xor not neg " +
    "shl shr sar cmp test jmp je jne jl jg jle jge jb ja jz jnz jecxz call ret " +
    "syscall int iret iretq cli sti hlt nop lodsb stosb in out lidt lgdt sti " +
    "cmovg cmovl cmove cmovge cmovle xchg cmpxchg lock mfence sfence lfence leave"
  ).split(" "));
  const ASM_REG = new Set((
    "rax rbx rcx rdx rsi rdi rbp rsp rip r8 r9 r10 r11 r12 r13 r14 r15 " +
    "eax ebx ecx edx esi edi ebp esp r8d r9d ax bx cx dx si di al bl cl dl ah " +
    "sil dil cr0 cr2 cr3 cr4 cs ds es ss fs gs"
  ).split(" "));
  const ASM_DIR = /^(section|global|extern|db|dq|dw|dd|resb|resq|resd|equ|times|org|bits)$/;

  const SH_KW = new Set((
    "if then else elif fi for while until do done case esac in function return " +
    "local export declare readonly read echo printf cd pwd set unset trap exit " +
    "source eval test break continue shift getopts mktemp sudo"
  ).split(" "));

  function findCommentIdx(s, ch) {
    let q = null;
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (q) { if (c === q) q = null; continue; }
      if (c === '"' || c === "'") { q = c; continue; }
      if (c === ch) {
        if (ch === "#") { if (i === 0 || /\s/.test(s[i - 1])) return i; }
        else return i;
      }
    }
    return -1;
  }

  // generic engine: escapes the gaps, classify() escapes + wraps each token
  function hlLine(line, commentChar, re, classify) {
    let code = line, comment = "";
    const ci = findCommentIdx(line, commentChar);
    if (ci >= 0) { code = line.slice(0, ci); comment = line.slice(ci); }
    let out = "", last = 0, m;
    re.lastIndex = 0;
    while ((m = re.exec(code))) {
      out += esc(code.slice(last, m.index));
      out += classify(m[0]);
      last = m.index + m[0].length;
      if (re.lastIndex === m.index) re.lastIndex++; // guard against zero-width
    }
    out += esc(code.slice(last));
    if (comment) out += `<span class="t-com">${esc(comment)}</span>`;
    return out;
  }

  const ASM_RE = /"[^"]*"|'[^']*'|\b0x[0-9a-fA-F]+\b|\b\d+\b|[A-Za-z_.][\w.]*/g;
  function asmClassify(t) {
    if (/^["']/.test(t)) return `<span class="t-str">${esc(t)}</span>`;
    if (/^(0x[0-9a-fA-F]+|\d+)$/.test(t)) return `<span class="t-num">${esc(t)}</span>`;
    const low = t.toLowerCase();
    if (ASM_INS.has(low)) return `<span class="t-ins">${esc(t)}</span>`;
    if (ASM_REG.has(low)) return `<span class="t-reg">${esc(t)}</span>`;
    if (ASM_DIR.test(low)) return `<span class="t-dir">${esc(t)}</span>`;
    if (t[0] === ".") return `<span class="t-lbl">${esc(t)}</span>`;
    return esc(t);
  }

  const PY_KW = new Set((
    "def return import from for while if elif else print class with as in not " +
    "and or lambda try except finally raise pass break continue yield global " +
    "None True False assert del is async await"
  ).split(" "));
  const PY_RE = /"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\b\d[\w.]*\b|[A-Za-z_]\w*/g;
  function pyClassify(t) {
    if (/^["']/.test(t)) return `<span class="t-str">${esc(t)}</span>`;
    if (/^\d/.test(t)) return `<span class="t-num">${esc(t)}</span>`;
    if (PY_KW.has(t)) return `<span class="t-ins">${esc(t)}</span>`;
    return esc(t);
  }

  const SH_RE = /"(?:[^"\\]|\\.)*"|'[^']*'|\$\{[^}]*\}|\$\(|\$[A-Za-z_]\w*|\$[?@#*!0-9-]|\b\d+\b|[A-Za-z_][\w-]*/g;
  function shClassify(t) {
    if (/^["']/.test(t)) return `<span class="t-str">${esc(t)}</span>`;
    if (t[0] === "$") return `<span class="t-reg">${esc(t)}</span>`;
    if (/^\d+$/.test(t)) return `<span class="t-num">${esc(t)}</span>`;
    if (SH_KW.has(t)) return `<span class="t-ins">${esc(t)}</span>`;
    return esc(t);
  }

  /* HL7 v2 (ER7): colour the segment name and the encoding characters */
  function hl7Line(line) {
    if (!/^[A-Z][A-Z0-9]{2}[|]/.test(line)) return esc(line);
    const seg = line.slice(0, 3);
    const rest = line.slice(3).split(/([|^~&\\])/).map((t) =>
      /^[|^~&\\]$/.test(t) ? `<span class="t-dir">${esc(t)}</span>` : esc(t)).join("");
    return `<span class="t-ins">${esc(seg)}</span>${rest}`;
  }

  /* DICOM (dcmdump style): (gggg,eeee) VR [value] # comment */
  function dcmLine(line) {
    const m = /^(\s*)\(([0-9a-fA-F]{4}),([0-9a-fA-F]{4})\)(\s+)([A-Z]{2})(\s+)(.*)$/.exec(line);
    if (!m) {
      const ci = line.indexOf("#");
      return ci >= 0
        ? esc(line.slice(0, ci)) + `<span class="t-com">${esc(line.slice(ci))}</span>`
        : esc(line);
    }
    let rest = m[7], comment = "";
    const ci = rest.indexOf("#");
    if (ci >= 0) { comment = rest.slice(ci); rest = rest.slice(0, ci); }
    const val = rest.replace(/\[([^\]]*)\]/g, (_, v) => `[<span class="t-str">${esc(v)}</span>]`);
    return `${m[1]}<span class="t-reg">(${m[2]},${m[3]})</span>${m[4]}` +
      `<span class="t-ins">${m[5]}</span>${m[6]}${val}` +
      (comment ? `<span class="t-com">${esc(comment)}</span>` : "");
  }

  /* YAML (netplan style): colour keys, values and comments */
  function yamlLine(line) {
    const ci = line.indexOf("#");
    const body = ci >= 0 ? line.slice(0, ci) : line;
    const comment = ci >= 0 ? `<span class="t-com">${esc(line.slice(ci))}</span>` : "";
    const m = /^(\s*(?:-\s+)?)([A-Za-z0-9_."/*-]+)(:)(\s.*|$)/.exec(body);
    if (!m) return esc(body) + comment;
    const val = m[4] ? `<span class="t-str">${esc(m[4])}</span>` : "";
    return `${m[1]}<span class="t-ins">${esc(m[2])}</span>:${val}${comment}`;
  }

  function highlight(src, lang) {
    const lines = src.split("\n");
    if (lang === "asm")
      return lines.map((l) => hlLine(l, ";", ASM_RE, asmClassify)).join("\n");
    if (lang === "hl7")   return lines.map(hl7Line).join("\n");
    if (lang === "dicom") return lines.map(dcmLine).join("\n");
    if (lang === "py")
      return lines.map((l) => hlLine(l, "#", PY_RE, pyClassify)).join("\n");
    if (lang === "yaml")  return lines.map(yamlLine).join("\n");
    if (lang === "json" || lang === "txt") return esc(src);
    return lines.map((l) => hlLine(l, "#", SH_RE, shClassify)).join("\n");
  }

  const LANG_LABEL = {
    asm: "x86-64 · nasm", hl7: "HL7 v2 · ER7", dicom: "DICOM · dcmdump",
    json: "JSON", txt: "plain text", py: "Python", yaml: "YAML · netplan",
  };

  /* =================================================================== */
  /* Course rendering                                                    */
  /* =================================================================== */
  /* learning paths (js/paths.js): the menu follows their order; a course in no path goes last */
  const PATHS = (window.LEARN_PATHS || []).filter((p) => p && Array.isArray(p.courses));
  const PATH_ORDER = PATHS.flatMap((p) => p.courses);
  const pathRank = (id) => { const i = PATH_ORDER.indexOf(id); return i < 0 ? PATH_ORDER.length : i; };
  const courseList = () => Object.values(window.COURSES || {}).sort((a, b) => pathRank(a.id) - pathRank(b.id));
  const pathOf = (id) => {
    for (const p of PATHS) { const i = p.courses.indexOf(id); if (i >= 0) return { p, i }; }
    return null;
  };
  const pathCourses = (p) => p.courses.map((id) => (window.COURSES || {})[id]).filter(Boolean);

  /* A course may load most of its files only when it is opened:
     course.lazy = { css: [...], js: [...] } (in order), course.stageCount = its
     full stage count, used for the menu and progress until then. */
  const isLoaded = (c) => !c.lazy || c.lazy.loaded === true;
  const stageTotal = (c) => (isLoaded(c) ? c.stages.length : c.stageCount || c.stages.length);
  const stageNums = (c) => isLoaded(c)
    ? c.stages.map((s) => s.n)
    : Array.from({ length: stageTotal(c) }, (_, i) => i);
  // files several courses share (the GNU terminal) load once: url -> promise.
  // Scripts get async = false: added together, they download at once but run in order.
  const lazyFiles = {};
  function loadFile(url) {
    if (lazyFiles[url]) return lazyFiles[url];
    const css = /\.css$/.test(url);
    const el = document.createElement(css ? "link" : "script");
    if (css) { el.rel = "stylesheet"; el.href = url; } else { el.src = url; el.async = false; }
    return (lazyFiles[url] = new Promise((ok, fail) => {
      el.onload = ok;
      el.onerror = () => { delete lazyFiles[url]; fail(new Error("could not load " + url)); };
      document.head.appendChild(el);
    }));
  }
  function loadLazy(c) {
    if (isLoaded(c)) return Promise.resolve();
    if (c.lazy.loading) return c.lazy.loading;
    const css = (c.lazy.css || []).map(loadFile);
    const js = (c.lazy.js || []).map(loadFile);
    c.lazy.loading = Promise.all([...css, ...js])
      .then(() => { c.stages.sort((a, b) => a.n - b.n); c.lazy.loaded = true; })
      .catch((err) => { c.lazy.loading = null; throw err; });
    return c.lazy.loading;
  }
  /* The GNU terminal, for any course's practice labs (js/courses/*-practice.js):
     LearnTerminal.mount(host, opts) shows a loading line, fetches the terminal
     the first time one is needed (about 2 MB, shared with the GNU courses), then
     calls GNUSH.mountTerminal(host, opts). Inline labs mount when they come near
     the screen, so a course page renders before any of this downloads. */
  const TERMINAL_FILES = ["css/gnu-term.css", "js/gnu/sh.js", "js/gnu/cmd-awk.js", "js/gnu/cmd-files.js",
    "js/gnu/cmd-find-diff-arch.js", "js/gnu/cmd-grep-sed.js", "js/gnu/cmd-sys.js", "js/gnu/cmd-text-a.js",
    "js/gnu/cmd-text-b.js", "js/gnu/cmd-toolchain.js", "js/gnu/cmd-work.js", "js/gnu/term.js"];
  window.LearnTerminal = {
    load() { return Promise.all(TERMINAL_FILES.map(loadFile)).then(() => window.GNUSH); },
    mount(host, opts) {
      const note = (text) => { host.innerHTML = `<p class="lab-wait">${esc(text)}</p>`; };
      if (window.GNUSH && typeof window.GNUSH.mountTerminal === "function") return Promise.resolve(window.GNUSH.mountTerminal(host, opts));
      note(tt("Loading the terminal…"));
      return this.load().then((G) => {
        host.innerHTML = "";
        return G.mountTerminal(host, opts);
      }).catch((err) => {
        console.error("[learn] terminal failed to load", err);
        note(tt("The terminal could not load. Check your connection and reload the page."));
        return null;
      });
    },
  };

  let active = null;          // current course id
  let done = new Set();       // current course progress

  function trackOf(course, n) {
    return (course.tracks || []).find((t) => t.stages.includes(n)) || course.tracks[0];
  }

  /* the way on at the end of a stage: the next stage, or the cheat-sheet after the last */
  function nextLink(course, s) {
    const i = course.stages.indexOf(s);
    const nx = course.stages[i + 1];
    const href = nx ? `#${course.id}/stage-${nx.n}` : `#${course.id}/reference`;
    const label = nx ? `<span class="next-k">${tt("Next stage")}</span> ${nx.n} · ${esc(nx.title)}`
                     : `<span class="next-k">${tt("Last stage")}</span> ${tt("Cheat-sheet")}`;
    return `<a class="stage-next" href="${href}">${label} <span aria-hidden="true">→</span></a>`;
  }

  function stageCard(course, s) {
    const isDone = done.has(s.n);
    const el = document.createElement("article");
    el.className = "stage" + (isDone ? " is-done" : "");
    el.id = "stage-" + s.n;
    el.dataset.n = s.n;

    const chips = s.concepts.map((c) => `<span class="chip">${esc(c)}</span>`).join("");
    const walk = (s.walkthrough || [])
      .map((w) => `<li>${md(w)}</li>`).join("");
    const drills = (s.drills || [])
      .map((d) => `<li>${md(d)}</li>`).join("");
    // a stage may name its own block (the language module labels it per language)
    const langLabel = s.langLabel ? esc(s.langLabel) : (LANG_LABEL[s.lang] || "shell");

    // documents attached to this stage (e.g. ISO 27001 templates)
    const tplDocs = (s.templates || [])
      .map((tid) => (course.templates || []).find((t) => t.id === tid))
      .filter(Boolean);
    const tplHtml = tplDocs.map((t, i) => `
      <details class="panel tpl">
        <summary class="panel-h">📄 <span class="tpl-name">${esc(t.name)}</span>
          <span class="tpl-annex">${esc(t.annex)}</span>
          <span class="tpl-tier tier-${esc(t.tier)}">${esc(t.tier)}</span>
        </summary>
        <div class="tpl-inner">
          <div class="tpl-top">
            <p class="tpl-desc">${esc(t.desc)}</p>
            <button class="copy-btn tpl-copy" type="button" data-tpl="${i}">${tt("copy document")}</button>
          </div>
          <pre class="tpl-body">${esc(t.content)}</pre>
        </div>
      </details>`).join("");

    el.innerHTML = `
      <div class="stage-rail">
        <div class="stage-num">${s.n}</div>
        <div class="rail-line"></div>
      </div>
      <div class="stage-body">
        <header class="stage-head">
          <div>
            <span class="stage-tag">${esc(s.tag)}</span>
            <h3 class="stage-title">${esc(s.title)}</h3>
          </div>
          <div class="stage-meta">
            <span class="stage-time" title="${tt("Suggested time")}">⏱ ${esc(s.time)}</span>
            <label class="done-toggle">
              <input type="checkbox" ${isDone ? "checked" : ""} aria-label="${tt("Mark stage {n} complete").replace("{n}", s.n)}">
              <span>${tt("Done")}</span>
            </label>
          </div>
        </header>

        <p class="payoff">${md(s.payoff)}</p>

        <div class="concepts">${chips}</div>

        ${s.code ? `
        <div class="code-wrap">
          <div class="code-top">
            <span class="code-lang">${langLabel}</span>
            <button class="copy-btn code-copy" type="button">${tt("copy")}</button>
          </div>
          <pre class="code"><code>${highlight(s.code, s.lang)}</code></pre>
        </div>` : ""}

        ${walk ? `
        <details class="panel wk" open>
          <summary class="panel-h">📖 ${tt("Line-by-line")}</summary>
          <ol class="walk">${walk}</ol>
        </details>` : ""}

        ${tplHtml ? `
        <div class="tpl-stack">
          <div class="tpl-stack-h">📁 ${tt("Documents for this stage")} <span class="tpl-count">${tplDocs.length}</span></div>
          ${tplHtml}
        </div>` : ""}

        ${s.exercise ? `
        <div class="panel ex">
          <div class="panel-h">🛠 ${tt("Do this")}</div>
          <pre class="panel-body">${esc(s.exercise)}</pre>
        </div>` : ""}

        ${drills ? `
        <details class="panel dr">
          <summary class="panel-h">🎯 ${tt("Quick drills")}</summary>
          <ul class="drills">${drills}</ul>
        </details>` : ""}

        ${s.note ? `
        <div class="panel nt">
          <div class="panel-h">🧠 ${tt("Go deeper")}</div>
          <p class="panel-body">${md(s.note)}</p>
        </div>` : ""}

        ${nextLink(course, s)}
      </div>`;

    const codeBtn = $(".code-copy", el);
    if (codeBtn) codeBtn.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(s.code); codeBtn.textContent = tt("copied ✓"); }
      catch { codeBtn.textContent = tt("select & copy"); }
      setTimeout(() => (codeBtn.textContent = tt("copy")), 1400);
    });

    $$(".tpl-copy", el).forEach((b) => b.addEventListener("click", async () => {
      const t = tplDocs[+b.dataset.tpl];
      try { await navigator.clipboard.writeText(t.content); b.textContent = tt("copied ✓"); }
      catch { b.textContent = tt("select & copy"); }
      setTimeout(() => (b.textContent = tt("copy document")), 1400);
    }));

    $(".done-toggle input", el).addEventListener("change", (e) => {
      if (e.target.checked) done.add(s.n); else done.delete(s.n);
      el.classList.toggle("is-done", e.target.checked);
      saveDone(active, done);
      refreshProgress();
    });

    return el;
  }

  function referenceCard(card) {
    const wrap = document.createElement("div");
    wrap.className = "ref-card" + (card.kind === "cmds" ? " ref-build" : "");
    if (card.kind === "table") {
      const head = card.head.map((h) => `<th>${esc(h)}</th>`).join("");
      const rows = card.rows.map((r) =>
        `<tr>${r.map((c, i) =>
          `<td class="${i === 0 ? "mono accent" : ""}">${esc(c)}</td>`).join("")}</tr>`
      ).join("");
      wrap.innerHTML = `
        <h3>${esc(card.title)}</h3>
        <table class="ref-table"><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table>
        ${card.foot ? `<p class="ref-foot">${md(card.foot)}</p>` : ""}`;
    } else {
      const rows = card.rows.map(([l, c]) =>
        `<div class="bcmd"><span class="bcmd-l">${esc(l)}</span><code>${esc(c)}</code></div>`
      ).join("");
      wrap.innerHTML = `<h3>${esc(card.title)}</h3>${rows}`;
    }
    return wrap;
  }

  /* widgets rewrite their explainer/status lines on every interaction —
     mark them live so screen readers announce the change. Also give every
     widget command line a copy button (it copies whatever the line shows
     at click time, so it tracks the widget's state). */
  function livenLab(root) {
    $$('.asm-msg, .viz-status, [data-r="say"], .net-say, .br-say', root)
      .forEach((el) => el.setAttribute("aria-live", "polite"));
    $$(".gnu-cmdline", root).forEach((line) => {
      if ($(".copy-btn", line)) return;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "copy-btn cmd-copy";
      btn.textContent = tt("copy");
      btn.addEventListener("click", async (e) => {
        e.stopPropagation();
        const code = $("code", line);
        try { await navigator.clipboard.writeText(code ? code.textContent : ""); btn.textContent = tt("copied ✓"); }
        catch { btn.textContent = tt("select & copy"); }
        setTimeout(() => (btn.textContent = tt("copy")), 1400);
      });
      line.appendChild(btn);
    });
  }

  /* Inline labs mount when they come within a screen or two of the viewport,
     not all at once: a course with 45 labs and 30 terminals would otherwise
     build ~13,000 DOM nodes before the reader sees anything. */
  let labObserver = null;
  function whenNear(sec, mount) {
    if (typeof IntersectionObserver !== "function") return mount();
    sec.classList.add("lab-pending");
    sec._mount = mount;
    if (!labObserver) labObserver = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        labObserver.unobserve(en.target);
        const m = en.target._mount; en.target._mount = null;
        if (m) m();
      });
    }, { rootMargin: "1200px 0px" });
    labObserver.observe(sec);
  }

  function renderCourse(course) {
    if (labObserver) { labObserver.disconnect(); labObserver = null; }
    const host = $("#courseHost");
    const viz = (window.COURSE_VIZ || {})[course.id];
    const labHtml = viz ? `
      <div class="lab-wrap">
        <section class="lab" id="lab">
          <div class="lab-kicker">${tt("Interactive lab")}</div>
          <h2>${esc(viz.title)}</h2>
          <p class="lab-blurb">${md(viz.blurb || "")}</p>
          <div class="lab-mount" id="labMount"></div>
        </section>
      </div>` : "";
    host.innerHTML = `
      <section class="mod-hero">
        <div class="hero-inner">
          <span class="kicker">${esc(course.tag)}</span>
          <h1>${esc(course.title)}</h1>
          <p class="lede">${md(course.intro)}</p>
          ${pathBar(course)}
          <div class="hero-cta">
            <a class="btn btn-primary" href="#${course.id}/stage-0">${tt("Start at stage 0")}</a>
            <a class="btn" href="#${course.id}/reference">${tt("Cheat-sheet")}</a>
            <button class="btn btn-ghost" id="allDoneBtn" type="button"></button>
          </div>
          <div class="prog-bar-wrap">
            <span class="progress fluid"><span id="progFill" style="width:0%"></span></span>
            <span class="prog-label" id="progText">0 / 0</span>
          </div>
        </div>
      </section>

      ${labHtml}

      <div class="layout">
        <nav class="jump" aria-label="${tt("Stages")}"><div class="jump-title">${esc(course.title)} · ${tt("the path")}</div><div id="jumpNav"></div></nav>
        <div class="roadmap-col">
          <details class="jump-sheet" id="jumpSheet">
            <summary><span class="jump-sheet-k">${tt("Stages")}</span> <span class="jump-sheet-cur" id="jumpCur">${esc(course.title)}</span></summary>
            <div class="jump-sheet-list" id="jumpSheetList"></div>
          </details>
          <div id="roadmap" class="roadmap"></div>
          <section id="reference" class="reference">
            <div class="track-head"><span class="track-kicker">${tt("Keep open while you work")}</span><h2>${tt("Cheat-sheet")}</h2></div>
            <div class="ref-grid" id="refGrid"></div>
          </section>
          ${pathNext(course)}
        </div>
      </div>`;

    // roadmap with track headers + inline mini-labs placed at their topic
    const roadmap = $("#roadmap", host);
    const miniLabs = (window.COURSE_MINILABS || {})[course.id] || [];
    let curTrack = null;
    course.stages.forEach((s) => {
      const tr = trackOf(course, s.n);
      if (tr !== curTrack) {
        curTrack = tr;
        const h = document.createElement("div");
        h.className = "track-head";
        h.innerHTML = `<span class="track-kicker">${tt("Track")}</span><h2>${esc(tr.label)}</h2>`;
        roadmap.appendChild(h);
      }
      roadmap.appendChild(stageCard(course, s));
      miniLabs.filter((L) => L.at === s.n).forEach((L) => {
        const sec = document.createElement("section");
        sec.className = "lab lab-inline";
        sec.innerHTML = `
          <div class="lab-kicker">${tt("Interactive lab")}</div>
          <h3>${esc(L.title)}</h3>
          <p class="lab-blurb">${md(L.blurb || "")}</p>
          <div class="lab-mount"></div>`;
        roadmap.appendChild(sec);
        whenNear(sec, () => {
          const mount = $(".lab-mount", sec);
          sec.classList.remove("lab-pending");
          try { L.mount(mount); livenLab(sec); }
          catch (err) { labFailed(mount, err, "mini-lab mount failed for " + course.id); }
        });
      });
    });

    // jump nav: the lab first, then every stage
    const jn = $("#jumpNav", host);
    if (viz) {
      const a = document.createElement("a");
      a.href = `#${course.id}/lab`;
      a.className = "jump-item jump-lab";
      a.innerHTML = `<span class="jn-num">▶</span><span class="jn-t">${tt("Interactive lab")}</span>`;
      jn.appendChild(a);
    }
    course.stages.forEach((s) => {
      const a = document.createElement("a");
      a.href = `#${course.id}/stage-${s.n}`;
      a.className = "jump-item";
      a.dataset.n = s.n;
      a.innerHTML = `<span class="jn-num">${s.n}</span><span class="jn-t">${esc(s.title)}</span>`;
      jn.appendChild(a);
    });
    const ref = document.createElement("a");
    ref.href = `#${course.id}/reference`;
    ref.className = "jump-item jump-ref";
    ref.innerHTML = `<span class="jn-num">≡</span><span class="jn-t">${tt("Cheat-sheet")}</span>`;
    jn.appendChild(ref);
    // phones and tablets: the same list in a sheet that stays under the tab bar
    const sheet = $("#jumpSheet", host), sheetList = $("#jumpSheetList", host);
    $$(".jump-item", jn).forEach((a) => sheetList.appendChild(a.cloneNode(true)));
    sheetList.addEventListener("click", (e) => { if (e.target.closest("a")) sheet.open = false; });

    // reference
    const rg = $("#refGrid", host);
    (course.reference || []).forEach((c) => rg.appendChild(referenceCard(c)));

    // "mark every stage done" / "clear every tick" for this module
    $("#allDoneBtn", host).addEventListener("click", () => {
      const all = done.size === course.stages.length;
      done = all ? new Set() : new Set(course.stages.map((s) => s.n));
      saveDone(active, done);
      $$(".stage", host).forEach((c) => {
        const on = done.has(+c.dataset.n);
        c.classList.toggle("is-done", on);
        const cb = $(".done-toggle input", c); if (cb) cb.checked = on;
      });
      refreshProgress();
    });

    // mount the interactive visual
    if (viz) {
      const mount = $("#labMount", host);
      try { viz.mount(mount); livenLab(mount); }
      catch (err) { labFailed(mount, err, "viz mount failed for " + course.id); }
    }

    wireScrollSpy(host);
    refreshProgress();
  }

  function wireScrollSpy(host) {
    const items = $$(".jump-item", host);
    if (!items.length) return;
    const obs = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) {
          const n = en.target.dataset.n;
          items.forEach((i) => i.classList.toggle("active", i.dataset.n === n));
          const cur = $("#jumpCur", host), t = $(".stage-title", en.target);
          if (cur && t) cur.textContent = `${n} · ${t.textContent}`;
        }
      });
    }, { rootMargin: "-45% 0px -50% 0px" });
    $$(".stage", host).forEach((s) => obs.observe(s));
  }

  /* ---------- progress UI (current course + slice tiles) ---------- */
  function overallProgress() {
    let n = 0, total = 0;
    courseList().forEach((c) => {
      const d = c.id === active ? done : doneFor(c.id);
      n += d.size; total += stageTotal(c);
    });
    return { n, total, pct: total ? Math.round((n / total) * 100) : 0 };
  }

  function refreshProgress() {
    const course = window.COURSES[active];
    const total = course ? stageTotal(course) : 0;
    const n = done.size;
    const pct = total ? Math.round((n / total) * 100) : 0;
    const all = overallProgress();

    // module hero bar + "all done" toggle
    const fill = $("#progFill"); if (fill) fill.style.width = pct + "%";
    const ptext = $("#progText"); if (ptext) ptext.textContent = `${n} / ${total} ${tt("complete")}`;
    const allBtn = $("#allDoneBtn");
    if (allBtn) allBtn.textContent = total && n === total ? tt("Clear every tick") : tt("Mark every stage done");

    // navbar Progress menu: the open module when there is one, else everything
    $("#progPct").textContent = (course ? pct : all.pct) + "%";
    $("#rowModule").hidden = !course;
    if (course) {
      $("#rowModuleName").textContent = course.title;
      $("#diagDone").textContent = `${n} / ${total}`;
    }
    $("#diagAllDone").textContent = `${all.n} / ${all.total} · ${all.pct}%`;

    // overview pill
    const oProg = $("#overviewProg");
    if (oProg) oProg.textContent = `${all.n} / ${all.total} ${tt("stages")} · ${all.pct}%`;
    const oFill = $("#overviewFill"); if (oFill) oFill.style.width = all.pct + "%";

    $$(".jump-item[data-n]").forEach((a) => a.classList.toggle("done", done.has(+a.dataset.n)));
    refreshSliceTiles();
    renderPaths();
  }

  /* the overview's learning paths: each path's courses in order, its progress,
     and a link to the first course not yet finished */
  function renderPaths() {
    const host = $("#pathsHost");
    if (!host || !PATHS.length) return;
    const ticks = (c) => (c.id === active ? done : doneFor(c.id)).size;
    host.innerHTML = `
      <div class="paths-head">
        <span class="track-kicker">${tt("Learning paths")}</span>
        <h2>${tt("Where to start")}</h2>
        <p>${tt("The courses grouped into paths, each in the order to take them. Start a path anywhere you already know the earlier courses.")}</p>
      </div>
      <div class="paths-grid">${PATHS.map((p) => {
        const cs = pathCourses(p);
        let n = 0, total = 0;
        cs.forEach((c) => { n += Math.min(ticks(c), stageTotal(c)); total += stageTotal(c); });
        const next = cs.find((c) => ticks(c) < stageTotal(c));
        const pct = total ? Math.round((n / total) * 100) : 0;
        const steps = cs.map((c, i) => {
          const t = stageTotal(c), d = Math.min(ticks(c), t), cp = t ? Math.round((d / t) * 100) : 0;
          return `<li><a class="path-step${d === t && t ? " is-complete" : ""}" href="#${c.id}">
            <span class="ps-n">${d === t && t ? "✓" : i + 1}</span><span class="ps-t">${esc(c.title)}</span>
            <span class="ps-c">${d}/${t}</span><span class="progress fluid ps-bar"><span style="width:${cp}%"></span></span></a></li>`;
        }).join("");
        const cta = next
          ? `<a class="btn${n ? " btn-primary" : ""}" href="#${next.id}">${tt(n ? "Continue" : "Start")}: ${esc(next.title)} →</a>`
          : `<span class="path-done">✓ ${tt("Path complete")}</span>`;
        return `<section class="path-card" aria-label="${esc(tt(p.title))}">
          <div class="path-top"><h3>${esc(tt(p.title))}</h3><span class="path-pct">${tt("{n} / {total} stages").replace("{n}", n).replace("{total}", total)} · ${pct}%</span></div>
          <p class="path-blurb">${esc(tt(p.blurb))}</p>
          <ol class="path-steps">${steps}</ol>
          <div class="path-cta">${cta}</div>
        </section>`;
      }).join("")}</div>`;
  }

  /* on a course page: which path, which step, and the courses either side */
  function pathBar(course) {
    const w = pathOf(course.id);
    if (!w) return "";
    const cs = pathCourses(w.p), i = cs.indexOf(course);
    const prev = cs[i - 1], next = cs[i + 1];
    return `<nav class="path-bar" aria-label="${tt("Learning path")}">
      <span class="pb-k">${tt("Path")}</span> <b>${esc(tt(w.p.title))}</b>
      <span class="pb-step">${tt("course {n} of {total}").replace("{n}", i + 1).replace("{total}", cs.length)}</span>
      ${prev ? `<a class="pb-link" href="#${prev.id}" title="${tt("Previous course")}">← ${esc(prev.title)}</a>` : ""}
      ${next ? `<a class="pb-link" href="#${next.id}" title="${tt("Next course")}">${esc(next.title)} →</a>` : ""}
    </nav>`;
  }
  function pathNext(course) {
    const w = pathOf(course.id);
    const cs = w ? pathCourses(w.p) : [];
    const next = cs[cs.indexOf(course) + 1];
    if (!next) return "";
    return `<a class="path-next" href="#${next.id}">
      <span class="next-k">${tt("Next in this path")} · ${esc(tt(w.p.title))}</span>
      <span class="pn-t">${esc(next.title)} →</span>
      <span class="pn-b">${esc(next.blurb)}</span></a>`;
  }

  function refreshSliceTiles() {
    courseList().forEach((c) => {
      const tile = $(`.slice[data-id="${c.id}"]`);
      if (!tile) return;
      const d = c.id === active ? done : doneFor(c.id);
      const total = stageTotal(c);
      const pct = total ? Math.round((d.size / total) * 100) : 0;
      const f = $(".progress > span", tile); if (f) f.style.width = pct + "%";
      const complete = total > 0 && d.size === total;
      const cnt = $(".s-count", tile);
      if (cnt) cnt.textContent = complete ? `✓ ${tt("complete")}` : `${d.size} / ${total}`;
      tile.classList.toggle("is-complete", complete);
    });
  }

  /* =================================================================== */
  /* Slice menu + routing                                                */
  /* =================================================================== */
  function buildSlices() {
    const menu = $("#sliceMenu");
    courseList().forEach((c, i) => {
      const slice = document.createElement("a");
      slice.className = "slice";
      slice.dataset.id = c.id;
      slice.href = "#" + c.id;
      slice.innerHTML = `
        <span class="s-num">${String(i + 1).padStart(2, "0")}</span>
        <span class="s-icon" aria-hidden="true">${svg(c.icon)}</span>
        <span class="s-text">${esc(c.title)}</span>
        <span class="s-blurb">${esc(c.blurb)}</span>
        ${pathOf(c.id) ? `<span class="s-path">${esc(tt(pathOf(c.id).p.title))} · ${pathOf(c.id).i + 1}/${pathOf(c.id).p.courses.length}</span>` : ""}
        <span class="s-count">0 / ${stageTotal(c)}</span>
        <span class="progress fluid s-prog"><span style="width:0%"></span></span>`;
      menu.appendChild(slice);
    });
  }

  /* Routing is CarinoUI.slices (body.state-overview / .state-module, .collapsed,
     .active + aria-current). A stage or the lab is a place inside the module,
     #bash/stage-3 or #bash/lab, and arrives as params.path. */
  function selectCourse(id, anchor) {
    const course = window.COURSES[id];
    if (!course) return showOverview();
    active = id;
    done = doneFor(id);
    if (!isLoaded(course)) {
      const host = $("#courseHost");
      host.innerHTML = `<section class="mod-hero"><div class="hero-inner">
        <span class="kicker">${esc(course.tag)}</span><h1>${esc(course.title)}</h1>
        <p class="lede" role="status">${tt("Loading this module…")}</p></div></section>`;
      refreshProgress();
      window.scrollTo(0, 0);
      loadLazy(course).then(
        () => { if (active === id) selectCourse(id, anchor); },
        (err) => {
          if (active !== id) return;
          console.error("[learn] lazy load failed for " + id, err);
          const lede = $("#courseHost .lede");
          if (lede) lede.textContent = tt("This module could not load. Check your connection and reload the page.");
        });
      return;
    }
    renderCourse(course);
    // scroll to anchor if any, else top of course
    requestAnimationFrame(() => {
      const target = anchor && $("#" + anchor);
      if (target) target.scrollIntoView({ behavior: "instant", block: "start" });
      else window.scrollTo(0, 0);
    });
  }

  function showOverview() {
    active = null; done = new Set();
    $("#courseHost").innerHTML = "";
    refreshProgress();
    window.scrollTo(0, 0);
  }

  function route(id, params) {
    const anchor = params.path;                            // "stage-3" in #bash/stage-3
    // old links into the single GNU course: #gnu/stage-14 is now #gnu-system/stage-2
    const old = id === "gnu" && /^stage-(\d+)$/.exec(anchor || "");
    if (old && +old[1] >= 12) return location.replace(`#gnu-system/stage-${+old[1] - 12}`);
    if (!id || !window.COURSES[id]) return showOverview();
    if (id !== active) selectCourse(id, anchor);
    else if (anchor) { const t = $("#" + anchor); if (t) t.scrollIntoView({ block: "start" }); }
  }

  /* ---------- reset (Branding modal, never confirm()) ---------- */
  let lastFocus = null;
  function openReset() {
    const course = window.COURSES[active];
    $("#resetSub").textContent = course ? course.title : tt("Every module");
    $("#resetBody").textContent = course
      ? tt("This clears every tick in this module. Other modules keep theirs.")
      : tt("This clears every tick in every module. Export first if you want a copy.");
    lastFocus = document.activeElement;
    $("#resetModal").hidden = false;
    $("#resetCancel").focus();
  }
  function closeReset() {
    $("#resetModal").hidden = true;
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  function doReset() {
    const ids = active ? [active] : courseList().map((c) => c.id);
    ids.forEach((id) => saveDone(id, new Set()));
    if (active) {
      done = new Set();
      $$("#courseHost .done-toggle input").forEach((cb) => (cb.checked = false));
      $$("#courseHost .stage").forEach((c) => c.classList.remove("is-done"));
    }
    closeReset();
    refreshProgress();
  }
  function wireReset() {
    $("#resetBtn").addEventListener("click", openReset);
    $("#resetOk").addEventListener("click", doReset);
    $("#resetCancel").addEventListener("click", closeReset);
    $("#resetX").addEventListener("click", closeReset);
    $("#resetModal").addEventListener("click", (e) => { if (e.target.id === "resetModal") closeReset(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#resetModal").hidden) closeReset(); });
  }

  /* ---------- export / import (the only way to move progress) ---------- */
  function exportProgress() {
    const progress = {};
    courseList().forEach((c) => {
      const d = c.id === active ? done : doneFor(c.id);
      if (d.size) progress[c.id] = [...d].sort((x, y) => x - y);
    });
    const data = { site: "learn.carino.systems", version: 1, exported: new Date().toISOString(), progress };
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "carino-learn-progress.json";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function importProgress(file) {
    let data;
    try { data = JSON.parse(await file.text()); }
    catch { return showAlert("err", tt("That file is not a progress export.")); }
    const prog = data && typeof data.progress === "object" && data.progress;
    if (!prog) return showAlert("err", tt("That file is not a progress export."));
    splitGnu(prog);
    let modules = 0;
    courseList().forEach((c) => {
      const list = prog[c.id];
      if (!Array.isArray(list)) return;
      const valid = new Set(stageNums(c));
      saveDone(c.id, new Set(list.map(Number).filter((n) => valid.has(n))));
      modules++;
    });
    if (active && isLoaded(window.COURSES[active])) { done = doneFor(active); renderCourse(window.COURSES[active]); }
    else { if (active) done = doneFor(active); refreshProgress(); }
    showAlert("ok", tt("Progress imported for {n} modules.").replace("{n}", modules));
  }
  function wireTransfer() {
    $("#exportBtn").addEventListener("click", exportProgress);
    $("#importBtn").addEventListener("click", () => $("#importFile").click());
    $("#importFile").addEventListener("change", (e) => {
      const f = e.target.files && e.target.files[0];
      e.target.value = "";
      if (f) importProgress(f);
    });
  }

  /* ---------- boot ---------- */
  document.addEventListener("DOMContentLoaded", () => {
    try { const k = "learn.__probe"; localStorage.setItem(k, "1"); localStorage.removeItem(k); }
    catch { storeFailed(); }
    if (!window.COURSES || !courseList().length) {
      $("#sliceMenu").hidden = true;
      showAlert("warn", tt("No modules loaded. Reload the page; if it keeps happening, a script was blocked."), true);
      return;
    }
    { // move GNU ticks saved under the old single-course numbers
      const prog = { gnu: [...doneFor("gnu")], "gnu-system": [...doneFor("gnu-system")] };
      if (splitGnu(prog)) { saveDone("gnu", new Set(prog.gnu)); saveDone("gnu-system", new Set(prog["gnu-system"])); }
    }
    buildSlices();
    wireReset();
    wireTransfer();
    $("#diagCourses").textContent = String(courseList().length);
    // fleet language switch: re-render the open course so its JS-built
    // chrome picks up the new dictionary (static chrome is handled by i18n.js)
    window.addEventListener("carino:langchange", () => {
      // a module with translated content renames its own tile
      courseList().forEach((c) => {
        const tile = $(`.slice[data-id="${c.id}"]`);
        if (!tile) return;
        $(".s-text", tile).textContent = c.title;
        $(".s-blurb", tile).textContent = c.blurb;
      });
      if (active && window.COURSES[active] && isLoaded(window.COURSES[active])) renderCourse(window.COURSES[active]);
      else refreshProgress();
    });
    CarinoUI.slices({ menu: $("#sliceMenu"), onRoute: route });
    // the tab bar scrolls sideways on phones: mark which side has more, CSS fades it
    const menu = $("#sliceMenu");
    const edges = () => {
      const max = menu.scrollWidth - menu.clientWidth;
      menu.classList.toggle("more-left", menu.scrollLeft > 4);
      menu.classList.toggle("more-right", max > 4 && menu.scrollLeft < max - 4);
    };
    menu.addEventListener("scroll", edges, { passive: true });
    window.addEventListener("resize", edges);
    window.addEventListener("hashchange", () => setTimeout(edges, 400));
    setTimeout(edges, 400);
  });
})();
