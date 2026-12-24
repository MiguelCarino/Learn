/* =====================================================================
   Carino Learn — the GNU terminal UI (GNUSH.mountTerminal)
   A browser terminal on top of the engine in js/gnu/sh.js, with:
     - a real-feeling prompt line: history (Up/Down, saved per storageKey),
       Tab completion (lists the matches when ambiguous, like bash),
       Ctrl-C / Ctrl-L / Ctrl-U / Ctrl-K / Ctrl-W / Ctrl-A / Ctrl-E,
       Ctrl-R reverse search, "> " continuation lines for unfinished
       input, multi-line paste, on-screen keys on touch screens;
     - output with stderr in the error colour and ANSI SGR colours
       rendered; ls listings coloured from the file system;
     - the PIPELINE INSPECTOR: every pipeline of the last command line as
       a chain of stage cards (stdin -> stdout, line counts, exit status);
     - the EXPLAIN pane: GNUSH.explain() of the line being typed;
     - QUESTS: goals checked after every command, progress saved;
     - a file drawer (tree of the working directory, click to cat);
     - COMMAND COVERAGE across every terminal: GNUSH.coverage() -> Set,
       GNUSH.onCoverage(cb), saved in localStorage "gnu-coverage".

   GNUSH.mountTerminal(host, opts) -> handle
     opts = { files: { "/home/learner/x": "text" | {data, mode, mtime} },
              cwd, intro, quests: [{ id, title, goal, hint, solution,
              check(result, sh) }], compact, rows, storageKey, prompt,
              onRun(result, sh) }
     handle = { run(line), type(line), shell, focus(), clear(), reset(),
                destroy(), el }
   Every class is gt-* (css/gnu-term.css). Pure DOM, no libraries.
   ===================================================================== */

