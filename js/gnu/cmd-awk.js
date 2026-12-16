/* Carino Learn — GNU awk (gawk) for the GNU terminal sandbox.
   A real AWK interpreter: lexer, recursive-descent parser and a tree-walking
   evaluator that follows gawk 5.4 (Fedora) as closely as a browser allows:
   patterns and ranges, BEGIN/END/BEGINFILE/ENDFILE, fields and $0
   rebuilding, FS/OFS/RS (paragraph and regex RS), FPAT, FIELDWIDTHS, CSV
   mode, string/number duality (strnum), associative arrays listed in gawk's
   own hash order, user functions, getline in all its forms, output
   redirection to files and pipes (through the sandbox shell), printf, and
   the gawk built-in functions. Registers `gawk` and `awk`.
   Regular expressions are POSIX EREs translated to JavaScript RegExps, with
   leftmost-longest matching for alternations. */
(() => {
  "use strict";
  const G = window.GNUSH;
  if (!G || !G.register) return;

  const VERSION = "5.4.1";

  /* ================================================================ */
  /* Errors and control flow                                            */
  /* ================================================================ */
  class AwkSyntax { constructor(lines) { this.lines = lines; } }
  class AwkFatal { constructor(msg, noLoc) { this.msg = msg; this.noLoc = !!noLoc; } }
  class AwkUsage { constructor(msg, status) { this.msg = msg; this.status = status; } }
  const BREAK = { k: "break" }, CONTINUE = { k: "continue" }, NEXT = { k: "next" }, NEXTFILE = { k: "nextfile" };
  class ExitX { constructor(code) { this.code = code; } }
  class ReturnX { constructor(v) { this.v = v; } }

  /* ================================================================ */
  /* Values                                                             */
  /* ================================================================ */
  // strnum: a string from input that looks like a number
  class SN { constructor(s, n) { this.s = s; this.n = n; } }
  class RegexVal { constructor(src) { this.src = src; } }   // typed regexp @/re/

  const NUM_FULL = /^[ \t\n\r\f\v]*[-+]?(?:\d+\.?\d*(?:[eE][-+]?\d+)?|\.\d+(?:[eE][-+]?\d+)?)[ \t\n\r\f\v]*$/;
  const NUM_PREFIX = /^[ \t\n\r\f\v]*([-+]?(?:\d+\.?\d*(?:[eE][-+]?\d+)?|\.\d+(?:[eE][-+]?\d+)?))/;
  const MAGIC = /^[-+](inf|nan)$/i;
  const negNaN = (() => { const d = new DataView(new ArrayBuffer(8)); d.setUint32(0, 0xfff80000); d.setUint32(4, 0); return d.getFloat64(0); })();

  let nonDecimal = false;   // -n / --non-decimal-data (set per run)
  function looksNum(s) {
    if (NUM_FULL.test(s)) return true;
    if (MAGIC.test(s)) return true;
    if (nonDecimal && /^[ \t]*[-+]?0[xX][0-9a-fA-F]+[ \t]*$/.test(s)) return true;
    return false;
  }
  function strToNum(s) {
    if (s.length === 4 && MAGIC.test(s)) {
      const neg = s[0] === "-";
      if (/nan/i.test(s)) return neg ? negNaN : NaN;
      return neg ? -Infinity : Infinity;
    }
    if (nonDecimal) {
      const h = /^[ \t]*([-+]?)0[xX]([0-9a-fA-F]+)/.exec(s);
      if (h) return (h[1] === "-" ? -1 : 1) * parseInt(h[2], 16);
      const o = /^[ \t]*([-+]?)0([0-7]+)(?![.\deE89])/.exec(s);
      if (o) return (o[1] === "-" ? -1 : 1) * parseInt(o[2], 8);
    }
    const m = NUM_PREFIX.exec(s);
    return m ? parseFloat(m[1]) : 0;
  }
  function mkInput(s) { return looksNum(s) ? new SN(s, strToNum(s)) : s; }
  function isNumish(v) { return typeof v === "number" || v instanceof SN || v === undefined; }

  const NANDV = new DataView(new ArrayBuffer(8));
  function isNegNaN(x) { NANDV.setFloat64(0, x); return (NANDV.getUint32(0) >>> 31) === 1; }
  // flip the sign bit (JavaScript's unary minus may not do it for NaN)
  function negate(x) {
    if (x === x) return -x;
    NANDV.setFloat64(0, x);
    NANDV.setUint32(0, NANDV.getUint32(0) ^ 0x80000000);
    return NANDV.getFloat64(0);
  }
  // gawk prints special values as -inf +inf -nan +nan. A fresh NaN from an
  // invalid operation is negative on x86, so arithmetic that creates a NaN
  // returns negNaN here.
  function special(x) {
    if (x !== x) return isNegNaN(x) ? "-nan" : "+nan";
    return x > 0 ? "+inf" : "-inf";
  }
  function intStr(n) { return BigInt(n).toString(); }

  /* ================================================================ */
  /* printf engine (gawk's format_tree)                                 */
  /* ================================================================ */
  function fmtFloat(x, conv, prec) { return G.formatFloat(x, conv, prec, false); }
  function padTo(s, width, left, zero) {
    if (width == null || s.length >= width) return s;
    if (left) return s + " ".repeat(width - s.length);
    if (zero) {
      const m = /^([+-]|0[xX])?/.exec(s);
      const sign = m[0] || "";
      return sign + "0".repeat(width - s.length) + s.slice(sign.length);
    }
    return " ".repeat(width - s.length) + s;
  }
  function charLen(s) { let n = 0; for (const _ of s) n++; return n; }
  function charSlice(s, a, b) { return Array.from(s).slice(a, b).join(""); }

  // returns the formatted string, or throws AwkFatal for missing arguments
  function formatTree(it, fmt, args) {
    let out = "";
    let ai = 0;
    const ran = (pos) => {
      throw new AwkFatal("not enough arguments to satisfy format string\n\t`" + fmt + "'\n\t" + " ".repeat(pos + 1) + "^ ran out for this one");
    };
    for (let i = 0; i < fmt.length; i++) {
      const c = fmt[i];
      if (c !== "%") { out += c; continue; }
      const start = i;
      i++;
      if (i >= fmt.length) { out += "%"; break; }
      let left = false, plus = false, space = false, alt = false, zero = false;
      let width = null, prec = null, argIdx = null;
      // positional %N$
      let m = /^(\d+)\$/.exec(fmt.slice(i));
      if (m) { argIdx = parseInt(m[1], 10) - 1; i += m[0].length; }
      for (; i < fmt.length; i++) {
        const f = fmt[i];
        if (f === "-") left = true;
        else if (f === "+") plus = true;
        else if (f === " ") space = true;
        else if (f === "#") alt = true;
        else if (f === "0") zero = true;
        else if (f === "'") { /* thousands grouping: none in the C locale */ }
        else break;
      }
      const nextArg = () => {
        if (argIdx != null) { if (argIdx >= args.length) ran(start); return args[argIdx]; }
        if (ai >= args.length) ran(start);
        return args[ai++];
      };
      if (fmt[i] === "*") {
        width = Math.trunc(it.toNum(nextArg(i)));
        if (width < 0) { left = true; width = -width; }
        i++;
      } else if ((m = /^\d+/.exec(fmt.slice(i)))) { width = parseInt(m[0], 10); i += m[0].length; }
      if (fmt[i] === ".") {
        i++;
        if (fmt[i] === "*") { prec = Math.trunc(it.toNum(nextArg(i))); if (prec < 0) prec = null; i++; }
        else if ((m = /^\d+/.exec(fmt.slice(i)))) { prec = parseInt(m[0], 10); i += m[0].length; }
        else prec = 0;
      }
      // length modifiers are accepted and ignored
      while (/[hlLqjzt]/.test(fmt[i] || "")) i++;
      const conv = fmt[i];
      if (conv === undefined) { out += fmt.slice(start); break; }
      if (conv === "%") { out += "%"; continue; }
      if (!/[cdiouxXeEfFgGsa]/.test(conv)) { out += fmt.slice(start, i + 1); continue; }
      const arg = nextArg(i);
      let s;
      if (conv === "s") {
        s = it.toOutStr(arg);
        if (prec != null) s = charSlice(s, 0, prec);
        const len = charLen(s);
        if (width != null && len < width) s = left ? s + " ".repeat(width - len) : " ".repeat(width - len) + s;
        out += s;
        continue;
      }
      if (conv === "c") {
        if (typeof arg === "number" || (arg instanceof SN)) {
          const n = Math.trunc(it.toNum(arg));
          s = n >= 0 && n <= 0x10ffff ? String.fromCodePoint(n) : String.fromCharCode(n & 255);
        } else {
          const str = it.toStr(arg);
          s = str === "" ? "\0" : String.fromCodePoint(str.codePointAt(0));
        }
        const len = charLen(s);
        if (width != null && len < width) s = left ? s + " ".repeat(width - len) : " ".repeat(width - len) + s;
        out += s;
        continue;
      }
      const x = it.toNum(arg);
      if (!isFinite(x)) {
        s = special(x);
        if (/[EFGX]/.test(conv)) s = s.toUpperCase();
        out += padTo(s, width, left, false);
        continue;
      }
      if (/[di]/.test(conv)) {
        const v = BigInt(Math.trunc(x));
        let digits = (v < 0n ? -v : v).toString();
        if (prec != null) { if (prec === 0 && v === 0n) digits = ""; digits = digits.padStart(prec, "0"); }
        const sign = v < 0n ? "-" : plus ? "+" : space ? " " : "";
        s = sign + digits;
        out += padTo(s, width, left, zero && prec == null);
        continue;
      }
      if (/[ouxX]/.test(conv) && (x >= 2 ** 64 || x < -(2 ** 63))) {
        // too big for an unsigned 64-bit integer: gawk falls back to %g
        out += padTo(G.formatFloat(x, "g", prec == null ? 6 : prec, alt), width, left, zero && prec == null);
        continue;
      }
      if (/[ouxX]/.test(conv)) {
        let v = BigInt(Math.trunc(x));
        if (v < 0n) v = BigInt.asUintN(64, v);
        let digits = v.toString(conv === "o" ? 8 : conv === "u" ? 10 : 16);
        if (conv === "X") digits = digits.toUpperCase();
        if (prec != null) { if (prec === 0 && v === 0n) digits = ""; digits = digits.padStart(prec, "0"); }
        if (alt && conv === "o" && digits[0] !== "0") digits = "0" + digits;
        if (alt && (conv === "x" || conv === "X") && v !== 0n) digits = (conv === "x" ? "0x" : "0X") + digits;
        out += padTo(digits, width, left, zero && prec == null);
        continue;
      }
      if (conv === "a") {
        s = x.toString(16);
        out += padTo(s, width, left, zero);
        continue;
      }
      s = G.formatFloat(x, conv, prec == null ? 6 : prec, alt);
      if (s[0] !== "-") { if (plus) s = "+" + s; else if (space) s = " " + s; }
      out += padTo(s, width, left, zero);
    }
    return out;
  }

  /* ================================================================ */
  /* Regular expressions: POSIX ERE (gawk dialect) -> JavaScript         */
  /* ================================================================ */
  // Classes as in the C.UTF-8 locale: letters, punctuation and so on outside ASCII count too
  // (the regexps are compiled with the "u" flag, so \p{...} works and "." is one character).
  const CLS = {
    alpha: "a-zA-Z\\p{L}", digit: "0-9", alnum: "a-zA-Z0-9\\p{L}", upper: "A-Z\\p{Lu}", lower: "a-z\\p{Ll}",
    space: " \\t\\n\\r\\f\\v", blank: " \\t", punct: "!-\\/:-@\\[-`{-~\\p{P}\\p{S}", xdigit: "0-9A-Fa-f",
    cntrl: "\\x00-\\x1f\\x7f-\\x9f", print: "\\x20-\\x7e\\p{L}\\p{M}\\p{N}\\p{P}\\p{S}\\p{Zs}",
    graph: "\\x21-\\x7e\\p{L}\\p{M}\\p{N}\\p{P}\\p{S}",
  };
  const JS_SPECIAL = /[.*+?^${}()|[\]\\\/]/;
  const escChar = (c) => (JS_SPECIAL.test(c) ? "\\" + c : c);   // outside brackets ("\\-" is invalid with the u flag)
  const classChar = (c) => (/[\]\[\\^-]/.test(c) ? "\\" + c : c);

  // Returns { src, alt (has alternation), ctx (end-context sensitive) }.
  // warn(msg) is called for unknown escapes; throws AwkFatal for bad regexps.
  function translateEre(re, warn) {
    let out = "";
    let alt = false, ctx = false;
    let depth = 0;
    let canRepeat = false;   // something before that a quantifier can apply to
    const bad = (m) => { throw new AwkFatal(m + ": /" + re + "/"); };
    for (let i = 0; i < re.length; i++) {
      const c = re[i];
      if (c === "\\") {
        i++;
        if (i >= re.length) bad("Trailing backslash");
        const n = re[i];
        let piece = null;
        switch (n) {
          case "n": piece = "\\n"; break;
          case "t": piece = "\\t"; break;
          case "r": piece = "\\r"; break;
          case "f": piece = "\\f"; break;
          case "v": piece = "\\v"; break;
          case "a": piece = "\\x07"; break;
          case "b": piece = "\\x08"; break;
          case "y": piece = "\\b"; ctx = true; canRepeat = false; out += piece; continue;
          case "B": piece = "\\B"; ctx = true; canRepeat = false; out += piece; continue;
          case "<": out += "\\b(?=[A-Za-z0-9_])"; ctx = true; canRepeat = false; continue;
          case ">": out += "\\b(?<=[A-Za-z0-9_])"; ctx = true; canRepeat = false; continue;
          case "`": out += "(?<![\\s\\S])"; canRepeat = false; continue;
          case "'": out += "(?![\\s\\S])"; ctx = true; canRepeat = false; continue;
          case "s": piece = "[ \\t\\n\\r\\f\\v]"; break;
          case "S": piece = "[^ \\t\\n\\r\\f\\v]"; break;
          case "w": piece = "[A-Za-z0-9_]"; break;
          case "W": piece = "[^A-Za-z0-9_]"; break;
          case "x": {
            const m = /^[0-9a-fA-F]{1,2}/.exec(re.slice(i + 1));
            if (m) { piece = escChar(String.fromCharCode(parseInt(m[0], 16))); i += m[0].length; }
            else piece = "x";
            break;
          }
          default:
            if (/[0-7]/.test(n)) {
              const m = /^[0-7]{1,3}/.exec(re.slice(i));
              piece = escChar(String.fromCharCode(parseInt(m[0], 8) & 255));
              i += m[0].length - 1;
            } else if (/[A-Za-z0-9]/.test(n)) {
              if (warn) warn("regexp escape sequence `\\" + n + "' is not a known regexp operator");
              piece = escChar(n);
            } else piece = escChar(n);
        }
        out += piece;
        canRepeat = true;
        continue;
      }
      if (c === "[") {
        let j = i + 1, neg = false, body = "";
        if (re[j] === "^") { neg = true; j++; }
        let first = true, closed = false, afterClass = false;
        while (j < re.length) {
          const d = re[j];
          if (d === "]" && !first) { closed = true; break; }
          first = false;
          if (d === "[" && (re[j + 1] === ":" || re[j + 1] === "=" || re[j + 1] === ".")) {
            const kind = re[j + 1];
            const k = re.indexOf(kind + "]", j + 2);
            if (k < 0) bad("unbalanced [");
            const name = re.slice(j + 2, k);
            if (kind === ":") {
              if (CLS[name] == null) bad("invalid character class name");
              body += CLS[name];
            } else body += Array.from(name).map(classChar).join("");
            j = k + 2;
            afterClass = kind === ":";
            continue;
          }
          if (d === "\\" && j + 1 < re.length) {
            const n = re[j + 1];
            const map = { n: "\n", t: "\t", r: "\r", f: "\f", v: "\v", a: "\x07", b: "\x08" };
            if (map[n]) body += classChar(map[n]);
            else if (n === "s") body += " \\t\\n\\r\\f\\v";
            else if (n === "w") body += "A-Za-z0-9_";
            else body += classChar(n);
            afterClass = n === "s" || n === "w";
            j += 2;
            continue;
          }
          if (d === "-") {
            // a range operator between two members, literal at the ends
            // (after a [:class:] it cannot start a range either)
            body += body === "" || re[j + 1] === "]" || afterClass ? "\\-" : "-";
            afterClass = false;
            j++;
            continue;
          }
          body += classChar(d);
          afterClass = false;
          j++;
        }
        if (!closed) bad("unbalanced [");
        out += "[" + (neg ? "^" : "") + body + "]";
        i = j;
        canRepeat = true;
        continue;
      }
      if (c === "(") {
        depth++;
        out += "(";
        canRepeat = false;
        continue;
      }
      if (c === ")") {
        if (depth === 0) { out += "\\)"; canRepeat = true; continue; }
        depth--;
        out += ")";
        canRepeat = true;
        continue;
      }
      if (c === "|") { alt = true; out += "|"; canRepeat = false; continue; }
      if (c === "*" || c === "+" || c === "?") {
        if (!canRepeat) { out += "\\" + c; canRepeat = true; continue; }
        // collapse repeated quantifiers (a** is a* in POSIX)
        if (/[*+?]$/.test(out) && !/\\[*+?]$/.test(out)) {
          const prev = out[out.length - 1];
          out = out.slice(0, -1) + (prev === c ? c : "*");
          continue;
        }
        out += c;
        continue;
      }
      if (c === "{") {
        if (/^\{\d+(,\d*)?(?!\d|,|\})/.test(re.slice(i)) && canRepeat) bad("unbalanced {");
        const m = /^\{(\d*)(,?)(\d*)\}/.exec(re.slice(i));
        if (m && (m[1] !== "" || (m[2] && m[3] !== "")) && canRepeat) {
          if (m[1] === "") out += "{0," + m[3] + "}";
          else out += m[0];
          i += m[0].length - 1;
          continue;
        }
        out += "\\{";
        canRepeat = true;
        continue;
      }
      if (c === "}") { out += "\\}"; canRepeat = true; continue; }
      if (c === "^") { out += "^"; canRepeat = false; continue; }
      if (c === "$") { out += "$"; ctx = true; canRepeat = false; continue; }
      if (c === ".") { out += "."; canRepeat = true; continue; }
      out += escChar(c);
      canRepeat = true;
    }
    if (depth > 0) bad("unbalanced (");
    return { src: out, alt, ctx };
  }

  const reCache = new Map();
  function compileRe(src, icase, warn) {
    const key = (icase ? "i" : "c") + src;
    let r = reCache.get(key);
    if (r) return r;
    let t;
    try { t = translateEre(src, warn); } catch (e) {
      if (e instanceof AwkFatal) throw new AwkFatal("invalid regexp: " + e.msg);
      throw e;
    }
    let js;
    try { js = new RegExp(t.src, "gsu" + (icase ? "i" : "")); } catch (e) { throw new AwkFatal("invalid regexp: /" + src + "/"); }
    r = { js, src, t, icase, anchored: null };
    if (reCache.size > 500) reCache.clear();
    reCache.set(key, r);
    return r;
  }
  // Leftmost-longest search from position `from`. Returns { index, end, m } or null.
  function reSearch(r, s, from) {
    const js = r.js;
    js.lastIndex = from;
    const m = js.exec(s);
    if (!m) return null;
    let end = m.index + m[0].length;
    let mm = m;
    if (r.t.alt && !r.t.ctx && end < s.length) {
      if (!r.anchored) r.anchored = new RegExp("(?:" + r.t.src + ")$", "ysu" + (r.icase ? "i" : ""));
      const A = r.anchored;
      for (let j = s.length; j > end; j--) {
        A.lastIndex = m.index;
        const sub = s.slice(0, j);
        const m2 = A.exec(sub);
        if (m2) { mm = m2; end = j; break; }
      }
    }
    return { index: m.index, end, m: mm };
  }

  /* ================================================================ */
  /* Arrays, listed in gawk's own order                                 */
  /* ================================================================ */
  const STR_SIZES = [13, 127, 1021, 8191, 16381, 32749, 65497, 131101, 262147, 524309, 1048583, 2097169];
  function awkHash(key) {
    const b = G.utf8ToBytes(key);
    let h = 0;
    for (let i = 0; i < b.length; i++) h = (b.charCodeAt(i) + Math.imul(h, 65599)) >>> 0;
    return h;
  }
  const STD_INT = /^(0|-?[1-9][0-9]*)$/;
  function stdInt(k) {
    if (!STD_INT.test(k)) return null;
    const n = Number(k);
    return n <= 2147483647 && n >= -2147483648 ? n : null;
  }

  // Order bookkeeping that mirrors gawk's cint/int/str arrays.
  class Order {
    constructor() { this.reset(); }
    reset() { this.kind = null; this.ints = null; this.x = null; this.buckets = null; this.size = 0; this.count = 0; this.list = null; }
    insert(k) {
      if (this.kind === null) {
        const n = stdInt(k);
        this.kind = n != null && n >= 0 ? "cint" : n != null ? "int" : "str";
      }
      this.count++;
      if (this.kind === "cint") {
        const n = stdInt(k);
        if (n != null && n >= 0) { (this.ints || (this.ints = new Set())).add(n); return; }
        (this.x || (this.x = new Order())).insert(k);
        return;
      }
      if (this.kind === "int") {
        if (stdInt(k) != null) { (this.list || (this.list = [])).push(k); return; }
        (this.x || (this.x = new Order())).insert(k);
        return;
      }
      // str
      if (!this.buckets) { this.size = STR_SIZES[0]; this.buckets = new Array(this.size); this.tsize = 0; }
      const code = awkHash(k);
      this.tsize++;
      if (Math.floor(this.tsize / this.size) > 10) this.grow();
      const h = code % this.size;
      (this.buckets[h] || (this.buckets[h] = [])).push({ k, code });
    }
    grow() {
      const i = STR_SIZES.indexOf(this.size);
      if (i < 0 || i === STR_SIZES.length - 1) return;
      const ns = STR_SIZES[i + 1];
      const nb = new Array(ns);
      for (let b = 0; b < this.size; b++) {
        const ch = this.buckets[b];
        if (!ch) continue;
        for (let j = ch.length - 1; j >= 0; j--) {
          const e = ch[j];
          (nb[e.code % ns] || (nb[e.code % ns] = [])).push(e);
        }
      }
      this.buckets = nb;
      this.size = ns;
    }
    remove(k) {
      this.count--;
      if (this.kind === "cint") {
        const n = stdInt(k);
        if (n != null && n >= 0 && this.ints && this.ints.has(n)) this.ints.delete(n);
        else if (this.x) { this.x.remove(k); if (this.x.count === 0) this.x = null; }
        if (this.count === 0) this.reset();
        else if (this.x && (!this.ints || this.ints.size === 0)) this.promote();
        return;
      }
      if (this.kind === "int") {
        const i = this.list ? this.list.indexOf(k) : -1;
        if (i >= 0) this.list.splice(i, 1);
        else if (this.x) { this.x.remove(k); if (this.x.count === 0) this.x = null; }
        if (this.count === 0) this.reset();
        else if (this.x && (!this.list || this.list.length === 0)) this.promote();
        return;
      }
      const ch = this.buckets && this.buckets[awkHash(k) % this.size];
      if (ch) { const i = ch.findIndex((e) => e.k === k); if (i >= 0) ch.splice(i, 1); }
      this.tsize--;
      if (this.count === 0) this.reset();
    }
    promote() { const x = this.x; Object.assign(this, x); }
    keys() {
      const out = [];
      this.collect(out);
      return out;
    }
    collect(out) {
      if (this.kind === null) return;
      if (this.x) this.x.collect(out);
      if (this.kind === "cint") {
        if (this.ints) for (const n of Array.from(this.ints).sort((a, b) => a - b)) out.push(String(n));
      } else if (this.kind === "int") {
        if (this.list) for (const k of this.list) out.push(k);
      } else {
        for (let b = 0; b < this.size; b++) {
          const ch = this.buckets[b];
          if (ch) for (let j = ch.length - 1; j >= 0; j--) out.push(ch[j].k);
        }
      }
    }
  }

  class AwkArray {
    constructor() { this.map = new Map(); this.order = new Order(); this.numKeys = null; }
    get size() { return this.map.size; }
    has(k) { return this.map.has(k); }
    get(k) { return this.map.get(k); }
    set(k, v, numish) {
      if (!this.map.has(k)) {
        this.order.insert(k);
        if (numish) (this.numKeys || (this.numKeys = new Set())).add(k);
      }
      this.map.set(k, v);
    }
    delete(k) {
      if (!this.map.has(k)) return;
      this.map.delete(k);
      this.order.remove(k);
      if (this.numKeys) this.numKeys.delete(k);
    }
    clear() { this.map.clear(); this.order.reset(); this.numKeys = null; }
    keys() { return this.order.keys(); }
    keyVal(k) {
      // the value a for-in loop variable gets
      if (stdInt(k) != null && this.order.kind !== "str") return new SN(k, Number(k));
      if (this.numKeys && this.numKeys.has(k)) return mkInput(k);
      return k;
    }
  }

  /* ================================================================ */
  /* Lexer                                                              */
  /* ================================================================ */
  const KEYWORDS = new Set(["BEGIN", "END", "BEGINFILE", "ENDFILE", "function", "func", "if", "else", "while", "for", "do",
    "break", "continue", "next", "nextfile", "exit", "return", "delete", "in", "getline", "print", "printf", "switch", "case", "default"]);
  const BUILTINS = {
    length: [0, 1], substr: [2, 3], index: [2, 2], split: [2, 4], sub: [2, 3], gsub: [2, 3], gensub: [3, 4],
    match: [2, 3], sprintf: [0, 1e9], tolower: [1, 1], toupper: [1, 1], int: [1, 1], sqrt: [1, 1], exp: [1, 1],
    log: [1, 1], sin: [1, 1], cos: [1, 1], atan2: [2, 2], rand: [0, 0], srand: [0, 1], systime: [0, 0],
    strftime: [0, 3], mktime: [1, 2], asort: [1, 3], asorti: [1, 3], patsplit: [2, 4], system: [1, 1],
    close: [1, 2], fflush: [0, 1], strtonum: [1, 1], and: [2, 1e9], or: [2, 1e9], xor: [2, 1e9], compl: [1, 1],
    lshift: [2, 2], rshift: [2, 2], isarray: [1, 1], typeof: [1, 2], mkbool: [1, 1],
  };
  const OPS = ["**=", "^=", "+=", "-=", "*=", "/=", "%=", "==", "<=", ">=", "!=", "!~", "++", "--", "&&", "||", ">>", "|&", "**",
    "{", "}", "(", ")", "[", "]", ";", ",", "+", "-", "*", "/", "%", "^", "!", ">", "<", "|", "?", ":", "~", "$", "=", "@"];

  class Lexer {
    constructor(src, srcName, warn) {
      this.src = src;
      this.name = srcName;
      this.pos = 0;
      this.line = 1;
      this.warn = warn;
    }
    lineAt(pos) { let n = 1; for (let i = 0; i < pos && i < this.src.length; i++) if (this.src[i] === "\n") n++; return n; }
    error(pos, msg, line) {
      const src = this.src;
      let p = Math.min(pos, src.length);
      let nlTok = src[p] === "\n" || p >= src.length;
      let mesg = msg;
      if (!mesg) mesg = nlTok ? "unexpected newline or end of string" : "syntax error";
      let ls = p;
      let cp = nlTok && p > 0 ? p - 1 : p;
      while (cp > 0 && src[cp] !== "\n") cp--;
      ls = src[cp] === "\n" ? cp + 1 : cp;
      if (ls > p) ls = p;
      let le = p;
      while (le < src.length && src[le] !== "\n") le++;
      const text = src.slice(ls, le);
      const caret = src.slice(ls, p).replace(/[^\t]/g, " ") + "^ " + mesg;
      const ln = line != null ? line : this.lineAt(ls);
      return new AwkSyntax([[this.name, ln, text], [this.name, ln, caret]]);
    }
    next() {
      const s = this.src;
      for (;;) {
        const c = s[this.pos];
        if (c === " " || c === "\t" || c === "\r") { this.pos++; continue; }
        if (c === "\\" && s[this.pos + 1] === "\n") { this.pos += 2; this.line++; continue; }
        if (c === "\\" && s[this.pos + 1] === "\r" && s[this.pos + 2] === "\n") { this.pos += 3; this.line++; continue; }
        if (c === "#") { while (this.pos < s.length && s[this.pos] !== "\n") this.pos++; continue; }
        break;
      }
      const pos = this.pos;
      const line = this.line;
      const tok = (t, v, end) => ({ t, v, pos, end: end == null ? this.pos : end, line });
      if (pos >= s.length) return tok("EOF");
      const c = s[pos];
      if (c === "\n") { this.pos++; this.line++; return tok("NL", "\n", pos + 1); }
      if (c === '"') return this.readString();
      if (/[0-9]/.test(c) || (c === "." && /[0-9]/.test(s[pos + 1] || ""))) {
        const m = /^(?:0[xX][0-9a-fA-F]+|\d+\.?\d*(?:[eE][-+]?\d+)?|\.\d+(?:[eE][-+]?\d+)?)/.exec(s.slice(pos));
        const txt = m[0];
        this.pos += txt.length;
        let v;
        if (/^0[xX]/.test(txt)) v = parseInt(txt, 16);
        else if (/^0[0-7]+$/.test(txt)) v = parseInt(txt, 8);
        else v = parseFloat(txt);
        return tok("NUM", v);
      }
      if (/[A-Za-z_]/.test(c)) {
        const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(s.slice(pos));
        const w = m[0];
        this.pos += w.length;
        if (KEYWORDS.has(w)) return tok(w === "func" ? "function" : w, w);
        if (Object.prototype.hasOwnProperty.call(BUILTINS, w)) return tok("BUILTIN", w);
        if (s[this.pos] === "(") return tok("FUNC_NAME", w);
        return tok("NAME", w);
      }
      for (const op of OPS) {
        if (s.startsWith(op, pos)) { this.pos += op.length; return tok(op, op); }
      }
      this.pos++;
      throw this.error(pos, "invalid char '" + c + "' in expression");
    }
    readString() {
      const s = this.src;
      const start = this.pos;
      const line = this.line;
      let i = this.pos + 1;
      let out = "";
      for (;;) {
        if (i >= s.length || s[i] === "\n") { this.pos = i; throw this.error(start, "unterminated string", line); }
        const c = s[i];
        if (c === '"') { i++; break; }
        if (c === "\\") {
          const r = this.escape(s, i, false);
          out += r.text;
          i += r.len;
          continue;
        }
        out += c;
        i++;
      }
      this.pos = i;
      return { t: "STR", v: out, pos: start, end: i, line };
    }
    // a backslash escape in a string at s[i] === "\\"
    escape(s, i, inRegex) {
      const n = s[i + 1];
      if (n === undefined) return { text: "\\", len: 1 };
      const simple = { n: "\n", t: "\t", r: "\r", f: "\f", v: "\v", a: "\x07", b: "\b", "\\": "\\", '"': '"' };
      if (n === "\n") { this.line++; return { text: "", len: 2 }; }
      if (simple[n] != null) return { text: simple[n], len: 2 };
      if (/[0-7]/.test(n)) {
        const m = /^[0-7]{1,3}/.exec(s.slice(i + 1));
        return { text: String.fromCharCode(parseInt(m[0], 8) & 255), len: 1 + m[0].length };
      }
      if (n === "x") {
        const m = /^[0-9a-fA-F]{1,2}/.exec(s.slice(i + 2));
        if (m) return { text: String.fromCharCode(parseInt(m[0], 16)), len: 2 + m[0].length };
        if (this.warn) this.warn("no hex digits in `\\x' escape sequence", this.line);
        return { text: "x", len: 2 };
      }
      if (this.warn) this.warn("escape sequence `\\" + n + "' treated as plain `" + n + "'", this.line);
      return { text: n, len: 2 };
    }
    // regex body starting at this.pos (just after the opening slash)
    readRegex(startPos, line) {
      const s = this.src;
      let i = this.pos;
      let out = "";
      let inBr = false, brFirst = false;
      for (;;) {
        if (i >= s.length || s[i] === "\n") { this.pos = i; throw this.error(startPos + 1, "unterminated regexp", line); }
        const c = s[i];
        if (c === "\\") {
          if (s[i + 1] === "/" ) { out += inBr ? "/" : "/"; i += 2; continue; }
          if (s[i + 1] === "\n") { i += 2; this.line++; continue; }
          out += c + (s[i + 1] || "");
          i += 2;
          brFirst = false;
          continue;
        }
        if (inBr) {
          if (c === "]" && !brFirst) inBr = false;
          else if (c === "[" && /[:.=]/.test(s[i + 1] || "")) {
            const k = s.indexOf(s[i + 1] + "]", i + 2);
            if (k > 0 && s.slice(i, k).indexOf("\n") < 0) { out += s.slice(i, k + 2); i = k + 2; brFirst = false; continue; }
          }
          brFirst = brFirst && c === "^";
          out += c;
          i++;
          continue;
        }
        if (c === "[") { inBr = true; brFirst = true; out += c; i++; if (s[i] === "^") { out += "^"; i++; } continue; }
        if (c === "/") { i++; break; }
        out += c;
        i++;
      }
      this.pos = i;
      return out;
    }
  }

  /* ================================================================ */
  /* Parser                                                             */
  /* ================================================================ */
  const SPECIAL_VARS = new Set(["NF"]);
  const WATCHED = new Set(["FS", "FPAT", "FIELDWIDTHS"]);
  // gawk's built-in variables: no function may take their names (nor a parameter, SYMTAB/FUNCTAB aside)
  const BUILTIN_VARS = new Set(["ARGC", "ARGIND", "ARGV", "BINMODE", "CONVFMT", "ENVIRON", "ERRNO", "FIELDWIDTHS",
    "FILENAME", "FNR", "FPAT", "FS", "IGNORECASE", "LINT", "NF", "NR", "OFMT", "OFS", "ORS", "PROCINFO", "RLENGTH",
    "RS", "RSTART", "RT", "SUBSEP", "TEXTDOMAIN"]);
  const ASSIGN_OPS = new Set(["=", "+=", "-=", "*=", "/=", "%=", "^=", "**="]);

  class Parser {
    constructor(prog, src, srcName, warn) {
      this.prog = prog;
      this.lex = new Lexer(src, srcName, warn);
      this.warn = warn;
      this.srcName = srcName;
      this.tok = null;
      this.noGT = false;
      this.noIn = false;
      this.fn = null;       // function being parsed: { params: Map }
      this.inLoop = 0;
      this.inSwitch = 0;
      this.ruleKind = null;
      this.pending = null;
      this.advance();
    }
    advance() { this.prev = this.tok; this.tok = this.lex.next(); return this.prev; }
    save() { return { pos: this.lex.pos, line: this.lex.line, tok: this.tok, prev: this.prev }; }
    restore(st) { this.lex.pos = st.pos; this.lex.line = st.line; this.tok = st.tok; this.prev = st.prev; }
    is(t) { return this.tok.t === t; }
    err(tok, msg) {
      tok = tok || this.tok;
      if (tok.t === "EOF" && !msg && /\n$/.test(this.lex.src)) {
        const n = (this.lex.src.match(/\n/g) || []).length;
        return new AwkSyntax([[this.srcName, n, "(END OF FILE)"], [this.srcName, n, "^ source files / command-line arguments must contain complete functions or rules"]]);
      }
      return this.lex.error(tok.t === "EOF" ? this.lex.src.length : tok.pos, msg, tok.t === "NL" ? tok.line + 1 : tok.line);
    }
    // gawk reports these without the source line (break and continue twice)
    semantic(tok, msg, times, bare) {
      const l = [this.srcName, tok.line, (bare ? "" : "error: ") + msg];
      return new AwkSyntax(times === 2 ? [l, l] : [l]);
    }
    expect(t) { if (this.tok.t !== t) throw this.err(); return this.advance(); }
    skipNL() { while (this.tok.t === "NL") this.advance(); }
    skipTerms() { while (this.tok.t === "NL" || this.tok.t === ";") this.advance(); }
    node(t, props) { const n = props || {}; n.t = t; n.line = this.tok ? this.tok.line : 1; n.src = this.srcName; return n; }

    parseProgram() {
      this.skipTerms();
      while (!this.is("EOF")) {
        this.parseItem();
        this.skipTerms();
      }
    }
    parseItem() {
      const t = this.tok;
      if (t.t === "function") return this.parseFunction();
      if (t.t === "@") return this.parseDirective(t);
      if (t.t === "BEGIN" || t.t === "END" || t.t === "BEGINFILE" || t.t === "ENDFILE") {
        this.advance();
        if (!this.is("{")) {
          // gawk: a newline or the end right after BEGIN is reported without the source line,
          // at the line of the next token; anything else is a plain syntax error
          if (this.is("NL")) { this.skipNL(); throw this.semantic(this.tok, t.t + " blocks must have an action part", 0, true); }
          if (this.is("EOF")) throw this.semantic(t, t.t + " blocks must have an action part", 0, true);
          throw this.err();
        }
        this.ruleKind = t.t;
        const action = this.parseBlock();
        this.ruleKind = null;
        this.prog.rules.push({ kind: t.t, action, line: t.line });
        return;
      }
      return this.parseRuleItem();
    }
    parseRuleItem() {
      const t = this.tok;
      const rule = { kind: "main", line: t.line, pattern: null, pattern2: null, action: null };
      this.ruleKind = "main";
      if (!this.is("{")) {
        rule.pattern = this.parseExpr();
        if (this.is(",")) {
          this.advance();
          this.skipNL();
          rule.pattern2 = this.parseExpr();
          rule.range = true;
        }
      }
      if (this.is("{")) rule.action = this.parseBlock();
      else if (!(this.is("NL") || this.is(";") || this.is("EOF"))) throw this.err();
      this.ruleKind = null;
      this.prog.rules.push(rule);
    }
    parseDirective(at) {
      const st = this.save();
      this.advance();
      const w = this.tok;
      if (w.t === "NAME" && (w.v === "include" || w.v === "load" || w.v === "namespace") && w.pos === at.end) {
        this.advance();
        const f = this.expect("STR");
        if (w.v === "namespace") return;
        if (!this.hooks) return;
        if (w.v === "include") this.hooks.include(f.v, f);
        else this.hooks.load(f.v, f);
        return;
      }
      if (w.t === "/" || w.t === "/=") {
        this.restore(st);
        return this.parseRuleItem();
      }
      // a lone @: gawk reports it at the end of the line
      let p = at.end;
      const src = this.lex.src;
      while (p < src.length && src[p] !== "\n") p++;
      throw this.lex.error(p, "unexpected newline or end of string", at.line + 1);
    }
    parseFunction() {
      const ft = this.advance();
      let nameTok = this.tok;
      if (nameTok.t !== "NAME" && nameTok.t !== "FUNC_NAME") {
        if (nameTok.t === "BUILTIN") throw this.err(nameTok, "`" + nameTok.v + "' is a built-in function, it cannot be redefined");
        throw this.err();
      }
      this.advance();
      const name = nameTok.v;
      if (this.prog.funcs[name]) throw this.err(nameTok, "function `" + name + "' previously defined");
      if (BUILTIN_VARS.has(name) || name === "SYMTAB" || name === "FUNCTAB" || (this.prog.usedVars && this.prog.usedVars.has(name))) {
        throw this.semantic(nameTok, "function name `" + name + "' previously defined");
      }
      this.expect("(");
      const params = [];
      this.skipNL();
      while (!this.is(")")) {
        const p = this.expect("NAME");
        if (p.v === name) throw this.semantic(p, "function `" + name + "': cannot use function name as parameter name");
        if (BUILTIN_VARS.has(p.v)) throw this.semantic(p, "function `" + name + "': parameter `" + p.v + "': POSIX disallows using a special variable as a function parameter");
        if (params.indexOf(p.v) >= 0) throw this.err(p, "function `" + name + "': parameter #" + (params.length + 1) + ", `" + p.v + "', duplicates parameter #" + (params.indexOf(p.v) + 1));
        params.push(p.v);
        this.skipNL();
        if (this.is(",")) { this.advance(); this.skipNL(); continue; }
        if (!this.is(")")) throw this.err();
      }
      this.advance();
      this.skipNL();
      const pmap = new Map(params.map((p, i) => [p, i]));
      const f = { name, params, pmap, body: null, line: ft.line, src: this.srcName };
      this.prog.funcs[name] = f;
      this.fn = f;
      this.ruleKind = "function";
      f.body = this.parseBlock();
      this.fn = null;
      this.ruleKind = null;
    }
    parseBlock() {
      this.expect("{");
      const body = [];
      this.skipTerms();
      while (!this.is("}")) {
        if (this.is("EOF")) throw this.err();
        body.push(this.parseStatement());
        this.skipTerms();
      }
      this.advance();
      return { t: "block", body };
    }
    endSimple() {
      if (this.is(";") || this.is("NL")) { this.advance(); return; }
      if (this.is("}") || this.is("EOF")) return;
      throw this.err();
    }
    parseBody() {
      this.skipNL();
      if (this.is(";")) { this.advance(); return { t: "block", body: [] }; }
      return this.parseStatement();
    }
    parseStatement() {
      const t = this.tok;
      const line = t.line;
      switch (t.t) {
        case "{": return this.parseBlock();
        case ";": this.advance(); return { t: "block", body: [] };
        case "if": {
          this.advance();
          this.expect("(");
          const c = this.parseExpr();
          this.expect(")");
          const a = this.parseBody();
          const st = this.save();
          this.skipTerms();
          if (this.is("else")) {
            this.advance();
            const b = this.parseBody();
            return { t: "if", c, a, b, line };
          }
          this.restore(st);
          return { t: "if", c, a, b: null, line };
        }
        case "while": {
          this.advance();
          this.expect("(");
          const c = this.parseExpr();
          this.expect(")");
          if (this.is(";")) { this.advance(); return { t: "while", c, body: { t: "block", body: [] }, line }; }
          this.inLoop++;
          const body = this.parseBody();
          this.inLoop--;
          return { t: "while", c, body, line };
        }
        case "do": {
          this.advance();
          this.inLoop++;
          const body = this.parseBody();
          this.inLoop--;
          this.skipTerms();
          this.expect("while");
          this.expect("(");
          const c = this.parseExpr();
          this.expect(")");
          this.endSimple();
          return { t: "do", c, body, line };
        }
        case "for": return this.parseFor();
        case "switch": return this.parseSwitch();
        case "break":
          this.advance();
          if (!this.inLoop && !this.inSwitch) throw this.semantic(t, "`break' is not allowed outside a loop or switch", 2);
          this.endSimple();
          return { t: "break", line };
        case "continue":
          this.advance();
          if (!this.inLoop) throw this.semantic(t, "`continue' is not allowed outside a loop", 2);
          this.endSimple();
          return { t: "continue", line };
        case "next":
        case "nextfile":
          this.advance();
          if (this.ruleKind === "BEGIN" || this.ruleKind === "END") throw this.semantic(t, "`" + t.t + "' used in " + this.ruleKind + " action");
          this.endSimple();
          return { t: t.t, line };
        case "exit": {
          this.advance();
          let e = null;
          if (!this.atEnd()) e = this.parseExpr();
          this.endSimple();
          return { t: "exit", e, line };
        }
        case "return": {
          this.advance();
          if (!this.fn) throw this.err(t, "`return' used outside function context");
          let e = null;
          if (!this.atEnd()) e = this.parseExpr();
          this.endSimple();
          return { t: "return", e, line };
        }
        case "delete": {
          this.advance();
          let paren = false;
          if (this.is("(")) { paren = true; this.advance(); }
          const nt = this.expect("NAME");
          const ref = this.varRef(nt.v);
          let subs = null;
          if (this.is("[")) subs = this.parseSubs();
          if (paren) this.expect(")");
          this.endSimple();
          return { t: "delete", ref, subs, line };
        }
        case "print":
        case "printf": return this.parsePrint();
        default: {
          const e = this.parseExpr();
          this.endSimple();
          return { t: "expr", e, line };
        }
      }
    }
    atEnd() { return this.is(";") || this.is("NL") || this.is("}") || this.is("EOF"); }
    parseFor() {
      const line = this.tok.line;
      this.advance();
      this.expect("(");
      // for (x in arr)
      const st = this.save();
      let paren = false;
      if (this.is("(")) { paren = true; this.advance(); }
      if (this.is("NAME")) {
        const v = this.advance();
        if (paren && this.is(")")) this.advance();
        if (this.is("in")) {
          this.advance();
          if (this.is("NAME")) {
            const a = this.advance();
            if (!paren && this.is(")")) {
              this.advance();
              this.inLoop++;
              const body = this.parseBody();
              this.inLoop--;
              return { t: "forin", lv: this.varRef(v.v), arr: this.varRef(a.v), body, line };
            }
          }
        }
      }
      this.restore(st);
      const init = this.is(";") ? null : this.parseSimpleOrExpr();
      this.expect(";");
      this.skipNL();
      const c = this.is(";") ? null : this.parseExpr();
      this.expect(";");
      this.skipNL();
      const step = this.is(")") ? null : this.parseSimpleOrExpr();
      this.expect(")");
      if (this.is(";")) { this.advance(); return { t: "for", init, c, step, body: { t: "block", body: [] }, line }; }
      this.inLoop++;
      const body = this.parseBody();
      this.inLoop--;
      return { t: "for", init, c, step, body, line };
    }
    parseSimpleOrExpr() { return { t: "expr", e: this.parseExpr() }; }
    parseSwitch() {
      const line = this.tok.line;
      this.advance();
      this.expect("(");
      const e = this.parseExpr();
      this.expect(")");
      this.skipNL();
      this.expect("{");
      this.skipTerms();
      const cases = [];
      this.inSwitch++;
      while (!this.is("}")) {
        let val = null, isDefault = false;
        if (this.is("case")) {
          this.advance();
          if (this.is("/")) val = this.parsePrimary();
          else {
            let neg = false;
            if (this.is("-")) { neg = true; this.advance(); } else if (this.is("+")) this.advance();
            const vt = this.advance();
            if (vt.t === "NUM") val = { t: "num", v: neg ? -vt.v : vt.v };
            else if (vt.t === "STR" && !neg) val = { t: "str", v: vt.v };
            else throw this.err(vt);
          }
        } else if (this.is("default")) { this.advance(); isDefault = true; }
        else throw this.err();
        this.expect(":");
        this.skipTerms();
        const body = [];
        while (!this.is("case") && !this.is("default") && !this.is("}")) {
          if (this.is("EOF")) throw this.err();
          body.push(this.parseStatement());
          this.skipTerms();
        }
        cases.push({ val, isDefault, body });
      }
      this.inSwitch--;
      this.advance();
      return { t: "switch", e, cases, line };
    }
    parsePrint() {
      const t = this.advance();
      const line = t.line;
      let args = [];
      const saveGT = this.noGT;
      this.noGT = true;
      if (!this.atEnd() && !this.is(">") && !this.is(">>") && !this.is("|") && !this.is("|&")) {
        args = this.parseExprList(true);
        if (args.length === 1 && args[0].t === "grouplist") args = args[0].items;
      }
      this.noGT = saveGT;
      let redir = null;
      if (this.is(">") || this.is(">>") || this.is("|") || this.is("|&")) {
        const op = this.advance().t;
        if (op === "|&") throw this.err(this.prev, "two-way pipes (|&) are not available in this sandbox");
        const saveGT2 = this.noGT;
        this.noGT = true;
        const e = this.parseConcat(true);
        this.noGT = saveGT2;
        redir = { op, e };
      }
      this.endSimple();
      return { t: t.t, args, redir, line };
    }
    parseExprList(allowGroup) {
      const list = [this.parseExpr(allowGroup)];
      while (this.is(",")) {
        this.advance();
        this.skipNL();
        list.push(this.parseExpr());
      }
      return list;
    }
    varRef(name) {
      if (this.fn && this.fn.pmap.has(name)) return { t: "var", name, local: this.fn.pmap.get(name) };
      if (this.prog.funcs[name]) {
        throw this.semantic(this.prev || this.tok, "function `" + name + "' called with space between name and `(',\nor used as a variable or an array");
      }
      if (!this.prog.usedVars) this.prog.usedVars = new Set();
      this.prog.usedVars.add(name);
      if (SPECIAL_VARS.has(name)) return { t: "NF", name, local: -1 };
      return { t: "var", name, local: -1, watched: WATCHED.has(name) };
    }
    parseSubs() {
      this.expect("[");
      const saveGT = this.noGT, saveIn = this.noIn;
      this.noGT = false; this.noIn = false;
      const list = this.parseExprList();
      this.noGT = saveGT; this.noIn = saveIn;
      this.expect("]");
      return list;
    }

    // expression grammar ---------------------------------------------
    parseExpr(allowGroup) { return this.parseTernary(allowGroup); }
    parseTernary(allowGroup) {
      const c = this.parseOr(allowGroup);
      if (this.is("?")) {
        this.advance();
        this.skipNL();
        const a = this.parseTernary();
        this.skipNL();
        this.expect(":");
        this.skipNL();
        const b = this.parseTernary();
        return { t: "cond", c, a, b, line: c.line };
      }
      if (ASSIGN_OPS.has(this.tok.t) && isLvalue(c)) {
        const op = this.advance().t;
        this.skipNL();
        const e = this.parseTernary();
        return { t: "assign", op: op === "**=" ? "^=" : op, lv: c, e, line: this.prev.line };
      }
      if (this.is("/=") && isLvalue(c)) {
        this.advance();
        const e = this.parseTernary();
        return { t: "assign", op: "/=", lv: c, e };
      }
      return c;
    }
    parseOr(allowGroup) {
      let a = this.parseAnd(allowGroup);
      while (this.is("||")) {
        this.advance();
        this.skipNL();
        const b = this.parseAnd();
        a = { t: "or", a, b };
      }
      return a;
    }
    parseAnd(allowGroup) {
      let a = this.parseIn(allowGroup);
      while (this.is("&&")) {
        this.advance();
        this.skipNL();
        const b = this.parseIn();
        a = { t: "and", a, b };
      }
      return a;
    }
    parseIn(allowGroup) {
      let a = this.parseMatch(allowGroup);
      while (this.is("in") && !this.noIn) {
        this.advance();
        const nt = this.expect("NAME");
        a = { t: "in", subs: a.t === "grouplist" ? a.items : [a], arr: this.varRef(nt.v) };
      }
      return a;
    }
    parseMatch(allowGroup) {
      let a = this.parseCompare(allowGroup);
      while (this.is("~") || this.is("!~")) {
        const op = this.advance().t;
        const re = this.parseCompare();
        a = { t: "match", neg: op === "!~", e: a, re };
      }
      return a;
    }
    parseCompare(allowGroup) {
      let a = this.parsePipeGetline(allowGroup);
      for (;;) {
        const t = this.tok.t;
        if (t === "<" || t === "<=" || t === "==" || t === "!=" || t === ">=" || (t === ">" && !this.noGT)) {
          // comparisons do not chain in awk's grammar
          if (a.t === "cmp") throw this.err();
          this.advance();
          const b = this.parsePipeGetline();
          a = { t: "cmp", op: t, a, b };
          continue;
        }
        return a;
      }
    }
    parsePipeGetline(allowGroup) {
      let a = this.parseConcat(false, allowGroup);
      while (this.is("|")) {
        const st = this.save();
        this.advance();
        if (!this.is("getline")) { this.restore(st); break; }
        this.advance();
        const lv = this.parseOptLvalue();
        a = { t: "getline", kind: "cmd", src: a, lv };
      }
      if (this.is("|&")) throw this.err(this.tok, "two-way pipes (|&) are not available in this sandbox");
      return a;
    }
    parseConcat(noGetlineRedir, allowGroup) {
      let a = this.parseAdditive(allowGroup);
      for (;;) {
        const t = this.tok.t;
        if (t === "NUM" || t === "STR" || t === "NAME" || t === "FUNC_NAME" || t === "BUILTIN" || t === "$" ||
            t === "(" || t === "++" || t === "--" || t === "!" || t === "-" || t === "+" || t === "getline") {
          if (t === "-" || t === "+" || t === "!") {
            // a sign here is a binary operator already consumed by parseAdditive; `!` starts nothing
            if (t === "!") return a;
            return a;
          }
          if (a.t === "grouplist") throw this.err();
          const b = this.parseAdditive();
          a = { t: "concat", a, b };
          continue;
        }
        return a;
      }
    }
    parseAdditive(allowGroup) {
      let a = this.parseMul(allowGroup);
      while (this.is("+") || this.is("-")) {
        const op = this.advance().t;
        const b = this.parseMul();
        a = { t: "bin", op, a, b };
      }
      return a;
    }
    parseMul(allowGroup) {
      let a = this.parseUnary(allowGroup);
      while (this.is("*") || this.is("/") || this.is("%")) {
        const op = this.advance().t;
        const b = this.parseUnary();
        a = { t: "bin", op, a, b };
      }
      return a;
    }
    parseUnary(allowGroup) {
      const t = this.tok.t;
      if (t === "!") { this.advance(); return { t: "not", e: this.parseUnary() }; }
      if (t === "-") { this.advance(); return { t: "neg", e: this.parseUnary() }; }
      if (t === "+") { this.advance(); return { t: "pos", e: this.parseUnary() }; }
      return this.parsePow(allowGroup);
    }
    parsePow(allowGroup) {
      const base = this.parsePostfix(allowGroup);
      if (this.is("^") || this.is("**")) {
        this.advance();
        const e = this.parsePowRHS();
        return { t: "bin", op: "^", a: base, b: e };
      }
      return base;
    }
    parsePowRHS() {
      const t = this.tok.t;
      if (t === "-") { this.advance(); return { t: "neg", e: this.parsePowRHS() }; }
      if (t === "+") { this.advance(); return { t: "pos", e: this.parsePowRHS() }; }
      if (t === "!") { this.advance(); return { t: "not", e: this.parsePowRHS() }; }
      return this.parsePow();
    }
    parsePostfix(allowGroup) {
      const t = this.tok;
      if (t.t === "++" || t.t === "--") {
        this.advance();
        const lv = this.parsePostfix();
        if (!isLvalue(lv)) throw this.err(t);
        return { t: t.t === "++" ? "preinc" : "predec", lv, line: t.line };
      }
      const e = this.parsePrimary(allowGroup);
      if ((this.is("++") || this.is("--")) && isLvalue(e)) {
        const op = this.advance().t;
        return { t: op === "++" ? "postinc" : "postdec", lv: e };
      }
      return e;
    }
    parseFieldOperand() {
      const t = this.tok.t;
      if (t === "-") { this.advance(); return { t: "neg", e: this.parseFieldOperand() }; }
      if (t === "+") { this.advance(); return { t: "pos", e: this.parseFieldOperand() }; }
      if (t === "!") { this.advance(); return { t: "not", e: this.parseFieldOperand() }; }
      if (t === "++" || t === "--") {
        this.advance();
        const lv = this.parsePrimary();
        if (!isLvalue(lv)) throw this.err();
        return { t: t === "++" ? "preinc" : "predec", lv };
      }
      return this.parsePrimary();
    }
    parseOptLvalue() {
      if (this.is("NAME")) {
        const nt = this.advance();
        if (this.is("[")) return { t: "index", ref: this.varRef(nt.v), subs: this.parseSubs() };
        return this.varRef(nt.v);
      }
      if (this.is("$")) {
        const t = this.advance();
        return { t: "field", e: this.parseFieldOperand(), line: t.line };
      }
      return null;
    }
    parsePrimary(allowGroup) {
      const t = this.tok;
      switch (t.t) {
        case "NUM": this.advance(); return { t: "num", v: t.v };
        case "STR": this.advance(); return { t: "str", v: t.v };
        case "/":
        case "/=": {
          this.lex.pos = t.pos + 1;
          this.lex.line = t.line;
          const src = this.lex.readRegex(t.pos, t.line);
          this.advance();
          return this.regexNode(src, t);
        }
        case "@": {
          // indirect function call @name(args): calls the function whose name is in the variable
          this.advance();
          if (this.tok.t === "FUNC_NAME") {
            const nt = this.advance();
            this.expect("(");
            const args = this.parseArgs();
            return { t: "icall", ref: this.varRef(nt.v), args, line: nt.line };
          }
          // typed regexp constant @/re/
          const s = this.tok;
          if (s.t !== "/" && s.t !== "/=") throw this.err(t);
          this.lex.pos = s.pos + 1;
          const src = this.lex.readRegex(s.pos, s.line);
          this.advance();
          const n = this.regexNode(src, s);
          n.typed = true;
          return n;
        }
        case "$": {
          this.advance();
          const e = this.parseFieldOperand();
          return { t: "field", e, line: t.line };
        }
        case "(": {
          this.advance();
          const saveGT = this.noGT, saveIn = this.noIn;
          this.noGT = false; this.noIn = false;
          this.skipNL();
          const list = this.parseExprList();
          this.skipNL();
          this.noGT = saveGT; this.noIn = saveIn;
          this.expect(")");
          if (list.length > 1) {
            if (this.is("in")) {
              this.advance();
              const nt = this.expect("NAME");
              return { t: "in", subs: list, arr: this.varRef(nt.v) };
            }
            if (allowGroup) return { t: "grouplist", items: list };
            throw this.err();
          }
          return { t: "group", e: list[0] };
        }
        case "NAME": {
          this.advance();
          if (this.is("[")) return { t: "index", ref: this.varRef(t.v), subs: this.parseSubs(), line: t.line };
          return Object.assign(this.varRef(t.v), { line: t.line });
        }
        case "FUNC_NAME": {
          this.advance();
          this.expect("(");
          const args = this.parseArgs();
          const n = { t: "call", name: t.v, args, line: t.line, tok: t };
          this.prog.calls.push(n);
          return n;
        }
        case "BUILTIN": return this.parseBuiltin();
        case "getline": {
          this.advance();
          const lv = this.parseOptLvalue();
          if (this.is("<")) {
            this.advance();
            const src = this.parsePostfix();   // a primary: getline < "a" "b" is (getline < "a") "b"
            return { t: "getline", kind: "file", src, lv, line: t.line };
          }
          return { t: "getline", kind: "simple", lv, line: t.line };
        }
        case "-": case "+": case "!": return this.parseUnary();
        case "++": case "--": return this.parsePostfix();
        default:
          throw this.err();
      }
    }
    regexNode(src, tok) {
      // translate now so bad regexps and warnings are reported at parse time
      const warn = (m) => this.warn && this.warn(m, tok.line);
      try { translateEre(src, warn); } catch (e) {
        if (e instanceof AwkFatal) throw new AwkSyntax([[this.srcName, tok.line, "error: " + e.msg]]);
        throw e;
      }
      return { t: "regex", src, line: tok.line };
    }
    parseArgs() {
      const args = [];
      const saveGT = this.noGT, saveIn = this.noIn;
      this.noGT = false; this.noIn = false;
      this.skipNL();
      if (!this.is(")")) {
        args.push(this.parseExpr());
        this.skipNL();
        while (this.is(",")) {
          this.advance();
          this.skipNL();
          args.push(this.parseExpr());
          this.skipNL();
        }
      }
      this.noGT = saveGT; this.noIn = saveIn;
      this.expect(")");
      return args;
    }
    parseBuiltin() {
      const t = this.advance();
      const name = t.v;
      let args = [];
      let paren = false;
      if (this.is("(")) {
        this.advance();
        args = this.parseArgs();
        paren = true;
      } else if (name !== "length") throw this.err();
      const [min, max] = BUILTINS[name];
      if (args.length < min || args.length > max) {
        const plural = (n) => n + " argument" + (n === 1 ? "" : "s");
        void plural;
        throw this.err(this.prev, args.length + " is invalid as number of arguments for " + name);
      }
      if ((name === "asort" || name === "asorti") && args.length === 2 && args[0].t === "var" && args[1].t === "var" &&
          args[0].name === args[1].name && this.warn) {
        this.warn("asort/asorti: using the same array as source and destination without a third argument is silly.", t.line);
      }
      return { t: "builtin", name, args, paren, line: t.line };
    }
  }
  function isLvalue(n) { return n && (n.t === "var" || n.t === "NF" || n.t === "index" || n.t === "field"); }

  /* ================================================================ */
  /* Random numbers: gawk's random.c (BSD random, TYPE_4, shuffled)      */
  /* ================================================================ */
  class GawkRandom {
    constructor() { this.init(1); }
    goodRand(x) {
      x |= 0;
      if (x === 0) x = 123459876;
      const hi = (x / 127773) | 0;
      const lo = x % 127773;
      x = (Math.imul(16807, lo) - Math.imul(2836, hi)) | 0;
      if (x < 0) x = (x + 0x7fffffff) | 0;
      return x >>> 0;
    }
    init(seed) {
      this.deg = 63; this.sep = 1;
      this.state = new Uint32Array(63);
      this.state[0] = seed >>> 0;
      for (let i = 1; i < 63; i++) this.state[i] = this.goodRand(this.state[i - 1]);
      this.f = this.sep; this.r = 0;
      this.shuffleInit = true;
      for (let i = 0; i < 10 * this.deg; i++) this.random();
    }
    old() {
      const st = this.state;
      st[this.f] = (st[this.f] + st[this.r]) >>> 0;
      const i = (st[this.f] >>> 1) & 0x7fffffff;
      if (++this.f >= this.deg) { this.f = 0; ++this.r; }
      else if (++this.r >= this.deg) this.r = 0;
      return i;
    }
    random() {
      if (this.shuffleInit) {
        this.buf = new Array(512);
        for (let k = 0; k < 512; k++) this.buf[k] = this.old();
        this.s = this.old();
        this.shuffleInit = false;
      }
      const r = this.old();
      const k = this.s & 511;
      this.s = this.buf[k];
      this.buf[k] = r;
      return this.s;
    }
    rand() {
      const D = 2147483648;
      let v;
      do {
        const d1 = this.random(), d2 = this.random();
        v = 0.5 + ((d1 / D + d2) / D);
        v -= 0.5;
      } while (v === 1.0);
      return v;
    }
  }

  /* ================================================================ */
  /* Time                                                               */
  /* ================================================================ */
  const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  function strftime(fmt, secs) {
    const d = new Date(secs * 1000);
    if (isNaN(d.getTime())) return "";
    const p2 = (n) => String(n).padStart(2, "0");
    const Y = d.getUTCFullYear(), M = d.getUTCMonth(), D = d.getUTCDate(), h = d.getUTCHours(), mi = d.getUTCMinutes(), s = d.getUTCSeconds(), w = d.getUTCDay();
    const yday = Math.floor((Date.UTC(Y, M, D) - Date.UTC(Y, 0, 1)) / 86400000);
    const iso = () => {
      const wd = (w + 6) % 7;
      let y = Y;
      let wk = Math.floor((yday - wd + 10) / 7);
      if (wk < 1) {
        y = Y - 1;
        const pyd = (Date.UTC(Y, 0, 1) - Date.UTC(y, 0, 1)) / 86400000;
        wk = Math.floor((yday + pyd - wd + 10) / 7);
      } else {
        const yd = (Date.UTC(Y + 1, 0, 1) - Date.UTC(Y, 0, 1)) / 86400000;
        if (wk === 53 && yday - wd + 3 >= yd) { wk = 1; y = Y + 1; }
      }
      return { wk, y };
    };
    const conv = (c) => {
      switch (c) {
        case "a": return DAYS[w].slice(0, 3);
        case "A": return DAYS[w];
        case "b": case "h": return MONTHS[M].slice(0, 3);
        case "B": return MONTHS[M];
        case "c": return conv("a") + " " + conv("b") + " " + conv("e") + " " + conv("T") + " " + Y;
        case "C": return p2(Math.floor(Y / 100));
        case "d": return p2(D);
        case "D": return conv("m") + "/" + conv("d") + "/" + conv("y");
        case "e": return String(D).padStart(2, " ");
        case "F": return Y + "-" + p2(M + 1) + "-" + p2(D);
        case "g": return p2(iso().y % 100);
        case "G": return String(iso().y);
        case "H": return p2(h);
        case "I": return p2(h % 12 === 0 ? 12 : h % 12);
        case "j": return String(yday + 1).padStart(3, "0");
        case "k": return String(h).padStart(2, " ");
        case "l": return String(h % 12 === 0 ? 12 : h % 12).padStart(2, " ");
        case "m": return p2(M + 1);
        case "M": return p2(mi);
        case "n": return "\n";
        case "p": return h < 12 ? "AM" : "PM";
        case "P": return h < 12 ? "am" : "pm";
        case "r": return conv("I") + ":" + conv("M") + ":" + conv("S") + " " + conv("p");
        case "R": return p2(h) + ":" + p2(mi);
        case "s": return String(Math.floor(secs));
        case "S": return p2(s);
        case "t": return "\t";
        case "T": return p2(h) + ":" + p2(mi) + ":" + p2(s);
        case "u": return String(w === 0 ? 7 : w);
        case "U": return p2(Math.floor((yday + 7 - w) / 7));
        case "V": return p2(iso().wk);
        case "w": return String(w);
        case "W": return p2(Math.floor((yday + 7 - ((w + 6) % 7)) / 7));
        case "x": return conv("D");
        case "X": return conv("T");
        case "y": return p2(Y % 100);
        case "Y": return String(Y);
        case "z": return "+0000";
        case "Z": return "UTC";
        case "%": return "%";
        default: return null;
      }
    };
    let out = "";
    for (let i = 0; i < fmt.length; i++) {
      if (fmt[i] !== "%" || i + 1 >= fmt.length) { out += fmt[i]; continue; }
      let j = i + 1;
      while (/[-_0^#EO]/.test(fmt[j] || "")) j++;
      const r = conv(fmt[j]);
      if (r == null) { out += fmt.slice(i, j + 1); i = j; continue; }
      out += r;
      i = j;
    }
    return out;
  }

  /* ================================================================ */
  /* The interpreter                                                    */
  /* ================================================================ */
  class Awk {
    constructor(ctx, name) {
      this.ctx = ctx;
      this.name = name;
      this.prog = { rules: [], funcs: Object.create(null), calls: [] };
      this.g = Object.create(null);     // global cells
      this.frame = null;                // local cells of the running function
      this.rec = "";
      this.fields = null;               // [ , $1, $2, ...] values, null = not split yet
      this.nf = 0;
      this.recFS = " ";
      this.splitMode = "FS";            // FS | FPAT | FIELDWIDTHS | CSV
      this.outs = new Map();
      this.ins = new Map();
      this.obuf = "";
      this.tty = ctx.tty;
      this.curLine = 0;
      this.curSrc = null;
      this.rng = new GawkRandom();
      this.seed = 1;
      this.sandbox = false;
      this.csv = false;
      this.exitCode = 0;
      this.steps = 0;
      this.t0 = Date.now();
      this.rangeState = [];
      this.mainInput = null;
      this.warned = new Set();
      this.ext = Object.create(null);   // functions from loaded extensions
    }

    // ---- cells and globals -------------------------------------------
    cell(name) { return this.g[name] || (this.g[name] = { v: undefined, name }); }
    setG(name, v) { this.cell(name).v = v; }
    getG(name) { const c = this.g[name]; return c ? c.v : undefined; }
    gStr(name) { return this.toStr(this.getScalarCell(this.cell(name))); }
    gNum(name) { return this.toNum(this.getScalarCell(this.cell(name))); }
    refCell(ref) {
      if (ref.local >= 0) return this.frame[ref.local];
      return this.g[ref.name] || (this.g[ref.name] = { v: undefined, name: ref.name });
    }
    getScalarCell(c) {
      const v = c.v;
      if (v instanceof AwkArray) this.fatal("attempt to use array `" + c.name + "' in a scalar context");
      return v;
    }
    getArr(c) {
      if (c.v instanceof AwkArray) return c.v;
      if (c.v === undefined && !c.scalarSet) {
        const a = new AwkArray();
        for (let x = c; x; x = x.up) if (x.v === undefined) x.v = a; else break;
        return a;
      }
      this.fatal("attempt to use scalar " + (c.param ? "parameter " : "") + "`" + c.name + "' as an array");
    }

    // ---- conversions -------------------------------------------------
    toNum(v) {
      if (typeof v === "number") return v;
      if (v === undefined) return 0;
      if (v instanceof SN) return v.n;
      if (v instanceof AwkArray) this.fatal("attempt to use array in a scalar context");
      if (v instanceof RegexVal) return 0;
      return strToNum(v);
    }
    numToStr(n, fmtName) {
      if (Number.isInteger(n)) return intStr(n);
      if (!isFinite(n)) return special(n);
      const fmt = this.gStr(fmtName);
      if (!/^[^%]*%[-+ #0']*\d*(\.\d*)?[aAeEfFgG][^%]*$/.test(fmt.replace(/%%/g, ""))) {
        const w = "bad `" + fmtName + "' specification `" + fmt + "'";
        if (!this.warned.has(w)) { this.warned.add(w); this.warning(w); }
        if (!/%[-+ #0']*\d*(\.\d*)?[diouxXcs]/.test(fmt)) return formatTree(this, "%.6g", [n]);
      }
      return formatTree(this, fmt, [n]);
    }
    toStr(v) {
      if (typeof v === "string") return v;
      if (typeof v === "number") return this.numToStr(v, "CONVFMT");
      if (v === undefined) return "";
      if (v instanceof SN) return v.s;
      if (v instanceof RegexVal) return v.src;
      if (v instanceof AwkArray) this.fatal("attempt to use array in a scalar context");
      return String(v);
    }
    toOutStr(v) {
      if (typeof v === "number") return this.numToStr(v, "OFMT");
      return this.toStr(v);
    }
    truthy(v) {
      if (typeof v === "number") return v !== 0;
      if (v === undefined) return false;
      if (v instanceof SN) return v.n !== 0;
      return this.toStr(v) !== "";
    }
    compare(a, b) {
      if (isNumish(a) && isNumish(b)) {
        const x = this.toNum(a), y = this.toNum(b);
        if (x !== x || y !== y) return x !== x && y !== y ? 0 : x !== x ? 1 : -1;
        return x < y ? -1 : x > y ? 1 : 0;
      }
      let s = this.toStr(a), t = this.toStr(b);
      if (this.icase()) { s = s.toLowerCase(); t = t.toLowerCase(); }
      return s < t ? -1 : s > t ? 1 : 0;
    }
    icase() { const c = this.g.IGNORECASE; return !!(c && c.v !== undefined && this.truthy(c.v)); }
    subKey(subs) {
      if (subs.length === 1) return this.keyOf(this.eval(subs[0]));
      const sep = this.gStr("SUBSEP");
      return subs.map((e) => this.keyOf(this.eval(e))).join(sep);
    }
    keyOf(v) {
      if (typeof v === "number") return Number.isInteger(v) ? intStr(v) : this.numToStr(v, "CONVFMT");
      return this.toStr(v);
    }

    // ---- messages ----------------------------------------------------
    loc(withLine) {
      let s = "";
      if (withLine && this.curLine > 0) s += (this.curSrc || "cmd. line") + ":" + this.curLine + ": ";
      const fnr = this.g.FNR ? this.toNum(this.g.FNR.v) : 0;
      if (fnr > 0) s += "(FILENAME=" + this.gStr("FILENAME") + " FNR=" + intStr(Math.trunc(fnr)) + ") ";
      return s;
    }
    fatal(msg, noLine) { throw new AwkFatal(msg, noLine); }
    warning(msg, noLine) {
      this.flushOut();
      this.ctx.err(this.name + ": " + this.loc(!noLine) + "warning: " + msg + "\n");
    }

    // ---- output ------------------------------------------------------
    stdout(s) {
      if (this.tty) { this.ctx.out(s); return; }
      this.obuf += s;
      if (this.obuf.length > 65536) this.flushOut();
    }
    flushOut() { if (this.obuf) { const b = this.obuf; this.obuf = ""; this.ctx.out(b); } }
    output(redir, text) {
      if (!redir) { this.stdout(text); return; }
      const name = this.toStr(this.eval(redir.e));
      if (this.sandbox) this.fatal("redirection not allowed in sandbox mode");
      if (name === "") this.fatal("expression for `" + redir.op + "' redirection has null string value");
      let o = this.outs.get(name);
      if (!o) o = this.openOut(name, redir.op);
      this.writeOut(o, text);
    }
    openOut(name, op) {
      let o;
      if (op === "|") {
        this.flushOut();
        o = { kind: "pipe", name, buf: "" };
      } else if (name === "/dev/stdout" || name === "/dev/fd/1" || name === "-") o = { kind: "stdout", name };
      else if (name === "/dev/stderr" || name === "/dev/fd/2") o = { kind: "stderr", name };
      else {
        const fs = this.ctx.fs;
        try {
          if (fs.exists(name) && fs.stat(name).type === "dir") throw new G.FsError("EISDIR", name);
          if (op === ">>") fs.write(name, "", { append: true });
          else fs.write(name, "");
        } catch (e) {
          if (e instanceof G.FsError) this.fatal("cannot redirect to `" + name + "': " + e.message);
          throw e;
        }
        o = { kind: "file", name };
      }
      this.outs.set(name, o);
      return o;
    }
    writeOut(o, text) {
      switch (o.kind) {
        case "stdout": this.stdout(text); return;
        case "stderr": this.flushOut(); this.ctx.err(text); return;
        case "pipe": o.buf += text; return;
        default:
          try { this.ctx.fs.write(o.name, text, { append: true }); } catch (e) {
            if (e instanceof G.FsError) this.fatal("cannot redirect to `" + o.name + "': " + e.message);
            throw e;
          }
      }
    }
    runCmd(cmd, stdin) {
      // changes to ENVIRON are passed on to the command, as gawk does
      let pre = "";
      const envArr = this.g.ENVIRON && this.g.ENVIRON.v;
      if (envArr instanceof AwkArray) {
        const base = this.ctx.env || {};
        for (const k of envArr.keys()) {
          if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(k)) continue;
          const v = this.toStr(envArr.get(k));
          if (base[k] !== v) pre += "export " + k + "=" + G.quote(v) + "; ";
        }
        for (const k of Object.keys(base)) if (!envArr.has(k) && /^[A-Za-z_][A-Za-z0-9_]*$/.test(k)) pre += "unset " + k + "; ";
      }
      return this.ctx.sh.run(pre + cmd, stdin != null ? { stdin } : {});
    }
    closeOut(o) {
      this.outs.delete(o.name);
      if (o.kind === "pipe") {
        const r = this.runCmd(o.name, o.buf);
        if (r.stdout) this.ctx.out(r.stdout);
        if (r.stderr) this.ctx.err(r.stderr);
        return r.status;
      }
      return 0;
    }
    closeAll() {
      for (const o of Array.from(this.outs.values())) this.closeOut(o);
      this.ins.clear();
    }

    // ---- records and fields ------------------------------------------
    setRecord(s) {
      this.rec = s;
      this.fields = null;
      this.recFS = this.currentFS();
    }
    currentFS() { const c = this.g.FS; return c ? this.toStr(c.v) : " "; }
    splitRecord() {
      const parts = this.splitWith(this.rec, this.recFS, true);
      this.fields = [undefined];
      for (const p of parts) this.fields.push(mkInput(p));
      this.nf = parts.length;
    }
    splitWith(s, fs, isRecord) {
      if (isRecord && this.splitMode === "FPAT") return this.patsplitStr(s, this.gStr("FPAT")).parts;
      if (isRecord && this.splitMode === "FIELDWIDTHS") return this.fwSplit(s);
      if (isRecord && this.csv) return csvSplit(s);
      return this.fieldSplit(s, fs, isRecord).parts;
    }
    // returns { parts, seps }
    fieldSplit(s, fs, isRecord, isRegex) {
      const parts = [], seps = [];
      const para = isRecord && this.paragraph;
      if (fs === " " && !isRegex) {
        const re = /[ \t\n]+/g;
        let m = /^[ \t\n]*/.exec(s);
        let pos = m[0].length;
        seps.push(m[0]);
        if (pos >= s.length) return { parts, seps: [s] };
        for (;;) {
          re.lastIndex = pos;
          const mm = re.exec(s);
          if (!mm) { parts.push(s.slice(pos)); break; }
          parts.push(s.slice(pos, mm.index));
          seps.push(mm[0]);
          pos = mm.index + mm[0].length;
          if (pos >= s.length) break;
        }
        return { parts, seps };
      }
      if (s === "") return { parts, seps };
      if (fs === "") {
        for (const ch of s) parts.push(ch);
        return { parts, seps };
      }
      if (fs.length === 1 && fs !== "\\" && !para && !isRegex) {
        const arr = s.split(fs);
        for (let i = 0; i < arr.length; i++) { parts.push(arr[i]); if (i) seps.push(fs); }
        seps.unshift(undefined);
        return { parts, seps: seps.slice(1) };
      }
      let src = fs;
      if (fs.length === 1 && !isRegex) src = fs === "\\" ? "\\\\" : G.escapeRegExp(fs).replace(/\\\//g, "/");
      if (para) src = "(" + src + ")|\n";
      const r = compileRe(src, this.icase());
      let pos = 0;
      let start = 0;
      for (;;) {
        const m = reSearch(r, s, pos);
        if (!m || m.index >= s.length) break;
        if (m.end === m.index) { pos = m.index + 1; if (pos > s.length) break; continue; }
        parts.push(s.slice(start, m.index));
        seps.push(s.slice(m.index, m.end));
        start = pos = m.end;
        if (pos >= s.length) break;
      }
      parts.push(s.slice(start));
      return { parts, seps };
    }
    fwSplit(s) {
      const spec = this.gStr("FIELDWIDTHS").trim().split(/\s+/).filter(Boolean);
      const parts = [];
      let pos = 0;
      const chars = Array.from(s);
      for (const w of spec) {
        if (pos >= chars.length) break;
        let skip = 0, width;
        const m = /^(?:(\d+):)?(\d+|\*)$/.exec(w);
        if (!m) break;
        if (m[1]) skip = parseInt(m[1], 10);
        pos += skip;
        width = m[2] === "*" ? chars.length - pos : parseInt(m[2], 10);
        parts.push(chars.slice(pos, pos + width).join(""));
        pos += width;
      }
      return parts;
    }
    patsplitStr(s, fpat) {
      const parts = [], seps = [];
      const r = compileRe(fpat, this.icase());
      let pos = 0, last = 0;
      let prevEnd = -1;
      while (pos <= s.length) {
        const m = reSearch(r, s, pos);
        if (!m) break;
        if (m.end === m.index) {
          if (m.index === prevEnd) { pos = m.index + 1; continue; }
        }
        seps.push(s.slice(last, m.index));
        parts.push(s.slice(m.index, m.end));
        last = m.end;
        prevEnd = m.end;
        pos = m.end > m.index ? m.end : m.index + 1;
      }
      seps.push(s.slice(last));
      return { parts, seps };
    }
    getField(i) {
      if (i === 0) return mkInput(this.rec);
      if (!this.fields) this.splitRecord();
      if (i > this.nf) return undefined;
      return this.fields[i];
    }
    fieldIndex(v) {
      const n = Math.trunc(this.toNum(v));
      if (n < 0 || n !== n) this.fatal("attempt to access field " + (n !== n ? "nan" : intStr(n)));
      return n;
    }
    setField(i, v) {
      if (i === 0) { this.setRecord(this.toStr(v)); return; }
      if (!this.fields) this.splitRecord();
      while (this.nf < i) { this.nf++; this.fields[this.nf] = ""; }
      this.fields[i] = v;
      this.rebuild();
    }
    getNF() { if (!this.fields) this.splitRecord(); return this.nf; }
    setNF(v) {
      let n = Math.trunc(this.toNum(v));
      if (n < 0) this.fatal("NF set to negative value");
      if (!this.fields) this.splitRecord();
      if (n < this.nf) this.fields.length = n + 1;
      else while (this.fields.length <= n) this.fields.push("");
      this.nf = n;
      this.rebuild();
    }
    rebuild() {
      const ofs = this.gStr("OFS");
      let s = "";
      for (let i = 1; i <= this.nf; i++) {
        if (i > 1) s += ofs;
        const v = this.fields[i];
        s += typeof v === "number" ? this.numToStr(v, "CONVFMT") : this.toStr(v);
      }
      this.rec = s;
    }

    // ---- input readers -----------------------------------------------
    mkReader(data) { return { data, pos: 0 }; }
    readRecord(rd) {
      const data = rd.data;
      if (rd.pos >= data.length) return null;
      const rs = this.gStr("RS");
      let rec, rt = "";
      if (rs.length === 1) {   // one character: literal and case-sensitive even with IGNORECASE
        const k = data.indexOf(rs, rd.pos);
        if (k < 0) { rec = data.slice(rd.pos); rd.pos = data.length; }
        else { rec = data.slice(rd.pos, k); rt = rs; rd.pos = k + 1; }
      } else if (rs === "") {
        let p = rd.pos;
        while (p < data.length && data[p] === "\n") p++;
        if (p >= data.length) { rd.pos = data.length; return null; }
        const re = /\n\n+/g;
        re.lastIndex = p;
        const m = re.exec(data);
        if (!m) {
          let e = data.length;
          while (e > p && data[e - 1] === "\n") e--;
          rec = data.slice(p, e);
          rt = data.slice(e);
          rd.pos = data.length;
        } else {
          rec = data.slice(p, m.index);
          rt = m[0];
          rd.pos = m.index + m[0].length;
        }
      } else {
        const r = compileRe(rs, this.icase());
        let from = rd.pos, m = null;
        for (;;) {
          m = reSearch(r, data, from);
          if (!m || m.end > m.index) break;
          from = m.index + 1;
          if (from > data.length) { m = null; break; }
        }
        if (!m) { rec = data.slice(rd.pos); rd.pos = data.length; }
        else { rec = data.slice(rd.pos, m.index); rt = data.slice(m.index, m.end); rd.pos = m.end; }
      }
      this.setG("RT", rt);
      return rec;
    }
    get paragraph() { return this.gStr("RS") === "" ; }

    // main input: iterate over ARGV
    nextMain() {
      const mi = this.mainInput || (this.mainInput = { argi: 1, rd: null, used: false, done: false });
      for (;;) {
        if (mi.done) return null;
        if (mi.rd) {
          const rec = this.readRecord(mi.rd);
          if (rec != null) return rec;
          mi.rd = null;
          this.runFileRules("ENDFILE");
          continue;
        }
        // open the next file
        const argc = this.toNum(this.getG("ARGC"));
        const argv = this.getArr(this.cell("ARGV"));
        let opened = false;
        while (mi.argi < argc) {
          const i = mi.argi++;
          const key = String(i);
          if (!argv.has(key)) continue;
          const arg = this.toStr(argv.get(key));
          if (arg === "") continue;
          const am = /^([A-Za-z_][A-Za-z0-9_]*)=([\s\S]*)$/.exec(arg);
          if (am) { this.cmdAssign(am[1], am[2]); continue; }
          if (this.openMain(arg)) { opened = true; break; }
        }
        if (!opened) {
          if (mi.used) { mi.done = true; return null; }
          mi.used = true;
          this.setG("FILENAME", "-");
          this.setG("FNR", 0);
          mi.rd = this.mkReader(this.takeStdin());
          this.runFileRules("BEGINFILE");
          continue;
        }
      }
    }
    openMain(name) {
      const mi = this.mainInput;
      mi.used = true;
      let data;
      if (name === "-" || name === "/dev/stdin" || name === "/dev/fd/0") data = this.takeStdin();
      else {
        try {
          const st = this.ctx.fs.stat(name);
          if (st.type === "dir") {
            this.warning("command line argument `" + name + "' is a directory: skipped", true);
            return false;
          }
          data = this.ctx.fs.read(name);
        } catch (e) {
          if (!(e instanceof G.FsError)) throw e;
          this.setG("FILENAME", name);
          this.setG("FNR", 0);
          if (this.prog.rules.some((r) => r.kind === "BEGINFILE")) {
            this.setG("ERRNO", e.message);
            mi.skipFile = false;
            this.runFileRules("BEGINFILE");
            this.setG("ERRNO", "");
            if (mi.skipFile) return false;
          }
          this.curLine = 0;
          this.fatal("cannot open file `" + name + "' for reading: " + e.message, true);
        }
      }
      this.setG("FILENAME", name);
      this.setG("FNR", 0);
      mi.rd = this.mkReader(data);
      mi.skipFile = false;
      this.runFileRules("BEGINFILE");
      if (mi.skipFile) { mi.rd = null; }
      return true;
    }
    runFileRules(kind) {
      for (const r of this.prog.rules) {
        if (r.kind !== kind) continue;
        this.curSrc = r.src;
        try { this.execBlock(r.action); } catch (e) {
          if (e === NEXTFILE) { if (this.mainInput) this.mainInput.skipFile = true; return; }
          throw e;
        }
      }
    }
    cmdAssign(name, value) {
      if (this.prog.funcs[name]) this.fatal("cannot use function `" + name + "' as variable name", true);
      const v = mkInput(processEscapes(value, (m) => this.warning(m, true)));
      if (SPECIAL_VARS.has(name)) { this.setNF(v); return; }
      const c = this.cell(name);
      if (c.v instanceof AwkArray) this.fatal("cannot assign to array `" + name + "'", true);
      c.v = v;
      this.assigned(name);
    }
    assigned(name) {
      if (name === "FS") this.splitMode = "FS";
      else if (name === "FPAT") this.splitMode = "FPAT";
      else if (name === "FIELDWIDTHS") this.splitMode = "FIELDWIDTHS";
    }
    // Standard input is read in one go by whichever reader opens it first (gawk buffers it),
    // so a later reader of "-" or /dev/stdin sees end of file.
    takeStdin() {
      if (this.stdinTaken) return "";
      this.stdinTaken = true;
      return this.ctx.stdin || "";
    }
    // getline < file / cmd | getline: read one record from a named source
    getlineFrom(name, isCmd) {
      let rd = this.ins.get(name);
      if (!rd) {
        if (isCmd) {
          if (this.sandbox) this.fatal("redirection not allowed in sandbox mode");
          this.flushOut();
          const r = this.runCmd(name);
          if (r.stderr) this.ctx.err(r.stderr);
          rd = this.mkReader(r.stdout);
          rd.status = r.status;
          rd.cmd = true;
        } else {
          if (this.sandbox) this.fatal("redirection not allowed in sandbox mode");
          let data;
          if (name === "-" || name === "/dev/stdin" || name === "/dev/fd/0") data = this.takeStdin();
          else {
            try {
              if (this.ctx.fs.stat(name).type === "dir") throw new G.FsError("EISDIR", name);
              data = this.ctx.fs.read(name);
            } catch (e) {
              if (!(e instanceof G.FsError)) throw e;
              this.setG("ERRNO", e.message);
              return -1;
            }
          }
          rd = this.mkReader(data);
        }
        this.ins.set(name, rd);
      }
      return this.readRecord(rd);
    }

    // ---- running -----------------------------------------------------
    guard() {
      if ((++this.steps & 1023) === 0 && Date.now() - this.t0 > G.MAX_MS) {
        throw new AwkFatal("sandbox: program stopped after " + G.MAX_MS / 1000 + " seconds", true);
      }
    }
    run() {
      const rules = this.prog.rules;
      const begins = rules.filter((r) => r.kind === "BEGIN");
      const mains = rules.filter((r) => r.kind === "main");
      const ends = rules.filter((r) => r.kind === "END");
      const files = rules.filter((r) => r.kind === "BEGINFILE" || r.kind === "ENDFILE");
      let exiting = false;
      try {
        for (const r of begins) { this.curSrc = r.src; this.execBlock(r.action); }
      } catch (e) {
        if (e instanceof ExitX) { exiting = true; this.exitCode = e.code; } else throw e;
      }
      if (!exiting && (mains.length || ends.length || files.length)) {
        try {
          this.mainLoop(mains);
        } catch (e) {
          if (e instanceof ExitX) { exiting = true; this.exitCode = e.code; } else throw e;
        }
      }
      this.curLine = 0;
      try {
        for (const r of ends) { this.curSrc = r.src; this.execBlock(r.action); }
      } catch (e) {
        if (e instanceof ExitX) this.exitCode = e.code; else throw e;
      }
    }
    mainLoop(mains) {
      this.rangeState = mains.map(() => false);
      for (;;) {
        const rec = this.nextMain();
        if (rec == null) return;
        this.incr("NR");
        this.incr("FNR");
        this.setRecord(rec);
        try {
          for (let i = 0; i < mains.length; i++) {
            const r = mains[i];
            if (!this.matchRule(r, i)) continue;
            this.curSrc = r.src;
            if (r.action) this.execBlock(r.action);
            else this.stdout(this.rec + this.gStr("ORS"));
          }
        } catch (e) {
          if (e === NEXT) continue;
          if (e === NEXTFILE) {
            if (this.mainInput && this.mainInput.rd) { this.mainInput.rd = null; this.runFileRules("ENDFILE"); }
            continue;
          }
          throw e;
        }
      }
    }
    incr(name) { const c = this.cell(name); c.v = this.toNum(c.v) + 1; }
    matchRule(r, i) {
      if (!r.pattern) return true;
      this.curLine = r.line;
      this.curSrc = r.src || this.curSrc;
      if (!r.range) return this.truthy(this.eval(r.pattern));
      if (!this.rangeState[i]) {
        if (!this.truthy(this.eval(r.pattern))) return false;
        if (!this.truthy(this.eval(r.pattern2))) this.rangeState[i] = true;
        return true;
      }
      if (this.truthy(this.eval(r.pattern2))) this.rangeState[i] = false;
      return true;
    }

    // ---- statements --------------------------------------------------
    execBlock(b) {
      const body = b.body;
      for (let i = 0; i < body.length; i++) this.exec(body[i]);
    }
    exec(s) {
      if (s.line) this.curLine = s.line;
      return EXEC[s.t](this, s);
    }
    sortedKeys(arr) {
      const keys = arr.keys();
      const pc = this.g.PROCINFO && this.g.PROCINFO.v instanceof AwkArray ? this.g.PROCINFO.v : null;
      const how = pc && pc.has("sorted_in") ? this.toStr(pc.get("sorted_in")) : "";
      if (!how || how === "@unsorted") return keys;
      return this.sortList(arr, keys, how);
    }
    sortList(arr, keys, how) {
      const strc = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
      const numv = (k) => strToNum(k);
      const val = (k) => arr.get(k);
      const typeRank = (v) => (v instanceof AwkArray ? 3 : isNumish(v) && !(v === undefined) ? 0 : v === undefined ? 0 : 1);
      const cmpVal = (va, vb) => {
        const ra = typeRank(va), rb = typeRank(vb);
        if (ra !== rb) return ra - rb;
        if (ra === 0) return this.toNum(va) - this.toNum(vb);
        if (ra === 1) return strc(this.toStr(va), this.toStr(vb));
        return 0;
      };
      let cmp;
      switch (how) {
        case "@ind_str_asc": cmp = (a, b) => strc(a, b); break;
        case "@ind_str_desc": cmp = (a, b) => strc(b, a); break;
        case "@ind_num_asc": cmp = (a, b) => numv(a) - numv(b) || strc(a, b); break;
        case "@ind_num_desc": cmp = (a, b) => numv(b) - numv(a) || strc(b, a); break;
        case "@val_type_asc": case "@val_num_asc":
          cmp = how === "@val_num_asc" ? (a, b) => (this.toNum(val(a)) - this.toNum(val(b))) || strc(a, b) : (a, b) => cmpVal(val(a), val(b)) || strc(a, b);
          break;
        case "@val_type_desc": case "@val_num_desc":
          cmp = how === "@val_num_desc" ? (a, b) => (this.toNum(val(b)) - this.toNum(val(a))) || strc(b, a) : (a, b) => cmpVal(val(b), val(a)) || strc(b, a);
          break;
        case "@val_str_asc": cmp = (a, b) => strc(this.toStr(val(a)), this.toStr(val(b))) || strc(a, b); break;
        case "@val_str_desc": cmp = (a, b) => strc(this.toStr(val(b)), this.toStr(val(a))) || strc(b, a); break;
        default: {
          const f = this.prog.funcs[how];
          if (!f) this.fatal("sort comparison function `" + how + "' is not defined");
          cmp = (a, b) => this.toNum(this.callFunc(f, [arr.keyVal(a), val(a), arr.keyVal(b), val(b)]));
        }
      }
      return keys.slice().sort(cmp);
    }

    // ---- expressions -------------------------------------------------
    evalScalar(n) {
      const v = this.eval(n);
      if (v instanceof AwkArray) this.fatal("attempt to use array `" + (n.name || "") + "' in a scalar context");
      return v;
    }
    // small dispatch functions keep each JavaScript stack frame small, so
    // recursive awk functions can nest deeply
    eval(n) { return EVAL[n.t](this, n); }
    // a reference to an lvalue, with its subscript or field number evaluated once
    lvRef(lv) {
      if (lv.t === "index") {
        const arr = this.getArr(this.refCell(lv.ref));
        const k = this.subKey(lv.subs);
        return {
          get: () => { if (!arr.has(k)) arr.set(k, undefined, false); const v = arr.get(k); if (v instanceof AwkArray) this.fatal("attempt to use array `" + lv.ref.name + "[\"" + k + "\"]' in a scalar context"); return v; },
          set: (v) => arr.set(k, v, false),
        };
      }
      if (lv.t === "field") {
        const i = this.fieldIndex(this.eval(lv.e));
        return { get: () => this.getField(i), set: (v) => this.setField(i, v) };
      }
      return { get: () => this.eval(lv), set: (v) => this.assignTo(lv, v) };
    }
    arith(op, a, b) {
      let r;
      switch (op) {
        case "+": r = a + b; break;
        case "-": r = a - b; break;
        case "*": r = a * b; break;
        case "/": if (b === 0) this.fatal("division by zero attempted"); r = a / b; break;
        case "%": if (b === 0) this.fatal("division by zero attempted in `%'"); r = a % b; break;
        case "^": r = pow(a, b); break;
        default: r = 0;
      }
      if (r !== r && a === a && b === b) return negNaN;
      return r;
    }
    evalAssign(n) {
      if (n.op === "=") {
        let v = this.eval(n.e);
        if (v instanceof AwkArray) this.fatal("attempt to use array in a scalar context");
        if (v instanceof RegexVal && n.lv.t !== "var") v = v.src;
        this.assignTo(n.lv, v);
        return v;
      }
      // compound: evaluate the target once
      const r = this.lvRef(n.lv);
      const rhs = this.toNum(this.eval(n.e));
      const v = this.arith(n.op[0], this.toNum(r.get()), rhs);
      r.set(v);
      return v;
    }
    assignTo(lv, v) {
      switch (lv.t) {
        case "var": {
          const c = this.refCell(lv);
          if (c.v instanceof AwkArray) this.fatal("attempt to use array `" + lv.name + "' in a scalar context");
          c.v = v;
          if (lv.local >= 0) c.scalarSet = true;
          if (lv.watched) this.assigned(lv.name);
          return;
        }
        case "NF": this.setNF(v); return;
        case "index": {
          const arr = this.getArr(this.refCell(lv.ref));
          arr.set(this.subKey(lv.subs), v, false);
          return;
        }
        case "field": this.setField(this.fieldIndex(this.eval(lv.e)), v); return;
      }
    }
    reOf(node) {
      // a regex node, a typed regexp value, or a dynamic regexp from a string
      if (node.t === "regex") return compileRe(node.src, this.icase());
      const v = this.eval(node);
      if (v instanceof RegexVal) return compileRe(v.src, this.icase());
      return compileRe(this.toStr(v), this.icase(), (m) => this.reWarn(m));
    }
    reWarn(m) { if (!this.warned.has(m)) { this.warned.add(m); this.warning(m); } }
    reTest(node, s) {
      const r = this.reOf(node);
      r.js.lastIndex = 0;
      return r.js.test(s);
    }

    // ---- user functions ----------------------------------------------
    call(n) {
      const f = this.prog.funcs[n.name];
      if (!f && this.ext[n.name]) return this.ext[n.name](n.args);
      if (!f) this.fatal("function `" + n.name + "' not defined");
      if (n.args.length > f.params.length) this.fatal("function `" + n.name + "' called with more arguments than declared");
      const cells = [];
      for (let i = 0; i < f.params.length; i++) {
        const pname = f.params[i];
        if (i >= n.args.length) { cells.push({ v: undefined, name: pname, param: true }); continue; }
        const a = n.args[i];
        if (a.t === "var") {
          const c = this.refCell(a);
          if (c.v instanceof AwkArray) { cells.push({ v: c.v, name: pname }); continue; }
          if (c.v === undefined && !c.scalarSet) { cells.push({ v: undefined, name: pname, up: c }); continue; }
          cells.push({ v: c.v, name: pname, param: true });
          continue;
        }
        const v = this.eval(a);
        cells.push({ v, name: pname, param: true });
      }
      return this.invoke(f, cells, n.line);
    }
    callFunc(f, vals) {
      const cells = f.params.map((p, i) => ({ v: vals[i], name: p }));
      return this.invoke(f, cells, this.curLine);
    }
    invoke(f, cells, line) {
      const saved = this.frame, savedLine = this.curLine, savedSrc = this.curSrc;
      this.frame = cells;
      this.curSrc = f.src;
      if (++this.depth > 3000) this.fatal("function call nesting is too deep");
      try {
        this.execBlock(f.body);
        return undefined;
      } catch (e) {
        if (e instanceof ReturnX) return e.v;
        throw e;
      } finally {
        this.depth--;
        this.frame = saved;
        this.curLine = savedLine;
        this.curSrc = savedSrc;
      }
    }

    // ---- getline -----------------------------------------------------
    getline(n) {
      if (n.kind === "simple") {
        const rec = this.nextMain();
        if (rec == null) return 0;
        this.incr("NR");
        this.incr("FNR");
        if (n.lv) this.assignTo(n.lv, mkInput(rec));
        else this.setRecord(rec);
        return 1;
      }
      const name = this.toStr(this.eval(n.src));
      if (name === "" && !this.sandbox) this.fatal("expression for `" + (n.kind === "cmd" ? "|" : "<") + "' redirection has null string value");
      const rec = this.getlineFrom(name, n.kind === "cmd");
      if (rec === -1) return -1;
      if (rec == null) return 0;
      if (n.lv) this.assignTo(n.lv, mkInput(rec));
      else this.setRecord(rec);
      return 1;
    }

    // ---- built-in functions ------------------------------------------
    arrArg(node, fname, pos) {
      const what = fname + ": " + ["first", "second", "third", "fourth"][pos] + " argument is not an array";
      if (node.t !== "var") this.fatal(what);
      const c = this.refCell(node);
      if (c.v !== undefined && !(c.v instanceof AwkArray)) this.fatal(what);
      if (c.v === undefined && c.scalarSet) this.fatal(what);
      return this.getArr(c);
    }
    builtin(n) {
      const a = n.args;
      const S = (i) => this.toStr(this.evalScalar(a[i]));
      const N = (i) => this.toNum(this.evalScalar(a[i]));
      switch (n.name) {
        case "length": {
          if (!a.length) return charLen(this.rec);
          if (a[0].t === "var") {
            const c = this.refCell(a[0]);
            if (c.v instanceof AwkArray) return c.v.size;
            if (c.v === undefined && c.up && c.up.v instanceof AwkArray) return c.up.v.size;
          }
          return charLen(S(0));
        }
        case "substr": {
          const s = S(0);
          let dIndex = N(1);
          let len = 0;
          const chars = Array.from(s);
          if (a.length === 3) {
            const dLen = N(2);
            if (!(dLen >= 1)) return "";
            len = Math.trunc(Math.min(dLen, 1e15));
          }
          if (!(dIndex >= 1)) dIndex = 1;
          const idx = Math.trunc(Math.min(dIndex, 1e15)) - 1;
          if (a.length < 3) len = chars.length - idx;
          if (s === "" || idx >= chars.length) return "";
          if (len > chars.length - idx) len = chars.length - idx;
          return chars.slice(idx, idx + len).join("");
        }
        case "index": {
          const s = S(0);
          let t;
          const v = this.eval(a[1]);
          if (v instanceof RegexVal) this.fatal("index: regexp constant as second argument is not allowed");
          t = this.toStr(v);
          let k = this.icase() ? s.toLowerCase().indexOf(t.toLowerCase()) : s.indexOf(t);
          if (k < 0) return 0;
          return charLen(s.slice(0, k)) + 1;
        }
        case "split": return this.doSplit(n);
        case "patsplit": return this.doPatsplit(n);
        case "sub": case "gsub": return this.doSub(n, n.name === "gsub");
        case "gensub": return this.doGensub(n);
        case "match": return this.doMatch(n);
        case "sprintf": {
          if (!a.length) this.fatal("sprintf: no arguments");
          const vals = a.map((x) => this.evalScalar(x));
          return formatTree(this, this.toStr(vals[0]), vals.slice(1));
        }
        case "tolower": return mapChars(S(0), (c) => c.toLowerCase());
        case "toupper": return mapChars(S(0), (c) => c.toUpperCase());
        case "int": return Math.trunc(N(0));
        case "sqrt": {
          const x = N(0);
          if (x < 0) this.warning("sqrt: called with negative argument " + this.numToStr(x, "CONVFMT"));
          return x < 0 ? negNaN : Math.sqrt(x);
        }
        case "exp": {
          const x = N(0);
          const r = Math.exp(x);
          if (!isFinite(r) && isFinite(x)) this.warning("exp: argument " + this.numToStr(x, "CONVFMT") + " is out of range");
          return r;
        }
        case "log": {
          const x = N(0);
          if (x < 0) this.warning("log: received negative argument " + this.numToStr(x, "CONVFMT"));
          return x < 0 ? negNaN : Math.log(x);
        }
        case "sin": return Math.sin(N(0));
        case "cos": return Math.cos(N(0));
        case "atan2": { const y = N(0), x = N(1); return Math.atan2(y, x); }
        case "rand": return this.rng.rand();
        case "srand": {
          const prev = this.seed;
          const s = a.length ? N(0) : Math.floor(this.ctx.now() / 1000);
          this.seed = Math.trunc(s);
          this.rng.init(Number(BigInt.asUintN(32, BigInt(Math.trunc(s) || 0))));
          return prev;
        }
        case "systime": return Math.floor(this.ctx.now() / 1000);
        case "strftime": {
          let fmt = "%a %b %e %H:%M:%S %Z %Y";
          let ts = Math.floor(this.ctx.now() / 1000);
          if (a.length >= 1) fmt = S(0);
          if (a.length >= 2) {
            ts = Math.trunc(N(1));
          }
          if (a.length >= 3) this.eval(a[2]);
          return strftime(fmt, ts);
        }
        case "mktime": {
          const spec = S(0);
          if (a.length > 1) this.eval(a[1]);
          const m = /^\s*([-+]?\d+)\s+([-+]?\d+)\s+([-+]?\d+)\s+([-+]?\d+)\s+([-+]?\d+)\s+([-+]?\d+)(?:\s+([-+]?\d+))?/.exec(spec);
          if (!m) return -1;
          // days from the civil date (any year, months and days may overflow), in UTC
          let y = +m[1], mo = +m[2] - 1;
          y += Math.floor(mo / 12);
          mo = ((mo % 12) + 12) % 12;
          const yy = mo < 2 ? y - 1 : y;
          const era = Math.floor(yy / 400);
          const yoe = yy - era * 400;
          const mp = (mo + 10) % 12;
          const doy = Math.floor((153 * mp + 2) / 5);
          const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
          const days = era * 146097 + doe - 719468 + (+m[3] - 1);
          let secs = days * 86400 + +m[4] * 3600 + +m[5] * 60 + +m[6];
          if (m[7] != null && +m[7] > 0) secs -= 3600;   // DST flag set in a zone without DST (UTC)
          return secs;
        }
        case "asort": case "asorti": return this.doAsort(n, n.name === "asorti");
        case "system": {
          if (this.sandbox) this.fatal("'system' function not allowed in sandbox mode");
          const cmd = S(0);
          this.flushOut();
          const r = this.runCmd(cmd);
          if (r.stdout) this.ctx.out(r.stdout);
          if (r.stderr) this.ctx.err(r.stderr);
          return r.status;
        }
        case "close": {
          const name = S(0);
          if (a.length > 1) S(1);
          let st = -1;
          const o = this.outs.get(name);
          if (o) st = this.closeOut(o);
          const i = this.ins.get(name);
          if (i) { this.ins.delete(name); st = i.cmd ? i.status : 0; }
          return st;
        }
        case "fflush": {
          if (!a.length) { this.flushOut(); return 0; }
          const name = S(0);
          if (name === "" ) { this.flushOut(); return 0; }
          if (this.outs.has(name)) { const o = this.outs.get(name); if (o.kind === "stdout") this.flushOut(); return 0; }
          if (name === "/dev/stdout") { this.flushOut(); return 0; }
          if (name === "/dev/stderr") return 0;
          this.warning("fflush: `" + name + "' is not an open file, pipe or co-process");
          return -1;
        }
        case "strtonum": {
          const v = this.evalScalar(a[0]);
          if (typeof v === "number") return v;
          // like gawk: hex and octal only right at the start (no blanks, no sign); else a decimal number
          const s = this.toStr(v);
          let m;
          if ((m = /^0[xX]([0-9a-fA-F]+)/.exec(s))) return parseInt(m[1], 16);
          if ((m = /^0([0-7]+)(?![0-9.eE])/.exec(s))) return parseInt(m[1], 8);
          return strToNum(s);
        }
        case "and": case "or": case "xor": {
          let r = null;
          for (let i = a.length - 1; i >= 0; i--) {
            const x = N(i);
            if (x < 0) this.fatal(n.name + ": argument " + (i + 1) + " negative value " + formatTree(this, "%g", [x]) + " is not allowed");
            // gawk works on 53-bit unsigned values; a value past 2^64 converts to 0
            const b = x >= 2 ** 64 ? 0n : BigInt.asUintN(53, BigInt(Math.trunc(x)));
            r = r === null ? b : n.name === "and" ? r & b : n.name === "or" ? r | b : r ^ b;
          }
          return Number(r);
        }
        case "compl": {
          const x = N(0);
          if (x < 0) this.fatal("compl(" + formatTree(this, "%f", [x]) + "): negative value is not allowed");
          return Number(BigInt.asUintN(53, ~BigInt(Math.trunc(x))));
        }
        case "lshift": case "rshift": {
          const sh = N(1), x = N(0);
          if (x < 0 || sh < 0) this.fatal(n.name + "(" + formatTree(this, "%f, %f", [x, sh]) + "): negative values are not allowed");
          if (sh >= 64) return 0;
          const b = BigInt(Math.trunc(x)), k = BigInt(Math.trunc(sh));
          return Number(n.name === "lshift" ? BigInt.asUintN(64, b << k) : b >> k);
        }
        case "isarray": {
          if (a[0].t === "var") return this.refCell(a[0]).v instanceof AwkArray ? 1 : 0;
          if (a[0].t === "index") {
            const arr = this.getArr(this.refCell(a[0].ref));
            return arr.get(this.subKey(a[0].subs)) instanceof AwkArray ? 1 : 0;
          }
          this.eval(a[0]);
          return 0;
        }
        case "typeof": {
          let v;
          if (a[0].t === "var") {
            const c = this.refCell(a[0]);
            if (c.v instanceof AwkArray) return "array";
            if (c.v === undefined) return c.touched ? "unassigned" : "untyped";
            v = c.v;
          } else if (a[0].t === "index") {
            const arr = this.getArr(this.refCell(a[0].ref));
            const k = this.subKey(a[0].subs);
            if (!arr.has(k)) return "untyped";
            v = arr.get(k);
            if (v instanceof AwkArray) return "array";
            if (v === undefined) return "unassigned";
          } else v = this.eval(a[0]);
          if (v instanceof RegexVal) return "regexp";
          if (v instanceof SN) return "strnum";
          if (typeof v === "number") return "number";
          if (v === undefined) return "unassigned";
          return "string";
        }
        case "mkbool": return this.truthy(this.eval(a[0])) ? 1 : 0;
      }
      this.fatal("function `" + n.name + "' not defined");
      return undefined;
    }
    fsArg(node) {
      // split/patsplit separator argument: a regex constant or a string
      if (node.t === "regex") return { re: node.src };
      const v = this.eval(node);
      if (v instanceof RegexVal) return { re: v.src };
      return { s: this.toStr(v) };
    }
    doSplit(n) {
      const a = n.args;
      const s = this.toStr(this.evalScalar(a[0]));
      const arr = this.arrArg(a[1], "split", 1);
      let seps = null;
      if (a.length > 3) {
        seps = this.arrArg(a[3], "split", 3);
        if (seps === arr) this.fatal("split: cannot use the same array for second and fourth args");
      }
      let res;
      if (a.length < 3) {
        res = this.csv ? { parts: csvSplit(s), seps: [] } : this.fieldSplit(s, this.currentFS(), false);
      } else {
        const f = this.fsArg(a[2]);
        if (f.re != null) {
          res = this.fieldSplit(s, f.re, false, true);
        } else res = this.fieldSplit(s, f.s, false);
      }
      arr.clear();
      res.parts.forEach((p, i) => arr.set(String(i + 1), mkInput(p), true));
      if (seps) {
        seps.clear();
        const defaultFs = a.length < 3 ? this.currentFS() === " " : this.fsArg(a[2]).s === " ";
        if (defaultFs) {
          res.seps.forEach((p, i) => { if (p !== "" || i === 0) seps.set(String(i), p, true); });
          if (seps.has("0") && this.toStr(seps.get("0")) === "") seps.delete("0");
          // trailing whitespace goes into seps[n]
        } else res.seps.forEach((p, i) => seps.set(String(i + 1), p, true));
      }
      return res.parts.length;
    }
    doPatsplit(n) {
      const a = n.args;
      const s = this.toStr(this.evalScalar(a[0]));
      const arr = this.arrArg(a[1], "patsplit", 1);
      let fpat;
      if (a.length >= 3) { const f = this.fsArg(a[2]); fpat = f.re != null ? f.re : f.s; } else fpat = this.gStr("FPAT");
      if (fpat === "") this.fatal("patsplit: third argument must be non-null");
      const res = this.patsplitStr(s, fpat);
      arr.clear();
      res.parts.forEach((p, i) => arr.set(String(i + 1), mkInput(p), true));
      if (a.length >= 4) {
        const seps = this.arrArg(a[3], "patsplit", 3);
        seps.clear();
        res.seps.forEach((p, i) => { if (p !== "" || true) seps.set(String(i), p, true); });
        if (seps.has("0") && seps.get("0") === "") seps.delete("0");
        const last = String(res.seps.length - 1);
        if (seps.has(last) && seps.get(last) === "" && last !== "0") seps.delete(last);
      }
      return res.parts.length;
    }
    doMatch(n) {
      const a = n.args;
      const s = this.toStr(this.evalScalar(a[0]));
      const r = this.reOf(a[1]);
      const m = reSearch(r, s, 0);
      let arr = null;
      if (a.length > 2) { arr = this.arrArg(a[2], "match", 2); arr.clear(); }
      if (!m) { this.setG("RSTART", 0); this.setG("RLENGTH", -1); return 0; }
      const start = charLen(s.slice(0, m.index)) + 1;
      const len = charLen(s.slice(m.index, m.end));
      this.setG("RSTART", start);
      this.setG("RLENGTH", len);
      if (arr) {
        const sep = this.gStr("SUBSEP");
        const groups = m.m;
        // group 0 is the whole (longest) match
        arr.set("0", mkInput(s.slice(m.index, m.end)), true);
        arr.set("0" + sep + "start", start, false);
        arr.set("0" + sep + "length", len, false);
        for (let i = 1; i < groups.length; i++) {
          if (groups[i] === undefined) continue;
          const gs = groupStart(s, groups, i, m.index);
          arr.set(String(i), mkInput(groups[i]), true);
          arr.set(i + sep + "start", charLen(s.slice(0, gs)) + 1, false);
          arr.set(i + sep + "length", charLen(groups[i]), false);
        }
      }
      return start;
    }
    // sub/gsub: gawk's do_sub
    doSub(n, global) {
      const a = n.args;
      const r = this.reOf(a[0]);
      const repl = this.toStr(this.evalScalar(a[1]));
      let target, lv = null;
      if (a.length < 3) { lv = { set: (v) => this.setRecord(v) }; target = this.rec; }
      else if (isLvalue(a[2])) { lv = this.lvRef(a[2]); target = this.toStr(lv.get()); }
      else { target = this.toStr(this.evalScalar(a[2])); }
      const res = subst(r, target, repl, global ? -1 : 1, false);
      if (res.count > 0 && lv) lv.set(res.text);
      return res.count;
    }
    doGensub(n) {
      const a = n.args;
      const r = this.reOf(a[0]);
      const repl = this.toStr(this.evalScalar(a[1]));
      const howV = this.evalScalar(a[2]);
      const target = a.length > 3 ? this.toStr(this.evalScalar(a[3])) : this.rec;
      let how;
      const hs = this.toStr(howV);
      if (typeof howV !== "number" && /^[gG]/.test(hs)) how = -1;
      else {
        const d = this.toNum(howV);
        if (!(d >= 1)) { this.warning("gensub: third argument `" + hs + "' treated as 1"); how = 1; }
        else how = Math.trunc(d);
      }
      return subst(r, target, repl, how, true).text;
    }
    doAsort(n, byIndex) {
      const a = n.args;
      const fname = byIndex ? "asorti" : "asort";
      const src = this.arrArg(a[0], fname, 0);
      let dest = src;
      let how = byIndex ? "@ind_str_asc" : "@val_type_asc";
      if (a.length > 1) dest = this.arrArg(a[1], fname, 1);
      if (a.length > 2) how = this.toStr(this.evalScalar(a[2]));
      let items;
      const keys = src.keys();
      if (byIndex) {
        let order = keys;
        if (how.startsWith("@ind_") || how.startsWith("@val_")) order = this.sortList(src, keys, how);
        else order = this.sortList(src, keys, how);
        items = order.map((k) => src.keyVal(k));
        if (how === "@ind_str_asc" || how === "@ind_str_desc") items = order.slice();
      } else {
        const order = this.sortList(src, keys, how);
        items = order.map((k) => src.get(k));
      }
      dest.clear();
      items.forEach((v, i) => dest.set(String(i + 1), v, false));
      return items.length;
    }
  }

  /* statement and expression handlers (it = the interpreter) */
  function loopBody(it, body) {
    // returns 1 for break, 0 otherwise
    try { it.exec(body); } catch (e) {
      if (e === BREAK) return 1;
      if (e === CONTINUE) return 0;
      throw e;
    }
    return 0;
  }
  const EXEC = {
    block: (it, s) => it.execBlock(s),
    expr: (it, s) => { it.eval(s.e); },
    print: (it, s) => {
      let text;
      if (!s.args.length) text = it.rec;
      else {
        const ofs = it.gStr("OFS");
        text = s.args.map((a) => it.toOutStr(it.evalScalar(a))).join(ofs);
      }
      it.output(s.redir, text + it.gStr("ORS"));
    },
    printf: (it, s) => {
      if (!s.args.length) it.fatal("printf: no arguments");
      const vals = s.args.map((a) => it.evalScalar(a));
      it.output(s.redir, formatTree(it, it.toStr(vals[0]), vals.slice(1)));
    },
    if: (it, s) => {
      if (it.truthy(it.eval(s.c))) it.exec(s.a);
      else if (s.b) it.exec(s.b);
    },
    while: (it, s) => {
      while (it.truthy(it.eval(s.c))) {
        it.guard();
        if (loopBody(it, s.body)) break;
      }
    },
    do: (it, s) => {
      do {
        it.guard();
        if (loopBody(it, s.body)) break;
      } while (it.truthy(it.eval(s.c)));
    },
    for: (it, s) => {
      if (s.init) it.exec(s.init);
      for (;;) {
        it.guard();
        if (s.c && !it.truthy(it.eval(s.c))) break;
        if (loopBody(it, s.body)) break;
        if (s.step) it.exec(s.step);
      }
    },
    forin: (it, s) => {
      const arr = it.getArr(it.refCell(s.arr));
      const keys = it.sortedKeys(arr);
      for (const k of keys) {
        it.guard();
        it.assignTo(s.lv, arr.keyVal(k));
        if (loopBody(it, s.body)) break;
      }
    },
    switch: (it, s) => {
      const v = it.eval(s.e);
      let hit = -1;
      for (let i = 0; i < s.cases.length && hit < 0; i++) {
        const c = s.cases[i];
        if (c.isDefault) continue;
        if (c.val.t === "regex") { if (it.reTest(c.val, it.toStr(v))) hit = i; }
        else if (c.val.t === "num" ? (isNumish(v) ? it.toNum(v) === c.val.v : it.toStr(v) === it.numToStr(c.val.v, "CONVFMT")) : it.toStr(v) === c.val.v) hit = i;
      }
      if (hit < 0) hit = s.cases.findIndex((c) => c.isDefault);
      if (hit < 0) return;
      try {
        for (let i = hit; i < s.cases.length; i++) for (const st of s.cases[i].body) it.exec(st);
      } catch (e) { if (e !== BREAK) throw e; }
    },
    break: () => { throw BREAK; },
    continue: () => { throw CONTINUE; },
    next: () => { throw NEXT; },
    nextfile: () => { throw NEXTFILE; },
    exit: (it, s) => { throw new ExitX(s.e ? Math.trunc(it.toNum(it.eval(s.e))) & 255 : it.exitCode); },
    return: (it, s) => { throw new ReturnX(s.e ? it.evalScalar(s.e) : undefined); },
    delete: (it, s) => {
      const arr = it.getArr(it.refCell(s.ref));
      if (!s.subs) arr.clear();
      else arr.delete(it.subKey(s.subs));
    },
  };
  const CMP = {
    "<": (c) => (c < 0 ? 1 : 0), "<=": (c) => (c <= 0 ? 1 : 0), ">": (c) => (c > 0 ? 1 : 0),
    ">=": (c) => (c >= 0 ? 1 : 0), "==": (c) => (c === 0 ? 1 : 0), "!=": (c) => (c !== 0 ? 1 : 0),
  };
  function incdec(it, n, delta, post) {
    const r = it.lvRef(n.lv);
    const v = it.toNum(r.get());
    r.set(v + delta);
    return post ? v : v + delta;
  }
  const EVAL = {
    num: (it, n) => n.v,
    str: (it, n) => n.v,
    group: (it, n) => it.eval(n.e),
    regex: (it, n) => (n.typed ? new RegexVal(n.src) : it.reTest(n, it.rec) ? 1 : 0),
    var: (it, n) => {
      const c = it.refCell(n);
      const v = c.v;
      if (v === undefined) c.touched = true;   // used as a scalar: no longer untyped
      else if (v instanceof AwkArray) it.fatal("attempt to use array `" + n.name + "' in a scalar context");
      return v;
    },
    NF: (it) => it.getNF(),
    index: (it, n) => {
      const arr = it.getArr(it.refCell(n.ref));
      const k = it.subKey(n.subs);
      if (!arr.has(k)) { arr.set(k, undefined, false); return undefined; }
      const v = arr.get(k);
      if (v instanceof AwkArray) it.fatal("attempt to use array `" + n.ref.name + "[\"" + k + "\"]' in a scalar context");
      return v;
    },
    field: (it, n) => it.getField(it.fieldIndex(it.eval(n.e))),
    assign: (it, n) => it.evalAssign(n),
    cond: (it, n) => (it.truthy(it.eval(n.c)) ? it.eval(n.a) : it.eval(n.b)),
    or: (it, n) => (it.truthy(it.eval(n.a)) || it.truthy(it.eval(n.b)) ? 1 : 0),
    and: (it, n) => (it.truthy(it.eval(n.a)) && it.truthy(it.eval(n.b)) ? 1 : 0),
    not: (it, n) => (it.truthy(it.eval(n.e)) ? 0 : 1),
    neg: (it, n) => negate(it.toNum(it.eval(n.e))),
    pos: (it, n) => it.toNum(it.eval(n.e)),
    in: (it, n) => (it.getArr(it.refCell(n.arr)).has(it.subKey(n.subs)) ? 1 : 0),
    match: (it, n) => {
      const r = it.reTest(n.re, it.toStr(it.eval(n.e)));
      return (n.neg ? !r : r) ? 1 : 0;
    },
    cmp: (it, n) => CMP[n.op](it.compare(it.eval(n.a), it.eval(n.b))),
    concat: (it, n) => {
      const a = it.toStr(it.eval(n.a));
      return a + it.toStr(it.eval(n.b));
    },
    bin: (it, n) => {
      const a = it.toNum(it.eval(n.a));
      return it.arith(n.op, a, it.toNum(it.eval(n.b)));
    },
    preinc: (it, n) => incdec(it, n, 1, false),
    predec: (it, n) => incdec(it, n, -1, false),
    postinc: (it, n) => incdec(it, n, 1, true),
    postdec: (it, n) => incdec(it, n, -1, true),
    call: (it, n) => it.call(n),
    icall: (it, n) => {
      const name = it.toStr(it.getScalarCell(it.refCell(n.ref)));
      if (it.prog.funcs[name]) return it.call({ name, args: n.args, line: n.line });
      if (Object.prototype.hasOwnProperty.call(BUILTINS, name)) {
        const [min, max] = BUILTINS[name];
        if ((name === "sub" || name === "gsub") && n.args.length !== 2) it.fatal(name + ": can be called indirectly only with two arguments");
        if (n.args.length < min || n.args.length > max) it.fatal(name + ": called with " + n.args.length + " argument" + (n.args.length === 1 ? "" : "s"));
        return it.builtin({ t: "builtin", name, args: n.args, paren: true, line: n.line });
      }
      return it.fatal("`" + name + "' is not a function, so it cannot be called indirectly");
    },
    builtin: (it, n) => it.builtin(n),
    getline: (it, n) => it.getline(n),
    grouplist: (it) => it.fatal("syntax error"),
  };

  function pow(a, b) {
    if (Number.isInteger(b) && Math.abs(b) < 1024) {
      // repeated multiplication, like gawk's calc_exp for integer powers
      let n = Math.abs(b), x = a, r = 1;
      while (n > 0) { if (n & 1) r *= x; x *= x; n >>= 1; }
      return b < 0 ? 1 / r : r;
    }
    return Math.pow(a, b);
  }
  function mapChars(s, f) {
    let out = "";
    for (const c of s) { const u = f(c); out += u.length === c.length ? u : c; }
    return out;
  }
  function groupStart(s, m, i, base) {
    // JS has no group offsets without the d flag; locate the group text after base
    if (m.indices) return m.indices[i][0];
    const k = s.indexOf(m[i], base);
    return k < 0 ? base : k;
  }
  // gawk's do_sub loop. how: -1 = global, n = replace the nth match only.
  function subst(r, text, repl, how, gensub) {
    const global = how === -1;
    let out = "";
    let pos = 0;           // start of text not yet copied
    let searchFrom = 0;
    let count = 0;
    let lastNonZero = false;
    let current = 0;
    for (;;) {
      const m = reSearch(r, text, searchFrom);
      if (!m) break;
      current++;
      const ms = m.index, me = m.end;
      out += text.slice(pos, ms);
      if (global || current === how) {
        if (ms === me && lastNonZero && ms === pos) {
          lastNonZero = false;
        } else {
          const matched = text.slice(ms, me);
          let groups = null;
          if (gensub) groups = m.m;
          out += expandRepl(repl, matched, groups, gensub);
          count++;
          if (ms !== me) lastNonZero = true;
        }
      } else {
        out += text.slice(ms, me);
      }
      let end = me;
      if (ms === me && me < text.length) {
        const cp = text.codePointAt(me);
        const w = cp > 0xffff ? 2 : 1;
        out += text.slice(me, me + w);
        end = me + w;
      }
      pos = end;
      searchFrom = end;
      if ((current >= how && !global) || (pos >= text.length && ms === end)) break;
      if (pos > text.length) break;
    }
    out += text.slice(pos);
    return { text: count ? out : text, count };
  }
  function expandRepl(repl, matched, groups, gensub) {
    let out = "";
    for (let i = 0; i < repl.length; i++) {
      const c = repl[i];
      if (c === "&") { out += matched; continue; }
      if (c !== "\\") { out += c; continue; }
      if (gensub) {
        const n = repl[i + 1];
        if (n !== undefined && /[0-9]/.test(n)) {
          const d = +n;
          if (d === 0) out += matched;
          else if (groups && d < groups.length && groups[d] !== undefined) out += groups[d];
          i++;
        } else if (i + 1 === repl.length) out += "\\";
        else { out += repl[i + 1]; i++; }
        continue;
      }
      if (repl.startsWith("\\\\\\&", i) || repl.startsWith("\\\\\\\\", i)) { out += "\\" + repl[i + 3]; i += 3; continue; }
      if (repl.startsWith("\\\\&", i)) { out += "\\" + matched; i += 2; continue; }
      if (repl[i + 1] === "&") { out += "&"; i++; continue; }
      out += "\\";
    }
    return out;
  }
  function csvSplit(s) {
    const parts = [];
    let i = 0;
    if (s === "") return parts;
    for (;;) {
      let f = "";
      if (s[i] === '"') {
        i++;
        for (;;) {
          if (i >= s.length) break;
          if (s[i] === '"') {
            if (s[i + 1] === '"') { f += '"'; i += 2; continue; }
            i++;
            break;
          }
          f += s[i++];
        }
        while (i < s.length && s[i] !== ",") f += s[i++];
      } else {
        while (i < s.length && s[i] !== ",") f += s[i++];
      }
      parts.push(f);
      if (i >= s.length) break;
      i++;
      if (i >= s.length) { parts.push(""); break; }
    }
    return parts;
  }
  // escape processing for -v assignments and command-line var=value
  function processEscapes(s, warn) {
    let out = "";
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (c !== "\\" || i + 1 >= s.length) { out += c; continue; }
      const n = s[i + 1];
      const simple = { n: "\n", t: "\t", r: "\r", f: "\f", v: "\v", a: "\x07", b: "\b", "\\": "\\", '"': '"', "/": "/" };
      if (simple[n] != null) { out += simple[n]; i++; continue; }
      if (/[0-7]/.test(n)) {
        const m = /^[0-7]{1,3}/.exec(s.slice(i + 1));
        out += String.fromCharCode(parseInt(m[0], 8) & 255);
        i += m[0].length;
        continue;
      }
      if (n === "x") {
        const m = /^[0-9a-fA-F]{1,2}/.exec(s.slice(i + 2));
        if (m) { out += String.fromCharCode(parseInt(m[0], 16)); i += 1 + m[0].length; continue; }
      }
      if (warn) warn("escape sequence `\\" + n + "' treated as plain `" + n + "'");
      out += n;
      i++;
    }
    return out;
  }

  /* ================================================================ */
  /* Command line                                                       */
  /* ================================================================ */
  const USAGE_TEXT = (name) =>
    "Usage: " + name + " [POSIX or GNU style options] -f progfile [--] file ...\n" +
    "Usage: " + name + " [POSIX or GNU style options] [--] 'program' file ...\n" +
    "POSIX options:\t\tGNU long options: (standard)\n" +
    "\t-f progfile\t\t--file=progfile\n" +
    "\t-F fs\t\t\t--field-separator=fs\n" +
    "\t-v var=val\t\t--assign=var=val\n" +
    "Short options:\t\tGNU long options: (extensions)\n" +
    "\t-b\t\t\t--characters-as-bytes\n" +
    "\t-c\t\t\t--traditional\n" +
    "\t-C\t\t\t--copyright\n" +
    "\t-d[file]\t\t--dump-variables[=file]\n" +
    "\t-D[file]\t\t--debug[=file]\n" +
    "\t-e 'program-text'\t--source='program-text'\n" +
    "\t-E file\t\t\t--exec=file\n" +
    "\t-g\t\t\t--gen-pot\n" +
    "\t-h\t\t\t--help\n" +
    "\t-i includefile\t\t--include=includefile\n" +
    "\t-I\t\t\t--trace\n" +
    "\t-k\t\t\t--csv\n" +
    "\t-l library\t\t--load=library\n" +
    "\t-L[fatal|invalid|no-ext]\t--lint[=fatal|invalid|no-ext]\n" +
    "\t-M\t\t\t--bignum\n" +
    "\t-N\t\t\t--use-lc-numeric\n" +
    "\t-n\t\t\t--non-decimal-data\n" +
    "\t-o[file]\t\t--pretty-print[=file]\n" +
    "\t-O\t\t\t--optimize\n" +
    "\t-p[file]\t\t--profile[=file]\n" +
    "\t-P\t\t\t--posix\n" +
    "\t-r\t\t\t--re-interval\n" +
    "\t-s\t\t\t--no-optimize\n" +
    "\t-S\t\t\t--sandbox\n" +
    "\t-t\t\t\t--lint-old\n" +
    "\t-V\t\t\t--version\n" +
    "\nTo report bugs, use the `gawkbug' program.\n" +
    "For full instructions, see the node `Bugs' in `gawk.info'\n" +
    "which is section `Reporting Problems and Bugs' in the\n" +
    "printed version.  This same information may be found at\n" +
    "https://www.gnu.org/software/gawk/manual/html_node/Bugs.html.\n" +
    "PLEASE do NOT try to report bugs by posting in comp.lang.awk,\n" +
    "or by using a web forum such as Stack Overflow.\n" +
    "\nSource code for gawk formal releases may be obtained from\n" +
    "https://ftp.gnu.org/gnu/gawk/.\n" +
    "\nSource code for gawk beta releases may be obtained from\n" +
    "https://www.skeeve.com/gawk/.\n" +
    "\nAlpha and beta releases have a version number >= 60 or that end in a letter.\n" +
    "\ngawk is a pattern scanning and processing language.\n" +
    "By default it reads standard input and writes standard output.\n" +
    "\nExamples:\n" +
    "\t" + name + " '{ sum += $1 }; END { print sum }' file\n" +
    "\t" + name + " -F: '{ print $1 }' /etc/passwd\n";

  const VERSION_TEXT =
    "GNU Awk " + VERSION + ", API 4.1, PMA Avon 8-g1, (GNU MPFR 4.2.2, GNU MP 6.3.0)\n" +
    "Copyright (C) 1989, 1991-2026 Free Software Foundation.\n" +
    "\n" +
    "This program is free software; you can redistribute it and/or modify\n" +
    "it under the terms of the GNU General Public License as published by\n" +
    "the Free Software Foundation; either version 3 of the License, or\n" +
    "(at your option) any later version.\n" +
    "\n" +
    "This program is distributed in the hope that it will be useful,\n" +
    "but WITHOUT ANY WARRANTY; without even the implied warranty of\n" +
    "MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the\n" +
    "GNU General Public License for more details.\n" +
    "\n" +
    "You should have received a copy of the GNU General Public License\n" +
    "along with this program. If not, see http://www.gnu.org/licenses/.\n";

  const COPYRIGHT_TEXT =
    "Copyright (C) 1989, 1991-2026 Free Software Foundation.\n" +
    "\n" +
    "This program is free software; you can redistribute it and/or modify\n" +
    "it under the terms of the GNU General Public License as published by\n" +
    "the Free Software Foundation; either version 3 of the License, or\n" +
    "(at your option) any later version.\n" +
    "\n" +
    "This program is distributed in the hope that it will be useful,\n" +
    "but WITHOUT ANY WARRANTY; without even the implied warranty of\n" +
    "MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the\n" +
    "GNU General Public License for more details.\n" +
    "\n" +
    "You should have received a copy of the GNU General Public License\n" +
    "along with this program. If not, see http://www.gnu.org/licenses/.\n";

  // option letter -> [long name, takes argument: 0 none, 1 required, 2 optional]
  const SHORT = {
    f: ["file", 1], F: ["field-separator", 1], v: ["assign", 1], b: ["characters-as-bytes", 0], c: ["traditional", 0],
    C: ["copyright", 0], d: ["dump-variables", 2], D: ["debug", 2], e: ["source", 1], E: ["exec", 1], g: ["gen-pot", 0],
    h: ["help", 0], i: ["include", 1], I: ["trace", 0], k: ["csv", 0], l: ["load", 1], L: ["lint", 2], M: ["bignum", 0],
    N: ["use-lc-numeric", 0], n: ["non-decimal-data", 0], o: ["pretty-print", 2], O: ["optimize", 0], p: ["profile", 2],
    P: ["posix", 0], r: ["re-interval", 0], s: ["no-optimize", 0], S: ["sandbox", 0], t: ["lint-old", 0], V: ["version", 0],
    W: ["", 1], Y: ["", 0],
  };
  const LONG = {};
  for (const [k, v] of Object.entries(SHORT)) if (v[0]) LONG[v[0]] = [k, v[1]];

  function parseArgs(name, args) {
    const o = { progFiles: [], sources: [], assigns: [], fs: null, rest: [], flags: new Set(), dump: null };
    let i = 0;
    const take = (letter, val) => {
      switch (letter) {
        case "f": o.sources.push({ file: val }); break;
        case "E": o.sources.push({ file: val }); o.stop = true; break;
        case "i": o.sources.push({ file: val, include: true }); break;
        case "e": o.sources.push({ text: val }); break;
        case "F": o.fs = val; break;
        case "v": o.assigns.push(val); break;
        case "d": o.dump = val || "awkvars.out"; break;
        case "W": o.flags.add("W:" + val); break;
        default: o.flags.add(letter); if (val != null) o.flags.add(letter + "=" + val);
      }
    };
    for (; i < args.length; i++) {
      const a = args[i];
      if (o.stop) break;
      if (a === "--") { i++; break; }
      if (a.startsWith("--") && a.length > 2) {
        const eq = a.indexOf("=");
        const nm = eq >= 0 ? a.slice(2, eq) : a.slice(2);
        let hit = LONG[nm] ? nm : null;
        if (!hit) {
          const c = Object.keys(LONG).filter((k) => k.startsWith(nm));
          if (c.length === 1) hit = c[0];
          else throw new AwkUsage("", 1);
        }
        const [letter, kind] = LONG[hit];
        if (kind === 0) { if (eq >= 0) throw new AwkUsage(name + ": option '--" + hit + "' doesn't allow an argument\n", 1); take(letter); }
        else if (kind === 1) {
          if (eq >= 0) take(letter, a.slice(eq + 1));
          else if (i + 1 < args.length) take(letter, args[++i]);
          else throw new AwkUsage(name + ": option '--" + hit + "' requires an argument\n", 1);
        } else take(letter, eq >= 0 ? a.slice(eq + 1) : null);
        continue;
      }
      if (a.length > 1 && a[0] === "-") {
        for (let j = 1; j < a.length; j++) {
          const c = a[j];
          const spec = SHORT[c];
          if (!spec) throw new AwkUsage("", 1);
          if (spec[1] === 0) { take(c); continue; }
          const tail = a.slice(j + 1);
          if (spec[1] === 2) { take(c, tail || null); break; }
          let val;
          if (tail) val = tail;
          else if (i + 1 < args.length) val = args[++i];
          else throw new AwkUsage(name + ": option requires an argument -- " + c + "\n", 1);
          if (c === "W") {
            // -W long-option[=value]: gawk's POSIX-style spelling of the long options
            const eq = val.indexOf("=");
            const nm = eq >= 0 ? val.slice(0, eq) : val;
            const cands = LONG[nm] ? [nm] : Object.keys(LONG).filter((k) => nm && k.startsWith(nm));
            if (cands.length > 1) throw new AwkUsage("", 1);
            if (cands.length === 1) {
              const [letter, kind] = LONG[cands[0]];
              if (kind === 0) take(letter);
              else if (kind === 2) take(letter, eq >= 0 ? val.slice(eq + 1) : null);
              else if (eq >= 0) take(letter, val.slice(eq + 1));
              else if (i + 1 < args.length) take(letter, args[++i]);
              else throw new AwkUsage(name + ": option '-W " + cands[0] + "' requires an argument\n", 1);
              break;
            }
          }
          take(c, val);
          break;
        }
        continue;
      }
      break;
    }
    o.rest = args.slice(i);
    return o;
  }

  /* ================================================================ */
  /* Entry point                                                        */
  /* ================================================================ */
  function awkMain(ctx) {
    const name = ctx.name.replace(/^.*\//, "");
    let o;
    try { o = parseArgs(name, ctx.args); } catch (e) {
      if (e instanceof AwkUsage) { ctx.err(e.msg + USAGE_TEXT(name)); return e.status; }
      throw e;
    }
    if (o.flags.has("V")) { ctx.out(VERSION_TEXT); return 0; }
    if (o.flags.has("h")) { ctx.out(USAGE_TEXT(name)); return 0; }
    if (o.flags.has("C")) { ctx.out(COPYRIGHT_TEXT); return 0; }
    for (const f of o.flags) {
      if (f.startsWith("W:")) ctx.err(name + ": option `-W " + f.slice(2) + "' unrecognized, ignored\n");
    }
    for (const L of ["o", "p", "D", "g", "M"]) {
      if (o.flags.has(L)) {
        const what = { l: "--load (extensions)", o: "--pretty-print", p: "--profile", D: "--debug", g: "--gen-pot", M: "--bignum" }[L];
        ctx.err(name + ": sandbox: option " + what + " is not available in this sandbox\n");
        return 2;
      }
    }
    let rest = o.rest;
    const progs = [];
    if (o.sources.some((x) => !x.include)) {
      for (const s of o.sources) {
        if (s.text != null) { progs.push({ text: s.text, name: "cmd. line" }); continue; }
        if (s.include) { progs.push({ include: true, name: s.file }); continue; }
        let file = s.file;
        if (file === "-" || file === "/dev/stdin") { progs.push({ text: ctx.stdin, name: file }); continue; }
        try {
          if (ctx.fs.exists(file) && ctx.fs.stat(file).type === "dir") throw new G.FsError("EISDIR", file);
          progs.push({ text: ctx.fs.read(file), name: file });
        } catch (e) {
          if (!(e instanceof G.FsError)) throw e;
          ctx.err(name + ": fatal: cannot open source file `" + s.file + "' for reading: " + e.message + "\n");
          return 2;
        }
      }
    } else {
      if (!rest.length) { ctx.err(USAGE_TEXT(name)); return 1; }
      for (const x of o.sources) progs.push({ include: true, name: x.file });
      progs.push({ text: rest[0], name: "cmd. line" });
      rest = rest.slice(1);
    }

    const it = new Awk(ctx, name);
    it.depth = 0;
    nonDecimal = o.flags.has("n");
    it.sandbox = o.flags.has("S");
    it.csv = o.flags.has("k");
    // warnings issued while parsing
    const warn = (msg, line) => { ctx.err(name + ": " + (it.curParseSrc || "cmd. line") + ":" + line + ": warning: " + msg + "\n"); };

    // predefined variables
    it.setG("FS", " ");
    it.setG("NF", 0);   // only so that NF[...] is "attempt to use scalar"; NF itself is read through getNF()
    it.setG("OFS", " ");
    it.setG("ORS", "\n");
    it.setG("RS", "\n");
    it.setG("NR", 0);
    it.setG("FNR", 0);
    it.setG("SUBSEP", "\x1c");
    it.setG("CONVFMT", "%.6g");
    it.setG("OFMT", "%.6g");
    it.setG("RSTART", 0);
    it.setG("RLENGTH", -1);
    it.setG("FILENAME", "");
    it.setG("RT", "");
    it.setG("ERRNO", "");
    it.setG("IGNORECASE", 0);
    it.setG("BINMODE", 0);
    it.setG("LINT", 0);
    it.setG("TEXTDOMAIN", "messages");
    it.setG("FIELDWIDTHS", "");
    it.setG("FPAT", "[^[:space:]]+");
    const env = new AwkArray();
    for (const [k, v] of Object.entries(ctx.env || {})) env.set(k, mkInput(String(v)), true);
    it.setG("ENVIRON", env);
    const pi = new AwkArray();
    const piSet = (k, v) => pi.set(k, v, typeof v === "number");
    piSet("version", VERSION); piSet("api_major", 4); piSet("api_minor", 1); piSet("platform", "posix");
    piSet("pid", 4242); piSet("ppid", 4200); piSet("pgrpid", 4242);
    piSet("uid", ctx.user ? ctx.user.uid : 1000); piSet("euid", ctx.user ? ctx.user.uid : 1000);
    piSet("gid", ctx.user ? ctx.user.gid : 1000); piSet("egid", ctx.user ? ctx.user.gid : 1000);
    piSet("FS", "FS"); piSet("strftime", "%a %b %e %H:%M:%S %Z %Y"); piSet("argv", "");
    piSet("identifiers", ""); piSet("pma", "Avon 8-g1");
    it.setG("PROCINFO", pi);
    const argv = new AwkArray();
    argv.set("0", name, false);
    rest.forEach((a, i) => argv.set(String(i + 1), mkInput(a), true));
    it.setG("ARGV", argv);
    it.setG("ARGC", rest.length + 1);

    let status = 0;
    try {
      // extensions given with -l
      for (const f of o.flags) {
        if (!f.startsWith("l=")) continue;
        const lib = f.slice(2);
        if (!loadExt(it, lib)) throw new AwkFatal("cannot open shared library `" + lib + "' for reading: No such file or directory", true);
      }
      // parse
      const included = new Set();
      const parseSource = (text, srcName) => {
        const saved = it.curParseSrc;
        it.curParseSrc = srcName;
        const parser = new Parser(it.prog, text, srcName, warn);
        parser.hooks = {
          include(file, tok) {
            const found = findInclude(ctx, file);
            if (!found) throw new AwkSyntax([[srcName, tok.line, "error: cannot open source file `" + file + "' for reading: No such file or directory"]]);
            if (included.has(found)) return;
            included.add(found);
            parseSource(ctx.fs.read(found), found);
            it.curParseSrc = srcName;
          },
          load(lib, tok) {
            if (!loadExt(it, lib)) {
              it.curLine = tok.line;
              it.curSrc = srcName;
              throw new AwkSyntax([[srcName, tok.line, "error: cannot open shared library `" + lib + "' for reading: No such file or directory"]]);
            }
          },
        };
        const before = it.prog.rules.length;
        parser.parseProgram();
        for (let k = before; k < it.prog.rules.length; k++) if (!it.prog.rules[k].src) it.prog.rules[k].src = srcName;
        it.curParseSrc = saved;
      };
      for (const p of progs) {
        if (p.include) {
          const found = findInclude(ctx, p.name);
          if (!found) throw new AwkFatal("cannot open source file `" + p.name + "' for reading: No such file or directory", true);
          if (included.has(found)) continue;
          included.add(found);
          parseSource(ctx.fs.read(found), found);
          continue;
        }
        parseSource(p.text, p.name);
      }
      for (const c of it.prog.calls) {
        if (!it.prog.funcs[c.name] && !it.ext[c.name]) {
          it.curLine = c.line;
          throw new AwkFatal("function `" + c.name + "' not defined");
        }
      }
      // -F and -v
      if (o.fs != null) {
        let fs = o.fs;
        fs = processEscapes(fs, null);
        it.setG("FS", fs);
      }
      for (const a of o.assigns) {
        const m = /^([^=]*)=([\s\S]*)$/.exec(a);
        if (!m) {
          ctx.err(name + ": `" + a + "' argument to `-v' not in `var=value' form\n\n" + USAGE_TEXT(name));
          return 1;
        }
        if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(m[1])) throw new AwkFatal("`" + m[1] + "' is not a legal variable name", true);
        it.cmdAssign(m[1], m[2]);
      }
      it.curLine = 0;
      it.run();
      status = it.exitCode;
    } catch (e) {
      if (e instanceof AwkSyntax) {
        it.flushOut();
        for (const [src, line, text] of e.lines) ctx.err(name + ": " + (src || "cmd. line") + ":" + line + ": " + text + "\n");
        return 1;
      }
      if (e instanceof AwkFatal) {
        it.flushOut();
        ctx.err(name + ": " + it.loc(!e.noLoc) + "fatal: " + e.msg + "\n");
        status = 2;
        try { it.closeAll(); } catch (x) { if (!(x instanceof AwkFatal)) throw x; }
        it.flushOut();
        return status;
      }
      if (e instanceof ExitX) status = e.code;
      else if (e === NEXT || e === NEXTFILE || e === BREAK || e === CONTINUE || e instanceof ReturnX) status = 0;
      else if (e instanceof RangeError || (e && e.name === "InternalError")) {
        // V8 and Safari: RangeError; Firefox: InternalError ("too much recursion", "allocation size overflow")
        it.flushOut();
        const deep = /call stack|recursion/i.test(String(e && e.message));
        ctx.err(name + ": fatal: sandbox: " + (deep ? "function calls nested too deeply" : "out of memory (a string or array grew too large)") + "\n");
        return 2;
      } else throw e;
    }
    try {
      // gawk closes redirections (pipes run here) and then flushes stdout
      it.closeAll();
    } catch (e) {
      if (e instanceof AwkFatal) { ctx.err(name + ": fatal: " + e.msg + "\n"); status = 2; } else throw e;
    }
    it.flushOut();
    if (o.dump) dumpVars(it, o.dump);
    return status;
  }

  // @include and -i: the file, then file.awk, in . and AWKPATH
  function findInclude(ctx, file) {
    const dirs = file.indexOf("/") >= 0 ? [""] : ["", "/usr/share/awk/"];
    for (const d of dirs) {
      for (const f of [d + file, d + file + ".awk"]) {
        try { if (ctx.fs.exists(f) && ctx.fs.stat(f).type !== "dir") return f; } catch (e) { if (!(e instanceof G.FsError)) throw e; }
      }
    }
    return null;
  }
  // a few of gawk's bundled extensions, rewritten here
  function loadExt(it, lib) {
    lib = lib.replace(/\.so$/, "").replace(/^.*\//, "");
    const S = (n, i) => it.toStr(it.evalScalar(n[i]));
    const N = (n, i) => it.toNum(it.evalScalar(n[i]));
    switch (lib) {
      case "ordchr":
        it.ext.ord = (a) => { const s = S(a, 0); return s === "" ? 0 : s.codePointAt(0); };
        it.ext.chr = (a) => String.fromCodePoint(Math.trunc(N(a, 0)) & 0x1fffff);
        return true;
      case "time":
        it.ext.gettimeofday = () => it.ctx.now() / 1000;
        it.ext.sleep = (a) => { const t = N(a, 0); if (it.ctx.sleep) it.ctx.sleep(t * 1000); return 0; };
        return true;
      case "readfile":
        it.ext.readfile = (a) => {
          const f = S(a, 0);
          try { return it.ctx.fs.read(f); } catch (e) {
            if (!(e instanceof G.FsError)) throw e;
            it.setG("ERRNO", e.message);
            return "";
          }
        };
        return true;
      case "rwarray": case "filefuncs": case "fnmatch": case "fork": case "inplace": case "intdiv":
      case "readdir": case "revoutput": case "revtwoway": case "testext": case "abort":
        return false;
      default:
        return false;
    }
  }

  function dumpVars(it, file) {
    const names = Object.keys(it.g).filter((k) => !/^(ENVIRON|PROCINFO)$/.test(k)).sort();
    let s = "";
    for (const k of names) {
      const v = it.g[k].v;
      if (v instanceof AwkArray) s += k + ": array, " + v.size + " elements\n";
      else if (v === undefined) s += k + ": untyped variable\n";
      else if (typeof v === "number") s += k + ": " + it.numToStr(v, "OFMT") + "\n";
      else s += k + ": \"" + it.toStr(v).replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/"/g, '\\"') + "\"\n";
    }
    try {
      if (file === "-" || file === "/dev/stdout") it.ctx.out(s);
      else it.ctx.fs.write(file, s);
    } catch (e) { if (!(e instanceof G.FsError)) throw e; }
  }

  /* ================================================================ */
  /* Registration                                                       */
  /* ================================================================ */
  const FLAG_LIST = [
    ["-f", "--file", "read the AWK program from the file progfile (may be repeated)"],
    ["-F", "--field-separator", "use fs as the input field separator (sets FS)"],
    ["-v", "--assign", "assign value to the variable var before the program starts (before BEGIN)"],
    ["-e", "--source", "use program-text as AWK source code (may be repeated, mixed with -f)"],
    ["-E", "--exec", "like -f, but this is the last option; used in #! scripts"],
    ["-i", "--include", "load an AWK source library before the program (.awk is added if needed)"],
    ["-l", "--load", "load an extension; this sandbox has ordchr, time and readfile"],
    ["-k", "--csv", "comma-separated values (CSV) mode: fields follow CSV quoting rules"],
    ["-n", "--non-decimal-data", "recognize octal and hexadecimal values in input data"],
    ["-S", "--sandbox", "sandbox mode: no system(), no redirections, no extensions"],
    ["-d", "--dump-variables", "after the program runs, write the global variables to file (default awkvars.out)"],
    ["-b", "--characters-as-bytes", "treat all input data as single-byte characters (accepted, no effect here)"],
    ["-c", "--traditional", "compatibility mode: turn off gawk extensions (accepted, mostly no effect here)"],
    ["-P", "--posix", "POSIX mode (accepted, mostly no effect here)"],
    ["-r", "--re-interval", "allow interval expressions like {2,3} in regexps (always on in gawk)"],
    ["-L", "--lint", "warn about dubious or non-portable constructs (accepted, no checks here)"],
    ["-t", "--lint-old", "warn about constructs not in the original Unix awk (accepted, no checks here)"],
    ["-N", "--use-lc-numeric", "use the locale's decimal point when reading input (no effect in C.UTF-8)"],
    ["-O", "--optimize", "enable optimizations (the default)"],
    ["-s", "--no-optimize", "disable optimizations"],
    ["-I", "--trace", "trace the program's internal instructions (accepted, no effect here)"],
    ["-C", "--copyright", "print the short copyright notice and exit"],
    ["-h", "--help", "print a usage summary and exit"],
    ["-V", "--version", "print version information and exit"],
  ];
  const FLAGS = {};
  for (const [sh, lo, d] of FLAG_LIST) { FLAGS[sh] = d; FLAGS[lo] = d; }
  const def = {
    pkg: "gawk",
    version: VERSION,
    summary: "pattern scanning and text processing language",
    usage: "gawk [POSIX or GNU style options] -f progfile [--] file ...\n       gawk [POSIX or GNU style options] [--] 'program' file ...",
    flags: FLAGS,
    ownHelp: true,
    versionText: VERSION_TEXT,
    description: [
      "awk reads its input files (or standard input) one record at a time, usually one line. Each record is split into fields $1, $2, ... $NF, and the whole record is $0. A program is a list of pattern { action } rules: for every record, each rule whose pattern matches runs its action.",
      "BEGIN { } runs before any input is read and END { } after the last record. Without a pattern an action runs for every record; without an action a matching record is printed.",
      "Variables need no declaration. Values are strings or numbers as the context needs. Arrays are associative: a[\"key\"]. NR is the record number, NF the number of fields, FS the input field separator (-F), OFS the output field separator.",
      "In this sandbox gawk is a full interpreter of the language. Output redirections and pipes to commands run inside the sandbox. Two-way pipes (|&), network files, most extensions (only ordchr, time and readfile load), the pretty-printer and profiler (-o, -p), the debugger (-D) and arbitrary-precision numbers (-M) are not available. Recursive functions can nest about 800 calls deep.",
    ],
    examples: [
      ["awk '{ print $1 }' file", "print the first field of every line"],
      ["awk -F, '$2 > 30 { print $1 }' people.csv", "names of people older than 30 (comma-separated input)"],
      ["awk '{ sum += $1 } END { print sum }' numbers.txt", "add up a column"],
      ["awk 'NR % 2 == 0' file", "print every second line"],
      ["awk '{ count[$1]++ } END { for (w in count) print w, count[w] }' fruit.txt", "count how often each word appears"],
      ["awk 'length($0) > 20' notes.txt", "lines longer than 20 characters"],
      ["awk -F: '{ printf \"%-10s %s\\n\", $1, $7 }' /etc/passwd", "user names and their login shells, in columns"],
    ],
    seeAlso: ["sed", "grep", "cut", "sort"],
    fn: awkMain,
  };
  G.register("gawk", def);
  G.register("awk", Object.assign({}, def, { name: "awk", usage: def.usage.replace(/gawk/g, "awk") }));

  // exported for tests
  G.awk = { translateEre, formatTree: (fmt, args) => formatTree(new Awk({ tty: true, out() {}, err() {}, env: {}, now: () => G.NOW }, "awk"), fmt, args), GawkRandom, awkHash, Order };
})();
