/* =====================================================================
   Carino Learn — GNU terminal: system, user and process commands
   Registers into window.GNUSH (js/gnu/sh.js):
     coreutils: test [ expr stty printenv tty id logname whoami groups
       users who pinky date arch nproc uname hostid chcon runcon chroot
       env nice nohup stdbuf timeout sleep true false
     GNU time: time (/usr/bin/time; the bash `time` keyword is the
       engine's own)        GNU which: which
     util-linux: kill (/usr/bin/kill; bash's kill builtin is the
       engine's)            procps-ng: ps free uptime watch
     hostname: hostname
   Choices made for the sandbox:
   - The machine is NOT SELinux-enabled (like a GNU/Linux system booted
     with selinux=0): id prints no context=, id -Z, chcon and runcon
     print the errors GNU prints on such a kernel.
   - The learner is logged in on pts/0 since boot (who, users, pinky,
     uptime). Boot time comes from /proc/uptime.
   - Time is the shell's virtual clock: sleep advances it; timeout
     stops a command whose sleeps pass its deadline. Processes are a
     small fixed table (ps, kill).
   Helpers kept inside this file (the engine has no public API for
   them): execProgram() runs a program the way execvp would (PATH
   search, programs only, never builtins or functions), using the
   shell's subshell() and execPath().
   ===================================================================== */
