/* Carino Learn — end-to-end test of the GNU course in the real page.
   Loads index.html in jsdom (every script and stylesheet it links, from disk),
   opens #gnu and #gnu-system and checks: no console errors; their stages and tracks, in order;
   the headline lab's three tabs; every mini-lab mounts; the Atlas holds and
   renders exactly the 385 packages listed below, with unique ids; every
   command on the Coverage tab is registered; every terminal quest
   (headline, practice labs, stages) is solved by its own solution, typed in
   order into a fresh terminal; #gnu/stage-27 and #gnu/lab deep links; and
   that #bash, #linux, #regex, #assembly and the overview still render.
   Run: node tests/gnu/page.test.js   (node 22 and jsdom; set JSDOM=/path/to/jsdom
   if require("jsdom") does not resolve). Exit status 1 when a check fails. */
"use strict";
const fs = require("fs");
const path = require("path");
const { JSDOM, VirtualConsole } = (() => { try { return require(process.env.JSDOM || "jsdom"); } catch (e) { return require("/s/nm/node_modules/jsdom"); } })();
const ROOT = path.resolve(__dirname, "../..");
const INDEX = path.join(ROOT, "index.html");
// the GNU packages the Atlas covers (gnu.org/software, 385 entries)
const PACKAGES = `
3dldf 8sync a2ps acct acm adns alive anastasis anubis apl archimedes aris artanis aspell auctex
autoconf autoconf-archive autogen automake avl ballandpaddle barcode bash bayonne bazaar bc bfd
binutils bison bool bpel2owfn c-graph c-intro-and-ref ccaudio ccd2cue ccide ccrtp ccscript cflow
cgicc chess cim classpath classpathx clisp combine commoncpp complexity config consensus coreutils
cpio cppi cssc cursynth dap datamash dc ddd ddrescue dejagnu denemo dia dico diction diffutils
direvent djgpp dominion dr-geo easejs ed edma electric emacs emacs-muse emms enscript epsilon fdisk
ferret findutils fisicalab foliot fontopia fontutils freedink freefont freeipmi freetalk fribidi
g-golf gama garpd gawk gcal gcc gcide gcl gcompris gdb gdbm gengen gengetopt gettext gforth
ggradebook ghostscript gift gimp glean global glpk gmediaserver gmp gnash gnat gnats gnatsweb
gnowsys gnu-c-manual gnu-crypto gnu-pw-mgr gnuae gnuastro gnubatch gnubg gnubiff gnubik gnuboot
gnucap gnucash gnucobol gnucomm gnudos gnufm gnugo gnuit gnujdoc gnujump gnukart gnulib gnumach
gnumed gnumeric gnump3d gnun gnunet gnupg gnupod gnuprologjava gnuradio gnurobots gnuschool gnushogi
gnusound gnuspeech gnuspool gnustandards gnustep gnutls gnutrition gnuzilla goptical gorm gpaint
gperf gprofng-gui gprolog grabcomics greg grep gretl groff grub gsasl gsegrafix gsl gslip gtick
gtypist guile guile-cv guile-dbi guile-gnome guile-ncurses guile-opengl guile-rpc guile-sdl guix
gurgle gv gvpe gwl gxmessage gzip halifax health hello help2man hp2xx html-info httptunnel hurd
hyperbole icecat idutils ignuit indent inetutils inklingreader intlfonts jacal jami java-getopt jel
jitter jtw jwhois kawa kopi leg less libc libcdio libdbh liberty-eiffel libextractor libffcall
libgcrypt libiconv libidn libidn2 libjit libmatheval libmicrohttpd libredwg librejs libsigsegv
libtasn1 libtool libunistring libxmi lightning lilypond lims linux-libre liquidwar6 lispintro lrzsz
lsh m4 macchanger mailman mailutils make marst maverik mc mcron mcsim mdk mediagoblin melting
mempool mes metaexchange metahtml metalogic-inference mifluz mig miscfiles mit-scheme moe motti mpc
mpfr mpria mtools nano nano-archimedes ncurses nettle network ocrad octave oleo oo-browser orgadoc
osip panorama parallel parted pascal patch paxutils pcb pem pexec pies pipo plotutils poke polyxmass
powerguru proxyknife pspp psychosynth pth pythonwebkit qexo quickthreads r radius rcs readline
recutils reftex remotecontrol rottlog rpge rush sather scm screen sed serveez sharutils shepherd
shishi shmm shtool sipwitch slib smalltalk social solfege spacechart spell sqltutor src-highlite ssw
stalkerfs stow stump superopt swbis sysutils taler talkfilters tar termcap termutils teseq
teximpatient texinfo texmacs time tramp trans-coord trueprint unifont units unrtf userv uucp
vc-changelog vc-dwim vcdimager vera vmgen wb wdiff websocket4j webstump wget which womb xaos xboard
xlogmaster xmlat xnee xorriso zile
`.trim().split(/\s+/);
let fails = 0;
const bad = (m) => { fails++; console.log("FAIL", m); };
const good = (m) => console.log("ok  ", m);

