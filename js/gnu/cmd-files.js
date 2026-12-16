/* =====================================================================
   Carino Learn — GNU terminal: files and directories (coreutils + file)
   ls dir vdir dircolors cp dd install mv rm shred link ln mkdir mkfifo
   mknod readlink rmdir unlink chown chgrp chmod touch df du stat
   basename dirname pathchk mktemp realpath pwd file
   Registers into window.GNUSH (js/gnu/sh.js). Plain browser script.
   Also exports GNUSH.lsColor (colour classes for file names) and
   GNUSH.fileutil (small helpers: human sizes, mode parsing, dates).
   ===================================================================== */
(() => {
  "use strict";
  const G = window.GNUSH;
  if (!G || !G.register) return;
  const FsError = G.FsError;
  const cmpBytes = G.cmpBytes || ((a, b) => (a < b ? -1 : a > b ? 1 : 0));

  /* ---------------------------------------------------------------- */
  /* Quoting (GNU quotearg styles)                                      */
  /* ---------------------------------------------------------------- */
  const SHELL_SPECIAL = /[ \t\n!"$&'()*;<>?[\\\]^`{|}]/;
  function needsQuote(s) {
    return s === "" || SHELL_SPECIAL.test(s) || /^[#~]/.test(s) || /[\x00-\x1f\x7f]/.test(s);
  }
  function ctrlEsc(c) {
    const m = { "\n": "\\n", "\t": "\\t", "\r": "\\r", "\x07": "\\a", "\b": "\\b", "\f": "\\f", "\v": "\\v", "\x1b": "\\E" };
    if (m[c]) return m[c];
    return "\\" + c.charCodeAt(0).toString(8).padStart(3, "0");
  }
  // shell-escape quoting; always = shell-escape-always
  function shq(s, always) {
    s = String(s);
    if (!always && !needsQuote(s)) return s;
    if (/[\x00-\x1f\x7f]/.test(s)) {
      let out = "", lit = "";
      const flush = () => { if (lit) { out += "'" + lit.replace(/'/g, "'\\''") + "'"; lit = ""; } };
      for (const c of s) {
        if (/[\x00-\x1f\x7f]/.test(c)) { flush(); out += "$'" + ctrlEsc(c) + "'"; } else lit += c;
      }
      flush();
      return out;
    }
    if (s.indexOf("'") < 0) return "'" + s + "'";
    if (!/[\\"$`!]/.test(s)) return '"' + s + '"';
    return "'" + s.replace(/'/g, "'\\''") + "'";
  }
  const qa = (s) => shq(s, true);          // quoteaf: file names in messages
  const qf = (s) => shq(s, false);         // quotef: only when needed
  const lq = (s) => "\u2018" + s + "\u2019"; // quote(): locale quotes in C.UTF-8
  function cq(s) {                          // -Q / c style
    let o = '"';
    for (const c of String(s)) {
      if (c === '"' || c === "\\") o += "\\" + c;
      else if (/[\x00-\x1f\x7f]/.test(c)) o += ctrlEsc(c).replace("\\E", "\\033");
      else o += c;
    }
    return o + '"';
  }
  function escq(s) {                        // -b / escape style
    let o = "";
    for (const c of String(s)) {
      if (c === " ") o += "\\ ";
      else if (c === "\\") o += "\\\\";
      else if (/[\x00-\x1f\x7f]/.test(c)) o += ctrlEsc(c).replace("\\E", "\\033");
      else o += c;
    }
    return o;
  }

  /* ---------------------------------------------------------------- */
  /* Small helpers                                                      */
  /* ---------------------------------------------------------------- */
  const pad = (s, w) => { s = String(s); return s.length >= w ? s : " ".repeat(w - s.length) + s; };
  const padR = (s, w) => { s = String(s); return s.length >= w ? s : s + " ".repeat(w - s.length); };
  const z2 = (n) => String(n).padStart(2, "0");
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  function isoTime(ms, nanos) {
    const d = new Date(ms);
    let s = d.getUTCFullYear() + "-" + z2(d.getUTCMonth() + 1) + "-" + z2(d.getUTCDate()) + " " +
      z2(d.getUTCHours()) + ":" + z2(d.getUTCMinutes()) + ":" + z2(d.getUTCSeconds());
    if (nanos !== false) s += "." + String(((ms % 1000) + 1000) % 1000).padStart(3, "0") + "000000";
    return s + " +0000";
  }
  const secs = (ms) => Math.floor(ms / 1000);

  function blocks512(n) {
    if (!n) return 0;
    if (n.type === "dir") return 8;
    if (n.type === "file") return Math.ceil((n.size || 0) / 4096) * 8;
    return 0;
  }
  function baseName(p) {
    p = String(p);
    if (/^\/+$/.test(p)) return "/";
    p = p.replace(/\/+$/, "");
    const i = p.lastIndexOf("/");
    return i >= 0 ? p.slice(i + 1) : p;
  }
  function dirName(p) {
    p = String(p);
    if (/^\/+$/.test(p)) return "/";
    p = p.replace(/\/+$/, "");
    const i = p.lastIndexOf("/");
    if (i < 0) return ".";
    const d = p.slice(0, i).replace(/\/+$/, "");
    return d === "" ? "/" : d;
  }
  function joinPath(dir, name) {
    if (dir === "/") return "/" + name;
    return dir.replace(/\/+$/, "") + "/" + name;
  }
  // GNU human_readable(). mode "ceil" (ls, du, df) or "round" (dd)
  function human(bytes, opt) {
    opt = opt || {};
    const base = opt.si ? 1000 : 1024;
    const units = opt.si ? ["k", "M", "G", "T", "P", "E", "Z", "Y", "R", "Q"] : ["K", "M", "G", "T", "P", "E", "Z", "Y", "R", "Q"];
    const rnd = opt.round === "round" ? Math.round : (x) => Math.ceil(x - 1e-9);
    bytes = Math.max(0, bytes);
    if (bytes < base) return String(rnd(bytes)) + (opt.space ? " " + (opt.unitB ? "B" : "") : "");
    let e = 0, den = 1;
    while (bytes / den >= base && e < units.length) { den *= base; e++; }
    for (;;) {
      const v = bytes / den;
      let txt;
      if (v < 10) {
        const t = rnd(v * 10);
        if (t >= 100) txt = "10";
        else txt = (t / 10).toFixed(1);
      } else {
        const t = rnd(v);
        if (t >= base && e < units.length) { den *= base; e++; continue; }
        txt = String(t);
      }
      let u = units[e - 1];
      if (opt.unitB) u = opt.si ? u + "B" : u + "iB";
      return txt + (opt.space ? " " : "") + u;
    }
  }
  // GNU block-size option ("1K", "M", "1000", "KB", "MiB") -> { size, suffix }
  function parseBlockSize(s) {
    const m = /^(\d*)([KMGTPEZYRQkb]?)((?:iB|B)?)$/.exec(String(s));
    if (!m || (m[1] === "" && m[2] === "") || (m[1] !== "" && +m[1] === 0)) return null;
    if (m[2] === "b") return m[1] === "" ? null : { size: (+m[1] || 1) * 512, suffix: "" };
    const pw = "KMGTPEZYRQ".indexOf(m[2].toUpperCase()) + 1;
    const base = m[3] === "B" ? 1000 : 1024;
    const mult = m[2] ? Math.pow(base, pw) : 1;
    const n = m[1] === "" ? 1 : +m[1];
    return { size: n * mult, suffix: m[1] === "" ? m[2] + m[3] : "" };
  }

  // tail of a node: what a path refers to
  function tryStat(fs, p, follow) {
    try { return follow === false ? fs.lstat(p) : fs.stat(p); } catch (e) { if (e instanceof FsError) return null; throw e; }
  }

  function readYes(ctx) {
    const r = ctx.readLine ? ctx.readLine() : null;
    if (!r) return false;
    return /^\s*[yY]/.test(r.text);
  }

  function typeWord(n) {
    switch (n.type) {
      case "dir": return "directory";
      case "symlink": return "symbolic link";
      case "fifo": return "fifo";
      case "chr": return "character special file";
      case "blk": return "block special file";
      case "sock": return "socket";
      default: return n.size ? "regular file" : "regular empty file";
    }
  }
  const permStr = (mode) => G.modeString({ type: "file", mode }).slice(1);
  const oct4 = (m) => (m & 0o7777).toString(8).padStart(4, "0");
  function rawMode(n) {
    const t = { file: 0o100000, dir: 0o40000, symlink: 0o120000, fifo: 0o10000, chr: 0o20000, blk: 0o60000, sock: 0o140000 }[n.type] || 0;
    return t | (n.mode & 0o7777);
  }
  const major = (rdev) => (rdev >> 8) & 0xfff;
  const minor = (rdev) => rdev & 0xff;
  // a device number per mount
  const DEVS = { "/": [8, 2], "/boot": [8, 1], "/tmp": [0, 38], "/dev": [0, 5] };
  function devOf(fs, p) {
    const m = fs.mountOf ? fs.mountOf(p) : null;
    return DEVS[m ? m.mount : "/"] || [8, 2];
  }

  /* ---------------------------------------------------------------- */
  /* Canonical paths (realpath, readlink -f/-e/-m)                     */
  /* ---------------------------------------------------------------- */
  // mode: "e" all must exist, "E" all but the last, "m" none. Returns absolute path.
  function canonicalize(fs, p, mode, logical) {
    p = String(p);
    if (p === "") throw new FsError("ENOENT", p);
    let start = p[0] === "/" ? [] : (fs.realpath(".").split("/").filter(Boolean));
    if (logical) p = fs.abs(p), start = [];
    let queue = p.split("/");
    const out = start.slice();
    let links = 0;
    let missing = false;
    const realLeft = (q) => q.some((c) => c !== "" && c !== ".");
    while (queue.length) {
      const c = queue.shift();
      if (c === "" || c === ".") continue;
      if (c === "..") { out.pop(); continue; }
      if (missing) {
        if (mode !== "m") throw new FsError("ENOENT", p);
        out.push(c);
        continue;
      }
      const path = "/" + out.concat(c).join("/");
      let node = null;
      try { node = fs.lstat(path); } catch (e) {
        if (!(e instanceof FsError)) throw e;
        if (mode === "m" || (e.code === "ENOENT" && mode === "E" && !realLeft(queue))) { missing = true; out.push(c); continue; }
        throw new FsError(e.code, p);
      }
      if (node.type === "symlink") {
        if (++links > 40) {
          // gnulib: with -m a symlink loop is kept as a plain name
          if (mode === "m") { out.push(c); continue; }
          throw new FsError("ELOOP", p);
        }
        const t = node.target;
        queue = t.split("/").concat(queue);
        if (t[0] === "/") out.length = 0;
        continue;
      }
      if (node.type !== "dir" && (realLeft(queue) || queue.length)) {
        // more components, or a trailing slash: this one has to be a directory
        if (mode === "m") { missing = true; out.push(c); continue; }
        throw new FsError("ENOTDIR", p);
      }
      out.push(c);
    }
    return "/" + out.join("/");
  }
  function relativeTo(path, base) {
    const a = path.split("/").filter(Boolean), b = base.split("/").filter(Boolean);
    let i = 0;
    while (i < a.length && i < b.length && a[i] === b[i]) i++;
    const parts = [];
    for (let k = i; k < b.length; k++) parts.push("..");
    for (let k = i; k < a.length; k++) parts.push(a[k]);
    return parts.length ? parts.join("/") : ".";
  }

  /* ---------------------------------------------------------------- */
  /* Modes (GNU modechange)                                             */
  /* ---------------------------------------------------------------- */
  // Returns a list of changes, or null when the mode is invalid.
  function compileMode(spec) {
    spec = String(spec);
    if (/^[0-7]+$/.test(spec)) {
      const v = parseInt(spec, 8);
      if (v > 0o7777) return null;
      const mentioned = spec.length < 5 ? (v & 0o6000) | 0o1777 : 0o7777;
      return [{ op: "=", flag: "", affected: 0o7777, value: v, mentioned }];
    }
    const out = [];
    for (const clause of spec.split(",")) {
      let i = 0;
      let affected = 0;
      for (; i < clause.length && /[ugoa]/.test(clause[i]); i++) {
        affected |= { u: 0o4700, g: 0o2070, o: 0o1007, a: 0o7777 }[clause[i]];
      }
      if (i >= clause.length) return null;
      while (i < clause.length) {
        const op = clause[i];
        if (!/[-+=]/.test(op)) return null;
        i++;
        let value = 0, flag = "";
        if (i < clause.length && /[ugo]/.test(clause[i])) {
          value = { u: 0o700, g: 0o70, o: 0o7 }[clause[i]];
          flag = "copy";
          i++;
        } else {
          for (; i < clause.length && /[rwxXst]/.test(clause[i]); i++) {
            const c = clause[i];
            if (c === "r") value |= 0o444;
            else if (c === "w") value |= 0o222;
            else if (c === "x") value |= 0o111;
            else if (c === "X") flag = "X";
            else if (c === "s") value |= 0o6000;
            else if (c === "t") value |= 0o1000;
          }
        }
        out.push({ op, flag, affected, value, mentioned: affected ? affected & value : value });
      }
    }
    return out.length ? out : null;
  }
  // out (optional) receives .bits: the mode bits the changes set or cleared (gnulib's mode_bits)
  function adjustMode(oldMode, isDir, umask, changes, out) {
    let m = oldMode & 0o7777, bits = 0;
    for (const ch of changes) {
      const affected = ch.affected;
      const omit = (isDir ? 0o6000 : 0) & ~ch.mentioned;
      let value = ch.value;
      if (ch.flag === "copy") {
        value &= m;
        value |= (value & 0o444 ? 0o444 : 0) | (value & 0o222 ? 0o222 : 0) | (value & 0o111 ? 0o111 : 0);
      } else if (ch.flag === "X") {
        if ((m & 0o111) || isDir) value |= 0o111;
      }
      value &= (affected ? affected : ~umask) & ~omit;
      if (ch.op === "=") {
        const preserved = (affected ? ~affected : 0) | omit;
        bits |= 0o7777 & ~preserved;
        m = (m & preserved) | value;
      } else if (ch.op === "+") { bits |= value; m |= value; }
      else { bits |= value; m &= ~value; }
    }
    if (out) out.bits = bits;
    return m & 0o7777;
  }

  /* ---------------------------------------------------------------- */
  /* Dates (touch -d, -t)                                               */
  /* ---------------------------------------------------------------- */
  const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11 };
  const UNITS = { sec: 1000, second: 1000, min: 60000, minute: 60000, hour: 3600000, day: 86400000, week: 604800000, fortnight: 1209600000, month: "M", year: "Y" };
  function parseDate(str, now) {
    let s = String(str).trim().toLowerCase();
    if (s === "") return now - (now % 86400000);
    let m;
    if ((m = /^@(-?\d+(?:\.\d+)?)$/.exec(s))) return Math.round(parseFloat(m[1]) * 1000);
    let date = null;    // [y, mo, d]
    let time = null;    // [h, mi, sec, ms]
    let zone = 0;
    const rel = [];
    s = s.replace(/(\d)t(\d)/, "$1 $2");
    const toks = s.split(/\s+/).filter(Boolean);
    let i = 0;
    const num = (t) => /^\d+$/.test(t);
    while (i < toks.length) {
      const t = toks[i];
      if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t))) { date = [+m[1], +m[2] - 1, +m[3]]; i++; continue; }
      if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/.exec(t))) { let y = +m[3]; if (y < 100) y += y < 69 ? 2000 : 1900; date = [y, +m[1] - 1, +m[2]]; i++; continue; }
      if ((m = /^(\d{1,2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?(z|utc|[+-]\d{2}:?\d{2})?$/.exec(t))) {
        time = [+m[1], +m[2], +(m[3] || 0), m[4] ? Math.round(parseFloat("0." + m[4]) * 1000) : 0];
        if (m[5] && m[5] !== "z" && m[5] !== "utc") { const zz = m[5].replace(":", ""); zone = (zz[0] === "-" ? -1 : 1) * (+zz.slice(1, 3) * 60 + +zz.slice(3, 5)); }
        i++; continue;
      }
      if (t === "z" || t === "utc" || t === "gmt") { zone = 0; i++; continue; }
      if ((m = /^([+-])(\d{2}):?(\d{2})$/.exec(t)) && time) { zone = (m[1] === "-" ? -1 : 1) * (+m[2] * 60 + +m[3]); i++; continue; }
      const mon = MONTHS[t.replace(/\.$/, "").slice(0, 4)] != null ? MONTHS[t.replace(/\.$/, "").slice(0, 4)] : MONTHS[t.slice(0, 3)];
      if (mon != null && /^[a-z]+\.?$/.test(t) && (t.length <= 4 || "january february march april may june july august september october november december".split(" ").indexOf(t) >= 0)) {
        // Mon DD [YYYY]
        const d = toks[i + 1];
        const nowY = new Date(now).getUTCFullYear();
        if (d && num(d)) {
          const y = toks[i + 2] && /^\d{4}$/.test(toks[i + 2]) ? +toks[i + 2] : nowY;
          date = [y, mon, +d];
          i += toks[i + 2] && /^\d{4}$/.test(toks[i + 2]) ? 3 : 2;
          continue;
        }
        return null;
      }
      if (num(t) && toks[i + 1] && MONTHS[toks[i + 1].slice(0, 3)] != null) {
        const y = toks[i + 2] && /^\d{4}$/.test(toks[i + 2]) ? +toks[i + 2] : new Date(now).getUTCFullYear();
        date = [y, MONTHS[toks[i + 1].slice(0, 3)], +t];
        i += toks[i + 2] && /^\d{4}$/.test(toks[i + 2]) ? 3 : 2;
        continue;
      }
      if (/^(mon|tue|wed|thu|fri|sat|sun)[a-z]*,?$/.test(t)) { i++; continue; }
      if (t === "now") { i++; continue; }
      if (t === "today") { i++; continue; }
      if (t === "yesterday") { rel.push([-1, "day"]); i++; continue; }
      if (t === "tomorrow") { rel.push([1, "day"]); i++; continue; }
      if (t === "midnight") { time = [0, 0, 0, 0]; i++; continue; }
      if (t === "noon") { time = [12, 0, 0, 0]; i++; continue; }
      // relative items: [+-]N unit [ago] | next/last unit | unit
      let n = 1, k = i;
      if ((m = /^([+-]?\d+)$/.exec(t))) { n = +m[1]; k = i + 1; } else if (t === "next") { n = 1; k = i + 1; } else if (t === "last") { n = -1; k = i + 1; } else if (t === "this") { n = 0; k = i + 1; }
      const u = toks[k] && toks[k].replace(/s$/, "");
      if (u && UNITS[u] != null) {
        k++;
        if (toks[k] === "ago") { n = -n; k++; }
        rel.push([n, u]);
        i = k;
        continue;
      }
      return null;
    }
    let t;
    if (date) {
      const tm = time || [0, 0, 0, 0];
      t = Date.UTC(date[0], date[1], date[2], tm[0], tm[1], tm[2], tm[3]);
      const chk = new Date(t);
      if (chk.getUTCMonth() !== date[1] || chk.getUTCDate() !== date[2] || tm[0] > 24 || tm[1] > 59 || tm[2] > 60) return null;
    } else if (time) {
      const d = new Date(now);
      t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), time[0], time[1], time[2], time[3]);
      if (time[0] > 24 || time[1] > 59 || time[2] > 60) return null;
    } else t = now;
    t -= zone * 60000;
    for (const [n, u] of rel) {
      const v = UNITS[u];
      if (v === "M" || v === "Y") {
        const d = new Date(t);
        const mo = d.getUTCMonth() + (v === "M" ? n : 12 * n);
        t = Date.UTC(d.getUTCFullYear(), mo, d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds(), d.getUTCMilliseconds());
      } else t += n * v;
    }
    return t;
  }
  // touch -t [[CC]YY]MMDDhhmm[.ss]
  function parseStamp(s, now) {
    const m = /^(\d{8}|\d{10}|\d{12})(?:\.(\d{2}))?$/.exec(s);
    if (!m) return null;
    let d = m[1], y;
    if (d.length === 12) { y = +d.slice(0, 4); d = d.slice(4); } else if (d.length === 10) { y = +d.slice(0, 2); y += y < 69 ? 2000 : 1900; d = d.slice(2); } else y = new Date(now).getUTCFullYear();
    const mo = +d.slice(0, 2) - 1, dd = +d.slice(2, 4), hh = +d.slice(4, 6), mi = +d.slice(6, 8), ss = m[2] ? +m[2] : 0;
    const t = Date.UTC(y, mo, dd, hh, mi, ss);
    const c = new Date(t);
    if (c.getUTCMonth() !== mo || c.getUTCDate() !== dd || hh > 23 || mi > 59 || ss > 60) return null;
    return t;
  }

  /* ---------------------------------------------------------------- */
  /* Colours (ls --color, dircolors, the terminal UI)                    */
  /* ---------------------------------------------------------------- */
  // ls's built-in defaults (used when LS_COLORS is unset)
  const LS_DEFAULT = { rs: "0", di: "01;34", ln: "01;36", mh: "", pi: "33", so: "01;35", do: "01;35", bd: "01;33", cd: "01;33",
    or: "", mi: "", su: "37;41", sg: "30;43", ca: "", tw: "30;42", ow: "34;42", st: "37;44", ex: "01;32", fi: "", no: "" };
  const DIRCOLORS_B = "rs=0:di=01;34:ln=01;36:mh=00:pi=40;33:so=01;35:do=01;35:bd=40;33;01:cd=40;33;01:or=40;31;01:mi=00:su=37;41:sg=30;43:ca=00:tw=30;42:ow=34;42:st=37;44:ex=01;32:" +
    ["7z", "ace", "alz", "apk", "arc", "arj", "bz", "bz2", "cab", "cpio", "crate", "deb", "drpm", "dwm", "dz", "ear", "egg", "esd", "gz", "jar", "lha", "lrz", "lz", "lz4", "lzh", "lzma", "lzo", "pyz", "rar", "rpm", "rz", "sar", "swm", "t7z", "tar", "taz", "tbz", "tbz2", "tgz", "tlz", "txz", "tz", "tzo", "tzst", "udeb", "war", "whl", "wim", "xz", "z", "zip", "zoo", "zst"].map((e) => "*." + e + "=01;31:").join("") +
    ["avif", "jpg", "jpeg", "jxl", "mjpg", "mjpeg", "gif", "bmp", "pbm", "pgm", "ppm", "tga", "xbm", "xpm", "tif", "tiff", "png", "svg", "svgz", "mng", "pcx", "mov", "mpg", "mpeg", "m2v", "mkv", "webm", "webp", "ogm", "mp4", "m4v", "mp4v", "vob", "qt", "nuv", "wmv", "asf", "rm", "rmvb", "flc", "avi", "fli", "flv", "gl", "dl", "xcf", "xwd", "yuv", "cgm", "emf", "ogv", "ogx"].map((e) => "*." + e + "=01;35:").join("") +
    ["aac", "au", "flac", "m4a", "mid", "midi", "mka", "mp3", "mpc", "ogg", "ra", "wav", "oga", "opus", "spx", "xspf"].map((e) => "*." + e + "=00;36:").join("") +
    "*~=00;90:*#=00;90:" +
    ["bak", "crdownload", "dpkg-dist", "dpkg-new", "dpkg-old", "dpkg-tmp", "old", "orig", "part", "rej", "rpmnew", "rpmorig", "rpmsave", "swp", "tmp", "ucf-dist", "ucf-new", "ucf-old"].map((e) => "*." + e + "=00;90:").join("");
  function parseLsColors(str) {
    const map = Object.assign({}, LS_DEFAULT);
    const ext = [];
    for (const item of String(str).split(":")) {
      const k = item.indexOf("=");
      if (k < 0) continue;
      const key = item.slice(0, k), val = item.slice(k + 1);
      if (key[0] === "*") ext.push([key.slice(1), val]);
      else map[key] = val;
    }
    return { map, ext };
  }
  // colour class of a node: di ln or ex fi pi so bd cd su sg tw ow st mh mi
  function colorClass(fs, node, path) {
    if (!node) return "mi";
    switch (node.type) {
      case "dir":
        if ((node.mode & 0o1000) && (node.mode & 0o2)) return "tw";
        if (node.mode & 0o2) return "ow";
        if (node.mode & 0o1000) return "st";
        return "di";
      case "symlink": return path != null && fs && !tryStat(fs, path, true) ? "or" : "ln";
      case "fifo": return "pi";
      case "sock": return "so";
      case "blk": return "bd";
      case "chr": return "cd";
      default:
        if (node.mode & 0o4000) return "su";
        if (node.mode & 0o2000) return "sg";
        if (node.mode & 0o111) return "ex";
        if (node.nlink > 1) return "mh";
        return "fi";
    }
  }
  function sgrFor(colors, cls, name) {
    const map = colors.map;
    if (cls === "fi" || cls === "mh" || cls === "ex" || cls === "su" || cls === "sg") {
      if (cls !== "fi" && cls !== "mh" && map[cls]) return map[cls];
      if (cls === "mh" && map.mh && map.mh !== "00") return map.mh;
      for (let i = colors.ext.length - 1; i >= 0; i--) {
        const [suf, val] = colors.ext[i];
        if (name.length >= suf.length && name.slice(-suf.length).toLowerCase() === suf.toLowerCase()) return val;
      }
      return map.fi || "";
    }
    if (cls === "or" && !map.or) return map.ln;
    if (cls === "mi") return map.mi && map.mi !== "00" ? map.mi : "";
    return map[cls] || "";
  }
  G.lsColor = {
    defaults: LS_DEFAULT,
    dircolors: DIRCOLORS_B,
    // class name ("di", "ln", "ex"...) for a path in the sandbox
    classify(fs, path) { const n = tryStat(fs, path, false); return colorClass(fs, n, path); },
    // SGR code ("01;34") for a path, using LS_COLORS when given
    sgr(fs, path, lsColors) {
      const n = tryStat(fs, path, false);
      const colors = lsColors ? parseLsColors(lsColors) : { map: LS_DEFAULT, ext: [] };
      return sgrFor(colors, colorClass(fs, n, path), baseName(path));
    },
    // CSS-friendly kind for the terminal UI
    kind(fs, path) {
      const c = this.classify(fs, path);
      return { di: "dir", tw: "dir", ow: "dir", st: "dir", ln: "link", or: "orphan", mi: "missing", ex: "exec", su: "exec", sg: "exec",
        pi: "fifo", so: "socket", bd: "device", cd: "device", fi: "file", mh: "file" }[c] || "file";
    },
  };

  /* ---------------------------------------------------------------- */
  /* ls, dir, vdir                                                      */
  /* ---------------------------------------------------------------- */
  const LS_FLAGS = {
    "-a": "do not ignore entries starting with .", "--all": "do not ignore entries starting with .",
    "-A": "do not list implied . and ..", "--almost-all": "do not list implied . and ..",
    "-b": "print C-style escapes for nongraphic characters", "--escape": "print C-style escapes for nongraphic characters",
    "--block-size": "with -l, scale sizes by SIZE when printing them (--block-size=M)",
    "-B": "do not list implied entries ending with ~", "--ignore-backups": "do not list implied entries ending with ~",
    "-c": "with -lt: sort by, and show, ctime (time of last change of file status information); with -l: show ctime and sort by name; otherwise: sort by ctime, newest first",
    "-C": "list entries by columns",
    "--color": "color the output WHEN: always, auto or never (default when WHEN is omitted: always)",
    "-d": "list directories themselves, not their contents", "--directory": "list directories themselves, not their contents",
    "-f": "same as -a -U", "-F": "append indicator (one of */=>@|) to entries", "--classify": "append indicator (one of */=>@|) to entries",
    "--file-type": "likewise, except do not append '*'",
    "--full-time": "like -l --time-style=full-iso",
    "-g": "like -l, but do not list owner",
    "--group-directories-first": "group directories before files",
    "-G": "in a long listing, don't print group names", "--no-group": "in a long listing, don't print group names",
    "-h": "with -l and -s, print sizes like 1K 234M 2G etc.", "--human-readable": "with -l and -s, print sizes like 1K 234M 2G etc.",
    "--si": "likewise, but use powers of 1000 not 1024",
    "-H": "follow symbolic links listed on the command line", "--dereference-command-line": "follow symbolic links listed on the command line",
    "--hide": "do not list implied entries matching shell PATTERN (overridden by -a or -A)",
    "--indicator-style": "append indicator with style WORD to entry names: none, slash (-p), file-type (--file-type), classify (-F)",
    "-i": "print the index number (inode) of each file", "--inode": "print the index number (inode) of each file",
    "-I": "do not list implied entries matching shell PATTERN", "--ignore": "do not list implied entries matching shell PATTERN",
    "-k": "default to 1024-byte blocks for file system usage", "--kibibytes": "default to 1024-byte blocks for file system usage",
    "-l": "use a long listing format",
    "-L": "when showing file information for a symbolic link, show information for the file the link references", "--dereference": "when showing file information for a symbolic link, show information for the file the link references",
    "-m": "fill width with a comma separated list of entries",
    "-n": "like -l, but list numeric user and group IDs", "--numeric-uid-gid": "like -l, but list numeric user and group IDs",
    "-N": "print entry names without quoting", "--literal": "print entry names without quoting",
    "-o": "like -l, but do not list group information",
    "-p": "append / indicator to directories", "-q": "print ? instead of nongraphic characters", "--hide-control-chars": "print ? instead of nongraphic characters",
    "-Q": "enclose entry names in double quotes", "--quote-name": "enclose entry names in double quotes",
    "--quoting-style": "use quoting style WORD for entry names: literal, shell, shell-always, shell-escape, shell-escape-always, c, escape",
    "-r": "reverse order while sorting", "--reverse": "reverse order while sorting",
    "-R": "list subdirectories recursively", "--recursive": "list subdirectories recursively",
    "-s": "print the allocated size of each file, in blocks", "--size": "print the allocated size of each file, in blocks",
    "-S": "sort by file size, largest first",
    "--sort": "sort by WORD instead of name: none (-U), size (-S), time (-t), version (-v), extension (-X), width",
    "--time": "select which timestamp used to display or sort; access time (-u): atime, access, use; change time (-c): ctime, status; modification time (default): mtime, modification",
    "--time-style": "time/date format with -l: full-iso, long-iso, iso, locale, or +FORMAT",
    "-t": "sort by time, newest first; see --time",
    "-T": "assume tab stops at each COLS instead of 8", "--tabsize": "assume tab stops at each COLS instead of 8",
    "-u": "with -lt: sort by, and show, access time; with -l: show access time and sort by name; otherwise: sort by access time, newest first",
    "-U": "do not sort; list entries in directory order",
    "-v": "natural sort of (version) numbers within text",
    "-w": "set output width to COLS. 0 means no limit", "--width": "set output width to COLS. 0 means no limit",
    "-x": "list entries by lines instead of by columns",
    "-X": "sort alphabetically by entry extension",
    "-Z": "print any security context of each file", "--context": "print any security context of each file",
    "-1": "list one file per line",
  };
  const LS_SPEC = {
    short: "aAbBcCdfFgGhHiI:klLmnNopqQrRsStT:uUvw:xXZ1",
    long: {
      all: "a", "almost-all": "A", escape: "b", "ignore-backups": "B", "block-size": "block-size:", color: "color::", colour: "color::",
      directory: "d", classify: "F::", "file-type": "file-type", "full-time": "full-time", "group-directories-first": "gdf",
      "no-group": "G", "human-readable": "h", si: "si", "dereference-command-line": "H", "dereference-command-line-symlink-to-dir": "H2",
      hide: "hide:", "indicator-style": "indicator-style:", inode: "i", ignore: "I", kibibytes: "k", dereference: "L",
      "numeric-uid-gid": "n", literal: "N", "hide-control-chars": "q", "show-control-chars": "show-control-chars", "quote-name": "Q",
      "quoting-style": "quoting-style:", reverse: "r", recursive: "R", size: "s", sort: "sort:", time: "time:", "time-style": "time-style:",
      tabsize: "T", width: "w", context: "Z", format: "format:", author: "author", dired: "D", hyperlink: "hyperlink::", zero: "zero",
    },
  };

  // gnulib filevercmp (ls -v, --sort=version): bytes of the UTF-8 names
  function versionCmp(a, b) {
    const d = fileVerCmp(utf8Bytes(a), utf8Bytes(b));
    return d || cmpBytes(a, b);
  }
  function utf8Bytes(s) {
    const out = [];
    for (const ch of s) {
      let c = ch.codePointAt(0);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
      else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
      else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    return out;
  }
  const isDigitB = (c) => c >= 48 && c <= 57;
  const isAlphaB = (c) => (c >= 65 && c <= 90) || (c >= 97 && c <= 122);
  function fileVerCmp(a, b) {
    if (!a.length) return b.length ? -1 : 0;
    if (!b.length) return 1;
    if (a[0] === 46) {
      if (b[0] !== 46) return -1;
      const adot = a.length === 1, bdot = b.length === 1;
      if (adot) return bdot ? 0 : -1;
      if (bdot) return 1;
      const add = a[1] === 46 && a.length === 2, bdd = b[1] === 46 && b.length === 2;
      if (add) return bdd ? 0 : -1;
      if (bdd) return 1;
    } else if (b[0] === 46) return 1;
    const prefixLen = (s) => {
      // the name without its suffix, the longest match of (\.[A-Za-z~][A-Za-z0-9~]*)*$
      const n = s.length;
      let prefix = 0;
      for (let i = 0; ;) {
        if (i === n) return prefix;
        i++;
        prefix = i;
        while (i + 1 < n && s[i] === 46 && (isAlphaB(s[i + 1]) || s[i + 1] === 126)) {
          for (i += 2; i < n && (isAlphaB(s[i]) || isDigitB(s[i]) || s[i] === 126); i++) continue;
        }
      }
    };
    const ap = prefixLen(a), bp = prefixLen(b);
    const onePass = ap === a.length && bp === b.length;
    const res = verRevCmp(a, ap, b, bp);
    return res || onePass ? res : verRevCmp(a, a.length, b, b.length);
  }
  function verRevCmp(s1, l1, s2, l2) {
    const order = (s, pos, len) => {
      if (pos === len) return -1;
      const c = s[pos];
      if (isDigitB(c)) return 0;
      if (isAlphaB(c)) return c;
      if (c === 126) return -2;
      return c + 256;
    };
    let p1 = 0, p2 = 0;
    while (p1 < l1 || p2 < l2) {
      let firstDiff = 0;
      while ((p1 < l1 && !isDigitB(s1[p1])) || (p2 < l2 && !isDigitB(s2[p2]))) {
        const c1 = order(s1, p1, l1), c2 = order(s2, p2, l2);
        if (c1 !== c2) return c1 - c2;
        p1++; p2++;
      }
      while (p1 < l1 && s1[p1] === 48) p1++;
      while (p2 < l2 && s2[p2] === 48) p2++;
      while (p1 < l1 && p2 < l2 && isDigitB(s1[p1]) && isDigitB(s2[p2])) {
        if (!firstDiff) firstDiff = s1[p1] - s2[p2];
        p1++; p2++;
      }
      if (p1 < l1 && isDigitB(s1[p1])) return 1;
      if (p2 < l2 && isDigitB(s2[p2])) return -1;
      if (firstDiff) return firstDiff;
    }
    return 0;
  }

  function lsMain(ctx, flavor) {
    const r = G.getopt(ctx.args, LS_SPEC);
    if (r.error) return ctx.usage(r.error, 2);
    const o = r.opts;
    const fs = ctx.fs;
    const env = ctx.env || {};
    // format: last of -l -1 -C -x -m wins
    let format = flavor === "vdir" ? "long" : flavor === "dir" ? "columns" : (ctx.tty ? "columns" : "one");
    let quoting = flavor === "ls" ? (ctx.tty ? "shell-escape" : "literal") : "escape";
    let sort = "name", timeSel = "mtime", explicitSort = false;
    let indicator = "none";
    let all = 0; // 0 normal, 1 almost-all, 2 all
    let dirsOnly = false, recursive = false, reverse = false, showInode = false, showBlocks = false;
    let showOwner = true, showGroup = true, numeric = false, humanMode = null, fullTime = false, timeStyle = null;
    let deref = null, groupDirs = false, ignoreBackups = false;
    let colorWhen = "never";
    let width = parseInt(env.COLUMNS, 10) > 0 ? parseInt(env.COLUMNS, 10) : (ctx.cols || 80);
    let tabsize = 8;
    let blockSize = null;
    let author = false, zero = false;
    const ignores = [], hides = [];
    for (const [k, v] of r.order) {
      switch (k) {
        case "l": format = "long"; break;
        case "1": if (format !== "long" || true) format = "one"; break;
        case "C": format = "columns"; break;
        case "x": format = "across"; break;
        case "m": format = "commas"; break;
        case "g": format = "long"; showOwner = false; break;
        case "o": format = "long"; showGroup = false; break;
        case "G": showGroup = false; break;
        case "n": format = "long"; numeric = true; break;
        case "full-time": format = "long"; fullTime = true; break;
        case "format": {
          const f = { long: "long", verbose: "long", commas: "commas", horizontal: "across", across: "across", vertical: "columns", "single-column": "one" }[v];
          if (!f) return badArg(ctx, "--format", v, [["verbose", "long"], "commas", ["horizontal", "across"], "vertical", "single-column"], 1);
          format = f; break;
        }
        case "a": all = 2; break;
        case "A": all = 1; break;
        case "f": all = 2; sort = "none"; explicitSort = true; break;
        case "d": dirsOnly = true; break;
        case "R": recursive = true; break;
        case "r": reverse = true; break;
        case "i": showInode = true; break;
        case "s": showBlocks = true; break;
        case "h": humanMode = "h"; break;
        case "si": humanMode = "si"; break;
        case "k": break;
        case "block-size": {
          const b = parseBlockSize(v);
          if (!b) { ctx.err("ls: invalid --block-size argument '" + v + "'\n"); return 2; }
          blockSize = b; humanMode = null; break;
        }
        case "S": sort = "size"; explicitSort = true; break;
        case "t": sort = "time"; explicitSort = true; break;
        case "U": sort = "none"; explicitSort = true; break;
        case "v": sort = "version"; explicitSort = true; break;
        case "X": sort = "extension"; explicitSort = true; break;
        case "sort": {
          const s = { none: "none", size: "size", time: "time", version: "version", extension: "extension", name: "name", width: "width" }[v];
          if (!s) return badArg(ctx, "--sort", v, ["none", "size", "time", "version", "extension", "name", "width"], 1);
          sort = s; explicitSort = true; break;
        }
        case "c": timeSel = "ctime"; break;
        case "u": timeSel = "atime"; break;
        case "time": {
          const t = { atime: "atime", access: "atime", use: "atime", ctime: "ctime", status: "ctime", mtime: "mtime", modification: "mtime" }[v];
          if (!t) return badArg(ctx, "--time", v, [["atime", "access", "use"], ["ctime", "status"], ["mtime", "modification"], ["birth", "creation"]], 1);
          timeSel = t; break;
        }
        case "time-style": {
          // like GNU: posix- styles only apply outside the POSIX locale; C.UTF-8 counts as POSIX here
          const ts = v[0] === "+" ? v : v.replace(/^posix-/, "");
          if (ts[0] !== "+" && ["full-iso", "long-iso", "iso", "locale"].indexOf(ts) < 0) {
            ctx.err("ls: invalid argument " + lq(ts) + " for " + lq("time style") + "\nValid arguments are:\n  - [posix-]full-iso\n  - [posix-]long-iso\n  - [posix-]iso\n  - [posix-]locale\n  - +FORMAT (e.g., +%H:%M) for a 'date'-style format\n");
            return ctx.usage("", 2);
          }
          timeStyle = ts === "locale" ? null : ts;
          break;
        }
        case "author": author = true; break;
        case "zero": zero = true; if (format !== "long") format = "one"; quoting = "literal"; colorWhen = "never"; break;
        case "F": {
          if (v === true || v === "" || v === "always" || v === "yes" || v === "force") indicator = "classify";
          else if (v === "auto" || v === "tty" || v === "if-tty") indicator = ctx.tty ? "classify" : indicator;
          else if (v === "never" || v === "no" || v === "none") indicator = "none";
          else return badArg(ctx, "--classify", v, [["always", "yes", "force"], ["never", "no", "none"], ["auto", "tty", "if-tty"]], 1);
          break;
        }
        case "p": indicator = "slash"; break;
        case "file-type": indicator = "file-type"; break;
        case "indicator-style": {
          const s = { none: "none", slash: "slash", "file-type": "file-type", classify: "classify" }[v];
          if (!s) return badArg(ctx, "--indicator-style", v, ["none", "slash", "file-type", "classify"], 1);
          indicator = s; break;
        }
        case "color": {
          if (v === "" || v === "always" || v === "yes" || v === "force") colorWhen = "always";
          else if (v === "never" || v === "no" || v === "none") colorWhen = "never";
          else if (v === "auto" || v === "tty" || v === "if-tty") colorWhen = "auto";
          else return badArg(ctx, "--color", v, [["always", "yes", "force"], ["never", "no", "none"], ["auto", "tty", "if-tty"]], 1);
          break;
        }
        case "L": deref = "all"; break;
        case "H": case "H2": deref = deref === "all" ? "all" : "cmdline"; break;
        case "gdf": groupDirs = true; break;
        case "B": ignoreBackups = true; break;
        case "I": ignores.push(v); break;
        case "hide": hides.push(v); break;
        case "N": quoting = "literal"; break;
        case "b": quoting = "escape"; break;
        case "Q": quoting = "c"; break;
        case "q": if (quoting === "literal") quoting = "literal-q"; break;
        case "quoting-style": {
          const ok = ["literal", "shell", "shell-always", "shell-escape", "shell-escape-always", "c", "c-maybe", "escape", "locale", "clocale"];
          if (ok.indexOf(v) < 0) return badArg(ctx, "--quoting-style", v, ok, 1);
          quoting = v; break;
        }
        case "w": {
          if (!/^\d+$/.test(v)) { ctx.err("ls: invalid line width: " + lq(v) + "\n"); return 2; }
          width = +v; break;
        }
        case "T": {
          if (!/^\d+$/.test(v)) { ctx.err("ls: invalid tab size: " + lq(v) + "\n"); return 2; }
          tabsize = +v; break;
        }
        default: break;
      }
    }
    if (!explicitSort && timeSel !== "mtime" && format !== "long") sort = "time";
    if (format !== "long" && (fullTime)) format = "long";
    let color = colorWhen === "always";   // "auto": the terminal UI colours names itself
    const colors = color ? (env.LS_COLORS != null ? parseLsColors(env.LS_COLORS) : { map: LS_DEFAULT, ext: [] }) : null;
    if (color && env.LS_COLORS == null && (!env.TERM || env.TERM === "dumb")) color = false;
    const state = { status: 0, colorUsed: false };
    const EOL = zero ? "\0" : "\n";
    if (deref == null) deref = dirsOnly || indicator === "classify" || format === "long" ? "never" : "cmdline-dir";
    const hum = humanMode ? { si: humanMode === "si" } : null;

    /* -------- entries -------- */
    function mkEntry(name, path, cmdline) {
      let node = null, err = null, tnode = null;
      try {
        node = fs.lstat(path);
        if (node.type === "symlink") {
          tnode = tryStat(fs, path, true);
          const follow = deref === "all" || (cmdline && (deref === "cmdline" || (deref === "cmdline-dir" && tnode && tnode.type === "dir")));
          if (follow) {
            if (tnode) node = tnode;
            else if (deref === "all" || deref === "cmdline") { try { fs.stat(path); } catch (e) { err = e; } }
          }
        }
      } catch (e) { if (!(e instanceof FsError)) throw e; err = e; }
      return { name, path, node, tnode, err };
    }
    const timeOf = (n) => (n ? n[timeSel] : 0);
    const extOf = (s) => { const i = s.lastIndexOf("."); return i > 0 ? s.slice(i) : ""; };
    function sortEntries(list) {
      if (sort === "none") return reverse ? list.slice().reverse() : list;
      const byName = (a, b) => cmpBytes(a.name, b.name);
      let cmp;
      if (sort === "size") cmp = (a, b) => ((b.node ? b.node.size : 0) - (a.node ? a.node.size : 0)) || byName(a, b);
      else if (sort === "time") cmp = (a, b) => (timeOf(b.node) - timeOf(a.node)) || byName(a, b);
      else if (sort === "version") cmp = (a, b) => versionCmp(a.name, b.name);
      else if (sort === "extension") cmp = (a, b) => cmpBytes(extOf(a.name), extOf(b.name)) || byName(a, b);
      else if (sort === "width") cmp = (a, b) => (a.name.length - b.name.length) || byName(a, b);
      else cmp = byName;
      const c2 = reverse ? (a, b) => cmp(b, a) : cmp;
      let out = list.slice().sort(c2);
      if (groupDirs) {
        const isD = (e) => e.node && (e.node.type === "dir" || (e.node.type === "symlink" && e.tnode && e.tnode.type === "dir"));
        out = out.filter(isD).concat(out.filter((e) => !isD(e)));
      }
      return out;
    }

    /* -------- name rendering -------- */
    function quoteName(s) {
      switch (quoting) {
        case "literal": return s;
        case "literal-q": return s.replace(/[\x00-\x1f\x7f]/g, "?");
        case "shell": case "shell-escape": return shq(s, false);
        case "shell-always": case "shell-escape-always": return shq(s, true);
        case "c": return cq(s);
        case "escape": return escq(s);
        case "c-maybe": return /[\x00-\x1f\x7f"\\]/.test(s) ? cq(s) : s;
        case "locale": case "clocale": return lq(s);
        default: return s;
      }
    }
    function indicatorOf(n, cls) {
      if (!n || indicator === "none") return "";
      if (n.type === "dir") return "/";
      if (indicator === "slash") return "";
      if (n.type === "symlink") return "@";
      if (n.type === "fifo") return "|";
      if (n.type === "sock") return "=";
      if (indicator === "classify" && n.type === "file" && (n.mode & 0o111)) return "*";
      return "";
    }
    function colorize(text, cls, name) {
      if (!color) return text;
      const code = sgrFor(colors, cls, name);
      if (!code) return text;
      let pre = "";
      if (!state.colorUsed) { state.colorUsed = true; pre = "\x1b[0m"; }
      return pre + "\x1b[" + code + "m" + text + "\x1b[0m";
    }
    function nameCell(e, someQuoted) {
      let q = quoteName(e.name);
      const quoted = q !== e.name && /^['"$]/.test(q);
      if (someQuoted && !quoted && (format === "columns" || format === "across" || format === "long")) q = " " + q;
      const n = e.node;
      const cls = n ? colorClass(fs, n, e.path) : "mi";
      const text = colorize(q, cls, e.name);
      const ind = indicatorOf(n);
      return { text: text + ind, width: q.length + ind.length };
    }

    /* -------- formatting helpers -------- */
    const pastLimit = ctx.now() - 15778476000;
    function dateStr(t) {
      if (fullTime || timeStyle === "full-iso") return isoTime(t);
      const d = new Date(t);
      if (timeStyle === "long-iso") return d.getUTCFullYear() + "-" + z2(d.getUTCMonth() + 1) + "-" + z2(d.getUTCDate()) + " " + z2(d.getUTCHours()) + ":" + z2(d.getUTCMinutes());
      const recent = t > pastLimit && t <= ctx.now() + 999;
      if (timeStyle === "iso") return recent ? z2(d.getUTCMonth() + 1) + "-" + z2(d.getUTCDate()) + " " + z2(d.getUTCHours()) + ":" + z2(d.getUTCMinutes()) : d.getUTCFullYear() + "-" + z2(d.getUTCMonth() + 1) + "-" + z2(d.getUTCDate()) + " ";
      if (timeStyle && timeStyle[0] === "+") return strftime(timeStyle.slice(1).split("\n")[recent ? 1 : 0] || timeStyle.slice(1), t);
      return MON[d.getUTCMonth()] + " " + pad(d.getUTCDate(), 2) + " " + (recent ? z2(d.getUTCHours()) + ":" + z2(d.getUTCMinutes()) : " " + d.getUTCFullYear());
    }
    function sizeStr(n) {
      if (hum) return human(n.size, hum);
      if (blockSize) return String(Math.ceil(n.size / blockSize.size)) + blockSize.suffix;
      return String(n.size);
    }
    function blocksStr(n) {
      const b = blocks512(n) * 512;
      if (hum) return human(b, hum);
      if (blockSize) return String(Math.ceil(b / blockSize.size)) + blockSize.suffix;
      return String(Math.ceil(b / 1024));
    }

    /* -------- print one listing (a set of entries) -------- */
    function printListing(entries, withTotal) {
      const someQuoted = quoting.indexOf("shell") === 0 && quoting.indexOf("always") < 0 &&
        entries.some((e) => quoteName(e.name) !== e.name);
      if (withTotal && (format === "long" || showBlocks)) {
        let tot = 0;
        for (const e of entries) if (e.node) tot += blocks512(e.node);
        let ts;
        if (hum) ts = human(tot * 512, hum);
        else if (blockSize) ts = String(Math.ceil(tot * 512 / blockSize.size)) + blockSize.suffix;
        else ts = String(Math.ceil(tot / 2));
        ctx.out("total " + ts + EOL);
      }
      if (!entries.length) return;
      let inoW = 0, blkW = 0;
      for (const e of entries) {
        if (showInode) inoW = Math.max(inoW, String(e.node ? e.node.ino : "?").length);
        if (showBlocks) blkW = Math.max(blkW, e.node ? blocksStr(e.node).length : 1);
      }
      const prefix = (e) => (showInode ? pad(e.node ? e.node.ino : "?", format === "commas" ? 0 : inoW) + " " : "") +
        (showBlocks ? pad(e.node ? blocksStr(e.node) : "?", format === "commas" ? 0 : blkW) + " " : "");
      if (format === "long") return printLong(entries, inoW, blkW, someQuoted);
      const cells = entries.map((e) => {
        const p = prefix(e);
        const c = nameCell(e, someQuoted);
        return { text: p + c.text, width: p.length + c.width };
      });
      if (format === "one") { for (const c of cells) ctx.out(c.text + EOL); return; }
      if (format === "commas") {
        let pos = 0, s = "";
        cells.forEach((c, i) => {
          if (i) {
            if (!width || pos + c.width + 2 < width) { pos += 2; s += ", "; } else { pos = 0; s += ",\n"; }
          }
          s += c.text;
          pos += c.width;
        });
        ctx.out(s + "\n");
        return;
      }
      // columns / across
      const byCols = format === "columns";
      const n = cells.length;
      let maxIdx = Math.floor(width / 3) + (width % 3 ? 1 : 0);
      const maxCols = maxIdx > 0 && maxIdx < n ? maxIdx : n;
      const info = [];
      for (let i = 0; i < maxCols; i++) info.push({ valid: true, lineLen: (i + 1) * 3, arr: new Array(i + 1).fill(3) });
      cells.forEach((c, f) => {
        for (let i = 0; i < maxCols; i++) {
          const ci = info[i];
          if (!ci.valid) continue;
          const idx = byCols ? Math.floor(f / Math.floor((n + i) / (i + 1))) : f % (i + 1);
          const real = c.width + (idx === i ? 0 : 2);
          if (ci.arr[idx] < real) {
            ci.lineLen += real - ci.arr[idx];
            ci.arr[idx] = real;
            ci.valid = !width || ci.lineLen < width;
          }
        }
      });
      let cols = maxCols;
      for (; cols > 1; cols--) if (info[cols - 1].valid) break;
      const colArr = info[cols - 1].arr;
      const indent = (from, to) => {
        let s = "";
        while (from < to) {
          if (tabsize && Math.floor(to / tabsize) > Math.floor((from + 1) / tabsize)) { s += "\t"; from += tabsize - (from % tabsize); } else { s += " "; from++; }
        }
        return s;
      };
      let out = "";
      if (byCols) {
        const rows = Math.floor(n / cols) + (n % cols ? 1 : 0);
        for (let row = 0; row < rows; row++) {
          let col = 0, f = row, pos = 0;
          for (;;) {
            const c = cells[f];
            const maxLen = colArr[col++];
            out += c.text;
            f += rows;
            if (f >= n) break;
            out += indent(pos + c.width, pos + maxLen);
            pos += maxLen;
          }
          out += "\n";
        }
      } else {
        let pos = 0;
        out += cells[0].text;
        let nameLen = cells[0].width, maxLen = colArr[0];
        for (let f = 1; f < n; f++) {
          const col = f % cols;
          if (col === 0) { out += "\n"; pos = 0; } else { out += indent(pos + nameLen, pos + maxLen); pos += maxLen; }
          out += cells[f].text;
          nameLen = cells[f].width;
          maxLen = colArr[col];
        }
        out += "\n";
      }
      ctx.out(out);
    }
    function printLong(entries, inoW, blkW, someQuoted) {
      const rows = entries.map((e) => {
        const n = e.node;
        if (!n) return { e, bad: true };
        const owner = numeric ? String(n.uid) : fs.userName(n.uid);
        const group = numeric ? String(n.gid) : fs.groupName(n.gid);
        const dev = n.type === "chr" || n.type === "blk";
        return { e, n, mode: G.modeString(n), links: String(n.nlink), owner, group, dev,
          size: dev ? null : sizeStr(n), maj: dev ? String(major(n.rdev)) : "", min: dev ? String(minor(n.rdev)) : "",
          date: dateStr(n[timeSel]) };
      });
      let lw = 0, ow = 0, gw = 0, sw = 0, majw = 0, minw = 0;
      for (const r of rows) {
        if (r.bad) continue;
        lw = Math.max(lw, r.links.length); ow = Math.max(ow, r.owner.length); gw = Math.max(gw, r.group.length);
        if (r.dev) { majw = Math.max(majw, r.maj.length); minw = Math.max(minw, r.min.length); } else sw = Math.max(sw, r.size.length);
      }
      if (majw) sw = Math.max(sw, majw + 2 + minw);
      let out = "";
      for (const r of rows) {
        const e = r.e;
        let line = "";
        if (showInode) line += pad(r.n ? r.n.ino : "?", inoW) + " ";
        if (showBlocks) line += pad(r.n ? blocksStr(r.n) : "?", blkW) + " ";
        if (r.bad) {
          line += "l????????? ? " + (showOwner ? padR("?", ow) + " " : "") + (showGroup ? padR("?", gw) + " " : "") + (author ? padR("?", ow) + " " : "") + pad("?", sw) + " " + padR("?", 12) + " ";
          out += line + nameCell(e, someQuoted).text + EOL;
          continue;
        }
        line += r.mode + " " + pad(r.links, lw) + " ";
        if (showOwner) line += padR(r.owner, ow) + " ";
        if (showGroup) line += padR(r.group, gw) + " ";
        if (author) line += padR(r.owner, ow) + " ";
        if (r.dev) line += pad(r.maj, majw + Math.max(0, sw - (majw + 2 + minw))) + ", " + pad(r.min, minw) + " ";
        else line += pad(r.size, sw) + " ";
        line += r.date + " ";
        if (r.n.type === "symlink") {
          const q = quoteName(e.name);
          const quoted = q !== e.name && /^['"$]/.test(q);
          let nm = (someQuoted && !quoted ? " " : "") + q;
          line += colorize(nm, colorClass(fs, r.n, e.path), e.name) + " -> ";
          const t = r.n.target;
          const tn = e.tnode;
          let tq = quoteName(t);
          if (color) tq = tn ? colorize(tq, colorClass(fs, tn, null), t) : colorize(tq, "mi", t);
          line += tq + (tn && indicator !== "none" && indicator !== "slash" ? indicatorOf(tn) : tn && indicator === "slash" && tn.type === "dir" ? "/" : "");
        } else line += nameCell(e, someQuoted).text;
        out += line + EOL;
      }
      ctx.out(out);
    }

    /* -------- directories -------- */
    function hiddenOk(name) {
      if (all === 2) return true;
      if (name[0] === ".") return false;
      return true;
    }
    function listDir(path, display, cmdline, first) {
      let names;
      let dnode;
      try {
        dnode = fs.stat(path);
        names = sort === "none" ? Array.from(dnode.children.keys()) : fs.readdir(path);
        if (sort === "none" && !fs.access(path, "r")) throw new FsError("EACCES", path);
      } catch (e) {
        if (!(e instanceof FsError)) throw e;
        ctx.err("ls: cannot open directory " + qa(display) + ": " + e.message + "\n");
        state.status = cmdline ? 2 : Math.max(state.status, 1);
        return;
      }
      if (first.header) {
        if (!first.v) ctx.out("\n");
        ctx.out((quoting === "literal" ? display : quoteName(display)) + ":\n");
      }
      first.v = false;
      let list = [];
      if (all === 2) {
        list.push({ name: ".", path: path, node: dnode });
        list.push({ name: "..", path: joinPath(path, ".."), node: tryStat(fs, joinPath(path, ".."), true) || dnode });
      }
      for (const name of names) {
        if (name[0] === "." && all === 0) continue;
        if (ignores.some((p) => G.globToRegExp(p).test(name))) continue;
        if (all === 0 && hides.some((p) => G.globToRegExp(p).test(name))) continue;
        if (ignoreBackups && /~$/.test(name)) continue;
        const p = joinPath(path, name);
        const e = mkEntry(name, p, false);
        if (e.err) {
          ctx.err("ls: cannot access " + qa(joinPath(display, name)) + ": " + e.err.message + "\n");
          state.status = Math.max(state.status, 1);
        }
        list.push(e);
      }
      list = sortEntries(list);
      printListing(list, true);
      if (recursive) {
        for (const e of list) {
          if (e.name === "." || e.name === "..") continue;
          if (e.node && e.node.type === "dir") listDir(e.path, joinPath(display, e.name), false, first);
        }
      }
    }

    const operands = r.rest.length ? r.rest : ["."];
    const files = [], dirs = [];
    for (const a of operands) {
      const e = mkEntry(a, a, true);
      if (e.err || !e.node) {
        ctx.err("ls: cannot access " + qa(a) + ": " + (e.err ? e.err.message : "No such file or directory") + "\n");
        state.status = 2;
        continue;
      }
      if (!dirsOnly && e.node.type === "dir") dirs.push(e);
      else files.push(e);
    }
    const sortedFiles = sortEntries(files);
    if (sortedFiles.length) printListing(sortedFiles, false);
    const first = { v: !sortedFiles.length, header: recursive || operands.length > 1 };
    for (const d of sortEntries(dirs)) listDir(d.path, d.name, true, first);
    return state.status;
  }
  // The spelling of the last option given for short letter c / long name lname ("-B" or "--block-size").
  function optSpelling(args, c, lname) {
    let found = "--" + lname;
    for (const a of args) {
      if (a === "--") break;
      if (/^--/.test(a)) { const n = a.slice(2).split("=")[0]; if (n && lname.indexOf(n) === 0) found = "--" + lname; }
      else if (/^-[^-]/.test(a) && a.indexOf(c) > 0) found = "-" + c;
    }
    return found;
  }
  function badArg(ctx, opt, v, valid, status) {
    ctx.err(ctx.name + ": invalid argument " + lq(v) + " for " + lq(opt) + "\nValid arguments are:\n" + valid.map((x) => "  - " + [].concat(x).map(lq).join(", ") + "\n").join(""));
    return ctx.usage("", status);
  }
  function strftime(fmt, t) {
    const d = new Date(t);
    return fmt.replace(/%([a-zA-Z%])/g, (m, c) => {
      switch (c) {
        case "Y": return String(d.getUTCFullYear());
        case "y": return z2(d.getUTCFullYear() % 100);
        case "m": return z2(d.getUTCMonth() + 1);
        case "d": return z2(d.getUTCDate());
        case "e": return pad(d.getUTCDate(), 2);
        case "H": return z2(d.getUTCHours());
        case "M": return z2(d.getUTCMinutes());
        case "S": return z2(d.getUTCSeconds());
        case "b": case "h": return MON[d.getUTCMonth()];
        case "a": return DOW[d.getUTCDay()];
        case "F": return d.getUTCFullYear() + "-" + z2(d.getUTCMonth() + 1) + "-" + z2(d.getUTCDate());
        case "T": return z2(d.getUTCHours()) + ":" + z2(d.getUTCMinutes()) + ":" + z2(d.getUTCSeconds());
        case "R": return z2(d.getUTCHours()) + ":" + z2(d.getUTCMinutes());
        case "s": return String(secs(t));
        case "z": return "+0000";
        case "Z": return "UTC";
        case "%": return "%";
        default: return m;
      }
    });
  }

  // "Written by" lines of coreutils 9.11 --version (as Fedora ships it)
  const AUTHORS = {
    ls: "Richard M. Stallman and David MacKenzie.", dir: "Richard M. Stallman and David MacKenzie.", vdir: "Richard M. Stallman and David MacKenzie.",
    dircolors: "H. Peter Anvin.", cp: "Torbj\u00f6rn Granlund, David MacKenzie, and Jim Meyering.", dd: "Paul Rubin, David MacKenzie, and Stuart Kemp.",
    install: "David MacKenzie.", mv: "Mike Parker, David MacKenzie, and Jim Meyering.", rm: "Paul Rubin, David MacKenzie, Richard M. Stallman,\nand Jim Meyering.",
    shred: "Colin Plumb.", link: "Michael Stone.", ln: "Mike Parker and David MacKenzie.", mkdir: "David MacKenzie.", mkfifo: "David MacKenzie.",
    mknod: "David MacKenzie.", readlink: "Dmitry V. Levin.", rmdir: "David MacKenzie.", unlink: "Michael Stone.", chown: "David MacKenzie and Jim Meyering.",
    chgrp: "David MacKenzie and Jim Meyering.", chmod: "David MacKenzie and Jim Meyering.", touch: "Paul Rubin, Arnold Robbins, Jim Kingdon,\nDavid MacKenzie, and Randy Smith.",
    df: "Torbj\u00f6rn Granlund, David MacKenzie, and Paul Eggert.", du: "Torbj\u00f6rn Granlund, David MacKenzie, Paul Eggert,\nand Jim Meyering.",
    stat: "Michael Meskes.", basename: "David MacKenzie.", dirname: "David MacKenzie and Jim Meyering.", pathchk: "Paul Eggert, David MacKenzie, and Jim Meyering.",
    mktemp: "Jim Meyering and Eric Blake.", realpath: "P\u00e1draig Brady.", pwd: "Jim Meyering.",
  };
  const reg = (name, def) => {
    def = Object.assign({ pkg: "coreutils" }, def);
    if (AUTHORS[name] && def.pkg === "coreutils" && !def.versionText) {
      const v = (G.pkgVersions && G.pkgVersions.coreutils) || "9.11";
      def.versionText = name + " (" + (name === "dd" ? "" : "GNU ") + "coreutils) " + v + "\nCopyright (C) 2026 Free Software Foundation, Inc.\n" +
        "License GPLv3+: GNU GPL version 3 or later <https://gnu.org/licenses/gpl.html>.\nThis is free software: you are free to change and redistribute it.\n" +
        "There is NO WARRANTY, to the extent permitted by law.\n\nWritten by " + AUTHORS[name] + "\n";
    }
    G.register(name, def);
  };

  reg("ls", {
    summary: "list directory contents",
    usage: "ls [OPTION]... [FILE]...",
    description: [
      "List information about the FILEs (the current directory by default). Sort entries alphabetically if none of -cftuvSUX nor --sort is specified.",
      "Exit status: 0 if OK, 1 if minor problems (for example, cannot access a subdirectory), 2 if serious trouble (for example, cannot access a command-line argument).",
    ],
    examples: [["ls -l", "long listing: permissions, owner, size, date"], ["ls -la", "include hidden files"], ["ls -lhS", "largest first, human-readable sizes"], ["ls -ltr", "oldest first, newest at the bottom"]],
    seeAlso: ["dir", "vdir", "dircolors", "stat"],
    flags: LS_FLAGS,
    fn: (ctx) => lsMain(ctx, "ls"),
  });
  reg("dir", {
    summary: "list directory contents in columns (same as ls -C -b)",
    usage: "dir [OPTION]... [FILE]...",
    seeAlso: ["ls", "vdir"],
    flags: LS_FLAGS,
    fn: (ctx) => lsMain(ctx, "dir"),
  });
  reg("vdir", {
    summary: "list directory contents in long format (same as ls -l -b)",
    usage: "vdir [OPTION]... [FILE]...",
    seeAlso: ["ls", "dir"],
    flags: LS_FLAGS,
    fn: (ctx) => lsMain(ctx, "vdir"),
  });

  /* ---------------------------------------------------------------- */
  /* dircolors                                                          */
  /* ---------------------------------------------------------------- */
  const DC_KEYS = { NORMAL: "no", NORM: "no", FILE: "fi", RESET: "rs", DIR: "di", LNK: "ln", LINK: "ln", SYMLINK: "ln", ORPHAN: "or",
    MISSING: "mi", FIFO: "pi", PIPE: "pi", SOCK: "so", BLK: "bd", BLOCK: "bd", CHR: "cd", CHAR: "cd", DOOR: "do", EXEC: "ex",
    LEFT: "lc", LEFTCODE: "lc", RIGHT: "rc", RIGHTCODE: "rc", END: "ec", ENDCODE: "ec", SUID: "su", SETUID: "su", SGID: "sg",
    SETGID: "sg", STICKY: "st", OTHER_WRITABLE: "ow", OWR: "ow", STICKY_OTHER_WRITABLE: "tw", OWT: "tw", CAPABILITY: "ca",
    MULTIHARDLINK: "mh", CLRTOEOL: "cl" };
  function dircolorsDb() {
    const lines = ["# Configuration file for dircolors, a utility to help you set the",
      "# LS_COLORS environment variable used by GNU ls with the --color option.",
      "# (Shortened copy for the Carino Learn sandbox.)",
      "# The keywords COLOR, OPTIONS, and EIGHTBIT (honored by the",
      "# slackware version of dircolors) are recognized but ignored.",
      "# Global config options can be specified before TERM or COLORTERM entries",
      "# Below are TERM or COLORTERM entries, which can be glob patterns, which",
      "# restrict following config to systems with matching environment variables.",
      "COLORTERM ?*", "TERM Eterm", "TERM ansi", "TERM *color*", "TERM con[0-9]*x[0-9]*", "TERM cons25", "TERM console",
      "TERM cygwin", "TERM *direct*", "TERM dtterm", "TERM gnome", "TERM hurd", "TERM jfbterm", "TERM konsole", "TERM kterm",
      "TERM linux", "TERM linux-c", "TERM mlterm", "TERM putty", "TERM rxvt*", "TERM screen*", "TERM st", "TERM terminator",
      "TERM tmux*", "TERM vt100", "TERM xterm*", "",
      "# Attribute codes:", "# 00=none 01=bold 04=underscore 05=blink 07=reverse 08=concealed",
      "# Text color codes:", "# 30=black 31=red 32=green 33=yellow 34=blue 35=magenta 36=cyan 37=white",
      "# Background color codes:", "# 40=black 41=red 42=green 43=yellow 44=blue 45=magenta 46=cyan 47=white", ""];
    const names = { rs: "RESET", di: "DIR", ln: "LINK", mh: "MULTIHARDLINK", pi: "FIFO", so: "SOCK", do: "DOOR", bd: "BLK", cd: "CHR",
      or: "ORPHAN", mi: "MISSING", su: "SETUID", sg: "SETGID", ca: "CAPABILITY", tw: "STICKY_OTHER_WRITABLE", ow: "OTHER_WRITABLE", st: "STICKY", ex: "EXEC" };
    for (const item of DIRCOLORS_B.split(":").filter(Boolean)) {
      const [k, v] = item.split("=");
      if (names[k]) lines.push(names[k] + " " + v);
      else if (k.startsWith("*.")) lines.push(k.slice(1) + " " + v);
      else lines.push(k + " " + v);
    }
    return lines.join("\n") + "\n";
  }
  reg("dircolors", {
    summary: "output commands to set the LS_COLORS environment variable",
    usage: "dircolors [OPTION]... [FILE]",
    description: ["Output commands to set the LS_COLORS environment variable, used by ls --color. If FILE is given, read it to determine which colors to use for which file types and extensions. Otherwise, use a built-in database."],
    examples: [["eval \"$(dircolors -b)\"", "set LS_COLORS in the current bash session"], ["dircolors -p > ~/.dircolors", "save the database to edit it"]],
    seeAlso: ["ls"],
    flags: { "-b": "output Bourne shell code to set LS_COLORS", "--sh": "output Bourne shell code to set LS_COLORS", "--bourne-shell": "output Bourne shell code to set LS_COLORS",
      "-c": "output C shell code to set LS_COLORS", "--csh": "output C shell code to set LS_COLORS", "--c-shell": "output C shell code to set LS_COLORS",
      "-p": "output defaults", "--print-database": "output defaults", "--print-ls-colors": "output fully escaped colors for display" },
    fn(ctx) {
      const r = ctx.getopt({ short: "bcp", long: { sh: "b", "bourne-shell": "b", csh: "c", "c-shell": "c", "print-database": "p", "print-ls-colors": "P" } });
      if (r.error) return ctx.usage(r.error);
      const o = r.opts;
      if (o.p) {
        if ((o.b || o.c || o.P)) { ctx.err("dircolors: the options to output non shell syntax,\nand to select a shell syntax are mutually exclusive\n"); return ctx.usage(""); }
        if (r.rest.length) return ctx.usage("extra operand " + lq(r.rest[0]) + "\nfile operands cannot be combined with --print-database (-p)");
        ctx.out(dircolorsDb());
        return 0;
      }
      if (r.rest.length > 1) return ctx.usage("extra operand " + lq(r.rest[1]));
      let shell = null;
      for (const [k] of r.order) if (k === "b") shell = "sh"; else if (k === "c") shell = "csh";
      if (!shell && !o.P) {
        const sv = ctx.env.SHELL;
        if (!sv) { ctx.err("dircolors: no SHELL environment variable, and no shell type option given\n"); return 1; }
        shell = /csh$/.test(baseName(sv)) ? "csh" : "sh";
      }
      let value;
      if (r.rest.length) {
        let text;
        try { text = r.rest[0] === "-" ? ctx.stdin : ctx.fs.read(r.rest[0]); } catch (e) { return ctx.fail(e, r.rest[0]); }
        const term = ctx.env.TERM || "none";
        const cterm = ctx.env.COLORTERM || "";
        let on = true, inTerm = false;
        const parts = [];
        let lineNo = 0, bad = 0;
        for (const raw of text.split("\n")) {
          lineNo++;
          const line = raw.replace(/#.*/, "").trim();
          if (!line) continue;
          const m = /^(\S+)\s+(\S+)/.exec(line);
          if (!m) { ctx.err("dircolors: " + r.rest[0] + ":" + lineNo + ": invalid line;  missing second token\n"); bad = 1; continue; }
          const key = m[1], val = m[2];
          if (key === "TERM" || key === "COLORTERM") {
            const target = key === "TERM" ? term : cterm;
            if (!inTerm) on = false;
            inTerm = true;
            if (G.globToRegExp(val).test(target)) on = true;
            continue;
          }
          inTerm = false;
          if (!on) continue;
          if (/^(COLOR|OPTIONS|EIGHTBIT)$/.test(key)) continue;
          if (key[0] === ".") parts.push("*" + key + "=" + val);
          else if (key[0] === "*") parts.push(key + "=" + val);
          else if (DC_KEYS[key.toUpperCase()]) parts.push(DC_KEYS[key.toUpperCase()] + "=" + val);
          /* unknown keywords are ignored */
        }
        value = parts.length ? parts.join(":") + ":" : "";
        if (bad) return 1;
      } else {
        const term = ctx.env.TERM || "";
        const ok = !!ctx.env.COLORTERM || /color|direct|^(xterm|rxvt|screen|tmux)|^(ansi|linux|vt100|putty|konsole|gnome|cons25|console|cygwin|dtterm|Eterm|hurd|jfbterm|kterm|mlterm|st|terminator|linux-c)$/.test(term);
        value = ok ? DIRCOLORS_B : "";
      }
      if (o.P) {
        for (const item of value.split(":").filter(Boolean)) {
          const [k, v] = item.split("=");
          ctx.out("\x1b[" + v + "m" + k + "\t" + v + "\x1b[0m\n");
        }
        return 0;
      }
      if (shell === "csh") ctx.out("setenv LS_COLORS '" + value + "'\n");
      else ctx.out("LS_COLORS='" + value + "';\nexport LS_COLORS\n");
      return 0;
    },
  });


  /* ---------------------------------------------------------------- */
  /* Backups (-b, --backup[=CONTROL], -S SUFFIX) for cp / mv / ln / install */
  /* ---------------------------------------------------------------- */
  const BACKUP_ARGS = [["none", "off"], ["simple", "never"], ["existing", "nil"], ["numbered", "t"]];
  const BACKUP_TYPE = { none: null, off: null, simple: "simple", never: "simple", existing: "existing", nil: "existing", numbered: "numbered", t: "numbered" };
  // argmatch: exact name, or an unambiguous prefix (prefixes of synonyms count as one)
  function backupType(ctx, v, from) {
    const names = Object.keys(BACKUP_TYPE);
    if (Object.prototype.hasOwnProperty.call(BACKUP_TYPE, v)) return { type: BACKUP_TYPE[v] };
    const m = v ? names.filter((n) => n.indexOf(v) === 0) : [];
    const types = Array.from(new Set(m.map((n) => BACKUP_TYPE[n])));
    if (types.length === 1) return { type: types[0] };
    const what = from === "env" ? "$VERSION_CONTROL" : "backup type";
    ctx.err(ctx.name + ": " + (types.length > 1 ? "ambiguous" : "invalid") + " argument " + lq(v) + " for " + lq(what) + "\nValid arguments are:\n" +
      BACKUP_ARGS.map((x) => "  - " + x.map(lq).join(", ") + "\n").join(""));
    if (from === "env") return { error: 1 };
    ctx.usage("", 1);
    return { error: 1 };
  }
  // Reads the backup options from r.order; returns null (no backups), { type, suffix } or { error }.
  function backupSpec(ctx, r) {
    let want = false, control = null, suffix = null;
    for (const [k, v] of r.order) {
      if (k === "b") want = true;
      else if (k === "backup") { want = true; if (v !== "" && v !== true) control = v; }
      else if (k === "S") { want = true; suffix = v; }
    }
    if (!want) return null;
    const env = ctx.env || {};
    let type = "existing";
    if (control != null) {
      const t = backupType(ctx, control, "opt");
      if (t.error) return t;
      type = t.type;
    } else if (env.VERSION_CONTROL) {
      const t = backupType(ctx, env.VERSION_CONTROL, "env");
      if (t.error) return t;
      type = t.type;
    }
    if (!type) return null;
    if (suffix == null) suffix = env.SIMPLE_BACKUP_SUFFIX || "~";
    if (suffix.indexOf("/") >= 0) suffix = "~";
    return { type, suffix };
  }
  // The name a backup of dst gets (dst must exist).
  function backupName(fs, dst, spec) {
    let type = spec.type;
    if (type !== "simple") {
      const dir = dirName(dst), base = baseName(dst);
      let max = 0;
      let names = [];
      try { names = fs.readdir(dir); } catch (e) { if (!(e instanceof FsError)) throw e; }
      const pre = base + ".~";
      for (const n of names) {
        if (n.indexOf(pre) !== 0) continue;
        const m = /^([1-9][0-9]*)~$/.exec(n.slice(pre.length));
        if (m) max = Math.max(max, +m[1]);
      }
      if (type === "numbered" || max) return dst + ".~" + (max + 1) + "~";
    }
    return dst + spec.suffix;
  }
  // Renames dst out of the way; returns the backup name (throws FsError).
  function makeBackup(fs, dst, spec) {
    const b = backupName(fs, dst, spec);
    fs.rename(dst, b);
    return b;
  }

  /* ---------------------------------------------------------------- */
  /* Shared operand handling for cp / mv / ln / install                 */
  /* ---------------------------------------------------------------- */
  // Returns { pairs: [[src, dst]], error } or null after printing an error.
  function targetPairs(ctx, rest, tdir, noTarget, verb) {
    const fs = ctx.fs;
    if (tdir != null) {
      const n = tryStat(fs, tdir, true);
      const what = ctx.name === "ln" || ctx.name === "install" ? "failed to access " : "target directory ";
      if (!n) {
        let msg = "No such file or directory";
        try { fs.stat(tdir); } catch (e) { if (!(e instanceof FsError)) throw e; msg = e.message; }
        ctx.err(ctx.name + ": " + what + qa(tdir) + ": " + msg + "\n");
        return null;
      }
      if (n.type !== "dir") { ctx.err(ctx.name + ": " + what + qa(tdir) + ": Not a directory\n"); return null; }
      if (!rest.length) { ctx.usage("missing file operand"); return null; }
      return rest.map((s) => [s, joinPath(tdir, baseName(s))]);
    }
    if (!rest.length) { ctx.usage("missing file operand"); return null; }
    if (rest.length === 1) { ctx.usage("missing destination file operand after " + qa(rest[0])); return null; }
    const dest = rest[rest.length - 1];
    if (noTarget) {
      if (rest.length > 2) { ctx.usage("extra operand " + qa(rest[2])); return null; }
      return [[rest[0], rest[1]]];
    }
    const dn = tryStat(fs, dest, true);
    if (rest.length > 2 || (dn && dn.type === "dir")) {
      if (!dn) { ctx.err(ctx.name + ": target " + qa(dest) + ": No such file or directory\n"); return null; }
      if (dn.type !== "dir") { ctx.err(ctx.name + ": target " + qa(dest) + ": Not a directory\n"); return null; }
      return rest.slice(0, -1).map((s) => [s, joinPath(dest, baseName(s))]);
    }
    return [[rest[0], dest]];
  }
  function isInside(fs, dirPath, target) {
    let a, b;
    try { a = fs.realpath(dirPath); } catch (e) { return false; }
    try { b = canonicalize(fs, target, "m"); } catch (e) { return false; }
    return b === a || b.startsWith(a === "/" ? "/" : a + "/");
  }
  function sameNode(fs, a, b) {
    const x = tryStat(fs, a, true), y = tryStat(fs, b, true);
    return !!(x && y && x === y);
  }

  /* ---------------------------------------------------------------- */
  /* cp                                                                 */
  /* ---------------------------------------------------------------- */
  reg("cp", {
    summary: "copy files and directories",
    usage: "cp [OPTION]... [-T] SOURCE DEST\n  or:  cp [OPTION]... SOURCE... DIRECTORY\n  or:  cp [OPTION]... -t DIRECTORY SOURCE...",
    description: ["Copy SOURCE to DEST, or multiple SOURCE(s) to DIRECTORY."],
    examples: [["cp notes.txt notes.bak", "copy a file"], ["cp -r data backup", "copy a whole directory"], ["cp -a src src.orig", "copy keeping modes, owners and times"], ["cp -iv *.txt /tmp", "ask before overwriting and say what is copied"]],
    seeAlso: ["mv", "install", "rsync"],
    flags: {
      "-a": "same as -dR --preserve=all", "--archive": "same as -dR --preserve=all",
      "-d": "same as --no-dereference --preserve=links",
      "-f": "if an existing destination file cannot be opened, remove it and try again", "--force": "if an existing destination file cannot be opened, remove it and try again",
      "-i": "prompt before overwrite (overrides a previous -n option)", "--interactive": "prompt before overwrite (overrides a previous -n option)",
      "-H": "follow command-line symbolic links in SOURCE",
      "-l": "hard link files instead of copying", "--link": "hard link files instead of copying",
      "-L": "always follow symbolic links in SOURCE", "--dereference": "always follow symbolic links in SOURCE",
      "-n": "do not overwrite an existing file", "--no-clobber": "do not overwrite an existing file",
      "-P": "never follow symbolic links in SOURCE", "--no-dereference": "never follow symbolic links in SOURCE",
      "-p": "same as --preserve=mode,ownership,timestamps",
      "--preserve": "preserve the specified attributes (default: mode,ownership,timestamps); also: links, all",
      "--no-preserve": "don't preserve the specified attributes",
      "--parents": "use full source file name under DIRECTORY",
      "-r": "copy directories recursively", "-R": "copy directories recursively", "--recursive": "copy directories recursively",
      "--remove-destination": "remove each existing destination file before attempting to open it",
      "-s": "make symbolic links instead of copying", "--symbolic-link": "make symbolic links instead of copying",
      "-t": "copy all SOURCE arguments into DIRECTORY", "--target-directory": "copy all SOURCE arguments into DIRECTORY",
      "-T": "treat DEST as a normal file", "--no-target-directory": "treat DEST as a normal file",
      "-u": "copy only when the SOURCE file is newer than the destination file or when the destination file is missing", "--update": "copy only when the SOURCE file is newer than the destination file or when the destination file is missing",
      "-v": "explain what is being done", "--verbose": "explain what is being done",
      "-x": "stay on this file system", "--one-file-system": "stay on this file system",
    },
    fn(ctx) {
      const r = ctx.getopt({ short: "adfiHlLnPprRst:TuvxS:b", long: { archive: "a", force: "f", interactive: "i", link: "l", dereference: "L", "no-clobber": "n",
        "no-dereference": "P", preserve: "preserve::", "no-preserve": "no-preserve:", parents: "parents", recursive: "R", "remove-destination": "rmdest",
        "symbolic-link": "s", "target-directory": "t", "no-target-directory": "T", update: "u::", verbose: "v", "one-file-system": "x",
        "strip-trailing-slashes": "sts", backup: "backup::", suffix: "S", "attributes-only": "attr", sparse: "sparse:", reflink: "reflink::", debug: "debug" } });
      if (r.error) return ctx.usage(r.error);
      const fs = ctx.fs;
      let recursive = false, deref = null, preserve = { mode: false, owner: false, time: false, links: false }, clobber = "yes";
      let verbose = false, link = false, sym = false, update = false, parents = false, force = false, rmdest = false;
      for (const [k, v] of r.order) {
        switch (k) {
          case "a": recursive = true; deref = "never"; preserve = { mode: true, owner: true, time: true, links: true }; break;
          case "d": deref = "never"; preserve.links = true; break;
          case "r": case "R": recursive = true; break;
          case "L": deref = "always"; break;
          case "H": deref = "cmdline"; break;
          case "P": deref = "never"; break;
          case "p": preserve.mode = preserve.owner = preserve.time = true; break;
          case "preserve": {
            const list = v === "" ? ["mode", "ownership", "timestamps"] : v.split(",");
            for (const a of list) {
              if (a === "mode") preserve.mode = true; else if (a === "ownership") preserve.owner = true; else if (a === "timestamps") preserve.time = true;
              else if (a === "links") preserve.links = true; else if (a === "all") preserve = { mode: true, owner: true, time: true, links: true };
              else if (a === "context" || a === "xattr") { /* nothing to keep in the sandbox */ } else return badArg(ctx, "--preserve", a, ["mode", "timestamps", "ownership", "links", "context", "xattr", "all"], 1);
            }
            break;
          }
          case "no-preserve": for (const a of v.split(",")) { if (a === "mode") preserve.mode = false; else if (a === "ownership") preserve.owner = false; else if (a === "timestamps") preserve.time = false; else if (a === "all") preserve = { mode: false, owner: false, time: false, links: false }; } break;
          case "n": clobber = "no"; break;
          case "i": clobber = "ask"; break;
          case "f": force = true; break;
          case "rmdest": rmdest = true; break;
          case "v": verbose = true; break;
          case "l": link = true; break;
          case "s": sym = true; break;
          case "u": update = v === true || v === "" || v === "older" ? "older" : v === "none" ? "none" : v === "all" ? false : (badArg(ctx, "--update", v, ["all", "none", "none-fail", "older"], 1), "bad"); if (update === "bad") return 1; break;
          case "parents": parents = true; break;
          default: break;
        }
      }
      if (deref == null) deref = recursive ? "never" : "always";
      const backup = backupSpec(ctx, r);
      if (backup && backup.error) return 1;
      const attrsOnly = !!r.opts.attr;
      let pairs;
      if (parents) {
        const t = r.opts.t != null ? r.opts.t : r.rest[r.rest.length - 1];
        const srcs = r.opts.t != null ? r.rest : r.rest.slice(0, -1);
        if (!srcs.length) return ctx.usage(r.rest.length ? "missing destination file operand after " + qa(r.rest[0]) : "missing file operand");
        const tn = tryStat(fs, t, true);
        if (!tn || tn.type !== "dir") { ctx.err("cp: with --parents, the destination must be a directory\n"); return ctx.usage(""); }
        pairs = srcs.map((s) => [s, joinPath(t, s.replace(/^\/+/, ""))]);
        for (const [s, d] of pairs) {
          const dir = dirName(d);
          try { if (!fs.exists(dir)) fs.mkdir(dir, { parents: true }); } catch (e) { return ctx.fail(e, dir); }
          void s;
        }
      } else pairs = targetPairs(ctx, r.rest, r.opts.t, r.opts.T);
      if (!pairs) return 1;
      let status = 0;
      const now = ctx.now();
      const copyAttrs = (src, dst, sn) => {
        if (preserve.owner) { try { fs.chown(dst, sn.uid, -1, true); } catch (e) { /* only root may give files away */ } try { fs.chown(dst, -1, sn.gid, true); } catch (e) { /* not a member */ } }
        if (preserve.mode && sn.type !== "symlink") { try { fs.chmod(dst, sn.mode); } catch (e) { /* ignore */ } }
        if (preserve.time) { try { fs.utimes(dst, sn.atime, sn.mtime, sn.type === "symlink"); } catch (e) { /* ignore */ } }
      };
      const fail = (msg) => { ctx.err("cp: " + msg + "\n"); status = 1; };
      const copy = (src, dst, top) => {
        let sn;
        try {
          const follow = deref === "always" || (top && deref === "cmdline");
          sn = follow ? fs.stat(src) : fs.lstat(src);
        } catch (e) {
          if (!(e instanceof FsError)) throw e;
          return fail("cannot stat " + qa(src) + ": " + e.message);
        }
        if (sn.type === "dir" && !recursive) return fail("-r not specified; omitting directory " + qa(src));
        let dl = null;
        try { dl = fs.lstat(dst); } catch (e) {
          if (!(e instanceof FsError)) throw e;
          if (e.code !== "ENOENT") return fail("cannot stat " + qa(dst) + ": " + e.message);
        }
        const dn = dl && dl.type === "symlink" ? tryStat(fs, dst, true) : dl;
        if (dl && clobber === "no" && sn.type !== "dir") return;
        if (dn && dn === sn && !link && !sym) return fail(qa(src) + " and " + qa(dst) + " are the same file");
        if (!dl && sn.type !== "dir" && /\/$/.test(dst)) return fail("cannot create regular file " + qa(dst) + ": Not a directory");
        if (sn.type === "dir") {
          if (dn && dn.type !== "dir") return fail("cannot overwrite non-directory " + qa(dst) + " with directory " + qa(src));
          if (isInside(fs, src, dst)) return fail("cannot copy a directory, " + qa(src) + ", into itself, " + qa(dst));
          if (!dn) {
            try { fs.mkdir(dst, { mode: (sn.mode & 0o7777 & ~fs.umask) | 0o700 }); } catch (e) {
              if (!(e instanceof FsError)) throw e;
              return fail("cannot create directory " + qa(dst) + ": " + e.message);
            }
            if (verbose) ctx.out(qa(src) + " -> " + qa(dst) + "\n");
          }
          let names;
          try { names = fs.readdir(src); } catch (e) {
            if (!(e instanceof FsError)) throw e;
            return fail("cannot open directory " + qa(src) + ": " + e.message);
          }
          for (const name of names) copy(joinPath(src, name), joinPath(dst, name), false);
          if (!dn) { try { fs.chmod(dst, preserve.mode ? sn.mode : sn.mode & ~fs.umask); } catch (e) { /* ignore */ } }
          copyAttrs(src, dst, sn);
          return;
        }
        if (dn && dn.type === "dir") return fail("cannot overwrite directory " + qa(dst) + " with non-directory");
        if (dl) {
          if (clobber === "no") return;
          if (update === "none") return;
          if (update === "older" && dn && dn.mtime >= sn.mtime) return;
          if (clobber === "ask") {
            ctx.err("cp: overwrite " + qa(dst) + "? ");
            if (!readYes(ctx)) { status = 1; return; }
          }
        }
        let backedUp = null;
        if (dl && backup) {
          try { backedUp = makeBackup(fs, dst, backup); dl = null; } catch (e) {
            if (!(e instanceof FsError)) throw e;
            return fail("cannot backup " + qa(dst) + ": " + e.message);
          }
        }
        try {
          if (link) {
            if (dl) { if (!force) return fail("cannot create hard link " + qa(dst) + " to " + qa(src) + ": File exists"); fs.unlink(dst); }
            fs.link(src, dst);
          } else if (sym) {
            if (dl) { if (!force) return fail("cannot create symbolic link " + qa(dst) + " to " + qa(src) + ": File exists"); fs.unlink(dst); }
            fs.symlink(src, dst);
          } else if (sn.type === "symlink") {
            if (dl) fs.unlink(dst);
            fs.symlink(sn.target, dst);
          } else if (sn.type === "fifo" || sn.type === "chr" || sn.type === "blk" || sn.type === "sock") {
            if (deref !== "never" && sn.type !== "fifo") {
              const data = fs.readNode ? fs.readNode(sn, { bytes: 0 }, src) : "";
              fs.write(dst, data, { mode: 0o644 });
            } else {
              if (dl) fs.unlink(dst);
              fs.mknod(dst, sn.type, sn.mode & 0o7777, sn.rdev);
            }
          } else if (attrsOnly) {
            if (!fs.access(src, "r")) throw new FsError("EACCES", src);
            if (!tryStat(fs, dst, true)) fs.write(dst, "", { mode: sn.mode & 0o777 });
          } else {
            const data = fs.read(src);
            if (dl && (rmdest || (force && !fs.access(dst, "w")))) fs.unlink(dst);
            if (tryStat(fs, dst, true)) fs.write(dst, data);
            else fs.write(dst, data, { mode: sn.mode & 0o777 });
          }
        } catch (e) {
          if (!(e instanceof FsError)) throw e;
          if (e.code === "EACCES" && e.path === src) return fail("cannot open " + qa(src) + " for reading: Permission denied");
          if (e.code === "EPERM" && (sn.type === "chr" || sn.type === "blk")) return fail("cannot create special file " + qa(dst) + ": Operation not permitted");
          return fail("cannot create regular file " + qa(dst) + ": " + e.message);
        }
        if (verbose) ctx.out(qa(src) + " -> " + qa(dst) + (backedUp ? " (backup: " + qa(backedUp) + ")" : "") + "\n");
        if (!link && !sym) {
          if (!preserve.time) { try { fs.utimes(dst, now, now, true); } catch (e) { /* ignore */ } }
          copyAttrs(src, dst, sn);
        }
      };
      for (const [s, d] of pairs) copy(s, d, true);
      return status;
    },
  });

  /* ---------------------------------------------------------------- */
  /* mv                                                                 */
  /* ---------------------------------------------------------------- */
  reg("mv", {
    summary: "move (rename) files",
    usage: "mv [OPTION]... [-T] SOURCE DEST\n  or:  mv [OPTION]... SOURCE... DIRECTORY\n  or:  mv [OPTION]... -t DIRECTORY SOURCE...",
    description: ["Rename SOURCE to DEST, or move SOURCE(s) to DIRECTORY."],
    examples: [["mv draft.txt final.txt", "rename a file"], ["mv *.jpg photos/", "move files into a directory"], ["mv -i a.txt b.txt", "ask before overwriting b.txt"]],
    seeAlso: ["cp", "rename"],
    flags: {
      "-f": "do not prompt before overwriting", "--force": "do not prompt before overwriting",
      "-i": "prompt before overwrite", "--interactive": "prompt before overwrite",
      "-n": "do not overwrite an existing file", "--no-clobber": "do not overwrite an existing file",
      "--strip-trailing-slashes": "remove any trailing slashes from each SOURCE argument",
      "-t": "move all SOURCE arguments into DIRECTORY", "--target-directory": "move all SOURCE arguments into DIRECTORY",
      "-T": "treat DEST as a normal file", "--no-target-directory": "treat DEST as a normal file",
      "-u": "move only when the SOURCE file is newer than the destination file or when the destination file is missing", "--update": "move only when the SOURCE file is newer than the destination file or when the destination file is missing",
      "-v": "explain what is being done", "--verbose": "explain what is being done",
    },
    fn(ctx) {
      const r = ctx.getopt({ short: "finS:t:Tuvb", long: { force: "f", interactive: "i", "no-clobber": "n", "strip-trailing-slashes": "sts", "target-directory": "t",
        "no-target-directory": "T", update: "u::", verbose: "v", backup: "backup::", suffix: "S", "no-copy": "nocopy", exchange: "exchange", debug: "debug" } });
      if (r.error) return ctx.usage(r.error);
      const fs = ctx.fs;
      let clobber = "yes", verbose = !!r.opts.v, update = null;
      for (const [k, v] of r.order) {
        if (k === "f") clobber = "force"; else if (k === "i") clobber = "ask"; else if (k === "n") clobber = "no";
        else if (k === "u") update = v === "none" ? "none" : v === "all" ? null : "older";
      }
      const backup = backupSpec(ctx, r);
      if (backup && backup.error) return 1;
      let rest = r.rest;
      if (r.opts.sts) rest = rest.map((s) => s.replace(/(.)\/+$/, "$1"));
      const pairs = targetPairs(ctx, rest, r.opts.t, r.opts.T);
      if (!pairs) return 1;
      let status = 0;
      const fail = (msg) => { ctx.err("mv: " + msg + "\n"); status = 1; };
      for (const [src, dst] of pairs) {
        const sn = tryStat(fs, src, false);
        if (!sn) {
          try { fs.lstat(src); } catch (e) { if (!(e instanceof FsError)) throw e; fail("cannot stat " + qa(src) + ": " + e.message); continue; }
        }
        let dn = null;
        try { dn = fs.lstat(dst); } catch (e) {
          if (!(e instanceof FsError)) throw e;
          if (e.code !== "ENOENT") { fail("cannot stat " + qa(dst) + ": " + e.message); continue; }
        }
        if (dn === sn) { fail(qa(src) + " and " + qa(dst) + " are the same file"); continue; }
        const srcLast = src.replace(/\/+$/, "").split("/").pop();
        if (srcLast === "." || srcLast === "..") { fail("cannot move " + qa(src) + " to " + qa(dst) + ": Device or resource busy"); continue; }
        if (!dn && sn.type !== "dir" && /\/$/.test(dst)) { fail("cannot move " + qa(src) + " to " + qa(dst) + ": Not a directory"); continue; }
        if (sn.type === "dir" && isInside(fs, src, dst)) { fail("cannot move " + qa(src) + " to a subdirectory of itself, " + qa(dst)); continue; }
        if (dn) {
          if (clobber === "no" || update === "none") continue;
          if (update === "older" && dn.mtime >= sn.mtime) continue;
          if (dn.type === "dir" && sn.type !== "dir") { fail("cannot overwrite directory " + qa(dst) + " with non-directory " + qa(src)); continue; }
          if (dn.type !== "dir" && sn.type === "dir") { fail("cannot overwrite non-directory " + qa(dst) + " with directory " + qa(src)); continue; }
          if (clobber === "ask") {
            ctx.err("mv: overwrite " + qa(dst) + "? ");
            if (!readYes(ctx)) { status = 1; continue; }
          } else if (clobber !== "force" && ctx.stdinTTY && dn.type !== "symlink" && !fs.access(dst, "w")) {
            ctx.err("mv: replace " + qa(dst) + ", overriding mode " + oct4(dn.mode) + " (" + permStr(dn.mode) + ")? ");
            if (!readYes(ctx)) continue;
          }
        }
        let backedUp = null;
        if (dn && backup && !(dn.type === "dir" && sn.type === "dir")) {
          try { backedUp = makeBackup(fs, dst, backup); } catch (e) {
            if (!(e instanceof FsError)) throw e;
            fail("cannot backup " + qa(dst) + ": " + e.message);
            continue;
          }
        }
        try { fs.rename(src, dst); } catch (e) {
          if (!(e instanceof FsError)) throw e;
          fail(e.code === "ENOTEMPTY" || e.code === "EEXIST" ? "cannot overwrite " + qa(dst) + ": " + e.message : "cannot move " + qa(src) + " to " + qa(dst) + ": " + e.message);
          continue;
        }
        if (verbose) ctx.out("renamed " + qa(src) + " -> " + qa(dst) + (backedUp ? " (backup: " + qa(backedUp) + ")" : "") + "\n");
      }
      return status;
    },
  });

  /* ---------------------------------------------------------------- */
  /* rm                                                                 */
  /* ---------------------------------------------------------------- */
  function rmKind(n) {
    switch (n.type) {
      case "dir": return "directory";
      case "symlink": return "symbolic link";
      case "fifo": return "fifo";
      case "chr": return "character special file";
      case "blk": return "block special file";
      case "sock": return "socket";
      default: return n.size ? "regular file" : "regular empty file";
    }
  }
  reg("rm", {
    summary: "remove files or directories",
    usage: "rm [OPTION]... [FILE]...",
    description: ["Remove (unlink) the FILE(s).", "By default, rm does not remove directories. Use the --recursive (-r or -R) option to remove each listed directory, too, along with all of its contents.",
      "Note that if you use rm to remove a file, it might be possible to recover some of its contents, given sufficient expertise and/or time. For greater assurance that the contents are unrecoverable, consider using shred."],
    examples: [["rm old.txt", "delete a file"], ["rm -r build", "delete a directory and everything in it"], ["rm -i *.log", "ask before each file"], ["rm -- -strange-name", "delete a file whose name starts with -"]],
    seeAlso: ["rmdir", "shred", "unlink"],
    flags: {
      "-f": "ignore nonexistent files and arguments, never prompt", "--force": "ignore nonexistent files and arguments, never prompt",
      "-i": "prompt before every removal",
      "-I": "prompt once before removing more than three files, or when removing recursively",
      "--interactive": "prompt according to WHEN: never, once (-I), or always (-i)",
      "--one-file-system": "when removing a hierarchy recursively, skip any directory that is on a different file system",
      "--no-preserve-root": "do not treat '/' specially", "--preserve-root": "do not remove '/' (default)",
      "-r": "remove directories and their contents recursively", "-R": "remove directories and their contents recursively", "--recursive": "remove directories and their contents recursively",
      "-d": "remove empty directories", "--dir": "remove empty directories",
      "-v": "explain what is being done", "--verbose": "explain what is being done",
    },
    fn(ctx) {
      const r = ctx.getopt({ short: "fiIrRdv", long: { force: "f", interactive: "interactive::", "one-file-system": "ofs", "no-preserve-root": "npr", "preserve-root": "preserve-root::",
        recursive: "r", dir: "d", verbose: "v", presume: "presume-input-tty" } });
      if (r.error) {
        // GNU diagnose_leading_hyphen: suggest ./-name for operands that are existing files
        ctx.err("rm: " + r.error + "\n");
        for (const a of ctx.args) {
          if (a[0] === "-" && a[1] && ctx.fs.lexists(a)) { ctx.err("Try '" + ctx.argv[0] + " " + shq("./" + a, false) + "' to remove the file " + qa(a) + ".\n"); break; }
        }
        return ctx.usage("");
      }
      const fs = ctx.fs;
      let force = false, inter = "never";
      for (const [k, v] of r.order) {
        if (k === "f") { force = true; inter = "never"; } else if (k === "i") { inter = "always"; force = false; } else if (k === "I") { inter = "once"; force = false; }
        else if (k === "interactive") {
          if (v === "" || v === "always" || v === "yes") { inter = "always"; force = false; } else if (v === "once") { inter = "once"; force = false; } else if (v === "never" || v === "no" || v === "none") inter = "never";
          else return badArg(ctx, "--interactive", v, [["never", "no", "none"], "once", ["always", "yes"]], 1);
        }
      }
      const recursive = !!(r.opts.r || r.opts.R);
      const verbose = !!r.opts.v, dirOk = !!r.opts.d;
      const preserveRoot = !r.opts.npr;
      if (!r.rest.length) { if (force) return 0; return ctx.usage("missing operand"); }
      if (inter === "once" && (recursive || r.rest.length > 3)) {
        const n = r.rest.length;
        ctx.err("rm: remove " + n + " argument" + (n === 1 ? "" : "s") + (recursive ? " recursively" : "") + "? ");
        if (!readYes(ctx)) return 0;
      }
      let status = 0;
      const fail = (p, msg) => { ctx.err("rm: cannot remove " + qa(p) + ": " + msg + "\n"); status = 1; return false; };
      const ask = (msg) => { ctx.err("rm: " + msg + "? "); return readYes(ctx); };
      const removeOne = (p, n) => {
        if (inter === "always") {
          if (!ask("remove " + (n.type !== "symlink" && !fs.access(p, "w") ? "write-protected " : "") + rmKind(n) + " " + qa(p))) return false;
        } else if (!force && ctx.stdinTTY && n.type !== "symlink" && !fs.access(p, "w")) {
          if (!ask("remove write-protected " + rmKind(n) + " " + qa(p))) return false;
        }
        try { n.type === "dir" ? fs.rmdir(p) : fs.unlink(p); } catch (e) {
          if (!(e instanceof FsError)) throw e;
          return fail(p, e.message);
        }
        if (verbose) ctx.out((n.type === "dir" ? "removed directory " : "removed ") + qa(p) + "\n");
        return true;
      };
      const removeTree = (p, n) => {
        let names;
        try { names = fs.readdir(p); } catch (e) {
          if (!(e instanceof FsError)) throw e;
          // an unreadable directory: removable only when it is empty
          if (n.children && n.children.size) return fail(p, e.message);
          return removeOne(p, n);
        }
        if (names.length && inter === "always") {
          if (!ask("descend into " + (fs.access(p, "w") ? "" : "write-protected ") + "directory " + qa(p))) return false;
        }
        let ok = true;
        for (const name of names) {
          const cp = joinPath(p, name);
          const cn = tryStat(fs, cp, false);
          if (!cn) { ok = fail(cp, "Permission denied") && ok; continue; }
          if (cn.type === "dir") ok = removeTree(cp, cn) && ok;
          else ok = removeOne(cp, cn) && ok;
        }
        if (!ok) return false;
        return removeOne(p, n);
      };
      for (const p of r.rest) {
        const last = p.replace(/\/+$/, "").split("/").pop();
        if (last === "." || last === "..") {
          ctx.err("rm: refusing to remove '.' or '..' directory: skipping " + qa(p) + "\n");
          status = 1;
          continue;
        }
        let n;
        try { n = fs.lstat(p); } catch (e) {
          if (!(e instanceof FsError)) throw e;
          if (!(force && (e.code === "ENOENT" || e.code === "ENOTDIR"))) fail(p, e.message);
          continue;
        }
        // "link/" where link is a symbolic link: the kernel follows it for reading, but
        // will not unlink or rmdir it through the slash
        const ln = /[^/]\/+$/.test(p) ? tryStat(fs, p.replace(/\/+$/, ""), false) : null;
        if (ln && ln.type === "symlink" && n.type === "dir") {
          if (!recursive) { fail(p, dirOk ? "Not a directory" : "Is a directory"); continue; }
          let names = [];
          try { names = fs.readdir(p); } catch (e) { if (!(e instanceof FsError)) throw e; fail(p, e.message); continue; }
          for (const name of names) {
            const cp = joinPath(p, name);
            const cn = tryStat(fs, cp, false);
            if (!cn) { fail(cp, "Permission denied"); continue; }
            if (cn.type === "dir") removeTree(cp, cn); else removeOne(cp, cn);
          }
          if (!force) fail(p, "Not a directory");
          continue;
        }
        if (n.type === "dir") {
          if (recursive && preserveRoot && tryStat(fs, p, true) === fs.root) {
            ctx.err("rm: it is dangerous to operate recursively on " + qa(p) + (p === "/" ? "" : " (same as '/')") + "\nrm: use --no-preserve-root to override this failsafe\n");
            status = 1;
            continue;
          }
          if (!recursive) {
            if (!dirOk) { fail(p, "Is a directory"); continue; }
            removeOne(p, n);
            continue;
          }
          removeTree(p, n);
        } else removeOne(p, n);
      }
      return status;
    },
  });

  /* ---------------------------------------------------------------- */
  /* shred                                                              */
  /* ---------------------------------------------------------------- */
  const SHRED_PATTERNS = ["555555", "aaaaaa", "249249", "492492", "924924", "6db6db", "b6db6d", "db6db6", "000000", "ffffff", "111111", "222222",
    "333333", "444444", "666666", "777777", "888888", "999999", "bbbbbb", "cccccc", "dddddd", "eeeeee", "924924"];
  reg("shred", {
    summary: "overwrite a file to hide its contents, and optionally delete it",
    usage: "shred [OPTION]... FILE...",
    description: ["Overwrite the specified FILE(s) repeatedly, in order to make it harder for even very expensive hardware probing to recover the data.",
      "CAUTION: shred assumes the file system overwrites data in place. Journaling, copy-on-write and log-structured file systems, RAID, snapshots, caches and flash drives (SSDs) may keep old copies, so shred may not be effective there."],
    examples: [["shred -u secret.txt", "overwrite a file three times, then delete it"], ["shred -v -n 1 -z old.img", "one random pass, then zeros, with progress"]],
    seeAlso: ["rm"],
    flags: {
      "-f": "change permissions to allow writing if necessary", "--force": "change permissions to allow writing if necessary",
      "-n": "overwrite N times instead of the default (3)", "--iterations": "overwrite N times instead of the default (3)",
      "--random-source": "get random bytes from FILE",
      "-s": "shred this many bytes (suffixes like K, M, G accepted)", "--size": "shred this many bytes (suffixes like K, M, G accepted)",
      "-u": "deallocate and remove file after overwriting",
      "--remove": "like -u but give control on HOW to delete: unlink, wipe, wipesync",
      "-v": "show progress", "--verbose": "show progress",
      "-x": "do not round file sizes up to the next full block", "--exact": "do not round file sizes up to the next full block",
      "-z": "add a final overwrite with zeros to hide shredding", "--zero": "add a final overwrite with zeros to hide shredding",
    },
    fn(ctx) {
      const r = ctx.getopt({ short: "fn:s:uvxz", long: { force: "f", iterations: "n", "random-source": "random-source:", size: "s", remove: "remove::", verbose: "v", exact: "x", zero: "z" } });
      if (r.error) return ctx.usage(r.error);
      const fs = ctx.fs, o = r.opts;
      let passes = 3;
      if (o.n != null) {
        if (!/^\d+$/.test(o.n)) { ctx.err("shred: invalid number of passes: " + lq(o.n) + "\n"); return 1; }
        passes = +o.n;
      }
      let size = null;
      if (o.s != null) {
        const n = parseSize(o.s);
        if (n == null) { ctx.err("shred: invalid file size: " + lq(o.s) + "\n"); return 1; }
        size = n;
      }
      let remove = null;
      if (o.u) remove = "wipesync";
      if (o.remove != null) {
        remove = o.remove === "" ? "wipesync" : o.remove;
        if (["unlink", "wipe", "wipesync"].indexOf(remove) < 0) return badArg(ctx, "--remove", o.remove, ["unlink", "wipe", "wipesync"], 1);
      }
      if (!r.rest.length) return ctx.usage("missing file operand");
      let status = 0;
      const rnd = G.prng(0x5eed + ctx.now() % 1000);
      for (const p of r.rest) {
        if (p === "-") { ctx.err("shred: -: invalid file type\n"); status = 1; continue; }
        let n;
        try {
          n = fs.stat(p);
          if (n.type === "dir") throw new FsError("EISDIR", p);
          if (!fs.access(p, "w")) {
            if (o.f && n.uid === ctx.user.uid) fs.chmod(p, n.mode | 0o200);
            else throw new FsError("EACCES", p);
          }
        } catch (e) {
          if (!(e instanceof FsError)) throw e;
          ctx.err("shred: " + qf(p) + ": failed to open for writing: " + e.message + "\n");
          status = 1;
          continue;
        }
        if (n.type !== "file" && n.type !== "chr" && n.type !== "blk") { ctx.err("shred: " + qf(p) + ": invalid file type\n"); status = 1; continue; }
        const old = n.type === "file" ? fs.read(p) : "";
        let len = size != null ? size : old.length;
        if (size == null && !o.x && n.type === "file" && len % 4096) len += 4096 - (len % 4096);
        // the sandbox keeps files in memory: a huge --size fills its "disk" like a real one would
        const SHRED_MAX = 64 * 1024 * 1024;
        if (n.type === "file" && len > SHRED_MAX) {
          ctx.err("shred: " + qf(p) + ": error writing at offset " + SHRED_MAX + ": No space left on device\n");
          status = 1;
          continue;
        }
        const total = len === 0 && n.type === "file" ? 0 : passes + (o.z ? 1 : 0);
        const mid = Math.floor((passes - 1) / 2);
        let data = "";
        // only the last pass decides what is left in the file; earlier passes are only
        // named (with -v), so a huge -n does not hang the page
        for (let i = o.v ? 1 : total; i <= total; i++) {
          let name;
          if (i > passes) name = "000000";
          else if (passes <= 3 || i === 1 || i === passes || i - 1 === mid) name = "random";
          else name = SHRED_PATTERNS[(i - 2) % SHRED_PATTERNS.length];
          if (o.v) ctx.err("shred: " + qf(p) + ": pass " + i + "/" + total + " (" + name + ")...\n");
          if (i < total || n.type !== "file") continue;
          if (name === "random") {
            const a = new Array(len);
            for (let k = 0; k < len; k++) a[k] = String.fromCharCode((rnd() * 256) | 0);
            data = a.join("");
          } else {
            const b = [parseInt(name.slice(0, 2), 16), parseInt(name.slice(2, 4), 16), parseInt(name.slice(4, 6), 16)].map((c) => String.fromCharCode(c)).join("");
            data = b.repeat(Math.ceil(len / 3)).slice(0, len);
          }
        }
        if (n.type === "file" && total > 0) {
          const keep = size != null && old.length > len ? old.slice(len) : "";
          fs.write(p, data + keep);
        }
        if (remove) {
          if (o.v) ctx.err("shred: " + qf(p) + ": removing\n");
          let cur = p;
          if (remove !== "unlink") {
            const dir = p.indexOf("/") >= 0 ? p.slice(0, p.lastIndexOf("/") + 1) : "";
            const base = baseName(p);
            const chars = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ_.";
            for (let L = base.length; L >= 1; L--) {
              let cand = null;
              for (let k = 0; k < chars.length; k++) {
                const nm = dir + (chars[k].repeat(L));
                if (!fs.lexists(nm)) { cand = nm; break; }
              }
              if (!cand || cand === cur) continue;
              try { fs.rename(cur, cand); } catch (e) { if (!(e instanceof FsError)) throw e; break; }
              if (o.v) ctx.err("shred: " + qf(cur) + ": renamed to " + qf(cand) + "\n");
              cur = cand;
            }
          }
          try { fs.unlink(cur); } catch (e) {
            if (!(e instanceof FsError)) throw e;
            ctx.err("shred: " + qf(p) + ": failed to remove: " + e.message + "\n");
            status = 1;
            continue;
          }
          if (o.v) ctx.err("shred: " + qf(p) + ": removed\n");
        }
      }
      return status;
    },
  });
  // sizes like 10, 4K, 1M, 2KB, 512b
  function parseSize(s) {
    const m = /^(\d+)([a-zA-Z]*)$/.exec(String(s));
    if (!m) return null;
    const n = +m[1];
    const suf = m[2];
    if (!suf) return n;
    const t = { c: 1, w: 2, b: 512, kB: 1000, K: 1024, k: 1024, KiB: 1024, MB: 1e6, M: 1048576, MiB: 1048576, GB: 1e9, G: 1073741824, GiB: 1073741824,
      TB: 1e12, T: 1099511627776, TiB: 1099511627776 }[suf];
    return t == null ? null : n * t;
  }

  /* ---------------------------------------------------------------- */
  /* dd                                                                 */
  /* ---------------------------------------------------------------- */
  function ddNumber(s) {
    let total = 1;
    for (const part of String(s).split("x")) {
      const n = parseSize(part);
      if (n == null || part === "") return null;
      total *= n;
    }
    return total;
  }
  reg("dd", {
    summary: "convert and copy a file",
    usage: "dd [OPERAND]...\n  or:  dd OPTION",
    description: ["Copy a file, converting and formatting according to the operands. Operands are written as name=value, not as -options.",
      "N and BYTES may be followed by these multiplicative suffixes: c=1, w=2, b=512, kB=1000, K=1024, MB=1000*1000, M=1024*1024, GB, G, and so on. Binary prefixes can be used, too: KiB=K, MiB=M.",
      "When finished, dd prints on standard error how many full+partial blocks it read and wrote, and how many bytes it copied."],
    examples: [["dd if=/dev/zero of=blank.img bs=1M count=10", "make a 10 MiB file of zeros"], ["dd if=notes.txt conv=ucase status=none", "print a file in upper case"], ["dd if=disk.img of=/dev/sdb bs=4M status=progress", "write an image to a USB stick (careful!)"]],
    seeAlso: ["cp", "head", "truncate"],
    flags: {
      "bs=": "read and write up to BYTES bytes at a time (default: 512); overrides ibs and obs",
      "cbs=": "convert BYTES bytes at a time",
      "conv=": "convert the file as per the comma separated symbol list: ucase, lcase, swab, sync, notrunc, noerror, excl, nocreat, fsync, fdatasync",
      "count=": "copy only N input blocks",
      "ibs=": "read up to BYTES bytes at a time (default: 512)",
      "if=": "read from FILE instead of standard input",
      "iflag=": "read as per the comma separated symbol list (count_bytes, skip_bytes, fullblock)",
      "obs=": "write BYTES bytes at a time (default: 512)",
      "of=": "write to FILE instead of standard output",
      "oflag=": "write as per the comma separated symbol list (seek_bytes, append)",
      "seek=": "skip N obs-sized output blocks", "oseek=": "same as seek=N",
      "skip=": "skip N ibs-sized input blocks", "iseek=": "same as skip=N",
      "status=": "the LEVEL of information to print to standard error: none, noxfer or progress",
    },
    fn(ctx) {
      const fs = ctx.fs;
      const op = {};
      const flags = { conv: new Set(), iflag: new Set(), oflag: new Set() };
      for (const a of ctx.args) {
        const k = a.indexOf("=");
        if (k < 0) return ctx.usage("unrecognized operand " + qa(a));
        const key = a.slice(0, k), val = a.slice(k + 1);
        if (["if", "of", "status"].indexOf(key) >= 0) { op[key] = val; continue; }
        if (["bs", "ibs", "obs", "cbs", "count", "skip", "seek", "iseek", "oseek"].indexOf(key) >= 0) {
          const n = ddNumber(val);
          if (n == null) { ctx.err("dd: invalid number: " + qa(val) + "\n"); return 1; }
          if ((key === "bs" || key === "ibs" || key === "obs") && n === 0) { ctx.err("dd: invalid number: " + qa(val) + "\n"); return 1; }
          op[key === "iseek" ? "skip" : key === "oseek" ? "seek" : key] = n;
          continue;
        }
        if (key === "conv" || key === "iflag" || key === "oflag") {
          const ok = key === "conv" ? ["ascii", "ebcdic", "ibm", "block", "unblock", "lcase", "ucase", "sparse", "swab", "sync", "excl", "nocreat", "notrunc", "noerror", "fdatasync", "fsync"]
            : ["append", "direct", "directory", "dsync", "sync", "fullblock", "nonblock", "noatime", "nocache", "noctty", "nofollow", "count_bytes", "skip_bytes", "seek_bytes", "binary", "text"];
          for (const f of val.split(",")) {
            if (ok.indexOf(f) < 0) { ctx.err("dd: invalid " + (key === "conv" ? "conversion" : key === "iflag" ? "input flag" : "output flag") + ": " + lq(f) + "\n"); return ctx.usage(""); }
            flags[key].add(f);
          }
          continue;
        }
        return ctx.usage("unrecognized operand " + qa(a));
      }
      if (op.status != null && ["none", "noxfer", "progress"].indexOf(op.status) < 0) {
        ctx.err("dd: invalid status level: " + lq(op.status) + "\n");
        return ctx.usage("");
      }
      if (flags.conv.has("ucase") && flags.conv.has("lcase")) { ctx.err("dd: cannot combine lcase and ucase\n"); return 1; }
      // block and unblock need cbs=N; without it GNU dd drops them
      if (!op.cbs) { flags.conv.delete("block"); flags.conv.delete("unblock"); }
      if (flags.conv.has("block") && flags.conv.has("unblock")) { ctx.err("dd: cannot combine block and unblock\n"); return 1; }
      const ibs = op.bs || op.ibs || 512, obs = op.bs || op.obs || 512;
      const skipBytes = (op.skip || 0) * (flags.iflag.has("skip_bytes") ? 1 : ibs);
      const seekBytes = (op.seek || 0) * (flags.oflag.has("seek_bytes") ? 1 : obs);
      let countBytes = null;
      if (op.count != null) countBytes = flags.iflag.has("count_bytes") ? op.count : op.count * ibs;
      let input;
      if (op.if != null) {
        try {
          const n = fs.stat(op.if);
          if (n.type === "dir") { ctx.err("dd: error reading " + qa(op.if) + ": Is a directory\n"); return 1; }
          input = fs.read(op.if, { bytes: countBytes != null ? skipBytes + countBytes : 4 * 1024 * 1024 });
        } catch (e) {
          if (!(e instanceof FsError)) throw e;
          ctx.err("dd: failed to open " + qa(op.if) + ": " + e.message + "\n");
          return 1;
        }
      } else input = ctx.stdin;
      input = G.utf8ToBytes && /[^\x00-\xff]/.test(input) ? G.utf8ToBytes(input) : input;
      // of= the input file: it is truncated (to the seek point) before anything is read
      if (op.if != null && op.of != null && !flags.conv.has("notrunc") && !flags.oflag.has("append")) {
        const a = tryStat(fs, op.if, true), b = tryStat(fs, op.of, true);
        if (a && a === b && a.type === "file") input = input.slice(0, seekBytes);
      }
      let data = input.slice(skipBytes);
      if (countBytes != null) data = data.slice(0, countBytes);
      // records in
      let fullIn, partIn;
      if (op.count != null && flags.iflag.has("count_bytes")) { fullIn = Math.floor(data.length / ibs); partIn = data.length % ibs ? 1 : 0; } else { fullIn = Math.floor(data.length / ibs); partIn = data.length % ibs ? 1 : 0; }
      if (flags.conv.has("sync") && data.length % ibs) data += "\0".repeat(ibs - (data.length % ibs));
      if (flags.conv.has("swab")) {
        let s = "";
        for (let i = 0; i < data.length; i += ibs) {
          const blk = data.slice(i, i + ibs);
          for (let k = 0; k + 1 < blk.length; k += 2) s += blk[k + 1] + blk[k];
          if (blk.length % 2) s += blk[blk.length - 1];
        }
        data = s;
      }
      if (flags.conv.has("ucase")) data = data.replace(/[a-z]+/g, (m) => m.toUpperCase());
      if (flags.conv.has("lcase")) data = data.replace(/[A-Z]+/g, (m) => m.toLowerCase());
      let truncated = 0;
      if (flags.conv.has("block")) {
        // each newline-terminated line becomes one cbs-byte record, padded with spaces
        const recs = data.split("\n");
        if (recs[recs.length - 1] === "") recs.pop();
        data = recs.map((l) => { if (l.length > op.cbs) truncated++; return l.length >= op.cbs ? l.slice(0, op.cbs) : l + " ".repeat(op.cbs - l.length); }).join("");
      } else if (flags.conv.has("unblock")) {
        let u = "";
        for (let i = 0; i < data.length; i += op.cbs) u += data.slice(i, i + op.cbs).replace(/ +$/, "") + "\n";
        data = u;
      }
      let fullOut, partOut;
      if (op.bs) { fullOut = fullIn + (flags.conv.has("sync") ? partIn : 0); partOut = flags.conv.has("sync") ? 0 : partIn; } else { fullOut = Math.floor(data.length / obs); partOut = data.length % obs ? 1 : 0; }
      if (op.of != null) {
        try {
          const ex = tryStat(fs, op.of, true);
          if (ex && flags.conv.has("excl")) throw new FsError("EEXIST", op.of);
          if (!ex && flags.conv.has("nocreat")) throw new FsError("ENOENT", op.of);
          if (ex && ex.type === "dir") throw new FsError("EISDIR", op.of);
          let old = ex && ex.type === "file" ? fs.read(op.of) : "";
          let out;
          if (flags.oflag.has("append")) out = old + data;
          else {
            if (old.length < seekBytes) old += "\0".repeat(seekBytes - old.length);
            out = old.slice(0, seekBytes) + data;
            if (flags.conv.has("notrunc")) out += old.slice(seekBytes + data.length);
          }
          if (ex && ex.type !== "file") fs.write(op.of, data);
          else fs.write(op.of, out);
        } catch (e) {
          if (!(e instanceof FsError)) throw e;
          ctx.err("dd: failed to open " + qa(op.of) + ": " + e.message + "\n");
          return 1;
        }
      } else {
        if (seekBytes) ctx.out("\0".repeat(0));
        ctx.out(data);
      }
      if (op.status !== "none") {
        let rep = fullIn + "+" + partIn + " records in\n" + fullOut + "+" + partOut + " records out\n";
        if (truncated) rep += truncated + " truncated record" + (truncated === 1 ? "" : "s") + "\n";
        if (op.status !== "noxfer") {
          const n = data.length;
          const t = 0.0000124 + n / 1.9e9;
          let bytes = n + (n === 1 ? " byte" : " bytes");
          if (n >= 1000) {
            const si = human(n, { si: true, round: "round", space: true, unitB: true });
            bytes += n >= 1024 ? " (" + si + ", " + human(n, { round: "round", space: true, unitB: true }) + ")" : " (" + si + ")";
          }
          const speed = n / t;
          const sp = speed < 1000 ? (speed / 1000).toFixed(1) + " kB/s" : human(speed, { si: true, round: "round", space: true, unitB: true }) + "/s";
          // printf %.6g
          const ex = Math.floor(Math.log10(t));
          const ts = ex < -4 || ex >= 6
            ? t.toExponential(5).replace(/\.?0+e/, "e").replace(/e([+-])(\d)$/, "e$10$2")
            : Number(t.toPrecision(6)).toString();
          rep += bytes + " copied, " + ts + " s, " + sp + "\n";
        }
        ctx.err(rep);
      }
      return 0;
    },
  });

  /* ---------------------------------------------------------------- */
  /* install                                                            */
  /* ---------------------------------------------------------------- */
  reg("install", {
    summary: "copy files and set attributes",
    usage: "install [OPTION]... [-T] SOURCE DEST\n  or:  install [OPTION]... SOURCE... DIRECTORY\n  or:  install [OPTION]... -t DIRECTORY SOURCE...\n  or:  install [OPTION]... -d DIRECTORY...",
    description: ["This install program copies files (often just compiled) into destination locations you choose. In the first three forms, copy SOURCE to DEST or multiple SOURCE(s) to the existing DIRECTORY, while setting permission modes and owner/group. In the 4th form, create all components of the given DIRECTORY(ies).",
      "Unlike cp, install sets the mode of each copy to 0755 (rwxr-xr-x) unless -m is given."],
    examples: [["install -m 755 backup.sh ~/bin/", "copy a script and make it executable"], ["install -d -m 700 ~/private", "create a directory with a mode"], ["install -D -m 644 app.conf ~/.config/app/app.conf", "create the leading directories too"]],
    seeAlso: ["cp", "chmod", "mkdir"],
    flags: {
      "-b": "make a backup of each existing destination file", "-c": "(ignored)",
      "-C": "compare content of source and destination files, and if no change to content, ownership, and permissions, do not modify the destination at all", "--compare": "compare content of source and destination files, and if no change, do not modify the destination at all",
      "-d": "treat all arguments as directory names; create all components of the specified directories", "--directory": "treat all arguments as directory names; create all components of the specified directories",
      "-D": "create all leading components of DEST except the last, or all components of --target-directory, then copy SOURCE to DEST",
      "-g": "set group ownership, instead of process' current group", "--group": "set group ownership, instead of process' current group",
      "-m": "set permission mode (as in chmod), instead of rwxr-xr-x", "--mode": "set permission mode (as in chmod), instead of rwxr-xr-x",
      "-o": "set ownership (super-user only)", "--owner": "set ownership (super-user only)",
      "-p": "apply access/modification times of SOURCE files to corresponding destination files", "--preserve-timestamps": "apply access/modification times of SOURCE files to corresponding destination files",
      "-s": "strip symbol tables", "--strip": "strip symbol tables",
      "-t": "copy all SOURCE arguments into DIRECTORY", "--target-directory": "copy all SOURCE arguments into DIRECTORY",
      "-T": "treat DEST as a normal file", "--no-target-directory": "treat DEST as a normal file",
      "-v": "print the name of each created file or directory", "--verbose": "print the name of each created file or directory",
    },
    fn(ctx) {
      const r = ctx.getopt({ short: "bcCdDg:m:o:pst:TvS:Z", long: { backup: "backup::", compare: "C", directory: "d", group: "g", mode: "m", owner: "o", "preserve-timestamps": "p",
        strip: "s", "strip-program": "strip-program:", suffix: "S", "target-directory": "t", "no-target-directory": "T", verbose: "v", "preserve-context": "pc", context: "context::", debug: "debug" } });
      if (r.error) return ctx.usage(r.error);
      const fs = ctx.fs, o = r.opts;
      const backup = backupSpec(ctx, r);
      if (backup && backup.error) return 1;
      let changes = null;
      if (o.m != null) { changes = compileMode(o.m); if (!changes) { ctx.err("install: invalid mode " + lq(o.m) + "\n"); return 1; } }
      const mode = changes ? adjustMode(0, false, 0, changes) : 0o755;
      const dmode = changes ? adjustMode(0, true, 0, changes) : 0o755;
      let uid = -1, gid = -1;
      if (o.o != null) { const u = fs.uidOf(o.o); if (u == null) { ctx.err("install: invalid user " + qa(o.o) + "\n"); return 1; } uid = u; }
      if (o.g != null) { const g = fs.gidOf(o.g); if (g == null) { ctx.err("install: invalid group " + qa(o.g) + "\n"); return 1; } gid = g; }
      let status = 0;
      const mkdirs = (path, finalMode) => {
        const abs = path[0] === "/";
        const parts = path.split("/").filter(Boolean);
        let cur = abs ? "" : null;
        for (let i = 0; i < parts.length; i++) {
          cur = cur == null ? parts[i] : cur + "/" + parts[i];
          const n = tryStat(fs, cur, true);
          if (n) { if (n.type !== "dir") throw new FsError("EEXIST", cur); continue; }
          fs.mkdir(cur, { mode: i === parts.length - 1 && finalMode != null ? finalMode : 0o755 });
          if (o.v) ctx.out("install: creating directory " + qa(cur) + "\n");
        }
      };
      const setOwner = (p) => {
        if (uid === -1 && gid === -1) return true;
        try { fs.chown(p, uid, gid); return true; } catch (e) {
          if (!(e instanceof FsError)) throw e;
          ctx.err("install: cannot change ownership of " + qa(p) + ": " + e.message + "\n");
          status = 1;
          return false;
        }
      };
      if (o.d) {
        if (!r.rest.length) return ctx.usage("missing file operand");
        for (const d of r.rest) {
          try { mkdirs(d, dmode); fs.chmod(d, dmode); } catch (e) {
            if (!(e instanceof FsError)) throw e;
            ctx.err("install: cannot create directory " + qa(d) + ": " + e.message + "\n");
            status = 1;
            continue;
          }
          setOwner(d);
        }
        return status;
      }
      let rest = r.rest;
      if (o.D && o.t != null) { try { mkdirs(o.t); } catch (e) { return ctx.fail(e, o.t); } }
      if (o.D && o.t == null && rest.length >= 2) {
        const dst = rest[rest.length - 1];
        if (rest.length === 2 || o.T) { const dir = dirName(dst); if (dir !== "." && dir !== "/") { try { mkdirs(dir); } catch (e) { ctx.err("install: cannot create directory " + qa(dir) + ": " + e.message + "\n"); return 1; } } }
      }
      const pairs = targetPairs(ctx, rest, o.t, o.T);
      if (!pairs) return 1;
      for (const [src, dst] of pairs) {
        let sn;
        try { sn = fs.stat(src); } catch (e) {
          if (!(e instanceof FsError)) throw e;
          ctx.err("install: cannot stat " + qa(src) + ": " + e.message + "\n");
          status = 1;
          continue;
        }
        if (sn.type === "dir") { ctx.err("install: omitting directory " + qa(src) + "\n"); status = 1; continue; }
        let backedUp = null;
        try {
          const data = fs.read(src);
          const ex = tryStat(fs, dst, false);
          if (ex && ex === sn) { ctx.err("install: " + qa(src) + " and " + qa(dst) + " are the same file\n"); status = 1; continue; }
          if (ex && ex.type === "dir") {
            if (o.T) { ctx.err("install: cannot overwrite directory " + qa(dst) + " with non-directory " + qa(src) + "\n"); status = 1; continue; }
            throw new FsError("EISDIR", dst);
          }
          if (!ex && /\/$/.test(dst)) throw new FsError("ENOTDIR", dst);
          if (o.C && ex && ex.type === "file" && ex.data === data && (ex.mode & 0o7777) === mode) continue;
          if (ex && backup) backedUp = makeBackup(fs, dst, backup);
          else if (ex) fs.unlink(dst);
          fs.write(dst, data, { mode: 0o600 });
          fs.chmod(dst, mode);
          if (o.p) fs.utimes(dst, sn.atime, sn.mtime);
        } catch (e) {
          if (!(e instanceof FsError)) throw e;
          ctx.err("install: cannot create regular file " + qa(dst) + ": " + e.message + "\n");
          status = 1;
          continue;
        }
        if (!setOwner(dst)) continue;
        if (o.v) ctx.out(qa(src) + " -> " + qa(dst) + (backedUp ? " (backup: " + qa(backedUp) + ")" : "") + "\n");
      }
      return status;
    },
  });

  /* ---------------------------------------------------------------- */
  /* ln, link, unlink                                                   */
  /* ---------------------------------------------------------------- */
  reg("ln", {
    summary: "make links between files",
    usage: "ln [OPTION]... [-T] TARGET LINK_NAME\n  or:  ln [OPTION]... TARGET\n  or:  ln [OPTION]... TARGET... DIRECTORY\n  or:  ln [OPTION]... -t DIRECTORY TARGET...",
    description: ["In the 1st form, create a link to TARGET with the name LINK_NAME. In the 2nd form, create a link to TARGET in the current directory. In the 3rd and 4th forms, create links to each TARGET in DIRECTORY. Create hard links by default, symbolic links with --symbolic.",
      "When creating a symbolic link, the TARGET text is stored as is: a relative TARGET is interpreted relative to the directory that holds the link, not to the current directory."],
    examples: [["ln -s /usr/share/dict/words words", "a symbolic link named words"], ["ln notes.txt notes-hard.txt", "a second name (hard link) for the same file"], ["ln -sf new-target link", "repoint an existing link"]],
    seeAlso: ["link", "readlink", "realpath"],
    flags: {
      "-b": "make a backup of each existing destination file",
      "-d": "allow the superuser to attempt to hard link directories", "-F": "allow the superuser to attempt to hard link directories", "--directory": "allow the superuser to attempt to hard link directories",
      "-f": "remove existing destination files", "--force": "remove existing destination files",
      "-i": "prompt whether to remove destinations", "--interactive": "prompt whether to remove destinations",
      "-L": "dereference TARGETs that are symbolic links", "--logical": "dereference TARGETs that are symbolic links",
      "-n": "treat LINK_NAME as a normal file if it is a symbolic link to a directory", "--no-dereference": "treat LINK_NAME as a normal file if it is a symbolic link to a directory",
      "-P": "make hard links directly to symbolic links", "--physical": "make hard links directly to symbolic links",
      "-r": "with -s, create links relative to link location", "--relative": "with -s, create links relative to link location",
      "-s": "make symbolic links instead of hard links", "--symbolic": "make symbolic links instead of hard links",
      "-t": "specify the DIRECTORY in which to create the links", "--target-directory": "specify the DIRECTORY in which to create the links",
      "-T": "treat LINK_NAME as a normal file always", "--no-target-directory": "treat LINK_NAME as a normal file always",
      "-v": "print name of each linked file", "--verbose": "print name of each linked file",
    },
    fn(ctx) {
      const r = ctx.getopt({ short: "bdFfiLnPrsS:t:Tv", long: { backup: "backup::", directory: "d", force: "f", interactive: "i", logical: "L", "no-dereference": "n",
        physical: "P", relative: "r", symbolic: "s", suffix: "S", "target-directory": "t", "no-target-directory": "T", verbose: "v" } });
      if (r.error) return ctx.usage(r.error);
      const fs = ctx.fs, o = r.opts;
      const backup = backupSpec(ctx, r);
      if (backup && backup.error) return 1;
      let rest = r.rest;
      let pairs;
      if (o.t == null && rest.length === 1) pairs = [[rest[0], baseName(rest[0])]];
      else if (o.t == null && rest.length === 2 && !o.T && o.n) {
        const l = tryStat(fs, rest[1], false);
        if (l && l.type === "symlink") pairs = [[rest[0], rest[1]]];
      }
      if (!pairs) pairs = targetPairs(ctx, rest, o.t, o.T);
      if (!pairs) return 1;
      let status = 0;
      for (const [target, linkName] of pairs) {
        if (!o.s) {
          let tn;
          try { tn = o.L ? fs.stat(target) : fs.lstat(target); } catch (e) {
            if (!(e instanceof FsError)) throw e;
            ctx.err("ln: failed to access " + qa(target) + ": " + e.message + "\n");
            status = 1;
            continue;
          }
          if (tn.type === "dir") { ctx.err("ln: " + qf(target) + ": hard link not allowed for directory\n"); status = 1; continue; }
        }
        const ex = tryStat(fs, linkName, false);
        if (o.s && target === "") {
          ctx.err("ln: failed to create symbolic link " + qa(linkName) + " -> '': No such file or directory\n");
          status = 1;
          continue;
        }
        if (ex && o.s && o.f && !backup && baseName(target) === baseName(linkName)) {
          // ln -sf x x: same directory entry (GNU same_name), the link would replace its own target
          const td = tryStat(fs, dirName(target), true);
          if (td && td === tryStat(fs, dirName(linkName), true) && tryStat(fs, target, false) === ex) {
            ctx.err("ln: " + qa(target) + " and " + qa(linkName) + " are the same file\n");
            status = 1;
            continue;
          }
        }
        if (ex) {
          if (!o.s && tryStat(fs, target, false) === ex && o.f && !backup) {
            let same = false;
            try { same = canonicalize(fs, target, "m") === canonicalize(fs, linkName, "m"); } catch (e) { if (!(e instanceof FsError)) throw e; }
            if (same) { ctx.err("ln: " + qa(target) + " and " + qa(linkName) + " are the same file\n"); status = 1; continue; }
          }
          if (o.i) {
            ctx.err("ln: replace " + qa(linkName) + "? ");
            if (!readYes(ctx)) { status = 1; continue; }
          } else if (!o.f && !backup) {
            ctx.err("ln: failed to create " + (o.s ? "symbolic" : "hard") + " link " + qa(linkName) + ": File exists\n");
            status = 1;
            continue;
          }
          if (ex.type === "dir") { ctx.err("ln: " + qa(linkName) + ": cannot overwrite directory\n"); status = 1; continue; }
        }
        let text = target;
        if (o.s && o.r) {
          try {
            const tabs = canonicalize(fs, target, "m");
            const ldir = canonicalize(fs, dirName(linkName), "m");
            text = relativeTo(tabs, ldir);
          } catch (e) { if (!(e instanceof FsError)) throw e; }
        }
        let backedUp = null;
        try {
          if (ex && backup) backedUp = makeBackup(fs, linkName, backup);
          else if (ex) fs.unlink(linkName);
          if (o.s) fs.symlink(text, linkName);
          else fs.link(o.L ? fs.realpath(target) : target, linkName);
        } catch (e) {
          if (!(e instanceof FsError)) throw e;
          ctx.err("ln: failed to create " + (o.s ? "symbolic link " + qa(linkName) : "hard link " + qa(linkName) + " => " + qa(target)) + ": " + e.message + "\n");
          status = 1;
          continue;
        }
        if (o.v) ctx.out((backedUp ? qa(backedUp) + " ~ " : "") + qa(linkName) + (o.s ? " -> " : " => ") + qa(text) + "\n");
      }
      return status;
    },
  });
  reg("link", {
    summary: "call the link function to create a link to a file",
    usage: "link FILE1 FILE2",
    description: ["Call the link function to create a link named FILE2 to an existing FILE1. This is the low-level form of ln without options."],
    examples: [["link notes.txt second-name.txt", "a hard link: both names reach the same data"]],
    seeAlso: ["ln", "unlink"],
    flags: {},
    fn(ctx) {
      const r = ctx.getopt({ short: "", long: {} });
      if (r.error) return ctx.usage(r.error);
      if (r.rest.length < 2) return ctx.usage(r.rest.length ? "missing operand after " + lq(r.rest[0]) : "missing operand");
      if (r.rest.length > 2) return ctx.usage("extra operand " + lq(r.rest[2]));
      const [a, b] = r.rest;
      try { ctx.fs.link(a, b); } catch (e) {
        if (!(e instanceof FsError)) throw e;
        ctx.err("link: cannot create link " + qa(b) + " to " + qa(a) + ": " + e.message + "\n");
        return 1;
      }
      return 0;
    },
  });
  reg("unlink", {
    summary: "call the unlink function to remove the specified file",
    usage: "unlink FILE",
    description: ["Call the unlink function to remove the specified FILE. It removes one name; the data goes away when no name and no open file refers to it."],
    examples: [["unlink old-link", "remove one file or link"]],
    seeAlso: ["rm", "link"],
    flags: {},
    fn(ctx) {
      const r = ctx.getopt({ short: "", long: {} });
      if (r.error) return ctx.usage(r.error);
      if (!r.rest.length) return ctx.usage("missing operand");
      if (r.rest.length > 1) return ctx.usage("extra operand " + lq(r.rest[1]));
      try { ctx.fs.unlink(r.rest[0]); } catch (e) {
        if (!(e instanceof FsError)) throw e;
        ctx.err("unlink: cannot unlink " + qa(r.rest[0]) + ": " + e.message + "\n");
        return 1;
      }
      return 0;
    },
  });

  /* ---------------------------------------------------------------- */
  /* mkdir, rmdir, mkfifo, mknod                                        */
  /* ---------------------------------------------------------------- */
  reg("mkdir", {
    summary: "make directories",
    usage: "mkdir [OPTION]... DIRECTORY...",
    description: ["Create the DIRECTORY(ies), if they do not already exist."],
    examples: [["mkdir projects", "create one directory"], ["mkdir -p projects/2026/notes", "create the whole path, no error if it exists"], ["mkdir -m 700 private", "create a directory only you can open"]],
    seeAlso: ["rmdir", "install"],
    flags: {
      "-m": "set file mode (as in chmod), not a=rwx - umask", "--mode": "set file mode (as in chmod), not a=rwx - umask",
      "-p": "no error if existing, make parent directories as needed, with their file modes unaffected by any -m option", "--parents": "no error if existing, make parent directories as needed",
      "-v": "print a message for each created directory", "--verbose": "print a message for each created directory",
      "-Z": "set SELinux security context of each created directory to the default type",
    },
    fn(ctx) {
      const r = ctx.getopt({ short: "m:pvZ", long: { mode: "m", parents: "p", verbose: "v", context: "context::" } });
      if (r.error) return ctx.usage(r.error);
      const fs = ctx.fs, o = r.opts;
      if (!r.rest.length) return ctx.usage("missing operand");
      let mode = null;
      if (o.m != null) {
        const ch = compileMode(o.m);
        if (!ch) { ctx.err("mkdir: invalid mode " + lq(o.m) + "\n"); return 1; }
        // GNU mkdir -m: mkdir(2) with the computed mode and no umask (group/other write left out
        // while special bits are pending), then chmod only when a bit the user asked for is wrong
        const ob = {};
        const want = adjustMode(0o777, true, fs.umask, ch, ob);
        let made = want & 0o1777;
        if ((ob.bits & 0o6000) || (want & 0o1000)) made &= ~0o22;
        mode = ((made ^ want) & ob.bits) ? want | (made & ~ob.bits) : made;
      }
      let status = 0;
      for (const d of r.rest) {
        let at = d;
        try {
          if (d === "") throw new FsError("ENOENT", d);
          if (o.p) {
            const parts = d.split("/");
            let cur = d[0] === "/" ? "" : null;
            const real = parts.filter((x, i) => x !== "" || i === 0);
            for (let i = 0; i < parts.length; i++) {
              const c = parts[i];
              if (c === "" && i === 0) { cur = ""; continue; }
              if (c === "") continue;
              cur = cur == null ? c : cur + "/" + c;
              const isLast = parts.slice(i + 1).every((x) => x === "" || x === ".");
              const n = tryStat(fs, cur, true);
              if (n) {
                if (n.type !== "dir") throw new FsError(isLast ? "EEXIST" : "ENOTDIR", cur);
                continue;
              }
              if (c === "." || c === "..") continue;
              at = cur;
              fs.mkdir(cur, isLast && mode != null ? { mode } : { mode: (0o777 & ~fs.umask) | 0o300 });
              if (o.v) ctx.out("mkdir: created directory " + qa(cur) + "\n");
            }
            void real;
          } else {
            fs.mkdir(d, mode != null ? { mode } : {});
            if (o.v) ctx.out("mkdir: created directory " + qa(d) + "\n");
          }
        } catch (e) {
          if (!(e instanceof FsError)) throw e;
          ctx.err("mkdir: cannot create directory " + lq(o.p && e.code === "ENOTDIR" ? e.path : o.p ? at : d) + ": " + e.message + "\n");
          status = 1;
        }
      }
      return status;
    },
  });
  reg("rmdir", {
    summary: "remove empty directories",
    usage: "rmdir [OPTION]... DIRECTORY...",
    description: ["Remove the DIRECTORY(ies), if they are empty."],
    examples: [["rmdir old", "remove an empty directory"], ["rmdir -p a/b/c", "remove c, then b, then a, while each is empty"]],
    seeAlso: ["rm", "mkdir"],
    flags: {
      "--ignore-fail-on-non-empty": "ignore each failure to remove a non-empty directory",
      "-p": "remove DIRECTORY and its ancestors; e.g., 'rmdir -p a/b' is similar to 'rmdir a/b a'", "--parents": "remove DIRECTORY and its ancestors",
      "-v": "output a diagnostic for every directory processed", "--verbose": "output a diagnostic for every directory processed",
    },
    fn(ctx) {
      const r = ctx.getopt({ short: "pv", long: { parents: "p", verbose: "v", "ignore-fail-on-non-empty": "ign" } });
      if (r.error) return ctx.usage(r.error);
      const fs = ctx.fs, o = r.opts;
      if (!r.rest.length) return ctx.usage("missing operand");
      let status = 0;
      const one = (d, parent) => {
        if (o.v) ctx.out("rmdir: removing directory, " + qa(d) + "\n");
        try {
          if (/[^/]\/+$/.test(d)) {
            const l = tryStat(fs, d.replace(/\/+$/, ""), false);
            if (l && l.type === "symlink" && fs.isDir(d)) {
              ctx.err("rmdir: failed to remove " + (parent ? "directory " : "") + qa(d) + ": Symbolic link not followed\n");
              status = 1;
              return false;
            }
          }
          fs.rmdir(d);
          return true;
        } catch (e) {
          if (!(e instanceof FsError)) throw e;
          if (o.ign && e.code === "ENOTEMPTY") return false;
          if (e.code === "ENOTDIR" && fs.lexists(d) && fs.lstat(d).type === "symlink" && fs.isDir(d)) { ctx.err("rmdir: failed to remove " + qa(d) + ": Not a directory\n"); status = 1; return false; }
          ctx.err("rmdir: failed to remove " + (parent ? "directory " : "") + qa(d) + ": " + e.message + "\n");
          status = 1;
          return false;
        }
      };
      for (const d of r.rest) {
        if (!one(d)) continue;
        if (o.p) {
          let cur = d.replace(/\/+$/, "");
          for (;;) {
            const k = cur.lastIndexOf("/");
            if (k <= 0) break;
            cur = cur.slice(0, k).replace(/\/+$/, "");
            if (!cur) break;
            if (!one(cur, true)) break;
          }
        }
      }
      return status;
    },
  });
  reg("mkfifo", {
    summary: "make FIFOs (named pipes)",
    usage: "mkfifo [OPTION]... NAME...",
    description: ["Create named pipes (FIFOs) with the given NAMEs. A program writing to a FIFO waits until another program reads from it. (In this sandbox nothing runs in parallel, so a FIFO reads as empty.)"],
    examples: [["mkfifo mypipe", "create a named pipe"]],
    seeAlso: ["mknod"],
    flags: { "-m": "set file permission bits to MODE, not a=rw - umask", "--mode": "set file permission bits to MODE, not a=rw - umask", "-Z": "set the SELinux security context to default type" },
    fn(ctx) {
      const r = ctx.getopt({ short: "m:Z", long: { mode: "m", context: "context::" } });
      if (r.error) return ctx.usage(r.error);
      const fs = ctx.fs;
      if (!r.rest.length) return ctx.usage("missing operand");
      let mode = 0o666;
      if (r.opts.m != null) { const ch = compileMode(r.opts.m); if (!ch) { ctx.err("mkfifo: invalid mode\n"); return 1; } mode = adjustMode(0o666, false, fs.umask, ch); }
      if (mode & ~0o777) { ctx.err("mkfifo: mode must specify only file permission bits\n"); return 1; }
      let status = 0;
      for (const p of r.rest) {
        try {
          fs.mknod(p, "fifo", 0o666);
          if (r.opts.m != null) fs.chmod(p, mode);
        } catch (e) {
          if (!(e instanceof FsError)) throw e;
          ctx.err("mkfifo: cannot create fifo " + qa(p) + ": " + e.message + "\n");
          status = 1;
        }
      }
      return status;
    },
  });
  reg("mknod", {
    summary: "make block or character special files",
    usage: "mknod [OPTION]... NAME TYPE [MAJOR MINOR]",
    description: ["Create the special file NAME of the given TYPE: b (block special file), c or u (character special file), p (FIFO). Both MAJOR and MINOR must be given when TYPE is b, c, or u, and they must be omitted when TYPE is p. Only the superuser may create device files."],
    examples: [["mknod mypipe p", "same as mkfifo mypipe"], ["sudo mknod /dev/mynull c 1 3", "a device file (needs root)"]],
    seeAlso: ["mkfifo"],
    flags: { "-m": "set file permission bits to MODE, not a=rw - umask", "--mode": "set file permission bits to MODE, not a=rw - umask", "-Z": "set the SELinux security context to default type" },
    fn(ctx) {
      const r = ctx.getopt({ short: "m:Z", long: { mode: "m", context: "context::" } });
      if (r.error) return ctx.usage(r.error);
      const fs = ctx.fs, a = r.rest;
      const expected = a.length <= 1 || (a[1] && a[1][0] === "p") ? 2 : 4;
      if (a.length < expected) {
        ctx.err("mknod: " + (a.length ? "missing operand after " + lq(a[a.length - 1]) : "missing operand") + "\n");
        if (expected === 4 && a.length === 2) ctx.err("Special files require major and minor device numbers.\n");
        return ctx.usage("");
      }
      if (a.length > expected) {
        ctx.err("mknod: extra operand " + lq(a[expected]) + "\n");
        if (expected === 2 && a.length === 4) ctx.err("Fifos do not have major and minor device numbers.\n");
        return ctx.usage("");
      }
      let mode = 0o666;
      if (r.opts.m != null) { const ch = compileMode(r.opts.m); if (!ch) { ctx.err("mknod: invalid mode\n"); return 1; } mode = adjustMode(0o666, false, fs.umask, ch); }
      if (mode & ~0o777) { ctx.err("mknod: mode must specify only file permission bits\n"); return 1; }
      const t = a[1];
      let type;
      if (t === "b") type = "blk"; else if (t === "c" || t === "u") type = "chr"; else if (t === "p") type = "fifo";
      else { ctx.err("mknod: invalid device type " + lq(t) + "\n"); return ctx.usage(""); }
      let rdev = 0;
      if (type !== "fifo") {
        if (!/^\d+$/.test(a[2])) { ctx.err("mknod: invalid major device number " + lq(a[2]) + "\n"); return 1; }
        if (!/^\d+$/.test(a[3])) { ctx.err("mknod: invalid minor device number " + lq(a[3]) + "\n"); return 1; }
        rdev = (+a[2] << 8) | (+a[3] & 0xff);
      }
      try {
        fs.mknod(a[0], type, 0o666, rdev);
        if (r.opts.m != null) fs.chmod(a[0], mode);
      } catch (e) {
        if (!(e instanceof FsError)) throw e;
        ctx.err("mknod: " + qf(a[0]) + ": " + e.message + "\n");
        return 1;
      }
      return 0;
    },
  });

  /* ---------------------------------------------------------------- */
  /* readlink, realpath, basename, dirname, pathchk, mktemp, pwd        */
  /* ---------------------------------------------------------------- */
  reg("readlink", {
    summary: "print resolved symbolic links or canonical file names",
    usage: "readlink [OPTION]... FILE...",
    description: ["Print the value of a symbolic link or canonical file name."],
    examples: [["readlink /bin", "print where the link /bin points"], ["readlink -f ../notes.txt", "print the full absolute path, all links resolved"]],
    seeAlso: ["realpath", "ln"],
    flags: {
      "-f": "canonicalize by following every symlink in every component of the given name recursively; all but the last component must exist", "--canonicalize": "canonicalize by following every symlink; all but the last component must exist",
      "-e": "canonicalize by following every symlink in every component of the given name recursively, all components must exist", "--canonicalize-existing": "canonicalize; all components must exist",
      "-m": "canonicalize by following every symlink in every component of the given name recursively, without requirements on components existence", "--canonicalize-missing": "canonicalize without requirements on components existence",
      "-n": "do not output the trailing delimiter", "--no-newline": "do not output the trailing delimiter",
      "-q": "suppress most error messages (on by default)", "--quiet": "suppress most error messages (on by default)", "-s": "suppress most error messages (on by default)", "--silent": "suppress most error messages (on by default)",
      "-v": "report error messages", "--verbose": "report error messages",
      "-z": "end each output line with NUL, not newline", "--zero": "end each output line with NUL, not newline",
    },
    fn(ctx) {
      const r = ctx.getopt({ short: "femnqsvz", long: { canonicalize: "f", "canonicalize-existing": "e", "canonicalize-missing": "m", "no-newline": "n", quiet: "q", silent: "s", verbose: "v", zero: "z" } });
      if (r.error) return ctx.usage(r.error);
      const fs = ctx.fs, o = r.opts;
      let mode = null, verbose = false;
      for (const [k] of r.order) { if (k === "f") mode = "E"; else if (k === "e") mode = "e"; else if (k === "m") mode = "m"; else if (k === "v") verbose = true; else if (k === "q" || k === "s") verbose = false; }
      if (!r.rest.length) return ctx.usage("missing operand");
      let noNl = !!o.n;
      if (noNl && r.rest.length > 1) { ctx.err("readlink: ignoring --no-newline with multiple arguments\n"); noNl = false; }
      const end = o.z ? "\0" : "\n";
      let status = 0;
      for (const p of r.rest) {
        try {
          const v = mode ? canonicalize(fs, p, mode) : fs.readlink(p);
          ctx.out(v + (noNl ? "" : end));
        } catch (e) {
          if (!(e instanceof FsError)) throw e;
          if (verbose) ctx.err("readlink: " + qf(p) + ": " + e.message + "\n");
          status = 1;
        }
      }
      return status;
    },
  });
  reg("realpath", {
    summary: "print the resolved path",
    usage: "realpath [OPTION]... FILE...",
    description: ["Print the resolved absolute file name; all but the last component must exist."],
    examples: [["realpath ../notes.txt", "the absolute path of a file"], ["realpath --relative-to=/usr /usr/share/dict", "a path relative to another directory"]],
    seeAlso: ["readlink", "pwd"],
    flags: {
      "-E": "all but the last component must exist (default)", "--canonicalize": "all but the last component must exist (default)",
      "-e": "all components of the path must exist", "--canonicalize-existing": "all components of the path must exist",
      "-m": "no path components need exist or be a directory", "--canonicalize-missing": "no path components need exist or be a directory",
      "-L": "resolve '..' components before symlinks", "--logical": "resolve '..' components before symlinks",
      "-P": "resolve symlinks as encountered (default)", "--physical": "resolve symlinks as encountered (default)",
      "-q": "suppress most error messages", "--quiet": "suppress most error messages",
      "--relative-to": "print the resolved path relative to DIR", "--relative-base": "print absolute paths unless paths below DIR",
      "-s": "don't expand symlinks", "--strip": "don't expand symlinks", "--no-symlinks": "don't expand symlinks",
      "-z": "end each output line with NUL, not newline", "--zero": "end each output line with NUL, not newline",
    },
    fn(ctx) {
      const r = ctx.getopt({ short: "eEmLPqsz", long: { canonicalize: "E", "canonicalize-existing": "e", "canonicalize-missing": "m", logical: "L", physical: "P", quiet: "q",
        "relative-to": "rto:", "relative-base": "rbase:", strip: "s", "no-symlinks": "s", zero: "z" } });
      if (r.error) return ctx.usage(r.error);
      const fs = ctx.fs, o = r.opts;
      let mode = "E";
      for (const [k] of r.order) { if (k === "e") mode = "e"; else if (k === "m") mode = "m"; else if (k === "E") mode = "E"; }
      if (!r.rest.length) return ctx.usage("missing operand");
      const resolve = (p) => {
        if (o.s) {
          // no symlinks expanded (gnulib CAN_NOLINKS): like real realpath -s, a missing
          // component is fine unless ".." has to go back through it (or -e is given)
          if (p === "") throw new FsError("ENOENT", p);
          const out = p[0] === "/" ? [] : fs.abs(".").split("/").filter(Boolean);
          const parts = p.split("/");
          let missing = false;
          for (let i = 0; i < parts.length; i++) {
            const c = parts[i];
            if (c === "" || c === ".") continue;
            if (c === "..") { out.pop(); continue; }
            out.push(c);
            if (mode === "m") continue;
            const path = "/" + out.join("/");
            const next = parts.slice(i + 1).find((x) => x !== "" && x !== ".");
            if (missing || !tryStat(fs, path, false)) {
              if (mode === "e" || next === "..") throw new FsError("ENOENT", p);
              missing = true;
              continue;
            }
            if (i < parts.length - 1 && !fs.isDir(path)) throw new FsError("ENOTDIR", p);
          }
          return "/" + out.join("/");
        }
        return canonicalize(fs, p, mode, !!o.L);
      };
      let rto = null, rbase = null;
      try {
        if (o.rto != null) rto = resolve(o.rto);
        if (o.rbase != null) rbase = resolve(o.rbase);
      } catch (e) {
        if (!(e instanceof FsError)) throw e;
        ctx.err("realpath: " + qf(o.rto != null && rto == null ? o.rto : o.rbase) + ": " + e.message + "\n");
        return 1;
      }
      if (rbase != null && rto == null) rto = rbase;
      const under = (p, b) => b === "/" || p === b || p.startsWith(b + "/");
      let status = 0;
      for (const p of r.rest) {
        let v;
        try { v = resolve(p); } catch (e) {
          if (!(e instanceof FsError)) throw e;
          if (!o.q) ctx.err("realpath: " + qf(p) + ": " + e.message + "\n");
          status = 1;
          continue;
        }
        if (rto != null && (rbase == null || (under(v, rbase) && under(rto, rbase)))) v = relativeTo(v, rto);
        ctx.out(v + (o.z ? "\0" : "\n"));
      }
      return status;
    },
  });
  reg("basename", {
    summary: "strip directory and suffix from filenames",
    usage: "basename NAME [SUFFIX]\n  or:  basename OPTION... NAME...",
    description: ["Print NAME with any leading directory components removed. If specified, also remove a trailing SUFFIX. basename works on the text only: the file does not need to exist."],
    examples: [["basename /usr/bin/sort", "prints: sort"], ["basename include/stdio.h .h", "prints: stdio"], ["basename -s .h -a any/str1.h any/str2.h", "prints: str1 and str2"]],
    seeAlso: ["dirname", "readlink"],
    flags: {
      "-a": "support multiple arguments and treat each as a NAME", "--multiple": "support multiple arguments and treat each as a NAME",
      "-s": "remove a trailing SUFFIX; implies -a", "--suffix": "remove a trailing SUFFIX; implies -a",
      "-z": "end each output line with NUL, not newline", "--zero": "end each output line with NUL, not newline",
    },
    fn(ctx) {
      const r = ctx.getopt({ short: "as:z", long: { multiple: "a", suffix: "s", zero: "z" }, permute: false });
      if (r.error) return ctx.usage(r.error);
      const o = r.opts;
      if (!r.rest.length) return ctx.usage("missing operand");
      const multi = o.a || o.s != null;
      let names = r.rest, suffix = o.s != null ? o.s : null;
      if (!multi) {
        if (r.rest.length > 2) return ctx.usage("extra operand " + lq(r.rest[2]));
        names = [r.rest[0]];
        if (r.rest.length === 2) suffix = r.rest[1];
      }
      const end = o.z ? "\0" : "\n";
      for (const n of names) {
        let b = baseName(n);
        if (n === "") b = "";
        if (suffix && b !== suffix && b.endsWith(suffix) && !/^\/+$/.test(n)) b = b.slice(0, -suffix.length);
        ctx.out(b + end);
      }
      return 0;
    },
  });
  reg("dirname", {
    summary: "strip last component from file name",
    usage: "dirname [OPTION] NAME...",
    description: ["Output each NAME with its last non-slash component and trailing slashes removed; if NAME contains no /'s, output '.' (meaning the current directory)."],
    examples: [["dirname /usr/bin/", "prints: /usr"], ["dirname dir1/str dir2/str", "prints: dir1 and dir2"], ["dirname stdio.h", "prints: ."]],
    seeAlso: ["basename", "readlink"],
    flags: { "-z": "end each output line with NUL, not newline", "--zero": "end each output line with NUL, not newline" },
    fn(ctx) {
      const r = ctx.getopt({ short: "z", long: { zero: "z" } });
      if (r.error) return ctx.usage(r.error);
      if (!r.rest.length) return ctx.usage("missing operand");
      for (const n of r.rest) ctx.out((n === "" ? "." : dirName(n)) + (r.opts.z ? "\0" : "\n"));
      return 0;
    },
  });
  reg("pathchk", {
    summary: "check whether file names are valid or portable",
    usage: "pathchk [OPTION]... NAME...",
    description: ["Diagnose invalid or non-portable file names. Without options, check NAME against this system's limits; with -p, against the POSIX portable limits and character set."],
    examples: [["pathchk -p 'my file.txt'", "complains about the space"], ["pathchk -P -- -report.txt", "complains about the leading hyphen"]],
    seeAlso: ["basename", "touch"],
    flags: { "-p": "check for most POSIX systems", "-P": "check for empty names and leading \"-\"", "--portability": "check for all POSIX systems (equivalent to -p -P)" },
    fn(ctx) {
      const r = ctx.getopt({ short: "pP", long: { portability: "both" }, permute: false });
      if (r.error) return ctx.usage(r.error);
      const fs = ctx.fs;
      const basic = !!(r.opts.p || r.opts.both), extra = !!(r.opts.P || r.opts.both);
      if (!r.rest.length) return ctx.usage("missing operand");
      let status = 0;
      const bad = (m) => { ctx.err("pathchk: " + m + "\n"); status = 1; return false; };
      const check = (f) => {
        if (extra && f.split("/").some((c) => c[0] === "-")) return bad("leading '-' in a component of file name " + qa(f));
        if ((basic || extra) && f === "") return bad("empty file name");
        if (basic) {
          const m = /[^A-Za-z0-9._\/-]/.exec(f);
          if (m) return bad("non-portable character " + lq(m[0]) + " in file name " + qa(f));
        } else {
          if (f.split("/").some((c) => G.utf8ToBytes(c).length > 255) || G.utf8ToBytes(f).length >= 4096) return bad(qf(f) + ": File name too long");
          try { fs.lstat(f); } catch (e) {
            if (!(e instanceof FsError)) throw e;
            if (e.code !== "ENOENT" || f === "") return bad(qf(f) + ": " + e.message);
          }
        }
        const maxPath = basic ? 256 : 4096, maxName = basic ? 14 : 255;
        const len = G.utf8ToBytes(f).length;
        if (len >= maxPath) return bad("limit " + (maxPath - 1) + " exceeded by length " + len + " of file name " + qa(f));
        for (const c of f.split("/")) {
          const cl = G.utf8ToBytes(c).length;
          if (cl > maxName) return bad("limit " + maxName + " exceeded by length " + cl + " of file name component " + lq(c));
        }
        return true;
      };
      for (const f of r.rest) check(f);
      return status;
    },
  });
  reg("mktemp", {
    summary: "create a temporary file or directory",
    usage: "mktemp [OPTION]... [TEMPLATE]",
    description: ["Create a temporary file or directory, safely, and print its name. TEMPLATE must contain at least 3 consecutive 'X's in last component. If TEMPLATE is not specified, use tmp.XXXXXXXXXX, and --tmpdir is implied. Files are created u+rw, and directories u+rwx, minus umask restrictions."],
    examples: [["tmp=$(mktemp)", "make a temporary file and keep its name"], ["mktemp -d", "make a temporary directory"], ["mktemp --suffix=.txt notes.XXXX", "a temporary file in the current directory"]],
    seeAlso: ["mkdir", "touch"],
    flags: {
      "-d": "create a directory, not a file", "--directory": "create a directory, not a file",
      "-u": "do not create anything; merely print a name (unsafe)", "--dry-run": "do not create anything; merely print a name (unsafe)",
      "-q": "suppress diagnostics about file/dir-creation failure", "--quiet": "suppress diagnostics about file/dir-creation failure",
      "--suffix": "append SUFF to TEMPLATE; SUFF must not contain a slash",
      "-p": "interpret TEMPLATE relative to DIR; if DIR is not specified, use $TMPDIR if set, else /tmp", "--tmpdir": "interpret TEMPLATE relative to DIR; if DIR is not specified, use $TMPDIR if set, else /tmp",
      "-t": "interpret TEMPLATE as a single file name component, relative to a directory: $TMPDIR, if set; else the directory specified via -p; else /tmp [deprecated]",
    },
    fn(ctx) {
      const r = ctx.getopt({ short: "dup:qt", long: { directory: "d", "dry-run": "u", quiet: "q", suffix: "suffix:", tmpdir: "p::" } });
      if (r.error) return ctx.usage(r.error);
      const fs = ctx.fs, o = r.opts;
      if (r.rest.length > 1) return ctx.usage("too many templates");
      let template = r.rest[0];
      let useDir = o.p != null || o.t || template == null;
      if (template == null) template = "tmp.XXXXXXXXXX";
      let suffix = o.suffix;
      if (suffix == null) {
        const m = /X*([^X]*)$/.exec(template);
        suffix = m ? m[1] : "";
        if (!/X{3,}[^X]*$/.test(template)) suffix = "";
        template = template.slice(0, template.length - suffix.length);
      } else if (!/X$/.test(template)) {
        ctx.err("mktemp: with --suffix, template " + lq(template) + " must end in X\n");
        return 1;
      }
      if (suffix.indexOf("/") >= 0) { ctx.err("mktemp: invalid suffix " + lq(suffix) + ", contains directory separator\n"); return 1; }
      const xs = /X*$/.exec(template)[0].length;
      if (xs < 3) { ctx.err("mktemp: too few X's in template " + lq(template + suffix) + "\n"); return 1; }
      let dir = "";
      if (useDir) {
        if (template.indexOf("/") >= 0 && (o.t || o.p != null)) {
          if (o.t) { ctx.err("mktemp: invalid template, " + lq(template + suffix) + ", contains directory separator\n"); return 1; }
          if (template[0] === "/") { ctx.err("mktemp: invalid template, " + lq(template + suffix) + "; with --tmpdir, it may not be absolute\n"); return 1; }
        }
        dir = (o.p ? o.p : "") || ctx.env.TMPDIR || "/tmp";
        if (o.t && ctx.env.TMPDIR) dir = ctx.env.TMPDIR;
      }
      const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
      fs._mktempSeq = (fs._mktempSeq || 0) + 1;
      const rnd = G.prng(0x7e3a + fs._mktempSeq * 7919);
      const head = template.slice(0, template.length - xs);
      const full = (s) => (dir ? joinPath(dir, s) : s);
      for (let attempt = 0; attempt < 100; attempt++) {
        let x = "";
        for (let i = 0; i < xs; i++) x += chars[(rnd() * chars.length) | 0];
        const p = full(head + x + suffix);
        if (G.utf8ToBytes(baseName(p)).length > 255) {
          if (!o.q) ctx.err("mktemp: failed to create " + (o.d ? "directory" : "file") + " via template " + lq(full(template + suffix)) + ": File name too long\n");
          return 1;
        }
        if (fs.lexists(p)) continue;
        if (!o.u) {
          try {
            if (o.d) fs.mkdir(p, { mode: 0o700 });
            else fs.write(p, "", { mode: 0o600 & ~0 });
            if (!o.d) fs.chmod(p, 0o600);
          } catch (e) {
            if (!(e instanceof FsError)) throw e;
            if (!o.q) ctx.err("mktemp: failed to create " + (o.d ? "directory" : "file") + " via template " + lq(full(template + suffix)) + ": " + e.message + "\n");
            return 1;
          }
        }
        ctx.out(p + "\n");
        return 0;
      }
      return 1;
    },
  });
  reg("pwd", {
    summary: "print name of current/working directory",
    usage: "pwd [OPTION]...",
    description: ["Print the full filename of the current working directory. This is the coreutils program /usr/bin/pwd; typing pwd alone runs the bash builtin of the same name, which defaults to -L."],
    examples: [["/bin/pwd", "the coreutils program: every symbolic link resolved"], ["/bin/pwd -L", "use $PWD when it names the same directory"]],
    seeAlso: ["cd", "realpath"],
    flags: { "-L": "use PWD from environment, even if it contains symlinks", "--logical": "use PWD from environment, even if it contains symlinks", "-P": "resolve all symlinks (default)", "--physical": "resolve all symlinks (default)" },
    fn(ctx) {
      const r = ctx.getopt({ short: "LP", long: { logical: "L", physical: "P" } });
      if (r.error) return ctx.usage(r.error);
      if (r.rest.length) ctx.err("pwd: ignoring non-option arguments\n");
      const fs = ctx.fs;
      let logical = false;
      for (const [k] of r.order) logical = k === "L";
      if (logical) {
        const p = ctx.env.PWD;
        if (p && p[0] === "/" && !/(^|\/)\.\.?(\/|$)/.test(p) && tryStat(fs, p, true) === tryStat(fs, ".", true)) { ctx.out(p + "\n"); return 0; }
      }
      try { ctx.out(fs.realpath(".") + "\n"); } catch (e) { return ctx.fail(e, "."); }
      return 0;
    },
  });

  /* ---------------------------------------------------------------- */
  /* chmod, chown, chgrp                                                */
  /* ---------------------------------------------------------------- */
  function walkTree(fs, p, fn) {
    // depth-first, pre-order; does not follow symlinks below the top
    let names;
    try { names = fs.readdir(p); } catch (e) { if (!(e instanceof FsError)) throw e; return e; }
    for (const name of names) {
      const cp = joinPath(p, name);
      let n = null;
      try { n = fs.lstat(cp); } catch (e) {
        if (!(e instanceof FsError)) throw e;
        fn(cp, null, e, "stat");
        continue;
      }
      fn(cp, n);
      if (n && n.type === "dir") {
        const err = walkTree(fs, cp, fn);
        if (err) fn(cp, n, err);
      }
    }
    return null;
  }
  reg("chmod", {
    summary: "change file mode bits",
    usage: "chmod [OPTION]... MODE[,MODE]... FILE...\n  or:  chmod [OPTION]... OCTAL-MODE FILE...\n  or:  chmod [OPTION]... --reference=RFILE FILE...",
    description: ["Change the mode of each FILE to MODE. With --reference, change the mode of each FILE to that of RFILE.",
      "Each MODE is of the form '[ugoa]*([-+=]([rwxXst]*|[ugo]))+|[-+=][0-7]+'. u is the owner, g the group, o everyone else, a all three. r read, w write, x execute (or search for directories), X execute only if it is a directory or already has execute permission for some user, s set user or group ID on execution, t restricted deletion flag or sticky bit.",
      "An octal mode is a number of up to four digits: 4 read, 2 write, 1 execute, added up for the owner, the group and others, for example 644 (rw-r--r--) or 755 (rwxr-xr-x)."],
    examples: [["chmod +x backup.sh", "make a script executable"], ["chmod 644 notes.txt", "rw-r--r--"], ["chmod -R go-w project", "take write permission away from group and others, recursively"], ["chmod u=rw,go= secret.txt", "only you may read and write"]],
    seeAlso: ["chown", "chgrp", "umask", "ls", "stat"],
    flags: {
      "-c": "like verbose but report only when a change is made", "--changes": "like verbose but report only when a change is made",
      "-f": "suppress most error messages", "--silent": "suppress most error messages", "--quiet": "suppress most error messages",
      "-v": "output a diagnostic for every file processed", "--verbose": "output a diagnostic for every file processed",
      "--no-preserve-root": "do not treat '/' specially (the default)", "--preserve-root": "fail to operate recursively on '/'",
      "--reference": "use RFILE's mode instead of specifying MODE values",
      "-R": "change files and directories recursively", "--recursive": "change files and directories recursively",
    },
    fn(ctx) {
      const fs = ctx.fs;
      // mode-like arguments such as -w, -rwx or -x,o+r are modes, not options
      const args = [];
      let modeArg = null;
      let endOpts = false;
      for (const a of ctx.args) {
        if (!endOpts && a === "--") { endOpts = true; args.push(a); continue; }
        if (!endOpts && modeArg == null && /^-[rwxXstugoa0-7=+,-]*[rwxXst0-7][rwxXstugoa0-7=+,-]*$/.test(a) && !/^-[0-7]*$/.test(a.slice(1)) || (!endOpts && modeArg == null && /^-[rwxXst]+$/.test(a))) {
          modeArg = a;
          continue;
        }
        args.push(a);
      }
      const r = G.getopt(args, { short: "cfvR", long: { changes: "c", silent: "f", quiet: "f", verbose: "v", "no-preserve-root": "npr", "preserve-root": "pr", reference: "reference:", recursive: "R" } });
      if (r.error) return ctx.usage(r.error);
      const o = r.opts;
      let rest = r.rest;
      let changes = null, refMode = null;
      if (o.reference != null) {
        try { refMode = fs.stat(o.reference).mode; } catch (e) {
          if (!(e instanceof FsError)) throw e;
          ctx.err("chmod: failed to get attributes of " + qa(o.reference) + ": " + e.message + "\n");
          return 1;
        }
      } else {
        if (modeArg == null) {
          if (!rest.length) return ctx.usage("missing operand");
          modeArg = rest[0];
          rest = rest.slice(1);
        }
        if (!rest.length) return ctx.usage("missing operand after " + lq(modeArg));
        changes = compileMode(modeArg);
        if (!changes) return ctx.usage("invalid mode: " + lq(modeArg));
      }
      if (!rest.length) return ctx.usage("missing operand");
      let status = 0;
      const verbose = o.v ? "all" : o.c ? "changes" : null;
      const one = (p, n, cmdline) => {
        if (!n) return;
        if (n.type === "symlink") {
          if (!cmdline) { if (verbose === "all") ctx.out("neither symbolic link " + qa(p) + " nor referent has been changed\n"); return; }
          n = tryStat(fs, p, true);
          if (!n) { if (!o.f) ctx.err("chmod: cannot operate on dangling symlink " + qa(p) + "\n"); status = 1; return; }
        }
        const old = n.mode & 0o7777;
        const isDir = n.type === "dir";
        const nm = refMode != null ? refMode & 0o7777 : adjustMode(old, isDir, fs.umask, changes);
        try { if (nm !== old || true) fs.chmod(p, nm); } catch (e) {
          if (!(e instanceof FsError)) throw e;
          if (!o.f) ctx.err("chmod: changing permissions of " + qa(p) + ": " + e.message + "\n");
          if (verbose === "all") ctx.out("failed to change mode of " + qa(p) + " from " + oct4(old) + " (" + permStr(old) + ") to " + oct4(nm) + " (" + permStr(nm) + ")\n");
          status = 1;
          return;
        }
        if (verbose === "all" || (verbose === "changes" && nm !== old)) {
          ctx.out(nm !== old ? "mode of " + qa(p) + " changed from " + oct4(old) + " (" + permStr(old) + ") to " + oct4(nm) + " (" + permStr(nm) + ")\n"
            : "mode of " + qa(p) + " retained as " + oct4(old) + " (" + permStr(old) + ")\n");
        }
        if (changes && !o.f) {
          const naive = adjustMode(old, isDir, 0, changes);
          if (nm & ~naive & 0o7777) {
            ctx.err("chmod: " + qf(p) + ": new permissions are " + permStr(nm) + ", not " + permStr(naive) + "\n");
            status = 1;
          }
        }
      };
      for (const p of rest) {
        const n = tryStat(fs, p, false);
        if (!n) {
          if (!o.f) {
            let msg = "No such file or directory";
            try { fs.lstat(p); } catch (e) { if (e instanceof FsError) msg = e.message; else throw e; }
            ctx.err("chmod: cannot access " + qa(p) + ": " + msg + "\n");
          }
          if (verbose === "all") ctx.out(qa(p) + " could not be accessed\n");
          status = 1;
          continue;
        }
        if (o.R && o.pr && tryStat(fs, p, true) === fs.root) {
          ctx.err("chmod: it is dangerous to operate recursively on " + qa(p) + "\nchmod: use --no-preserve-root to override this failsafe\n");
          status = 1;
          continue;
        }
        one(p, n, true);
        const tn = tryStat(fs, p, true);
        if (o.R && tn && tn.type === "dir" && n.type === "dir") {
          const err = walkTree(fs, p, (cp, cn, e, what) => {
            if (e) { if (!o.f) ctx.err("chmod: " + (what === "stat" ? "cannot access " : "cannot read directory ") + qa(cp) + ": " + e.message + "\n"); status = 1; return; }
            one(cp, cn, false);
          });
          if (err) { if (!o.f) ctx.err("chmod: cannot read directory " + qa(p) + ": " + err.message + "\n"); status = 1; }
        }
      }
      return status;
    },
  });

  function userGroupStr(u, g) {
    if (u != null && g != null) return u + ":" + g;
    if (u != null) return u;
    if (g != null) return g;
    return null;
  }
  function chownCore(ctx, isChgrp) {
    const fs = ctx.fs;
    const r = ctx.getopt({ short: "cfhvRHLP", long: { changes: "c", silent: "f", quiet: "f", "no-dereference": "h", dereference: "deref", verbose: "v",
      recursive: "R", reference: "reference:", from: "from:", "no-preserve-root": "npr", "preserve-root": "pr" } });
    if (r.error) return ctx.usage(r.error);
    const o = r.opts;
    let rest = r.rest;
    let uid = -1, gid = -1, uName = null, gName = null;
    if (o.reference != null) {
      let rn;
      try { rn = fs.stat(o.reference); } catch (e) {
        if (!(e instanceof FsError)) throw e;
        ctx.err(ctx.name + ": failed to get attributes of " + qa(o.reference) + ": " + e.message + "\n");
        return 1;
      }
      if (!isChgrp) { uid = rn.uid; uName = fs.userName(rn.uid); }
      gid = rn.gid; gName = fs.groupName(rn.gid);
      if (!rest.length) return ctx.usage("missing operand");
    } else {
      if (!rest.length) return ctx.usage("missing operand");
      const spec = rest[0];
      if (rest.length < 2) return ctx.usage("missing operand after " + lq(spec));
      rest = rest.slice(1);
      if (isChgrp) {
        const g = fs.gidOf(spec);
        if (g == null || spec === "") { ctx.err("chgrp: invalid group: " + lq(spec) + "\n"); return 1; }
        gid = g; gName = spec;
      } else {
        let u = spec, g = null, sep = spec.indexOf(":");
        if (sep < 0 && spec.indexOf(".") > 0 || (sep < 0 && spec[0] === ".")) {
          const k = spec.indexOf(".");
          const uu = spec.slice(0, k), gg = spec.slice(k + 1);
          if (fs.uidOf(spec) == null && (uu === "" || fs.uidOf(uu) != null) && fs.gidOf(gg) != null) {
            ctx.err("chown: warning: '.' should be ':': " + lq(spec) + "\n");
            sep = k;
          }
        }
        if (sep >= 0) { u = spec.slice(0, sep); g = spec.slice(sep + 1); }
        if (u !== "") {
          const id = fs.uidOf(u);
          if (id == null) { ctx.err("chown: invalid user: " + lq(spec) + "\n"); return 1; }
          uid = id; uName = u;
        } else uName = "";
        if (g != null && g !== "") {
          const id = fs.gidOf(g);
          if (id == null) { ctx.err("chown: invalid group: " + lq(spec) + "\n"); return 1; }
          gid = id; gName = g;
        } else if (g === "" && u !== "") {
          const pw = fs.users().find((x) => x.uid === uid);
          gid = pw ? pw.gid : -1;
          gName = pw ? fs.groupName(pw.gid) : null;
        }
        if (u === "" && g == null) uName = null;
        if (u === "" && g === "") { uName = null; gName = null; }
      }
    }
    const verbose = o.v ? "all" : o.c ? "changes" : null;
    let status = 0;
    const nofollowAll = !!o.h;
    const one = (p, n, cmdline) => {
      const follow = !nofollowAll && (cmdline || o.L);
      let tn = n;
      if (n.type === "symlink" && follow) tn = tryStat(fs, p, true);
      if (!tn) { if (!o.f) ctx.err(ctx.name + ": cannot dereference " + qa(p) + ": No such file or directory\n"); status = 1; return; }
      if (n.type === "symlink" && !follow && !o.h && !cmdline) return;
      const oldU = fs.userName(tn.uid), oldG = fs.groupName(tn.gid);
      const changedNeeded = (uid !== -1 && uid !== tn.uid) || (gid !== -1 && gid !== tn.gid);
      const oldSpec = userGroupStr(uName != null ? oldU : null, gName != null ? oldG : null);
      const newSpec = userGroupStr(uName, gName);
      try {
        if (ctx.user.uid !== 0 && tn.uid !== ctx.user.uid) throw new FsError("EPERM", p);
        fs.chown(p, uid, gid, !follow);
      } catch (e) {
        if (!(e instanceof FsError)) throw e;
        if (!o.f) ctx.err(ctx.name + ": " + (uName != null ? "changing ownership of " : "changing group of ") + qa(p) + ": " + e.message + "\n");
        if (verbose === "all") ctx.out((uName != null ? "failed to change ownership of " : "failed to change group of ") + qa(p) + " from " + oldSpec + " to " + newSpec + "\n");
        status = 1;
        return;
      }
      if (verbose === "all" || (verbose === "changes" && changedNeeded)) {
        if (newSpec == null) ctx.out(changedNeeded ? "" : "ownership of " + qa(p) + " retained\n");
        else if (changedNeeded) ctx.out((uName != null ? "changed ownership of " : "changed group of ") + qa(p) + " from " + oldSpec + " to " + newSpec + "\n");
        else ctx.out((uName != null ? "ownership of " : "group of ") + qa(p) + " retained as " + newSpec + "\n");
      }
    };
    for (const p of rest) {
      const n = tryStat(fs, p, false);
      if (!n || (!o.h && n.type === "symlink" && !tryStat(fs, p, true))) {
        if (!o.f) {
          let msg = "No such file or directory";
          try { o.h ? fs.lstat(p) : fs.stat(p); } catch (e) { if (e instanceof FsError) msg = e.message; else throw e; }
          ctx.err(ctx.name + ": cannot access " + qa(p) + ": " + msg + "\n");
        }
        status = 1;
        continue;
      }
      if (o.R && o.pr && tryStat(fs, p, true) === fs.root) {
        ctx.err(ctx.name + ": it is dangerous to operate recursively on " + qa(p) + "\n" + ctx.name + ": use --no-preserve-root to override this failsafe\n");
        status = 1;
        continue;
      }
      one(p, n, true);
      if (o.R && n.type === "dir") {
        const err = walkTree(fs, p, (cp, cn, e, what) => {
          if (e) { if (!o.f) ctx.err(ctx.name + ": " + (what === "stat" ? "cannot access " : "cannot read directory ") + qa(cp) + ": " + e.message + "\n"); status = 1; return; }
          if (cn) one(cp, cn, false);
        });
        if (err) { if (!o.f) ctx.err(ctx.name + ": cannot read directory " + qa(p) + ": " + err.message + "\n"); status = 1; }
      }
    }
    return status;
  }
  const CHOWN_FLAGS = {
    "-c": "like verbose but report only when a change is made", "--changes": "like verbose but report only when a change is made",
    "-f": "suppress most error messages", "--silent": "suppress most error messages", "--quiet": "suppress most error messages",
    "-v": "output a diagnostic for every file processed", "--verbose": "output a diagnostic for every file processed",
    "--dereference": "affect the referent of each symbolic link (this is the default), rather than the symbolic link itself",
    "-h": "affect symbolic links instead of any referenced file", "--no-dereference": "affect symbolic links instead of any referenced file",
    "--no-preserve-root": "do not treat '/' specially (the default)", "--preserve-root": "fail to operate recursively on '/'",
    "--reference": "use RFILE's ownership rather than specifying values",
    "-R": "operate on files and directories recursively", "--recursive": "operate on files and directories recursively",
    "-H": "if a command line argument is a symbolic link to a directory, traverse it",
    "-L": "traverse every symbolic link to a directory encountered",
    "-P": "do not traverse any symbolic links (default)",
  };
  reg("chown", {
    summary: "change file owner and group",
    usage: "chown [OPTION]... [OWNER][:[GROUP]] FILE...\n  or:  chown [OPTION]... --reference=RFILE FILE...",
    description: ["Change the owner and/or group of each FILE to OWNER and/or GROUP. With --reference, change the owner and group of each FILE to those of RFILE.",
      "Owner is unchanged if missing. Group is unchanged if missing, but changed to login group if implied by a ':' following a symbolic OWNER. OWNER and GROUP may be numeric as well as symbolic.",
      "Only the superuser (root) may give a file to another user. As a normal user you can change the group of your own files to a group you belong to."],
    examples: [["sudo chown ana report.txt", "give a file to the user ana"], ["sudo chown -R www:www /srv/site", "owner and group, recursively"], ["chown :wheel notes.txt", "change only the group (you must belong to it)"]],
    seeAlso: ["chgrp", "chmod", "id"],
    flags: CHOWN_FLAGS,
    fn: (ctx) => chownCore(ctx, false),
  });
  reg("chgrp", {
    summary: "change group ownership",
    usage: "chgrp [OPTION]... GROUP FILE...\n  or:  chgrp [OPTION]... --reference=RFILE FILE...",
    description: ["Change the group of each FILE to GROUP. With --reference, change the group of each FILE to that of RFILE. A normal user may only choose a group they belong to (see the groups command)."],
    examples: [["chgrp wheel notes.txt", "give the group wheel access as the group"], ["chgrp -R learner project", "recursively"]],
    seeAlso: ["chown", "chmod", "groups"],
    flags: CHOWN_FLAGS,
    fn: (ctx) => chownCore(ctx, true),
  });

  /* ---------------------------------------------------------------- */
  /* touch                                                              */
  /* ---------------------------------------------------------------- */
  reg("touch", {
    summary: "change file timestamps",
    usage: "touch [OPTION]... FILE...",
    description: ["Update the access and modification times of each FILE to the current time. A FILE argument that does not exist is created empty, unless -c or -h is supplied."],
    examples: [["touch notes.txt", "set the times to now (create the file if missing)"], ["touch -d '2026-01-01 12:00' old.txt", "set a given date"], ["touch -r a.txt b.txt", "copy the times of a.txt to b.txt"]],
    seeAlso: ["stat", "date", "ls"],
    flags: {
      "-a": "change only the access time",
      "-c": "do not create any files", "--no-create": "do not create any files",
      "-d": "parse STRING and use it instead of current time", "--date": "parse STRING and use it instead of current time",
      "-f": "(ignored)",
      "-h": "affect each symbolic link instead of any referenced file", "--no-dereference": "affect each symbolic link instead of any referenced file",
      "-m": "change only the modification time",
      "-r": "use this file's times instead of current time", "--reference": "use this file's times instead of current time",
      "-t": "use specified time instead of current time, with a date-time format that differs from -d's: [[CC]YY]MMDDhhmm[.ss]",
      "--time": "specify which time to change: access time (-a): 'access', 'atime', 'use'; modification time (-m): 'modify', 'mtime'",
    },
    fn(ctx) {
      const r = ctx.getopt({ short: "acd:fhmr:t:", long: { "no-create": "c", date: "d", "no-dereference": "h", reference: "r", time: "time:" } });
      if (r.error) return ctx.usage(r.error);
      const fs = ctx.fs, o = r.opts;
      let doA = !!o.a, doM = !!o.m;
      if (o.time != null) {
        if (/^(access|atime|use)$/.test(o.time)) doA = true;
        else if (/^(modify|mtime)$/.test(o.time)) doM = true;
        else return badArg(ctx, "--time", o.time, [["atime", "access", "use"], ["mtime", "modify"]], 1);
      }
      if (!doA && !doM) doA = doM = true;
      const now = ctx.now();
      let at = now, mt = now;
      if (o.r != null) {
        try { const n = o.h ? fs.lstat(o.r) : fs.stat(o.r); at = n.atime; mt = n.mtime; } catch (e) {
          if (!(e instanceof FsError)) throw e;
          ctx.err("touch: failed to get attributes of " + qa(o.r) + ": " + e.message + "\n");
          return 1;
        }
      }
      if (o.d != null) {
        const base = o.r != null ? mt : now;
        const t = parseDate(o.d, base);
        if (t == null || isNaN(t)) { ctx.err("touch: invalid date format " + lq(o.d) + "\n"); return 1; }
        at = mt = t;
      }
      if (o.t != null) {
        const t = parseStamp(o.t, now);
        if (t == null) { ctx.err("touch: invalid date format " + lq(o.t) + "\n"); return 1; }
        at = mt = t;
      }
      if (!r.rest.length) return ctx.usage("missing file operand");
      let status = 0;
      for (const p of r.rest) {
        try {
          const ex = o.h ? tryStat(fs, p, false) : tryStat(fs, p, true);
          if (!ex) {
            if (o.c || o.h) { if (o.h && !o.c) { ctx.err("touch: setting times of " + qa(p) + ": No such file or directory\n"); status = 1; } continue; }
            if (p === "-") continue;
            try { fs.write(p, "", { append: true }); } catch (e) {
              if (!(e instanceof FsError)) throw e;
              ctx.err("touch: cannot touch " + qa(p) + ": " + e.message + "\n");
              status = 1;
              continue;
            }
          }
          if (ex && ex.type !== "dir" && ex.type !== "symlink" && !o.h && !fs.access(p, "w") && ex.uid !== ctx.user.uid && ctx.user.uid !== 0) {
            ctx.err("touch: cannot touch " + qa(p) + ": Permission denied\n");
            status = 1;
            continue;
          }
          fs.utimes(p, doA ? at : null, doM ? mt : null, !!o.h);
        } catch (e) {
          if (!(e instanceof FsError)) throw e;
          ctx.err("touch: setting times of " + qa(p) + ": " + e.message + "\n");
          status = 1;
        }
      }
      return status;
    },
  });

  /* ---------------------------------------------------------------- */
  /* df                                                                 */
  /* ---------------------------------------------------------------- */
  reg("df", {
    summary: "report file system space usage",
    usage: "df [OPTION]... [FILE]...",
    description: ["Show information about the file system on which each FILE resides, or all file systems by default. Sizes are in 1K blocks unless -h, -H, -B or -k say otherwise. In this sandbox the numbers describe a small imaginary disk."],
    examples: [["df -h", "human-readable sizes (K, M, G)"], ["df -hT /home", "the file system holding /home, with its type"], ["df -i", "inodes instead of blocks"]],
    seeAlso: ["du", "stat", "lsblk"],
    flags: {
      "-a": "include pseudo, duplicate, inaccessible file systems", "--all": "include pseudo, duplicate, inaccessible file systems",
      "-B": "scale sizes by SIZE before printing them; e.g., '-BM' prints sizes in units of 1,048,576 bytes", "--block-size": "scale sizes by SIZE before printing them",
      "-h": "print sizes in powers of 1024 (e.g., 1023M)", "--human-readable": "print sizes in powers of 1024 (e.g., 1023M)",
      "-H": "print sizes in powers of 1000 (e.g., 1.1G)", "--si": "print sizes in powers of 1000 (e.g., 1.1G)",
      "-i": "list inode information instead of block usage", "--inodes": "list inode information instead of block usage",
      "-k": "like --block-size=1K",
      "-l": "limit listing to local file systems", "--local": "limit listing to local file systems",
      "--output": "use the output format defined by FIELD_LIST, or print all fields if FIELD_LIST is omitted",
      "-P": "use the POSIX output format", "--portability": "use the POSIX output format",
      "--total": "elide all entries insignificant to available space, and produce a grand total",
      "-t": "limit listing to file systems of type TYPE", "--type": "limit listing to file systems of type TYPE",
      "-T": "print file system type", "--print-type": "print file system type",
      "-x": "limit listing to file systems not of type TYPE", "--exclude-type": "limit listing to file systems not of type TYPE",
    },
    fn(ctx) {
      const r = ctx.getopt({ short: "aB:hHiklmPt:Tx:v", long: { all: "a", "block-size": "B", "human-readable": "h", si: "H", inodes: "i", local: "l", output: "output::",
        portability: "P", total: "total", type: "t", "print-type": "T", "exclude-type": "x", sync: "sync", "no-sync": "nosync" } });
      if (r.error) return ctx.usage(r.error);
      const fs = ctx.fs, o = r.opts;
      let hum = null, bs = { size: 1024, suffix: "" };
      for (const [k, v] of r.order) {
        if (k === "h") hum = { si: false }; else if (k === "H") hum = { si: true }; else if (k === "k") { hum = null; bs = { size: 1024, suffix: "" }; }
        else if (k === "B") { const b = parseBlockSize(v); if (!b) { ctx.err("df: invalid " + optSpelling(ctx.args, "B", "block-size") + " argument '" + v + "'\n"); return 1; } hum = null; bs = b; }
      }
      // --output[=FIELD_LIST]
      const ALL_FIELDS = ["source", "fstype", "itotal", "iused", "iavail", "ipcent", "size", "used", "avail", "pcent", "file", "target"];
      let fields = null;
      if (o.output != null) {
        for (const [k, c] of [["i", "-i"], ["P", "-P"], ["T", "-T"]]) {
          if (o[k]) { ctx.err("df: options " + c + " and --output are mutually exclusive\n"); return ctx.usage(""); }
        }
        fields = [];
        for (const v of r.order.filter((x) => x[0] === "output").map((x) => x[1])) {
          for (const f of v === "" || v === true ? ALL_FIELDS : v.split(",")) {
            if (ALL_FIELDS.indexOf(f) < 0) { ctx.err("df: option --output: field " + lq(f) + " unknown\n"); return ctx.usage(""); }
            if (fields.indexOf(f) >= 0) { ctx.err("df: option --output: field " + lq(f) + " used more than once\n"); return ctx.usage(""); }
            fields.push(f);
          }
        }
      }
      const types = r.lists.t || [], xtypes = r.lists.x || [];
      const mounts = fs.df();
      let rows = [];
      const rowFiles = [];
      let status = 0;
      if (r.rest.length) {
        for (const p of r.rest) {
          if (!tryStat(fs, p, true)) {
            let msg = "No such file or directory";
            try { fs.stat(p); } catch (e) { if (e instanceof FsError) msg = e.message; else throw e; }
            ctx.err("df: " + qf(p) + ": " + msg + "\n");
            status = 1;
            continue;
          }
          const m = fs.mountOf(p);
          if (m && (!types.length || types.indexOf(m.fstype) >= 0) && xtypes.indexOf(m.fstype) < 0) { rows.push(m); rowFiles.push(p); }
        }
      } else rows = mounts.filter((m) => (!types.length || types.indexOf(m.fstype) >= 0) && xtypes.indexOf(m.fstype) < 0);
      if (!rows.length) {
        if (!r.rest.length || status === 0) { ctx.err("df: no file systems processed\n"); return 1; }
        return status;
      }
      // inodes: a plausible table
      const inode = (m) => {
        let used = 0;
        try { fs.walk(m.mount, () => { used++; }); } catch (e) { if (!(e instanceof FsError)) throw e; }
        const total = Math.floor(m.size / 16384);
        if (m.mount === "/") used += 211000;
        return { total, used, free: total - used };
      };
      const fmtN = (bytes) => (hum ? human(bytes, hum) : String(Math.ceil(bytes / bs.size)) + bs.suffix);
      const pct = (u, a) => (u + a === 0 ? "-" : Math.ceil((u * 100) / (u + a) - 1e-9) + "%");
      const sizeHead = o.i ? "Inodes" : hum ? "Size" : o.P ? (bs.size === 1024 && !bs.suffix ? "1024-blocks" : bs.suffix ? "1" + bs.suffix + "-blocks" : bs.size + "-blocks") : (bs.suffix ? "1" + bs.suffix + "-blocks" : bs.size % 1024 === 0 && bs.size / 1024 >= 1 && !(bs.size % 1048576 === 0) ? (bs.size / 1024) + "K-blocks" : bs.size % 1048576 === 0 ? (bs.size / 1048576) + "M-blocks" : bs.size + "B-blocks");
      if (fields) {
        const HEAD = { source: "Filesystem", fstype: "Type", itotal: "Inodes", iused: "IUsed", iavail: "IFree", ipcent: "IUse%",
          size: hum ? "Size" : sizeHead, used: "Used", avail: "Avail", pcent: "Use%", file: "File", target: "Mounted on" };
        const MINW = { source: 14, fstype: 4, itotal: 5, iused: 5, iavail: 5, ipcent: 4, size: 5, used: 5, avail: 5, pcent: 4, file: 4, target: 0 };
        const inum = (n) => (hum ? human(n, hum) : String(n));
        const tot = { size: 0, used: 0, avail: 0, it: 0, iu: 0, ia: 0 };
        const table = [fields.map((f) => HEAD[f])];
        const cell = (f, m, iv, file) => ({
          source: m.source, fstype: m.fstype, itotal: inum(iv.total), iused: inum(iv.used), iavail: inum(iv.free), ipcent: pct(iv.used, iv.free),
          size: fmtN(m.size), used: fmtN(m.used), avail: fmtN(m.avail), pcent: pct(m.used, m.avail), file: file, target: m.mount,
        })[f];
        rows.forEach((m, k) => {
          const iv = inode(m);
          tot.size += m.size; tot.used += m.used; tot.avail += m.avail; tot.it += iv.total; tot.iu += iv.used; tot.ia += iv.free;
          table.push(fields.map((f) => cell(f, m, iv, r.rest.length ? rowFiles[k] : "-")));
        });
        if (o.total) {
          const tm = { source: "total", fstype: "-", size: tot.size, used: tot.used, avail: tot.avail, mount: "-" };
          table.push(fields.map((f) => cell(f, tm, { total: tot.it, used: tot.iu, free: tot.ia }, "-")));
        }
        const w = fields.map((f, i) => Math.max(MINW[f], ...table.map((row) => row[i].length)));
        const leftF = (f) => f === "source" || f === "fstype" || f === "file" || f === "target";
        let txt = "";
        for (const row of table) txt += row.map((c, i) => (i === row.length - 1 ? (leftF(fields[i]) ? c : pad(c, w[i])) : leftF(fields[i]) ? padR(c, w[i]) : pad(c, w[i]))).join(" ") + "\n";
        ctx.out(txt);
        return status;
      }
      const head = ["Filesystem"].concat(o.T ? ["Type"] : [], [sizeHead, o.i ? "IUsed" : "Used", o.i ? "IFree" : hum ? "Avail" : "Available", o.i ? "IUse%" : o.P ? "Capacity" : "Use%", "Mounted on"]);
      const data = [];
      let tot = { size: 0, used: 0, avail: 0 };
      for (const m of rows) {
        let cells;
        if (o.i) {
          const iv = inode(m);
          tot.size += iv.total; tot.used += iv.used; tot.avail += iv.free;
          const f = (n) => (hum ? human(n, Object.assign({}, hum, {})) : String(n));
          cells = [f(iv.total), f(iv.used), f(iv.free), pct(iv.used, iv.free)];
        } else {
          tot.size += m.size; tot.used += m.used; tot.avail += m.avail;
          cells = [fmtN(m.size), fmtN(m.used), fmtN(m.avail), pct(m.used, m.avail)];
        }
        data.push([m.source].concat(o.T ? [m.fstype] : [], cells, [m.mount]));
      }
      if (o.total) {
        const cells = o.i ? [String(tot.size), String(tot.used), String(tot.avail), pct(tot.used, tot.avail)] : [fmtN(tot.size), fmtN(tot.used), fmtN(tot.avail), pct(tot.used, tot.avail)];
        data.push(["total"].concat(o.T ? ["-"] : [], cells, ["-"]));
      }
      const minW = [14].concat(o.T ? [4] : [], [5, 5, 5, 4, 0]);
      const all = [head].concat(data);
      const widths = minW.map((w, i) => Math.max(w, ...all.map((row) => row[i].length)));
      const left = (i) => i === 0 || (o.T && i === 1) || i === head.length - 1;
      let out = "";
      for (const row of all) {
        out += row.map((c, i) => (i === row.length - 1 ? c : left(i) ? padR(c, widths[i]) : pad(c, widths[i]))).join(" ") + "\n";
      }
      ctx.out(out);
      return status;
    },
  });

  /* ---------------------------------------------------------------- */
  /* du                                                                 */
  /* ---------------------------------------------------------------- */
  reg("du", {
    summary: "estimate file space usage",
    usage: "du [OPTION]... [FILE]...\n  or:  du [OPTION]... --files0-from=F",
    description: ["Summarize device usage of the set of FILEs, recursively for directories. Sizes are in 1K blocks by default: the space the files take on disk, which is usually a little more than their length in bytes (see --apparent-size)."],
    examples: [["du -sh *", "the size of each item here"], ["du -h --max-depth=1 /home/learner", "one line per subdirectory"], ["du -ch *.log", "sizes and a grand total"]],
    seeAlso: ["df", "ls", "stat"],
    flags: {
      "-0": "end each output line with NUL, not newline", "--null": "end each output line with NUL, not newline",
      "-a": "write counts for all files, not just directories", "--all": "write counts for all files, not just directories",
      "--apparent-size": "print apparent sizes rather than device usage",
      "-B": "scale sizes by SIZE before printing them; e.g., '-BM' prints sizes in units of 1,048,576 bytes", "--block-size": "scale sizes by SIZE before printing them",
      "-b": "equivalent to '--apparent-size --block-size=1'", "--bytes": "equivalent to '--apparent-size --block-size=1'",
      "-c": "produce a grand total", "--total": "produce a grand total",
      "-D": "dereference only symlinks that are listed on the command line", "-H": "equivalent to --dereference-args (-D)", "--dereference-args": "dereference only symlinks that are listed on the command line",
      "-d": "print the total for a directory (or file, with --all) only if it is N or fewer levels below the command line argument", "--max-depth": "print the total for a directory only if it is N or fewer levels below the command line argument",
      "--exclude": "exclude files that match PATTERN",
      "-h": "print sizes in human readable format (e.g., 1K 234M 2G)", "--human-readable": "print sizes in human readable format (e.g., 1K 234M 2G)",
      "--inodes": "list inode usage information instead of block usage",
      "-k": "like --block-size=1K",
      "-L": "dereference all symbolic links", "--dereference": "dereference all symbolic links",
      "-l": "count sizes many times if hard linked", "--count-links": "count sizes many times if hard linked",
      "-m": "like --block-size=1M",
      "-P": "don't follow any symbolic links (this is the default)", "--no-dereference": "don't follow any symbolic links (this is the default)",
      "-S": "for directories do not include size of subdirectories", "--separate-dirs": "for directories do not include size of subdirectories",
      "--si": "like -h, but use powers of 1000 not 1024",
      "-s": "display only a total for each argument", "--summarize": "display only a total for each argument",
      "-x": "skip directories on different file systems", "--one-file-system": "skip directories on different file systems",
    },
    fn(ctx) {
      const r = ctx.getopt({ short: "0abB:cd:DhHklLmPsSxX:t:", long: { null: "0", all: "a", "apparent-size": "app", "block-size": "B", bytes: "b", total: "c",
        "dereference-args": "D", "max-depth": "d", exclude: "exclude:", "human-readable": "h", inodes: "inodes", dereference: "L", "count-links": "l",
        "no-dereference": "P", "separate-dirs": "S", si: "si", summarize: "s", "one-file-system": "x", "exclude-from": "X", threshold: "t", time: "time::" } });
      if (r.error) return ctx.usage(r.error);
      const fs = ctx.fs, o = r.opts;
      let apparent = !!o.app, hum = null, bs = { size: 1024, suffix: "" };
      for (const [k, v] of r.order) {
        if (k === "b") { apparent = true; hum = null; bs = { size: 1, suffix: "" }; }
        else if (k === "h") hum = { si: false }; else if (k === "si") hum = { si: true };
        else if (k === "k") { hum = null; bs = { size: 1024, suffix: "" }; } else if (k === "m") { hum = null; bs = { size: 1048576, suffix: "" }; }
        else if (k === "B") { const b = parseBlockSize(v); if (!b) { ctx.err("du: invalid " + optSpelling(ctx.args, "B", "block-size") + " argument '" + v + "'\n"); return 1; } hum = null; bs = b; }
      }
      let maxDepth = Infinity;
      if (o.d != null) {
        if (!/^[-+]?\d+$/.test(o.d)) return ctx.usage("invalid maximum depth " + lq(o.d));
        maxDepth = +o.d;
      }
      // -t SIZE: print only entries of at least SIZE (or, negative, at most -SIZE)
      let threshold = 0;
      if (o.t != null) {
        const neg = /^-/.test(o.t);
        if (/^[-+]?0+$/.test(o.t)) {
          if (neg) { ctx.err("du: invalid --threshold argument '-0'\n"); return 1; }
        }
        const b = /^[-+]?0+$/.test(o.t) ? { size: 0 } : parseBlockSize(o.t.replace(/^[-+]/, ""));
        if (!b) { ctx.err("du: invalid " + optSpelling(ctx.args, "t", "threshold") + " argument '" + o.t + "'\n"); return 1; }
        threshold = (neg ? -1 : 1) * b.size;
      }
      const inodes = !!o.inodes;
      if (inodes && (apparent || o.b)) ctx.err("du: warning: options --apparent-size and -b are ineffective with --inodes\n");
      if (o.s) {
        if (o.d != null && maxDepth !== 0) { ctx.err("du: warning: summarizing conflicts with --max-depth=" + maxDepth + "\n"); return ctx.usage(""); }
        maxDepth = 0;
      }
      if (o.s && o.a) { ctx.err("du: cannot both summarize and show all entries\n"); return ctx.usage(""); }
      const excludes = r.lists.exclude || [];
      const end = o["0"] ? "\0" : "\n";
      const fmt = (bytes) => (inodes ? (hum ? human(bytes, hum) : String(bytes)) : hum ? human(bytes, hum) : String(Math.ceil(bytes / bs.size - 1e-9)) + bs.suffix);
      const seen = new Set();
      let status = 0, grand = 0;
      const sizeOf = (n) => (inodes ? 1 : apparent ? (n.type === "symlink" || n.type === "file" || n.type === "dir" ? n.size : 0) : blocks512(n) * 512);
      const show = (size) => (threshold >= 0 ? size >= threshold : size <= -threshold);
      // with several operands every file is counted once; otherwise only hard-linked ones are tracked
      const ops = r.rest.length ? r.rest : ["."];
      const hashAll = ops.length > 1;
      const walk = (p, n, depth) => {
        if (!o.l && (hashAll || (n.nlink > 1 && n.type !== "dir"))) { if (seen.has(n)) return null; seen.add(n); }
        let total = sizeOf(n);
        if (n.type === "dir") {
          let names = [];
          try { names = fs.readdir(p); } catch (e) {
            if (!(e instanceof FsError)) throw e;
            ctx.err("du: cannot read directory " + qa(p) + ": " + e.message + "\n");
            status = 1;
          }
          let sub = 0;
          for (const name of names) {
            if (excludes.some((pat) => G.globToRegExp(pat).test(name))) continue;
            const cp = joinPath(p, name);
            let cn;
            try { cn = o.L ? (tryStat(fs, cp, true) || fs.lstat(cp)) : fs.lstat(cp); } catch (e) {
              if (!(e instanceof FsError)) throw e;
              ctx.err("du: cannot access " + qa(cp) + ": " + e.message + "\n");
              status = 1;
              continue;
            }
            const s = walk(cp, cn, depth + 1);
            if (s == null || (cn.type === "dir" && o.S)) continue;
            sub += s;
          }
          total += sub;
          if ((depth <= maxDepth || depth === 0) && show(total)) ctx.out(fmt(total) + "\t" + p + end);
        } else if ((depth === 0 || (o.a && depth <= maxDepth)) && show(total)) ctx.out(fmt(total) + "\t" + p + end);
        return total;
      };
      for (const p of ops) {
        let n;
        try { n = o.L || o.D || o.H ? fs.stat(p) : fs.lstat(p); } catch (e) {
          if (!(e instanceof FsError)) throw e;
          ctx.err("du: cannot access " + qa(p) + ": " + e.message + "\n");
          status = 1;
          continue;
        }
        grand += walk(p, n, 0) || 0;
      }
      if (o.c) ctx.out(fmt(grand) + "\ttotal" + end);
      return status;
    },
  });

  /* ---------------------------------------------------------------- */
  /* stat                                                               */
  /* ---------------------------------------------------------------- */
  function statDirective(ctx, fs, node, path, c, flags, fsMode) {
    // returns [value, kind] kind: "s" string, "d" decimal, "x" hex, "o" octal
    const m = fs.mountOf ? fs.mountOf(path) : null;
    if (fsMode) {
      const mt = m || { size: 0, used: 0, avail: 0, fstype: "ext4", mount: "/" };
      const type = { ext4: ["ext2/ext3", "ef53"], tmpfs: ["tmpfs", "1021994"], devtmpfs: ["tmpfs", "1021994"] }[mt.fstype] || [mt.fstype, "0"];
      switch (c) {
        case "n": return [path, "s"];
        case "i": return [mt.mount === "/" ? "4a1c5b0e2f3d6a71" : mt.mount === "/boot" ? "4a1c5b0e2f3d6a70" : "0", "s"];
        case "l": return [255, "d"];
        case "t": return [type[1], "s"];
        case "T": return [type[0], "s"];
        case "b": return [Math.floor(mt.size / 4096), "d"];
        case "f": return [Math.floor((mt.size - mt.used) / 4096), "d"];
        case "a": return [Math.floor(mt.avail / 4096), "d"];
        case "s": case "S": return [4096, "d"];
        case "c": return [Math.floor(mt.size / 16384), "d"];
        case "d": return [Math.floor(mt.size / 16384) - 1000, "d"];
        default: return ["?", "s"];
      }
    }
    const dev = devOf(fs, path);
    const devNum = (dev[1] & 0xff) | (dev[0] << 8);
    const timeOf = (k) => node[k];
    switch (c) {
      case "a": return [(node.mode & 0o7777), "o"];
      case "A": return [G.modeString(node), "s"];
      case "b": return [blocks512(node), "d"];
      case "B": return [512, "d"];
      case "C": return ["?", "s"];
      case "d": return [devNum, "d"];
      case "D": return [devNum.toString(16), "s"];
      case "f": return [rawMode(node).toString(16), "s"];
      case "F": return [typeWord(node), "s"];
      case "g": return [node.gid, "d"];
      case "G": return [fs.groupName(node.gid), "s"];
      case "h": return [node.nlink, "d"];
      case "i": return [node.ino, "d"];
      case "m": return [m ? m.mount : "/", "s"];
      case "n": return [path, "s"];
      case "N": return [node.type === "symlink" ? qa(path) + " -> " + qa(node.target) : qa(path), "s"];
      case "o": return [4096, "d"];
      case "s": return [node.size, "d"];
      case "r": return [(minor(node.rdev)) | (major(node.rdev) << 8), "d"];
      case "R": return [((minor(node.rdev)) | (major(node.rdev) << 8)).toString(16), "s"];
      case "t": return [major(node.rdev).toString(16), "s"];
      case "T": return [minor(node.rdev).toString(16), "s"];
      case "u": return [node.uid, "d"];
      case "U": return [fs.userName(node.uid), "s"];
      case "w": return ["-", "s"];
      case "W": return [0, "d"];
      case "x": return [isoTime(timeOf("atime")), "s"];
      case "X": return [secs(timeOf("atime")), "d"];
      case "y": return [isoTime(timeOf("mtime")), "s"];
      case "Y": return [secs(timeOf("mtime")), "d"];
      case "z": return [isoTime(timeOf("ctime")), "s"];
      case "Z": return [secs(timeOf("ctime")), "d"];
      default: return null;
    }
  }
  function statFormat(ctx, fs, node, path, fmt, fsMode, escapes) {
    let out = "";
    for (let i = 0; i < fmt.length; i++) {
      const ch = fmt[i];
      if (escapes && ch === "\\" && i + 1 < fmt.length) {
        const n = fmt[i + 1];
        const simple = { n: "\n", t: "\t", "\\": "\\", a: "\x07", b: "\b", f: "\f", r: "\r", v: "\v", '"': '"', e: "\x1b" };
        if (simple[n] != null) { out += simple[n]; i++; continue; }
        let m;
        if ((m = /^[0-7]{1,3}/.exec(fmt.slice(i + 1)))) { out += String.fromCharCode(parseInt(m[0], 8)); i += m[0].length; continue; }
        if ((m = /^x([0-9a-fA-F]{1,2})/.exec(fmt.slice(i + 1)))) { out += String.fromCharCode(parseInt(m[1], 16)); i += m[0].length; continue; }
        ctx.err("stat: warning: unrecognized escape '\\" + n + "'\n");
        out += n;
        i++;
        continue;
      }
      if (ch !== "%") { out += ch; continue; }
      const m = /^%([-#+ 0'I]*)(\d*)(?:\.(\d*))?([HL][dr]|[a-zA-Z%])?/.exec(fmt.slice(i));
      if (!m || !m[4]) { out += "%"; continue; }
      i += m[0].length - 1;
      let conv = m[4];
      if (conv === "%") { out += "%"; continue; }
      let hl = null;
      if (conv.length === 2) { hl = conv[0]; conv = conv[1]; }
      let v;
      if (hl) {
        if (fsMode) { out += "?"; continue; }
        if (conv === "d") { const d = devOf(fs, path); v = [hl === "H" ? d[0] : d[1], "d"]; } else v = [hl === "H" ? major(node.rdev) : minor(node.rdev), "d"];
      } else v = statDirective(ctx, fs, node, path, conv, m[1], fsMode);
      if (!v) { out += "?"; continue; }
      // a huge width or precision only makes a huge output: cap it (the pipe cap stops it anyway)
      const flags = m[1], width = m[2] ? Math.min(+m[2], 1 << 24) : 0, prec = m[3] ? String(Math.min(+m[3], 1 << 24)) : m[3];
      let s;
      if (!fsMode && !hl && prec != null && prec !== "0" && "XYZW".indexOf(conv) >= 0) {
        // seconds since the Epoch with a fraction: %.Y is nanoseconds, %.3Y milliseconds
        const ms = conv === "W" ? 0 : node[{ X: "atime", Y: "mtime", Z: "ctime" }[conv]];
        const sec = Math.floor(ms / 1000);
        const frac = (String(ms - sec * 1000).padStart(3, "0") + "000000").slice(0, prec === "" ? 9 : Math.min(+prec, 9)) + "0".repeat(Math.max(0, +prec - 9));
        s = sec + "." + frac;
        out += flags.indexOf("-") >= 0 ? padR(s, width) : pad(s, width);
        continue;
      }
      if (v[1] === "d" || v[1] === "o") {
        let num = Number(v[0]);
        s = v[1] === "o" ? num.toString(8) : String(Math.abs(num));
        if (v[1] === "o" && flags.indexOf("#") >= 0 && s[0] !== "0") s = "0" + s;
        if (prec != null && prec !== "") s = s.padStart(+prec, "0");
        const sign = v[1] === "d" && num < 0 ? "-" : v[1] === "d" && flags.indexOf("+") >= 0 ? "+" : v[1] === "d" && flags.indexOf(" ") >= 0 ? " " : "";
        if (flags.indexOf("-") >= 0) s = padR(sign + s, width);
        else if (flags.indexOf("0") >= 0 && (prec == null || prec === "")) s = sign + s.padStart(Math.max(0, width - sign.length), "0");
        else s = pad(sign + s, width);
      } else {
        s = String(v[0]);
        if (prec != null && prec !== "") s = s.slice(0, +prec);
        s = flags.indexOf("-") >= 0 ? padR(s, width) : pad(s, width);
      }
      out += s;
    }
    return out;
  }
  reg("stat", {
    summary: "display file or file system status",
    usage: "stat [OPTION]... FILE...",
    description: ["Display file or file system status: size, blocks, permissions, owner, the inode number and the access, modify and change times.",
      "Format sequences for files (without --file-system): %a permission bits in octal, %A permission bits in human readable form, %b number of blocks allocated, %B the size in bytes of each block, %d device number in decimal, %D device number in hex, %f raw mode in hex, %F file type, %g group ID, %G group name, %h number of hard links, %i inode number, %m mount point, %n file name, %N quoted file name with dereference if symbolic link, %o optimal I/O transfer size hint, %s total size in bytes, %t major device type in hex, %T minor device type in hex, %u user ID, %U user name, %w time of file birth (- if unknown), %W birth time in seconds since the Epoch, %x time of last access, %X same as seconds since the Epoch, %y time of last data modification, %Y same in seconds, %z time of last status change, %Z same in seconds."],
    examples: [["stat notes.txt", "everything the file system knows about a file"], ["stat -c '%a %U %n' *", "mode in octal, owner and name of each file"], ["stat -f /", "the file system instead of the file"]],
    seeAlso: ["ls", "touch", "df", "du"],
    flags: {
      "-L": "follow links", "--dereference": "follow links",
      "-f": "display file system status instead of file status", "--file-system": "display file system status instead of file status",
      "--cached": "specify how to use cached attributes; useful on remote file systems",
      "-c": "use the specified FORMAT instead of the default; output a newline after each use of FORMAT", "--format": "use the specified FORMAT instead of the default; output a newline after each use of FORMAT",
      "--printf": "like --format, but interpret backslash escapes, and do not output a mandatory trailing newline",
      "-t": "print the information in terse form", "--terse": "print the information in terse form",
    },
    fn(ctx) {
      const r = ctx.getopt({ short: "Lfc:t", long: { dereference: "L", "file-system": "f", cached: "cached:", format: "c", printf: "printf:", terse: "t" } });
      if (r.error) return ctx.usage(r.error);
      const fs = ctx.fs, o = r.opts;
      if (!r.rest.length) return ctx.usage("missing operand");
      let fmt = null, escapes = false, nl = true;
      if (o.printf != null) { fmt = o.printf; escapes = true; nl = false; }
      if (o.c != null) { fmt = o.c; escapes = false; nl = true; }
      let status = 0;
      for (const p of r.rest) {
        let node;
        try { node = o.L || o.f ? fs.stat(p) : fs.lstat(p); } catch (e) {
          if (!(e instanceof FsError)) throw e;
          ctx.err(o.f ? "stat: cannot read file system information for " + qa(p) + ": " + e.message + "\n" : "stat: cannot statx " + qa(p) + ": " + e.message + "\n");
          status = 1;
          continue;
        }
        let f = fmt;
        if (f == null) {
          if (o.f) f = o.t ? "%n %i %l %t %s %S %b %f %a %c %d\n" : "  File: \"%n\"\n    ID: %-8i Namelen: %-7l Type: %T\nBlock size: %-10s Fundamental block size: %S\nBlocks: Total: %-10b Free: %-10f Available: %a\nInodes: Total: %-10c Free: %d\n";
          else if (o.t) f = "%n %s %b %f %u %g %D %i %h %t %T %X %Y %Z %W %o\n";
          else {
            const dev = node.type === "chr" || node.type === "blk";
            const name = node.type === "symlink" ? qf(p) + " -> " + qf(node.target) : qf(p);
            f = "  File: " + name.replace(/%/g, "%%") + "\n  Size: %-10s\tBlocks: %-10b IO Block: %-6o %F\n" +
              (dev ? "Device: %Hd,%Ld\tInode: %-11i Links: %-5h Device type: %Hr,%Lr\n" : "Device: %Hd,%Ld\tInode: %-11i Links: %h\n") +
              "Access: (%04a/%10.10A)  Uid: (%5u/%8U)   Gid: (%5g/%8G)\nAccess: %x\nModify: %y\nChange: %z\n Birth: %w\n";
          }
          ctx.out(statFormat(ctx, fs, node, p, f, !!o.f, false));
          continue;
        }
        ctx.out(statFormat(ctx, fs, node, p, f, !!o.f, escapes) + (nl ? "\n" : ""));
      }
      return status;
    },
  });

  /* ---------------------------------------------------------------- */
  /* file (not GNU, but always taught next to them)                     */
  /* ---------------------------------------------------------------- */
  const SH_NAMES = { bash: ["Bourne-Again shell script", "text/x-shellscript"], sh: ["POSIX shell script", "text/x-shellscript"], dash: ["POSIX shell script", "text/x-shellscript"],
    zsh: ["Paul Falstad's zsh script", "text/x-shellscript"], python: ["Python script", "text/x-script.python"], python3: ["Python script", "text/x-script.python"],
    perl: ["Perl script text executable", "text/x-perl"], node: ["Node.js script", "application/javascript"], ruby: ["Ruby script", "text/x-ruby"] };
  function analyzeText(data, name) {
    if (/[^\x00-\xff]/.test(data)) data = G.utf8ToBytes(data);
    let enc = "ASCII", mimeEnc = "us-ascii";
    if (/[\x80-\xff]/.test(data)) {
      const dec = G.bytesToUtf8(data);
      // sandbox text is Unicode: a string that is not UTF-8 bytes is still Unicode text
      enc = data.startsWith("\xef\xbb\xbf") ? "Unicode text, UTF-8 (with BOM)" : "Unicode text, UTF-8"; mimeEnc = "utf-8";
      void dec;
    }
    // control characters other than common whitespace mean binary
    if (/[\x00-\x06\x0e-\x1a\x1c-\x1f\x7f]/.test(data)) return null;
    let kind = "", mime = "text/plain";
    const first = data.split("\n")[0];
    let m;
    if ((m = /^#!\s*(\S+)(?:\s+(\S+))?/.exec(first))) {
      let interp = baseName(m[1]);
      if (interp === "env" && m[2]) interp = baseName(m[2]);
      const known = SH_NAMES[interp] || SH_NAMES[interp.replace(/[\d.]+$/, "")];
      if (known && / text executable$/.test(known[0])) return { desc: known[0], mime: known[1], enc: mimeEnc };
      if (known) { kind = known[0] + ", "; mime = known[1]; } else { kind = "a " + m[1] + (m[2] && baseName(m[1]) === "env" ? " " + m[2] : "") + " script, "; mime = "text/x-script"; }
      kind = kind.replace(/ text executable, $/, ", ");
      return finishText(data, enc, kind, mime, mimeEnc, true);
    }
    const trimmed = data.replace(/^\s+/, "");
    if (/^[{[]/.test(trimmed)) { try { JSON.parse(data); return { desc: "JSON text data", mime: "application/json", enc: mimeEnc }; } catch (e) { /* not JSON */ } }
    if (/^<!doctype html|^<html|<html[\s>]/i.test(trimmed)) { kind = "HTML document, "; mime = "text/html"; }
    else if (/^<\?xml/.test(trimmed)) { kind = "XML 1.0 document, "; mime = "text/xml"; }
    else if (/^#include\s*[<"]|^\s*int\s+main\s*\(|^#ifndef\s+\w+\s*\n#define/m.test(data)) { kind = "C source, "; mime = "text/x-c"; }
    else if (/^(GNU)?[Mm]akefile$/.test(name) || /^[\w.$()-]+\s*:.*\n\t/m.test(data) && /^\w+\s*[:?]?=/m.test(data)) { kind = "makefile script, "; mime = "text/x-makefile"; }
    else {
      const lines = data.split("\n").filter((l, i, a) => !(i === a.length - 1 && l === "")).slice(0, 20);
      if (lines.length >= 2) {
        const cnt = (l) => (l.match(/,/g) || []).length;
        const c0 = cnt(lines[0]);
        if (c0 >= 1 && lines.every((l) => cnt(l) === c0)) { kind = "CSV "; mime = "text/csv"; }
      }
    }
    return finishText(data, enc, kind, mime, mimeEnc, false);
  }
  function finishText(data, enc, kind, mime, mimeEnc, exec) {
    let desc = kind + enc + " text" + (exec ? " executable" : "");
    let longest = 0;
    for (const l of data.split(/\r?\n|\r/)) longest = Math.max(longest, l.length);
    if (longest > 300) desc += ", with very long lines (" + longest + ")";
    if (data.indexOf("\n") < 0 && data.indexOf("\r") < 0) desc += ", with no line terminators";
    else if (/\r\n/.test(data)) desc += ", with CRLF line terminators";
    else if (/\r/.test(data) && !/\n/.test(data)) desc += ", with CR line terminators";
    if (/\x1b/.test(data)) desc += ", with escape sequences";
    return { desc, mime, enc: mimeEnc };
  }
  const u16le = (s, i) => s.charCodeAt(i) | (s.charCodeAt(i + 1) << 8);
  const u32le = (s, i) => (u16le(s, i) + u16le(s, i + 2) * 65536) >>> 0;
  const u16be = (s, i) => (s.charCodeAt(i) << 8) | s.charCodeAt(i + 1);
  const u32be = (s, i) => (u16be(s, i) * 65536 + u16be(s, i + 2)) >>> 0;
  function magic(data, name) {
    if (data.length === 0) return { desc: "empty", mime: "inode/x-empty", enc: "binary" };
    if (data.startsWith("\x7fELF")) {
      const bits = data.charCodeAt(4) === 2 ? "64-bit" : "32-bit";
      const endian = data.charCodeAt(5) === 2 ? "MSB" : "LSB";
      const osabi = data.charCodeAt(7) === 3 ? "GNU/Linux" : "SYSV";
      if (/GNUSH:/.test(data.slice(0, 64))) {
        return { desc: "ELF " + bits + " " + endian + " pie executable, x86-64, version 1 (" + osabi + "), dynamically linked, interpreter /lib64/ld-linux-x86-64.so.2, for GNU/Linux 3.2.0, stripped", mime: "application/x-pie-executable", enc: "binary" };
      }
      if (data.length < 20) return { desc: "ELF " + bits + " " + endian + " (" + osabi + ")", mime: "application/x-executable", enc: "binary" };
      const type = u16le(data, 16), mach = u16le(data, 18);
      const tname = { 1: "relocatable", 2: "executable", 3: "pie executable", 4: "core file" }[type] || "unknown type";
      const mname = { 0x3e: "x86-64", 3: "Intel 80386", 0xb7: "ARM aarch64", 0x28: "ARM", 0xf3: "UCB RISC-V" }[mach] || "unknown arch";
      const mime = type === 1 ? "application/x-object" : type === 3 ? "application/x-pie-executable" : "application/x-executable";
      return { desc: "ELF " + bits + " " + endian + " " + tname + ", " + mname + ", version 1 (" + osabi + ")", mime, enc: "binary" };
    }
    if (data.startsWith("\x1f\x8b")) {
      let d = "gzip compressed data";
      const flg = data.charCodeAt(3);
      if (flg & 8) {
        let k = 10;
        if (flg & 4) k += 2 + u16le(data, 10);
        const e = data.indexOf("\0", k);
        d += ', was "' + data.slice(k, e < 0 ? undefined : e) + '"';
      }
      const mt = u32le(data, 4);
      if (mt) {
        const t = new Date(mt * 1000);
        d += ", last modified: " + DOW[t.getUTCDay()] + " " + MON[t.getUTCMonth()] + " " + pad(t.getUTCDate(), 2) + " " + z2(t.getUTCHours()) + ":" + z2(t.getUTCMinutes()) + ":" + z2(t.getUTCSeconds()) + " " + t.getUTCFullYear();
      }
      const xfl = data.charCodeAt(8);
      if (xfl === 2) d += ", max compression"; else if (xfl === 4) d += ", max speed";
      if (data.charCodeAt(9) === 3) d += ", from Unix";
      if (data.length >= 18) d += ", original size modulo 2^32 " + u32le(data, data.length - 4);
      return { desc: d, mime: "application/gzip", enc: "binary" };
    }
    if (data.length > 262 && data.slice(257, 262) === "ustar") {
      return { desc: data.slice(257, 265) === "ustar  \0" ? "POSIX tar archive (GNU)" : "POSIX tar archive", mime: "application/x-tar", enc: "binary" };
    }
    if (data.startsWith("\x89PNG\r\n\x1a\n")) {
      if (data.length >= 29 && data.slice(12, 16) === "IHDR") {
        const w = u32be(data, 16), h = u32be(data, 20), depth = data.charCodeAt(24), ct = data.charCodeAt(25), il = data.charCodeAt(28);
        const ctn = { 0: "grayscale", 2: "/color RGB", 3: " colormap", 4: " gray+alpha", 6: "/color RGBA" }[ct] || "";
        return { desc: "PNG image data, " + w + " x " + h + ", " + depth + "-bit" + (ct === 0 ? " grayscale" : ctn) + ", " + (il ? "interlaced" : "non-interlaced"), mime: "image/png", enc: "binary" };
      }
      return { desc: "PNG image data", mime: "image/png", enc: "binary" };
    }
    if (data.startsWith("\xff\xd8\xff")) {
      let d = "JPEG image data";
      if (data.slice(6, 11) === "JFIF\0") {
        d += ", JFIF standard " + data.charCodeAt(11) + "." + z2(data.charCodeAt(12));
        const units = data.charCodeAt(13);
        d += units === 0 ? ", aspect ratio" : units === 1 ? ", resolution (DPI)" : ", resolution (DPCM)";
        d += ", density " + u16be(data, 14) + "x" + u16be(data, 16);
        d += ", segment length " + u16be(data, 4);
      }
      const sof = data.search(/\xff[\xc0\xc2]/);
      if (sof > 0 && sof + 9 < data.length) {
        d += (data.charCodeAt(sof + 1) === 0xc0 ? ", baseline" : ", progressive") + ", precision " + data.charCodeAt(sof + 4) + ", " + u16be(data, sof + 7) + "x" + u16be(data, sof + 5) + ", components " + data.charCodeAt(sof + 9);
      }
      return { desc: d, mime: "image/jpeg", enc: "binary" };
    }
    if (/^GIF8[79]a/.test(data)) return { desc: "GIF image data, version " + data.slice(3, 6) + ", " + u16le(data, 6) + " x " + u16le(data, 8), mime: "image/gif", enc: "binary" };
    if (data.startsWith("%PDF-")) return { desc: "PDF document, version " + data.slice(5, 8), mime: "application/pdf", enc: "binary" };
    if (data.startsWith("PK\x03\x04") && data.length >= 30) return { desc: "Zip archive data, at least v" + Math.floor(u16le(data, 4) / 10) + "." + (u16le(data, 4) % 10) + " to extract", mime: "application/zip", enc: "binary" };
    if (data.startsWith("BZh")) return { desc: "bzip2 compressed data, block size = " + data[3] + "00k", mime: "application/x-bzip2", enc: "binary" };
    if (data.startsWith("\xfd7zXZ\0")) return { desc: "XZ compressed data, checksum CRC64", mime: "application/x-xz", enc: "binary" };
    if (data.startsWith("\x28\xb5\x2f\xfd")) return { desc: "Zstandard compressed data (v0.8+), Dictionary ID: None", mime: "application/zstd", enc: "binary" };
    if (data.startsWith("070701") || data.startsWith("070707")) return { desc: "ASCII cpio archive (SVR4 with no CRC)", mime: "application/x-cpio", enc: "binary" };
    const t = analyzeText(data, name);
    if (t) return t;
    return { desc: "data", mime: "application/octet-stream", enc: "binary" };
  }
  function fileDescribe(fs, p, opts) {
    if (p === "-" && opts.stdin != null) return magic(opts.stdin, "-");
    let n;
    try { n = opts.L ? fs.stat(p) : fs.lstat(p); } catch (e) {
      if (!(e instanceof FsError)) throw e;
      const msg = (opts.E ? "ERROR: cannot stat `" : "cannot open `") + p + "' (" + e.message + ")";
      return { desc: msg, mime: msg, enc: "", err: true };
    }
    switch (n.type) {
      case "dir": return { desc: (n.mode & 0o1000 ? "sticky, " : "") + "directory", mime: "inode/directory", enc: "binary" };
      case "symlink": {
        const ok = tryStat(fs, p, true);
        return { desc: (ok ? "" : "broken ") + "symbolic link to " + n.target, mime: "inode/symlink", enc: "binary" };
      }
      case "fifo": return { desc: "fifo (named pipe)", mime: "inode/fifo", enc: "binary" };
      case "sock": return { desc: "socket", mime: "inode/socket", enc: "binary" };
      case "chr": case "blk":
        if (opts.s && n.special) return magic(fs.read(p, { bytes: 4096 }), baseName(p));
        return { desc: (n.type === "chr" ? "character special" : "block special") + " (" + major(n.rdev) + "/" + minor(n.rdev) + ")", mime: n.type === "chr" ? "inode/chardevice" : "inode/blockdevice", enc: "binary" };
      default: break;
    }
    let data;
    try { data = fs.read(p); } catch (e) {
      if (!(e instanceof FsError)) throw e;
      return { desc: "regular file, no read permission", mime: "inode/x-empty", enc: "binary" };
    }
    let r = magic(data, baseName(p));
    if (r.desc === "empty") return r;
    if (n.mode & 0o4000) r = Object.assign({}, r, { desc: "setuid " + r.desc });
    return r;
  }
  reg("file", {
    pkg: "file",
    version: "5.48",
    ownHelp: true,
    summary: "determine file type",
    usage: "file [OPTION...] [FILE...]",
    description: ["Determine the type of each FILE by looking at its contents (its first bytes, the \"magic number\"), not at its name. file is not part of GNU, but it is installed on almost every GNU/Linux system.",
      "In this sandbox, file knows the common types: text (ASCII, UTF-8, CSV, JSON, HTML, C source, scripts), directories, links, devices, ELF programs, gzip, tar, zip, PNG, JPEG, GIF and PDF."],
    examples: [["file *", "the type of every file here"], ["file -b notes.txt", "only the type, no name"], ["file -i photo.jpg", "the MIME type"], ["file -L /bin", "follow the link and describe what it points to"]],
    seeAlso: ["stat", "ls", "od"],
    flags: {
      "-b": "do not prepend filenames to output lines", "--brief": "do not prepend filenames to output lines",
      "-E": "on file system errors, issue an error message and exit",
      "-F": "use string as separator instead of ':'", "--separator": "use string as separator instead of ':'",
      "-f": "read the filenames to be examined from FILE", "--files-from": "read the filenames to be examined from FILE",
      "-h": "don't follow symlinks (default)", "--no-dereference": "don't follow symlinks (default)",
      "-i": "output MIME type strings (--mime-type and --mime-encoding)", "--mime": "output MIME type strings (--mime-type and --mime-encoding)",
      "--mime-type": "output the MIME type", "--mime-encoding": "output the MIME encoding",
      "-L": "follow symlinks", "--dereference": "follow symlinks",
      "-N": "do not pad output", "--no-pad": "do not pad output",
      "-s": "treat special (block/char devices) files as ordinary ones", "--special-files": "treat special (block/char devices) files as ordinary ones",
      "-v": "output version information and exit", "--version": "output version information and exit",
      "--help": "display this help and exit",
    },
    fn(ctx) {
      const r = G.getopt(ctx.args, { short: "bEF:f:hiLNsv0", long: { brief: "b", separator: "F", "files-from": "f", "no-dereference": "h", mime: "i", "mime-type": "mtype",
        "mime-encoding": "menc", dereference: "L", "no-pad": "N", "special-files": "s", version: "v", help: "help", print0: "0" } });
      if (r.opts.help) {
        ctx.out("Usage: file [OPTION...] [FILE...]\nDetermine type of FILEs.\n\n");
        for (const [k, v] of Object.entries(this.flags || {})) ctx.out("  " + padR(k, 22) + v + "\n");
        return 0;
      }
      if (r.opts.v) { ctx.out("file-5.48\nmagic file from /etc/magic:/usr/share/misc/magic\n"); return 0; }
      const usage = "Usage: file [-bcCdEhikLlNnprsSvzZ0] [--apple] [--extension] [--mime-encoding]\n            [--mime-type] [-e <testname>] [-F <separator>]  [-f <namefile>]\n            [-m <magicfiles>] [-P <parameter=value>] [--exclude-quiet]\n            <file> ...\n       file -C [-m <magicfiles>]\n       file [--help]\n";
      if (r.error) { ctx.err("file: " + r.error + "\n" + usage); return 1; }
      const fs = ctx.fs, o = r.opts;
      let names = r.rest.slice();
      if (o.f != null) {
        try { names = names.concat((o.f === "-" ? ctx.stdin : fs.read(o.f)).split("\n").filter(Boolean)); } catch (e) {
          if (!(e instanceof FsError)) throw e;
          ctx.err("file: cannot open `" + o.f + "' (" + e.message + ")\n");
          return 1;
        }
      }
      if (!names.length) { ctx.err(usage); return 1; }
      const sep = o.F != null ? o.F : ":";
      const width = Math.max(...names.map((n) => n.length + sep.length));
      let out = "", status = 0;
      // "-" is standard input, shown as /dev/stdin
      const shown = (p) => (p === "-" ? "/dev/stdin" : p);
      const width2 = Math.max(...names.map((n) => shown(n).length + sep.length));
      for (const p of names) {
        const d = fileDescribe(fs, p, { L: !!o.L, s: !!o.s, E: !!o.E, stdin: ctx.stdin });
        if (d.err && o.E) status = 1;
        let text;
        if (o.i || o.mtype || o.menc) {
          if (d.err) text = d.desc;
          else if (o.mtype && !o.menc && !o.i) text = d.mime;
          else if (o.menc && !o.mtype && !o.i) text = d.enc;
          else text = d.mime + "; charset=" + d.enc;
        } else text = d.desc;
        if (o.b) out += text + "\n";
        else if (o["0"]) out += shown(p) + "\0" + sep + " " + text + "\n";
        else out += (o.N ? shown(p) + sep : padR(shown(p) + sep, width2)) + " " + text + "\n";
      }
      void width;
      ctx.out(out);
      return status;
    },
  });

  // Every program of this group is implemented: nothing to add to G.knownButMissing.

  G.fileutil = { human, parseBlockSize, compileMode, adjustMode, parseDate, parseStamp, canonicalize, relativeTo, shellQuote: shq, blocks512, isoTime };
})();
