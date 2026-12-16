/* =====================================================================
   Carino Learn — GNU terminal: text and checksum commands, part A
   (js/gnu/cmd-text-a.js). Registers into window.GNUSH (js/gnu/sh.js):

     cat tac nl od base32 base64 basenc fmt pr fold head tail split csplit
     wc sum cksum md5sum b2sum sha1sum sha224sum sha256sum sha384sum
     sha512sum echo (/usr/bin/echo) yes

   Behaviour follows GNU coreutils 9.x in the C.UTF-8 locale. Hashes and
   checksums are real and byte-exact: MD5, SHA-1, SHA-2 (224/256/384/512),
   SHA-3, BLAKE2b, SM3, the POSIX cksum CRC, CRC-32 (crc32b), BSD and
   System V sums. Checked against the real tools with tests/gnu/difftest.sh
   and tests/gnu/cases/text-a.txt (edge cases: text-a-adv.txt); unit tests
   in tests/gnu/text-a.test.js and tests/gnu/text-a-adv.test.js.

   Text and bytes: the engine keeps text as Unicode JS strings and binary
   data as latin1 "byte strings". toBytes() turns either into a byte string
   (UTF-8 encoding Unicode text), fromBytes() turns a byte string back into
   text when it is valid UTF-8, so `echo é | base64 | base64 -d` shows é.

   Helpers this file adds for itself (not in sh.js): a POSIX BRE to JS
   RegExp converter (nl -bp, csplit, tac -r), GNU size-suffix parsing,
   locale quoting ‘like this’ as GNU prints it in a UTF-8 locale.
   ===================================================================== */
