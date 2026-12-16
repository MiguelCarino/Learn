/* =====================================================================
   Carino Learn — GNU terminal: text tools, part B
   sort shuf uniq comm ptx tsort cut paste join tr expand unexpand
   numfmt seq factor tee
   Registers into window.GNUSH (js/gnu/sh.js). Behaviour follows GNU
   coreutils 9.x as shipped by Fedora (with its i18n patch: cut -c,
   uniq -s/-w, sort -k F.C and expand count characters, not bytes) in
   the C.UTF-8 locale. tr and ptx work on bytes, like GNU.
   ===================================================================== */
(() => {
  "use strict";
  const G = window.GNUSH;
  if (!G || !G.register) return;

  /* ---------------------------------------------------------------- */
  /* Shared helpers                                                     */
  /* ---------------------------------------------------------------- */
  // quote() in a UTF-8 locale uses curved quotes and C escapes for backslash and control characters
  const Q = (s) => "‘" + String(s).replace(/[\x00-\x1f\x7f\\]/g, (c) => ({ "\n": "\\n", "\t": "\\t", "\r": "\\r", "\f": "\\f",
    "\v": "\\v", "\b": "\\b", "\x07": "\\a", "\\": "\\\\" }[c] || "\\" + c.charCodeAt(0).toString(8).padStart(3, "0"))) + "’";
  const qf = (s) => (G.quotef ? G.quotef(s) : s);
  const FsError = G.FsError;

  function validUtf8(b) {
    try { decodeURIComponent(escape(b)); return true; } catch (e) { return false; }
  }
  // Is s (all chars <= 0xff, some >= 0x80) a byte string rather than Unicode text?
  // Valid UTF-8, or C0/C1 control characters typed text never holds (as in cmd-text-a.js).
  const looksBytes = (s) => /[\x00-\x08\x0e-\x1a\x1c-\x1f\x7f-\x9f]/.test(s) || validUtf8(s);
  // Text as a latin1 "byte string" (each char 0-255 = one byte).
  function toBytes(s) {
    if (!/[^\x00-\x7f]/.test(s)) return s;
    if (/[^\x00-\xff]/.test(s)) return G.utf8ToBytes(s);
    return looksBytes(s) ? s : G.utf8ToBytes(s);
  }
  // Bytes back to text when they are valid UTF-8; otherwise keep the bytes.
  function fromBytes(b) {
    if (!/[\x80-\xff]/.test(b)) return b;
    try { return decodeURIComponent(escape(b)); } catch (e) { return b; }
  }
  // Ordinary (Unicode) text, whatever form the data came in.
  function toText(s) {
    if (!/[\x80-\xff]/.test(s) || /[^\x00-\xff]/.test(s)) return s;
    try { return decodeURIComponent(escape(s)); } catch (e) { return s; }
  }
  // Code point order (= UTF-8 byte order, = strcoll in C.UTF-8).
  function cmpCp(a, b) {
    if (a === b) return 0;
    const n = Math.min(a.length, b.length);
    for (let i = 0; i < n; i++) {
      let x = a.charCodeAt(i), y = b.charCodeAt(i);
      if (x !== y) {
        if (x >= 0xd800 && y >= 0xd800) {
          x = x >= 0xe000 ? x - 0x800 : x + 0x2000;
          y = y >= 0xe000 ? y - 0x800 : y + 0x2000;
        }
        return x < y ? -1 : 1;
      }
    }
    return a.length < b.length ? -1 : a.length > b.length ? 1 : 0;
  }
  // Read a file operand ("-" is standard input) as text; throws FsError.
  function readText(ctx, name) {
    return toText(name === "-" ? ctx.stdin : ctx.fs.read(name));
  }
  function readRaw(ctx, name) {
    return name === "-" ? ctx.stdin : ctx.fs.read(name);
  }
  // Split into records; a final record without terminator still counts.
  function splitRecs(text, delim) {
    if (text === "") return [];
    const a = text.split(delim);
    if (a[a.length - 1] === "") a.pop();
    return a;
  }
  // Reading a directory: each GNU program words its read error its own way.
  // fmt gets the operand name and returns the text after "name: ".
  function errRead(ctx, e, name, fmt) {
    if (!(e instanceof FsError)) throw e;
    if (e.code !== "EISDIR") return errFile(ctx, e, name);
    ctx.err(ctx.name + ": " + fmt(name) + ": " + e.message + "\n");
    return 1;
  }
  function errFile(ctx, e, name) {
    if (!(e instanceof FsError)) throw e;
    ctx.err(ctx.name + ": " + qf(name) + ": " + e.message + "\n");
    return 1;
  }
  // s repeated n times; a run longer than any stage may write (huge --padding,
  // -w, -t or %Nf widths) stops the command the way the output cap does, instead of
  // failing on JavaScript's string length limit.
  function rep(s, n) {
    if (!(n > 0)) return "";
    if (s.length * n > G.PIPE_CAP + 4096) throw G.SIGPIPE;
    return s.repeat(n);
  }
  const isBlank = (c) => c === " " || c === "\t";
  const isDigit = (c) => c >= "0" && c <= "9";
  // Simple 32-bit string hash (FNV-1a) for seeding.
  function hash32(s, h) {
    h = h == null ? 0x811c9dc5 : h >>> 0;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i) & 0xff;
      h = Math.imul(h, 0x01000193) >>> 0;
      if (s.charCodeAt(i) > 0xff) { h ^= s.charCodeAt(i) >>> 8; h = Math.imul(h, 0x01000193) >>> 0; }
    }
    return h >>> 0;
  }
  // GNU xstrtoumax-style unsigned decimal; returns BigInt or null.
  function parseUInt(s) {
    const m = /^[ \t\n\v\f\r]*\+?(\d+)$/.exec(s);
    return m ? BigInt(m[1]) : null;
  }
  const BIG = 2 ** 53;
  // --version text as GNU coreutils prints it (authors from each program's AUTHORS line)
  const AUTHORS = {
    sort: "Mike Haertel and Paul Eggert", shuf: "Paul Eggert", uniq: "Richard M. Stallman and David MacKenzie",
    comm: "Richard M. Stallman and David MacKenzie", ptx: "Fran\u00e7ois Pinard", tsort: "Mark Kettenis",
    cut: "David M. Ihnat, David MacKenzie, and Jim Meyering", paste: "David M. Ihnat and David MacKenzie", join: "Mike Haertel",
    tr: "Jim Meyering", expand: "David MacKenzie", unexpand: "David MacKenzie", numfmt: "Assaf Gordon", seq: "Ulrich Drepper",
    factor: "Paul Rubin, Torbj\u00f6rn Granlund, and Niels M\u00f6ller", tee: "Mike Parker, Richard M. Stallman, and David MacKenzie",
  };
  function reg(name, def) {
    const v = (G.pkgVersions && G.pkgVersions.coreutils) || "9.11";
    const versionText = name + " (GNU coreutils) " + v + "\nCopyright (C) 2026 Free Software Foundation, Inc.\n" +
      "License GPLv3+: GNU GPL version 3 or later <https://gnu.org/licenses/gpl.html>.\n" +
      "This is free software: you are free to change and redistribute it.\n" +
      "There is NO WARRANTY, to the extent permitted by law.\n\nWritten by " + AUTHORS[name] + ".\n";
    G.register(name, Object.assign({ pkg: "coreutils", versionText }, def));
  }

  /* ---------------------------------------------------------------- */
  /* sort                                                               */
  /* ---------------------------------------------------------------- */
  const MONTHS = { JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12 };
  const UNIT_ORDER = { K: 1, k: 1, M: 2, G: 3, T: 4, P: 5, E: 6, Z: 7, Y: 8, R: 9, Q: 10 };
  const sortBlank = (c) => c === " " || c === "\t" || c === "\n";

  // strnumcmp-style number: { neg, int, frac } with leading/trailing zeros removed
  function parseNumKey(s) {
    let i = 0;
    while (i < s.length && sortBlank(s[i])) i++;
    let neg = false;
    if (s[i] === "-") { neg = true; i++; }
    let j = i;
    while (j < s.length && isDigit(s[j])) j++;
    const int = s.slice(i, j).replace(/^0+/, "");
    let frac = "";
    if (s[j] === ".") {
      let k = j + 1;
      while (k < s.length && isDigit(s[k])) k++;
      frac = s.slice(j + 1, k).replace(/0+$/, "");
    }
    if (!int && !frac) neg = false;
    return { neg, int, frac };
  }
  function numcompare(a, b) {
    const x = parseNumKey(a), y = parseNumKey(b);
    if (x.neg !== y.neg) return x.neg ? -1 : 1;
    let d = 0;
    if (x.int.length !== y.int.length) d = x.int.length < y.int.length ? -1 : 1;
    else if (x.int !== y.int) d = x.int < y.int ? -1 : 1;
    else if (x.frac !== y.frac) d = x.frac < y.frac ? -1 : 1;
    return x.neg ? -d : d;
  }
  // strtold prefix: returns { ok, v }
  function strtold(s) {
    const m = /^[ \t\n\v\f\r]*([+-]?)(inf(?:inity)?|nan(?:\([0-9A-Za-z_]*\))?|0[xX](?:[0-9a-fA-F]+\.?[0-9a-fA-F]*|\.[0-9a-fA-F]+)(?:[pP][+-]?\d+)?|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/i.exec(s);
    if (!m) return { ok: false, v: 0, len: 0 };
    const body = m[2].toLowerCase();
    let v;
    if (body.startsWith("inf")) v = Infinity;
    else if (body.startsWith("nan")) v = NaN;
    else if (/^0x/.test(body)) {
      const h = /^0x([0-9a-f]*)\.?([0-9a-f]*)(?:p([+-]?\d+))?/.exec(body);
      v = parseInt(h[1] || "0", 16);
      for (let i = 0; i < h[2].length; i++) v += parseInt(h[2][i], 16) / Math.pow(16, i + 1);
      if (h[3]) v *= Math.pow(2, parseInt(h[3], 10));
    } else v = parseFloat(body);
    return { ok: true, v: m[1] === "-" ? -v : v, len: m[0].length };
  }
  function gencompare(a, b) {
    const x = strtold(a), y = strtold(b);
    if (!x.ok) return y.ok ? -1 : 0;
    if (!y.ok) return 1;
    const p = x.v, q = y.v;
    if (p < q) return -1;
    if (p > q) return 1;
    if (p === q) return 0;
    if (q === q) return -1;
    if (p === p) return 1;
    return 0;
  }
  function unitOrder(s) {
    let i = 0;
    const neg = s[i] === "-";
    if (neg) i++;
    let max = "";
    while (i < s.length && isDigit(s[i])) { if (s[i] > max) max = s[i]; i++; }
    if (s[i] === ".") { i++; while (i < s.length && isDigit(s[i])) { if (s[i] > max) max = s[i]; i++; } }
    if (max > "0") { const o = UNIT_ORDER[s[i]] || 0; return neg ? -o : o; }
    return 0;
  }
  function humcompare(a, b) {
    let i = 0, j = 0;
    while (i < a.length && sortBlank(a[i])) i++;
    while (j < b.length && sortBlank(b[j])) j++;
    a = a.slice(i); b = b.slice(j);
    const d = unitOrder(a) - unitOrder(b);
    return d ? d : numcompare(a, b);
  }
  function getmonth(s) {
    let i = 0;
    while (i < s.length && sortBlank(s[i])) i++;
    const m = s.slice(i, i + 3).toUpperCase();
    return m.length === 3 && /^[A-Z]{3}$/.test(m) ? MONTHS[m] || 0 : 0;
  }
  // gnulib filenvercmp, on byte strings
  const cAlpha = (c) => (c >= 65 && c <= 90) || (c >= 97 && c <= 122);
  const cDigit = (c) => c >= 48 && c <= 57;
  function filePrefixLen(s) {
    const n = s.length;
    let prefixlen = 0;
    for (let i = 0; ;) {
      if (i === n) return prefixlen;
      i++;
      prefixlen = i;
      while (i + 1 < n && s.charCodeAt(i) === 46 && (cAlpha(s.charCodeAt(i + 1)) || s.charCodeAt(i + 1) === 126)) {
        for (i += 2; i < n && (cAlpha(s.charCodeAt(i)) || cDigit(s.charCodeAt(i)) || s.charCodeAt(i) === 126); i++);
      }
    }
  }
  function vorder(s, pos, len) {
    if (pos === len) return -1;
    const c = s.charCodeAt(pos);
    if (cDigit(c)) return 0;
    if (cAlpha(c)) return c;
    if (c === 126) return -2;
    return c + 256;
  }
  function verrevcmp(s1, l1, s2, l2) {
    let p1 = 0, p2 = 0;
    while (p1 < l1 || p2 < l2) {
      let firstDiff = 0;
      while ((p1 < l1 && !cDigit(s1.charCodeAt(p1))) || (p2 < l2 && !cDigit(s2.charCodeAt(p2)))) {
        const c1 = vorder(s1, p1, l1), c2 = vorder(s2, p2, l2);
        if (c1 !== c2) return c1 - c2;
        p1++; p2++;
      }
      while (p1 < l1 && s1.charCodeAt(p1) === 48) p1++;
      while (p2 < l2 && s2.charCodeAt(p2) === 48) p2++;
      while (p1 < l1 && p2 < l2 && cDigit(s1.charCodeAt(p1)) && cDigit(s2.charCodeAt(p2))) {
        if (!firstDiff) firstDiff = s1.charCodeAt(p1) - s2.charCodeAt(p2);
        p1++; p2++;
      }
      if (p1 < l1 && cDigit(s1.charCodeAt(p1))) return 1;
      if (p2 < l2 && cDigit(s2.charCodeAt(p2))) return -1;
      if (firstDiff) return firstDiff;
    }
    return 0;
  }
  function filevercmp(a, b) {
    a = toBytes(a); b = toBytes(b);
    if (!a.length) return b.length ? -1 : 0;
    if (!b.length) return 1;
    if (a[0] === ".") {
      if (b[0] !== ".") return -1;
      const ad = a.length === 1, bd = b.length === 1;
      if (ad) return bd ? 0 : -1;
      if (bd) return 1;
      const add = a === "..", bdd = b === "..";
      if (add) return bdd ? 0 : -1;
      if (bdd) return 1;
    } else if (b[0] === ".") return 1;
    const ap = filePrefixLen(a), bp = filePrefixLen(b);
    const onePass = ap === a.length && bp === b.length;
    const r = verrevcmp(a, ap, b, bp);
    return r || onePass ? r : verrevcmp(a, a.length, b, b.length);
  }
  const reAlnum = /[\p{L}\p{N}]/u;
  function sortXform(s, key) {
    let out = "";
    for (const c of s) {
      if (key.ignore === "d" && !(sortBlank(c) || (c < "\x80" ? /[A-Za-z0-9]/.test(c) : reAlnum.test(c)))) continue;
      if (key.ignore === "i" && !(c < "\x80" ? c >= " " && c <= "~" : !/[\p{C}]/u.test(c))) continue;
      if (key.translate) {
        if (c >= "a" && c <= "z") { out += c.toUpperCase(); continue; }
        if (c >= "\x80") { const u = c.toUpperCase(); out += [...u].length === 1 ? u : c; continue; }
      }
      out += c;
    }
    return out;
  }
  function newKey() {
    return { sword: Infinity, schar: 0, eword: Infinity, echar: 0, skipsblanks: false, skipeblanks: false, ignore: null,
      translate: false, numeric: false, general: false, human: false, month: false, random: false, version: false, reverse: false };
  }
  const defaultKeyCompare = (k) => !(k.ignore || k.translate || k.skipsblanks || k.skipeblanks || k.month || k.numeric ||
    k.version || k.general || k.human || k.random);
  function keyToOpts(k) {
    let o = "";
    if (k.skipsblanks || k.skipeblanks) o += "b";
    if (k.ignore === "d") o += "d";
    if (k.translate) o += "f";
    if (k.general) o += "g";
    if (k.human) o += "h";
    if (k.ignore === "i") o += "i";
    if (k.month) o += "M";
    if (k.numeric) o += "n";
    if (k.random) o += "R";
    if (k.reverse) o += "r";
    if (k.version) o += "V";
    return o;
  }
  class SortErr { constructor(msg, status, tryHelp) { this.msg = msg; this.status = status == null ? 2 : status; this.tryHelp = tryHelp; } }
  function setOrdering(s, i, key, bl) {
    for (; i < s.length; i++) {
      switch (s[i]) {
        case "b": if (bl !== "end") key.skipsblanks = true; if (bl !== "start") key.skipeblanks = true; break;
        case "d": key.ignore = "d"; break;
        case "f": key.translate = true; break;
        case "g": key.general = true; break;
        case "h": key.human = true; break;
        case "i": if (!key.ignore) key.ignore = "i"; break;
        case "M": key.month = true; break;
        case "n": key.numeric = true; break;
        case "R": key.random = true; break;
        case "r": key.reverse = true; break;
        case "V": key.version = true; break;
        default: return i;
      }
    }
    return i;
  }
  function parseKeySpec(spec) {
    const key = newKey();
    let i = 0;
    const bad = (msg) => new SortErr(msg + ": invalid field specification " + Q(spec));
    const count = (msg) => {
      const m = /^\d+/.exec(spec.slice(i));
      if (!m) throw new SortErr(msg + ": invalid count at start of " + Q(spec.slice(i)));
      i += m[0].length;
      const v = Number(m[0]);
      return v > BIG ? BIG : v;
    };
    key.sword = count("invalid number at field start");
    if (!key.sword--) throw bad("field number is zero");
    if (spec[i] === ".") {
      i++;
      key.schar = count("invalid number after '.'");
      if (!key.schar--) throw bad("character offset is zero");
    }
    if (!(key.sword || key.schar)) key.sword = Infinity;
    i = setOrdering(spec, i, key, "start");
    if (spec[i] !== ",") { key.eword = Infinity; key.echar = 0; }
    else {
      i++;
      key.eword = count("invalid number after ','");
      if (!key.eword--) throw bad("field number is zero");
      if (spec[i] === ".") { i++; key.echar = count("invalid number after '.'"); }
      i = setOrdering(spec, i, key, "end");
    }
    if (i < spec.length) throw bad("stray character in field spec");
    return key;
  }
  function begfield(t, key, tab) {
    const lim = t.length;
    let p = 0, sword = key.sword;
    if (tab !== null) {
      while (p < lim && sword-- > 0) { while (p < lim && t[p] !== tab) p++; if (p < lim) p++; }
    } else {
      while (p < lim && sword-- > 0) { while (p < lim && sortBlank(t[p])) p++; while (p < lim && !sortBlank(t[p])) p++; }
    }
    if (key.skipsblanks) while (p < lim && sortBlank(t[p])) p++;
    return Math.min(lim, p + key.schar);
  }
  function limfield(t, key, tab) {
    const lim = t.length;
    let p = 0, eword = key.eword;
    const echar = key.echar;
    if (echar === 0) eword++;
    if (tab !== null) {
      while (p < lim && eword-- > 0) { while (p < lim && t[p] !== tab) p++; if (p < lim && (eword || echar)) p++; }
    } else {
      while (p < lim && eword-- > 0) { while (p < lim && sortBlank(t[p])) p++; while (p < lim && !sortBlank(t[p])) p++; }
    }
    if (echar !== 0) {
      if (key.skipeblanks) while (p < lim && sortBlank(t[p])) p++;
      p = Math.min(lim, p + echar);
    }
    return p;
  }
  function keySpan(t, key, tab) {
    const lim = key.eword === Infinity ? t.length : limfield(t, key, tab);
    let beg;
    if (key.sword !== Infinity) beg = begfield(t, key, tab);
    else { beg = 0; if (key.skipsblanks) while (beg < lim && sortBlank(t[beg])) beg++; }
    return [beg, Math.max(beg, lim)];
  }
  function makeSorter(cfg) {
    const { keys, tab, unique, stable, reverse, seed } = cfg;
    const randHash = (s) => hash32(toBytes(s), seed);
    const line = (t) => ({ t, k: keys.map((key) => keySpan(t, key, tab)) });
    function keycompare(a, b) {
      for (let ki = 0; ki < keys.length; ki++) {
        const key = keys[ki];
        let ta = a.t.slice(a.k[ki][0], a.k[ki][1]);
        let tb = b.t.slice(b.k[ki][0], b.k[ki][1]);
        if (key.ignore || key.translate) { ta = sortXform(ta, key); tb = sortXform(tb, key); }
        let diff;
        if (key.numeric) diff = numcompare(ta, tb);
        else if (key.general) diff = gencompare(ta, tb);
        else if (key.human) diff = humcompare(ta, tb);
        else if (key.month) diff = getmonth(ta) - getmonth(tb);
        else if (key.random) {
          const x = randHash(ta), y = randHash(tb);
          diff = x !== y ? (x < y ? -1 : 1) : cmpCp(ta, tb);
        } else if (key.version) diff = filevercmp(ta, tb);
        else diff = !ta.length ? (tb.length ? -1 : 0) : !tb.length ? 1 : cmpCp(ta, tb);
        if (diff) return key.reverse ? -diff : diff;
      }
      return 0;
    }
    function compare(a, b) {
      if (keys.length) {
        const d = keycompare(a, b);
        if (d || unique || stable) return d;
      }
      const d = !a.t.length ? (b.t.length ? -1 : 0) : !b.t.length ? 1 : cmpCp(a.t, b.t);
      return reverse ? -d : d;
    }
    return { line, compare };
  }

  const SORT_FLAGS = {
    "-b": "ignore leading blanks", "--ignore-leading-blanks": "ignore leading blanks",
    "-d": "consider only blanks and alphanumeric characters", "--dictionary-order": "consider only blanks and alphanumeric characters",
    "-f": "fold lower case to upper case characters", "--ignore-case": "fold lower case to upper case characters",
    "-g": "compare according to general numerical value (allows 1e3, inf)", "--general-numeric-sort": "compare according to general numerical value (allows 1e3, inf)",
    "-i": "consider only printable characters", "--ignore-nonprinting": "consider only printable characters",
    "-M": "compare (unknown) < 'JAN' < ... < 'DEC'", "--month-sort": "compare (unknown) < 'JAN' < ... < 'DEC'",
    "-h": "compare human readable numbers (e.g., 2K 1G)", "--human-numeric-sort": "compare human readable numbers (e.g., 2K 1G)",
    "-n": "compare according to string numerical value", "--numeric-sort": "compare according to string numerical value",
    "-R": "shuffle, but group identical keys", "--random-sort": "shuffle, but group identical keys",
    "--random-source=FILE": "get random bytes from FILE",
    "-r": "reverse the result of comparisons", "--reverse": "reverse the result of comparisons",
    "--sort=WORD": "sort according to WORD: general-numeric -g, human-numeric -h, month -M, numeric -n, random -R, version -V",
    "-V": "natural sort of (version) numbers within text", "--version-sort": "natural sort of (version) numbers within text",
    "--batch-size=NMERGE": "merge at most NMERGE inputs at once (accepted, no effect here)",
    "-c": "check for sorted input; do not sort", "--check": "check for sorted input; do not sort",
    "-C": "like -c, but do not report first bad line",
    "--compress-program=PROG": "compress temporaries with PROG (accepted, no effect here)",
    "-k KEYDEF": "sort via a key; KEYDEF gives location and type (F[.C][OPTS][,F[.C][OPTS]])", "--key=KEYDEF": "sort via a key; KEYDEF gives location and type (F[.C][OPTS][,F[.C][OPTS]])",
    "-m": "merge already sorted files; do not sort", "--merge": "merge already sorted files; do not sort",
    "-o FILE": "write result to FILE instead of standard output", "--output=FILE": "write result to FILE instead of standard output",
    "-s": "stabilize sort by disabling last-resort comparison", "--stable": "stabilize sort by disabling last-resort comparison",
    "-S SIZE": "use SIZE for main memory buffer (accepted, no effect here)", "--buffer-size=SIZE": "use SIZE for main memory buffer (accepted, no effect here)",
    "-t SEP": "use SEP instead of non-blank to blank transition", "--field-separator=SEP": "use SEP instead of non-blank to blank transition",
    "-T DIR": "use DIR for temporaries (accepted, no effect here)", "--temporary-directory=DIR": "use DIR for temporaries (accepted, no effect here)",
    "--parallel=N": "change the number of sorts run concurrently to N (accepted, no effect here)",
    "-u": "output only the first of lines with equal keys", "--unique": "output only the first of lines with equal keys",
    "-z": "line delimiter is NUL, not newline", "--zero-terminated": "line delimiter is NUL, not newline",
  };

  function sortFn(ctx) {
    const r = ctx.getopt({
      short: "bcCdfghik:mMno:rRsS:t:T:uVz",
      long: {
        "ignore-leading-blanks": "b", "dictionary-order": "d", "ignore-case": "f", "general-numeric-sort": "g",
        "human-numeric-sort": "h", "ignore-nonprinting": "i", "month-sort": "M", "numeric-sort": "n", "random-sort": "R",
        "random-source": "random-source:", reverse: "r", sort: "sort:", "version-sort": "V", "batch-size": "batch-size:",
        check: "check::", "compress-program": "compress-program:", debug: "debug", "files0-from": "files0-from:",
        key: "k", merge: "m", output: "o", stable: "s", "buffer-size": "S", "field-separator": "t",
        "temporary-directory": "T", parallel: "parallel:", unique: "u", "zero-terminated": "z",
      },
    });
    if (r.error) return ctx.usage(r.error, 2);
    try {
      return sortMain(ctx, r);
    } catch (e) {
      if (e instanceof SortErr) {
        ctx.err("sort: " + e.msg + "\n");
        if (e.tryHelp) ctx.err("Try 'sort --help' for more information.\n");
        return e.status;
      }
      throw e;
    }
  }
  function sortMain(ctx, r) {
    const gkey = newKey();
    const keys = [];
    let tab = null, outfile = null, checkonly = null, mergeonly = false, unique = false, stable = false, zero = false;
    let randomSource = null;
    for (const [k, v] of r.order) {
      switch (k) {
        case "b": gkey.skipsblanks = gkey.skipeblanks = true; break;
        case "d": gkey.ignore = "d"; break;
        case "f": gkey.translate = true; break;
        case "g": gkey.general = true; break;
        case "h": gkey.human = true; break;
        case "i": if (!gkey.ignore) gkey.ignore = "i"; break;
        case "M": gkey.month = true; break;
        case "n": gkey.numeric = true; break;
        case "R": gkey.random = true; break;
        case "r": gkey.reverse = true; break;
        case "V": gkey.version = true; break;
        case "sort": {
          const words = { "general-numeric": "g", "human-numeric": "h", month: "M", numeric: "n", random: "R", version: "V" };
          const hits = Object.keys(words).filter((w) => w === v || w.startsWith(v));
          const w = words[v] ? v : hits.length === 1 && v ? hits[0] : null;
          if (!w) {
            ctx.err("sort: invalid argument " + Q(v) + " for " + Q("--sort") + "\nValid arguments are:\n" +
              Object.keys(words).map((x) => "  - " + Q(x) + "\n").join(""));
            ctx.err("Try 'sort --help' for more information.\n");
            return 1;
          }
          setOrdering(words[w], 0, gkey, "both");
          break;
        }
        case "c": case "C": case "check": {
          let mode = k === "C" ? "C" : "c";
          if (k === "check" && v !== true && v !== "") {
            const opts = { quiet: "C", silent: "C", "diagnose-first": "c" };
            const hits = Object.keys(opts).filter((w) => w.startsWith(v));
            if (!opts[v] && hits.length !== 1) {
              ctx.err("sort: invalid argument " + Q(v) + " for " + Q("--check") + "\nValid arguments are:\n  - " +
                Q("quiet") + ", " + Q("silent") + "\n  - " + Q("diagnose-first") + "\n");
              ctx.err("Try 'sort --help' for more information.\n");
              return 2;
            }
            mode = opts[opts[v] ? v : hits[0]];
          }
          if (checkonly && checkonly !== mode) throw new SortErr("options '-cC' are incompatible");
          checkonly = mode;
          break;
        }
        case "k": keys.push(parseKeySpec(v)); break;
        case "m": mergeonly = true; break;
        case "o":
          if (outfile !== null && outfile !== v) throw new SortErr("multiple output files specified");
          outfile = v;
          break;
        case "random-source": randomSource = v; break;
        case "s": stable = true; break;
        case "S":
          if (!/^\d+(\.\d*)?[%bKMGTPEZYRQkmgtpezyrq]?$/.test(v)) throw new SortErr("invalid -S argument '" + v + "'");
          break;
        case "t": {
          let nt = v;
          if (nt === "") throw new SortErr("empty tab");
          if (nt.length > 1) {
            if (nt === "\\0") nt = "\0";
            else if ([...nt].length > 1) throw new SortErr("multi-character tab " + Q(v));
          }
          if (tab !== null && tab !== nt) throw new SortErr("incompatible tabs");
          tab = nt;
          break;
        }
        case "T": case "batch-size": case "compress-program": case "parallel": case "debug": break;
        case "files0-from": break;
        case "u": unique = true; break;
        case "z": zero = true; break;
      }
    }
    for (const key of keys) {
      if (defaultKeyCompare(key) && !key.reverse) {
        for (const f of ["ignore", "translate", "skipsblanks", "skipeblanks", "month", "numeric", "general", "human", "version", "random", "reverse"]) key[f] = gkey[f];
      }
    }
    if (!keys.length && !defaultKeyCompare(gkey)) keys.push(gkey);
    for (const key of keys) {
      const n = (key.numeric ? 1 : 0) + (key.general ? 1 : 0) + (key.human ? 1 : 0) + (key.month ? 1 : 0) +
        (key.version || key.random || key.ignore ? 1 : 0);
      if (n > 1) {
        const k2 = Object.assign({}, key, { skipsblanks: false, skipeblanks: false, reverse: false });
        throw new SortErr("options '-" + keyToOpts(k2) + "' are incompatible");
      }
    }
    let files = r.rest.length ? r.rest : ["-"];
    if (r.opts["files0-from"] != null) {
      const src = r.opts["files0-from"];
      if (r.rest.length) {
        ctx.err("sort: extra operand " + Q(r.rest[0]) + "\nfile operands cannot be combined with --files0-from\n");
        ctx.err("Try 'sort --help' for more information.\n");
        return 2;
      }
      let data;
      try { data = readText(ctx, src); } catch (e) {
        if (!(e instanceof FsError)) throw e;
        throw new SortErr("cannot open " + Q(src) + " for reading: " + e.message);
      }
      files = data.split("\0").filter((x, i, a) => x !== "" || i < a.length - 1);
    }
    if (checkonly) {
      if (files.length > 1) throw new SortErr("extra operand '" + files[1] + "' not allowed with -" + checkonly);
      if (outfile !== null) throw new SortErr("options '-" + checkonly + "o' are incompatible");
    }
    const delim = zero ? "\0" : "\n";
    let seed = 0x5eed;
    if (randomSource !== null) {
      try { seed = hash32(readRaw(ctx, randomSource).slice(0, 4096)); } catch (e) {
        if (!(e instanceof FsError)) throw e;
        throw new SortErr("open failed: " + qf(randomSource) + ": " + e.message);
      }
    } else seed = hash32(ctx.args.join("\0"), 0x5eed);
    const S = makeSorter({ keys, tab, unique, stable, reverse: gkey.reverse, seed });
    const inputs = [];
    for (const f of files) {
      let data;
      try { data = readText(ctx, f); } catch (e) {
        if (!(e instanceof FsError)) throw e;
        if (e.code === "EISDIR") throw new SortErr("read failed: " + qf(f) + ": " + e.message);
        throw new SortErr((checkonly ? "open failed: " : "cannot read: ") + qf(f) + ": " + e.message);
      }
      inputs.push(splitRecs(data, delim).map(S.line));
    }
    if (checkonly) {
      const lines = inputs[0];
      const nonunique = unique ? 0 : 1;
      for (let i = 1; i < lines.length; i++) {
        if (S.compare(lines[i - 1], lines[i]) >= nonunique) {
          if (checkonly === "c") ctx.err("sort: " + files[0] + ":" + (i + 1) + ": disorder: " + lines[i].t + "\n");
          return 1;
        }
      }
      return 0;
    }
    let sorted;
    if (mergeonly) {
      sorted = [];
      const pos = inputs.map(() => 0);
      for (;;) {
        let best = -1;
        for (let i = 0; i < inputs.length; i++) {
          if (pos[i] >= inputs[i].length) continue;
          if (best < 0 || S.compare(inputs[i][pos[i]], inputs[best][pos[best]]) < 0) best = i;
        }
        if (best < 0) break;
        sorted.push(inputs[best][pos[best]++]);
      }
    } else {
      sorted = [].concat(...inputs);
      sorted.sort(S.compare);
    }
    let out = [];
    let saved = null;
    for (const l of sorted) {
      if (unique) {
        if (saved && !S.compare(saved, l)) continue;
        saved = l;
      }
      out.push(l.t + delim);
    }
    out = out.join("");
    if (outfile !== null && outfile !== "-") {
      try { ctx.fs.write(outfile, out); } catch (e) {
        if (!(e instanceof FsError)) throw e;
        throw new SortErr("open failed: " + qf(outfile) + ": " + e.message);
      }
    } else ctx.out(out);
    return 0;
  }
  reg("sort", {
    summary: "sort lines of text files",
    usage: "sort [OPTION]... [FILE]...",
    flags: SORT_FLAGS,
    description: ["Write sorted concatenation of all FILE(s) to standard output. With no FILE, or when FILE is -, read standard input.",
      "KEYDEF is F[.C][OPTS][,F[.C][OPTS]] for start and stop position, where F is a field number and C a character position in the field; both are origin 1, and the stop position defaults to the line's end. OPTS is one or more single-letter ordering options [bdfgiMhnRrV], which override global ordering options for that key.",
      "The last-resort comparison compares whole lines byte by byte (the C.UTF-8 locale order); -s turns it off."],
    examples: [["sort -n numbers.txt", "sort numerically"], ["sort -t, -k2,2n people.csv", "sort a CSV file by its second column, as numbers"],
      ["sort -u fruit.txt", "sort and drop duplicate lines"], ["sort -rh sizes.txt", "largest human-readable size first"]],
    seeAlso: ["uniq", "shuf", "comm", "join"],
    fn: sortFn,
  });

  /* ---------------------------------------------------------------- */
  /* shuf                                                               */
  /* ---------------------------------------------------------------- */
  reg("shuf", {
    summary: "generate random permutations",
    usage: "shuf [OPTION]... [FILE]\n       shuf -e [OPTION]... [ARG]...\n       shuf -i LO-HI [OPTION]...",
    flags: {
      "-e": "treat each ARG as an input line", "--echo": "treat each ARG as an input line",
      "-i LO-HI": "treat each number LO through HI as an input line", "--input-range=LO-HI": "treat each number LO through HI as an input line",
      "-n COUNT": "output at most COUNT lines", "--head-count=COUNT": "output at most COUNT lines",
      "-o FILE": "write result to FILE instead of standard output", "--output=FILE": "write result to FILE instead of standard output",
      "--random-source=FILE": "get random bytes from FILE",
      "-r": "output lines can be repeated", "--repeat": "output lines can be repeated",
      "-z": "line delimiter is NUL, not newline", "--zero-terminated": "line delimiter is NUL, not newline",
    },
    description: ["Write a random permutation of the input lines to standard output. With no FILE, or when FILE is -, read standard input.",
      "In this sandbox the shuffle is seeded from the input, so the same command gives the same order each time."],
    examples: [["shuf -n 1 fruit.txt", "pick one random line"], ["shuf -i 1-10", "the numbers 1 to 10 in random order"], ["shuf -e red green blue", "shuffle the arguments"]],
    seeAlso: ["sort"],
    fn(ctx) {
      const r = ctx.getopt({ short: "ei:n:o:rz", long: { echo: "e", "input-range": "i", "head-count": "n", output: "o", "random-source": "random-source:", repeat: "r", "zero-terminated": "z" } });
      if (r.error) return ctx.usage(r.error);
      const o = r.opts;
      let count = Infinity;
      for (const v of r.lists.n || []) {
        const n = parseUInt(v);
        if (n === null) { ctx.err("shuf: invalid line count: " + Q(v) + "\n"); return 1; }
        count = Math.min(count, Number(n));
      }
      if (o.e && o.i != null) return ctx.usage("cannot combine -e and -i options");
      if ((r.lists.i || []).length > 1) { ctx.err("shuf: multiple -i options specified\n"); return 1; }
      const delim = o.z ? "\0" : "\n";
      let lines;
      if (o.e) lines = r.rest.slice();
      else if (o.i != null) {
        const m = /^(\d+)-(\d+)$/.exec(o.i.trim());
        if (!m || BigInt(m[2]) + 1n < BigInt(m[1])) { ctx.err("shuf: invalid input range: " + Q(o.i) + "\n"); return 1; }
        if (r.rest.length) return ctx.usage("extra operand " + Q(r.rest[0]));
        const lo = Number(m[1]), hi = Number(m[2]);
        if (hi - lo > 10000000 && count === Infinity && !o.r) { ctx.err("shuf: memory exhausted\n"); return 1; }
        lines = { lo, n: hi - lo + 1 };
      } else {
        if (r.rest.length > 1) return ctx.usage("extra operand " + Q(r.rest[1]));
        const f = r.rest[0] || "-";
        let data;
        try { data = readText(ctx, f); } catch (e) { return errRead(ctx, e, f, () => "read error"); }
        lines = splitRecs(data, delim);
      }
      let seed;
      if (o["random-source"] != null) {
        try { seed = hash32(readRaw(ctx, o["random-source"]).slice(0, 4096)); } catch (e) { return errFile(ctx, e, o["random-source"]); }
      } else seed = hash32(ctx.args.join("\0") + "\0" + (Array.isArray(lines) ? lines.join("\n") : ""), 0x9e3779b9);
      const rnd = G.prng(seed);
      const pick = (n) => Math.floor(rnd() * n);
      const total = Array.isArray(lines) ? lines.length : lines.n;
      const get = (i) => (Array.isArray(lines) ? lines[i] : String(lines.lo + i));
      let out = "";
      const emit = (s) => {
        if (o.o != null) out += s + delim;
        else ctx.out(s + delim);
      };
      if (o.r) {
        if (count === 0) return 0;
        if (!total) { ctx.err("shuf: no lines to repeat\n"); return 1; }
        for (let k = 0; k < count; k++) emit(get(pick(total)));
      } else {
        const n = Math.min(count, total);
        if (Array.isArray(lines)) {
          const a = lines.slice();
          for (let k = 0; k < n; k++) { const j = k + pick(a.length - k); const t = a[k]; a[k] = a[j]; a[j] = t; emit(a[k]); }
        } else {
          const swapped = new Map();
          const at = (i) => (swapped.has(i) ? swapped.get(i) : i);
          for (let k = 0; k < n; k++) {
            const j = k + pick(total - k);
            const vj = at(j), vk = at(k);
            swapped.set(j, vk); swapped.set(k, vj);
            emit(get(vj));
          }
        }
      }
      if (o.o != null) {
        try { ctx.fs.write(o.o, out); } catch (e) { return errFile(ctx, e, o.o); }
      }
      return 0;
    },
  });

  /* ---------------------------------------------------------------- */
  /* uniq                                                               */
  /* ---------------------------------------------------------------- */
  reg("uniq", {
    summary: "report or omit repeated lines",
    usage: "uniq [OPTION]... [INPUT [OUTPUT]]",
    flags: {
      "-c": "prefix lines by the number of occurrences", "--count": "prefix lines by the number of occurrences",
      "-d": "only print duplicate lines, one for each group", "--repeated": "only print duplicate lines, one for each group",
      "-D": "print all duplicate lines",
      "--all-repeated[=METHOD]": "like -D, but allow separating groups with an empty line; METHOD={none(default),prepend,separate}",
      "-f N": "avoid comparing the first N fields", "--skip-fields=N": "avoid comparing the first N fields",
      "--group[=METHOD]": "show all items, separating groups with an empty line; METHOD={separate(default),prepend,append,both}",
      "-i": "ignore differences in case when comparing", "--ignore-case": "ignore differences in case when comparing",
      "-s N": "avoid comparing the first N characters", "--skip-chars=N": "avoid comparing the first N characters",
      "-u": "only print unique lines", "--unique": "only print unique lines",
      "-z": "line delimiter is NUL, not newline", "--zero-terminated": "line delimiter is NUL, not newline",
      "-w N": "compare no more than N characters in lines", "--check-chars=N": "compare no more than N characters in lines",
    },
    description: ["Filter adjacent matching lines from INPUT (or standard input), writing to OUTPUT (or standard output). With no options, matching lines are merged to the first occurrence.",
      "uniq does not detect repeated lines unless they are adjacent, so you usually sort the input first. A field is a run of blanks followed by non-blank characters; fields are skipped before characters."],
    examples: [["sort fruit.txt | uniq -c", "count how often each line appears"], ["sort words.txt | uniq -d", "show only the lines that repeat"]],
    seeAlso: ["sort", "comm"],
    fn(ctx) {
      const r = ctx.getopt({ short: "cdDf:is:uw:z", long: { count: "c", repeated: "d", "all-repeated": "all-repeated::", "skip-fields": "f",
        group: "group::", "ignore-case": "i", "skip-chars": "s", unique: "u", "zero-terminated": "z", "check-chars": "w" } });
      if (r.error) return ctx.usage(r.error);
      const o = r.opts;
      const num = (v, what) => {
        const n = parseUInt(v);
        if (n === null) { ctx.err("uniq: " + v + ": " + what + "\n"); return null; }
        return n > BigInt(BIG) ? BIG : Number(n);
      };
      let skipFields = 0, skipChars = 0, checkChars = Infinity;
      if (o.f != null && (skipFields = num(o.f, "invalid number of fields to skip")) === null) return 1;
      if (o.s != null && (skipChars = num(o.s, "invalid number of bytes to skip")) === null) return 1;
      if (o.w != null && (checkChars = num(o.w, "invalid number of bytes to compare")) === null) return 1;
      let allRep = null;
      if (o.D || o["all-repeated"] != null) {
        allRep = "none";
        const v = o["all-repeated"];
        if (typeof v === "string" && v !== "") {
          const ch = ["none", "prepend", "separate"].filter((x) => x.startsWith(v));
          if (ch.length !== 1 && ["none", "prepend", "separate"].indexOf(v) < 0) {
            ctx.err("uniq: invalid argument " + Q(v) + " for " + Q("--all-repeated") + "\nValid arguments are:\n  - " + Q("none") + "\n  - " + Q("prepend") + "\n  - " + Q("separate") + "\n");
            return ctx.usage(null);
          }
          allRep = ch.length === 1 ? ch[0] : v;
        }
      }
      let group = null;
      if (o.group != null) {
        group = "separate";
        const v = o.group;
        if (typeof v === "string" && v !== "") {
          const all = ["separate", "prepend", "append", "both"];
          const ch = all.filter((x) => x.startsWith(v));
          if (ch.length !== 1 && all.indexOf(v) < 0) {
            ctx.err("uniq: invalid argument " + Q(v) + " for " + Q("--group") + "\nValid arguments are:\n" + all.map((x) => "  - " + Q(x) + "\n").join(""));
            return ctx.usage(null);
          }
          group = all.indexOf(v) >= 0 ? v : ch[0];
        }
      }
      if (group && (o.c || o.d || allRep || o.u)) return ctx.usage("--group is mutually exclusive with -c/-d/-D/-u");
      if (allRep && o.c) return ctx.usage("printing all duplicated lines and repeat counts is meaningless");
      if (r.rest.length > 2) return ctx.usage("extra operand " + Q(r.rest[2]));
      const inName = r.rest[0] || "-", outName = r.rest[1];
      let data;
      try { data = readText(ctx, inName); } catch (e) { return errRead(ctx, e, inName, (n) => "error reading " + G.quote(n)); }
      const delim = o.z ? "\0" : "\n";
      const lines = splitRecs(data, delim);
      const fieldOf = (l) => {
        let i = 0;
        const n = l.length;
        for (let c = 0; c < skipFields && i < n; c++) {
          while (i < n && isBlank(l[i])) i++;
          while (i < n && !isBlank(l[i])) i++;
        }
        const chars = Array.from(l.slice(i));
        let f = chars.slice(Math.min(skipChars, chars.length));
        if (checkChars < f.length) f = f.slice(0, checkChars);
        f = f.join("");
        return o.i ? f.replace(/[a-z]/g, (c) => c.toUpperCase()) : f;
      };
      let out = "";
      const w = (s) => { out += s + delim; };
      if (group) {
        let prevField = null, first = true;
        for (const l of lines) {
          const f = fieldOf(l);
          const isNew = prevField === null || f !== prevField;
          if (isNew && (group === "prepend" || group === "both" || (!first && (group === "append" || group === "separate")))) out += delim;
          w(l);
          prevField = f;
          first = false;
        }
        if (!first && (group === "append" || group === "both")) out += delim;
      } else if (lines.length) {
        // GNU uniq's main loop, literally
        const outUnique = !(o.d || allRep), outFirst = !o.u, outLater = !!allRep;
        const writeline = (l, match, count) => {
          if (!(count === 0 ? outUnique : !match ? outFirst : outLater)) return;
          if (o.c) out += String(count + 1).padStart(7) + " ";
          w(l);
        };
        let prev = lines[0], prevField = fieldOf(prev), count = 0, firstDelim = true;
        for (let i = 1; i < lines.length; i++) {
          const f = fieldOf(lines[i]);
          const match = f === prevField;
          if (match) count++;
          if (allRep && allRep !== "none" && match && count === 1) {
            if (allRep === "prepend" || !firstDelim) out += delim;
            firstDelim = false;
          }
          if (!match || outLater) {
            writeline(prev, match, count);
            prev = lines[i]; prevField = f;
            if (!match) count = 0;
          }
        }
        writeline(prev, false, count);
      }
      if (outName != null && outName !== "-") {
        try { ctx.fs.write(outName, out); } catch (e) { return errFile(ctx, e, outName); }
      } else ctx.out(out);
      return 0;
    },
  });

  /* ---------------------------------------------------------------- */
  /* comm                                                               */
  /* ---------------------------------------------------------------- */
  reg("comm", {
    summary: "compare two sorted files line by line",
    usage: "comm [OPTION]... FILE1 FILE2",
    flags: {
      "-1": "suppress column 1 (lines unique to FILE1)",
      "-2": "suppress column 2 (lines unique to FILE2)",
      "-3": "suppress column 3 (lines that appear in both files)",
      "--check-order": "check that the input is correctly sorted, even if all input lines are pairable",
      "--nocheck-order": "do not check that the input is correctly sorted",
      "--output-delimiter=STR": "separate columns with STR",
      "--total": "output a summary",
      "-z": "line delimiter is NUL, not newline", "--zero-terminated": "line delimiter is NUL, not newline",
    },
    description: ["Compare sorted files FILE1 and FILE2 line by line. When FILE1 or FILE2 (not both) is -, read standard input.",
      "With no options, produce three-column output. Column one contains lines unique to FILE1, column two contains lines unique to FILE2, and column three contains lines common to both files."],
    examples: [["comm -12 a.txt b.txt", "print only lines present in both files"], ["comm -3 a.txt b.txt", "print lines in one file but not the other"]],
    seeAlso: ["join", "uniq", "sort", "diff"],
    fn(ctx) {
      const r = ctx.getopt({ short: "123z", long: { "check-order": "check-order", "nocheck-order": "nocheck-order", "output-delimiter": "output-delimiter:", total: "total", "zero-terminated": "z" } });
      if (r.error) return ctx.usage(r.error);
      const o = r.opts;
      const seps = r.lists["output-delimiter"] || [];
      if (seps.some((s) => s !== seps[0])) { ctx.err("comm: multiple output delimiters specified\n"); return 1; }
      const sep = seps.length ? (seps[0] === "" ? "\0" : seps[0]) : "\t";
      let check = "default";
      for (const [k] of r.order) { if (k === "check-order") check = "on"; else if (k === "nocheck-order") check = "off"; }
      if (r.rest.length < 2) return ctx.usage(r.rest.length ? "missing operand after " + Q(r.rest[0]) : "missing operand");
      if (r.rest.length > 2) return ctx.usage("extra operand " + Q(r.rest[2]));
      const delim = o.z ? "\0" : "\n";
      const L = [];
      let stdinUsed = false;
      for (const f of r.rest) {
        // standard input given twice: the second read finds it already at end of file
        if (f === "-" && stdinUsed) { L.push([]); continue; }
        if (f === "-") stdinUsed = true;
        try { L.push(splitRecs(readText(ctx, f), delim)); } catch (e) { return errFile(ctx, e, f); }
      }
      const show = [!o["1"], !o["2"], !o["3"]];
      const total = [0, 0, 0];
      let seenUnpairable = false;
      const warned = [false, false];
      let fatal = false;
      const checkOrder = (prev, cur, i) => {
        if (check === "off" || !(check === "on" || seenUnpairable) || warned[i]) return;
        if (cmpCp(prev, cur) > 0) {
          ctx.err("comm: file " + (i + 1) + " is not in sorted order\n");
          if (check === "on") fatal = true;
          warned[i] = true;
        }
      };
      const write = (line, col) => {
        total[col - 1]++;
        if (!show[col - 1]) return;
        let pre = "";
        if (col === 2 && show[0]) pre = sep;
        if (col === 3) { if (show[0]) pre += sep; if (show[1]) pre += sep; }
        ctx.out(pre + line + delim);
      };
      const pos = [0, 0];
      const hist = [[null, null], [null, null]]; // [prevprev, prev]
      const cur = (i) => (pos[i] < L[i].length ? L[i][pos[i]] : null);
      while (cur(0) !== null || cur(1) !== null) {
        const a = cur(0), b = cur(1);
        const order = a === null ? 1 : b === null ? -1 : cmpCp(a, b);
        if (order === 0) write(b, 3);
        else { seenUnpairable = true; if (order < 0) write(a, 1); else write(b, 2); }
        const fill = [order <= 0, order >= 0];
        for (let i = 0; i < 2; i++) {
          if (!fill[i]) continue;
          hist[i] = [hist[i][1], cur(i)];
          pos[i]++;
          const t = cur(i);
          if (t !== null) checkOrder(hist[i][1], t, i);
          else if (hist[i][0] !== null) checkOrder(hist[i][0], hist[i][1], i);
          if (fatal) return 1;
        }
      }
      if (o.total) ctx.out(total[0] + sep + total[1] + sep + total[2] + sep + "total" + delim);
      if (warned[0] || warned[1]) { ctx.err("comm: input is not in sorted order\n"); return 1; }
      // GNU closes standard input twice and reports the second close as a failure
      if (r.rest[0] === "-" && r.rest[1] === "-") { ctx.err("comm: -: No such file or directory\n"); return 1; }
      return 0;
    },
  });

  /* ---------------------------------------------------------------- */
  /* ptx (works on bytes, like GNU ptx)                                 */
  /* ---------------------------------------------------------------- */
  const pIsSpace = (c) => c === 32 || (c >= 9 && c <= 13);
  // GNU unescape_string, used for -F, -S and -W
  function unescapeArg(s) {
    let out = "";
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (c !== "\\" || i + 1 >= s.length) { out += c; continue; }
      const d = s[++i];
      switch (d) {
        case "x": {
          let v = 0, n = 0;
          while (n < 2 && /[0-9a-fA-F]/.test(s[i + 1] || "")) { v = v * 16 + parseInt(s[++i], 16); n++; }
          out += n ? String.fromCharCode(v) : "\\x";
          break;
        }
        case "0": {
          let v = 0, n = 0;
          while (n < 3 && /[0-7]/.test(s[i + 1] || "")) { v = v * 8 + Number(s[++i]); n++; }
          out += String.fromCharCode(v & 0xff);
          break;
        }
        case "a": out += "\x07"; break;
        case "b": out += "\b"; break;
        case "c": return out;
        case "f": out += "\f"; break;
        case "n": out += "\n"; break;
        case "r": out += "\r"; break;
        case "t": out += "\t"; break;
        case "v": out += "\v"; break;
        default: out += "\\" + d;
      }
    }
    return out;
  }
  const POSIX_CLASS = {
    alpha: "A-Za-z", digit: "0-9", alnum: "A-Za-z0-9", upper: "A-Z", lower: "a-z", space: " \\t\\n\\r\\f\\v",
    blank: " \\t", punct: "!-\\/:-@\\[-`{-~", print: " -~", graph: "!-~", cntrl: "\\x00-\\x1f\\x7f", xdigit: "0-9A-Fa-f",
  };
  // Emacs-syntax regular expression (GNU ptx's default syntax) to a JS RegExp source.
  function emacsToJs(src) {
    let out = "";
    for (let i = 0; i < src.length; i++) {
      const c = src[i];
      if (c === "\\") {
        const d = src[++i];
        if (d === undefined) { out += "\\\\"; break; }
        if (d === "(") out += "(";
        else if (d === ")") out += ")";
        else if (d === "|") out += "|";
        else if (d === "w") out += "[A-Za-z0-9_]";
        else if (d === "W") out += "[^A-Za-z0-9_]";
        else if (d === "`") out += "^";
        else if (d === "'") out += "$(?![\\s\\S])";
        else if (d === "b" || d === "<" || d === ">") out += "\\b";
        else if (d === "B") out += "\\B";
        else if (/[1-9]/.test(d)) out += "\\" + d;
        else out += G.escapeRegExp(d);
        continue;
      }
      if (c === "[") {
        let j = i + 1, body = "";
        if (src[j] === "^") { body += "^"; j++; }
        if (src[j] === "]") { body += "\\]"; j++; }
        for (; j < src.length && src[j] !== "]"; j++) {
          const m = /^\[:([a-z]+):\]/.exec(src.slice(j));
          if (m && POSIX_CLASS[m[1]]) { body += POSIX_CLASS[m[1]]; j += m[0].length - 1; continue; }
          body += src[j] === "\\" || src[j] === "[" ? "\\" + src[j] : src[j];
        }
        if (j >= src.length) { out += "\\["; continue; }
        out += "[" + body + "]";
        i = j;
        continue;
      }
      if (c === "(" || c === ")" || c === "|" || c === "{" || c === "}" || c === "/") out += "\\" + c;
      else if (c === ".") out += "[^\\n]";
      else if ((c === "*" || c === "+" || c === "?") && (out === "" || /(^|[^\\])[(|]$/.test(out))) out += "\\" + c;
      else out += c;
    }
    return out;
  }
  function ptxCompile(ctx, src) {
    try {
      return { search: new RegExp(emacsToJs(src), "gm"), match: new RegExp(emacsToJs(src), "ym"), src };
    } catch (e) {
      return null;
    }
  }
  function cEscapeQuote(s) {
    return Q(s);
  }
  function ptxFn(ctx) {
    const r = ctx.getopt({
      short: "AF:GM:ORS:TW:b:fg:i:o:rtw:",
      long: { "auto-reference": "A", traditional: "G", "flag-truncation": "F", "macro-name": "M", format: "format:",
        "right-side-refs": "R", "sentence-regexp": "S", "word-regexp": "W", "break-file": "b", "ignore-case": "f",
        "gap-size": "g", "ignore-file": "i", "only-file": "o", references: "r", "typeset-mode": "t", width: "w" },
    });
    if (r.error) return ctx.usage(r.error);
    const o = r.opts;
    const gnu = !o.G;
    // -t (typeset mode) makes the default width 100
    let lineWidth = o.t ? 100 : 72, gap = 3;
    if (o.w != null) {
      const n = parseUInt(o.w);
      if (n === null || n <= 0n) { ctx.err("ptx: invalid line width: " + Q(o.w) + "\n"); return 1; }
      lineWidth = Number(n);
    }
    if (o.g != null) {
      const n = parseUInt(o.g);
      if (n === null || n <= 0n) { ctx.err("ptx: invalid gap width: " + Q(o.g) + "\n"); return 1; }
      gap = Number(n);
    }
    let format = null;
    for (const [k, v] of r.order) {
      if (k === "O") format = "roff";
      else if (k === "T") format = "tex";
      else if (k === "format") {
        const hits = ["roff", "tex"].filter((x) => x.startsWith(v));
        if (hits.length !== 1 || !v) {
          ctx.err("ptx: invalid argument " + Q(v) + " for " + Q("--format") + "\nValid arguments are:\n  - " + Q("roff") + "\n  - " + Q("tex") + "\n");
          return ctx.usage(null);
        }
        format = hits[0];
      }
    }
    if (!format) format = gnu ? "dumb" : "roff";
    let trunc = o.F != null ? toBytes(unescapeArg(o.F)) : "/";
    if (!trunc) trunc = null;
    const truncLen = trunc ? trunc.length : 0;
    const macro = o.M != null ? o.M : "xx";
    const autoRef = !!o.A, inputRef = !!o.r, rightRef = !!o.R;
    const fold = !!o.f;
    let files, outName = null;
    if (gnu) files = r.rest.length ? r.rest.slice() : ["-"];
    else {
      if (r.rest.length > 2) return ctx.usage("extra operand " + Q(r.rest[2]));
      files = [r.rest[0] || "-"];
      if (r.rest.length > 1) outName = r.rest[1];
    }
    const readB = (f) => toBytes(readRaw(ctx, f));
    // word tables
    const foldB = (s) => (fold ? s.replace(/[a-z]/g, (c) => c.toUpperCase()) : s);
    const wordTable = (f) => {
      const set = new Set();
      for (const w of readB(f).split("\n")) if (w) set.add(foldB(w));
      return set;
    };
    let ignore = null, only = null, fastmap = null;
    try {
      if (o.i != null) ignore = wordTable(o.i);
      if (o.o != null) only = wordTable(o.o);
      if (o.b != null) {
        const b = readB(o.b);
        fastmap = new Uint8Array(256).fill(1);
        for (let i = 0; i < b.length; i++) fastmap[b.charCodeAt(i)] = 0;
        if (!gnu) { fastmap[32] = 0; fastmap[9] = 0; fastmap[10] = 0; }
      }
    } catch (e) {
      if (!(e instanceof FsError)) throw e;
      ctx.err("ptx: " + qf(e.path) + ": " + e.message + "\n");
      return 1;
    }
    let ctxSrc = o.S != null ? unescapeArg(o.S) : null;
    if (ctxSrc === null) ctxSrc = gnu && !inputRef ? "[.?!][]\"')}]*\\($\\|\t\\|  \\)[ \t\n]*" : "\n";
    else if (ctxSrc === "") ctxSrc = null;
    let ctxRe = null, wordRe = null;
    if (ctxSrc !== null && !(ctxRe = ptxCompile(ctx, toBytes(ctxSrc)))) { ctx.err("ptx: " + ctxSrc + ": invalid regular expression\n"); return 1; }
    if (o.W != null && o.W !== "") {
      if (!(wordRe = ptxCompile(ctx, toBytes(unescapeArg(o.W))))) { ctx.err("ptx: " + o.W + ": invalid regular expression\n"); return 1; }
    } else if (!fastmap) {
      fastmap = new Uint8Array(256);
      for (let c = 0; c < 256; c++) fastmap[c] = gnu ? ((c >= 65 && c <= 90) || (c >= 97 && c <= 122) ? 1 : 0) : (c === 32 || c === 9 || c === 10 ? 0 : 1);
    }
    // read the inputs
    const texts = [], names = [];
    for (const f of files) {
      try { texts.push(readB(f)); } catch (e) { return errFile(ctx, e, f); }
      names.push(f === "-" || f === "" ? null : f);
    }
    let maxWord = 0, totalLines = 0, refMax = 0;
    const fileLineCount = [];
    const occurs = [];
    // SKIP_SOMETHING
    const skipSomething = (T, cp, limit) => {
      if (wordRe) {
        const s = T.slice(cp, limit);
        wordRe.match.lastIndex = 0;
        const m = wordRe.match.exec(s);
        return cp + (m && m[0].length ? m[0].length : 1);
      }
      if (fastmap[T.charCodeAt(cp) & 0xff] && cp < T.length) { while (cp < limit && fastmap[T.charCodeAt(cp)]) cp++; return cp; }
      return cp + 1;
    };
    for (let fi = 0; fi < texts.length; fi++) {
      const T = texts[fi], end = T.length;
      let lineStart = 0, lineScan = 0, refLen = 0;
      if (inputRef) {
        while (lineScan < end && !pIsSpace(T.charCodeAt(lineScan))) lineScan++;
        refLen = lineScan - lineStart;
        while (lineScan < end && pIsSpace(T.charCodeAt(lineScan))) lineScan++;
      }
      for (let cursor = 0, next; cursor < end; cursor = next) {
        let contextStart = cursor;
        next = end;
        if (ctxRe) {
          const s = T.slice(cursor);
          ctxRe.search.lastIndex = 0;
          const m = ctxRe.search.exec(s);
          if (m) {
            if (m.index === 0) { ctx.err("ptx: error: regular expression has a match of length zero: " + cEscapeQuote(fromBytes(ctxRe.src)) + "\n"); return 1; }
            next = cursor + m.index + m[0].length;
          }
        }
        let contextEnd = next;
        while (contextEnd > contextStart && pIsSpace(T.charCodeAt(contextEnd - 1))) contextEnd--;
        for (;;) {
          let ws, we;
          if (wordRe) {
            const s = T.slice(cursor, contextEnd);
            wordRe.search.lastIndex = 0;
            const m = wordRe.search.exec(s);
            if (!m) break;
            ws = cursor + m.index; we = ws + m[0].length;
          } else {
            let scan = cursor;
            while (scan < contextEnd && !fastmap[T.charCodeAt(scan)]) scan++;
            if (scan === contextEnd) break;
            ws = scan;
            while (scan < contextEnd && fastmap[T.charCodeAt(scan)]) scan++;
            we = scan;
          }
          cursor = ws;
          if (we === ws) { cursor++; continue; }
          const keyStart = cursor, keySize = we - ws;
          cursor += keySize;
          if (keySize > maxWord) maxWord = keySize;
          if (inputRef) {
            while (lineScan < keyStart) {
              if (T.charCodeAt(lineScan) === 10) {
                totalLines++;
                lineScan++;
                lineStart = lineScan;
                while (lineScan < end && !pIsSpace(T.charCodeAt(lineScan))) lineScan++;
                refLen = lineScan - lineStart;
              } else lineScan++;
            }
            if (lineScan > keyStart) continue;
          }
          const word = T.slice(keyStart, keyStart + keySize);
          if (ignore && ignore.has(foldB(word))) continue;
          if (only && only.size && !only.has(foldB(word))) continue; // an empty -o file selects every word, as in GNU
          const oc = { fi, start: keyStart, size: keySize, word, ref: 0 };
          if (autoRef) {
            while (lineScan < keyStart) {
              if (T.charCodeAt(lineScan) === 10) {
                totalLines++;
                lineScan++;
                lineStart = lineScan;
                while (lineScan < end && !pIsSpace(T.charCodeAt(lineScan))) lineScan++;
              } else lineScan++;
            }
            oc.ref = totalLines;
          } else if (inputRef) {
            oc.ref = lineStart - keyStart;
            if (refLen > refMax) refMax = refLen;
          }
          if (inputRef && lineStart === contextStart) {
            while (contextStart < contextEnd && !pIsSpace(T.charCodeAt(contextStart))) contextStart++;
            while (contextStart < contextEnd && pIsSpace(T.charCodeAt(contextStart))) contextStart++;
          }
          oc.left = contextStart - keyStart;
          oc.right = contextEnd - keyStart;
          occurs.push(oc);
        }
      }
      fileLineCount[fi] = totalLines;
    }
    const cmpWords = (a, b) => {
      const n = Math.min(a.length, b.length);
      for (let i = 0; i < n; i++) {
        let x = a.charCodeAt(i), y = b.charCodeAt(i);
        if (fold) { if (x >= 97 && x <= 122) x -= 32; if (y >= 97 && y <= 122) y -= 32; }
        if (x !== y) return x - y;
      }
      return a.length - b.length;
    };
    occurs.sort((a, b) => cmpWords(a.word, b.word) || a.fi - b.fi || a.start - b.start);
    // fix_output_parameters
    if (autoRef) {
      refMax = 0;
      for (let fi = 0; fi < texts.length; fi++) {
        let ord = fileLineCount[fi] + 1;
        if (fi > 0) ord -= fileLineCount[fi - 1];
        let w = String(ord).length;
        if (names[fi]) w += names[fi].length;
        if (w > refMax) refMax = w;
      }
      refMax++;
    }
    if ((autoRef || inputRef) && !rightRef) lineWidth -= refMax + gap;
    if (lineWidth < 0) lineWidth = 0;
    const half = Math.floor(lineWidth / 2);
    let beforeMax = half - gap, keyafterMax = half;
    if (gnu) {
      beforeMax -= 2 * truncLen;
      if (beforeMax < 0) beforeMax = 0;
      keyafterMax -= 2 * truncLen;
    } else keyafterMax -= 2 * truncLen + 1;
    let out = "";
    const spaces = (n) => { if (n > 0) out += rep(" ", n); };
    let T = "";
    const field = (f) => {
      if (f.start == null || f.end <= f.start) return;
      const s = T.slice(f.start, f.end);
      if (format === "dumb") { out += s.replace(/[\t\n\v\f\r]/g, " "); return; }
      if (format === "roff") { out += s.replace(/[\t\n\v\f\r]/g, " ").replace(/"/g, '""'); return; }
      out += s.replace(/[\t\n\v\f\r]|[$%&#_{}\\]/g, (c) => (/[$%&#_]/.test(c) ? "\\" + c : c === "{" || c === "}" ? "$\\" + c + "$" : c === "\\" ? "\\backslash{}" : " "));
    };
    const flen = (f) => (f.start == null ? 0 : f.end - f.start);
    for (const oc of occurs) {
      T = texts[oc.fi];
      const bufEnd = T.length;
      const sw = (cp, lim) => { while (cp < lim && pIsSpace(T.charCodeAt(cp))) cp++; return cp; };
      const swb = (cp, start) => { while (cp > start && pIsSpace(T.charCodeAt(cp - 1))) cp--; return cp; };
      const keyafter = { start: oc.start, end: oc.start + oc.size };
      const leftStart = oc.start + oc.left, rightEnd = oc.start + oc.right;
      let cursor = keyafter.end;
      while (cursor < rightEnd && cursor <= keyafter.start + keyafterMax) { keyafter.end = cursor; cursor = skipSomething(T, cursor, rightEnd); }
      if (cursor <= keyafter.start + keyafterMax) keyafter.end = cursor;
      let keyafterTrunc = !!trunc && keyafter.end < rightEnd;
      keyafter.end = swb(keyafter.end, keyafter.start);
      let leftField;
      if (-oc.left > half + maxWord) {
        leftField = keyafter.start - (half + maxWord);
        leftField = skipSomething(T, leftField, keyafter.start);
      } else leftField = oc.start + oc.left;
      const before = { start: leftField, end: swb(keyafter.start, leftField) };
      // (GNU ptx -G loops forever here when the gap leaves a negative width; stop at the field's end instead)
      while (before.start + beforeMax < before.end && before.start < before.end) before.start = skipSomething(T, before.start, before.end);
      let beforeTrunc = false;
      if (trunc) { const c = swb(before.start, 0); beforeTrunc = c > leftStart; }
      before.start = sw(before.start, bufEnd);
      const tailMax = beforeMax - (before.end - before.start) - gap;
      const tail = { start: null, end: null };
      let tailTrunc = false;
      if (tailMax > 0) {
        tail.start = sw(keyafter.end, bufEnd);
        tail.end = tail.start;
        cursor = tail.end;
        while (cursor < rightEnd && cursor < tail.start + tailMax) { tail.end = cursor; cursor = skipSomething(T, cursor, rightEnd); }
        if (cursor < tail.start + tailMax) tail.end = cursor;
        if (tail.end > tail.start) { keyafterTrunc = false; tailTrunc = !!trunc && tail.end < rightEnd; }
        tail.end = swb(tail.end, tail.start);
      }
      const headMax = keyafterMax - (keyafter.end - keyafter.start) - gap;
      const head = { start: null, end: null };
      let headTrunc = false;
      if (headMax > 0) {
        head.end = swb(before.start, 0);
        head.start = leftField;
        while (head.start + headMax < head.end) head.start = skipSomething(T, head.start, head.end);
        if (head.end > head.start) { beforeTrunc = false; headTrunc = !!trunc && head.start > leftStart; }
        head.start = sw(head.start, head.end);
      }
      let refText = null;
      const reference = { start: null, end: null };
      if (autoRef) {
        let ord = oc.ref + 1;
        if (oc.fi > 0) ord -= fileLineCount[oc.fi - 1];
        refText = (names[oc.fi] || "") + ":" + ord;
      } else if (inputRef) {
        reference.start = oc.start + oc.ref;
        reference.end = reference.start;
        while (reference.end < rightEnd && !pIsSpace(T.charCodeAt(reference.end))) reference.end++;
      }
      const refOut = () => { if (refText !== null) out += refText; else field(reference); };
      const refLen = refText !== null ? refText.length : flen(reference);
      const hasRef = autoRef || inputRef;
      const tr = (b) => (b && trunc ? trunc : "");
      const tl = (b) => (b ? truncLen : 0);
      if (format === "roff") {
        out += "." + macro + ' "';
        field(tail); out += tr(tailTrunc) + '"';
        out += ' "' + tr(beforeTrunc); field(before); out += '"';
        out += ' "'; field(keyafter); out += tr(keyafterTrunc) + '"';
        out += ' "' + tr(headTrunc); field(head); out += '"';
        if (hasRef) { out += ' "'; refOut(); out += '"'; }
        out += "\n";
      } else if (format === "tex") {
        out += "\\" + macro + " {";
        field(tail); out += "}{"; field(before); out += "}{";
        const afterStart = skipSomething(T, keyafter.start, keyafter.end);
        field({ start: keyafter.start, end: afterStart }); out += "}{";
        field({ start: afterStart, end: keyafter.end }); out += "}{";
        field(head); out += "}";
        if (hasRef) { out += "{"; refOut(); out += "}"; }
        out += "\n";
      } else {
        if (hasRef && !rightRef) {
          if (autoRef) { refOut(); out += ":"; spaces(refMax + gap - refLen - 1); } else { refOut(); spaces(refMax + gap - refLen); }
        } else if (!hasRef) spaces(gap);
        if (tail.start !== null && tail.start < tail.end) {
          field(tail); out += tr(tailTrunc);
          spaces(half - gap - (before.end - before.start) - tl(beforeTrunc) - (tail.end - tail.start) - tl(tailTrunc));
        } else spaces(half - gap - (before.end - before.start) - tl(beforeTrunc));
        out += tr(beforeTrunc);
        field(before);
        spaces(gap);
        field(keyafter);
        out += tr(keyafterTrunc);
        if (head.start !== null && head.start < head.end) {
          spaces(half - (keyafter.end - keyafter.start) - tl(keyafterTrunc) - (head.end - head.start) - tl(headTrunc));
          out += tr(headTrunc);
          field(head);
        } else if (hasRef && rightRef) spaces(half - (keyafter.end - keyafter.start) - tl(keyafterTrunc));
        if (hasRef && rightRef) { spaces(gap); refOut(); }
        out += "\n";
      }
    }
    out = fromBytes(out);
    if (outName !== null && outName !== "-") {
      try { ctx.fs.write(outName, out); } catch (e) { return errFile(ctx, e, outName); }
    } else ctx.out(out);
    return 0;
  }
  reg("ptx", {
    summary: "produce a permuted index of file contents",
    usage: "ptx [OPTION]... [INPUT]...   (without -G)\n       ptx -G [OPTION]... [INPUT [OUTPUT]]",
    flags: {
      "-A": "output automatically generated references", "--auto-reference": "output automatically generated references",
      "-G": "behave more like System V 'ptx'", "--traditional": "behave more like System V 'ptx'",
      "-F STRING": "use STRING for flagging line truncations. The default is '/'", "--flag-truncation=STRING": "use STRING for flagging line truncations. The default is '/'",
      "-M STRING": "macro name to use instead of 'xx'", "--macro-name=STRING": "macro name to use instead of 'xx'",
      "-O": "generate output as roff directives", "--format=roff": "generate output as roff directives",
      "-R": "put references at right, not counted in -w", "--right-side-refs": "put references at right, not counted in -w",
      "-S REGEXP": "for end of lines or end of sentences", "--sentence-regexp=REGEXP": "for end of lines or end of sentences",
      "-T": "generate output as TeX directives", "--format=tex": "generate output as TeX directives",
      "-W REGEXP": "use REGEXP to match each keyword", "--word-regexp=REGEXP": "use REGEXP to match each keyword",
      "-b FILE": "word break characters in this FILE", "--break-file=FILE": "word break characters in this FILE",
      "-f": "fold lower case to upper case for sorting", "--ignore-case": "fold lower case to upper case for sorting",
      "-g NUMBER": "gap size in columns between output fields", "--gap-size=NUMBER": "gap size in columns between output fields",
      "-i FILE": "read ignore word list from FILE", "--ignore-file=FILE": "read ignore word list from FILE",
      "-o FILE": "read only word list from this FILE", "--only-file=FILE": "read only word list from this FILE",
      "-r": "first field of each line is a reference", "--references": "first field of each line is a reference",
      "-t": "(accepted; no effect)", "--typeset-mode": "(accepted; no effect)",
      "-w NUMBER": "output width in columns, reference excluded", "--width=NUMBER": "output width in columns, reference excluded",
    },
    description: ["Output a permuted index, including context, of the words in the input files. With no FILE, or when FILE is -, read standard input.",
      "Each keyword is shown in the middle of the line with the words around it, so every word of the text can be looked up in alphabetical order. With GNU extensions (the default), a context ends at the end of a sentence and a keyword is a run of letters."],
    examples: [["ptx poem.txt", "a keyword-in-context index of a poem"], ["ptx -f -w 60 notes.txt", "ignore case when sorting, 60 columns wide"]],
    seeAlso: ["sort", "fmt"],
    fn: ptxFn,
  });

  /* ---------------------------------------------------------------- */
  /* tsort                                                              */
  /* ---------------------------------------------------------------- */
  reg("tsort", {
    summary: "perform topological sort",
    usage: "tsort [OPTION] [FILE]",
    flags: {},
    description: ["Write totally ordered list consistent with the partial ordering in FILE. With no FILE, or when FILE is -, read standard input.",
      "The input is pairs of words separated by blanks: 'a b' means a must come before b. If the input contains a loop, tsort says so and still prints every item."],
    examples: [["printf 'wake shower\\nshower dress\\nwake coffee\\n' | tsort", "put tasks in an order that respects every pair"]],
    seeAlso: ["sort"],
    fn(ctx) {
      const r = ctx.getopt({ short: "", long: {} });
      if (r.error) return ctx.usage(r.error);
      if (r.rest.length > 1) return ctx.usage("extra operand " + Q(r.rest[1]));
      const f = r.rest[0] || "-";
      let data;
      try { data = readText(ctx, f); } catch (e) { return errRead(ctx, e, f, (n) => qf(n) + ": read error"); }
      const toks = data.split(/[ \t\n]+/).filter((t) => t !== "");
      const items = new Map();
      const item = (s) => {
        let it = items.get(s);
        if (!it) { it = { str: s, count: 0, top: null, qlink: null, printed: false }; items.set(s, it); }
        return it;
      };
      let j = null, k = null;
      for (const t of toks) {
        k = item(t);
        if (j) {
          if (j.str !== k.str) { k.count++; j.top = { suc: k, next: j.top }; }
          k = null;
        }
        j = k;
      }
      if (k !== null) { ctx.err("tsort: " + qf(f) + ": input contains an odd number of tokens\n"); return 1; }
      const sorted = Array.from(items.values()).sort((a, b) => cmpCp(a.str, b.str));
      let n = sorted.length, ok = true;
      let head = null, zeros = null, loop = null;
      const detectLoop = (kk) => {
        if (kk.count > 0) {
          if (loop === null) loop = kk;
          else {
            let prev = null, p = kk.top;
            while (p) {
              if (p.suc === loop) {
                if (kk.qlink) {
                  while (loop) {
                    const tmp = loop.qlink;
                    ctx.err("tsort: " + loop.str + "\n");
                    if (loop === kk) {
                      p.suc.count--;
                      if (prev) prev.next = p.next; else kk.top = p.next;
                      break;
                    }
                    loop.qlink = null;
                    loop = tmp;
                  }
                  while (loop) { const tmp = loop.qlink; loop.qlink = null; loop = tmp; }
                  return true;
                }
                kk.qlink = loop;
                loop = kk;
                break;
              }
              prev = p;
              p = p.next;
            }
          }
        }
        return false;
      };
      let guard = 0;
      while (n > 0) {
        head = null;
        for (const it of sorted) {
          if (it.count === 0 && !it.printed) { if (head === null) head = it; else zeros.qlink = it; zeros = it; }
        }
        while (head) {
          let p = head.top;
          ctx.out(head.str + "\n");
          head.printed = true;
          n--;
          while (p) {
            p.suc.count--;
            if (p.suc.count === 0) { zeros.qlink = p.suc; zeros = p.suc; }
            p = p.next;
          }
          head = head.qlink;
        }
        if (n > 0) {
          ctx.err("tsort: " + qf(f) + ": input contains a loop:\n");
          ok = false;
          do {
            for (const it of sorted) if (detectLoop(it)) break;
            if (++guard > 1e6) return 1;
          } while (loop);
        }
      }
      return ok ? 0 : 1;
    },
  });

  /* ---------------------------------------------------------------- */
  /* cut                                                                */
  /* ---------------------------------------------------------------- */
  class UsageErr { constructor(msg, tryHelp) { this.msg = msg; this.tryHelp = tryHelp !== false; } }
  // GNU set_fields: "1,3-5,7-" -> sorted, merged [[lo, hi], ...] (1-based, hi may be Infinity)
  function parseList(str, pos, allowDash) {
    const pairs = [];
    let i = 0, value = 0, initial = 1, lhs = false, rhs = false, dash = false, inDigits = false, numStart = 0;
    const zeroMsg = pos ? "byte/character positions are numbered from 1" : "fields are numbered from 1";
    for (;;) {
      const c = i < str.length ? str[i] : "\0";
      if (c === "-") {
        inDigits = false;
        if (dash) throw new UsageErr(pos ? "invalid byte or character range" : "invalid field range");
        dash = true;
        i++;
        if (lhs && !value) throw new UsageErr(zeroMsg);
        initial = lhs ? value : 1;
        value = 0;
      } else if (c === "," || c === " " || c === "\t" || c === "\0") {
        inDigits = false;
        if (dash) {
          dash = false;
          if (!lhs && !rhs) {
            if (allowDash) initial = 1;
            else throw new UsageErr("invalid range with no endpoint: -");
          }
          if (!rhs) pairs.push([initial, Infinity]);
          else {
            if (value < initial) throw new UsageErr("invalid decreasing range");
            pairs.push([initial, value]);
          }
          value = 0;
        } else {
          if (value === 0) throw new UsageErr(zeroMsg);
          pairs.push([value, value]);
          value = 0;
        }
        if (c === "\0" && i >= str.length) break;
        i++;
        lhs = rhs = false;
      } else if (isDigit(c)) {
        if (!inDigits) numStart = i;
        inDigits = true;
        if (dash) rhs = true; else lhs = true;
        value = value * 10 + Number(c);
        if (value >= 2 ** 64 - 1) {
          const bad = /^\d+/.exec(str.slice(numStart))[0];
          throw new UsageErr((pos ? "byte/character offset " : "field number ") + Q(bad) + " is too large");
        }
        i++;
      } else {
        throw new UsageErr((pos ? "invalid byte/character position " : "invalid field value ") + Q(str.slice(i)));
      }
    }
    pairs.sort((a, b) => a[0] - b[0]);
    const merged = [];
    for (const p of pairs) {
      const last = merged[merged.length - 1];
      if (last && p[0] <= last[1]) last[1] = Math.max(last[1], p[1]);
      else merged.push(p.slice());
    }
    return merged;
  }
  function complementList(rp) {
    const out = [];
    let next = 1;
    for (const [lo, hi] of rp) {
      if (lo > next) out.push([next, lo - 1]);
      next = hi + 1;
    }
    if (next !== Infinity) out.push([next, Infinity]);
    return out;
  }
  reg("cut", {
    summary: "remove sections from each line of files",
    usage: "cut OPTION... [FILE]...",
    flags: {
      "-b LIST": "select only these bytes", "--bytes=LIST": "select only these bytes",
      "-c LIST": "select only these characters", "--characters=LIST": "select only these characters",
      "-d DELIM": "use DELIM instead of TAB for field delimiter", "--delimiter=DELIM": "use DELIM instead of TAB for field delimiter",
      "-f LIST": "select only these fields; also print any line that contains no delimiter character, unless the -s option is specified", "--fields=LIST": "select only these fields; also print any line that contains no delimiter character, unless the -s option is specified",
      "-n": "(ignored)",
      "--complement": "complement the set of selected bytes, characters or fields",
      "-s": "do not print lines not containing delimiters", "--only-delimited": "do not print lines not containing delimiters",
      "--output-delimiter=STR": "use STRING as the output delimiter; the default is to use the input delimiter",
      "-z": "line delimiter is NUL, not newline", "--zero-terminated": "line delimiter is NUL, not newline",
    },
    description: ["Print selected parts of lines from each FILE to standard output. With no FILE, or when FILE is -, read standard input.",
      "Use one, and only one of -b, -c or -f. Each LIST is made up of one range, or many ranges separated by commas: N, N-, N-M or -M. Fields and positions are counted from 1."],
    examples: [["cut -d, -f1,3 people.csv", "the first and third comma-separated fields"], ["cut -c1-10 notes.txt", "the first ten characters of each line"],
      ["cut -d: -f1 /etc/passwd", "every user name"]],
    seeAlso: ["paste", "join", "awk"],
    fn(ctx) {
      const r = ctx.getopt({ short: "b:c:d:f:nsz", long: { bytes: "b", characters: "c", delimiter: "d", fields: "f", complement: "complement",
        "only-delimited": "s", "output-delimiter": "output-delimiter:", "zero-terminated": "z" } });
      if (r.error) return ctx.usage(r.error);
      const o = r.opts;
      try {
        let mode = null, list = null, delim = null;
        for (const [k, v] of r.order) {
          if (k === "b" || k === "c" || k === "f") {
            if (mode) throw new UsageErr("only one list may be specified");
            mode = k; list = v;
          } else if (k === "d") {
            if ([...v].length > 1) throw new UsageErr("the delimiter must be a single character");
            delim = v === "" ? "\0" : v;
          }
        }
        if (!mode) throw new UsageErr("you must specify a list of bytes, characters, or fields");
        if (delim !== null && mode !== "f") throw new UsageErr("an input delimiter makes sense\n\tonly when operating on fields");
        if (o.s && mode !== "f") throw new UsageErr("suppressing non-delimited lines makes sense\n\tonly when operating on fields");
        let rp = parseList(list, mode !== "f", false);
        if (o.complement) rp = complementList(rp);
        const sel = (n) => { for (const [lo, hi] of rp) { if (n < lo) return false; if (n <= hi) return true; } return false; };
        const isStart = (n) => rp.some((p) => p[0] === n);
        // an empty --output-delimiter means a NUL byte, as in GNU cut
        const outDelim = o["output-delimiter"] != null ? (o["output-delimiter"] === "" ? "\0" : o["output-delimiter"]) : null;
        if (delim === null) delim = "\t";
        const eol = o.z ? "\0" : "\n";
        const files = r.rest.length ? r.rest : ["-"];
        let status = 0;
        for (const f of files) {
          let data;
          try { data = readText(ctx, f); } catch (e) { status = errFile(ctx, e, f); continue; }
          let out = "";
          for (const line of splitRecs(data, eol)) {
            if (mode === "f") {
              // GNU cut 9.x: when --complement leaves no field selected, every line
              // becomes an empty line (none at all with -s), delimited or not
              if (!rp.length) { if (!o.s) out += eol; continue; }
              const parts = line.split(delim);
              if (parts.length === 1) { if (!o.s) out += line + eol; continue; }
              const od = outDelim !== null ? outDelim : delim;
              let first = true;
              for (let k = 0; k < parts.length; k++) {
                if (!sel(k + 1)) continue;
                if (!first) out += od;
                out += parts[k];
                first = false;
              }
              out += eol;
            } else {
              const units = mode === "b" ? toBytes(line) : Array.from(line);
              let s = "", any = false;
              for (let k = 0; k < units.length; k++) {
                if (!sel(k + 1)) continue;
                if (outDelim !== null && any && isStart(k + 1)) s += mode === "b" ? toBytes(outDelim) : outDelim;
                s += units[k];
                any = true;
              }
              out += (mode === "b" ? fromBytes(s) : s) + eol;
            }
          }
          ctx.out(out);
        }
        return status;
      } catch (e) {
        if (e instanceof UsageErr) return ctx.usage(e.msg);
        throw e;
      }
    },
  });

  /* ---------------------------------------------------------------- */
  /* paste                                                              */
  /* ---------------------------------------------------------------- */
  reg("paste", {
    summary: "merge lines of files",
    usage: "paste [OPTION]... [FILE]...",
    flags: {
      "-d LIST": "reuse characters from LIST instead of TABs", "--delimiters=LIST": "reuse characters from LIST instead of TABs",
      "-s": "paste one file at a time instead of in parallel", "--serial": "paste one file at a time instead of in parallel",
      "-z": "line delimiter is NUL, not newline", "--zero-terminated": "line delimiter is NUL, not newline",
    },
    description: ["Write lines consisting of the sequentially corresponding lines from each FILE, separated by TABs, to standard output. With no FILE, or when FILE is -, read standard input.",
      "The delimiter LIST may use \\n, \\t, \\\\ and \\0 (no delimiter). Delimiters are used in turn and start again on each output line."],
    examples: [["paste names.txt ages.txt", "put two files side by side"], ["paste -sd, fruit.txt", "join all lines with commas"], ["seq 6 | paste - - -", "three values per line"]],
    seeAlso: ["cut", "join"],
    fn(ctx) {
      const r = ctx.getopt({ short: "d:sz", long: { delimiters: "d", serial: "s", "zero-terminated": "z" } });
      if (r.error) return ctx.usage(r.error);
      const o = r.opts;
      let delims = [];
      const spec = o.d != null ? o.d : "\t";
      for (let i = 0; i < spec.length; i++) {
        const c = spec[i];
        if (c !== "\\") { delims.push(c); continue; }
        i++;
        if (i >= spec.length) { ctx.err("paste: delimiter list ends with an unescaped backslash: " + spec + "\n"); return 1; }
        const d = spec[i];
        delims.push({ 0: "", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v", "\\": "\\" }[d] != null ? { 0: "", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v", "\\": "\\" }[d] : d);
      }
      if (!delims.length) delims = [""];
      const eol = o.z ? "\0" : "\n";
      const files = r.rest.length ? r.rest : ["-"];
      let stdinLines = null;
      const readers = [], dirErrs = [];
      let status = 0;
      for (const f of files) {
        if (f === "-") {
          if (!stdinLines) stdinLines = { lines: splitRecs(toText(ctx.stdin), eol), pos: 0 };
          readers.push(stdinLines);
          continue;
        }
        try { readers.push({ lines: splitRecs(readText(ctx, f), eol), pos: 0 }); } catch (e) {
          // a directory reads as an empty file; GNU reports it once the output is done
          if (!(e instanceof FsError) || e.code !== "EISDIR") return errFile(ctx, e, f);
          readers.push({ lines: [], pos: 0 });
          dirErrs.push(f);
        }
      }
      let out = "";
      const flush = () => { if (out.length > 65536) { ctx.out(out); out = ""; } };
      if (o.s) {
        for (const rd of readers) {
          let di = 0, first = true;
          while (rd.pos < rd.lines.length) {
            if (!first) { out += delims[di]; di = (di + 1) % delims.length; }
            out += rd.lines[rd.pos++];
            first = false;
            flush();
          }
          out += eol;
        }
      } else {
        const open = readers.map(() => true);
        let nOpen = readers.length;
        while (nOpen) {
          let di = 0, saved = "";
          for (let i = 0; i < readers.length && nOpen; i++) {
            const rd = readers[i];
            const has = open[i] && rd.pos < rd.lines.length;
            if (has) {
              out += saved; saved = "";
              out += rd.lines[rd.pos++];
              if (i + 1 === readers.length) out += eol;
              else { out += delims[di]; di = (di + 1) % delims.length; }
            } else {
              if (open[i]) { open[i] = false; nOpen--; }
              if (i + 1 === readers.length) {
                if (nOpen) { out += saved; saved = ""; out += eol; }
              } else { saved += delims[di]; di = (di + 1) % delims.length; }
            }
          }
          flush();
        }
      }
      ctx.out(out);
      for (const f of dirErrs) { ctx.err("paste: " + qf(f) + ": Is a directory\n"); status = 1; }
      return status;
    },
  });

  /* ---------------------------------------------------------------- */
  /* join                                                               */
  /* ---------------------------------------------------------------- */
  reg("join", {
    summary: "join lines of two files on a common field",
    usage: "join [OPTION]... FILE1 FILE2",
    flags: {
      "-a FILENUM": "also print unpairable lines from file FILENUM, where FILENUM is 1 or 2",
      "-e EMPTY": "replace missing (empty) input fields with EMPTY",
      "-i": "ignore differences in case when comparing fields", "--ignore-case": "ignore differences in case when comparing fields",
      "-j FIELD": "equivalent to '-1 FIELD -2 FIELD'",
      "-o FORMAT": "obey FORMAT while constructing output line (a list like 1.2,2.3, or 'auto')",
      "-t CHAR": "use CHAR as input and output field separator",
      "-v FILENUM": "like -a FILENUM, but suppress joined output lines",
      "-1 FIELD": "join on this FIELD of file 1",
      "-2 FIELD": "join on this FIELD of file 2",
      "--check-order": "check that the input is correctly sorted, even if all input lines are pairable",
      "--nocheck-order": "do not check that the input is correctly sorted",
      "--header": "treat the first line in each file as field headers, print them without trying to pair them",
      "-z": "line delimiter is NUL, not newline", "--zero-terminated": "line delimiter is NUL, not newline",
    },
    description: ["For each pair of input lines with identical join fields, write a line to standard output. The default join field is the first, delimited by blanks. When FILE1 or FILE2 (not both) is -, read standard input.",
      "Both files must be sorted on the join field (use sort -k 1b,1 first). Without -t, leading blanks separate fields and are ignored, and output fields are separated by a space."],
    examples: [["join ids.txt names.txt", "join two files on their first field"], ["join -t, -1 2 -2 1 a.csv b.csv", "join CSV files on field 2 of the first and field 1 of the second"]],
    seeAlso: ["comm", "paste", "sort"],
    fn(ctx) {
      const r = ctx.getopt({ short: "a:e:ij:o:t:v:z1:2:", long: { "ignore-case": "i", "check-order": "check-order", "nocheck-order": "nocheck-order", header: "header", "zero-terminated": "z" } });
      if (r.error) return ctx.usage(r.error);
      const o = r.opts;
      class JErr { constructor(m) { this.m = m; } }
      const fieldNum = (s) => {
        const n = parseUInt(s);
        if (n === null || n === 0n) throw new JErr("invalid field number: " + Q(s));
        return n > BigInt(BIG) ? BIG : Number(n) - 1;
      };
      let jf1 = 0, jf2 = 0, tab = null, outlist = null, autoformat = false, empty = null, check = "default";
      let printPairables = true, unp1 = false, unp2 = false;
      try {
        for (const [k, v] of r.order) {
          switch (k) {
            case "a": case "v": {
              const n = parseUInt(v);
              if (n === null || (n !== 1n && n !== 2n)) throw new JErr("invalid file number: " + Q(v));
              if (n === 1n) unp1 = true; else unp2 = true;
              if (k === "v") printPairables = false;
              break;
            }
            case "e": empty = v; break;
            case "j": jf1 = jf2 = fieldNum(v); break;
            case "1": jf1 = fieldNum(v); break;
            case "2": jf2 = fieldNum(v); break;
            case "o": {
              if (v === "auto") { autoformat = true; break; }
              outlist = outlist || [];
              for (const sp of v.split(/[, \t]+/).filter((x) => x !== "")) {
                if (sp[0] === "0") {
                  if (sp.length > 1) throw new JErr("invalid field specifier: " + Q(sp));
                  outlist.push([0, 0]);
                } else if (sp[0] === "1" || sp[0] === "2") {
                  if (sp[1] !== ".") throw new JErr("invalid field specifier: " + Q(sp));
                  outlist.push([Number(sp[0]), fieldNum(sp.slice(2))]);
                } else throw new JErr("invalid file number in field spec: " + Q(sp));
              }
              break;
            }
            case "t": {
              let nt;
              if (v === "") nt = "\n";
              else if ([...v].length > 1) {
                if (v === "\\0") nt = "\0";
                else throw new JErr("multi-character tab " + Q(v));
              } else nt = v;
              if (tab !== null && tab !== nt) throw new JErr("incompatible tabs");
              tab = nt;
              break;
            }
            case "check-order": check = "on"; break;
            case "nocheck-order": check = "off"; break;
          }
        }
      } catch (e) {
        if (e instanceof JErr) { ctx.err("join: " + e.m + "\n"); return 1; }
        throw e;
      }
      if (r.rest.length < 2) return ctx.usage(r.rest.length ? "missing operand after " + Q(r.rest[0]) : "missing operand");
      if (r.rest.length > 2) return ctx.usage("extra operand '" + r.rest[2] + "'");
      const names = r.rest;
      if (names[0] === "-" && names[1] === "-") { ctx.err("join: both files cannot be standard input: No such file or directory\n"); return 1; }
      const eol = o.z ? "\0" : "\n";
      const data = [];
      for (const f of names) {
        try { data.push(splitRecs(readText(ctx, f), eol)); } catch (e) { return errRead(ctx, e, f, () => "read error"); }
      }
      const sep = tab === null ? " " : tab;
      const xfields = (t) => {
        const f = [];
        if (t === "") return f;
        if (tab !== null && tab !== "\n") return t.split(tab);
        if (tab === "\n") return [t];
        let i = 0;
        const n = t.length;
        const fs = (c) => c === " " || c === "\t" || c === "\n";
        while (i < n && fs(t[i])) i++;
        while (i < n) {
          let j = i + 1;
          while (j < n && !fs(t[j])) j++;
          f.push(t.slice(i, j));
          while (j < n && fs(t[j])) j++;
          i = j;
        }
        return f;
      };
      const mk = (t) => ({ t, f: xfields(t) });
      const fold = (s) => s.replace(/[a-z]/g, (c) => c.toUpperCase());
      const keycmp = (l1, l2, j1, j2) => {
        const a = j1 < l1.f.length ? l1.f[j1] : "", b = j2 < l2.f.length ? l2.f[j2] : "";
        if (!a.length) return b.length ? -1 : 0;
        if (!b.length) return 1;
        return o.i ? cmpCp(fold(a), fold(b)) : cmpCp(a, b);
      };
      const warned = [false, false];
      let seenUnpairable = false;
      const FATAL = {};
      const pos = [0, 0], prev = [null, null];
      const getLine = (w) => {
        if (pos[w] >= data[w].length) return null;
        const l = mk(data[w][pos[w]++]);
        l.no = pos[w];
        if (prev[w] && check !== "off" && (check === "on" || seenUnpairable) && !warned[w]) {
          const jf = w === 0 ? jf1 : jf2;
          if (keycmp(prev[w], l, jf, jf) > 0) {
            ctx.err("join: " + names[w] + ":" + l.no + ": is not sorted: " + l.t + "\n");
            if (check === "on") throw FATAL;
            warned[w] = true;
          }
        }
        prev[w] = l;
        return l;
      };
      const BLANK = { t: "", f: [], blank: true };
      let auto1 = 0, auto2 = 0;
      const prfield = (n, line) => {
        if (n < line.f.length && line.f[n].length) return line.f[n];
        return empty !== null ? empty : "";
      };
      const prjoin = (l1, l2) => {
        const parts = [];
        if (outlist) {
          for (const [file, field] of outlist) {
            let line, fld;
            if (file === 0) { if (l1 === BLANK) { line = l2; fld = jf2; } else { line = l1; fld = jf1; } }
            else { line = file === 1 ? l1 : l2; fld = field; }
            parts.push(prfield(fld, line));
          }
        } else {
          const line = l1 === BLANK ? l2 : l1, fld = l1 === BLANK ? jf2 : jf1;
          parts.push(prfield(fld, line));
          const prfields = (line, jf, ac) => {
            const nf = autoformat ? ac : line.f.length;
            for (let i = 0; i < jf && i < nf; i++) parts.push(prfield(i, line));
            for (let i = jf + 1; i < nf; i++) parts.push(prfield(i, line));
          };
          prfields(l1, jf1, auto1);
          prfields(l2, jf2, auto2);
        }
        ctx.out(parts.join(sep) + eol);
      };
      try {
        return joinMain();
      } catch (e) {
        if (e === FATAL) return 1;
        throw e;
      }
      function joinMain() {
      const seq1 = [], seq2 = [];
      const getseq = (seq, w) => { const l = getLine(w); if (l) { seq.push(l); return true; } return false; };
      const advance = (seq, first, w) => { if (first) seq.length = 0; return getseq(seq, w); };
      getseq(seq1, 0);
      getseq(seq2, 1);
      if (autoformat) { auto1 = seq1.length ? seq1[0].f.length : 0; auto2 = seq2.length ? seq2[0].f.length : 0; }
      if (o.header && (seq1.length || seq2.length)) {
        prjoin(seq1.length ? seq1[0] : BLANK, seq2.length ? seq2[0] : BLANK);
        prev[0] = prev[1] = null;
        if (seq1.length) advance(seq1, true, 0);
        if (seq2.length) advance(seq2, true, 1);
      }
      while (seq1.length && seq2.length) {
        const diff = keycmp(seq1[0], seq2[0], jf1, jf2);
        if (diff < 0) {
          if (unp1) prjoin(seq1[0], BLANK);
          advance(seq1, true, 0);
          seenUnpairable = true;
          continue;
        }
        if (diff > 0) {
          if (unp2) prjoin(BLANK, seq2[0]);
          advance(seq2, true, 1);
          seenUnpairable = true;
          continue;
        }
        let eof1 = false, eof2 = false;
        do {
          if (!advance(seq1, false, 0)) { eof1 = true; seq1.push(null); break; }
        } while (!keycmp(seq1[seq1.length - 1], seq2[0], jf1, jf2));
        do {
          if (!advance(seq2, false, 1)) { eof2 = true; seq2.push(null); break; }
        } while (!keycmp(seq1[0], seq2[seq2.length - 1], jf1, jf2));
        if (printPairables) {
          for (let i = 0; i < seq1.length - 1; i++) for (let j = 0; j < seq2.length - 1; j++) prjoin(seq1[i], seq2[j]);
        }
        if (!eof1) { const last = seq1[seq1.length - 1]; seq1.length = 0; seq1.push(last); } else seq1.length = 0;
        if (!eof2) { const last = seq2[seq2.length - 1]; seq2.length = 0; seq2.push(last); } else seq2.length = 0;
      }
      const checktail = check !== "off" && !(warned[0] && warned[1]);
      if ((unp1 || checktail) && seq1.length) {
        if (unp1) prjoin(seq1[0], BLANK);
        if (seq2.length) seenUnpairable = true;
        let l;
        while ((l = getLine(0))) {
          if (unp1) prjoin(l, BLANK);
          if (warned[0] && !unp1) break;
        }
      }
      if ((unp2 || checktail) && seq2.length) {
        if (unp2) prjoin(BLANK, seq2[0]);
        if (seq1.length) seenUnpairable = true;
        let l;
        while ((l = getLine(1))) {
          if (unp2) prjoin(BLANK, l);
          if (warned[1] && !unp2) break;
        }
      }
      if (warned[0] || warned[1]) { ctx.err("join: input is not in sorted order\n"); return 1; }
      return 0;
      }
    },
  });

  /* ---------------------------------------------------------------- */
  /* tr (bytes, like GNU tr)                                            */
  /* ---------------------------------------------------------------- */
  const TR_CLASSES = {
    alnum: (c) => (c >= 48 && c <= 57) || (c >= 65 && c <= 90) || (c >= 97 && c <= 122),
    alpha: (c) => (c >= 65 && c <= 90) || (c >= 97 && c <= 122),
    blank: (c) => c === 32 || c === 9,
    cntrl: (c) => c < 32 || c === 127,
    digit: (c) => c >= 48 && c <= 57,
    graph: (c) => c > 32 && c < 127,
    lower: (c) => c >= 97 && c <= 122,
    print: (c) => c >= 32 && c < 127,
    punct: (c) => c > 32 && c < 127 && !((c >= 48 && c <= 57) || (c >= 65 && c <= 90) || (c >= 97 && c <= 122)),
    space: (c) => c === 32 || (c >= 9 && c <= 13),
    upper: (c) => c >= 65 && c <= 90,
    xdigit: (c) => (c >= 48 && c <= 57) || (c >= 65 && c <= 70) || (c >= 97 && c <= 102),
  };
  class TrErr { constructor(msg) { this.msg = msg; } }
  const printableChar = (c) => {
    const t = { 7: "\\a", 8: "\\b", 12: "\\f", 10: "\\n", 13: "\\r", 9: "\\t", 11: "\\v", 92: "\\\\" }[c];
    if (t) return t;
    if (c >= 32 && c < 127) return String.fromCharCode(c);
    return "\\" + c.toString(8).padStart(3, "0");
  };
  // GNU unquote: bytes + "escaped" flags
  function trUnquote(ctx, str) {
    const s = [], esc = [];
    for (let i = 0; i < str.length; i++) {
      const c = str.charCodeAt(i);
      if (c !== 92) { s.push(c); esc.push(false); continue; }
      const d = str[i + 1];
      if (d === undefined) {
        ctx.err("tr: warning: an unescaped backslash at end of string is not portable\n");
        s.push(92); esc.push(true);
        continue;
      }
      i++;
      let v;
      switch (d) {
        case "a": v = 7; break;
        case "b": v = 8; break;
        case "f": v = 12; break;
        case "n": v = 10; break;
        case "r": v = 13; break;
        case "t": v = 9; break;
        case "v": v = 11; break;
        case "0": case "1": case "2": case "3": case "4": case "5": case "6": case "7": {
          v = d.charCodeAt(0) - 48;
          if (/[0-7]/.test(str[i + 1] || "")) {
            v = v * 8 + (str.charCodeAt(++i) - 48);
            if (/[0-7]/.test(str[i + 1] || "")) {
              const v3 = v * 8 + (str.charCodeAt(i + 1) - 48);
              if (v3 < 256) { v = v3; i++; }
              else ctx.err("tr: warning: the ambiguous octal escape \\" + d + str[i] + str[i + 1] + " is being\n\tinterpreted as the 2-byte sequence \\0" + d + str[i] + ", " + str[i + 1] + "\n");
            }
          }
          break;
        }
        default: v = str.charCodeAt(i);
      }
      s.push(v); esc.push(true);
    }
    return { s, esc };
  }
  function trParse(ctx, arg) {
    const { s, esc } = trUnquote(ctx, toBytes(arg));
    const els = [];
    const len = s.length;
    const isCh = (i, ch) => i < len && !esc[i] && s[i] === ch.charCodeAt(0);
    let i = 0;
    while (i < len) {
      if (isCh(i, "[")) {
        if (i + 1 < len && (isCh(i + 1, ":") || isCh(i + 1, "="))) {
          const delim = s[i + 1];
          let close = -1;
          for (let j = i + 2; j + 1 < len; j++) if (s[j] === delim && !esc[j] && isCh(j + 1, "]")) { close = j; break; }
          if (close >= 0) {
            const body = String.fromCharCode(...s.slice(i + 2, close));
            if (close === i + 2) throw new TrErr(delim === 58 ? "missing character class name '[::]'" : "missing equivalence class character '[==]'");
            if (delim === 58) {
              if (!TR_CLASSES[body]) throw new TrErr("invalid character class " + Q(body));
              els.push({ t: "cls", name: body });
            } else {
              if (close - (i + 2) !== 1) throw new TrErr(fromBytes(body) + ": equivalence class operand must be a single character");
              els.push({ t: "eq", c: s[i + 2] });
            }
            i = close + 2;
            continue;
          }
        }
        // [c*n]
        if (i + 2 < len && isCh(i + 2, "*")) {
          let j;
          for (j = i + 3; j < len && !esc[j]; j++) if (s[j] === 93) break;
          if (j < len && !esc[j] && s[j] === 93) {
            const digits = String.fromCharCode(...s.slice(i + 3, j));
            let n = 0;
            if (digits.length) {
              const ok = digits[0] === "0" ? /^[0-7]+$/.test(digits) : /^\d+$/.test(digits);
              n = ok ? parseInt(digits, digits[0] === "0" ? 8 : 10) : NaN;
              if (!ok || !(n <= 0x7fffffff)) throw new TrErr("invalid repeat count " + Q(digits) + " in [c*n] construct");
            }
            els.push({ t: "rep", c: s[i + 1], n: digits.length ? n : null });
            i = j + 1;
            continue;
          }
        }
      }
      if (i + 2 < len && isCh(i + 1, "-")) {
        const lo = s[i], hi = s[i + 2];
        if (lo > hi) throw new TrErr("range-endpoints of '" + printableChar(lo) + "-" + printableChar(hi) + "' are in reverse collating sequence order");
        els.push({ t: "range", lo, hi });
        i += 3;
        continue;
      }
      els.push({ t: "c", c: s[i] });
      i++;
    }
    return els;
  }
  function trMembers(el) {
    if (el.t === "c" || el.t === "eq") return [el.c];
    if (el.t === "range") { const a = []; for (let c = el.lo; c <= el.hi; c++) a.push(c); return a; }
    if (el.t === "cls") { const a = []; for (let c = 0; c < 256; c++) if (TR_CLASSES[el.name](c)) a.push(c); return a; }
    const a = [];
    for (let k = 0; k < (el.n || 0); k++) a.push(el.c);
    return a;
  }
  // a GNU Spec_list cursor: get_next() and skip_construct()
  function trCursor(els) {
    let tail = 0, pos = -1;
    const mem = els.map(trMembers);
    return {
      next() {
        while (tail < els.length && mem[tail].length === 0) { tail++; pos = -1; }
        if (tail >= els.length) return { c: -1, cls: null };
        const el = els[tail];
        const cls = el.t === "cls" && (el.name === "upper" || el.name === "lower") ? el.name : null;
        pos++;
        const c = mem[tail][pos];
        if (pos + 1 >= mem[tail].length) { tail++; pos = -1; }
        return { c, cls };
      },
      skip() { if (pos >= 0) { tail++; pos = -1; } },
      newElement() { return pos < 0; },
    };
  }
  reg("tr", {
    summary: "translate or delete characters",
    usage: "tr [OPTION]... STRING1 [STRING2]",
    flags: {
      "-c": "use the complement of STRING1", "-C": "use the complement of STRING1", "--complement": "use the complement of STRING1",
      "-d": "delete characters in STRING1, do not translate", "--delete": "delete characters in STRING1, do not translate",
      "-s": "replace each sequence of a repeated character that is listed in the last specified STRING, with a single occurrence of that character", "--squeeze-repeats": "replace each sequence of a repeated character that is listed in the last specified STRING, with a single occurrence of that character",
      "-t": "first truncate STRING1 to length of STRING2", "--truncate-set1": "first truncate STRING1 to length of STRING2",
    },
    description: ["Translate, squeeze, and/or delete characters from standard input, writing to standard output. STRING1 and STRING2 specify arrays of characters ASCII_1 and ASCII_2 that control the action.",
      "Interpreted sequences: \\NNN (octal), \\\\, \\a \\b \\f \\n \\r \\t \\v, CHAR1-CHAR2 (a range), [CHAR*] (in STRING2, copies of CHAR until the length of STRING1), [CHAR*REPEAT], [:alnum:] [:alpha:] [:blank:] [:cntrl:] [:digit:] [:graph:] [:lower:] [:print:] [:punct:] [:space:] [:upper:] [:xdigit:], [=CHAR=].",
      "tr works on bytes, not characters: a letter like é is two bytes in UTF-8."],
    examples: [["tr a-z A-Z < notes.txt", "convert to upper case"], ["tr -d '\\r' < dos.txt", "delete carriage returns"], ["tr -s ' ' < file", "squeeze runs of spaces"],
      ["tr -cs '[:alpha:]' '\\n' < poem.txt", "one word per line"]],
    seeAlso: ["sed", "expand"],
    fn(ctx) {
      const r = ctx.getopt({ short: "cCdst", long: { complement: "c", delete: "d", "squeeze-repeats": "s", "truncate-set1": "t" }, permute: false });
      if (r.error) return ctx.usage(r.error);
      const o = r.opts;
      const complement = !!(o.c || o.C), del = !!o.d, squeeze = !!o.s, truncate = !!o.t;
      const n = r.rest.length;
      const minOps = 1 + (del === squeeze ? 1 : 0), maxOps = 1 + (del <= squeeze ? 1 : 0);
      if (n < minOps) {
        if (n === 0) return ctx.usage("missing operand");
        ctx.err("tr: missing operand after " + Q(r.rest[n - 1]) + "\n" +
          (squeeze ? "Two strings must be given when both deleting and squeezing repeats.\n" : "Two strings must be given when translating.\n"));
        return ctx.usage(null);
      }
      if (n > maxOps) {
        ctx.err("tr: extra operand " + Q(r.rest[maxOps]) + "\n");
        if (n === 2) ctx.err("Only one string may be given when deleting without squeezing repeats.\n");
        return ctx.usage(null);
      }
      const translating = n === 2 && !del;
      let s1, s2 = null;
      try {
        s1 = trParse(ctx, r.rest[0]);
        if (n === 2) s2 = trParse(ctx, r.rest[1]);
        // validate
        const inSet = (els) => { const m = new Uint8Array(256); for (const el of els) for (const c of trMembers(el)) m[c] = 1; return m; };
        if (s1.some((e) => e.t === "rep" && e.n === null)) throw new TrErr("the [c*] repeat construct may not appear in string1");
        const lenOf = (els) => els.reduce((a, e) => a + trMembers(e).length, 0);
        let s1len = lenOf(s1);
        if (complement) { const m = inSet(s1); s1len = 0; for (let c = 0; c < 256; c++) if (!m[c]) s1len++; }
        if (s2) {
          const indef = s2.filter((e) => e.t === "rep" && e.n === null);
          if (indef.length > 1) throw new TrErr("only one [c*] repeat construct may appear in string2");
          if (indef.length) { const fixed = lenOf(s2); indef[0].n = Math.max(0, s1len - fixed); }
          if (translating) {
            if (s2.some((e) => e.t === "eq")) throw new TrErr("[=c=] expressions may not appear in string2 when translating");
            if (s2.some((e) => e.t === "cls" && e.name !== "upper" && e.name !== "lower")) throw new TrErr("when translating, the only character classes that may appear in\nstring2 are 'upper' and 'lower'");
            // validate_case_classes
            if (!complement && s2.some((e) => e.t === "cls")) {
              const a = trCursor(s1), b = trCursor(s2);
              let n1 = true, n2 = true, c1 = 0, c2 = 0;
              while (c1 !== -1 && c2 !== -1) {
                const x = a.next(), y = b.next();
                c1 = x.c; c2 = y.c;
                if (n2 && y.cls && !(n1 && x.cls)) throw new TrErr("misaligned [:upper:] and/or [:lower:] construct");
                if (y.cls) { a.skip(); b.skip(); }
                n1 = a.newElement(); n2 = b.newElement();
              }
            }
            const s2len = lenOf(s2);
            if (s1len > s2len && !truncate) {
              if (s2len === 0) throw new TrErr("when not truncating set1, string2 must be non-empty");
              const last = s2[s2.length - 1];
              let rc;
              if (last.t === "cls") throw new TrErr("when translating with string1 longer than string2,\nthe latter string must not end with a character class");
              if (last.t === "range") rc = last.hi;
              else rc = last.c;
              if (last.t === "rep" && !last.n) {
                // an empty [c*] at the end: use the element before it
                const prev = s2.slice(0, -1).reverse().find((e) => trMembers(e).length);
                if (prev) rc = prev.t === "range" ? prev.hi : prev.c;
              }
              s2.push({ t: "rep", c: rc, n: s1len - s2len });
            }
            if (complement && s1.some((e) => e.t === "cls")) {
              const all = s2.flatMap(trMembers);
              if (!(all.length === s1len && all.every((c) => c === all[0]))) throw new TrErr("when translating with complemented character classes,\nstring2 must map all characters in the domain to one");
            }
          } else if (s2.some((e) => e.t === "rep" && e.n === null)) throw new TrErr("the [c*] construct may appear in string2 only when translating");
        }
        var set1 = inSet(s1);
        if (complement) for (let c = 0; c < 256; c++) set1[c] = set1[c] ? 0 : 1;
        var set2 = s2 ? inSet(s2) : null;
        var xlate = null;
        if (translating) {
          xlate = [];
          for (let c = 0; c < 256; c++) xlate[c] = c;
          if (complement) {
            const b = trCursor(s2);
            for (let c = 0; c < 256; c++) {
              if (!set1[c]) continue;
              const y = b.next();
              if (y.c === -1) break;
              xlate[c] = y.c;
            }
          } else {
            const a = trCursor(s1), b = trCursor(s2);
            for (;;) {
              const x = a.next(), y = b.next();
              if (x.cls === "lower" && y.cls === "upper") { for (let c = 97; c <= 122; c++) xlate[c] = c - 32; }
              else if (x.cls === "upper" && y.cls === "lower") { for (let c = 65; c <= 90; c++) xlate[c] = c + 32; }
              else {
                if (x.c === -1 || y.c === -1) break;
                xlate[x.c] = y.c;
              }
              if (y.cls) { a.skip(); b.skip(); }
            }
          }
        }
      } catch (e) {
        if (e instanceof TrErr) { ctx.err("tr: " + e.msg + "\n"); return 1; }
        throw e;
      }
      const input = toBytes(ctx.stdin);
      let out = [];
      let last = -1;
      const sq = squeeze ? (translating || (del && n === 2) ? set2 : set1) : null;
      let chunk = "";
      for (let i = 0; i < input.length; i++) {
        let c = input.charCodeAt(i);
        if (del && set1[c]) continue;
        if (xlate) c = xlate[c];
        if (sq && c === last && sq[c]) continue;
        last = c;
        chunk += String.fromCharCode(c);
        if (chunk.length >= 8192) { out.push(chunk); chunk = ""; }
      }
      out.push(chunk);
      ctx.out(fromBytes(out.join("")));
      return 0;
    },
  });

  /* ---------------------------------------------------------------- */
  /* expand, unexpand                                                   */
  /* ---------------------------------------------------------------- */
  class TabErr { constructor(msg) { this.msg = msg; } }
  function tabStops() {
    return { list: [], extend: 0, increment: 0 };
  }
  function parseTabStops(ts, stops) {
    let have = false, val = 0, ext = false, inc = false, numStart = 0;
    const add = () => {
      if (ext) { if (ts.extend) throw new TabErr("'/' specifier only allowed with the last value"); ts.extend = val; }
      else if (inc) { if (ts.increment) throw new TabErr("'+' specifier only allowed with the last value"); ts.increment = val; }
      else {
        if (ts.extend) throw new TabErr("'/' specifier only allowed with the last value");
        if (ts.increment) throw new TabErr("'+' specifier only allowed with the last value");
        ts.list.push(val);
      }
    };
    for (let i = 0; i < stops.length; i++) {
      const c = stops[i];
      if (c === "," || c === " " || c === "\t") { if (have) add(); have = false; ext = inc = false; }
      else if (c === "/") {
        if (have) throw new TabErr("'/' specifier not at start of number: " + Q(stops.slice(i)));
        ext = true; inc = false;
      } else if (c === "+") {
        if (have) throw new TabErr("'+' specifier not at start of number: " + Q(stops.slice(i)));
        inc = true; ext = false;
      } else if (isDigit(c)) {
        if (!have) { val = 0; have = true; numStart = i; }
        val = val * 10 + Number(c);
        if (val > Number.MAX_SAFE_INTEGER) throw new TabErr("tab stop is too large " + Q(/^\d+/.exec(stops.slice(numStart))[0]));
      } else throw new TabErr("tab size contains invalid character(s): " + Q(stops.slice(i)));
    }
    if (have) add();
  }
  function finalizeTabs(ts) {
    let prev = 0;
    for (const t of ts.list) {
      if (t === 0) throw new TabErr("tab size cannot be 0");
      if (t <= prev) throw new TabErr("tab sizes must be ascending");
      prev = t;
    }
    if (ts.increment && ts.extend) throw new TabErr("'/' specifier is mutually exclusive with '+'");
    if (ts.list.length === 0) ts.size = ts.extend || ts.increment || 8;
    else if (ts.list.length === 1 && !ts.extend && !ts.increment) ts.size = ts.list[0];
    else ts.size = 0;
    if (ts.size === 0 && ts.list.length === 0) throw new TabErr("tab size cannot be 0");
  }
  // returns [nextColumn, lastTab]; st = { index }
  function nextTab(ts, column, st) {
    if (ts.size) return [column + (ts.size - (column % ts.size)), false];
    for (; st.index < ts.list.length; st.index++) if (column < ts.list[st.index]) return [ts.list[st.index], false];
    if (ts.extend) return [column + (ts.extend - (column % ts.extend)), false];
    if (ts.increment) {
      const end = ts.list[ts.list.length - 1];
      return [column + (ts.increment - ((column - end) % ts.increment)), false];
    }
    return [0, true];
  }
  // getopt that also takes the obsolete -N / -N,M forms
  function tabOpts(ctx, short, long) {
    const args = [];
    const obsolete = [];
    for (let i = 0; i < ctx.args.length; i++) {
      const a = ctx.args[i];
      if (a === "--") { args.push(...ctx.args.slice(i)); break; }
      const m = /^-(\d[\d,]*)$/.exec(a);
      if (m) { obsolete.push(m[1]); continue; }
      args.push(a);
    }
    const r = G.getopt(args, { short, long });
    r.obsolete = obsolete;
    return r;
  }
  function readAllInputs(ctx, files) {
    let status = 0;
    const texts = [];
    for (const f of files.length ? files : ["-"]) {
      try { texts.push(readText(ctx, f)); } catch (e) { status = errFile(ctx, e, f); }
    }
    return { text: texts.join(""), status };
  }
  reg("expand", {
    summary: "convert tabs to spaces",
    usage: "expand [OPTION]... [FILE]...",
    flags: {
      "-i": "do not convert tabs after non blanks", "--initial": "do not convert tabs after non blanks",
      "-t N": "have tabs N characters apart, not 8; or use a comma separated list of explicit tab positions (a last /N or +N means every N after that)", "--tabs=N": "have tabs N characters apart, not 8; or use a comma separated list of explicit tab positions (a last /N or +N means every N after that)",
    },
    description: ["Convert tabs in each FILE to spaces, writing to standard output. With no FILE, or when FILE is -, read standard input."],
    examples: [["expand -t 4 src/Makefile", "show a file with tab stops every 4 columns"]],
    seeAlso: ["unexpand", "tr"],
    fn(ctx) {
      const r = tabOpts(ctx, "it:", { initial: "i", tabs: "t" });
      if (r.error) return ctx.usage(r.error);
      const ts = tabStops();
      try {
        for (const [k, v] of r.order) if (k === "t") parseTabStops(ts, v);
        for (const v of r.obsolete) parseTabStops(ts, v);
        finalizeTabs(ts);
      } catch (e) {
        if (e instanceof TabErr) { ctx.err("expand: " + e.msg + "\n"); return 1; }
        throw e;
      }
      const all = !r.opts.i;
      const { text, status } = readAllInputs(ctx, r.rest);
      let out = "", column = 0, convert = true;
      const st = { index: 0 };
      for (const c of text) {
        if (convert) {
          if (c === "\t") {
            let [next, last] = nextTab(ts, column, st);
            if (last) next = column + 1;
            out += rep(" ", Math.max(1, next - column));
            column = next;
            if (out.length > 65536) { ctx.out(out); out = ""; }
            continue;
          } else if (c === "\b") { column -= column ? 1 : 0; st.index -= st.index ? 1 : 0; }
          else if (c !== "\n") column++;
          convert = convert && (all || c === " " || c === "\t");
        }
        out += c;
        if (c === "\n") { column = 0; st.index = 0; convert = true; }
        if (out.length > 65536) { ctx.out(out); out = ""; }
      }
      ctx.out(out);
      return status;
    },
  });
  reg("unexpand", {
    summary: "convert spaces to tabs",
    usage: "unexpand [OPTION]... [FILE]...",
    flags: {
      "-a": "convert all blanks, instead of just initial blanks", "--all": "convert all blanks, instead of just initial blanks",
      "--first-only": "convert only leading sequences of blanks (overrides -a)",
      "-t N": "have tabs N characters apart instead of 8 (enables -a), or a comma separated list of tab positions", "--tabs=N": "have tabs N characters apart instead of 8 (enables -a), or a comma separated list of tab positions",
    },
    description: ["Convert blanks in each FILE to tabs, writing to standard output. With no FILE, or when FILE is -, read standard input. By default only blanks at the start of a line are converted."],
    examples: [["unexpand -a notes.txt", "replace runs of spaces with tabs everywhere"]],
    seeAlso: ["expand"],
    fn(ctx) {
      const r = tabOpts(ctx, "at:", { all: "a", "first-only": "first-only", tabs: "t" });
      if (r.error) return ctx.usage(r.error);
      const ts = tabStops();
      let entire = !!r.opts.a;
      try {
        for (const [k, v] of r.order) if (k === "t") { parseTabStops(ts, v); entire = true; }
        for (const v of r.obsolete) { parseTabStops(ts, v); entire = true; }
        finalizeTabs(ts);
      } catch (e) {
        if (e instanceof TabErr) { ctx.err("unexpand: " + e.msg + "\n"); return 1; }
        throw e;
      }
      if (r.opts["first-only"]) entire = false;
      const { text, status } = readAllInputs(ctx, r.rest);
      const chars = Array.from(text);
      let out = "";
      let i = 0;
      while (i <= chars.length) {
        if (i === chars.length) break;
        let convert = true, column = 0, nextCol = 0, oneBlank = false, prevBlank = true, pending = [];
        const st = { index: 0 };
        let c;
        do {
          c = i < chars.length ? chars[i++] : null;
          if (convert) {
            const blank = c === " " || c === "\t";
            if (blank) {
              const [nt, last] = nextTab(ts, column, st);
              nextCol = nt;
              if (last) convert = false;
              if (convert) {
                if (c === "\t") {
                  column = nextCol;
                  if (pending.length) pending[0] = "\t";
                } else {
                  column++;
                  if (!(prevBlank && column === nextCol)) {
                    if (column === nextCol) oneBlank = true;
                    pending.push(c);
                    prevBlank = true;
                    continue;
                  }
                  pending[0] = c = "\t";
                }
                pending = oneBlank ? pending.slice(0, 1) : [];
              }
            } else if (c === "\b") {
              column -= column ? 1 : 0;
              nextCol = column;
              st.index -= st.index ? 1 : 0;
            } else column++;
            if (pending.length) {
              if (pending.length > 1 && oneBlank) pending[0] = "\t";
              out += pending.join("");
              pending = [];
              oneBlank = false;
            }
            prevBlank = blank;
            convert = convert && (entire || blank);
          }
          if (c === null) break;
          out += c;
        } while (c !== "\n");
        if (out.length > 65536) { ctx.out(out); out = ""; }
        if (c === null) break;
      }
      ctx.out(out);
      return status;
    },
  });

  /* ---------------------------------------------------------------- */
  /* C-style float formatting (for seq -f and numfmt)                   */
  /* ---------------------------------------------------------------- */
  function hexFloat(x, prec, upper) {
    // glibc %La style for a long double holding x: leading digit 8-f
    if (x === 0) return "0x0" + (prec ? "." + "0".repeat(prec) : "") + "p+0";
    const buf = new DataView(new ArrayBuffer(8));
    buf.setFloat64(0, Math.abs(x));
    const hi = buf.getUint32(0), lo = buf.getUint32(4);
    let e = ((hi >>> 20) & 0x7ff);
    let mant = (BigInt(hi & 0xfffff) << 32n) | BigInt(lo);
    if (e === 0) { e = -1022; while (!(mant & (1n << 52n))) { mant <<= 1n; e--; } } else { mant |= 1n << 52n; e -= 1023; }
    mant <<= 11n; // 64-bit mantissa, top bit set
    let digits = mant.toString(16); // 16 hex digits
    let exp = e - 3;
    let frac = digits.slice(1);
    if (prec == null) frac = frac.replace(/0+$/, "");
    else frac = frac.padEnd(prec, "0").slice(0, prec);
    const s = "0x" + digits[0] + (frac ? "." + frac : "") + "p" + (exp < 0 ? "-" : "+") + Math.abs(exp);
    return upper ? s.toUpperCase() : s;
  }
  // one %[flags][width][.prec]conv directive for a float
  function cFloat(x, spec) {
    const { flags, width, conv } = spec;
    let prec = spec.prec;
    // a double never has more than 767 significant decimal digits, so %g output is the
    // same past that; any other precision bigger than a stage's output cap stops it
    if (prec > 800 && (conv === "g" || conv === "G") && flags.indexOf("#") < 0) prec = 800;
    else if (prec > G.PIPE_CAP) throw G.SIGPIPE;
    let s;
    if (conv === "a" || conv === "A") s = (x < 0 || Object.is(x, -0) ? "-" : "") + hexFloat(Math.abs(x), prec, conv === "A");
    else s = G.formatFloat(x, conv, prec, flags.indexOf("#") >= 0);
    if (s[0] !== "-") s = (flags.indexOf("+") >= 0 ? "+" : flags.indexOf(" ") >= 0 ? " " : "") + s;
    if (width != null && s.length < width) {
      if (flags.indexOf("-") >= 0) s = s + rep(" ", width - s.length);
      else if (flags.indexOf("0") >= 0 && isFinite(x)) {
        const m = /^([+ -]?(?:0[xX])?)/.exec(s);
        s = m[1] + rep("0", width - s.length) + s.slice(m[1].length);
      } else s = rep(" ", width - s.length) + s;
    }
    return s;
  }
  const fmtPct = (s) => s.replace(/%%/g, "%");

  /* ---------------------------------------------------------------- */
  /* numfmt                                                             */
  /* ---------------------------------------------------------------- */
  const SUFFIXES = "KMGTPEZYRQ";
  class NumErr { constructor(msg, status, tryHelp) { this.msg = msg; this.status = status == null ? 1 : status; this.tryHelp = tryHelp; } }
  function numfmtFn(ctx) {
    const r = ctx.getopt({
      short: "d:z",
      long: { debug: "debug", delimiter: "d", field: "field:", format: "format:", from: "from:", "from-unit": "from-unit:",
        grouping: "grouping", header: "header::", invalid: "invalid:", padding: "padding:", round: "round:", suffix: "suffix:",
        to: "to:", "to-unit": "to-unit:", "zero-terminated": "z" },
    });
    if (r.error) return ctx.usage(r.error);
    const o = r.opts;
    const argChoice = (opt, v, list) => {
      if (list.indexOf(v) >= 0) return v;
      const hits = list.filter((x) => x.startsWith(v));
      if (v && hits.length === 1) return hits[0];
      throw new NumErr("invalid argument " + Q(v) + " for " + Q("--" + opt) + "\nValid arguments are:\n" + list.map((x) => "  - " + Q(x) + "\n").join("").replace(/\n$/, ""), 1, true);
    };
    try {
      const from = o.from != null ? argChoice("from", o.from, ["none", "auto", "si", "iec", "iec-i"]) : "none";
      const to = o.to != null ? argChoice("to", o.to, ["none", "si", "iec", "iec-i"]) : "none";
      const roundM = o.round != null ? argChoice("round", o.round, ["up", "down", "from-zero", "towards-zero", "nearest"]) : "from-zero";
      const inval = o.invalid != null ? argChoice("invalid", o.invalid, ["abort", "fail", "warn", "ignore"]) : "abort";
      const unitSize = (v) => {
        // "K" is 1000 and "Ki" 1024, as GNU numfmt reads unit sizes
        const m = /^(\d+)(?:([KMGTPEZYRQ])(i?)B?)?$/.exec(v);
        if (!m || /^0+$/.test(m[1])) throw new NumErr("invalid unit size: " + Q(v));
        let n = Number(m[1]);
        if (m[2]) n *= Math.pow(m[3] ? 1024 : 1000, SUFFIXES.indexOf(m[2]) + 1);
        return n;
      };
      const fromUnit = o["from-unit"] != null ? unitSize(o["from-unit"]) : 1;
      const toUnit = o["to-unit"] != null ? unitSize(o["to-unit"]) : 1;
      let padding = 0, align = "right";
      if (o.padding != null) {
        const m = /^\s*([+-]?\d+)$/.exec(o.padding);
        if (!m || Number(m[1]) === 0) throw new NumErr("invalid padding value " + Q(o.padding));
        padding = Math.abs(Number(m[1]));
        if (Number(m[1]) < 0) align = "left";
      }
      let header = 0;
      if (o.header != null) {
        if (o.header === true || o.header === "") header = 1;
        else {
          const n = parseUInt(o.header);
          if (n === null || n === 0n) throw new NumErr("invalid header value " + Q(o.header));
          header = Number(n);
        }
      }
      let delim = null;
      if (o.d != null) {
        if ([...o.d].length > 1) throw new NumErr("the delimiter must be a single character");
        delim = o.d;
      }
      let fields = [[1, 1]];
      if (o.field != null) {
        try { fields = o.field === "-" ? [[1, Infinity]] : parseList(o.field, false, true); } catch (e) {
          if (e instanceof UsageErr) throw new NumErr(e.msg, 1, true);
          throw e;
        }
      }
      // --format
      let prefix = "", suffixFmt = "", userPrec = -1, zeroPad = 0, grouping = !!o.grouping;
      if (o.format != null) {
        const f = o.format;
        let i = 0, plen = 0;
        while (!(f[i] === "%" && f[i + 1] !== "%")) {
          if (i >= f.length) throw new NumErr("format " + Q(f) + " has no % directive");
          plen++;
          i += f[i] === "%" ? 2 : 1;
        }
        i++;
        let zero = false;
        for (;;) {
          const sp = /^ */.exec(f.slice(i))[0].length;
          i += sp;
          if (f[i] === "'") { grouping = true; i++; }
          else if (f[i] === "0") { zero = true; i++; }
          else if (!sp) break;
        }
        const wm = /^[+-]?\d+/.exec(f.slice(i));
        if (wm) {
          const pad = Number(wm[0]);
          if (pad !== 0) {
            if (pad < 0) { align = "left"; padding = -pad; }
            else if (zero) zeroPad = pad;
            else padding = pad;
          }
          i += wm[0].length;
        }
        if (i >= f.length) throw new NumErr("format " + Q(f) + " ends in %");
        if (f[i] === ".") {
          i++;
          if (f[i] === " " || f[i] === "\t" || f[i] === "+" || f[i] === "-") throw new NumErr("invalid precision in format " + Q(f));
          const pm = /^\d*/.exec(f.slice(i))[0];
          userPrec = pm ? Number(pm) : 0;
          i += pm.length;
        }
        if (f[i] !== "f") throw new NumErr("invalid format " + Q(f) + ", directive must be %[0]['][-][N][.][N]f");
        i++;
        const sufPos = i;
        for (; i < f.length; i += f[i] === "%" ? 2 : 1) {
          if (f[i] === "%" && f[i + 1] !== "%") throw new NumErr("format " + Q(f) + " has too many % directives");
        }
        prefix = f.slice(0, plen);
        suffixFmt = f.slice(sufPos);
      }
      const autoPad = padding === 0 && delim === null;
      const failCode = inval === "abort" ? 2 : 2;
      let anyInvalid = false;
      const report = (msg) => {
        if (inval === "ignore") return;
        if (inval === "abort") throw new NumErr(msg, 2);
        ctx.err("numfmt: " + msg + "\n");
      };
      const roundFn = (v) => {
        switch (roundM) {
          case "up": return Math.ceil(v);
          case "down": return Math.floor(v);
          case "towards-zero": return Math.trunc(v);
          case "nearest": return v < 0 ? Math.ceil(v - 0.5) : Math.floor(v + 0.5);
          default: return v < 0 ? Math.floor(v) === v ? v : Math.floor(v) : Math.ceil(v);
        }
      };
      const fixed = (v, prec) => {
        let s = G.formatFloat(v, "f", prec, false);
        if (zeroPad && s.length < zeroPad) {
          const neg = s[0] === "-";
          s = (neg ? "-" : "") + rep("0", zeroPad - s.length) + s.slice(neg ? 1 : 0);
        }
        return s;
      };
      const toHuman = (val, precision) => {
        if (to === "none") {
          const p10 = Math.pow(10, precision);
          val = roundFn(val * p10) / p10;
          return fixed(val, precision);
        }
        const base = to === "si" ? 1000 : 1024;
        let power = 0;
        while (Math.abs(val) >= base) { val /= base; power++; }
        let adj = 0;
        if (userPrec !== -1) adj = Math.min(power * 3, userPrec);
        else if (Math.abs(val) < 10) adj = 1;
        const p10 = Math.pow(10, adj);
        val = roundFn(val * p10) / p10;
        if (Math.abs(val) >= base) { val /= base; power++; }
        const showDot = val !== 0 && Math.abs(val) < 10 && power > 0;
        const prec = userPrec !== -1 ? Math.min(userPrec, power * 3) : showDot ? 1 : 0;
        let sfx = power ? (to === "si" && power === 1 ? "k" : SUFFIXES[power - 1]) : "";
        if (to === "iec-i" && power > 0) sfx += "i";
        return fixed(val, prec) + sfx;
      };
      const gFmt = (v) => G.formatFloat(v, "g", 6, false);
      const parseNumber = (str) => {
        // simple_strtod_human
        const m = /^(-?)(\d*)(?:\.(\d*))?/.exec(str);
        let intDigits = m[2], fracDigits = m[3];
        if (!intDigits && fracDigits === undefined) return { err: "invalid number: " + Q(str) };
        if (fracDigits !== undefined && fracDigits === "") return { err: "invalid number: " + Q(str) };
        if (intDigits.replace(/^0+/, "").length > 27) return { err: "value too large to be converted: " + Q(str) };
        let val = Number((intDigits || "0") + (fracDigits !== undefined ? "." + fracDigits : ""));
        if (m[1] && val !== 0) val = -val;
        let precision = fracDigits !== undefined ? fracDigits.length : 0;
        let rest = str.slice(m[0].length);
        if (rest) {
          rest = rest.replace(/^[ \t]+/, "");
          const c = rest[0];
          if (!c || SUFFIXES.indexOf(c.toUpperCase()) < 0 || (c !== "k" && c === c.toLowerCase() && c.toUpperCase() !== c)) {
            if (!c || SUFFIXES.indexOf(c) < 0 && c !== "k") return { err: "invalid suffix in input: " + Q(str) };
          }
          if (from === "none") return { err: "rejecting suffix in input: " + Q(str) + " (consider using --from)" };
          const power = SUFFIXES.indexOf(c.toUpperCase()) + 1;
          rest = rest.slice(1);
          let base = from === "iec" || from === "iec-i" ? 1024 : 1000;
          if (from === "auto" && rest[0] === "i") { base = 1024; rest = rest.slice(1); }
          if (from === "iec-i") {
            if (rest[0] === "i") rest = rest.slice(1);
            else return { err: "missing 'i' suffix in input: " + Q(str) + " (e.g Ki/Mi/Gi)" };
          }
          precision = 0;
          val *= Math.pow(base, power);
          if (rest) return { err: "invalid suffix in input " + Q(str) + ": " + Q(rest) };
        }
        return { val, precision };
      };
      const processField = (text, field) => {
        const inc = fields.some(([lo, hi]) => field >= lo && field <= hi);
        if (!inc) return { out: text, ok: true };
        let t = text;
        if (o.suffix != null && t.length > o.suffix.length && t.endsWith(o.suffix)) t = t.slice(0, t.length - o.suffix.length);
        let p = 0;
        while (p < t.length && isBlank(t[p])) p++;
        let pad = padding;
        if (autoPad) pad = p > 0 || field > 1 ? t.length : 0;
        const r2 = parseNumber(t.slice(p));
        if (r2.err) { report(r2.err); return { out: t, ok: false }; }
        let val = r2.val;
        if (fromUnit !== 1 || toUnit !== 1) val = (val * fromUnit) / toUnit;
        const precUsed = userPrec === -1 ? r2.precision : userPrec;
        const x = val === 0 ? 0 : Math.floor(Math.log10(Math.abs(val)) + 1e-12);
        if (to === "none" && Math.max(0, x) + precUsed > 18) {
          report(precUsed ? "value/precision too large to be printed: '" + gFmt(val) + "/" + precUsed + "' (consider using --to)" :
            "value too large to be printed: '" + gFmt(val) + "' (consider using --to)");
          return { out: t, ok: false };
        }
        if (x > 26) { report("value too large to be printed: '" + gFmt(val) + "' (cannot handle values > 999Q)"); return { out: t, ok: false }; }
        let buf = toHuman(val, precUsed);
        if (o.suffix != null) buf += o.suffix;
        if (pad && buf.length < pad) buf = align === "left" ? buf + rep(" ", pad - buf.length) : rep(" ", pad - buf.length) + buf;
        return { out: prefix + buf + suffixFmt, ok: true };
      };
      const processLine = (line) => {
        let out = "", field = 0, ok = true, i = 0;
        const sepc = (c) => c === " " || c === "\t" || c === "\n";
        for (;;) {
          field++;
          const start = i;
          if (delim !== null) { if (line[i] !== delim) while (i < line.length && line[i] !== delim) i++; }
          else { while (i < line.length && sepc(line[i])) i++; while (i < line.length && !sepc(line[i])) i++; }
          const text = line.slice(start, i);
          const res = processField(text, field);
          if (!res.ok) ok = false;
          out += res.out;
          if (i < line.length) { out += delim !== null ? delim : " "; i++; }
          else break;
        }
        return { out, ok };
      };
      const eol = o.z ? "\0" : "\n";
      let status = 0;
      const input = r.rest.length ? "" : toText(ctx.stdin);
      const lines = r.rest.length ? r.rest : splitRecs(input, eol);
      // like GNU, a last line without its delimiter is written without one
      const lastEol = (k) => (r.rest.length || k < lines.length - 1 || input.endsWith(eol) ? eol : "");
      let hdr = r.rest.length ? 0 : header;
      for (let k = 0; k < lines.length; k++) {
        const line = lines[k];
        if (hdr > 0) { hdr--; ctx.out(line + lastEol(k)); continue; }
        const res = processLine(line);
        ctx.out(res.out + lastEol(k));
        if (!res.ok) anyInvalid = true;
      }
      if (anyInvalid && inval === "fail") status = failCode;
      return status;
    } catch (e) {
      if (e instanceof NumErr) {
        ctx.err("numfmt: " + e.msg + "\n");
        if (e.tryHelp) ctx.err("Try 'numfmt --help' for more information.\n");
        return e.status;
      }
      throw e;
    }
  }
  reg("numfmt", {
    summary: "convert numbers from/to human-readable strings",
    usage: "numfmt [OPTION]... [NUMBER]...",
    flags: {
      "--debug": "print warnings about invalid input (accepted)",
      "-d X": "use X instead of whitespace for field delimiter", "--delimiter=X": "use X instead of whitespace for field delimiter",
      "--field=FIELDS": "replace the numbers in these input fields (default=1)",
      "--format=FORMAT": "use printf style floating-point FORMAT, like %.2f or %10f",
      "--from=UNIT": "auto-scale input numbers to UNITs (none, auto, si, iec, iec-i)",
      "--from-unit=N": "specify the input unit size (instead of the default 1)",
      "--grouping": "use locale-defined grouping of digits (none in C.UTF-8)",
      "--header[=N]": "print (without converting) the first N header lines; N defaults to 1",
      "--invalid=MODE": "failure mode for invalid numbers: abort (default), fail, warn, ignore",
      "--padding=N": "pad the output to N characters; positive N right-aligns, negative N left-aligns",
      "--round=METHOD": "use METHOD for rounding when scaling: up, down, from-zero (default), towards-zero, nearest",
      "--suffix=SUFFIX": "add SUFFIX to output numbers, and accept optional SUFFIX in input numbers",
      "--to=UNIT": "auto-scale output numbers to UNITs (none, si, iec, iec-i)",
      "--to-unit=N": "the output unit size (instead of the default 1)",
      "-z": "line delimiter is NUL, not newline", "--zero-terminated": "line delimiter is NUL, not newline",
    },
    description: ["Reformat NUMBER(s), or the numbers from standard input if none are specified.",
      "UNIT options: none (no scaling, suffixes rejected), auto (1K = 1000, 1Ki = 1024), si (1K = 1000, 1M = 1000000), iec (1K = 1024, 1M = 1048576), iec-i (1Ki = 1024).",
      "Exit status is 0 if all input numbers were successfully converted; with --invalid=abort (the default) numfmt stops at the first bad number with status 2."],
    examples: [["numfmt --to=iec 1048576", "1.0M"], ["numfmt --from=si 1.5M", "1500000"], ["ls -l | numfmt --header --field=5 --to=iec", "human-readable sizes in a listing"]],
    seeAlso: ["du", "df"],
    fn: numfmtFn,
  });

  /* ---------------------------------------------------------------- */
  /* seq                                                                */
  /* ---------------------------------------------------------------- */
  function seqScan(arg) {
    // like seq's scan_arg: value, width, precision (Infinity = use %Lg)
    const t = strtold(arg);
    if (!t.ok || t.len !== arg.length) return { err: "invalid floating point argument: " + Q(arg) };
    if (Number.isNaN(t.v)) return { err: "invalid " + Q("not-a-number") + " argument: " + Q(arg) };
    const ret = { value: t.v, width: arg.length, precision: Infinity };
    if (!/[xX]/.test(arg) && !isFinite(t.v)) ret.precision = 0;
    else if (!/[xX]/.test(arg)) {
      const dp = arg.indexOf(".");
      const epos = arg.search(/[eE]/);
      if (dp < 0) ret.precision = 0;
      else {
        const fl = (epos >= 0 ? arg.slice(dp + 1, epos) : arg.slice(dp + 1)).length;
        ret.precision = fl;
        ret.width += fl === 0 ? -1 : dp === 0 || !isDigit(arg[dp - 1]) ? 1 : 0;
      }
      if (epos >= 0) {
        let exponent = parseInt(arg.slice(epos + 1), 10) || 0;
        ret.precision += exponent < 0 ? -exponent : -Math.min(ret.precision, exponent);
        ret.width -= arg.length - epos;
        if (exponent < 0) {
          if (dp >= 0) { if (epos === dp + 1) ret.width++; } else ret.width++;
          exponent = -exponent;
        } else {
          if (dp >= 0 && ret.precision === 0 && arg.slice(dp + 1, epos).length) ret.width--;
          if (epos === dp + 1) ret.width++;
          exponent = -Math.min(ret.precision, 0);
        }
        ret.width += exponent;
      }
    }
    return ret;
  }
  reg("seq", {
    summary: "print a sequence of numbers",
    usage: "seq [OPTION]... LAST\n       seq [OPTION]... FIRST LAST\n       seq [OPTION]... FIRST INCREMENT LAST",
    flags: {
      "-f FORMAT": "use printf style floating-point FORMAT", "--format=FORMAT": "use printf style floating-point FORMAT",
      "-s STRING": "use STRING to separate numbers (default: \\n)", "--separator=STRING": "use STRING to separate numbers (default: \\n)",
      "-w": "equalize width by padding with leading zeroes", "--equal-width": "equalize width by padding with leading zeroes",
    },
    description: ["Print numbers from FIRST to LAST, in steps of INCREMENT. If FIRST or INCREMENT is omitted, it defaults to 1. An omitted INCREMENT defaults to 1 even when LAST is smaller than FIRST, so nothing is printed.",
      "FORMAT must be suitable for printing one argument of type 'double'; it defaults to %.PRECf if FIRST, INCREMENT, and LAST are all fixed point decimal numbers with maximum precision PREC, and to %g otherwise."],
    examples: [["seq 5", "1 to 5"], ["seq 0 0.5 2", "0.0 0.5 1.0 1.5 2.0"], ["seq -w 8 10", "08 09 10"], ["seq -s, 1 5", "1,2,3,4,5"]],
    seeAlso: ["printf", "shuf"],
    fn(ctx) {
      const args = ctx.args;
      let fmt = null, sep = "\n", eq = false, i = 0;
      const longs = { format: "f", separator: "s", "equal-width": "w" };
      for (; i < args.length; i++) {
        const a = args[i];
        if (a === "--") { i++; break; }
        if (a[0] !== "-" || a === "-" || a[1] === "." || isDigit(a[1])) break;
        if (a.startsWith("--")) {
          const eqp = a.indexOf("=");
          const nm = eqp >= 0 ? a.slice(2, eqp) : a.slice(2);
          const hits = Object.keys(longs).filter((k) => k.startsWith(nm));
          if (!nm || !hits.length) return ctx.usage("unrecognized option '" + a + "'");
          if (hits.length > 1 && !longs[nm]) return ctx.usage("option '" + a.split("=")[0] + "' is ambiguous; possibilities:" + hits.map((h) => " '--" + h + "'").join(""));
          const key = longs[longs[nm] ? nm : hits[0]], full = longs[nm] ? nm : hits[0];
          if (key === "w") { if (eqp >= 0) return ctx.usage("option '--" + full + "' doesn't allow an argument"); eq = true; continue; }
          let v;
          if (eqp >= 0) v = a.slice(eqp + 1);
          else if (i + 1 < args.length) v = args[++i];
          else return ctx.usage("option '--" + full + "' requires an argument");
          if (key === "f") fmt = v; else sep = v;
          continue;
        }
        let j = 1;
        for (; j < a.length; j++) {
          const c = a[j];
          if (c === "w") { eq = true; continue; }
          if (c === "f" || c === "s") {
            let v = a.slice(j + 1);
            if (!v) { if (i + 1 < args.length) v = args[++i]; else return ctx.usage("option requires an argument -- '" + c + "'"); }
            if (c === "f") fmt = v; else sep = v;
            break;
          }
          return ctx.usage("invalid option -- '" + c + "'");
        }
      }
      const ops = args.slice(i);
      if (!ops.length) return ctx.usage("missing operand");
      if (ops.length > 3) return ctx.usage("extra operand " + Q(ops[3]));
      let layout = null;
      if (fmt !== null) {
        let k = 0, plen = 0;
        while (!(fmt[k] === "%" && fmt[k + 1] !== "%")) {
          if (k >= fmt.length) { ctx.err("seq: format " + Q(fmt) + " has no % directive\n"); return 1; }
          plen++;
          k += fmt[k] === "%" ? 2 : 1;
        }
        const m = /^%([-+#0 ']*)(\d*)(?:\.(\d*))?(L?)(.?)/.exec(fmt.slice(k));
        if (!m[5]) { ctx.err("seq: format " + Q(fmt) + " ends in %\n"); return 1; }
        if ("efgaEFGA".indexOf(m[5]) < 0) { ctx.err("seq: format " + Q(fmt) + " has unknown %" + m[5] + " directive\n"); return 1; }
        const rest = fmt.slice(k + m[0].length);
        for (let q = 0; q < rest.length; q += rest[q] === "%" ? 2 : 1) {
          if (rest[q] === "%" && rest[q + 1] !== "%") { ctx.err("seq: format " + Q(fmt) + " has too many % directives\n"); return 1; }
        }
        layout = { prefix: fmtPct(fmt.slice(0, k)), suffix: fmtPct(rest),
          spec: { flags: m[1], width: m[2] ? Number(m[2]) : null, prec: m[3] != null ? Number(m[3] || 0) : null, conv: m[5] } };
        if (eq) return ctx.usage("format string may not be specified when printing equal width strings");
      }
      const scanned = [];
      for (const a of ops) {
        const s = seqScan(a);
        if (s.err) return ctx.usage(s.err);
        scanned.push(s);
      }
      const ONE = { value: 1, width: 1, precision: 0 };
      const first = ops.length > 1 ? scanned[0] : ONE;
      const step = ops.length === 3 ? scanned[1] : ONE;
      const last = scanned[scanned.length - 1];
      if (step.value === 0) return ctx.usage("invalid Zero increment value: " + Q(ops[1]));
      // integers: exact BigInt path
      const intRe = /^[+-]?\d+$/;
      if (!layout && ops.every((a) => intRe.test(a))) {
        const F = ops.length > 1 ? BigInt(ops[0]) : 1n, S = ops.length === 3 ? BigInt(ops[1]) : 1n, L = BigInt(ops[ops.length - 1]);
        let width = 0;
        if (eq) width = Math.max(first.width, last.width);
        const pad = (v) => {
          let s = (v < 0n ? -v : v).toString();
          const neg = v < 0n;
          if (width && s.length + (neg ? 1 : 0) < width) s = rep("0", width - s.length - (neg ? 1 : 0)) + s;
          return (neg ? "-" : "") + s;
        };
        if (S > 0n ? F > L : F < L) return 0;
        let out = "", x = F, firstOut = true;
        for (;;) {
          out += (firstOut ? "" : sep) + pad(x);
          firstOut = false;
          if (out.length > 65536) { ctx.out(out); out = ""; }
          x += S;
          if (S > 0n ? x > L : x < L) break;
        }
        ctx.out(out + "\n");
        return 0;
      }
      let format;
      if (layout) format = (v) => layout.prefix + cFloat(v, layout.spec) + layout.suffix;
      else {
        const prec = Math.max(first.precision, step.precision);
        if (prec !== Infinity && last.precision !== Infinity) {
          if (eq) {
            let fw = first.width + (prec - first.precision);
            let lw = last.width + (prec - last.precision);
            if (last.precision && prec === 0) lw--;
            if (last.precision === 0 && prec) lw++;
            if (first.precision === 0 && prec) fw++;
            const w = Math.max(fw, lw);
            format = (v) => cFloat(v, { flags: "0", width: w, prec, conv: "f" });
          } else format = (v) => G.formatFloat(v, "f", prec, false);
        } else format = (v) => G.formatFloat(v, "g", null, false);
      }
      const F = first.value, S = step.value, L = last.value;
      if (S < 0 ? F < L : L < F) return 0;
      const strip = (s) => (layout ? s.slice(layout.prefix.length, s.length - layout.suffix.length) : s);
      let out = "", x = F, n = 1;
      for (;;) {
        const x0 = x;
        out += format(x);
        if (out.length > 65536) { ctx.out(out); out = ""; }
        x = F + n * S;
        n++;
        if (S < 0 ? x < L : L < x) {
          const xs = strip(format(x));
          const t = strtold(xs);
          if (!(t.ok && t.v === L && xs !== strip(format(x0)))) break;
        }
        out += sep;
      }
      ctx.out(out + "\n");
      return 0;
    },
  });

  /* ---------------------------------------------------------------- */
  /* factor                                                             */
  /* ---------------------------------------------------------------- */
  function modpow(b, e, m) {
    let r = 1n;
    b %= m;
    while (e > 0n) { if (e & 1n) r = (r * b) % m; b = (b * b) % m; e >>= 1n; }
    return r;
  }
  function isPrime(n) {
    if (n < 2n) return false;
    for (const p of [2n, 3n, 5n, 7n, 11n, 13n, 17n, 19n, 23n, 29n, 31n, 37n, 41n, 43n, 47n]) {
      if (n === p) return true;
      if (n % p === 0n) return false;
    }
    let d = n - 1n, s = 0;
    while (!(d & 1n)) { d >>= 1n; s++; }
    for (const a of [2n, 3n, 5n, 7n, 11n, 13n, 17n, 19n, 23n, 29n, 31n, 37n, 41n, 43n, 47n, 53n, 59n, 61n, 67n, 71n]) {
      let x = modpow(a, d, n);
      if (x === 1n || x === n - 1n) continue;
      let comp = true;
      for (let r = 1; r < s; r++) {
        x = (x * x) % n;
        if (x === n - 1n) { comp = false; break; }
      }
      if (comp) return false;
    }
    return true;
  }
  const gcd = (a, b) => { while (b) { const t = a % b; a = b; b = t; } return a; };
  class TooHard {}
  function rho(n, budget) {
    if (!(n & 1n)) return 2n;
    for (let c = 1n; c < 50n; c++) {
      let y = 2n, x = 2n, g = 1n, q = 1n, ys = 2n;
      const m = 128;
      let r = 1;
      const f = (v) => (v * v + c) % n;
      do {
        x = y;
        for (let i = 0; i < r; i++) y = f(y);
        let k = 0;
        do {
          ys = y;
          for (let i = 0; i < Math.min(m, r - k); i++) { y = f(y); q = (q * (x > y ? x - y : y - x)) % n; }
          g = gcd(q, n);
          k += m;
          budget.left -= m;
          if (budget.left < 0) throw new TooHard();
        } while (k < r && g === 1n);
        r *= 2;
      } while (g === 1n);
      if (g === n) {
        do { ys = f(ys); g = gcd(x > ys ? x - ys : ys - x, n); } while (g === 1n);
      }
      if (g !== n) return g;
    }
    throw new TooHard();
  }
  function factorize(n, budget) {
    const out = [];
    if (n < 2n) return out;
    for (const p of [2n, 3n, 5n]) while (n % p === 0n) { out.push(p); n /= p; }
    const wheel = [4n, 2n, 4n, 2n, 4n, 6n, 2n, 6n];
    let p = 7n, w = 0;
    while (p * p <= n && p < 50000n) {
      while (n % p === 0n) { out.push(p); n /= p; }
      p += wheel[w++ & 7];
    }
    const stack = n > 1n ? [n] : [];
    while (stack.length) {
      const m = stack.pop();
      if (m === 1n) continue;
      if (p * p > m || isPrime(m)) { out.push(m); continue; }
      const d = rho(m, budget);
      stack.push(d, m / d);
    }
    return out.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  }
  reg("factor", {
    summary: "factor numbers",
    usage: "factor [OPTION]... [NUMBER]...",
    flags: { "-h": "print repeated factors in form p^e unless e is 1", "--exponents": "print repeated factors in form p^e unless e is 1" },
    description: ["Print the prime factors of each specified integer NUMBER. If none are specified on the command line, read them from standard input."],
    examples: [["factor 360", "360: 2 2 2 3 3 5"], ["factor -h 360", "360: 2^3 3^2 5"]],
    seeAlso: ["seq"],
    fn(ctx) {
      const r = ctx.getopt({ short: "h", long: { exponents: "h" } });
      if (r.error) return ctx.usage(r.error);
      // GNU factor splits standard input at spaces, tabs and newlines only
      const nums = r.rest.length ? r.rest : toText(ctx.stdin).split(/[ \t\n]+/).filter((t) => t !== "");
      let status = 0;
      for (const tok of nums) {
        const m = /^[ \t\n\v\f\r]*\+?(\d+)$/.exec(tok);
        if (!m) { ctx.err("factor: " + Q(tok) + " is not a valid positive integer\n"); status = 1; continue; }
        const n = BigInt(m[1]);
        let fs;
        try { fs = factorize(n, { left: 1e6 }); } catch (e) {
          if (!(e instanceof TooHard)) throw e;
          ctx.err("factor: sandbox: " + n + " is too hard to factor here\n");
          status = 1;
          continue;
        }
        let s = n + ":";
        if (r.opts.h) {
          for (let i = 0; i < fs.length;) {
            let j = i;
            while (j < fs.length && fs[j] === fs[i]) j++;
            s += " " + fs[i] + (j - i > 1 ? "^" + (j - i) : "");
            i = j;
          }
        } else for (const f of fs) s += " " + f;
        ctx.out(s + "\n");
      }
      return status;
    },
  });

  /* ---------------------------------------------------------------- */
  /* tee                                                                */
  /* ---------------------------------------------------------------- */
  reg("tee", {
    summary: "read from standard input and write to standard output and files",
    usage: "tee [OPTION]... [FILE]...",
    flags: {
      "-a": "append to the given FILEs, do not overwrite", "--append": "append to the given FILEs, do not overwrite",
      "-i": "ignore interrupt signals", "--ignore-interrupts": "ignore interrupt signals",
      "-p": "operate in a more appropriate MODE with pipes",
      "--output-error[=MODE]": "set behavior on write error: warn, warn-nopipe, exit, exit-nopipe",
    },
    description: ["Copy standard input to each FILE, and also to standard output."],
    examples: [["ls | tee list.txt", "see the listing and save it"], ["echo line | tee -a log.txt", "append to a file and show it"]],
    seeAlso: ["cat"],
    fn(ctx) {
      const r = ctx.getopt({ short: "aip", long: { append: "a", "ignore-interrupts": "i", "output-error": "output-error::" } });
      if (r.error) return ctx.usage(r.error);
      const oe = r.opts["output-error"];
      if (typeof oe === "string" && oe !== "") {
        const all = ["warn", "warn-nopipe", "exit", "exit-nopipe"];
        if (all.indexOf(oe) < 0 && all.filter((x) => x.startsWith(oe)).length !== 1) {
          ctx.err("tee: invalid argument " + Q(oe) + " for " + Q("--output-error") + "\nValid arguments are:\n" + all.map((x) => "  - " + Q(x) + "\n").join(""));
          return ctx.usage(null);
        }
      }
      let status = 0;
      const ok = [];
      const seen = new Set();
      for (const f of r.rest) {
        try {
          const key = ctx.fs.abs(f);
          if (!seen.has(key) || r.opts.a) ctx.fs.write(f, "", { append: !!r.opts.a });
          seen.add(key);
          ok.push(f);
        } catch (e) { status = errFile(ctx, e, f); }
      }
      const data = ctx.stdin;
      const done = new Set();
      for (const f of ok) {
        const key = ctx.fs.abs(f);
        if (done.has(key) && !r.opts.a) continue;
        done.add(key);
        try { ctx.fs.write(f, data, { append: true }); } catch (e) { status = errFile(ctx, e, f); }
      }
      ctx.out(data);
      return status;
    },
  });

})();
