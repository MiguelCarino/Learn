/* =====================================================================
   Carino Learn — the GNU Atlas: every GNU package, explorable.
   window.GNUATLAS.mount(host, { onTry(cmdline) }) renders, into host:
     · instant search with highlighting, category / status / "try it" filters
     · a grid of package tiles (roving-tabindex keyboard navigation)
     · a constellation: an SVG map of categories as clusters, packages as dots
     · a quiz: read a summary, pick the package (score in localStorage)
     · a detail drawer for one package
   Data: window.GNU_ATLAS (js/gnu/atlas-1..8.js). The in-browser terminal,
   if present, is window.GNUSH; its `commands` decide what "you can try".
   Pure DOM/SVG, no libraries. Styles: css/gnu-atlas.css (ga-*).
   ===================================================================== */

(function () {
  "use strict";

  const CATS = [
    ["core", "Base system & shell"], ["text", "Text & files"], ["dev", "Compilers & dev tools"],
    ["build", "Build & packaging"], ["lang", "Languages"], ["lib", "Libraries"],
    ["sec", "Security & crypto"], ["net", "Networking"], ["disk", "Archives & disks"],
    ["doc", "Docs & printing"], ["sci", "Science & math"], ["office", "Office & business"],
    ["media", "Graphics & sound"], ["edu", "Education"], ["games", "Games"],
    ["editor", "Editors"], ["web", "Web"], ["admin", "System admin"], ["health", "Health"],
    ["meta", "GNU project"],
  ];
  const CAT_LABEL = {};
  CATS.forEach(([k, v]) => { CAT_LABEL[k] = v; });
  const STATUSES = [["active", "Active"], ["inactive", "Inactive"], ["decommissioned", "Decommissioned"]];
  const STATUS_LABEL = { active: "Active", inactive: "Inactive", decommissioned: "Decommissioned" };
  const QUIZ_KEY = "gnu-atlas-quiz";
  // UI chrome goes through the site dictionary (i18n.js, keyed by the English
  // string); package names, summaries and commands stay English
  const tt = (s) => (typeof window.t === "function" ? window.t(s) : s);
  const fill = (s, vars) => s.replace(/\{(\w+)\}/g, (m, k) => (vars && k in vars ? String(vars[k]) : m));
  const tf = (s, vars) => fill(tt(s), vars);
  const catLabel = (k) => tt(CAT_LABEL[k] || "");
  const statusLabel = (k) => tt(STATUS_LABEL[k] || "");
  const SVGNS = "http://www.w3.org/2000/svg";

  /* ---------- small helpers ---------- */
  const esc = (s) => String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const str = (v) => (typeof v === "string" ? v : v == null ? "" : String(v));
  const arr = (v) => (Array.isArray(v) ? v.filter((x) => x != null && x !== "").map(String) : []);
  const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const reducedMotion = () => {
    try { return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); }
    catch (e) { return false; }
  };
  const catVar = (cat) => (CAT_LABEL[cat] ? `var(--cat-${cat}, var(--text-muted))` : "var(--text-muted)");
  const shortName = (name) => name.replace(/^GNU\s+/i, "");
  let uid = 0;

  /** first word of a command line: the program the line runs */
  function firstWord(line) {
    const m = str(line).trim().match(/^[^\s|;&<>()]+/);
    return m ? m[0] : "";
  }

  /** does the in-browser terminal (window.GNUSH) have this command? */
  function shellHas(name) {
    if (!name) return false;
    const G = window.GNUSH;
    if (!G) return false;
    const c = G.commands;
    try {
      if (c instanceof Set || c instanceof Map) return c.has(name);
      if (Array.isArray(c)) return c.indexOf(name) >= 0;
      if (typeof c === "function") return !!c(name);
      if (c && typeof c === "object") return Object.prototype.hasOwnProperty.call(c, name);
      if (typeof G.has === "function") return !!G.has(name);
    } catch (e) { /* a broken shell never breaks the atlas */ }
    return false;
  }

  /** normalise one raw data entry; never trust the shape */
  function normalise(e, i) {
    const name = str(e.name) || str(e.id);
    const cat = CAT_LABEL[e.cat] ? e.cat : "meta";
    const status = STATUS_LABEL[e.status] ? e.status : "active";
    const o = {
      id: str(e.id), name, cat, status,
      tags: arr(e.tags), cmds: arr(e.cmds), lang: arr(e.lang), related: arr(e.related),
      summary: str(e.summary), about: str(e.about),
      try: str(e.try).trim() || null,
      example: str(e.example).replace(/\s+$/, "") || null,
      since: typeof e.since === "number" && isFinite(e.since) ? e.since : null,
      fedora: str(e.fedora).trim() || null,
      brew: str(e.brew).trim() || null,
      stage: typeof e.stage === "number" && isFinite(e.stage) ? e.stage : null,
      url: /^https?:\/\//i.test(str(e.url)) ? str(e.url) : `https://www.gnu.org/software/${encodeURIComponent(str(e.id))}/`,
      _i: i,
    };
    o._short = shortName(name);
    o._sort = o._short.toLowerCase();
    o._l = {
      id: o.id.toLowerCase(), name: name.toLowerCase(), short: o._sort,
      summary: o.summary.toLowerCase(), tags: o.tags.map((t) => t.toLowerCase()),
      cmds: o.cmds.map((t) => t.toLowerCase()),
    };
    return o;
  }

  function tokens(q) {
    return str(q).toLowerCase().trim().split(/\s+/).filter(Boolean).slice(0, 8);
  }

  /** relevance of one entry for the query tokens: -1 = no match (all tokens must match) */
  function score(e, toks) {
    if (!toks.length) return 0;
    const L = e._l;
    let total = 0;
    for (const t of toks) {
      let best = -1;
      if (L.id === t || L.short === t || L.name === t) best = 100;
      else if (L.cmds.indexOf(t) >= 0) best = 85;
      else if (L.id.startsWith(t) || L.short.startsWith(t)) best = 70;
      else if (L.name.indexOf(t) >= 0 || L.id.indexOf(t) >= 0) best = 50;
      else if (L.cmds.some((c) => c.indexOf(t) >= 0)) best = 40;
      else if (L.tags.some((c) => c.indexOf(t) >= 0)) best = 25;
      else if (L.summary.indexOf(t) >= 0) best = 10;
      if (best < 0) return -1;
      total += best;
    }
    return total;
  }

  /** escape text and wrap every token occurrence in <mark> */
  function highlight(text, toks) {
    text = str(text);
    if (!toks || !toks.length || !text) return esc(text);
    const low = text.toLowerCase();
    const ranges = [];
    toks.forEach((t) => {
      let from = 0, k;
      while (t && (k = low.indexOf(t, from)) >= 0) { ranges.push([k, k + t.length]); from = k + t.length; }
    });
    if (!ranges.length) return esc(text);
    ranges.sort((a, b) => a[0] - b[0]);
    const merged = [];
    ranges.forEach((r) => {
      const last = merged[merged.length - 1];
      if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]); else merged.push(r.slice());
    });
    let out = "", at = 0;
    merged.forEach(([a, b]) => { out += esc(text.slice(at, a)) + '<mark class="ga-hl">' + esc(text.slice(a, b)) + "</mark>"; at = b; });
    return out + esc(text.slice(at));
  }

  /** highlight, with `backticks` in the data shown as inline code */
  function highlightCode(text, toks) {
    return str(text).split("`").map((part, i) => (i % 2 ? `<code>${highlight(part, toks)}</code>` : highlight(part, toks))).join("");
  }

  const GENERIC = new Set(["and", "the", "for", "with", "tools", "utilities", "utils", "library", "project", "system",
    "package", "programs", "extensions", "archive", "collection", "free", "software"]);

  /** hide the package's own name and commands in a quiz summary */
  function maskSummary(e) {
    const words = new Set([e.id, e._short, ...e.cmds]);
    e._short.split(/[\s/()]+/).forEach((w) => {
      if (/^[A-Za-z0-9][A-Za-z0-9-]{2,}$/.test(w) && !/^gnu$/i.test(w) && !GENERIC.has(w.toLowerCase())) words.add(w);
    });
    let s = e.summary.replace(/`/g, "");
    [...words].filter((w) => w && w.length >= 2).sort((a, b) => b.length - a.length).forEach((w) => {
      s = s.replace(new RegExp("(^|[^A-Za-z0-9])" + reEsc(w) + "(?=[^A-Za-z0-9]|$)", "gi"), "$1▢▢▢");
    });
    return s;
  }

  /** pack the category clusters: circles pushed apart, pulled to the middle */
  function layoutClusters(groups, narrow) {
    const STEP = 9;                       // distance scale between dots in a cluster
    const gx = narrow ? 0.03 : 0.008, gy = narrow ? 0.008 : 0.03;
    const C = groups.map((g, i) => {
      const r = STEP * Math.sqrt(g.items.length) + 6;
      const labelW = (g.label.length + 4) * 3.4;          // half of the label's width, roughly
      return { g, r, cr: Math.max(r + 10, labelW), x: 0, y: 0, i };
    });
    const order = C.slice().sort((a, b) => b.r - a.r);
    order.forEach((c, k) => { const a = k * 2.39996, d = 60 * Math.sqrt(k); c.x = Math.cos(a) * d; c.y = Math.sin(a) * d; });
    for (let it = 0; it < 360; it++) {
      for (let a = 0; a < C.length; a++) {
        for (let b = a + 1; b < C.length; b++) {
          const A = C[a], B = C[b];
          let dx = B.x - A.x, dy = B.y - A.y;
          let d = Math.sqrt(dx * dx + dy * dy) || 0.01;
          const min = A.cr + B.cr + 18;
          if (d < min) {
            if (d < 0.02) { dx = 1; dy = 0; d = 1; }
            const push = (min - d) / 2, ux = dx / d, uy = dy / d;
            A.x -= ux * push; A.y -= uy * push; B.x += ux * push; B.y += uy * push;
          }
        }
      }
      C.forEach((c) => { c.x -= c.x * gx; c.y -= c.y * gy; });
    }
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    const dots = [];
    C.forEach((c) => {
      minX = Math.min(minX, c.x - c.cr); maxX = Math.max(maxX, c.x + c.cr);
      minY = Math.min(minY, c.y - c.r - 22); maxY = Math.max(maxY, c.y + c.r + 6);
      c.g.items.forEach((e, k) => {
        const rr = STEP * Math.sqrt(k + 0.5), ang = k * 2.39996;
        dots.push({ e, x: c.x + Math.cos(ang) * rr, y: c.y + Math.sin(ang) * rr });
      });
    });
    const pad = 16;
    return {
      clusters: C, dots,
      box: { x: minX - pad, y: minY - pad, w: maxX - minX + pad * 2, h: maxY - minY + pad * 2 },
    };
  }

  /* ---------- quiz score (localStorage, guarded) ---------- */
  function loadScore() {
    const z = { right: 0, total: 0, streak: 0, best: 0 };
    try {
      const v = JSON.parse(window.localStorage.getItem(QUIZ_KEY) || "null");
      if (v && typeof v === "object") Object.keys(z).forEach((k) => { if (Number.isFinite(v[k]) && v[k] >= 0) z[k] = Math.floor(v[k]); });
    } catch (e) { /* private window or blocked storage: start at zero */ }
    if (z.right > z.total) z.right = z.total;
    return z;
  }
  function saveScore(s) {
    try { window.localStorage.setItem(QUIZ_KEY, JSON.stringify(s)); } catch (e) { /* not saved; fine */ }
  }

  async function copyText(text, btn) {
    let ok = false;
    try { if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); ok = true; } }
    catch (e) { ok = false; }
    if (btn) {
      const was = btn.dataset.label || btn.textContent;
      btn.dataset.label = was;
      btn.textContent = tt(ok ? "copied" : "select & copy");
      setTimeout(() => { btn.textContent = was; }, 1400);
    }
    return ok;
  }

  /* =================================================================
     mount
     ================================================================= */
  function mount(host, opts) {
    opts = opts || {};
    const me = "ga" + (++uid);
    const seen = new Set();
    const E = [];
    (window.GNU_ATLAS || []).forEach((raw) => {
      if (!raw || typeof raw !== "object" || !raw.id || seen.has(raw.id)) return;
      seen.add(raw.id);
      E.push(normalise(raw, E.length));
    });
    E.sort((a, b) => (a._sort < b._sort ? -1 : a._sort > b._sort ? 1 : 0));
    const byId = new Map(E.map((e) => [e.id, e]));

    const canTry = (e) => !!(e.try && typeof opts.onTry === "function" && shellHas(firstWord(e.try)));
    let tryable = new Set();
    const refreshTryable = () => { tryable = new Set(E.filter(canTry).map((e) => e.id)); };
    refreshTryable();

    const state = { q: "", toks: [], cat: null, status: null, tryOnly: false, view: "grid", focusId: null, mapFocus: null };
    let shown = E.slice();       // filtered + sorted list currently on screen

    // atlas entries number the stages 0-27 as one path: 0-11 are GNU text tools,
    // 12-27 are stages 0-15 of GNU system
    const stageWhere = (n) => (n >= 12 ? { id: "gnu-system", n: n - 12 } : { id: "gnu", n });
    const stageTitle = (n) => {
      const w = stageWhere(n);
      const c = window.COURSES && window.COURSES[w.id];
      const s = c && Array.isArray(c.stages) ? c.stages.find((x) => x && x.n === w.n) : null;
      return s ? str(s.title) : "";
    };
    const courseTitle = (n) => { const c = window.COURSES && window.COURSES[stageWhere(n).id]; return c ? str(c.title) : "GNU"; };

    host.innerHTML = `
      <div class="ga" id="${me}">
        <div class="ga-head">
          <p class="ga-count">${fill(esc(tt("{total} GNU packages · {try} you can try here")), { total: `<b data-r="total">${E.length}</b>`, try: `<b data-r="tryn">${tryable.size}</b>` })}</p>
          <div class="ga-views" role="group" aria-label="${esc(tt("View"))}">
            <button type="button" class="ga-btn ga-view" data-view="grid" aria-pressed="true">${esc(tt("Grid"))}</button>
            <button type="button" class="ga-btn ga-view" data-view="map" aria-pressed="false">${esc(tt("Constellation"))}</button>
            <button type="button" class="ga-btn ga-view" data-view="quiz" aria-pressed="false">${esc(tt("Quiz me"))}</button>
            <button type="button" class="ga-btn" data-act="random">${esc(tt("Random package"))}</button>
          </div>
        </div>
        <div class="ga-tools">
          <label class="ga-search">
            <span class="ga-sr">${esc(tt("Search packages"))}</span>
            <input type="search" data-r="q" autocomplete="off" spellcheck="false"
              placeholder="${esc(tf("Search {n} packages: name, command, keyword", { n: E.length }))}">
          </label>
          <div class="ga-seg" role="group" aria-label="${esc(tt("Status"))}" data-r="status"></div>
          <label class="ga-switch">
            <input type="checkbox" data-r="tryonly">
            <span class="ga-switch-ui" aria-hidden="true"></span>
            <span>${esc(tt("Has a command I can try"))}</span>
          </label>
        </div>
        <div class="ga-cats" role="group" aria-label="${esc(tt("Category"))}" data-r="cats"></div>
        <div class="ga-bar">
          <p class="ga-status" data-r="say" aria-live="polite"></p>
          <button type="button" class="ga-link" data-act="clear" hidden>${esc(tt("Clear filters"))}</button>
        </div>
        <div class="ga-pane" data-pane="grid">
          <ul class="ga-grid" data-r="grid" aria-label="${esc(tt("GNU packages. Arrow keys move between tiles, Enter opens one."))}"></ul>
          <div class="ga-empty" data-r="empty" hidden>
            <p>${esc(tt("No package matches these filters."))}</p>
            <button type="button" class="ga-btn" data-act="clear">${esc(tt("Clear filters"))}</button>
          </div>
        </div>
        <div class="ga-pane" data-pane="map" hidden>
          <p class="ga-hint">${esc(tt("Each dot is a package, grouped by category; faint lines join related packages. Packages outside your filters fade out. Hover or focus a dot to see its name; arrow keys move, Enter opens."))}</p>
          <div class="ga-map" data-r="map"></div>
        </div>
        <div class="ga-pane" data-pane="quiz" hidden>
          <div class="ga-quiz" data-r="quiz"></div>
        </div>
      </div>`;

    const $ = (s) => host.querySelector(s);
    const root = $(".ga");
    const qIn = $('[data-r="q"]');
    const gridEl = $('[data-r="grid"]');
    const sayEl = $('[data-r="say"]');

    /* ---------- the drawer lives on <body> so no ancestor can clip it ---------- */
    // one atlas per page: a fresh mount replaces the drawer an earlier one left behind
    document.querySelectorAll("body > .ga-drawer, body > .ga-scrim").forEach((n) => n.remove());
    const scrim = document.createElement("div");
    scrim.className = "ga-scrim";
    scrim.hidden = true;
    const drawer = document.createElement("aside");
    drawer.className = "ga-drawer";
    drawer.setAttribute("role", "dialog");
    drawer.setAttribute("aria-modal", "true");
    drawer.setAttribute("aria-labelledby", me + "-dt");
    drawer.tabIndex = -1;
    drawer.hidden = true;
    drawer.innerHTML = `
      <div class="ga-d-top">
        <button type="button" class="ga-btn ga-d-back" data-act="back" hidden>← ${esc(tt("Back"))}</button>
        <span class="ga-d-gap"></span>
        <button type="button" class="ga-btn ga-d-x" data-act="close" aria-label="${esc(tt("Close details"))}">✕</button>
      </div>
      <div class="ga-d-body" data-r="dbody"></div>`;
    document.body.appendChild(scrim);
    document.body.appendChild(drawer);
    const dBody = drawer.querySelector('[data-r="dbody"]');
    const dBack = drawer.querySelector('[data-act="back"]');
    let history = [], openId = null, opener = null;

    /* ---------- filters ---------- */
    function passes(e, skip) {
      if (skip !== "cat" && state.cat && e.cat !== state.cat) return false;
      if (skip !== "status" && state.status && e.status !== state.status) return false;
      if (skip !== "try" && state.tryOnly && !tryable.has(e.id)) return false;
      return true;
    }
    function compute() {
      const toks = state.toks;
      const scored = [];
      E.forEach((e) => {
        const s = score(e, toks);
        e._score = s;
      });
      E.forEach((e) => { if (e._score >= 0 && passes(e)) scored.push(e); });
      if (toks.length) scored.sort((a, b) => b._score - a._score || (a._sort < b._sort ? -1 : 1));
      shown = scored;
    }
    const anyFilter = () => !!(state.q.trim() || state.cat || state.status || state.tryOnly);

    function paintFacets() {
      const catCount = {}; let catAll = 0;
      const stCount = { active: 0, inactive: 0, decommissioned: 0 }; let stAll = 0;
      E.forEach((e) => {
        if (e._score < 0) return;
        if (passes(e, "cat")) { catCount[e.cat] = (catCount[e.cat] || 0) + 1; catAll++; }
        if (passes(e, "status")) { stCount[e.status]++; stAll++; }
      });
      const present = CATS.filter(([k]) => E.some((e) => e.cat === k));
      $('[data-r="cats"]').innerHTML =
        `<button type="button" class="ga-chip" data-cat="" aria-pressed="${!state.cat}">${esc(tt("All"))} <span class="ga-n">${catAll}</span></button>` +
        present.map(([k]) => {
          const n = catCount[k] || 0;
          return `<button type="button" class="ga-chip${n ? "" : " is-zero"}" data-cat="${k}" aria-pressed="${state.cat === k}" style="--c:${catVar(k)}">` +
            `<span class="ga-dot" aria-hidden="true"></span>${esc(catLabel(k))} <span class="ga-n">${n}</span></button>`;
        }).join("");
      $('[data-r="status"]').innerHTML =
        `<button type="button" class="ga-seg-b" data-status="" aria-pressed="${!state.status}">${esc(tt("All"))} <span class="ga-n">${stAll}</span></button>` +
        STATUSES.map(([k]) =>
          `<button type="button" class="ga-seg-b" data-status="${k}" aria-pressed="${state.status === k}">${esc(statusLabel(k))} <span class="ga-n">${stCount[k]}</span></button>`).join("");
    }

    function tileHtml(e, toks, active) {
      const tries = tryable.has(e.id);
      const cmds = e.cmds.slice(0, 4);
      return `<li class="ga-cell"><button type="button" class="ga-tile" data-id="${esc(e.id)}" tabindex="${active ? 0 : -1}"
          style="--c:${catVar(e.cat)}" aria-labelledby="${me}-n-${esc(e.id)}" aria-describedby="${me}-s-${esc(e.id)}">
        <span class="ga-tile-top"><span class="ga-dot" aria-hidden="true"></span><span class="ga-tile-cat">${esc(catLabel(e.cat))}</span>
          ${e.status !== "active" ? `<span class="ga-flag ga-flag-${e.status}">${esc(statusLabel(e.status))}</span>` : ""}
          ${tries ? `<span class="ga-flag ga-flag-try" title="${esc(tt("You can run it in the terminal on this page"))}">▶ ${esc(tt("try"))}</span>` : ""}</span>
        <span class="ga-tile-name" id="${me}-n-${esc(e.id)}">${highlight(e.name, toks)}</span>
        <span class="ga-tile-sum" id="${me}-s-${esc(e.id)}">${highlightCode(e.summary, toks)}</span>
        ${cmds.length ? `<span class="ga-tile-cmds">${cmds.map((c) => `<code>${highlight(c, toks)}</code>`).join(" ")}${e.cmds.length > 4 ? ` <span>+${e.cmds.length - 4}</span>` : ""}</span>` : ""}
      </button></li>`;
    }

    function paintGrid() {
      if (!shown.some((e) => e.id === state.focusId)) state.focusId = shown.length ? shown[0].id : null;
      gridEl.innerHTML = shown.map((e) => tileHtml(e, state.toks, e.id === state.focusId)).join("");
      $('[data-r="empty"]').hidden = shown.length > 0;
    }

    function paintSay() {
      const n = shown.length;
      sayEl.textContent = anyFilter()
        ? tf(E.length === 1 ? "{n} of {total} package match" : "{n} of {total} packages match", { n, total: E.length })
        : tf("All {total} packages, A to Z", { total: E.length });
      host.querySelectorAll('[data-act="clear"]').forEach((b, i) => { if (i === 0) b.hidden = !anyFilter(); });
    }

    let raf = 0;
    function update() {
      raf = 0;
      compute();
      paintFacets();
      paintSay();
      if (state.view === "grid") paintGrid(); else gridDirty = true;
      if (map) paintMapFilter();
      if (state.view === "quiz") quizPoolNote();
    }
    let gridDirty = false;
    const schedule = () => {
      if (raf) return;
      raf = (window.requestAnimationFrame || ((f) => setTimeout(f, 16)))(update);
    };

    qIn.addEventListener("input", () => { state.q = qIn.value; state.toks = tokens(qIn.value); schedule(); });
    qIn.addEventListener("keydown", (ev) => {
      if (ev.key === "ArrowDown" && state.view === "grid" && shown.length) {
        ev.preventDefault();
        focusTile(state.focusId || shown[0].id);
      } else if (ev.key === "Escape" && qIn.value) {
        ev.preventDefault(); qIn.value = ""; state.q = ""; state.toks = []; update();
      }
    });
    $('[data-r="tryonly"]').addEventListener("change", (ev) => { refreshTryable(); state.tryOnly = ev.target.checked; update(); });

    root.addEventListener("click", (ev) => {
      const t = ev.target.closest("button, [data-id]");
      if (!t || !root.contains(t)) return;
      if (t.dataset.cat !== undefined) { state.cat = t.dataset.cat || null; update(); return; }
      if (t.dataset.status !== undefined) { state.status = t.dataset.status || null; update(); return; }
      if (t.dataset.view) { setView(t.dataset.view); return; }
      const act = t.dataset.act;
      if (act === "clear") {
        qIn.value = ""; Object.assign(state, { q: "", toks: [], cat: null, status: null, tryOnly: false });
        $('[data-r="tryonly"]').checked = false; update(); qIn.focus(); return;
      }
      if (act === "random") { randomPackage(t); return; }
      if (t.classList.contains("ga-tile")) { state.focusId = t.dataset.id; markRoving(); openDrawer(t.dataset.id, t); }
    });

    /* ---------- grid keyboard: roving tabindex over the tiles ---------- */
    function tiles() { return Array.prototype.slice.call(gridEl.querySelectorAll(".ga-tile")); }
    function markRoving() {
      tiles().forEach((b) => { b.tabIndex = b.dataset.id === state.focusId ? 0 : -1; });
    }
    function focusTile(id) {
      const b = gridEl.querySelector(`.ga-tile[data-id="${cssEsc(id)}"]`);
      if (!b) return;
      state.focusId = id; markRoving(); b.focus();
      if (typeof b.scrollIntoView === "function") b.scrollIntoView({ block: "nearest", behavior: reducedMotion() ? "auto" : "smooth" });
    }
    function columns(list) {
      if (list.length < 2) return 1;
      const top = list[0].offsetTop;
      let n = 0;
      for (const b of list) { if (b.offsetTop === top) n++; else break; }
      return Math.max(1, n);
    }
    gridEl.addEventListener("keydown", (ev) => {
      const t = ev.target.closest(".ga-tile"); if (!t) return;
      const list = tiles();
      const i = list.indexOf(t);
      const cols = columns(list);
      let j = null;
      switch (ev.key) {
        case "ArrowRight": j = i + 1; break;
        case "ArrowLeft": j = i - 1; break;
        case "ArrowDown": j = i + cols; break;
        case "ArrowUp": if (i - cols < 0) { ev.preventDefault(); qIn.focus(); return; } j = i - cols; break;
        case "Home": j = 0; break;
        case "End": j = list.length - 1; break;
        case "PageDown": j = i + cols * 4; break;
        case "PageUp": j = i - cols * 4; break;
        default: return;
      }
      ev.preventDefault();
      j = Math.max(0, Math.min(list.length - 1, j));
      focusTile(list[j].dataset.id);
    });

    function cssEsc(s) {
      return (window.CSS && CSS.escape) ? CSS.escape(s) : String(s).replace(/["\\]/g, "\\$&");
    }

    /* ---------- views ---------- */
    function setView(v) {
      state.view = v;
      root.querySelectorAll(".ga-view").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.view === v)));
      root.querySelectorAll(".ga-pane").forEach((p) => { p.hidden = p.dataset.pane !== v; });
      if (v === "grid" && gridDirty) { gridDirty = false; paintGrid(); }
      if (v === "map") buildMap();
      if (v === "quiz") { if (!quiz.cur) quizNext(); else quizPoolNote(); }
    }

    function randomPackage(btn) {
      const pool = (shown.length ? shown : E).filter((e) => e.id !== openId);
      if (!pool.length) return;
      const e = pool[Math.floor(Math.random() * pool.length)];
      openDrawer(e.id, btn);
    }

    /* =================================================================
       detail drawer
       ================================================================= */
    function cmdRow(prefix, line, extra) {
      return `<div class="ga-cmdline"><span class="ga-prompt" aria-hidden="true">${prefix}</span><code>${esc(line)}</code>` +
        `<button type="button" class="ga-copy" data-copy="${esc(line)}" aria-label="${esc(tt("Copy:"))} ${esc(line)}">${esc(tt("copy"))}</button>${extra || ""}</div>`;
    }

    function detailHtml(e) {
      const tries = canTry(e);
      const st = e.stage != null ? stageTitle(e.stage) : "";
      const rel = e.related.map((id) => byId.get(id)).filter((x) => x && x.id !== e.id);
      const facts = [];
      if (e.lang.length) facts.push([tt("Written in"), esc(e.lang.join(", "))]);
      if (e.since) facts.push([tt("First release"), esc(e.since)]);
      facts.push([tt("Status"), `<span class="ga-flag ga-flag-${e.status}">${esc(statusLabel(e.status))}</span>`]);
      if (e.tags.length) facts.push([tt("Keywords"), e.tags.map((t) => `<span class="ga-tag">${esc(t)}</span>`).join(" ")]);
      let tryBlock = "";
      if (e.try) {
        tryBlock = `<section class="ga-d-sec"><h4 class="ga-h">${esc(tt("Try it"))}</h4>` +
          (tries
            ? `<div class="ga-cmdline"><span class="ga-prompt" aria-hidden="true">$</span><code>${esc(e.try)}</code></div>
               <button type="button" class="ga-btn ga-primary" data-act="try">▶ ${esc(tt("Run it in the terminal on this page"))}</button>`
            : cmdRow("$", e.try) + `<p class="ga-note">${fill(esc(tt("The terminal on this page does not have {cmd}. Copy the line and run it on a GNU/Linux system with the package installed.")), { cmd: `<code>${esc(firstWord(e.try))}</code>` })}</p>`) +
          `</section>`;
      }
      const inst = [];
      if (e.fedora) inst.push(cmdRow("Fedora", "sudo dnf install " + e.fedora));
      if (e.brew) inst.push(cmdRow("macOS", "brew install " + e.brew));
      return `
        <div class="ga-d-kicker" style="--c:${catVar(e.cat)}"><span class="ga-dot" aria-hidden="true"></span>
          <button type="button" class="ga-link" data-act="filtercat" data-c="${esc(e.cat)}">${esc(catLabel(e.cat))}</button>
          <span class="ga-d-id"><code>${esc(e.id)}</code></span></div>
        <h3 class="ga-d-title" id="${me}-dt">${esc(e.name)}</h3>
        ${e.summary ? `<p class="ga-d-sum">${inlineCode(e.summary)}</p>` : ""}
        ${e.about ? `<p class="ga-d-about">${inlineCode(e.about)}</p>` : ""}
        ${e.cmds.length ? `<section class="ga-d-sec"><h4 class="ga-h">${esc(tt("Commands it installs"))}</h4><div class="ga-chips">${
          e.cmds.map((c) => `<code class="ga-cmd${shellHas(c) ? " is-live" : ""}"${shellHas(c) ? ` title="${esc(tt("In the terminal on this page"))}"` : ""}>${esc(c)}</code>`).join("")}</div></section>` : ""}
        ${tryBlock}
        ${e.example ? `<section class="ga-d-sec"><h4 class="ga-h">${esc(tt("Example"))}</h4><pre class="ga-code"><code>${esc(e.example)}</code></pre></section>` : ""}
        ${e.stage != null ? `<section class="ga-d-sec"><a class="ga-stage" href="#${stageWhere(e.stage).id}/stage-${esc(stageWhere(e.stage).n)}" data-act="stage">
            <span class="ga-stage-n">${esc(stageWhere(e.stage).n)}</span><span>${esc(tf("Taught in {course}, stage {n}", { course: courseTitle(e.stage), n: stageWhere(e.stage).n }))}${st ? `: <b>${esc(st)}</b>` : ""}</span></a></section>` : ""}
        <section class="ga-d-sec"><h4 class="ga-h">${esc(tt("Install"))}</h4>${inst.length ? inst.join("")
          : `<p class="ga-note">${esc(tt("No Fedora or Homebrew package is listed for it here; the project page has the source."))}</p>`}</section>
        ${rel.length ? `<section class="ga-d-sec"><h4 class="ga-h">${esc(tt("Related packages"))}</h4><div class="ga-chips">${
          rel.map((r) => `<button type="button" class="ga-chip" data-rel="${esc(r.id)}" style="--c:${catVar(r.cat)}"><span class="ga-dot" aria-hidden="true"></span>${esc(r.name)}</button>`).join("")}</div></section>` : ""}
        <dl class="ga-facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>
        <p class="ga-d-out"><a href="${esc(e.url)}" target="_blank" rel="noopener">${esc(tf("{name} on gnu.org", { name: e.name }))} <span aria-hidden="true">↗</span></a></p>`;
    }

    /** backticks in plain text become <code>; everything else is escaped */
    function inlineCode(s) {
      return str(s).split("`").map((part, i) => (i % 2 ? `<code>${esc(part)}</code>` : esc(part))).join("");
    }

    function showEntry(id) {
      const e = byId.get(id);
      if (!e) return;
      openId = id;
      dBody.innerHTML = detailHtml(e);
      dBody.scrollTop = 0;
      dBack.hidden = history.length === 0;
      if (map) mapMarkOpen();
    }

    function openDrawer(id, from) {
      if (!byId.has(id)) return;
      refreshTryable();
      if (drawer.hidden) { history = []; opener = from || document.activeElement; }
      else if (openId && openId !== id) history.push(openId);
      showEntry(id);
      scrim.hidden = false; drawer.hidden = false;
      // let the hidden → shown change paint before the slide-in class
      requestAnimationFrameSafe(() => { drawer.classList.add("is-open"); scrim.classList.add("is-open"); });
      drawer.focus();
      document.addEventListener("keydown", onDocKey, true);
    }

    function closeDrawer(returnFocus) {
      if (drawer.hidden) return;
      drawer.classList.remove("is-open"); scrim.classList.remove("is-open");
      drawer.hidden = true; scrim.hidden = true;
      openId = null; history = [];
      if (map) mapMarkOpen();
      document.removeEventListener("keydown", onDocKey, true);
      if (returnFocus !== false && opener && document.contains(opener) && typeof opener.focus === "function") opener.focus();
    }

    function onDocKey(ev) {
      if (drawer.hidden) return;
      if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); closeDrawer(); return; }
      if (ev.key === "Tab") {
        const f = Array.prototype.slice.call(drawer.querySelectorAll("button:not([hidden]), a[href]"))
          .filter((n) => !n.disabled && !n.closest("[hidden]"));
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (ev.shiftKey && (document.activeElement === first || document.activeElement === drawer)) { ev.preventDefault(); last.focus(); }
        else if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); first.focus(); }
        else if (!drawer.contains(document.activeElement)) { ev.preventDefault(); first.focus(); }
      }
    }

    scrim.addEventListener("click", () => closeDrawer());
    drawer.addEventListener("click", (ev) => {
      const t = ev.target.closest("button, a"); if (!t) return;
      if (t.dataset.copy != null) { copyText(t.dataset.copy, t); return; }
      if (t.dataset.rel) { showEntry_push(t.dataset.rel); return; }
      const act = t.dataset.act;
      if (act === "close") closeDrawer();
      else if (act === "back") { const prev = history.pop(); if (prev) showEntry(prev); drawer.focus(); }
      else if (act === "try") {
        const e = byId.get(openId);
        if (e && e.try && typeof opts.onTry === "function") { closeDrawer(false); opts.onTry(e.try); }
      } else if (act === "stage") closeDrawer(false);
      else if (act === "filtercat") {
        state.cat = t.dataset.c; closeDrawer(false);
        if (state.view === "quiz") setView("grid");
        update();
        const chip = root.querySelector(`.ga-chip[data-cat="${cssEsc(t.dataset.c)}"]`);
        if (chip) chip.focus();
      }
    });
    function showEntry_push(id) {
      if (!byId.has(id)) return;
      if (openId && openId !== id) history.push(openId);
      showEntry(id);
      drawer.focus();
    }
    const onHash = () => closeDrawer(false);
    window.addEventListener("hashchange", onHash);

    function requestAnimationFrameSafe(f) {
      if (window.requestAnimationFrame) window.requestAnimationFrame(f); else setTimeout(f, 0);
    }

    /* =================================================================
       constellation
       ================================================================= */
    let map = null;   // { svg, dots:[{e,x,y,el}], byId, narrow, hover }
    function buildMap() {
      const wrap = $('[data-r="map"]');
      const w = wrap.clientWidth || host.clientWidth || 900;
      const narrow = w < 620;
      if (map && map.narrow === narrow) { paintMapFilter(); return; }
      const groups = CATS.map(([k, label]) => ({ k, label, items: E.filter((e) => e.cat === k) })).filter((g) => g.items.length);
      if (!groups.length) { wrap.innerHTML = `<p class="ga-note">${esc(tt("No packages loaded."))}</p>`; return; }
      const L = layoutClusters(groups, narrow);
      const pos = new Map(L.dots.map((d) => [d.e.id, d]));
      const seenPair = new Set();
      let lines = "";
      L.dots.forEach((d) => d.e.related.forEach((rid) => {
        const o = pos.get(rid); if (!o || o === d) return;
        const key = d.e.id < rid ? d.e.id + "|" + rid : rid + "|" + d.e.id;
        if (seenPair.has(key)) return; seenPair.add(key);
        lines += `M${d.x.toFixed(1)} ${d.y.toFixed(1)}L${o.x.toFixed(1)} ${o.y.toFixed(1)}`;
      }));
      const b = L.box;
      const labels = L.clusters.map((c) => `
        <g class="ga-m-cl" style="--c:${catVar(c.g.k)}">
          <circle class="ga-m-halo" cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="${(c.r + 4).toFixed(1)}"></circle>
          <text class="ga-m-label" x="${c.x.toFixed(1)}" y="${(c.y - c.r - 9).toFixed(1)}" text-anchor="middle">${esc(tt(c.g.label))} <tspan class="ga-m-n">${c.g.items.length}</tspan></text>
        </g>`).join("");
      const dots = L.dots.map((d) => `<circle class="ga-m-dot" data-id="${esc(d.e.id)}" cx="${d.x.toFixed(1)}" cy="${d.y.toFixed(1)}" r="3.6"
          style="--c:${catVar(d.e.cat)}" tabindex="-1" role="button" aria-label="${esc(d.e.name)}, ${esc(catLabel(d.e.cat))}"></circle>`).join("");
      wrap.innerHTML = `
        <svg class="ga-svg${narrow ? " is-narrow" : ""}" viewBox="${b.x.toFixed(1)} ${b.y.toFixed(1)} ${b.w.toFixed(1)} ${b.h.toFixed(1)}"
          role="group" aria-label="${esc(tf("Constellation of {n} GNU packages in {groups} categories", { n: E.length, groups: groups.length }))}" preserveAspectRatio="xMidYMid meet">
          <g aria-hidden="true">${labels}</g>
          <path class="ga-m-links" d="${lines}" aria-hidden="true"></path>
          <path class="ga-m-hot" d="" aria-hidden="true"></path>
          <g class="ga-m-dots">${dots}</g>
          <g class="ga-m-tip" aria-hidden="true" visibility="hidden"><rect rx="4" ry="4"></rect><text text-anchor="middle"></text></g>
        </svg>`;
      const svg = wrap.querySelector("svg");
      if (narrow) {
        // a phone: keep the map at a readable scale and let the box scroll, starting at the middle
        svg.style.width = Math.round(b.w * 0.8) + "px";
        wrap.scrollLeft = Math.max(0, (wrap.scrollWidth - wrap.clientWidth) / 2);
      }
      const els = svg.querySelectorAll(".ga-m-dot");
      const mdots = L.dots.map((d, i) => ({ e: d.e, x: d.x, y: d.y, el: els[i] }));
      map = { svg, dots: mdots, byId: new Map(mdots.map((d) => [d.e.id, d])), narrow, box: b, hover: null };
      const first = mdots.find((d) => d.e.id === state.mapFocus) || mdots[0];
      first.el.setAttribute("tabindex", "0");
      state.mapFocus = first.e.id;
      wireMap();
      paintMapFilter();
      mapMarkOpen();
    }

    function paintMapFilter() {
      if (!map) return;
      const on = new Set(shown.map((e) => e.id));
      const filtering = anyFilter();
      map.svg.classList.toggle("is-filtering", filtering);
      map.dots.forEach((d) => d.el.classList.toggle("is-off", !on.has(d.e.id)));
    }
    function mapMarkOpen() {
      if (!map) return;
      map.dots.forEach((d) => d.el.classList.toggle("is-open", d.e.id === openId));
    }

    function mapHover(d) {
      if (!map) return;
      if (map.hover === d) return;
      if (map.hover) { map.hover.el.classList.remove("is-hot"); }
      map.svg.querySelectorAll(".is-near").forEach((n) => n.classList.remove("is-near"));
      map.hover = d;
      const hot = map.svg.querySelector(".ga-m-hot");
      const tip = map.svg.querySelector(".ga-m-tip");
      if (!d) { hot.setAttribute("d", ""); tip.setAttribute("visibility", "hidden"); return; }
      d.el.classList.add("is-hot");
      let path = "";
      const nb = new Set(d.e.related);
      map.dots.forEach((o) => { if (o.e.related.indexOf(d.e.id) >= 0) nb.add(o.e.id); });
      nb.forEach((id) => {
        const o = map.byId.get(id); if (!o || o === d) return;
        o.el.classList.add("is-near");
        path += `M${d.x.toFixed(1)} ${d.y.toFixed(1)}L${o.x.toFixed(1)} ${o.y.toFixed(1)}`;
      });
      hot.setAttribute("d", path);
      // the name, in a small label above the dot, kept inside the view box
      const text = tip.querySelector("text"), rect = tip.querySelector("rect");
      const label = d.e.name;
      text.textContent = label;
      const w = label.length * 6.4 + 14, h = 18, B = map.box;
      let cx = Math.max(B.x + w / 2 + 2, Math.min(B.x + B.w - w / 2 - 2, d.x));
      let ty = d.y - 10 - h;
      if (ty < B.y + 2) ty = d.y + 10;
      rect.setAttribute("x", (cx - w / 2).toFixed(1)); rect.setAttribute("y", ty.toFixed(1));
      rect.setAttribute("width", w.toFixed(1)); rect.setAttribute("height", h);
      text.setAttribute("x", cx.toFixed(1)); text.setAttribute("y", (ty + 12.5).toFixed(1));
      tip.setAttribute("visibility", "visible");
      // last in paint order, so it sits above every dot
      tip.parentNode.appendChild(tip);
    }

    function nearestDot(ev) {
      const svg = map.svg;
      if (typeof svg.getScreenCTM === "function" && typeof svg.createSVGPoint === "function") {
        const m = svg.getScreenCTM();
        if (m) {
          const p = svg.createSVGPoint(); p.x = ev.clientX; p.y = ev.clientY;
          const q = p.matrixTransform(m.inverse());
          const reach = 14 / Math.max(0.3, m.a);       // about 14 screen pixels
          let best = null, bd = reach * reach;
          map.dots.forEach((d) => {
            const dx = d.x - q.x, dy = d.y - q.y, dd = dx * dx + dy * dy;
            if (dd < bd && !(d.el.classList.contains("is-off") && anyFilter())) { bd = dd; best = d; }
          });
          if (best) return best;
        }
      }
      const t = ev.target && ev.target.closest ? ev.target.closest(".ga-m-dot") : null;
      return t ? map.byId.get(t.getAttribute("data-id")) : null;
    }

    function mapFocusDot(d) {
      map.dots.forEach((o) => o.el.setAttribute("tabindex", o === d ? "0" : "-1"));
      state.mapFocus = d.e.id;
      d.el.focus();
    }

    function wireMap() {
      const svg = map.svg;
      svg.addEventListener("pointermove", (ev) => { if (ev.pointerType !== "touch") mapHover(nearestDot(ev)); });
      svg.addEventListener("pointerleave", () => {
        const f = document.activeElement && document.activeElement.closest ? document.activeElement.closest(".ga-m-dot") : null;
        mapHover(f ? map.byId.get(f.getAttribute("data-id")) : null);
      });
      svg.addEventListener("click", (ev) => {
        const d = nearestDot(ev);
        if (!d) return;
        map.dots.forEach((o) => o.el.setAttribute("tabindex", o === d ? "0" : "-1"));
        state.mapFocus = d.e.id;
        mapHover(d);
        openDrawer(d.e.id, d.el);
      });
      svg.addEventListener("focusin", (ev) => {
        const t = ev.target.closest && ev.target.closest(".ga-m-dot");
        if (t) mapHover(map.byId.get(t.getAttribute("data-id")));
      });
      svg.addEventListener("focusout", () => { setTimeout(() => { if (!svg.contains(document.activeElement)) mapHover(null); }, 0); });
      svg.addEventListener("keydown", (ev) => {
        const t = ev.target.closest && ev.target.closest(".ga-m-dot"); if (!t) return;
        const d = map.byId.get(t.getAttribute("data-id")); if (!d) return;
        if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); openDrawer(d.e.id, d.el); return; }
        const dir = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[ev.key];
        if (!dir) return;
        ev.preventDefault();
        const live = map.dots.filter((o) => o !== d && !(anyFilter() && o.el.classList.contains("is-off")));
        let best = null, bs = Infinity;
        live.forEach((o) => {
          const dx = o.x - d.x, dy = o.y - d.y;
          const along = dx * dir[0] + dy * dir[1];
          if (along <= 0.5) return;
          const across = Math.abs(dx * dir[1] - dy * dir[0]);
          const s = along + across * 2.2;
          if (s < bs) { bs = s; best = o; }
        });
        if (best) mapFocusDot(best);
      });
    }

    let resizeT = 0;
    const onResize = () => {
      clearTimeout(resizeT);
      resizeT = setTimeout(() => { if (state.view === "map" && map) { const w = $('[data-r="map"]').clientWidth; if ((w < 620) !== map.narrow) buildMap(); } }, 200);
    };
    window.addEventListener("resize", onResize);

    /* =================================================================
       quiz
       ================================================================= */
    const quiz = { cur: null, opts: [], answered: false, recent: [], score: loadScore() };
    const quizEl = $('[data-r="quiz"]');
    function quizPool() {
      const base = shown.length >= 4 ? shown : E;
      return base.filter((e) => e.summary);
    }
    function quizPoolNote() {
      const n = quizEl.querySelector('[data-r="qpool"]');
      if (!n) return;
      const pool = quizPool();
      n.textContent = shown.length >= 4 && anyFilter()
        ? tf("Questions come from the {n} packages your filters show.", { n: pool.length })
        : tf("Questions come from all {n} packages. Narrow them with the filters above.", { n: pool.length });
    }
    function shuffle(a) {
      for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
      return a;
    }
    function quizNext() {
      const pool = quizPool();
      const all = E.filter((e) => e.summary);
      if (all.length < 4) { quizEl.innerHTML = `<p class="ga-note">${esc(tt("The quiz needs at least four packages."))}</p>`; return; }
      let cands = pool.filter((e) => quiz.recent.indexOf(e.id) < 0);
      if (!cands.length) cands = pool.length ? pool : all;
      const cur = cands[Math.floor(Math.random() * cands.length)];
      quiz.recent.push(cur.id); if (quiz.recent.length > Math.min(30, Math.floor(pool.length / 2))) quiz.recent.shift();
      // three distractors: same category first (harder, and it teaches the neighbours)
      const same = shuffle(all.filter((e) => e.cat === cur.cat && e.id !== cur.id && e.name !== cur.name));
      const other = shuffle(all.filter((e) => e.cat !== cur.cat && e.name !== cur.name));
      const picks = [];
      for (const e of same.concat(other)) {
        if (picks.length === 3) break;
        if (!picks.some((p) => p.name === e.name)) picks.push(e);
      }
      quiz.cur = cur; quiz.answered = false;
      quiz.opts = shuffle([cur].concat(picks));
      paintQuiz();
    }
    function scoreText() {
      const s = quiz.score;
      return fill(esc(tt("{right} right of {total} · streak {streak} · best streak {best}")),
        { right: `<b>${s.right}</b>`, total: `<b>${s.total}</b>`, streak: `<b>${s.streak}</b>`, best: `<b>${s.best}</b>` });
    }
    function paintQuiz() {
      const e = quiz.cur;
      quizEl.innerHTML = `
        <div class="ga-q-top"><p class="ga-q-score" data-r="qscore">${scoreText()}</p>
          <button type="button" class="ga-link" data-q="reset">${esc(tt("Reset score"))}</button></div>
        <p class="ga-q-ask" id="${me}-qa">${esc(tt("Which GNU package is this?"))}</p>
        <blockquote class="ga-q-sum">${esc(maskSummary(e))}</blockquote>
        <div class="ga-q-opts" role="group" aria-labelledby="${me}-qa">
          ${quiz.opts.map((o, i) => `<button type="button" class="ga-q-opt" data-q="pick" data-id="${esc(o.id)}" style="--c:${catVar(o.cat)}">
              <span class="ga-q-key" aria-hidden="true">${i + 1}</span><span class="ga-dot" aria-hidden="true"></span><span>${esc(o.name)}</span></button>`).join("")}
        </div>
        <div class="ga-q-fb" data-r="qfb" aria-live="polite"></div>
        <div class="ga-q-next">
          <button type="button" class="ga-btn ga-primary" data-q="next">${esc(tt(quiz.answered ? "Next question" : "Skip"))}</button>
          <span class="ga-q-pool" data-r="qpool"></span>
        </div>`;
      quizPoolNote();
    }
    function quizPick(id) {
      if (quiz.answered || !quiz.cur) return;
      quiz.answered = true;
      const ok = id === quiz.cur.id;
      const s = quiz.score;
      s.total++;
      if (ok) { s.right++; s.streak++; s.best = Math.max(s.best, s.streak); } else s.streak = 0;
      saveScore(s);
      quizEl.querySelectorAll(".ga-q-opt").forEach((b) => {
        b.disabled = true;
        if (b.dataset.id === quiz.cur.id) b.classList.add("is-right");
        else if (b.dataset.id === id) b.classList.add("is-wrong");
      });
      const e = quiz.cur;
      quizEl.querySelector('[data-r="qfb"]').innerHTML =
        `<p class="${ok ? "ga-ok" : "ga-bad"}">${esc(tt(ok ? "Right." : "Not this time."))} ${fill(esc(tt("It is {name}.")), { name: `<b>${esc(e.name)}</b>${e.cmds.length ? " (" + e.cmds.slice(0, 3).map((c) => `<code>${esc(c)}</code>`).join(", ") + ")" : ""}` })}</p>
         <button type="button" class="ga-link" data-q="open" data-id="${esc(e.id)}">${esc(tf("Open {name}", { name: e.name }))}</button>`;
      quizEl.querySelector('[data-r="qscore"]').innerHTML = scoreText();
      const next = quizEl.querySelector('[data-q="next"]');
      next.textContent = tt("Next question");
      next.focus();
    }
    quizEl.addEventListener("click", (ev) => {
      const t = ev.target.closest("[data-q]"); if (!t) return;
      const q = t.dataset.q;
      if (q === "pick") quizPick(t.dataset.id);
      else if (q === "next") { quizNext(); const f = quizEl.querySelector(".ga-q-opt"); if (f) f.focus(); }
      else if (q === "open") openDrawer(t.dataset.id, t);
      else if (q === "reset") {
        quiz.score = { right: 0, total: 0, streak: 0, best: 0 }; saveScore(quiz.score);
        quizEl.querySelector('[data-r="qscore"]').innerHTML = scoreText();
      }
    });
    quizEl.addEventListener("keydown", (ev) => {
      if (ev.altKey || ev.ctrlKey || ev.metaKey) return;
      const n = parseInt(ev.key, 10);
      if (n >= 1 && n <= quiz.opts.length && !quiz.answered) { ev.preventDefault(); quizPick(quiz.opts[n - 1].id); }
    });

    /* ---------- first paint ---------- */
    state.focusId = null;
    update();

    return {
      root,
      open: (id) => openDrawer(id, null),
      close: () => closeDrawer(false),
      setView,
      search(q) { qIn.value = q; state.q = q; state.toks = tokens(q); update(); },
      destroy() {
        closeDrawer(false);
        window.removeEventListener("hashchange", onHash);
        window.removeEventListener("resize", onResize);
        drawer.remove(); scrim.remove();
      },
    };
  }

  window.GNUATLAS = {
    mount,
    CATS: CATS.map((c) => c.slice()),
    // pure helpers, exposed for tests
    _t: { firstWord, shellHas, score, tokens, highlight, maskSummary, layoutClusters, normalise },
  };
})();