(() => {
  "use strict";
  const G = window.GNUSH;
  if (!G || !G.register) return;
  const FsError = G.FsError;

  /* ---------------------------------------------------------------- */
  /* Small helpers                                                      */
  /* ---------------------------------------------------------------- */
  // GNU quote() in a UTF-8 locale: ‘x’.  quotef: shell-style, only when needed.
  const lq = (s) => "‘" + String(s).replace(/\\/g, "\\\\") + "’";
  const qf = (s) => G.quotef(s);
  // quoteaf (always quoted, shell style): 'nope'
  const qa = (s) => {
    s = String(s);
    if (/^[A-Za-z0-9_@%+=:,./-]*$/.test(s)) return "'" + s + "'";
    return G.quotef(s);
  };

  const NONASCII = /[^\x00-\x7f]/;
  const WIDE = /[^\x00-\xff]/;
  const UTF8_RE = /^(?:[\x00-\x7f]|[\xc2-\xdf][\x80-\xbf]|\xe0[\xa0-\xbf][\x80-\xbf]|[\xe1-\xec\xee\xef][\x80-\xbf]{2}|\xed[\x80-\x9f][\x80-\xbf]|\xf0[\x90-\xbf][\x80-\xbf]{2}|[\xf1-\xf3][\x80-\xbf]{3}|\xf4[\x80-\x8f][\x80-\xbf]{2})*$/;
  function validUtf8(b) { return UTF8_RE.test(b); }
  // Is s (all chars <= 0xff, some >= 0x80) a byte string rather than Unicode text?
  // (control characters other than \t \n \v \f \r and ESC never appear in typed text)
  // UTF-8 cut at either end (head -c 4 on Chinese text) is bytes too, when what
  // is left holds a multibyte character: "caf\xe9" stays the text "café".
  const UTF8_CUT = /^[\x80-\xbf]{0,3}([\s\S]*?)(?:[\xc2-\xdf]|[\xe0-\xef][\x80-\xbf]?|[\xf0-\xf4][\x80-\xbf]{0,2})?$/;
  function looksBytes(s) {
    if (/[\x00-\x08\x0e-\x1a\x1c-\x1f\x7f-\x9f]/.test(s) || validUtf8(s)) return true;
    const m = UTF8_CUT.exec(s);
    return !!m && /[\xc2-\xf4][\x80-\xbf]/.test(m[1]) && validUtf8(m[1]);
  }
  function toBytes(s) {
    s = String(s);
    if (!NONASCII.test(s)) return s;
    if (WIDE.test(s)) return G.utf8ToBytes(s);
    return looksBytes(s) ? s : G.utf8ToBytes(s);
  }
  function fromBytes(b) {
    if (!NONASCII.test(b) || WIDE.test(b)) return b;
    return validUtf8(b) ? G.bytesToUtf8(b) : b;
  }
  // Unicode text view of data (byte strings that are valid UTF-8 get decoded)
  function toText(s) {
    if (!NONASCII.test(s) || WIDE.test(s)) return s;
    return validUtf8(s) ? G.bytesToUtf8(s) : s;
  }
  function u8(s) {
    const b = toBytes(s);
    const a = new Uint8Array(b.length);
    for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i);
    return a;
  }
  function bstr(a) {
    let s = "";
    for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode.apply(null, a.subarray(i, i + 8192));
    return s;
  }
  const hex = (a) => { let s = ""; for (let i = 0; i < a.length; i++) s += (a[i] < 16 ? "0" : "") + a[i].toString(16); return s; };
  // display width of one character (C.UTF-8 wcwidth, simplified)
  function wcw(cp) {
    if (cp < 32 || (cp >= 0x7f && cp < 0xa0) || cp === 0xfeff) return 0;
    if ((cp >= 0x300 && cp <= 0x36f) || (cp >= 0x200b && cp <= 0x200f) || (cp >= 0xfe00 && cp <= 0xfe0f)) return 0;
    if ((cp >= 0x1100 && cp <= 0x115f) || (cp >= 0x2e80 && cp <= 0xa4cf && cp !== 0x303f) || (cp >= 0xac00 && cp <= 0xd7a3) ||
      (cp >= 0xf900 && cp <= 0xfaff) || (cp >= 0xfe30 && cp <= 0xfe4f) || (cp >= 0xff00 && cp <= 0xff60) ||
      (cp >= 0xffe0 && cp <= 0xffe6) || (cp >= 0x1f300 && cp <= 0x1f64f) || (cp >= 0x1f900 && cp <= 0x1f9ff) ||
      (cp >= 0x20000 && cp <= 0x3fffd)) return 2;
    return 1;
  }

  // A reader for FILE operands: "-" is standard input, read once.
  function opener(ctx) {
    let used = false;
    return (name) => {
      if (name === "-") { const d = used ? "" : ctx.stdin; used = true; return d; }
      return ctx.fs.read(name);
    };
  }
  const isFsErr = (e) => e instanceof FsError;
  function errMsg(e) { return e.message || G.strerror(e.code); }

  // GNU size suffixes (xstrtoumax with "bkKmMGTPEZYRQ0" style suffixes).
  const POW = { k: 1, K: 1, M: 2, m: 2, G: 3, g: 3, T: 4, t: 4, P: 5, p: 5, E: 6, e: 6, Z: 7, z: 7, Y: 8, y: 8, R: 9, r: 9, Q: 10, q: 10 };
  function parseSize(s, allowed) {
    s = String(s);
    const m = /^\s*(\d+)([A-Za-z]*)$/.exec(s);
    if (!m) return null;
    let n = Number(m[1]);
    const suf = m[2];
    if (!suf) return n;
    const ok = allowed || "bkKMGTPEZYRQ";
    if (suf === "b" && ok.indexOf("b") >= 0) return n * 512;
    const k = /^([kKMGTPEZYRQ])(B|iB)?$/.exec(suf);
    if (!k || ok.indexOf(k[1]) < 0) return null;
    const base = k[2] === "B" ? 1000 : 1024;
    if (k[1] === "k" && k[2] === "iB") return null;
    n = n * Math.pow(base, POW[k[1]]);
    return n;
  }

  // POSIX BRE (or emacs-style for tac) -> JS RegExp source.
  const CLASSES = {
    alpha: "A-Za-z", digit: "0-9", alnum: "0-9A-Za-z", upper: "A-Z", lower: "a-z", space: " \\t\\n\\r\\f\\v",
    blank: " \\t", punct: "!-\\/:-@\\[-`{-~", print: " -~", graph: "!-~", cntrl: "\\x00-\\x1f\\x7f", xdigit: "0-9A-Fa-f",
  };
  function bracket(src, i) {
    let j = i + 1, out = "[";
    if (src[j] === "^") { out += "^"; j++; }
    let first = true;
    for (; j < src.length; j++) {
      const c = src[j];
      if (c === "]" && !first) return { src: out + "]", end: j + 1 };
      first = false;
      if (c === "[" && (src[j + 1] === ":" || src[j + 1] === "=" || src[j + 1] === ".")) {
        const t = src[j + 1];
        const k = src.indexOf(t + "]", j + 2);
        if (k < 0) return null;
        const name = src.slice(j + 2, k);
        if (t === ":") { if (!CLASSES[name]) return null; out += CLASSES[name]; } else out += name.replace(/[\\\]\[^-]/g, "\\$&");
        j = k + 1;
        continue;
      }
      // a reversed range such as b-a matches nothing in GNU (JS would throw)
      if (src[j + 1] === "-" && j + 2 < src.length && src[j + 2] !== "]" && src[j + 2] !== "[" &&
        src.codePointAt(j + 2) < c.codePointAt(0)) { j += 2; continue; }
      if (c === "\\" || c === "[" || c === "]") out += "\\" + c;
      else out += c;
    }
    return null;
  }
  function reSource(src, kind) {
    let out = "", start = true;
    const n = src.length;
    for (let i = 0; i < n;) {
      const c = src[i];
      if (c === "\\" && i + 1 < n) {
        const d = src[i + 1];
        i += 2;
        if (d === "(") { out += "("; start = true; continue; }
        if (d === ")") { out += ")"; start = false; continue; }
        if (d === "|") { out += "|"; start = true; continue; }
        if (d === "{" && kind !== "emacs") {
          const m = /^(\d*)(,?)(\d*)\\\}/.exec(src.slice(i));
          if (m && !start) { out += "{" + (m[1] || "0") + m[2] + m[3] + "}"; i += m[0].length; continue; }
          out += "\\{"; start = false; continue;
        }
        if ((d === "+" || d === "?") && kind !== "emacs") { out += start ? "\\" + d : d; continue; }
        if (/[1-9]/.test(d)) { out += "\\" + d; start = false; continue; }
        if (d === "<" || d === ">") { out += "\\b"; continue; }
        if (d === "`") { out += "^"; continue; }
        if (d === "'") { out += "$"; continue; }
        if ("wWsSbB".indexOf(d) >= 0) { out += "\\" + d; start = false; continue; }
        out += G.escapeRegExp(d); start = false; continue;
      }
      if (c === "[") {
        const b = bracket(src, i);
        if (b) { out += b.src; i = b.end; start = false; continue; }
        out += "\\["; i++; start = false; continue;
      }
      if (c === "*") { out += start ? "\\*" : "*"; i++; start = false; continue; }
      if (c === "^") { if (start) out += "^"; else out += "\\^"; i++; continue; }
      if (c === "$") {
        const rest = src.slice(i + 1);
        out += rest === "" || rest.startsWith("\\)") || rest.startsWith("\\|") ? "$" : "\\$";
        i++; start = false; continue;
      }
      if (kind === "emacs" && (c === "+" || c === "?")) { out += start ? "\\" + c : c; i++; start = false; continue; }
      if (c === ".") { out += kind === "emacs" ? "[^\\n]" : "[\\s\\S]"; i++; start = false; continue; }
      out += G.escapeRegExp(c); i++; start = false;
    }
    return out;
  }
  // The regcomp error GNU reports for a pattern our converter would accept
  // or mangle (null when the pattern is valid). kind "emacs" is tac -r.
  function reError(src, kind) {
    const n = src.length;
    let open = 0, closed = 0, start = true;
    for (let i = 0; i < n;) {
      const c = src[i];
      if (c === "\\") {
        if (i + 1 >= n) return "Trailing backslash";
        const d = src[i + 1];
        i += 2;
        if (d === "(") { open++; start = true; continue; }
        if (d === ")") { if (!open) return "Unmatched ) or \\)"; open--; closed++; start = false; continue; }
        if (d === "|") { start = true; continue; }
        if (/[1-9]/.test(d)) { if (Number(d) > closed) return "Invalid back reference"; start = false; continue; }
        if (d === "{" && kind !== "emacs" && !start) {
          const m = /^(\d*)(,?)(\d*)\\\}/.exec(src.slice(i));
          if (!m) return src.indexOf("\\}", i) >= 0 ? "Invalid content of \\{\\}" : "Unmatched \\{";
          if (m[1] === "" && !m[2]) return "Invalid content of \\{\\}";
          if (m[3] !== "" && Number(m[1] || 0) > Number(m[3])) return "Invalid content of \\{\\}";
          if (Number(m[1] || 0) > 32767 || Number(m[3] || 0) > 32767) return "Regular expression too big";
          i += m[0].length; continue;
        }
        start = false; continue;
      }
      if (c === "[") {
        if (i + 1 >= n) return "Invalid regular expression";
        let j = i + 1;
        if (src[j] === "^") j++;
        if (src[j] === "]") j++;
        let closedB = false;
        for (; j < n; j++) {
          if (src[j] === "]") { closedB = true; break; }
          if (src[j] === "[" && (kind === "emacs" ? /[=.]/ : /[:=.]/).test(src[j + 1] || "")) {
            const t = src[j + 1], k = src.indexOf(t + "]", j + 2);
            if (k < 0) return "Unmatched [, [^, [:, [., or [=";
            const name = src.slice(j + 2, k);
            if (t === ":" && !CLASSES[name]) return "Invalid character class name";
            if (t === "." && [...name].length !== 1) return "Invalid collation character";
            j = k + 1;
          }
        }
        if (!closedB) return "Unmatched [, [^, [:, [., or [=";
        i = j + 1; start = false; continue;
      }
      start = c === "^" && start;
      i++;
    }
    if (open) return "Unmatched ( or \\(";
    return null;
  }
  function breRegExp(src, flags, kind) {
    if (reError(src, kind)) return null;
    try { return new RegExp(reSource(src, kind || "bre"), flags || ""); } catch (e) { return null; }
  }
  G.breToRegExp = G.breToRegExp || ((src, flags) => breRegExp(src, flags));

  const COREUTILS = "coreutils";
  function reg(name, def) { G.register(name, Object.assign({ pkg: COREUTILS }, def)); }

  /* ---------------------------------------------------------------- */
  /* Hash functions (input: Uint8Array, output: Uint8Array)             */
  /* ---------------------------------------------------------------- */
  // Constants from the primes, computed with BigInt so none are typed by hand.
  const PRIMES = [];
  for (let n = 2; PRIMES.length < 80; n++) { let p = true; for (const q of PRIMES) { if (q * q > n) break; if (n % q === 0) { p = false; break; } } if (p) PRIMES.push(n); }
  function iroot(n, k) {
    // floor(n ** (1/k)) for BigInt n, Newton's method
    if (n < 2n) return n;
    // start just above the root so Newton's method only steps down
    let x = BigInt(Math.ceil(Math.pow(Number(n), 1 / k) * (1 + 1e-9))) + 2n;
    const K = BigInt(k);
    for (;;) {
      const y = ((K - 1n) * x + n / (x ** (K - 1n))) / K;
      if (y >= x) break;
      x = y;
    }
    while (x ** K > n) x--;
    while ((x + 1n) ** K <= n) x++;
    return x;
  }
  const M64 = (1n << 64n) - 1n, I64MAX = (1n << 63n) - 1n;
  const frac64 = (p, k) => iroot(BigInt(p) << BigInt(64 * k), k) & M64;
  const K64 = PRIMES.map((p) => frac64(p, 3));
  const IV512 = PRIMES.slice(0, 8).map((p) => frac64(p, 2));
  const IV384 = PRIMES.slice(8, 16).map((p) => frac64(p, 2));
  const hi32 = (x) => Number(x >> 32n) | 0;
  const lo32 = (x) => Number(x & 0xffffffffn) | 0;
  const K256 = Int32Array.from(K64.slice(0, 64).map(hi32));
  const IV256 = Int32Array.from(IV512.map(hi32));
  const IV224 = Int32Array.from(IV384.map(lo32));

  function padMD(b, le) {
    // Merkle–Damgård padding to 64-byte blocks, 64-bit bit length
    const n = b.length;
    const len = ((n + 8) >> 6 << 6) + 64;
    const p = new Uint8Array(len);
    p.set(b);
    p[n] = 0x80;
    const bits = n * 8, hi = Math.floor(bits / 4294967296), lo = bits >>> 0;
    if (le) { for (let i = 0; i < 4; i++) { p[len - 8 + i] = (lo >>> (8 * i)) & 255; p[len - 4 + i] = (hi >>> (8 * i)) & 255; } } else {
      for (let i = 0; i < 4; i++) { p[len - 1 - i] = (lo >>> (8 * i)) & 255; p[len - 5 - i] = (hi >>> (8 * i)) & 255; }
    }
    return p;
  }
  const rotl = (x, n) => (x << n) | (x >>> (32 - n));
  function wordsOut(H, n, le) {
    const o = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) o[i * 4 + j] = le ? (H[i] >>> (8 * j)) & 255 : (H[i] >>> (24 - 8 * j)) & 255;
    return o;
  }

  const MD5_K = new Int32Array(64).map((_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) | 0);
  const MD5_S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
  function md5(b) {
    const p = padMD(b, true);
    const H = new Int32Array([0x67452301, 0xefcdab89 | 0, 0x98badcfe | 0, 0x10325476]);
    const M = new Int32Array(16);
    for (let off = 0; off < p.length; off += 64) {
      for (let i = 0; i < 16; i++) M[i] = p[off + i * 4] | (p[off + i * 4 + 1] << 8) | (p[off + i * 4 + 2] << 16) | (p[off + i * 4 + 3] << 24);
      let a = H[0], bb = H[1], c = H[2], d = H[3];
      for (let i = 0; i < 64; i++) {
        let f, g;
        const r = i >> 4;
        if (r === 0) { f = (bb & c) | (~bb & d); g = i; } else if (r === 1) { f = (d & bb) | (~d & c); g = (5 * i + 1) & 15; } else if (r === 2) { f = bb ^ c ^ d; g = (3 * i + 5) & 15; } else { f = c ^ (bb | ~d); g = (7 * i) & 15; }
        const t = d;
        d = c; c = bb;
        bb = (bb + rotl((a + f + MD5_K[i] + M[g]) | 0, MD5_S[(r << 2) | (i & 3)])) | 0;
        a = t;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + bb) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
    }
    return wordsOut(H, 4, true);
  }

  function sha1(b) {
    const p = padMD(b, false);
    const H = new Int32Array([0x67452301, 0xefcdab89 | 0, 0x98badcfe | 0, 0x10325476, 0xc3d2e1f0 | 0]);
    const W = new Int32Array(80);
    for (let off = 0; off < p.length; off += 64) {
      for (let i = 0; i < 16; i++) W[i] = (p[off + i * 4] << 24) | (p[off + i * 4 + 1] << 16) | (p[off + i * 4 + 2] << 8) | p[off + i * 4 + 3];
      for (let i = 16; i < 80; i++) W[i] = rotl(W[i - 3] ^ W[i - 8] ^ W[i - 14] ^ W[i - 16], 1);
      let a = H[0], bb = H[1], c = H[2], d = H[3], e = H[4];
      for (let i = 0; i < 80; i++) {
        let f, k;
        if (i < 20) { f = (bb & c) | (~bb & d); k = 0x5a827999; } else if (i < 40) { f = bb ^ c ^ d; k = 0x6ed9eba1; } else if (i < 60) { f = (bb & c) | (bb & d) | (c & d); k = 0x8f1bbcdc | 0; } else { f = bb ^ c ^ d; k = 0xca62c1d6 | 0; }
        const t = (rotl(a, 5) + f + e + k + W[i]) | 0;
        e = d; d = c; c = rotl(bb, 30); bb = a; a = t;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + bb) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0; H[4] = (H[4] + e) | 0;
    }
    return wordsOut(H, 5, false);
  }

  function sha256core(b, iv, words) {
    const p = padMD(b, false);
    const H = Int32Array.from(iv);
    const W = new Int32Array(64);
    const rr = (x, n) => (x >>> n) | (x << (32 - n));
    for (let off = 0; off < p.length; off += 64) {
      for (let i = 0; i < 16; i++) W[i] = (p[off + i * 4] << 24) | (p[off + i * 4 + 1] << 16) | (p[off + i * 4 + 2] << 8) | p[off + i * 4 + 3];
      for (let i = 16; i < 64; i++) {
        const s0 = rr(W[i - 15], 7) ^ rr(W[i - 15], 18) ^ (W[i - 15] >>> 3);
        const s1 = rr(W[i - 2], 17) ^ rr(W[i - 2], 19) ^ (W[i - 2] >>> 10);
        W[i] = (W[i - 16] + s0 + W[i - 7] + s1) | 0;
      }
      let a = H[0], bb = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (let i = 0; i < 64; i++) {
        const S1 = rr(e, 6) ^ rr(e, 11) ^ rr(e, 25);
        const ch = (e & f) ^ (~e & g);
        const t1 = (h + S1 + ch + K256[i] + W[i]) | 0;
        const S0 = rr(a, 2) ^ rr(a, 13) ^ rr(a, 22);
        const mj = (a & bb) ^ (a & c) ^ (bb & c);
        const t2 = (S0 + mj) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = bb; bb = a; a = (t1 + t2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + bb) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
      H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }
    return wordsOut(H, words, false);
  }
  const sha256 = (b) => sha256core(b, IV256, 8);
  const sha224 = (b) => sha256core(b, IV224, 7);

  // 64-bit words as (hi, lo) Int32 pairs
  const K512H = Int32Array.from(K64.map(hi32)), K512L = Int32Array.from(K64.map(lo32));
  function sha512core(b, iv, outBytes) {
    const n = b.length;
    const len = ((n + 16) >> 7 << 7) + 128;
    const p = new Uint8Array(len);
    p.set(b);
    p[n] = 0x80;
    const bits = n * 8, bh = Math.floor(bits / 4294967296), bl = bits >>> 0;
    for (let i = 0; i < 4; i++) { p[len - 1 - i] = (bl >>> (8 * i)) & 255; p[len - 5 - i] = (bh >>> (8 * i)) & 255; }
    const Hh = Int32Array.from(iv.map(hi32)), Hl = Int32Array.from(iv.map(lo32));
    const Wh = new Int32Array(80), Wl = new Int32Array(80);
    const be = (o) => (p[o] << 24) | (p[o + 1] << 16) | (p[o + 2] << 8) | p[o + 3];
    // rotr / shr halves (r != 32)
    const rH = (h, l, r) => (r < 32 ? (h >>> r) | (l << (32 - r)) : (l >>> (r - 32)) | (h << (64 - r)));
    const rL = (h, l, r) => (r < 32 ? (l >>> r) | (h << (32 - r)) : (h >>> (r - 32)) | (l << (64 - r)));
    const TWO32 = 4294967296;
    for (let off = 0; off < len; off += 128) {
      for (let i = 0; i < 16; i++) { Wh[i] = be(off + i * 8); Wl[i] = be(off + i * 8 + 4); }
      for (let i = 16; i < 80; i++) {
        const xh = Wh[i - 15], xl = Wl[i - 15], yh = Wh[i - 2], yl = Wl[i - 2];
        const s0h = rH(xh, xl, 1) ^ rH(xh, xl, 8) ^ (xh >>> 7);
        const s0l = rL(xh, xl, 1) ^ rL(xh, xl, 8) ^ ((xl >>> 7) | (xh << 25));
        const s1h = rH(yh, yl, 19) ^ rH(yh, yl, 61) ^ (yh >>> 6);
        const s1l = rL(yh, yl, 19) ^ rL(yh, yl, 61) ^ ((yl >>> 6) | (yh << 26));
        const lo = (Wl[i - 16] >>> 0) + (s0l >>> 0) + (Wl[i - 7] >>> 0) + (s1l >>> 0);
        Wl[i] = lo | 0;
        Wh[i] = (Wh[i - 16] + s0h + Wh[i - 7] + s1h + Math.floor(lo / TWO32)) | 0;
      }
      let ah = Hh[0], al = Hl[0], bh2 = Hh[1], bl2 = Hl[1], ch = Hh[2], cl = Hl[2], dh = Hh[3], dl = Hl[3];
      let eh = Hh[4], el = Hl[4], fh = Hh[5], fl = Hl[5], gh = Hh[6], gl = Hl[6], hh = Hh[7], hl = Hl[7];
      for (let i = 0; i < 80; i++) {
        const S1h = rH(eh, el, 14) ^ rH(eh, el, 18) ^ rH(eh, el, 41);
        const S1l = rL(eh, el, 14) ^ rL(eh, el, 18) ^ rL(eh, el, 41);
        const chh = (eh & fh) ^ (~eh & gh), chl = (el & fl) ^ (~el & gl);
        const t1l = (hl >>> 0) + (S1l >>> 0) + (chl >>> 0) + (K512L[i] >>> 0) + (Wl[i] >>> 0);
        const t1h = (hh + S1h + chh + K512H[i] + Wh[i] + Math.floor(t1l / TWO32)) | 0;
        const S0h = rH(ah, al, 28) ^ rH(ah, al, 34) ^ rH(ah, al, 39);
        const S0l = rL(ah, al, 28) ^ rL(ah, al, 34) ^ rL(ah, al, 39);
        const mjh = (ah & bh2) ^ (ah & ch) ^ (bh2 & ch), mjl = (al & bl2) ^ (al & cl) ^ (bl2 & cl);
        const t2l = (S0l >>> 0) + (mjl >>> 0);
        const t2h = (S0h + mjh + Math.floor(t2l / TWO32)) | 0;
        hh = gh; hl = gl; gh = fh; gl = fl; fh = eh; fl = el;
        const el2 = (dl >>> 0) + ((t1l | 0) >>> 0);
        eh = (dh + t1h + Math.floor(el2 / TWO32)) | 0; el = el2 | 0;
        dh = ch; dl = cl; ch = bh2; cl = bl2; bh2 = ah; bl2 = al;
        const al2 = ((t1l | 0) >>> 0) + ((t2l | 0) >>> 0);
        ah = (t1h + t2h + Math.floor(al2 / TWO32)) | 0; al = al2 | 0;
      }
      const add = (k, h, l) => { const lo = (Hl[k] >>> 0) + (l >>> 0); Hl[k] = lo | 0; Hh[k] = (Hh[k] + h + Math.floor(lo / TWO32)) | 0; };
      add(0, ah, al); add(1, bh2, bl2); add(2, ch, cl); add(3, dh, dl); add(4, eh, el); add(5, fh, fl); add(6, gh, gl); add(7, hh, hl);
    }
    const o = new Uint8Array(64);
    for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) { o[i * 8 + j] = (Hh[i] >>> (24 - 8 * j)) & 255; o[i * 8 + 4 + j] = (Hl[i] >>> (24 - 8 * j)) & 255; }
    return o.slice(0, outBytes);
  }
  const sha512 = (b) => sha512core(b, IV512, 64);
  const sha384 = (b) => sha512core(b, IV384, 48);

  // BLAKE2b (RFC 7693), 64-bit words as (lo, hi) pairs in a Uint32Array
  const B2_SIGMA = [
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], [14, 10, 4, 8, 9, 15, 13, 6, 1, 12, 0, 2, 11, 7, 5, 3],
    [11, 8, 12, 0, 5, 2, 15, 13, 10, 14, 3, 6, 7, 1, 9, 4], [7, 9, 3, 1, 13, 12, 11, 14, 2, 6, 5, 10, 4, 0, 15, 8],
    [9, 0, 5, 7, 2, 4, 10, 15, 14, 1, 11, 12, 6, 8, 3, 13], [2, 12, 6, 10, 0, 11, 8, 3, 4, 13, 7, 5, 15, 14, 1, 9],
    [12, 5, 1, 15, 14, 13, 4, 10, 0, 7, 6, 3, 9, 2, 8, 11], [13, 11, 7, 14, 12, 1, 3, 9, 5, 0, 15, 4, 8, 6, 2, 10],
    [6, 15, 14, 9, 11, 3, 0, 8, 12, 2, 13, 7, 1, 4, 10, 5], [10, 2, 8, 4, 7, 6, 1, 5, 15, 11, 9, 14, 3, 12, 13, 0],
  ];
  const B2_IV = new Uint32Array(16);
  IV512.forEach((x, i) => { B2_IV[2 * i] = lo32(x); B2_IV[2 * i + 1] = hi32(x); });
  function blake2b(b, outlen) {
    outlen = outlen || 64;
    const h = Uint32Array.from(B2_IV);
    h[0] ^= 0x01010000 ^ outlen;
    const v = new Uint32Array(32), m = new Uint32Array(32);
    const add = (a, bb) => { const o0 = v[a] + v[bb]; let o1 = v[a + 1] + v[bb + 1]; if (o0 >= 0x100000000) o1++; v[a] = o0; v[a + 1] = o1; };
    const addm = (a, x0, x1) => { const o0 = v[a] + x0; let o1 = v[a + 1] + x1; if (o0 >= 0x100000000) o1++; v[a] = o0; v[a + 1] = o1; };
    function Gf(a, bb, c, d, ix, iy) {
      add(a, bb); addm(a, m[ix], m[ix + 1]);
      let x0 = v[d] ^ v[a], x1 = v[d + 1] ^ v[a + 1];
      v[d] = x1; v[d + 1] = x0;
      add(c, d);
      x0 = v[bb] ^ v[c]; x1 = v[bb + 1] ^ v[c + 1];
      v[bb] = (x0 >>> 24) ^ (x1 << 8); v[bb + 1] = (x1 >>> 24) ^ (x0 << 8);
      add(a, bb); addm(a, m[iy], m[iy + 1]);
      x0 = v[d] ^ v[a]; x1 = v[d + 1] ^ v[a + 1];
      v[d] = (x0 >>> 16) ^ (x1 << 16); v[d + 1] = (x1 >>> 16) ^ (x0 << 16);
      add(c, d);
      x0 = v[bb] ^ v[c]; x1 = v[bb + 1] ^ v[c + 1];
      v[bb] = (x1 >>> 31) ^ (x0 << 1); v[bb + 1] = (x0 >>> 31) ^ (x1 << 1);
    }
    function compress(block, off, t, last) {
      for (let i = 0; i < 16; i++) { v[i] = h[i]; v[i + 16] = B2_IV[i]; }
      v[24] ^= t >>> 0; v[25] ^= Math.floor(t / 4294967296);
      if (last) { v[28] = ~v[28]; v[29] = ~v[29]; }
      for (let i = 0; i < 32; i++) m[i] = block[off + i * 4] | (block[off + i * 4 + 1] << 8) | (block[off + i * 4 + 2] << 16) | (block[off + i * 4 + 3] << 24);
      for (let r = 0; r < 12; r++) {
        const s = B2_SIGMA[r % 10];
        Gf(0, 8, 16, 24, s[0] * 2, s[1] * 2); Gf(2, 10, 18, 26, s[2] * 2, s[3] * 2);
        Gf(4, 12, 20, 28, s[4] * 2, s[5] * 2); Gf(6, 14, 22, 30, s[6] * 2, s[7] * 2);
        Gf(0, 10, 20, 30, s[8] * 2, s[9] * 2); Gf(2, 12, 22, 24, s[10] * 2, s[11] * 2);
        Gf(4, 14, 16, 26, s[12] * 2, s[13] * 2); Gf(6, 8, 18, 28, s[14] * 2, s[15] * 2);
      }
      for (let i = 0; i < 16; i++) h[i] = h[i] ^ v[i] ^ v[i + 16];
    }
    const n = b.length;
    let off = 0;
    while (n - off > 128) { compress(b, off, off + 128, false); off += 128; }
    const last = new Uint8Array(128);
    last.set(b.subarray(off));
    compress(last, 0, n, true);
    const o = new Uint8Array(outlen);
    for (let i = 0; i < outlen; i++) o[i] = (h[i >> 2] >>> (8 * (i & 3))) & 255;
    return o;
  }

  // SHA-3 (FIPS 202), Keccak-f[1600] with lanes as (lo, hi) pairs
  const KC_RC = (() => {
    const bit = (t) => { if (t % 255 === 0) return 1; let R = 1; for (let i = 1; i <= t % 255; i++) { R <<= 1; if (R & 0x100) R ^= 0x171; } return R & 1; };
    const rc = new Uint32Array(48);
    for (let i = 0; i < 24; i++) for (let j = 0; j <= 6; j++) if (bit(j + 7 * i)) { const pos = (1 << j) - 1; if (pos < 32) rc[2 * i] |= (1 << pos) >>> 0; else rc[2 * i + 1] |= (1 << (pos - 32)) >>> 0; }
    return rc;
  })();
  const KC_ROT = (() => {
    const r = new Array(25).fill(0);
    let x = 1, y = 0;
    for (let t = 0; t < 24; t++) { r[x + 5 * y] = ((t + 1) * (t + 2) / 2) % 64; const nx = y, ny = (2 * x + 3 * y) % 5; x = nx; y = ny; }
    return r;
  })();
  function keccakF(s) {
    const C = new Uint32Array(10), B = new Uint32Array(50);
    for (let round = 0; round < 24; round++) {
      for (let x = 0; x < 5; x++) {
        C[2 * x] = s[2 * x] ^ s[2 * x + 10] ^ s[2 * x + 20] ^ s[2 * x + 30] ^ s[2 * x + 40];
        C[2 * x + 1] = s[2 * x + 1] ^ s[2 * x + 11] ^ s[2 * x + 21] ^ s[2 * x + 31] ^ s[2 * x + 41];
      }
      for (let x = 0; x < 5; x++) {
        const a = (x + 4) % 5, b2 = (x + 1) % 5;
        const l = C[2 * b2], h = C[2 * b2 + 1];
        const dl = C[2 * a] ^ ((l << 1) | (h >>> 31)), dh = C[2 * a + 1] ^ ((h << 1) | (l >>> 31));
        for (let y = 0; y < 25; y += 5) { s[2 * (x + y)] ^= dl; s[2 * (x + y) + 1] ^= dh; }
      }
      for (let x = 0; x < 5; x++) for (let y = 0; y < 5; y++) {
        const i = x + 5 * y, r = KC_ROT[i];
        let l = s[2 * i], h = s[2 * i + 1], nl, nh;
        if (r === 0) { nl = l; nh = h; } else if (r < 32) { nl = (l << r) | (h >>> (32 - r)); nh = (h << r) | (l >>> (32 - r)); } else if (r === 32) { nl = h; nh = l; } else { const q = r - 32; nl = (h << q) | (l >>> (32 - q)); nh = (l << q) | (h >>> (32 - q)); }
        const j = y + 5 * ((2 * x + 3 * y) % 5);
        B[2 * j] = nl; B[2 * j + 1] = nh;
      }
      for (let y = 0; y < 25; y += 5) for (let x = 0; x < 5; x++) {
        const i = x + y, i1 = ((x + 1) % 5) + y, i2 = ((x + 2) % 5) + y;
        s[2 * i] = B[2 * i] ^ (~B[2 * i1] & B[2 * i2]);
        s[2 * i + 1] = B[2 * i + 1] ^ (~B[2 * i1 + 1] & B[2 * i2 + 1]);
      }
      s[0] ^= KC_RC[2 * round]; s[1] ^= KC_RC[2 * round + 1];
    }
  }
  function sha3(b, bits) {
    const rate = 200 - 2 * (bits / 8);
    const s = new Uint32Array(50);
    const n = b.length;
    const total = Math.floor(n / rate) * rate + rate;
    const p = new Uint8Array(total);
    p.set(b);
    p[n] ^= 0x06;
    p[total - 1] ^= 0x80;
    for (let off = 0; off < total; off += rate) {
      for (let i = 0; i < rate; i += 4) s[i >> 2] ^= p[off + i] | (p[off + i + 1] << 8) | (p[off + i + 2] << 16) | (p[off + i + 3] << 24);
      keccakF(s);
    }
    const o = new Uint8Array(bits / 8);
    for (let i = 0; i < o.length; i++) o[i] = (s[i >> 2] >>> (8 * (i & 3))) & 255;
    return o;
  }

  // SM3 (GB/T 32905-2016)
  function sm3(b) {
    const p = padMD(b, false);
    const V = new Int32Array([0x7380166f, 0x4914b2b9, 0x172442d7, 0xda8a0600 | 0, 0xa96f30bc | 0, 0x163138aa, 0xe38dee4d | 0, 0xb0fb0e4e | 0]);
    const W = new Int32Array(68), W1 = new Int32Array(64);
    const rl = (x, n) => { n %= 32; return n ? (x << n) | (x >>> (32 - n)) : x; };
    const P0 = (x) => x ^ rl(x, 9) ^ rl(x, 17), P1 = (x) => x ^ rl(x, 15) ^ rl(x, 23);
    for (let off = 0; off < p.length; off += 64) {
      for (let i = 0; i < 16; i++) W[i] = (p[off + i * 4] << 24) | (p[off + i * 4 + 1] << 16) | (p[off + i * 4 + 2] << 8) | p[off + i * 4 + 3];
      for (let j = 16; j < 68; j++) W[j] = P1(W[j - 16] ^ W[j - 9] ^ rl(W[j - 3], 15)) ^ rl(W[j - 13], 7) ^ W[j - 6];
      for (let j = 0; j < 64; j++) W1[j] = W[j] ^ W[j + 4];
      let A = V[0], B = V[1], C = V[2], D = V[3], E = V[4], F = V[5], Gg = V[6], H = V[7];
      for (let j = 0; j < 64; j++) {
        const T = j < 16 ? 0x79cc4519 : 0x7a879d8a;
        const SS1 = rl((rl(A, 12) + E + rl(T, j)) | 0, 7);
        const SS2 = SS1 ^ rl(A, 12);
        const FF = j < 16 ? A ^ B ^ C : (A & B) | (A & C) | (B & C);
        const GG = j < 16 ? E ^ F ^ Gg : (E & F) | (~E & Gg);
        const TT1 = (FF + D + SS2 + W1[j]) | 0;
        const TT2 = (GG + H + SS1 + W[j]) | 0;
        D = C; C = rl(B, 9); B = A; A = TT1; H = Gg; Gg = rl(F, 19); F = E; E = P0(TT2);
      }
      V[0] ^= A; V[1] ^= B; V[2] ^= C; V[3] ^= D; V[4] ^= E; V[5] ^= F; V[6] ^= Gg; V[7] ^= H;
    }
    return wordsOut(V, 8, false);
  }

  // POSIX cksum CRC (polynomial 0x04C11DB7, MSB first, length appended)
  const CRC_T = new Uint32Array(256);
  for (let i = 0; i < 256; i++) { let c = i << 24; for (let k = 0; k < 8; k++) c = c & 0x80000000 ? (c << 1) ^ 0x04c11db7 : c << 1; CRC_T[i] = c >>> 0; }
  function crcPosix(b) {
    let c = 0;
    for (let i = 0; i < b.length; i++) c = ((c << 8) ^ CRC_T[((c >>> 24) ^ b[i]) & 255]) >>> 0;
    for (let n = b.length; n > 0; n = Math.floor(n / 256)) c = ((c << 8) ^ CRC_T[((c >>> 24) ^ (n & 255)) & 255]) >>> 0;
    return (~c) >>> 0;
  }
  const CRC32_T = new Uint32Array(256);
  for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CRC32_T[i] = c >>> 0; }
  function crc32(b) {
    let c = 0xffffffff;
    for (let i = 0; i < b.length; i++) c = CRC32_T[(c ^ b[i]) & 255] ^ (c >>> 8);
    return (~c) >>> 0;
  }
  function bsdSum(b) {
    let s = 0;
    for (let i = 0; i < b.length; i++) { s = (s >> 1) + ((s & 1) << 15); s = (s + b[i]) & 0xffff; }
    return s;
  }
  function sysvSum(b) {
    let s = 0;
    for (let i = 0; i < b.length; i++) s = (s + b[i]) % 4294967296;
    const r = (s % 65536) + Math.floor(s / 65536);
    return (r % 65536) + Math.floor(r / 65536);
  }

  const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  function b64enc(a, alpha) {
    alpha = alpha || B64;
    let s = "";
    for (let i = 0; i < a.length; i += 3) {
      const n = (a[i] << 16) | ((a[i + 1] || 0) << 8) | (a[i + 2] || 0);
      s += alpha[(n >> 18) & 63] + alpha[(n >> 12) & 63] + (i + 1 < a.length ? alpha[(n >> 6) & 63] : "=") + (i + 2 < a.length ? alpha[n & 63] : "=");
    }
    return s;
  }

  G.hash = G.hash || {};
  Object.assign(G.hash, { md5, sha1, sha224, sha256, sha384, sha512, blake2b, sha3, sm3, crc: crcPosix, crc32, bsd: bsdSum, sysv: sysvSum, hex, bytes: u8 });

  /* ---------------------------------------------------------------- */
  /* cat                                                                */
  /* ---------------------------------------------------------------- */
  reg("cat", {
    summary: "concatenate files and print on the standard output",
    usage: "cat [OPTION]... [FILE]...",
    description: [
      "Concatenate FILE(s) to standard output.",
      "With no FILE, or when FILE is -, read standard input.",
    ],
    examples: [["cat notes.txt", "print a file"], ["cat -n poem.txt", "print it with line numbers"], ["cat a.txt b.txt > both.txt", "join two files into a third"]],
    seeAlso: ["tac", "head", "tail", "less"],
    flags: {
      "-A": "equivalent to -vET", "--show-all": "equivalent to -vET",
      "-b": "number nonempty output lines, overrides -n", "--number-nonblank": "number nonempty output lines, overrides -n",
      "-e": "equivalent to -vE",
      "-E": "display $ at end of each line", "--show-ends": "display $ at end of each line",
      "-n": "number all output lines", "--number": "number all output lines",
      "-s": "suppress repeated empty output lines", "--squeeze-blank": "suppress repeated empty output lines",
      "-t": "equivalent to -vT",
      "-T": "display TAB characters as ^I", "--show-tabs": "display TAB characters as ^I",
      "-u": "(ignored)",
      "-v": "use ^ and M- notation, except for LFD and TAB", "--show-nonprinting": "use ^ and M- notation, except for LFD and TAB",
    },
    fn(ctx) {
      const r = ctx.getopt({ short: "AbeEnstTuv", long: { "show-all": "A", "number-nonblank": "b", "show-ends": "E", number: "n", "squeeze-blank": "s", "show-tabs": "T", "show-nonprinting": "v" } });
      if (r.error) return ctx.usage(r.error);
      const o = r.opts;
      const ends = !!(o.E || o.A || o.e), tabs = !!(o.T || o.A || o.t), nonp = !!(o.v || o.A || o.e || o.t);
      const nb = !!o.b, num = !!(o.n || o.b), squeeze = !!o.s;
      const plain = !(ends || tabs || nonp || num || squeeze);
      const files = r.rest.length ? r.rest : ["-"];
      const read = opener(ctx);
      let st = 0, line = 0, atStart = true, blanks = 0;
      const numStr = () => { line++; return String(line).padStart(6) + "\t"; };
      for (const f of files) {
        let data;
        try { data = read(f); } catch (e) {
          if (!isFsErr(e)) throw e;
          ctx.err("cat: " + qf(f) + ": " + errMsg(e) + "\n");
          st = 1;
          continue;
        }
        if (plain) { ctx.out(data); continue; }
        const s = nonp ? toBytes(data) : data;
        let out = "";
        let i = 0;
        while (i < s.length) {
          let j = s.indexOf("\n", i);
          const nl = j >= 0;
          if (!nl) j = s.length;
          const text = s.slice(i, j);
          i = nl ? j + 1 : j;
          if (atStart && text === "" && nl) {
            blanks++;
            if (squeeze && blanks > 1) continue;
            if (num && !nb) out += numStr();
            out += (ends ? "$" : "") + "\n";
            continue;
          }
          if (atStart) { blanks = 0; if (num && text !== "") out += numStr(); }
          let body = text;
          if (nonp || tabs) {
            let t = "";
            for (let k = 0; k < body.length; k++) {
              let c = body.charCodeAt(k);
              if (nonp) {
                if (c >= 128 && c < 256) { t += "M-"; c -= 128; }
                if (c === 9) t += tabs ? "^I" : "\t";
                else if (c < 32) t += "^" + String.fromCharCode(c + 64);
                else if (c === 127) t += "^?";
                else t += String.fromCharCode(c);
              } else t += c === 9 ? "^I" : body[k];
            }
            body = t;
          }
          if (ends && nl && !nonp && body.endsWith("\r")) body = body.slice(0, -1) + "^M";
          out += body;
          if (nl) { out += (ends ? "$" : "") + "\n"; atStart = true; } else if (text !== "") atStart = false;
        }
        ctx.out(out);
      }
      return st;
    },
  });

  /* ---------------------------------------------------------------- */
  /* tac                                                                */
  /* ---------------------------------------------------------------- */
  reg("tac", {
    summary: "concatenate and print files in reverse",
    usage: "tac [OPTION]... [FILE]...",
    description: "Write each FILE to standard output, last line first. With no FILE, or when FILE is -, read standard input.",
    examples: [["tac fruit.txt", "print the lines of a file last to first"], ["tail -n 5 access.log | tac", "newest log lines first"]],
    seeAlso: ["cat", "rev", "sort"],
    flags: {
      "-b": "attach the separator before instead of after", "--before": "attach the separator before instead of after",
      "-r": "interpret the separator as a regular expression", "--regex": "interpret the separator as a regular expression",
      "-s": "use STRING as the separator instead of newline", "--separator": "use STRING as the separator instead of newline",
    },
    fn(ctx) {
      const r = ctx.getopt({ short: "brs:", long: { before: "b", regex: "r", separator: "s" } });
      if (r.error) return ctx.usage(r.error);
      const before = !!r.opts.b, sepArg = r.opts.s != null ? r.opts.s : "\n";
      const sep = sepArg === "" && !r.opts.r ? "\0" : sepArg; // -s '' is the NUL byte (the C string's end)
      let re = null;
      if (r.opts.r && sep === "") { ctx.err("tac: separator cannot be empty\n"); return 1; }
      if (r.opts.r) {
        re = breRegExp(sep, "g", "emacs");
        if (!re) { ctx.err("tac: " + (reError(sep, "emacs") || "Invalid regular expression") + "\n"); return 1; }
      }
      const files = r.rest.length ? r.rest : ["-"];
      const read = opener(ctx);
      let st = 0;
      for (const f of files) {
        let s;
        try { s = read(f); } catch (e) {
          if (!isFsErr(e)) throw e;
          ctx.err("tac: " + (e.code === "EISDIR" ? qa(f) + ": read error" : "failed to open " + qa(f) + " for reading") + ": " + errMsg(e) + "\n");
          st = 1;
          continue;
        }
        // find separator matches
        const marks = [];
        if (re) {
          re.lastIndex = 0;
          let m;
          while ((m = re.exec(s))) {
            if (m[0] === "") { re.lastIndex++; continue; }
            marks.push([m.index, m.index + m[0].length]);
          }
        } else {
          let k = 0;
          while ((k = s.indexOf(sep, k)) >= 0) { marks.push([k, k + sep.length]); k += sep.length; }
        }
        const cuts = [0];
        for (const [a, b] of marks) cuts.push(before ? a : b);
        cuts.push(s.length);
        const recs = [];
        for (let k = 0; k + 1 < cuts.length; k++) if (cuts[k + 1] > cuts[k]) recs.push(s.slice(cuts[k], cuts[k + 1]));
        let out = "";
        for (let k = recs.length - 1; k >= 0; k--) out += recs[k];
        ctx.out(out);
      }
      return st;
    },
  });

  /* ---------------------------------------------------------------- */
  /* nl                                                                 */
  /* ---------------------------------------------------------------- */
  reg("nl", {
    summary: "number lines of files",
    usage: "nl [OPTION]... [FILE]...",
    description: [
      "Write each FILE to standard output, with line numbers added. With no FILE, or when FILE is -, read standard input.",
      "STYLE is one of: a (number all lines), t (number only nonempty lines), n (number no lines), pBRE (number only lines that contain a match for the basic regular expression BRE).",
      "FORMAT is one of: ln (left justified, no leading zeros), rn (right justified, no leading zeros), rz (right justified, leading zeros).",
      "Default options are: -bt -d'\\:' -fn -hn -i1 -l1 -n'rn' -s<TAB> -v1 -w6",
    ],
    examples: [["nl poem.txt", "number the nonempty lines"], ["nl -ba poem.txt", "number every line, blank ones too"], ["nl -w3 -s': ' fruit.txt", "narrow numbers followed by a colon"]],
    seeAlso: ["cat", "pr"],
    flags: {
      "-b": "use STYLE for numbering body lines", "--body-numbering": "use STYLE for numbering body lines",
      "-d": "use CC for logical page delimiters", "--section-delimiter": "use CC for logical page delimiters",
      "-f": "use STYLE for numbering footer lines", "--footer-numbering": "use STYLE for numbering footer lines",
      "-h": "use STYLE for numbering header lines", "--header-numbering": "use STYLE for numbering header lines",
      "-i": "line number increment at each line", "--line-increment": "line number increment at each line",
      "-l": "group of NUMBER empty lines counted as one", "--join-blank-lines": "group of NUMBER empty lines counted as one",
      "-n": "insert line numbers according to FORMAT", "--number-format": "insert line numbers according to FORMAT",
      "-p": "do not reset line numbers for each section", "--no-renumber": "do not reset line numbers for each section",
      "-s": "add STRING after (possible) line number", "--number-separator": "add STRING after (possible) line number",
      "-v": "first line number for each section", "--starting-line-number": "first line number for each section",
      "-w": "use NUMBER columns for line numbers", "--number-width": "use NUMBER columns for line numbers",
    },
    fn(ctx) {
      const r = ctx.getopt({
        short: "b:d:f:h:i:l:n:ps:v:w:",
        long: { "body-numbering": "b", "section-delimiter": "d", "footer-numbering": "f", "header-numbering": "h", "line-increment": "i", "join-blank-lines": "l", "number-format": "n", "no-renumber": "p", "number-separator": "s", "starting-line-number": "v", "number-width": "w" },
      });
      if (r.error) return ctx.usage(r.error);
      let bad = false;
      const style = { header: { t: "n" }, body: { t: "t" }, footer: { t: "n" } };
      let sectionDel = "\\:", incr = 1n, join = 1, fmt = "rn", renumber = true, sepStr = "\t", start = 1n, width = 6;
      const num = (v, what, min) => {
        // xdectoimax: beyond intmax_t (or int for a width) is EOVERFLOW, below MIN is ERANGE
        if (!/^\s*[-+]?\d+$/.test(v)) { ctx.err("nl: invalid " + what + ": " + lq(v) + "\n"); return null; }
        const b = BigInt(v.trim()), max = min === 1 ? 2147483647n : I64MAX;
        if (b > max || b < -I64MAX - 1n) {
          if (min === 0) return Number.MAX_SAFE_INTEGER; // -l: any count works
          ctx.err("nl: invalid " + what + ": " + lq(v) + ": Value too large for defined data type\n"); return null;
        }
        if (min !== -Infinity && b < BigInt(min)) { ctx.err("nl: invalid " + what + ": " + lq(v) + ": Numerical result out of range\n"); return null; }
        return min === -Infinity ? b : Number(b);
      };
      for (const [k, v] of r.order) {
        if (k === "b" || k === "h" || k === "f") {
          const which = k === "b" ? "body" : k === "h" ? "header" : "footer";
          if (v === "a" || v === "t" || v === "n") style[which] = { t: v };
          else if (v[0] === "p") {
            const re = breRegExp(v.slice(1), "");
            if (!re) { ctx.err("nl: " + (reError(v.slice(1)) || "Invalid regular expression") + "\n"); return 1; }
            style[which] = { t: "p", re };
          } else { ctx.err("nl: invalid " + which + " numbering style: " + lq(v) + "\n"); bad = true; }
        } else if (k === "d") sectionDel = v.length === 1 ? v + ":" : v;
        else if (k === "i") { const n = num(v, "line number increment", -Infinity); if (n == null) return 1; incr = n; }
        else if (k === "l") { const n = num(v, "line number of blank lines", 0); if (n == null) return 1; join = n; }
        else if (k === "n") { if (v === "ln" || v === "rn" || v === "rz") fmt = v; else { ctx.err("nl: invalid line numbering format: " + lq(v) + "\n"); bad = true; } }
        else if (k === "p") renumber = false;
        else if (k === "s") sepStr = v;
        else if (k === "v") { const n = num(v, "starting line number", -Infinity); if (n == null) return 1; start = n; }
        else if (k === "w") { const n = num(v, "line number field width", 1); if (n == null) return 1; width = n; }
      }
      if (bad) return ctx.usage("");
      const files = r.rest.length ? r.rest : ["-"];
      const read = opener(ctx);
      const footerDel = sectionDel, bodyDel = sectionDel + sectionDel, headerDel = bodyDel + sectionDel;
      // a huge -w (up to INT_MAX) is written out in pieces, so the output cap stops it
      const BIG = width > 65536;
      const noLine = BIG ? "" : " ".repeat(width + sepStr.length);
      const padOut = (ch, n) => { const piece = ch.repeat(Math.min(n, 65536)); for (; n > 0; n -= 65536) ctx.out(n >= 65536 ? piece : piece.slice(0, n)); };
      const bigNum = (n) => {
        const neg = n < 0n, s = String(neg ? -n : n), len = s.length + (neg ? 1 : 0);
        if (fmt === "ln") { ctx.out((neg ? "-" : "") + s); padOut(" ", width - len); }
        else if (fmt === "rz") { ctx.out(neg ? "-" : ""); padOut("0", width - len); ctx.out(s); }
        else { padOut(" ", width - len); ctx.out((neg ? "-" : "") + s); }
      };
      let cur = style.body, lineNo = start, blanks = 0, st = 0;
      const fmtNum = (n) => {
        const neg = n < 0n, s = String(neg ? -n : n);
        if (fmt === "ln") return (neg ? "-" : "") + s.padEnd(width - (neg ? 1 : 0));
        if (fmt === "rz") return neg ? "-" + s.padStart(width - 1, "0") : s.padStart(width, "0");
        return ((neg ? "-" : "") + s).padStart(width);
      };
      for (const f of files) {
        let data;
        try { data = read(f); } catch (e) {
          if (!isFsErr(e)) throw e;
          ctx.err("nl: " + qf(f) + ": " + errMsg(e) + "\n");
          st = 1;
          continue;
        }
        if (data === "") continue;
        const lines = data.split("\n");
        if (lines[lines.length - 1] === "") lines.pop();
        let out = "";
        for (const ln of lines) {
          if (ln.length >= 2 && footerDel.length >= 2 && ln.slice(0, 2) === sectionDel.slice(0, 2)) {
            let sec = null;
            if (ln === headerDel) sec = "header"; else if (ln === bodyDel) sec = "body"; else if (ln === footerDel) sec = "footer";
            if (sec) { cur = style[sec]; if (renumber) lineNo = start; out += "\n"; continue; }
          }
          let number = false;
          if (cur.t === "a") {
            if (join > 1) { if (ln !== "" || ++blanks === join) { number = true; blanks = 0; } } else number = true;
          } else if (cur.t === "t") number = ln !== "";
          else if (cur.t === "p") { cur.re.lastIndex = 0; number = cur.re.test(ln); }
          if (number) {
            if (lineNo > I64MAX || lineNo < -I64MAX - 1n) { ctx.out(out); ctx.err("nl: line number overflow\n"); return 1; }
            if (BIG) { ctx.out(out); out = ""; bigNum(lineNo); out = sepStr; } else out += fmtNum(lineNo) + sepStr;
            lineNo += incr;
          } else if (BIG) { ctx.out(out); out = ""; padOut(" ", width + sepStr.length); } else out += noLine;
          out += ln + "\n";
        }
        ctx.out(out);
      }
      return st;
    },
  });

  /* ---------------------------------------------------------------- */
  /* od                                                                 */
  /* ---------------------------------------------------------------- */
  const OD_NAMES = ["nul", "soh", "stx", "etx", "eot", "enq", "ack", "bel", "bs", "ht", "nl", "vt", "ff", "cr", "so", "si",
    "dle", "dc1", "dc2", "dc3", "dc4", "nak", "syn", "etb", "can", "em", "sub", "esc", "fs", "gs", "rs", "us", "sp"];
  const OD_DIGITS = { o: { 1: 3, 2: 6, 4: 11, 8: 22 }, x: { 1: 2, 2: 4, 4: 8, 8: 16 }, u: { 1: 3, 2: 5, 4: 10, 8: 20 }, d: { 1: 4, 2: 6, 4: 11, 8: 20 } };
  function fmtG(x, prec) {
    // C's %.{prec}g
    if (!isFinite(x)) return isNaN(x) ? (Object.is(x, NaN) ? "nan" : "nan") : x < 0 ? "-inf" : "inf";
    if (x === 0) return Object.is(x, -0) ? "-0" : "0";
    let e = Number(x.toExponential(prec - 1).split("e")[1]);
    if (e < -4 || e >= prec) {
      let [m, ex] = x.toExponential(prec - 1).split("e");
      if (m.indexOf(".") >= 0) m = m.replace(/0+$/, "").replace(/\.$/, "");
      const en = Number(ex);
      return m + "e" + (en < 0 ? "-" : "+") + String(Math.abs(en)).padStart(2, "0");
    }
    let s = x.toFixed(Math.max(0, prec - 1 - e));
    if (s.indexOf(".") >= 0) s = s.replace(/0+$/, "").replace(/\.$/, "");
    return s;
  }
  function shortestFloat(x, single) {
    if (!isFinite(x) || x === 0) return fmtG(x, 1);
    for (let p = 1; p <= 17; p++) {
      const s = fmtG(x, p);
      const back = Number(s);
      if (single ? Math.fround(back) === x : back === x) return s;
    }
    return fmtG(x, 17);
  }
  function odParseType(t, specs) {
    let i = 0;
    while (i < t.length) {
      const c = t[i++];
      let spec;
      if (c === "a" || c === "c") spec = { kind: c, size: 1 };
      else if ("doux".indexOf(c) >= 0) {
        let size = 4;
        if (t[i] === "C") { size = 1; i++; } else if (t[i] === "S") { size = 2; i++; } else if (t[i] === "I") { size = 4; i++; } else if (t[i] === "L") { size = 8; i++; } else {
          const m = /^\d+/.exec(t.slice(i));
          if (m) {
            size = Number(m[0]); i += m[0].length;
            if (![1, 2, 4, 8].includes(size)) return "invalid type string " + lq(t) + ";\nthis system doesn't provide a " + size + "-byte integral type";
          }
        }
        spec = { kind: c, size };
      } else if (c === "f") {
        let size = 8;
        let bf = false;
        if (t[i] === "F") { size = 4; i++; } else if (t[i] === "D") { size = 8; i++; } else if (t[i] === "L") { size = 16; i++; }
        else if (t[i] === "H") { size = 2; i++; } else if (t[i] === "B") { size = 2; bf = true; i++; } else {
          const m = /^\d+/.exec(t.slice(i));
          if (m) {
            size = Number(m[0]); i += m[0].length;
            if (![2, 4, 8, 16].includes(size)) return "invalid type string " + lq(t) + ";\nthis system doesn't provide a " + size + "-byte floating point type";
          }
        }
        if (size === 16) return "invalid type string " + lq(t) + " (long double is not available in this sandbox)";
        spec = { kind: "f", size, bf }; // size 2: IEEE half (fH, f2) or bfloat16 (fB), coreutils 9.5+
      } else return "invalid character '" + c + "' in type string " + lq(t);
      if (t[i] === "z") { spec.z = true; i++; }
      spec.width = spec.kind === "a" || spec.kind === "c" ? 3 : spec.kind === "f" ? (spec.size <= 4 ? 15 : 24) : OD_DIGITS[spec.kind][spec.size];
      specs.push(spec);
    }
    return null;
  }
  function odField(spec, bytes, off, big) {
    const n = spec.size;
    if (spec.kind === "a") {
      const c = bytes[off] & 0x7f;
      return c <= 32 ? OD_NAMES[c] : c === 127 ? "del" : String.fromCharCode(c);
    }
    if (spec.kind === "c") {
      const c = bytes[off];
      const esc = { 0: "\\0", 7: "\\a", 8: "\\b", 9: "\\t", 10: "\\n", 11: "\\v", 12: "\\f", 13: "\\r" };
      if (esc[c]) return esc[c];
      if (c >= 32 && c < 127) return String.fromCharCode(c);
      return c.toString(8).padStart(3, "0");
    }
    let v = 0n;
    for (let k = 0; k < n; k++) {
      const b = BigInt(bytes[off + (big ? k : n - 1 - k)] || 0);
      v = (v << 8n) | b;
    }
    if (spec.kind === "f") {
      const dv = new DataView(new ArrayBuffer(8));
      if (n === 4) { dv.setUint32(0, Number(v)); return shortestFloat(dv.getFloat32(0), true); }
      if (n === 2) {
        // printed like the float it widens to
        const h = Number(v);
        if (spec.bf) { dv.setUint32(0, h << 16 >>> 0); return shortestFloat(dv.getFloat32(0), true); }
        const sign = h & 0x8000 ? -1 : 1, e = (h >> 10) & 31, f = h & 1023;
        const x = e === 0 ? sign * f * Math.pow(2, -24) : e === 31 ? (f ? NaN : sign * Infinity) : sign * (1 + f / 1024) * Math.pow(2, e - 15);
        return shortestFloat(x, true);
      }
      dv.setBigUint64(0, v);
      return shortestFloat(dv.getFloat64(0), false);
    }
    if (spec.kind === "d" && v >= 1n << BigInt(8 * n - 1)) v -= 1n << BigInt(8 * n);
    if (spec.kind === "o") return v.toString(8).padStart(spec.width, "0");
    if (spec.kind === "x") return v.toString(16).padStart(spec.width, "0");
    return v.toString();
  }
  function odOffset(s) {
    // [+]OFFSET[.][b], 0x for hex
    let m = /^\+?(0[xX][0-9a-fA-F]+|\d+)(\.)?(b)?$/.exec(s);
    if (!m) return null;
    let n = /^0[xX]/.test(m[1]) ? parseInt(m[1], 16) : m[2] ? parseInt(m[1], 10) : parseInt(m[1], 8);
    if (/^0[xX]/.test(m[1]) && m[2]) return null;
    if (m[3]) n *= 512;
    return n;
  }
  // od's -j -N -S -w arguments (xstrtoumax): {n} or {err: GNU message}
  function odNum(v, k) {
    v = String(v);
    const m = /^(0[xX][0-9a-fA-F]+|0[0-7]*|[1-9]\d*)(.*)$/.exec(v);
    if (!m || (m[2] && !/^[A-Za-z]/.test(m[2]))) return { err: "od: invalid -" + k + " argument '" + v + "'\n" };
    let n = /^0[xX]/.test(m[1]) ? BigInt(m[1]) : m[1].length > 1 && m[1][0] === "0" ? BigInt("0o" + m[1].slice(1)) : BigInt(m[1]);
    if (m[2]) {
      const sm = /^([bkKMGTPEZYRQ])(B|iB)?$/.exec(m[2]);
      if (!sm || (sm[1] === "b" && sm[2]) || (sm[1] === "k" && sm[2] === "iB")) return { err: "od: invalid suffix in -" + k + " argument '" + v + "'\n" };
      n *= sm[1] === "b" ? 512n : (sm[2] === "B" ? 1000n : 1024n) ** BigInt(POW[sm[1]]);
    }
    if (n > M64) return { err: "od: -" + k + " argument '" + v + "' too large\n" };
    return { n: Number(n) };
  }
  function odBytes(s) {
    // BYTES: decimal, 0x hex, 0 octal, with multiplier suffixes
    const m = /^(0[xX][0-9a-fA-F]+|0[0-7]*|[1-9]\d*)([A-Za-z]*)$/.exec(String(s));
    if (!m) return null;
    let n = /^0[xX]/.test(m[1]) ? parseInt(m[1], 16) : m[1].length > 1 && m[1][0] === "0" ? parseInt(m[1], 8) : Number(m[1]);
    if (m[2]) { const k = parseSize("1" + m[2]); if (k == null) return null; n *= k; }
    return n;
  }
  reg("od", {
    summary: "dump files in octal and other formats",
    usage: "od [OPTION]... [FILE]...",
    description: [
      "Write an unambiguous representation, octal bytes by default, of FILE to standard output. With more than one FILE argument, concatenate them in the listed order to form the input. With no FILE, or when FILE is -, read standard input.",
      "TYPE is made up of one or more of these specifications: a (named character, ignoring high-order bit), c (printable character or backslash escape), d[SIZE] (signed decimal), f[SIZE] (floating point), o[SIZE] (octal), u[SIZE] (unsigned decimal), x[SIZE] (hexadecimal). SIZE is a number of bytes, or C, S, I, L for char, short, int, long; for f: F, D. Adding a z suffix displays printable characters at the end of each output line.",
    ],
    examples: [["od -c notes.txt", "show every byte as a character or escape"], ["od -A x -t x1z photos/cat.jpg | head", "hex bytes with addresses in hex, plus text"], ["echo hi | od -t x1", "see the bytes of a string"]],
    seeAlso: ["hexdump", "base64", "xxd"],
    flags: {
      "-A": "output format for file offsets; RADIX is one of [doxn]", "--address-radix": "output format for file offsets; RADIX is one of [doxn]",
      "--endian": "swap input bytes according the specified order (big or little)",
      "-j": "skip BYTES input bytes first", "--skip-bytes": "skip BYTES input bytes first",
      "-N": "limit dump to BYTES input bytes", "--read-bytes": "limit dump to BYTES input bytes",
      "-S": "show only NUL terminated strings of at least BYTES (3) printable characters", "--strings": "show only NUL terminated strings of at least BYTES (3) printable characters",
      "-t": "select output format or formats", "--format": "select output format or formats",
      "-v": "do not use * to mark line suppression", "--output-duplicates": "do not use * to mark line suppression",
      "-w": "output BYTES bytes per output line; 32 is implied when BYTES is not specified", "--width": "output BYTES bytes per output line; 32 is implied when BYTES is not specified",
      "--traditional": "accept arguments in third form above",
      "-a": "same as -t a, select named characters, ignoring high-order bit",
      "-b": "same as -t o1, select octal bytes",
      "-c": "same as -t c, select printable characters or backslash escapes",
      "-d": "same as -t u2, select unsigned decimal 2-byte units",
      "-f": "same as -t fF, select floats",
      "-i": "same as -t dI, select decimal ints",
      "-l": "same as -t dL, select decimal longs",
      "-o": "same as -t o2, select octal 2-byte units",
      "-s": "same as -t d2, select decimal 2-byte units",
      "-x": "same as -t x2, select hexadecimal 2-byte units",
    },
    fn(ctx) {
      const r = ctx.getopt({
        short: "A:abBcdDeFfhHiIj:lLN:oOsS:t:vw::xX",
        long: { "address-radix": "A", "skip-bytes": "j", "read-bytes": "N", strings: "S::", format: "t", "output-duplicates": "v", width: "w::", traditional: "traditional", endian: "endian:" },
      });
      if (r.error) return ctx.usage(r.error);
      const specs = [];
      let modern = false;
      let radix = "o", skip = 0, limit = Infinity, dupes = false, width = null, strings = null, big = false;
      const trad = { a: "a", b: "o1", B: "o2", c: "c", d: "u2", D: "u4", e: "fD", F: "fD", f: "fF", h: "x2", H: "x4", i: "dI", I: "dL", l: "dL", L: "dL", o: "o2", O: "o4", s: "d2", x: "x2", X: "x4" };
      for (const [k, v] of r.order) {
        if ("AjNStvw".indexOf(k) >= 0 || k === "endian") modern = true;
        if (k === "A") {
          if (!/^[doxn]$/.test(v)) { ctx.err("od: invalid output address radix '" + v + "'; it must be one character from [doxn]\n"); return 1; }
          radix = v;
        } else if (k === "j" || k === "N") {
          const n = odNum(v, k);
          if (n.err) { ctx.err(n.err); return 1; }
          if (k === "j") skip = n.n; else limit = n.n;
        } else if (k === "S") {
          const n = v === true || v === "" ? { n: 3 } : odNum(v, k);
          if (n.err) { ctx.err(n.err); return 1; }
          strings = n.n;
        } else if (k === "t") {
          const e = odParseType(v, specs);
          if (e) { ctx.err("od: " + e + "\n"); return 1; }
        } else if (k === "v") dupes = true;
        else if (k === "w") {
          if (v === true || v === "") width = 32;
          else { const n = /^\d*$/.test(v) ? odNum(v, "w") : { err: /^\d/.test(v) ? "od: invalid suffix in -w argument '" + v + "'\n" : null }; if (n.err || !n.n) { ctx.err(n.err || "od: invalid -w argument '" + v + "'\n"); return 1; } width = n.n; }
        } else if (k === "endian") {
          if (v === "big") big = true; else if (v === "little") big = false;
          else { ctx.err("od: invalid argument " + lq(v) + " for \u2018--endian\u2019\nValid arguments are:\n  - ‘big’\n  - ‘little’\nTry 'od --help' for more information.\n"); return 1; }
        } else if (trad[k]) odParseType(trad[k], specs);
      }
      let files = r.rest.slice();
      // traditional offset operand: od [FILE] [+]OFFSET
      if (modern || r.opts.traditional) { /* offsets only in the traditional form */ } else if (files.length === 1 && /^\+/.test(files[0]) && odOffset(files[0]) != null) { skip = odOffset(files[0]); files = []; }
      else if (files.length === 2 && (/^\+/.test(files[1]) || /^\d/.test(files[1])) && odOffset(files[1]) != null) { skip = odOffset(files[1]); files = [files[0]]; }
      if (!files.length) files = ["-"];
      const read = opener(ctx);
      let st = 0, all = "";
      for (const f of files) {
        try { all += toBytes(read(f)); } catch (e) {
          if (!isFsErr(e)) throw e;
          ctx.err("od: " + qf(f) + ": " + errMsg(e) + "\n");
          st = 1;
        }
      }
      if (skip > all.length) { ctx.err("od: cannot skip past end of combined input\n"); return 1; }
      const data = u8(all).subarray(skip, Math.min(all.length, skip + limit));
      const addrW = { o: 7, d: 7, x: 6, n: 0 }[radix];
      const fmtAddr = (a) => radix === "n" ? "" : a.toString(radix === "o" ? 8 : radix === "d" ? 10 : 16).padStart(addrW, "0");
      if (strings != null) {
        let out = "", i = 0;
        while (i < data.length) {
          let j = i;
          while (j < data.length && data[j] >= 32 && data[j] < 127) j++;
          if (j < data.length && data[j] === 0 && j - i >= strings) {
            out += (radix === "n" ? "" : fmtAddr(skip + i) + " ") + bstr(data.subarray(i, j)) + "\n";
          }
          i = j + 1;
        }
        ctx.out(out);
        return st;
      }
      if (!specs.length) odParseType("o2", specs);
      let lcm = 1;
      for (const s of specs) { const g = (a, b) => (b ? g(b, a % b) : a); lcm = lcm * s.size / g(lcm, s.size); }
      let bpl = width || 16;
      if (bpl % lcm) {
        const nw = lcm;
        ctx.err("od: warning: invalid width " + bpl + "; using " + nw + " instead\n");
        bpl = nw;
      }
      let wpb = 0;
      for (const s of specs) wpb = Math.max(wpb, (s.width + 1) * (bpl / s.size));
      for (const s of specs) { s.fields = bpl / s.size; s.pad = wpb - s.width * s.fields; }
      let out = "", prev = null, starred = false;
      for (let off = 0; off < data.length; off += bpl) {
        const n = Math.min(bpl, data.length - off);
        const blk = data.subarray(off, off + n);
        if (!dupes && prev && n === bpl && prev.length === bpl && blk.every((b, k) => b === prev[k])) {
          if (!starred) { out += "*\n"; starred = true; }
          continue;
        }
        starred = false;
        prev = blk;
        const buf = new Uint8Array(bpl);
        buf.set(blk);
        specs.forEach((s, si) => {
          let line = si === 0 ? fmtAddr(skip + off) : " ".repeat(addrW);
          const shown = Math.ceil(n / s.size);
          let padRem = s.pad;
          for (let i = s.fields, k = 0; i > s.fields - shown; i--, k++) {
            const next = Math.floor(s.pad * (i - 1) / s.fields);
            const w = padRem - next + s.width;
            line += odField(s, buf, k * s.size, big).padStart(w);
            padRem = next;
          }
          if (s.z) {
            const blank = s.fields - shown;
            line += " ".repeat(blank * s.width + padRem) + "  >";
            for (let k = 0; k < n; k++) line += blk[k] >= 32 && blk[k] < 127 ? String.fromCharCode(blk[k]) : ".";
            line += "<";
          }
          out += line + "\n";
        });
        if (out.length > 65536) { ctx.out(out); out = ""; }
      }
      if (radix !== "n") out += fmtAddr(skip + data.length) + "\n";
      ctx.out(out);
      return st;
    },
  });

  /* ---------------------------------------------------------------- */
  /* base64, base32, basenc                                             */
  /* ---------------------------------------------------------------- */
  const ENC = {
    base64: { alpha: B64, group: 3, chars: 4, pad: true },
    base64url: { alpha: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_", group: 3, chars: 4, pad: true },
    base32: { alpha: "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567", group: 5, chars: 8, pad: true },
    base32hex: { alpha: "0123456789ABCDEFGHIJKLMNOPQRSTUV", group: 5, chars: 8, pad: true },
    base16: { alpha: "0123456789ABCDEF", group: 1, chars: 2, pad: false },
  };
  function encodeBits(a, e) {
    // generic RFC 4648 encoder for base64/base32/base16 alphabets
    const bitsPer = Math.log2(e.alpha.length);
    let s = "";
    for (let i = 0; i < a.length; i += e.group) {
      const chunk = a.subarray(i, i + e.group);
      let bits = "";
      for (const b of chunk) bits += b.toString(2).padStart(8, "0");
      const nChars = Math.ceil(bits.length / bitsPer);
      bits = bits.padEnd(nChars * bitsPer, "0");
      for (let k = 0; k < nChars; k++) s += e.alpha[parseInt(bits.slice(k * bitsPer, (k + 1) * bitsPer), 2)];
      if (e.pad) s += "=".repeat(e.chars - nChars);
    }
    return s;
  }
  // decode; returns { out: byte string, ok }
  function decodeBits(text, e, ignore) {
    const bitsPer = Math.log2(e.alpha.length);
    const map = {};
    for (let i = 0; i < e.alpha.length; i++) map[e.alpha[i]] = i;
    if (e === ENC.base16) for (let i = 10; i < 16; i++) map[e.alpha[i].toLowerCase()] = i;
    let src = text.replace(/\n/g, "");
    if (ignore) src = src.split("").filter((c) => map[c] != null || c === "=").join("");
    let out = "";
    const validCounts = e.chars === 4 ? [2, 3, 4] : e.chars === 8 ? [2, 4, 5, 7, 8] : [2];
    for (let i = 0; i < src.length; i += e.chars) {
      const q = src.slice(i, i + e.chars);
      let bits = "", k = 0;
      for (; k < q.length && map[q[k]] != null; k++) {
        bits += map[q[k]].toString(2).padStart(bitsPer, "0");
        while (bits.length >= 8) { out += String.fromCharCode(parseInt(bits.slice(0, 8), 2)); bits = bits.slice(8); }
      }
      if (k === q.length) {
        if (q.length < e.chars && validCounts.indexOf(k) < 0) return { out, ok: false };
        if (q.length < e.chars && i + e.chars < src.length) return { out, ok: false };
        continue;
      }
      // padding?
      if (q[k] !== "=" || validCounts.indexOf(k) < 0 || !e.pad) return { out, ok: false };
      if (!/^=*$/.test(q.slice(k)) || q.length !== e.chars) return { out, ok: false };
    }
    return { out, ok: true };
  }
  const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  function b58enc(a) {
    let zeros = 0;
    while (zeros < a.length && a[zeros] === 0) zeros++;
    let n = 0n;
    for (const b of a) n = n * 256n + BigInt(b);
    let s = "";
    while (n > 0n) { s = B58[Number(n % 58n)] + s; n /= 58n; }
    return "1".repeat(zeros) + s;
  }
  function b58dec(t) {
    const src = t.replace(/\n/g, "");
    let zeros = 0;
    while (zeros < src.length && src[zeros] === "1") zeros++;
    let n = 0n;
    for (const c of src) { const v = B58.indexOf(c); if (v < 0) return { out: "", ok: false }; n = n * 58n + BigInt(v); }
    let s = "";
    while (n > 0n) { s = String.fromCharCode(Number(n % 256n)) + s; n /= 256n; }
    return { out: "\0".repeat(zeros) + s, ok: true };
  }
  const Z85 = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ.-:+=^!/*?&<>()[]{}@%$#";
  function z85enc(a) {
    let s = "";
    for (let i = 0; i < a.length; i += 4) {
      let v = ((a[i] << 24) | (a[i + 1] << 16) | (a[i + 2] << 8) | a[i + 3]) >>> 0;
      let chunk = "";
      for (let k = 0; k < 5; k++) { chunk = Z85[v % 85] + chunk; v = Math.floor(v / 85); }
      s += chunk;
    }
    return s;
  }
  function z85dec(t) {
    const src = t.replace(/\n/g, "");
    let out = "";
    for (let i = 0; i + 5 <= src.length; i += 5) {
      let v = 0;
      for (let k = 0; k < 5; k++) { const d = Z85.indexOf(src[i + k]); if (d < 0) return { out, ok: false }; v = v * 85 + d; }
      if (v > 0xffffffff) return { out, ok: false };
      out += String.fromCharCode((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255);
    }
    if (src.length % 5) return { out, ok: false, z85len: true };
    return { out, ok: true };
  }
  function base2(a, msb) {
    let s = "";
    for (const b of a) { const t = b.toString(2).padStart(8, "0"); s += msb ? t : t.split("").reverse().join(""); }
    return s;
  }
  function base2dec(t, msb) {
    const src = t.replace(/\n/g, "");
    let out = "";
    for (let i = 0; i + 8 <= src.length; i += 8) {
      let q = src.slice(i, i + 8);
      if (!/^[01]{8}$/.test(q)) return { out, ok: false };
      if (!msb) q = q.split("").reverse().join("");
      out += String.fromCharCode(parseInt(q, 2));
    }
    if (src.length % 8) return { out, ok: false };
    return { out, ok: true };
  }
  const wrapText = (s, w) => {
    if (!s) return "";
    if (!w) return s;
    let o = "";
    for (let i = 0; i < s.length; i += w) o += s.slice(i, i + w) + "\n";
    return o;
  };
  function encoderCmd(name, fixed) {
    const flags = {
      "-d": "decode data", "--decode": "decode data",
      "-i": "when decoding, ignore non-alphabet characters", "--ignore-garbage": "when decoding, ignore non-alphabet characters",
      "-w": "wrap encoded lines after COLS character (default 76); use 0 to disable line wrapping", "--wrap": "wrap encoded lines after COLS character (default 76); use 0 to disable line wrapping",
    };
    const long = { decode: "d", "ignore-garbage": "i", wrap: "w" };
    if (!fixed) {
      Object.assign(flags, {
        "--base64": "same as 'base64' program (RFC4648 section 4)", "--base64url": "file- and url-safe base64 (RFC4648 section 5)",
        "--base58": "visually unambiguous base58 encoding", "--base32": "same as 'base32' program (RFC4648 section 6)",
        "--base32hex": "extended hex alphabet base32 (RFC4648 section 7)", "--base16": "hex encoding (RFC4648 section 8)",
        "--base2msbf": "bit string with most significant bit (msb) first", "--base2lsbf": "bit string with least significant bit (lsb) first",
        "--z85": "ascii85-like encoding (ZeroMQ spec:32/Z85); input length must be a multiple of 4 when encoding, of 5 when decoding",
      });
      for (const k of ["base64", "base64url", "base58", "base32", "base32hex", "base16", "base2msbf", "base2lsbf", "z85"]) long[k] = k;
    }
    const desc = fixed ? (fixed === "base64" ? "Base64" : "Base32") + " encode or decode FILE, or standard input, to standard output." : "basenc encode or decode FILE, or standard input, to standard output.";
    reg(name, {
      summary: fixed ? fixed + " encode/decode data and print to standard output" : "Encode/decode data and print to standard output",
      usage: name + " [OPTION]... [FILE]",
      description: [desc, "With no FILE, or when FILE is -, read standard input.", "When decoding, the input may contain newlines in addition to the bytes of the formal alphabet. Use --ignore-garbage to attempt to recover from any other non-alphabet bytes in the encoded stream."],
      examples: fixed === "base64" ? [["echo hello | base64", "encode text"], ["echo aGVsbG8K | base64 -d", "decode it again"], ["base64 -w 0 photos/cat.jpg", "encode a file on one line"]] :
        fixed ? [["echo hello | base32", "encode text"], ["echo NBSWY3DPBI====== | base32 -d", "decode it"]] :
          [["echo hi | basenc --base16", "hex encoding"], ["echo hi | basenc --base2msbf", "show the bits"]],
      seeAlso: fixed === "base64" ? ["base32", "basenc", "od"] : ["base64", "basenc", "od"],
      flags,
      fn(ctx) {
        const r = ctx.getopt({ short: "diw:", long });
        if (r.error) return ctx.usage(r.error);
        let wrap = 76, enc = fixed || null;
        for (const [k, v] of r.order) {
          if (k === "w") {
            if (!/^\d+$/.test(v)) { ctx.err(name + ": invalid wrap size: " + lq(v) + "\n"); return 1; }
            wrap = BigInt(v) > I64MAX ? 0 : Number(v);
          } else if (k.length > 1) enc = k;
        }
        if (!enc) return ctx.usage("missing encoding type");
        if (r.rest.length > 1) return ctx.usage("extra operand " + lq(r.rest[1]));
        const f = r.rest[0] || "-";
        let data;
        try { data = opener(ctx)(f); } catch (e) {
          if (!isFsErr(e)) throw e;
          ctx.err(name + ": " + qf(f) + ": " + errMsg(e) + "\n");
          return 1;
        }
        if (r.opts.d) {
          const text = toBytes(data);
          let res;
          if (ENC[enc]) res = decodeBits(text, ENC[enc], r.opts.i);
          else if (enc === "base58") res = b58dec(r.opts.i ? text.split("").filter((c) => B58.indexOf(c) >= 0).join("") : text);
          else if (enc === "z85") res = z85dec(r.opts.i ? text.split("").filter((c) => Z85.indexOf(c) >= 0).join("") : text);
          else res = base2dec(r.opts.i ? text.replace(/[^01]/g, "") : text, enc === "base2msbf");
          ctx.out(fromBytes(res.out));
          if (!res.ok) { ctx.err(name + ": invalid input\n"); return 1; }
          return 0;
        }
        const a = u8(data);
        let s;
        if (ENC[enc]) s = encodeBits(a, ENC[enc]);
        else if (enc === "base58") s = b58enc(a);
        else if (enc === "z85") {
          if (a.length % 4) { ctx.err(name + ": invalid input (length must be multiple of 4 characters)\n"); return 1; }
          s = z85enc(a);
        } else s = base2(a, enc === "base2msbf");
        ctx.out(wrap ? wrapText(s, wrap) : s);
        return 0;
      },
    });
  }
  encoderCmd("base64", "base64");
  encoderCmd("base32", "base32");
  encoderCmd("basenc", null);

  /* ---------------------------------------------------------------- */
  /* fold                                                               */
  /* ---------------------------------------------------------------- */
  reg("fold", {
    summary: "wrap each input line to fit in specified width",
    usage: "fold [OPTION]... [FILE]...",
    description: "Wrap input lines in each FILE, writing to standard output. With no FILE, or when FILE is -, read standard input.",
    examples: [["fold -w 40 notes.txt", "cut lines at 40 columns"], ["fold -s -w 30 poem.txt", "break at spaces instead of inside words"]],
    seeAlso: ["fmt", "pr", "cut"],
    flags: {
      "-b": "count bytes rather than columns", "--bytes": "count bytes rather than columns",
      "-c": "count characters rather than columns", "--characters": "count characters rather than columns",
      "-s": "break after blanks, or in words greater than WIDTH", "--spaces": "break after blanks, or in words greater than WIDTH",
      "-w": "use WIDTH columns instead of 80", "--width": "use WIDTH columns instead of 80",
    },
    fn(ctx) {
      let endOpts = false;
      const args = ctx.args.map((a, i) => {
        if (a === "--") endOpts = true;
        const prev = ctx.args[i - 1];
        return !endOpts && /^-\d+$/.test(a) && prev !== "-w" && prev !== "--width" ? "-w" + a.slice(1) : a;
      });
      const r = G.getopt(args, { short: "bcsw:", long: { bytes: "b", characters: "c", spaces: "s", width: "w" } });
      if (r.error) return ctx.usage(r.error);
      let width = 80;
      if (r.opts.w != null) {
        if (!/^\d+$/.test(r.opts.w)) { ctx.err("fold: invalid number of columns: " + lq(r.opts.w) + "\n"); return 1; }
        if (Number(r.opts.w) < 1 || BigInt(r.opts.w) > M64 - 9n) { ctx.err("fold: invalid number of columns: " + lq(r.opts.w) + ": Numerical result out of range\n"); return 1; }
        width = Number(r.opts.w);
      }
      const mode = r.opts.b ? "b" : r.opts.c ? "c" : "col";
      const brk = !!r.opts.s;
      const files = r.rest.length ? r.rest : ["-"];
      const read = opener(ctx);
      let st = 0;
      const adj = (col, ch) => {
        if (mode === "b") return col + G.utf8ToBytes(ch).length;
        if (mode === "c") return col + 1;
        if (ch === "\b") return col > 0 ? col - 1 : 0;
        if (ch === "\r") return 0;
        if (ch === "\t") return col + 8 - (col % 8);
        return col + wcw(ch.codePointAt(0));
      };
      for (const f of files) {
        let data;
        try { data = read(f); } catch (e) {
          if (!isFsErr(e)) throw e;
          ctx.err("fold: " + qf(f) + ": " + errMsg(e) + "\n");
          st = 1;
          continue;
        }
        const chars = Array.from(toText(data));
        let out = "", line = [], col = 0;
        for (let i = 0; i < chars.length; i++) {
          const c = chars[i];
          if (c === "\n") { out += line.join("") + "\n"; line = []; col = 0; continue; }
          for (;;) {
            col = adj(col, c);
            if (col > width) {
              if (brk) {
                let k = line.length - 1;
                while (k >= 0 && line[k] !== " " && line[k] !== "\t") k--;
                if (k >= 0) {
                  out += line.slice(0, k + 1).join("") + "\n";
                  line = line.slice(k + 1);
                  col = 0;
                  for (const x of line) col = adj(col, x);
                  continue;
                }
              }
              if (line.length === 0) { line.push(c); break; }
              out += line.join("") + "\n";
              line = [];
              col = 0;
              continue;
            }
            line.push(c);
            break;
          }
        }
        out += line.join("");
        ctx.out(out);
      }
      return st;
    },
  });

  /* ---------------------------------------------------------------- */
  /* fmt (a port of GNU fmt's paragraph filling)                        */
  /* ---------------------------------------------------------------- */
  function fmtText(input, o) {
    const TABWIDTH = 8, MAXCHARS = 5000, MAXWORDS = 1000, DEF_INDENT = 3;
    const SHORT_COST = (n) => 100 * n * n, RAGGED_COST = (n) => SHORT_COST(n) / 2, LINE_COST = 4900;
    const WIDOW_COST = (n) => Math.floor(40000 / (n + 2)), ORPHAN_COST = (n) => Math.floor(22500 / (n + 2));
    const SENTENCE_BONUS = 2500, NOBREAK_COST = 360000, PAREN_BONUS = 1600, PUNCT_BONUS = 1600;
    const { crown, tagged, split, uniform, maxWidth, goalWidth } = o;
    const prefix = o.prefix, prefixLen = o.prefixLength, prefixFull = o.prefixFull, prefixLead = o.prefixLead;
    let pos = 0;
    const EOF = null;
    const getc = () => (pos < input.length ? input[pos++] : EOF);
    let out = "", outCol = 0, tabs = false;
    let inCol = 0, nextPrefixIndent = 0, prefixIndent = 0, firstIndent = 0, otherIndent = 0, lastLineLength = 0;
    let words = [], nchars = 0, nextChar = EOF;
    const isspace = (c) => c === " " || c === "\t" || c === "\n" || c === "\v" || c === "\f" || c === "\r";
    const putSpace = (space) => {
      const target = outCol + space;
      if (tabs) {
        const tabTarget = Math.floor(target / TABWIDTH) * TABWIDTH;
        if (outCol + 1 < tabTarget) while (outCol < tabTarget) { out += "\t"; outCol = (Math.floor(outCol / TABWIDTH) + 1) * TABWIDTH; }
      }
      while (outCol < target) { out += " "; outCol++; }
    };
    const getSpace = (c) => {
      for (;;) {
        if (c === " ") inCol++;
        else if (c === "\t") { tabs = true; inCol = (Math.floor(inCol / TABWIDTH) + 1) * TABWIDTH; } else return c;
        c = getc();
      }
    };
    const getPrefix = () => {
      inCol = 0;
      let c = getSpace(getc());
      if (prefixLen === 0) nextPrefixIndent = prefixLead < inCol ? prefixLead : inCol;
      else {
        nextPrefixIndent = inCol;
        for (const pc of prefix) {
          if (c !== pc) return c;
          inCol++;
          c = getc();
        }
        c = getSpace(c);
      }
      return c;
    };
    const copyRest = (c) => {
      outCol = 0;
      if (inCol > nextPrefixIndent || (c !== "\n" && c !== EOF)) {
        putSpace(nextPrefixIndent);
        for (let k = 0; outCol !== inCol && k < prefix.length; outCol++) out += prefix[k++];
        if (c !== EOF && c !== "\n") putSpace(inCol - outCol);
        if (c === EOF && inCol >= nextPrefixIndent + prefixLen) out += "\n";
      }
      while (c !== "\n" && c !== EOF) { out += c; c = getc(); }
      return c;
    };
    const samePara = (c) => nextPrefixIndent === prefixIndent && inCol >= nextPrefixIndent + prefixFull && c !== "\n" && c !== EOF;
    const setOtherIndent = (same) => {
      if (split) otherIndent = firstIndent;
      else if (crown) otherIndent = same ? inCol : firstIndent;
      else if (tagged) {
        if (same && inCol !== firstIndent) otherIndent = inCol;
        else if (otherIndent === firstIndent) otherIndent = firstIndent === 0 ? DEF_INDENT : 0;
      } else otherIndent = firstIndent;
    };
    const checkPunct = (w) => {
      const t = w.text;
      w.paren = "(['`\"".indexOf(t[0]) >= 0;
      w.punct = /[!-\/:-@\[-`{-~]/.test(t[t.length - 1]);
      let k = t.length - 1;
      while (k > 0 && ")]'\"".indexOf(t[k]) >= 0) k--;
      w.period = ".?!".indexOf(t[k]) >= 0;
    };
    const baseCost = (i) => {
      let cost = LINE_COST;
      const w = words[i];
      if (i > 0) {
        const p = words[i - 1];
        if (p.period) { if (p.final) cost -= SENTENCE_BONUS; else cost += NOBREAK_COST; }
        else if (p.punct) cost -= PUNCT_BONUS;
        else if (i > 1 && words[i - 2].final) cost += WIDOW_COST(p.length);
      }
      if (w.paren) cost -= PAREN_BONUS;
      else if (w.final) cost += ORPHAN_COST(w.length);
      return cost;
    };
    const fmtParagraph = () => {
      const limit = words.length;
      const sentinel = { length: maxWidth, best_cost: 0, space: 0 };
      words.push(sentinel);
      const lineCost = (next, len) => {
        if (next === limit) return 0;
        let n = goalWidth - len;
        let cost = SHORT_COST(n);
        if (words[next].next_break !== limit) { n = len - words[next].line_length; cost += RAGGED_COST(n); }
        return cost;
      };
      for (let start = limit - 1; start >= 0; start--) {
        let best = Infinity;
        let len = start === 0 ? firstIndent : otherIndent;
        let w = start;
        len += words[w].length;
        do {
          w++;
          let wcost = lineCost(w, len) + words[w].best_cost;
          if (start === 0 && lastLineLength > 0) wcost += RAGGED_COST(len - lastLineLength);
          if (wcost < best) { best = wcost; words[start].next_break = w; words[start].line_length = len; }
          if (w === limit) break;
          len += words[w - 1].space + words[w].length;
        } while (len <= maxWidth);
        words[start].best_cost = best + baseCost(start);
      }
      words.pop();
    };
    const putLine = (i, indent) => {
      outCol = 0;
      putSpace(prefixIndent);
      out += prefix.slice(0, prefixLen);
      outCol += prefixLen;
      putSpace(indent - outCol);
      const end = words[i].next_break - 1;
      for (; i !== end; i++) { out += words[i].text; outCol += words[i].length; putSpace(words[i].space); }
      out += words[i].text;
      outCol += words[i].length;
      lastLineLength = outCol;
      out += "\n";
    };
    const putParagraph = (finish) => {
      putLine(0, firstIndent);
      for (let w = words[0].next_break; w !== finish; w = words[w].next_break) putLine(w, otherIndent);
    };
    const flushParagraph = () => {
      if (words.length === 0) return;
      fmtParagraph();
      const limit = words.length;
      let split = limit, bestBreak = Infinity;
      for (let w = words[0].next_break; w !== limit; w = words[w].next_break) {
        const nb = words[w].next_break;
        const nbCost = nb === limit ? 0 : words[nb].best_cost;
        if (words[w].best_cost - nbCost < bestBreak) { split = w; bestBreak = words[w].best_cost - nbCost; }
        bestBreak += LINE_COST;
      }
      putParagraph(split);
      words = words.slice(split);
      nchars = words.reduce((a, w) => a + w.length, 0);
    };
    const getLine = (c) => {
      do {
        let text = "";
        do {
          if (nchars === MAXCHARS) { setOtherIndent(true); flushParagraph(); }
          text += c;
          nchars++;
          c = getc();
        } while (c !== EOF && !isspace(c));
        const w = { text, length: text.length };
        inCol += w.length;
        checkPunct(w);
        const start = inCol;
        c = getSpace(c);
        w.space = inCol - start;
        w.final = c === EOF || (w.period && (c === "\n" || w.space > 1));
        if (c === "\n" || c === EOF || uniform) w.space = w.final ? 2 : 1;
        words.push(w);
        if (words.length === MAXWORDS - 2) { setOtherIndent(true); flushParagraph(); }
      } while (c !== "\n" && c !== EOF);
      return getPrefix();
    };
    const getParagraph = () => {
      lastLineLength = 0;
      let c = nextChar;
      while (c === "\n" || c === EOF || nextPrefixIndent < prefixLead || inCol < nextPrefixIndent + prefixFull) {
        c = copyRest(c);
        if (c === EOF) { nextChar = EOF; return false; }
        out += "\n";
        c = getPrefix();
      }
      prefixIndent = nextPrefixIndent;
      firstIndent = inCol;
      words = [];
      nchars = 0;
      c = getLine(c);
      setOtherIndent(samePara(c));
      if (split) { /* one line per paragraph */ } else if (crown) {
        if (samePara(c)) do { c = getLine(c); } while (samePara(c) && inCol === otherIndent);
      } else if (tagged) {
        if (samePara(c) && inCol !== firstIndent) do { c = getLine(c); } while (samePara(c) && inCol === otherIndent);
      } else while (samePara(c) && inCol === otherIndent) c = getLine(c);
      words[words.length - 1].period = words[words.length - 1].final = true;
      nextChar = c;
      return true;
    };
    otherIndent = 0;
    nextChar = getPrefix();
    while (getParagraph()) { fmtParagraph(); putParagraph(words.length); }
    return out;
  }
  reg("fmt", {
    summary: "simple optimal text formatter",
    usage: "fmt [-WIDTH] [OPTION]... [FILE]...",
    description: [
      "Reformat each paragraph in the FILE(s), writing to standard output. The option -WIDTH is an abbreviated form of --width=DIGITS.",
      "With no FILE, or when FILE is -, read standard input.",
    ],
    examples: [["fmt -w 40 poem.txt", "refill paragraphs to 40 columns"], ["fmt -u notes.txt", "one space between words, two after sentences"]],
    seeAlso: ["fold", "pr", "par"],
    flags: {
      "-c": "preserve indentation of first two lines", "--crown-margin": "preserve indentation of first two lines",
      "-p": "reformat only lines beginning with STRING, reattaching the prefix to reformatted lines", "--prefix": "reformat only lines beginning with STRING, reattaching the prefix to reformatted lines",
      "-s": "split long lines, but do not refill", "--split-only": "split long lines, but do not refill",
      "-t": "indentation of first line different from second", "--tagged-paragraph": "indentation of first line different from second",
      "-u": "one space between words, two after sentences", "--uniform-spacing": "one space between words, two after sentences",
      "-w": "maximum line width (default of 75 columns)", "--width": "maximum line width (default of 75 columns)",
      "-g": "goal width (default of 93% of width)", "--goal": "goal width (default of 93% of width)",
    },
    fn(ctx) {
      let args = ctx.args.slice(), widthOpt = null;
      if (args.length && /^-\d/.test(args[0])) { widthOpt = args[0].slice(1); args = args.slice(1); }
      for (let i = 0; i < args.length; i++) {
        const a = args[i];
        if (a === "--") break;
        if (/^(-[a-z]*[wgp]|--(w|wi|wid|widt|width|g|go|goa|goal|p|pr|pre|pref|prefi|prefix))$/.test(a)) { i++; continue; }
        if (/^-[a-z]*\d/.test(a) && !/^-[a-z]*[wgp]/.test(a)) {
          const d = /\d/.exec(a)[0];
          ctx.err("fmt: invalid option -- " + d + "; -WIDTH is recognized only when it is the first\noption; use -w N instead\n");
          return ctx.usage("");
        }
      }
      const r = G.getopt(args, { short: "cstuw:p:g:", long: { "crown-margin": "c", prefix: "p", "split-only": "s", "tagged-paragraph": "t", "uniform-spacing": "u", width: "w", goal: "g" } });
      if (r.error) return ctx.usage(r.error);
      if (r.opts.w != null) widthOpt = r.opts.w;
      let maxWidth = 75, goalWidth;
      if (widthOpt != null) {
        if (!/^\d+$/.test(widthOpt)) { ctx.err("fmt: invalid width: " + lq(widthOpt) + "\n"); return 1; }
        if (Number(widthOpt) > 2500) { ctx.err("fmt: invalid width: " + lq(widthOpt) + ": Numerical result out of range\n"); return 1; }
        maxWidth = Number(widthOpt);
      }
      if (r.opts.g != null) {
        if (!/^\d+$/.test(r.opts.g)) { ctx.err("fmt: invalid width: " + lq(r.opts.g) + "\n"); return 1; }
        if (Number(r.opts.g) > maxWidth) { ctx.err("fmt: invalid width: " + lq(r.opts.g) + ": Value too large for defined data type\n"); return 1; }
        goalWidth = Number(r.opts.g);
        if (widthOpt == null) maxWidth = goalWidth + 10;
      } else goalWidth = Math.floor(maxWidth * (2 * (100 - 7) + 1) / 200);
      let prefix = "", prefixLead = 0, prefixFull = 0, prefixLength = 0;
      if (r.opts.p != null) {
        let p = r.opts.p;
        while (p[0] === " ") { prefixLead++; p = p.slice(1); }
        prefixFull = p.length;
        prefix = p.replace(/ +$/, "");
        prefixLength = prefix.length;
      }
      const o = { crown: !!r.opts.c, tagged: !!r.opts.t, split: !!r.opts.s, uniform: !!r.opts.u, maxWidth, goalWidth, prefix, prefixLength, prefixFull, prefixLead };
      const files = r.rest.length ? r.rest : ["-"];
      const read = opener(ctx);
      let st = 0;
      for (const f of files) {
        let data;
        try { data = read(f); } catch (e) {
          if (!isFsErr(e)) throw e;
          ctx.err("fmt: " + (e.code === "EISDIR" ? qf(f) + ": read error" : "cannot open " + qa(f) + " for reading") + ": " + errMsg(e) + "\n");
          st = 1;
          continue;
        }
        ctx.out(fromBytes(fmtText(toBytes(data), o)));
      }
      return st;
    },
  });

  /* ---------------------------------------------------------------- */
  /* pr (a port of GNU pr's page and column logic)                      */
  /* ---------------------------------------------------------------- */
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  function strftimeUTC(fmt, ms) {
    const d = new Date(ms);
    const p2 = (n) => String(n).padStart(2, "0");
    return fmt.replace(/%([%a-zA-Z])/g, (m, c) => {
      switch (c) {
        case "Y": return String(d.getUTCFullYear());
        case "y": return p2(d.getUTCFullYear() % 100);
        case "m": return p2(d.getUTCMonth() + 1);
        case "d": return p2(d.getUTCDate());
        case "e": return String(d.getUTCDate()).padStart(2, " ");
        case "H": return p2(d.getUTCHours());
        case "I": return p2(((d.getUTCHours() + 11) % 12) + 1);
        case "M": return p2(d.getUTCMinutes());
        case "S": return p2(d.getUTCSeconds());
        case "p": return d.getUTCHours() < 12 ? "AM" : "PM";
        case "b": case "h": return MONTHS[d.getUTCMonth()];
        case "B": return ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][d.getUTCMonth()];
        case "a": return DAYS[d.getUTCDay()];
        case "A": return ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][d.getUTCDay()];
        case "j": { const s = Date.UTC(d.getUTCFullYear(), 0, 1); return String(Math.floor((ms - s) / 86400000) + 1).padStart(3, "0"); }
        case "F": return d.getUTCFullYear() + "-" + p2(d.getUTCMonth() + 1) + "-" + p2(d.getUTCDate());
        case "T": return p2(d.getUTCHours()) + ":" + p2(d.getUTCMinutes()) + ":" + p2(d.getUTCSeconds());
        case "R": return p2(d.getUTCHours()) + ":" + p2(d.getUTCMinutes());
        case "D": return p2(d.getUTCMonth() + 1) + "/" + p2(d.getUTCDate()) + "/" + p2(d.getUTCFullYear() % 100);
        case "Z": return "UTC";
        case "z": return "+0000";
        case "s": return String(Math.floor(ms / 1000));
        case "n": return "\n";
        case "t": return "\t";
        case "%": return "%";
        default: return m;
      }
    });
  }
  G.strftimeUTC = G.strftimeUTC || strftimeUTC;

  function prRun(ctx, O, names) {
    // O: parsed options. names: files for this run (one, or all with -m)
    let out = "";
    const OPEN = 0, FF_FOUND = 1, ON_HOLD = 2, CLOSED = 3;
    const parallel = O.parallel;
    let columns = O.columns;
    let storing = O.storing, balance = O.balance;
    let extremities = O.extremities, keepFF = O.keepFF;
    let colSep = O.colSep, colSepLen = O.colSep.length, useColSep = O.useColSep;
    let truncate = O.truncate, untabify = O.untabify, tabifyOut = O.tabify;
    const joinLines = O.join;
    const charsPerLine = O.width;
    const margin = O.margin;
    const numbered = O.numbered, numSep = O.numSep, numDigits = O.numDigits;
    let linesPerPage = O.length;
    const headerLines = 5, footerLines = 5;
    let linesPerBody = linesPerPage - headerLines - footerLines;
    if (linesPerBody <= 0) { extremities = false; keepFF = true; }
    if (!extremities) linesPerBody = linesPerPage;
    if (O.double) linesPerBody = Math.floor(linesPerBody / 2);
    if (parallel) columns = names.length;
    if (storing) balance = true;
    if (columns > 1) {
      if (!useColSep) { colSep = joinLines ? "\t" : " "; colSepLen = 1; useColSep = true; }
      else if (!joinLines && colSepLen === 1 && colSep === "\t") colSep = " ";
      truncate = true;
      if (!(colSepLen === 1 && colSep === "\t")) untabify = true; // input tabs are kept only with a TAB separator
      tabifyOut = true;
    } else storing = false;
    if (joinLines) truncate = false;
    let numberWidth = 0, usedByNumber = 0;
    if (numbered) {
      numberWidth = numSep === "\t" ? numDigits + (8 - (numDigits % 8)) : numDigits + 1;
      if (parallel) usedByNumber = numberWidth;
    }
    const charsPerColumn = Math.floor((charsPerLine - usedByNumber - (columns - 1) * colSepLen) / columns);
    if (charsPerColumn < 1) { ctx.err("pr: page width too narrow\n"); return null; }
    const inTab = O.inTabChar, inTabW = O.inTabWidth, outTab = O.outTabChar, outTabW = O.outTabWidth;
    const posAfterTab = (w, h) => h + (w - (h % w));
    // file opening
    let filesReady = 0, failed = false;
    const cols = [];
    const openFile = (name) => {
      try {
        const data = toBytes(name === "-" ? ctx.stdin : ctx.fs.read(name));
        filesReady++;
        return { data, pos: 0, name };
      } catch (e) {
        if (!isFsErr(e)) throw e;
        failed = true;
        if (!O.ignoreFailed) ctx.err("pr: " + qf(name) + ": " + errMsg(e) + "\n");
        return null;
      }
    };
    if (parallel) {
      for (const n of names) {
        const fp = openFile(n);
        cols.push({ fp, status: fp ? OPEN : CLOSED, name: n, lines_stored: 0, lines_to_print: 0 });
      }
      if (!filesReady) return { out: "", failed };
    } else {
      const fp = openFile(names[0]);
      if (!fp) return { out: "", failed };
      for (let i = 0; i < columns; i++) cols.push({ fp, status: OPEN, name: names[0], lines_stored: 0, lines_to_print: 0 });
    }
    // header text
    let dateMs = ctx.now();
    if (!parallel && names[0] !== "-") { try { dateMs = ctx.fs.stat(names[0]).mtime; } catch (e) { if (!isFsErr(e)) throw e; } }
    const dateText = strftimeUTC(O.dateFormat, dateMs);
    const fileText = O.header != null ? O.header : parallel ? "" : names[0] === "-" ? "" : names[0];
    const headerAvail = charsPerLine - Array.from(dateText).length - Array.from(fileText).length;
    // buffers for stored columns
    let buff = [], lineVector = [], endVector = [];
    // output state
    let outPos = 0, spacesNP = 0, sepsNP = 0, paddingNP = 0, inPos = 0;
    let padVert = false, printHeader = false, printFF = false, emptyLine = true, ffOnly = false, alignEmpty = false;
    let pageNumber = 1, lineNumber = O.firstLine;
    // flush whole lines once in a while, so a huge page (-l 1000000000) meets the
    // output cap (GNUSH.SIGPIPE) instead of filling memory
    const putc = (c) => {
      out += c;
      if (out.length > 65536) {
        let k = out.lastIndexOf("\n");
        if (k < 0) k = out.search(/[\x00-\x7f][^\x00-\x7f]*$/); // no newline: cut after the last ASCII byte
        if (k >= 0) { ctx.out(fromBytes(out.slice(0, k + 1))); out = out.slice(k + 1); }
      }
    };
    const getc = (p) => (p.fp.pos < p.fp.data.length ? p.fp.data[p.fp.pos++] : null);
    const ungetc = (p) => { p.fp.pos--; };
    const printWhite = () => {
      let hOld = outPos;
      const goal = hOld + spacesNP;
      let hNext;
      while (goal - hOld > 1 && (hNext = posAfterTab(outTabW, hOld)) <= goal) { putc(outTab); hOld = hNext; }
      while (++hOld <= goal) putc(" ");
      outPos = goal;
      spacesNP = 0;
    };
    const padAcross = (position) => {
      let h = outPos;
      if (tabifyOut) spacesNP = position - outPos;
      else { while (++h <= position) putc(" "); outPos = position; }
    };
    const printSep = () => {
      if (sepsNP <= 0) { if (spacesNP > 0) printWhite(); return; }
      for (; sepsNP > 0; --sepsNP) {
        for (let k = 0; k < colSepLen; k++) {
          const c = colSep[k];
          if (c === " ") spacesNP++;
          else { if (spacesNP > 0) printWhite(); putc(c); ++outPos; }
        }
        if (spacesNP > 0) printWhite();
      }
    };
    const isprint = (c) => { const k = c.charCodeAt(0); return k >= 32 && k < 127; };
    const printChar = (c) => {
      if (tabifyOut) {
        if (c === " ") { ++spacesNP; return; }
        if (spacesNP > 0) printWhite();
        if (!isprint(c)) { if (c === "\b") --outPos; } else ++outPos;
      }
      putc(c);
    };
    const storeChar = (c) => { buff.push(c); };
    const charToClump = (c) => {
      // returns array of chars; updates inPos
      let clump, width;
      const uc = c.charCodeAt(0);
      if (c === inTab || c === "\t") {
        const w = c === inTab ? inTabW : 8;
        width = w - (inPos % w);
        clump = untabify ? Array(width).fill(" ") : [c];
      } else if (!isprint(c)) {
        if (O.esc) { width = 4; clump = ("\\" + uc.toString(8).padStart(3, "0")).split(""); }
        else if (O.cntrl) {
          if (uc < 128) { width = 2; clump = ["^", String.fromCharCode(uc ^ 64)]; }
          else { width = 4; clump = ("\\" + uc.toString(8).padStart(3, "0")).split(""); }
        } else if (c === "\b") { width = -1; clump = [c]; }
        else { width = 0; clump = [c]; }
      } else { width = 1; clump = [c]; }
      if (width < 0 && inPos === 0) { clump = []; inPos = 0; }
      else if (width < 0 && inPos <= -width) inPos = 0;
      else inPos += width;
      return clump;
    };
    const header = () => {
      const pageText = "Page " + pageNumber;
      let avail = Math.max(0, headerAvail - pageText.length);
      const lhs = avail >> 1, rhs = avail - lhs;
      outPos = 0;
      padAcross(margin);
      printWhite();
      const sp = (n) => { for (; n > 0; n -= 65536) putc(" ".repeat(Math.min(n, 65536))); };
      putc("\n\n"); sp(margin); putc(dateText); sp(Math.max(1, lhs)); putc(fileText); sp(Math.max(1, rhs)); putc(pageText + "\n\n\n");
      printHeader = false;
      outPos = 0;
    };
    const closeFile = (p) => {
      if (p.status === CLOSED) return;
      if (!parallel) { for (const q of cols) { q.status = CLOSED; if (q.lines_stored === 0) q.lines_to_print = 0; } }
      else { p.status = CLOSED; p.lines_to_print = 0; }
      --filesReady;
    };
    const holdFile = (p) => {
      if (!parallel) for (const q of cols) q.status = storing ? FF_FOUND : ON_HOLD;
      else p.status = ON_HOLD;
      p.lines_to_print = 0;
    };
    const resetStatus = () => {
      for (const p of cols) if (p.status === ON_HOLD) { p.status = OPEN; filesReady++; }
      if (storing) filesReady = cols[0].status === CLOSED ? 0 : 1;
    };
    const colsReady = () => {
      let n = 0;
      for (const q of cols) if (q.status === OPEN || q.status === FF_FOUND || (storing && q.lines_stored > 0 && q.lines_to_print > 0)) n++;
      return n;
    };
    const addLineNumber = (p) => {
      let s = String(lineNumber).padStart(numDigits);
      s = s.slice(s.length - numDigits);
      lineNumber++;
      for (const ch of s) p.char_func(ch);
      if (columns > 1) {
        if (numSep === "\t") for (let i = numberWidth - numDigits; i > 0; i--) p.char_func(" ");
        else p.char_func(numSep);
      } else {
        p.char_func(numSep);
        if (numSep === "\t") outPos = posAfterTab(outTabW, outPos);
      }
      if (truncate && !parallel) inPos += numberWidth;
    };
    const alignColumn = (p) => {
      paddingNP = p.start_position;
      if (colSepLen < paddingNP) { padAcross(paddingNP - colSepLen); paddingNP = 0; }
      if (useColSep) printSep();
      if (p.numbered) addLineNumber(p);
    };
    const readRestOfLine = (p) => {
      let c;
      while ((c = getc(p)) !== "\n") {
        if (c === "\f") { if ((c = getc(p)) !== "\n" && c !== null) ungetc(p); if (keepFF) printFF = true; holdFile(p); break; }
        else if (c === null) { closeFile(p); break; }
      }
    };
    const readLine = (p) => {
      let c = getc(p);
      let lastIn = inPos;
      if (c === "\f" && p.full_page_printed) { if ((c = getc(p)) === "\n") c = getc(p); }
      p.full_page_printed = false;
      let clump = null;
      switch (c) {
        case "\f":
          if ((c = getc(p)) !== "\n" && c !== null) ungetc(p);
          ffOnly = true;
          if (printHeader && !storing) { padVert = true; header(); } else if (keepFF) printFF = true;
          holdFile(p);
          return true;
        case null: closeFile(p); return true;
        case "\n": break;
        default: clump = charToClump(c);
      }
      if (truncate && inPos > charsPerColumn) { inPos = lastIn; return false; }
      if (p.char_func !== storeChar) {
        padVert = true;
        if (printHeader && !storing) header();
        if (parallel && alignEmpty) {
          const k = sepsNP;
          sepsNP = 0;
          for (let j = 0; j < k; j++) { alignColumn(cols[j]); sepsNP += 1; }
          paddingNP = p.start_position;
          spacesNP = truncate ? charsPerColumn : 0;
          alignEmpty = false;
        }
        if (paddingNP - colSepLen > 0) { padAcross(paddingNP - colSepLen); paddingNP = 0; }
        if (useColSep) printSep();
      }
      if (p.numbered) addLineNumber(p);
      emptyLine = false;
      if (c === "\n") return true;
      for (const ch of clump) p.char_func(ch);
      for (;;) {
        c = getc(p);
        if (c === "\n") return true;
        if (c === "\f") { if ((c = getc(p)) !== "\n" && c !== null) ungetc(p); if (keepFF) printFF = true; holdFile(p); return true; }
        if (c === null) { closeFile(p); return true; }
        lastIn = inPos;
        clump = charToClump(c);
        if (truncate && inPos > charsPerColumn) { inPos = lastIn; return false; }
        for (const ch of clump) p.char_func(ch);
      }
    };
    const printStored = (p) => {
      const line = p.current_line++;
      const first = lineVector[line], last = lineVector[line + 1];
      padVert = true;
      if (printHeader) header();
      if (p.status === FF_FOUND) {
        for (const q of cols) q.status = ON_HOLD;
        if (cols[0].lines_to_print <= 0) { if (!extremities) padVert = false; return true; }
      }
      if (paddingNP - colSepLen > 0) { padAcross(paddingNP - colSepLen); paddingNP = 0; }
      if (useColSep) printSep();
      for (let k = first; k < last; k++) printChar(buff[k]);
      if (spacesNP === 0) {
        outPos = p.start_position + endVector[line];
        if (p.start_position - colSepLen === margin) outPos -= colSepLen;
      }
      return true;
    };
    // init_funcs
    {
      let h = margin, hNext;
      if (!truncate) hNext = 0;
      else hNext = parallel && numbered ? h + charsPerColumn + numberWidth : h + charsPerColumn;
      h = h + colSepLen;
      let i = 0;
      for (; i < columns - 1; i++) {
        const p = cols[i];
        if (storing) { p.char_func = storeChar; p.print_func = printStored; } else { p.char_func = printChar; p.print_func = readLine; }
        p.numbered = numbered && (!parallel || i === 0);
        p.start_position = h;
        if (!truncate) { h = 0; hNext = 0; } else { h = hNext + colSepLen; hNext = h + charsPerColumn; }
      }
      const p = cols[i];
      if (storing && balance) { p.char_func = storeChar; p.print_func = printStored; } else { p.char_func = printChar; p.print_func = readLine; }
      p.numbered = numbered && (!parallel || i === 0);
      p.start_position = h;
    }
    const storeColumns = () => {
      let line = 0, buffStart = 0;
      buff = []; lineVector = []; endVector = [];
      const lastCol = balance ? columns : columns - 1;
      for (let i = 0; i < lastCol; i++) cols[i].lines_stored = 0;
      for (let i = 0; i < lastCol && filesReady; i++) {
        const p = cols[i];
        p.current_line = line;
        for (let j = linesPerBody; j && filesReady; --j) {
          if (p.status === OPEN) {
            inPos = 0;
            if (!readLine(p)) readRestOfLine(p);
            if (p.status === OPEN || buffStart !== buff.length) {
              ++p.lines_stored;
              lineVector[line] = buffStart;
              endVector[line++] = inPos;
              buffStart = buff.length;
            }
          }
        }
      }
      lineVector[line] = buffStart;
      if (balance) {
        let firstLine = 0;
        for (let i = 0; i < columns; i++) {
          let lines = Math.floor(line / columns);
          if (i + 1 <= line % columns) ++lines;
          cols[i].lines_stored = lines;
          cols[i].current_line = firstLine;
          firstLine += lines;
        }
      }
    };
    const initPage = () => {
      if (storing) {
        storeColumns();
        for (let j = 0; j < columns - 1; j++) cols[j].lines_to_print = cols[j].lines_stored;
        const p = cols[columns - 1];
        if (balance) p.lines_to_print = p.lines_stored;
        else p.lines_to_print = p.status === OPEN ? linesPerBody : 0;
      } else for (const p of cols) p.lines_to_print = p.status !== CLOSED ? linesPerBody : 0;
    };
    const padDown = (n) => { if (O.formFeed) putc("\f"); else for (let i = 0; i < n; i++) putc("\n"); };
    const printPage = () => {
      initPage();
      if (colsReady() === 0) return false;
      if (extremities) printHeader = true;
      padVert = false;
      let pv = false;
      let left = linesPerBody;
      if (O.double) left *= 2;
      while (left > 0 && colsReady() > 0) {
        outPos = 0; spacesNP = 0; sepsNP = 0; padVert = false; alignEmpty = false; emptyLine = true;
        for (let j = 0; j < columns; j++) {
          const p = cols[j];
          inPos = 0;
          if (p.lines_to_print > 0 || p.status === FF_FOUND) {
            ffOnly = false;
            paddingNP = p.start_position;
            if (!p.print_func(p)) readRestOfLine(p);
            pv = pv || padVert;
            --p.lines_to_print;
            if (p.lines_to_print <= 0) { if (colsReady() === 0) break; }
            if (parallel && p.status !== OPEN) {
              if (emptyLine) alignEmpty = true;
              else if (p.status === CLOSED || (p.status === ON_HOLD && ffOnly)) alignColumn(p);
            }
          } else if (parallel) {
            if (emptyLine) alignEmpty = true; else alignColumn(p);
          }
          if (useColSep) ++sepsNP;
        }
        if (padVert) { putc("\n"); --left; }
        if (colsReady() === 0 && !extremities) break;
        if (O.double && pv) { putc("\n"); --left; }
      }
      if (left === 0) for (const p of cols) if (p.status === OPEN) p.full_page_printed = true;
      padVert = pv;
      if (padVert && extremities) padDown(left + footerLines);
      else if (keepFF && printFF) { putc("\f"); printFF = false; }
      if (O.lastPage < ++pageNumber) return false;
      resetStatus();
      return true;
    };
    // skip to the first page
    if (O.firstPage > 1) {
      const saveOut = out;
      for (let n = 1; n < O.firstPage; n++) {
        // read and discard one page worth of lines
        let lines = linesPerBody * (storing ? 1 : columns) * (storing ? columns : 1);
        let any = false;
        while (lines-- > 0) {
          const p = cols[0];
          if (p.status !== OPEN) break;
          let c;
          any = true;
          while ((c = getc(p)) !== "\n") { if (c === null) { closeFile(p); break; } if (c === "\f") { if ((c = getc(p)) !== "\n" && c !== null) ungetc(p); lines = 0; break; } }
        }
        if (!any || cols[0].status === CLOSED) {
          ctx.err("pr: starting page number " + O.firstPage + " exceeds page count " + n + "\n");
          return { out: saveOut, failed };
        }
        if (O.skipCount) lineNumber += linesPerBody * columns;
      }
      pageNumber = O.firstPage;
      out = saveOut;
    }
    while (printPage()) { /* pages */ }
    return { out, failed };
  }
  reg("pr", {
    summary: "convert text files for printing",
    usage: "pr [OPTION]... [FILE]...",
    description: [
      "Paginate or columnate FILE(s) for printing. With no FILE, or when FILE is -, read standard input.",
      "By default each page is 66 lines: a 5-line header with the date, the file name and the page number, 56 lines of text and a 5-line trailer.",
    ],
    examples: [["pr -t -3 words.txt", "print a list in three columns, no page header"], ["pr -h 'My notes' notes.txt", "custom page header"], ["pr -m -t fruit.txt numbers.txt", "two files side by side"]],
    seeAlso: ["column", "fmt", "nl"],
    flags: {
      "--pages": "begin [stop] printing with page FIRST_[LAST_]PAGE (also +FIRST_PAGE[:LAST_PAGE])",
      "--columns": "output COLS columns and print columns down, unless -a is used (also -COLS)",
      "-a": "print columns across rather than down, used together with -COLS", "--across": "print columns across rather than down, used together with -COLS",
      "-c": "use hat notation (^G) and octal backslash notation", "--show-control-chars": "use hat notation (^G) and octal backslash notation",
      "-d": "double space the output", "--double-space": "double space the output",
      "-D": "use FORMAT for the header date", "--date-format": "use FORMAT for the header date",
      "-e": "expand input CHARs (TABs) to tab WIDTH (8)", "--expand-tabs": "expand input CHARs (TABs) to tab WIDTH (8)",
      "-F": "use form feeds instead of newlines to separate pages", "-f": "use form feeds instead of newlines to separate pages", "--form-feed": "use form feeds instead of newlines to separate pages",
      "-h": "use a centered HEADER instead of filename in page header", "--header": "use a centered HEADER instead of filename in page header",
      "-i": "replace spaces with CHARs (TABs) to tab WIDTH (8)", "--output-tabs": "replace spaces with CHARs (TABs) to tab WIDTH (8)",
      "-J": "merge full lines, turns off -W line truncation, no column alignment", "--join-lines": "merge full lines, turns off -W line truncation, no column alignment",
      "-l": "set the page length to PAGE_LENGTH (66) lines", "--length": "set the page length to PAGE_LENGTH (66) lines",
      "-m": "print all files in parallel, one in each column", "--merge": "print all files in parallel, one in each column",
      "-n": "number lines, use DIGITS (5) digits, then SEP (TAB)", "--number-lines": "number lines, use DIGITS (5) digits, then SEP (TAB)",
      "-N": "start counting with NUMBER at 1st line of first page printed", "--first-line-number": "start counting with NUMBER at 1st line of first page printed",
      "-o": "offset each line with MARGIN (zero) spaces", "--indent": "offset each line with MARGIN (zero) spaces",
      "-r": "omit warning when a file cannot be opened", "--no-file-warnings": "omit warning when a file cannot be opened",
      "-s": "separate columns by a single character (default TAB)", "--separator": "separate columns by a single character (default TAB)",
      "-S": "separate columns by STRING", "--sep-string": "separate columns by STRING",
      "-t": "omit page headers and trailers", "--omit-header": "omit page headers and trailers",
      "-T": "omit page headers and trailers, eliminate any pagination by form feeds set in input files", "--omit-pagination": "omit page headers and trailers, eliminate any pagination by form feeds set in input files",
      "-v": "use octal backslash notation", "--show-nonprinting": "use octal backslash notation",
      "-w": "set page width to PAGE_WIDTH (72) characters for multiple text-column output only", "--width": "set page width to PAGE_WIDTH (72) characters for multiple text-column output only",
      "-W": "set page width to PAGE_WIDTH (72) characters always, truncate lines", "--page-width": "set page width to PAGE_WIDTH (72) characters always, truncate lines",
    },
    fn(ctx) {
      const r = ctx.getopt({
        short: "0123456789aD:cdFfe::h:i::Jl:mn::N:o:rs::S::tTvw:W:b",
        long: { pages: "pages:", columns: "columns:", across: "a", "show-control-chars": "c", "double-space": "d", "date-format": "D", "expand-tabs": "e::", "form-feed": "F", header: "h", "output-tabs": "i::", "join-lines": "J", length: "l", merge: "m", "number-lines": "n::", "first-line-number": "N", indent: "o", "no-file-warnings": "r", separator: "s::", "sep-string": "S::", "omit-header": "t", "omit-pagination": "T", "show-nonprinting": "v", width: "w", "page-width": "W" },
      });
      if (r.error) return ctx.usage(r.error);
      const O = {
        columns: 1, storing: true, balance: false, extremities: true, keepFF: false, colSep: "", useColSep: false, truncate: false,
        untabify: false, tabify: false, join: false, width: 72, margin: 0, numbered: false, numSep: "\t", numDigits: 5, length: 66,
        double: false, parallel: false, firstLine: 1, skipCount: true, firstPage: 1, lastPage: Infinity, header: null,
        dateFormat: "%Y-%m-%d %H:%M", inTabChar: "\t", inTabWidth: 8, outTabChar: "\t", outTabWidth: 8, esc: false, cntrl: false,
        ignoreFailed: false, formFeed: false,
      };
      let explicitCols = false, across = false, oldW = false, oldS = false, oldOpts = false, digits = "";
      // xdectoimax into an int: not a number, too large (EOVERFLOW) or below MIN (ERANGE)
      const num = (v, what, min) => {
        v = String(v);
        if (!/^\s*[-+]?\d+$/.test(v)) { ctx.err("pr: " + what + ": " + lq(v) + "\n"); return null; }
        const b = BigInt(v.trim());
        if (b > 2147483647n || (b < 0n && min === 0) || b < -2147483648n) { ctx.err("pr: " + what + ": " + lq(v) + ": Value too large for defined data type\n"); return null; }
        if (b < BigInt(min)) { ctx.err("pr: " + what + ": " + lq(v) + ": Numerical result out of range\n"); return null; }
        return Number(b);
      };
      const tabArg = (v, which) => {
        // CHAR[WIDTH]
        let ch = which === "n" ? O.numSep : which === "e" ? O.inTabChar : O.outTabChar;
        let w = which === "n" ? O.numDigits : 8;
        if (v && !/^\d/.test(v)) { ch = v[0]; v = v.slice(1); }
        if (v) { if (!/^\d+$/.test(v) || Number(v) < 1) return "-" + which + " extra characters or invalid number in the argument: " + lq(v); w = Number(v); }
        if (which === "n") { O.numSep = ch; O.numDigits = w; } else if (which === "e") { O.inTabChar = ch; O.inTabWidth = w; } else { O.outTabChar = ch; O.outTabWidth = w; }
        return null;
      };
      for (const [k, v] of r.order) {
        if (/^\d$/.test(k)) { digits += k; continue; }
        if (digits) { const n = num(digits, "invalid number of columns", 1); if (n == null) return 1; O.columns = n; explicitCols = true; digits = ""; }
        switch (k) {
          case "a": across = true; O.storing = false; break;
          case "b": O.balance = true; break;
          case "c": O.cntrl = true; break;
          case "d": O.double = true; break;
          case "D": O.dateFormat = v; break;
          case "e": { if (v && v !== true) { const e = tabArg(v, "e"); if (e) { ctx.err("pr: " + e + "\n"); return 1; } } O.untabify = true; break; }
          case "f": case "F": O.formFeed = true; break;
          case "h": O.header = v; break;
          case "i": { if (v && v !== true) { const e = tabArg(v, "i"); if (e) { ctx.err("pr: " + e + "\n"); return 1; } } O.tabify = true; break; }
          case "J": O.join = true; break;
          case "l": { const n = num(v, "'-l PAGE_LENGTH' invalid number of lines", 1); if (n == null) return 1; O.length = n; break; }
          case "m": O.parallel = true; O.storing = false; break;
          case "n": { O.numbered = true; if (v && v !== true) { const e = tabArg(v, "n"); if (e) { ctx.err("pr: " + e + "\n"); return 1; } } break; }
          case "N": { const n = num(v, "'-N NUMBER' invalid starting line number", -2147483648); if (n == null) return 1; O.skipCount = false; O.firstLine = n; break; }
          case "o": { const n = num(v, "'-o MARGIN' invalid line offset", 0); if (n == null) return 1; O.margin = n; break; }
          case "r": O.ignoreFailed = true; break;
          case "s": oldS = true; oldOpts = true; if (v && v !== true) { O.colSep = v; } break;
          case "S": oldS = false; O.colSep = ""; O.useColSep = true; if (v && v !== true) O.colSep = v; break;
          case "t": O.extremities = false; O.keepFF = true; break;
          case "T": O.extremities = false; O.keepFF = false; break;
          case "v": O.esc = true; break;
          case "w": { oldW = true; oldOpts = true; const n = num(v, "'-w PAGE_WIDTH' invalid number of characters", 1); if (n == null) return 1; O.width = n; break; }
          case "W": { oldW = false; O.truncate = true; const n = num(v, "'-W PAGE_WIDTH' invalid number of characters", 1); if (n == null) return 1; O.width = n; break; }
          case "columns": { const n = num(v, "invalid number of columns", 1); if (n == null) return 1; O.columns = n; explicitCols = true; break; }
          case "pages": {
            const m = /^(\d+)(?::(\d+))?$/.exec(v);
            if (!m) { ctx.err("pr: invalid --pages argument '" + v + "'\n"); return 1; }
            if (Number(m[1]) < 1 || (m[2] && Number(m[2]) < Number(m[1]))) { ctx.err("pr: invalid page range " + lq(v) + "\n"); return 1; }
            O.firstPage = Number(m[1]); if (m[2]) O.lastPage = Number(m[2]);
            break;
          }
          default: break;
        }
      }
      if (digits) { const n = num(digits, "invalid number of columns", 1); if (n == null) return 1; O.columns = n; explicitCols = true; }
      const files = [];
      for (const a of r.rest) {
        if (/^\+/.test(a)) {
          // +FIRST[:LAST]; a range that cannot be (+0, +3:2) is a file name
          const m = /^\+(\d+)(?::(\d+))?$/.exec(a);
          if (!m) { ctx.err("pr: invalid + argument '" + a.slice(1) + "'\n"); return 1; }
          if (Number(m[1]) < 1 || (m[2] && Number(m[2]) < Number(m[1]))) { files.push(a); continue; }
          O.firstPage = Number(m[1]); if (m[2]) O.lastPage = Number(m[2]);
        } else files.push(a);
      }
      if (O.parallel && explicitCols) { ctx.err("pr: cannot specify number of columns when printing in parallel\n"); return 1; }
      if (O.parallel && across) { ctx.err("pr: cannot specify both printing across and printing in parallel\n"); return 1; }
      if (oldOpts) {
        if (oldW) {
          if (O.parallel || explicitCols) { O.truncate = true; if (oldS) O.useColSep = true; } else O.join = true;
        } else if (!O.useColSep) {
          if (oldS && (O.parallel || explicitCols)) {
            if (!O.truncate) { O.join = true; if (O.colSep.length > 0) O.useColSep = true; } else O.useColSep = true;
          }
        }
      }
      if (!files.length) files.push("-");
      let st = 0;
      const runs = O.parallel ? [files] : files.map((f) => [f]);
      for (const names of runs) {
        const res = prRun(ctx, Object.assign({}, O), names);
        if (!res) return 1;
        if (res.failed) st = 1;
        ctx.out(fromBytes(res.out));
      }
      return st;
    },
  });

  /* ---------------------------------------------------------------- */
  /* head, tail                                                         */
  /* ---------------------------------------------------------------- */
  const NUM_SUFFIX = "NUM may have a multiplier suffix: b 512, kB 1000, K 1024, MB 1000*1000, M 1024*1024, GB 1000*1000*1000, G 1024*1024*1024, and so on for T, P, E, Z, Y, R, Q. Binary prefixes can be used, too: KiB=K, MiB=M, and so on.";
  function parseCount(v) {
    // "[+-]NUM[suffix]" -> { n, sign } or null; huge values clamp to Infinity
    const m = /^\s*([+-]?)(\d+)([A-Za-z]*)$/.exec(v);
    if (!m) return null;
    let n = m[3] ? parseSize(m[2] + m[3], "bkKmMGTPEZYRQ") : Number(m[2]);
    if (n == null && /^m$/.test(m[3])) n = Number(m[2]) * 1048576;
    if (n == null) return null;
    if (n > Number.MAX_SAFE_INTEGER) n = Infinity;
    return { n, sign: m[1] };
  }
  const headerName = (f) => (f === "-" ? "standard input" : f);
  function splitRecords(s, eol) {
    // records including their terminator; the last may lack it
    const recs = [];
    let i = 0;
    while (i < s.length) {
      const k = s.indexOf(eol, i);
      if (k < 0) { recs.push(s.slice(i)); break; }
      recs.push(s.slice(i, k + 1));
      i = k + 1;
    }
    return recs;
  }
  reg("head", {
    summary: "output the first part of files",
    usage: "head [OPTION]... [FILE]...",
    description: [
      "Print the first 10 lines of each FILE to standard output. With more than one FILE, precede each with a header giving the file name.",
      "With no FILE, or when FILE is -, read standard input.", NUM_SUFFIX,
    ],
    examples: [["head -n 3 fruit.txt", "the first three lines"], ["head -c 20 notes.txt", "the first 20 bytes"], ["head -n -2 fruit.txt", "everything except the last two lines"]],
    seeAlso: ["tail", "cat", "sed"],
    flags: {
      "-c": "print the first NUM bytes of each file; with the leading '-', print all but the last NUM bytes", "--bytes": "print the first NUM bytes of each file; with the leading '-', print all but the last NUM bytes",
      "-n": "print the first NUM lines instead of the first 10; with the leading '-', print all but the last NUM lines", "--lines": "print the first NUM lines instead of the first 10; with the leading '-', print all but the last NUM lines",
      "-q": "never print headers giving file names", "--quiet": "never print headers giving file names", "--silent": "never print headers giving file names",
      "-v": "always print headers giving file names", "--verbose": "always print headers giving file names",
      "-z": "line delimiter is NUL, not newline", "--zero-terminated": "line delimiter is NUL, not newline",
    },
    fn(ctx) {
      let args = ctx.args.slice();
      let lines = true, count = 10, elide = false, headers = null, eol = "\n";
      if (args.length && /^-\d/.test(args[0])) {
        const m = /^-(\d+)(.*)$/.exec(args[0]);
        let mult = "";
        for (const c of m[2]) {
          if (c === "c") { lines = false; mult = ""; } else if ("bkm".indexOf(c) >= 0) { lines = false; mult = c; } else if (c === "l") lines = true;
          else if (c === "q") headers = false; else if (c === "v") headers = true; else if (c === "z") eol = "\0";
          else { ctx.err("head: invalid trailing option -- " + c + "\n"); return ctx.usage(""); }
        }
        const p = parseCount(m[1] + (mult === "m" ? "M" : mult));
        count = p ? p.n : Infinity;
        args = args.slice(1);
      }
      const r = G.getopt(args, { short: "c:n:qvz", long: { bytes: "c", lines: "n", quiet: "q", silent: "q", verbose: "v", "zero-terminated": "z" } });
      if (r.error) return ctx.usage(r.error);
      for (const [k, v] of r.order) {
        if (k === "c" || k === "n") {
          const p = parseCount(v);
          if (!p || p.sign === "-" && !/^-/.test(v.trim())) { ctx.err("head: invalid number of " + (k === "c" ? "bytes" : "lines") + ": " + lq(v[0] === "-" ? v.slice(1) : v) + "\n"); return 1; } // GNU strips the elide '-' first
          lines = k === "n"; count = p.n; elide = p.sign === "-";
        } else if (k === "q") headers = false;
        else if (k === "v") headers = true;
        else if (k === "z") eol = "\0";
      }
      const files = r.rest.length ? r.rest : ["-"];
      if (headers == null) headers = files.length > 1;
      const read = opener(ctx);
      let st = 0, first = true;
      for (const f of files) {
        let data;
        try {
          if (f !== "-") ctx.fs.stat(f);
        } catch (e) {
          if (!isFsErr(e)) throw e;
          ctx.err("head: cannot open " + qa(f) + " for reading: " + errMsg(e) + "\n");
          st = 1;
          continue;
        }
        // an unreadable file gets no header; a directory gets one, then a read error
        try { data = read(f); } catch (e) {
          if (!isFsErr(e)) throw e;
          if (e.code !== "EISDIR") { ctx.err("head: cannot open " + qa(f) + " for reading: " + errMsg(e) + "\n"); st = 1; continue; }
        }
        if (headers) { ctx.out((first ? "" : "\n") + "==> " + headerName(f) + " <==\n"); }
        first = false;
        if (data == null) try { data = read(f); } catch (e) {
          if (!isFsErr(e)) throw e;
          ctx.err("head: " + (e.code === "EISDIR" ? "error reading " : "cannot open ") + qa(f) + (e.code === "EISDIR" ? "" : " for reading") + ": " + errMsg(e) + "\n");
          st = 1;
          continue;
        }
        if (!lines) {
          const b = toBytes(data);
          const cut = elide ? b.slice(0, Math.max(0, b.length - count)) : b.slice(0, count);
          ctx.out(cut.length === b.length ? data : fromBytes(cut));
        } else {
          const recs = splitRecords(data, eol);
          const keep = elide ? recs.slice(0, Math.max(0, recs.length - count)) : recs.slice(0, count);
          ctx.out(keep.join(""));
        }
      }
      return st;
    },
  });

  reg("tail", {
    summary: "output the last part of files",
    usage: "tail [OPTION]... [FILE]...",
    description: [
      "Print the last 10 lines of each FILE to standard output. With more than one FILE, precede each with a header giving the file name.",
      "With no FILE, or when FILE is -, read standard input.", NUM_SUFFIX,
      "In this sandbox nothing writes to files while tail runs, so --follow prints the end of the file and stops.",
    ],
    examples: [["tail -n 3 access.log", "the last three lines"], ["tail -n +2 people.csv", "everything from line 2 on (skip a header)"], ["tail -c 10 notes.txt", "the last 10 bytes"]],
    seeAlso: ["head", "cat", "less"],
    flags: {
      "-c": "output the last NUM bytes; or use -c +NUM to output starting with byte NUM of each file", "--bytes": "output the last NUM bytes; or use -c +NUM to output starting with byte NUM of each file",
      "--debug": "indicate which --follow implementation is used",
      "-f": "output appended data as the file grows", "--follow": "output appended data as the file grows",
      "-F": "same as --follow=name --retry",
      "-n": "output the last NUM lines, instead of the last 10; or use -n +NUM to skip NUM-1 lines at the start", "--lines": "output the last NUM lines, instead of the last 10; or use -n +NUM to skip NUM-1 lines at the start",
      "--max-unchanged-stats": "with --follow=name, reopen a FILE which has not changed size after N iterations",
      "--pid": "with -f, exit after PID no longer exists",
      "-q": "never output headers giving file names", "--quiet": "never output headers giving file names", "--silent": "never output headers giving file names",
      "--retry": "keep trying to open a file if it is inaccessible",
      "-s": "with -f, sleep for approximately N seconds (default 1.0) between iterations", "--sleep-interval": "with -f, sleep for approximately N seconds (default 1.0) between iterations",
      "-v": "always output headers giving file names", "--verbose": "always output headers giving file names",
      "-z": "line delimiter is NUL, not newline", "--zero-terminated": "line delimiter is NUL, not newline",
    },
    fn(ctx) {
      let args = ctx.args.slice();
      let lines = true, count = 10, fromStart = false, headers = null, eol = "\n";
      // obsolete form: tail -NUM[bcl][f] [FILE]
      if (args.length && /^-\d+[bcl]?f?$/.test(args[0]) && (args.length === 1 || (args.length === 2 && !(args[1][0] === "-" && args[1].length > 1)) || (args.length <= 3 && args[1] === "--"))) {
        const m = /^-(\d+)([bcl]?)(f?)$/.exec(args[0]);
        count = Number(m[1]) * (m[2] === "b" ? 512 : 1);
        lines = !(m[2] === "b" || m[2] === "c");
        args = args.slice(1);
      }
      const r = G.getopt(args, {
        short: "c:n:fFqs:vz",
        long: { bytes: "c", lines: "n", follow: "follow::", debug: "debug", "max-unchanged-stats": "max-unchanged-stats:", pid: "pid:", quiet: "q", silent: "q", retry: "retry", "sleep-interval": "s", verbose: "v", "zero-terminated": "z", presume: "presume-input-pipe" },
      });
      if (r.error) return ctx.usage(r.error);
      for (const [k, v] of r.order) {
        if (k === "c" || k === "n") {
          const p = parseCount(v);
          if (!p) { ctx.err("tail: invalid number of " + (k === "c" ? "bytes" : "lines") + ": " + lq(v) + "\n"); return 1; }
          lines = k === "n"; count = p.n; fromStart = p.sign === "+";
        } else if (k === "q") headers = false;
        else if (k === "v") headers = true;
        else if (k === "z") eol = "\0";
        else if (k === "follow" && v && v !== true && v !== "name" && v !== "descriptor") {
          ctx.err("tail: invalid argument " + lq(v) + " for \u2018--follow\u2019\nValid arguments are:\n  - ‘descriptor’\n  - ‘name’\n");
          return ctx.usage("");
        } else if (k === "s" && !/^\d+(\.\d*)?$/.test(v)) { ctx.err("tail: invalid number of seconds: " + lq(v) + "\n"); return 1; }
      }
      const files = r.rest.length ? r.rest : ["-"];
      if (headers == null) headers = files.length > 1;
      const read = opener(ctx);
      let st = 0, first = true;
      for (const f of files) {
        let data;
        try { if (f !== "-") ctx.fs.stat(f); } catch (e) {
          if (!isFsErr(e)) throw e;
          ctx.err("tail: cannot open " + qa(f) + " for reading: " + errMsg(e) + "\n");
          st = 1;
          continue;
        }
        try { data = read(f); } catch (e) {
          if (!isFsErr(e)) throw e;
          if (e.code !== "EISDIR") { ctx.err("tail: cannot open " + qa(f) + " for reading: " + errMsg(e) + "\n"); st = 1; continue; }
        }
        if (headers) ctx.out((first ? "" : "\n") + "==> " + headerName(f) + " <==\n");
        first = false;
        if (data == null) try { data = read(f); } catch (e) {
          if (!isFsErr(e)) throw e;
          ctx.err("tail: " + (e.code === "EISDIR" ? "error reading " + qa(f) : "cannot open " + qa(f) + " for reading") + ": " + errMsg(e) + "\n");
          st = 1;
          continue;
        }
        if (!lines) {
          const b = toBytes(data);
          const cut = fromStart ? b.slice(Math.max(0, count - 1)) : count === 0 ? "" : b.slice(Math.max(0, b.length - count));
          ctx.out(cut.length === b.length ? data : fromBytes(cut));
        } else {
          const recs = splitRecords(data, eol);
          const keep = fromStart ? recs.slice(Math.max(0, count - 1)) : count === 0 ? [] : recs.slice(Math.max(0, recs.length - count));
          ctx.out(keep.join(""));
        }
      }
      return st;
    },
  });

  /* ---------------------------------------------------------------- */
  /* split                                                              */
  /* ---------------------------------------------------------------- */
  reg("split", {
    summary: "split a file into pieces",
    usage: "split [OPTION]... [FILE [PREFIX]]",
    description: [
      "Output pieces of FILE to PREFIXaa, PREFIXab, ...; default size is 1000 lines, and default PREFIX is 'x'. With no FILE, or when FILE is -, read standard input.",
      "The SIZE argument is an integer and optional unit (example: 10K is 10*1024). Units are K,M,G,T,P,E,Z,Y,R,Q (powers of 1024) or KB,MB,... (powers of 1000).",
      "CHUNKS may be: N (split into N files based on size of input), K/N (output Kth of N to standard output), l/N (split into N files without splitting lines/records), l/K/N (output Kth of N to standard output without splitting lines/records), r/N (like 'l' but use round robin distribution), r/K/N (likewise but only output Kth of N to standard output).",
    ],
    examples: [["split -l 10 access.log part-", "10 lines per file: part-aa, part-ab, ..."], ["split -b 100K photos/beach.jpg piece.", "100 KiB pieces"], ["split -n 3 -d data/sales.csv s", "three pieces named s00 s01 s02"]],
    seeAlso: ["csplit", "cat", "head"],
    flags: {
      "-a": "generate suffixes of length N (default 2)", "--suffix-length": "generate suffixes of length N (default 2)",
      "--additional-suffix": "append an additional SUFFIX to file names",
      "-b": "put SIZE bytes per output file", "--bytes": "put SIZE bytes per output file",
      "-C": "put at most SIZE bytes of records per output file", "--line-bytes": "put at most SIZE bytes of records per output file",
      "-d": "use numeric suffixes starting at 0, not alphabetic",
      "--numeric-suffixes": "same as -d, but allow setting the start value",
      "-x": "use hex suffixes starting at 0, not alphabetic",
      "--hex-suffixes": "same as -x, but allow setting the start value",
      "-e": "do not generate empty output files with '-n'", "--elide-empty-files": "do not generate empty output files with '-n'",
      "--filter": "write to shell COMMAND; file name is $FILE",
      "-l": "put NUMBER lines/records per output file", "--lines": "put NUMBER lines/records per output file",
      "-n": "generate CHUNKS output files", "--number": "generate CHUNKS output files",
      "-t": "use SEP instead of newline as the record separator; '\\0' (zero) specifies the NUL character", "--separator": "use SEP instead of newline as the record separator; '\\0' (zero) specifies the NUL character",
      "-u": "immediately copy input to output with '-n r/...'", "--unbuffered": "immediately copy input to output with '-n r/...'",
      "--verbose": "print a diagnostic just before each output file is opened",
    },
    fn(ctx) {
      const args = ctx.args.map((a) => (/^-\d+$/.test(a) ? "-l" + a.slice(1) : a));
      const r = G.getopt(args, {
        short: "a:b:C:del:n:t:ux",
        long: { "suffix-length": "a", "additional-suffix": "additional-suffix:", bytes: "b", "line-bytes": "C", "numeric-suffixes": "numeric-suffixes::", "hex-suffixes": "hex-suffixes::", "elide-empty-files": "e", filter: "filter:", lines: "l", number: "n", separator: "t", unbuffered: "u", verbose: "verbose" },
      });
      if (r.error) return ctx.usage(r.error);
      let mode = null, size = 0, chunk = null, sufLen = 2, sufGiven = false, alphabet = "abcdefghijklmnopqrstuvwxyz", from = null, addSuf = "", eol = "\n";
      let elide = false, verbose = false, filter = null;
      const setMode = (m) => { if (mode && mode !== m) return false; mode = m; return true; };
      for (const [k, v] of r.order) {
        if (k === "a") {
          if (!/^\d+$/.test(v)) { ctx.err("split: invalid suffix length: " + lq(v) + "\n"); return 1; }
          if (BigInt(v) > I64MAX) { ctx.err("split: invalid suffix length: " + lq(v) + ": Value too large for defined data type\n"); return 1; }
          if (Number(v) === 0) { sufLen = 2; sufGiven = false; continue; } // -a 0: grow as needed, like the default
          // a name longer than NAME_MAX (255) cannot be created
          if (Number(v) > 255) { ctx.err("split: " + (Number(v) > 100000 ? "memory exhausted" : (r.rest[1] != null ? r.rest[1] : "x") + "a".repeat(Number(v)) + ": File name too long") + "\n"); return 1; }
          sufLen = Number(v); sufGiven = true;
        } else if (k === "additional-suffix") {
          if (v.indexOf("/") >= 0) { ctx.err("split: invalid suffix " + lq(v) + ", contains directory separator\n"); return ctx.usage(""); }
          addSuf = v;
        } else if (k === "b" || k === "C") {
          if (!setMode(k)) return ctx.usage("cannot split in more than one way");
          const n = parseSize(v);
          if (!n) { ctx.err("split: invalid number of bytes: " + lq(v) + "\n"); return 1; }
          size = n;
        } else if (k === "l") {
          if (!setMode("l")) return ctx.usage("cannot split in more than one way");
          if (!/^\d+$/.test(v) || Number(v) < 1) { ctx.err("split: invalid number of lines: " + lq(v) + "\n"); return 1; }
          size = Number(v);
        } else if (k === "n") {
          if (!setMode("n")) return ctx.usage("cannot split in more than one way");
          const m = /^(?:([lr])\/)?(?:(\d+)\/)?(\d+)$/.exec(v);
          if (!m || Number(m[3]) < 1) { ctx.err("split: invalid number of chunks: " + lq(m ? m[3] : v) + "\n"); return 1; }
          const N = Number(m[3]), K = m[2] != null ? Number(m[2]) : 0;
          if (N > 100000) { ctx.err("split: " + lq(m[3]) + " chunks: more than this sandbox allows (100000)\n"); return 1; }
          if (m[2] != null && (K < 1 || K > N)) { ctx.err("split: invalid chunk number: " + lq(m[2]) + "\n"); return 1; }
          chunk = { type: m[1] || "b", K, N };
        } else if (k === "d" || k === "numeric-suffixes") {
          alphabet = "0123456789";
          if (k === "numeric-suffixes" && v && v !== true) { if (!/^\d+$/.test(v)) { ctx.err("split: invalid start value for numerical suffix: " + lq(v) + "\n"); return 1; } from = v; }
        } else if (k === "x" || k === "hex-suffixes") {
          alphabet = "0123456789abcdef";
          if (k === "hex-suffixes" && v && v !== true) { if (!/^[0-9a-fA-F]+$/.test(v)) { ctx.err("split: invalid start value for hexadecimal suffix: " + lq(v) + "\n"); return 1; } from = v; }
        } else if (k === "e") elide = true;
        else if (k === "verbose") verbose = true;
        else if (k === "filter") filter = v;
        else if (k === "t") {
          let s = v;
          if (s === "\\0") s = "\0";
          if (s.length !== 1) { ctx.err("split: " + (s.length ? "multi-character separator " + lq(s) : "empty record separator") + "\n"); return 1; }
          eol = s;
        }
      }
      if (!mode) { mode = "l"; size = 1000; }
      if (r.rest.length > 2) return ctx.usage("extra operand " + lq(r.rest[2]));
      const infile = r.rest[0] || "-";
      const prefix = r.rest[1] != null ? r.rest[1] : "x";
      let data;
      try { data = opener(ctx)(infile); } catch (e) {
        if (!isFsErr(e)) throw e;
        ctx.err("split: cannot open " + qa(infile) + " for reading: " + errMsg(e) + "\n");
        return 1;
      }
      const bin = toBytes(data);
      const isBin = bin !== data;
      // pieces
      const pieces = [];
      if (mode === "l") {
        const recs = splitRecords(data, eol);
        for (let i = 0; i < recs.length; i += size) pieces.push(recs.slice(i, i + size).join(""));
      } else if (mode === "b") {
        for (let i = 0; i < bin.length; i += size) pieces.push(bin.slice(i, i + size));
      } else if (mode === "C") {
        let cur = "";
        for (let line of splitRecords(bin, eol)) {
          if (cur.length + line.length <= size) { cur += line; continue; }
          if (cur) { pieces.push(cur); cur = ""; }
          while (line.length > size) { pieces.push(line.slice(0, size)); line = line.slice(size); }
          cur = line;
        }
        if (cur) pieces.push(cur);
      } else {
        const N = chunk.N, total = bin.length;
        const per = Math.floor(total / N), rem = total % N;
        const parts = new Array(N).fill("");
        if (chunk.type === "b") {
          let pos = 0;
          for (let k = 0; k < N; k++) { const len = per + (k < rem ? 1 : 0); parts[k] = bin.slice(pos, pos + len); pos += len; }
        } else if (chunk.type === "l") {
          let pos = 0, no = 0, end = per + (rem > 0 ? 1 : 0);
          while (pos < total) {
            const e = bin.indexOf(eol, Math.max(pos, end - 1));
            const next = e >= 0;
            const stop = next ? e + 1 : total;
            parts[no] += bin.slice(pos, stop);
            pos = stop;
            while ((next || end <= pos) && no < N - 1) {
              no++;
              end = no === N - 1 ? total : end + per + (no < rem ? 1 : 0);
              if (end > pos) break;
            }
            if (no === N - 1) { parts[no] += bin.slice(pos); pos = total; }
          }
        } else {
          splitRecords(bin, eol).forEach((rec, i) => { parts[i % N] += rec; });
        }
        if (chunk.K) { ctx.out(isBin ? fromBytes(parts[chunk.K - 1]) : parts[chunk.K - 1]); return 0; }
        for (const p of parts) pieces.push(p);
        const need = Math.max(1, Math.ceil(Math.log(N) / Math.log(alphabet.length) - 1e-9));
        if (need > sufLen) { if (sufGiven) { ctx.err("split: the suffix length needs to be at least " + need + "\n"); return 1; } sufLen = need; }
      }
      // file names
      const auto = !sufGiven && mode !== "n" && from == null;
      let base = prefix, idx = new Array(sufLen).fill(0);
      if (from != null) {
        if (from.length > sufLen) { ctx.err("split: numerical suffix start value is too large for the suffix length\n"); return 1; }
        const digits = from.padStart(sufLen, "0");
        idx = digits.split("").map((c) => alphabet.indexOf(c.toLowerCase()));
      }
      let firstName = true;
      const nextName = () => {
        if (!firstName) {
          let i = idx.length;
          for (;;) {
            if (i-- === 0) return null;
            idx[i]++;
            if (auto && i === 0 && idx[0] + 1 >= alphabet.length) {
              base += alphabet[idx[0]];
              idx = new Array(idx.length + 1).fill(0);
              break;
            }
            if (idx[i] < alphabet.length) break;
            idx[i] = 0;
          }
        }
        firstName = false;
        return base + idx.map((k) => alphabet[k]).join("") + addSuf;
      };
      let st = 0;
      for (const p of pieces) {
        if (mode === "n" && elide && p === "") continue;
        const name = nextName();
        if (name == null) { ctx.err("split: output file suffixes exhausted\n"); return 1; }
        const content = mode !== "l" && isBin ? fromBytes(p) : p;
        if (filter != null) {
          if (verbose) ctx.out("executing with FILE=" + name + "\n");
          const res = ctx.sh.run("export FILE=" + G.quote(name) + "; " + filter, { stdin: content });
          ctx.out(res.stdout);
          ctx.err(res.stderr);
          if (res.status) { ctx.err("split: with FILE=" + name + ", exit " + res.status + " from command: " + filter + "\n"); return res.status; }
          continue;
        }
        if (verbose) ctx.out("creating file " + qa(name) + "\n");
        try { ctx.fs.write(name, content); } catch (e) {
          if (!isFsErr(e)) throw e;
          ctx.err("split: " + qf(name) + ": " + errMsg(e) + "\n");
          return 1;
        }
      }
      return st;
    },
  });

  /* ---------------------------------------------------------------- */
  /* csplit                                                             */
  /* ---------------------------------------------------------------- */
  function cFormat(fmt, n) {
    // one %[flags][width][.prec](d|i|u|o|x|X) conversion, %% literals
    let bad = null, used = 0;
    const out = fmt.replace(/%([-+ #0']*)(\d*)(?:\.(\d+))?([a-zA-Z%])/g, (m, fl, w, pr, c) => {
      if (c === "%") return "%";
      used++;
      if ("diuoxX".indexOf(c) < 0) { bad = c; return m; }
      let s = c === "o" ? n.toString(8) : c === "x" ? n.toString(16) : c === "X" ? n.toString(16).toUpperCase() : String(n);
      if (pr) s = s.padStart(Number(pr), "0");
      if (fl.indexOf("#") >= 0 && c === "o" && s[0] !== "0") s = "0" + s;
      if (fl.indexOf("#") >= 0 && (c === "x" || c === "X") && n) s = (c === "x" ? "0x" : "0X") + s;
      if (fl.indexOf("+") >= 0 && "di".indexOf(c) >= 0) s = "+" + s;
      else if (fl.indexOf(" ") >= 0 && "di".indexOf(c) >= 0) s = " " + s;
      const width = Number(w || 0);
      if (fl.indexOf("-") >= 0) s = s.padEnd(width);
      else if (fl.indexOf("0") >= 0 && !pr) s = s.padStart(width, "0");
      else s = s.padStart(width);
      return s;
    });
    return { out, bad, used };
  }
  reg("csplit", {
    summary: "split a file into sections determined by context lines",
    usage: "csplit [OPTION]... FILE PATTERN...",
    description: [
      "Output pieces of FILE separated by PATTERN(s) to files 'xx00', 'xx01', ..., and output byte counts of each piece to standard output. Read standard input if FILE is -.",
      "Each PATTERN may be: INTEGER (copy up to but not including specified line number), /REGEXP/[OFFSET] (copy up to but not including a matching line), %REGEXP%[OFFSET] (skip to, but not including a matching line), {INTEGER} (repeat the previous pattern specified number of times), {*} (repeat the previous pattern as many times as possible).",
      "A line OFFSET is an integer optionally preceded by '+' or '-'.",
    ],
    examples: [["csplit numbers.txt 5", "lines 1-4 to xx00, the rest to xx01"], ["csplit -f part access.log '/GET \\/blog/' '{*}'", "start a new file at every blog request"]],
    seeAlso: ["split", "sed", "awk"],
    flags: {
      "-b": "use sprintf FORMAT instead of %02d", "--suffix-format": "use sprintf FORMAT instead of %02d",
      "-f": "use PREFIX instead of 'xx'", "--prefix": "use PREFIX instead of 'xx'",
      "-k": "do not remove output files on errors", "--keep-files": "do not remove output files on errors",
      "--suppress-matched": "suppress the lines matching PATTERN",
      "-n": "use specified number of digits instead of 2", "--digits": "use specified number of digits instead of 2",
      "-s": "do not print counts of output file sizes", "--quiet": "do not print counts of output file sizes", "--silent": "do not print counts of output file sizes",
      "-z": "suppress empty output files", "--elide-empty-files": "suppress empty output files",
    },
    fn(ctx) {
      const r = ctx.getopt({ short: "b:f:kn:sz", long: { "suffix-format": "b", prefix: "f", "keep-files": "k", "suppress-matched": "suppress-matched", digits: "n", quiet: "s", silent: "s", "elide-empty-files": "z" } });
      if (r.error) return ctx.usage(r.error);
      const o = r.opts;
      let prefix = o.f != null ? o.f : "xx", digits = 2, sufFmt = null;
      if (o.n != null) {
        if (!/^\d+$/.test(o.n)) { ctx.err("csplit: invalid number: " + lq(o.n) + "\n"); return 1; }
        digits = Number(o.n);
      }
      if (o.b != null) {
        const t = cFormat(o.b, 0);
        if (t.bad) { ctx.err("csplit: invalid conversion specifier in suffix: " + t.bad + "\n"); return 1; }
        if (t.used === 0) { ctx.err("csplit: missing conversion specifier in suffix\n"); return 1; }
        if (t.used > 1) { ctx.err("csplit: too many % conversion specifications in suffix\n"); return 1; }
        sufFmt = o.b;
      }
      const keep = !!o.k, quiet = !!o.s, elideEmpty = !!o.z, suppress = !!o["suppress-matched"];
      if (!r.rest.length) return ctx.usage("missing operand");
      if (r.rest.length < 2) return ctx.usage("missing operand after " + lq(r.rest[0]));
      const infile = r.rest[0];
      // parse patterns
      const controls = [];
      let lastLine = 0;
      for (let i = 1; i < r.rest.length; i++) {
        const a = r.rest[i];
        const rep = /^\{(\d+|\*)\}$/.exec(a);
        if (/^\{[^}]*$/.test(a) && controls.length) { ctx.err("csplit: " + lq(a) + ": '}' is required in repeat count\n"); return 1; }
        if (/^\{.*\}$/.test(a) && controls.length && (!rep || (rep[1] !== "*" && BigInt(rep[1]) > I64MAX))) {
          ctx.err("csplit: " + lq(a.slice(0, -1)) + "}: integer required between '{' and '}'\n"); return 1;
        }
        if (rep) {
          if (!controls.length) { ctx.err("csplit: " + lq(a) + ": invalid pattern\n"); return 1; }
          const c = controls[controls.length - 1];
          if (rep[1] === "*") c.forever = true; else c.repeat = Number(rep[1]);
          continue;
        }
        if (a[0] === "/" || a[0] === "%") {
          const d = a[0];
          const close = a.lastIndexOf(d);
          if (close <= 0) { ctx.err("csplit: " + a + ": closing delimiter '" + d + "' missing\n"); return 1; }
          const off = a.slice(close + 1);
          if (off && !/^[+-]?\d+$/.test(off)) { ctx.err("csplit: " + lq(a) + ": integer expected after delimiter\n"); return 1; }
          const re = breRegExp(a.slice(1, close), "");
          if (!re) { ctx.err("csplit: " + lq(a) + ": invalid regular expression: " + (reError(a.slice(1, close)) || "Invalid regular expression") + "\n"); return 1; }
          controls.push({ arg: a, re, ignore: d === "%", offset: off ? Number(off) : 0, repeat: 0, forever: false });
          continue;
        }
        if (/^\d+$/.test(a) && BigInt(a) <= I64MAX) {
          const n = Number(a);
          if (n === 0) { ctx.err("csplit: 0: line number must be greater than zero\n"); return 1; }
          if (n < lastLine) { ctx.err("csplit: line number " + lq(a) + " is smaller than preceding line number, " + lastLine + "\n"); return 1; }
          if (n === lastLine) ctx.err("csplit: warning: line number " + lq(a) + " is the same as preceding line number\n");
          lastLine = n;
          controls.push({ arg: a, lines: n, repeat: 0, forever: false });
          continue;
        }
        ctx.err("csplit: " + lq(a) + ": invalid pattern\n");
        return 1;
      }
      let data;
      try { data = opener(ctx)(infile); } catch (e) {
        if (!isFsErr(e)) throw e;
        ctx.err("csplit: cannot open " + qa(infile) + " for reading: " + errMsg(e) + "\n");
        return 1;
      }
      const lines = splitRecords(data, "\n");
      let first = 0;          // index of the first line still in the buffer (0-based)
      let current = 0;        // csplit's current_line (1-based line numbers)
      let filesCreated = 0;
      const created = [];
      let outName = null, outBuf = null, outBytes = 0;
      const nameFor = (n) => prefix + (sufFmt ? cFormat(sufFmt, n).out : String(n).padStart(digits, "0"));
      const createOut = () => {
        outName = nameFor(filesCreated);
        try { ctx.fs.write(outName, ""); } catch (e) {
          if (!isFsErr(e)) throw e;
          ctx.err("csplit: " + qf(outName) + ": " + errMsg(e) + "\n");
          throw new Fail();
        }
        created.push(outName);
        filesCreated++;
        outBuf = []; outBytes = 0;
      };
      const closeOut = () => {
        if (outName == null) return;
        const text = outBuf.join("");
        if (outBytes === 0 && elideEmpty) {
          try { ctx.fs.unlink(outName); } catch (e) { if (!isFsErr(e)) throw e; }
          created.pop();
          filesCreated--;
        } else {
          ctx.fs.write(outName, text);
          if (!quiet) ctx.out(outBytes + "\n");
        }
        outName = null;
      };
      const save = (ln) => { outBuf.push(ln); outBytes += toBytes(ln).length; };
      const removeLine = () => (first < lines.length ? lines[first++] : null);
      const noMore = () => first >= lines.length;
      function Fail() {}
      const fatal = () => {
        closeOut();
        if (!keep) for (const n of created) { try { ctx.fs.unlink(n); } catch (e) { if (!isFsErr(e)) throw e; } }
        throw new Fail();
      };
      const lineError = (c, rep) => {
        ctx.err("csplit: " + lq(c.lines) + ": line number out of range" + (rep ? " on repetition " + rep : "") + "\n");
        fatal();
      };
      const dumpRest = () => { let ln; while ((ln = removeLine()) != null) save(ln); };
      const processLineCount = (c, rep) => {
        const lastToSave = c.lines * (rep + 1);
        createOut();
        if (noMore() && suppress) lineError(c, rep);
        let linenum = first + 1;
        while (linenum++ < lastToSave) {
          const ln = removeLine();
          if (ln == null) lineError(c, rep);
          save(ln);
        }
        closeOut();
        if (suppress) removeLine();
        if (noMore() && !suppress) lineError(c, rep);
      };
      let done = false;
      const processRegexp = (c, rep) => {
        if (!c.ignore) createOut();
        if (suppress && current > 0) removeLine();
        for (;;) {
          ++current;
          const ln = current - 1 < lines.length ? lines[current - 1] : null;
          if (ln == null) {
            if (c.forever) {
              if (!c.ignore) { dumpRest(); closeOut(); }
              done = true;
              return;
            }
            ctx.err("csplit: " + lq(c.arg) + ": match not found" + (rep ? " on repetition " + rep : "") + "\n");
            if (!c.ignore) { dumpRest(); closeOut(); }
            fatal();
          }
          const text = ln.endsWith("\n") ? ln.slice(0, -1) : ln;
          if (c.re.test(text)) break;
          if (c.offset >= 0) { const x = removeLine(); if (!c.ignore) save(x); }
        }
        const breakLine = current + c.offset;
        // write_to_file
        const firstLine = first + 1;
        if (firstLine > breakLine) { ctx.err("csplit: " + lq(c.arg) + ": line number out of range\n"); fatal(); }
        for (let i = 0; i < breakLine - firstLine; i++) {
          const x = removeLine();
          if (x == null) { ctx.err("csplit: " + lq(c.arg) + ": line number out of range\n"); fatal(); }
          if (!c.ignore) save(x);
        }
        if (!c.ignore) closeOut();
        if (c.offset > 0) current = breakLine;
      };
      try {
        for (const c of controls) {
          for (let j = 0; (c.forever || j <= c.repeat) && !done; j++) {
            if (c.re) processRegexp(c, j); else processLineCount(c, j);
          }
          if (done) return 0;
        }
        createOut();
        dumpRest();
        closeOut();
      } catch (e) {
        if (e instanceof Fail) return 1;
        throw e;
      }
      return 0;
    },
  });

  /* ---------------------------------------------------------------- */
  /* wc                                                                 */
  /* ---------------------------------------------------------------- */
  const stdinIsPipe = (ctx) => !!(ctx.sh && ctx.sh._stageIdx > 0);
  function wcCount(data) {
    const b = toBytes(data);
    const text = validUtf8(b) ? (b === data ? G.bytesToUtf8(b) : toText(data)) : null;
    let lines = 0, words = 0, chars = 0, maxLen = 0, pos = 0, inWord = false;
    if (text != null) {
      for (const ch of text) {
        chars++;
        const cp = ch.codePointAt(0);
        if (ch === "\n") lines++;
        if (ch === "\n" || ch === "\r" || ch === "\f") { if (pos > maxLen) maxLen = pos; pos = 0; }
        else if (ch === "\t") pos += 8 - (pos % 8);
        else if (ch === "\v") { /* zero width */ } else pos += wcw(cp);
        const space = /\s/.test(ch) && ch !== "​" && ch !== "﻿";
        if (space) inWord = false; else if (!inWord) { inWord = true; words++; }
      }
    } else {
      // not valid UTF-8: decode what is valid; an invalid byte is no character
      // and has no width, but it is part of a word (as in GNU wc)
      const seq = /[\x00-\x7f]|[\xc2-\xdf][\x80-\xbf]|\xe0[\xa0-\xbf][\x80-\xbf]|[\xe1-\xec\xee\xef][\x80-\xbf]{2}|\xed[\x80-\x9f][\x80-\xbf]|\xf0[\x90-\xbf][\x80-\xbf]{2}|[\xf1-\xf3][\x80-\xbf]{3}|\xf4[\x80-\x8f][\x80-\xbf]{2}/y;
      for (let i = 0; i < b.length;) {
        seq.lastIndex = i;
        const m = seq.exec(b);
        if (!m) { i++; if (!inWord) { inWord = true; words++; } continue; }
        i += m[0].length;
        const ch = m[0].length > 1 ? G.bytesToUtf8(m[0]) : m[0];
        chars++;
        if (ch === "\n") lines++;
        if (ch === "\n" || ch === "\r" || ch === "\f") { if (pos > maxLen) maxLen = pos; pos = 0; }
        else if (ch === "\t") pos += 8 - (pos % 8);
        else if (ch !== "\v") pos += wcw(ch.codePointAt(0));
        const space = /\s/.test(ch) && ch !== "\ufeff";
        if (space) inWord = false; else if (!inWord) { inWord = true; words++; }
      }
    }
    if (pos > maxLen) maxLen = pos;
    return { lines, words, chars, bytes: b.length, maxLen };
  }
  reg("wc", {
    summary: "print newline, word, and byte counts for each file",
    usage: "wc [OPTION]... [FILE]...\n  or:  wc [OPTION]... --files0-from=F",
    description: [
      "Print newline, word, and byte counts for each FILE, and a total line if more than one FILE is specified. A word is a nonempty sequence of non white space delimited by white space characters or by start or end of input.",
      "With no FILE, or when FILE is -, read standard input.",
      "The options below may be used to select which counts are printed, always in the following order: newline, word, character, byte, maximum line length.",
    ],
    examples: [["wc fruit.txt", "lines, words and bytes"], ["wc -l access.log", "just the number of lines"], ["ls | wc -l", "count the entries in a directory"]],
    seeAlso: ["cat", "nl", "du"],
    flags: {
      "-c": "print the byte counts", "--bytes": "print the byte counts",
      "-m": "print the character counts", "--chars": "print the character counts",
      "-l": "print the newline counts", "--lines": "print the newline counts",
      "--debug": "indicate what line count acceleration is used",
      "--files0-from": "read input from the files specified by NUL-terminated names in file F; if F is -, read names from standard input",
      "-L": "print the maximum display width", "--max-line-length": "print the maximum display width",
      "-w": "print the word counts", "--words": "print the word counts",
      "--total": "when to print a line with total counts; WHEN can be: auto, always, only, never",
    },
    fn(ctx) {
      const r = ctx.getopt({ short: "clLmw", long: { bytes: "c", chars: "m", lines: "l", debug: "debug", "files0-from": "files0-from:", "max-line-length": "L", words: "w", total: "total:" } });
      if (r.error) return ctx.usage(r.error);
      const o = r.opts;
      let total = "auto";
      if (o.total != null) {
        const vals = ["auto", "always", "only", "never"];
        const hit = vals.filter((x) => x.startsWith(o.total));
        if (hit.length !== 1) {
          ctx.err("wc: " + (hit.length ? "ambiguous" : "invalid") + " argument " + lq(o.total) + " for \u2018--total\u2019\nValid arguments are:\n  - ‘auto’\n  - ‘always’\n  - ‘only’\n  - ‘never’\n");
          return ctx.usage("");
        }
        total = hit[0];
      }
      let show = { l: !!o.l, w: !!o.w, m: !!o.m, c: !!o.c, L: !!o.L };
      if (!show.l && !show.w && !show.m && !show.c && !show.L) show = { l: true, w: true, m: false, c: true, L: false };
      const nshow = Object.values(show).filter(Boolean).length;
      let files = r.rest.slice();
      const read = opener(ctx);
      let st = 0;
      if (o["files0-from"] != null) {
        if (files.length) {
          ctx.err("wc: extra operand " + lq(files[0]) + "\nfile operands cannot be combined with --files0-from\n");
          return ctx.usage("");
        }
        const F = o["files0-from"];
        let list;
        try { list = read(F); } catch (e) {
          if (!isFsErr(e)) throw e;
          ctx.err("wc: cannot open " + qa(F) + " for reading: " + errMsg(e) + "\n");
          return 1;
        }
        files = list.split("\0");
        if (files[files.length - 1] === "") files.pop();
      }
      const noOperands = !files.length;
      if (noOperands) files = ["-"];
      // number width (GNU compute_number_width)
      const statOf = (f) => {
        if (f === "-") return stdinIsPipe(ctx) ? { reg: false } : { reg: true, size: toBytes(ctx.stdin).length };
        try { const n = ctx.fs.stat(f); return n.type === "file" ? { reg: true, size: n.size } : { reg: false }; } catch (e) { if (!isFsErr(e)) throw e; return null; }
      };
      let width = 1;
      const f0pipe = o["files0-from"] === "-";
      if (!(files.length === 1 && nshow === 1) && total !== "only" && !f0pipe) {
        let minW = 1, regTotal = 0;
        for (const f of files) {
          const s = statOf(f);
          if (!s) continue;
          if (!s.reg) minW = 7; else regTotal += s.size;
        }
        width = Math.max(String(regTotal).length, minW);
      }
      const fmtLine = (c, name) => {
        const parts = [];
        if (show.l) parts.push(c.lines);
        if (show.w) parts.push(c.words);
        if (show.m) parts.push(c.chars);
        if (show.c) parts.push(c.bytes);
        if (show.L) parts.push(c.maxLen);
        return parts.map((n) => String(n).padStart(width)).join(" ") + (name != null ? " " + name : "") + "\n";
      };
      const tot = { lines: 0, words: 0, chars: 0, bytes: 0, maxLen: 0 };
      let nOk = 0;
      for (const f of files) {
        if (f === "" && o["files0-from"] != null) { ctx.err("wc: invalid zero-length file name\n"); st = 1; continue; }
        let data;
        try { data = read(f); } catch (e) {
          if (!isFsErr(e)) throw e;
          if (e.code === "EISDIR") {
            ctx.err("wc: " + qf(f) + ": " + errMsg(e) + "\n");
            if (total !== "only") ctx.out(fmtLine({ lines: 0, words: 0, chars: 0, bytes: 0, maxLen: 0 }, qf(f)));
          } else ctx.err("wc: " + qf(f) + ": " + errMsg(e) + "\n");
          st = 1;
          continue;
        }
        const c = wcCount(data);
        nOk++;
        tot.lines += c.lines; tot.words += c.words; tot.chars += c.chars; tot.bytes += c.bytes; tot.maxLen = Math.max(tot.maxLen, c.maxLen);
        if (total !== "only") ctx.out(fmtLine(c, noOperands ? null : qf(f)));
      }
      if (total === "always" || total === "only" || (total === "auto" && files.length > 1)) ctx.out(fmtLine(tot, total === "only" ? null : "total"));
      return st;
    },
  });

  /* ---------------------------------------------------------------- */
  /* sum, cksum, md5sum, sha*sum, b2sum                                 */
  /* ---------------------------------------------------------------- */
  const DIGESTS = {
    md5: { tag: "MD5", bits: 128, fn: md5, name: "MD5", rfc: "RFC 1321" },
    sha1: { tag: "SHA1", bits: 160, fn: sha1, name: "SHA1", rfc: "FIPS-180-1" },
    sha224: { tag: "SHA224", bits: 224, fn: sha224, name: "SHA224", rfc: "RFC 3874" },
    sha256: { tag: "SHA256", bits: 256, fn: sha256, name: "SHA256", rfc: "FIPS-180-2" },
    sha384: { tag: "SHA384", bits: 384, fn: sha384, name: "SHA384", rfc: "FIPS-180-2" },
    sha512: { tag: "SHA512", bits: 512, fn: sha512, name: "SHA512", rfc: "FIPS-180-2" },
    blake2b: { tag: "BLAKE2b", bits: 512, fn: (b, bits) => blake2b(b, (bits || 512) / 8), name: "BLAKE2b", rfc: "RFC 7693", variable: true },
    sha3: { tag: "SHA3", bits: 0, fn: (b, bits) => sha3(b, bits), name: "SHA3", fixedSet: true },
    sha2: { tag: "SHA2", bits: 0, fn: null, name: "SHA2", fixedSet: true },
    sm3: { tag: "SM3", bits: 256, fn: sm3, name: "SM3" },
  };
  const LEGACY = ["bsd", "sysv", "crc", "crc32b"];
  const ALGO_LIST = ["bsd", "sysv", "crc", "crc32b", "md5", "sha1", "sha224", "sha256", "sha384", "sha512", "sha2", "sha3", "blake2b", "sm3"];
  function resolveAlgo(algo, bits) {
    // returns { key, bits, tag, fn } for a digest algorithm
    if (algo === "sha2") {
      const k = "sha" + bits;
      const d = DIGESTS[k];
      return { key: k, bits, tag: d.tag, fn: d.fn, name: d.name };
    }
    const d = DIGESTS[algo];
    if (algo === "sha3") return { key: algo, bits, tag: "SHA3-" + bits, fn: (b) => sha3(b, bits), name: "SHA3" };
    if (algo === "blake2b") {
      const nb = bits || 512;
      return { key: algo, bits: nb, tag: nb === 512 ? "BLAKE2b" : "BLAKE2b-" + nb, fn: (b) => blake2b(b, nb / 8), name: "BLAKE2b" };
    }
    return { key: algo, bits: d.bits, tag: d.tag, fn: d.fn, name: d.name };
  }
  const needsEscape = (name) => /[\\\n\r]/.test(name);
  const escName = (name) => name.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/\r/g, "\\r");
  const unescName = (s) => {
    let out = "";
    for (let i = 0; i < s.length; i++) {
      if (s[i] !== "\\") { out += s[i]; continue; }
      const c = s[++i];
      if (c === "\\") out += "\\"; else if (c === "n") out += "\n"; else if (c === "r") out += "\r"; else return null;
    }
    return out;
  };

  function digestCmd(name, fixedAlgo) {
    const isCksum = !fixedAlgo;
    const isB2 = fixedAlgo === "blake2b";
    const flags = {};
    if (isCksum) {
      Object.assign(flags, {
        "-a": "select the digest type to use (bsd, sysv, crc, crc32b, md5, sha1, sha2, sha3, blake2b, sm3, sha224, sha256, sha384, sha512)", "--algorithm": "select the digest type to use (bsd, sysv, crc, crc32b, md5, sha1, sha2, sha3, blake2b, sm3, sha224, sha256, sha384, sha512)",
        "--base64": "emit base64-encoded digests, not hexadecimal",
        "-c": "read checksums from the FILEs and check them", "--check": "read checksums from the FILEs and check them",
        "-l": "digest length in bits; must not exceed the max size and must be a multiple of 8 for blake2b; must be 224, 256, 384, or 512 for sha2 or sha3", "--length": "digest length in bits; must not exceed the max size and must be a multiple of 8 for blake2b; must be 224, 256, 384, or 512 for sha2 or sha3",
        "--raw": "emit a raw binary digest, not hexadecimal",
        "--tag": "create a BSD-style checksum (the default)",
        "--untagged": "create a reversed style checksum, without digest type",
        "-z": "end each output line with NUL, not newline, and disable file name escaping", "--zero": "end each output line with NUL, not newline, and disable file name escaping",
      });
    } else {
      Object.assign(flags, {
        "-b": "read in binary mode", "--binary": "read in binary mode",
        "-c": "read checksums from the FILEs and check them", "--check": "read checksums from the FILEs and check them",
      });
      if (isB2) Object.assign(flags, { "-l": "digest length in bits; must not exceed the max size and must be a multiple of 8 for blake2b", "--length": "digest length in bits; must not exceed the max size and must be a multiple of 8 for blake2b" });
      Object.assign(flags, {
        "--tag": "create a BSD-style checksum",
        "-t": "read in text mode (default)", "--text": "read in text mode (default)",
        "-z": "end each output line with NUL, not newline, and disable file name escaping", "--zero": "end each output line with NUL, not newline, and disable file name escaping",
      });
    }
    Object.assign(flags, {
      "--ignore-missing": "don't fail or report status for missing files",
      "--quiet": "don't print OK for each successfully verified file",
      "--status": "don't output anything, status code shows success",
      "--strict": "exit non-zero for improperly formatted checksum lines",
      "-w": "warn about improperly formatted checksum lines", "--warn": "warn about improperly formatted checksum lines",
    });
    if (isCksum) flags["--debug"] = "indicate which implementation used";
    const D = fixedAlgo ? DIGESTS[fixedAlgo] : null;
    const summary = isCksum ? "compute and verify file checksums" : "compute and check " + (isB2 ? "BLAKE2" : D.name) + " message digest";
    reg(name, {
      summary,
      usage: name + " [OPTION]... [FILE]...",
      description: isCksum ? [
        "Print or verify checksums. By default use the 32 bit CRC algorithm.",
        "With no FILE, or when FILE is -, read standard input.",
        "DIGEST determines the digest algorithm and default output format: sysv (equivalent to sum -s), bsd (equivalent to sum -r), crc (equivalent to cksum), crc32b (only available through cksum), md5 (equivalent to md5sum), sha1 (equivalent to sha1sum), sha2 (equivalent to sha{224,256,384,512}sum), sha3 (only available through cksum), blake2b (equivalent to b2sum), sm3 (only available through cksum).",
        "When checking, the input should be a former output of this program, or equivalent standalone program.",
      ] : [
        "Print or check " + (isB2 ? "BLAKE2b (512-bit)" : D.name + " (" + D.bits + "-bit)") + " checksums.",
        "With no FILE, or when FILE is -, read standard input.",
        "The sums are computed as described in " + D.rfc + ". When checking, the input should be a former output of this program. The default mode is to print a line with: checksum, a space, a character indicating input mode ('*' for binary, ' ' for text or where binary is insignificant), and name for each FILE.",
      ],
      examples: isCksum ? [["cksum notes.txt", "CRC checksum and size"], ["cksum -a sha256 notes.txt", "a SHA-256 digest, BSD style"]] :
        [[name + " notes.txt", "print the checksum"], [name + " *.txt > sums", "save checksums"], [name + " -c sums", "check the files against them later"]],
      seeAlso: isCksum ? ["md5sum", "sha256sum", "b2sum", "sum"] : ["cksum", "sha256sum", "md5sum", "b2sum"].filter((x) => x !== name),
      flags,
      fn(ctx) {
        const long = { binary: "b", check: "c", tag: "tag", text: "t", zero: "z", "ignore-missing": "ignore-missing", quiet: "quiet", status: "status", strict: "strict", warn: "w" };
        let short = "bctwz";
        if (isCksum || isB2) { long.length = "l"; short += "l:"; }
        if (isCksum) { Object.assign(long, { algorithm: "a", base64: "base64", raw: "raw", untagged: "untagged", debug: "debug" }); short = "a:cl:wz"; delete long.binary; delete long.text; }
        const r = ctx.getopt({ short, long });
        if (r.error) return ctx.usage(r.error);
        const o = r.opts;
        let algo = fixedAlgo || "crc";
        if (isCksum && o.a != null) {
          const hit = ALGO_LIST.filter((x) => x === o.a);
          if (!hit.length) {
            ctx.err("cksum: invalid argument " + lq(o.a) + " for \u2018--algorithm\u2019\nValid arguments are:\n" + ALGO_LIST.map((x) => "  - " + lq(x) + "\n").join(""));
            return ctx.usage("");
          }
          algo = hit[0];
        }
        let bits = 0;
        if (o.l != null) {
          const v = o.l;
          if (!/^\d+$/.test(v)) { ctx.err(name + ": invalid length: " + lq(v) + "\n"); return 1; }
          bits = Number(v);
          if (algo === "blake2b") {
            if (bits % 8) { ctx.err(name + ": invalid length: " + lq(v) + "\n" + name + ": length is not a multiple of 8\n"); return 1; }
            if (bits > 512) { ctx.err(name + ": invalid length: " + lq(v) + "\n" + name + ": maximum digest length for " + lq("BLAKE2b") + " is 512 bits\n"); return 1; }
            if (bits === 0) bits = 512;
          } else if (algo === "sha2" || algo === "sha3") {
            if ([224, 256, 384, 512].indexOf(bits) < 0) { ctx.err(name + ": invalid length: " + lq(v) + "\n" + name + ": digest length for " + lq(algo === "sha2" ? "SHA2" : "SHA3") + " must be 224, 256, 384, or 512\n"); return 1; }
          } else if (isCksum) {
            ctx.err("cksum: --length is only supported with --algorithm blake2b, sha2, or sha3\n");
            return 1;
          }
        }
        const check = !!o.c;
        if (isCksum && (algo === "sha2" || algo === "sha3") && !bits && !check) {
          ctx.err("cksum: --algorithm=" + algo + " requires specifying --length 224, 256, 384, or 512\n");
          return 1;
        }
        const files = r.rest.length ? r.rest : ["-"];
        const read = opener(ctx);
        const delim = o.z ? "\0" : "\n";
        // options valid only when checking
        if (!check) {
          for (const [k, label] of [["ignore-missing", "--ignore-missing"], ["quiet", "--quiet"], ["status", "--status"], ["strict", "--strict"], ["w", "--warn"]]) {
            if (o[k]) return ctx.usage("the " + label + " option is meaningful only when verifying checksums");
          }
        } else {
          if (o.tag && !isCksum) return ctx.usage("the --tag option is meaningless when verifying checksums");
          if ((o.b || o.t) && !isCksum) return ctx.usage("the --binary and --text options are meaningless when verifying checksums");
          if (isCksum && LEGACY.indexOf(algo) >= 0 && o.a != null) { ctx.err("cksum: --check is not supported with --algorithm={bsd,sysv,crc,crc32b}\n"); return 1; }
        }
        if (o.raw && files.length > 1) { ctx.err("cksum: the --raw option is not supported with multiple files\n"); return 1; }
        let st = 0, binary = false;
        for (const [k] of r.order) if (k === "b" || k === "t") binary = k === "b";
        if (!check) {
          for (const f of files) {
            let data;
            try { data = read(f); } catch (e) {
              if (!isFsErr(e)) throw e;
              ctx.err(name + ": " + qf(f) + ": " + errMsg(e) + "\n");
              st = 1;
              continue;
            }
            const b = u8(data);
            const args = r.rest.length > 0;
            if (LEGACY.indexOf(algo) >= 0) {
              let line;
              if (algo === "crc") line = crcPosix(b) + " " + b.length;
              else if (algo === "crc32b") line = crc32(b) + " " + b.length;
              else if (algo === "bsd") line = String(bsdSum(b)).padStart(5, "0") + " " + String(Math.ceil(b.length / 1024)).padStart(5);
              else line = sysvSum(b) + " " + Math.ceil(b.length / 512);
              if (o.raw) {
                const v = algo === "crc" ? crcPosix(b) : algo === "crc32b" ? crc32(b) : algo === "bsd" ? bsdSum(b) : sysvSum(b);
                ctx.out(algo === "bsd" ? String.fromCharCode((v >> 8) & 255, v & 255) : String.fromCharCode((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255));
                continue;
              }
              ctx.out(line + (args ? " " + f : "") + delim);
              continue;
            }
            const A = resolveAlgo(algo, bits);
            const dig = A.fn(b);
            if (o.raw) { ctx.out(bstr(dig)); continue; }
            const digest = o.base64 ? b64enc(dig) : hex(dig);
            let tagged = !isCksum ? !!o.tag : true;
            if (isCksum) for (const [k] of r.order) if (k === "tag" || k === "untagged") tagged = k === "tag"; // the last one wins
            const esc = !o.z && needsEscape(f);
            const nm = esc ? escName(f) : f;
            if (tagged) ctx.out((esc ? "\\" : "") + A.tag + " (" + nm + ") = " + digest + delim);
            else ctx.out((esc ? "\\" : "") + digest + " " + (binary ? "*" : " ") + nm + delim);
          }
          return st;
        }
        // ---- check mode ----
        const algoName = isCksum ? (o.a != null ? resolveAlgo(algo, bits || 256).name : null) : isB2 ? "BLAKE2b" : D.name;
        for (const cf of files) {
          let text;
          try { text = read(cf); } catch (e) {
            if (!isFsErr(e)) throw e;
            ctx.err(name + ": " + qf(cf) + ": " + errMsg(e) + "\n");
            st = 1;
            continue;
          }
          const cfName = qf(cf === "-" ? "standard input" : cf);
          let misformatted = 0, unreadable = 0, mismatched = 0, matched = 0, properly = false;
          const lines = text.split(o.z ? "\0" : "\n");
          if (lines[lines.length - 1] === "") lines.pop();
          lines.forEach((raw, li) => {
            let line = raw;
            if (line[0] === "#") return;
            if (line.endsWith("\r")) line = line.slice(0, -1);
            if (line === "") return;
            let s = line.replace(/^[ \t]+/, "");
            let escaped = false;
            if (s[0] === "\\") { escaped = true; s = s.slice(1); }
            let fname = null, want = null, A = null, b64 = false;
            const tm = /^([A-Za-z0-9]+)(?:-(\d+))? ?\((.*)\)[ \t]*=[ \t]*([0-9A-Za-z+\/=]+)$/.exec(s); // GNU bsd_split_3
            const parseTag = () => {
              if (!tm) return false;
              const t = tm[1], lenTag = tm[2] ? Number(tm[2]) : null;
              let key = null, nb = 0;
              if (t === "BLAKE2b") { key = "blake2b"; nb = lenTag || 512; if (nb % 8 || nb > 512) return false; }
              else if (t === "SHA3") { key = "sha3"; nb = lenTag; if ([224, 256, 384, 512].indexOf(nb) < 0) return false; }
              else if (/^(MD5|SHA1|SHA224|SHA256|SHA384|SHA512|SM3)$/.test(t) && lenTag == null) { key = t.toLowerCase(); }
              else if (t === "SHA2" && [224, 256, 384, 512].indexOf(lenTag) >= 0) { key = "sha" + lenTag; }
              else return false;
              if (fixedAlgo && key !== fixedAlgo) return false;
              if (isCksum && o.a != null) {
                const want2 = algo === "sha2" ? "sha" + bits : algo;
                if (key !== want2 && !(algo === "sha2" && /^sha\d+$/.test(key))) return false;
              }
              A = resolveAlgo(key === "sha3" || key === "blake2b" ? key : key, nb);
              const hexLen = A.bits / 4;
              const dg = tm[4];
              if (dg.length === hexLen && /^[0-9a-fA-F]+$/.test(dg)) want = dg.toLowerCase();
              else {
                const b64len = Math.ceil(A.bits / 8 / 3) * 4;
                if (dg.length !== b64len || !/^[A-Za-z0-9+\/]+=*$/.test(dg)) return false;
                want = dg; b64 = true;
              }
              fname = tm[3];
              return true;
            };
            if (!parseTag()) {
              const um = /^([0-9a-fA-F]+|[A-Za-z0-9+\/]+=*)( [ *]|[ \t])(.*)$/.exec(s);
              let ok = false;
              if (um && um[3] !== "") {
                const dg = um[1];
                let key = isCksum ? (o.a != null ? algo : null) : fixedAlgo;
                if (key) {
                  let nb = bits;
                  if (key === "blake2b") nb = /^[0-9a-fA-F]+$/.test(dg) ? dg.length * 4 : bits || 512;
                  if (key === "blake2b" && (nb % 8 || nb > 512 || nb === 0)) key = null;
                  if (key) {
                    A = resolveAlgo(key, nb);
                    if (A.fn && dg.length === A.bits / 4 && /^[0-9a-fA-F]+$/.test(dg)) { want = dg.toLowerCase(); ok = true; }
                    else if (A.fn && dg.length === Math.ceil(A.bits / 8 / 3) * 4 && /^[A-Za-z0-9+\/]+=*$/.test(dg)) { want = dg; b64 = true; ok = true; }
                  }
                }
                fname = um[3];
              }
              if (!ok) {
                misformatted++;
                if (o.w) ctx.err(name + ": " + cfName + ": " + (li + 1) + ": improperly formatted " + (algoName || "checksum").replace(/^checksum$/, "") + (algoName ? " " : "") + "checksum line\n");
                return;
              }
            }
            if (escaped) { const u = unescName(fname); if (u == null) { misformatted++; return; } fname = u; }
            properly = true;
            let data;
            try {
              data = fname === "-" ? ctx.stdin : ctx.fs.read(fname);
            } catch (e) {
              if (!isFsErr(e)) throw e;
              if (o["ignore-missing"] && e.code === "ENOENT") return;
              ctx.err(name + ": " + qf(fname) + ": " + errMsg(e) + "\n");
              unreadable++;
              if (!o.status) ctx.out(qf(fname) + ": FAILED open or read" + delim);
              return;
            }
            const dig = A.fn(u8(data));
            const got = b64 ? b64enc(dig) : hex(dig);
            const nm = qf(fname); // coreutils 9.x quotes names in --check output
            if (got === want) { matched++; if (!o.status && !o.quiet) ctx.out(nm + ": OK" + delim); }
            else { mismatched++; if (!o.status) ctx.out(nm + ": FAILED" + delim); }
          });
          if (!properly) {
            ctx.err(name + ": " + cfName + ": no properly formatted checksum lines found\n");
            st = 1;
            continue;
          }
          if (!o.status) {
            if (misformatted) ctx.err(name + ": WARNING: " + misformatted + " line" + (misformatted === 1 ? " is" : "s are") + " improperly formatted\n");
            if (unreadable) ctx.err(name + ": WARNING: " + unreadable + " listed file" + (unreadable === 1 ? "" : "s") + " could not be read\n");
            if (mismatched) ctx.err(name + ": WARNING: " + mismatched + " computed checksum" + (mismatched === 1 ? "" : "s") + " did NOT match\n");
            if (o["ignore-missing"] && !matched && !mismatched && !unreadable) ctx.err(name + ": " + cfName + ": no file was verified\n");
          }
          if (mismatched || unreadable || (o.strict && misformatted) || (o["ignore-missing"] && !matched && !mismatched && !unreadable)) st = 1;
        }
        return st;
      },
    });
  }
  digestCmd("cksum", null);
  digestCmd("md5sum", "md5");
  digestCmd("sha1sum", "sha1");
  digestCmd("sha224sum", "sha224");
  digestCmd("sha256sum", "sha256");
  digestCmd("sha384sum", "sha384");
  digestCmd("sha512sum", "sha512");
  digestCmd("b2sum", "blake2b");

  reg("sum", {
    summary: "checksum and count the blocks in a file",
    usage: "sum [OPTION]... [FILE]...",
    description: ["Print or check BSD (16-bit) checksums. Legacy interface to the cksum utility.", "With no FILE, or when FILE is -, read standard input."],
    examples: [["sum notes.txt", "BSD checksum and 1 KiB block count"], ["sum -s notes.txt", "System V checksum and 512-byte block count"]],
    seeAlso: ["cksum", "md5sum", "sha256sum"],
    flags: {
      "-r": "use BSD sum algorithm (the default), use 1K blocks",
      "-s": "use System V sum algorithm, use 512 bytes blocks", "--sysv": "use System V sum algorithm, use 512 bytes blocks",
    },
    fn(ctx) {
      const r = ctx.getopt({ short: "rs", long: { sysv: "s" } });
      if (r.error) return ctx.usage(r.error);
      let sysv = false;
      for (const [k] of r.order) sysv = k === "s";
      const files = r.rest.length ? r.rest : ["-"];
      const read = opener(ctx);
      let st = 0;
      for (const f of files) {
        let data;
        try { data = read(f); } catch (e) {
          if (!isFsErr(e)) throw e;
          ctx.err("sum: " + qf(f) + ": " + errMsg(e) + "\n");
          st = 1;
          continue;
        }
        const b = u8(data);
        const line = sysv ? sysvSum(b) + " " + Math.ceil(b.length / 512) : String(bsdSum(b)).padStart(5, "0") + " " + String(Math.ceil(b.length / 1024)).padStart(5);
        ctx.out(line + (r.rest.length ? " " + f : "") + "\n");
      }
      return st;
    },
  });

  /* ---------------------------------------------------------------- */
  /* echo (/usr/bin/echo), yes                                          */
  /* ---------------------------------------------------------------- */
  reg("echo", {
    summary: "display a line of text",
    usage: "echo [SHORT-OPTION]... [STRING]...\n  or:  echo LONG-OPTION",
    ownHelp: true,
    description: [
      "Echo the STRING(s) to standard output.",
      "If -e is in effect, the following sequences are recognized: \\\\ (backslash), \\a (alert), \\b (backspace), \\c (produce no further output), \\e (escape), \\f (form feed), \\n (new line), \\r (carriage return), \\t (horizontal tab), \\v (vertical tab), \\0NNN (byte with octal value NNN, 1 to 3 digits), \\xHH (byte with hexadecimal value HH, 1 to 2 digits).",
      "Your shell has its own echo, which usually supersedes the version described here; /usr/bin/echo runs this one.",
    ],
    examples: [["echo Hello, world", "print a line"], ["echo -n no newline", "leave off the final newline"], ["echo -e 'a\\tb'", "turn \\t into a tab"]],
    seeAlso: ["printf"],
    flags: {
      "-n": "do not output the trailing newline",
      "-e": "enable interpretation of backslash escapes",
      "-E": "disable interpretation of backslash escapes (default)",
    },
    fn(ctx) {
      let args = ctx.args;
      if (args.length === 1 && args[0] === "--help") { ctx.out(G.helpText("echo", G.programs.echo)); return 0; }
      if (args.length === 1 && args[0] === "--version") { ctx.out(G.versionText("echo", G.programs.echo)); return 0; }
      let nl = true, esc = false;
      while (args.length && /^-[neE]+$/.test(args[0])) {
        for (const c of args[0].slice(1)) { if (c === "n") nl = false; else if (c === "e") esc = true; else esc = false; }
        args = args.slice(1);
      }
      let s = args.join(" ");
      if (esc) {
        // coreutils echo.c: \0NNN and also \NNN octal, \xHH, no \u (unlike bash's builtin)
        const b = toBytes(s), isOct = (ch) => ch >= "0" && ch <= "7";
        let o = "";
        for (let i = 0; i < b.length;) {
          let c = b[i++];
          if (c === "\\" && i < b.length) {
            c = b[i++];
            const simple = { a: "\x07", b: "\b", e: "\x1b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v", "\\": "\\" }[c];
            if (simple) { o += simple; continue; }
            if (c === "c") { ctx.out(fromBytes(o)); return 0; }
            if (c === "x" && /[0-9a-fA-F]/.test(b[i] || "")) {
              let v = parseInt(b[i++], 16);
              if (/[0-9a-fA-F]/.test(b[i] || "")) v = v * 16 + parseInt(b[i++], 16);
              o += String.fromCharCode(v); continue;
            }
            if (isOct(c)) {
              let v = 0;
              if (c === "0") { if (isOct(b[i] || "")) v = Number(b[i++]); else { o += "\0"; continue; } } else v = Number(c);
              if (isOct(b[i] || "")) v = v * 8 + Number(b[i++]);
              if (isOct(b[i] || "")) v = v * 8 + Number(b[i++]);
              o += String.fromCharCode(v & 255); continue;
            }
            o += "\\" + c; continue;
          }
          o += c;
        }
        s = fromBytes(o);
      }
      ctx.out(s + (nl ? "\n" : ""));
      return 0;
    },
  });

  reg("yes", {
    summary: "output a string repeatedly until killed",
    usage: "yes [STRING]...\n  or:  yes OPTION",
    description: "Repeatedly output a line with all specified STRING(s), or 'y'. It stops when whatever reads its output stops reading (in this sandbox, also after 1 MiB of output).",
    examples: [["yes | head -n 3", "three lines of y"], ["yes no | head -n 2", "repeat another word"]],
    seeAlso: ["head", "seq"],
    flags: {},
    fn(ctx) {
      const r = ctx.getopt({ short: "", long: {} });
      if (r.error) return ctx.usage(r.error);
      const line = (r.rest.length ? r.rest.join(" ") : "y") + "\n";
      let chunk = line;
      while (chunk.length < 8192) chunk += chunk;
      for (;;) ctx.out(chunk);
    },
  });
})();