(() => {
  "use strict";
  // intros are written like the rest of the course text, with `code` in backticks;
  // the terminal prints plain text, so the backticks go
  const introText = (s) => String(s).replace(/`([^`\n]+)`/g, "$1");

  const G = (window.GNUSH = window.GNUSH || {});
  let uid = 0;

  /* ---------------------------------------------------------------- */
  /* small helpers                                                      */
  /* ---------------------------------------------------------------- */
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  // markdown-ish: `code`, **bold**, line breaks
  const md = (s) => esc(s)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>")
    .replace(/\n/g, "<br>");
  const store = {
    get(k, d) {
      try { const v = window.localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; }
    },
    set(k, v) {
      try { window.localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode, quota */ }
    },
    del(k) { try { window.localStorage.removeItem(k); } catch (e) { /* ignore */ } },
  };
  const reduceMotion = () => {
    try { return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; }
  };
  const quotef = (s) => {
    if (typeof G.quotef === "function") { try { return G.quotef(s); } catch (e) { /* fall through */ } }
    s = String(s);
    return /^[A-Za-z0-9_@%+=:,./~-]+$/.test(s) ? s : "'" + s.replace(/'/g, "'\\''") + "'";
  };
  const stripAnsi = (s) => String(s)
    .replace(/\x1b\[[0-9;:?]*[@-~]/g, "")
    .replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, "")
    .replace(/.\x08/g, "");
  // wc -l style count, plus a last line without a newline
  const lineCount = (s) => {
    if (!s) return 0;
    let n = 0;
    for (let i = 0; i < s.length; i++) if (s.charCodeAt(i) === 10) n++;
    return s[s.length - 1] === "\n" ? n : n + 1;
  };
  // UI chrome goes through the site dictionary (i18n.js, keyed by the English
  // string); terminal output, commands and quest content stay English
  const tt = (s) => (typeof window.t === "function" ? window.t(s) : s);
  // a translated template with {name} placeholders
  const tf = (s, vars) => tt(s).replace(/\{(\w+)\}/g, (m, k) => (vars && k in vars ? String(vars[k]) : m));
  // "{n} line" / "{n} lines", translated
  const tn = (n, one, many) => tf(n === 1 ? one : many, { n });
  const baseName = (p) => String(p).replace(/\/+$/, "").split("/").pop() || "/";
  const commonPrefix = (list) => {
    if (!list.length) return "";
    let p = list[0];
    for (const s of list) { while (s.indexOf(p) !== 0) p = p.slice(0, -1); if (!p) break; }
    return p;
  };
  const elt = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };

  /* ---------------------------------------------------------------- */
  /* ANSI SGR -> DOM                                                    */
  /* ---------------------------------------------------------------- */
  const CUBE = [0, 95, 135, 175, 215, 255];
  function xterm256(n) {
    if (n < 16) return null;
    if (n >= 232) { const v = 8 + (n - 232) * 10; return "rgb(" + v + "," + v + "," + v + ")"; }
    n -= 16;
    return "rgb(" + CUBE[Math.floor(n / 36)] + "," + CUBE[Math.floor(n / 6) % 6] + "," + CUBE[n % 6] + ")";
  }
  const ESC_RE = /\x1b\[([0-9;:?]*)([@-~])|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b[@-Z\\-_]|[\x00-\x08\x0b\x0c\x0e-\x1a\x1c-\x1f\x7f]/g;

  // Append `text` to `parent`, turning SGR sequences into styled spans.
  function renderAnsi(parent, text) {
    text = String(text)
      .replace(/\r+\n/g, "\n")
      .replace(/[^\n\r]*\r(?=[^\n])/g, "")              // carriage return: the line restarts
      .replace(/\r/g, "")
      .replace(/_\x08(.)/g, "\x1b[4m$1\x1b[24m")       // man-style overstrike underline
      .replace(/(.)\x08\1/g, "\x1b[1m$1\x1b[22m");     // man-style overstrike bold
    if (text.indexOf("\x1b") < 0 && !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(text)) {
      parent.appendChild(document.createTextNode(text));
      return;
    }
    let st = { fg: null, bg: null, b: false, d: false, i: false, u: false, v: false, s: false };
    const plain = () => st.fg == null && st.bg == null && !st.b && !st.d && !st.i && !st.u && !st.v && !st.s;
    const emit = (s) => {
      if (!s) return;
      if (plain()) { parent.appendChild(document.createTextNode(s)); return; }
      const sp = document.createElement("span");
      const c = [];
      let fg = st.fg, bg = st.bg;
      if (st.v) { const t = fg; fg = bg == null ? "inv-fg" : bg; bg = t == null ? "inv-bg" : t; }
      if (fg === "inv-fg") c.push("gt-inv-f");
      else if (typeof fg === "number") c.push("gt-f" + fg);
      else if (typeof fg === "string") sp.style.color = fg;
      if (bg === "inv-bg") c.push("gt-inv-g");
      else if (typeof bg === "number") c.push("gt-g" + bg);
      else if (typeof bg === "string") sp.style.backgroundColor = bg;
      if (st.b) c.push("gt-bold");
      if (st.d) c.push("gt-faint");
      if (st.i) c.push("gt-ital");
      if (st.u) c.push("gt-ul");
      if (st.s) c.push("gt-strike");
      sp.className = c.join(" ");
      sp.textContent = s;
      parent.appendChild(sp);
    };
    const colour = (parts, i) => {        // 38/48 extended colours; returns [value, consumed]
      if (parts[i + 1] === 5 && parts[i + 2] != null) { const n = parts[i + 2] & 255; return [n < 16 ? n : xterm256(n), 2]; }
      if (parts[i + 1] === 2 && parts[i + 4] != null) return ["rgb(" + (parts[i + 2] & 255) + "," + (parts[i + 3] & 255) + "," + (parts[i + 4] & 255) + ")", 4];
      return [null, 0];
    };
    const sgr = (p) => {
      const parts = p === "" ? [0] : p.split(/[;:]/).map((x) => (x === "" ? 0 : parseInt(x, 10) || 0));
      for (let i = 0; i < parts.length; i++) {
        const n = parts[i];
        if (n === 0) st = { fg: null, bg: null, b: false, d: false, i: false, u: false, v: false, s: false };
        else if (n === 1) st.b = true;
        else if (n === 2) st.d = true;
        else if (n === 3) st.i = true;
        else if (n === 4) st.u = true;
        else if (n === 7) st.v = true;
        else if (n === 9) st.s = true;
        else if (n === 22) { st.b = false; st.d = false; }
        else if (n === 23) st.i = false;
        else if (n === 24) st.u = false;
        else if (n === 27) st.v = false;
        else if (n === 29) st.s = false;
        else if (n >= 30 && n <= 37) st.fg = n - 30;
        else if (n === 38) { const [v, k] = colour(parts, i); st.fg = v; i += k; }
        else if (n === 39) st.fg = null;
        else if (n >= 40 && n <= 47) st.bg = n - 40;
        else if (n === 48) { const [v, k] = colour(parts, i); st.bg = v; i += k; }
        else if (n === 49) st.bg = null;
        else if (n >= 90 && n <= 97) st.fg = n - 90 + 8;
        else if (n >= 100 && n <= 107) st.bg = n - 100 + 8;
      }
    };
    ESC_RE.lastIndex = 0;
    let last = 0, m;
    while ((m = ESC_RE.exec(text))) {
      emit(text.slice(last, m.index));
      if (m[2] === "m") sgr(m[1]);
      last = ESC_RE.lastIndex;
    }
    emit(text.slice(last));
  }

  /* ---------------------------------------------------------------- */
  /* ls colours, the way GNU dircolors' defaults paint a listing        */
  /* ---------------------------------------------------------------- */
  const LS_CODES = {
    di: "01;34", ln: "01;36", or: "01;31", pi: "33", so: "01;35", cd: "01;33", ex: "01;32",
    su: "37;41", sg: "30;43", tw: "30;42", ow: "34;42", st: "37;44", ar: "01;31", im: "01;35", au: "36",
  };
  const AR_RE = /\.(tar|tgz|taz|gz|bz2|tbz2?|xz|txz|zst|tzst|lz|lzma|lzo|z|zip|7z|rar|jar|deb|rpm|cpio|iso|Z)$/i;
  const IM_RE = /\.(jpe?g|png|gif|bmp|svg|webp|tiff?|ico|xpm|pbm|pgm|ppm|tga|mp4|mkv|webm|avi|mov|mpe?g|m4v)$/i;
  const AU_RE = /\.(mp3|ogg|oga|opus|flac|wav|m4a|aac|mid|midi)$/i;
  function lsKind(fs, path) {
    let n;
    try { n = fs.lstat(path); } catch (e) { return null; }
    if (!n) return null;
    if (n.type === "symlink") { try { fs.stat(path); return "ln"; } catch (e) { return "or"; } }
    const mode = n.mode || 0;
    if (n.type === "dir") {
      const sticky = mode & 0o1000, ow = mode & 0o002;
      return sticky && ow ? "tw" : ow ? "ow" : sticky ? "st" : "di";
    }
    if (n.type === "fifo") return "pi";
    if (n.type === "chr" || n.type === "blk") return "cd";
    if (n.type === "sock") return "so";
    if (mode & 0o4000) return "su";
    if (mode & 0o2000) return "sg";
    if (mode & 0o111) return "ex";
    const b = baseName(path);
    if (AR_RE.test(b)) return "ar";
    if (IM_RE.test(b)) return "im";
    if (AU_RE.test(b)) return "au";
    return null;
  }
  const paint = (code, s) => (code ? "\x1b[" + LS_CODES[code] + "m" + s + "\x1b[0m" : s);
  const unquoteName = (s) => {
    if (/^'.*'$/.test(s) && s.length > 1) return s.slice(1, -1).replace(/'\\''/g, "'");
    if (/^".*"$/.test(s) && s.length > 1) return s.slice(1, -1);
    return s.replace(/\\(.)/g, "$1");
  };
  const joinPath = (dir, name) => (name[0] === "/" ? name : (dir === "." || !dir ? name : dir.replace(/\/+$/, "") + "/" + name));
  const LS_ARG_OPTS = new Set(["-I", "-w", "-T", "--ignore", "--hide", "--width", "--tabsize", "--format", "--sort",
    "--time-style", "--quoting-style", "--indicator-style", "--block-size", "--time"]);
  const LONG_RE = /^(\s*\d+\s+)?(\s*[\d.,]+[KMGTPEkB]*\s+)?([-dlcbpsD][-rwxsStT]{9}[.+@]?)\s/;
  const NAME_AFTER_DATE = /^(.*?\s(?:[A-Za-z]{3}\s+\d{1,2}|\d{1,2}\s+[A-Za-z]{3}|\d{4}-\d{2}-\d{2}|\d{2}-\d{2})\s+(?:\d{1,2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?: [+-]\d{4})?|\d{4}) )(.+)$/;

  function colorLs(sh, argv, text) {
    const fs = sh.fs;
    const ops = [];
    let dashD = false, never = false, endOpts = false;
    for (let i = 1; i < argv.length; i++) {
      const a = argv[i];
      if (endOpts || a === "-" || a[0] !== "-") { ops.push(a); continue; }
      if (a === "--") { endOpts = true; continue; }
      if (/^--colou?r=(never|no|none)$/.test(a)) never = true;
      if (a === "--directory" || (/^-[^-]/.test(a) && a.indexOf("d") > 0 && !/^-[IwT]/.test(a))) dashD = true;
      if (LS_ARG_OPTS.has(a)) i++;
    }
    if (never) return text;
    let base = ".";
    if (ops.length === 1 && !dashD) { try { if (fs.isDir ? fs.isDir(ops[0]) : fs.stat(ops[0]).type === "dir") base = ops[0]; } catch (e) { /* not a dir */ } }
    const kindOf = (name) => {
      const raw = unquoteName(name);
      let k = lsKind(fs, joinPath(base, raw));
      if (k == null && /[/*@|=]$/.test(raw)) {             // -F / -p indicators
        const t = raw.slice(0, -1);
        k = lsKind(fs, joinPath(base, t));
        if (k != null) return { k, len: name.length - 1 };
      }
      return k == null ? null : { k, len: name.length };
    };
    const out = text.split("\n").map((line) => {
      if (!line || /^total \S+$/.test(line)) return line;
      const hd = /^(.+):$/.exec(line);
      if (hd) {
        const p = unquoteName(hd[1]);
        try { if (fs.stat(p).type === "dir") { base = p; return line; } } catch (e) { /* a file name ending with ":" */ }
      }
      const lm = LONG_RE.exec(line);
      if (lm) {
        const nm = NAME_AFTER_DATE.exec(line);
        if (!nm) return line;
        const head = nm[1], rest = nm[2];
        const t = lm[3][0];
        if (t === "l") {
          const k = rest.indexOf(" -> ");
          const name = k >= 0 ? rest.slice(0, k) : rest;
          const target = k >= 0 ? rest.slice(k + 4) : "";
          const full = joinPath(base, unquoteName(name));
          const lk = lsKind(fs, full) || "ln";
          let tk = null;
          if (target) {
            const tt = unquoteName(target);
            const dir = full.indexOf("/") >= 0 ? full.slice(0, full.lastIndexOf("/")) || "/" : ".";
            tk = lsKind(fs, joinPath(dir, tt));
            if (tk === "ln") { try { tk = lsKind(fs, fs.realpath(joinPath(dir, tt))); } catch (e) { tk = null; } }
          }
          return head + paint(lk, name) + (k >= 0 ? " -> " + paint(tk, target) : "");
        }
        const r = kindOf(rest);
        let k = r ? r.k : null;
        if (k == null) k = t === "d" ? "di" : t === "p" ? "pi" : t === "c" || t === "b" ? "cd" : /x/.test(lm[3].slice(1, 10)) ? "ex" : null;
        const len = r ? r.len : rest.length;
        return head + paint(k, rest.slice(0, len)) + rest.slice(len);
      }
      // short format: one or more names per line
      return line.replace(/'(?:[^']|'\\'')*'|"[^"]*"|\S+/g, (tok) => {
        const r = kindOf(tok);
        return r ? paint(r.k, tok.slice(0, r.len)) + tok.slice(r.len) : tok;
      });
    });
    return out.join("\n");
  }

  /* ---------------------------------------------------------------- */
  /* command coverage, shared by every terminal on every page           */
  /* ---------------------------------------------------------------- */
  const COV_KEY = "gnu-coverage";
  let covSet = null;
  const covListeners = [];
  const covLoad = () => {
    if (!covSet) {
      const raw = store.get(COV_KEY, []);
      covSet = new Set(Array.isArray(raw) ? raw.filter((x) => typeof x === "string") : []);
    }
    return covSet;
  };
  const covNotify = (added) => {
    const snap = new Set(covLoad());
    covListeners.slice().forEach((fn) => { try { fn(snap, added); } catch (e) { /* not ours */ } });
  };
  function covRecord(names) {
    const set = covLoad();
    const added = [];
    for (const n of names) if (n && !set.has(n)) { set.add(n); added.push(n); }
    if (!added.length) return;
    store.set(COV_KEY, Array.from(set).sort());
    covNotify(added);
  }
  G.coverage = () => new Set(covLoad());
  G.onCoverage = (cb) => {
    if (typeof cb !== "function") return () => {};
    covListeners.push(cb);
    return () => { const i = covListeners.indexOf(cb); if (i >= 0) covListeners.splice(i, 1); };
  };
  G.resetCoverage = () => { covSet = new Set(); store.del(COV_KEY); covNotify([]); };
  if (!G._gtStorageHooked && typeof window.addEventListener === "function") {
    G._gtStorageHooked = true;
    window.addEventListener("storage", (e) => {
      if (e.key !== COV_KEY) return;
      covSet = null;
      covNotify([]);
    });
  }
  // the command a trace entry ran, as a registered name (or null)
  const traceName = (t) => {
    if (!t || !t.cmd) return null;
    const n = String(t.cmd);
    if (G.commands && G.commands[n]) return n;
    const b = baseName(n);
    return G.commands && G.commands[b] ? b : null;
  };

  /* ---------------------------------------------------------------- */
  /* is the input finished, or does bash want a "> " continuation?      */
  /* ---------------------------------------------------------------- */
  function needsMore(src) {
    if (/(^|[^\\])(\\\\)*\\$/.test(src)) return true;            // trailing backslash
    // here-documents whose end marker has not been typed yet
    const lines = src.split("\n");
    const want = [];
    for (let li = 0; li < lines.length; li++) {
      const ln = lines[li];
      if (want.length) {
        const w = want[0];
        if ((w.strip ? ln.replace(/^\t+/, "") : ln) === w.delim) want.shift();
        continue;
      }
      const re = /<<(-?)\s*(['"]?)([A-Za-z0-9_.-]+)\2/g;
      let m;
      const bare = ln.replace(/'[^']*'/g, "''").replace(/<<</g, "   ").replace(/\$?\(\([^)]*\)\)/g, "");
      while ((m = re.exec(bare))) want.push({ strip: m[1] === "-", delim: m[3] });
    }
    if (want.length) return true;
    if (typeof G.parse !== "function") return false;
    try { G.parse(src); } catch (e) {
      if (e && e.eof) return true;
      if (e && /unexpected (end of file|EOF)/.test(String(e.message || ""))) return true;
    }
    return false;
  }
  // how a multi-line entry goes into the one-line history
  function historyForm(src) {
    if (src.indexOf("\n") < 0) return src;
    if (/<<-?\s*['"]?\w/.test(src)) return src.split("\n")[0];
    return src.split("\n").reduce((acc, ln) => {
      const t = ln.trim();
      if (!acc) return t;
      if (!t) return acc;
      if (/(\b(then|do|else|in)|[{|(]|&&|\|\||;)$/.test(acc) || /^(;;|\))/.test(t)) return acc + " " + t;
      return acc + "; " + t;
    }, "");
  }

  /* ---------------------------------------------------------------- */
  /* the terminal                                                       */
  /* ---------------------------------------------------------------- */
  function normFiles(files) {
    if (!files) return [];
    if (Array.isArray(files)) return files;
    return Object.keys(files).map((p) => {
      const v = files[p];
      if (v && typeof v === "object") return Object.assign({ path: p }, v);
      return { path: p, data: v };
    });
  }

  G.mountTerminal = function mountTerminal(host, opts) {
    opts = opts || {};
    const me = "gt" + (++uid);
    const compact = !!opts.compact;
    const rows = Math.max(4, Math.min(60, +opts.rows || (compact ? 10 : 18)));
    const key = opts.storageKey ? String(opts.storageKey) : "";
    const quests = Array.isArray(opts.quests) ? opts.quests.filter((q) => q && q.id) : [];
    const questKey = key ? "gnu-quests:" + key : "";
    const histKey = key ? "gnu-history:" + key : "";
    const uiKey = "gnu-term-ui";

    if (!host) throw new Error("mountTerminal: no host element");
    if (typeof G.createShell !== "function") {
      host.innerHTML = '<div class="gt gt-broken"><p>' + esc(tt("The terminal engine (js/gnu/sh.js) did not load, so this terminal cannot start. Reload the page; if it keeps happening, a script was blocked.")) + "</p></div>";
      const noop = () => {};
      return { run: () => null, type: noop, focus: noop, clear: noop, reset: noop, destroy() { host.innerHTML = ""; }, shell: null, el: host.firstChild };
    }

    const makeShell = () => {
      const o = { files: normFiles(opts.files), interactive: true };
      if (opts.cwd) o.cwd = opts.cwd;
      return G.createShell(o);
    };
    let sh = makeShell();

    /* ---------- state ---------- */
    let hist = histKey ? store.get(histKey, []) : [];
    if (!Array.isArray(hist)) hist = [];
    hist = hist.filter((x) => typeof x === "string").slice(-300);
    const seedHistory = () => { try { if (Array.isArray(sh.history)) sh.history.splice(0, 0, ...hist); } catch (e) { /* ignore */ } };
    seedHistory();
    let hIdx = hist.length, draft = "";
    let pending = [];                 // continuation lines
    let search = null;                // { q, idx, saved } during Ctrl-R
    let escArmed = false;             // Esc then Tab leaves the terminal
    let lastResult = null;
    let solved = new Set((questKey ? store.get(questKey, []) : []).filter((x) => typeof x === "string"));
    let viewQuest = null;             // a solved quest being reviewed
    let hintShown = {};
    let explainTimer = 0;
    let destroyed = false;
    const ui = Object.assign({ insp: true, expl: !compact, files: false, hidden: false }, store.get(uiKey + (compact ? ":c" : ""), {}));
    const openDirs = new Set();

    /* ---------- DOM ---------- */
    host.innerHTML = `
      <div class="gt${compact ? " gt-compact" : ""}" id="${me}" style="--gt-rows:${rows}">
        <div class="gt-main">
          <div class="gt-win">
            <div class="gt-bar">
              <span class="gt-dots" aria-hidden="true"><i></i><i></i><i></i></span>
              <span class="gt-title" data-r="title"></span>
              <span class="gt-tools">
                <button type="button" class="gt-tbtn" data-act="files" aria-pressed="false" aria-controls="${me}-files">${esc(tt("Files"))}</button>
                <button type="button" class="gt-tbtn" data-act="clear" title="${esc(tt("Clear the screen (Ctrl-L)"))}">${esc(tt("Clear"))}</button>
                <button type="button" class="gt-tbtn" data-act="reset" title="${esc(tt("Start over with a fresh sandbox"))}">${esc(tt("Reset"))}</button>
              </span>
            </div>
            <div class="gt-screen" data-r="screen">
              <div class="gt-log" data-r="log" role="log" aria-live="polite" aria-label="${esc(tt("Terminal output"))}"></div>
              <div class="gt-cands" data-r="cands" hidden></div>
              <div class="gt-line" data-r="line">
                <label class="gt-ps" for="${me}-in" data-r="ps"></label>
                <input class="gt-input" id="${me}-in" data-r="in" type="text" autocomplete="off" autocorrect="off"
                  autocapitalize="off" spellcheck="false" enterkeyhint="send" aria-describedby="${me}-keys-help"
                  aria-label="${esc(tt("Command line"))}">
              </div>
              <div class="gt-search-hit" data-r="hit" hidden></div>
            </div>
            <div class="gt-keys" role="group" aria-label="${esc(tt("Terminal keys"))}">
              <button type="button" data-key="Tab">Tab</button>
              <button type="button" data-key="C-c" aria-label="${esc(tt("Control C"))}">^C</button>
              <button type="button" data-key="Up" aria-label="${esc(tt("Previous command"))}">↑</button>
              <button type="button" data-key="Down" aria-label="${esc(tt("Next command"))}">↓</button>
              <button type="button" data-ins="|" aria-label="${esc(tt("Pipe"))}">|</button>
              <button type="button" data-ins=">" aria-label="${esc(tt("Greater than"))}">&gt;</button>
              <button type="button" data-ins="~" aria-label="${esc(tt("Tilde"))}">~</button>
              <button type="button" data-ins="-" aria-label="${esc(tt("Dash"))}">-</button>
              <button type="button" data-ins="/" aria-label="${esc(tt("Slash"))}">/</button>
              <button type="button" data-key="Enter" class="gt-key-enter" aria-label="${esc(tt("Run"))}">⏎</button>
            </div>
            <p class="gt-help" id="${me}-keys-help">${esc(tt("Tab completes · ↑ ↓ history · Ctrl-R search · Ctrl-C cancels · Esc then Tab leaves the terminal"))}</p>
          </div>
          <details class="gt-panel gt-explain" data-r="explain"${ui.expl ? " open" : ""}>
            <summary><span class="gt-panel-t">${esc(tt("Explain"))}</span><span class="gt-panel-m">${esc(tt("what each part of the line does"))}</span></summary>
            <div class="gt-x" data-r="x"></div>
          </details>
          <details class="gt-panel gt-insp" data-r="insp"${ui.insp ? " open" : ""}>
            <summary><span class="gt-panel-t">${esc(tt("Pipeline inspector"))}</span><span class="gt-panel-m" data-r="inspMeta">${esc(tt("what every | passes along"))}</span></summary>
            <div class="gt-pipes" data-r="pipes"></div>
          </details>
        </div>
        <div class="gt-side" data-r="side">
          ${quests.length ? `<section class="gt-quests" data-r="quests" aria-labelledby="${me}-qh"></section>` : ""}
          <section class="gt-files" id="${me}-files" data-r="files" aria-label="${esc(tt("Files"))}" hidden></section>
        </div>
        <div class="gt-sr" aria-live="polite" data-r="say"></div>
      </div>`;

    const $ = (s) => host.querySelector(s);
    const root = $(".gt");
    const screen = $('[data-r="screen"]');
    const log = $('[data-r="log"]');
    const input = $('[data-r="in"]');
    const psEl = $('[data-r="ps"]');
    const titleEl = $('[data-r="title"]');
    const candsEl = $('[data-r="cands"]');
    const hitEl = $('[data-r="hit"]');
    const xEl = $('[data-r="x"]');
    const pipesEl = $('[data-r="pipes"]');
    const inspMeta = $('[data-r="inspMeta"]');
    const questsEl = $('[data-r="quests"]');
    const filesEl = $('[data-r="files"]');
    const sideEl = $('[data-r="side"]');
    const sayEl = $('[data-r="say"]');
    const say = (s) => { sayEl.textContent = ""; setTimeout(() => { if (!destroyed) sayEl.textContent = s; }, 30); };

    /* ---------- prompt ---------- */
    const homeDir = () => { try { return sh.getVar ? sh.getVar("HOME") || "/home/learner" : "/home/learner"; } catch (e) { return "/home/learner"; } };
    const shortCwd = () => {
      const pwd = sh.fs.cwd, home = homeDir();
      return home && (pwd === home || pwd.startsWith(home + "/")) ? "~" + pwd.slice(home.length) : pwd;
    };
    // segments of the prompt: [{text, cls}]
    function promptSegs() {
      if (typeof opts.prompt === "function") { try { return [{ text: String(opts.prompt(sh)), cls: "" }]; } catch (e) { /* default */ } }
      let tpl = typeof opts.prompt === "string" ? opts.prompt : "\\u@\\h:\\w\\$ ";
      if (tpl === "learner@gnu:~$ ") tpl = "\\u@\\h:\\w\\$ ";     // the documented default follows cd
      const segs = [];
      const user = (sh.user && sh.user.name) || "learner";
      let host2 = "gnu";
      try { host2 = ((sh.getVar && sh.getVar("HOSTNAME")) || "gnu").split(".")[0]; } catch (e) { /* default */ }
      let buf = "";
      const flush = (cls) => { if (buf) { segs.push({ text: buf, cls: cls || "" }); buf = ""; } };
      for (let i = 0; i < tpl.length; i++) {
        const c = tpl[i];
        if (c !== "\\" || i + 1 >= tpl.length) { buf += c; continue; }
        const k = tpl[++i];
        if (k === "u" || k === "h") {
          flush();
          let t = k === "u" ? user : host2;
          // user@host stays one coloured run
          while (tpl[i + 1] === "@" || (tpl[i + 1] === "\\" && /[uh]/.test(tpl[i + 2] || ""))) {
            if (tpl[i + 1] === "@") { t += "@"; i++; } else { t += tpl[i + 2] === "u" ? user : host2; i += 2; }
          }
          segs.push({ text: t, cls: "gt-ps-u" });
        } else if (k === "w" || k === "W") {
          flush();
          const s = shortCwd();
          segs.push({ text: k === "w" ? s : s === "~" || s === "/" ? s : baseName(s), cls: "gt-ps-w" });
        } else if (k === "$") buf += sh.user && sh.user.uid === 0 ? "#" : "$";
        else buf += k === "\\" ? "\\" : "\\" + k;
      }
      flush();
      return segs;
    }
    const promptText = () => promptSegs().map((s) => s.text).join("");
    function fillPrompt(elm, segs) {
      elm.textContent = "";
      for (const s of segs) {
        if (!s.cls) { elm.appendChild(document.createTextNode(s.text)); continue; }
        elm.appendChild(elt("span", s.cls, s.text));
      }
    }
    function paintPrompt() {
      if (search) {
        psEl.textContent = "";
        psEl.appendChild(elt("span", "gt-ps-search", "(reverse-i-search)"));
        psEl.appendChild(document.createTextNode("`"));
        return;
      }
      if (pending.length) { psEl.textContent = "> "; }
      else fillPrompt(psEl, promptSegs());
      titleEl.textContent = ((sh.user && sh.user.name) || "learner") + "@gnu: " + shortCwd();
    }

    /* ---------- scrollback ---------- */
    const MAX_ENTRIES = 400, MAX_LINES = 2000;
    const scrollDown = () => { screen.scrollTop = screen.scrollHeight; };
    function trimLog() {
      while (log.childElementCount > MAX_ENTRIES) log.removeChild(log.firstElementChild);
    }
    function echoLine(text, extra) {
      const row = elt("div", "gt-echo");
      if (pending.length) row.appendChild(elt("span", "gt-ps", "> "));
      else { const ps = elt("span", "gt-ps"); fillPrompt(ps, promptSegs()); row.appendChild(ps); }
      row.appendChild(elt("span", "gt-cmd", text));
      if (extra) row.appendChild(elt("span", "gt-ctl", extra));
      log.appendChild(row);
      trimLog();
      return row;
    }
    function note(text, cls) {
      const d = elt("div", "gt-note" + (cls ? " " + cls : ""), text);
      log.appendChild(d);
      trimLog();
    }
    function clearScreen() {
      log.textContent = "";
      candsEl.hidden = true;
    }
    // print a run's output chunks, in order, stderr in the error colour
    function printResult(result) {
      let chunks = Array.isArray(result.chunks) && result.chunks.length ? result.chunks
        : [{ fd: 1, text: result.stdout || "" }, { fd: 2, text: result.stderr || "" }].filter((c) => c.text);
      // merge neighbours on the same fd, so ANSI state and ls matching span writes
      const merged = [];
      for (const c of chunks) {
        const last = merged[merged.length - 1];
        if (last && last.fd === c.fd) last.text += c.text; else merged.push({ fd: c.fd, text: String(c.text) });
      }
      chunks = merged;
      if (!chunks.length) return;
      // colour ls listings that reached the screen
      const trace = Array.isArray(result.trace) ? result.trace : [];
      const lastStage = {};
      trace.forEach((t) => { if (lastStage[t.pipelineIndex] == null || t.stageIndex > lastStage[t.pipelineIndex]) lastStage[t.pipelineIndex] = t.stageIndex; });
      const lsRuns = trace.filter((t) => (t.cmd === "ls" || t.cmd === "dir" || t.cmd === "vdir" || /\/(ls|dir|vdir)$/.test(t.cmd || "")) &&
        t.stageIndex === lastStage[t.pipelineIndex] && t.stdout && t.stdout.indexOf("\x1b") < 0);
      let lsAt = 0;
      // keep at most MAX_LINES lines: like a terminal, the end is what matters
      let total = 0;
      for (const c of chunks) total += lineCount(c.text);
      let skip = total > MAX_LINES ? total - MAX_LINES : 0;
      const box = elt("div", "gt-out");
      if (skip) box.appendChild(elt("div", "gt-note", "[" + tn(skip, "{n} earlier line not shown here; the pipeline inspector has the full output", "{n} earlier lines not shown here; the pipeline inspector has the full output") + "]"));
      for (const c of chunks) {
        let text = c.text;
        if (skip) {
          const n = lineCount(text);
          if (n <= skip) { skip -= n; continue; }
          let k = 0;
          for (let i = 0; i < skip; i++) k = text.indexOf("\n", k) + 1;
          text = text.slice(k);
          skip = 0;
        }
        if (c.fd === 1 && lsAt < lsRuns.length && text.indexOf("\x1b") < 0) {
          let out = "", pos = 0;
          while (lsAt < lsRuns.length) {
            const r = lsRuns[lsAt];
            const i = text.indexOf(r.stdout, pos);
            if (i < 0) break;
            let painted = r.stdout;
            try { painted = colorLs(sh, r.argv || [r.cmd], r.stdout); } catch (e) { /* plain */ }
            out += text.slice(pos, i) + painted;
            pos = i + r.stdout.length;
            lsAt++;
          }
          text = out + text.slice(pos);
        }
        const span = elt("span", c.fd === 2 ? "gt-e" : "gt-o");
        renderAnsi(span, text);
        box.appendChild(span);
      }
      log.appendChild(box);
      trimLog();
    }

    /* ---------- running ---------- */
    function remember(line) {
      const h = historyForm(line);
      if (!h.trim()) return;
      if (hist[hist.length - 1] !== h) hist.push(h);
      if (hist.length > 300) hist = hist.slice(-300);
      if (histKey) store.set(histKey, hist);
    }
    function exec(src) {
      let result;
      try { result = sh.run(src); } catch (e) {
        const msg = "bash: sandbox internal error: " + (e && e.message ? e.message : String(e)) + "\n";
        result = { status: 1, stdout: "", stderr: msg, chunks: [{ fd: 2, text: msg }], trace: [] };
      }
      result.line = src;
      lastResult = result;
      // `clear` as the last command wipes everything before it; `clear; ls` keeps what follows
      const tr = Array.isArray(result.trace) ? result.trace : [];
      const clearLast = result.clear && tr.length && tr[tr.length - 1].cmd === "clear";
      if (result.clear) clearScreen();
      if (!clearLast) printResult(result);
      if (result.exit) note("logout  (a real terminal window would close here; this sandbox keeps running, with your files)", "gt-dim");
      renderInspector(result);
      // coverage: every command that succeeded
      const names = [];
      (result.trace || []).forEach((t) => { if (t.status === 0) { const n = traceName(t); if (n) names.push(n); } });
      if (names.length) covRecord(names);
      checkQuests(result);
      if (ui.files) renderFiles();
      if (typeof opts.onRun === "function") { try { opts.onRun(result, sh); } catch (e) { /* not ours */ } }
      return result;
    }
    // Enter on the current input
    function submit(text) {
      candsEl.hidden = true;
      echoLine(text);
      input.value = "";
      pending.push(text);
      const src = pending.join("\n");
      if (needsMore(src)) { paintPrompt(); scrollDown(); return null; }
      pending = [];
      let result = null;
      if (src.trim()) { remember(src); hIdx = hist.length; draft = ""; result = exec(src); }
      else { hIdx = hist.length; draft = ""; }
      paintPrompt();
      renderExplain();
      scrollDown();
      return result;
    }
    function cancelLine() {
      if (search) endSearch(false);
      echoLine(input.value, "^C");
      pending = [];
      input.value = "";
      hIdx = hist.length; draft = "";
      candsEl.hidden = true;
      paintPrompt();
      renderExplain();
      scrollDown();
    }
    // type several lines (paste, handle.run): each full line is submitted
    function feed(text, runLast) {
      const lines = String(text).replace(/\r\n?/g, "\n").split("\n");
      let res = null;
      const at = input.selectionStart != null ? input.selectionStart : input.value.length;
      const atEnd = input.selectionEnd != null ? input.selectionEnd : at;
      const pre = input.value.slice(0, at), post = input.value.slice(atEnd);
      if (lines.length === 1 && !runLast) { setInput(pre + lines[0] + post, (pre + lines[0]).length); return null; }
      lines.forEach((ln, i) => {
        const last = i === lines.length - 1;
        let v = i === 0 ? pre + ln : ln;
        if (last) v += post;
        if (!last || runLast) {
          if (last && !v && i > 0) return;      // a paste ending with a newline
          const r = submit(v);
          if (r) res = r;
        } else setInput(v, v.length - post.length);
      });
      return res;
    }
    function setInput(v, cur) {
      input.value = v;
      const c = cur == null ? v.length : cur;
      try { input.setSelectionRange(c, c); } catch (e) { /* not focused / unsupported */ }
      scheduleExplain();
    }

    /* ---------- history ---------- */
    function histMove(d) {
      if (d < 0) {
        if (hIdx <= 0) return;
        if (hIdx === hist.length) draft = input.value;
        hIdx--;
        setInput(hist[hIdx]);
      } else {
        if (hIdx >= hist.length) return;
        hIdx++;
        setInput(hIdx === hist.length ? draft : hist[hIdx]);
      }
    }

    /* ---------- reverse search (Ctrl-R) ---------- */
    function startSearch() {
      if (!search) search = { q: "", idx: hist.length, saved: input.value, match: "" };
      else searchFrom(search.idx - 1);         // Ctrl-R again: an older match
      input.value = search.q;
      root.classList.add("is-searching");
      paintPrompt();
      paintHit();
    }
    function searchFrom(from) {
      if (!search) return;
      const q = search.q;
      for (let i = Math.min(from, hist.length - 1); i >= 0; i--) {
        if (!q || hist[i].indexOf(q) >= 0) { search.idx = i; search.match = hist[i]; paintHit(); return; }
      }
      search.failed = true;
      paintHit();
    }
    function paintHit() {
      if (!search) { hitEl.hidden = true; return; }
      hitEl.hidden = false;
      hitEl.textContent = "";
      hitEl.appendChild(elt("span", "gt-dim", search.failed ? "failing: " : "': "));
      const m = search.match || "";
      const q = search.q;
      const k = q ? m.indexOf(q) : -1;
      if (k >= 0) {
        hitEl.appendChild(document.createTextNode(m.slice(0, k)));
        hitEl.appendChild(elt("mark", "gt-hit", q));
        hitEl.appendChild(document.createTextNode(m.slice(k + q.length)));
      } else hitEl.appendChild(document.createTextNode(m));
    }
    function endSearch(accept) {
      if (!search) return;
      const s = search;
      search = null;
      root.classList.remove("is-searching");
      hitEl.hidden = true;
      paintPrompt();
      setInput(accept ? s.match || s.q : s.saved);
      if (accept && s.idx < hist.length) hIdx = s.idx;
    }

    /* ---------- Tab completion ---------- */
    function completeTab() {
      if (search) { endSearch(true); return; }
      const v = input.value;
      const cur = input.selectionStart != null ? input.selectionStart : v.length;
      const before = v.slice(0, cur), after = v.slice(cur);
      let r;
      try { r = sh.complete(before); } catch (e) { r = null; }
      const c = r && Array.isArray(r.candidates) ? r.candidates : [];
      if (!c.length) { bell(); return; }
      const from = Math.max(0, Math.min(before.length, r.replaceFrom | 0));
      const word = before.slice(from);
      if (c.length === 1) {
        let ins = c[0];
        if (!/\/$/.test(ins) && !/^\s/.test(after)) ins += " ";
        setInput(before.slice(0, from) + ins + after, from + ins.length);
        candsEl.hidden = true;
        return;
      }
      const lcp = commonPrefix(c);
      if (lcp.length > word.length) { setInput(before.slice(0, from) + lcp + after, from + lcp.length); return; }
      showCands(c);
    }
    function showCands(c) {
      // like bash: the line, then the matches in columns, then the prompt again
      echoLine(input.value);
      const box = elt("div", "gt-candlist");
      const shown = c.slice(0, 120);
      const names = shown.map((x) => {
        const isDir = /\/$/.test(x);
        const plainX = x.replace(/\\(.)/g, "$1");
        const n = /^\$/.test(plainX) || plainX.indexOf("$") >= 0 ? plainX.slice(plainX.lastIndexOf("$")) : baseName(plainX) + (isDir ? "/" : "");
        return { n, isDir };
      });
      const w = names.reduce((m, x) => Math.max(m, x.n.length), 0) + 2;
      box.style.setProperty("--gt-cw", Math.min(w, 40) + "ch");
      names.forEach((x) => box.appendChild(elt("span", x.isDir ? "gt-f12 gt-bold" : "", x.n)));
      log.appendChild(box);
      if (c.length > shown.length) note("… and " + (c.length - shown.length) + " more", "gt-dim");
      trimLog();
      scrollDown();
    }
    function bell() {
      root.classList.remove("is-bell");
      void root.offsetWidth;
      root.classList.add("is-bell");
      setTimeout(() => root.classList.remove("is-bell"), 200);
    }

    /* ---------- keys ---------- */
    function onKey(e) {
      if (e.isComposing) return;
      const k = e.key;
      const ctrl = e.ctrlKey && !e.metaKey && !e.altKey;
      if (k === "Tab" && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey) {
        if (escArmed) { escArmed = false; return; }        // let focus leave
        e.preventDefault();
        completeTab();
        return;
      }
      if (k === "Escape") {
        if (search) { e.preventDefault(); endSearch(false); return; }
        if (!candsEl.hidden) candsEl.hidden = true;
        escArmed = true;
        return;
      }
      escArmed = false;
      if (k === "Enter") {
        e.preventDefault();
        if (search) { const s = search.match || ""; endSearch(true); if (s) submit(input.value); return; }
        submit(input.value);
        return;
      }
      if (k === "ArrowUp" && !ctrl) { e.preventDefault(); if (search) endSearch(true); histMove(-1); return; }
      if (k === "ArrowDown" && !ctrl) { e.preventDefault(); if (search) endSearch(true); histMove(1); return; }
      if ((k === "ArrowLeft" || k === "ArrowRight" || k === "Home" || k === "End") && search) { endSearch(true); return; }
      if (!ctrl) return;
      const lk = k.length === 1 ? k.toLowerCase() : k;
      const v = input.value;
      const s0 = input.selectionStart != null ? input.selectionStart : v.length;
      const s1 = input.selectionEnd != null ? input.selectionEnd : s0;
      switch (lk) {
        case "c": {
          // with text selected, Ctrl-C copies as usual
          const sel = window.getSelection ? String(window.getSelection() || "") : "";
          if (s1 > s0 || sel) return;
          e.preventDefault(); cancelLine(); return;
        }
        case "l": e.preventDefault(); clearScreen(); return;
        case "u": e.preventDefault(); setInput(v.slice(s0), 0); return;
        case "k": e.preventDefault(); setInput(v.slice(0, s0), s0); return;
        case "a": e.preventDefault(); try { input.setSelectionRange(0, 0); } catch (x) { /* */ } return;
        case "e": e.preventDefault(); try { input.setSelectionRange(v.length, v.length); } catch (x) { /* */ } return;
        case "w": {
          e.preventDefault();
          const b = v.slice(0, s0).replace(/\S+\s*$/, "");
          setInput(b + v.slice(s0), b.length);
          return;
        }
        case "r": e.preventDefault(); startSearch(); return;
        case "g": if (search) { e.preventDefault(); endSearch(false); } return;
        case "d": if (!v) e.preventDefault(); return;   // not the browser's bookmark key on an empty line
        default: return;
      }
    }
    function onInput() {
      if (search) {
        search.q = input.value;
        search.failed = false;
        search.match = "";
        searchFrom(hist.length - 1);
        return;
      }
      if (!candsEl.hidden) candsEl.hidden = true;
      scheduleExplain();
    }
    function onPaste(e) {
      const cd = e.clipboardData || window.clipboardData;
      const text = cd && cd.getData ? cd.getData("text") : "";
      if (!text || !/[\r\n]/.test(text)) return;
      e.preventDefault();
      if (search) endSearch(true);
      feed(text, false);
      scrollDown();
    }
    input.addEventListener("keydown", onKey);
    input.addEventListener("input", onInput);
    input.addEventListener("paste", onPaste);

    // a click on the screen focuses the line, unless the learner is selecting text to copy
    screen.addEventListener("click", (e) => {
      if (e.target.closest("a, button, input")) return;
      const sel = window.getSelection ? String(window.getSelection() || "") : "";
      if (!sel) input.focus({ preventScroll: true });
    });

    // on-screen keys (touch screens)
    const keysEl = host.querySelector(".gt-keys");
    keysEl.addEventListener("pointerdown", (e) => { if (e.target.closest("button")) e.preventDefault(); });
    keysEl.addEventListener("mousedown", (e) => { if (e.target.closest("button")) e.preventDefault(); });
    keysEl.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      if (b.dataset.ins) {
        const v = input.value;
        const s0 = input.selectionStart != null ? input.selectionStart : v.length;
        const s1 = input.selectionEnd != null ? input.selectionEnd : s0;
        setInput(v.slice(0, s0) + b.dataset.ins + v.slice(s1), s0 + b.dataset.ins.length);
      } else if (b.dataset.key === "Tab") completeTab();
      else if (b.dataset.key === "C-c") cancelLine();
      else if (b.dataset.key === "Up") histMove(-1);
      else if (b.dataset.key === "Down") histMove(1);
      else if (b.dataset.key === "Enter") submit(input.value);
      input.focus({ preventScroll: true });
    });

    // toolbar
    let resetArm = 0;
    root.querySelector(".gt-bar").addEventListener("click", (e) => {
      const b = e.target.closest("[data-act]");
      if (!b) return;
      const act = b.dataset.act;
      if (act === "clear") { clearScreen(); input.focus({ preventScroll: true }); }
      else if (act === "files") { ui.files = !ui.files; saveUi(); syncFiles(); }
      else if (act === "reset") {
        if (!resetArm) {
          b.textContent = tt("Reset? Click again");
          b.classList.add("is-armed");
          resetArm = setTimeout(() => { resetArm = 0; b.textContent = tt("Reset"); b.classList.remove("is-armed"); }, 3000);
          return;
        }
        clearTimeout(resetArm); resetArm = 0;
        b.textContent = tt("Reset"); b.classList.remove("is-armed");
        reset();
      }
    });
    function saveUi() {
      store.set(uiKey + (compact ? ":c" : ""), { insp: ui.insp, expl: ui.expl, files: ui.files, hidden: ui.hidden });
    }
    const explainDet = $('[data-r="explain"]'), inspDet = $('[data-r="insp"]');
    explainDet.addEventListener("toggle", () => { ui.expl = explainDet.open; saveUi(); if (ui.expl) renderExplain(); });
    inspDet.addEventListener("toggle", () => { ui.insp = inspDet.open; saveUi(); });

    /* ---------- the explain pane ---------- */
    function scheduleExplain() {
      if (!explainDet.open) return;
      clearTimeout(explainTimer);
      explainTimer = setTimeout(renderExplain, 60);
    }
    const KIND_LABEL = { cmd: "command", flag: "option", arg: "argument", op: "operator", redir: "redirection", var: "variable", string: "text" };
    function renderExplain() {
      if (destroyed || !explainDet.open) return;
      const line = search ? "" : (pending.length ? pending.join("\n") + "\n" : "") + input.value;
      xEl.textContent = "";
      if (!line.trim()) {
        xEl.appendChild(elt("p", "gt-x-empty", tt("Start typing a command: each word is explained here before you run it.")));
        return;
      }
      let toks = [];
      try { toks = typeof G.explain === "function" ? G.explain(line, sh) || [] : []; } catch (e) { toks = []; }
      if (!toks.length) { xEl.appendChild(elt("p", "gt-x-empty", tt("Nothing to explain yet."))); return; }
      const row = elt("div", "gt-x-line");
      const list = elt("ul", "gt-x-notes");
      toks.forEach((t, i) => {
        const id = me + "-x" + i;
        const kind = KIND_LABEL[t.kind] ? t.kind : "arg";
        const tok = elt("span", "gt-tok gt-k-" + kind, t.text);
        tok.tabIndex = 0;
        tok.dataset.i = i;
        tok.setAttribute("aria-describedby", id);
        row.appendChild(tok);
        if (i < toks.length - 1) row.appendChild(document.createTextNode(" "));
        const li = elt("li", "gt-x-note");
        li.id = id;
        li.dataset.i = i;
        const c = elt("code", "gt-k-" + kind, t.text);
        li.appendChild(c);
        li.appendChild(elt("span", "gt-x-kind", tt(KIND_LABEL[kind])));
        li.appendChild(elt("span", "gt-x-txt", t.note || ""));
        list.appendChild(li);
      });
      xEl.appendChild(row);
      xEl.appendChild(list);
    }
    const hot = (i, on) => {
      xEl.querySelectorAll('[data-i="' + i + '"]').forEach((n) => n.classList.toggle("is-hot", on));
    };
    ["mouseover", "focusin"].forEach((ev) => xEl.addEventListener(ev, (e) => {
      const t = e.target.closest("[data-i]"); if (t) hot(t.dataset.i, true);
    }));
    ["mouseout", "focusout"].forEach((ev) => xEl.addEventListener(ev, (e) => {
      const t = e.target.closest("[data-i]"); if (t) hot(t.dataset.i, false);
    }));

    /* ---------- the pipeline inspector ---------- */
    const MAX_PIPES = 10;
    const preview = (s, n) => {
      const t = stripAnsi(s || "");
      const lines = t.split("\n");
      if (lines[lines.length - 1] === "") lines.pop();
      const cut = lines.slice(0, n).map((l) => (l.length > 160 ? l.slice(0, 160) + "…" : l));
      return { text: cut.join("\n"), more: Math.max(0, lines.length - n) };
    };
    const describe = (s) => {
      if (!s) return tt("empty");
      const n = lineCount(s);
      const bytes = typeof G.utf8ToBytes === "function" ? (() => { try { return G.utf8ToBytes(s).length; } catch (e) { return s.length; } })() : s.length;
      return tn(n, "{n} line", "{n} lines") + " · " + (bytes >= 10240 ? Math.round(bytes / 1024) + " KiB" : bytes + " B");
    };
    function statusBadge(st) {
      const b = elt("span", "gt-exit " + (st === 0 ? "is-ok" : "is-bad"), "exit " + st);
      const why = st === 0 ? "success" : st === 127 ? "command not found" : st === 126 ? "found but cannot run" :
        st === 141 ? "stopped by SIGPIPE: the next command stopped reading" : "failure (a non-zero exit status)";
      b.title = tf("exit status {n}: {why}", { n: st, why: tt(why) });
      return b;
    }
    function ioBlock(label, data, cls, n) {
      const d = elt("div", "gt-io " + cls);
      const h = elt("div", "gt-io-h");
      h.appendChild(elt("span", "gt-io-l", label));
      h.appendChild(elt("span", "gt-io-n", describe(data)));
      d.appendChild(h);
      if (data) {
        const p = preview(data, n);
        const pre = elt("pre", "gt-io-b", p.text);
        d.appendChild(pre);
        if (p.more) d.appendChild(elt("div", "gt-io-more", "+ " + tn(p.more, "{n} more line", "{n} more lines")));
      }
      return d;
    }
    function stageCard(t, isFirst, pi, si) {
      const card = elt("div", "gt-stage" + (t.status === 0 ? "" : " is-fail"));
      const id = me + "-p" + pi + "s" + si;
      const btn = elt("button", "gt-stage-h");
      btn.type = "button";
      btn.setAttribute("aria-expanded", "false");
      btn.setAttribute("aria-controls", id);
      btn.appendChild(elt("span", "gt-stage-n", String(si + 1)));
      const argv = Array.isArray(t.argv) && t.argv.length ? t.argv : [t.cmd];
      btn.appendChild(elt("code", "gt-stage-cmd", argv.map(quotef).join(" ")));
      btn.appendChild(statusBadge(t.status));
      card.appendChild(btn);
      if (isFirst) {
        if (t.stdin) card.appendChild(ioBlock("stdin", t.stdin, "gt-io-in", 2));
        else card.appendChild(elt("div", "gt-io gt-io-in gt-io-none", "stdin: " + tt("nothing piped in")));
      } else card.appendChild(ioBlock("stdin", t.stdin, "gt-io-in", 2));
      card.appendChild(ioBlock("stdout", t.stdout, "gt-io-out", 6));
      if (t.stderr) card.appendChild(ioBlock("stderr", t.stderr, "gt-io-err", 3));
      const full = elt("div", "gt-stage-full");
      full.id = id;
      full.hidden = true;
      full.appendChild(elt("div", "gt-io-l", tt("full stdout")));
      const pre = elt("pre", "gt-stage-pre");
      renderAnsi(pre, t.stdout || tt("(empty)"));
      full.appendChild(pre);
      if (t.stderr) {
        full.appendChild(elt("div", "gt-io-l", tt("full stderr")));
        const pe = elt("pre", "gt-stage-pre gt-e");
        renderAnsi(pe, t.stderr);
        full.appendChild(pe);
      }
      card.appendChild(full);
      btn.addEventListener("click", () => {
        const open = btn.getAttribute("aria-expanded") !== "true";
        btn.setAttribute("aria-expanded", String(open));
        full.hidden = !open;
        card.classList.toggle("is-open", open);
      });
      return card;
    }
    function renderInspector(result) {
      pipesEl.textContent = "";
      const trace = Array.isArray(result && result.trace) ? result.trace : [];
      if (!trace.length) {
        inspMeta.textContent = tt("what every | passes along");
        pipesEl.appendChild(elt("p", "gt-x-empty", tt(result && result.line && result.line.trim()
          ? "That line ran no commands (only assignments, keywords or a syntax error)."
          : "Run a command: each pipeline appears here as a chain of cards, one per command, showing what flows through every |.")));
        return;
      }
      const groups = [];
      const byIdx = new Map();
      trace.forEach((t) => {
        const k = t.pipelineIndex == null ? groups.length : t.pipelineIndex;
        let g = byIdx.get(k);
        if (!g) { g = []; byIdx.set(k, g); groups.push(g); }
        g.push(t);
      });
      inspMeta.textContent = tn(groups.length, "{n} pipeline", "{n} pipelines") + " · " + tn(trace.length, "{n} command", "{n} commands");
      groups.slice(0, MAX_PIPES).forEach((g, pi) => {
        g.sort((a, b) => (a.stageIndex || 0) - (b.stageIndex || 0));
        const row = elt("div", "gt-pipe");
        row.setAttribute("role", "group");
        row.setAttribute("aria-label", tf("Pipeline {n}", { n: pi + 1 }) + ": " + g.map((t) => t.cmd).join(" | "));
        if (groups.length > 1) row.appendChild(elt("div", "gt-pipe-n", tf("pipeline {n}", { n: pi + 1 })));
        const chain = elt("div", "gt-chain");
        g.forEach((t, si) => {
          if (si) {
            const arrow = elt("div", "gt-arrow");
            arrow.setAttribute("aria-hidden", "true");
            arrow.appendChild(elt("span", "gt-arrow-bar", "|"));
            arrow.appendChild(elt("span", "gt-arrow-n", tn(lineCount(g[si - 1].stdout || ""), "{n} line", "{n} lines")));
            chain.appendChild(arrow);
          }
          chain.appendChild(stageCard(t, si === 0, pi, si));
        });
        row.appendChild(chain);
        pipesEl.appendChild(row);
      });
      if (groups.length > MAX_PIPES) pipesEl.appendChild(elt("p", "gt-x-empty", tn(groups.length - MAX_PIPES, "… and {n} more pipeline (from a loop, probably) not shown.", "… and {n} more pipelines (from a loop, probably) not shown.")));
    }

    /* ---------- quests ---------- */
    const firstOpen = () => quests.findIndex((q) => !solved.has(q.id));
    function checkQuests(result) {
      const i = firstOpen();
      if (i < 0) return;
      const q = quests[i];
      let okq = false;
      try { okq = !!q.check({ line: result.line, status: result.status, stdout: result.stdout || "", stderr: result.stderr || "", trace: result.trace || [] }, sh); } catch (e) { okq = false; }
      if (!okq) return;
      solved.add(q.id);
      if (questKey) store.set(questKey, Array.from(solved));
      viewQuest = null;
      const next = firstOpen();
      renderQuests(q.id);
      note("✓ " + tf("Quest solved: {title}", { title: q.title }) + (next < 0 ? "  · " + tt("every quest is done!") : ""), "gt-win-note");
      say(tf("Quest solved: {title}", { title: q.title }) + ". " + (next < 0 ? tt("Every quest is done.") : tf("Next: {title}.", { title: quests[next].title })));
      scrollDown();
    }
    function renderQuests(justId) {
      if (!questsEl) return;
      const n = quests.filter((q) => solved.has(q.id)).length;
      const cur = firstOpen();
      const showIdx = viewQuest != null ? viewQuest : cur;
      const q = showIdx >= 0 ? quests[showIdx] : null;
      const pct = Math.round((n / quests.length) * 100);
      let html = `
        <div class="gt-q-head">
          <h4 id="${me}-qh">${esc(tt("Quests"))}</h4>
          <span class="gt-q-count"><b>${n}</b> / ${quests.length}</span>
        </div>
        <div class="gt-q-bar" role="progressbar" aria-label="${esc(tt("Quests solved"))}" aria-valuemin="0" aria-valuemax="${quests.length}" aria-valuenow="${n}"><span style="width:${pct}%"></span></div>`;
      if (q) {
        const isDone = solved.has(q.id);
        const shown = hintShown[q.id] || (!q.hint && !!q.solution);
        html += `
        <div class="gt-q-cur${isDone ? " is-done" : ""}">
          <div class="gt-q-kicker">${esc(tf(isDone ? "Solved · quest {n}" : "Quest {n}", { n: showIdx + 1 }))}</div>
          <div class="gt-q-title">${esc(q.title)}</div>
          <div class="gt-q-goal">${md(q.goal || "")}</div>
          ${hintShown[q.id] && q.hint ? `<p class="gt-q-hint"><span>${esc(tt("Hint"))}</span> ${md(q.hint)}</p>` : ""}
          <div class="gt-q-btns">
            ${q.hint && !hintShown[q.id] ? '<button type="button" class="gt-qbtn" data-q="hint">' + esc(tt("Hint")) + "</button>" : ""}
            ${q.solution && shown ? '<button type="button" class="gt-qbtn" data-q="solve">' + esc(tt("Show solution")) + "</button>" : ""}
            ${viewQuest != null ? '<button type="button" class="gt-qbtn gt-qbtn-ghost" data-q="back">' + esc(tt("Back to the current quest")) + "</button>" : ""}
          </div>
        </div>`;
      } else {
        html += `<div class="gt-q-cur is-all"><div class="gt-q-title">${esc(tt("Every quest solved"))}</div>
          <div class="gt-q-goal">${esc(tt("The sandbox is yours: keep exploring, or start the quests over."))}</div></div>`;
      }
      const items = quests.map((qq, i) => {
        const done = solved.has(qq.id);
        const state = done ? "is-done" : i === cur ? "is-current" : "is-locked";
        const label = esc(qq.title);
        const tick = `<span class="gt-q-tick" aria-hidden="true">${done ? "✓" : i + 1}</span>`;
        const inner = done
          ? `<button type="button" class="gt-q-item" data-view="${i}" aria-label="${esc(tf("{title}: solved. Show this quest again", { title: qq.title }))}">${tick}<span>${label}</span></button>`
          : `<span class="gt-q-item">${tick}<span>${label}</span><span class="gt-sr">${esc(": " + tt(i === cur ? "current quest" : "locked"))}</span></span>`;
        return `<li class="${state}${qq.id === justId ? " is-new" : ""}">${inner}</li>`;
      }).join("");
      html += compact
        ? `<details class="gt-q-all"><summary>${esc(tt("All quests"))}</summary><ol class="gt-q-list">${items}</ol></details>`
        : `<ol class="gt-q-list">${items}</ol>`;
      if (n) html += `<button type="button" class="gt-link" data-q="reset">${esc(tt("Start the quests over"))}</button>`;
      const openAll = questsEl.querySelector(".gt-q-all");
      const wasOpen = openAll && openAll.open;
      questsEl.innerHTML = html;
      if (wasOpen) { const d = questsEl.querySelector(".gt-q-all"); if (d) d.open = true; }
      if (justId && !reduceMotion()) {
        const c = questsEl.querySelector(".gt-q-cur");
        if (c) c.classList.add("is-fresh");
      }
    }
    if (questsEl) {
      questsEl.addEventListener("click", (e) => {
        const b = e.target.closest("button");
        if (!b) return;
        if (b.dataset.view != null) { viewQuest = +b.dataset.view === firstOpen() ? null : +b.dataset.view; renderQuests(); return; }
        const act = b.dataset.q;
        const idx = viewQuest != null ? viewQuest : firstOpen();
        const q = quests[idx];
        if (act === "hint" && q) { hintShown[q.id] = true; renderQuests(); const s = questsEl.querySelector('[data-q="solve"]') || questsEl.querySelector(".gt-q-hint"); if (s && s.focus) s.focus(); }
        else if (act === "solve" && q) { typeLine(q.solution); }
        else if (act === "back") { viewQuest = null; renderQuests(); }
        else if (act === "reset") {
          solved = new Set(); hintShown = {}; viewQuest = null;
          if (questKey) store.set(questKey, []);
          renderQuests();
          say(tt("Quests start over."));
        }
      });
      renderQuests();
    }

    /* ---------- the file drawer ---------- */
    function syncFiles() {
      const b = root.querySelector('[data-act="files"]');
      b.setAttribute("aria-pressed", String(ui.files));
      filesEl.hidden = !ui.files;
      root.classList.toggle("has-side", !!(questsEl || ui.files));
      if (ui.files) renderFiles();
    }
    function renderFiles() {
      if (!ui.files) return;
      const fs = sh.fs;
      const cwd = fs.cwd;
      filesEl.textContent = "";
      const head = elt("div", "gt-f-head");
      head.appendChild(elt("h4", "", tt("Files")));
      head.appendChild(elt("code", "gt-f-cwd", shortCwd()));
      filesEl.appendChild(head);
      const tools = elt("div", "gt-f-tools");
      if (cwd !== "/") {
        const up = elt("button", "gt-link", "cd ..");
        up.type = "button";
        up.dataset.run = "cd ..";
        tools.appendChild(up);
      }
      const lab = elt("label", "gt-f-hid");
      const cb = elt("input");
      cb.type = "checkbox";
      cb.checked = !!ui.hidden;
      cb.dataset.r = "hidden";
      lab.appendChild(cb);
      lab.appendChild(document.createTextNode(" " + tt("hidden files")));
      tools.appendChild(lab);
      filesEl.appendChild(tools);
      let count = 0;
      const rel = (p) => (p.indexOf(cwd === "/" ? "/" : cwd + "/") === 0 ? p.slice(cwd === "/" ? 1 : cwd.length + 1) : p);
      const build = (dir, depth) => {
        const ul = elt("ul", "gt-f-list");
        let names = [];
        try { names = fs.readdir(dir); } catch (e) { ul.appendChild(elt("li", "gt-f-err", e && e.message ? e.message : tt("cannot read"))); return ul; }
        names = names.filter((n) => ui.hidden || n[0] !== ".");
        for (const name of names) {
          if (++count > 300) { ul.appendChild(elt("li", "gt-dim", "…")); break; }
          const p = (dir === "/" ? "" : dir) + "/" + name;
          let n = null;
          try { n = fs.lstat(p); } catch (e) { continue; }
          const li = elt("li");
          const kind = lsKind(fs, p);
          if (n.type === "dir") {
            const d = elt("details", "gt-f-dir");
            d.dataset.path = p;
            if (openDirs.has(p)) d.open = true;
            const s = elt("summary", "gt-ls-" + (kind || "di"), name + "/");
            d.appendChild(s);
            if (d.open && depth < 6) d.appendChild(build(p, depth + 1));
            d.addEventListener("toggle", () => {
              if (d.open) { openDirs.add(p); if (d.childElementCount < 2) d.appendChild(build(p, depth + 1)); }
              else openDirs.delete(p);
            });
            li.appendChild(d);
          } else {
            const b = elt("button", "gt-f-file" + (kind ? " gt-ls-" + kind : ""));
            b.type = "button";
            b.dataset.run = "cat " + quotef(rel(p));
            b.appendChild(elt("span", "", name + (n.type === "symlink" ? " → " + (n.target || "") : "")));
            if (n.type === "file") b.appendChild(elt("small", "gt-f-size", sizeH(n.size != null ? n.size : (n.data || "").length)));
            b.title = "cat " + rel(p);
            li.appendChild(b);
          }
          ul.appendChild(li);
        }
        if (!names.length) ul.appendChild(elt("li", "gt-dim", tt("(empty)")));
        return ul;
      };
      filesEl.appendChild(build(cwd, 0));
    }
    const sizeH = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + "M" : n >= 1024 ? Math.round(n / 1024) + "K" : n + "B");
    filesEl.addEventListener("click", (e) => {
      const b = e.target.closest("[data-run]");
      if (b) { runLine(b.dataset.run); }
    });
    filesEl.addEventListener("change", (e) => {
      if (e.target.dataset && e.target.dataset.r === "hidden") { ui.hidden = e.target.checked; saveUi(); renderFiles(); }
    });

    /* ---------- public actions ---------- */
    function typeLine(line) {
      if (search) endSearch(false);
      setInput(String(line == null ? "" : line).replace(/\r?\n/g, " "));
      input.focus({ preventScroll: true });
      renderExplain();
    }
    function runLine(line) {
      if (search) endSearch(false);
      input.value = "";
      const r = feed(String(line == null ? "" : line), true);
      scrollDown();
      return r;
    }
    function reset() {
      sh = makeShell();
      seedHistory();
      pending = [];
      clearScreen();
      if (opts.intro) note(introText(opts.intro), "gt-intro");
      note("[" + tt("a fresh sandbox: every file is back the way it started") + "]", "gt-dim");
      paintPrompt();
      renderInspector(null);
      if (ui.files) renderFiles();
      input.focus({ preventScroll: true });
    }

    /* ---------- start ---------- */
    if (opts.intro) note(introText(opts.intro), "gt-intro");
    paintPrompt();
    renderExplain();
    renderInspector(null);
    syncFiles();

    const handle = {
      el: root,
      get shell() { return sh; },
      run: runLine,
      type: typeLine,
      focus() { input.focus({ preventScroll: true }); },
      clear: clearScreen,
      reset,
      get last() { return lastResult; },
      destroy() {
        if (destroyed) return;
        destroyed = true;
        clearTimeout(explainTimer);
        clearTimeout(resetArm);
        input.removeEventListener("keydown", onKey);
        input.removeEventListener("input", onInput);
        input.removeEventListener("paste", onPaste);
        host.innerHTML = "";
      },
    };
    return handle;
  };

  // for other files that render terminal-like output
  G.term = { renderAnsi, colorLs, stripAnsi, needsMore };
})();
