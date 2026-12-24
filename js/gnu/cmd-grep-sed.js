/* =====================================================================
   Carino Learn — GNU terminal: grep, egrep, fgrep, sed
   Registers into window.GNUSH (js/gnu/sh.js). Also exposes a POSIX
   regular expression translator shared by any command file:

     GNUSH.regex.bre(src, opts) -> RegExp     basic regular expression
     GNUSH.regex.ere(src, opts) -> RegExp     extended regular expression
       opts: { icase, multiline, sed (sed escapes \n \t ...), flags,
               warn(msg) (receives grep-style warnings) } or a flags string
       The RegExp carries .posix = { ngroups, complex } and throws
       GNUSH.regex.Error (message in GNU wording) on a bad pattern.
     GNUSH.regex.translate(src, opts) -> { source, ngroups, complex, warnings }
     GNUSH.regex.matcher(re) -> { exec(str, from) }  leftmost-longest search
       (POSIX picks the longest match at the leftmost position; JavaScript
       picks the first alternative that works, so "a|ab" needs help).
   ===================================================================== */
(() => {
  "use strict";
  const G = window.GNUSH;
  if (!G || !G.register) return;

  /* ---------------------------------------------------------------- */
  /* POSIX regular expressions -> JavaScript                            */
  /* ---------------------------------------------------------------- */
  class RegexError extends Error {
    constructor(msg, dfa) { super(msg); this.name = "RegexError"; this.dfa = !!dfa; }
  }

  // Word characters in C.UTF-8: ASCII letters, digits, underscore and the
  // common accented and non-Latin letters.
  const WORD = "A-Za-z0-9_\\u00aa\\u00b5\\u00ba\\u00c0-\\u00d6\\u00d8-\\u00f6\\u00f8-\\u02ff\\u0370-\\u03ff\\u0400-\\u052f";
  const LETTERS = "\\u00aa\\u00b5\\u00ba\\u00c0-\\u00d6\\u00d8-\\u00f6\\u00f8-\\u02ff\\u0370-\\u03ff\\u0400-\\u052f";
  const CLS = {
    alpha: "a-zA-Z" + LETTERS, digit: "0-9", alnum: "a-zA-Z0-9" + LETTERS, upper: "A-Z\\u00c0-\\u00d6\\u00d8-\\u00de",
    lower: "a-z\\u00df-\\u00f6\\u00f8-\\u00ff", space: " \\t\\n\\r\\f\\v", blank: " \\t",
    punct: "!-\\/:-@\\[-`{-~", xdigit: "0-9A-Fa-f", cntrl: "\\x00-\\x1f\\x7f",
    print: "\\x20-\\x7e\\u00a0-\\uffff", graph: "\\x21-\\x7e\\u00a1-\\uffff",
  };
  // JavaScript strings are UTF-16: a character outside the BMP (an emoji) is a
  // surrogate pair, so "." and negated sets must take a pair as ONE character.
  // Lone low surrogates U+DC80..U+DCFF stand for undecodable input bytes (see
  // decodeInput) and, like GNU in a UTF-8 locale, match no "." or set.
  const PAIR = "[\\uD800-\\uDBFF][\\uDC00-\\uDFFF]";
  const ANY = "(?:" + PAIR + "|[^\\uD800-\\uDFFF])";
  const notIn = (body) => "(?:" + PAIR + "|[^" + body + "\\uD800-\\uDFFF])";
  const W_IN = "[" + WORD + "]", W_OUT = notIn(WORD);
  const BOW = "(?<!" + W_IN + ")(?=" + W_IN + ")";
  const EOW = "(?<=" + W_IN + ")(?!" + W_IN + ")";
  const ESC_ATOM = {
    w: W_IN, W: W_OUT, s: "[ \\t\\n\\r\\f\\v]", S: notIn(" \\t\\n\\r\\f\\v"),
  };
  const ESC_ANCHOR = {
    "<": BOW, ">": EOW, b: "(?:" + BOW + "|" + EOW + ")",
    B: "(?:(?<=" + W_IN + ")(?=" + W_IN + ")|(?<!" + W_IN + ")(?!" + W_IN + "))",
    "`": "(?<![\\s\\S])", "'": "(?![\\s\\S])",
  };
  const RE_DUP_MAX = 32767;
  const escLit = (c) => c.replace(/[.*+?^${}()|[\]\\\/-]/g, "\\$&");
  const escCls = (c) => c.replace(/[\\\]\[^-]/g, "\\$&");

  // Input data: Unicode text, or a latin1 "byte string". A byte string that is
  // valid UTF-8 is decoded; bytes that are not valid UTF-8 (encoding errors)
  // become lone surrogates U+DC80..U+DCFF so they survive a round trip.
  const NONASCII = /[^\x00-\x7f]/, WIDE = /[^\x00-\xff]/;
  const UTF8_SEQ = "[\\xc2-\\xdf][\\x80-\\xbf]|\\xe0[\\xa0-\\xbf][\\x80-\\xbf]|[\\xe1-\\xec\\xee\\xef][\\x80-\\xbf]{2}|\\xed[\\x80-\\x9f][\\x80-\\xbf]|\\xf0[\\x90-\\xbf][\\x80-\\xbf]{2}|[\\xf1-\\xf3][\\x80-\\xbf]{3}|\\xf4[\\x80-\\x8f][\\x80-\\xbf]{2}";
  const UTF8_VALID = new RegExp("^(?:[\\x00-\\x7f]|" + UTF8_SEQ + ")*$");
  const UTF8_SPLIT = new RegExp("(" + UTF8_SEQ + ")|[\\x80-\\xff]", "g");
  const BYTE_ESC = /(?<![\uD800-\uDBFF])[\uDC80-\uDCFF]/;
  const decodeBytes = (b) => b.replace(UTF8_SPLIT, (m, v) => (v ? G.bytesToUtf8(v) : String.fromCharCode(0xdc00 + m.charCodeAt(0))));
  function decodeInput(s) {
    if (!NONASCII.test(s) || WIDE.test(s)) return s;
    if (/[\x80-\x9f]/.test(s) || UTF8_VALID.test(s)) return decodeBytes(s);
    return s; // Latin-1 range Unicode text such as "café"
  }
  // Back to the engine's convention: text with escaped bytes becomes a byte string.
  function encodeOutput(s, force) {
    if (!BYTE_ESC.test(s)) return force && NONASCII.test(s) ? toBytesSafe(s) : s;
    return s.split(/((?<![\uD800-\uDBFF])[\uDC80-\uDCFF]+)/).map((part, k) => (k % 2
      ? part.replace(/[\s\S]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xdc00))
      : toBytesSafe(part))).join("");
  }
  // UTF-8 bytes of a string (a stray lone surrogate becomes U+FFFD)
  const toBytesSafe = (s) => G.utf8ToBytes(s.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "\ufffd"));
  // Escaped bytes (\x80 ...) produced by sed escapes: runs that form UTF-8 become characters.
  const mergeBytes = (s) => s.replace(/(?<![\uD800-\uDBFF])[\uDC80-\uDCFF]+/g, (run) =>
    decodeBytes(run.replace(/[\s\S]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xdc00))));
  const byteChar = (code) => String.fromCharCode(code < 0x80 ? code : 0xdc00 + code);

  // sed's own escapes (handled before the regex is compiled in GNU sed).
  // Returns { ch, len } (len = characters consumed after the backslash) or null.
  function sedEscape(s, i) {
    const c = s[i];
    const simple = { n: "\n", t: "\t", f: "\f", v: "\v", a: "\x07", r: "\r" };
    if (simple[c] != null) return { ch: simple[c], len: 1 };
    let m;
    if (c === "d" && (m = /^[0-9]{1,3}/.exec(s.slice(i + 1)))) return { ch: byteChar(parseInt(m[0], 10) & 255), len: 1 + m[0].length, num: true };
    if (c === "o" && (m = /^[0-7]{1,3}/.exec(s.slice(i + 1)))) return { ch: byteChar(parseInt(m[0], 8) & 255), len: 1 + m[0].length, num: true };
    if (c === "x" && (m = /^[0-9A-Fa-f]{1,2}/.exec(s.slice(i + 1)))) return { ch: byteChar(parseInt(m[0], 16)), len: 1 + m[0].length, num: true };
    if (c === "c") {
      // \c at the very end stays a backslash; \c\\ is control-backslash (0x1c)
      if (i + 1 >= s.length) return { ch: "\\", len: 1 };
      if (s[i + 1] === "\\" && s[i + 2] === "\\") return { ch: "\x1c", len: 3, num: true };
      return { ch: String.fromCharCode(s[i + 1].toUpperCase().charCodeAt(0) ^ 0x40), len: 2, num: true };
    }
    return null;
  }

  function translate(pat, o) {
    o = o || {};
    const ere = !!o.ere, sed = !!o.sed;
    const base = o.groupBase || 0;
    const warnings = [];
    const warn = (m) => { if (!sed) warnings.push(m); };
    const n = pat.length;
    let i = 0, ngroups = 0, complex = false, risky = false, backref = false;
    const closed = new Set();
    const stack = [];
    let seq = [], alts = [];

    const atStart = () => seq.length === 0 || (seq.length === 1 && seq[0].caret);
    const lit = (c) => seq.push({ s: escLit(c), q: true });
    const quant = (q, name) => {
      const last = seq[seq.length - 1];
      if (!last || !last.q) {
        // ERE: an operator with nothing to repeat is ignored (GNU warns).
        if (ere) { warn((name === "{" ? "{...}" : name) + " at start of expression"); return; }
        lit(name); return;
      }
      // a repeated repetition, (a*)* or (a|aa)+, makes JavaScript backtrack exponentially
      if (last.quant || (last.group && last.hasQ)) risky = true;
      if (last.quant) last.s = "(?:" + last.s + ")";
      last.s += q;
      last.quant = true;
      if (last.group) complex = true;
    };
    // Interval body after "{" (ERE) or "\{" (BRE). Returns {q, end} or null.
    const interval = (j) => {
      const m = /^([0-9]*)(,([0-9]*))?/.exec(pat.slice(j));
      let k = j + m[0].length;
      const close = ere ? pat[k] === "}" : pat[k] === "\\" && pat[k + 1] === "}";
      if (!close || (m[1] === "" && !m[2])) {
        if (ere && !sed) return null;
        if (k >= n || (pat[k] === "\\" && k + 1 >= n)) throw new RegexError("Unmatched \\{");
        throw new RegexError("Invalid content of \\{\\}");
      }
      k += ere ? 1 : 2;
      const lo = m[1] === "" ? 0 : parseInt(m[1], 10);
      const hi = m[2] ? (m[3] === "" ? Infinity : parseInt(m[3], 10)) : lo;
      if (lo > RE_DUP_MAX || (hi !== Infinity && hi > RE_DUP_MAX)) throw new RegexError("Regular expression too big");
      if (hi < lo) throw new RegexError("Invalid content of \\{\\}");
      const q = hi === lo ? "{" + lo + "}" : hi === Infinity ? "{" + lo + ",}" : "{" + lo + "," + hi + "}";
      return { q, end: k };
    };
    const bracket = (j0) => {
      let j = j0 + 1, neg = false;
      if (pat[j] === "^") { neg = true; j++; }
      const startBody = j;
      let body = "", first = true, astral = [];
      const unmatched = () => new RegexError("Unmatched [, [^, [:, [., or [=");
      for (;;) {
        if (j >= n) throw unmatched();
        const c = pat[j];
        if (c === "]" && !first) { j++; break; }
        first = false;
        let lo;
        if (c === "[" && (pat[j + 1] === ":" || pat[j + 1] === "=" || pat[j + 1] === ".")) {
          const t = pat[j + 1];
          const k = pat.indexOf(t + "]", j + 2);
          if (k < 0) throw unmatched();
          const name = pat.slice(j + 2, k);
          j = k + 2;
          if (t === ":") {
            if (CLS[name] == null) throw new RegexError("Invalid character class name");
            body += CLS[name];
            if (pat[j] === "-" && j + 1 < n && pat[j + 1] !== "]") throw new RegexError("Invalid range end");
            continue;
          }
          if (Array.from(name).length !== 1) throw new RegexError("Invalid collation character");
          lo = name;
        } else if (sed && c === "\\" && j + 1 < n && /[nt\\\]]/.test(pat[j + 1])) {
          lo = pat[j + 1] === "n" ? "\n" : pat[j + 1] === "t" ? "\t" : pat[j + 1];
          j += 2;
        } else {
          const cp = pat.codePointAt(j);
          lo = String.fromCodePoint(cp);
          j += lo.length;
        }
        if (pat[j] === "-" && j + 1 < n && pat[j + 1] !== "]") {
          j++;
          let hi;
          if (pat[j] === "[" && pat[j + 1] === ".") {
            const k = pat.indexOf(".]", j + 2);
            if (k < 0) throw unmatched();
            hi = pat.slice(j + 2, k);
            j = k + 2;
          } else { hi = String.fromCodePoint(pat.codePointAt(j)); j += hi.length; }
          // C.UTF-8: GNU rejects a range whose end is not ASCII
          if (lo.codePointAt(0) > 0x7f || hi.codePointAt(0) > 0x7f) throw new RegexError("Invalid collation character");
          if (hi.codePointAt(0) < lo.codePointAt(0)) throw new RegexError("Invalid range end");
          body += escCls(lo) + "-" + escCls(hi);
        } else if (lo.length > 1) astral.push(escLit(lo));
        else body += escCls(lo);
      }
      // "[:space:]" written without the outer brackets (GNU dfa rejects it).
      const inner = pat.slice(startBody, j - 1);
      if (!neg && inner.length >= 2 && inner[0] === ":" && inner[inner.length - 1] === ":")
        throw new RegexError("character class syntax is [[:space:]], not [:space:]", true);
      let s;
      if (neg) s = "(?:" + (astral.length ? "(?!" + astral.join("|") + ")" : "") + PAIR + "|[^" + body + "\\uD800-\\uDFFF])";
      else if (!astral.length) s = "[" + body + "]";
      else s = "(?:" + (body ? "[" + body + "]|" : "") + astral.join("|") + ")";
      return { s, end: j };
    };
    const openGroup = () => {
      ngroups++;
      stack.push({ seq, alts, num: ngroups });
      seq = []; alts = [];
    };
    const closeGroup = () => {
      const g = stack.pop();
      const all = alts.concat([seq]);
      const inner = all.map((sq) => sq.map((a) => a.s).join("")).join("|");
      const hasQ = alts.length > 0 || all.some((sq) => sq.some((a) => a.quant || a.hasQ));
      closed.add(g.num);
      seq = g.seq; alts = g.alts;
      seq.push({ s: "(" + inner + ")", q: true, group: true, hasQ });
    };
    const alternate = () => { alts.push(seq); seq = []; complex = true; };

    while (i < n) {
      const c = pat[i];
      if (c === "\\") {
        if (i + 1 >= n) throw new RegexError("Trailing backslash");
        const d = pat[i + 1];
        i += 2;
        if (!ere && d === "(") { openGroup(); continue; }
        if (!ere && d === ")") { if (!stack.length) throw new RegexError("Unmatched ) or \\)"); closeGroup(); continue; }
        if (!ere && d === "|") { alternate(); continue; }
        if (!ere && d === "{") {
          if (atStart()) { warn("stray \\ before {"); lit("{"); continue; }
          const iv = interval(i);
          quant(iv.q, "{");
          i = iv.end;
          continue;
        }
        if (!ere && (d === "+" || d === "?")) {
          if (atStart()) { lit(d); continue; }
          quant(d, d);
          continue;
        }
        if (d >= "1" && d <= "9") {
          const k = +d;
          if (!closed.has(k)) throw new RegexError("Invalid back reference");
          seq.push({ s: "(?:\\" + (k + base) + ")", q: true });
          backref = true;
          continue;
        }
        if (ESC_ATOM[d]) { seq.push({ s: ESC_ATOM[d], q: true }); continue; }
        if (ESC_ANCHOR[d]) { seq.push({ s: ESC_ANCHOR[d], q: false }); continue; }
        if (sed) {
          const e = sedEscape(pat, i - 1);
          if (e) { lit(e.ch); i += e.len - 1; continue; }
        }
        if (!/[.[\]*^$\\(){}|+?\-]/.test(d)) warn(/\s/.test(d) ? "stray \\ before white space" : "stray \\ before " + d);
        lit(d);
        continue;
      }
      if (c === "[") {
        const b = bracket(i);
        seq.push({ s: b.s, q: true });
        i = b.end;
        continue;
      }
      if (c === ".") { seq.push({ s: ANY, q: true }); i++; continue; }
      if (c === "*") {
        i++;
        if (!ere && atStart()) { lit("*"); continue; }
        quant("*", "*");
        continue;
      }
      if (c === "^") {
        i++;
        if (ere || seq.length === 0) seq.push({ s: "^", q: false, caret: !ere });
        else lit("^");
        continue;
      }
      if (c === "$") {
        i++;
        const atEnd = i >= n || (!ere && pat[i] === "\\" && (pat[i + 1] === ")" || pat[i + 1] === "|"));
        if (ere || atEnd) seq.push({ s: "$", q: false });
        else lit("$");
        continue;
      }
      if (ere) {
        if (c === "(") { i++; openGroup(); continue; }
        if (c === ")") {
          i++;
          if (!stack.length) { lit(")"); continue; }
          closeGroup();
          continue;
        }
        if (c === "|") { i++; alternate(); continue; }
        if (c === "+" || c === "?") { i++; quant(c, c); continue; }
        if (c === "{") {
          const iv = interval(i + 1);
          if (!iv) { lit("{"); i++; continue; }
          i = iv.end;
          quant(iv.q, "{");
          continue;
        }
      }
      const ch = String.fromCodePoint(pat.codePointAt(i));
      lit(ch);
      i += ch.length;
    }
    if (stack.length) throw new RegexError("Unmatched ( or \\(");
    const source = alts.concat([seq]).map((sq) => sq.map((a) => a.s).join("")).join("|");
    return { source, ngroups, complex, warnings, risky, backref };
  }

  function normOpts(o) { return typeof o === "string" ? { flags: o } : o || {}; }
  function compile(src, o, ere) {
    o = normOpts(o);
    const t = translate(src, Object.assign({}, o, { ere }));
    if (o.warn) t.warnings.forEach(o.warn);
    let flags = o.flags || "";
    if (o.icase && flags.indexOf("i") < 0) flags += "i";
    if (o.multiline && flags.indexOf("m") < 0) flags += "m";
    let re;
    try { re = new RegExp(t.source, flags); } catch (e) { throw new RegexError("Invalid regular expression"); }
    re.posix = { ngroups: t.ngroups, complex: t.complex, nfa: t.backref ? false : t.risky ? "risky" : t.complex };
    return re;
  }

  /* A Thompson NFA over the JavaScript source the translator writes, so that
     patterns like (a|aa)+$ or \(a*\)*b run in linear time (JavaScript's
     backtracking takes exponential time on them and cannot be interrupted).
     It finds the POSIX leftmost-longest match; capture groups are then filled
     in by JavaScript on exactly that span. Returns null when the source holds
     something it does not model (back-references) or grows too big. */
  function buildNfa(source, flags) {
    const fl = flags.replace(/[gyu]/g, "");
    const n = source.length;
    let i = 0;
    const bail = {};
    // AST: {t:"atom", src} {t:"assert", src} {t:"cat", xs} {t:"alt", xs} {t:"rep", x, min, max}
    const parseAlt = () => {
      const xs = [parseSeq()];
      while (source[i] === "|") { i++; xs.push(parseSeq()); }
      return xs.length === 1 ? xs[0] : { t: "alt", xs };
    };
    const groupEnd = (j) => { // index of the ")" closing the group opened at j
      let depth = 0;
      for (; j < n; j++) {
        const c = source[j];
        if (c === "\\") { j++; continue; }
        if (c === "[") { j = classEnd(j) - 1; continue; }
        if (c === "(") depth++;
        else if (c === ")" && --depth === 0) return j;
      }
      throw bail;
    };
    const classEnd = (j) => {
      j++;
      if (source[j] === "^") j++;
      if (source[j] === "]") j++;
      for (; j < n; j++) {
        if (source[j] === "\\") { j++; continue; }
        if (source[j] === "]") return j + 1;
      }
      throw bail;
    };
    const parseSeq = () => {
      const xs = [];
      while (i < n && source[i] !== "|" && source[i] !== ")") {
        let atom;
        const c = source[i];
        if (c === "(") {
          if (/^\(\?(?:=|!|<=|<!)/.test(source.slice(i, i + 4))) {
            const e = groupEnd(i);
            atom = { t: "assert", src: source.slice(i, e + 1) };
            i = e + 1;
          } else {
            i += source[i + 1] === "?" ? 3 : 1;
            atom = parseAlt();
            if (source[i] !== ")") throw bail;
            i++;
          }
        } else if (c === "[") {
          const e = classEnd(i);
          atom = { t: "atom", src: source.slice(i, e) };
          i = e;
        } else if (c === "\\") {
          const d = source[i + 1];
          if (d >= "0" && d <= "9") throw bail; // back-reference
          const len = d === "u" ? 6 : d === "x" ? 4 : 2;
          atom = { t: /[bB]/.test(d) ? "assert" : "atom", src: source.slice(i, i + len) };
          i += len;
        } else if (c === "^" || c === "$") {
          atom = { t: "assert", src: c };
          i++;
        } else {
          atom = { t: "atom", src: c };
          i++;
        }
        // quantifiers
        for (;;) {
          const q = source[i];
          let min, max;
          if (q === "*") { min = 0; max = Infinity; i++; }
          else if (q === "+") { min = 1; max = Infinity; i++; }
          else if (q === "?") { min = 0; max = 1; i++; }
          else if (q === "{") {
            const m = /^\{(\d+)(,(\d*))?\}/.exec(source.slice(i));
            if (!m) break;
            min = +m[1];
            max = m[2] ? (m[3] === "" ? Infinity : +m[3]) : min;
            i += m[0].length;
          } else break;
          if (source[i] === "?") throw bail; // lazy: not written by the translator
          atom = { t: "rep", x: atom, min, max };
        }
        xs.push(atom);
      }
      return xs.length === 1 ? xs[0] : { t: "cat", xs };
    };
    let ast;
    try {
      ast = parseAlt();
      if (i !== n) return null;
    } catch (e) { if (e === bail) return null; throw e; }

    // states: {k:"atom"|"assert", re, out} {k:"split", a, b} {k:"match"}
    const states = [];
    const reCache = new Map();
    const sticky = (src) => {
      let r = reCache.get(src);
      if (!r) { r = new RegExp(src, "y" + fl); reCache.set(src, r); }
      return r;
    };
    const LIMIT = 20000;
    const add = (st) => { if (states.length > LIMIT) throw bail; states.push(st); return states.length - 1; };
    // build(node, next) -> entry state index (built back to front, so no patch lists)
    const build = (node, next) => {
      switch (node.t) {
        case "atom": return add({ k: "atom", re: sticky(node.src), out: next });
        case "assert": return add({ k: "assert", re: sticky(node.src), out: next });
        case "cat": { let e = next; for (let k = node.xs.length - 1; k >= 0; k--) e = build(node.xs[k], e); return e; }
        case "alt": {
          const entries = node.xs.map((x) => build(x, next));
          let e = entries[entries.length - 1];
          for (let k = entries.length - 2; k >= 0; k--) e = add({ k: "split", a: entries[k], b: e });
          return e;
        }
        case "rep": {
          let e = next;
          if (node.max === Infinity) {
            const loop = add({ k: "split", a: -1, b: next });
            states[loop].a = build(node.x, loop);
            e = loop;
          } else {
            // x{0,2} is (x(x)?)?: each optional copy may stop and go to next
            for (let k = node.max - node.min; k > 0; k--) e = add({ k: "split", a: build(node.x, e), b: next });
          }
          for (let k = 0; k < node.min; k++) e = build(node.x, e);
          return e;
        }
      }
      throw bail;
    };
    let start;
    try {
      const match = add({ k: "match" });
      start = build(ast, match);
    } catch (e) { if (e === bail) return null; throw e; }

    const S = states.length;
    const mark = new Int32Array(S).fill(-1);
    let gen = 0; // marks need no reset between searches: gen only grows
    // leftmost-longest: threads carry their start; at a (state, position) the
    // earliest start wins, and a later start is dropped once a match exists.
    const search = (str, from, anchored) => {
      const len = str.length;
      let best = null;
      const buckets = new Map(); // pos -> [[state, start], ...]
      const push = (pos, st, sp) => { let b = buckets.get(pos); if (!b) buckets.set(pos, (b = [])); b.push(st, sp); };
      let pending = 0;
      const stack = [];
      for (let pos = from; pos <= len; pos++) {
        const b = buckets.get(pos) || [];
        buckets.delete(pos);
        pending -= b.length / 2;
        const list = [];
        for (let k = 0; k < b.length; k += 2) list.push([b[k], b[k + 1]]);
        list.sort((x, y) => x[1] - y[1]);
        if (!best && (!anchored || pos === from)) list.push([start, pos]);
        if (!list.length) { if ((best || anchored) && !pending) break; continue; }
        gen++;
        for (const [st0, sp] of list) {
          if (best && sp > best.index) continue;
          stack.push(st0);
          while (stack.length) {
            const st = stack.pop();
            if (mark[st] === gen) continue;
            mark[st] = gen;
            const node = states[st];
            if (node.k === "split") { stack.push(node.b, node.a); continue; }
            if (node.k === "match") {
              if (!best || sp < best.index || (sp === best.index && pos > best.end)) best = { index: sp, end: pos };
              continue;
            }
            node.re.lastIndex = pos;
            const m = node.re.exec(str);
            if (!m) continue;
            if (node.k === "assert") { stack.push(node.out); continue; }
            if (m[0].length) { push(pos + m[0].length, node.out, sp); pending++; }
          }
        }
        if (best && !pending) break;
      }
      return best;
    };
    return { search };
  }

  // Leftmost-longest search over a JS RegExp (source + flags).
  function matcher(source, flags, complex, useNfa) {
    if (source instanceof RegExp) {
      complex = source.posix ? source.posix.complex : false;
      useNfa = source.posix ? source.posix.nfa : false;
      flags = source.flags.replace(/[gy]/g, "");
      source = source.source;
    }
    flags = (flags || "").replace(/[gy]/g, "");
    const re = new RegExp(source, "g" + flags);
    const tails = new Map();
    const tail = (k) => {
      let r = tails.get(k);
      if (!r) {
        r = new RegExp("(?:" + source + ")(?=[\\s\\S]{" + k + "}(?![\\s\\S]))", "y" + flags);
        if (tails.size > 400) tails.clear();
        tails.set(k, r);
      }
      return r;
    };
    const nfa = useNfa ? buildNfa(source, flags) : null;
    const risky = useNfa === "risky";
    if (nfa) {
      return {
        re,
        nfa: true,
        // A pattern without nested repetition is safe for JavaScript, which is
        // much faster: it answers yes/no and finds the leftmost start; the NFA
        // then only measures the longest match from that start.
        test(str) {
          if (!risky) { re.lastIndex = 0; return re.test(str); }
          return nfa.search(str, 0) != null;
        },
        exec(str, from) {
          let b;
          if (!risky) {
            re.lastIndex = from || 0;
            const m = re.exec(str);
            if (!m) return null;
            b = nfa.search(str, m.index, true);
            if (!b || b.end === m.index + m[0].length) return m;
          } else b = nfa.search(str, from || 0);
          if (!b) return null;
          // fill in the groups on exactly that span
          const r = tail(str.length - b.end);
          r.lastIndex = b.index;
          const m = r.exec(str);
          if (m) { m.index = b.index; return m; }
          const fake = [str.slice(b.index, b.end)];
          fake.index = b.index;
          return fake;
        },
      };
    }
    return {
      re,
      test(str) { re.lastIndex = 0; return re.test(str); },
      exec(str, from) {
        re.lastIndex = from || 0;
        const m = re.exec(str);
        if (!m || !complex) return m;
        const p = m.index, len = str.length;
        if (len - p > 4096) return m;
        for (let end = len; end > p + m[0].length; end--) {
          const r = tail(len - end);
          r.lastIndex = p;
          const m2 = r.exec(str);
          if (m2) { m2.index = p; return m2; }
        }
        return m;
      },
    };
  }

  G.regex = {
    Error: RegexError,
    translate,
    bre: (src, o) => compile(src, o, false),
    ere: (src, o) => compile(src, o, true),
    matcher,
    classes: CLS,
    sedEscape,
  };

  // Texts copied from the real programs (Fedora: grep 3.12, sed 4.10).
  const GREP_HELP = [
    "Usage: grep [OPTION]... PATTERNS [FILE]...",
    "Search for PATTERNS in each FILE.",
    "Example: grep -i 'hello world' menu.h main.c",
    "PATTERNS can contain multiple patterns separated by newlines.",
    "",
    "Pattern selection and interpretation:",
    "  -E, --extended-regexp     PATTERNS are extended regular expressions",
    "  -F, --fixed-strings       PATTERNS are strings",
    "  -G, --basic-regexp        PATTERNS are basic regular expressions",
    "  -P, --perl-regexp         PATTERNS are Perl regular expressions",
    "  -e, --regexp=PATTERNS     use PATTERNS for matching",
    "  -f, --file=FILE           take PATTERNS from FILE",
    "  -i, --ignore-case         ignore case distinctions in patterns and data",
    "      --no-ignore-case      do not ignore case distinctions (default)",
    "  -w, --word-regexp         match only whole words",
    "  -x, --line-regexp         match only whole lines",
    "  -z, --null-data           a data line ends in 0 byte, not newline",
    "",
    "Miscellaneous:",
    "  -s, --no-messages         suppress error messages",
    "  -v, --invert-match        select non-matching lines",
    "  -V, --version             display version information and exit",
    "      --help                display this help text and exit",
    "",
    "Output control:",
    "  -m, --max-count=NUM       stop after NUM selected lines",
    "  -b, --byte-offset         print the byte offset with output lines",
    "  -n, --line-number         print line number with output lines",
    "      --line-buffered       flush output on every line",
    "  -H, --with-filename       print file name with output lines",
    "  -h, --no-filename         suppress the file name prefix on output",
    "      --label=LABEL         use LABEL as the standard input file name prefix",
    "  -o, --only-matching       show only nonempty parts of lines that match",
    "  -q, --quiet, --silent     suppress all normal output",
    "      --binary-files=TYPE   assume that binary files are TYPE;",
    "                            TYPE is 'binary', 'text', or 'without-match'",
    "  -a, --text                equivalent to --binary-files=text",
    "  -I                        equivalent to --binary-files=without-match",
    "  -d, --directories=ACTION  how to handle directories;",
    "                            ACTION is 'read', 'recurse', or 'skip'",
    "  -D, --devices=ACTION      how to handle devices, FIFOs and sockets;",
    "                            ACTION is 'read' or 'skip'",
    "  -r, --recursive           like --directories=recurse",
    "  -R, --dereference-recursive",
    "                            likewise, but follow all symlinks",
    "      --include=GLOB        search only files that match GLOB (a file pattern)",
    "      --exclude=GLOB        skip files that match GLOB",
    "      --exclude-from=FILE   skip files that match any file pattern from FILE",
    "      --exclude-dir=GLOB    skip directories that match GLOB",
    "  -L, --files-without-match print only names of FILEs with no selected lines",
    "  -l, --files-with-matches  print only names of FILEs with selected lines",
    "  -c, --count               print only a count of selected lines per FILE",
    "  -T, --initial-tab         make tabs line up (if needed)",
    "  -Z, --null                print 0 byte after FILE name",
    "",
    "Context control:",
    "  -B, --before-context=NUM  print NUM lines of leading context",
    "  -A, --after-context=NUM   print NUM lines of trailing context",
    "  -C, --context=NUM         print NUM lines of output context",
    "  -NUM                      same as --context=NUM",
    "      --group-separator=SEP  print SEP on line between matches with context",
    "      --no-group-separator  do not print separator for matches with context",
    "      --color[=WHEN],",
    "      --colour[=WHEN]       use markers to highlight the matching strings;",
    "                            WHEN is 'always', 'never', or 'auto'",
    "  -U, --binary              do not strip CR characters at EOL (MSDOS/Windows)",
    "",
    "When FILE is '-', read standard input.  If no FILE is given, read standard",
    "input, but with -r, recursively search the working directory instead.  With",
    "fewer than two FILEs, assume -h.  Exit status is 0 if any line is selected,",
    "1 otherwise; if any error occurs and -q is not given, the exit status is 2.",
    "",
    "Report bugs to: bug-grep@gnu.org",
    "GNU grep home page: <https://www.gnu.org/software/grep/>",
    "General help using GNU software: <https://www.gnu.org/gethelp/>",
    "",
  ].join("\n");
  const SED_HELP = [
    "Usage: sed [OPTION]... {script-only-if-no-other-script} [input-file]...",
    "",
    "  -n, --quiet, --silent",
    "                 suppress automatic printing of pattern space",
    "      --debug",
    "                 annotate program execution",
    "  -e script, --expression=script",
    "                 add the script to the commands to be executed",
    "  -f script-file, --file=script-file",
    "                 add the contents of script-file to the commands to be executed",
    "  --follow-symlinks",
    "                 follow symlinks when processing in place",
    "  -i[SUFFIX], --in-place[=SUFFIX]",
    "                 edit files in place (makes backup if SUFFIX supplied)",
    "  -c, --copy",
    "                 use copy instead of rename when shuffling files in -i mode",
    "  -b, --binary",
    "                 does nothing; for compatibility with WIN32/CYGWIN/MSDOS/EMX ",
    "                 (open files in binary mode; CR+LF are not processed specially)",
    "  -l N, --line-length=N",
    "                 specify the desired line-wrap length for the 'l' command",
    "  --posix",
    "                 disable all GNU extensions.",
    "  -E, -r, --regexp-extended",
    "                 use extended regular expressions in the script",
    "                 (for portability use POSIX -E).",
    "  -s, --separate",
    "                 consider files as separate rather than as a single,",
    "                 continuous long stream.",
    "      --sandbox",
    "                 operate in sandbox mode (disable e/r/w commands).",
    "  -u, --unbuffered",
    "                 load minimal amounts of data from the input files and flush",
    "                 the output buffers more often",
    "  -z, --null-data",
    "                 separate lines by NUL characters",
    "      --help     display this help and exit",
    "      --version  output version information and exit",
    "",
    "If no -e, --expression, -f, or --file option is given, then the first",
    "non-option argument is taken as the sed script to interpret.  All",
    "remaining arguments are names of input files; if no input files are",
    "specified, then the standard input is read.",
    "",
    "GNU sed home page: <https://www.gnu.org/software/sed/>.",
    "General help using GNU software: <https://www.gnu.org/gethelp/>.",
    "E-mail bug reports to: <bug-sed@gnu.org>.",
    "",
  ].join("\n");
  const GREP_VERSION = [
    "grep (GNU grep) 3.12",
    "Copyright (C) 2025 Free Software Foundation, Inc.",
    "License GPLv3+: GNU GPL version 3 or later <https://gnu.org/licenses/gpl.html>.",
    "This is free software: you are free to change and redistribute it.",
    "There is NO WARRANTY, to the extent permitted by law.",
    "",
    "Written by Mike Haertel and others; see",
    "<https://git.savannah.gnu.org/cgit/grep.git/tree/AUTHORS>.",
    "",
    "",
  ].join("\n");
  const SED_VERSION = [
    "sed (GNU sed) 4.10",
    "Copyright (C) 2026 Free Software Foundation, Inc.",
    "License GPLv3+: GNU GPL version 3 or later <https://gnu.org/licenses/gpl.html>.",
    "This is free software: you are free to change and redistribute it.",
    "There is NO WARRANTY, to the extent permitted by law.",
    "",
    "Written by Jay Fenlason, Tom Lord, Ken Pizzini,",
    "Paolo Bonzini, Jim Meyering, and Assaf Gordon.",
    "",
    "This sed program was built with SELinux support.",
    "SELinux is disabled on this system.",
    "",
    "GNU sed home page: <https://www.gnu.org/software/sed/>.",
    "General help using GNU software: <https://www.gnu.org/gethelp/>.",
    "E-mail bug reports to: <bug-sed@gnu.org>.",
    "",
  ].join("\n");


  // length in bytes (escaped input bytes count as one)
  const OK_BYTES = (s) => (NONASCII.test(s) ? encodeOutput(s, true).length : s.length);

  /* ---------------------------------------------------------------- */
  /* grep, egrep, fgrep                                                 */
  /* ---------------------------------------------------------------- */
  const SGR = (code, s) => "\x1b[" + code + "m\x1b[K" + s + "\x1b[m\x1b[K";
  const GREP_USAGE = "Usage: grep [OPTION]... PATTERNS [FILE]...\nTry 'grep --help' for more information.\n";

  // In the order of GNU grep's own table (it lists ambiguous matches in this order).
  const GREP_LONG = {
    "basic-regexp": "G", "extended-regexp": "E", "fixed-regexp": "F", "fixed-strings": "F", "perl-regexp": "P",
    "after-context": "A", "before-context": "B", "binary-files": "binary-files:", "byte-offset": "b",
    context: "C", color: "color::", colour: "color::", count: "c", devices: "D", directories: "d",
    "dereference-recursive": "R", exclude: "exclude:", "exclude-from": "exclude-from:", "exclude-dir": "exclude-dir:",
    file: "f", "files-with-matches": "l", "files-without-match": "L", "group-separator": "group-separator:",
    help: "help", include: "include:", "ignore-case": "i", "no-ignore-case": "no-ignore-case",
    "initial-tab": "T", label: "label:", "line-buffered": "line-buffered", "line-number": "n",
    "line-regexp": "x", "max-count": "m", "no-filename": "h", "no-group-separator": "no-group-separator",
    "no-messages": "s", null: "Z", "null-data": "z", "only-matching": "o",
    quiet: "q", recursive: "r", regexp: "e", "invert-match": "v", silent: "q", text: "a", binary: "U",
    version: "V", "with-filename": "H", "word-regexp": "w",
  };
  const GREP_FLAGS = {
    "-E": "PATTERNS are extended regular expressions", "--extended-regexp": "PATTERNS are extended regular expressions",
    "-F": "PATTERNS are fixed strings, not regular expressions", "--fixed-strings": "PATTERNS are fixed strings, not regular expressions",
    "-G": "PATTERNS are basic regular expressions (the default)", "--basic-regexp": "PATTERNS are basic regular expressions (the default)",
    "-P": "PATTERNS are Perl-style regular expressions (here: JavaScript regular expressions)",
    "--perl-regexp": "PATTERNS are Perl-style regular expressions (here: JavaScript regular expressions)",
    "-e": "use PATTERNS for matching (repeat for several patterns)", "--regexp": "use PATTERNS for matching (repeat for several patterns)",
    "-f": "take PATTERNS from FILE, one per line", "--file": "take PATTERNS from FILE, one per line",
    "-i": "ignore case distinctions in patterns and data", "--ignore-case": "ignore case distinctions in patterns and data",
    "-y": "same as -i (obsolete)",
    "--no-ignore-case": "do not ignore case distinctions (the default)",
    "-w": "match only whole words", "--word-regexp": "match only whole words",
    "-x": "match only whole lines", "--line-regexp": "match only whole lines",
    "-z": "a data line ends in a zero byte, not a newline", "--null-data": "a data line ends in a zero byte, not a newline",
    "-s": "suppress error messages about missing or unreadable files", "--no-messages": "suppress error messages about missing or unreadable files",
    "-v": "select non-matching lines", "--invert-match": "select non-matching lines",
    "-V": "display version information and exit",
    "-m": "stop after NUM selected lines", "--max-count": "stop after NUM selected lines",
    "-b": "print the byte offset with output lines", "--byte-offset": "print the byte offset with output lines",
    "-n": "print the line number with output lines", "--line-number": "print the line number with output lines",
    "--line-buffered": "flush output on every line",
    "-H": "print the file name with output lines", "--with-filename": "print the file name with output lines",
    "-h": "suppress the file name prefix on output", "--no-filename": "suppress the file name prefix on output",
    "--label": "use LABEL as the standard input file name prefix",
    "-o": "show only the non-empty parts of lines that match", "--only-matching": "show only the non-empty parts of lines that match",
    "-q": "suppress all normal output; exit 0 on the first match", "--quiet": "suppress all normal output; exit 0 on the first match",
    "--silent": "suppress all normal output; exit 0 on the first match",
    "--binary-files": "assume that binary files are TYPE: 'binary', 'text' or 'without-match'",
    "-a": "process a binary file as if it were text", "--text": "process a binary file as if it were text",
    "-I": "skip binary files (same as --binary-files=without-match)",
    "-d": "how to handle directories: 'read', 'recurse' or 'skip'", "--directories": "how to handle directories: 'read', 'recurse' or 'skip'",
    "-D": "how to handle devices, FIFOs and sockets: 'read' or 'skip'", "--devices": "how to handle devices, FIFOs and sockets: 'read' or 'skip'",
    "-r": "search directories recursively (like --directories=recurse)", "--recursive": "search directories recursively (like --directories=recurse)",
    "-R": "search recursively, following all symbolic links", "--dereference-recursive": "search recursively, following all symbolic links",
    "--include": "search only files whose name matches GLOB",
    "--exclude": "skip files whose name matches GLOB",
    "--exclude-from": "skip files matching any file pattern listed in FILE",
    "--exclude-dir": "skip directories whose name matches GLOB",
    "-L": "print only the names of files with no selected lines", "--files-without-match": "print only the names of files with no selected lines",
    "-l": "print only the names of files with selected lines", "--files-with-matches": "print only the names of files with selected lines",
    "-c": "print only a count of selected lines per file", "--count": "print only a count of selected lines per file",
    "-Z": "print a zero byte after each file name", "--null": "print a zero byte after each file name",
    "-B": "print NUM lines of leading context", "--before-context": "print NUM lines of leading context",
    "-A": "print NUM lines of trailing context", "--after-context": "print NUM lines of trailing context",
    "-C": "print NUM lines of output context", "--context": "print NUM lines of output context",
    "-NUM": "same as --context=NUM",
    "--group-separator": "print SEP on the line between groups of context (default --)",
    "--no-group-separator": "do not print a separator between groups of context",
    "--color": "highlight matches, file names and line numbers: WHEN is 'always', 'never' or 'auto'",
    "--colour": "highlight matches, file names and line numbers: WHEN is 'always', 'never' or 'auto'",
    "-T": "line up the matched text on a tab stop after the prefixes", "--initial-tab": "line up the matched text on a tab stop after the prefixes",
    "-U": "do not strip CR characters at end of line (no effect here)", "--binary": "do not strip CR characters at end of line (no effect here)",
  };

  function grepMain(ctx, mode) {
    const name = "grep";
    const err = (m) => ctx.err(name + ": " + m + "\n");
    const usageFail = (m) => { if (m) err(m); ctx.err(GREP_USAGE); return 2; };

    // -NUM (context) is a digit option in GNU grep, also inside a bundle (-5n,
    // -n5): turn it into --context=NUM. Option arguments (-A -1, -e -1,
    // --regexp -1) are left alone.
    const ARG_SHORT = "efmABCdD";
    const longKeys = Object.keys(GREP_LONG);
    const longTakesArg = (nm) => {
      const key = GREP_LONG[nm] != null ? nm : (() => {
        const c = longKeys.filter((k) => k.startsWith(nm));
        return c.length && c.every((k) => GREP_LONG[k] === GREP_LONG[c[0]]) ? c[0] : null;
      })();
      if (key == null) return false;
      const v = GREP_LONG[key];
      return v.length === 1 ? ARG_SHORT.indexOf(v) >= 0 : /[^:]:$/.test(v);
    };
    const args = [];
    let ended = false;
    for (let k = 0; k < ctx.args.length; k++) {
      const a = ctx.args[k];
      if (ended || a === "-" || a[0] !== "-") { args.push(a); continue; }
      if (a === "--") { ended = true; args.push(a); continue; }
      if (a.startsWith("--")) {
        args.push(a);
        if (a.indexOf("=") < 0 && longTakesArg(a.slice(2)) && k + 1 < ctx.args.length) args.push(ctx.args[++k]);
        continue;
      }
      let letters = "", digits = "", takesNext = false;
      for (let j = 1; j < a.length; j++) {
        const c = a[j];
        if (c >= "0" && c <= "9") { digits += c; continue; }
        letters += c;
        if (ARG_SHORT.indexOf(c) >= 0) { letters += a.slice(j + 1); takesNext = j + 1 >= a.length; break; }
      }
      if (letters) args.push("-" + letters);
      if (digits) args.push("--context=" + digits);
      if (takesNext && k + 1 < ctx.args.length) args.push(ctx.args[++k]);
    }
    const r = G.getopt(args, { short: "EFGPe:f:iywxzsvVm:bnHhoqaIUTd:D:rRLlcZB:A:C:", long: GREP_LONG });
    if (r.error) {
      // like glibc getopt, list two names for the same option only once
      const k = r.error.indexOf("possibilities:");
      if (k >= 0) {
        const seen = new Set();
        r.error = r.error.slice(0, k) + r.error.slice(k).replace(/ '--([^']+)'/g, (m, nm) => {
          const v = GREP_LONG[nm];
          if (seen.has(v)) return "";
          seen.add(v);
          return m;
        });
      }
      return usageFail(r.error);
    }
    const o = r.opts;
    if (o.help) { ctx.out(GREP_HELP); return 0; }
    if (o.V) { ctx.out(GREP_VERSION); return 0; }

    // matcher selection (the last of -E -F -G -P wins only when they agree)
    const kinds = r.order.filter(([k]) => k.length === 1 && "EFGP".indexOf(k) >= 0).map(([k]) => k);
    if (mode) kinds.unshift(mode);
    for (const k of kinds) if (k !== kinds[0]) return (err("conflicting matchers specified"), 2);
    const kind = kinds[0] || "G";

    let icase = false;
    for (const [k] of r.order) { if (k === "i" || k === "y") icase = true; else if (k === "no-ignore-case") icase = false; }
    const invert = !!o.v, wordRe = !!o.w, lineRe = !!o.x, nulData = !!o.z;
    const quiet = !!o.q, silent = !!o.s, alignTabs = !!o.T;
    let list = null;
    for (const [k] of r.order) { if (k === "l") list = "l"; else if (k === "L") list = "L"; }
    const countOnly = !!o.c && !list; // -l and -L win over -c
    const onlyMatching = !!o.o, byteOff = !!o.b, nulName = !!o.Z;
    let lineNum = false;
    for (const [k] of r.order) { if (k === "n") lineNum = true; else if (k === "no-line-number") lineNum = false; }
    let withName = null;
    for (const [k] of r.order) { if (k === "H") withName = true; else if (k === "h") withName = false; }

    let maxCount = Infinity;
    if (o.m != null) {
      if (!/^\s*[-+]?[0-9]+\s*$/.test(o.m)) return (err("invalid max count"), 2);
      maxCount = parseInt(o.m, 10);
      if (maxCount < 0) maxCount = Infinity;
    }
    let before = 0, after = 0, ctxGiven = false;
    const ctxNum = (v) => {
      if (!/^[0-9]+$/.test(v)) { err(v + ": invalid context length argument"); return null; }
      return parseInt(v, 10);
    };
    for (const [k, v] of r.order) {
      if (k === "A" || k === "B" || k === "C") {
        ctxGiven = true;
        const nn = ctxNum(v);
        if (nn == null) return 2;
        if (k === "A") after = nn;
        else if (k === "B") before = nn;
        else { after = nn; before = nn; }
      }
    }
    // -A and -B given explicitly win over -C whatever the order
    for (const [k, v] of r.order) { if (k === "A") after = +v; if (k === "B") before = +v; }
    let groupSep = "--";
    for (const [k, v] of r.order) { if (k === "group-separator") groupSep = v; else if (k === "no-group-separator") groupSep = null; }

    let binMode = "binary";
    for (const [k, v] of r.order) {
      if (k === "a") binMode = "text";
      else if (k === "I") binMode = "without-match";
      else if (k === "binary-files") {
        if (["binary", "text", "without-match"].indexOf(v) < 0) return (err("unknown binary-files type"), 2);
        binMode = v;
      }
    }
    let dirs = "read";
    let deref = false;
    for (const [k, v] of r.order) {
      if (k === "r") { dirs = "recurse"; deref = false; }
      else if (k === "R") { dirs = "recurse"; deref = true; }
      else if (k === "d") {
        if (["read", "recurse", "skip"].indexOf(v) < 0) return (err("invalid argument " + G.quote(v) + " for '--directories'\nValid arguments are:\n  - 'read'\n  - 'recurse'\n  - 'skip'"), usageFail());
        dirs = v;
      }
    }
    let devSkip = false;
    if (o.D != null) {
      if (o.D !== "read" && o.D !== "skip") return (err("unknown devices method"), 2);
      devSkip = o.D === "skip";
    }
    let color = false;
    if (o.color != null) {
      const c = o.color;
      if (c === "" || /^(always|yes|force)$/.test(c)) color = true;
      else if (/^(never|no|none)$/.test(c)) color = false;
      else if (/^(auto|tty|if-tty)$/.test(c)) color = ctx.tty && (ctx.env.TERM || "dumb") !== "dumb";
      else { ctx.out(GREP_HELP); return 0; } // GNU grep 3.12 answers a bad WHEN with its --help text
      if (c === "") color = ctx.tty;
    }
    const includes = (r.lists.include || []).map((g) => G.globToRegExp(g));
    const excludes = (r.lists.exclude || []).map((g) => G.globToRegExp(g));
    const excludeDirs = (r.lists["exclude-dir"] || []).map((g) => G.globToRegExp(g));
    for (const f of r.lists["exclude-from"] || []) {
      let d;
      try { d = ctx.fs.read(f); } catch (e) { if (e instanceof G.FsError) { err(f + ": " + e.message); return 2; } throw e; }
      for (const l of d.split("\n")) if (l) excludes.push(G.globToRegExp(l));
    }

    // patterns
    let patterns = null;
    const operands = r.rest.slice();
    for (const [k, v] of r.order) {
      if (k === "e") (patterns || (patterns = [])).push(...String(v).split("\n"));
      else if (k === "f") {
        patterns = patterns || [];
        let d;
        try { d = v === "-" ? ctx.stdin : ctx.fs.read(v); } catch (e) {
          if (e instanceof G.FsError) { err(v + ": " + e.message); return 2; }
          throw e;
        }
        d = decodeInput(d);
        if (d !== "") {
          if (d.endsWith("\n")) d = d.slice(0, -1);
          patterns.push(...d.split("\n"));
        }
      }
    }
    if (patterns == null) {
      if (!operands.length) return usageFail();
      patterns = operands.shift().split("\n");
    }

    // compile
    let source, useNfa = false;
    let complex = patterns.length > 1;
    let flags = icase ? "i" : "";
    if (kind === "P") {
      if (patterns.length > 1) return (err("the -P option only supports a single pattern"), 2);
      let pp = patterns[0];
      // leading inline options such as (?i) become JavaScript flags
      const im = /^\(\?([ims]+)\)/.exec(pp);
      if (im) {
        pp = pp.slice(im[0].length);
        for (const f of im[1]) if (flags.indexOf(f) < 0) flags += f;
      }
      source = pp
        .replace(/\\Q([\s\S]*?)(\\E|$)/g, (m, s) => G.escapeRegExp(s))
        .replace(/\(\?<([A-Za-z_]\w*)>/g, "(?<$1>");
      // the u flag gives \p{L} and code-point matching, like PCRE2 in UTF mode
      let ok = false;
      try { new RegExp(source, flags + "u"); flags += "u"; ok = true; } catch (e) { /* not valid in u mode */ }
      if (!ok) {
        try { new RegExp(source, flags); } catch (e) { return (err(String(e.message).replace(/^Invalid regular expression: \/[\s\S]*\/[a-z]*: /, "")), 2); }
      }
      complex = false;
    } else if (kind === "F") {
      source = patterns.length ? patterns.map((p) => G.escapeRegExp(p)).join("|") : null;
      complex = patterns.length > 1;
    } else {
      const parts = [];
      let groups = 0, risky = false, backref = false;
      try {
        for (const p of patterns) {
          const t = translate(p, { ere: kind === "E", groupBase: groups });
          for (const w of t.warnings) err("warning: " + w);
          groups += t.ngroups;
          if (t.complex) complex = true;
          if (t.risky) risky = true;
          if (t.backref) backref = true;
          parts.push(t.source);
        }
      } catch (e) {
        if (e instanceof RegexError) { err(e.message); return 2; }
        throw e;
      }
      source = parts.length ? parts.map((s) => (parts.length > 1 ? "(?:" + s + ")" : s)).join("|") : null;
      useNfa = backref ? false : risky ? "risky" : complex;
    }
    if (source == null) source = "(?!)";
    else if (lineRe) source = "^(?:" + source + ")$";
    else if (wordRe) source = "(?<!" + W_IN + ")(?:" + source + ")(?!" + W_IN + ")";
    let M;
    try { M = matcher(source, flags, complex, useNfa); M.test(""); } catch (e) {
      err(/too large|too big/i.test(String(e && e.message)) ? "Regular expression too big" : "Invalid regular expression");
      return 2;
    }

    /* -P runs on JavaScript's regex engine, which has no backtracking limit: a
       nested quantifier such as (a+)+$ on a long non-matching line would freeze
       the page. GNU grep stops with "exceeded PCRE's backtracking limit" (status
       2). For such patterns, time the match on growing prefixes of each line
       first, made to fail with a sentinel character: exponential work shows up
       well before 64 characters, so the guard costs at most a few milliseconds. */
    const PCRE_LIMIT = {};
    if (kind === "P" && /[+*}]\)[+*{]/.test(source)) {
      const probe = new RegExp(source, flags.replace(/[gy]/g, ""));
      const seen = new Set();
      const guard = (line) => {
        if (line.length < 16 || seen.has(line)) return;
        for (let k = 12; k <= Math.min(line.length, 64); k++) {
          const t0 = Date.now();
          probe.test(line.slice(0, k) + "\u0001");
          if (Date.now() - t0 > 25) throw PCRE_LIMIT;
        }
        seen.add(line);
      };
      const inner = M;
      M = Object.assign(Object.create(inner), {
        test: (line) => { guard(line); return inner.test(line); },
        exec: (line, at) => { guard(line); return inner.exec(line, at); },
      });
    }

    if (maxCount === 0) return 1;

    // inputs
    const recursive = dirs === "recurse";
    let noOperand = false;
    if (!operands.length) { operands.push(recursive ? "." : "-"); noOperand = true; }
    if (withName == null) withName = operands.length > 1 ? true : recursive ? "dirs" : false;
    const labelStdin = o.label != null ? o.label : "(standard input)";
    const eol = nulData ? "\0" : "\n";
    let status = 1, hadError = false;
    let printedAny = false, stdinUsed = false;
    const STOP = {};

    const nameMatches = (res, path) => {
      const base = path.replace(/\/+$/, "").split("/").pop();
      return res.some((re) => re.test(base) || re.test(path));
    };
    const fileFilter = (path) => {
      if (excludes.length && nameMatches(excludes, path)) return false;
      if (includes.length && !nameMatches(includes, path)) return false;
      return true;
    };

    const fmtName = (nm) => (color ? SGR("35", nm) : nm);
    const fmtSep = (c) => (color ? SGR("36", c) : c);
    const fmtNum = (nn) => (color ? SGR("32", String(nn)) : String(nn));

    const searchData = (data, display, showName, size) => {
      data = decodeInput(data);
      // -T pads numbers to the width of the file size (19 digits for a pipe)
      const numWidth = alignTabs ? (size == null ? 19 : String(size).length) : 0;
      // Lines with bytes that are not valid UTF-8 are not printed (GNU then
      // says "binary file matches" at the end), unless -a.
      const encCheck = binMode !== "text" && BYTE_ESC.test(data);
      let encErr = false;
      const hasEnc = (s) => encCheck && BYTE_ESC.test(s);
      const outEnc = (s) => (binMode === "text" ? encodeOutput(s) : s);
      const binary = binMode !== "text" && !nulData ? data.indexOf("\0") >= 0 : false;
      if (binary && binMode === "without-match") return 0;
      // like GNU grep, a binary file's zero bytes also end lines
      let lines = binary ? data.split(/[\n\0]/) : data.split(eol);
      if (lines.length && lines[lines.length - 1] === "") lines.pop();
      const pad = (nn) => (numWidth ? String(nn).padStart(numWidth) : nn);
      const prefix = (sep, ln, off, empty) => {
        let s = "";
        if (showName) s += fmtName(display) + (nulName ? "\0" : fmtSep(sep));
        if (lineNum) s += fmtNum(pad(ln)) + fmtSep(sep);
        if (byteOff) s += fmtNum(pad(off)) + fmtSep(sep);
        if (alignTabs && s && !empty) s += "\t";
        return s;
      };
      const colorLine = (line) => {
        let out = "", pos = 0, at = 0;
        while (at <= line.length) {
          const m = M.exec(line, at);
          if (!m) break;
          if (m[0] === "") { at = m.index + 1; continue; }
          out += line.slice(pos, m.index) + SGR("01;31", m[0]);
          pos = at = m.index + m[0].length;
        }
        return out + line.slice(pos);
      };
      const silentOut = countOnly || list || quiet || binary;
      const useCtx = !silentOut && !onlyMatching && ctxGiven;
      let count = 0, lastOut = -1, pendingAfter = 0, offset = 0;
      const offsets = byteOff ? [] : null;
      if (byteOff) { for (const l of lines) { offsets.push(offset); offset += OK_BYTES(l) + 1; } }
      const emitLine = (i, sep) => {
        const line = lines[i];
        if (hasEnc(line)) { encErr = true; return; }
        if (useCtx && groupSep != null && printedAny && (lastOut < 0 || i > lastOut + 1)) ctx.out(fmtSep(groupSep) + "\n");
        const matched = color && M.test(line);
        ctx.out(outEnc(prefix(sep, i + 1, byteOff ? offsets[i] : 0, line === "") + (matched ? colorLine(line) : line) + eol));
        lastOut = i;
        printedAny = true;
      };
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const sel = M.test(line) !== invert;
        if (sel && count < maxCount) {
          count++;
          if (quiet) throw STOP;
          if (binary && !countOnly && !list) {
            ctx.err("grep: " + display + ": binary file matches\n");
            return count;
          }
          if (list) break;
          if (!silentOut) {
            if (onlyMatching) {
              if (!invert) {
                let at = 0;
                while (at <= line.length) {
                  const m = M.exec(line, at);
                  if (!m) break;
                  if (m[0] === "") { at = m.index + 1; continue; }
                  at = m.index + m[0].length;
                  if (hasEnc(m[0])) { encErr = true; continue; }
                  const off = byteOff ? offsets[i] + OK_BYTES(line.slice(0, m.index)) : 0;
                  ctx.out(outEnc(prefix(":", i + 1, off) + (color ? SGR("01;31", m[0]) : m[0]) + eol));
                }
              }
            } else {
              if (useCtx) for (let j = Math.max(lastOut + 1, i - before); j < i; j++) emitLine(j, "-");
              emitLine(i, ":");
            }
            pendingAfter = after;
          }
        } else if (useCtx && pendingAfter > 0) {
          emitLine(i, "-");
          pendingAfter--;
        } else if (count >= maxCount) break;
        if (count >= maxCount && pendingAfter === 0) break;
      }
      if (encErr) ctx.err("grep: " + display + ": binary file matches\n");
      if (countOnly) ctx.out((showName ? fmtName(display) + (nulName ? "\0" : fmtSep(":")) : "") + count + "\n");
      if (list === "l" && count) ctx.out(fmtName(display) + (nulName ? "\0" : "\n"));
      if (list === "L" && !count) ctx.out(fmtName(display) + (nulName ? "\0" : "\n"));
      return count;
    };

    const fail = (path, e) => {
      hadError = true;
      if (!silent) err(path + ": " + e.message);
    };
    const searchFile = (path, display, showName, fromRecursion) => {
      let st;
      try { st = deref || !fromRecursion ? ctx.fs.stat(path) : ctx.fs.lstat(path); } catch (e) {
        if (!(e instanceof G.FsError)) throw e;
        if (fromRecursion && e.code === "ENOENT") return;
        return fail(display, e);
      }
      if (st.type === "symlink") return; // -r skips symlinks met while recursing
      if (st.type === "dir") {
        if (dirs === "skip") return;
        if (dirs === "read") { hadError = true; if (!silent) err(display + ": Is a directory"); return; }
        if (excludeDirs.length && (fromRecursion || path !== ".") && nameMatches(excludeDirs, path)) return;
        let names;
        try { names = ctx.fs.readdir(path); } catch (e) { if (!(e instanceof G.FsError)) throw e; return fail(display, e); }
        for (const nm of names) {
          const child = (path === "/" ? "/" : path.replace(/\/+$/, "") + "/") + nm;
          const disp = noOperand && path === "." ? nm : (display === "/" ? "/" : display.replace(/\/+$/, "") + "/") + nm;
          searchFile(child, disp, showName === "dirs" ? true : showName, true);
        }
        return;
      }
      if (fromRecursion && !fileFilter(path)) return;
      if ((st.type === "chr" || st.type === "blk" || st.type === "fifo" || st.type === "sock") && (devSkip || fromRecursion)) return;
      let data;
      try { data = ctx.fs.read(path); } catch (e) { if (!(e instanceof G.FsError)) throw e; return fail(display, e); }
      if (searchGuarded(data, display, showName === true, st.size != null ? st.size : OK_BYTES(data))) status = 0;
    };

    const searchGuarded = (data, display, showName, size) => {
      try { return searchData(data, display, showName, size); }
      catch (e) {
        if (e !== PCRE_LIMIT) throw e;
        err(display + ": exceeded PCRE's backtracking limit");
        hadError = true;
        return false;
      }
    };

    try {
      for (const f of operands) {
        if (f === "-") {
          // standard input can be read once: a second "-" finds it empty
          const data = stdinUsed ? "" : ctx.stdin;
          stdinUsed = true;
          if (searchGuarded(data, labelStdin, withName === true)) status = 0;
          continue;
        }
        if (!fileFilter(f)) {
          let isDir = false;
          try { isDir = ctx.fs.stat(f).type === "dir"; } catch (e) { if (!(e instanceof G.FsError)) throw e; }
          if (!isDir) continue;
        }
        searchFile(f, f, withName, false);
      }
    } catch (e) {
      if (e === STOP) return 0;
      throw e;
    }
    return hadError ? 2 : status;
  }

  const grepDef = (mode) => ({
    pkg: "grep",
    summary: mode === "E" ? "print lines that match extended regular expressions (same as grep -E)"
      : mode === "F" ? "print lines that contain fixed strings (same as grep -F)" : "print lines that match patterns",
    usage: (mode === "E" ? "egrep" : mode === "F" ? "fgrep" : "grep") + " [OPTION]... PATTERNS [FILE]...",
    flags: GREP_FLAGS,
    ownHelp: true,
    versionText: GREP_VERSION,
    description: mode ? [
      "Obsolete name for grep -" + mode + ". GNU grep still ships it as a small script that prints a warning and then runs grep -" + mode + ". Use grep -" + mode + " instead.",
    ] : [
      "grep searches each FILE (or standard input when there is none, or the current directory with -r) for lines that match one of the PATTERNS, and prints those lines.",
      "By default PATTERNS are basic regular expressions (BRE). -E switches to extended regular expressions (ERE), where + ? | ( ) { } are special without a backslash. -F treats the patterns as plain strings.",
      "The exit status is 0 when a line was selected, 1 when none was, and 2 when an error happened (unless -q was given and a line was selected).",
    ],
    examples: mode ? undefined : [
      ["grep -n TODO notes.txt", "show the lines that contain TODO, with their line numbers"],
      ["grep -i error data/app.log", "find error, Error or ERROR"],
      ["grep -c ',Sales$' people.csv", "count the lines that end in ,Sales"],
      ["grep -rl include src", "list the files under src that mention include"],
      ["grep -E '^(GET|POST)' access.log", "an extended regular expression with alternation"],
      ["grep -v '^#' .bashrc", "drop the comment lines"],
    ],
    seeAlso: ["sed", "awk", "find"],
    fn(ctx) {
      if (mode) {
        const nm = mode === "E" ? "egrep" : "fgrep";
        ctx.err(nm + ": warning: " + nm + " is obsolescent; using grep -" + mode + "\n");
      }
      return grepMain(ctx, mode);
    },
  });
  G.register("grep", grepDef(null));
  G.register("egrep", grepDef("E"));
  G.register("fgrep", grepDef("F"));

  /* ---------------------------------------------------------------- */
  /* sed                                                                */
  /* ---------------------------------------------------------------- */
  const SED_USAGE = SED_HELP.replace(/E-mail bug reports to: <bug-sed@gnu\.org>\.\n/, "");
  class SedErr { constructor(msg, status) { this.msg = msg; this.status = status == null ? 1 : status; } }

  const SED_LONG = {
    quiet: "n", silent: "n", debug: "debug", expression: "e", file: "f", "follow-symlinks": "follow-symlinks",
    "in-place": "i::", copy: "c", binary: "b", "line-length": "l", posix: "posix", "regexp-extended": "E",
    separate: "s", sandbox: "sandbox", unbuffered: "u", "null-data": "z", "zero-terminated": "z",
    help: "help", version: "version",
  };
  const SED_FLAGS = {
    "-n": "suppress automatic printing of pattern space", "--quiet": "suppress automatic printing of pattern space",
    "--silent": "suppress automatic printing of pattern space",
    "-e": "add the script to the commands to be executed", "--expression": "add the script to the commands to be executed",
    "-f": "add the contents of script-file to the commands to be executed", "--file": "add the contents of script-file to the commands to be executed",
    "--follow-symlinks": "follow symlinks when processing in place",
    "-i": "edit files in place (makes a backup if SUFFIX is given: -i.bak)", "--in-place": "edit files in place (makes a backup if SUFFIX is given: -i.bak)",
    "-c": "use copy instead of rename when shuffling files in -i mode (no effect here)", "--copy": "use copy instead of rename when shuffling files in -i mode (no effect here)",
    "-b": "does nothing; for compatibility with WIN32/CYGWIN/MSDOS/EMX", "--binary": "does nothing; for compatibility with WIN32/CYGWIN/MSDOS/EMX",
    "-l": "specify the desired line-wrap length for the 'l' command", "--line-length": "specify the desired line-wrap length for the 'l' command",
    "--posix": "disable all GNU extensions (accepted; no effect here)",
    "-E": "use extended regular expressions in the script", "-r": "use extended regular expressions in the script",
    "--regexp-extended": "use extended regular expressions in the script",
    "-s": "consider files as separate rather than as a single continuous long stream", "--separate": "consider files as separate rather than as a single continuous long stream",
    "--sandbox": "operate in sandbox mode (disable e/r/w commands)",
    "-u": "load minimal amounts of data and flush output often (no effect here)", "--unbuffered": "load minimal amounts of data and flush output often (no effect here)",
    "-z": "separate lines by NUL characters", "--null-data": "separate lines by NUL characters",
  };

  // ---- the script parser ----
  function parseSed(text, pieces, opt) {
    let p = 0;
    const n = text.length;
    const locate = (pos) => {
      let k = 0;
      for (let j = 0; j < pieces.length; j++) if (pieces[j].start <= pos) k = j;
      const pc = pieces[k];
      if (pc.file != null) {
        const line = text.slice(pc.start, Math.min(pos, pc.start + pc.len)).split("\n").length;
        return "file " + pc.file + " line " + line + ": ";
      }
      // GNU counts bytes, not characters
      const upto = Math.min(Math.max(pos - pc.start, 0), pc.len);
      return "-e expression #" + pc.num + ", char " + OK_BYTES(text.slice(pc.start, pc.start + upto)) + ": ";
    };
    const fail = (msg, pos) => { throw new SedErr(locate(pos == null ? p : pos) + msg); };
    // unmatched '{': GNU reports where the '{' was (char 0 for an -e expression)
    const failBrace = (pos, msg) => {
      const loc = locate(pos);
      throw new SedErr(/^file /.test(loc) ? loc + msg : loc.replace(/char [0-9]+: $/, "char 0: ") + msg);
    };
    const eof = () => p >= n;
    const peek = () => text[p];
    const skipWs = () => { while (p < n && (text[p] === " " || text[p] === "\t")) p++; };
    const readInt = () => { const s = p; while (p < n && text[p] >= "0" && text[p] <= "9") p++; return s === p ? null : parseInt(text.slice(s, p), 10); };

    // GNU converts \dNNN \oNNN \xHH \cX to characters before compiling, so
    // s/\x2e/X/ is a "." that matches any character.
    const preNorm = (src) => {
      if (src.indexOf("\\") < 0) return src;
      let out = "";
      for (let i = 0; i < src.length; i++) {
        if (src[i] === "\\" && i + 1 < src.length) {
          const e = "doxc".indexOf(src[i + 1]) >= 0 ? sedEscape(src, i + 1) : null;
          if (e && e.num) { out += e.ch === "\\" ? "\\\\" : e.ch; i += e.len; continue; }
          out += src[i] + src[i + 1];
          i++;
          continue;
        }
        out += src[i];
      }
      return mergeBytes(out);
    };
    const compileRe = (src, flags) => {
      if (src === "") return null;
      src = preNorm(src);
      const icase = /[Ii]/.test(flags), multi = /[Mm]/.test(flags);
      let t;
      try { t = translate(src, { ere: opt.ere, sed: true }); } catch (e) {
        if (!(e instanceof RegexError)) throw e;
        if (e.dfa) throw new SedErr(e.message, 4);
        fail(e.message);
      }
      const fl = (icase ? "i" : "") + (multi ? "m" : "");
      let m;
      try { m = matcher(t.source, fl, t.complex, t.backref ? false : t.risky ? "risky" : t.complex); } catch (e) { fail("Invalid regular expression"); }
      m.ngroups = t.ngroups;
      return m;
    };
    // Reads up to an unescaped delimiter. Returns the raw text (escapes kept
    // except an escaped delimiter, which becomes the plain character).
    // In a regex, a bracket expression may hold the delimiter: s/[/]/x/.
    // Returns the index after its "]", or -(index where the scan stopped) - 1.
    const bracketEnd = (j) => {
      j++;
      if (text[j] === "^") j++;
      if (text[j] === "]") j++;
      while (j < n && text[j] !== "\n") {
        if (text[j] === "]") return j + 1;
        if (text[j] === "[" && /[:.=]/.test(text[j + 1] || "")) {
          const k = text.indexOf(text[j + 1] + "]", j + 2);
          if (k < 0 || text.slice(j, k).indexOf("\n") >= 0) {
            const nl = text.indexOf("\n", j);
            return -(nl < 0 ? n : nl) - 1;
          }
          j = k + 2;
          continue;
        }
        j++;
      }
      return -j - 1;
    };
    const readPart = (delim, isRe, unterm) => {
      let s = "";
      for (;;) {
        if (eof()) fail(unterm);
        if (isRe && text[p] === "[") {
          const e = bracketEnd(p);
          if (e < 0) fail(unterm, -e - 1); // GNU: "unterminated 's' command"
          s += text.slice(p, e);
          p = e;
          continue;
        }
        const c = text[p++];
        if (c === "\\") {
          if (eof()) fail(unterm);
          const d = text[p++];
          if (d === delim) s += (isRe && delim === "&") ? "\\&" : delim;
          else if (d === "\n") s += isRe ? "\n" : "\\\n";
          else s += "\\" + d;
        } else if (c === delim) return s;
        else if (c === "\n") fail(unterm);
        else s += c;
      }
    };
    const endCmd = () => {
      skipWs();
      if (eof()) return;
      const c = peek();
      if (c === ";" || c === "\n") { p++; return; }
      if (c === "}" || c === "#") return;
      p++;
      fail("extra characters after command");
    };
    const readLabel = () => {
      skipWs();
      const s = p;
      while (p < n && text[p] !== "\n" && text[p] !== ";") p++;
      const l = text.slice(s, p).replace(/[ \t]+$/, "");
      if (p < n) p++;
      return l;
    };
    const readFilename = () => {
      skipWs();
      const s = p;
      while (p < n && text[p] !== "\n") p++;
      const f = text.slice(s, p);
      if (p < n) p++;
      return f;
    };
    const unescapeText = (s) => {
      let out = "";
      for (let i = 0; i < s.length; i++) {
        if (s[i] === "\\" && i + 1 < s.length) {
          const e = sedEscape(s, i + 1);
          if (e) { out += e.ch; i += e.len; } else { out += s[i + 1]; i++; }
        } else out += s[i];
      }
      return mergeBytes(out);
    };
    const readText = () => {
      skipWs();
      if (eof()) fail("expected \\ after 'a', 'c' or 'i'");
      if (peek() === "\\") {
        p++;
        if (peek() === "\n") p++;
        // "a\" at the very end of the script adds nothing, not even a newline
        if (eof()) return { text: "", empty: true };
      }
      let raw = "";
      while (p < n) {
        const c = text[p++];
        if (c === "\\") { if (p < n) raw += "\\" + text[p++]; continue; }
        if (c === "\n") break;
        raw += c;
      }
      return { text: unescapeText(raw) };
    };
    const parseRepl = (s, ngroups) => {
      const parts = [];
      let lit = "", maxRef = 0;
      const flush = () => { if (lit) { parts.push({ lit: mergeBytes(lit) }); lit = ""; } };
      for (let i = 0; i < s.length; i++) {
        const c = s[i];
        if (c === "\\" && i + 1 < s.length) {
          const d = s[++i];
          if (d >= "0" && d <= "9") { flush(); parts.push({ g: +d }); maxRef = Math.max(maxRef, +d); continue; }
          if ("LUElu".indexOf(d) >= 0) { flush(); parts.push({ cs: d }); continue; }
          if (d === "\n") { lit += "\n"; continue; }
          if (d === "&") { lit += "&"; continue; }
          const e = sedEscape(s, i);
          if (e) { lit += e.ch; i += e.len - 1; continue; }
          lit += d;
          continue;
        }
        if (c === "&") { flush(); parts.push({ g: 0 }); continue; }
        lit += c;
      }
      flush();
      return { parts, maxRef };
    };

    const parseAddr = (second) => {
      const c = peek();
      if (c >= "0" && c <= "9") {
        const v = readInt();
        if (!second && peek() === "~") {
          p++;
          const st = readInt() || 0;
          return { t: "step", first: v, step: st, zero: v === 0 && st === 0 };
        }
        if (!second && v === 0) return { t: "zero" };
        return { t: "line", n: v };
      }
      if (c === "$") { p++; return { t: "last" }; }
      if (second && (c === "+" || c === "~")) { p++; const v = readInt(); return { t: c === "+" ? "plus" : "mult", n: v || 0 }; }
      if (c === "/" || c === "\\") {
        p++;
        let delim = "/";
        if (c === "\\") { if (eof()) fail("unterminated address regex"); delim = text[p++]; }
        const src = readPart(delim, true, "unterminated address regex");
        let flags = "";
        while (!eof() && (peek() === "I" || peek() === "M")) flags += text[p++];
        return { t: "re", re: compileRe(src, flags) };
      }
      return null;
    };

    const prog = [];
    const blocks = [];
    const labels = Object.create(null);
    const wfiles = [];
    for (;;) {
      while (p < n && /[ \t\n;]/.test(text[p])) p++;
      if (eof()) break;
      const cmd = { a1: null, a2: null, neg: false };
      cmd.a1 = parseAddr(false);
      if (cmd.a1) {
        skipWs();
        if (peek() === ",") {
          p++;
          skipWs();
          cmd.a2 = parseAddr(true);
          if (!cmd.a2) { p++; fail("unexpected ','"); }
        }
      }
      skipWs();
      if (peek() === "!") {
        p++;
        cmd.neg = true;
        skipWs();
        if (peek() === "!") { p++; fail("multiple '!'s"); }
      }
      if (eof()) fail("missing command");
      const c = text[p++];
      cmd.c = c;
      if (cmd.a1 && ((cmd.a1.t === "zero" && !(cmd.a2 && cmd.a2.t === "re")) || cmd.a1.zero)) fail("invalid usage of line address 0");
      if (cmd.a1 && cmd.a1.t === "zero") cmd.active = true;
      const oneAddr = () => { if (cmd.a2) fail("command only uses one address"); };
      const noAddr = (msg) => { if (cmd.a1) fail(msg); };
      const sandboxed = () => { if (opt.sandbox) fail("e/r/w commands disabled in sandbox mode"); };
      switch (c) {
        case "#":
          noAddr("comments don't accept any addresses");
          while (p < n && text[p] !== "\n") p++;
          continue;
        case "{":
          cmd.pos = p - 1;
          blocks.push(prog.length);
          prog.push(cmd);
          continue;
        case "}":
          if (!blocks.length) fail("unexpected '}'");
          noAddr("'}' doesn't want any addresses");
          prog[blocks.pop()].end = prog.length;
          prog.push(cmd);
          endCmd();
          continue;
        case ":": {
          noAddr(": doesn't want any addresses");
          const l = readLabel();
          if (!l) fail("\":\" lacks a label");
          labels[l] = prog.length;
          prog.push(cmd);
          continue;
        }
        case "a": case "i": case "c":
          { const t = readText(); cmd.text = t.empty ? "" : t.text + "\n"; }
          prog.push(cmd);
          continue;
        case "b": case "t": case "T":
          cmd.label = readLabel();
          prog.push(cmd);
          continue;
        case "r": case "R": case "w": case "W": {
          sandboxed();
          const f = readFilename();
          if (!f) fail("missing filename in r/R/w/W commands");
          cmd.file = f;
          if (c === "w" || c === "W") wfiles.push(f);
          prog.push(cmd);
          continue;
        }
        case "e":
          sandboxed();
          cmd.arg = readFilename();
          prog.push(cmd);
          continue;
        case "l": case "L": case "q": case "Q":
          if (c === "q" || c === "Q") oneAddr();
          skipWs();
          cmd.num = readInt();
          prog.push(cmd);
          endCmd();
          continue;
        case "=": case "d": case "D": case "g": case "G": case "h": case "H": case "n": case "N":
        case "p": case "P": case "x": case "z": case "F":
          prog.push(cmd);
          endCmd();
          continue;
        case "v":
          readLabel();
          continue;
        case "y": {
          const delim = text[p++];
          if (delim == null || delim === "\n" || delim === "\\") fail("unterminated 'y' command");
          const yEsc = (s) => {
            let out = "";
            for (let i = 0; i < s.length; i++) {
              if (s[i] === "\\" && i + 1 < s.length) {
                const d = s[++i];
                if (d === "\\") out += "\\";
                else { const e = sedEscape(s, i); if (e) { out += e.ch; i += e.len - 1; } else out += "\\" + d; }
              } else out += s[i];
            }
            return Array.from(mergeBytes(out));
          };
          const a = yEsc(readPart(delim, false, "unterminated 'y' command"));
          const b = yEsc(readPart(delim, false, "unterminated 'y' command"));
          if (a.length !== b.length) fail("'y' command strings have different lengths");
          cmd.map = new Map();
          a.forEach((ch, k) => { if (!cmd.map.has(ch)) cmd.map.set(ch, b[k]); });
          prog.push(cmd);
          endCmd();
          continue;
        }
        case "s": {
          const delim = text[p++];
          if (delim == null || delim === "\n" || delim === "\\") fail("unterminated 's' command");
          const reSrc = readPart(delim, true, "unterminated 's' command");
          const replSrc = readPart(delim, false, "unterminated 's' command");
          let g = false, pr = 0, num = null, flags = "";
          let wfile = null;
          for (;;) {
            if (eof()) break;
            const f = peek();
            if (f === "g") { p++; if (g) fail("multiple 'g' options to 's' command"); g = true; continue; }
            if (f === "p") { p++; if (pr) fail("multiple 'p' options to 's' command"); pr = 1; continue; }
            if (f === "i" || f === "I") { p++; flags += "I"; continue; }
            if (f === "m" || f === "M") { p++; flags += "M"; continue; }
            if (f === "e") { p++; sandboxed(); cmd.eval = true; continue; }
            if (f >= "0" && f <= "9") {
              const v = readInt();
              if (num != null) fail("multiple number options to 's' command");
              if (v === 0) fail("number option to 's' command may not be zero");
              num = v;
              continue;
            }
            if (f === "w") {
              p++;
              sandboxed();
              wfile = readFilename();
              if (!wfile) fail("missing filename in r/R/w/W commands");
              wfiles.push(wfile);
              break;
            }
            if (f === " " || f === "\t") { p++; continue; }
            if (/[;\n}#]/.test(f)) break;
            p++;
            fail("unknown option to 's'");
          }
          cmd.re = compileRe(reSrc, flags);
          cmd.g = g; cmd.p = pr; cmd.num = num || 1; cmd.wfile = wfile;
          const rp = parseRepl(replSrc);
          if (cmd.re && rp.maxRef > cmd.re.ngroups) fail("invalid reference \\" + rp.maxRef + " on 's' command's RHS");
          cmd.repl = rp.parts;
          prog.push(cmd);
          if (!wfile) endCmd();
          continue;
        }
        default:
          fail("unknown command: '" + c + "'");
      }
    }
    if (blocks.length) failBrace(prog[blocks[blocks.length - 1]].pos, "unmatched '{'");
    for (const cmd of prog) {
      if ((cmd.c === "b" || cmd.c === "t" || cmd.c === "T") && cmd.label) {
        if (labels[cmd.label] == null) throw new SedErr("can't find label for jump to '" + cmd.label + "'", 4);
        cmd.target = labels[cmd.label];
      }
    }
    return { prog, wfiles };
  }

  // 'l' output: C escapes, octal for other bytes, lines wrapped at width-1.
  function sedListLine(s, width) {
    const bytes = encodeOutput(s, true); // escaped input bytes come out as themselves
    const ESC = { 7: "\\a", 8: "\\b", 12: "\\f", 10: "\\n", 13: "\\r", 9: "\\t", 11: "\\v", 92: "\\\\" };
    let out = "", cur = "";
    for (let i = 0; i < bytes.length; i++) {
      const b = bytes.charCodeAt(i);
      const piece = ESC[b] || (b >= 32 && b < 127 ? bytes[i] : "\\" + ("00" + b.toString(8)).slice(-3));
      // GNU: "l 1" wraps before every character; "l 0" never wraps
      if (width > 0 && cur.length + piece.length > width - 1) { out += cur + "\\\n"; cur = ""; }
      cur += piece;
    }
    return out + cur + "$\n";
  }

  function sedMain(ctx) {
    const fs = ctx.fs;
    const r = G.getopt(ctx.args, { short: "nrsuEe:f:l:i::zbc", long: SED_LONG });
    if (r.error) { ctx.err("sed: " + r.error + "\n" + SED_USAGE); return 1; }
    const o = r.opts;
    if (o.help) { ctx.out(SED_HELP); return 0; }
    if (o.version) { ctx.out(SED_VERSION); return 0; }
    if (o.debug) { ctx.err("sed: --debug is not available in this sandbox\n"); return 1; }
    const ere = !!(o.E || o.r);
    const inPlace = o.i != null;
    const suffix = inPlace ? o.i : "";
    const separate = inPlace || !!o.s;
    const nul = !!o.z;
    const delim = nul ? "\0" : "\n";
    let lineLen = 70;
    if (o.l != null) lineLen = parseInt(o.l, 10) || 0;

    // assemble the script
    const operands = r.rest.slice();
    const pieces = [];
    let text = "", exprNum = 0;
    const addPiece = (s, file) => {
      if (pieces.length) text += "\n";
      const pc = { start: text.length, len: s.length };
      if (file != null) pc.file = file; else pc.num = ++exprNum;
      pieces.push(pc);
      text += s;
    };
    for (const [k, v] of r.order) {
      if (k === "e") addPiece(v);
      else if (k === "f") {
        let s;
        try { s = v === "-" ? ctx.stdin : fs.read(v); } catch (e) {
          if (!(e instanceof G.FsError)) throw e;
          ctx.err("sed: couldn't open file " + v + ": " + e.message + "\n");
          return 4;
        }
        if (s.endsWith("\n")) s = s.slice(0, -1);
        addPiece(s, v);
      }
    }
    if (!pieces.length) {
      if (!operands.length) { ctx.err(SED_USAGE); return 1; }
      addPiece(operands.shift());
    }
    let quietMode = !!o.n;
    if (/^#n/.test(text)) quietMode = true; // GNU: any script that starts with "#n"

    let parsed;
    try { parsed = parseSed(text, pieces, { ere, sandbox: !!o.sandbox }); } catch (e) {
      if (e instanceof SedErr) { ctx.err("sed: " + e.msg + "\n"); return e.status; }
      throw e;
    }
    const prog = parsed.prog;

    if (inPlace && !operands.length) { ctx.err("sed: no input files\n"); return 4; }
    const files = operands.length ? operands : ["-"];

    // Input that held bytes which are not valid UTF-8 switches the output to
    // byte strings, so those bytes come out unchanged.
    let rawMode = false;
    const enc = (s) => {
      if (!rawMode && BYTE_ESC.test(s)) rawMode = true;
      return rawMode ? encodeOutput(s, true) : s;
    };
    // The sandbox must stay responsive: ":a;ba" or "G;D" loop forever in real sed.
    const t0 = Date.now();
    let steps = 0;
    const MAX_SPACE = 8 << 20;
    const tick = () => {
      if ((++steps & 1023) === 0 && Date.now() - t0 > (G.MAX_MS || 4000))
        throw new SedErr("sandbox: script stopped after " + (G.MAX_MS || 4000) / 1000 + " seconds (is a loop endless?)", 1);
    };
    const tooBig = () => {
      if (PS.length > MAX_SPACE || HS.length > MAX_SPACE)
        throw new SedErr("sandbox: pattern or hold space grew past " + (MAX_SPACE >> 20) + " MiB (is a loop endless?)", 1);
    };

    // outputs
    const makeOut = (write) => ({ write, missing: false });
    const realOut = makeOut((s) => ctx.out(enc(s)));
    const errOut = makeOut((s) => ctx.err(enc(s)));
    let mainOut = realOut;
    const wouts = new Map();
    for (const f of parsed.wfiles) {
      if (wouts.has(f)) continue;
      if (f === "/dev/stdout") { wouts.set(f, realOut); continue; }
      if (f === "/dev/stderr") { wouts.set(f, errOut); continue; }
      const w = makeOut(null);
      w.buf = "";
      w.write = (s) => { w.buf += s; };
      try { fs.write(f, ""); } catch (e) {
        if (!(e instanceof G.FsError)) throw e;
        ctx.err("sed: couldn't open file " + f + ": " + e.message + "\n");
        return 4;
      }
      wouts.set(f, w);
    }
    const flushW = () => {
      for (const [f, w] of wouts) {
        if (w.buf == null || w.buf === "") continue;
        try { fs.write(f, encodeOutput(w.buf, rawMode), { append: true }); } catch (e) { if (!(e instanceof G.FsError)) throw e; }
        w.buf = "";
      }
    };

    // state
    // GNU keeps a "chomped" flag (did the line end in a newline?) with each
    // buffer: h/H/g/G copy it and x swaps it, so "printf a | sed G" prints "a\n\n".
    let PS = "", HS = "", lineNo = 0, chomped = true, HSch = true, tflag = false;
    let lastRe = null;
    let exitStatus = 0;
    let appendQ = [];
    const rfiles = new Map();

    // input
    const recs = [];
    let stdinUsed = false;
    const load = (k) => {
      if (recs[k] !== undefined) return recs[k];
      const f = files[k];
      let data = null;
      if (f === "-") { data = stdinUsed ? "" : ctx.stdin; stdinUsed = true; } // read once
      else {
        let st = null;
        try { st = fs.stat(f); } catch (e) { if (!(e instanceof G.FsError)) throw e; }
        if (inPlace && st && st.type !== "file") {
          ctx.err("sed: couldn't edit " + f + ": not a regular file\n");
          exitStatus = 4;
          return (recs[k] = null);
        }
        if (st && st.type === "dir") throw new SedErr("read error on " + f + ": Is a directory", 4);
        try { data = fs.read(f); } catch (e) {
          if (!(e instanceof G.FsError)) throw e;
          ctx.err("sed: can't read " + f + ": " + e.message + "\n");
          exitStatus = 2;
          return (recs[k] = null);
        }
      }
      data = decodeInput(data);
      const raw = BYTE_ESC.test(data);
      if (raw) rawMode = true;
      const lines = data === "" ? [] : data.split(delim);
      let endsNL = true;
      if (lines.length) {
        if (lines[lines.length - 1] === "") lines.pop();
        else endsNL = false;
      }
      return (recs[k] = { name: f, lines, endsNL, out: "", raw });
    };
    let fi = -1, cur = null, li = 0;
    const finishFile = () => {
      if (inPlace && cur && cur.name !== "-" && !cur.finished) {
        cur.finished = true;
        const f = cur.name;
        if (suffix) {
          // GNU: a '*' in the suffix stands for the file name as given
          const bak = suffix.indexOf("*") >= 0 ? suffix.split("*").join(f) : f + suffix;
          try { fs.write(bak, fs.read(f)); } catch (e) {
            if (!(e instanceof G.FsError)) throw e;
            throw new SedErr("cannot rename " + f + " to " + bak + ": " + e.message, 4);
          }
        }
        // GNU writes a temporary file in the same directory and renames it over
        // the original: that needs a writable directory, not a writable file,
        // and the new file keeps the old one's permissions.
        const slash = f.lastIndexOf("/");
        const dir = slash < 0 ? "." : slash === 0 ? "/" : f.slice(0, slash);
        if (!fs.access(dir, "w")) {
          let h = 0;
          for (const ch of f) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
          const tmp = "sed" + h.toString(36).padStart(6, "x").slice(-6);
          throw new SedErr("couldn't open temporary file " + (dir === "/" ? "/" : dir + "/") + tmp + ": Permission denied", 4);
        }
        try {
          let mode = null;
          try { mode = fs.stat(f).mode; } catch (e) { if (!(e instanceof G.FsError)) throw e; }
          try { fs.write(f, encodeOutput(cur.out, cur.raw)); } catch (e) {
            if (!(e instanceof G.FsError) || e.code !== "EACCES") throw e;
            fs.unlink(f);
            fs.write(f, encodeOutput(cur.out, cur.raw));
          }
          if (mode != null) fs.chmod(f, mode & 0o7777);
        } catch (e) {
          if (!(e instanceof G.FsError)) throw e;
          ctx.err("sed: couldn't open file " + f + ": " + e.message + "\n");
          exitStatus = 4;
        }
        cur.out = "";
      }
    };
    const advance = () => {
      finishFile();
      for (;;) {
        fi++;
        if (fi >= files.length) { cur = null; return false; }
        const rec = load(fi);
        if (!rec) continue;
        cur = rec;
        li = 0;
        if (separate) lineNo = 0;
        if (inPlace) {
          const out = makeOut(null);
          out.write = (s) => { rec.out += s; };
          mainOut = out;
        }
        return true;
      }
    };
    const readLine = () => {
      for (;;) {
        if (cur && li < cur.lines.length) {
          const t = cur.lines[li];
          const ch = li < cur.lines.length - 1 || cur.endsNL;
          li++;
          return { text: t, chomped: ch };
        }
        if (!advance()) return null;
      }
    };
    const hasMore = () => {
      if (cur && li < cur.lines.length) return true;
      for (let k = fi + 1; k < files.length; k++) {
        const rec = load(k);
        if (rec && rec.lines.length) return true;
      }
      return false;
    };
    const isLast = () => {
      if (cur && li < cur.lines.length) return false;
      if (separate) return true;
      return !hasMore();
    };

    const emitPS = (out, s, ch) => {
      if (out.missing) { out.write(delim); out.missing = false; }
      out.write(s);
      if (ch === undefined ? chomped : ch) out.write(delim); else out.missing = true;
    };
    const emitText = (out, s) => {
      if (out.missing) { out.write(delim); out.missing = false; }
      out.write(s);
    };
    const flushAppend = () => {
      for (const a of appendQ) {
        if (a.text != null) emitText(mainOut, a.text);
        else {
          let d = null;
          try { d = decodeInput(a.file === "/dev/stdin" ? ctx.stdin : fs.read(a.file)); } catch (e) { if (!(e instanceof G.FsError)) throw e; }
          if (d) { if (mainOut.missing) { mainOut.write(delim); mainOut.missing = false; } mainOut.write(d); }
        }
      }
      appendQ = [];
    };
    const useRe = (re) => {
      if (re == null) {
        if (!lastRe) throw new SedErr("-e expression #1, char 0: no previous regular expression");
        return lastRe;
      }
      lastRe = re;
      return re;
    };
    const reTest = (re) => { const m = useRe(re); return m.exec(PS, 0) != null; };

    const matchAddr = (a) => {
      switch (a.t) {
        case "line": return lineNo === a.n;
        case "step": return a.step <= 0 ? lineNo === a.first : lineNo >= a.first && (lineNo - a.first) % a.step === 0;
        case "last": return isLast();
        case "re": return reTest(a.re);
        default: return false;
      }
    };
    const matches = (cmd) => {
      let res;
      if (!cmd.a1) res = true;
      else if (!cmd.a2) res = matchAddr(cmd.a1);
      else if (cmd.active) {
        const a2 = cmd.a2;
        let end = false;
        switch (a2.t) {
          case "line": end = lineNo >= a2.n; break;
          case "plus": end = lineNo >= cmd.endLine; break;
          case "mult": end = lineNo >= cmd.endLine; break;
          case "last": end = isLast(); break;
          case "re": end = reTest(a2.re); break;
        }
        if (end) cmd.active = false;
        res = true;
      } else if (matchAddr(cmd.a1)) {
        const a2 = cmd.a2;
        switch (a2.t) {
          case "line": cmd.active = a2.n > lineNo; break;
          case "plus": cmd.active = a2.n > 0; cmd.endLine = lineNo + a2.n; break;
          // GNU: the range ends at the next multiple of N after the first line
          case "mult": cmd.active = a2.n > 0; cmd.endLine = (Math.floor(lineNo / (a2.n || 1)) + 1) * a2.n; break;
          case "last": cmd.active = !isLast(); break;
          case "re": cmd.active = true; break;
        }
        res = true;
      } else res = false;
      return cmd.neg ? !res : res;
    };

    // Like towupper/towlower: one character in, one out ("ß" stays "ß").
    const caseCh = (ch, up) => {
      if (!up && ch === "\u0130") return "i";
      const m = up ? ch.toUpperCase() : ch.toLowerCase();
      return m.length === ch.length || Array.from(m).length === 1 ? m : ch;
    };
    const caseStr = (s, up) => (NONASCII.test(s) ? Array.from(s).map((ch) => caseCh(ch, up)).join("") : up ? s.toUpperCase() : s.toLowerCase());
    const caseApply = (s, st) => {
      if (!s) return s;
      if (st.mode === "U") s = caseStr(s, true); else if (st.mode === "L") s = caseStr(s, false);
      if (st.one) {
        const first = String.fromCodePoint(s.codePointAt(0));
        s = caseCh(first, st.one === "u") + s.slice(first.length);
        st.one = null;
      }
      return s;
    };
    const expand = (parts, m) => {
      const st = { mode: null, one: null };
      let res = "";
      for (const pt of parts) {
        if (pt.lit != null) res += caseApply(pt.lit, st);
        else if (pt.g != null) res += caseApply(m[pt.g] == null ? "" : m[pt.g], st);
        else if (pt.cs === "U" || pt.cs === "L") { st.mode = pt.cs; st.one = null; }
        else if (pt.cs === "E") { st.mode = null; st.one = null; }
        else st.one = pt.cs;
      }
      return res;
    };
    const runShell = (line) => {
      const res = ctx.sh.run(line);
      if (res.stderr) ctx.err(res.stderr);
      return decodeInput(res.stdout || "");
    };
    const substitute = (cmd) => {
      const M = useRe(cmd.re);
      let pos = 0, out = "", count = 0, did = false, prevEnd = -1;
      const len = PS.length;
      while (pos <= len) {
        const m = M.exec(PS, pos);
        if (!m) break;
        const s = m.index, e = s + m[0].length;
        if (s === e && s === prevEnd) {
          if (s >= len) break;
          out += PS.slice(pos, s + 1);
          pos = s + 1;
          continue;
        }
        count++;
        out += PS.slice(pos, s);
        if (count >= cmd.num) { out += expand(cmd.repl, m); did = true; } else out += m[0];
        prevEnd = e;
        if (s === e) { if (s < len) out += PS[s]; pos = s + 1; } else pos = e;
        if (!cmd.g && count >= cmd.num) break;
      }
      if (!did) return false;
      if (pos <= len) out += PS.slice(pos);
      PS = out;
      return true;
    };

    // one cycle: returns { autoprint, quit, restart }
    const execute = () => {
      let pc = 0;
      while (pc < prog.length) {
        tick();
        const cmd = prog[pc];
        if (cmd.c === "}" || cmd.c === ":") { pc++; continue; }
        if (!matches(cmd)) { pc = cmd.c === "{" ? cmd.end + 1 : pc + 1; continue; }
        switch (cmd.c) {
          case "{": break;
          case "=": emitText(mainOut, lineNo + "\n"); break;
          case "a": appendQ.push({ text: cmd.text }); break;
          case "i": emitText(mainOut, cmd.text); break;
          case "c":
            if (!cmd.a2 || cmd.neg || !cmd.active) emitText(mainOut, cmd.text);
            return { autoprint: false };
          case "d": return { autoprint: false };
          case "D": {
            const k = PS.indexOf(delim);
            if (k < 0) return { autoprint: false };
            return { autoprint: false, restart: PS.slice(k + 1) };
          }
          case "e":
            if (cmd.arg) emitText(mainOut, runShell(cmd.arg));
            else PS = runShell(PS).replace(/\n$/, "");
            break;
          case "F": emitText(mainOut, (cur ? cur.name : "-") + "\n"); break;
          case "g": PS = HS; chomped = HSch; break;
          case "G": PS += delim + HS; chomped = HSch; tooBig(); break;
          case "h": HS = PS; HSch = chomped; break;
          case "H": HS += delim + PS; HSch = chomped; tooBig(); break;
          case "x": { const t = PS; PS = HS; HS = t; const c2 = chomped; chomped = HSch; HSch = c2; break; }
          case "z": PS = ""; break;
          case "l": emitText(mainOut, sedListLine(PS, cmd.num != null ? cmd.num : lineLen)); break;
          case "n":
            if (!hasMore()) return { autoprint: true, quit: -1 };
            if (!quietMode) emitPS(mainOut, PS);
            flushAppend();
            { const l = readLine(); PS = l.text; chomped = l.chomped; lineNo++; }
            break;
          case "N":
            if (!hasMore()) return { autoprint: true, quit: -1 };
            flushAppend();
            { const l = readLine(); PS += delim + l.text; chomped = l.chomped; lineNo++; tooBig(); }
            break;
          case "p": emitPS(mainOut, PS); break;
          case "P": {
            const k = PS.indexOf(delim);
            if (k < 0) emitPS(mainOut, PS); else emitText(mainOut, PS.slice(0, k + 1));
            break;
          }
          case "q": return { autoprint: true, quit: cmd.num || 0 };
          case "Q": return { autoprint: false, quit: cmd.num || 0, noAppend: true };
          case "r": appendQ.push({ file: cmd.file }); break;
          case "R": {
            let rd = rfiles.get(cmd.file);
            if (!rd) {
              let d = "";
              try { d = decodeInput(fs.read(cmd.file)); } catch (e) { if (!(e instanceof G.FsError)) throw e; }
              const ls = d.split("\n");
              if (ls[ls.length - 1] === "") ls.pop();
              rd = { lines: ls, i: 0 };
              rfiles.set(cmd.file, rd);
            }
            if (rd.i < rd.lines.length) appendQ.push({ text: rd.lines[rd.i++] + "\n" });
            break;
          }
          case "w": emitPS(wouts.get(cmd.file), PS); break;
          case "W": {
            const k = PS.indexOf(delim);
            emitText(wouts.get(cmd.file), (k < 0 ? PS : PS.slice(0, k)) + delim);
            break;
          }
          case "y": PS = Array.from(PS).map((ch) => (cmd.map.has(ch) ? cmd.map.get(ch) : ch)).join(""); break;
          case "s":
            if (substitute(cmd)) {
              tooBig();
              tflag = true;
              if (cmd.eval) PS = runShell(PS).replace(/\n$/, "");
              if (cmd.p) emitPS(mainOut, PS);
              if (cmd.wfile) emitPS(wouts.get(cmd.wfile), PS);
            }
            break;
          case "b":
            if (cmd.target == null) return { autoprint: true };
            pc = cmd.target;
            continue;
          case "t":
            if (tflag) {
              tflag = false;
              if (cmd.target == null) return { autoprint: true };
              pc = cmd.target;
              continue;
            }
            break;
          case "T":
            if (!tflag) {
              if (cmd.target == null) return { autoprint: true };
              pc = cmd.target;
              continue;
            }
            tflag = false;
            break;
        }
        pc++;
      }
      return { autoprint: true };
    };

    try {
      let restart = null;
      for (;;) {
        tick();
        if (restart == null) {
          const l = readLine();
          if (!l) break;
          PS = l.text;
          chomped = l.chomped;
          lineNo++;
          tflag = false;
        } else { PS = restart; restart = null; }
        const res = execute();
        if (res.autoprint && !quietMode) emitPS(mainOut, PS);
        if (!res.noAppend) flushAppend();
        if (res.quit != null) {
          if (res.quit >= 0) exitStatus = res.quit;
          break;
        }
        if (res.restart != null) restart = res.restart;
      }
      finishFile();
    } catch (e) {
      if (e instanceof SedErr) {
        try { finishFile(); } catch (x) { if (!(x instanceof SedErr)) throw x; }
        flushW();
        ctx.err("sed: " + e.msg + "\n");
        return e.status;
      }
      throw e;
    }
    flushW();
    return exitStatus;
  }

  G.register("sed", {
    pkg: "sed",
    summary: "stream editor for filtering and transforming text",
    usage: "sed [OPTION]... {script-only-if-no-other-script} [input-file]...",
    flags: SED_FLAGS,
    ownHelp: true,
    versionText: SED_VERSION,
    description: [
      "sed reads its input (the files given, or standard input) one line at a time into the pattern space, runs the script on it, and prints the result, unless -n is given.",
      "A script is a list of commands, each optionally preceded by an address (a line number, $ for the last line, /regex/ or a range like 3,7 or /start/,/end/). Common commands: s/regex/replacement/flags substitutes, p prints, d deletes, a, i and c add or change lines, q quits, and y/abc/xyz/ transliterates characters. h, H, g, G and x use a second buffer, the hold space; b, t and T branch to :labels.",
      "Regular expressions are basic (BRE) by default; -E switches to extended ones (ERE). With -i the files are edited in place instead of printed.",
    ],
    examples: [
      ["sed 's/apple/APPLE/' fruit.txt", "replace the first apple on each line"],
      ["sed -n '2,4p' poem.txt", "print only lines 2 to 4"],
      ["sed '/^$/d' poem.txt", "delete empty lines"],
      ["sed -E 's/([0-9]+)/[\\1]/g' numbers.txt", "put brackets around every number"],
      ["sed -i.bak 's/TODO/DONE/' notes.txt", "edit a file in place, keeping notes.txt.bak"],
      ["sed -n '$=' access.log", "count the lines (print the last line number)"],
    ],
    seeAlso: ["grep", "awk", "tr"],
    fn: sedMain,
  });
})();