(() => {
  "use strict";
  const G = window.GNUSH;
  if (!G || !G.register) return;

  /* ---------------------------------------------------------------- */
  /* Small helpers                                                      */
  /* ---------------------------------------------------------------- */
  const LQ = "‘", RQ = "’";
  // gnulib quote(): locale quoting style, curly quotes in a UTF-8 locale
  function q(s) {
    let o = "";
    for (const ch of String(s)) {
      const c = ch.codePointAt(0);
      if (ch === "\\") o += "\\\\";
      else if (c < 32 || c === 127) {
        const m = { 7: "\\a", 8: "\\b", 9: "\\t", 10: "\\n", 11: "\\v", 12: "\\f", 13: "\\r" }[c];
        o += m || "\\" + c.toString(8).padStart(3, "0");
      } else o += ch;
    }
    return LQ + o + RQ;
  }
  const qa = (s) => G.quote(s);          // quoteaf: always quoted, shell style
  const qf = (s) => G.quotef(s);         // quotef: quoted only when needed
  const pad = (n, w, c) => String(n).padStart(w, c || " ");
  const padR = (s, w) => String(s).padEnd(w, " ");
  const p2 = (n) => pad(n, 2, "0");
  const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const EXIT_CANCELED = 125, EXIT_CANNOT_INVOKE = 126, EXIT_ENOENT = 127;

  function readFile(ctx, p) { try { return ctx.fs.read(p); } catch (e) { if (e instanceof G.FsError) return null; throw e; } }
  function statOrNull(fs, p) { try { return fs.stat(p); } catch (e) { if (e instanceof G.FsError) return null; throw e; } }
  const now = (ctx) => (ctx.now ? ctx.now() : G.NOW);
  // the help text of a GNU program comes from the engine; others print their own
  function own(ctx, help, version, opt) {
    opt = opt || {};
    const a = ctx.args;
    const k = a.findIndex((x) => x === "--help" || x === "--version" || x === "--" || (opt.short && opt.short[x]));
    if (k < 0) return null;
    let w = a[k];
    if (opt.short && opt.short[w]) w = opt.short[w];
    if (w === "--help") { ctx.out(typeof help === "function" ? help() : help); return 0; }
    if (w === "--version") { ctx.out(version); return 0; }
    return null;
  }
  const gnuVersion = (name, pkg) => G.versionText(name, { pkg });
  function seconds(ctx) { return Math.floor(now(ctx) / 1000); }
  function bootMs(ctx) {
    const u = parseFloat(readFile(ctx, "/proc/uptime") || "273611.42");
    return G.NOW - Math.round(u * 1000);
  }
  function hostName(ctx) {
    const h = (readFile(ctx, "/etc/hostname") || "gnu\n").split("\n")[0].trim();
    return h || "gnu";
  }

  /* ---------------------------------------------------------------- */
  /* Running another program the way execvp() does                      */
  /* ---------------------------------------------------------------- */
  // -> { path } or { code: "ENOENT" | "EACCES" }
  function resolveExec(ctx, name, PATH) {
    const fs = ctx.fs;
    const ok = (p) => {
      const n = statOrNull(fs, p);
      if (!n) return "ENOENT";
      if (n.type === "dir" || !fs.access(p, "x")) return "EACCES";
      if (n.type !== "file") return "EACCES";
      return "";
    };
    if (name === "") return { code: "ENOENT" };
    if (name.indexOf("/") >= 0) {
      const c = ok(name);
      return c ? { code: c } : { path: name };
    }
    const dirs = (PATH == null ? "/bin:/usr/bin" : PATH).split(":");
    let denied = false;
    for (const d of dirs) {
      const p = (d === "" ? "." : d.replace(/\/+$/, "")) + "/" + name;
      const c = ok(p);
      if (!c) return { path: p };
      if (c === "EACCES") denied = true;
    }
    return { code: denied ? "EACCES" : "ENOENT" };
  }
  // the environment the current program was started with (bash adds _=path)
  function startEnv(ctx) {
    const d = ctx.sh && ctx.sh._sysExec;
    if (d && d.argv === ctx.argv) { ctx.sh._sysExec = null; return Object.assign({}, d.env); }
    const e = Object.assign({}, ctx.env);
    delete e._;
    const r = resolveExec(ctx, ctx.argv[0], e.PATH);
    e._ = r.path || ctx.argv[0];
    return e;
  }
  /* Run argv as a child program. opts: env (full environment object, or
     null to inherit), cwd, stdin ("" or a string; default: ours), out/err
     (sinks {tty, write}), PATH (search path; default env's PATH).
     Returns { status, code } where code is set when exec failed. */
  function execProgram(ctx, argv, opts) {
    opts = opts || {};
    const sh = ctx.sh, fs = ctx.fs;
    const env = opts.env || null;
    const PATH = opts.PATH !== undefined ? opts.PATH : env ? env.PATH : ctx.env.PATH;
    const r = resolveExec(ctx, argv[0], PATH);
    if (!r.path) return { status: r.code === "ENOENT" ? EXIT_ENOENT : EXIT_CANNOT_INVOKE, code: r.code };
    const io0 = ctx.io || { fds: [{ data: "", pos: 0 }, { tty: false, write: ctx.out }, { tty: false, write: ctx.err }] };
    const fds = io0.fds.slice();
    if (opts.stdin != null) fds[0] = { data: String(opts.stdin), pos: 0 };
    fds[1] = opts.out || { tty: !!(io0.fds[1] && io0.fds[1].tty), write: (s) => ctx.out(s) };
    fds[2] = opts.err || { tty: !!(io0.fds[2] && io0.fds[2].tty), write: (s) => ctx.err(s) };
    const io = { fds };
    if (!sh || typeof sh.execPath !== "function" || typeof sh.subshell !== "function") {
      const res = sh.runArgv(argv, { stdin: opts.stdin != null ? opts.stdin : ctx.stdin, env: env || undefined, clearEnv: !!env });
      fds[1].write(res.stdout); fds[2].write(res.stderr);
      return { status: res.status };
    }
    const status = sh.subshell(() => {
      if (env) {
        for (const k of Object.keys(sh.attrs)) if (sh.attrs[k] && sh.attrs[k].x) { delete sh.vars[k]; delete sh.attrs[k]; }
        for (const k of Object.keys(env)) { if (k === "_") continue; sh.vars[k] = String(env[k]); sh.attr(k).x = true; }
      }
      if (opts.cwd != null) { fs.chdir(opts.cwd); sh.vars.PWD = fs.cwd; }
      const name = argv[0].split("/").pop();
      if (name === "env" || name === "printenv") {
        const e = env ? Object.assign({}, env) : startEnvFor(ctx, r.path);
        sh._sysExec = { argv, env: e };
      }
      try { return sh.execPath(r.path, argv, io, [], null, sh._line); } finally { sh._sysExec = null; }
    });
    return { status };
  }
  function startEnvFor(ctx, path) { const e = Object.assign({}, ctx.env); e._ = path; return e; }
  function execFailed(ctx, res, cmd, style) {
    const msg = G.strerror(res.code);
    if (style === "env") ctx.err(ctx.name + ": " + q(cmd) + ": " + msg + "\n");
    else if (style === "quoteaf") ctx.err(ctx.name + ": failed to run command " + qa(cmd) + ": " + msg + "\n");
    else ctx.err(ctx.name + ": failed to run command " + q(cmd) + ": " + msg + "\n");
    return res.status;
  }

  /* ---------------------------------------------------------------- */
  /* Time zones (a small built-in table; no tzdata in the sandbox)      */
  /* ---------------------------------------------------------------- */
  function utcMs(Y, m, d, H, M, S) {
    const t = new Date(0);
    t.setUTCFullYear(Y, m, d);
    t.setUTCHours(H || 0, M || 0, S || 0, 0);
    return t.getTime();
  }
  function nthSunday(Y, m, n) { // n >= 1, or -1 for the last one
    if (n > 0) { const w = new Date(utcMs(Y, m, 1)).getUTCDay(); return 1 + ((7 - w) % 7) + 7 * (n - 1); }
    const last = new Date(utcMs(Y, m + 1, 0)).getUTCDate();
    const w = new Date(utcMs(Y, m, last)).getUTCDay();
    return last - w;
  }
  const RULES = {
    us(t, std) { const Y = new Date(t).getUTCFullYear(); return t >= utcMs(Y, 2, nthSunday(Y, 2, 2), 2) - std * 1000 && t < utcMs(Y, 10, nthSunday(Y, 10, 1), 2) - (std + 3600) * 1000; },
    eu(t) { const Y = new Date(t).getUTCFullYear(); return t >= utcMs(Y, 2, nthSunday(Y, 2, -1), 1) && t < utcMs(Y, 9, nthSunday(Y, 9, -1), 1); },
    au(t, std) { const Y = new Date(t).getUTCFullYear(); return t < utcMs(Y, 3, nthSunday(Y, 3, 1), 3) - (std + 3600) * 1000 || t >= utcMs(Y, 9, nthSunday(Y, 9, 1), 2) - std * 1000; },
    nz(t, std) { const Y = new Date(t).getUTCFullYear(); return t < utcMs(Y, 3, nthSunday(Y, 3, 1), 3) - (std + 3600) * 1000 || t >= utcMs(Y, 8, nthSunday(Y, 8, -1), 2) - std * 1000; },
  };
  const H = 3600;
  const ZONES = {};
  const zone = (names, std, abbr, dabbr, rule) => { for (const n of names.split(" ")) ZONES[n] = { std, abbr, dabbr, rule }; };
  zone("UTC Etc/UTC UCT Etc/UCT Universal Etc/Universal Zulu Etc/Zulu", 0, "UTC");
  zone("GMT Etc/GMT GMT0 Greenwich Etc/Greenwich", 0, "GMT");
  zone("America/New_York US/Eastern America/Toronto America/Detroit EST5EDT", -5 * H, "EST", "EDT", "us");
  zone("America/Chicago US/Central America/Winnipeg CST6CDT", -6 * H, "CST", "CDT", "us");
  zone("America/Denver US/Mountain America/Edmonton MST7MDT", -7 * H, "MST", "MDT", "us");
  zone("America/Phoenix US/Arizona", -7 * H, "MST");
  zone("America/Los_Angeles US/Pacific America/Vancouver PST8PDT", -8 * H, "PST", "PDT", "us");
  zone("America/Anchorage US/Alaska", -9 * H, "AKST", "AKDT", "us");
  zone("Pacific/Honolulu US/Hawaii", -10 * H, "HST");
  zone("America/Mexico_City America/Monterrey America/Merida", -6 * H, "CST");
  zone("America/Cancun", -5 * H, "EST");
  zone("America/Bogota", -5 * H, "-05");
  zone("America/Lima", -5 * H, "-05");
  zone("America/Sao_Paulo America/Argentina/Buenos_Aires America/Buenos_Aires America/Montevideo", -3 * H, "-03");
  zone("Europe/London Europe/Belfast GB", 0, "GMT", "BST", "eu");
  zone("Europe/Dublin", 0, "GMT", "IST", "eu");
  zone("Europe/Lisbon Atlantic/Canary", 0, "WET", "WEST", "eu");
  zone("Europe/Paris Europe/Berlin Europe/Madrid Europe/Rome Europe/Amsterdam Europe/Brussels Europe/Vienna Europe/Zurich " +
    "Europe/Stockholm Europe/Oslo Europe/Copenhagen Europe/Warsaw Europe/Prague Europe/Budapest CET", H, "CET", "CEST", "eu");
  zone("Europe/Athens Europe/Helsinki Europe/Bucharest Europe/Sofia Europe/Riga Europe/Vilnius Europe/Tallinn EET", 2 * H, "EET", "EEST", "eu");
  zone("Europe/Istanbul", 3 * H, "+03");
  zone("Europe/Moscow", 3 * H, "MSK");
  zone("Africa/Lagos", H, "WAT");
  zone("Africa/Johannesburg", 2 * H, "SAST");
  zone("Africa/Nairobi", 3 * H, "EAT");
  zone("Asia/Dubai", 4 * H, "+04");
  zone("Asia/Karachi", 5 * H, "PKT");
  zone("Asia/Kolkata Asia/Calcutta", 5.5 * H, "IST");
  zone("Asia/Kathmandu", 5.75 * H, "+0545");
  zone("Asia/Bangkok Asia/Jakarta", 7 * H, "+07");
  zone("Asia/Shanghai Asia/Chongqing PRC Asia/Taipei", 8 * H, "CST");
  zone("Asia/Hong_Kong", 8 * H, "HKT");
  zone("Asia/Singapore Asia/Manila Asia/Kuala_Lumpur", 8 * H, "+08");
  zone("Australia/Perth", 8 * H, "AWST");
  zone("Asia/Tokyo Japan", 9 * H, "JST");
  zone("Asia/Seoul", 9 * H, "KST");
  zone("Australia/Brisbane", 10 * H, "AEST");
  zone("Australia/Sydney Australia/Melbourne Australia/Canberra Australia/Hobart", 10 * H, "AEST", "AEDT", "au");
  zone("Pacific/Auckland NZ", 12 * H, "NZST", "NZDT", "nz");

  // TZ value -> { at(utcMs) -> { off (seconds east), abbr, isdst } }
  function getZone(tzs) {
    if (tzs == null) tzs = "";
    let s = String(tzs);
    if (s.startsWith(":")) s = s.slice(1);
    if (s === "") return fixed(0, "UTC");
    const z = ZONES[s];
    if (z) {
      return {
        name: s, std: z.std,
        at(t) { return z.rule && RULES[z.rule](t, z.std) ? { off: z.std + H, abbr: z.dabbr, isdst: true } : { off: z.std, abbr: z.abbr, isdst: false }; },
      };
    }
    // POSIX form: NAME[+-]hh[:mm[:ss]] (the DST part, if any, is not used)
    const m = /^([A-Za-z]{3,}|<[+-]?[A-Za-z0-9]{3,}>)([+-]?)(\d{1,2})(?::(\d{1,2})(?::(\d{1,2}))?)?/.exec(s);
    if (m) {
      const secs = (+m[3]) * H + (+(m[4] || 0)) * 60 + (+(m[5] || 0));
      return fixed(m[2] === "-" ? secs : -secs, m[1].replace(/^<|>$/g, ""));
    }
    // an unknown zone: glibc keeps UTC and uses the leading letters (3 or more) as the abbreviation
    const lead = /^[A-Za-z]{3,}/.exec(s);
    return fixed(0, lead ? lead[0] : "");
  }
  function fixed(off, abbr) { return { std: off, at() { return { off, abbr, isdst: false }; } }; }
  function localToUtc(z, Y, mo, d, Hh, Mi, S) {
    const L = utcMs(Y, mo, d, Hh, Mi, S);
    let o = z.at(L - z.std * 1000).off;
    let t = L - o * 1000;
    const o2 = z.at(t).off;
    if (o2 !== o) { const t2 = L - o2 * 1000; if (z.at(t2).off === o2) t = t2; }
    return t;
  }
  // broken-down local time of an epoch-seconds value
  function brk(sec, z) {
    const zi = z.at(sec * 1000);
    const d = new Date((sec + zi.off) * 1000);
    const Y = d.getUTCFullYear(), mo = d.getUTCMonth();
    const yday = Math.round((utcMs(Y, mo, d.getUTCDate()) - utcMs(Y, 0, 1)) / 86400000);
    return { Y, mo, d: d.getUTCDate(), H: d.getUTCHours(), M: d.getUTCMinutes(), S: d.getUTCSeconds(), wday: d.getUTCDay(), yday,
      off: zi.off, abbr: zi.abbr, isdst: zi.isdst };
  }
  function tzOf(ctx, forceUtc) { return forceUtc ? fixed(0, "UTC") : getZone(ctx.env.TZ); }

  /* ---------------------------------------------------------------- */
  /* strftime (gnulib nstrftime conversions, C locale)                  */
  /* ---------------------------------------------------------------- */
  function isoWeek(b) {
    // ISO 8601 week number and week-based year
    const wd = (b.wday + 6) % 7;            // Monday = 0
    const thursdayYday = b.yday - wd + 3;
    let Y = b.Y;
    const leap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
    let yd = thursdayYday;
    if (yd < 0) { Y--; yd += leap(Y) ? 366 : 365; } else if (yd >= (leap(Y) ? 366 : 365)) { yd -= leap(Y) ? 366 : 365; Y++; }
    return { V: Math.floor(yd / 7) + 1, G: Y };
  }
  function strftime(fmt, sec, ns, z) {
    const b = brk(sec, z);
    let out = "";
    for (let i = 0; i < fmt.length; i++) {
      const c0 = fmt[i];
      if (c0 !== "%") { out += c0; continue; }
      const start = i;
      let padc = "", upcase = false, swap = false;
      i++;
      for (; i < fmt.length; i++) {
        const f = fmt[i];
        if (f === "_" || f === "-" || f === "0" || f === "+") padc = f;
        else if (f === "^") upcase = true;
        else if (f === "#") swap = true;
        else break;
      }
      let width = -1;
      if (/[0-9]/.test(fmt[i] || "")) { width = 0; while (/[0-9]/.test(fmt[i] || "")) width = width * 10 + +fmt[i++]; }
      while (fmt[i] === "E" || fmt[i] === "O") i++;
      let colons = 0;
      while (fmt[i] === ":") { colons++; i++; }
      const conv = fmt[i];
      if (conv === undefined) { out += fmt.slice(start); break; }
      if (colons && conv !== "z") { out += fmt.slice(start, i + 1); continue; }
      const num = (v, digits, space, yearish) => {
        const neg = v < 0;
        let s = String(Math.abs(v));
        if (padc === "-") return (neg ? "-" : "") + s;
        const w = Math.max(width < 0 ? digits : width, 0);
        const pc = padc === "_" ? " " : padc === "0" || padc === "+" ? "0" : space ? " " : "0";
        // '+': a sign before years wider than the field (gnulib DO_YEARISH)
        if (yearish && padc === "+" && !neg && (Math.abs(v) > (digits === 2 ? 99 : 9999) || width > digits)) {
          return "+" + s.padStart(w - 1, "0");
        }
        if (neg) s = "-" + s;
        if (pc === " ") return s.padStart(w, " ");
        return neg ? "-" + s.slice(1).padStart(w - 1, "0") : s.padStart(w, "0");
      };
      const str = (s, lowSwap) => {
        if (upcase) s = s.toUpperCase();
        else if (swap) s = lowSwap ? s.toLowerCase() : s.toUpperCase();
        if (width > s.length && padc !== "-") s = s.padStart(width, padc === "0" || padc === "+" ? "0" : " ");
        return s;
      };
      const sub = (f) => str(strftime(f, sec, ns, z));
      const h12 = b.H % 12 === 0 ? 12 : b.H % 12;
      switch (conv) {
        case "%": out += str("%"); break;
        case "a": out += str(DAYS[b.wday].slice(0, 3)); break;
        case "A": out += str(DAYS[b.wday]); break;
        case "b": case "h": out += str(MONTHS[b.mo].slice(0, 3)); break;
        case "B": out += str(MONTHS[b.mo]); break;
        case "c": out += sub("%a %b %e %H:%M:%S %Y"); break;
        case "C": out += num(Math.floor(b.Y / 100), 2, false, true); break;
        case "d": out += num(b.d, 2); break;
        case "D": out += sub("%m/%d/%y"); break;
        case "e": out += num(b.d, 2, true); break;
        case "F": out += str(strftime("%+4Y-%m-%d", sec, ns, z)); break;
        case "g": out += num(((isoWeek(b).G % 100) + 100) % 100, 2); break;
        case "G": out += num(isoWeek(b).G, 4, false, true); break;
        case "H": out += num(b.H, 2); break;
        case "I": out += num(h12, 2); break;
        case "j": out += num(b.yday + 1, 3); break;
        case "k": out += num(b.H, 2, true); break;
        case "l": out += num(h12, 2, true); break;
        case "m": out += num(b.mo + 1, 2); break;
        case "M": out += num(b.M, 2); break;
        case "n": out += "\n"; break;
        case "N": {
          let s = String(ns || 0).padStart(9, "0");
          if (width > 0 && width < 9) s = s.slice(0, width);
          else if (width > 9) s = s.padEnd(width, "0");
          out += s;
          break;
        }
        case "p": out += str(b.H < 12 ? "AM" : "PM", true); break;
        case "P": out += str(b.H < 12 ? "am" : "pm"); break;
        case "q": out += num(Math.floor(b.mo / 3) + 1, 1); break;
        case "r": out += sub("%I:%M:%S %p"); break;
        case "R": out += sub("%H:%M"); break;
        case "s": out += num(sec, 1); break;
        case "S": out += num(b.S, 2); break;
        case "t": out += "\t"; break;
        case "T": out += sub("%H:%M:%S"); break;
        case "u": out += num(((b.wday + 6) % 7) + 1, 1); break;
        case "U": out += num(Math.floor((b.yday + 7 - b.wday) / 7), 2); break;
        case "V": out += num(isoWeek(b).V, 2); break;
        case "w": out += num(b.wday, 1); break;
        case "W": out += num(Math.floor((b.yday + 7 - ((b.wday + 6) % 7)) / 7), 2); break;
        case "x": out += sub("%m/%d/%y"); break;
        case "X": out += sub("%H:%M:%S"); break;
        case "y": out += num(((b.Y % 100) + 100) % 100, 2); break;
        case "Y": out += num(b.Y, 4, false, true); break;
        case "z": {
          const o = b.off, sg = o < 0 ? "-" : "+", a = Math.abs(o);
          const hh = p2(Math.floor(a / 3600)), mm = p2(Math.floor((a % 3600) / 60)), ss = p2(a % 60);
          let s;
          if (colons === 0) {
            // gnulib treats %z as a signed number hhmm: flags and width pad it like one
            const n = String(Math.floor(a / 3600) * 100 + Math.floor((a % 3600) / 60));
            if (padc === "-") s = sg + n;
            else if (padc === "_") s = (sg + n).padStart(Math.max(width, 5), " ");
            else s = sg + n.padStart(Math.max(width - 1, 4), "0");
          }
          else if (colons === 1) s = sg + hh + ":" + mm;
          else if (colons === 2) s = sg + hh + ":" + mm + ":" + ss;
          else if (colons === 3) s = sg + hh + (a % 3600 ? ":" + mm + (a % 60 ? ":" + ss : "") : "");
          else { out += fmt.slice(start, i + 1); break; }
          out += s;
          break;
        }
        case "Z": out += str(b.abbr, true); break;
        default: out += fmt.slice(start, i + 1);
      }
    }
    return out;
  }

  /* ---------------------------------------------------------------- */
  /* Date strings (a port of gnulib parse_datetime's grammar)           */
  /* ---------------------------------------------------------------- */
  const WORDS = (() => {
    const w = {};
    MONTHS.forEach((m, i) => { w[m.toUpperCase()] = { t: "MONTH", v: i + 1 }; });
    w.SEPT = { t: "MONTH", v: 9 };
    DAYS.forEach((d, i) => { w[d.toUpperCase()] = { t: "DAY", v: i }; });
    w.TUES = { t: "DAY", v: 2 }; w.WEDNES = { t: "DAY", v: 3 }; w.THUR = { t: "DAY", v: 4 }; w.THURS = { t: "DAY", v: 4 };
    return w;
  })();
  const UNITS = { YEAR: ["Y", 1], MONTH: ["MO", 1], FORTNIGHT: ["D", 14], WEEK: ["D", 7], DAY: ["D", 1], HOUR: ["H", 1],
    MINUTE: ["MI", 1], MIN: ["MI", 1], SECOND: ["S", 1], SEC: ["S", 1] };
  const RELW = { TOMORROW: ["SHIFT", 1], YESTERDAY: ["SHIFT", -1], TODAY: ["SHIFT", 0], NOW: ["SHIFT", 0], LAST: ["ORD", -1],
    THIS: ["ORD", 0], NEXT: ["ORD", 1], FIRST: ["ORD", 1], THIRD: ["ORD", 3], FOURTH: ["ORD", 4], FIFTH: ["ORD", 5], SIXTH: ["ORD", 6],
    SEVENTH: ["ORD", 7], EIGHTH: ["ORD", 8], NINTH: ["ORD", 9], TENTH: ["ORD", 10], ELEVENTH: ["ORD", 11], TWELFTH: ["ORD", 12],
    AGO: ["AGO", -1], HENCE: ["AGO", 1] };
  const UZONES = { GMT: 0, UT: 0, UTC: 0 };
  const TZONES = { WET: [0, 0], WEST: [0, 1], BST: [0, 1], ART: [-3, 0], BRT: [-3, 0], BRST: [-3, 1], NST: [-3.5, 0], NDT: [-3.5, 1],
    AST: [-4, 0], ADT: [-4, 1], CLT: [-4, 0], CLST: [-4, 1], EST: [-5, 0], EDT: [-5, 1], CST: [-6, 0], CDT: [-6, 1], MST: [-7, 0],
    MDT: [-7, 1], PST: [-8, 0], PDT: [-8, 1], AKST: [-9, 0], AKDT: [-9, 1], HST: [-10, 0], HAST: [-10, 0], HADT: [-10, 1],
    SST: [-12, 0], WAT: [1, 0], CET: [1, 0], CEST: [1, 1], MET: [1, 0], MEZ: [1, 0], MEST: [1, 1], MESZ: [1, 1], EET: [2, 0],
    EEST: [2, 1], CAT: [2, 0], SAST: [2, 0], EAT: [3, 0], MSK: [3, 0], MSD: [3, 1], IST: [5.5, 0], SGT: [8, 0], KST: [9, 0],
    JST: [9, 0], GST: [10, 0], NZST: [12, 0], NZDT: [12, 1] };
  function lookupWord(word) {
    const W = word.toUpperCase();
    if (W === "AM" || W === "A.M.") return { t: "MER", v: 0 };
    if (W === "PM" || W === "P.M.") return { t: "MER", v: 1 };
    const abbrev = W.length === 3 || (W.length === 4 && W[3] === ".");
    for (const k of Object.keys(WORDS)) if (abbrev ? k.slice(0, 3) === W.slice(0, 3) : k === W) return WORDS[k];
    const zoneOf = (x) => {
      if (UZONES[x] != null) return { t: "ZONE", v: 0 };
      if (TZONES[x]) return { t: TZONES[x][1] ? "DAYZONE" : "ZONE", v: TZONES[x][0] * 3600 };
      return null;
    };
    let z = zoneOf(W);
    if (z) return z;
    if (W === "DST") return { t: "DST" };
    if (UNITS[W]) return { t: "UNIT", u: UNITS[W][0], v: UNITS[W][1] };
    if (W.endsWith("S") && UNITS[W.slice(0, -1)]) return { t: "UNIT", u: UNITS[W.slice(0, -1)][0], v: UNITS[W.slice(0, -1)][1] };
    if (RELW[W]) return { t: RELW[W][0], v: RELW[W][1] };
    if (W.length === 1) {
      if (W === "T") return { t: "T" };
      if (W === "J") return { t: "J" };
      const c = W.charCodeAt(0) - 65;
      if (W === "Z") return { t: "ZONE", v: 0 };
      if (c >= 0 && c <= 8) return { t: "ZONE", v: (c + 1) * 3600 };       // A-I
      if (c >= 10 && c <= 12) return { t: "ZONE", v: c * 3600 };           // K-M: +10..+12
      if (c >= 13 && c <= 24) return { t: "ZONE", v: -(c - 12) * 3600 };   // N-Y: -1..-12
    }
    if (W.indexOf(".") >= 0) { z = zoneOf(W.replace(/\./g, "")); if (z) return z; }
    return null;
  }
  function lexDate(s) {
    const toks = [];
    let i = 0;
    let notDecimal = false;
    while (i < s.length) {
      let c = s[i];
      if (/\s/.test(c)) { i++; continue; }
      if (/[0-9]/.test(c) || c === "-" || c === "+") {
        let p = i, sign = 0;
        if (c === "-" || c === "+") {
          sign = c === "-" ? -1 : 1;
          p++;
          while (p < s.length && /\s/.test(s[p])) p++;
          if (!/[0-9]/.test(s[p] || "")) { i = p; continue; }
        }
        const st = p;
        while (/[0-9]/.test(s[p] || "")) p++;
        const digits = s.slice(st, p);
        if ((s[p] === "." || s[p] === ",") && /[0-9]/.test(s[p + 1] || "")) {
          if (notDecimal) {
            notDecimal = false;
            toks.push({ t: sign ? "S" : "U", v: (sign < 0 ? -1 : 1) * +digits, digits: digits.length, dotted: true });
            i = p;
            continue;
          }
          let k = p + 1, frac = "";
          while (/[0-9]/.test(s[k] || "")) frac += s[k++];
          if (s[k] === "." && frac.length <= 9) {
            notDecimal = true;
            toks.push({ t: sign ? "S" : "U", v: (sign < 0 ? -1 : 1) * +digits, digits: digits.length });
            i = p;
            continue;
          }
          let sec = +digits, ns = +(frac + "000000000").slice(0, 9);
          if (sign < 0) {
            if (/[1-9]/.test(frac.slice(9))) ns++;
            sec = -sec;
            if (ns) { sec -= 1; ns = 1e9 - ns; }
          }
          toks.push({ t: sign ? "SD" : "UD", sec, ns });
          i = k;
          continue;
        }
        notDecimal = false;
        toks.push({ t: sign ? "S" : "U", v: (sign < 0 ? -1 : 1) * +digits, digits: digits.length });
        i = p;
        continue;
      }
      if (/[A-Za-z]/.test(c)) {
        let p = i;
        while (p < s.length && /[A-Za-z.]/.test(s[p])) p++;
        const w = lookupWord(s.slice(i, p).slice(0, 19));
        if (!w) return null;
        toks.push(Object.assign({ word: s.slice(i, p) }, w));
        i = p;
        continue;
      }
      if (c === "(") {
        let n = 0;
        do { c = s[i++]; if (c === undefined) return toks; if (c === "(") n++; else if (c === ")") n--; } while (n !== 0);
        continue;
      }
      toks.push({ t: "c", c });
      i++;
    }
    return toks;
  }
  // -> { sec, ns } or null when the string is not a valid date
  function parseDate(str, nowMs, z) {
    str = String(str);
    const mTZ = /^\s*TZ="((?:[^"\\]|\\.)*)"/.exec(str);
    if (mTZ) { z = getZone(mTZ[1].replace(/\\(.)/g, "$1")); str = str.slice(mTZ[0].length); }
    const T = lexDate(str);
    if (!T) return null;
    const nowSec = Math.floor(nowMs / 1000);
    const n0 = brk(nowSec, z);
    const pc = {
      year: { v: n0.Y, digits: 4 }, month: n0.mo + 1, day: n0.d, hour: n0.H, minutes: n0.M, sec: n0.S, ns: ((nowMs % 1000) + 1000) % 1000 * 1e6,
      mer: 2, times: 0, dates: 0, days: 0, zones: 0, jzones: 0, dsts: 0, rels: false, tz: 0, dayOrd: 0, dayNum: 0,
      rel: { Y: 0, MO: 0, D: 0, H: 0, MI: 0, S: 0, ns: 0 }, yearSeen: false,
    };
    let i = 0;
    const at = (k) => T[i + k] || { t: "EOF" };
    const isC = (tk, c) => tk.t === "c" && tk.c === c;
    const addRel = (u, v, ns) => {
      pc.rels = true;
      pc.rel[u] += v;
      if (ns) pc.rel.ns += ns;
    };
    const relUnit = (mult) => { // at(0) is a UNIT token
      const u = at(0);
      i++;
      let sign = 1;
      if (at(0).t === "AGO") { sign = at(0).v; i++; }
      addRel(u.u, mult * u.v * sign);
    };
    const digitsToDateTime = (tk) => {
      if (pc.dates && !pc.yearDigits && !pc.rels && (pc.times || tk.digits > 2)) {
        pc.yearSeen = true;
        pc.year = { v: tk.v, digits: tk.digits };
        pc.yearDigits = tk.digits;
      } else if (tk.digits > 4) {
        pc.dates++;
        pc.day = tk.v % 100; pc.month = Math.floor(tk.v / 100) % 100;
        pc.year = { v: Math.floor(tk.v / 10000), digits: tk.digits - 4 };
        pc.yearDigits = tk.digits - 4;
      } else {
        pc.times++;
        if (tk.digits <= 2) { pc.hour = tk.v; pc.minutes = 0; } else { pc.hour = Math.floor(tk.v / 100); pc.minutes = tk.v % 100; }
        pc.sec = 0; pc.ns = 0; pc.mer = 2;
      }
    };
    const zoneHHMM = (sTok, mm) => {
      let n;
      if (mm < 0) {
        if (sTok.digits <= 2) n = sTok.v * 60;
        else if (sTok.digits <= 4) { const a = Math.abs(sTok.v); n = (Math.floor(a / 100) * 60 + (a % 100)) * Math.sign(sTok.v); }
        else return false;
      } else n = sTok.v * 60 + (sTok.v < 0 ? -mm : mm);
      if (Math.abs(n) > 24 * 60) return false;
      pc.tz = n * 60;
      return true;
    };
    const optColonMinutes = () => {
      if (isC(at(0), ":") && at(1).t === "U") { const v = at(1).v; i += 2; return v; }
      return -1;
    };
    const unitNext = (k) => at(k).t === "UNIT";
    const setTime = (h, m, s, ns) => { pc.hour = h; pc.minutes = m; pc.sec = s; pc.ns = ns || 0; };
    // after HH:MM[:SS]: an optional zone offset (GNU reads "10:00 +1 hour" as zone +01, then "hour")
    const optZoneOffset = () => {
      if (at(0).t === "S") {
        const sTok = at(0);
        i++;
        pc.zones++;
        if (!zoneHHMM(sTok, optColonMinutes())) return false;
      }
      return true;
    };
    const timeTail = (h) => { // at(0) is ':' after hours
      if (at(1).t !== "U") return false;
      const m = at(1).v;
      i += 2;
      let s = 0, ns = 0;
      if (isC(at(0), ":")) {
        const t = at(1);
        if (t.t === "U") { s = t.v; i += 2; } else if (t.t === "UD") { s = t.sec; ns = t.ns; i += 2; } else return false;
      }
      setTime(h, m, s, ns);
      if (at(0).t === "MER") { pc.mer = at(0).v; i++; return true; }
      pc.mer = 2;
      return optZoneOffset();
    };
    if (T.length && isC(T[0], "@")) {
      const t = T[1];
      if (!t || T.length !== 2) return null;
      if (t.t === "U" || t.t === "S") return { sec: t.v, ns: 0 };
      if (t.t === "UD" || t.t === "SD") return { sec: t.sec, ns: t.ns };
      return null;
    }
    while (i < T.length) {
      const t = at(0);
      if (t.t === "U") {
        const n1 = at(1);
        if (isC(n1, ":")) { i++; if (!timeTail(t.v)) return null; pc.times++; continue; }
        if (n1.t === "MER") { setTime(t.v, 0, 0, 0); pc.mer = n1.v; i += 2; pc.times++; continue; }
        if (isC(n1, "/") && at(2).t === "U") {
          if (isC(at(3), "/") && at(4).t === "U") {
            if (t.digits >= 4) { pc.year = { v: t.v, digits: t.digits }; pc.month = at(2).v; pc.day = at(4).v; } else { pc.month = t.v; pc.day = at(2).v; pc.year = { v: at(4).v, digits: at(4).digits }; }
            pc.yearDigits = pc.year.digits;
            i += 5;
          } else { pc.month = t.v; pc.day = at(2).v; i += 3; }
          pc.dates++;
          continue;
        }
        if (isC(n1, ".") && at(2).t === "U" && isC(at(3), ".")) {
          pc.day = t.v; pc.month = at(2).v;
          i += 4;
          if (at(0).t === "U" && T[i - 2].dotted) { pc.year = { v: at(0).v, digits: at(0).digits }; pc.yearDigits = at(0).digits; i++; }
          pc.dates++;
          continue;
        }
        if (n1.t === "S" && n1.v <= 0 && at(2).t === "S" && at(2).v <= 0 && !unitNext(2)) {
          pc.year = { v: t.v, digits: t.digits }; pc.yearDigits = t.digits;
          pc.month = -n1.v; pc.day = -at(2).v;
          i += 3;
          if (at(0).t === "T") {
            // ISO 8601 date 'T' time: the time must follow (hours alone need a zone offset)
            if (at(1).t !== "U") return null;
            i++;
            const h = at(0).v;
            i++;
            if (isC(at(0), ":")) { if (!timeTail(h)) return null; } else {
              if (at(0).t !== "S") return null;
              setTime(h, 0, 0, 0); pc.mer = 2;
              if (!optZoneOffset()) return null;
            }
            pc.times++;
          }
          pc.dates++;
          continue;
        }
        if (n1.t === "MONTH") {
          pc.day = t.v; pc.month = n1.v;
          i += 2;
          if (at(0).t === "U") { pc.year = { v: at(0).v, digits: at(0).digits }; pc.yearDigits = at(0).digits; i++; } else if (at(0).t === "S" && !unitNext(1)) { pc.year = { v: -at(0).v, digits: at(0).digits }; pc.yearDigits = at(0).digits; i++; }
          pc.dates++;
          continue;
        }
        if (n1.t === "UNIT") { i++; relUnit(t.v); continue; }
        if (n1.t === "DAY") { pc.dayOrd = t.v; pc.dayNum = n1.v; pc.days++; i += 2; continue; }
        if (n1.t === "S" && unitNext(2)) { digitsToDateTime(t); i++; relUnit2(); continue; }
        digitsToDateTime(t);
        i++;
        continue;
      }
      if (t.t === "S") {
        if (unitNext(1)) { relUnit2(); continue; }
        return null;
      }
      if (t.t === "UD" || t.t === "SD") {
        if (at(1).t === "UNIT" && at(1).u === "S") {
          i += 2;
          let sign = 1;
          if (at(0).t === "AGO") { sign = at(0).v; i++; }
          addRel("S", sign * t.sec, sign * t.ns);
          continue;
        }
        return null;
      }
      if (t.t === "MONTH") {
        const n1 = at(1);
        if (n1.t === "U") {
          pc.month = t.v; pc.day = n1.v;
          i += 2;
          if (isC(at(0), ",") && at(1).t === "U") { pc.year = { v: at(1).v, digits: at(1).digits }; pc.yearDigits = at(1).digits; i += 2; }
          pc.dates++;
          continue;
        }
        if (n1.t === "S" && at(2).t === "S") {
          pc.month = t.v; pc.day = -n1.v; pc.year = { v: -at(2).v, digits: at(2).digits }; pc.yearDigits = at(2).digits;
          i += 3; pc.dates++;
          continue;
        }
        return null;
      }
      if (t.t === "DAY") { pc.dayOrd = 0; pc.dayNum = t.v; pc.days++; i++; if (isC(at(0), ",")) i++; continue; }
      if (t.t === "ORD") {
        if (at(1).t === "DAY") { pc.dayOrd = t.v; pc.dayNum = at(1).v; pc.days++; i += 2; continue; }
        if (at(1).t === "UNIT") { i++; relUnit(t.v); continue; }
        return null;
      }
      if (t.t === "UNIT") { relUnit(1); continue; }
      if (t.t === "SHIFT") { addRel("D", t.v); i++; continue; }
      if (t.t === "ZONE" || t.t === "T") {
        pc.zones++;
        pc.tz = t.t === "T" ? -7 * 3600 : t.v;
        i++;
        if (at(0).t === "S" && unitNext(1)) { relUnit2(); continue; }
        if (at(0).t === "S") {
          const sTok = at(0);
          i++;
          const base = pc.tz;
          if (!zoneHHMM(sTok, optColonMinutes())) return null;
          pc.tz += base;
          continue;
        }
        if (at(0).t === "DST") { pc.tz += 3600; i++; }
        continue;
      }
      if (t.t === "DAYZONE") { pc.zones++; pc.tz = t.v + 3600; i++; continue; }
      if (t.t === "J") { pc.jzones++; i++; continue; }
      return null;
    }
    function relUnit2() { // signed number followed by a unit
      const sTok = at(0);
      i++;
      relUnit(sTok.v);
    }

    if (pc.times > 1 || pc.dates > 1 || pc.days > 1 || pc.dsts > 1 || (pc.jzones + pc.zones) > 1) return null;
    let Y = pc.year.v;
    if (Y >= 0 && pc.year.digits === 2) Y += Y < 69 ? 2000 : 1900;
    let mo = pc.month - 1, d = pc.day, Hh, Mi, S, ns;
    if (pc.times || (pc.rels && !pc.dates && !pc.days)) {
      const h = pc.hour;
      Hh = pc.mer === 2 ? (h >= 0 && h < 24 ? h : -1) : pc.mer === 0 ? (h > 0 && h < 12 ? h : h === 12 ? 0 : -1) : (h > 0 && h < 12 ? h + 12 : h === 12 ? 12 : -1);
      if (Hh < 0) return null;
      Mi = pc.minutes; S = pc.sec; ns = pc.ns;
    } else { Hh = Mi = S = 0; ns = 0; }
    // mktime must not have to normalise the fields
    const dim = new Date(utcMs(Y, mo + 1, 0)).getUTCDate();
    if (mo < 0 || mo > 11 || d < 1 || d > dim || Mi < 0 || Mi > 59 || S < 0 || S > 59) return null;
    let fields = { Y, mo, d, Hh, Mi, S };
    if (pc.days && !pc.dates) {
      const wday = new Date(utcMs(Y, mo, d)).getUTCDay();
      const ord = pc.dayOrd - (pc.dayOrd > 0 && wday !== pc.dayNum ? 1 : 0);
      fields.d += ((pc.dayNum - wday + 7) % 7) + 7 * ord;
    }
    if (pc.rel.Y || pc.rel.MO || pc.rel.D) {
      fields = { Y: fields.Y + pc.rel.Y, mo: fields.mo + pc.rel.MO, d: fields.d + pc.rel.D, Hh: fields.Hh, Mi: fields.Mi, S: fields.S };
    }
    const L = new Date(utcMs(fields.Y, fields.mo, fields.d, fields.Hh, fields.Mi, fields.S));
    let t;
    if (pc.zones) t = L.getTime() - pc.tz * 1000;
    else t = localToUtc(z, L.getUTCFullYear(), L.getUTCMonth(), L.getUTCDate(), L.getUTCHours(), L.getUTCMinutes(), L.getUTCSeconds());
    let sec = Math.floor(t / 1000) + pc.rel.H * 3600 + pc.rel.MI * 60 + pc.rel.S;
    ns += pc.rel.ns;
    while (ns >= 1e9) { ns -= 1e9; sec++; }
    while (ns < 0) { ns += 1e9; sec--; }
    if (!isFinite(sec) || Math.abs(sec) > 67767976233316800) return null;
    return { sec, ns };
  }

  /* ---------------------------------------------------------------- */
  /* date                                                               */
  /* ---------------------------------------------------------------- */
  const ISO_FMT = { date: "%Y-%m-%d", seconds: "%Y-%m-%dT%H:%M:%S%:z", ns: "%Y-%m-%dT%H:%M:%S,%N%:z", hours: "%Y-%m-%dT%H%:z", minutes: "%Y-%m-%dT%H:%M%:z" };
  const RFC3339_FMT = { date: "%Y-%m-%d", seconds: "%Y-%m-%d %H:%M:%S%:z", ns: "%Y-%m-%d %H:%M:%S.%N%:z" };
  function argmatch(ctx, opt, val, list) {
    const exact = list.find((x) => x === val);
    if (exact) return exact;
    const c = list.filter((x) => val !== "" && x.startsWith(val));
    if (c.length === 1) return c[0];
    ctx.err(ctx.name + ": " + (c.length ? "ambiguous" : "invalid") + " argument " + q(val) + " for " + q(opt) + "\n");
    ctx.err("Valid arguments are:\n" + list.map((x) => "  - " + q(x) + "\n").join(""));
    return null;
  }
  function posixTime(s, nowMs, z) {
    // MMDDhhmm[[CC]YY][.ss]
    const m = /^(\d{8})(\d{2}|\d{4})?(?:\.(\d{2}))?$/.exec(s);
    if (!m) return null;
    const n0 = brk(Math.floor(nowMs / 1000), z);
    const mo = +m[1].slice(0, 2) - 1, d = +m[1].slice(2, 4), Hh = +m[1].slice(4, 6), Mi = +m[1].slice(6, 8);
    let Y = n0.Y;
    if (m[2]) { Y = +m[2]; if (m[2].length === 2) Y += Y < 69 ? 2000 : 1900; }
    const S = m[3] ? +m[3] : 0;
    const dim = new Date(utcMs(Y, mo + 1, 0)).getUTCDate();
    if (mo < 0 || mo > 11 || d < 1 || d > dim || Hh > 23 || Mi > 59 || S > 60) return null;
    return { sec: Math.floor(localToUtc(z, Y, mo, d, Hh, Mi, S) / 1000), ns: 0 };
  }
  G.register("date", {
    pkg: "coreutils", summary: "print or set the system date and time",
    usage: "date [OPTION]... [+FORMAT]\n  or:  date [-u|--utc|--universal] [MMDDhhmm[[CC]YY][.ss]]",
    description: [
      "Display date and time in the given FORMAT. With -s, or with [MMDDhhmm[[CC]YY][.ss]], set the date and time (only root may do that).",
      "FORMAT controls the output. Interpreted sequences include: %a abbreviated weekday name (Sun), %A full weekday name, %b abbreviated month name, %B full month name, " +
      "%c date and time (Thu Mar  3 23:05:25 2005), %C century, %d day of month (01), %D same as %m/%d/%y, %e day of month, space padded, %F full date, like %+4Y-%m-%d, " +
      "%g last two digits of the ISO week-based year, %G ISO week-based year, %H hour (00..23), %I hour (01..12), %j day of year (001..366), %k hour, space padded, " +
      "%l hour (1..12), space padded, %m month (01..12), %M minute (00..59), %n a newline, %N nanoseconds, %p AM or PM, %P am or pm, %q quarter of year (1..4), " +
      "%r 12-hour clock time, %R same as %H:%M, %s seconds since the Epoch (1970-01-01 00:00 UTC), %S second (00..60), %t a tab, %T same as %H:%M:%S, " +
      "%u day of week (1..7); 1 is Monday, %U week number with Sunday as first day of week, %V ISO week number, %w day of week (0..6); 0 is Sunday, " +
      "%W week number with Monday as first day of week, %x date (12/31/99), %X time (23:13:48), %y last two digits of year, %Y year, %z +hhmm numeric time zone, " +
      "%:z +hh:mm, %::z +hh:mm:ss, %:::z numeric time zone with : to necessary precision, %Z alphabetic time zone abbreviation (EDT).",
      "After any %, these flags may follow: - (hyphen) do not pad the field; _ (underscore) pad with spaces; 0 (zero) pad with zeros; + pad with zeros and put '+' before future years with more than 4 digits; ^ use upper case if possible; # use opposite case if possible. Then an optional field width.",
      "The --date=STRING is a mostly free format human readable date string such as \"Sun, 29 Feb 2004 16:21:42 -0800\" or \"2004-02-29 16:21:42\" or even \"next Thursday\". " +
      "It may contain items for calendar date, time of day, time zone, day of week, relative time, relative date, and numbers. An empty string means the beginning of the day.",
    ],
    flags: {
      "-d": "display time described by STRING, not 'now'", "--date=STRING": "display time described by STRING, not 'now'",
      "-f": "like --date; once for each line of DATEFILE", "--file=DATEFILE": "like --date; once for each line of DATEFILE",
      "-I": "output date/time in ISO 8601 format. FMT='date' for date only (the default), 'hours', 'minutes', 'seconds', or 'ns' for date and time to the indicated precision",
      "--iso-8601[=FMT]": "output date/time in ISO 8601 format. FMT='date' for date only (the default), 'hours', 'minutes', 'seconds', or 'ns' for date and time to the indicated precision",
      "--resolution": "output the available resolution of timestamps",
      "-R": "output date and time in RFC 5322 format. Example: Mon, 14 Aug 2006 02:34:56 -0600",
      "--rfc-email": "output date and time in RFC 5322 format. Example: Mon, 14 Aug 2006 02:34:56 -0600",
      "--rfc-3339=FMT": "output date/time in RFC 3339 format. FMT='date', 'seconds', or 'ns' for date and time to the indicated precision",
      "-r": "display the last modification time of FILE", "--reference=FILE": "display the last modification time of FILE",
      "-s": "set time described by STRING", "--set=STRING": "set time described by STRING",
      "-u": "print or set Coordinated Universal Time (UTC)", "--utc": "print or set Coordinated Universal Time (UTC)",
      "--universal": "print or set Coordinated Universal Time (UTC)",
      "--uct": "same as --utc (deprecated)", "--rfc-822": "same as --rfc-email (deprecated)", "--rfc-2822": "same as --rfc-email (deprecated)",
    },
    examples: [["date +%F", "today's date as YYYY-MM-DD"], ["date -d tomorrow +%A", "the weekday name of tomorrow"],
      ["date -d @1700000000 -u", "turn seconds since 1970 into a date"], ["date -r notes.txt", "when notes.txt was last changed"]],
    seeAlso: ["cal", "touch", "sleep"],
    fn(ctx) {
      const r = ctx.getopt({ short: "d:f:I::r:Rs:u", long: { date: "d", file: "f", "iso-8601": "I", reference: "r", "rfc-email": "R",
        "rfc-822": "R", "rfc-2822": "R", "rfc-3339": "rfc-3339:", set: "s", utc: "u", universal: "u", uct: "u", resolution: "resolution" } });
      if (r.error) return ctx.usage(r.error);
      let format = null, datestr = null, setstr = null, reference = null, batch = null, resolution = false, utc = false;
      for (const [k, v] of r.order) {
        if (k === "d") datestr = v;
        else if (k === "f") batch = v;
        else if (k === "r") reference = v;
        else if (k === "R") format = "%a, %d %b %Y %H:%M:%S %z";
        else if (k === "s") setstr = v;
        else if (k === "u") utc = true;
        else if (k === "resolution") resolution = true;
        else if (k === "I") {
          if (v === "" || v === true) format = ISO_FMT.date;
          else { const a = argmatch(ctx, "--iso-8601", v, ["hours", "minutes", "date", "seconds", "ns"]); if (!a) return ctx.usage(null); format = ISO_FMT[a]; }
        } else if (k === "rfc-3339") {
          const a = argmatch(ctx, "--rfc-3339", v, ["date", "seconds", "ns"]);
          if (!a) return ctx.usage(null);
          format = RFC3339_FMT[a];
        }
      }
      const specified = (datestr != null ? 1 : 0) + (batch != null ? 1 : 0) + (reference != null ? 1 : 0) + (resolution ? 1 : 0);
      if (specified > 1) { ctx.err("date: the options to specify dates for printing are mutually exclusive\n"); return ctx.usage(null); }
      if (setstr != null && specified) { ctx.err("date: the options to print and set the time may not be used together\n"); return ctx.usage(null); }
      const rest = r.rest;
      let operand = null;
      if (rest.length) {
        if (rest.length > 1) return ctx.usage("extra operand " + q(rest[1]));
        if (rest[0][0] === "+") {
          if (format != null) { ctx.err("date: multiple output formats specified\n"); return 1; }
          format = rest[0].slice(1);
        } else if (setstr != null || specified) {
          ctx.err("date: the argument " + q(rest[0]) + " lacks a leading '+';\nwhen using an option to specify date(s), any non-option\nargument must be a format string beginning with '+'\n");
          return ctx.usage(null);
        } else operand = rest[0];
      }
      if (format == null) format = resolution ? "%s.%N" : "%a %b %e %H:%M:%S %Z %Y";
      const z = tzOf(ctx, utc);
      const nowMs = now(ctx);
      // JavaScript dates stop at about 275,000 years from 1970: report later times the way GNU reports
      // times its year counter cannot hold
      const show = (w, src) => {
        if (!isFinite(w.sec) || Math.abs(w.sec) > 8.64e12 - 2 * 86400) {
          const m = /^\s*@\s*([-+]?\d+)/.exec(src || "");
          ctx.err("date: time " + q(m && !Number.isSafeInteger(w.sec) ? m[1].replace(/^\+/, "") : String(w.sec)) + " is out of range\n");
          ctx.out("\n"); // GNU still ends the (empty) output line
          return false;
        }
        ctx.out(strftime(format, w.sec, w.ns, z) + "\n");
        return true;
      };
      if (batch != null) {
        let text;
        if (batch === "-") text = ctx.stdin;
        else { try { text = ctx.fs.read(batch); } catch (e) { if (!(e instanceof G.FsError)) throw e; ctx.err("date: " + qf(batch) + ": " + e.message + "\n"); return 1; } }
        let ok = true;
        const lines = text.split("\n");
        if (lines[lines.length - 1] === "") lines.pop();
        for (const line of lines) {
          const w = parseDate(line, nowMs, z);
          if (!w) { ctx.err("date: invalid date " + q(line) + "\n"); ok = false; } else if (!show(w, line)) ok = false;
        }
        return ok ? 0 : 1;
      }
      let when, setting = setstr != null;
      if (!specified && setstr == null) {
        if (operand != null) {
          setting = true;
          when = posixTime(operand, nowMs, z);
          if (!when) { ctx.err("date: invalid date " + q(operand) + "\n"); return 1; }
        } else when = { sec: Math.floor(nowMs / 1000), ns: ((nowMs % 1000) + 1000) % 1000 * 1e6 };
      } else if (reference != null) {
        let st;
        try { st = ctx.fs.stat(reference); } catch (e) { if (!(e instanceof G.FsError)) throw e; ctx.err("date: " + qf(reference) + ": " + e.message + "\n"); return 1; }
        when = { sec: Math.floor(st.mtime / 1000), ns: ((st.mtime % 1000) + 1000) % 1000 * 1e6 };
      } else if (resolution) when = { sec: 0, ns: 1 };
      else {
        const s = setstr != null ? setstr : datestr;
        when = parseDate(s, nowMs, z);
        if (!when) { ctx.err("date: invalid date " + q(s) + "\n"); return 1; }
      }
      let st = 0;
      if (setting && ctx.user.uid !== 0) { ctx.err("date: cannot set date: Operation not permitted\n"); st = 1; }
      if (!show(when, setstr != null ? setstr : datestr)) return 1;
      return st;
    },
  });

  /* ---------------------------------------------------------------- */
  /* test and [ (coreutils; bash runs its own builtins first)           */
  /* ---------------------------------------------------------------- */
  class TestErr { constructor(m) { this.m = m; } }
  function coreTest(ctx, argv) {
    const fs = ctx.fs, user = ctx.user;
    const argc = argv.length;
    let pos = 1;
    const st = (p) => statOrNull(fs, p);
    const beyond = () => { throw new TestErr("missing argument after " + q(argv[argc - 1])); };
    const advance = (f) => { pos++; if (f && pos >= argc) beyond(); };
    const unaryAdvance = () => { advance(true); pos++; };
    const findInt = (s) => {
      const m = /^[ \t\n\v\f\r]*([+]?)(-?[0-9]+)[ \t\n\v\f\r]*$/.exec(s);
      if (!m || (m[1] && m[2][0] === "-")) throw new TestErr("invalid integer " + q(s));
      return BigInt(m[2]);
    };
    const binop = (s) => ["=", "==", "!=", ">", "<", "-eq", "-ne", "-lt", "-le", "-gt", "-ge", "-ot", "-nt", "-ef"].indexOf(s) >= 0 ? s : null;
    const binary = (lIsL, bop) => {
      if (lIsL) advance(false);
      const op = pos + 1;
      const rIsL = op < argc - 2 && argv[op + 1] === "-l";
      if (rIsL) advance(false);
      pos += 3;
      switch (bop) {
        case "-eq": case "-ne": case "-lt": case "-le": case "-gt": case "-ge": {
          const l = lIsL ? BigInt([...argv[op - 1]].length) : findInt(argv[op - 1]);
          const r = rIsL ? BigInt([...argv[op + 2]].length) : findInt(argv[op + 1]);
          return bop === "-eq" ? l === r : bop === "-ne" ? l !== r : bop === "-lt" ? l < r : bop === "-le" ? l <= r : bop === "-gt" ? l > r : l >= r;
        }
        case "-nt": case "-ot": {
          if (lIsL || rIsL) throw new TestErr(argv[op] + " does not accept -l");
          const a = st(argv[op - 1]), b = st(argv[op + 1]);
          const ta = a ? a.mtime : -Infinity, tb = b ? b.mtime : -Infinity;
          return bop === "-ot" ? ta < tb : ta > tb;
        }
        case "-ef": {
          if (lIsL || rIsL) throw new TestErr("-ef does not accept -l");
          const a = st(argv[op - 1]), b = st(argv[op + 1]);
          return !!a && !!b && a === b;
        }
        case "=": case "==": return argv[op - 1] === argv[op + 1];
        case "!=": return argv[op - 1] !== argv[op + 1];
        case "<": case ">": {
          const c = G.cmpBytes(G.utf8ToBytes(argv[op - 1]), G.utf8ToBytes(argv[op + 1]));
          return bop === "<" ? c < 0 : c > 0;
        }
      }
      return false;
    };
    const unary = () => {
      const op = argv[pos];
      const c = op[1];
      if ("erwxNOGfdsScbpLhugktnz".indexOf(c) < 0 || op.length !== 2) throw new TestErr(q(op) + ": unary operator expected");
      unaryAdvance();
      const a = argv[pos - 1];
      let n;
      switch (c) {
        case "e": return !!st(a);
        case "r": return !!st(a) && fs.access(a, "r");
        case "w": return !!st(a) && fs.access(a, "w");
        case "x": return !!st(a) && fs.access(a, "x");
        case "N": return !!(n = st(a)) && n.mtime > n.atime;
        case "O": return !!(n = st(a)) && n.uid === user.uid;
        case "G": return !!(n = st(a)) && n.gid === user.gid;
        case "f": return !!(n = st(a)) && n.type === "file";
        case "d": return !!(n = st(a)) && n.type === "dir";
        case "s": return !!(n = st(a)) && (n.type === "dir" ? 4096 : n.size || 0) > 0;
        case "S": return !!(n = st(a)) && n.type === "sock";
        case "c": return !!(n = st(a)) && n.type === "chr";
        case "b": return !!(n = st(a)) && n.type === "blk";
        case "p": return !!(n = st(a)) && n.type === "fifo";
        case "L": case "h": { try { return fs.lstat(a).type === "symlink"; } catch (e) { if (e instanceof G.FsError) return false; throw e; } }
        case "u": return !!(n = st(a)) && !!(n.mode & 0o4000);
        case "g": return !!(n = st(a)) && !!(n.mode & 0o2000);
        case "k": return !!(n = st(a)) && !!(n.mode & 0o1000);
        case "t": {
          const fd = Number(findInt(a));
          const f = ctx.io && ctx.io.fds[fd];
          return !!(f && f.tty);
        }
        case "n": return a !== "";
        case "z": return a === "";
      }
      return false;
    };
    const term = () => {
      let negated = false, value;
      while (pos < argc && argv[pos] === "!") { advance(true); negated = !negated; }
      if (pos >= argc) beyond();
      let bop;
      if (argv[pos] === "(") {
        advance(true);
        let nargs = 1;
        for (; pos + nargs < argc && argv[pos + nargs] !== ")"; nargs++) if (nargs === 4) { nargs = argc - pos; break; }
        value = posixtest(nargs);
        if (argv[pos] == null) throw new TestErr(q(")") + " expected");
        if (argv[pos] !== ")") throw new TestErr(q(")") + " expected, found " + q(argv[pos]));
        advance(false);
      } else if (argc - pos >= 4 && argv[pos] === "-l" && (bop = binop(argv[pos + 2]))) value = binary(true, bop);
      else if (argc - pos >= 3 && (bop = binop(argv[pos + 1]))) value = binary(false, bop);
      else if (argv[pos][0] === "-" && argv[pos].length === 2) value = unary();
      else { value = argv[pos] !== ""; advance(false); }
      return negated !== value;
    };
    const and = () => { let v = true; for (;;) { v = term() && v; if (!(pos < argc && argv[pos] === "-a")) return v; advance(false); } };
    const or = () => { let v = false; for (;;) { v = and() || v; if (!(pos < argc && argv[pos] === "-o")) return v; advance(false); } };
    const expr = () => { if (pos >= argc) beyond(); return or(); };
    const one = () => argv[pos++] !== "";
    const two = () => {
      if (argv[pos] === "!") { advance(false); return !one(); }
      if (argv[pos][0] === "-" && argv[pos].length === 2) return unary();
      beyond();
      return false;
    };
    const three = () => {
      const bop = binop(argv[pos + 1]);
      if (bop) return binary(false, bop);
      if (argv[pos] === "!") { advance(true); return !two(); }
      if (argv[pos] === "(" && argv[pos + 2] === ")") { advance(false); const v = one(); advance(false); return v; }
      if (argv[pos + 1] === "-a" || argv[pos + 1] === "-o" || argv[pos + 1] === ">" || argv[pos + 1] === "<") return expr();
      throw new TestErr(q(argv[pos + 1]) + ": binary operator expected");
    };
    function posixtest(n) {
      switch (n) {
        case 1: return one();
        case 2: return two();
        case 3: return three();
        case 4:
          if (argv[pos] === "!") { advance(true); return !three(); }
          if (argv[pos] === "(" && argv[pos + 3] === ")") { advance(false); const v = two(); advance(false); return v; }
          return expr();
        default: return expr();
      }
    }
    if (pos >= argc) return 1;
    const v = posixtest(argc - 1);
    if (pos !== argc) throw new TestErr("extra argument " + q(argv[pos]));
    return v ? 0 : 1;
  }
  const TEST_FLAGS = {
    "!": "EXPRESSION is false", "-a": "both EXPRESSION1 and EXPRESSION2 are true", "-o": "either EXPRESSION1 or EXPRESSION2 is true",
    "-n": "the length of STRING is nonzero", "-z": "the length of STRING is zero", "=": "the strings are equal", "!=": "the strings are not equal",
    "<": "STRING1 sorts before STRING2", ">": "STRING1 sorts after STRING2",
    "-eq": "INTEGER1 is equal to INTEGER2", "-ge": "INTEGER1 is greater than or equal to INTEGER2", "-gt": "INTEGER1 is greater than INTEGER2",
    "-le": "INTEGER1 is less than or equal to INTEGER2", "-lt": "INTEGER1 is less than INTEGER2", "-ne": "INTEGER1 is not equal to INTEGER2",
    "-ef": "FILE1 and FILE2 have the same device and inode numbers", "-nt": "FILE1 is newer (modification date) than FILE2",
    "-ot": "FILE1 is older than FILE2", "-b": "FILE exists and is block special", "-c": "FILE exists and is character special",
    "-d": "FILE exists and is a directory", "-e": "FILE exists", "-f": "FILE exists and is a regular file", "-g": "FILE exists and is set-group-ID",
    "-G": "FILE exists and is owned by the effective group ID", "-h": "FILE exists and is a symbolic link (same as -L)",
    "-k": "FILE exists and has its sticky bit set", "-L": "FILE exists and is a symbolic link (same as -h)",
    "-N": "FILE exists and has been modified since it was last read", "-O": "FILE exists and is owned by the effective user ID",
    "-p": "FILE exists and is a named pipe", "-r": "FILE exists and the user has read access", "-s": "FILE exists and has a size greater than zero",
    "-S": "FILE exists and is a socket", "-t": "file descriptor FD is opened on a terminal", "-u": "FILE exists and its set-user-ID bit is set",
    "-w": "FILE exists and the user has write access", "-x": "FILE exists and the user has execute (or search) access",
  };
  const TEST_DESC = ["Exit with the status determined by EXPRESSION. An omitted EXPRESSION defaults to false. Otherwise, EXPRESSION is true or false and sets exit status: 0 if true, 1 if false, 2 if an error occurred.",
    "Except for -h and -L, all FILE-related tests dereference symbolic links. Beware that parentheses need to be escaped (e.g., by backslashes) for shells. INTEGER may also be -l STRING, which evaluates to the length of STRING.",
    "Your shell may have its own version of test and/or [, which usually supersedes the version described here. Run /usr/bin/test to reach this one."];
  for (const nm of ["test", "["]) {
    G.register(nm, {
      pkg: "coreutils", summary: "check file types and compare values", ownHelp: true,
      usage: nm === "test" ? "test EXPRESSION\n  or:  test" : "[ EXPRESSION ]\n  or:  '[ ]'\n  or:  [ OPTION",
      description: TEST_DESC, flags: TEST_FLAGS, seeAlso: ["expr", "find"],
      examples: [["test -f notes.txt && echo yes", "prints yes when notes.txt is a regular file"], ["[ 3 -lt 10 ]; echo $?", "0: three is less than ten"]],
      fn(ctx) {
        let argv = ctx.argv.slice();
        if (nm === "[") {
          if (argv.length === 2 && (argv[1] === "--help" || argv[1] === "--version")) {
            ctx.out(argv[1] === "--help" ? G.helpText("[", G.programs["["]) : gnuVersion("[", "coreutils"));
            return 0;
          }
          if (argv.length < 2 || argv[argv.length - 1] !== "]") { ctx.err(ctx.name.split("/").pop() + ": missing " + q("]") + "\n"); return 2; }
          argv = argv.slice(0, -1);
        }
        try { return coreTest(ctx, argv); } catch (e) {
          if (e instanceof TestErr) { ctx.err(ctx.name.split("/").pop() + ": " + e.m + "\n"); return 2; }
          throw e;
        }
      },
    });
  }

  /* ---------------------------------------------------------------- */
  /* expr                                                               */
  /* ---------------------------------------------------------------- */
  class ExprErr { constructor(m, st) { this.m = m; this.st = st == null ? 2 : st; } }
  // a GNU basic regular expression (RE_SYNTAX_POSIX_BASIC) -> JavaScript source
  function breToJs(p) {
    let o = "", i = 0, groups = 0;
    const open = [];
    let atStart = true; // a '*' here is literal
    let anchorOk = true; // a '^' here is an anchor
    let lastAtom = false;
    const CLS = { alpha: "a-zA-Z", digit: "0-9", alnum: "a-zA-Z0-9", upper: "A-Z", lower: "a-z", space: " \\t\\n\\r\\f\\v",
      blank: " \\t", punct: "!-\\/:-@\\[-`{-~", print: " -~", graph: "!-~", cntrl: "\\x00-\\x1f\\x7f", xdigit: "0-9A-Fa-f" };
    while (i < p.length) {
      const c = p[i];
      if (c !== "^" && !(c === "\\" && (p[i + 1] === "(" || p[i + 1] === "|"))) anchorOk = false;
      if (c === "\\") {
        const n = p[i + 1];
        if (n === undefined) throw new ExprErr("Trailing backslash");
        i += 2;
        if (n === "(") { open.push(o.length); o += "("; groups++; atStart = true; anchorOk = true; lastAtom = false; continue; }
        if (n === ")") { if (!open.length) throw new ExprErr("Unmatched ) or \\)"); open.pop(); o += ")"; atStart = false; lastAtom = true; continue; }
        if (n === "|") { o += "|"; atStart = true; anchorOk = true; lastAtom = false; continue; }
        if (n === "{") {
          const m = /^(\d*)(,?)(\d*)\\\}/.exec(p.slice(i));
          if (atStart && !lastAtom) { o += "\\{"; atStart = false; lastAtom = true; continue; }
          if (!m) throw new ExprErr(/\\\}/.test(p.slice(i)) ? "Invalid content of \\{\\}" : "Unmatched \\{");
          if (m[1] === "" && m[2] === "") throw new ExprErr("Invalid content of \\{\\}");
          if (m[3] !== "" && m[1] !== "" && +m[3] < +m[1]) throw new ExprErr("Invalid content of \\{\\}");
          o += "{" + (m[1] || "0") + m[2] + m[3] + "}";
          i += m[0].length;
          continue;
        }
        if (n === "+" || n === "?") { if (atStart && !lastAtom) { o += "\\" + n; lastAtom = true; atStart = false; } else o += n; continue; }
        if (/[1-9]/.test(n)) { if (+n > groups) throw new ExprErr("Invalid back reference"); o += "\\" + n; atStart = false; lastAtom = true; continue; }
        if (n === "w") { o += "[A-Za-z0-9_]"; } else if (n === "W") o += "[^A-Za-z0-9_]";
        else if (n === "s") o += "\\s"; else if (n === "S") o += "\\S";
        else if (n === "b") o += "\\b"; else if (n === "B") o += "\\B";
        else if (n === "<") o += "\\b(?=\\w)"; else if (n === ">") o += "\\b(?!\\w)";
        else if (n === "`") o += "^"; else if (n === "'") o += "$(?![\\s\\S])";
        else if (n === "n") o += "n";
        else o += G.escapeRegExp(n);
        atStart = false; lastAtom = true;
        continue;
      }
      if (c === "*") {
        if (atStart) { o += "\\*"; atStart = false; lastAtom = true; } else o += "*";
        i++;
        continue;
      }
      if (c === "^") {
        if (anchorOk) { o += "^"; anchorOk = false; i++; continue; }
        o += "\\^"; i++; atStart = false; lastAtom = true; continue;
      }
      if (c === "$") {
        const rest = p.slice(i + 1);
        if (rest === "" || rest.startsWith("\\)") || rest.startsWith("\\|")) o += "$(?![\\s\\S])"; else o += "\\$";
        i++; atStart = false; lastAtom = true;
        continue;
      }
      if (c === ".") { o += "[\\s\\S]"; i++; atStart = false; lastAtom = true; continue; }
      if (c === "[") {
        let j = i + 1, neg = false, body = "";
        if (p[j] === "^") { neg = true; j++; }
        let first = true;
        for (;;) {
          if (j >= p.length) throw new ExprErr("Unmatched [, [^, [:, [., or [=");
          const d = p[j];
          if (d === "]" && !first) { j++; break; }
          first = false;
          if (d === "[" && (p[j + 1] === ":" || p[j + 1] === "." || p[j + 1] === "=")) {
            const kind = p[j + 1];
            const e = p.indexOf(kind + "]", j + 2);
            if (e < 0) throw new ExprErr("Unmatched [, [^, [:, [., or [=");
            const name = p.slice(j + 2, e);
            if (kind === ":") { if (!CLS[name]) throw new ExprErr("Invalid character class name"); body += CLS[name]; } else body += G.escapeRegExp(name).replace(/-/g, "\\-");
            j = e + 2;
            continue;
          }
          if (p[j + 1] === "-" && p[j + 2] !== undefined && p[j + 2] !== "]") {
            if (p[j + 2] < d) throw new ExprErr("Invalid range end");
            body += (d === "\\" || d === "]" || d === "^" ? "\\" + d : d) + "-" + (p[j + 2] === "\\" || p[j + 2] === "]" ? "\\" + p[j + 2] : p[j + 2]);
            j += 3;
            continue;
          }
          body += d === "\\" || d === "]" || d === "^" || d === "-" || d === "[" ? "\\" + d : d;
          j++;
        }
        o += "[" + (neg ? "^" : "") + body + "]";
        i = j; atStart = false; lastAtom = true;
        continue;
      }
      o += G.escapeRegExp(c);
      i++; atStart = false; lastAtom = true;
    }
    if (open.length) throw new ExprErr("Unmatched ( or \\(");
    return { src: o, groups };
  }
  function exprColon(sv, pv) {
    const r = breToJs(pv);
    let re;
    const src = "^(?:" + r.src + ")";
    try { re = new RegExp(src, "u"); } catch (e) { throw new ExprErr("Invalid regular expression"); }
    let m = null;
    // POSIX wants the longest match, and a repeated group like \(a*\)* makes JavaScript's
    // backtracking take exponential time: when the grep/sed regex engine is loaded, its
    // leftmost-longest matcher (a linear-time NFA for such patterns) does the work
    const R = G.regex && G.regex.matcher;
    const complex = r.groups > 0 || /\|/.test(r.src);
    if (R && (complex || /\)[*+?{]/.test(r.src))) {
      let mt = null;
      try { mt = R(src, "u", true, /\)[*+?{]/.test(r.src) ? "risky" : true); } catch (e) { mt = null; }
      if (mt) m = mt.exec(sv, 0); else m = re.exec(sv);
    } else m = re.exec(sv);
    if (m) {
      if (r.groups > 0) return { s: m[1] == null ? "" : m[1] };
      return { n: BigInt([...m[0]].length) };
    }
    return r.groups > 0 ? { s: "" } : { n: 0n };
  }
  function exprEval(args) {
    let k = 0;
    const more = () => k < args.length;
    const next = (s) => { if (k < args.length && args[k] === s) { k++; return true; } return false; };
    const requireMore = () => { if (!more()) throw new ExprErr("syntax error: missing argument after " + q(args[k - 1])); };
    const isInt = (s) => /^-?[0-9]+$/.test(s);
    const toStr = (v) => (v.s != null ? v.s : v.n.toString());
    const toArith = (v) => { if (v.n != null) return v.n; if (isInt(v.s)) return BigInt(v.s); return null; };
    const isNull = (v) => {
      if (v.n != null) return v.n === 0n;
      const s = v.s;
      if (s === "") return true;
      return /^-?0+$/.test(s);
    };
    const cmpInt = (a, b) => { const x = BigInt(a), y = BigInt(b); return x < y ? -1 : x > y ? 1 : 0; };
    function eval7(ev) {
      requireMore();
      if (next("(")) {
        const v = evalOr(ev);
        if (!more()) throw new ExprErr("syntax error: expecting ')' after " + q(args[k - 1]));
        if (!next(")")) throw new ExprErr("syntax error: expecting ')' instead of " + q(args[k]));
        return v;
      }
      if (next(")")) throw new ExprErr("syntax error: unexpected ')'");
      return { s: args[k++] };
    }
    function eval6(ev) {
      if (next("+")) { requireMore(); return { s: args[k++] }; }
      if (next("length")) { const r = eval6(ev); return { n: BigInt([...toStr(r)].length) }; }
      if (next("match")) { const l = eval6(ev), r = eval6(ev); return ev ? exprColon(toStr(l), toStr(r)) : l; }
      if (next("index")) {
        const l = [...toStr(eval6(ev))], r = toStr(eval6(ev));
        if (r === "") return { n: 0n };
        for (let i = 0; i < l.length; i++) if (r.indexOf(l[i]) >= 0) return { n: BigInt(i + 1) };
        return { n: 0n };
      }
      if (next("substr")) {
        const l = [...toStr(eval6(ev))], i1 = eval6(ev), i2 = eval6(ev);
        const a = toArith(i1), b = toArith(i2);
        if (a == null || b == null) return { s: "" };
        if (a <= 0n || b < 0n) return { s: "" };
        const pos = Number(a), len = Number(b);
        if (pos > l.length || len === 0) return { s: "" };
        return { s: l.slice(pos - 1, pos - 1 + len).join("") };
      }
      return eval7(ev);
    }
    function eval5(ev) {
      let l = eval6(ev);
      while (next(":")) { const r = eval6(ev); if (ev) l = exprColon(toStr(l), toStr(r)); }
      return l;
    }
    function eval4(ev) {
      let l = eval5(ev);
      for (;;) {
        let op = null;
        if (next("*")) op = "*"; else if (next("/")) op = "/"; else if (next("%")) op = "%"; else return l;
        const r = eval5(ev);
        if (ev) {
          const a = toArith(l), b = toArith(r);
          if (a == null || b == null) throw new ExprErr("non-integer argument");
          if (op !== "*" && b === 0n) throw new ExprErr("division by zero");
          l = { n: op === "*" ? a * b : op === "/" ? a / b : a % b };
        }
      }
    }
    function eval3(ev) {
      let l = eval4(ev);
      for (;;) {
        let op = null;
        if (next("+")) op = "+"; else if (next("-")) op = "-"; else return l;
        const r = eval4(ev);
        if (ev) {
          const a = toArith(l), b = toArith(r);
          if (a == null || b == null) throw new ExprErr("non-integer argument");
          l = { n: op === "+" ? a + b : a - b };
        }
      }
    }
    function eval2(ev) {
      let l = eval3(ev);
      for (;;) {
        let op = null;
        for (const o of ["<", "<=", "=", "==", "!=", ">=", ">"]) if (next(o)) { op = o; break; }
        if (!op) return l;
        const r = eval3(ev);
        let val = false;
        if (ev) {
          const a = toStr(l), b = toStr(r);
          let c;
          if (isInt(a) && isInt(b)) c = cmpInt(a, b);
          else c = G.cmpBytes(G.utf8ToBytes(a), G.utf8ToBytes(b));
          val = op === "<" ? c < 0 : op === "<=" ? c <= 0 : op === "=" || op === "==" ? c === 0 : op === "!=" ? c !== 0 : op === ">=" ? c >= 0 : c > 0;
        }
        l = { n: val ? 1n : 0n };
      }
    }
    function evalAnd(ev) {
      let l = eval2(ev);
      while (next("&")) {
        const r = eval2(ev && !isNull(l));
        if (isNull(l) || isNull(r)) l = { n: 0n };
      }
      return l;
    }
    function evalOr(ev) {
      let l = evalAnd(ev);
      while (next("|")) {
        const r = evalAnd(ev && isNull(l));
        if (isNull(l)) { l = r; if (isNull(l)) l = { n: 0n }; }
      }
      return l;
    }
    const v = evalOr(true);
    if (more()) throw new ExprErr("syntax error: unexpected argument " + q(args[k]));
    return { text: toStr(v), nul: isNull(v) };
  }
  G.register("expr", {
    pkg: "coreutils", summary: "evaluate expressions", ownHelp: true, usage: "expr EXPRESSION\n  or:  expr OPTION",
    description: [
      "Print the value of EXPRESSION to standard output. Each operator and operand must be a separate argument, and shell characters such as * ( ) | & < > must be quoted.",
      "ARG1 | ARG2: ARG1 if it is neither null nor 0, otherwise ARG2. ARG1 & ARG2: ARG1 if neither argument is null or 0, otherwise 0. " +
      "ARG1 < ARG2, <=, =, !=, >=, >: comparisons (numeric when both are integers, otherwise by string). ARG1 + ARG2, -, *, /, %: integer arithmetic. " +
      "STRING : REGEXP anchored pattern match of a basic regular expression; match STRING REGEXP is the same. substr STRING POS LENGTH: substring of STRING, POS counted from 1. " +
      "index STRING CHARS: index in STRING where any CHARS is found, or 0. length STRING: length of STRING. + TOKEN: interpret TOKEN as a string, even if it is a keyword like 'match' or an operator like '/'. ( EXPRESSION ): value of EXPRESSION.",
      "Pattern matches return the string matched between \\( and \\) or null; if \\( and \\) are not used, they return the number of characters matched or 0.",
      "Exit status is 0 if EXPRESSION is neither null nor 0, 1 if EXPRESSION is null or 0, 2 if EXPRESSION is syntactically invalid, and 3 if an error occurred.",
    ],
    flags: { "|": "ARG1 if it is neither null nor 0, otherwise ARG2", "&": "ARG1 if neither argument is null or 0, otherwise 0",
      "<": "ARG1 is less than ARG2", "<=": "ARG1 is less than or equal to ARG2", "=": "ARG1 is equal to ARG2", "!=": "ARG1 is unequal to ARG2",
      ">=": "ARG1 is greater than or equal to ARG2", ">": "ARG1 is greater than ARG2", "+": "arithmetic sum of ARG1 and ARG2",
      "-": "arithmetic difference of ARG1 and ARG2", "*": "arithmetic product of ARG1 and ARG2", "/": "arithmetic quotient of ARG1 divided by ARG2",
      "%": "arithmetic remainder of ARG1 divided by ARG2", ":": "anchored pattern match of REGEXP in STRING",
      "match": "same as STRING : REGEXP", "substr": "substring of STRING, POS counted from 1", "index": "index in STRING where any CHARS is found, or 0",
      "length": "length of STRING" },
    examples: [["expr 3 + 4", "prints 7"], ["expr 6 \\* 7", "the * must be quoted so the shell does not expand it"],
      ["expr length hello", "prints 5"], ["expr abc123 : '[a-z]*'", "prints 3, the length of the match"]],
    seeAlso: ["test", "bc"],
    fn(ctx) {
      let a = ctx.args;
      // like parse_long_options: --help and --version (or a prefix) only as the sole argument
      if (a.length === 1 && /^--./.test(a[0])) {
        const cands = ["help", "version"].filter((x) => x.startsWith(a[0].slice(2)));
        if (cands.length === 1) { ctx.out(cands[0] === "help" ? G.helpText("expr", G.programs.expr) : gnuVersion("expr", "coreutils")); return 0; }
      }
      if (a.length && a[0] === "--") a = a.slice(1);
      if (!a.length) { ctx.err("expr: missing operand\n"); return ctx.usage(null, 2); }
      try {
        const r = exprEval(a);
        ctx.out(r.text + "\n");
        return r.nul ? 1 : 0;
      } catch (e) {
        if (e instanceof ExprErr) { ctx.err("expr: " + e.m + "\n"); return e.st; }
        throw e;
      }
    },
  });

  /* ---------------------------------------------------------------- */
  /* true / false                                                       */
  /* ---------------------------------------------------------------- */
  for (const [nm, st] of [["true", 0], ["false", 1]]) {
    G.register(nm, {
      pkg: "coreutils", summary: st ? "do nothing, unsuccessfully" : "do nothing, successfully", ownHelp: true, usage: nm + " [ignored command line arguments]\n  or:  " + nm + " OPTION",
      description: [st ? "Exit with a status code indicating failure." : "Exit with a status code indicating success.",
        "Your shell may have its own version of " + nm + ", which usually supersedes the version described here."],
      seeAlso: [st ? "true" : "false"],
      fn(ctx) {
        if (ctx.args.length === 1 && ctx.args[0] === "--help") { ctx.out(G.helpText(nm, G.programs[nm])); return st; }
        if (ctx.args.length === 1 && ctx.args[0] === "--version") { ctx.out(gnuVersion(nm, "coreutils")); return st; }
        return st;
      },
    });
  }

  /* ---------------------------------------------------------------- */
  /* sleep                                                              */
  /* ---------------------------------------------------------------- */
  // parse a duration like "1.5", "2m", "inf" -> seconds (Infinity), or null
  function parseDuration(s) {
    const m = /^[ \t]*\+?((?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?|0[xX][0-9a-fA-F]*\.?[0-9a-fA-F]*(?:[pP][+-]?\d+)?|[iI][nN][fF](?:[iI][nN][iI][tT][yY])?)([smhd]?)$/.exec(s);
    if (!m) return null;
    let v = /^inf/i.test(m[1]) ? Infinity : /^0x/i.test(m[1]) ? hexFloat(m[1]) : parseFloat(m[1]);
    if (isNaN(v)) return null;
    v *= { "": 1, s: 1, m: 60, h: 3600, d: 86400 }[m[2]];
    return v;
  }
  function hexFloat(s) {
    const m = /^0x([0-9a-f]*)\.?([0-9a-f]*)(?:p([+-]?\d+))?$/i.exec(s);
    if (!m || (m[1] + m[2]) === "") return NaN;
    let v = parseInt(m[1] || "0", 16);
    for (let i = 0; i < m[2].length; i++) v += parseInt(m[2][i], 16) / Math.pow(16, i + 1);
    return v * Math.pow(2, +(m[3] || 0));
  }
  // advance the virtual clock; a timeout deadline stops the waiting command
  function waitFor(ctx, secs) {
    const sh = ctx.sh;
    const clock = sh && sh.clock;
    const ms = secs === Infinity ? Infinity : Math.round(secs * 1000);
    const dl = sh && sh._sysDeadline;
    if (dl != null && clock && (ms === Infinity || clock.t + ms >= dl)) {
      clock.t = Math.max(clock.t, dl);
      sh._sysTimedOut = true;
      throw G.SIGPIPE;
    }
    if (ms === Infinity) return;
    if (clock) clock.t += ms; else if (ctx.sleep) ctx.sleep(ms);
  }
  G.register("sleep", {
    pkg: "coreutils", summary: "delay for a specified amount of time", usage: "sleep NUMBER[SUFFIX]...\n  or:  sleep OPTION",
    description: ["Pause for NUMBER seconds, where NUMBER is an integer or floating-point. SUFFIX may be 's' for seconds (the default), 'm' for minutes, 'h' for hours or 'd' for days. With two or more arguments, pause for the sum of their values.",
      "In this sandbox time is simulated: sleep moves the terminal's clock forward instead of making you wait."],
    flags: {}, examples: [["sleep 2", "wait two seconds"], ["sleep 1m 30s", "wait a minute and a half"], ["sleep 3; echo done", "wait, then print"]],
    seeAlso: ["timeout", "watch"],
    fn(ctx) {
      const r = ctx.getopt({ short: "", long: {} });
      if (r.error) return ctx.usage(r.error);
      const ops = r.rest;
      if (!ops.length) { ctx.err("sleep: missing operand\n"); return ctx.usage(null); }
      let total = 0, ok = true;
      for (const a of ops) {
        const v = parseDuration(a);
        if (v == null || v < 0) { ctx.err("sleep: invalid time interval " + q(a) + "\n"); ok = false; } else total += v;
      }
      if (!ok) return ctx.usage(null);
      waitFor(ctx, total);
      return 0;
    },
  });

  /* ---------------------------------------------------------------- */
  /* timeout                                                            */
  /* ---------------------------------------------------------------- */
  const SIGS = ["HUP", "INT", "QUIT", "ILL", "TRAP", "ABRT", "BUS", "FPE", "KILL", "USR1", "SEGV", "USR2", "PIPE", "ALRM", "TERM",
    "STKFLT", "CHLD", "CONT", "STOP", "TSTP", "TTIN", "TTOU", "URG", "XCPU", "XFSZ", "VTALRM", "PROF", "WINCH", "IO", "PWR", "SYS"];
  function sigNum(s) {
    if (/^\d+$/.test(s)) { const n = +s; return n >= 0 && n <= 64 ? n : -1; }
    let u = s.toUpperCase().replace(/^SIG/, "");
    if (u === "IOT") u = "ABRT"; if (u === "CLD") u = "CHLD"; if (u === "POLL") u = "IO";
    const k = SIGS.indexOf(u);
    if (k >= 0) return k + 1;
    if (u === "RTMIN") return 34; if (u === "RTMAX") return 64;
    return -1;
  }
  const sigName = (n) => (n >= 1 && n <= 31 ? SIGS[n - 1] : n === 34 ? "RTMIN" : n === 64 ? "RTMAX" : n > 34 && n < 64 ? (n < 50 ? "RTMIN+" + (n - 34) : "RTMAX-" + (64 - n)) : String(n));
  G.register("timeout", {
    pkg: "coreutils", summary: "run a command with a time limit", usage: "timeout [OPTION] DURATION COMMAND [ARG]...\n  or:  timeout [OPTION]",
    description: ["Start COMMAND, and kill it if still running after DURATION. DURATION is a floating point number with an optional suffix: 's' for seconds (the default), 'm' for minutes, 'h' for hours or 'd' for days. A duration of 0 disables the associated timeout.",
      "Upon timeout, send the TERM signal to COMMAND, if no other SIGNAL specified. Exit status: 124 if COMMAND times out and --preserve-status is not specified, 125 if the timeout command itself fails, 126 if COMMAND is found but cannot be invoked, 127 if COMMAND cannot be found, and otherwise the exit status of COMMAND.",
      "In this sandbox time is simulated: a command times out when its sleeps (or its output) would pass the deadline."],
    flags: { "--preserve-status": "exit with the same status as COMMAND, even when the command times out",
      "--foreground": "when not running timeout directly from a shell prompt, allow COMMAND to read from the TTY and get TTY signals; in this mode, children of COMMAND will not be timed out",
      "-k": "also send a KILL signal if COMMAND is still running this long after the initial signal was sent", "--kill-after=DURATION": "also send a KILL signal if COMMAND is still running this long after the initial signal was sent",
      "-p": "exit with the same status as COMMAND, even when the command times out",
      "-s": "specify the signal to be sent on timeout; SIGNAL may be a name like 'HUP' or a number", "--signal=SIGNAL": "specify the signal to be sent on timeout; SIGNAL may be a name like 'HUP' or a number",
      "-f": "allow COMMAND to read from the TTY and get TTY signals (same as --foreground)",
      "-v": "diagnose to stderr any signal sent upon timeout", "--verbose": "diagnose to stderr any signal sent upon timeout" },
    examples: [["timeout 2 sleep 10; echo $?", "prints 124: sleep was stopped after two seconds"], ["timeout -s KILL 1m long-job", "kill long-job after a minute"]],
    seeAlso: ["sleep", "kill"],
    fn(ctx) {
      const r = ctx.getopt({ short: "fk:ps:v", long: { foreground: "f", "kill-after": "k", "preserve-status": "p", signal: "s", verbose: "v" }, permute: false });
      if (r.error) return ctx.usage(r.error, EXIT_CANCELED);
      let sig = 15;
      if (r.opts.s != null) {
        sig = sigNum(r.opts.s);
        if (sig < 0) { ctx.err("timeout: " + q(r.opts.s) + ": invalid signal\n"); return ctx.usage(null, EXIT_CANCELED); }
      }
      if (r.opts.k != null && parseDuration(r.opts.k) == null) { ctx.err("timeout: invalid time interval " + q(r.opts.k) + "\n"); return ctx.usage(null, EXIT_CANCELED); }
      if (r.rest.length < 2) return ctx.usage(null, EXIT_CANCELED);
      const dur = parseDuration(r.rest[0]);
      if (dur == null || dur < 0) { ctx.err("timeout: invalid time interval " + q(r.rest[0]) + "\n"); return ctx.usage(null, EXIT_CANCELED); }
      const argv = r.rest.slice(1);
      const sh = ctx.sh;
      const prevDl = sh._sysDeadline, prevTO = sh._sysTimedOut;
      const t0 = sh.clock.t;
      const dl = dur > 0 && dur !== Infinity ? t0 + Math.round(dur * 1000) : null;
      if (dl != null && (prevDl == null || dl < prevDl)) sh._sysDeadline = dl;
      sh._sysTimedOut = false;
      let res;
      let outN = 0;
      const outSink = { tty: ctx.tty, write: (s) => { outN += String(s).length; ctx.out(s); } };
      try {
        res = execProgram(ctx, argv, { out: outSink });
      } catch (e) {
        if (e !== G.SIGPIPE) throw e;
        if (sh._sysTimedOut && sh._sysDeadline === dl) res = { status: 128 + sig };
        else {
          // the output limit stopped a command that writes forever: in a pipe that is
          // SIGPIPE, as on a real system; to the terminal or a file it means the time ran out
          const o1 = ctx.io && ctx.io.fds[1];
          if (dl == null || (o1 && o1.full && !o1.tty)) throw e;
          sh._sysTimedOut = true;
          sh._sysDeadline = dl;
          sh.clock.t = Math.max(sh.clock.t, dl);
          res = { status: 128 + sig };
        }
      } finally {
        var timedOut = sh._sysTimedOut && sh._sysDeadline === dl;
        sh._sysDeadline = prevDl;
        sh._sysTimedOut = prevTO || (sh._sysTimedOut && !timedOut);
      }
      if (res.code) return execFailed(ctx, res, argv[0], "quote");
      // a command that wrote until the output cap was "running forever"
      if (!timedOut && dl != null && res.status === 141 && outN >= G.PIPE_CAP - 1) { timedOut = true; sh.clock.t = Math.max(sh.clock.t, dl); }
      if (timedOut) {
        if (r.opts.v) ctx.err("timeout: sending signal " + sigName(sig) + " to command " + q(argv[0]) + "\n");
        // timeout signals its whole process group; KILL cannot be caught, so timeout dies too
        if (sig === 9 && !r.opts.f) return 137;
        return r.opts.p ? 128 + (sig === 0 ? 0 : sig) : 124;
      }
      return res.status;
    },
  });

  /* ---------------------------------------------------------------- */
  /* env, printenv                                                      */
  /* ---------------------------------------------------------------- */
  function splitS(ctx, str) {
    // env -S: split a string into arguments (quotes, backslashes, ${VAR})
    const out = [];
    let cur = null, i = 0;
    const push = () => { if (cur != null) out.push(cur); cur = null; };
    while (i < str.length) {
      const c = str[i];
      if (/[ \t\n\v\f\r]/.test(c)) { push(); i++; continue; }
      if (c === "#" && cur == null) break;
      if (c === "'") {
        const e = str.indexOf("'", i + 1);
        if (e < 0) throw new ExprErr("no terminating quote in -S string", EXIT_CANCELED);
        cur = (cur || "") + str.slice(i + 1, e).replace(/\\([\\'])/g, "$1");
        i = e + 1;
        continue;
      }
      if (c === '"') {
        let j = i + 1, s = "";
        for (;;) {
          if (j >= str.length) throw new ExprErr("no terminating quote in -S string", EXIT_CANCELED);
          const d = str[j];
          if (d === '"') break;
          if (d === "\\") {
            const n = str[j + 1];
            const map = { '"': '"', "#": "#", $: "$", _: " ", "\\": "\\", "'": "'", c: null, f: "\f", n: "\n", r: "\r", t: "\t", v: "\v" };
            if (n === undefined) throw new ExprErr("invalid backslash at end of string in -S", EXIT_CANCELED);
            if (!(n in map)) throw new ExprErr("invalid sequence '\\" + n + "' in -S", EXIT_CANCELED);
            s += map[n] == null ? "" : map[n];
            j += 2;
            continue;
          }
          if (d === "$") {
            const e = str[j + 1] === "{" ? str.indexOf("}", j) : -1;
            const name = e < 0 ? null : str.slice(j + 2, e);
            if (!name || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) throw new ExprErr("only ${VARNAME} expansion is supported, error at: " + str.slice(j), EXIT_CANCELED);
            s += ctx.env[name] || "";
            j = e + 1;
            continue;
          }
          s += d;
          j++;
        }
        cur = (cur || "") + s;
        i = j + 1;
        continue;
      }
      if (c === "\\") {
        const n = str[i + 1];
        const map = { '"': '"', "#": "#", $: "$", _: null, "\\": "\\", "'": "'", c: "", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v" };
        if (n === undefined) throw new ExprErr("invalid backslash at end of string in -S", EXIT_CANCELED);
        if (!(n in map)) throw new ExprErr("invalid sequence '\\" + n + "' in -S", EXIT_CANCELED);
        if (n === "_") push(); else if (n === "c") { push(); break; } else cur = (cur || "") + map[n];
        i += 2;
        continue;
      }
      if (c === "$") {
        const e = str[i + 1] === "{" ? str.indexOf("}", i) : -1;
        const name = e < 0 ? null : str.slice(i + 2, e);
        if (!name || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) throw new ExprErr("only ${VARNAME} expansion is supported, error at: " + str.slice(i), EXIT_CANCELED);
        cur = (cur || "") + (ctx.env[name] || "");
        i = e + 1;
        continue;
      }
      cur = (cur || "") + c;
      i++;
    }
    push();
    return out;
  }
  function printEnv(ctx, env, nul) {
    let s = "";
    for (const k of Object.keys(env)) s += k + "=" + env[k] + (nul ? "\0" : "\n");
    ctx.out(s);
  }
  G.register("env", {
    pkg: "coreutils", summary: "run a program in a modified environment", usage: "env [OPTION]... [-] [NAME=VALUE]... [COMMAND [ARG]...]",
    description: ["Set each NAME to VALUE in the environment and run COMMAND. With no COMMAND, print the resulting environment.",
      "A mere - implies -i. Exit status: 125 if env itself fails, 126 if COMMAND is found but cannot be invoked, 127 if COMMAND cannot be found, otherwise the exit status of COMMAND."],
    flags: { "-a": "pass ARG as the zeroth argument of COMMAND", "--argv0=ARG": "pass ARG as the zeroth argument of COMMAND",
      "-i": "start with an empty environment", "--ignore-environment": "start with an empty environment",
      "-0": "end each output line with NUL, not newline", "--null": "end each output line with NUL, not newline",
      "-u": "remove variable from the environment", "--unset=NAME": "remove variable from the environment",
      "-C": "change working directory to DIR", "--chdir=DIR": "change working directory to DIR",
      "-S": "process and split S into separate arguments; used to pass multiple arguments on shebang lines", "--split-string=S": "process and split S into separate arguments; used to pass multiple arguments on shebang lines",
      "-v": "print verbose information for each processing step", "--debug": "print verbose information for each processing step",
      "--block-signal[=SIG]": "block delivery of SIG signal(s) to COMMAND", "--default-signal[=SIG]": "reset handling of SIG signal(s) to the default",
      "--ignore-signal[=SIG]": "set handling of SIG signal(s) to do nothing", "--list-signal-handling": "list non default signal handling to standard error" },
    examples: [["env", "print the environment"], ["env -i PATH=/usr/bin printenv", "run printenv with only PATH set"],
      ["env -u HOME bash -c 'echo ${HOME:-unset}'", "run a command without HOME"], ["env -C /tmp pwd", "run pwd in /tmp"]],
    seeAlso: ["printenv", "export"],
    fn(ctx) {
      let args = ctx.args.slice();
      // -S splits its argument into more arguments, then option parsing restarts
      const spec = { short: "a:C:iS:u:v0", long: { argv0: "a", chdir: "C", "ignore-environment": "i", "split-string": "S", unset: "u", debug: "v", null: "0",
        "block-signal": "block-signal::", "default-signal": "default-signal::", "ignore-signal": "ignore-signal::", "list-signal-handling": "list-signal-handling" }, permute: false };
      let r;
      for (let guard = 0; guard < 20; guard++) {
        r = G.getopt(args, spec);
        if (r.error) return ctx.usage(r.error, EXIT_CANCELED);
        const sIdx = r.order.findIndex(([k]) => k === "S");
        if (sIdx < 0) break;
        // rebuild: options before -S, split words, the rest
        let consumed = 0, seen = 0;
        for (; consumed < args.length; consumed++) {
          const a = args[consumed];
          if (a === "-S" || a === "--split-string" || /^--split-string=|^--sp/.test(a) && a.indexOf("=") >= 0 || /^-[^-]*S/.test(a)) {
            if (seen++ === 0) break;
          }
        }
        const a = args[consumed];
        let val, skip = 1, before = [];
        const m = /^-([^-]*?)S(.*)$/.exec(a);
        if (m && !a.startsWith("--")) { before = m[1] ? ["-" + m[1]] : []; if (m[2] !== "") val = m[2]; else { val = args[consumed + 1]; skip = 2; } } else if (a.indexOf("=") >= 0) val = a.slice(a.indexOf("=") + 1); else { val = args[consumed + 1]; skip = 2; }
        let words;
        try { words = splitS(ctx, val); } catch (e) { if (e instanceof ExprErr) { ctx.err("env: " + e.m + "\n"); return EXIT_CANCELED; } throw e; }
        args = args.slice(0, consumed).concat(before, words, args.slice(consumed + skip));
      }
      const o = r.opts;
      // signal options: accepted and checked, but the sandbox has no real signals to change
      for (const key of ["block-signal", "default-signal", "ignore-signal"]) {
        for (const v of r.lists[key] || []) {
          for (const nm of v === "" ? [] : v.split(",")) {
            const n = sigNum(nm);
            if (n < 1 || n > 64) return ctx.usage(q(nm) + ": invalid signal", EXIT_CANCELED);
            if (key !== "block-signal" && (n === 9 || n === 19)) { ctx.err("env: failed to set signal action for signal " + n + ": Invalid argument\n"); return EXIT_CANCELED; }
          }
        }
      }
      let rest = r.rest;
      let ignore = !!o.i;
      if (rest[0] === "-") { ignore = true; rest = rest.slice(1); }
      const env = ignore ? {} : startEnv(ctx);
      if (ignore && ctx.sh) ctx.sh._sysExec = null;
      for (const u of r.lists.u || []) {
        if (u === "" || u.indexOf("=") >= 0) { ctx.err("env: cannot unset " + q(u) + ": Invalid argument\n"); return EXIT_CANCELED; }
        delete env[u];
      }
      let k = 0;
      for (; k < rest.length && rest[k].indexOf("=") >= 0; k++) {
        const e = rest[k].indexOf("=");
        delete env[rest[k].slice(0, e)];
        env[rest[k].slice(0, e)] = rest[k].slice(e + 1);
      }
      const cmd = rest.slice(k);
      if (o["0"] && cmd.length) { ctx.err("env: cannot specify --null (-0) with command\n"); return ctx.usage(null, EXIT_CANCELED); }
      if (o.C != null && !cmd.length) { ctx.err("env: must specify command with --chdir (-C)\n"); return ctx.usage(null, EXIT_CANCELED); }
      if (o.v) {
        if (ignore) ctx.err("cleaning environ\n");
        for (const u of r.lists.u || []) ctx.err("unset:    " + u + "\n");
        for (const a of rest.slice(0, k)) ctx.err("setenv:   " + a + "\n");
      }
      if (!cmd.length) { printEnv(ctx, env, !!o["0"]); return 0; }
      if (o.C != null) {
        const st = statOrNull(ctx.fs, o.C);
        if (!st || st.type !== "dir") { ctx.err("env: cannot change directory to " + qa(o.C) + ": " + (st ? "Not a directory" : "No such file or directory") + "\n"); return EXIT_CANCELED; }
        if (o.v) ctx.err("chdir:    " + qa(o.C) + "\n");
      }
      const argv = cmd.slice();
      if (o.a != null) { if (o.v) ctx.err("argv0:     " + qa(o.a) + "\n"); }
      if (o.v) { ctx.err("executing: " + cmd[0] + "\n"); argv.forEach((x, i) => ctx.err("   arg[" + i + "]= " + q(i === 0 && o.a != null ? o.a : x) + "\n")); }
      const res = execProgram(ctx, argv, { env, cwd: o.C != null ? o.C : null });
      if (res.code) {
        ctx.err("env: " + q(cmd[0]) + ": " + G.strerror(res.code) + "\n");
        if (res.code === "ENOENT" && /[ \t\n\v\f\r]/.test(cmd[0])) ctx.err("env: use -[v]S to pass options in shebang lines\n");
        return res.status;
      }
      return res.status;
    },
  });
  G.register("printenv", {
    pkg: "coreutils", summary: "print all or part of environment", usage: "printenv [OPTION]... [VARIABLE]...",
    description: ["Print the values of the specified environment VARIABLE(s). If no VARIABLE is specified, print name and value pairs for them all.",
      "Exit status is 0 if every VARIABLE is set, otherwise 1. Your shell may have its own version of printenv."],
    flags: { "-0": "end each output line with NUL, not newline", "--null": "end each output line with NUL, not newline" },
    examples: [["printenv HOME", "print the value of HOME"], ["printenv | sort", "every exported variable, sorted"]],
    seeAlso: ["env", "export", "set"],
    fn(ctx) {
      const r = ctx.getopt({ short: "0", long: { null: "0" }, permute: false });
      if (r.error) return ctx.usage(r.error, 2);
      const env = startEnv(ctx);
      const nul = !!r.opts["0"];
      if (!r.rest.length) { printEnv(ctx, env, nul); return 0; }
      let matches = 0;
      for (const v of r.rest) {
        if (v.indexOf("=") >= 0) continue;
        if (Object.prototype.hasOwnProperty.call(env, v)) { ctx.out(env[v] + (nul ? "\0" : "\n")); matches++; }
      }
      return matches === r.rest.length ? 0 : 1;
    },
  });

  /* ---------------------------------------------------------------- */
  /* nice, nohup, stdbuf, chroot, chcon, runcon                          */
  /* ---------------------------------------------------------------- */
  G.register("nice", {
    pkg: "coreutils", summary: "run a program with modified scheduling priority", usage: "nice [OPTION] [COMMAND [ARG]...]",
    description: ["Run COMMAND with an adjusted niceness, which affects process scheduling. With no COMMAND, print the current niceness. Niceness values range from -20 (most favorable to the process) to 19 (least favorable to the process).",
      "Only root may lower the niceness (raise the priority). The default adjustment is 10."],
    flags: { "-n": "add integer N to the niceness (default 10)", "--adjustment=N": "add integer N to the niceness (default 10)" },
    examples: [["nice", "print the current niceness (0)"], ["nice -n 10 sort big.txt", "sort at a lower priority"]],
    seeAlso: ["renice", "ps"],
    fn(ctx) {
      const a = ctx.args;
      let adj = null, i = 0;
      for (; i < a.length; i++) {
        const s = a[i];
        if (/^-[0-9]+$/.test(s) || /^-[+-][0-9]+$/.test(s)) { adj = s.slice(1); continue; }
        if (s === "--") { i++; break; }
        if (s === "-n" || s === "--adjustment" || /^--a(d(j(u(s(t(m(e(n(t)?)?)?)?)?)?)?)?)?$/.test(s)) {
          if (i + 1 >= a.length) return ctx.usage(s === "-n" ? "option requires an argument -- 'n'" : "option '--adjustment' requires an argument", EXIT_CANCELED);
          adj = a[++i];
          continue;
        }
        let m;
        if ((m = /^-n(.+)$/.exec(s))) { adj = m[1]; continue; }
        if ((m = /^--a[a-z]*=(.*)$/.exec(s)) && "--adjustment".startsWith(s.slice(0, s.indexOf("=")))) { adj = m[1]; continue; }
        if (/^--./.test(s)) return ctx.usage("unrecognized option '" + s + "'", EXIT_CANCELED);
        if (/^-./.test(s)) return ctx.usage("invalid option -- '" + s[1] + "'", EXIT_CANCELED);
        break;
      }
      const cmd = a.slice(i);
      const cur = ctx.sh._sysNice || 0;
      let inc = 10;
      if (adj != null) {
        if (!/^[+-]?[0-9]+$/.test(adj.trim())) { ctx.err("nice: invalid adjustment " + q(adj) + "\n"); return EXIT_CANCELED; }
        inc = parseInt(adj, 10);
      }
      if (!cmd.length) {
        if (adj != null) { ctx.err("nice: a command must be given with an adjustment\n"); return ctx.usage(null, EXIT_CANCELED); }
        ctx.out(cur + "\n");
        return 0;
      }
      let target = Math.max(-20, Math.min(19, cur + inc));
      if (target < cur && ctx.user.uid !== 0) { ctx.err("nice: cannot set niceness: Permission denied\n"); target = cur; }
      const sh = ctx.sh;
      const saved = sh._sysNice;
      sh._sysNice = target;
      let res;
      try { res = execProgram(ctx, cmd); } finally { sh._sysNice = saved; }
      if (res.code) { ctx.err("nice: " + q(cmd[0]) + ": " + G.strerror(res.code) + "\n"); return res.status; }
      return res.status;
    },
  });
  G.register("nohup", {
    pkg: "coreutils", summary: "run a command immune to hangups, with output to a non-tty", ownHelp: true,
    usage: "nohup COMMAND [ARG]...\n  or:  nohup OPTION",
    description: ["Run COMMAND, ignoring hangup signals, so it keeps running after you log out.",
      "If standard input is a terminal, redirect it from an unreadable file. If standard output is a terminal, append output to 'nohup.out' if possible, '$HOME/nohup.out' otherwise. If standard error is a terminal, redirect it to standard output. To save output to FILE, use 'nohup COMMAND > FILE'."],
    flags: {}, examples: [["nohup ./backup.sh &", "start backup.sh so it survives the end of the session; output goes to nohup.out"]],
    seeAlso: ["bg", "disown"],
    fn(ctx) {
      const a = ctx.args;
      if (a[0] === "--help") { ctx.out(G.helpText("nohup", G.programs.nohup)); return 0; }
      if (a[0] === "--version") { ctx.out(gnuVersion("nohup", "coreutils")); return 0; }
      let i = 0;
      if (a[0] === "--") i = 1;
      else if (a[0] && /^-./.test(a[0])) return ctx.usage(/^--/.test(a[0]) ? "unrecognized option '" + a[0] + "'" : "invalid option -- '" + a[0][1] + "'", EXIT_CANCELED);
      const cmd = a.slice(i);
      if (!cmd.length) { ctx.err("nohup: missing operand\n"); return ctx.usage(null, EXIT_CANCELED); }
      const io = ctx.io || { fds: [] };
      const inTTY = !!ctx.stdinTTY, outTTY = !!ctx.tty, errTTY = !!(io.fds[2] && io.fds[2].tty);
      const fs = ctx.fs;
      if (inTTY && !outTTY && !errTTY) ctx.err("nohup: ignoring input\n");
      let outSink = null;
      if (outTTY) {
        let file = "nohup.out";
        const tryOpen = (p) => { try { fs.write(p, "", { append: true, mode: 0o600 }); return true; } catch (e) { if (e instanceof G.FsError) return e; throw e; } };
        let e1 = tryOpen(file);
        if (e1 !== true) {
          const home = ctx.env.HOME;
          const e2 = home ? tryOpen(home.replace(/\/+$/, "") + "/nohup.out") : null;
          if (e2 !== true) {
            ctx.err("nohup: failed to open " + qa(file) + ": " + e1.message + "\n");
            if (home) ctx.err("nohup: failed to open " + qa(home.replace(/\/+$/, "") + "/nohup.out") + ": " + e2.message + "\n");
            return EXIT_CANCELED;
          }
          file = home.replace(/\/+$/, "") + "/nohup.out";
        }
        ctx.err("nohup: " + (inTTY ? "ignoring input and appending output to " : "appending output to ") + qa(file) + "\n");
        outSink = { tty: false, write: (s) => fs.write(file, s, { append: true }) };
      }
      let errSink = null;
      if (errTTY) {
        if (!outTTY) ctx.err("nohup: " + (inTTY ? "ignoring input and redirecting standard error to standard output" : "redirecting standard error to standard output") + "\n");
        errSink = outSink || { tty: false, write: (s) => ctx.out(s) };
      }
      const res = execProgram(ctx, cmd, { out: outSink || undefined, err: errSink || undefined, stdin: inTTY ? "" : undefined });
      if (res.code) return execFailed(ctx, res, cmd[0], "quoteaf");
      return res.status;
    },
  });
  G.register("stdbuf", {
    pkg: "coreutils", summary: "run a command with modified buffering for its standard streams",
    usage: "stdbuf OPTION... COMMAND",
    description: ["Run COMMAND, with modified buffering operations for its standard streams. MODE 'L' means line buffered (not valid for standard input), '0' means unbuffered, and a size like 64K means fully buffered with a buffer of that size.",
      "In this sandbox, commands always pass complete output from one stage to the next, so stdbuf runs COMMAND unchanged."],
    flags: { "-i": "adjust standard input stream buffering", "--input=MODE": "adjust standard input stream buffering",
      "-o": "adjust standard output stream buffering", "--output=MODE": "adjust standard output stream buffering",
      "-e": "adjust standard error stream buffering", "--error=MODE": "adjust standard error stream buffering" },
    examples: [["tail -f log | stdbuf -oL grep error", "line-buffer grep's output so lines appear as they match"]],
    seeAlso: ["tee"],
    fn(ctx) {
      const r = ctx.getopt({ short: "i:o:e:", long: { input: "i", output: "o", error: "e" }, permute: false });
      if (r.error) return ctx.usage(r.error, EXIT_CANCELED);
      for (const [k, v] of r.order) {
        if (k === "i" && v === "L") { ctx.err("stdbuf: line buffering standard input is meaningless\n"); return ctx.usage(null, EXIT_CANCELED); }
        if (v !== "L" && !/^[0-9]+([KMGTPEZYRQ]i?B?|[kbcwB])?$/.test(v)) { ctx.err("stdbuf: invalid mode " + q(v) + "\n"); return EXIT_CANCELED; }
      }
      if (!r.rest.length) { ctx.err("stdbuf: missing operand\n"); return ctx.usage(null, EXIT_CANCELED); }
      if (!r.order.length) { ctx.err("stdbuf: you must specify a buffering mode option\n"); return ctx.usage(null, EXIT_CANCELED); }
      const res = execProgram(ctx, r.rest);
      if (res.code) return execFailed(ctx, res, r.rest[0], "quote");
      return res.status;
    },
  });
  G.register("chroot", {
    pkg: "coreutils", summary: "run command or interactive shell with special root directory",
    usage: "chroot [OPTION]... NEWROOT [COMMAND [ARG]...]\n  or:  chroot OPTION",
    description: ["Run COMMAND with root directory set to NEWROOT. If no command is given, run '\"$SHELL\" -i' (default: '/bin/sh -i').",
      "Changing the root directory needs root privileges; the learner account gets 'Operation not permitted'."],
    flags: { "--groups=G_LIST": "specify supplementary groups as g1,g2,..,gN", "--userspec=USER:GROUP": "specify user and group (ID or name) to use",
      "--skip-chdir": "do not change working directory to '/'" },
    examples: [["sudo chroot /mnt/sysroot /bin/bash", "start a shell inside another system's files (as root)"]],
    seeAlso: ["chdir"],
    fn(ctx) {
      const r = ctx.getopt({ short: "", long: { groups: "groups:", userspec: "userspec:", "skip-chdir": "skip-chdir" }, permute: false });
      if (r.error) return ctx.usage(r.error, EXIT_CANCELED);
      if (!r.rest.length) { ctx.err("chroot: missing operand\n"); return ctx.usage(null, EXIT_CANCELED); }
      const root = r.rest[0];
      let real = null;
      try { real = ctx.fs.realpath(root); } catch (e) { if (!(e instanceof G.FsError)) throw e; }
      if (r.opts["skip-chdir"] && real !== "/") { ctx.err("chroot: option --skip-chdir only permitted if NEWROOT is old " + qa("/") + "\n"); return ctx.usage(null, EXIT_CANCELED); }
      const st = statOrNull(ctx.fs, root);
      let err = !st ? "No such file or directory" : st.type !== "dir" ? "Not a directory" : ctx.user.uid !== 0 ? "Operation not permitted" : null;
      if (err) { ctx.err("chroot: cannot change root directory to " + qa(root) + ": " + err + "\n"); return EXIT_CANCELED; }
      ctx.err("chroot: this sandbox cannot switch to a different root directory\n");
      return EXIT_CANCELED;
    },
  });
  G.register("chcon", {
    pkg: "coreutils", summary: "change file security context",
    usage: "chcon [OPTION]... CONTEXT FILE...\n  or:  chcon [OPTION]... [-u USER] [-r ROLE] [-l RANGE] [-t TYPE] FILE...\n  or:  chcon [OPTION]... --reference=RFILE FILE...",
    description: ["Change the SELinux security context of each FILE to CONTEXT. With --reference, change the security context of each FILE to that of RFILE.",
      "This sandbox behaves like a system without SELinux: files have no security label, so chcon reports what GNU chcon reports on such a system."],
    flags: { "--dereference": "affect the referent of each symbolic link (this is the default), rather than the symbolic link itself",
      "-h": "affect symbolic links instead of any referenced file", "--no-dereference": "affect symbolic links instead of any referenced file",
      "-u": "set user USER in the target security context", "--user=USER": "set user USER in the target security context",
      "-r": "set role ROLE in the target security context", "--role=ROLE": "set role ROLE in the target security context",
      "-t": "set type TYPE in the target security context", "--type=TYPE": "set type TYPE in the target security context",
      "-l": "set range RANGE in the target security context", "--range=RANGE": "set range RANGE in the target security context",
      "--no-preserve-root": "do not treat '/' specially (the default)", "--preserve-root": "fail to operate recursively on '/'",
      "--reference=RFILE": "use RFILE's security context rather than specifying a CONTEXT value",
      "-R": "operate on files and directories recursively", "--recursive": "operate on files and directories recursively",
      "-v": "output a diagnostic for every file processed", "--verbose": "output a diagnostic for every file processed",
      "-H": "if a command line argument is a symbolic link to a directory, traverse it", "-L": "traverse every symbolic link to a directory encountered",
      "-P": "do not traverse any symbolic links (default)" },
    examples: [["chcon -t httpd_sys_content_t index.html", "label a file for the web server (on an SELinux system)"]],
    seeAlso: ["runcon", "ls", "id"],
    fn(ctx) {
      const r = ctx.getopt({ short: "HLPRhvu:r:t:l:", long: { dereference: "dereference", "no-dereference": "h", user: "u", role: "r", type: "t", range: "l",
        "no-preserve-root": "no-preserve-root", "preserve-root": "preserve-root", reference: "reference:", recursive: "R", verbose: "v" } });
      if (r.error) return ctx.usage(r.error);
      const o = r.opts;
      let physical = true, deref = -1;
      for (const [k] of r.order) {
        if (k === "H" || k === "L") physical = false; else if (k === "P") physical = true;
        else if (k === "h") deref = 0; else if (k === "dereference") deref = 1;
      }
      if (o.R && physical && deref === 1) { ctx.err("chcon: -R --dereference requires either -H or -L\n"); return 1; }
      if (o.R && !physical && deref === 0) { ctx.err("chcon: -R -h requires -P\n"); return 1; }
      const component = o.u != null || o.r != null || o.t != null || o.l != null;
      const rest = r.rest;
      if (rest.length < (o.reference != null || component ? 1 : 2)) {
        if (!rest.length) ctx.err("chcon: missing operand\n"); else ctx.err("chcon: missing operand after " + q(rest[rest.length - 1]) + "\n");
        return ctx.usage(null);
      }
      if (o.reference != null) {
        const st = statOrNull(ctx.fs, o.reference);
        ctx.err("chcon: failed to get security context of " + qa(o.reference) + ": " + (st ? "No data available" : "No such file or directory") + "\n");
        return 1;
      }
      let context = null, files = rest;
      if (!component) { context = rest[0]; files = rest.slice(1); }
      let ok = true;
      for (const f of files) {
        let st = null;
        try { st = ctx.fs.lstat(f); } catch (e) { if (!(e instanceof G.FsError)) throw e; ctx.err("chcon: cannot access " + qa(f) + ": " + e.message + "\n"); ok = false; continue; }
        void st;
        if (o.v) ctx.out("changing security context of " + qa(f) + "\n");
        if (context == null) ctx.err("chcon: can't apply partial context to unlabeled file " + qa(f) + "\n");
        else ctx.err("chcon: failed to change context of " + qa(f) + " to " + q(context) + ": Operation not supported\n");
        ok = false;
      }
      return ok ? 0 : 1;
    },
  });
  G.register("runcon", {
    pkg: "coreutils", summary: "run command with specified security context",
    usage: "runcon CONTEXT COMMAND [args]\n  or:  runcon [ -c ] [-u USER] [-r ROLE] [-t TYPE] [-l RANGE] COMMAND [args]",
    description: ["Run a program in a different SELinux security context. With neither CONTEXT nor COMMAND, print the current security context.",
      "This sandbox behaves like a system without SELinux, so runcon can only report that SELinux is not available."],
    flags: { "-c": "compute process transition context before modifying", "--compute": "compute process transition context before modifying",
      "-t": "type (for same role as parent)", "--type=TYPE": "type (for same role as parent)", "-u": "user identity", "--user=USER": "user identity",
      "-r": "role", "--role=ROLE": "role", "-l": "levelrange", "--range=RANGE": "levelrange" },
    examples: [["runcon -t unconfined_t ./prog", "run prog with another SELinux type (on an SELinux system)"]],
    seeAlso: ["chcon", "id"],
    fn(ctx) {
      const r = ctx.getopt({ short: "r:t:u:l:c", long: { role: "r", type: "t", user: "u", range: "l", compute: "c" }, permute: false });
      if (r.error) return ctx.usage(r.error, EXIT_CANCELED);
      for (const [k, nm] of [["r", "roles"], ["t", "types"], ["u", "users"], ["l", "levelranges"]]) {
        if ((r.lists[k] || []).length > 1) { ctx.err("runcon: multiple " + nm + "\n"); return EXIT_CANCELED; }
      }
      const any = r.opts.r != null || r.opts.t != null || r.opts.u != null || r.opts.l != null || r.opts.c;
      if (!r.rest.length) { ctx.err("runcon: failed to get current context: Invalid argument\n"); return EXIT_CANCELED; }
      let rest = r.rest;
      if (!any) {
        if (!rest.length) { ctx.err("runcon: you must specify -c, -t, -u, -l, -r, or context\n"); return ctx.usage(null, EXIT_CANCELED); }
        rest = rest.slice(1);
      }
      if (!rest.length) { ctx.err("runcon: no command specified\n"); return ctx.usage(null, EXIT_CANCELED); }
      ctx.err("runcon: runcon may be used only on a SELinux kernel\n");
      return EXIT_CANCELED;
    },
  });

  /* ---------------------------------------------------------------- */
  /* Who am I: id, whoami, logname, groups, users, who, pinky, tty       */
  /* ---------------------------------------------------------------- */
  function userGroups(fs, name, primary) {
    const out = [primary];
    for (const g of fs.groups()) if (g.members.indexOf(name) >= 0 && out.indexOf(g.gid) < 0) out.push(g.gid);
    return out;
  }
  function findUser(fs, spec) {
    const users = fs.users();
    let u = users.find((x) => x.name === spec);
    if (!u && /^\+?\d+$/.test(spec)) u = users.find((x) => x.uid === +spec.replace(/^\+/, ""));
    return u || null;
  }
  const gname = (fs, gid) => { const g = fs.groups().find((x) => x.gid === gid); return g ? g.name : null; };
  const uname0 = (fs, uid) => { const u = fs.users().find((x) => x.uid === uid); return u ? u.name : null; };
  G.register("id", {
    pkg: "coreutils", summary: "print real and effective user and group IDs", usage: "id [OPTION]... [USER]...",
    description: ["Print user and group information for each specified USER, or (when USER omitted) for the current process.",
      "This sandbox is not SELinux-enabled, so id prints no context= part and -Z is an error."],
    flags: { "-a": "ignore, for compatibility with other versions", "-Z": "print only the security context of the process",
      "--context": "print only the security context of the process", "-g": "print only the effective group ID", "--group": "print only the effective group ID",
      "-G": "print all group IDs", "--groups": "print all group IDs", "-n": "print a name instead of a number, for -u, -g or -G", "--name": "print a name instead of a number, for -u, -g or -G",
      "-r": "print the real ID instead of the effective ID, with -u, -g or -G", "--real": "print the real ID instead of the effective ID, with -u, -g or -G",
      "-u": "print only the effective user ID", "--user": "print only the effective user ID",
      "-z": "delimit entries with NUL characters, not whitespace; not permitted in default format", "--zero": "delimit entries with NUL characters, not whitespace; not permitted in default format" },
    examples: [["id", "your user ID, group ID and groups"], ["id -un", "just your user name"], ["id root", "the IDs of the root account"]],
    seeAlso: ["whoami", "groups", "who"],
    fn(ctx) {
      const r = ctx.getopt({ short: "agnruzGZ", long: { context: "Z", group: "g", groups: "G", name: "n", real: "r", user: "u", zero: "z" } });
      if (r.error) return ctx.usage(r.error);
      const o = r.opts, fs = ctx.fs;
      if (o.Z) { ctx.err("id: --context (-Z) works only on an SELinux-enabled kernel\n"); return 1; }
      if ((o.u ? 1 : 0) + (o.g ? 1 : 0) + (o.G ? 1 : 0) > 1) { ctx.err("id: cannot print \"only\" of more than one choice\n"); return 1; }
      const def = !(o.u || o.g || o.G);
      if (def && (o.r || o.n)) { ctx.err("id: printing only names or real IDs requires -u, -g, or -G\n"); return 1; }
      if (def && o.z) { ctx.err("id: option --zero not permitted in default format\n"); return 1; }
      const targets = [];
      let ok = true;
      if (!r.rest.length) targets.push({ uid: ctx.user.uid, gid: ctx.user.gid, groups: ctx.user.groups && ctx.user.groups.length ? ctx.user.groups.slice() : [ctx.user.gid], name: null });
      for (const spec of r.rest) {
        const u = spec === "" ? null : findUser(fs, spec);
        if (!u) { ctx.err("id: " + q(spec) + ": no such user" + (spec === "" ? ": No such file or directory" : "") + "\n"); ok = false; continue; }
        targets.push({ uid: u.uid, gid: u.gid, groups: userGroups(fs, u.name, u.gid), name: u.name });
      }
      const sep = o.z ? "\0" : " ";
      for (const t of targets) {
        if (o.u) { ctx.out((o.n ? uname0(fs, t.uid) || String(t.uid) : String(t.uid)) + (o.z ? "\0" : "\n")); continue; }
        if (o.g) { ctx.out((o.n ? gname(fs, t.gid) || String(t.gid) : String(t.gid)) + (o.z ? "\0" : "\n")); continue; }
        if (o.G) {
          let gs = t.groups.slice();
          if (gs[0] !== t.gid) gs = [t.gid].concat(gs.filter((g) => g !== t.gid));
          ctx.out(gs.map((g) => (o.n ? gname(fs, g) || String(g) : String(g))).join(sep) + (o.z ? "\0" : "\n"));
          continue;
        }
        const un = uname0(fs, t.uid), gn = gname(fs, t.gid);
        let s = "uid=" + t.uid + (un ? "(" + un + ")" : "") + " gid=" + t.gid + (gn ? "(" + gn + ")" : "");
        let gs = t.groups.slice();
        if (gs[0] !== t.gid) gs = [t.gid].concat(gs.filter((g) => g !== t.gid));
        if (gs.length) s += " groups=" + gs.map((g) => { const n = gname(fs, g); return g + (n ? "(" + n + ")" : ""); }).join(",");
        ctx.out(s + "\n");
      }
      return ok ? 0 : 1;
    },
  });
  G.register("whoami", {
    pkg: "coreutils", summary: "print effective user name", usage: "whoami [OPTION]...",
    description: ["Print the user name associated with the current effective user ID. Same as id -un."],
    flags: {}, examples: [["whoami", "prints learner"]], seeAlso: ["id", "logname"],
    fn(ctx) {
      const r = ctx.getopt({ short: "", long: {} });
      if (r.error) return ctx.usage(r.error);
      if (r.rest.length) return ctx.usage("extra operand " + q(r.rest[0]));
      const n = uname0(ctx.fs, ctx.user.uid);
      if (!n) { ctx.err("whoami: cannot find name for user ID " + ctx.user.uid + "\n"); return 1; }
      ctx.out(n + "\n");
      return 0;
    },
  });
  G.register("logname", {
    pkg: "coreutils", summary: "print user's login name", usage: "logname [OPTION]",
    description: ["Print the user's login name: the name you logged in with, which stays the same after su or sudo change your effective user."],
    flags: {}, examples: [["logname", "prints learner"]], seeAlso: ["whoami", "id"],
    fn(ctx) {
      const r = ctx.getopt({ short: "", long: {} });
      if (r.error) return ctx.usage(r.error);
      if (r.rest.length) return ctx.usage("extra operand " + q(r.rest[0]));
      ctx.out("learner\n");
      return 0;
    },
  });
  G.register("groups", {
    pkg: "coreutils", summary: "print the groups a user is in", usage: "groups [OPTION]... [USERNAME]...",
    description: ["Print group memberships for each USERNAME or, if no USERNAME is specified, for the current process."],
    flags: {}, examples: [["groups", "your groups"], ["groups root", "the groups of root"]], seeAlso: ["id", "usermod"],
    fn(ctx) {
      const r = ctx.getopt({ short: "", long: {} });
      if (r.error) return ctx.usage(r.error);
      const fs = ctx.fs;
      const names = (gs) => gs.map((g) => gname(fs, g) || String(g)).join(" ");
      if (!r.rest.length) {
        let gs = (ctx.user.groups && ctx.user.groups.length ? ctx.user.groups : [ctx.user.gid]).slice();
        if (gs[0] !== ctx.user.gid) gs = [ctx.user.gid].concat(gs.filter((g) => g !== ctx.user.gid));
        ctx.out(names(gs) + "\n");
        return 0;
      }
      let ok = true;
      for (const spec of r.rest) {
        const u = fs.users().find((x) => x.name === spec);
        if (!u) { ctx.err("groups: " + q(spec) + ": no such user\n"); ok = false; continue; }
        ctx.out(spec + " : " + names(userGroups(fs, u.name, u.gid)) + "\n");
      }
      return ok ? 0 : 1;
    },
  });
  // the one login session of the sandbox
  function sessions(ctx) {
    return [{ user: "learner", line: "pts/0", time: bootMs(ctx), pid: ctx.sh ? ctx.sh.pid : 4242, host: "" }];
  }
  const WHO_FMT = "%Y-%m-%d %H:%M";
  G.register("users", {
    pkg: "coreutils", summary: "print the user names of users currently logged in to the current host", usage: "users [OPTION]... [FILE]",
    description: ["Output who is currently logged in according to FILE. If FILE is not specified, use /var/run/utmp. In this sandbox, the learner is logged in on pts/0."],
    flags: {}, examples: [["users", "prints learner"]], seeAlso: ["who", "w"],
    fn(ctx) {
      const r = ctx.getopt({ short: "", long: {} });
      if (r.error) return ctx.usage(r.error);
      if (r.rest.length > 1) return ctx.usage("extra operand " + q(r.rest[1]));
      // another utmp FILE: the sandbox has no login records there (GNU is silent even when it cannot be read)
      if (r.rest.length) return 0;
      ctx.out(sessions(ctx).map((s) => s.user).sort().join(" ") + "\n");
      return 0;
    },
  });
  G.register("who", {
    pkg: "coreutils", summary: "show who is logged on", usage: "who [OPTION]... [ FILE | ARG1 ARG2 ]",
    description: ["Print information about users who are currently logged in. If ARG1 ARG2 given, -m presumed: 'am i' or 'mom likes' are usual.",
      "In this sandbox, the learner is logged in on pts/0 since the machine started."],
    flags: { "-a": "same as -b -d --login -p -r -t -T -u", "--all": "same as -b -d --login -p -r -t -T -u",
      "-b": "time of last system boot", "--boot": "time of last system boot", "-d": "print dead processes", "--dead": "print dead processes",
      "-H": "print line of column headings", "--heading": "print line of column headings", "-l": "print system login processes", "--login": "print system login processes",
      "--lookup": "attempt to canonicalize hostnames via DNS", "-m": "only hostname and user associated with stdin",
      "-p": "print active processes spawned by init", "--process": "print active processes spawned by init",
      "-q": "all login names and number of users logged on", "--count": "all login names and number of users logged on",
      "-r": "print current runlevel", "--runlevel": "print current runlevel", "-s": "print only name, line, and time (default)", "--short": "print only name, line, and time (default)",
      "-t": "print last system clock change", "--time": "print last system clock change",
      "-T": "add user's message status as +, - or ?", "-w": "add user's message status as +, - or ?", "--mesg": "add user's message status as +, - or ?",
      "--message": "add user's message status as +, - or ?", "--writable": "add user's message status as +, - or ?",
      "-u": "list users logged in", "--users": "list users logged in" },
    examples: [["who", "who is logged in, on which terminal, since when"], ["who -b", "when the system last booted"], ["who am i", "your own session"]],
    seeAlso: ["users", "w", "last", "pinky"],
    fn(ctx) {
      const r = ctx.getopt({ short: "abdlmpqrstuwHT", long: { all: "a", boot: "b", count: "q", dead: "d", heading: "H", login: "l", lookup: "lookup",
        message: "T", mesg: "T", process: "p", runlevel: "r", short: "s", time: "t", users: "u", writable: "T" } });
      if (r.error) return ctx.usage(r.error);
      const o = Object.assign({}, r.opts);
      if (r.rest.length > 2) return ctx.usage("extra operand " + q(r.rest[2]));
      if (r.rest.length === 2) o.m = true;
      // one operand is another utmp FILE: no records in it (GNU is silent even when it cannot be read)
      const fromFile = r.rest.length === 1;
      const assumptions = !(o.a || o.b || o.d || o.l || o.p || o.r || o.t || o.u);
      let incIdle = !!o.u, incExit = false, incMesg = !!o.T;
      if (o.a) { o.b = o.d = o.l = o.p = o.r = o.t = o.u = true; incIdle = incExit = incMesg = true; }
      const needUsers = o.u || assumptions;
      const short = !!o.s || assumptions;
      const z = tzOf(ctx);
      const fmtT = (ms) => strftime(WHO_FMT, Math.floor(ms / 1000), 0, z);
      const ss = fromFile ? [] : sessions(ctx);
      if (o.q) {
        ctx.out(ss.map((s) => s.user).join(" ") + "\n# users=" + ss.length + "\n");
        return 0;
      }
      const line = (user, state, ln, time, idle, pid, comment, exit) => {
        let s = padR(user, 8) + (incMesg ? " " + state : "") + " " + padR(ln, 12) + " " + padR(time, 16);
        if (incIdle && !short) s += " " + padR(idle, 6);
        if (!short) s += " " + pad(pid, 10);
        s += " " + padR(comment, 8) + (incExit ? " " + padR(exit, 12) : "");
        return s.replace(/ +$/, "") + "\n";
      };
      let out = "";
      if (o.H) out += line("NAME", " ", "LINE", "TIME", "IDLE", "PID", "COMMENT", "EXIT");
      const boot = bootMs(ctx);
      if (o.b && !fromFile) out += line("", " ", "system boot", fmtT(boot), "", "", "", "");
      if (o.r && !fromFile) out += line("", " ", "run-level 5", fmtT(boot), "", "", "", "");
      if (needUsers) {
        for (const s of ss) {
          if (o.m && !ctx.stdinTTY) continue;
          out += line(s.user, "+", s.line, fmtT(s.time), "  .  ", String(s.pid), s.host ? "(" + s.host + ")" : "", "");
        }
      }
      ctx.out(out);
      return 0;
    },
  });
  G.register("pinky", {
    pkg: "coreutils", summary: "lightweight finger", usage: "pinky [OPTION]... [USER]...",
    description: ["A lightweight 'finger' program; print user information."],
    flags: { "-l": "produce long format output for the specified USERs", "-b": "omit the user's home directory and shell in long format",
      "-h": "omit the user's project file in long format", "-p": "omit the user's plan file in long format", "-s": "do short format output, this is the default",
      "-f": "omit the line of column headings in short format", "-w": "omit the user's full name in short format",
      "-i": "omit the user's full name and remote host in short format", "-q": "omit the user's full name, remote host and idle time in short format",
      "--lookup": "attempt to canonicalize hostnames via DNS" },
    examples: [["pinky", "who is logged in, with full names"], ["pinky -l learner", "the account details of learner"]],
    seeAlso: ["who", "finger"],
    fn(ctx) {
      const r = ctx.getopt({ short: "sfwiqbhlp", long: { lookup: "lookup" } });
      if (r.error) return ctx.usage(r.error);
      const o = r.opts, fs = ctx.fs;
      const fullname = (u) => { const g = (u.gecos || "").split(",")[0]; return g.replace(/&/g, u.name.charAt(0).toUpperCase() + u.name.slice(1)); };
      if (o.l) {
        if (!r.rest.length) { ctx.err("pinky: no username specified; at least one must be specified when using -l\n"); return ctx.usage(null); }
        let s = "";
        for (const nm of r.rest) {
          const u = fs.users().find((x) => x.name === nm);
          s += "Login name: " + padR(nm, 28) + "In real life: ";
          if (!u) { s += " ???\n"; continue; }
          s += " " + fullname(u) + "\n";
          if (!o.b) s += "Directory: " + padR(u.home, 29) + "Shell: " + " " + u.shell + "\n";
          if (!o.h) { const t = readFile(ctx, u.home.replace(/\/$/, "") + "/.project"); if (t != null) s += "Project: " + t; }
          if (!o.p) { const t = readFile(ctx, u.home.replace(/\/$/, "") + "/.plan"); if (t != null) s += "Plan:\n" + t; }
          s += "\n";
        }
        ctx.out(s);
        return 0;
      }
      const incFull = !(o.w || o.i || o.q), incWhere = !(o.i || o.q), incIdle = !o.q;
      const z = tzOf(ctx);
      let s = "";
      if (!o.f) {
        s += padR("Login", 8);
        if (incFull) s += " " + padR("Name", 19);
        s += " " + padR(" TTY", 9);
        if (incIdle) s += " " + padR("Idle", 6);
        s += " " + padR("When", 16);
        if (incWhere) s += " Where";
        s += "\n";
      }
      for (const ses of sessions(ctx)) {
        if (r.rest.length && r.rest.indexOf(ses.user) < 0) continue;
        const u = fs.users().find((x) => x.name === ses.user);
        s += padR(ses.user, 8);
        if (incFull) s += " " + (u ? padR(fullname(u).slice(0, 19), 19) : pad("        ???", 19));
        s += " " + " " + padR(ses.line, 8);
        if (incIdle) s += " " + padR("     ", 6);
        s += " " + strftime(WHO_FMT, Math.floor(ses.time / 1000), 0, z);
        if (incWhere && ses.host) s += " " + ses.host;
        s += "\n";
      }
      ctx.out(s);
      return 0;
    },
  });
  G.register("tty", {
    pkg: "coreutils", summary: "print the file name of the terminal connected to standard input", usage: "tty [OPTION]...",
    description: ["Print the file name of the terminal connected to standard input, or 'not a tty' when standard input is not a terminal (for example when it comes from a pipe or a file)."],
    flags: { "-s": "print nothing, only return an exit status", "--silent": "print nothing, only return an exit status", "--quiet": "print nothing, only return an exit status" },
    examples: [["tty", "prints /dev/pts/0"], ["echo | tty", "prints 'not a tty': standard input is a pipe"]],
    seeAlso: ["stty", "who"],
    fn(ctx) {
      const r = ctx.getopt({ short: "s", long: { silent: "s", quiet: "s" } });
      if (r.error) return ctx.usage(r.error, 2);
      if (r.rest.length) return ctx.usage("extra operand " + q(r.rest[0]), 2);
      const t = !!ctx.stdinTTY;
      if (!r.opts.s) ctx.out((t ? "/dev/pts/0" : "not a tty") + "\n");
      return t ? 0 : 1;
    },
  });

  /* ---------------------------------------------------------------- */
  /* stty                                                               */
  /* ---------------------------------------------------------------- */
  // [name, group, bits, sane] ; group: c(ontrol) i(nput) o(utput) l(ocal);
  // sane: S = set by 'stty sane', U = unset by it, "" = left alone; C = cs8 (no '-' form)
  const STTY_FLAGS = [
    ["parenb", "c", 0x100, ""], ["parodd", "c", 0x200, ""], ["cmspar", "c", 0x40000000, ""], ["cs8", "c", 0x30, "C"], ["hupcl", "c", 0x400, ""],
    ["cstopb", "c", 0x40, ""], ["cread", "c", 0x80, "S"], ["clocal", "c", 0x800, ""], ["crtscts", "c", 0x80000000, ""],
    ["ignbrk", "i", 0x1, "U"], ["brkint", "i", 0x2, "S"], ["ignpar", "i", 0x4, ""], ["parmrk", "i", 0x8, ""], ["inpck", "i", 0x10, ""],
    ["istrip", "i", 0x20, ""], ["inlcr", "i", 0x40, "U"], ["igncr", "i", 0x80, "U"], ["icrnl", "i", 0x100, "S"], ["ixon", "i", 0x400, ""],
    ["ixoff", "i", 0x1000, "U"], ["iuclc", "i", 0x200, "U"], ["ixany", "i", 0x800, "U"], ["imaxbel", "i", 0x2000, "S"], ["iutf8", "i", 0x4000, "U"],
    ["opost", "o", 0x1, "S"], ["olcuc", "o", 0x2, "U"], ["ocrnl", "o", 0x8, "U"], ["onlcr", "o", 0x4, "S"], ["onocr", "o", 0x10, "U"],
    ["onlret", "o", 0x20, "U"], ["ofill", "o", 0x40, "U"], ["ofdel", "o", 0x80, "U"],
    ["isig", "l", 0x1, "S"], ["icanon", "l", 0x2, "S"], ["iexten", "l", 0x8000, "S"], ["echo", "l", 0x8, "S"], ["echoe", "l", 0x10, "S"],
    ["echok", "l", 0x20, "S"], ["echonl", "l", 0x40, "U"], ["noflsh", "l", 0x80, "U"], ["xcase", "l", 0x4, "U"], ["tostop", "l", 0x100, "U"],
    ["echoprt", "l", 0x400, "U"], ["echoctl", "l", 0x200, "S"], ["echoke", "l", 0x800, "S"], ["flusho", "l", 0x1000, "U"], ["extproc", "l", 0x10000, "U"],
  ];
  const STTY_CC = [["intr", 3], ["quit", 0x1c], ["erase", 0x7f], ["kill", 0x15], ["eof", 4], ["eol", 0], ["eol2", 0], ["swtch", 0],
    ["start", 0x11], ["stop", 0x13], ["susp", 0x1a], ["rprnt", 0x12], ["werase", 0x17], ["lnext", 0x16], ["discard", 0x0f]];
  const CC_INDEX = { intr: 0, quit: 1, erase: 2, kill: 3, eof: 4, time: 5, min: 6, swtch: 7, start: 8, stop: 9, susp: 10, eol: 11, rprnt: 12, discard: 13, werase: 14, lnext: 15, eol2: 16 };
  function sttyState(ctx) {
    const sh = ctx.sh || {};
    if (!sh._stty) {
      sh._stty = { c: 0xbf, i: 0x4500, o: 0x5, l: 0x8a3b, cc: {}, min: 1, time: 0, rows: 24, cols: ctx.cols || 80 };
      for (const [n, v] of STTY_CC) sh._stty.cc[n] = v;
    }
    return sh._stty;
  }
  function ccShow(v) {
    if (v === 0) return "<undef>";
    if (v === 0x7f) return "^?";
    if (v < 32) return "^" + String.fromCharCode(v + 64);
    if (v >= 128) return "M-" + ccShow(v - 128);
    return String.fromCharCode(v);
  }
  function wrapStty(items, cols) {
    let out = "", cur = "";
    for (const it of items) {
      if (cur && cols - cur.length <= it.length) { out += cur + "\n"; cur = it; } else cur = cur ? cur + " " + it : it;
    }
    if (cur) out += cur + "\n";
    return out;
  }
  G.register("stty", {
    pkg: "coreutils", summary: "change and print terminal line settings", usage: "stty [-F DEVICE | --file=DEVICE] [SETTING]...\n  or:  stty [-F DEVICE | --file=DEVICE] [-a|--all]\n  or:  stty [-F DEVICE | --file=DEVICE] [-g|--save]",
    description: ["Print or change terminal characteristics. With no SETTING, print the settings that differ from sane values. A setting preceded by - is turned off, e.g. 'stty -echo' stops the terminal from showing what you type and 'stty echo' turns it back on.",
      "Special settings include: sane (reset to reasonable values), raw and cooked, size (print the number of rows and columns), rows N, cols N, speed, and control characters like 'intr ^C'.",
      "Standard input must be a terminal: in a pipe or with input from a file stty reports 'Inappropriate ioctl for device'."],
    flags: { "-a": "print all current settings in human-readable form", "--all": "print all current settings in human-readable form",
      "-g": "print all current settings in a stty-readable form", "--save": "print all current settings in a stty-readable form",
      "-F": "open and use the specified DEVICE instead of stdin", "--file=DEVICE": "open and use the specified DEVICE instead of stdin" },
    examples: [["stty size", "rows and columns of the terminal"], ["stty -echo; read -r pw; stty echo", "read a password without showing it"], ["stty -a", "every terminal setting"]],
    seeAlso: ["tty", "reset"],
    fn(ctx) {
      const a = ctx.args.slice();
      let mode = null, device = null;
      const settings = [];
      for (let i = 0; i < a.length; i++) {
        const s = a[i];
        if (s === "-a" || s === "--all") { mode = mode && mode !== "a" ? "both" : "a"; continue; }
        if (s === "-g" || s === "--save") { mode = mode && mode !== "g" ? "both" : "g"; continue; }
        if (s === "-F" || s === "--file") { if (i + 1 >= a.length) return ctx.usage(s === "-F" ? "option requires an argument -- 'F'" : "option '--file' requires an argument"); device = a[++i]; continue; }
        if (/^-F./.test(s)) { device = s.slice(2); continue; }
        if (/^--file=/.test(s)) { device = s.slice(7); continue; }
        if (/^-[ag]+$/.test(s)) { for (const c of s.slice(1)) mode = mode && mode !== c ? "both" : c; continue; }
        settings.push(s);
      }
      if (mode === "both") { ctx.err("stty: the options for verbose and stty-readable output styles are\nmutually exclusive\n"); return 1; }
      if (mode && settings.length) { ctx.err("stty: when specifying an output style, modes may not be set\n"); return 1; }
      // like GNU, check the setting names (and that they have their argument) before opening the device
      {
        const known = {};
        for (const f of STTY_FLAGS) known[f[0]] = true;
        const ARG = ["rows", "cols", "columns", "min", "time", "line", "ispeed", "ospeed"];
        for (let i = 0; i < settings.length; i++) {
          const s = settings[i];
          const off = s[0] === "-";
          const nm = off ? s.slice(1) : s;
          if (known[nm] || nm === "raw" || nm === "cooked" || nm === "cbreak") continue;
          if (!off && (nm === "size" || nm === "speed" || nm === "sane" || /^[0-9]+$/.test(nm))) continue;
          if (!off && (ARG.indexOf(nm) >= 0 || CC_INDEX[nm] != null)) {
            if (i + 1 >= settings.length) { ctx.err("stty: missing argument to " + q(nm) + "\n"); return ctx.usage(null); }
            i++;
            continue;
          }
          ctx.err("stty: invalid argument " + q(s) + "\n");
          return ctx.usage(null);
        }
      }
      let isTTY = !!ctx.stdinTTY, devName = "standard input";
      if (device != null) {
        devName = device;
        const st = statOrNull(ctx.fs, device);
        if (!st) { ctx.err("stty: " + qf(device) + ": No such file or directory\n"); return 1; }
        isTTY = device === "/dev/tty" || device === "/dev/pts/0" || device === "/dev/stdin" && ctx.stdinTTY;
      }
      if (!isTTY) { ctx.err("stty: " + qf(devName) + ": Inappropriate ioctl for device\n"); return 1; }
      const S = sttyState(ctx);
      const cols = ctx.cols || 80;
      if (mode === "g") {
        const cc = new Array(32).fill(0);
        for (const [n] of STTY_CC) cc[CC_INDEX[n]] = S.cc[n];
        cc[5] = S.time; cc[6] = S.min;
        ctx.out([S.i, S.o, S.c, S.l].map((x) => x.toString(16)).concat(cc.map((x) => x.toString(16))).join(":") + "\n");
        return 0;
      }
      const on = (f) => (S[f[1]] & f[2]) === f[2];
      const flagStr = (grp, all) => STTY_FLAGS.filter((f) => f[1] === grp && (all ? on(f) || f[3] !== "C" : on(f) ? f[3] === "U" : f[3] === "S"))
        .map((f) => (on(f) ? "" : "-") + f[0]);
      if (mode === "a") {
        let out = "speed 38400 baud; rows " + S.rows + "; columns " + S.cols + "; line = 0;\n";
        const ccs = STTY_CC.map(([n]) => n + " = " + ccShow(S.cc[n]) + ";").concat(["min = " + S.min + ";", "time = " + S.time + ";"]);
        out += wrapStty(ccs, cols);
        for (const g of ["c", "i", "o", "l"]) {
          let items = flagStr(g, true);
          if (g === "o") items = items.concat(["nl0", "cr0", "tab0", "bs0", "vt0", "ff0"]);
          out += wrapStty(items, cols);
        }
        ctx.out(out);
        return 0;
      }
      if (!settings.length) {
        let out = "speed 38400 baud; line = 0;\n";
        const ccs = STTY_CC.filter(([n, v]) => S.cc[n] !== v).map(([n]) => n + " = " + ccShow(S.cc[n]) + ";");
        if (!(S.l & 0x2)) ccs.push("min = " + S.min + "; time = " + S.time + ";");
        if (ccs.length) out += wrapStty(ccs, cols);
        for (const g of ["c", "i", "o", "l"]) { const items = flagStr(g, false); if (items.length) out += wrapStty(items, cols); }
        ctx.out(out);
        return 0;
      }
      const byName = {};
      for (const f of STTY_FLAGS) byName[f[0]] = f;
      const setFlag = (name, on) => { const f = byName[name]; if (on) S[f[1]] |= f[2]; else S[f[1]] &= ~f[2]; };
      const parseCC = (v) => {
        if (v === "^-" || v === "undef") return 0;
        if (v === "^?") return 0x7f;
        if (/^\^.$/.test(v)) return v.toUpperCase().charCodeAt(1) & 0x1f;
        if (/^0x[0-9a-f]+$/i.test(v)) return parseInt(v, 16) & 0xff;
        if (/^0[0-7]+$/.test(v)) return parseInt(v, 8) & 0xff;
        if (/^[0-9]+$/.test(v)) return +v & 0xff;
        if (v.length === 1) return v.charCodeAt(0);
        return null;
      };
      for (let i = 0; i < settings.length; i++) {
        const s = settings[i];
        const off = s[0] === "-";
        const nm = off ? s.slice(1) : s;
        if (byName[nm]) { setFlag(nm, !off); continue; }
        if (!off && nm === "size") { ctx.out(S.rows + " " + S.cols + "\n"); continue; }
        if (!off && nm === "speed") { ctx.out("38400\n"); continue; }
        if (!off && nm === "sane") {
          for (const f of STTY_FLAGS) { if (f[3] === "S") S[f[1]] |= f[2]; else if (f[3] === "U") S[f[1]] &= ~f[2]; }
          for (const [n, v] of STTY_CC) S.cc[n] = v;
          S.min = 1; S.time = 0;
          continue;
        }
        if (nm === "raw" || nm === "cooked") {
          const raw = (nm === "raw") !== off;
          if (raw) { S.i &= ~(0x2 | 0x100 | 0x400 | 0x10 | 0x20 | 0x200); S.o &= ~0x1; S.l &= ~(0x1 | 0x2 | 0x8000); S.min = 1; S.time = 0; } else { S.i |= 0x2 | 0x100 | 0x400; S.o |= 0x1; S.l |= 0x1 | 0x2; }
          continue;
        }
        if (nm === "cbreak") { setFlag("icanon", off); continue; }
        if (!off && (nm === "rows" || nm === "cols" || nm === "columns" || nm === "min" || nm === "time" || nm === "line" || nm === "ispeed" || nm === "ospeed")) {
          const v = settings[++i];
          if (v == null) { ctx.err("stty: missing argument to " + q(nm) + "\n"); return ctx.usage(null); }
          if (!/^[0-9]+$/.test(v)) { ctx.err("stty: invalid integer argument " + q(v) + "\n"); return ctx.usage(null); }
          if (nm === "rows") S.rows = +v; else if (nm === "cols" || nm === "columns") S.cols = +v; else if (nm === "min") S.min = +v; else if (nm === "time") S.time = +v;
          continue;
        }
        if (!off && CC_INDEX[nm] != null && nm !== "min" && nm !== "time") {
          const v = settings[++i];
          if (v == null) { ctx.err("stty: missing argument to " + q(nm) + "\n"); return ctx.usage(null); }
          const c = parseCC(v);
          if (c == null) { ctx.err("stty: invalid integer argument " + q(v) + "\n"); return ctx.usage(null); }
          S.cc[nm] = c;
          continue;
        }
        if (!off && /^[0-9]+$/.test(nm)) continue; // a speed
        ctx.err("stty: invalid argument " + q(s) + "\n");
        return ctx.usage(null);
      }
      return 0;
    },
  });

  /* ---------------------------------------------------------------- */
  /* uname, arch, nproc, hostid, hostname                               */
  /* ---------------------------------------------------------------- */
  function kernel(ctx) {
    const v = readFile(ctx, "/proc/version") || "Linux version 6.12.0 #1 SMP PREEMPT_DYNAMIC\n";
    const m = /^Linux version (\S+)/.exec(v);
    const k = v.indexOf("#");
    return { release: m ? m[1] : "6.12.0", version: k >= 0 ? v.slice(k).replace(/\n[\s\S]*$/, "").trim() : "#1" };
  }
  G.register("uname", {
    pkg: "coreutils", summary: "print system information", usage: "uname [OPTION]...",
    description: ["Print certain system information. With no OPTION, same as -s.",
      "The kernel release and version shown come from /proc/version."],
    flags: { "-a": "print all information, in the following order, except omit -p and -i if unknown", "--all": "print all information, in the following order, except omit -p and -i if unknown",
      "-s": "print the kernel name", "--kernel-name": "print the kernel name", "-n": "print the network node hostname", "--nodename": "print the network node hostname",
      "-r": "print the kernel release", "--kernel-release": "print the kernel release", "-v": "print the kernel version", "--kernel-version": "print the kernel version",
      "-m": "print the machine hardware name", "--machine": "print the machine hardware name", "-p": "print the processor type (non-portable)",
      "--processor": "print the processor type (non-portable)", "-i": "print the hardware platform (non-portable)", "--hardware-platform": "print the hardware platform (non-portable)",
      "-o": "print the operating system", "--operating-system": "print the operating system" },
    examples: [["uname -a", "everything about the running kernel"], ["uname -r", "the kernel release"]],
    seeAlso: ["arch", "hostname"],
    fn(ctx) {
      const r = ctx.getopt({ short: "asnrvmpio", long: { all: "a", "kernel-name": "s", nodename: "n", "kernel-release": "r", "kernel-version": "v",
        machine: "m", processor: "p", "hardware-platform": "i", "operating-system": "o" } });
      if (r.error) return ctx.usage(r.error);
      if (r.rest.length) return ctx.usage("extra operand " + q(r.rest[0]));
      const o = r.opts;
      const k = kernel(ctx);
      let sel = o.a ? { s: 1, n: 1, r: 1, v: 1, m: 1, o: 1 } : o;
      if (!Object.keys(sel).some((x) => "snrvmpio".indexOf(x) >= 0)) sel = { s: 1 };
      const parts = [];
      if (sel.s) parts.push("Linux");
      if (sel.n) parts.push(hostName(ctx));
      if (sel.r) parts.push(k.release);
      if (sel.v) parts.push(k.version);
      if (sel.m) parts.push("x86_64");
      if (sel.p && !o.a) parts.push("unknown");
      if (sel.i && !o.a) parts.push("unknown");
      if (sel.o) parts.push("GNU/Linux");
      ctx.out(parts.join(" ") + "\n");
      return 0;
    },
  });
  G.register("arch", {
    pkg: "coreutils", summary: "print machine hardware name (same as uname -m)", usage: "arch [OPTION]...",
    description: ["Print machine architecture: the same as uname -m."], flags: {}, examples: [["arch", "prints x86_64"]], seeAlso: ["uname"],
    fn(ctx) {
      const r = ctx.getopt({ short: "", long: {} });
      if (r.error) return ctx.usage(r.error);
      if (r.rest.length) return ctx.usage("extra operand " + q(r.rest[0]));
      ctx.out("x86_64\n");
      return 0;
    },
  });
  G.register("nproc", {
    pkg: "coreutils", summary: "print the number of processing units available", usage: "nproc [OPTION]...",
    description: ["Print the number of processing units available to the current process, which may be less than the number of online processors. The OMP_NUM_THREADS and OMP_THREAD_LIMIT environment variables change the answer."],
    flags: { "--all": "print the number of installed processors", "--ignore=N": "if possible, exclude N processing units" },
    examples: [["nproc", "how many CPUs this terminal may use"], ["make -j\"$(nproc)\"", "build with one job per CPU"]],
    seeAlso: ["lscpu"],
    fn(ctx) {
      const r = ctx.getopt({ short: "", long: { all: "all", ignore: "ignore:" } });
      if (r.error) return ctx.usage(r.error);
      if (r.rest.length) return ctx.usage("extra operand " + q(r.rest[0]));
      let ign = 0;
      if (r.opts.ignore != null) {
        if (!/^\s*\+?[0-9]+$/.test(r.opts.ignore)) { ctx.err("nproc: invalid number: " + q(r.opts.ignore) + "\n"); return 1; }
        ign = parseInt(r.opts.ignore, 10);
      }
      const info = readFile(ctx, "/proc/cpuinfo") || "processor\t: 0\n";
      let n = (info.match(/^processor\s*:/gm) || [1]).length;
      if (!r.opts.all) {
        const omp = (ctx.env.OMP_NUM_THREADS || "").split(",")[0].trim();
        if (/^[0-9]+$/.test(omp) && +omp > 0) n = +omp;
        const lim = (ctx.env.OMP_THREAD_LIMIT || "").trim();
        if (/^[0-9]+$/.test(lim) && +lim > 0) n = Math.min(n, +lim);
      }
      ctx.out(Math.max(1, n - ign) + "\n");
      return 0;
    },
  });
  G.register("hostid", {
    pkg: "coreutils", summary: "print the numeric identifier for the current host", usage: "hostid [OPTION]",
    description: ["Print the numeric identifier (in hexadecimal) for the current host. Without /etc/hostid it is derived from the host's IPv4 address (127.0.1.1 here)."],
    flags: {}, examples: [["hostid", "prints 007f0101"]], seeAlso: ["hostname"],
    fn(ctx) {
      const r = ctx.getopt({ short: "", long: {} });
      if (r.error) return ctx.usage(r.error);
      if (r.rest.length) return ctx.usage("extra operand " + q(r.rest[0]));
      ctx.out("007f0101\n");
      return 0;
    },
  });
  const HOSTNAME_HELP = "Usage: hostname [-b] {hostname|-F file}         set host name (from file)\n" +
    "       hostname [-a|-A|-d|-f|-i|-I|-s|-y]       display formatted name\n" +
    "       hostname                                 display host name\n\n" +
    "       {yp,nis,}domainname {nisdomain|-F file}  set NIS domain name (from file)\n" +
    "       {yp,nis,}domainname                      display NIS domain name\n\n" +
    "       dnsdomainname                            display dns domain name\n\n" +
    "       hostname -V|--version|-h|--help          print info and exit\n\n" +
    "Program name:\n       {yp,nis,}domainname=hostname -y\n       dnsdomainname=hostname -d\n\n" +
    "Program options:\n" +
    "    -a, --alias            alias names\n    -A, --all-fqdns        all long host names (FQDNs)\n" +
    "    -b, --boot             set default hostname if none available\n    -d, --domain           DNS domain name\n" +
    "    -f, --fqdn, --long     long host name (FQDN)\n    -F, --file             read host name or NIS domain name from given file\n" +
    "    -i, --ip-address       addresses for the host name\n    -I, --all-ip-addresses all addresses for the host\n" +
    "    -s, --short            short host name\n    -y, --yp, --nis        NIS/YP domain name\n\n" +
    "Description:\n   This command can get or set the host name or the NIS domain name. You can\n" +
    "   also get the DNS domain or the FQDN (fully qualified domain name).\n" +
    "   Unless you are using bind or NIS for host lookups you can change the\n" +
    "   FQDN (Fully Qualified Domain Name) and the DNS domain name (which is\n" +
    "   part of the FQDN) in the /etc/hosts file.\n";
  G.register("hostname", {
    pkg: "hostname", summary: "show or set the system's host name", ownHelp: true, usage: "hostname [-a|-A|-d|-f|-i|-I|-s|-y]\n  or:  hostname NAME",
    version: "3.25", versionText: "hostname 3.25\n",
    description: ["Print the name of this machine (from /etc/hostname, 'gnu' here). Setting a new name needs root.",
      "hostname is not part of GNU coreutils: it comes from the separate hostname package (coreutils has uname -n)."],
    flags: { "-a": "alias names", "--alias": "alias names", "-A": "all long host names (FQDNs)", "--all-fqdns": "all long host names (FQDNs)",
      "-d": "DNS domain name", "--domain": "DNS domain name", "-f": "long host name (FQDN)", "--fqdn": "long host name (FQDN)", "--long": "long host name (FQDN)",
      "-i": "addresses for the host name", "--ip-address": "addresses for the host name", "-I": "all addresses for the host", "--all-ip-addresses": "all addresses for the host",
      "-s": "short host name", "--short": "short host name", "-F": "read host name from given file", "--file": "read host name from given file",
      "-b": "set default hostname if none available", "--boot": "set default hostname if none available",
      "-y": "NIS/YP domain name", "--yp": "NIS/YP domain name", "--nis": "NIS/YP domain name", "-V": "print version and exit", "-h": "print help and exit" },
    examples: [["hostname", "prints gnu"], ["hostname -I", "the machine's network addresses"]],
    seeAlso: ["uname", "hostid"],
    fn(ctx) {
      const done = own(ctx, HOSTNAME_HELP, "hostname 3.25\n", { short: { "-h": "--help", "-V": "--version" } });
      if (done != null) return done;
      const r = ctx.getopt({ short: "aAbdfFiIsyhV", long: { alias: "a", "all-fqdns": "A", boot: "b", domain: "d", fqdn: "f", long: "f", file: "F",
        "ip-address": "i", "all-ip-addresses": "I", short: "s", yp: "y", nis: "y", help: "h", version: "V" } });
      if (r.error) { ctx.err("hostname: " + r.error + "\n"); ctx.err(HOSTNAME_HELP); return 1; }
      const o = r.opts;
      const name = hostName(ctx);
      if (r.rest.length || o.F || o.b) {
        if (ctx.user.uid !== 0) { ctx.err("hostname: you must be root to change the host name\n"); return 1; }
        return 0;
      }
      if (o.y) { ctx.err("hostname: Local domain name not set\n"); return 1; }
      if (o.i) { ctx.out("127.0.1.1\n"); return 0; }
      if (o.I) { ctx.out("192.0.2.50 \n"); return 0; }
      if (o.a) { ctx.out("\n"); return 0; }
      if (o.d) { ctx.out("\n"); return 0; }
      if (o.A) { ctx.out(name + " \n"); return 0; }
      ctx.out((o.s ? name.split(".")[0] : name) + "\n");
      return 0;
    },
  });

  /* ---------------------------------------------------------------- */
  /* uptime, free (procps-ng)                                           */
  /* ---------------------------------------------------------------- */
  const PROCPS = "procps-ng 4.0.6";
  function uptimeSecs(ctx) { return (now(ctx) - bootMs(ctx)) / 1000; }
  function loadAvg(ctx) { const l = (readFile(ctx, "/proc/loadavg") || "0.00 0.00 0.00").split(/\s+/); return l.slice(0, 3).map((x) => (+x).toFixed(2)); }
  const UPTIME_HELP = "\nUsage:\n uptime [options]\n\nOptions:\n -c, --container show container uptime\n -p, --pretty   show uptime in pretty format\n" +
    " -r, --raw      show uptime values in raw format\n -s, --since    system up since\n\n -h, --help     display this help and exit\n" +
    " -V, --version  output version information and exit\n\nFor more details see uptime(1).\n";
  G.register("uptime", {
    pkg: "procps-ng", summary: "tell how long the system has been running", ownHelp: true, usage: "uptime [options]",
    version: "4.0.6", versionText: "uptime from " + PROCPS + "\n",
    description: ["Print the current time, how long the system has been running, how many users are logged on, and the system load averages for the past 1, 5 and 15 minutes.",
      "uptime comes from procps-ng, not GNU; GNU coreutils has its own uptime with the same output."],
    flags: { "-p": "show uptime in pretty format", "--pretty": "show uptime in pretty format", "-s": "system up since", "--since": "system up since",
      "-h": "display this help and exit", "-V": "output version information and exit" },
    examples: [["uptime", "time, time since boot, users and load"], ["uptime -p", "time since boot in words"]],
    seeAlso: ["w", "who", "free"],
    fn(ctx) {
      const done = own(ctx, UPTIME_HELP, "uptime from " + PROCPS + "\n", { short: { "-h": "--help", "-V": "--version" } });
      if (done != null) return done;
      const r = ctx.getopt({ short: "pshV", long: { pretty: "p", since: "s", help: "h", version: "V" } });
      if (r.error) { ctx.err("uptime: " + r.error + "\n" + UPTIME_HELP.replace(/^\n/, "\n")); return 1; }
      if (r.rest.length) { ctx.err(UPTIME_HELP); return 1; }
      const up = uptimeSecs(ctx);
      const z = tzOf(ctx);
      if (r.opts.s) { ctx.out(strftime("%Y-%m-%d %H:%M:%S", Math.floor(now(ctx) / 1000 - up), 0, z) + "\n"); return 0; }
      const s = Math.floor(up);
      if (r.opts.p) {
        let rest = s;
        const yrs = Math.floor(rest / (365 * 86400)); rest -= yrs * 365 * 86400;
        const wks = Math.floor(rest / (7 * 86400)); rest -= wks * 7 * 86400;
        const dys = Math.floor(rest / 86400); rest -= dys * 86400;
        const hrs = Math.floor(rest / 3600); rest -= hrs * 3600;
        const mins = Math.floor(rest / 60);
        const parts = [];
        const u = (n, w) => n + " " + w + (n === 1 ? "" : "s");
        if (yrs) parts.push(u(yrs, "year")); if (wks) parts.push(u(wks, "week")); if (dys) parts.push(u(dys, "day"));
        if (hrs) parts.push(u(hrs, "hour")); if (mins || !parts.length) parts.push(u(mins, "minute"));
        ctx.out("up " + parts.join(", ") + "\n");
        return 0;
      }
      const days = Math.floor(s / 86400), hh = Math.floor((s % 86400) / 3600), mm = Math.floor((s % 3600) / 60);
      let o = " " + strftime("%H:%M:%S", seconds(ctx), 0, z) + " up ";
      if (days) o += days + " day" + (days === 1 ? "" : "s") + ", ";
      o += hh ? pad(hh, 2) + ":" + p2(mm) + ", " : mm + " min, ";
      const n = sessions(ctx).length;
      o += " " + n + " user" + (n === 1 ? "" : "s") + ",  load average: " + loadAvg(ctx).join(", ") + "\n";
      ctx.out(o);
      return 0;
    },
  });
  function meminfo(ctx) {
    const m = {};
    for (const l of (readFile(ctx, "/proc/meminfo") || "").split("\n")) { const x = /^(\w+):\s+(\d+)/.exec(l); if (x) m[x[1]] = +x[2]; }
    const total = m.MemTotal || 0, free = m.MemFree || 0, buffers = m.Buffers || 0, cached = (m.Cached || 0) + (m.SReclaimable || 0);
    const avail = m.MemAvailable != null ? m.MemAvailable : free;
    const used = Math.max(0, total - free - buffers - cached);
    return { total, used, free, shared: m.Shmem || 0, buffers, cached, avail, stotal: m.SwapTotal || 0, sfree: m.SwapFree || 0 };
  }
  const FREE_HELP = "\nUsage:\n free [options]\n\nOptions:\n" +
    " -b, --bytes         show output in bytes\n     --kilo          show output in kilobytes\n     --mega          show output in megabytes\n" +
    "     --giga          show output in gigabytes\n     --tera          show output in terabytes\n     --peta          show output in petabytes\n" +
    " -k, --kibi          show output in kibibytes\n -m, --mebi          show output in mebibytes\n -g, --gibi          show output in gibibytes\n" +
    "     --tebi          show output in tebibytes\n     --pebi          show output in pebibytes\n -h, --human         show human-readable output\n" +
    "     --si            use powers of 1000 not 1024\n -l, --lohi          show detailed low and high memory statistics\n" +
    " -L, --line          show output on a single line\n -t, --total         show total for RAM + swap\n" +
    " -v, --committed     show committed memory and commit limit\n -s N, --seconds N   repeat printing every N seconds\n" +
    " -c N, --count N     repeat printing N times, then exit\n -w, --wide          wide output\n\n" +
    "     --help     display this help and exit\n -V, --version  output version information and exit\n\nFor more details see free(1).\n";
  G.register("free", {
    pkg: "procps-ng", summary: "display amount of free and used memory in the system", ownHelp: true, usage: "free [options]",
    version: "4.0.6", versionText: "free from " + PROCPS + "\n",
    description: ["Display the total amount of free and used physical and swap memory, as well as the buffers and caches used by the kernel, read from /proc/meminfo. Sizes are in kibibytes unless you ask for another unit.",
      "'available' estimates how much memory could be used by new programs without swapping. free comes from procps-ng, not GNU."],
    flags: { "-b": "show output in bytes", "--bytes": "show output in bytes", "-k": "show output in kibibytes", "--kibi": "show output in kibibytes",
      "-m": "show output in mebibytes", "--mebi": "show output in mebibytes", "-g": "show output in gibibytes", "--gibi": "show output in gibibytes",
      "--kilo": "show output in kilobytes", "--mega": "show output in megabytes", "--giga": "show output in gigabytes", "--tebi": "show output in tebibytes",
      "--tera": "show output in terabytes", "--pebi": "show output in pebibytes", "--peta": "show output in petabytes",
      "-h": "show human-readable output", "--human": "show human-readable output", "--si": "use powers of 1000 not 1024",
      "-t": "show total for RAM + swap", "--total": "show total for RAM + swap", "-w": "wide output", "--wide": "wide output",
      "-c": "repeat printing N times, then exit", "--count=N": "repeat printing N times, then exit", "-s": "repeat printing every N seconds", "--seconds=N": "repeat printing every N seconds",
      "-V": "output version information and exit" },
    examples: [["free -h", "memory use with units like Gi and Mi"], ["free -m", "memory use in mebibytes"]],
    seeAlso: ["top", "vmstat", "uptime"],
    fn(ctx) {
      const a = ctx.args;
      if (a.indexOf("--help") >= 0) { ctx.out(FREE_HELP); return 0; }
      if (a.indexOf("-V") >= 0 || a.indexOf("--version") >= 0) { ctx.out("free from " + PROCPS + "\n"); return 0; }
      const r = ctx.getopt({ short: "bkmghtwc:s:V", long: { bytes: "b", kilo: "kilo", mega: "mega", giga: "giga", tera: "tera", peta: "peta", kibi: "k",
        mebi: "m", gibi: "g", tebi: "tebi", pebi: "pebi", human: "h", si: "si", total: "t", seconds: "s", count: "c", wide: "w", version: "V" } });
      if (r.error) { ctx.err("free: " + r.error + "\n" + FREE_HELP); return 1; }
      if (r.rest.length) { ctx.err(FREE_HELP); return 1; }
      const o = r.opts;
      const si = !!o.si;
      let unit = 1024, human = !!o.h;
      for (const [k] of r.order) {
        if (k === "b") unit = 1; else if (k === "k") unit = 1024; else if (k === "m") unit = 1024 ** 2; else if (k === "g") unit = 1024 ** 3;
        else if (k === "tebi") unit = 1024 ** 4; else if (k === "pebi") unit = 1024 ** 5; else if (k === "kilo") unit = 1000; else if (k === "mega") unit = 1e6;
        else if (k === "giga") unit = 1e9; else if (k === "tera") unit = 1e12; else if (k === "peta") unit = 1e15;
      }
      if (si && !human && unit !== 1) unit = { 1024: 1000, [1024 ** 2]: 1e6, [1024 ** 3]: 1e9 }[unit] || unit;
      let count = 1;
      if (o.c != null) {
        if (!/^[0-9]+$/.test(o.c) || +o.c < 1) { ctx.err("free: failed to parse count argument: '" + o.c + "'\n"); return 1; }
        count = +o.c;
      }
      if (o.s != null && !/^[0-9]*\.?[0-9]+$/.test(o.s)) { ctx.err("free: seconds argument '" + o.s + "' failed\n"); return 1; }
      const fmt = (kb) => {
        const bytes = kb * 1024;
        if (human) {
          const base = si ? 1000 : 1024;
          const units = si ? ["B", "K", "M", "G", "T", "P"] : ["B", "Ki", "Mi", "Gi", "Ti", "Pi"];
          if (bytes < base) return String(bytes) + "B";
          let k = 0, v = bytes;
          while (v >= base && k < units.length - 1) { v /= base; k++; }
          if (v < 10) return v.toFixed(1) + units[k];
          return Math.floor(v) + units[k];
        }
        return String(Math.floor(bytes / unit));
      };
      const col = (x) => pad(fmt(x), 11);
      const out1 = () => {
        const m = meminfo(ctx);
        let s = o.w ? "               total        used        free      shared     buffers       cache   available\n"
          : "               total        used        free      shared  buff/cache   available\n";
        s += padR("Mem:", 7) + " " + col(m.total) + " " + col(m.used) + " " + col(m.free) + " " + col(m.shared) + " " +
          (o.w ? col(m.buffers) + " " + col(m.cached) : col(m.buffers + m.cached)) + " " + col(m.avail) + "\n";
        s += padR("Swap:", 7) + " " + col(m.stotal) + " " + col(m.stotal - m.sfree) + " " + col(m.sfree) + "\n";
        if (o.t) s += padR("Total:", 7) + " " + col(m.total + m.stotal) + " " + col(m.used + m.stotal - m.sfree) + " " + col(m.free + m.sfree) + "\n";
        return s;
      };
      const repeat = o.c != null || o.s != null;
      for (let i = 0; i < count; i++) {
        ctx.out(out1() + (repeat ? "\n" : ""));
        if (i < count - 1) waitFor(ctx, o.s != null ? parseFloat(o.s) : 1);
      }
      return 0;
    },
  });

  /* ---------------------------------------------------------------- */
  /* ps and kill: a small, fixed process table                          */
  /* ---------------------------------------------------------------- */
  function procs(ctx, selfArgv) {
    const sh = ctx.sh || {};
    const boot = bootMs(ctx);
    const P = (pid, ppid, uid, tty, stat, startOff, cpu, vsz, rss, args, comm) =>
      ({ pid, ppid, uid, tty, stat, start: boot + startOff * 1000, cpu, vsz, rss, args, comm: comm || args.split(" ")[0].split("/").pop() });
    const shPid = sh.pid || 4242;
    if (!sh._sysPsPid) sh._sysPsPid = 0;
    const list = [
      P(1, 0, 0, "?", "Ss", 0, 4, 22468, 13312, "/usr/lib/systemd/systemd --switched-root --system --deserialize=42", "systemd"),
      P(2, 0, 0, "?", "S", 0, 0, 0, 0, "[kthreadd]", "kthreadd"),
      P(612, 1, 0, "?", "Ss", 3, 1, 51200, 18432, "/usr/lib/systemd/systemd-journald", "systemd-journal"),
      P(640, 1, 0, "?", "Ss", 3, 0, 34176, 11264, "/usr/lib/systemd/systemd-udevd", "systemd-udevd"),
      P(701, 1, 0, "?", "S", 5, 0, 84520, 3840, "/usr/sbin/chronyd -F 2", "chronyd"),
      P(812, 1, 0, "?", "Ssl", 6, 2, 335808, 21504, "/usr/sbin/NetworkManager --no-daemon", "NetworkManager"),
      P(905, 1, 0, "?", "Ss", 7, 0, 15444, 9216, "sshd: /usr/sbin/sshd -D [listener] 0 of 10-100 startups", "sshd"),
      P(930, 1, 0, "?", "Ss", 7, 0, 222956, 3584, "/usr/sbin/crond -n", "crond"),
      P(4100, 1, 1000, "?", "Ss", 3, 0, 22728, 13824, "/usr/lib/systemd/systemd --user", "systemd"),
      P(4235, 905, 0, "?", "Ss", 3, 0, 19520, 11776, "sshd-session: learner [priv]", "sshd-session"),
      P(4241, 4235, 1000, "?", "S", 3, 0, 19780, 7168, "sshd-session: learner@pts/0", "sshd-session"),
      P(shPid, 4241, 1000, "pts/0", "Ss", 3, 0, 224180, 5632, "-bash", "bash"),
    ];
    if (selfArgv) {
      if (!sh._sysPsPid) sh._sysPsPid = (sh._nextPid || 4300) + 7;
      const pid = sh._sysPsPid++;
      list.push({ pid, ppid: shPid, uid: ctx.user.uid, tty: "pts/0", stat: "R+", start: now(ctx), cpu: 0, vsz: 224900, rss: 3968,
        args: selfArgv.join(" "), comm: selfArgv[0].split("/").pop(), self: true });
    }
    return list;
  }
  const PS_HELP = "\nUsage:\n ps [options]\n\n Try 'ps --help <simple|list|output|threads|misc|all>'\n  or 'ps --help <s|l|o|t|m|a>'\n for additional help text.\n\nFor more details see ps(1).\n";
  const PS_COLS = {
    pid: ["PID", 7, "r", (p) => p.pid], ppid: ["PPID", 7, "r", (p) => p.ppid], uid: ["UID", 5, "r", (p) => p.uid],
    user: ["USER", 8, "l", (p, c) => c.uname(p.uid)], euser: ["EUSER", 8, "l", (p, c) => c.uname(p.uid)], ruser: ["RUSER", 8, "l", (p, c) => c.uname(p.uid)],
    comm: ["COMMAND", 15, "L", (p) => p.comm], ucmd: ["CMD", 15, "L", (p) => p.comm],
    args: ["COMMAND", 27, "L", (p) => p.args], cmd: ["CMD", 27, "L", (p) => p.args], command: ["COMMAND", 27, "L", (p) => p.args],
    "%cpu": ["%CPU", 4, "r", () => "0.0"], pcpu: ["%CPU", 4, "r", () => "0.0"], "%mem": ["%MEM", 4, "r", (p) => (p.rss / 80485.76).toFixed(1)], pmem: ["%MEM", 4, "r", (p) => (p.rss / 80485.76).toFixed(1)],
    vsz: ["VSZ", 6, "r", (p) => p.vsz], rss: ["RSS", 5, "r", (p) => p.rss], tty: ["TT", 8, "l", (p) => p.tty], tname: ["TTY", 8, "l", (p) => p.tty],
    stat: ["STAT", 4, "l", (p) => p.stat], s: ["S", 1, "l", (p) => p.stat[0]], ni: ["NI", 3, "r", () => 0], nice: ["NI", 3, "r", () => 0],
    pri: ["PRI", 3, "r", () => 80], time: ["TIME", 8, "r", (p) => cpuTime(p.cpu, true)], cputime: ["TIME", 8, "r", (p) => cpuTime(p.cpu, true)],
    etime: ["ELAPSED", 11, "r", (p, c) => elapsed(c.now - p.start)], etimes: ["ELAPSED", 7, "r", (p, c) => Math.floor((c.now - p.start) / 1000)],
    stime: ["STIME", 5, "r", (p, c) => c.stime(p.start)], start: ["STARTED", 8, "r", (p, c) => c.stime(p.start)],
    lstart: ["STARTED", 24, "l", (p, c) => c.lstart(p.start)], gid: ["GID", 5, "r", (p, c) => c.gid(p.uid)], group: ["GROUP", 8, "l", (p, c) => c.gname(c.gid(p.uid))],
    c: ["C", 2, "r", () => 0], sz: ["SZ", 5, "r", (p) => Math.ceil(p.vsz / 4)], f: ["F", 1, "r", (p) => (p.uid === 0 ? 4 : 0)],
    wchan: ["WCHAN", 6, "l", (p) => (p.self ? "-" : "do_wai")], addr: ["ADDR", 4, "r", () => "-"],
  };
  function cpuTime(sec, long) {
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    return long ? p2(h) + ":" + p2(m) + ":" + p2(s) : h * 60 + m + ":" + p2(s);
  }
  function elapsed(ms) {
    let s = Math.max(0, Math.floor(ms / 1000));
    const d = Math.floor(s / 86400); s -= d * 86400;
    const h = Math.floor(s / 3600); s -= h * 3600;
    const m = Math.floor(s / 60); s -= m * 60;
    return (d ? d + "-" : "") + (d || h ? p2(h) + ":" : "") + p2(m) + ":" + p2(s);
  }
  G.register("ps", {
    pkg: "procps-ng", summary: "report a snapshot of the current processes", ownHelp: true, usage: "ps [options]", sim: true,
    version: "4.0.6", versionText: "ps from " + PROCPS + "\n",
    description: ["Display information about running processes. With no options, list the processes of the current terminal. Common forms: ps -e (every process), ps -ef (full format), ps aux (BSD style, with CPU and memory use), ps -u USER, ps -p PID, ps -o pid,comm (choose the columns).",
      "In this sandbox the process list is a small fixed table: the system services, your login session and your shell. ps comes from procps-ng, not GNU."],
    flags: { "-e": "select all processes", "-A": "select all processes", "-a": "all with tty, except session leaders", "a": "all with tty, including other users",
      "x": "processes without controlling ttys", "-f": "full-format listing", "-F": "extra full format", "-l": "long format", "u": "user-oriented format",
      "-u": "select by effective user ID or name", "-U": "select by real user ID or name", "-p": "select by process ID", "--pid": "select by process ID",
      "-C": "select by command name", "-o": "user-defined format", "--format": "user-defined format", "--no-headers": "do not print header at all",
      "--sort": "specify sort order", "-H": "show process hierarchy (accepted; the sandbox list is flat)", "h": "no header (BSD)",
      "--no-heading": "do not print header at all", "--user": "select by effective user ID or name", "--User": "select by real user ID or name",
      "-V": "display version information and exit", "V": "display version information and exit" },
    examples: [["ps", "the processes of this terminal"], ["ps aux", "every process with CPU and memory use"], ["ps -ef | grep sshd", "find the ssh daemon"]],
    seeAlso: ["kill", "top", "pgrep"],
    fn(ctx) {
      const a = ctx.args;
      if (a[0] === "--help") { ctx.out(PS_HELP); return 0; }
      if (a.indexOf("-V") >= 0 || a.indexOf("--version") >= 0 || a.indexOf("V") >= 0) { ctx.out("ps from " + PROCPS + "\n"); return 0; }
      const fs = ctx.fs;
      const sel = { all: false, tty: false, notty: false, users: null, pids: null, cmds: null };
      let format = null, full = false, long = false, bsdU = false, noHead = false, sortKey = null, bsd = false;
      const userList = (v) => v.split(/[,\s]+/).filter(Boolean).map((x) => { const u = findUser(fs, x); return u ? u.uid : /^\d+$/.test(x) ? +x : -1; });
      const bad = (msg) => { ctx.err("error: " + msg + "\n\nUsage:\n ps [options]\n\n Try 'ps --help <simple|list|output|threads|misc|all>'\n  or 'ps --help <s|l|o|t|m|a>'\n for additional help text.\n\nFor more details see ps(1).\n"); return 1; };
      for (let i = 0; i < a.length; i++) {
        const s = a[i];
        const val = (rest) => (rest !== "" ? rest : a[++i]);
        if (s === "--no-headers" || s === "--no-heading") { noHead = true; continue; }
        if (/^--sort(=|$)/.test(s)) { sortKey = s.indexOf("=") >= 0 ? s.slice(7) : a[++i]; continue; }
        if (/^--(format|pid|user|User)(=|$)/.test(s)) {
          const k = /^--(\w+)/.exec(s)[1], v = s.indexOf("=") >= 0 ? s.slice(s.indexOf("=") + 1) : a[++i];
          if (v == null) return bad("option " + s + " requires an argument");
          if (k === "format") format = (format ? format + "," : "") + v; else if (k === "pid") sel.pids = (sel.pids || []).concat(v.split(/[,\s]+/).map(Number)); else sel.users = (sel.users || []).concat(userList(v));
          continue;
        }
        if (/^--/.test(s)) return bad("unknown gnu long option");
        if (s[0] === "-") {
          for (let j = 1; j < s.length; j++) {
            const c = s[j];
            if (c === "e" || c === "A") sel.all = true;
            else if (c === "a") sel.tty = true;
            else if (c === "f") full = true;
            else if (c === "F") full = true;
            else if (c === "l") long = true;
            else if (c === "H") continue;
            else if ("uUpCoO".indexOf(c) >= 0) {
              const v = val(s.slice(j + 1));
              if (v == null) return bad("option -" + c + " requires an argument");
              if (c === "u" || c === "U") sel.users = (sel.users || []).concat(userList(v));
              else if (c === "p") { if (!/^[0-9,\s]+$/.test(v)) return bad("process ID list syntax error"); sel.pids = (sel.pids || []).concat(v.split(/[,\s]+/).filter(Boolean).map(Number)); }
              else if (c === "C") sel.cmds = (sel.cmds || []).concat(v.split(","));
              else format = (format ? format + "," : "") + v;
              break;
            } else return bad("unsupported SysV option");
          }
          continue;
        }
        // BSD-style options (no dash)
        if (/^[0-9,]+$/.test(s)) { sel.pids = (sel.pids || []).concat(s.split(",").filter(Boolean).map(Number)); continue; }
        bsd = true;
        for (let j = 0; j < s.length; j++) {
          const c = s[j];
          if (c === "a") sel.tty = true;
          else if (c === "x") sel.notty = true;
          else if (c === "u") bsdU = true;
          else if (c === "e" || c === "w" || c === "f" || c === "h") { if (c === "h") noHead = true; continue; }
          else if (c === "o") { const v = s.slice(j + 1) || a[++i]; format = (format ? format + "," : "") + v; break; }
          else if (c === "p") { const v = s.slice(j + 1) || a[++i]; sel.pids = (sel.pids || []).concat(String(v).split(",").map(Number)); break; }
          else if (c === "U") { const v = s.slice(j + 1) || a[++i]; sel.users = (sel.users || []).concat(userList(String(v))); break; }
          else return bad("unsupported option (BSD syntax)");
        }
      }
      const list = procs(ctx, ctx.argv);
      const uid = ctx.user.uid;
      let rows = list.filter((p) => {
        if (sel.pids || sel.users || sel.cmds) {
          return (sel.pids && sel.pids.indexOf(p.pid) >= 0) || (sel.users && sel.users.indexOf(p.uid) >= 0) || (sel.cmds && sel.cmds.indexOf(p.comm) >= 0) ||
            (sel.all) || (bsd && sel.tty && sel.notty);
        }
        if (sel.all) return true;
        if (bsd) {
          if (sel.tty && sel.notty) return true;
          if (sel.tty) return p.tty !== "?";
          if (sel.notty) return p.uid === uid;
          return p.uid === uid && p.tty === "pts/0";
        }
        if (sel.tty) return p.tty !== "?" && p.pid !== (ctx.sh ? ctx.sh.pid : 4242);
        return p.uid === uid && p.tty === "pts/0";
      });
      if (sortKey) {
        const keys = sortKey.split(",");
        rows = rows.slice().sort((x, y) => {
          for (let k of keys) {
            let dir = 1;
            if (k[0] === "-") { dir = -1; k = k.slice(1); } else if (k[0] === "+") k = k.slice(1);
            const col = PS_COLS[k];
            if (!col) continue;
            const c = { uname: (u) => uname0(fs, u) || String(u), now: now(ctx), stime: () => "", lstart: () => "", gid: () => 0, gname: () => "" };
            const vx = col[3](x, c), vy = col[3](y, c);
            const cmp = typeof vx === "number" && typeof vy === "number" ? vx - vy : String(vx) < String(vy) ? -1 : String(vx) > String(vy) ? 1 : 0;
            if (cmp) return cmp * dir;
          }
          return 0;
        });
      }
      const z = tzOf(ctx);
      const nowMs = now(ctx);
      const cx = {
        uname: (u) => { const n = uname0(fs, u); return n ? (n.length > 8 ? n.slice(0, 7) + "+" : n) : String(u); },
        now: nowMs,
        stime: (t) => (nowMs - t < 86400000 ? strftime("%H:%M", Math.floor(t / 1000), 0, z) : strftime("%b%d", Math.floor(t / 1000), 0, z)),
        lstart: (t) => strftime("%a %b %e %H:%M:%S %Y", Math.floor(t / 1000), 0, z),
        gid: (u) => { const x = fs.users().find((y) => y.uid === u); return x ? x.gid : u; },
        gname: (g) => gname(fs, g) || String(g),
      };
      let cols;
      if (format) {
        cols = [];
        for (const spec of format.split(/[,\s]+/).filter(Boolean)) {
          const m = /^([^=:]+)(?::(\d+))?(?:=(.*))?$/.exec(spec);
          const key = m[1].toLowerCase();
          const def = PS_COLS[key];
          if (!def) { return bad("unknown user-defined format specifier \"" + m[1] + "\""); }
          const head = m[3] != null ? m[3] : def[0];
          cols.push({ head, w: m[2] ? +m[2] : Math.max(def[1], head.length), align: def[2], get: def[3] });
        }
      } else {
        const C = (k, head) => { const d = PS_COLS[k]; return { head: head || d[0], w: Math.max(d[1], (head || d[0]).length), align: d[2], get: d[3] }; };
        if (bsdU) cols = [C("user"), C("pid"), C("%cpu"), C("%mem"), C("vsz"), C("rss"), C("tty", "TTY"), C("stat"), Object.assign(C("start", "START"), { w: 5 }),
          Object.assign(C("time"), { w: 6, get: (p) => cpuTime(p.cpu, false) }), C("command")];
        else if (bsd) cols = [C("pid"), C("tty", "TTY"), C("stat"), Object.assign(C("time"), { w: 6, get: (p) => cpuTime(p.cpu, false) }), C("command")];
        else if (long && full) cols = [C("f"), C("s"), C("user", "UID"), C("pid"), C("ppid"), C("c"), C("pri"), C("ni"), C("addr"), C("sz"), C("wchan"), C("stime"), C("tname"), C("time"), C("cmd")];
        else if (long) cols = [C("f"), C("s"), C("uid"), C("pid"), C("ppid"), C("c"), C("pri"), C("ni"), C("addr"), C("sz"), C("wchan"), C("tname"), C("time"), Object.assign(C("comm", "CMD"), {})];
        else if (full) cols = [C("user", "UID"), C("pid"), C("ppid"), C("c"), C("stime"), C("tname"), C("time"), C("cmd")];
        else cols = [C("pid"), C("tname"), C("time"), C("ucmd")];
      }
      const showHead = !noHead && cols.some((c) => c.head !== "");
      const cell = (c, v, last) => {
        v = String(v);
        if (c.align === "r") return v.padStart(c.w);
        if (last && (c.align === "L" || c.align === "l")) return v;
        if (c.align === "L") return v.length > c.w ? v : v.padEnd(c.w);
        return v.padEnd(c.w);
      };
      const lines = [];
      if (showHead) lines.push(cols.map((c, i) => cell(c, c.head, i === cols.length - 1)).join(" "));
      for (const p of rows) lines.push(cols.map((c, i) => cell(c, c.get(p, cx), i === cols.length - 1)).join(" "));
      const width = ctx.tty ? ctx.cols || 80 : Infinity;
      ctx.out(lines.map((l) => (l.length > width ? l.slice(0, width) : l).replace(/ +$/, "")).join("\n") + (lines.length ? "\n" : ""));
      return rows.length ? 0 : 1;
    },
  });
  const KILL_HELP = "\nUsage:\n kill [options] <pid>|<pid>:<pidfd_ino>|<name>...\n\nForcibly terminate a process.\n\nOptions:\n" +
    " -a, --all              do not restrict the name-to-pid conversion to processes\n                          with the same uid as the present process\n" +
    " -s, --signal <signal>  send this <signal> instead of SIGTERM\n -q, --queue <value>    use sigqueue(2), not kill(2), and pass <value> as data\n" +
    "     --timeout <milliseconds> <follow-up signal>\n                        wait up to timeout and send follow-up signal\n" +
    " -p, --pid              print pids without signaling them\n -l, --list[=<signal>|=0x<sigmask>]\n" +
    "                        list signal names, convert a signal number to a name,\n                          or convert a signal mask to names\n" +
    " -L, --table            list signal names and numbers\n -r, --require-handler  do not send signal if signal handler is not present\n" +
    " -d, --show-process-state <pid>\n                        show signal related fields in /proc/<pid>/status\n" +
    "     --verbose          print pids that will be signaled\n\n -h, --help             display this help\n -V, --version          display version\n\nFor more details see kill(1).\n";
  const KILL_NAMES = ["HUP", "INT", "QUIT", "ILL", "TRAP", "ABRT", "IOT", "BUS", "FPE", "KILL", "USR1", "SEGV", "USR2", "PIPE", "ALRM", "TERM",
    "STKFLT", "CHLD", "CLD", "CONT", "STOP", "TSTP", "TTIN", "TTOU", "URG", "XCPU", "XFSZ", "VTALRM", "PROF", "WINCH", "IO", "POLL", "PWR", "SYS"];
  function killTable() {
    return KILL_NAMES.map((n) => pad(sigNum(n), 2) + " " + padR(n, 8)).concat([pad(34, 2) + " " + padR("RTMIN", 8), pad(64, 2) + " " + padR("RTMAX", 8)]).join("\n") + "\n";
  }
  G.register("kill", {
    pkg: "util-linux", summary: "terminate a process", ownHelp: true, usage: "kill [options] <pid>|<name>...",
    version: "2.42.4", versionText: "kill from util-linux 2.42.4 (with: sigqueue, pidfd, pidfdino)\n",
    description: ["Send a signal (TERM by default) to the processes with the given PIDs or names. kill -l lists the signal names.",
      "Bash has a kill builtin that runs first when you type kill; /usr/bin/kill reaches this program, which comes from util-linux, not GNU. In this sandbox the process table is small and fixed: signalling your own processes succeeds, other users' processes give 'Operation not permitted'."],
    flags: { "-s": "send this signal instead of SIGTERM", "--signal": "send this signal instead of SIGTERM", "-l": "list signal names, or convert a signal number to a name",
      "--list": "list signal names, or convert a signal number to a name", "-L": "list signal names and numbers", "--table": "list signal names and numbers",
      "-a": "do not restrict the name-to-pid conversion to processes with the same uid as the present process", "--all": "do not restrict the name-to-pid conversion to processes with the same uid as the present process",
      "-p": "print pids without signaling them", "--pid": "print pids without signaling them", "--verbose": "print pids that will be signaled",
      "-q": "use sigqueue(2), not kill(2), and pass value as data", "--queue": "use sigqueue(2), not kill(2), and pass value as data",
      "-h": "display this help", "-V": "display version" },
    examples: [["kill 4300", "ask process 4300 to terminate"], ["kill -9 4300", "force it (SIGKILL)"], ["/usr/bin/kill -L", "the table of signal numbers"]],
    seeAlso: ["ps", "pkill", "timeout"],
    fn(ctx) {
      const done = own(ctx, KILL_HELP, "kill from util-linux 2.42.4 (with: sigqueue, pidfd, pidfdino)\n", { short: { "-h": "--help", "-V": "--version" } });
      if (done != null) return done;
      const a = ctx.args;
      let sig = 15, all = false, printPid = false, verbose = false;
      let i = 0;
      const unknown = (s) => { ctx.err("kill: unknown signal " + s + "; valid signals:\n" + killTable()); return 1; };
      for (; i < a.length; i++) {
        const s = a[i];
        if (s === "--") { i++; break; }
        if (s === "-l" || s === "--list" || /^--list=/.test(s)) {
          const v = s.indexOf("=") > 0 ? s.slice(7) : a[i + 1];
          if (v == null) { ctx.out(KILL_NAMES.join("\n") + "\nRT<N>\nRTMIN+<N>\nRTMAX-<N>\n"); return 0; }
          if (a.length > i + (s.indexOf("=") > 0 ? 1 : 2)) { ctx.err("kill: too many arguments\n"); return 1; }
          if (/^\d+$/.test(v)) {
            const n = +v & (+v > 128 ? 0x7f : 0xff);
            if (n === 0) { ctx.out("0\n"); return 0; }
            if (n >= 1 && n <= 64 && (n <= 31 || n >= 34)) { ctx.out(sigName(n) + "\n"); return 0; }
            ctx.err("kill: unknown signal: " + v + "\n");
            return 1;
          }
          const n = sigNum(v);
          if (n < 0) { ctx.err("kill: unknown signal: " + v + "\n"); return 1; }
          ctx.out(sigName(n) + "\n");
          return 0;
        }
        if (s === "-L" || s === "--table") { ctx.out(killTable()); return 0; }
        if (s === "-s" || s === "--signal" || s === "-n") {
          const v = a[++i];
          if (v == null) { ctx.err("kill: not enough arguments\n"); return 1; }
          sig = sigNum(v);
          if (sig < 0) return unknown(v);
          continue;
        }
        if (s === "-a" || s === "--all") { all = true; continue; }
        if (s === "-p" || s === "--pid") { printPid = true; continue; }
        if (s === "--verbose") { verbose = true; continue; }
        if (s === "-q" || s === "--queue") { i++; continue; }
        if (/^-[0-9]+$/.test(s) || /^-[A-Za-z]/.test(s)) {
          const n = sigNum(s.slice(1));
          if (n < 0 || (n > 31 && n < 34)) { ctx.err("kill: invalid signal name or number: " + s.slice(1) + "\n"); return 1; }
          sig = n;
          continue;
        }
        break;
      }
      const targets = a.slice(i);
      if (!targets.length) { ctx.err("kill: not enough arguments\n"); return 1; }
      const list = procs(ctx, null);
      let okN = 0, bad = 0;
      for (const t of targets) {
        let matched;
        if (/^-?\d+$/.test(t)) {
          const pid = +t;
          const p = list.find((x) => x.pid === pid);
          if (printPid) { if (p) ctx.out(pid + "\n"); continue; }
          if (!p) { ctx.err("kill: sending signal to " + t + " failed: No such process\n"); bad++; continue; }
          if (p.uid !== ctx.user.uid && ctx.user.uid !== 0) { ctx.err("kill: sending signal to " + t + " failed: Operation not permitted\n"); bad++; continue; }
          if (verbose) ctx.out("sending signal " + sig + " to pid " + pid + "\n");
          okN++;
          continue;
        }
        matched = list.filter((x) => x.comm === t && (all || x.uid === ctx.user.uid));
        if (!matched.length) { ctx.err("kill: cannot find process \"" + t + "\"\n"); bad++; continue; }
        for (const p of matched) {
          if (printPid) { ctx.out(p.pid + "\n"); continue; }
          if (p.uid !== ctx.user.uid && ctx.user.uid !== 0) { ctx.err("kill: sending signal to " + p.pid + " failed: Operation not permitted\n"); bad++; continue; }
          if (verbose) ctx.out("sending signal " + sig + " to pid " + p.pid + "\n");
          okN++;
        }
      }
      if (!bad) return 0;
      return okN ? 64 : 1;
    },
  });

  /* ---------------------------------------------------------------- */
  /* watch (procps-ng)                                                  */
  /* ---------------------------------------------------------------- */
  const WATCH_HELP = "\nUsage:\n watch [options] command\n\nOptions:\n" +
    "  -b, --beep             beep if command has a non-zero exit\n  -c, --color            interpret ANSI color and style sequences\n" +
    "  -C, --no-color         do not interpret ANSI color and style sequences\n  -d, --differences[=<permanent>]\n" +
    "                         highlight changes between updates\n  -e, --errexit          exit if command has a non-zero exit\n" +
    "  -f, --follow           Follow the output and don't clear screen\n  -g, --chgexit          exit when output from command changes\n" +
    "  -q, --equexit <cycles>\n                         exit when output from command does not change\n" +
    "  -n, --interval <secs>  seconds to wait between updates\n  -p, --precise          -n includes command running time\n" +
    "  -r, --no-rerun         do not rerun program on window resize\n  -s, --shotsdir         directory to store screenshots\n" +
    "  -t, --no-title         turn off header\n  -w, --no-wrap          turn off line wrapping\n" +
    "  -x, --exec             pass command to exec instead of \"sh -c\"\n\n -h, --help     display this help and exit\n" +
    " -v, --version  output version information and exit\n\nFor more details see watch(1).\n";
  G.register("watch", {
    pkg: "procps-ng", summary: "execute a program periodically, showing output fullscreen", ownHelp: true, usage: "watch [options] command", sim: true,
    version: "4.0.6", versionText: "watch from " + PROCPS + "\n",
    description: ["Run a command again and again (every 2 seconds by default) and show its output full screen, so you can watch it change. Press Ctrl+C to stop.",
      "In this sandbox watch shows one screen: the header line and one run of the command. watch comes from procps-ng, not GNU."],
    flags: { "-n": "seconds to wait between updates", "--interval": "seconds to wait between updates", "-t": "turn off header", "--no-title": "turn off header",
      "-d": "highlight changes between updates", "--differences": "highlight changes between updates", "-x": "pass command to exec instead of \"sh -c\"",
      "--exec": "pass command to exec instead of \"sh -c\"", "-b": "beep if command has a non-zero exit", "--beep": "beep if command has a non-zero exit",
      "-e": "exit if command has a non-zero exit", "--errexit": "exit if command has a non-zero exit", "-g": "exit when output from command changes",
      "--chgexit": "exit when output from command changes", "-c": "interpret ANSI color and style sequences", "--color": "interpret ANSI color and style sequences",
      "-p": "-n includes command running time", "--precise": "-n includes command running time", "-w": "turn off line wrapping", "--no-wrap": "turn off line wrapping",
      "-C": "do not interpret ANSI color and style sequences", "--no-color": "do not interpret ANSI color and style sequences",
      "-f": "follow the output and don't clear screen", "--follow": "follow the output and don't clear screen",
      "-q": "exit when output from command does not change", "--equexit": "exit when output from command does not change",
      "-r": "do not rerun program on window resize", "--no-rerun": "do not rerun program on window resize",
      "-s": "directory to store screenshots", "--shotsdir": "directory to store screenshots",
      "-h": "display this help and exit", "-v": "output version information and exit" },
    examples: [["watch -n 5 df -h", "show disk space every five seconds"], ["watch -d ls -l", "highlight what changed in a directory listing"]],
    seeAlso: ["sleep", "top"],
    fn(ctx) {
      const a = ctx.args;
      const r = G.getopt(a, { short: "bcCd::efgq:n:prs:twxhv", long: { beep: "b", color: "c", "no-color": "C", differences: "d", errexit: "e", follow: "f",
        chgexit: "g", equexit: "q", interval: "n", precise: "p", "no-rerun": "r", shotsdir: "s", "no-title": "t", "no-wrap": "w", exec: "x", help: "h", version: "v" }, permute: false });
      if (r.error) { ctx.err("watch: " + r.error + "\n" + WATCH_HELP); return 1; }
      if (r.opts.h) { ctx.out(WATCH_HELP); return 0; }
      if (r.opts.v) { ctx.out("watch from " + PROCPS + "\n"); return 0; }
      if (!r.rest.length) { ctx.err(WATCH_HELP); return 1; }
      let interval = 2;
      if (r.opts.n != null) {
        const v = parseFloat(String(r.opts.n).replace(",", "."));
        if (isNaN(v)) { ctx.err("watch: failed to parse argument: '" + r.opts.n + "'\n"); return 1; }
        interval = Math.max(0.1, v);
      }
      const cmdText = r.rest.join(" ");
      if (!r.opts.t) {
        const left = "Every " + interval.toFixed(1) + "s: " + cmdText;
        const right = hostName(ctx) + ": " + strftime("%a %b %e %H:%M:%S %Y", seconds(ctx), 0, tzOf(ctx));
        const w = ctx.cols || 80;
        const gap = w - left.length - right.length;
        ctx.out((gap >= 1 ? left + " ".repeat(gap) + right : left.slice(0, Math.max(0, w - right.length - 1)) + " " + right) + "\n\n");
      }
      let st;
      if (r.opts.x) {
        const res = execProgram(ctx, r.rest, { stdin: "" });
        if (res.code) { ctx.err("watch: " + r.rest[0] + ": " + G.strerror(res.code) + "\n"); st = res.status; } else st = res.status;
      } else {
        const res = ctx.sh.run(cmdText, { stdin: "" });
        ctx.out(res.stdout);
        ctx.err(res.stderr);
        st = res.status;
      }
      if (st !== 0 && r.opts.e) { ctx.err("\ncommand exit with a non-zero status, press a key to exit\n"); return 8; }
      return 0;
    },
  });

  /* ---------------------------------------------------------------- */
  /* GNU time (/usr/bin/time) and GNU which                             */
  /* ---------------------------------------------------------------- */
  const TIME_HELP = (prog) => "Usage: " + prog + " [OPTIONS] COMMAND [ARG]...\nRun COMMAND, then print system resource usage.\n\n" +
    "  -a, --append              with -o FILE, append instead of overwriting\n  -f, --format=FORMAT       use the specified FORMAT instead of the default\n" +
    "  -o, --output=FILE         write to FILE instead of STDERR\n  -p, --portability         print POSIX standard 1003.2 conformant string:\n" +
    "                              real %%e\n                              user %%U\n                              sys %%S\n" +
    "  -q, --quiet               do not print information about abnormal program\n                            termination (non-zero exit codes or signals)\n" +
    "  -v, --verbose             print all resource usage information instead of\n                            the default format\n" +
    "  -h,  --help               display this help and exit\n  -V,  --version            output version information and exit\n\n" +
    "Commonly usaged format sequences for -f/--format:\n(see documentation for full list)\n  %%   a literal '%'\n  %C   command line and arguments\n" +
    "  %c   involuntary context switches\n  %E   elapsed real time (wall clock) in [hour:]min:sec\n  %e   elapsed real time (wall clock) in seconds\n" +
    "  %F   major page faults\n  %M   maximum resident set size in KB\n  %P   percent of CPU this job got\n  %R   minor page faults\n" +
    "  %S   system (kernel) time in seconds\n  %U   user time in seconds\n  %w   voluntary context switches\n  %x   exit status of command\n\n" +
    "Default output format:\n%Uuser %Ssystem %Eelapsed %PCPU (%Xavgtext+%Davgdata %Mmaxresident)k\n%Iinputs+%Ooutputs (%Fmajor+%Rminor)pagefaults %Wswaps\n\n" +
    "NOTE: your shell may have its own version of time, which usually supersedes\nthe version described here.  Please refer to your shell's documentation\n" +
    "for details about the options it supports.\n\nGNU Time website: <https://www.gnu.org/software/time/>\n" +
    "Full documentation at: <https://www.gnu.org/software/time/manual>\nE-mail bug reports to: bug-time@gnu.org\n";
  const TIME_VERSION = "time (GNU Time) 1.9\nCopyright (C) 2018 Free Software Foundation, Inc.\nLicense GPLv3+: GNU GPL version 3 or later <https://gnu.org/licenses/gpl.html>.\n" +
    "This is free software: you are free to change and redistribute it.\nThere is NO WARRANTY, to the extent permitted by law.\n\nWritten by David Keppel, David MacKenzie, and Assaf Gordon.\n";
  const TIME_DEFAULT = "%Uuser %Ssystem %Eelapsed %PCPU (%Xavgtext+%Davgdata %Mmaxresident)k\n%Iinputs+%Ooutputs (%Fmajor+%Rminor)pagefaults %Wswaps";
  const TIME_VERBOSE = "\tCommand being timed: \"%C\"\n\tUser time (seconds): %U\n\tSystem time (seconds): %S\n\tPercent of CPU this job got: %P\n" +
    "\tElapsed (wall clock) time (h:mm:ss or m:ss): %E\n\tAverage shared text size (kbytes): %X\n\tAverage unshared data size (kbytes): %D\n" +
    "\tAverage stack size (kbytes): %p\n\tAverage total size (kbytes): %K\n\tMaximum resident set size (kbytes): %M\n\tAverage resident set size (kbytes): %t\n" +
    "\tMajor (requiring I/O) page faults: %F\n\tMinor (reclaiming a frame) page faults: %R\n\tVoluntary context switches: %w\n\tInvoluntary context switches: %c\n" +
    "\tSwaps: %W\n\tFile system inputs: %I\n\tFile system outputs: %O\n\tSocket messages sent: %s\n\tSocket messages received: %r\n\tSignals delivered: %k\n" +
    "\tPage size (bytes): %Z\n\tExit status: %x";
  function timeFormat(fmt, d) {
    let o = "";
    for (let i = 0; i < fmt.length; i++) {
      const c = fmt[i];
      if (c === "\\" && i + 1 < fmt.length) {
        const n = fmt[++i];
        o += n === "n" ? "\n" : n === "t" ? "\t" : n === "\\" ? "\\" : "?\\" + n;
        continue;
      }
      if (c !== "%") { o += c; continue; }
      const n = fmt[++i];
      if (n === undefined) { o += "?"; break; }
      const el = d.ms / 1000;
      switch (n) {
        case "%": o += "%"; break;
        case "C": o += d.argv.join(" "); break;
        case "e": o += el.toFixed(2); break;
        case "E": {
          const h = Math.floor(el / 3600), m = Math.floor((el % 3600) / 60), s = el % 60;
          o += h ? h + ":" + p2(m) + ":" + p2(Math.floor(s)) : m + ":" + s.toFixed(2).padStart(5, "0");
          break;
        }
        case "U": case "S": o += "0.00"; break;
        case "P": o += "0%"; break;
        case "x": o += d.signaled ? 0 : d.status; break;
        case "M": o += 1344; break;
        case "R": o += 69; break;
        case "w": o += 1; break;
        case "Z": o += 4096; break;
        case "X": case "D": case "K": case "F": case "W": case "c": case "I": case "O": case "s": case "r": case "k": case "p": case "t": o += "0"; break;
        default: o += "?" + n;
      }
    }
    return o;
  }
  G.register("time", {
    pkg: "time", summary: "run programs and summarize system resource usage", ownHelp: true, usage: "time [OPTIONS] COMMAND [ARG]...",
    version: "1.9", versionText: TIME_VERSION,
    description: ["Run COMMAND, then print how long it took and what resources it used, on standard error.",
      "Typing 'time' at the bash prompt runs bash's own time keyword, which prints real, user and sys times; run /usr/bin/time to reach GNU time. In this sandbox the elapsed time is the terminal's simulated clock (sleep moves it) and CPU times are 0.00."],
    flags: { "-a": "with -o FILE, append instead of overwriting", "--append": "with -o FILE, append instead of overwriting",
      "-f": "use the specified FORMAT instead of the default", "--format=FORMAT": "use the specified FORMAT instead of the default",
      "-o": "write to FILE instead of STDERR", "--output=FILE": "write to FILE instead of STDERR",
      "-p": "print POSIX standard 1003.2 conformant string: real, user and sys", "--portability": "print POSIX standard 1003.2 conformant string: real, user and sys",
      "-q": "do not print information about abnormal program termination (non-zero exit codes or signals)", "--quiet": "do not print information about abnormal program termination (non-zero exit codes or signals)",
      "-v": "print all resource usage information instead of the default format", "--verbose": "print all resource usage information instead of the default format",
      "-h": "display this help and exit", "-V": "output version information and exit" },
    examples: [["/usr/bin/time -p sleep 1", "real, user and sys in POSIX format"], ["/usr/bin/time -f '%e seconds' sleep 2", "just the elapsed seconds"], ["/usr/bin/time -v ls", "every resource figure"]],
    seeAlso: ["times", "sleep"],
    fn(ctx) {
      const r = G.getopt(ctx.args, { short: "af:o:pqvhV", long: { append: "a", format: "f", output: "o", portability: "p", quiet: "q", verbose: "v", help: "h", version: "V" }, permute: false });
      if (r.error) { ctx.err(ctx.name + ": " + r.error + "\nTry '" + ctx.name + " --help' for more information.\n"); return 125; }
      const o = r.opts;
      if (o.h) { ctx.out(TIME_HELP(ctx.name)); return 0; }
      if (o.V) { ctx.out(TIME_VERSION); return 0; }
      if (!r.rest.length) { ctx.err(ctx.name + ": missing program to run\nTry '" + ctx.name + " --help' for more information.\n"); return 125; }
      let fmt = TIME_DEFAULT;
      if (o.f != null) fmt = o.f;
      if (o.p) fmt = "real %e\nuser %U\nsys %S";
      if (o.v) fmt = TIME_VERBOSE;
      let outFile = null;
      if (o.o != null) {
        try { ctx.fs.write(o.o, "", { append: !!o.a }); outFile = o.o; } catch (e) {
          if (!(e instanceof G.FsError)) throw e;
          ctx.err(ctx.name + ": " + o.o + ": " + e.message + "\n");
          return 125;
        }
      }
      const sh = ctx.sh;
      const t0 = sh.clock.t;
      const argv = r.rest;
      let res;
      try { res = execProgram(ctx, argv); } catch (e) {
        // the command filled a pipe whose reader has gone (yes | head): it died of SIGPIPE and
        // GNU time, which writes to standard error, lives on to report it
        const o1 = ctx.io && ctx.io.fds[1];
        if (e !== G.SIGPIPE || sh._sysTimedOut || !(o1 && o1.full && !o1.tty)) throw e;
        res = { status: 141, signaled: true };
      }
      let status = res.status;
      if (res.code) ctx.err(ctx.name + ": cannot run " + argv[0] + ": " + G.strerror(res.code) + "\n");
      if (sh.clock.t === t0) sh.clock.t += 1;
      const ms = sh.clock.t - t0;
      let report = "";
      if (status !== 0 && !o.q && !o.p) report += status > 128 && status < 160 ? "Command terminated by signal " + (status - 128) + "\n" : "Command exited with non-zero status " + status + "\n";
      report += timeFormat(fmt, { ms: Math.round(ms / 10) * 10, argv, status, signaled: !!res.signaled }) + "\n";
      if (outFile) ctx.fs.write(outFile, report, { append: true });
      else ctx.err(report);
      return status;
    },
  });
  const WHICH_HELP = "Usage: which [options] [--] COMMAND [...]\nWrite the full path of COMMAND(s) to standard output.\n\n" +
    "  --version, -[vV] Print version and exit successfully.\n  --help,          Print this help and exit successfully.\n" +
    "  --skip-dot       Skip directories in PATH that start with a dot.\n  --skip-tilde     Skip directories in PATH that start with a tilde.\n" +
    "  --show-dot       Don't expand a dot to current directory in output.\n  --show-tilde     Output a tilde for HOME directory for non-root.\n" +
    "  --tty-only       Stop processing options on the right if not on tty.\n  --all, -a        Print all matches in PATH, not just the first\n" +
    "  --read-alias, -i Read list of aliases from stdin.\n  --skip-alias     Ignore option --read-alias; don't read stdin.\n" +
    "  --read-functions Read shell functions from stdin.\n  --skip-functions Ignore option --read-functions; don't read stdin.\n\n" +
    "Recommended use is to write the output of (alias; declare -f) to standard\ninput, so that which can show aliases and shell functions. See which(1) for\n" +
    "examples.\n\nIf the options --read-alias and/or --read-functions are specified then the\noutput can be a full alias or function definition, optionally followed by\n" +
    "the full path of each command used inside of those.\n\nReport bugs to <which-bugs@gnu.org>.\n";
  const WHICH_VERSION = "GNU which v2.26, Copyright (C) 1999 - 2026 Carlo Wood.\nGNU which comes with ABSOLUTELY NO WARRANTY;\n" +
    "This program is free software; your freedom to use, change\nand distribute this program is protected by the GPL.\n";
  G.register("which", {
    pkg: "which", summary: "shows the full path of (shell) commands", ownHelp: true, usage: "which [options] [--] COMMAND [...]",
    version: "2.26", versionText: WHICH_VERSION,
    description: ["Print the full path of each COMMAND that would run, by searching the directories in PATH. Exit status is the number of commands that were not found.",
      "which only knows programs in PATH: shell builtins, functions and aliases are invisible to it unless you pass them on standard input. Bash's 'type' and 'command -v' know about those."],
    flags: { "-a": "print all matches in PATH, not just the first", "--all": "print all matches in PATH, not just the first",
      "-i": "read list of aliases from stdin", "--read-alias": "read list of aliases from stdin", "--skip-alias": "ignore option --read-alias; don't read stdin",
      "--read-functions": "read shell functions from stdin", "--skip-functions": "ignore option --read-functions; don't read stdin",
      "--skip-dot": "skip directories in PATH that start with a dot", "--skip-tilde": "skip directories in PATH that start with a tilde",
      "--show-dot": "don't expand a dot to current directory in output", "--show-tilde": "output a tilde for HOME directory for non-root",
      "--tty-only": "stop processing options on the right if not on tty", "-v": "print version and exit successfully", "-V": "print version and exit successfully" },
    examples: [["which ls", "prints /usr/bin/ls"], ["which -a python3", "every python3 in PATH, in search order"]],
    seeAlso: ["type", "command", "whereis"],
    fn(ctx) {
      const whichHelp = WHICH_HELP.replace("Usage: which", "Usage: " + ctx.argv[0]);
      const a = ctx.args;
      const o = {};
      let i = 0, ttyStop = false;
      const names = [];
      // getopt_long with argument permutation: options may follow the names
      for (; i < a.length; i++) {
        const s = a[i];
        if (s === "--") { i++; break; }
        if (!/^-/.test(s) || s === "-") { names.push(s); continue; }
        if (ttyStop) continue;
        if (s === "--version" || s === "-v" || s === "-V") { ctx.out(WHICH_VERSION); return 0; }
        if (s === "--help") { ctx.out(whichHelp); return 0; }
        if (s === "--tty-only") { if (!ctx.tty) ttyStop = true; continue; }
        const longs = ["all", "read-alias", "skip-alias", "read-functions", "skip-functions", "skip-dot", "skip-tilde", "show-dot", "show-tilde"];
        if (s.startsWith("--")) {
          const c = longs.filter((x) => x.startsWith(s.slice(2)));
          if (c.length !== 1 && longs.indexOf(s.slice(2)) < 0) { ctx.err(ctx.argv[0] + ": " + (c.length ? "option '" + s + "' is ambiguous" : "unrecognized option '" + s + "'") + "\n" + whichHelp); return 255; }
          o[longs.indexOf(s.slice(2)) >= 0 ? s.slice(2) : c[0]] = true;
          continue;
        }
        for (const c of s.slice(1)) {
          if (c === "a") o.all = true; else if (c === "i") o["read-alias"] = true; else if (c === "v" || c === "V") { ctx.out(WHICH_VERSION); return 0; }
          else { ctx.err(ctx.argv[0] + ": invalid option -- '" + c + "'\n" + whichHelp); return 255; }
        }
      }
      for (; i < a.length; i++) names.push(a[i]);
      if (!names.length) { ctx.err(whichHelp); return 255; }
      const fs = ctx.fs;
      const PATH = ctx.env.PATH == null ? "" : ctx.env.PATH;
      const home = ctx.env.HOME || "";
      const tilde = (p) => (o["show-tilde"] && ctx.user.uid !== 0 && home && (p === home || p.startsWith(home + "/")) ? "~" + p.slice(home.length) : p);
      const isExe = (p) => { const n = statOrNull(fs, p); return !!n && n.type === "file" && fs.access(p, "x"); };
      let fails = 0;
      // aliases and functions on stdin
      const aliases = {}, funcs = {};
      if ((o["read-alias"] && !o["skip-alias"]) || (o["read-functions"] && !o["skip-functions"])) {
        const lines = ctx.stdin.split("\n");
        for (let k = 0; k < lines.length; k++) {
          const l = lines[k];
          let m;
          if (o["read-alias"] && !o["skip-alias"] && (m = /^(?:alias\s+)?([^=\s]+)='(.*)'$/.exec(l))) aliases[m[1]] = l;
          else if (o["read-functions"] && !o["skip-functions"] && (m = /^([A-Za-z_][\w-]*)\s*\(\)\s*$/.exec(l))) {
            let body = l + "\n";
            for (k++; k < lines.length; k++) { body += lines[k] + "\n"; if (lines[k] === "}") break; }
            funcs[m[1]] = body;
          }
        }
      }
      for (const nm of names) {
        if (aliases[nm]) { ctx.out(aliases[nm].startsWith("alias ") ? aliases[nm] + "\n" : "alias " + aliases[nm] + "\n"); if (!o.all) continue; }
        if (funcs[nm]) { ctx.out(funcs[nm]); if (!o.all) continue; }
        let found = false;
        if (nm.indexOf("/") >= 0) {
          if (isExe(nm)) {
            found = true;
            let p = nm;
            if (p.startsWith("./") && !o["show-dot"]) p = fs.abs(p);
            ctx.out(tilde(p) + "\n");
          } else {
            const k = nm.lastIndexOf("/");
            let dir = nm.slice(0, k) || "/";
            if (!dir.startsWith("/") && !dir.startsWith(".")) dir = "./" + dir;
            ctx.err(ctx.argv[0] + ": no " + nm.slice(k + 1) + " in (" + dir + ")\n");
            fails++;
          }
          continue;
        } else {
          for (const d0 of PATH.split(":")) {
            const d = d0 === "" ? "." : d0;
            if (o["skip-dot"] && d.startsWith(".")) continue;
            if (o["skip-tilde"] && (d.startsWith("~") || (home && d.startsWith(home)))) continue;
            const p = d.replace(/\/+$/, "") + "/" + nm;
            if (!isExe(p)) continue;
            found = true;
            let shown;
            if (d.startsWith("/")) shown = p;
            else if (o["show-dot"] && (d === "." || d.startsWith("./"))) shown = p;
            else shown = fs.abs(p);
            ctx.out(tilde(shown) + "\n");
            if (!o.all) break;
          }
        }
        if (!found && !aliases[nm] && !funcs[nm]) { ctx.err(ctx.argv[0] + ": no " + nm + " in (" + PATH + ")\n"); fails++; }
      }
      return fails;
    },
  });
})();
