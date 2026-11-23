/* =====================================================================
   Carino Learn — course: Survival Languages
   A plan for someone who needs Spanish, Japanese, Russian or Portuguese
   in 24, 48 or 72 hours. Unlike every other module this one changes with
   two choices, so the course object is built from getters:
     - the language being learned (the picker at the top of the module);
     - the reader's own language (the fleet language switch).
   Phrases live in survival-data.js; the guide text lives in one pack per
   reader language, survival-<locale>.js, and falls back to English.
   Ticks are kept apart for each language learned.
   ===================================================================== */

(() => {
  "use strict";

  const D = window.SURVIVAL_DATA;
  const PACKS = window.SURVIVAL_L10N || {};
  if (!D || !PACKS.en) return;                 // data blocked: leave the grid without this module

  const ID = "survival";
  const TARGETS = ["es", "ja", "ru", "pt"];
  const OWN = { es: "es", "pt-BR": "pt", ja: "ja", ru: "ru" };   // reader locale → the language they already speak
  const COL = { en: "en", es: "es", "pt-BR": "pt", ja: "ja", ru: "ru" };  // reader locale → phrase column
  const HOURS = [1, 2, 3, 2, 3, 3, 3, 3, 2, 3];                  // study hours per stage
  const DAYS = [[0, 1, 2, 3], [4, 5, 6], [7, 8, 9]];
  const TIPS = { 0: ["shape"], 1: ["sounds", "reading"], 3: ["numbers"], 4: ["frames"],
                 5: ["eating"], 6: ["hearing"], 7: ["polite"], 8: ["trouble"] };

  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const fmt = (s, o) => String(s).replace(/\{(\w+)\}/g, (m, k) => (o && k in o ? o[k] : m));
  const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

  /* ---------- choices (kept in this browser; memory when storage is blocked) ---------- */
  const mem = {};
  const get = (k) => { try { const v = localStorage.getItem(k); return v == null ? mem[k] : v; } catch { return mem[k]; } };
  const set = (k, v) => { mem[k] = v; try { localStorage.setItem(k, v); } catch { /* memory only */ } };
  const K_TARGET = "learn.survival.target", K_CLOCK = "learn.survival.clock";
  const K_TICKS = "learn." + ID, kStash = (t) => `learn.survival.ticks.${t}`;

  const loc = () => (window.CarinoLang && window.CarinoLang.current) || "en";
  const pack = () => PACKS[loc()] || PACKS.en;
  const ui = (k) => { const p = pack(); return p.ui && p.ui[k] != null ? p.ui[k] : PACKS.en.ui[k]; };
  const targets = () => TARGETS.filter((t) => t !== OWN[loc()]);
  const target = () => { const t = get(K_TARGET), ok = targets(); return ok.includes(t) ? t : ok[0]; };
  const clock = () => { const c = +get(K_CLOCK); return c === 24 || c === 48 ? c : 72; };
  const langName = (t) => { const p = pack(); return (p.langs && p.langs[t]) || PACKS.en.langs[t]; };

  function switchTarget(next) {
    const cur = target();
    if (next === cur) return;
    try {                                       // park this language's ticks, bring back the other's
      localStorage.setItem(kStash(cur), localStorage.getItem(K_TICKS) || "[]");
      localStorage.setItem(K_TICKS, localStorage.getItem(kStash(next)) || "[]");
    } catch { /* storage blocked: ticks last until reload either way */ }
    set(K_TARGET, next);
    refocus = true;
    window.dispatchEvent(new CustomEvent("learn:rerender"));
  }

  /* ---------- phrases ---------- */
  const pair = (v) => (Array.isArray(v) ? v : [v, ""]);
  function form(key, lang, fillKey) {           // → { t: text, r: romanised }
    let [t, r] = pair(D.phrases[key][lang]);
    if (fillKey) {
      const [ft, fr] = pair(D.fills[fillKey][lang]);
      t = t.replace("___", ft);
      r = cap(r.replace("___", fr || ft));
    }
    return { t, r };
  }
  function meaning(key, fillKey) {              // in the reader's own language
    const p = D.phrases[key], col = COL[loc()] || "en";
    if (p.g != null && !fillKey) return typeof p.g === "string" ? p.g : (p.g[col] || p.g.en);
    return form(key, col, fillKey).t;
  }
  const ENDED = /[.?!。？！…]$/;
  const stop = (s, ja) => (ENDED.test(s) ? s : s + (ja ? "。" : "."));
  function line(parts, lang, asMeaning) {       // one scene line → { t, r }
    const ts = [], rs = [];
    parts.forEach((p) => {
      const [key, fillKey] = Array.isArray(p) ? p : [p];
      if (asMeaning) { ts.push(stop(meaning(key, fillKey), lang === "ja")); return; }
      const x = form(key, lang, fillKey);
      ts.push(stop(x.t, lang === "ja"));
      if (x.r) rs.push(stop(x.r));
    });
    return { t: ts.join(lang === "ja" ? "" : " "), r: rs.join(" ") };
  }

  /* ---------- the course, rebuilt when either choice changes ---------- */
  let built = null, builtKey = "";
  function build() {
    const tg = target(), key = loc() + "|" + tg;
    if (built && builtKey === key) return built;
    const P = pack(), EN = PACKS.en, name = langName(tg), col = COL[loc()] || "en";
    const f = (s) => fmt(s, { lang: name });
    const tips = (group) => ((P.tips && P.tips[tg] && P.tips[tg][group]) || EN.tips[tg][group] || []);
    const head = (P.head && P.head[tg]) || EN.head[tg];

    const stages = HOURS.map((h, n) => {
      const S = (P.stages && P.stages[n]) || EN.stages[n];
      const st = {
        n, lang: "txt", tag: f(S.tag), title: f(S.title), time: fmt(ui("hours"), { n: h }),
        payoff: f(S.payoff), concepts: S.concepts.map(f), exercise: f(S.exercise),
        drills: S.drills.map(f), note: f(S.note),
      };
      let walk = (S.walk || []).map(f);
      if (n === 0) {
        st.code = planText(72);
        st.langLabel = ui("labelPlan");
      } else if (n === 1) {
        st.code = D.drill[tg].map((k) => {
          const x = form(k, tg);
          return [x.t, x.r, meaning(k)].filter(Boolean).join("  ·  ");
        }).join("\n");
        st.langLabel = f(ui("labelDrill"));
      } else {
        const scene = D.scenes[n], out = [];
        scene.forEach(([who, ...parts]) => {
          const x = line(parts, tg), dash = who === "them" ? "— " : "";
          out.push(dash + x.t);
          if (x.r) out.push((dash ? "  " : "") + "  " + x.r);
          walk.push((dash ? "— " : "") + "**" + x.t + "** " + line(parts, col, true).t);
        });
        st.code = out.join("\n");
        st.langLabel = f(ui("labelScene"));
      }
      (TIPS[n] || []).forEach((g) => { walk = walk.concat(tips(g)); });
      if (n === 0) walk.push(head);
      st.walkthrough = walk;
      return st;
    });

    const hasR = tg === "ja" || tg === "ru";
    const headRow = hasR ? [name, ui("colSay"), ui("colMeans")] : [name, ui("colMeans")];
    const rows = (keys) => keys.map((k) => {
      const x = form(k, tg);
      return hasR ? [x.t, x.r, meaning(k)] : [x.t, meaning(k)];
    });
    const card = (title, keys, foot) => ({ kind: "table", title, head: headRow, rows: rows(keys), foot });
    const reference = [
      card(ui("refPocket"), D.pocket, ui("refPocketFoot")),
      card(ui("refNumbers"), D.numbers),
      card(ui("refTrouble"), D.decks[8]),
      card(ui("refHear"), D.decks[6]),
    ];
    const tracks = DAYS.map((s, i) => ({ id: "day" + (i + 1), label: ui("tracks")[i], stages: s }));

    built = { stages, reference, tracks };
    builtKey = key;
    return built;
  }

  /* the timetable: plain text for stage 0, rows for the picker */
  function planRows(hours) {
    const P = pack(), EN = PACKS.en, days = hours / 24, rows = [];
    for (let d = 0; d < days; d++) {
      rows.push({ head: fmt(ui("dayHead"), { a: d * 24, b: d * 24 + 24 }) });
      DAYS[d].forEach((n) => {
        const S = (P.stages && P.stages[n]) || EN.stages[n];
        rows.push({ time: fmt(ui("hours"), { n: HOURS[n] }), n, text: fmt(S.title, { lang: langName(target()) }) });
      });
      rows.push({ time: ui("reviewTime"), text: ui("review") });
      rows.push({ time: "", text: ui("sleep") });
    }
    return rows;
  }
  function planText(hours) {
    return planRows(hours).map((r) =>
      r.head ? r.head.toUpperCase()
             : "  " + (r.time || "").padEnd(8) + (r.n != null ? r.n + "  " : "   ") + r.text
    ).join("\n");
  }
  const studyHours = (hours) => DAYS.slice(0, hours / 24).flat().reduce((a, n) => a + HOURS[n], 0);

  window.COURSES = window.COURSES || {};
  window.COURSES[ID] = {
    id: ID,
    icon: "speech",
    get title() { return ui("title"); },
    get tag() { return ui("tag"); },
    get blurb() { return ui("blurb"); },
    get intro() { return ui("intro"); },
    get tracks() { return build().tracks; },
    get stages() { return build().stages; },
    get reference() { return build().reference; },
  };

  /* ---------- device voices (on-device only, never a network voice) ---------- */
  let voices = [];
  const synth = "speechSynthesis" in window ? window.speechSynthesis : null;
  const VOICE_PREF = { es: ["es-mx", "es-us", "es-419", "es"], pt: ["pt-br", "pt"], ja: ["ja"], ru: ["ru"] };
  function voiceFor(tg) {
    const local = voices.filter((v) => v.localService && v.lang);
    for (const p of VOICE_PREF[tg]) {
      const v = local.find((x) => x.lang.toLowerCase().replace("_", "-").startsWith(p));
      if (v) return v;
    }
    return null;
  }
  function speak(text) {
    const v = voiceFor(target());
    if (!v) return;
    const u = new SpeechSynthesisUtterance(text.replace(/\s*\([^)]*\)/g, "").replace(/___/g, " "));
    u.voice = v; u.lang = v.lang; u.rate = 0.85;
    synth.cancel();
    synth.speak(u);
  }
  function syncVoice() {
    const has = !!(synth && voiceFor(target()));
    document.querySelectorAll(".sv-play").forEach((b) => { b.hidden = !has; });
    document.querySelectorAll(".sv-voice").forEach((el) => {
      el.textContent = fmt(ui(has ? "voiceYes" : "voiceNo"), { lang: langName(target()) });
    });
  }
  if (synth) {
    const load = () => { try { voices = synth.getVoices() || []; } catch { voices = []; } syncVoice(); };
    try { voices = synth.getVoices() || []; } catch { voices = []; }
    if (synth.addEventListener) synth.addEventListener("voiceschanged", load);
  }

  /* ---------- headline lab: the language and the clock ---------- */
  let refocus = false;
  const VIZ = window.COURSE_VIZ = window.COURSE_VIZ || {};
  Object.defineProperty(VIZ, ID, {
    enumerable: true,
    get() {
      return {
        title: ui("vizTitle"),
        blurb: ui("vizBlurb"),
        mount(host) {
          const tg = target();
          const btn = (attr, val, label, on) =>
            `<button type="button" class="viz-btn${on ? " on" : ""}" ${attr}="${val}" aria-pressed="${on}">${esc(label)}</button>`;
          host.innerHTML = `
            <div class="viz sv-pick">
              <div class="sv-row">
                <span class="sv-lbl" id="svNeed">${esc(ui("iNeed"))}</span>
                <div class="sv-opts" role="group" aria-labelledby="svNeed">
                  ${targets().map((t) => btn("data-t", t, cap(langName(t)), t === tg)).join("")}
                </div>
              </div>
              <div class="sv-row">
                <span class="sv-lbl" id="svHave">${esc(ui("iHave"))}</span>
                <div class="sv-opts" role="group" aria-labelledby="svHave">
                  ${[24, 48, 72].map((c) => btn("data-c", c, fmt(ui("clock"), { n: c }), c === clock())).join("")}
                </div>
              </div>
              <div class="sv-plan" aria-live="polite"></div>
              <p class="sv-note"><span class="sv-voice"></span> ${esc(ui("ticksNote"))}</p>
            </div>`;

          const plan = host.querySelector(".sv-plan");
          const drawPlan = () => {
            const c = clock();
            const rows = planRows(c).map((r) => {
              if (r.head) return `<div class="sv-day">${esc(r.head)}</div>`;
              const text = r.n != null
                ? `<a href="#${ID}/stage-${r.n}"><span class="sv-n">${r.n}</span>${esc(r.text)}</a>`
                : `<span class="sv-rest">${esc(r.text)}</span>`;
              return `<div class="sv-slot"><span class="sv-time">${esc(r.time)}</span>${text}</div>`;
            }).join("");
            const stopNote = c === 24 ? ui("stop24") : c === 48 ? ui("stop48") : "";
            plan.innerHTML = rows + `
              <p class="sv-sum"><b>${esc(fmt(ui("total"), { n: studyHours(c) }))}.</b>
                ${stopNote ? esc(stopNote) + " " : ""}${esc(ui("slack"))}</p>`;
          };
          drawPlan();
          syncVoice();

          host.querySelectorAll("[data-t]").forEach((b) =>
            b.addEventListener("click", () => switchTarget(b.dataset.t)));
          host.querySelectorAll("[data-c]").forEach((b) =>
            b.addEventListener("click", () => {
              set(K_CLOCK, b.dataset.c);
              host.querySelectorAll("[data-c]").forEach((o) => {
                const on = o === b;
                o.classList.toggle("on", on);
                o.setAttribute("aria-pressed", on);
              });
              drawPlan();
            }));

          if (refocus) {                        // the picker was rebuilt under the reader's finger
            refocus = false;
            const cur = host.querySelector(".viz-btn[data-t].on");
            if (cur) cur.focus({ preventScroll: true });
          }
        },
      };
    },
  });

  /* ---------- inline labs: one phrase deck per stage ---------- */
  function deck(n) {
    return {
      at: n,
      title: ui("deckTitles")[n],
      blurb: ui("deckBlurb"),
      mount(host) {
        const tg = target(), name = langName(tg);
        let keys = D.decks[n].slice(), hide = "";
        host.innerHTML = `
          <div class="viz sv-deck">
            <div class="viz-ctrls wrap">
              <button type="button" class="viz-btn" data-hide="t" aria-pressed="false">${esc(fmt(ui("hideTarget"), { lang: name }))}</button>
              <button type="button" class="viz-btn" data-hide="m" aria-pressed="false">${esc(ui("hideMeaning"))}</button>
              <button type="button" class="viz-btn" data-shuffle>${esc(ui("shuffle"))}</button>
              <span class="viz-status">${esc(fmt(ui("count"), { n: keys.length }))}</span>
            </div>
            <ul class="sv-cards"></ul>
          </div>`;
        const list = host.querySelector(".sv-cards");

        const draw = () => {
          const has = !!(synth && voiceFor(tg));
          list.className = "sv-cards" + (hide ? " sv-hide-" + hide : "");
          list.innerHTML = keys.map((k) => {
            const x = form(k, tg);
            return `
              <li class="sv-card">
                <button type="button" class="sv-face" aria-pressed="false">
                  <span class="sv-t"><span lang="${tg}">${esc(x.t)}</span></span>
                  ${x.r ? `<span class="sv-r"><span>${esc(x.r)}</span></span>` : ""}
                  <span class="sv-m"><span>${esc(meaning(k))}</span></span>
                </button>
                <button type="button" class="sv-play" data-say="${esc(x.t)}" aria-label="${esc(ui("play"))}: ${esc(x.t)}"${has ? "" : " hidden"}>▶</button>
              </li>`;
          }).join("");
        };
        draw();

        list.addEventListener("click", (e) => {
          const play = e.target.closest(".sv-play");
          if (play) { speak(play.dataset.say); return; }
          const face = e.target.closest(".sv-face");
          if (!face || !hide) return;
          const on = face.parentElement.classList.toggle("rev");
          face.setAttribute("aria-pressed", on);
        });
        host.querySelectorAll("[data-hide]").forEach((b) =>
          b.addEventListener("click", () => {
            hide = hide === b.dataset.hide ? "" : b.dataset.hide;
            host.querySelectorAll("[data-hide]").forEach((o) => {
              const on = o.dataset.hide === hide;
              o.classList.toggle("on", on);
              o.setAttribute("aria-pressed", on);
            });
            draw();
          }));
        host.querySelector("[data-shuffle]").addEventListener("click", () => {
          for (let i = keys.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [keys[i], keys[j]] = [keys[j], keys[i]];
          }
          draw();
        });
      },
    };
  }
  const LABS = window.COURSE_MINILABS = window.COURSE_MINILABS || {};
  Object.defineProperty(LABS, ID, {
    enumerable: true,
    get() { return Object.keys(D.decks).map((n) => deck(+n)); },
  });
})();