async function load(hash, opts) {
  const errors = [];
  const vc = new VirtualConsole();
  vc.on("error", (...a) => errors.push(a.map((x) => (x && x.stack) || String(x)).join(" ")));
  vc.on("jsdomError", (e) => errors.push("jsdomError: " + (e.stack || e.message) + (e.detail ? " " + e.detail : "")));
  const terms = [];
  const dom = await JSDOM.fromFile(INDEX, {
    url: "file://" + INDEX + hash, runScripts: "dangerously", resources: "usable", pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w) {
      w.matchMedia = (q) => ({ matches: false, media: q, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
      w.IntersectionObserver = class { constructor(cb) { this.cb = cb; } observe(el) { this.cb([{ isIntersecting: true, target: el, intersectionRatio: 1 }], this); } unobserve() {} disconnect() {} };
      w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
      w.Element.prototype.scrollIntoView = function () {};
      w.scrollTo = () => {};
      w.Element.prototype.scrollTo = function () {};
    },
  });
  await new Promise((r) => (dom.window.document.readyState === "complete" ? r() : dom.window.addEventListener("load", r)));
  await new Promise((r) => setTimeout(r, 400));
  // the GNU course loads most of its files only when opened (course.lazy in gnu.js)
  const cid = opts && opts.noWait ? null : (hash.match(/^#(gnu(?:-system)?)\b/) || [])[1];
  if (cid) {
    const C = () => dom.window.COURSES[cid];
    for (let i = 0; i < 300 && !(C().lazy && C().lazy.loaded); i++) await new Promise((r) => setTimeout(r, 100));
    if (!C().lazy.loaded) errors.push("the lazy files of " + cid + " did not load within 30 s");
    await new Promise((r) => setTimeout(r, 300));
  }
  // record every terminal: wrap mountTerminal, then re-render the course
  const G = dom.window.GNUSH;
  if (G && G.mountTerminal && hash.startsWith("#gnu")) {
    const fn = G.mountTerminal;
    G.mountTerminal = function (host, opts) { const h = fn.call(this, host, opts); terms.push({ host, opts: opts || {}, handle: h }); return h; };
    G.__realMount = fn;
    dom.window.location.hash = "#bash"; await new Promise((r) => setTimeout(r, 200));
    dom.window.location.hash = hash; await new Promise((r) => setTimeout(r, 300));
  }
  return { dom, w: dom.window, d: dom.window.document, errors, terms };
}

(async () => {
  /* ---------- both GNU courses ---------- */
  const SPEC = [
    { id: "gnu", stages: 12, tracks: 4, tabs: '["term","cov"]', atlas: false },
    { id: "gnu-system", stages: 16, tracks: 4, tabs: '["term","atlas","cov"]', atlas: true },
  ];
  for (const SP of SPEC) {
  console.log("  --- #" + SP.id);
  const { w, d, errors, terms } = await load("#" + SP.id);
  const G = w.GNUSH;
  errors.length ? bad("console errors on #" + SP.id + ":\n" + errors.join("\n")) : good("no console errors on #" + SP.id);

  // stages and tracks
  const course = w.COURSES[SP.id];
  const cards = [...d.querySelectorAll("#roadmap .stage")].map((c) => +c.dataset.n);
  JSON.stringify(cards) === JSON.stringify([...Array(SP.stages).keys()]) ? good(SP.stages + " stages in order") : bad("stage order " + cards);
  const tracks = [...d.querySelectorAll("#roadmap .track-head h2")].map((h) => h.textContent);
  tracks.length === SP.tracks ? good(SP.tracks + " tracks: " + tracks.join(" | ")) : bad("tracks " + tracks);
  const trackStages = course.tracks.flatMap((t) => t.stages);
  JSON.stringify(trackStages) === JSON.stringify([...Array(SP.stages).keys()]) ? good("tracks cover every stage in order") : bad("track stages " + trackStages);
  // every stage has the fields stageCard uses
  course.stages.forEach((s) => { ["n", "title", "tag", "time"].forEach((k) => { if (s[k] == null || s[k] === "") bad("stage " + s.n + " missing " + k); }); });
  d.querySelectorAll("#jumpNav .jump-item[data-n]").length === SP.stages ? good("jump nav lists " + SP.stages + " stages") : bad("jump nav count");

  // headline lab
  const tabs = [...d.querySelectorAll("#labMount .gt-hl-tab")].map((t) => t.dataset.tab);
  JSON.stringify(tabs) === SP.tabs ? good("headline has tabs " + SP.tabs) : bad("headline tabs " + tabs);

  // mini-labs
  const inl = [...d.querySelectorAll("#roadmap .lab-inline")];
  const empty = inl.filter((s) => !s.querySelector(".lab-mount").children.length || s.querySelector(".lab-fail, .lab-failed, .gt-broken"));
  const failedTxt = inl.filter((s) => /could not start|did not load|cannot start/i.test(s.querySelector(".lab-mount").textContent.slice(0, 400)));
  console.log("     mini-labs:", inl.length, "terminals mounted:", terms.length);
  empty.length ? bad("mini-labs empty/failed: " + empty.map((s) => s.querySelector("h3").textContent).join("; ")) : good("every mini-lab mounted (" + inl.length + ")");
  failedTxt.length && bad("mini-labs with failure text: " + failedTxt.map((s) => s.querySelector("h3").textContent).join("; "));
  // where each mini-lab sits
  const M = w.COURSE_MINILABS[SP.id];
  console.log("     mini-labs by stage:", M.map((L) => L.at).sort((a, b) => a - b).join(","));

  // atlas
  if (SP.atlas) {
  d.querySelector('#labMount .gt-hl-tab[data-tab="atlas"]').click();
  await new Promise((r) => setTimeout(r, 100));
  const ids = w.GNU_ATLAS.map((e) => e.id);
  const want = PACKAGES;
  const uniq = new Set(ids);
  uniq.size === ids.length ? good("atlas ids unique (" + ids.length + ")") : bad("duplicate atlas ids: " + ids.filter((x, i) => ids.indexOf(x) !== i));
  const missing = want.filter((x) => !uniq.has(x)), extra = ids.filter((x) => !want.includes(x));
  !missing.length && !extra.length && ids.length === 385 ? good("atlas ids match the 385-package list") : bad("atlas missing " + missing + " extra " + extra + " n=" + ids.length);
  const tiles = d.querySelectorAll('#labMount [data-panel="atlas"] [data-id]');
  const tileIds = new Set([...tiles].map((t) => t.dataset.id));
  console.log("     atlas panel elements with data-id:", tiles.length, "distinct:", tileIds.size);
  const countTxt = (d.querySelector('#labMount [data-panel="atlas"]').textContent.match(/\b385\b/) || [])[0];
  tileIds.size === 385 ? good("atlas renders 385 entries") : bad("atlas renders " + tileIds.size + " distinct entries; '385' in text: " + !!countTxt);
  // its "taught in" links point at the right course
  const st = w.GNU_ATLAS.filter((e) => e.stage != null);
  const badLinks = st.filter((e) => { const id = e.stage >= 12 ? "gnu-system" : "gnu", n = e.stage >= 12 ? e.stage - 12 : e.stage; return !w.COURSES[id].stages.some((x) => x.n === n); });
  badLinks.length ? bad("atlas stage links to missing stages: " + badLinks.map((e) => e.id)) : good("atlas stage links all resolve (" + st.length + ")");
  }

  // coverage list
  d.querySelector('#labMount .gt-hl-tab[data-tab="cov"]').click();
  const ALSO = { gs: ["ghostscript"], gawk: ["awk"], gpg: ["gpg2"], gpg2: ["gpg"] };
  const covMissing = G.courseCommands.flatMap((g) => g.cmds).filter((c) => !G.commands[c] && !(ALSO[c] || []).some((x) => G.commands[x]));
  const covStrict = G.courseCommands.flatMap((g) => g.cmds).filter((c) => !G.commands[c]);
  covMissing.length ? bad("coverage commands not registered: " + covMissing) : good("every Coverage command registered (" + G.courseCommands.flatMap((g) => g.cmds).length + ")");
  covStrict.length && console.log("     (registered only under an alias: " + covStrict + ")");
  d.querySelectorAll(".gt-cov-cmd.is-missing").length ? bad("coverage shows is-missing") : good("coverage panel shows no missing commands");

  // quests: run every terminal's solutions in its own UI, in order
  let qTotal = 0, qFail = 0;
  const seen = new Set();
  for (const t of terms) {
    const qs = (t.opts.quests || []).filter((q) => q && q.id);
    if (!qs.length) continue;
    const label = t.opts.storageKey || (t.host.closest("section") && t.host.closest("section").querySelector("h2,h3").textContent);
    if (seen.has(label)) console.log("     duplicate storageKey " + label);
    seen.add(label);
    t.handle.reset && t.handle.reset();
    for (const q of qs) {
      qTotal++;
      if (!q.solution) { qFail++; bad(label + " quest " + q.id + " has no solution"); continue; }
      // the check as the terminal would run it, on the shell the UI uses
      const sh = t.handle.shell;
      const r = sh.run(q.solution);
      let ok = false, ex = null;
      try { ok = !!q.check({ line: q.solution, status: r.status, stdout: r.stdout || "", stderr: r.stderr || "", trace: r.trace || [] }, sh); } catch (e) { ex = e; }
      if (!ok) { qFail++; bad(label + " quest " + q.id + ": `" + q.solution + "` -> status " + r.status + (ex ? " threw " + ex.message : "") + "\n        stdout: " + JSON.stringify((r.stdout || "").slice(0, 200)) + "\n        stderr: " + JSON.stringify((r.stderr || "").slice(0, 300))); }
    }
    // and through the real UI: fresh terminal, type every solution, count ticks
    t.handle.reset && t.handle.reset();
    try { w.localStorage.clear(); } catch (e) {}
  }
  console.log("     quests checked:", qTotal, "failed:", qFail);
  qFail || good("every quest solution passes its check (in order, in a fresh sandbox per terminal)");

  // UI pass: remount each quest terminal in a fresh host with no storage, run solutions via handle.run
  let uiFail = 0;
  for (const t of terms) {
    const qs = (t.opts.quests || []).filter((q) => q && q.id);
    if (!qs.length) continue;
    const host = d.createElement("div"); d.body.appendChild(host);
    const o = Object.assign({}, t.opts, { storageKey: "integ-" + (t.opts.storageKey || Math.random()) });
    const h = G.__realMount(host, o);
    qs.forEach((q) => h.run(q.solution));
    const bar = host.querySelector('.gt-q-bar[role="progressbar"]');
    const n = bar ? +bar.getAttribute("aria-valuenow") : -1;
    if (n !== qs.length) { uiFail++; bad("UI: " + (t.opts.storageKey) + " ticked " + n + "/" + qs.length); }
    h.destroy(); host.remove();
  }
  uiFail || good("UI: every quest terminal ticks all quests when its solutions are typed");

  // isolated: each quest alone in a brand-new sandbox (informational)
  const iso = [];
  for (const t of terms) for (const q of (t.opts.quests || [])) {
    if (!q || !q.solution) continue;
    const o = { interactive: true, files: t.opts.files };
    if (t.opts.cwd) o.cwd = t.opts.cwd;
    let sh; try { sh = G.createShell(o); } catch (e) { sh = G.createShell({ interactive: true, cwd: t.opts.cwd }); }
    const r = sh.run(q.solution); let ok = false;
    try { ok = !!q.check({ line: q.solution, status: r.status, stdout: r.stdout || "", stderr: r.stderr || "", trace: r.trace || [] }, sh); } catch (e) {}
    if (!ok) iso.push((t.opts.storageKey || "?") + ":" + q.id);
  }
  console.log("     quests that need earlier quests first (not alone in a fresh sandbox): " + (iso.length ? iso.join(", ") : "none"));
  }

  /* ---------- deep link ---------- */
  const b = await load("#gnu/stage-27", { noWait: true });
  for (let i = 0; i < 300 && !(b.w.COURSES["gnu-system"].lazy.loaded && b.d.getElementById("stage-15")); i++) await new Promise((r) => setTimeout(r, 100));
  b.w.location.hash === "#gnu-system/stage-15" && b.d.getElementById("stage-15") ? good("old #gnu/stage-27 opens #gnu-system/stage-15") : bad("old deep link: " + b.w.location.hash);
  b.errors.length ? bad("errors on the old #gnu/stage-27: " + b.errors.join("\n")) : good("no errors on the old #gnu/stage-27");
  const b3 = await load("#gnu/stage-5");
  b3.w.location.hash === "#gnu/stage-5" && b3.d.getElementById("stage-5") ? good("#gnu/stage-5 stays in GNU text tools") : bad("#gnu/stage-5: " + b3.w.location.hash);
  const b2 = await load("#gnu/lab");
  b2.d.getElementById("lab") ? good("#gnu/lab renders") : bad("#gnu/lab");

  for (const id of ["bash", "linux", "regex", "assembly"]) {
    const x = await load("#" + id);
    const n = x.d.querySelectorAll("#roadmap .stage").length;
    const want = x.w.COURSES[id].stages.length;
    const failedLabs = [...x.d.querySelectorAll(".lab-mount")].filter((m) => !m.children.length).length;
    (!x.errors.length && n === want && n > 0 && !failedLabs) ? good("#" + id + ": " + n + " stages, labs mounted, no errors") : bad("#" + id + " n=" + n + "/" + want + " emptyLabs=" + failedLabs + " errors=" + x.errors.join("\n"));
    // practice terminals: the course renders without the terminal, which arrives when a lab mounts
    const practice = (x.w.COURSE_MINILABS[id] || []).filter((L) => L.title === "Try it in the GNU terminal");
    if (practice.length) {
      for (let i = 0; i < 300 && !(x.w.GNUSH && x.d.querySelectorAll(".lab-inline .gt:not(.gt-broken)").length >= practice.length); i++) await new Promise((r) => setTimeout(r, 100));
      const got = x.d.querySelectorAll(".lab-inline .gt:not(.gt-broken)").length;
      const waiting = x.d.querySelectorAll(".lab-inline .lab-wait").length;
      got >= practice.length && !waiting && !x.errors.length ? good("#" + id + ": " + practice.length + " practice terminals mounted") : bad("#" + id + " practice terminals " + got + "/" + practice.length + ", still waiting " + waiting + ", errors " + x.errors.join("\n"));
    }
  }
  const o = await load("");
  const slices = o.d.querySelectorAll("#sliceMenu > *").length;
  (!o.errors.length && slices >= 15) ? good("overview: " + slices + " modules, no errors") : bad("overview slices " + slices + " errors " + o.errors);
  // learning paths: every course in exactly one path, the menu in path order, a card per path
  const P = o.w.LEARN_PATHS || [];
  const inPaths = P.flatMap((p) => p.courses);
  const ids = Object.keys(o.w.COURSES);
  const notIn = ids.filter((id) => !inPaths.includes(id)), twice = inPaths.filter((id, i) => inPaths.indexOf(id) !== i), unknown = inPaths.filter((id) => !ids.includes(id));
  !notIn.length && !twice.length && !unknown.length ? good("every course is in exactly one path (" + P.length + " paths)") : bad("paths: not in any " + notIn + "; twice " + twice + "; unknown " + unknown);
  const menu = [...o.d.querySelectorAll("#sliceMenu .slice")].map((s) => s.dataset.id);
  JSON.stringify(menu) === JSON.stringify(inPaths) ? good("menu follows the paths") : bad("menu order " + menu);
  o.d.querySelectorAll("#pathsHost .path-card").length === P.length ? good("overview shows a card per path") : bad("path cards " + o.d.querySelectorAll("#pathsHost .path-card").length);
  // lazy loading: the overview must not have fetched the GNU files, yet show the full count
  o.w.GNUSH || o.w.GNU_ATLAS ? bad("overview loaded the GNU course's lazy files") : good("overview did not load the GNU files");
  const gnuTile = o.d.querySelector('.slice[data-id="gnu"] .s-count');
  gnuTile && /\/ 12$/.test(gnuTile.textContent) ? good("GNU text tools tile counts 12 stages before loading") : bad("GNU tile count: " + (gnuTile && gnuTile.textContent));
  const sysTile = o.d.querySelector('.slice[data-id="gnu-system"] .s-count');
  sysTile && /\/ 16$/.test(sysTile.textContent) ? good("GNU system tile counts 16 stages before loading") : bad("GNU system tile count: " + (sysTile && sysTile.textContent));
  const linked = [...o.d.querySelectorAll("script[src], link[rel=stylesheet]")].map((e) => e.getAttribute("src") || e.getAttribute("href"));
  const lazyAll = [...new Set(["gnu", "gnu-system"].flatMap((id) => [...o.w.COURSES[id].lazy.css, ...o.w.COURSES[id].lazy.js]))];
  lazyAll.every((f) => fs.existsSync(path.join(ROOT, f))) ? good("every lazy file exists (" + lazyAll.length + ")") : bad("missing lazy files: " + lazyAll.filter((f) => !fs.existsSync(path.join(ROOT, f))));
  lazyAll.some((f) => linked.includes(f)) ? bad("index.html still links lazy files") : good("index.html links none of the lazy files");
  console.log(fails ? "\n" + fails + " FAILURES" : "\nALL OK");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
