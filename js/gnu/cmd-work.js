/* =====================================================================
   Carino Learn — GNU terminal: "work" programs (js/gnu/cmd-work.js)
   Calculators, data tools, editors, typesetting, packaging, disks,
   downloads and privacy tools for the GNU course sandbox:

   faithful   bc dc units datamash recsel recinf recins stow ed cal gcal
              uuencode uudecode shar unshar groff nroff troff enscript
              gs ghostscript ps2pdf parallel aspell diction style less more
   simulated  gpg gpg2 gpgv gpg-agent gpgsm gpgconf gpg-connect-agent
   (def.sim)  dirmngr pinentry wget parted fdisk ddrescue xorriso xorrisofs
              mtools mformat mdir mcopy mtype mdel screen nano emacs gv

   Registers into window.GNUSH (js/gnu/sh.js). Needs no other command file.
   Helpers kept local to this file (not in sh.js): MD5, SHA-1, SHA-256,
   CRC-32, CRC-24, a stored-block gzip writer, a ustar writer, an exact
   decimal number type for bc/dc, and a small virtual web for wget.
   State that real programs keep outside the file system (screen sessions,
   partition tables of block devices) lives on the VFS object as fs._work.
   ===================================================================== */

(() => {
  "use strict";
  const G = window.GNUSH;
  if (!G || !G.register) return;

  /* ---------------------------------------------------------------- */
  /* Shared helpers                                                     */
  /* ---------------------------------------------------------------- */
  const HOME = "/home/learner";
  const FsError = G.FsError;
  const SIGPIPE = G.SIGPIPE;
  const pad = (n, w, c) => { n = String(n); while (n.length < w) n = (c || " ") + n; return n; };
  const rpad = (s, w) => { s = String(s); while (s.length < w) s += " "; return s; };
  const fmtG = (x, p) => G.formatFloat(x, "g", p == null ? 6 : p);
  const toBytes = (s) => G.utf8ToBytes(String(s));
  const isBinary = (s) => /[\x00-\x08\x0e-\x1f]/.test(s.slice(0, 4096));
  // Text read from the VFS may be Unicode (written by the shell) or a latin1
  // byte string (binary files): normalise to bytes for hashing.
  const asBytes = (s) => (/[^\x00-\xff]/.test(s) ? toBytes(s) : s);

  function reg(name, def) {
    def.pkg = def.pkg || name;
    G.register(name, def);
  }
  // GNU programs this sandbox leaves out (the shell prints a friendly note)
  function knownMissing(...names) { for (const n of names) if (!G.commands[n]) G.knownButMissing.add(n); }
  function work(fs) {
    if (!fs._work) fs._work = { disks: new Map(), screens: [], pid: 4100 };
    return fs._work;
  }
  // read FILE or "-" (stdin); returns null after printing "name: FILE: error"
  function readArg(ctx, f, opts) {
    if (f === "-" || f == null) return ctx.stdin;
    try {
      const n = ctx.fs.stat(f);
      if (n.type === "dir") throw new FsError("EISDIR", f);
      return ctx.fs.read(f, opts);
    } catch (e) {
      if (!(e instanceof FsError)) throw e;
      ctx.err(ctx.name + ": " + f + ": " + e.message + "\n");
      return null;
    }
  }
  // one line of stdin (without the newline), or null at end of input
  function readLn(ctx) { const r = ctx.readLine ? ctx.readLine() : null; return r == null ? null : typeof r === "string" ? r.replace(/\n$/, "") : r.text; }
  function tryRead(fs, p) { try { return fs.read(p); } catch (e) { if (e instanceof FsError) return null; throw e; } }
  function ensureDir(fs, p, mode) {
    if (fs.isDir(p)) return false;
    fs.mkdir(p, { parents: true, mode: mode == null ? 0o755 : mode });
    if (mode != null) { try { fs.chmod(p, mode); } catch (e) { /* not ours */ } }
    return true;
  }
  function home(ctx) { return (ctx.env && ctx.env.HOME) || HOME; }
  function lines(text) {
    if (text === "") return [];
    const a = text.split("\n");
    if (a[a.length - 1] === "") a.pop();
    return a;
  }
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const MONTH = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const WDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const WEEKDAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  function isoDate(ms) { return new Date(ms).toISOString().slice(0, 10); }
  function isoTime(ms) { return new Date(ms).toISOString().slice(0, 19).replace("T", " "); }
  function cTime(ms) { // "Wed Dec 16 09:00:00 2026"
    const d = new Date(ms);
    return WDAY[d.getUTCDay()] + " " + MON[d.getUTCMonth()] + " " + pad(d.getUTCDate(), 2) + " " +
      d.toISOString().slice(11, 19) + " " + d.getUTCFullYear();
  }
  function hexOf(bytes) { let s = ""; for (let i = 0; i < bytes.length; i++) s += (bytes.charCodeAt(i) | 256).toString(16).slice(1); return s; }
  function unhex(h) { let s = ""; for (let i = 0; i + 1 < h.length; i += 2) s += String.fromCharCode(parseInt(h.substr(i, 2), 16)); return s; }
  function u32be(n) { return String.fromCharCode((n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255); }
  function u32le(n) { return String.fromCharCode(n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255); }
  function u16le(n) { return String.fromCharCode(n & 255, (n >>> 8) & 255); }
  function u16be(n) { return String.fromCharCode((n >>> 8) & 255, n & 255); }
  function rdU32be(s, i) { return ((s.charCodeAt(i) << 24) | (s.charCodeAt(i + 1) << 16) | (s.charCodeAt(i + 2) << 8) | s.charCodeAt(i + 3)) >>> 0; }
  function rdU32le(s, i) { return ((s.charCodeAt(i + 3) << 24) | (s.charCodeAt(i + 2) << 16) | (s.charCodeAt(i + 1) << 8) | s.charCodeAt(i)) >>> 0; }
  function rdU16le(s, i) { return s.charCodeAt(i) | (s.charCodeAt(i + 1) << 8); }
  const b64 = (s) => btoa(s);
  const unb64 = (s) => atob(String(s).replace(/[^A-Za-z0-9+/=]/g, ""));
  // human sizes the way parted / ddrescue print them (SI, 3 significant digits)
  function siSize(bytes, unitSpace) {
    const u = ["B", "kB", "MB", "GB", "TB"];
    let i = 0, v = bytes;
    while (v >= 1000 && i < u.length - 1) { v /= 1000; i++; }
    let s = i === 0 ? String(Math.round(v)) : v >= 100 ? String(Math.round(v)) : v >= 10 ? (Math.round(v * 10) / 10).toFixed(1) : (Math.round(v * 100) / 100).toFixed(2);
    if (i > 0) s = s.replace(/\.0+$/, "").replace(/(\.\d*[1-9])0+$/, "$1");
    return s + (unitSpace ? " " : "") + u[i];
  }

  /* ---- hashes (byte strings in, hex or bytes out) ---- */
  function md5(s) {
    s = asBytes(s);
    const K = [], S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
    for (let i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) >>> 0;
    const n = s.length;
    let msg = s + "\x80";
    while (msg.length % 64 !== 56) msg += "\0";
    msg += u32le((n * 8) >>> 0) + u32le(Math.floor(n / 536870912));
    let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
    for (let o = 0; o < msg.length; o += 64) {
      const M = [];
      for (let i = 0; i < 16; i++) M[i] = rdU32le(msg, o + i * 4);
      let A = a0, B = b0, C = c0, D = d0;
      for (let i = 0; i < 64; i++) {
        let F, g;
        if (i < 16) { F = (B & C) | (~B & D); g = i; }
        else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) % 16; }
        else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) % 16; }
        else { F = C ^ (B | ~D); g = (7 * i) % 16; }
        F = (F + A + K[i] + M[g]) >>> 0;
        A = D; D = C; C = B;
        const sh = S[(i >> 4) * 4 + (i & 3)];
        B = (B + ((F << sh) | (F >>> (32 - sh)))) >>> 0;
      }
      a0 = (a0 + A) >>> 0; b0 = (b0 + B) >>> 0; c0 = (c0 + C) >>> 0; d0 = (d0 + D) >>> 0;
    }
    return hexOf(u32le(a0) + u32le(b0) + u32le(c0) + u32le(d0));
  }
  function sha1Bytes(s) {
    s = asBytes(s);
    const n = s.length;
    let msg = s + "\x80";
    while (msg.length % 64 !== 56) msg += "\0";
    msg += u32be(Math.floor(n / 536870912)) + u32be((n * 8) >>> 0);
    let h0 = 0x67452301, h1 = 0xefcdab89, h2 = 0x98badcfe, h3 = 0x10325476, h4 = 0xc3d2e1f0;
    const w = new Array(80);
    for (let o = 0; o < msg.length; o += 64) {
      for (let i = 0; i < 16; i++) w[i] = rdU32be(msg, o + i * 4);
      for (let i = 16; i < 80; i++) { const x = w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16]; w[i] = (x << 1) | (x >>> 31); }
      let a = h0, b = h1, c = h2, d = h3, e = h4;
      for (let i = 0; i < 80; i++) {
        let f, k;
        if (i < 20) { f = (b & c) | (~b & d); k = 0x5a827999; }
        else if (i < 40) { f = b ^ c ^ d; k = 0x6ed9eba1; }
        else if (i < 60) { f = (b & c) | (b & d) | (c & d); k = 0x8f1bbcdc; }
        else { f = b ^ c ^ d; k = 0xca62c1d6; }
        const t = (((a << 5) | (a >>> 27)) + f + e + k + w[i]) >>> 0;
        e = d; d = c; c = (b << 30) | (b >>> 2); b = a; a = t;
      }
      h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0; h4 = (h4 + e) >>> 0;
    }
    return u32be(h0) + u32be(h1) + u32be(h2) + u32be(h3) + u32be(h4);
  }
  const SHA256K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01,
    0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc,
    0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
    0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08,
    0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
    0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
  function sha256Bytes(s) {
    s = asBytes(s);
    const n = s.length;
    let msg = s + "\x80";
    while (msg.length % 64 !== 56) msg += "\0";
    msg += u32be(Math.floor(n / 536870912)) + u32be((n * 8) >>> 0);
    const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    const w = new Array(64);
    const rot = (x, n) => (x >>> n) | (x << (32 - n));
    for (let o = 0; o < msg.length; o += 64) {
      for (let i = 0; i < 16; i++) w[i] = rdU32be(msg, o + i * 4);
      for (let i = 16; i < 64; i++) {
        const s0 = rot(w[i - 15], 7) ^ rot(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        const s1 = rot(w[i - 2], 17) ^ rot(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }
      let [a, b, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) {
        const S1 = rot(e, 6) ^ rot(e, 11) ^ rot(e, 25);
        const ch = (e & f) ^ (~e & g);
        const t1 = (h + S1 + ch + SHA256K[i] + w[i]) >>> 0;
        const S0 = rot(a, 2) ^ rot(a, 13) ^ rot(a, 22);
        const mj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + mj) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
      H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
    }
    return H.map(u32be).join("");
  }
  const sha1 = (s) => hexOf(sha1Bytes(s));
  const sha256 = (s) => hexOf(sha256Bytes(s));
  let CRC32T = null;
  function crc32(s) {
    if (!CRC32T) {
      CRC32T = new Int32Array(256);
      for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CRC32T[n] = c; }
    }
    let c = -1;
    for (let i = 0; i < s.length; i++) c = CRC32T[(c ^ s.charCodeAt(i)) & 255] ^ (c >>> 8);
    return (c ^ -1) >>> 0;
  }
  function crc24(s) {
    let crc = 0xb704ce;
    for (let i = 0; i < s.length; i++) {
      crc ^= s.charCodeAt(i) << 16;
      for (let k = 0; k < 8; k++) { crc <<= 1; if (crc & 0x1000000) crc ^= 0x1864cfb; }
    }
    return crc & 0xffffff;
  }
  // gzip with stored (uncompressed) deflate blocks: a valid .gz any gunzip reads
  function gzipStore(data, name, mtime) {
    let out = "\x1f\x8b\x08" + (name ? "\x08" : "\x00") + u32le(Math.floor((mtime || 0) / 1000)) + "\x00\x03";
    if (name) out += name + "\0";
    let i = 0;
    do {
      const chunk = data.slice(i, i + 65535);
      i += 65535;
      const last = i >= data.length ? 1 : 0;
      out += String.fromCharCode(last) + u16le(chunk.length) + u16le(~chunk.length & 0xffff) + chunk;
    } while (i < data.length);
    return out + u32le(crc32(data)) + u32le(data.length >>> 0);
  }
  // ustar archive from [{name, data, mode, mtime, type: "file"|"dir"}]
  function tarBuild(entries) {
    const oct = (n, w) => pad((n >>> 0).toString(8), w - 1, "0") + "\0";
    let out = "";
    for (const e of entries) {
      const isDir = e.type === "dir";
      const data = isDir ? "" : e.data;
      const z = (s, w) => (s + "\0".repeat(w)).slice(0, w);
      let h = z(e.name, 100);
      h += oct(e.mode || (isDir ? 0o755 : 0o644), 8) + oct(e.uid == null ? 1000 : e.uid, 8) + oct(e.gid == null ? 1000 : e.gid, 8) +
        oct(data.length, 12) + oct(Math.floor((e.mtime || 0) / 1000), 12) + "        " + (isDir ? "5" : "0") + "\0".repeat(100) +
        "ustar\x0000" + z(e.uname || "", 32) + z(e.gname || "", 32) +
        "\0".repeat(8) + "\0".repeat(8) + "\0".repeat(155) + "\0".repeat(12);
      let sum = 0;
      for (let i = 0; i < 512; i++) sum += h.charCodeAt(i);
      h = h.slice(0, 148) + pad(sum.toString(8), 6, "0") + "\0 " + h.slice(156);
      out += h + data + "\0".repeat((512 - (data.length % 512)) % 512);
    }
    out += "\0".repeat(1024);
    return out + "\0".repeat((10240 - (out.length % 10240)) % 10240);
  }
  // deterministic pseudo-random bytes from a seed string
  function prngBytes(seed, n) {
    let out = "", ctr = 0;
    while (out.length < n) out += sha256Bytes(seed + ":" + ctr++);
    return out.slice(0, n);
  }

  /* ---------------------------------------------------------------- */
  /* Exact decimals for bc and dc: { v: BigInt, s: scale } = v / 10^s  */
  /* (truncating arithmetic with GNU bc's scale rules)                  */
  /* ---------------------------------------------------------------- */
  // numbers are capped at about 200000 digits so a typo cannot freeze or exhaust the page
  const BIG_DIGITS = 200000;
  const tooBig = () => new BcErr("sandbox: numbers longer than " + BIG_DIGITS + " digits are not supported here");
  const checkBig = (v) => { if ((v < 0n ? -v : v).toString(16).length * 1.2042 > BIG_DIGITS) throw tooBig(); return v; };
  const P10 = [1n];
  const p10 = (n) => {
    if (n < 1024) { while (P10.length <= n) P10.push(P10[P10.length - 1] * 10n); return P10[n]; }
    if (n > BIG_DIGITS) throw tooBig();
    return 10n ** BigInt(n); // large powers are not cached (the cache would grow quadratically)
  };
  const N = (v, s) => ({ v: BigInt(v), s: s || 0 });
  const ZERO = N(0), ONE = N(1);
  const nIsZero = (a) => a.v === 0n;
  function nTrunc(a, s) { return a.s <= s ? a : { v: a.v / p10(a.s - s), s }; }
  function nExtend(a, s) { return a.s >= s ? a : { v: a.v * p10(s - a.s), s }; }
  function nAdd(a, b) { const s = Math.max(a.s, b.s); return { v: nExtend(a, s).v + nExtend(b, s).v, s }; }
  function nSub(a, b) { const s = Math.max(a.s, b.s); return { v: nExtend(a, s).v - nExtend(b, s).v, s }; }
  function nNeg(a) { return { v: -a.v, s: a.s }; }
  function nCmp(a, b) { const s = Math.max(a.s, b.s); const x = nExtend(a, s).v, y = nExtend(b, s).v; return x < y ? -1 : x > y ? 1 : 0; }
  function nMul(a, b, scale) {
    const full = a.s + b.s;
    return nTrunc({ v: checkBig(a.v * b.v), s: full }, Math.min(full, Math.max(scale, a.s, b.s)));
  }
  class BcErr { constructor(msg, warn) { this.msg = msg; this.warn = warn; this.message = msg; } }
  function nDiv(a, b, scale) {
    if (b.v === 0n) throw new BcErr("Divide by zero");
    const num = a.v * p10(b.s + scale), den = b.v * p10(a.s);
    return { v: num / den, s: scale };
  }
  function nMod(a, b, scale) {
    if (b.v === 0n) throw new BcErr("Modulo by zero");
    const q = nDiv(a, b, scale);
    const r = nSub(a, { v: q.v * b.v, s: q.s + b.s });
    return nTrunc(r, Math.max(scale + b.s, a.s));
  }
  function nToInt(a) { return a.v / p10(a.s); }
  function nPow(a, b, scale, warn) {
    if (b.s && b.v % p10(b.s) !== 0n && warn) warn("non-zero scale in exponent");
    let e = nToInt(b);
    if (e === 0n) return ONE;
    const neg = e < 0n;
    if (neg) e = -e;
    if (e > 100000n) throw new BcErr("exponent too large in raise");
    const en = Number(e);
    const digits = (a.v < 0n ? -a.v : a.v).toString(16).length * 1.2042;
    if (digits * en > BIG_DIGITS * 1.5 && a.v !== 0n && a.v !== 1n && a.v !== -1n) throw tooBig();
    let r = { v: checkBig(a.v ** e), s: a.s * en };
    if (neg) return nDiv(ONE, r, scale);
    return nTrunc(r, Math.min(a.s * en, Math.max(scale, a.s)));
  }
  function isqrt(n) {
    if (n < 2n) return n;
    let x = 1n << BigInt(Math.ceil(n.toString(2).length / 2) + 1);
    for (;;) {
      const y = (x + n / x) >> 1n;
      if (y >= x) return x;
      x = y;
    }
  }
  function nSqrt(a, scale) {
    if (a.v < 0n) throw new BcErr("Square root of a negative number");
    const S = Math.max(scale, a.s);
    return { v: isqrt(a.v * p10(2 * S - a.s)), s: S };
  }
  // parse a constant written in base ibase (digits 0-9 A-Z)
  function nParse(str, ibase) {
    const neg = str[0] === "_" || str[0] === "-";
    if (neg) str = str.slice(1);
    const dv0 = (c) => (c >= "0" && c <= "9" ? c.charCodeAt(0) - 48 : c.charCodeAt(0) - 55);
    // in a constant of several digits, a digit too big for ibase counts as ibase-1
    // (GNU bc: with ibase=10, "XYZ" is 999); a lone digit keeps its value ("A" is 10)
    const dv = (c) => Math.min(dv0(c), ibase - 1);
    let [ip, fp] = str.split(".");
    ip = ip || ""; fp = fp || "";
    let r;
    if (ibase === 10 && /^[0-9]*$/.test(ip + fp)) r = { v: BigInt((ip || "0") + fp), s: fp.length };
    else if (ip.length === 1 && !fp && str.indexOf(".") < 0) r = N(dv0(ip));
    else {
      let v = 0n;
      const B = BigInt(ibase);
      for (const c of ip) v = v * B + BigInt(dv(c));
      r = N(v);
      if (fp) {
        let num = 0n, den = 1n;
        for (const c of fp) { num = num * B + BigInt(dv(c)); den *= B; }
        r = nAdd(r, nDiv(N(num), N(den), fp.length));
      }
    }
    return neg ? nNeg(r) : r;
  }
  // GNU bc / dc number output in any base, without line breaking
  function nFormat(a, obase) {
    if (a.v === 0n) return "0";
    const neg = a.v < 0n;
    const mag = neg ? -a.v : a.v;
    const D = p10(a.s);
    let ip = mag / D, fr = mag % D;
    let out = neg ? "-" : "";
    if (obase === 10) {
      out += ip === 0n ? "" : ip.toString();
      if (a.s) out += "." + pad(fr.toString(), a.s, "0");
      return out;
    }
    const B = BigInt(obase);
    const big = obase > 16;
    const w = String(obase - 1).length;
    const dig = (d) => (big ? " " + pad(String(d), w, "0") : "0123456789ABCDEF"[Number(d)]);
    if (ip > 0n) {
      const ds = [];
      while (ip > 0n) { ds.push(ip % B); ip /= B; }
      for (let i = ds.length - 1; i >= 0; i--) out += dig(ds[i]);
    } else if (big) out += "";
    if (a.s) {
      out += ".";
      let t = 1n;
      const lim = D; // stop once the place value has more digits than scale
      while (String(t).length <= a.s) {
        fr *= B;
        out += dig(fr / D);
        fr %= D;
        t *= B;
        void lim;
      }
    }
    return out;
  }
  // break long numbers with "\" + newline. GNU bc 1.08 (BC_LINE_LENGTH 70)
  // puts 68 characters + "\" on each full line; dc puts 69 + "\".
  function lineBreak(s, width) {
    width = width || 69;
    if (width < 2 || s.length < width) return s;
    let out = "";
    while (s.length >= width) { out += s.slice(0, width - 1) + "\\\n"; s = s.slice(width - 1); }
    return out + s;
  }

  /* ---------------------------------------------------------------- */
  /* bc                                                                 */
  /* ---------------------------------------------------------------- */
  const BC_LIB = `
define e(x) {
  auto a, d, e, f, i, m, n, v, z
  if (x<0) { m = 1; x = -x }
  z = scale;
  n = 6 + z + .44*x;
  scale = scale(x)+1;
  while (x > 1) { f += 1; x /= 2; scale += 1; }
  scale = n;
  v = 1+x
  a = x
  d = 1
  for (i=2; 1; i++) {
    e = (a *= x) / (d *= i)
    if (e == 0) {
      if (f>0) while (f--)  v = v*v;
      scale = z
      if (m) return (1/v);
      return (v/1);
    }
    v += e
  }
}
define l(x) {
  auto e, f, i, m, n, v, z
  if (x <= 0) return ((1 - 10^scale)/1)
  z = scale;
  scale = 6 + scale;
  f = 2;
  i=0
  while (x >= 2) { f *= 2; x = sqrt(x); }
  while (x <= .5) { f *= 2; x = sqrt(x); }
  v = n = (x-1)/(x+1)
  m = n*n
  for (i=3; 1; i+=2) {
    e = (n *= m) / i
    if (e == 0) {
      v = f*v
      scale = z
      return (v/1)
    }
    v += e
  }
}
define s(x) {
  auto  e, i, m, n, s, v, z
  z = scale
  scale = 1.1*z + 2;
  v = a(1)
  if (x < 0) { m = 1; x = -x; }
  scale = 0
  n = (x / v + 2 )/4
  x = x - 4*n*v
  if (n%2) x = -x
  scale = z + 2;
  v = e = x
  s = -x*x
  for (i=3; 1; i+=2) {
    e *= s/(i*(i-1))
    if (e == 0) {
      scale = z
      if (m) return (-v/1);
      return (v/1);
    }
    v += e
  }
}
define c(x) {
  auto v, z;
  z = scale;
  scale = scale*1.2;
  v = s(x+a(1)*2);
  scale = z;
  return (v/1);
}
define a(x) {
  auto a, e, f, i, m, n, s, v, z
  m = 1;
  if (x<0) { m = -1; x = -x; }
  if (x==1) {
    if (scale <= 25) return (.7853981633974483096156608/m)
    if (scale <= 40) return (.7853981633974483096156608458198757210492/m)
    if (scale <= 60) return (.785398163397448309615660845819875721049292349843776455243736/m)
  }
  if (x==.2) {
    if (scale <= 25) return (.1973955598498807583700497/m)
    if (scale <= 40) return (.1973955598498807583700497651947902934475/m)
    if (scale <= 60) return (.197395559849880758370049765194790293447585103787852101517688/m)
  }
  z = scale;
  if (x > .2)  { scale = z+5; a = a(.2); }
  scale = z+3;
  while (x > .2) { f += 1; x = (x-.2) / (1+x*.2); }
  v = n = x;
  s = -x*x;
  for (i=3; 1; i+=2) {
    n *= s;
    e = n / i;
    if (e == 0) {
      scale = z;
      return ((f*a+v)/m);
    }
    v += e
  }
}
define j(n,x) {
  auto a, b, d, e, f, i, m, s, v, z
  z = scale;
  scale = 0;
  n = n/1;
  if (n<0) {
    n = -n;
    if (n%2 == 1) m = 1;
  }
  f = 1;
  for (i=2; i<=n; i++) f = f*i;
  scale = 1.5*z;
  f = x^n / 2^n / f;
  v = e = 1;
  s = -x*x/4
  scale = 1.5*z + length(f) - scale(f);
  for (i=1; 1; i++) {
    e =  e * s / i / (n+i);
    if (e == 0) {
       scale = z
       if (m) return (-f*v/1);
       return (f*v/1);
    }
    v += e;
  }
}
`;
  class BcSyntax { constructor(line, msg) { this.line = line; this.msg = msg || "syntax error"; } }
  class BcQuit { constructor() {} }
  class BcHalt { constructor() {} }
  class BcReturn { constructor(v) { this.v = v; } }
  class BcLoop { constructor(kind) { this.kind = kind; } }
  const BC_KW = new Set(["auto", "break", "continue", "define", "else", "for", "halt", "if", "last", "length", "limits",
    "print", "quit", "read", "return", "scale", "sqrt", "warranty", "while", "ibase", "obase"]);
  function bcLex(src) {
    const toks = [];
    let i = 0, line = 1;
    const push = (t, v) => toks.push({ t, v, line });
    while (i < src.length) {
      const c = src[i];
      if (c === "\n") { push("nl"); line++; i++; continue; }
      if (c === " " || c === "\t" || c === "\r") { i++; continue; }
      if (c === "\\" && src[i + 1] === "\n") { i += 2; line++; continue; }
      if (c === "/" && src[i + 1] === "*") {
        const j = src.indexOf("*/", i + 2);
        const body = src.slice(i, j < 0 ? src.length : j + 2);
        line += (body.match(/\n/g) || []).length;
        if (j < 0) { push("err", "comment"); break; }
        i = j + 2;
        continue;
      }
      if (c === "#") { while (i < src.length && src[i] !== "\n") i++; continue; }
      if (c === '"') {
        const j = src.indexOf('"', i + 1);
        if (j < 0) { push("err", "string"); break; }
        const s = src.slice(i + 1, j);
        push("str", s);
        line += (s.match(/\n/g) || []).length;
        i = j + 1;
        continue;
      }
      if (/[0-9A-Z.]/.test(c)) {
        let j = i;
        while (j < src.length && (/[0-9A-Z.]/.test(src[j]) || (src[j] === "\\" && src[j + 1] === "\n"))) j++;
        const raw = src.slice(i, j).replace(/\\\n/g, "");
        if (raw === ".") push("name", "last");
        else push("num", raw);
        i = j;
        continue;
      }
      if (/[a-z_]/.test(c)) {
        let j = i;
        while (j < src.length && /[a-z0-9_]/.test(src[j])) j++;
        const w = src.slice(i, j);
        push(BC_KW.has(w) && w !== "scale" && w !== "ibase" && w !== "obase" && w !== "last" ? "kw" : "name", w);
        i = j;
        continue;
      }
      const three = src.substr(i, 2);
      if (["==", "<=", ">=", "!=", "&&", "||", "++", "--", "+=", "-=", "*=", "/=", "%=", "^="].indexOf(three) >= 0) { push("op", three); i += 2; continue; }
      if ("+-*/%^=<>!(){}[],;".indexOf(c) >= 0) { push("op", c); i++; continue; }
      push("bad", c);
      i++;
    }
    push("eof");
    return toks;
  }
  class BcParser {
    constructor(toks) { this.t = toks; this.i = 0; }
    peek(o) { return this.t[this.i + (o || 0)]; }
    is(t, v) { const k = this.peek(); return k.t === t && (v === undefined || k.v === v); }
    isOp(v) { return this.is("op", v); }
    next() { return this.t[this.i++]; }
    fail(tok) { throw new BcSyntax((tok || this.peek()).line + ((tok || this.peek()).t === "nl" ? 1 : 0)); }
    expect(t, v) { if (!this.is(t, v)) this.fail(); return this.next(); }
    skipNl() { while (this.is("nl")) this.next(); }
    // one top-level item: a function definition or a statement list up to newline
    item() {
      while (this.is("nl") || this.isOp(";")) this.next();
      if (this.is("eof")) return null;
      if (this.is("kw", "define")) return this.define();
      const list = [];
      for (;;) {
        if (this.is("nl") || this.is("eof")) break;
        if (this.isOp(";")) { this.next(); continue; }
        list.push(this.statement());
        if (!(this.isOp(";") || this.is("nl") || this.is("eof"))) this.fail();
      }
      return { k: "list", body: list };
    }
    define() {
      this.next();
      let name = this.expect("name").v, isVoid = false;
      // bc 1.08: "define void f() { ... }" defines a function whose calls print nothing
      if (name === "void" && this.is("name")) { isVoid = true; name = this.next().v; }
      this.expect("op", "(");
      const params = [];
      while (!this.isOp(")")) {
        const p = this.expect("name").v;
        let arr = false;
        if (this.isOp("[")) { this.next(); this.expect("op", "]"); arr = true; }
        params.push({ name: p, arr });
        if (this.isOp(",")) this.next(); else break;
      }
      this.expect("op", ")");
      this.skipNl();
      this.expect("op", "{");
      const autos = [];
      this.skipNl();
      const body = [];
      for (;;) {
        while (this.is("nl") || this.isOp(";")) this.next();
        if (this.isOp("}")) { this.next(); break; }
        if (this.is("eof")) this.fail();
        if (this.is("kw", "auto")) {
          this.next();
          for (;;) {
            const p = this.expect("name").v;
            let arr = false;
            if (this.isOp("[")) { this.next(); this.expect("op", "]"); arr = true; }
            autos.push({ name: p, arr });
            if (this.isOp(",")) this.next(); else break;
          }
          continue;
        }
        body.push(this.statement());
      }
      return { k: "define", name, params, autos, body, isVoid };
    }
    block() {
      this.next();
      const body = [];
      for (;;) {
        while (this.is("nl") || this.isOp(";")) this.next();
        if (this.isOp("}")) { this.next(); return { k: "block", body }; }
        if (this.is("eof")) this.fail();
        body.push(this.statement());
      }
    }
    statement() {
      const k = this.peek();
      if (k.t === "op" && k.v === "{") return this.block();
      if (k.t === "str") { this.next(); return { k: "str", s: k.v }; }
      if (k.t === "kw") {
        switch (k.v) {
          case "quit": this.next(); throw new BcQuit();
          case "halt": this.next(); return { k: "halt" };
          case "break": this.next(); return { k: "break" };
          case "continue": this.next(); return { k: "continue" };
          case "warranty": this.next(); return { k: "warranty" };
          case "limits": this.next(); return { k: "limits" };
          case "return": {
            this.next();
            if (this.isOp(";") || this.is("nl") || this.isOp("}") || this.is("eof")) return { k: "return", e: null };
            return { k: "return", e: this.expr() };
          }
          case "print": {
            this.next();
            const items = [];
            for (;;) {
              if (this.is("str")) items.push({ s: this.next().v }); else items.push({ e: this.expr() });
              if (this.isOp(",")) this.next(); else break;
            }
            return { k: "print", items };
          }
          case "if": {
            this.next(); this.expect("op", "(");
            const c = this.expr(); this.expect("op", ")"); this.skipNl();
            const then = this.statement();
            let els = null;
            let save = this.i;
            while (this.is("nl")) this.next();
            if (this.is("kw", "else")) { this.next(); this.skipNl(); els = this.statement(); } else this.i = save;
            return { k: "if", c, then, els };
          }
          case "while": {
            this.next(); this.expect("op", "(");
            const c = this.expr(); this.expect("op", ")"); this.skipNl();
            return { k: "while", c, body: this.statement() };
          }
          case "for": {
            this.next(); this.expect("op", "(");
            const a = this.isOp(";") ? null : this.expr(); this.expect("op", ";");
            const c = this.isOp(";") ? null : this.expr(); this.expect("op", ";");
            const s = this.isOp(")") ? null : this.expr(); this.expect("op", ")"); this.skipNl();
            return { k: "for", a, c, s, body: this.statement() };
          }
          default: break;
        }
      }
      return { k: "expr", e: this.expr() };
    }
    // precedence: || && ! relational assignment(right) +- */% ^(right) unary- ++--
    expr() { return this.orE(); }
    orE() { let l = this.andE(); while (this.isOp("||")) { this.next(); l = { k: "or", l, r: this.andE() }; } return l; }
    andE() { let l = this.notE(); while (this.isOp("&&")) { this.next(); l = { k: "and", l, r: this.notE() }; } return l; }
    notE() { if (this.isOp("!")) { this.next(); return { k: "not", e: this.notE() }; } return this.relE(); }
    relE() {
      let l = this.asgE();
      while (["<", ">", "<=", ">=", "==", "!="].some((o) => this.isOp(o))) {
        const op = this.next().v;
        l = { k: "rel", op, l, r: this.asgE() };
      }
      return l;
    }
    asgE() {
      const save = this.i;
      const lv = this.tryLvalue();
      if (lv && ["=", "+=", "-=", "*=", "/=", "%=", "^="].some((o) => this.isOp(o))) {
        const op = this.next().v;
        return { k: "asg", op, lv, e: this.asgE() };
      }
      this.i = save;
      return this.addE();
    }
    tryLvalue() {
      const k = this.peek();
      if (k.t !== "name") return null;
      this.next();
      if (this.isOp("[")) {
        this.next();
        const idx = this.expr();
        this.expect("op", "]");
        return { k: "elem", name: k.v, idx };
      }
      if (this.isOp("(")) return null;
      return { k: "var", name: k.v };
    }
    addE() {
      let l = this.mulE();
      while (this.isOp("+") || this.isOp("-")) { const op = this.next().v; l = { k: "bin", op, l, r: this.mulE() }; }
      return l;
    }
    mulE() {
      let l = this.powE();
      while (this.isOp("*") || this.isOp("/") || this.isOp("%")) { const op = this.next().v; l = { k: "bin", op, l, r: this.powE() }; }
      return l;
    }
    powE() {
      const l = this.unE();
      if (this.isOp("^")) { this.next(); return { k: "bin", op: "^", l, r: this.powE() }; }
      return l;
    }
    unE() {
      if (this.isOp("-")) { this.next(); return { k: "neg", e: this.unE() }; }
      if (this.isOp("++") || this.isOp("--")) {
        const op = this.next().v;
        const lv = this.tryLvalue();
        if (!lv) this.fail();
        return { k: "pre", op, lv };
      }
      const p = this.primary();
      if ((p.k === "var" || p.k === "elem") && (this.isOp("++") || this.isOp("--"))) return { k: "post", op: this.next().v, lv: p };
      return p;
    }
    primary() {
      const k = this.peek();
      if (k.t === "num") { this.next(); return { k: "num", raw: k.v }; }
      if (k.t === "op" && k.v === "(") { this.next(); const e = this.expr(); this.expect("op", ")"); return { k: "paren", e }; }
      if (k.t === "kw" && ["length", "sqrt", "scale"].indexOf(k.v) >= 0) {
        this.next(); this.expect("op", "("); const e = this.expr(); this.expect("op", ")");
        return { k: "fn", f: k.v, e };
      }
      if (k.t === "name" && k.v === "scale" && this.peek(1).t === "op" && this.peek(1).v === "(") {
        this.next(); this.next(); const e = this.expr(); this.expect("op", ")");
        return { k: "fn", f: "scale", e };
      }
      if (k.t === "kw" && k.v === "read") { this.next(); this.expect("op", "("); this.expect("op", ")"); return { k: "read" }; }
      if (k.t === "name") {
        this.next();
        if (this.isOp("(")) {
          this.next();
          const args = [];
          while (!this.isOp(")")) {
            if (this.is("name") && this.peek(1).t === "op" && this.peek(1).v === "[" && this.peek(2).t === "op" && this.peek(2).v === "]") {
              const n = this.next().v; this.next(); this.next();
              args.push({ arr: n });
            } else args.push({ e: this.expr() });
            if (this.isOp(",")) this.next(); else break;
          }
          this.expect("op", ")");
          return { k: "call", name: k.v, args };
        }
        if (this.isOp("[")) { this.next(); const idx = this.expr(); this.expect("op", "]"); return { k: "elem", name: k.v, idx }; }
        return { k: "var", name: k.v };
      }
      this.fail();
    }
  }
  class Bc {
    constructor(ctx) {
      this.ctx = ctx;
      this.vars = new Map();
      this.arrays = new Map();
      this.funcs = new Map();
      this.scale = 0; this.ibase = 10; this.obase = 10; this.last = ZERO;
      this.steps = 0;
      this.t0 = Date.now();
      this.file = "(standard_in)";
      this.func = "(main)";
    }
    out(s) { this.ctx.out(s); }
    printNum(a) { this.out(lineBreak(nFormat(a, this.obase)) + "\n"); }
    getVar(n) {
      if (n === "scale") return N(this.scale);
      if (n === "ibase") return N(this.ibase);
      if (n === "obase") return N(this.obase);
      if (n === "last") return this.last;
      return this.vars.get(n) || ZERO;
    }
    setVar(n, v) {
      if (n === "scale") {
        let x = nToInt(v);
        if (x < 0n) { this.warn("negative scale, set to 0"); x = 0n; }
        this.scale = Number(x > 2147483647n ? 2147483647n : x);
        return;
      }
      if (n === "ibase") {
        let x = Number(nToInt(v));
        if (x < 2) { this.warn("ibase too small, set to 2"); x = 2; }
        if (x > 36) { this.warn("ibase too large, set to 36"); x = 36; }
        this.ibase = x; return;
      }
      if (n === "obase") {
        let x = Number(nToInt(v));
        if (x < 2) { this.warn("obase too small, set to 2"); x = 2; }
        if (x > 2147483647) x = 2147483647;
        this.obase = x; return;
      }
      if (n === "last") { this.last = v; return; }
      this.vars.set(n, v);
    }
    arr(n) { let a = this.arrays.get(n); if (!a) { a = new Map(); this.arrays.set(n, a); } return a; }
    warn(msg) { this.ctx.err("Runtime warning (func=" + this.func + ", adr=0): " + msg + "\n"); }
    getL(lv) {
      if (lv.k === "var") return this.getVar(lv.name);
      const i = this.index(lv.idx, lv.name);
      return this.arr(lv.name).get(i) || ZERO;
    }
    setL(lv, v) {
      if (lv.k === "var") return this.setVar(lv.name, v);
      this.arr(lv.name).set(this.index(lv.idx, lv.name), v);
    }
    index(e, name) {
      const i = Number(nToInt(this.eval(e)));
      if (i < 0 || i > 16777215) throw new BcErr("Array " + name + " subscript out of bounds.");
      return i;
    }
    tick() {
      if (++this.steps > 5000000) throw new BcErr("sandbox: too many steps (an endless loop?)");
      if ((this.steps & 1023) === 0 && Date.now() - this.t0 > 4000) throw new BcErr("sandbox: stopped after 4 seconds");
    }
    eval(e) {
      switch (e.k) {
        case "num": return nParse(e.raw, this.ibase);
        case "paren": return this.eval(e.e);
        case "var": case "elem": return this.getL(e);
        case "neg": return nNeg(this.eval(e.e));
        case "not": return nIsZero(this.eval(e.e)) ? ONE : ZERO;
        case "and": return !nIsZero(this.eval(e.l)) && !nIsZero(this.eval(e.r)) ? ONE : ZERO;
        case "or": return !nIsZero(this.eval(e.l)) || !nIsZero(this.eval(e.r)) ? ONE : ZERO;
        case "rel": {
          const c = nCmp(this.eval(e.l), this.eval(e.r));
          const r = { "<": c < 0, ">": c > 0, "<=": c <= 0, ">=": c >= 0, "==": c === 0, "!=": c !== 0 }[e.op];
          return r ? ONE : ZERO;
        }
        case "bin": return this.arith(e.op, this.eval(e.l), this.eval(e.r));
        case "asg": {
          let v = this.eval(e.e);
          if (e.op !== "=") v = this.arith(e.op[0], this.getL(e.lv), v);
          this.setL(e.lv, v);
          return this.getL(e.lv);
        }
        case "pre": {
          const v = (e.op === "++" ? nAdd : nSub)(this.getL(e.lv), ONE);
          this.setL(e.lv, v);
          return this.getL(e.lv);
        }
        case "post": {
          const old = this.getL(e.lv);
          this.setL(e.lv, (e.op === "++" ? nAdd : nSub)(old, ONE));
          return old;
        }
        case "fn": {
          const v = this.eval(e.e);
          if (e.f === "sqrt") return nSqrt(v, this.scale);
          if (e.f === "scale") return N(v.s);
          if (e.f === "abs") return v.v < 0n ? nNeg(v) : v;
          // length: significant digits
          const mag = v.v < 0n ? -v.v : v.v;
          if (mag === 0n) return N(v.s ? v.s : 1);
          const ip = mag / p10(v.s);
          return N(ip === 0n ? v.s : ip.toString().length + v.s);
        }
        case "read": throw new BcErr("read() is not available in this sandbox");
        case "call": return this.call(e);
        default: throw new BcErr("bad expression");
      }
    }
    arith(op, a, b) {
      switch (op) {
        case "+": return nAdd(a, b);
        case "-": return nSub(a, b);
        case "*": return nMul(a, b, this.scale);
        case "/": return nDiv(a, b, this.scale);
        case "%": return nMod(a, b, this.scale);
        case "^": return nPow(a, b, this.scale, (m) => this.warn(m));
        default: throw new BcErr("bad operator");
      }
    }
    call(e) {
      const f = this.funcs.get(e.name);
      if (!f) throw new BcErr("Function " + e.name + " not defined.");
      if (e.args.length !== f.params.length) throw new BcErr("Parameter number mismatch");
      const vals = e.args.map((a, i) => {
        if (a.arr != null) { if (!f.params[i].arr) throw new BcErr("Parameter type mismatch"); return new Map(this.arr(a.arr)); }
        if (f.params[i].arr) throw new BcErr("Parameter type mismatch");
        return this.eval(a.e);
      });
      const saved = [];
      const bind = (p, v) => {
        if (p.arr) { saved.push([p, this.arrays.get(p.name)]); this.arrays.set(p.name, v || new Map()); }
        else { saved.push([p, this.vars.get(p.name)]); this.vars.set(p.name, v || ZERO); }
      };
      f.params.forEach((p, i) => bind(p, vals[i]));
      f.autos.forEach((p) => bind(p, null));
      const prevFunc = this.func;
      this.func = e.name;
      if (++this.depth > 1500) { this.depth = 0; throw new BcErr("sandbox: function calls nested too deeply"); }
      try {
        for (const s of f.body) this.exec(s);
        return ZERO;
      } catch (x) {
        if (x instanceof BcReturn) return x.v;
        throw x;
      } finally {
        this.depth--;
        this.func = prevFunc;
        for (let i = saved.length - 1; i >= 0; i--) {
          const [p, old] = saved[i];
          if (p.arr) { if (old) this.arrays.set(p.name, old); else this.arrays.delete(p.name); }
          else if (old) this.vars.set(p.name, old); else this.vars.delete(p.name);
        }
      }
    }
    exec(s) {
      this.tick();
      switch (s.k) {
        case "expr": {
          const v = this.eval(s.e);
          if (s.e.k === "call" && (this.funcs.get(s.e.name) || {}).isVoid) return;
          if (s.e.k !== "asg") { this.printNum(v); this.last = v; }
          return;
        }
        case "str": this.out(s.s); return;
        case "print":
          for (const it of s.items) {
            if (it.s != null) this.out(it.s.replace(/\\([abfnrtq\\"])?/g, (m, c) => ({ a: "\x07", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t", q: '"', "\\": "\\", '"': '"' })[c] || "\\"));
            else { const v = this.eval(it.e); this.out(lineBreak(nFormat(v, this.obase))); this.last = v; }
          }
          return;
        case "block": for (const x of s.body) this.exec(x); return;
        case "if":
          if (!nIsZero(this.eval(s.c))) this.exec(s.then); else if (s.els) this.exec(s.els);
          return;
        case "while":
          while (!nIsZero(this.eval(s.c))) {
            this.tick();
            try { this.exec(s.body); } catch (x) { if (x instanceof BcLoop) { if (x.kind === "break") break; continue; } throw x; }
          }
          return;
        case "for":
          if (s.a) this.eval(s.a);
          for (;;) {
            this.tick();
            if (s.c && nIsZero(this.eval(s.c))) break;
            try { this.exec(s.body); } catch (x) {
              if (x instanceof BcLoop) { if (x.kind === "break") break; } else throw x;
            }
            if (s.s) this.eval(s.s);
          }
          return;
        case "break": throw new BcLoop("break");
        case "continue": throw new BcLoop("continue");
        case "return": throw new BcReturn(s.e ? this.eval(s.e) : ZERO);
        case "halt": throw new BcHalt();
        case "warranty":
          this.out("bc 1.08.2\nCopyright 1991-1994, 1997, 1998, 2000, 2004, 2006, 2008, 2012-2018, 2024 Free Software Foundation, Inc.\n\n" +
            "    This program is free software; you can redistribute it and/or modify\n    it under the terms of the GNU General Public License as published by\n" +
            "    the Free Software Foundation; either version 3 of the License , or\n    (at your option) any later version.\n\n" +
            "    This program is distributed in the hope that it will be useful,\n    but WITHOUT ANY WARRANTY; without even the implied warranty of\n" +
            "    MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the\n    GNU General Public License for more details.\n\n");
          return;
        case "limits":
          this.out("BC_BASE_MAX     = 2147483647\nBC_DIM_MAX      = 16777215\nBC_SCALE_MAX    = 2147483647\nBC_STRING_MAX   = 2147483647\nMAX Exponent    = 9223372036854775807\nNumber of vars  = 32767\n");
          return;
        default: throw new BcErr("bad statement");
      }
    }
    // run one source text; returns false after quit/halt
    runSource(src, name) {
      this.file = name;
      const toks = bcLex(src);
      const p = new BcParser(toks);
      for (;;) {
        let item;
        try {
          item = p.item();
        } catch (e) {
          if (e instanceof BcQuit) return false;
          if (!(e instanceof BcSyntax)) throw e;
          this.ctx.err(name + " " + e.line + ": " + e.msg + "\n");
          // GNU bc 1.08 reports syntax errors but still exits with status 0
          // recover: skip to the next newline
          while (!p.is("nl") && !p.is("eof")) p.next();
          continue;
        }
        if (!item) return true;
        if (item.k === "define") { this.funcs.set(item.name, item); continue; }
        try {
          this.depth = 0;
          for (const s of item.body) this.exec(s);
        } catch (e) {
          if (e instanceof BcHalt) return false;
          if (e instanceof BcErr) { this.ctx.err("Runtime error (func=" + this.func + ", adr=" + (e.adr || 3) + "): " + e.msg + "\n"); this.func = "(main)"; continue; }
          if (e instanceof BcLoop) { this.ctx.err(name + " " + p.peek().line + ": " + (e.kind === "break" ? "Break outside a for/while" : "Continue outside a for") + "\n"); continue; }
          if (e instanceof BcReturn) { this.ctx.err(name + " " + p.peek().line + ": Return outside of a function.\n"); continue; }
          throw e;
        }
      }
    }
  }
  const BC_BANNER = "bc 1.08.2\nCopyright 1991-1994, 1997, 1998, 2000, 2004, 2006, 2008, 2012-2018, 2024 Free Software Foundation, Inc.\n" +
    "This is free software with ABSOLUTELY NO WARRANTY.\nFor details type `warranty'. \n";
  reg("bc", {
    pkg: "bc", version: "1.08.2", summary: "an arbitrary precision calculator language",
    usage: "bc [ -hlwsqv ] [long-options] [  file ... ]",
    versionText: "bc 1.08.2\nCopyright 1991-1994, 1997, 1998, 2000, 2004, 2006, 2008, 2012-2018, 2024 Free Software Foundation, Inc.\n",
    flags: {
      "-l": "define the standard math library (s, c, a, l, e, j) and set scale to 20",
      "--mathlib": "define the standard math library (s, c, a, l, e, j) and set scale to 20",
      "-q": "do not print the normal GNU bc welcome", "--quiet": "do not print the normal GNU bc welcome",
      "-s": "process exactly the POSIX bc language", "--standard": "process exactly the POSIX bc language",
      "-w": "give warnings for extensions to POSIX bc", "--warn": "give warnings for extensions to POSIX bc",
      "-i": "force interactive mode", "--interactive": "force interactive mode",
      "-h": "print the usage and exit", "-v": "print the version information and exit",
    },
    description: [
      "bc reads programs from the files named on the command line and then from standard input. Numbers have as many digits as you need; the special variable scale sets how many digits are kept after the decimal point (default 0), ibase and obase set the input and output number bases.",
      "With -l the math library is loaded: s(x) sine, c(x) cosine, a(x) arctangent, l(x) natural logarithm, e(x) exponential and j(n,x) Bessel function, and scale starts at 20.",
    ],
    examples: [["echo '2^100' | bc", "a 31-digit integer, exactly"], ["echo 'scale=20; 4*a(1)' | bc -l", "pi to 20 decimal places"],
      ["echo 'obase=2; 10' | bc", "10 in binary: 1010"]],
    seeAlso: ["dc", "units"],
    fn(ctx) {
      const r = ctx.getopt({ short: "hilqsvw", long: { help: "h", interactive: "i", mathlib: "l", quiet: "q", standard: "s", version: "v", warn: "w" } });
      if (r.error) {
        // GNU bc prints the error on stderr and its usage on stdout
        ctx.err("bc: " + r.error + "\n");
        ctx.out("usage: bc [options] [file ...]\n  -h  --help         print this usage and exit\n" +
          "  -i  --interactive  force interactive mode\n  -l  --mathlib      use the predefined math routines\n" +
          "  -q  --quiet        don't print initial banner\n  -s  --standard     non-standard bc constructs are errors\n" +
          "  -w  --warn         warn about non-standard bc constructs\n  -v  --version      print version information and exit\n" +
          "\nPlease report bugs to <bug-bc@gnu.org>\n");
        return 1;
      }
      if (r.opts.h) { ctx.out(G.helpText("bc", ctx.def)); return 0; }
      if (r.opts.v) { ctx.out(ctx.def.versionText); return 0; }
      const bc = new Bc(ctx);
      bc.status = 0;
      if (r.opts.l) { bc.runSource(BC_LIB, "(lib)"); bc.scale = 20; }
      if (ctx.stdinTTY && !r.opts.q && !r.rest.length) ctx.out(BC_BANNER);
      for (const f of r.rest) {
        let src;
        try { src = ctx.fs.read(f); } catch (e) {
          if (!(e instanceof FsError)) throw e;
          ctx.err("File " + f + " is unavailable.\n");
          return 1;
        }
        if (!bc.runSource(src, f)) return bc.status;
      }
      bc.runSource(ctx.stdin, "(standard_in)");
      return bc.status;
    },
  });

  /* ---------------------------------------------------------------- */
  /* dc                                                                 */
  /* ---------------------------------------------------------------- */
  class DcErr { constructor(msg) { this.msg = msg; this.message = msg; } }
  class DcQuit { constructor(levels, all) { this.levels = levels; this.all = all; } }
  function dcRun(ctx, st, src) {
    // frames: { s: string, i: index }
    const frames = [{ s: src, i: 0 }];
    const stack = st.stack;
    const pop = () => stack.pop();
    const need = (n) => { if (stack.length < n) throw new DcErr("stack empty"); };
    const reg = (c) => { let r = st.regs.get(c); if (!r) { r = [{ v: null, arr: new Map() }]; st.regs.set(c, r); } return r; };
    const isStr = (x) => typeof x === "string";
    const numOnly = (x, y) => { if (isStr(x) || (y !== undefined && isStr(y))) throw new DcErr("non-numeric value"); };
    const print = (x) => (isStr(x) ? x : lineBreak(nFormat(x, st.obase), 70));
    let steps = 0;
    const t0 = Date.now();
    const execString = (s) => {
      const f = frames[frames.length - 1];
      if (f.i >= f.s.length && frames.length > 1) frames.pop(); // tail call
      frames.push({ s, i: 0 });
    };
    while (frames.length) {
      const f = frames[frames.length - 1];
      if (f.i >= f.s.length) { frames.pop(); continue; }
      if (++steps > 3000000) throw new DcErr("sandbox: too many steps (an endless loop?)");
      if ((steps & 1023) === 0 && Date.now() - t0 > 4000) throw new DcErr("sandbox: stopped after 4 seconds");
      const c = f.s[f.i++];
      try {
        if (/[0-9A-F._]/.test(c)) {
          let j = f.i - 1;
          let raw = "";
          if (c === "_") { raw = "-"; j++; }
          let seenDot = false;
          while (j < f.s.length && (/[0-9A-F]/.test(f.s[j]) || (f.s[j] === "." && !seenDot))) { if (f.s[j] === ".") seenDot = true; raw += f.s[j]; j++; }
          f.i = j;
          if (raw === "-" || raw === "") raw += "0";
          stack.push(nParse(raw === "." ? "0" : raw, st.ibase));
          continue;
        }
        switch (c) {
          case " ": case "\t": case "\n": case "\r": break;
          case "#": while (f.i < f.s.length && f.s[f.i] !== "\n") f.i++; break;
          case "[": {
            let depth = 1, j = f.i;
            while (j < f.s.length && depth) { if (f.s[j] === "[") depth++; else if (f.s[j] === "]") depth--; j++; }
            stack.push(f.s.slice(f.i, depth ? j : j - 1));
            f.i = j;
            break;
          }
          case "p": need(1); ctx.out(print(stack[stack.length - 1]) + "\n"); break;
          case "n": need(1); ctx.out(print(pop())); break;
          case "P": {
            need(1);
            const x = pop();
            if (isStr(x)) ctx.out(x);
            else {
              let v = nToInt(x); if (v < 0n) v = -v;
              let s = "";
              while (v > 0n) { s = String.fromCharCode(Number(v % 256n)) + s; v /= 256n; }
              ctx.out(s);
            }
            break;
          }
          case "f": for (let i = stack.length - 1; i >= 0; i--) ctx.out(print(stack[i]) + "\n"); break;
          case "+": case "-": case "*": case "/": case "%": case "^": {
            need(2);
            const b = stack[stack.length - 1], a = stack[stack.length - 2];
            numOnly(a, b);
            let r;
            if (c === "+") r = nAdd(a, b);
            else if (c === "-") r = nSub(a, b);
            else if (c === "*") r = nMul(a, b, st.k);
            else if (c === "/") { if (nIsZero(b)) throw new DcErr("divide by zero"); r = nDiv(a, b, st.k); }
            else if (c === "%") { if (nIsZero(b)) throw new DcErr("remainder by zero"); r = nMod(a, b, st.k); }
            else r = nPow(a, b, st.k, () => ctx.err("dc: warning: non-zero scale in exponent\n"));
            stack.length -= 2;
            stack.push(r);
            break;
          }
          case "~": {
            need(2);
            const b = stack[stack.length - 1], a = stack[stack.length - 2];
            numOnly(a, b);
            if (nIsZero(b)) throw new DcErr("divide by zero");
            stack.length -= 2;
            stack.push(nDiv(a, b, st.k), nMod(a, b, st.k));
            break;
          }
          case "|": {
            need(3);
            const m = stack[stack.length - 1], e = stack[stack.length - 2], b = stack[stack.length - 3];
            numOnly(m, e); numOnly(b);
            if (nIsZero(m)) throw new DcErr("remainder by zero");
            let base = nToInt(b), ex = nToInt(e), mod = nToInt(m);
            if (ex < 0n) throw new DcErr("negative exponent");
            let res = 1n; base %= mod;
            while (ex > 0n) { if (ex & 1n) res = (res * base) % mod; base = (base * base) % mod; ex >>= 1n; }
            stack.length -= 3;
            stack.push(N(res));
            break;
          }
          case "v": { need(1); const a = stack[stack.length - 1]; numOnly(a); if (a.v < 0n) throw new DcErr("square root of negative number"); stack.pop(); stack.push(nSqrt(a, st.k)); break; }
          case "c": stack.length = 0; break;
          case "d": need(1); stack.push(stack[stack.length - 1]); break;
          case "r": { need(2); const a = pop(), b = pop(); stack.push(a, b); break; }
          case "R": {
            need(1);
            const n = Number(nToInt(pop()));
            const k = Math.min(Math.abs(n), stack.length);
            if (k > 1) {
              if (n > 0) { const x = stack.splice(stack.length - k, 1)[0]; stack.push(x); }
              else { const x = stack.pop(); stack.splice(stack.length - k + 1, 0, x); }
            }
            break;
          }
          case "k": { need(1); const x = stack[stack.length - 1]; numOnly(x); const v = nToInt(x); if (v < 0n) throw new DcErr("scale must be a nonnegative number"); pop(); st.k = Number(v); break; }
          case "K": stack.push(N(st.k)); break;
          case "i": { need(1); const x = stack[stack.length - 1]; numOnly(x); const v = Number(nToInt(x)); if (v < 2 || v > 16) throw new DcErr("input base must be a number between 2 and 16 (inclusive)"); pop(); st.ibase = v; break; }
          case "I": stack.push(N(st.ibase)); break;
          case "o": { need(1); const x = stack[stack.length - 1]; numOnly(x); const v = Number(nToInt(x)); if (v < 2) throw new DcErr("output base must be a number greater than 1"); pop(); st.obase = v; break; }
          case "O": stack.push(N(st.obase)); break;
          case "z": stack.push(N(stack.length)); break;
          case "Z": { need(1); const x = pop(); if (isStr(x)) stack.push(N(x.length)); else { const m = x.v < 0n ? -x.v : x.v; stack.push(N(m === 0n ? (x.s || 1) : m.toString().length)); } break; }
          case "X": { need(1); const x = pop(); stack.push(N(isStr(x) ? 0 : x.s)); break; }
          case "a": {
            need(1);
            const x = pop();
            if (isStr(x)) stack.push(x.slice(0, 1));
            else { let v = nToInt(x) % 256n; if (v < 0n) v += 256n; stack.push(String.fromCharCode(Number(v))); }
            break;
          }
          case "x": { need(1); const x = pop(); if (isStr(x)) execString(x); else stack.push(x); break; }
          case "?": {
            const line = readLn(ctx);
            if (line != null) execString(String(line).replace(/\n$/, ""));
            break;
          }
          case "q": { if (frames.length <= 2) throw new DcQuit(0, true); frames.length -= 2; break; }
          case "Q": {
            if (!stack.length) throw new DcErr("Q command requires a number >= 0");
            const x = stack[stack.length - 1];
            if (isStr(x) || x.v < 0n) throw new DcErr("Q command requires a number >= 0");
            pop();
            const n = Number(nToInt(x));
            frames.length = Math.max(1, frames.length - n);
            if (frames.length === 1 && n >= 1) frames[0].i = frames[0].i; // top level keeps going
            break;
          }
          case "s": case "S": case "l": case "L": case ":": case ";": {
            if (f.i >= f.s.length) throw new DcErr("unexpected end of input");
            const r = reg(f.s[f.i++]);
            const arrIndex = () => { // the index is popped first; a string or a negative number is refused
              const x = stack[stack.length - 1];
              if (isStr(x) || x.v < 0n) { pop(); throw new DcErr("array index must be a nonnegative integer"); }
              return Number(nToInt(pop()));
            };
            if (c === "s") { need(1); r[r.length - 1].v = pop(); }
            else if (c === "S") { need(1); r.push({ v: pop(), arr: new Map() }); }
            else if (c === "l") { const v = r[r.length - 1].v; stack.push(v == null ? ZERO : v); }
            else if (c === "L") {
              if (r.length <= 1 && r[0].v == null) throw new DcErr("stack register '" + f.s[f.i - 1] + "' (0" + f.s.charCodeAt(f.i - 1).toString(8) + ") is empty");
              const top = r.length > 1 ? r.pop() : { v: r[0].v };
              if (r.length === 0 || top === r[0]) r[0].v = null;
              stack.push(top.v == null ? ZERO : top.v);
            } else if (c === ":") { need(2); const idx = arrIndex(); r[r.length - 1].arr.set(idx, pop()); }
            else { need(1); const idx = arrIndex(); const v = r[r.length - 1].arr.get(idx); stack.push(v == null ? ZERO : v); }
            break;
          }
          case "<": case ">": case "=": case "!": {
            let op = c;
            if (c === "!") {
              const n2 = f.s[f.i];
              if (n2 === "<" || n2 === ">" || n2 === "=") { op = "!" + n2; f.i++; }
              else { // shell command: not available
                let j = f.i; while (j < f.s.length && f.s[j] !== "\n") j++;
                ctx.err("dc: running shell commands with ! is not available in this sandbox\n");
                f.i = j;
                break;
              }
            }
            if (f.i >= f.s.length) throw new DcErr("unexpected end of input");
            const rc = f.s[f.i++];
            let elseReg = null;
            if (f.s[f.i] === "e" && f.s[f.i + 1] != null) { elseReg = f.s[f.i + 1]; f.i += 2; }
            need(2);
            const a = pop(), b = pop();
            numOnly(a, b);
            const cmp = nCmp(a, b);
            const t = { "<": cmp < 0, ">": cmp > 0, "=": cmp === 0, "!<": cmp >= 0, "!>": cmp <= 0, "!=": cmp !== 0 }[op];
            const target = t ? rc : elseReg;
            if (target != null) {
              const r = reg(target);
              const m = r[r.length - 1].v;
              if (typeof m === "string") execString(m);
              else if (m != null) stack.push(m);
            }
            break;
          }
          default:
            ctx.err("dc: '" + c + "' (0" + c.charCodeAt(0).toString(8) + ") unimplemented\n");
        }
      } catch (e) {
        // sandbox limits stop the whole run; ordinary errors only skip the command, as in GNU dc
        if ((e instanceof DcErr || e instanceof BcErr) && /^sandbox:/.test(e.msg)) throw new DcErr(e.msg);
        if (e instanceof DcErr || e instanceof BcErr) { ctx.err("dc: " + e.msg + "\n"); continue; }
        throw e;
      }
    }
  }
  reg("dc", {
    pkg: "bc", version: "1.5.2", summary: "an arbitrary precision calculator",
    usage: "dc [OPTION] [file ...]",
    versionText: "dc 1.5.2 (GNU bc 1.08.2)\nCopyright 1994, 1997, 1998, 2000, 2001, 2003-2006, 2008, 2010, 2012-2017, 2024 Free Software Foundation, Inc.\n" +
      "This is free software; see the source for copying conditions.  There is NO\nwarranty; not even for MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE,\nto the extent permitted by law.\n",
    flags: {
      "-e": "add the commands in SCRIPT to the set of commands to be run", "--expression": "add the commands in SCRIPT to the set of commands to be run",
      "-f": "add the contents of FILE to the set of commands to be run", "--file": "add the contents of FILE to the set of commands to be run",
      "-h": "display this help and exit", "-V": "output version information and exit",
    },
    description: [
      "dc is a reverse-Polish (postfix) desk calculator with unlimited precision. Numbers are pushed on a stack; operators pop their operands and push the result. p prints the top of the stack, f prints the whole stack, k sets the number of decimal places, i and o the input and output bases.",
      "Registers (s, l, S, L), strings in [brackets], macros (x) and conditionals (<r >r =r) make it a small programming language.",
    ],
    examples: [["echo '2 3 + p' | dc", "prints 5"], ["dc -e '10k 1 3 / p'", "prints .3333333333"], ["dc -e '2 100 ^ p'", "2 to the 100th power"]],
    seeAlso: ["bc"],
    fn(ctx) {
      const r = ctx.getopt({ short: "e:f:hV", long: { expression: "e", file: "f", help: "h", version: "V" } });
      if (r.error) return ctx.usage(r.error);
      if (r.opts.h) { ctx.out(G.helpText("dc", ctx.def)); return 0; }
      if (r.opts.V) { ctx.out(ctx.def.versionText); return 0; }
      const st = { stack: [], regs: new Map(), k: 0, ibase: 10, obase: 10 };
      const sources = [];
      for (const [k, v] of r.order) {
        if (k === "e") sources.push(v);
        else if (k === "f") { const t = readArg(ctx, v); if (t == null) return 1; sources.push(t); }
      }
      for (const f of r.rest) {
        let t;
        try { t = ctx.fs.read(f); } catch (e) { if (!(e instanceof FsError)) throw e; ctx.err("dc: Could not open file " + f + "\n"); continue; } // GNU dc goes on, status 0
        sources.push(t);
      }
      const useStdin = !r.opts.e && !r.opts.f && !r.rest.length;
      if (useStdin) sources.push(ctx.stdin);
      try {
        for (const s of sources) dcRun(ctx, st, s);
      } catch (e) {
        if (e instanceof DcQuit) return 0;
        if (e instanceof DcErr) { ctx.err("dc: " + e.msg + "\n"); return 1; }
        if (e instanceof RangeError) { ctx.err("dc: sandbox: macros nested too deeply\n"); return 1; }
        throw e;
      }
      return 0;
    },
  });

  /* ---------------------------------------------------------------- */
  /* units                                                              */
  /* ---------------------------------------------------------------- */
  const UNIT_BASES = ["A", "bit", "cd", "K", "kg", "m", "mol", "s"];
  // name definition   (a small subset of GNU units' definitions.units)
  const UNIT_DEFS = `
m !
kg !
s !
A !
K !
mol !
cd !
bit !
radian 1
sr 1
steradian sr
meter m
metre m
gram 1|1000 kg
g gram
second s
sec s
ampere A
amp A
kelvin K
mole mol
candela cd
minute 60 s
min minute
hour 60 min
hr hour
h planck
day 24 hr
d day
week 7 day
wk week
fortnight 14 day
year 365.242198781 day
yr year
month 1|12 year
mo month
decade 10 year
century 100 year
millennium 1000 year
c 299792458 m/s
lightspeed c
planck 6.62607015e-34 J s
hbar planck / 2 pi
boltzmann 1.380649e-23 J/K
k boltzmann
avogadro 6.02214076e23 / mol
N_A avogadro
e 1.602176634e-19 C
G 6.67430e-11 N m^2 / kg^2
gravity 9.80665 m/s^2
force gravity
pi 3.14159265358979323846
percent 0.01
%  percent
ppm 1e-6
dozen 12
gross 144
hundred 100
thousand 1000
million 1e6
billion 1e9
trillion 1e12
newton kg m / s^2
N newton
joule N m
J joule
watt J/s
W watt
coulomb A s
C coulomb
volt W/A
V volt
ohm V/A
siemens A/V
S siemens
farad C/V
F farad
weber V s
Wb weber
henry Wb/A
H henry
tesla Wb/m^2
T tesla
hertz /s
Hz hertz
pascal N/m^2
Pa pascal
lumen cd sr
lm lumen
lux lm/m^2
lx lux
becquerel /s
Bq becquerel
gray J/kg
Gy gray
sievert J/kg
Sv sievert
katal mol/s
degree pi/180 radian
deg degree
arcminute 1|60 degree
arcmin arcminute
arcsecond 1|60 arcmin
arcsec arcsecond
turn 2 pi radian
revolution turn
rev turn
rpm rev/minute
liter 1|1000 m^3
litre liter
l liter
L liter
cc cm^3
are 100 m^2
hectare 100 are
ha hectare
angstrom 1e-10 m
micron 1e-6 m
fermi 1e-15 m
au 149597870700 m
astronomicalunit au
lightyear c julianyear
ly lightyear
lightsecond c s
julianyear 365.25 day
parsec au / tan(arcsec)
pc parsec
inch 2.54 cm
in inch
foot 12 inch
feet foot
ft foot
yard 3 ft
yd yard
mile 5280 ft
mi mile
nauticalmile 1852 m
nmi nauticalmile
knot nauticalmile / hr
kt knot
furlong 660 ft
chain 66 ft
rod 16.5 ft
fathom 6 ft
league 3 mile
hand 4 inch
mil 1|1000 inch
thou mil
point 1|72 inch
pica 12 point
acre 43560 ft^2
mph mile/hr
kph km/hr
fps ft/s
mpg mile/gallon
pound 0.45359237 kg
lb pound
lbm pound
ounce 1|16 lb
oz ounce
grain 1|7000 lb
gr grain
stone 14 lb
ton 2000 lb
shortton ton
longton 2240 lb
tonne 1000 kg
t tonne
metricton tonne
carat 0.2 gram
ct carat
slug lbf s^2 / ft
lbf lb gravity
kgf kg gravity
poundforce lbf
dyne g cm / s^2
dyn dyne
erg dyne cm
gallon 231 in^3
gal gallon
quart 1|4 gallon
qt quart
pint 1|2 quart
pt pint
cup 1|2 pint
floz 1|8 cup
fluidounce floz
tablespoon 1|2 floz
tbsp tablespoon
teaspoon 1|3 tablespoon
tsp teaspoon
barrel 42 gallon
bbl barrel
ukgallon 4.54609 l
calorie 4.184 J
cal calorie
kcal kilocalorie
Calorie kilocalorie
btu 1055.05585262 J
BTU btu
therm 100000 btu
electronvolt e V
eV electronvolt
Wh W hr
horsepower 550 ft lbf / s
hp horsepower
amu 1.66053906660e-27 kg
dalton amu
Da dalton
atm 101325 Pa
atmosphere atm
bar 1e5 Pa
torr 1|760 atm
mmHg 133.322387415 Pa
inHg 3386.388640341 Pa
psi lbf/in^2
poise 1|10 Pa s
P poise
stokes cm^2 / s
St stokes
gauss 1e-4 T
Gs gauss
maxwell 1e-8 Wb
Mx maxwell
curie 3.7e10 Bq
Ci curie
rem 1|100 Sv
roentgen 2.58e-4 C/kg
R roentgen
footcandle lumen/ft^2
fc footcandle
nit cd/m^2
byte 8 bit
B byte
octet 8 bit
nibble 4 bit
bps bit/s
baud /s
Ah A hr
mAh milliamp hr
molar mol/liter
M molar
acrefoot acre ft
cord 128 ft^3
`;
  const UNIT_PREFIXES = `
yotta 1e24
Y yotta
zetta 1e21
Z zetta
exa 1e18
E exa
peta 1e15
P peta
tera 1e12
T tera
giga 1e9
G giga
mega 1e6
M mega
kilo 1e3
k kilo
hecto 1e2
h hecto
deka 1e1
da deka
deca deka
deci 1e-1
d deci
centi 1e-2
c centi
milli 1e-3
m milli
micro 1e-6
u micro
µ micro
nano 1e-9
n nano
pico 1e-12
p pico
femto 1e-15
f femto
atto 1e-18
a atto
zepto 1e-21
z zepto
yocto 1e-24
y yocto
kibi 1024
Ki kibi
mebi 1048576
Mi mebi
gibi 1073741824
Gi gibi
tebi 1099511627776
Ti tebi
pebi 1125899906842624
Pi pebi
`;
  // nonlinear units: name -> { to(x) -> base value (K), from(v) -> x, dim, min }
  const UNIT_FUNCS = {
    tempC: { def: "tempC(x) = x K + stdtemp", to: (x) => x + 273.15, from: (v) => v - 273.15, dim: "K", min: -273.15 },
    tempcelsius: { alias: "tempC" },
    celsius: { alias: "tempC" },
    tempF: { def: "tempF(x) = (x+(-32)) degF + stdtemp", to: (x) => (x + 459.67) * 5 / 9, from: (v) => v * 9 / 5 - 459.67, dim: "K", min: -459.67 },
    tempfahrenheit: { alias: "tempF" },
    fahrenheit: { alias: "tempF" },
    tempK: { def: "tempK(x) = x K", to: (x) => x, from: (v) => v, dim: "K", min: 0 },
    tempkelvin: { alias: "tempK" },
    tempR: { def: "tempR(x) = x degR", to: (x) => x * 5 / 9, from: (v) => v * 9 / 5, dim: "K", min: 0 },
    temprankine: { alias: "tempR" },
  };
  const MATH_FUNCS = {
    sqrt: (q) => qPow(q, 0.5), cuberoot: (q) => qPow(q, 1 / 3),
    ln: (q) => dimless(q, Math.log), log: (q) => dimless(q, Math.log10), log2: (q) => dimless(q, Math.log2), exp: (q) => dimless(q, Math.exp),
    sin: (q) => dimless(q, Math.sin), cos: (q) => dimless(q, Math.cos), tan: (q) => dimless(q, Math.tan),
    asin: (q) => dimless(q, Math.asin), acos: (q) => dimless(q, Math.acos), atan: (q) => dimless(q, Math.atan),
  };
  class UnitErr { constructor(msg) { this.msg = msg; } }
  const qMul = (a, b) => { const d = Object.assign({}, a.d); for (const k in b.d) d[k] = (d[k] || 0) + b.d[k]; return { n: a.n * b.n, d: clean(d) }; };
  const qDiv = (a, b) => { const d = Object.assign({}, a.d); for (const k in b.d) d[k] = (d[k] || 0) - b.d[k]; return { n: a.n / b.n, d: clean(d) }; };
  function qPow(a, p) {
    const d = {};
    for (const k in a.d) {
      const e = a.d[k] * p;
      if (Math.abs(e - Math.round(e)) > 1e-9) throw new UnitErr("Unit not a root");
      d[k] = Math.round(e);
    }
    return { n: Math.pow(a.n, p), d: clean(d) };
  }
  function clean(d) { const o = {}; for (const k in d) if (d[k]) o[k] = d[k]; return o; }
  function dimless(q, f) { if (Object.keys(q.d).length) throw new UnitErr("Function argument must be dimensionless"); return { n: f(q.n), d: {} }; }
  const sameDim = (a, b) => { const ka = Object.keys(a.d), kb = Object.keys(b.d); return ka.length === kb.length && ka.every((k) => a.d[k] === b.d[k]); };
  function dimString(d, withOne) {
    const order = (x, y) => x.toLowerCase() < y.toLowerCase() ? -1 : x.toLowerCase() > y.toLowerCase() ? 1 : x < y ? -1 : 1;
    const ks = Object.keys(d).sort(order);
    const fmt = (k, e) => k + (e === 1 ? "" : "^" + e);
    const num = ks.filter((k) => d[k] > 0).map((k) => fmt(k, d[k]));
    const den = ks.filter((k) => d[k] < 0).map((k) => fmt(k, -d[k]));
    let s = num.join(" ");
    if (den.length) s += (s ? " " : "") + "/ " + den.join(" ");
    return s;
  }
  function qString(q) { const ds = dimString(q.d); return fmtG(q.n, 8) + (ds ? " " + ds : ""); }
  let UNITS = null;
  function unitTables() {
    if (UNITS) return UNITS;
    const defs = new Map(), prefixes = new Map();
    for (const l of UNIT_DEFS.split("\n")) { const m = /^(\S+)\s+(.*)$/.exec(l.trim()); if (m) defs.set(m[1], m[2].trim()); }
    for (const l of UNIT_PREFIXES.split("\n")) { const m = /^(\S+)\s+(.*)$/.exec(l.trim()); if (m) prefixes.set(m[1], m[2].trim()); }
    UNITS = { defs, prefixes, cache: new Map(), plist: Array.from(prefixes.keys()).sort((a, b) => b.length - a.length) };
    return UNITS;
  }
  function unitLookup(name, depth) {
    const T = unitTables();
    if (T.cache.has(name)) return T.cache.get(name);
    if ((depth || 0) > 40) throw new UnitErr("Unit definition loop for '" + name + "'");
    let r = null;
    const def = T.defs.get(name);
    if (def != null) {
      if (def === "!") r = { n: 1, d: { [name]: 1 } };
      else r = unitEval(def, (depth || 0) + 1);
    }
    if (!r && T.prefixes.has(name)) r = unitEval(T.prefixes.get(name), (depth || 0) + 1);
    if (!r) {
      // plurals
      for (const [re, rep] of [[/s$/, ""], [/es$/, ""], [/ies$/, "y"]]) {
        if (re.test(name) && name.length > 2) {
          const base = name.replace(re, rep);
          if (T.defs.has(base)) { r = unitLookup(base, (depth || 0) + 1); break; }
        }
      }
    }
    if (!r) {
      for (const p of T.plist) {
        if (name.length > p.length && name.startsWith(p)) {
          const rest = name.slice(p.length);
          let u = null;
          try { u = unitLookupStrict(rest, (depth || 0) + 1); } catch (e) { if (!(e instanceof UnitErr)) throw e; }
          if (u) { r = qMul(unitEval(T.prefixes.get(p), (depth || 0) + 1), u); break; }
        }
      }
    }
    if (r) T.cache.set(name, r);
    return r;
  }
  function unitLookupStrict(name, depth) {
    const r = unitLookup(name, depth);
    if (!r) throw new UnitErr("Unknown unit '" + name + "'");
    return r;
  }
  function unitTokens(src) {
    const toks = [];
    let i = 0;
    while (i < src.length) {
      const c = src[i];
      if (/\s/.test(c)) { i++; continue; }
      let m;
      if ((m = /^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/.exec(src.slice(i)))) { toks.push({ t: "num", v: parseFloat(m[0]) }); i += m[0].length; continue; }
      if (src.startsWith("**", i)) { toks.push({ t: "op", v: "^" }); i += 2; continue; }
      if ("*/^|()+-".indexOf(c) >= 0) { toks.push({ t: "op", v: c }); i++; continue; }
      if ((m = /^[A-Za-z_%µ][A-Za-z_%µ0-9]*/.exec(src.slice(i)))) {
        let w = m[0];
        // trailing digits are an exponent: m2 = m^2, cm3 = cm^3
        const e = /^(.*[^0-9.])([2-9])$/.exec(w);
        i += w.length;
        if (w === "per") { toks.push({ t: "op", v: "/" }); continue; }
        if (e && !unitTables().defs.has(w) && src[i] !== "(") { toks.push({ t: "name", v: e[1] }); toks.push({ t: "op", v: "^" }); toks.push({ t: "num", v: +e[2] }); continue; }
        toks.push({ t: "name", v: w });
        continue;
      }
      throw new UnitErr("Parse error");
    }
    return toks;
  }
  function unitEval(src, depth) {
    const toks = unitTokens(src);
    let i = 0;
    const peek = () => toks[i];
    const isOp = (v) => toks[i] && toks[i].t === "op" && toks[i].v === v;
    const expr = () => {
      let a = product();
      while (isOp("+") || isOp("-")) {
        const op = toks[i++].v;
        const b = product();
        if (!sameDim(a, b)) throw new UnitErr("Sum of non-conformable values");
        a = { n: op === "+" ? a.n + b.n : a.n - b.n, d: a.d };
      }
      return a;
    };
    const product = () => {
      let a = juxt();
      while (isOp("*") || isOp("/")) {
        const op = toks[i++].v;
        const b = juxt();
        a = op === "*" ? qMul(a, b) : qDiv(a, b);
      }
      return a;
    };
    const startsFactor = () => { const t = peek(); return t && (t.t === "num" || t.t === "name" || (t.t === "op" && t.v === "(")); };
    const juxt = () => {
      if (isOp("/")) { i++; return qDiv({ n: 1, d: {} }, power()); }
      let a = power();
      while (startsFactor()) a = qMul(a, power());
      return a;
    };
    const power = () => {
      const a = unary();
      if (isOp("^")) {
        i++;
        let neg = false;
        if (isOp("-")) { neg = true; i++; }
        const e = unary();
        if (Object.keys(e.d).length) throw new UnitErr("Exponent not dimensionless");
        return qPow(a, neg ? -e.n : e.n);
      }
      return a;
    };
    const unary = () => {
      if (isOp("-")) { i++; const a = unary(); return { n: -a.n, d: a.d }; }
      return primary();
    };
    const primary = () => {
      const t = toks[i++];
      if (!t) throw new UnitErr("Parse error");
      if (t.t === "num") {
        if (isOp("|")) {
          i++;
          const d = toks[i++];
          if (!d || d.t !== "num") throw new UnitErr("Parse error");
          return { n: t.v / d.v, d: {} };
        }
        return { n: t.v, d: {} };
      }
      if (t.t === "op" && t.v === "(") {
        const a = expr();
        if (!isOp(")")) throw new UnitErr("Parse error");
        i++;
        return a;
      }
      if (t.t === "name") {
        if (isOp("(")) {
          const fname = t.v;
          i++;
          const a = expr();
          if (!isOp(")")) throw new UnitErr("Parse error");
          i++;
          let nf = UNIT_FUNCS[fname];
          if (nf && nf.alias) nf = UNIT_FUNCS[nf.alias];
          if (nf) {
            if (Object.keys(a.d).length) throw new UnitErr("Argument of function outside domain");
            if (a.n < nf.min) throw new UnitErr("Argument of function outside domain");
            return { n: nf.to(a.n), d: { K: 1 } };
          }
          if (MATH_FUNCS[fname]) return MATH_FUNCS[fname](a);
          throw new UnitErr("Unknown function '" + fname + "'");
        }
        return unitLookupStrict(t.v, depth);
      }
      throw new UnitErr("Parse error");
    };
    const r = expr();
    if (i < toks.length) throw new UnitErr("Parse error");
    return r;
  }
  function unitsCount() {
    const T = unitTables();
    return [T.defs.size, T.prefixes.size, Object.keys(UNIT_FUNCS).length];
  }
  // one conversion; returns exit status
  function unitsConvert(ctx, have, want, o) {
    const errOut = (m) => ctx.out(m);
    let h;
    try { h = unitEval(have); } catch (e) {
      if (!(e instanceof UnitErr)) throw e;
      if (/^Unknown unit/.test(e.msg)) errOut(e.msg + "\n");
      else errOut("Error in '" + have + "': " + e.msg + "\n");
      return 1;
    }
    const tab = o.terse ? "" : "\t";
    if (want == null || want === "") {
      const T = unitTables();
      const name = have.trim();
      const fn = UNIT_FUNCS[name] && (UNIT_FUNCS[name].alias ? UNIT_FUNCS[UNIT_FUNCS[name].alias] : UNIT_FUNCS[name]);
      if (fn) { ctx.out((o.terse ? "" : "        Definition: ") + fn.def + "\n" + (o.terse ? "" : "                    defined for x >= " + fn.min + "\n")); return 0; }
      const def = T.defs.get(name);
      const red = qString(h);
      if (def && def !== "!" && def !== red && !/^[\d.]+$/.test(def)) ctx.out((o.terse ? "" : "        Definition: ") + def + " = " + red + "\n");
      else ctx.out((o.terse ? "" : "        Definition: ") + red + "\n");
      return 0;
    }
    if (want.indexOf(";") >= 0) {
      // a unit list such as 'ft;in' or 'hr;min;sec': whole numbers of each unit, the rest in the last
      const names = want.split(";").map((x) => x.trim());
      if (names.some((x) => x === "")) { errOut("Error: blank unit not allowed\n"); return 1; }
      const qs = [];
      for (const nm of names) {
        let q;
        try { q = unitEval(nm); } catch (e) {
          if (!(e instanceof UnitErr)) throw e;
          errOut(/^Unknown unit/.test(e.msg) ? e.msg + "\n" : "Error in '" + nm + "': " + e.msg + "\n");
          return 1;
        }
        if (!sameDim(h, q)) { ctx.out("conformability error\n" + tab + qString(h) + "\n" + tab + qString(q) + "\n"); return 1; }
        qs.push(q);
      }
      const sign = h.n < 0 ? -1 : 1;
      let rest = Math.abs(h.n);
      const parts = qs.map((q, i) => {
        if (i === qs.length - 1) return rest / q.n;
        let k = Math.floor(rest / q.n);
        if ((k + 1) * q.n - rest < 1e-12 * Math.max(1, rest)) k++; // 59.9999999 min is 1 hr
        rest = Math.max(0, rest - k * q.n);
        return k;
      }).map((x, i) => (Math.abs(x) < 1e-12 * Math.max(1, Math.abs(h.n / qs[i].n)) ? 0 : x) * sign);
      if (o.terse) {
        let last = parts.length;
        while (last > 1 && parts[last - 1] === 0) last--;
        if (parts.every((x) => x === 0)) last = parts.length;
        ctx.out(parts.slice(0, last).map((x) => fmtG(x, 8)).join(";") + "\n");
      } else {
        let terms = parts.map((x, i) => fmtG(x, 8) + " " + names[i]).filter((t, i) => parts[i] !== 0);
        if (!terms.length) terms = ["0 " + names[names.length - 1]];
        ctx.out("\t" + (o.verbose ? have.trim() + " = " : "") + terms.join(" + ") + "\n");
      }
      return 0;
    }
    const wname = want.trim();
    let wf = UNIT_FUNCS[wname];
    if (wf && wf.alias) wf = UNIT_FUNCS[wf.alias];
    if (wf) {
      if (!sameDim(h, { n: 1, d: { K: 1 } })) {
        ctx.out("conformability error: conversion requires dimensions of 'K'\n" + (o.terse ? "" : "\t") + qString(h) + "\n" + (o.terse ? "" : "\t") + "1 K\n");
        return 1;
      }
      ctx.out(tab + fmtG(wf.from(h.n), 8) + "\n");
      return 0;
    }
    let w;
    try { w = unitEval(want); } catch (e) {
      if (!(e instanceof UnitErr)) throw e;
      if (/^Unknown unit/.test(e.msg)) errOut(e.msg + "\n");
      else errOut("Error in '" + want + "': " + e.msg + "\n");
      return 1;
    }
    if (!sameDim(h, w)) {
      // reciprocal conversion
      const inv = qDiv({ n: 1, d: {} }, w);
      if (sameDim(h, inv) && Object.keys(h.d).length) {
        if (!o.terse) ctx.out("\treciprocal conversion\n");
        ctx.out(tab + (o.terse ? "" : "* ") + fmtG(h.n / inv.n, 8) + "\n");
        if (!o.terse && !o.one) ctx.out("\t/ " + fmtG(inv.n / h.n, 8) + "\n");
        return 0;
      }
      ctx.out("conformability error\n" + tab + qString(h) + "\n" + tab + qString(w) + "\n");
      return 1;
    }
    const f = h.n / w.n;
    if (o.terse) ctx.out(fmtG(f, 8) + "\n");
    else if (o.verbose) {
      ctx.out("\t" + have.trim() + " = " + fmtG(f, 8) + " " + want.trim() + "\n");
      if (!o.one) ctx.out("\t" + have.trim() + " = (1 / " + fmtG(1 / f, 8) + ") " + want.trim() + "\n");
    } else {
      ctx.out("\t* " + fmtG(f, 8) + "\n");
      if (!o.one) ctx.out("\t/ " + fmtG(1 / f, 8) + "\n");
    }
    return 0;
  }
  reg("units", {
    pkg: "units", version: "2.27", summary: "unit conversion and calculation program",
    usage: "units [OPTION]... ['from-unit' ['to-unit']]",
    versionText: "GNU Units version 2.27\nWith readline, with UTF-8, locale C\n\nDefault units data file is '/usr/share/units/definitions.units'\n" +
      "Default personal units file: .units\n\nCopyright (C) 2026 Free Software Foundation, Inc.\nGNU Units comes with ABSOLUTELY NO WARRANTY.\n" +
      "You may redistribute copies of GNU Units\nunder the terms of the GNU General Public License.\n",
    flags: {
      "-t": "terse output: print only the conversion factor (or the result)", "--terse": "terse output: print only the conversion factor (or the result)",
      "-q": "suppress the prompts and statistics in interactive mode", "--quiet": "suppress the prompts and statistics in interactive mode",
      "-v": "verbose output: show the units being converted", "--verbose": "verbose output: show the units being converted",
      "-1": "print only the forward conversion (no inverse line)", "--one-line": "print only the forward conversion (no inverse line)",
      "-s": "same as --strict (accepted, no effect here)", "--strict": "do not convert reciprocals (accepted, no effect here)",
      "-V": "print version and data file information",
    },
    description: [
      "units converts quantities from one unit to another. Given two arguments it prints the factor to multiply by (*) and the inverse factor (/). With one argument it prints the definition in base SI units. With no arguments it asks 'You have:' and 'You want:' over and over, reading answers from standard input.",
      "Expressions may combine units with spaces or *, divide with / or per, raise powers with ^ (m^2, or m2), and use numbers such as 1|3 (one third). Temperatures that are not simple multiples use function notation: tempF(98.6) and tempC.",
      "This sandbox carries a few hundred common units; the real program knows several thousand, including currencies.",
    ],
    examples: [["units '10 miles' km", "10 miles is 16.09344 km"], ["units -t 'tempF(98.6)' tempC", "body temperature in Celsius: 37"],
      ["units '60 mph' 'm/s'", "speed conversion"], ["units -t '1 GiB' bytes", "1073741824"]],
    seeAlso: ["bc"],
    fn(ctx) {
      const r = ctx.getopt({ short: "tqv1sVh", long: { terse: "t", quiet: "q", silent: "q", verbose: "v", "one-line": "1", strict: "s", version: "V", help: "h" } });
      if (r.error) return ctx.usage(r.error);
      if (r.opts.V) { ctx.out(ctx.def.versionText); return 0; }
      if (r.opts.h) { ctx.out(G.helpText("units", ctx.def)); return 0; }
      const o = { terse: !!r.opts.t, verbose: !!r.opts.v, one: !!r.opts["1"] };
      if (r.rest.length > 2) { ctx.err("units: too many arguments (arguments must be quoted)\n"); return 1; }
      if (r.rest.length) return unitsConvert(ctx, r.rest[0], r.rest.length > 1 ? r.rest[1] : null, o);
      // interactive: alternate "You have:" / "You want:" lines from stdin
      const quiet = r.opts.q || r.opts.t;
      const [nu, np, nf] = unitsCount();
      if (!quiet) ctx.out(nu + " units, " + np + " prefixes, " + nf + " nonlinear units\n\n");
      const input = lines(ctx.stdin);
      let i = 0;
      while (true) {
        if (!quiet) ctx.out("You have: ");
        if (i >= input.length) break;
        const have = input[i++].trim();
        if (have === "" ) continue;
        if (have === "quit" || have === "exit") break;
        if (!quiet) ctx.out("You want: ");
        if (i >= input.length) { unitsConvert(ctx, have, null, o); break; }
        const want = input[i++].trim();
        unitsConvert(ctx, have, want === "" ? null : want, o);
      }
      if (!quiet) ctx.out("\n");
      if (ctx.stdinTTY && !input.length && !quiet) ctx.err("(In this sandbox, units reads its 'You have:'/'You want:' answers from standard input: try  printf '10 miles\\nkm\\n' | units  or  units '10 miles' km)\n");
      return 0;
    },
  });

  /* ---------------------------------------------------------------- */
  /* datamash                                                           */
  /* ---------------------------------------------------------------- */
  const DM_NUMERIC = new Set(["sum", "min", "max", "absmin", "absmax", "range", "mean", "trimmean", "median", "q1", "q3", "iqr", "perc",
    "mode", "antimode", "pstdev", "sstdev", "pvar", "svar", "mad", "madraw", "geomean", "harmmean"]);
  // per-line operations print one result per input line; pair operations take "X:Y"
  const DM_LINE = new Set(["base64", "debase64", "md5", "sha1", "sha256", "round", "floor", "ceil", "trunc", "frac", "dirname", "basename", "cut"]);
  const DM_PAIR = new Set(["pcov", "scov", "ppearson", "spearson", "dotprod"]);
  const DM_OPS = new Set(Array.from(DM_NUMERIC).concat(["count", "first", "last", "rand", "unique", "collapse", "countunique"],
    Array.from(DM_LINE), Array.from(DM_PAIR)));
  function dmLine(op, s) {
    const v = Number(String(s).trim());
    switch (op) {
      case "round": return (v < 0 ? -Math.round(-v) : Math.round(v)) + 0; // halves away from zero, like C round(); no "-0"
      case "floor": return Math.floor(v) + 0;
      case "ceil": return Math.ceil(v) + 0;
      case "trunc": return Math.trunc(v) + 0;
      case "frac": return v - Math.trunc(v);
      case "md5": return md5(s);
      case "sha1": return sha1(s);
      case "sha256": return sha256(s);
      case "base64": return btoa(asBytes(s));
      case "debase64": try { return atob(s); } catch (e) { return null; }
      case "basename": { const t = s.replace(/\/+$/, ""); return t === "" ? (s ? "/" : "") : t.slice(t.lastIndexOf("/") + 1); }
      case "dirname": { const t = s.replace(/\/+$/, ""); const k = t.lastIndexOf("/"); return t === "" && s ? "/" : k < 0 ? "." : k === 0 ? "/" : t.slice(0, k).replace(/\/+$/, "") || "/"; }
      default: return s;
    }
  }
  function dmPair(op, xs, ys) {
    const n = xs.length;
    const mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
    let sxy = 0, sxx = 0, syy = 0, dot = 0;
    for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; syy += (ys[i] - my) ** 2; dot += xs[i] * ys[i]; }
    switch (op) {
      case "dotprod": return dot;
      case "pcov": return sxy / n;
      case "scov": return n > 1 ? sxy / (n - 1) : NaN;
      default: return n > 1 ? sxy / Math.sqrt(sxx * syy) : NaN; // pearson: the same for p and s
    }
  }
  function dmQuantile(sorted, p) {
    const n = sorted.length;
    if (!n) return NaN;
    const h = (n - 1) * p;
    const lo = Math.floor(h);
    return sorted[lo] + (h - lo) * ((sorted[Math.min(lo + 1, n - 1)]) - sorted[lo]);
  }
  function dmApply(op, param, vals) {
    const nums = vals;
    const n = nums.length;
    const sorted = () => nums.slice().sort((a, b) => a - b);
    const mean = () => nums.reduce((a, b) => a + b, 0) / n;
    const variance = (s) => { const m = mean(); return nums.reduce((a, b) => a + (b - m) * (b - m), 0) / (n - s); };
    switch (op) {
      case "count": return vals.length;
      case "sum": return nums.reduce((a, b) => a + b, 0);
      case "min": return Math.min.apply(null, nums);
      case "max": return Math.max.apply(null, nums);
      case "absmin": return nums.reduce((a, b) => (Math.abs(b) < Math.abs(a) ? b : a));
      case "absmax": return nums.reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a));
      case "range": return Math.max.apply(null, nums) - Math.min.apply(null, nums);
      case "mean": return mean();
      case "geomean": return Math.exp(nums.reduce((a, b) => a + Math.log(b), 0) / n);
      case "harmmean": return n / nums.reduce((a, b) => a + 1 / b, 0);
      case "trimmean": {
        const p = param == null ? 0.2 : param;
        const s = sorted(), k = Math.floor(n * p);
        const t = s.slice(k, n - k);
        return t.length ? t.reduce((a, b) => a + b, 0) / t.length : NaN;
      }
      case "median": return dmQuantile(sorted(), 0.5);
      case "q1": return dmQuantile(sorted(), 0.25);
      case "q3": return dmQuantile(sorted(), 0.75);
      case "iqr": { const s = sorted(); return dmQuantile(s, 0.75) - dmQuantile(s, 0.25); }
      case "perc": return dmQuantile(sorted(), (param == null ? 95 : param) / 100);
      case "mode": case "antimode": {
        const counts = new Map();
        for (const x of sorted()) counts.set(x, (counts.get(x) || 0) + 1);
        let best = null, bc = op === "mode" ? -1 : Infinity;
        for (const [x, c] of counts) if (op === "mode" ? c > bc : c < bc) { best = x; bc = c; }
        return best;
      }
      case "pvar": return variance(0);
      case "svar": return n > 1 ? variance(1) : NaN;
      case "pstdev": return Math.sqrt(variance(0));
      case "sstdev": return n > 1 ? Math.sqrt(variance(1)) : NaN;
      case "mad": case "madraw": {
        const s = sorted(), med = dmQuantile(s, 0.5);
        const dev = s.map((x) => Math.abs(x - med)).sort((a, b) => a - b);
        return dmQuantile(dev, 0.5) * (op === "mad" ? 1.4826 : 1);
      }
      default: return NaN;
    }
  }
  reg("datamash", {
    pkg: "datamash", version: "1.9", summary: "command-line calculations on tabular text data",
    usage: "datamash [OPTION] op [fld] [op fld ...]",
    flags: {
      "-g": "group via fields X,[Y,Z]; same as 'groupby X,Y,Z'", "--group": "group via fields X,[Y,Z]",
      "-s": "sort the input before grouping", "--sort": "sort the input before grouping",
      "-t": "use X instead of TAB as field delimiter", "--field-separator": "use X instead of TAB as field delimiter",
      "-W": "use whitespace (one or more spaces and/or tabs) for field delimiters", "--whitespace": "use whitespace (one or more spaces and/or tabs) for field delimiters",
      "--header-in": "first input line is column headers", "--header-out": "print column headers as first line",
      "-H": "same as '--header-in --header-out'", "--headers": "same as '--header-in --header-out'",
      "-i": "ignore upper/lower case when comparing text", "--ignore-case": "ignore upper/lower case when comparing text",
      "--narm": "skip NA/NaN values", "-C": "skip comment lines (starting with '#' or ';')", "--skip-comments": "skip comment lines",
      "--output-delimiter": "use X instead as output field delimiter", "-R": "round numeric output to N decimal places", "--round": "round numeric output to N decimal places",
      "-f": "print all fields of the first line in each group, then the result", "--full": "print entire input line before op results",
    },
    description: [
      "datamash reads tab-separated (or -t / -W separated) columns and computes per-column statistics: count, sum, min, max, mean, median, q1, q3, iqr, perc, mode, pstdev, sstdev, pvar, svar, mad, unique, collapse, countunique, first, last and more. With -g it computes them per group of consecutive lines that share the grouping fields (add -s to sort first).",
      "Other operations: transpose, reverse (swap columns), check (verify every line has the same number of fields), rmdup N (drop lines with a repeated key).",
    ],
    examples: [["seq 10 | datamash sum 1 mean 1", "55 and 5.5"], ["datamash -t, --header-in -s -g dept count 1 mean 2 < people.csv", "people per department and average age"]],
    seeAlso: ["sort", "awk"],
    fn(ctx) {
      const r = ctx.getopt({ short: "g:st:WHiCR:f", long: { group: "g", sort: "s", "field-separator": "t", whitespace: "W", "header-in": "header-in", "header-out": "header-out",
        headers: "H", "ignore-case": "i", narm: "narm", "skip-comments": "C", "output-delimiter": "output-delimiter:", round: "R", full: "f", "no-strict": "no-strict", "filler": "filler:" } });
      if (r.error) return ctx.usage(r.error);
      const o = r.opts;
      if (o.t != null && o.t.length !== 1) { ctx.err("datamash: the delimiter must be a single character\n"); return 1; }
      const delim = o.t != null ? o.t : "\t";
      const outDelim = o["output-delimiter"] != null ? o["output-delimiter"] : o.t != null ? o.t : "\t";
      const headerIn = o["header-in"] || o.H;
      const headerOut = o["header-out"] || o.H;
      const args = r.rest.slice();
      if (!args.length) return ctx.usage("missing operation specifiers");
      let mode = null, group = o.g != null ? o.g : null, modeArg = null;
      const ops = [];
      while (args.length) {
        const w = args.shift();
        if (w === "groupby" || w === "gb") { if (!args.length) return ctx.usage("missing field for operation 'groupby'"); group = args.shift(); continue; }
        if (["transpose", "reverse", "check", "noop"].indexOf(w) >= 0) { mode = w; continue; }
        if (w === "rmdup") { mode = w; modeArg = args.shift(); continue; }
        const m = /^([a-z0-9]+)(?::(.*))?$/.exec(w);
        if (!m || !DM_OPS.has(m[1])) { ctx.err("datamash: invalid operation ‘" + w + "’\n"); return 1; }
        if (!args.length) { ctx.err("datamash: missing field for operation ‘" + m[1] + "’\n"); return 1; }
        const fs = args.shift();
        const isLine = DM_LINE.has(m[1]);
        if (ops.length && ops[0].isLine !== isLine) {
          ctx.err("datamash: conflicting operation found: expecting " + (ops[0].isLine ? "line" : "groupby") + " operations, but found " +
            (isLine ? "line" : "groupby") + " operation ‘" + m[1] + "’\n");
          return 1;
        }
        if (DM_PAIR.has(m[1]) !== /^[^:,]+:[^:,]+$/.test(fs)) {
          ctx.err(DM_PAIR.has(m[1]) ? "datamash: operation ‘" + m[1] + "’ requires field pairs\n" : "datamash: operation ‘" + m[1] + "’ cannot use pair of fields\n");
          return 1;
        }
        ops.push({ op: m[1], param: m[2] != null ? parseFloat(m[2]) : null, spec: fs, isLine });
      }
      let rows = lines(ctx.stdin);
      if (o.C) rows = rows.filter((l) => !/^\s*[#;]/.test(l));
      // an empty line has no fields at all
      const split = (l) => (l === "" ? [] : o.W ? l.trim().split(/[ \t]+/).filter((x) => x !== "") : l.split(delim));
      let header = null;
      if (headerIn && rows.length) header = split(rows.shift());
      let table = rows.map(split);
      const numfmt = (x) => {
        if (typeof x === "string") return x;
        if (x == null || isNaN(x)) return "nan";
        if (o.R != null) return x.toFixed(parseInt(o.R, 10));
        return fmtG(x, 14);
      };
      if (mode === "transpose" || mode === "reverse") {
        if (header) table.unshift(header);
        if (mode === "reverse") {
          for (const row of table) ctx.out(row.slice().reverse().join(outDelim) + "\n");
          return 0;
        }
        const w0 = table.length ? table[0].length : 0;
        for (let i = 0; i < table.length; i++) {
          if (table[i].length !== w0 && !o["no-strict"]) {
            ctx.err("datamash: transpose input error: line " + (i + 1) + " has " + table[i].length + " fields (previous lines had " + w0 + ");\nsee --help to disable strict mode\n");
            return 1;
          }
        }
        for (let c = 0; c < w0; c++) ctx.out(table.map((row) => (row[c] == null ? (o.filler || "N/A") : row[c])).join(outDelim) + "\n");
        return 0;
      }
      if (mode === "check") {
        const w0 = table.length ? table[0].length : 0;
        for (let i = 0; i < table.length; i++) {
          if (table[i].length !== w0) { ctx.err("line " + (i + (headerIn ? 1 : 0)) + " (" + w0 + " fields):\n  " + rows[i - 1] + "\nline " + (i + 1 + (headerIn ? 1 : 0)) + " (" + table[i].length + " fields):\n  " + rows[i] + "\ndatamash: check failed: line " + (i + 1) + " has " + table[i].length + " fields (previous line had " + w0 + ")\n"); return 1; }
        }
        ctx.out(table.length + " line" + (table.length === 1 ? "" : "s") + ", " + w0 + " field" + (w0 === 1 ? "" : "s") + "\n");
        return 0;
      }
      const fieldIndex = (spec) => {
        const out = [];
        for (const part of String(spec).split(",")) {
          const rg = /^(\d+)-(\d+)$/.exec(part);
          if (rg) { for (let k = +rg[1]; k <= +rg[2]; k++) out.push(k - 1); continue; }
          if (/^\d+$/.test(part)) { if (+part < 1) return { err: "invalid field '" + part + "' for operation" }; out.push(+part - 1); continue; }
          if (header) { const k = header.indexOf(part); if (k < 0) return { err: "column name ‘" + part + "’ not found in input file" }; out.push(k); continue; }
          return { err: "-g/--groupby/... requires --header-in to use column names (" + part + ")" };
        }
        return { list: out };
      };
      if (mode === "rmdup") {
        const f = fieldIndex(modeArg);
        if (f.err) { ctx.err("datamash: " + f.err + "\n"); return 1; }
        const seen = new Set();
        if (header && headerOut) ctx.out(header.join(outDelim) + "\n");
        for (const row of table) { const k = row[f.list[0]]; if (seen.has(k)) continue; seen.add(k); ctx.out(row.join(outDelim) + "\n"); }
        return 0;
      }
      let groupIdx = [];
      if (group != null) { const g = fieldIndex(group); if (g.err) { ctx.err("datamash: " + g.err + "\n"); return 1; } groupIdx = g.list; }
      const expanded = [];
      for (const op of ops) {
        if (DM_PAIR.has(op.op)) {
          const a = fieldIndex(op.spec.split(":")[0]), b = fieldIndex(op.spec.split(":")[1]);
          const bad = a.err || b.err;
          if (bad) { ctx.err("datamash: " + bad + "\n"); return 1; }
          expanded.push({ op: op.op, param: null, col: a.list[0], col2: b.list[0] });
          continue;
        }
        const f = fieldIndex(op.spec);
        if (f.err) { ctx.err("datamash: " + f.err.replace("for operation", "for operation ‘" + op.op + "’") + "\n"); return 1; }
        for (const k of f.list) expanded.push({ op: op.op, param: op.param, col: k });
      }
      if (o.f && expanded.length && !expanded[0].isLine && !(ops[0] || {}).isLine)
        ctx.err("datamash: Using -f/--full with non-linewise operations is deprecated and will be disabled in a future release.\n");
      if (!expanded.length && !mode) return ctx.usage("missing operation");
      const key = (row) => groupIdx.map((k) => (o.i ? String(row[k]).toLowerCase() : row[k])).join("\x00");
      if (o.s && groupIdx.length) {
        table = table.map((row, i) => [row, i]).sort((a, b) => { const x = key(a[0]), y = key(b[0]); return x < y ? -1 : x > y ? 1 : a[1] - b[1]; }).map((x) => x[0]);
      }
      // validate fields
      const lineNo = (i) => i + 1 + (headerIn ? 1 : 0);
      for (let i = 0; i < table.length; i++) {
        const need = Math.max.apply(null, expanded.map((e) => Math.max(e.col, e.col2 || 0)).concat(groupIdx)) + 1;
        if (table[i].length < need) { ctx.err("datamash: invalid input: field " + need + " requested, line " + lineNo(i) + " has only " + table[i].length + " fields\n"); return 1; }
      }
      if (headerOut) {
        const nm = (k) => (header ? header[k] : "field-" + (k + 1));
        const hs = (o.f ? (header || table[0] || []).map((x, k) => header ? x : "field-" + (k + 1)) : groupIdx.map((k) => "GroupBy(" + nm(k) + ")"))
          .concat(expanded.map((e) => e.op + (e.param != null ? ":" + e.param : "") + "(" + nm(e.col) + (e.col2 != null ? "," + nm(e.col2) : "") + ")"));
        ctx.out(hs.join(outDelim) + "\n");
      }
      if (ops.length && ops[0].isLine) {
        // per-line operations: one output line per input line, results only
        for (let i = 0; i < table.length; i++) {
          const row = table[i];
          const res = [];
          for (const e of expanded) {
            const x = row[e.col];
            if (/^(round|floor|ceil|trunc|frac)$/.test(e.op)) {
              const v = Number(String(x).trim());
              if (String(x).trim() === "" || isNaN(v)) { ctx.err("datamash: invalid numeric value in line " + lineNo(i) + " field " + (e.col + 1) + ": '" + x + "'\n"); return 1; }
              res.push(numfmt(dmLine(e.op, x)));
            } else {
              const y = dmLine(e.op, x);
              if (y == null) { ctx.err("datamash: invalid base64 value in line " + lineNo(i) + " field " + (e.col + 1) + ": '" + x + "'\n"); return 1; }
              res.push(y);
            }
          }
          ctx.out((o.f ? row.concat(res) : res).join(outDelim) + "\n");
        }
        return 0;
      }
      const groups = [];
      for (let i = 0; i < table.length; i++) {
        const k = key(table[i]);
        if (!groups.length || groups[groups.length - 1].k !== k) groups.push({ k, rows: [], idx: [] });
        groups[groups.length - 1].rows.push(table[i]);
        groups[groups.length - 1].idx.push(i);
      }
      for (const g of groups) {
        // --full prints the line the first operation picked (min, max, last) or the group's first line
        let fullRow = g.rows[0] || [];
        if (o.f && expanded.length && g.rows.length) {
          const e0 = expanded[0];
          const nv = (row) => Number(String(row[e0.col]).trim());
          if (e0.op === "last") fullRow = g.rows[g.rows.length - 1];
          else if (e0.op === "max" || e0.op === "min")
            fullRow = g.rows.reduce((best, row) => ((e0.op === "max" ? nv(row) > nv(best) : nv(row) < nv(best)) ? row : best));
        }
        const out = o.f ? fullRow.slice() : groupIdx.map((k) => (g.rows[0] ? g.rows[0][k] : ""));
        for (const e of expanded) {
          const raw = g.rows.map((row) => row[e.col]);
          if (DM_PAIR.has(e.op)) {
            const xs = [], ys = [];
            for (let j = 0; j < g.rows.length; j++) {
              for (const [c, arr] of [[e.col, xs], [e.col2, ys]]) {
                const t = String(g.rows[j][c]).trim(), v = Number(t);
                if (t === "" || isNaN(v)) { ctx.err("datamash: invalid numeric value in line " + lineNo(g.idx[j]) + " field " + (c + 1) + ": '" + g.rows[j][c] + "'\n"); return 1; }
                arr.push(v);
              }
            }
            out.push(numfmt(dmPair(e.op, xs, ys)));
            continue;
          }
          if (DM_NUMERIC.has(e.op)) {
            const vals = [];
            for (let j = 0; j < raw.length; j++) {
              const s = String(raw[j]).trimStart(); // like strtold: leading blanks are fine, trailing ones are not
              if (o.narm && /^(NA|N\/A|NaN)$/i.test(s)) continue;
              const v = Number(s);
              if (s === "" || /\s$/.test(s) || isNaN(v) && !/^nan$/i.test(s)) {
                ctx.err("datamash: invalid numeric value in line " + lineNo(g.idx[j]) + " field " + (e.col + 1) + ": '" + raw[j] + "'\n");
                return 1;
              }
              vals.push(v);
            }
            out.push(vals.length ? numfmt(dmApply(e.op, e.param, vals)) : "nan");
          } else {
            const cmp = (x) => (o.i ? x.toLowerCase() : x);
            switch (e.op) {
              case "count": out.push(String(raw.length)); break;
              case "first": out.push(raw.length ? raw[0] : ""); break;
              case "last": out.push(raw.length ? raw[raw.length - 1] : ""); break;
              case "rand": out.push(raw.length ? raw[Math.floor(G.prng(raw.length)() * raw.length)] : ""); break;
              case "collapse": out.push(raw.join(",")); break;
              case "unique": case "countunique": {
                const seen = new Map();
                for (const x of raw) if (!seen.has(cmp(x))) seen.set(cmp(x), x);
                const u = Array.from(seen.values()).sort((a, b) => (cmp(a) < cmp(b) ? -1 : cmp(a) > cmp(b) ? 1 : 0));
                out.push(e.op === "unique" ? u.join(",") : String(u.length));
                break;
              }
              default: out.push("");
            }
          }
        }
        ctx.out(out.join(outDelim) + "\n");
      }
      return 0;
    },
  });

  /* ---------------------------------------------------------------- */
  /* GNU recutils: recsel, recinf, recins                               */
  /* ---------------------------------------------------------------- */
  // parse .rec text -> [{ type, desc: record|null, records: [record] }]
  // record = { fields: [[name, value]], start, end } (line numbers, end exclusive)
  function recParse(text) {
    const L = text.split("\n");
    const sets = [];
    let cur = { type: null, desc: null, records: [], end: 0 };
    sets.push(cur);
    let rec = null;
    const finish = (i) => {
      if (!rec) return;
      rec.end = i;
      const first = rec.fields[0];
      if (first && first[0] === "%rec") {
        const type = first[1].trim().split(/\s+/)[0];
        cur = { type, desc: rec, records: [], end: i };
        sets.push(cur);
      } else {
        cur.records.push(rec);
        cur.end = i;
      }
      rec = null;
    };
    for (let i = 0; i < L.length; i++) {
      const line = L[i];
      if (/^#/.test(line)) continue;
      if (/^\s*$/.test(line)) { finish(i); continue; }
      if (/^\+ ?/.test(line) && rec && rec.fields.length) {
        rec.fields[rec.fields.length - 1][1] += "\n" + line.replace(/^\+ ?/, "");
        continue;
      }
      const m = /^(%?[a-zA-Z][a-zA-Z0-9_]*):[ \t]?(.*)$/.exec(line);
      if (!m) return { error: "expected a record", line: i + 1 };
      if (!rec) rec = { fields: [], start: i };
      let val = m[2];
      while (/\\$/.test(val) && i + 1 < L.length) { val = val.slice(0, -1) + L[++i]; }
      rec.fields.push([m[1], val]);
    }
    finish(L.length);
    if (!sets[0].records.length && sets.length > 1) sets.shift();
    return { sets };
  }
  function recDesc(set, key) {
    if (!set.desc) return [];
    return set.desc.fields.filter((f) => f[0] === "%" + key).map((f) => f[1].trim());
  }
  // aggregate functions in -p: Count(F), Sum(F), Avg(F), Min(F), Max(F) over the records in `members`
  const REC_AGG = /^(count|sum|avg|min|max)\(\s*([A-Za-z%][A-Za-z0-9_]*)\s*\)$/i;
  function recAggregate(fn, field, members) {
    const vals = [];
    for (const m of members) for (const f of m.fields) if (f[0] === field) vals.push(f[1]);
    const nums = vals.map((v) => parseFloat(v)), ok = nums.filter((x) => !isNaN(x));
    switch (fn.toLowerCase()) {
      case "count": return String(vals.length);
      case "sum": return fmtG(nums.reduce((a, b) => a + (isNaN(b) ? 0 : b), 0), 6);
      case "avg": return fmtG(vals.length ? nums.reduce((a, b) => a + (isNaN(b) ? 0 : b), 0) / vals.length : 0, 6);
      case "min": return ok.length ? fmtG(Math.min.apply(null, ok), 6) : "0";
      default: return ok.length ? fmtG(Math.max.apply(null, ok), 6) : "0";
    }
  }
  function recFormat(rec, names, valuesOnly, row) {
    let fields = rec.fields;
    if (names) {
      fields = [];
      for (const [nm, alias] of names) {
        const ag = REC_AGG.exec(nm);
        if (ag) { fields.push([alias || ag[1] + "_" + ag[2], recAggregate(ag[1], ag[2], rec.members || [rec])]); continue; }
        const sub = /^([^[\]]+)\[(\d+)\]$/.exec(nm); // Field[N]: only the Nth (0-based) occurrence
        const all = rec.fields.filter((f) => f[0] === (sub ? sub[1] : nm));
        for (const f of sub ? all.slice(+sub[2], +sub[2] + 1) : all) fields.push([alias || f[0], f[1]]);
      }
    }
    if (row) return fields.map((f) => f[1]).join(" ") + "\n";
    return fields.map((f) => (valuesOnly ? f[1] : f[0] + ": " + f[1].replace(/\n/g, "\n+ ")) + "\n").join("");
  }
  class RecErr { constructor(msg) { this.msg = msg; } }
  function recCompile(src, icase) {
    const toks = [];
    let i = 0;
    while (i < src.length) {
      const c = src[i];
      if (/\s/.test(c)) { i++; continue; }
      let m;
      const rest = src.slice(i);
      if ((m = /^(\d+\.\d*|\.\d+|\d+)/.exec(rest))) { toks.push({ t: "num", v: parseFloat(m[0]) }); i += m[0].length; continue; }
      if (c === "'" || c === '"') {
        let j = i + 1, s = "";
        while (j < src.length && src[j] !== c) { if (src[j] === "\\" && j + 1 < src.length) j++; s += src[j++]; }
        if (j >= src.length) throw new RecErr("invalid selection expression");
        toks.push({ t: "str", v: s }); i = j + 1; continue;
      }
      if ((m = /^[a-zA-Z%][a-zA-Z0-9_]*/.exec(rest))) { toks.push({ t: "name", v: m[0] }); i += m[0].length; continue; }
      if ((m = /^(&&|\|\||<=|>=|!=|<<|>>|==|=>|[=<>~!+\-*/%#()\[\]?:])/.exec(rest))) { toks.push({ t: "op", v: m[0] }); i += m[0].length; continue; }
      throw new RecErr("invalid selection expression");
    }
    let p = 0;
    const isOp = (v) => toks[p] && toks[p].t === "op" && toks[p].v === v;
    const fail = () => { throw new RecErr("invalid selection expression"); };
    const orE = () => { let l = andE(); while (isOp("||")) { p++; const r = andE(); const a = l; l = (rc) => a(rc) || r(rc); } return l; };
    const andE = () => { let l = notE(); while (isOp("&&")) { p++; const r = notE(); const a = l; l = (rc) => a(rc) && r(rc); } return l; };
    const notE = () => { if (isOp("!")) { p++; const e = notE(); return (rc) => !truthy(e(rc)); } return cmpE(); };
    const truthy = (v) => (Array.isArray(v) ? v.length > 0 && truthy(v[0]) : typeof v === "number" ? v !== 0 : typeof v === "boolean" ? v : v !== "" && v !== "0");
    const vals = (v) => (Array.isArray(v) ? v : [v]);
    const num = (v) => { if (typeof v === "number") return v; if (typeof v === "boolean") return v ? 1 : 0; const n = parseFloat(v); return isNaN(n) ? 0 : n; };
    const isNum = (v) => typeof v === "number" || (typeof v === "string" && /^\s*-?(\d+\.?\d*|\.\d+)\s*$/.test(v));
    const cmpE = () => {
      const l = addE();
      const ops = ["=", "==", "!=", "<", ">", "<=", ">=", "~", "<<", ">>"];
      if (toks[p] && toks[p].t === "op" && ops.indexOf(toks[p].v) >= 0) {
        const op = toks[p++].v;
        const r = addE();
        return (rc) => {
          const A = vals(l(rc)), B = vals(r(rc));
          for (const a of A) for (const b of B) {
            let res;
            if (op === "~") { res = new RegExp(regexSafe(String(b)), icase ? "i" : "").test(String(a)); }
            else if (op === "<<" || op === ">>") { const x = Date.parse(a), y = Date.parse(b); res = op === "<<" ? x < y : x > y; }
            else if ((op === "=" || op === "==" || op === "!=") && !(isNum(a) && isNum(b))) {
              const x = icase ? String(a).toLowerCase() : String(a), y = icase ? String(b).toLowerCase() : String(b);
              res = op === "!=" ? x !== y : x === y;
            } else {
              const x = num(a), y = num(b);
              res = { "=": x === y, "==": x === y, "!=": x !== y, "<": x < y, ">": x > y, "<=": x <= y, ">=": x >= y }[op];
            }
            if (res) return true;
          }
          return false;
        };
      }
      return l;
    };
    const addE = () => {
      let l = mulE();
      while (isOp("+") || isOp("-")) { const op = toks[p++].v; const r = mulE(); const a = l; l = (rc) => (op === "+" ? num(first(a(rc))) + num(first(r(rc))) : num(first(a(rc))) - num(first(r(rc)))); }
      return l;
    };
    const first = (v) => (Array.isArray(v) ? (v.length ? v[0] : "") : v);
    const mulE = () => {
      let l = unE();
      while (isOp("*") || isOp("/") || isOp("%")) {
        const op = toks[p++].v; const r = unE(); const a = l;
        l = (rc) => { const x = num(first(a(rc))), y = num(first(r(rc))); return op === "*" ? x * y : op === "/" ? Math.trunc(x / y) : x % y; };
      }
      return l;
    };
    const unE = () => {
      if (isOp("-")) { p++; const e = unE(); return (rc) => -num(first(e(rc))); }
      if (isOp("#")) { p++; const t = toks[p++]; if (!t || t.t !== "name") fail(); return (rc) => rc.fields.filter((f) => f[0] === t.v).length; }
      return prim();
    };
    const prim = () => {
      const t = toks[p++];
      if (!t) fail();
      if (t.t === "num") return () => t.v;
      if (t.t === "str") return () => t.v;
      if (t.t === "op" && t.v === "(") { const e = orE(); if (!isOp(")")) fail(); p++; return e; }
      if (t.t === "name") {
        if (isOp("[")) {
          p++; const n = toks[p++]; if (!n || n.t !== "num" || !isOp("]")) fail(); p++;
          return (rc) => { const v = rc.fields.filter((f) => f[0] === t.v); return v[n.v] ? v[n.v][1] : ""; };
        }
        return (rc) => { const v = rc.fields.filter((f) => f[0] === t.v).map((f) => f[1]); return v.length ? v : [""]; };
      }
      fail();
    };
    const e = orE();
    if (p !== toks.length) fail();
    return (rc) => truthy(e(rc));
  }
  function recLoad(ctx, files) {
    const out = [];
    const srcs = files.length ? files : ["-"];
    for (const f of srcs) {
      let t;
      if (f === "-") t = ctx.stdin;
      else {
        try { t = ctx.fs.read(f); } catch (e) {
          if (!(e instanceof FsError)) throw e;
          ctx.err(ctx.name + ": error: cannot read file " + f + "\n");
          return null;
        }
      }
      const r = recParse(t);
      if (r.error) { ctx.err(ctx.name + ": error: " + (f === "-" ? "stdin" : f) + ": " + r.line + ": " + r.error + "\n"); return null; }
      for (const s of r.sets) out.push(s);
    }
    return out;
  }
  // -n 0,2-4: kept as ranges, so 0-99999999 costs nothing
  function recIndexList(spec) {
    const ranges = [];
    for (const part of String(spec).split(",")) {
      const m = /^(\d+)(?:-(\d+))?$/.exec(part.trim());
      if (!m) return null;
      ranges.push([+m[1], m[2] != null ? +m[2] : +m[1]]);
    }
    return { has: (k) => ranges.some(([a, b]) => k >= a && k <= b) };
  }
  const REC_HELP_FOOT = "\nReport bugs to: bug-recutils@gnu.org\nGNU recutils home page: <https://www.gnu.org/software/recutils/>\n";
  reg("recsel", {
    pkg: "recutils", version: "1.9", summary: "select records from a recfile and print them",
    usage: "recsel [OPTION]... [-t TYPE] [-j FIELD] [{-e EXPR | -q STR | -n INDEXES | -m NUM}] [-c | (-p|-P) FIELD_EXPR] [FILE]...",
    flags: {
      "-t": "print records of the specified type", "--type": "print records of the specified type",
      "-e": "selection expression", "--expression": "selection expression",
      "-q": "select records with fields containing a string", "--quick": "select records with fields containing a string",
      "-n": "select the records with the given indexes (0-based, e.g. 0,2-4)", "--number": "select the records with the given indexes",
      "-i": "make strings case-insensitive in selection expressions", "--case-insensitive": "make strings case-insensitive in selection expressions",
      "-p": "comma-separated list of fields to print (Name:Alias renames)", "--print": "comma-separated list of fields to print",
      "-P": "print the values of the selected fields only", "--print-values": "print the values of the selected fields only",
      "-R": "print the values of the selected fields in rows, separated by spaces", "--print-row": "print the values in rows",
      "-c": "print a count of the matching records", "--count": "print a count of the matching records",
      "-C": "do not print blank lines between records", "--collapse": "do not print blank lines between records",
      "-d": "print record descriptors along with the matched records", "--include-descriptors": "print record descriptors too",
      "-S": "sort the output by the given field", "--sort": "sort the output by the given field",
      "-G": "group records sharing the value of a field into one (use with Count(), Avg(), Sum(), Min(), Max() in -p)", "--group-by": "group records by the value of a field",
    },
    description: [
      "recsel reads recfiles: plain text databases where each record is a group of 'Field: value' lines and records are separated by blank lines. A '%rec: Type' line starts a record set of that type; %key, %type and %mandatory lines describe it.",
      "Selection expressions compare fields with = != < > <= >= and ~ (regular expression match), combine tests with && || ! and count fields with #Field. A field that appears several times matches if any of its values does.",
    ],
    examples: [["recsel -e \"Year < 1990\" books.rec", "books published before 1990"], ["recsel -p Title,Year books.rec", "only those two fields"], ["recsel -c -t Book books.rec", "how many books"]],
    seeAlso: ["recinf", "recins"],
    fn(ctx) {
      const r = ctx.getopt({ short: "t:e:q:n:m:ip:P:R:cCdS:UG:", long: { type: "t", expression: "e", quick: "q", number: "n", random: "m", "case-insensitive": "i",
        print: "p", "print-values": "P", "print-row": "R", count: "c", collapse: "C", "include-descriptors": "d", sort: "S", "uniq": "U", "group-by": "G" } });
      if (r.error) return ctx.usage(r.error);
      const o = r.opts;
      const sets = recLoad(ctx, r.rest);
      if (!sets) return 1;
      let chosen;
      if (o.t != null) chosen = sets.filter((s) => s.type === o.t);
      else {
        const typed = sets.filter((s) => s.records.length || s.desc);
        if (typed.length > 1) { ctx.err("recsel: error: several record types found.  Please use -t to specify one.\n"); return 1; }
        chosen = typed;
      }
      let pred = null;
      if (o.e != null) {
        try { pred = recCompile(o.e, o.i); } catch (e) { if (e instanceof RecErr) { ctx.err("recsel: error: " + e.msg + "\n"); return 1; } throw e; }
      }
      const idx = o.n != null ? recIndexList(o.n) : null;
      if (o.n != null && !idx) { ctx.err("recsel: error: invalid list of indexes in -n\n"); return 1; }
      let fieldSpec = o.p != null ? o.p : o.P != null ? o.P : o.R != null ? o.R : null;
      const names = fieldSpec != null ? fieldSpec.split(",").map((x) => x.trim().split(":")) : null;
      const out = [];
      let count = 0;
      for (const set of chosen) {
        let recs = set.records.filter((rc, k) => {
          if (idx && !idx.has(k)) return false;
          if (pred && !pred(rc)) return false;
          if (o.q != null) {
            const q = o.i ? o.q.toLowerCase() : o.q;
            if (!rc.fields.some((f) => (o.i ? f[1].toLowerCase() : f[1]).indexOf(q) >= 0)) return false;
          }
          return true;
        });
        if (o.S) {
          const key = (rc) => { const f = rc.fields.find((x) => x[0] === o.S); return f ? f[1] : ""; };
          recs = recs.slice().sort((a, b) => { const x = key(a), y = key(b); const nx = parseFloat(x), ny = parseFloat(y); if (!isNaN(nx) && !isNaN(ny)) return nx - ny; return x < y ? -1 : x > y ? 1 : 0; });
        }
        if (o.G) {
          // -G FIELD: records sharing FIELD's value merge into one (sorted by that value)
          const groups = new Map();
          for (const rc of recs) {
            const f = rc.fields.find((x) => x[0] === o.G);
            const k = f ? f[1] : "";
            if (!groups.has(k)) groups.set(k, []);
            groups.get(k).push(rc);
          }
          const keys = Array.from(groups.keys()).sort((a, b) => { const x = parseFloat(a), y = parseFloat(b); return !isNaN(x) && !isNaN(y) ? x - y : a < b ? -1 : a > b ? 1 : 0; });
          recs = keys.map((k) => {
            const m = groups.get(k);
            const fields = m[0].fields.slice();
            for (const rc of m.slice(1)) for (const f of rc.fields) if (f[0] !== o.G) fields.push(f);
            return { fields, members: m };
          });
        } else if (names && names.length && names.every((n) => REC_AGG.test(n[0])) && recs.length) {
          // only aggregates and no grouping: one result over all the selected records
          recs = [{ fields: [], members: recs }];
        }
        count += recs.length;
        if (o.d && set.desc) out.push(recFormat(set.desc));
        for (const rc of recs) {
          const txt = recFormat(rc, names, o.P != null, o.R != null);
          if (txt) out.push(txt);
        }
      }
      if (o.c) { ctx.out(count + "\n"); return 0; }
      ctx.out(out.join(o.C ? "" : "\n"));
      return 0;
    },
  });
  reg("recinf", {
    pkg: "recutils", version: "1.9", summary: "print information about the record sets in a recfile",
    usage: "recinf [OPTION]... [FILE]...",
    flags: {
      "-t": "print information on the records having the specified type", "--type": "only the record set of this type",
      "-d": "print the record descriptors instead of the count", "--descriptor": "print the record descriptors",
      "-n": "print only the names of the record types", "--names-only": "print only the names of the record types",
    },
    description: "recinf prints, for each record set in the files, the number of records followed by its type name. With -d it prints the record descriptors (%rec, %key, %type lines).",
    examples: [["recinf books.rec", "e.g. '3 Book'"]],
    seeAlso: ["recsel", "recins"],
    fn(ctx) {
      const r = ctx.getopt({ short: "t:dnS", long: { type: "t", descriptor: "d", "names-only": "n", "print-sexps": "S" } });
      if (r.error) return ctx.usage(r.error);
      const sets = recLoad(ctx, r.rest);
      if (!sets) return 1;
      const chosen = sets.filter((s) => (r.opts.t == null || s.type === r.opts.t) && (s.records.length || s.desc));
      const parts = [];
      for (const s of chosen) {
        if (r.opts.n) { if (s.type) ctx.out(s.type + "\n"); continue; }
        if (r.opts.d) { if (s.desc) parts.push(recFormat(s.desc)); continue; }
        ctx.out(s.records.length + (s.type ? " " + s.type : "") + "\n");
      }
      if (parts.length) ctx.out(parts.join("\n"));
      return 0;
    },
  });
  reg("recins", {
    pkg: "recutils", version: "1.9", summary: "insert records in a recfile",
    usage: "recins [OPTION]... [-t TYPE] [-n NUM | -e RECORD_EXPR | -q STR | -m NUM] [(-f NAME -v STR) | -r RECDATA]... [FILE]",
    flags: {
      "-t": "insert a record of the given type", "--type": "insert a record of the given type",
      "-f": "field name; must be followed by -v", "--field": "field name; must be followed by -v",
      "-v": "field value", "--value": "field value",
      "-r": "a record in rec format, e.g. 'Name: Ana'", "--record": "a record in rec format",
      "--force": "insert the record even if it breaks the integrity of the record set",
      "--verbose": "give a detailed report if the integrity check fails",
      "--no-auto": "do not generate auto-fields",
    },
    description: "recins appends a new record to a record set. Give the fields with -f NAME -v VALUE pairs or with -r 'Name: value'. Before writing, it checks the record set's rules (%key, %type, %mandatory); if the new record breaks them, nothing is written unless --force is given.",
    examples: [["recins -t Book -f Title -v 'New Book' -f Year -v 2020 books.rec", "add a book"]],
    seeAlso: ["recsel", "recinf"],
    fn(ctx) {
      const r = ctx.getopt({ short: "t:f:v:r:", long: { type: "t", field: "f", value: "v", record: "r", force: "force", verbose: "verbose", "no-auto": "no-auto" } });
      if (r.error) return ctx.usage(r.error);
      const fields = [];
      let pending = null;
      for (const [k, v] of r.order) {
        if (k === "f") { if (pending != null) { ctx.err("recins: error: a -f should be followed by a -v\n"); return 1; } pending = v; }
        else if (k === "v") { if (pending == null) { ctx.err("recins: error: a -v should be preceded by a -f\n"); return 1; } fields.push([pending, v]); pending = null; }
        else if (k === "r") {
          const p = recParse(v);
          if (p.error || !p.sets.length) { ctx.err("recins: error: bad record\n"); return 1; }
          for (const s of p.sets) for (const rc of s.records) for (const f of rc.fields) fields.push(f);
        }
      }
      if (pending != null) { ctx.err("recins: error: a -f should be followed by a -v\n"); return 1; }
      const file = r.rest[0];
      let text = "";
      if (file != null) {
        try { text = ctx.fs.read(file); } catch (e) {
          if (!(e instanceof FsError)) throw e;
          // recins 1.9 only edits files that exist
          ctx.err("recins: error: file " + file + " is not writable.\n");
          return 1;
        }
      }
      else text = ctx.stdin;
      const parsed = recParse(text);
      if (parsed.error) { ctx.err("recins: error: " + (file || "stdin") + ": " + parsed.line + ": " + parsed.error + "\n"); return 1; }
      const type = r.opts.t || null;
      const set = parsed.sets.find((s) => s.type === type);
      // integrity checks
      if (set && !r.opts.force) {
        const problems = [];
        for (const k of recDesc(set, "key")) {
          const v = fields.filter((f) => f[0] === k);
          if (!v.length) problems.push("missing key field '" + k + "' in record");
          else if (set.records.some((rc) => rc.fields.some((f) => f[0] === k && f[1] === v[0][1]))) problems.push("duplicated key value in field '" + k + "' in record");
        }
        for (const m of recDesc(set, "mandatory")) for (const nm of m.split(/\s+/)) if (!fields.some((f) => f[0] === nm)) problems.push("mandatory field '" + nm + "' not found in record");
        for (const t of recDesc(set, "type")) {
          const [nm, ty] = t.split(/\s+/);
          for (const f of fields) if (f[0] === nm && ty === "int" && !/^-?\d+$/.test(f[1].trim())) problems.push("expected an integer in field '" + nm + "'");
        }
        if (problems.length) {
          if (r.opts.verbose) for (const p of problems) ctx.err((file || "stdin") + ": error: " + p + "\n");
          ctx.err("recins: error: operation aborted due to integrity failures.\n");
          if (!r.opts.verbose) ctx.err("recins: error: use --verbose to get a detailed report.\n");
          ctx.err("recins: error: use --force to skip the integrity check.\n");
          return 1;
        }
      }
      const recText = fields.map((f) => f[0] + ": " + f[1].replace(/\n/g, "\n+ ")).join("\n");
      let L = text === "" ? [] : text.replace(/\n$/, "").split("\n");
      if (set) {
        let at = set.records.length ? set.records[set.records.length - 1].end : set.desc ? set.desc.end : 0;
        while (at > 0 && L[at - 1] != null && /^\s*$/.test(L[at - 1])) at--;
        L.splice(at, 0, "", ...recText.split("\n"));
      } else if (!type && L.length && parsed.sets.length && parsed.sets[0].type) {
        // a record with no type belongs to the anonymous set, which comes before any %rec
        L.unshift(...recText.split("\n"), "");
      } else {
        if (type) L.push(...(L.length ? [""] : []), "%rec: " + type);
        L.push(...(L.length ? [""] : []), ...recText.split("\n"));
      }
      const outText = L.join("\n").replace(/^\n+/, "") + "\n";
      if (file != null) ctx.fs.write(file, outText);
      else ctx.out(outText);
      return 0;
    },
  });

  /* ---------------------------------------------------------------- */
  /* stow: a real symlink farm in the VFS                               */
  /* ---------------------------------------------------------------- */
  function relPath(fromDir, to) {
    const a = fromDir.split("/").filter(Boolean), b = to.split("/").filter(Boolean);
    let i = 0;
    while (i < a.length && i < b.length && a[i] === b[i]) i++;
    const up = a.slice(i).map(() => "..");
    const r = up.concat(b.slice(i)).join("/");
    return r || ".";
  }
  const dirOf = (p) => p.replace(/\/[^/]*$/, "") || "/";
  const joinP = (a, b) => (b ? (a === "/" ? "/" + b : a + "/" + b) : a);
  const STOW_HELP = "stow (GNU Stow) version 2.4.1\n\nSYNOPSIS:\n\n    stow [OPTION ...] [-D|-S|-R] PACKAGE ... [-D|-S|-R] PACKAGE ...\n\nOPTIONS:\n\n" +
    "    -d DIR, --dir=DIR     Set stow dir to DIR (default is current dir)\n    -t DIR, --target=DIR  Set target to DIR (default is parent of stow dir)\n\n" +
    "    -S, --stow            Stow the package names that follow this option\n    -D, --delete          Unstow the package names that follow this option\n" +
    "    -R, --restow          Restow (like stow -D followed by stow -S)\n\n" +
    "    --ignore=REGEX        Ignore files ending in this Perl regex\n    --defer=REGEX         Don't stow files beginning with this Perl regex\n" +
    "                          if the file is already stowed to another package\n    --override=REGEX      Force stowing files beginning with this Perl regex\n" +
    "                          if the file is already stowed to another package\n    --adopt               (Use with care!)  Import existing files into stow package\n" +
    "                          from target.  Please read docs before using.\n    --dotfiles            Enables special handling for dotfiles that are\n" +
    "                          Stow packages that start with \"dot-\" and not \".\"\n    -p, --compat          Use legacy algorithm for unstowing\n\n" +
    "    -n, --no, --simulate  Do not actually make any filesystem changes\n    -v, --verbose[=N]     Increase verbosity (levels are from 0 to 5;\n" +
    "                            -v or --verbose adds 1; --verbose=N sets level)\n    -V, --version         Show stow version number\n    -h, --help            Show this help\n\n" +
    "Report bugs to: bug-stow@gnu.org\nStow home page: <http://www.gnu.org/software/stow/>\nGeneral help using GNU software: <http://www.gnu.org/gethelp/>\n";
  const STOW_IGNORE = [/^RCS$/, /^.+,v$/, /^CVS$/, /^\.#.+$/, /^\.cvsignore$/, /^\.svn$/, /^_darcs$/, /^\.hg$/, /^\.git$/, /^\.gitignore$/,
    /^\.gitmodules$/, /^.+~$/, /^#.*#$/];
  const STOW_TOP_IGNORE = [/^README.*/, /^LICENSE.*/, /^COPYING$/];
  reg("stow", {
    pkg: "stow", version: "2.4.1", ownHelp: true, summary: "manage farms of symbolic links",
    usage: "stow [OPTION ...] [-D|-S|-R] PACKAGE ... [-D|-S|-R] PACKAGE ...",
    versionText: "stow (GNU Stow) version 2.4.1\n",
    flags: {
      "-d": "set stow dir to DIR (default is current dir)", "--dir": "set stow dir to DIR (default is current dir)",
      "-t": "set target to DIR (default is parent of stow dir)", "--target": "set target to DIR (default is parent of stow dir)",
      "-S": "stow the package names that follow this option", "--stow": "stow the package names that follow this option",
      "-D": "unstow the package names that follow this option", "--delete": "unstow the package names that follow this option",
      "-R": "restow (like stow -D followed by stow -S)", "--restow": "restow (like stow -D followed by stow -S)",
      "--adopt": "(Use with care!)  Import existing files into stow package from target",
      "--no-folding": "disable folding of newly stowed directories when stowing, and refolding when unstowing",
      "--dotfiles": "stow dot-NAME files and directories as .NAME",
      "-n": "do not actually make any filesystem changes", "--no": "do not actually make any filesystem changes",
      "--simulate": "do not actually make any filesystem changes",
      "-v": "increase verbosity (LINK/UNLINK/MKDIR/RMDIR lines)", "--verbose": "increase verbosity",
      "-V": "show stow version number", "-h": "show this help",
    },
    description: [
      "Stow keeps each package in its own directory under a stow directory (for example ~/dotfiles/bash or /usr/local/stow/hello-2.12) and makes the files appear in the target directory (by default the stow directory's parent) through symbolic links. Unstowing (-D) removes exactly those links, so a package can be removed cleanly.",
      "When a whole directory belongs to one package, stow links the directory itself (folding). When a second package needs the same directory, stow replaces the link with a real directory and links each entry (unfolding). Stow never overwrites a file it does not own: it reports a conflict and changes nothing.",
    ],
    examples: [["cd ~/dotfiles && stow -v bash", "link ~/dotfiles/bash/.bashrc as ~/.bashrc"], ["stow -D bash", "remove those links again"], ["stow -nv -R vim", "show what a restow would do, without doing it"]],
    seeAlso: ["ln"],
    fn(ctx) {
      const fs = ctx.fs;
      let dir = null, target = null, verbose = 0, sim = false, adopt = false, noFold = false, dotfiles = false;
      const tasks = [];
      let mode = "S";
      const args = ctx.args.slice();
      for (let i = 0; i < args.length; i++) {
        let a = args[i];
        const val = (name) => {
          const eq = a.indexOf("=");
          if (a.startsWith("--") && eq > 0) return a.slice(eq + 1);
          if (!a.startsWith("--") && a.length > 2) return a.slice(2);
          if (i + 1 >= args.length) { ctx.err("stow: option '" + name + "' requires an argument\n"); return null; }
          return args[++i];
        };
        if (a === "-d" || a.startsWith("--dir") || (/^-d./.test(a))) { dir = val("dir"); if (dir == null) return 2; continue; }
        if (a === "-t" || a.startsWith("--target") || (/^-t./.test(a))) { target = val("target"); if (target == null) return 2; continue; }
        if (a === "-S" || a === "--stow") { mode = "S"; continue; }
        if (a === "-D" || a === "--delete") { mode = "D"; continue; }
        if (a === "-R" || a === "--restow") { mode = "R"; continue; }
        if (a === "--adopt") { adopt = true; continue; }
        if (a === "--no-folding") { noFold = true; continue; }
        if (a === "--dotfiles") { dotfiles = true; continue; }
        if (a === "-n" || a === "--no" || a === "--simulate") { sim = true; continue; }
        if (a === "-v" || a === "--verbose") { verbose++; continue; }
        if (/^--verbose=\d+$/.test(a)) { verbose = +a.split("=")[1]; continue; }
        if (a === "-V" || a === "--version") { ctx.out(ctx.def.versionText); return 0; }
        if (a === "-h" || a === "--help") { ctx.out(STOW_HELP); return 0; }
        if (/^-[nvSDR]{2,}$/.test(a)) { for (const c of a.slice(1)) args.splice(i + 1, 0, "-" + c); continue; }
        if (a.startsWith("-") && a !== "-") { ctx.err("Unknown option: " + a.replace(/^-+/, "").replace(/=.*/, "") + "\n"); ctx.out(STOW_HELP); return 1; }
        tasks.push({ mode, pkg: a.replace(/\/+$/, "") });
      }
      if (!tasks.length) { ctx.out(STOW_HELP); ctx.err("stow: No packages to stow or unstow\n\n"); return 1; }
      const stowDir = fs.abs(dir || (ctx.env.STOW_DIR || "."));
      const targetDir = fs.abs(target || dirOf(stowDir));
      if (!fs.isDir(stowDir)) { ctx.err("stow: ERROR: The stow directory " + (dir || ".") + " does not exist\n"); return 2; }
      if (!fs.isDir(targetDir)) { ctx.out(STOW_HELP); ctx.err("stow: --target value '" + (target || dirOf(stowDir)) + "' is not a valid directory\n\n"); return 1; }
      const relT = (p) => relPath(targetDir, p);
      const stowRel = relT(stowDir);
      for (const t of tasks) {
        if (!fs.isDir(joinP(stowDir, t.pkg))) { ctx.err("stow: ERROR: The stow directory " + stowRel + " does not contain package " + t.pkg + "\n"); return 2; }
      }
      // planning over an overlay of the target tree
      const overlay = new Map(); // abs path -> {type:"link",target} | {type:"dir"} | {type:"none"} | {type:"file"}
      const state = (p) => {
        if (overlay.has(p)) return overlay.get(p);
        let n;
        try { n = fs.lstat(p); } catch (e) { if (e instanceof FsError) return { type: "none" }; throw e; }
        if (n.type === "symlink") return { type: "link", target: n.target };
        return { type: n.type === "dir" ? "dir" : "file" };
      };
      const ops = [];
      const say = (s) => { if (verbose) ctx.err(s + "\n"); };
      const conflicts = new Map();
      const conflict = (pkg, msg) => { if (!conflicts.has(pkg)) conflicts.set(pkg, []); conflicts.get(pkg).push(msg); };
      const listDir = (p) => { try { return fs.readdir(p); } catch (e) { return []; } };
      const isDirReal = (p) => fs.isDir(p);
      const linkAbs = (linkPath, t) => fs.abs(t[0] === "/" ? t : joinP(dirOf(linkPath), t));
      const inStow = (abs) => abs === stowDir || abs.startsWith(stowDir + "/");
      const ignored = (name, top) => STOW_IGNORE.some((r) => r.test(name)) || (top && STOW_TOP_IGNORE.some((r) => r.test(name)));
      const tname = (n) => (dotfiles ? n.replace(/^dot-/, ".") : n);
      // stow notes when a planned step undoes the one planned just before it on the same path
      const lastStep = new Map();
      const INVERSE = { link: "unlink", unlink: "link", mkdir: "rmdir", rmdir: "mkdir" };
      const rev = (kind, p) => { // links and directories are tracked apart, like stow's link and dir tasks
        const key = (/link/.test(kind) ? "l:" : "d:") + p;
        const was = lastStep.get(key);
        lastStep.set(key, kind);
        return was === INVERSE[kind] ? " (reverts previous action)" : "";
      };
      const mkLink = (tp, sp) => {
        const t = relPath(dirOf(tp), sp);
        ops.push({ op: "link", path: tp, target: t });
        overlay.set(tp, { type: "link", target: t });
        say("LINK: " + relT(tp) + " => " + t + rev("link", tp));
      };
      const stowTree = (pkg, sdir, tdir, top) => {
        for (const name of listDir(sdir)) {
          if (ignored(name, top)) continue;
          const sp = joinP(sdir, name), tp = joinP(tdir, tname(name));
          const st = state(tp);
          const sIsDir = isDirReal(sp);
          if (st.type === "none") {
            if (sIsDir && noFold) { ops.push({ op: "mkdir", path: tp }); overlay.set(tp, { type: "dir" }); say("MKDIR: " + relT(tp) + rev("mkdir", tp)); stowTree(pkg, sp, tp, false); }
            else mkLink(tp, sp);
          } else if (st.type === "link") {
            const dest = linkAbs(tp, st.target);
            if (dest === sp) continue; // already stowed
            if (!inStow(dest)) { conflict(pkg, "existing target is not owned by stow: " + relT(tp)); continue; }
            if (sIsDir && isDirReal(dest)) {
              // unfold the other package's directory
              ops.push({ op: "unlink", path: tp }); say("UNLINK: " + relT(tp) + rev("unlink", tp));
              ops.push({ op: "mkdir", path: tp }); say("MKDIR: " + relT(tp) + rev("mkdir", tp));
              overlay.set(tp, { type: "dir" });
              for (const n2 of listDir(dest)) mkLink(joinP(tp, n2), joinP(dest, n2));
              stowTree(pkg, sp, tp, false);
            } else conflict(pkg, "existing target is stowed to a different package: " + relT(tp) + " => " + st.target);
          } else if (st.type === "dir") {
            if (sIsDir) stowTree(pkg, sp, tp, false);
            else conflict(pkg, "cannot stow " + relT(sp) + " over existing target " + relT(tp) + " since neither a link nor a directory and --adopt not specified");
          } else {
            if (adopt && !sIsDir) {
              ops.push({ op: "mv", path: tp, to: sp }); say("MV: " + relT(tp) + " -> " + relT(sp));
              ops.push({ op: "unlinkfile", path: tp });
              overlay.set(tp, { type: "none" });
              mkLink(tp, sp);
            } else if (sIsDir) conflict(pkg, "cannot stow directory " + relT(sp) + " over existing non-directory target " + relT(tp));
            else conflict(pkg, "cannot stow " + relT(sp) + " over existing target " + relT(tp) + " since neither a link nor a directory and --adopt not specified");
          }
        }
      };
      const unstowTree = (pkg, sdir, tdir, top) => {
        for (const name of listDir(sdir)) {
          if (ignored(name, top)) continue;
          const sp = joinP(sdir, name), tp = joinP(tdir, tname(name));
          const st = state(tp);
          if (st.type === "link") {
            if (linkAbs(tp, st.target) === sp) { ops.push({ op: "unlink", path: tp }); overlay.set(tp, { type: "none" }); say("UNLINK: " + relT(tp) + rev("unlink", tp)); }
          } else if (st.type === "dir" && isDirReal(sp)) {
            unstowTree(pkg, sp, tp, false);
            // remove directories that are now empty
            const left = listDir(tp).filter((n) => state(joinP(tp, n)).type !== "none");
            const added = Array.from(overlay.keys()).filter((k) => dirOf(k) === tp && overlay.get(k).type !== "none" && listDir(tp).indexOf(k.slice(tp.length + 1)) < 0);
            if (!left.length && !added.length) { ops.push({ op: "rmdir", path: tp }); overlay.set(tp, { type: "none" }); say("RMDIR " + relT(tp) + rev("rmdir", tp)); }
            else if (!noFold && !added.length && left.length) {
              // refold: when every entry left is a link into one package directory, link the directory itself
              const dests = left.map((n) => { const st2 = state(joinP(tp, n)); return st2.type === "link" ? linkAbs(joinP(tp, n), st2.target) : null; });
              const parent = dests[0] ? dirOf(dests[0]) : null;
              if (parent && inStow(parent) && dests.every((d, k) => d && dirOf(d) === parent && d === joinP(parent, left[k]))) {
                for (const n of left) { const lp = joinP(tp, n); ops.push({ op: "unlink", path: lp }); overlay.set(lp, { type: "none" }); say("UNLINK: " + relT(lp) + rev("unlink", lp)); }
                ops.push({ op: "rmdir", path: tp }); overlay.set(tp, { type: "none" }); say("RMDIR " + relT(tp) + rev("rmdir", tp));
                mkLink(tp, parent);
              }
            }
          }
        }
      };
      for (const t of tasks) {
        const sdir = joinP(stowDir, t.pkg);
        if (t.mode === "D" || t.mode === "R") unstowTree(t.pkg, sdir, targetDir, true);
        if (t.mode === "S" || t.mode === "R") stowTree(t.pkg, sdir, targetDir, true);
      }
      if (conflicts.size) {
        for (const [pkg, list] of conflicts) {
          ctx.err("WARNING! stowing " + pkg + " would cause conflicts:\n");
          for (const m of list) ctx.err("  * " + m + "\n");
        }
        ctx.err("All operations aborted.\n");
        return 1;
      }
      if (sim) { ctx.err("WARNING: in simulation mode so not modifying filesystem.\n"); return 0; }
      for (const o of ops) {
        try {
          if (o.op === "link") fs.symlink(o.target, o.path);
          else if (o.op === "unlink" || o.op === "unlinkfile") fs.unlink(o.path);
          else if (o.op === "mkdir") fs.mkdir(o.path);
          else if (o.op === "rmdir") fs.rmdir(o.path);
          else if (o.op === "mv") { fs.write(o.to, fs.read(o.path)); }
        } catch (e) {
          if (!(e instanceof FsError)) throw e;
          ctx.err("stow: ERROR: " + o.op + " " + relT(o.path) + ": " + e.message + "\n");
          return 2;
        }
      }
      return 0;
    },
  });

  /* ---------------------------------------------------------------- */
  /* ed: the standard line editor                                       */
  /* ---------------------------------------------------------------- */
  // POSIX basic regular expression (with GNU extensions) -> JS RegExp source
  // JavaScript regular expressions backtrack: (a*)* or (a+)+ against a long non-match can take
  // forever (GNU regex does not). A group holding one repeated atom, itself repeated, matches the
  // same text as the group made optional, so rewrite it that way (only unbounded inner repeats).
  function regexSafe(src) {
    return String(src).replace(/(\((?:\?:)?(?:\\.|\[\^?\]?[^\]]*\]|[^()\\[])(?:[*+]|\{\d*,\})\))(?:[*+]|\{\d*,\d*\})/g, "$1?");
  }
  function breToJs(re) {
    let out = "", i = 0;
    const CLASSES = { alpha: "a-zA-Z", digit: "0-9", alnum: "a-zA-Z0-9", upper: "A-Z", lower: "a-z", space: " \\t\\n\\r\\f\\v",
      blank: " \\t", punct: "!-\\/:-@\\[-`{-~", xdigit: "0-9A-Fa-f", cntrl: "\\x00-\\x1f\\x7f", print: " -~", graph: "!-~", word: "\\w" };
    while (i < re.length) {
      const c = re[i];
      if (c === "\\") {
        const n = re[i + 1];
        i += 2;
        if (n === undefined) { out += "\\\\"; break; }
        if ("(){}|+?".indexOf(n) >= 0) { out += n; continue; }
        if (n === "<" || n === ">") { out += "\\b"; continue; }
        if (/[1-9]/.test(n)) { out += "\\" + n; continue; }
        if ("wWsSbB".indexOf(n) >= 0) { out += "\\" + n; continue; }
        if (n === "n") { out += "\\n"; continue; }
        if (n === "t") { out += "\\t"; continue; }
        out += G.escapeRegExp(n);
        continue;
      }
      if (c === "[") {
        let j = i + 1, cls = "[";
        if (re[j] === "^") { cls += "^"; j++; }
        if (re[j] === "]") { cls += "\\]"; j++; }
        while (j < re.length && re[j] !== "]") {
          if (re[j] === "[" && re[j + 1] === ":") {
            const k = re.indexOf(":]", j + 2);
            if (k > 0) { cls += CLASSES[re.slice(j + 2, k)] || ""; j = k + 2; continue; }
          }
          if (re[j] === "\\") cls += "\\\\";
          else cls += re[j];
          j++;
        }
        out += cls + "]";
        i = j + 1;
        continue;
      }
      if (c === "*" && (out === "" || out === "^" || /\\\($/.test(re.slice(0, i)))) { out += "\\*"; i++; continue; }
      if ("(){}|+?".indexOf(c) >= 0) { out += "\\" + c; i++; continue; }
      if (c === "^" && i !== 0) { out += "\\^"; i++; continue; }
      if (c === "$" && i !== re.length - 1) { out += "\\$"; i++; continue; }
      out += c === "." ? "." : c === "/" ? "\\/" : c;
      i++;
    }
    return out;
  }
  G.breToRegExp = G.breToRegExp || ((src, flags) => new RegExp(breToJs(src), flags || ""));
  class EdErr { constructor(msg) { this.msg = msg; } }
  function edLit(s) { // `l` command rendering
    let o = "";
    for (const ch of toBytes(s)) {
      const c = ch.charCodeAt(0);
      if (ch === "\\") o += "\\\\";
      else if (c === 7) o += "\\a"; else if (c === 8) o += "\\b"; else if (c === 12) o += "\\f"; else if (c === 13) o += "\\r";
      else if (c === 9) o += "\\t"; else if (c === 11) o += "\\v";
      else if (c < 32 || c >= 127) o += "\\" + pad(c.toString(8), 3, "0");
      else if (ch === "$") o += "\\$";
      else o += ch;
    }
    const parts = [];
    while (o.length > 67) { parts.push(o.slice(0, 67) + "\\"); o = o.slice(67); }
    parts.push(o + "$");
    return parts.join("\n") + "\n";
  }
  reg("ed", {
    pkg: "ed", version: "1.22.6", summary: "line-oriented text editor",
    usage: "ed [options] [file]",
    versionText: "GNU ed 1.22.6\nCopyright (C) 1994 Andrew L. Moore.\nCopyright (C) 2025 Antonio Diaz Diaz.\n" +
      "License GPLv2+: GNU GPL version 2 or later <http://gnu.org/licenses/gpl.html>\nThis is free software: you are free to change and redistribute it.\nThere is NO WARRANTY, to the extent permitted by law.\n",
    flags: {
      "-s": "suppress diagnostics, byte counts and '!' prompt", "--quiet": "suppress diagnostics, byte counts and '!' prompt", "--silent": "suppress diagnostics, byte counts and '!' prompt",
      "-p": "use STRING as an interactive prompt", "--prompt": "use STRING as an interactive prompt",
      "-v": "be verbose; equivalent to the 'H' command", "--verbose": "be verbose; equivalent to the 'H' command",
      "-G": "use compatibility mode", "--traditional": "use compatibility mode",
      "-r": "run in restricted mode", "--restricted": "run in restricted mode",
      "-l": "exit with 0 status even if a command fails", "--loose-exit-status": "exit with 0 status even if a command fails",
      "-E": "use extended regular expressions", "--extended-regexp": "use extended regular expressions",
      "-V": "output version information and exit",
    },
    description: [
      "ed edits a copy of the file in a buffer, one command per line. Commands take line addresses: a number, . (current line), $ (last line), /re/ (next line matching), ranges like 1,3 or , (all lines). Examples: p prints, n prints with numbers, d deletes, a/i/c add text until a line with only '.', s/old/new/g substitutes, g/re/cmd runs a command on every matching line, w writes the file and q quits.",
      "When something goes wrong ed prints just '?'. Type H to have it explain errors from then on. In this sandbox ed reads its commands from standard input, for example: printf '1p\\nq\\n' | ed -s notes.txt.",
    ],
    examples: [["printf '1p\\nq\\n' | ed -s notes.txt", "print the first line"], ["printf ',s/TODO/DONE/g\\nw\\nq\\n' | ed -s notes.txt", "replace in place and save"],
      ["printf '$a\\nnew last line\\n.\\nw\\nq\\n' | ed -s notes.txt", "append a line at the end"]],
    seeAlso: ["sed", "vi"],
    fn(ctx) {
      const r = ctx.getopt({ short: "sp:vGrlEV", long: { quiet: "s", silent: "s", prompt: "p", verbose: "v", traditional: "G", restricted: "r", "loose-exit-status": "l", "extended-regexp": "E", version: "V" } });
      if (r.error) return ctx.usage(r.error);
      if (r.opts.V) { ctx.out(ctx.def.versionText); return 0; }
      const fs = ctx.fs;
      const silent = !!r.opts.s;
      const ext = !!r.opts.E;
      let prompt = r.opts.p != null ? r.opts.p : null, showPrompt = prompt != null;
      let verbose = !!r.opts.v;
      let buf = [], ids = [], nextId = 1, cur = 0, modified = false, fname = null, warned = false;
      const fresh = (n) => { const a = []; for (let k = 0; k < n; k++) a.push(nextId++); return a; };
      const sp = (start, del, items) => { buf.splice(start, del, ...items); ids.splice(start, del, ...fresh(items.length)); };
      const setBuf = (b) => { buf = b; ids = fresh(b.length); };
      const marks = {};
      let lastRe = null, lastRep = null, lastErr = null, status = 0, undo = null, yank = null;
      const input = ctx.stdin.split("\n");
      if (input.length && input[input.length - 1] === "") input.pop();
      let ip = 0;
      const out = (s) => ctx.out(s);
      const bytesOf = (arr) => arr.reduce((n, l) => n + toBytes(l).length + 1, 0);
      const readFile = (f) => {
        const t = fs.read(f);
        const L = t === "" ? [] : t.replace(/\n$/, "").split("\n");
        return { lines: L, bytes: toBytes(t).length + (t !== "" && !/\n$/.test(t) ? 1 : 0) };
      };
      const fail = (m) => { throw new EdErr(m); };
      const mkRe = (src) => {
        if (src === "") { if (!lastRe) fail("No previous pattern"); return lastRe; }
        try { lastRe = new RegExp(regexSafe(ext ? src : breToJs(src))); } catch (e) { fail("Invalid regular expression"); }
        return lastRe;
      };
      let inGlobalRun = false; // g// keeps one undo state for the whole run, so single commands skip their copies
      const snapshot = () => { if (!inGlobalRun) undo = { buf: buf.slice(), ids: ids.slice(), cur, modified }; };
      if (r.rest.length) {
        fname = r.rest[0];
        if (fname[0] === "!") { /* shell output: not supported */ }
        try { const f = readFile(fname); setBuf(f.lines); cur = buf.length; if (!silent) out(f.bytes + "\n"); }
        catch (e) { if (!(e instanceof FsError)) throw e; ctx.err(fname + ": " + e.message + "\n"); }
      }
      // ---- address parsing ----
      let line = "", pos = 0;
      const skipWs = () => { while (line[pos] === " " || line[pos] === "\t") pos++; };
      const delimited = (d) => {
        let s = "";
        while (pos < line.length && line[pos] !== d) {
          if (line[pos] === "\\" && pos + 1 < line.length) { s += line[pos] + line[pos + 1]; pos += 2; continue; }
          s += line[pos++];
        }
        const closed = line[pos] === d;
        if (closed) pos++;
        return { s, closed };
      };
      const search = (src, fwd) => {
        const re = mkRe(src);
        const n = buf.length;
        for (let k = 1; k <= n; k++) {
          const ln = fwd ? ((cur - 1 + k) % n) + 1 : ((cur - 1 - k + n * 2) % n) + 1;
          if (re.test(buf[ln - 1])) return ln;
        }
        fail("No match");
      };
      const oneAddr = () => {
        skipWs();
        let a = null;
        const c = line[pos];
        if (c === ".") { pos++; a = cur; }
        else if (c === "$") { pos++; a = buf.length; }
        else if (/[0-9]/.test(c)) { let s = ""; while (/[0-9]/.test(line[pos])) s += line[pos++]; a = parseInt(s, 10); }
        else if (c === "/" || c === "?") { pos++; const d = delimited(c); a = search(d.s, c === "/"); }
        else if (c === "'") { pos++; const m = line[pos++]; if (!/[a-z]/.test(m || "") || marks[m] == null) fail("Invalid mark character"); a = marks[m]; }
        for (;;) {
          skipWs();
          const d = line[pos];
          if (d === "+" || d === "-" || d === "^") {
            pos++;
            let s = "";
            while (/[0-9]/.test(line[pos])) s += line[pos++];
            const n = s === "" ? 1 : parseInt(s, 10);
            a = (a == null ? cur : a) + (d === "+" ? n : -n);
          } else if (/[0-9]/.test(d) && a != null) {
            let s = ""; while (/[0-9]/.test(line[pos])) s += line[pos++];
            a += parseInt(s, 10);
          } else break;
        }
        return a;
      };
      const parseAddrs = () => {
        const addrs = [];
        let a = oneAddr();
        for (;;) {
          skipWs();
          const c = line[pos];
          if (c === "," || c === ";") {
            pos++;
            if (a == null) { addrs.length = 0; addrs.push(c === "," ? 1 : cur); a = buf.length; const b = oneAddr(); if (b != null) a = b; continue; }
            addrs.push(a);
            if (c === ";") cur = a;
            const b = oneAddr();
            a = b == null ? a : b;
            continue;
          }
          break;
        }
        if (a != null) addrs.push(a);
        return addrs.slice(-2);
      };
      const check = (n) => { if (n < 0 || n > buf.length) fail("Invalid address"); return n; };
      const range = (addrs, d1, d2) => {
        let a1, a2;
        if (!addrs.length) { a1 = d1; a2 = d2; } else if (addrs.length === 1) { a1 = a2 = addrs[0]; } else { a1 = addrs[0]; a2 = addrs[1]; }
        check(a1); check(a2);
        if (a1 > a2) fail("Invalid address");
        return [a1, a2];
      };
      const suffix = () => {
        let p = "";
        while ("pnl".indexOf(line[pos]) >= 0 && pos < line.length) p += line[pos++];
        skipWs();
        if (pos < line.length) fail("Invalid command suffix");
        return p;
      };
      const printLines = (a1, a2, how) => {
        if (!buf.length || a1 < 1) fail("Invalid address");
        for (let k = a1; k <= a2; k++) {
          const t = buf[k - 1];
          if (how.indexOf("l") >= 0) out((how.indexOf("n") >= 0 ? k + "\t" : "") + edLit(t));
          else if (how.indexOf("n") >= 0) out(k + "\t" + t + "\n");
          else out(t + "\n");
        }
        cur = a2;
      };
      const readText = () => {
        const t = [];
        while (ip < input.length) {
          const l = input[ip++];
          if (l === ".") return t;
          t.push(l);
        }
        return t;
      };
      const getFileArg = () => { skipWs(); const f = line.slice(pos).trim(); pos = line.length; return f; };
      const runCmd = (cmdline, inGlobal) => {
        line = cmdline; pos = 0;
        const addrs = parseAddrs();
        skipWs();
        const c = line[pos++] || "";
        switch (c) {
          case "": {
            if (inGlobal) return;
            const n = addrs.length ? addrs[addrs.length - 1] : cur + 1;
            if (n < 1 || n > buf.length) fail("Invalid address");
            printLines(n, n, "");
            return;
          }
          case "p": case "n": case "l": {
            const [a1, a2] = range(addrs, cur, cur);
            const s = suffix();
            printLines(a1, a2, c + s);
            return;
          }
          case "=": { suffix(); out((addrs.length ? addrs[addrs.length - 1] : buf.length) + "\n"); return; }
          case "a": case "i": case "c": {
            let a1, a2;
            if (c === "c") [a1, a2] = range(addrs, cur, cur); else { a1 = a2 = addrs.length ? check(addrs[addrs.length - 1]) : cur; }
            const s = suffix();
            if (c === "c" && (!buf.length || a1 < 1)) fail("Invalid address");
            const text = readText();
            snapshot();
            if (c === "a") { sp(a1, 0, text); cur = a1 + text.length; }
            else if (c === "i") { const at = Math.max(a1, 1) - 1; sp(at, 0, text); cur = at + text.length || (text.length ? 1 : Math.max(a1, 1) - 1); if (!text.length) cur = Math.max(1, a1) - 1 || (buf.length ? 1 : 0); }
            else { sp(a1 - 1, a2 - a1 + 1, text); cur = text.length ? a1 - 1 + text.length : Math.min(a1, buf.length) ; }
            modified = true;
            if (s) printLines(cur, cur, s);
            return;
          }
          case "d": {
            const [a1, a2] = range(addrs, cur, cur);
            const s = suffix();
            if (!buf.length || a1 < 1) fail("Invalid address");
            snapshot();
            yank = buf.slice(a1 - 1, a2);
            sp(a1 - 1, a2 - a1 + 1, []);
            cur = a1 <= buf.length ? a1 : buf.length;
            modified = true;
            if (s) printLines(cur, cur, s);
            return;
          }
          case "j": {
            let [a1, a2] = addrs.length ? range(addrs, cur, cur) : [cur, cur + 1];
            const s = suffix();
            if (a1 < 1 || a2 > buf.length) fail("Invalid address");
            if (a1 === a2) return;
            snapshot();
            const keep = ids[a1 - 1]; sp(a1 - 1, a2 - a1 + 1, [buf.slice(a1 - 1, a2).join("")]); ids[a1 - 1] = keep;
            cur = a1; modified = true;
            if (s) printLines(cur, cur, s);
            return;
          }
          case "m": case "t": {
            const [a1, a2] = range(addrs, cur, cur);
            if (!buf.length || a1 < 1) fail("Invalid address");
            const save = cur;
            const dl = parseAddrs();
            cur = save;
            const s = suffix();
            const dest = dl.length ? dl[dl.length - 1] : cur;
            if (dest < 0 || dest > buf.length) fail("Invalid destination");
            if (c === "m" && dest >= a1 && dest < a2) fail("Invalid destination");
            snapshot();
            const chunk = buf.slice(a1 - 1, a2);
            if (c === "t") { sp(dest, 0, chunk); cur = dest + chunk.length; }
            else if (dest !== a2 && !(dest >= a1 - 1 && dest <= a2)) {
              const cid = ids.slice(a1 - 1, a2);
              buf.splice(a1 - 1, chunk.length); ids.splice(a1 - 1, chunk.length);
              const d2 = dest > a2 ? dest - chunk.length : dest;
              buf.splice(d2, 0, ...chunk); ids.splice(d2, 0, ...cid);
              cur = d2 + chunk.length;
            } else cur = a2;
            modified = true;
            if (s) printLines(cur, cur, s);
            return;
          }
          case "k": {
            const m = line[pos++];
            if (!m || !/[a-z]/.test(m)) fail("Invalid mark character");
            const a = addrs.length ? check(addrs[addrs.length - 1]) : cur;
            if (a < 1) fail("Invalid address");
            marks[m] = a; suffix(); return;
          }
          case "s": {
            const [a1, a2] = range(addrs, cur, cur);
            if (!buf.length || a1 < 1) fail("Invalid address");
            const d = line[pos++];
            let re, rep, flags = "";
            if (!d || d === " " || d === "\n") {
              if (!lastRe || lastRep == null) fail("No previous substitution");
              re = lastRe; rep = lastRep;
            } else {
              const p1 = delimited(d);
              re = mkRe(p1.s);
              const p2 = delimited(d);
              rep = p2.s === "%" ? (lastRep == null ? fail("No previous substitution") : lastRep) : p2.s;
              lastRep = rep;
            }
            let global = false, nth = 1, pr = "";
            while (pos < line.length) {
              const f = line[pos];
              if (f === "g") { global = true; pos++; }
              else if (/[0-9]/.test(f)) { let s = ""; while (/[0-9]/.test(line[pos])) s += line[pos++]; nth = parseInt(s, 10); }
              else if ("pnl".indexOf(f) >= 0) { pr += f; pos++; }
              else if (f === " ") pos++;
              else fail("Invalid command suffix");
            }
            void flags;
            const expand = (m, groups) => rep.replace(/\\(.)|&/g, (x, e) => {
              if (x === "&") return m;
              if (/[1-9]/.test(e)) return groups[+e - 1] == null ? "" : groups[+e - 1];
              if (e === "n") return "\n";
              return e;
            });
            const gre = new RegExp(re.source, "g");
            let any = false, last = a1 - 1;
            const next = [], nextIds = [];
            snapshot();
            // only the addressed lines are rebuilt (a g// over a long file runs s once per line)
            for (let k = a1; k <= a2; k++) {
              let count = 0, changed = false;
              const t = buf[k - 1].replace(gre, (...args) => {
                count++;
                const m = args[0];
                const groups = args.slice(1, -2);
                if (global ? count >= nth : count === nth) { changed = true; return expand(m, groups); }
                return m;
              });
              if (changed) { any = true; const parts = t.split("\n"); next.push(...parts); nextIds.push(ids[k - 1], ...fresh(parts.length - 1)); last = a1 - 1 + next.length; }
              else { next.push(buf[k - 1]); nextIds.push(ids[k - 1]); }
            }
            if (!any) { if (inGlobal) return; undo = null; fail("No match"); } // inside g//, no match is not an error
            if (next.length === a2 - a1 + 1) for (let k = 0; k < next.length; k++) { buf[a1 - 1 + k] = next[k]; ids[a1 - 1 + k] = nextIds[k]; }
            else { buf = buf.slice(0, a1 - 1).concat(next, buf.slice(a2)); ids = ids.slice(0, a1 - 1).concat(nextIds, ids.slice(a2)); }
            cur = last; modified = true;
            if (pr) printLines(cur, cur, pr);
            return;
          }
          case "g": case "v": case "G": case "V": fail("Cannot nest global commands"); return;
          case "u": {
            suffix();
            if (!undo) fail("Nothing to undo");
            const u = { buf: buf.slice(), ids: ids.slice(), cur, modified };
            buf = undo.buf; ids = undo.ids; cur = undo.cur; modified = true; undo = u;
            return;
          }
          case "w": case "W": {
            let quit = false;
            if (line[pos] === "q") { quit = true; pos++; }
            const f = getFileArg() || fname;
            if (!f) fail("No current filename");
            if (!fname) fname = f;
            const [a1, a2] = addrs.length ? range(addrs, 1, buf.length) : [1, buf.length];
            const chunk = buf.length ? buf.slice(a1 - 1, a2) : [];
            const text = chunk.length ? chunk.join("\n") + "\n" : "";
            try { fs.write(f, text, { append: c === "W" }); } catch (e) { if (e instanceof FsError) fail("Cannot open output file"); throw e; }
            if (!silent) out(bytesOf(chunk) + "\n");
            if (!addrs.length || (a1 === 1 && a2 === buf.length)) modified = false;
            if (quit) throw new EdQuit(modified ? 1 : 0);
            return;
          }
          case "e": case "E": {
            const f = getFileArg() || fname;
            if (c === "e" && modified && !warned) { warned = true; fail("Warning: buffer modified"); }
            if (!f) fail("No current filename");
            try { const rf = readFile(f); setBuf(rf.lines); cur = buf.length; if (!silent) out(rf.bytes + "\n"); }
            catch (e) { if (e instanceof FsError) { ctx.err(f + ": " + e.message + "\n"); fail("Cannot open input file"); } throw e; }
            fname = f; modified = false; undo = null;
            return;
          }
          case "r": {
            const f = getFileArg() || fname;
            if (!f) fail("No current filename");
            const at = addrs.length ? check(addrs[addrs.length - 1]) : buf.length;
            let rf;
            try { rf = readFile(f); } catch (e) { if (e instanceof FsError) { ctx.err(f + ": " + e.message + "\n"); fail("Cannot open input file"); } throw e; }
            snapshot();
            sp(at, 0, rf.lines);
            cur = at + rf.lines.length;
            if (!fname) fname = f;
            if (rf.lines.length) modified = true;
            if (!silent) out(rf.bytes + "\n");
            return;
          }
          case "f": { const f = getFileArg(); if (f) fname = f; if (!fname) fail("No current filename"); out(fname + "\n"); return; }
          case "q": case "Q": {
            suffix();
            if (c === "q" && modified && !warned) { warned = true; fail("Warning: buffer modified"); }
            throw new EdQuit(null);
          }
          case "z": {
            let a = addrs.length ? check(addrs[addrs.length - 1]) : cur + 1;
            let s = ""; while (/[0-9]/.test(line[pos])) s += line[pos++];
            const n = s ? parseInt(s, 10) : 22;
            const sfx = suffix();
            if (a < 1 || a > buf.length) fail("Invalid address");
            printLines(a, Math.min(buf.length, a + n - 1), sfx);
            return;
          }
          case "y": {
            const [a1, a2] = range(addrs, cur, cur);
            suffix();
            if (!buf.length || a1 < 1) fail("Invalid address");
            yank = buf.slice(a1 - 1, a2);
            return;
          }
          case "x": {
            const a = addrs.length ? check(addrs[addrs.length - 1]) : cur;
            const s2 = suffix();
            if (!yank) fail("Nothing to put");
            snapshot();
            sp(a, 0, yank);
            cur = a + yank.length; modified = true;
            if (s2) printLines(cur, cur, s2);
            return;
          }
          case "H": suffix(); verbose = !verbose; if (verbose && lastErr) out(lastErr + "\n"); return;
          case "h": suffix(); if (lastErr) out(lastErr + "\n"); return;
          case "P": suffix(); showPrompt = !showPrompt; if (prompt == null) prompt = "*"; return;
          case "#": return;
          case "!": {
            const cmd = line.slice(pos);
            const res = ctx.sh.run(cmd);
            out(res.stdout); if (res.stderr) ctx.err(res.stderr);
            if (!silent) out("!\n");
            return;
          }
          default: fail("Unknown command");
        }
      };
      class EdQuit { constructor(st) { this.st = st; } }
      const runLine = (cmdline) => {
        line = cmdline; pos = 0;
        let isGlobal = false;
        try { parseAddrs(); skipWs(); isGlobal = "gvGV".indexOf(line[pos] || "x") >= 0 && line[pos + 1] != null && line[pos + 1] !== " " && line[pos + 1] !== "\n"; } catch (e) { isGlobal = false; }
        if (!isGlobal) return runCmd(cmdline, false);
        line = cmdline; pos = 0;
        const addrs = parseAddrs(); skipWs();
        const c = line[pos++];
        const [a1, a2] = range(addrs, 1, buf.length);
        const d = line[pos++];
        const p1 = delimited(d);
        const re = mkRe(p1.s);
        let cmd = line.slice(pos);
        // a command list goes on over the next input lines while each ends with a backslash
        while (/\\$/.test(cmd) && ip < input.length) cmd = cmd.slice(0, -1) + "\n" + input[ip++];
        if (c === "G" || c === "V" || cmd === "") cmd = "p";
        const want = c === "g" || c === "G";
        const marked = [];
        for (let k = a1; k <= a2; k++) if (re.test(buf[k - 1]) === want) marked.push(ids[k - 1]);
        if (!marked.length) return;
        const before = { buf: buf.slice(), ids: ids.slice(), cur, modified };
        let hint = 0;
        inGlobalRun = true;
        try {
          for (const id of marked) {
            let k = ids[hint] === id ? hint : ids.indexOf(id, hint);
            if (k < 0) k = ids.indexOf(id);
            if (k < 0) continue;
            hint = k;
            cur = k + 1;
            for (const sub of cmd.split(/\n|\\n/)) runCmd(sub, true);
          }
        } finally { inGlobalRun = false; }
        undo = before;
      };
      // main loop
      try {
        for (;;) {
          if (showPrompt) out(prompt);
          if (ip >= input.length) {
            if (modified && !warned) { warned = true; out("?\n"); lastErr = "Warning: buffer modified"; if (verbose) out(lastErr + "\n"); status = 1; continue; }
            break;
          }
          const l = input[ip++];
          try { runLine(l); }
          catch (e) {
            if (!(e instanceof EdErr)) throw e;
            lastErr = e.msg;
            out("?\n");
            if (verbose) out(e.msg + "\n");
            status = 1;
            continue;
          }
          warned = false;
        }
      } catch (e) {
        if (e instanceof EdQuit) return r.opts.l ? 0 : (e.st != null ? e.st : status);
        throw e;
      }
      return r.opts.l ? 0 : status;
    },
  });

  /* ---------------------------------------------------------------- */
  /* cal (util-linux) and gcal (GNU)                                    */
  /* ---------------------------------------------------------------- */
  // Calendar with the 1752 Gregorian reform (Britain and colonies), like cal.
  function calJdn(y, m, d) { // m 1-12
    const a = Math.floor((14 - m) / 12), yy = y + 4800 - a, mm = m + 12 * a - 3;
    const greg = y > 1752 || (y === 1752 && (m > 9 || (m === 9 && d >= 14)));
    if (greg) return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
    return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - 32083;
  }
  const calWday = (y, m, d) => (calJdn(y, m, d) + 1) % 7; // 0 = Sunday
  const calLeap = (y) => (y < 1752 ? y % 4 === 0 : (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0);
  function calDays(y, m) { // list of day numbers in the month (1752-09 skips 3..13)
    const n = [31, calLeap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
    const out = [];
    for (let d = 1; d <= n; d++) { if (y === 1752 && m === 9 && d > 2 && d < 14) continue; out.push(d); }
    return out;
  }
  function calYday(y, m, d) { let n = 0; for (let k = 1; k < m; k++) n += calDays(y, k).length; return n + calDays(y, m).indexOf(d) + 1; }
  function center(s, w) { const l = Math.ceil((w - s.length) / 2); return " ".repeat(Math.max(0, l)) + s + " ".repeat(Math.max(0, w - s.length - l)); }
  function isoWeek(y, m, d) {
    const jd = calJdn(y, m, d);
    const wd = (jd % 7); // 0 = Monday
    const thursday = jd - wd + 3;
    // year of that Thursday
    let ty = y;
    if (thursday < calJdn(y, 1, 1)) ty = y - 1; else if (thursday >= calJdn(y + 1, 1, 1)) ty = y + 1;
    return Math.floor((thursday - calJdn(ty, 1, 1)) / 7) + 1;
  }
  // one month as an array of lines; o: { julian, monday, weeks, withYear }
  function calMonth(y, m, o) {
    const cw = o.julian ? 3 : 2;
    const W = 7 * (cw + 1) - 1 + (o.weeks ? 3 : 0);
    const title = MONTH[m - 1] + (o.withYear ? " " + y : "");
    const lines = [center(title, W)];
    const names = o.julian ? ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] : ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
    const order = o.monday ? [1, 2, 3, 4, 5, 6, 0] : [0, 1, 2, 3, 4, 5, 6];
    lines.push((o.weeks ? "   " : "") + order.map((k) => names[k]).join(" "));
    const days = calDays(y, m);
    const cells = [];
    const first = calWday(y, m, 1);
    const lead = (first - (o.monday ? 1 : 0) + 7) % 7;
    for (let k = 0; k < lead; k++) cells.push(null);
    for (const d of days) cells.push(d);
    while (cells.length < 42) cells.push(null);
    for (let r = 0; r < 6; r++) {
      const row = cells.slice(r * 7, r * 7 + 7);
      let wk = "";
      if (o.weeks) {
        const d0 = row.find((x) => x != null);
        if (d0 != null) {
          let n;
          if (o.monday) n = isoWeek(y, m, d0);
          else n = Math.floor((calYday(y, m, d0) - 1 + calWday(y, 1, 1)) / 7) + 1;
          wk = pad(n, 2) + " ";
        } else wk = "   ";
      }
      lines.push(wk + row.map((d) => (d == null ? " ".repeat(cw) : pad(o.julian ? calYday(y, m, d) : d, cw))).join(" "));
    }
    return lines.map((l) => rpad(l, W));
  }
  function calRow(blocks, sep) {
    const out = [];
    for (let i = 0; i < blocks[0].length; i++) out.push(blocks.map((b) => b[i]).join(sep));
    return out;
  }
  const MONTH_ABBR = MONTH.map((x) => x.toLowerCase());
  function parseMonth(s) {
    if (/^\d+$/.test(s)) return +s;
    const k = MONTH_ABBR.findIndex((n) => n.startsWith(String(s).toLowerCase()) && s.length >= 3);
    return k >= 0 ? k + 1 : NaN;
  }
  reg("cal", {
    pkg: "util-linux", version: "2.42.4", summary: "display a calendar",
    usage: "cal [options] [[[day] month] year]",
    versionText: "cal from util-linux 2.42.4\n",
    flags: {
      "-1": "show only a single month (default)", "--one": "show only a single month (default)",
      "-3": "show three months spanning the date", "--three": "show three months spanning the date",
      "-n": "show num months starting with date's month", "--months": "show num months starting with date's month",
      "-y": "show the whole year", "--year": "show the whole year",
      "-Y": "show the next twelve months", "--twelve": "show the next twelve months",
      "-s": "Sunday as first day of week", "--sunday": "Sunday as first day of week",
      "-m": "Monday as first day of week", "--monday": "Monday as first day of week",
      "-j": "use day-of-year numbering for all calendars", "--julian": "use day-of-year numbering for all calendars",
      "-w": "show US or ISO-8601 week numbers", "--week": "show US or ISO-8601 week numbers",
      "-h": "display this help", "-V": "display version",
    },
    description: "cal shows a calendar for the current month, a given month (cal 12 2026), or a whole year (cal 2027). It uses the Gregorian calendar from September 14, 1752 and the Julian calendar before it, as Britain did (try cal 9 1752). cal comes from util-linux, not from GNU; GNU's own calendar program is gcal.",
    examples: [["cal", "this month"], ["cal -3", "last, this and next month"], ["cal 2027", "the whole of 2027"], ["cal 9 1752", "the month Britain skipped 11 days"]],
    seeAlso: ["gcal", "date"],
    fn(ctx) {
      const r = ctx.getopt({ short: "13n:yYsmjwhV", long: { one: "1", three: "3", months: "n", year: "y", twelve: "Y", sunday: "s", monday: "m", julian: "j", week: "w::", help: "h", version: "V", color: "color::", vertical: "v", reform: "reform:", iso: "iso" } });
      if (r.error) return ctx.usage(r.error);
      if (r.opts.h) { ctx.out(G.helpText("cal", ctx.def)); return 0; }
      if (r.opts.V) { ctx.out(ctx.def.versionText); return 0; }
      const now = new Date(ctx.now());
      let y = now.getUTCFullYear(), m = now.getUTCMonth() + 1;
      const a = r.rest;
      let yearMode = !!r.opts.y;
      if (a.length > 3) return ctx.usage("bad usage");
      if (a.length >= 1) {
        const ys = a[a.length - 1];
        if (a.length > 1) {
          m = parseMonth(a[a.length - 2]);
          if (!(m >= 1 && m <= 12)) { ctx.err("cal: illegal month value: use 1-12\n"); return 1; }
        }
        if (!/^\d+$/.test(ys) || +ys < 1 || +ys > 999999) { ctx.err("cal: illegal year value: use positive integer\n"); return 1; }
        y = +ys;
        if (a.length === 1) yearMode = true;
      }
      const o = { julian: !!r.opts.j, monday: !!r.opts.m && !r.opts.s, weeks: r.opts.w != null, withYear: true };
      let months = 1;
      if (r.opts["3"]) months = 3;
      if (r.opts.n) months = Math.max(1, parseInt(r.opts.n, 10) || 1);
      if (r.opts.Y) { months = 12; yearMode = false; }
      if (yearMode && !r.opts.n && !r.opts["3"]) {
        const per = o.julian ? 2 : 3;
        const blocks = [];
        for (let k = 1; k <= 12; k++) blocks.push(calMonth(y, k, Object.assign({}, o, { withYear: false })));
        const width = blocks[0][0].length * per + 3 * (per - 1);
        let outL = [center(String(y), width), ""];
        for (let k = 0; k < 12; k += per) outL = outL.concat(calRow(blocks.slice(k, k + per), "   "));
        ctx.out(outL.join("\n") + "\n");
        return 0;
      }
      let sy = y, sm = m;
      if (months === 3 && r.opts["3"]) { sm--; if (sm < 1) { sm = 12; sy--; } }
      const list = [];
      for (let k = 0; k < Math.min(months, 120000); k++) { list.push([sy, sm]); sm++; if (sm > 12) { sm = 1; sy++; } }
      // written row by row, so a huge -n stops as soon as the output limit is reached
      for (let k = 0; k < list.length; k += 3) {
        const blocks = list.slice(k, k + 3).map(([yy, mm]) => calMonth(yy, mm, o));
        ctx.out(calRow(blocks, r.opts.Y ? "   " : "  ").join("\n") + "\n"); // -Y spaces months like a year
      }
      return 0;
    },
  });

  // gcal: GNU's calendar, vertical layout, today marked <16>
  // cells of one month: 7 rows (weekdays from `start`, 0 = Sunday) x 6 columns
  function gcalCols(y, m, start) {
    const order = [0, 1, 2, 3, 4, 5, 6].map((k) => (k + start) % 7);
    const cols = [[], [], [], [], [], []];
    const days = calDays(y, m);
    const lead = (calWday(y, m, 1) - start + 7) % 7;
    const cells = [];
    for (let k = 0; k < lead; k++) cells.push(null);
    for (const d of days) cells.push(d);
    while (cells.length < 42) cells.push(null);
    for (let c = 0; c < 6; c++) cols[c] = cells.slice(c * 7, c * 7 + 7);
    return { order, cols };
  }
  // one line of cells, each right-aligned in `w` columns; the highlighted day is written <16>
  function gcalCells(list, w, hiDay, label) {
    let s = "";
    let closeNext = false;
    for (const d of list) {
      let f = d == null ? " ".repeat(w) : pad(label ? label(d) : d, w);
      if (closeNext) { f = ">" + f.slice(1); closeNext = false; }
      if (d != null && d === hiDay) { f = "<" + f.slice(1); closeNext = true; }
      s += f;
    }
    return closeNext ? s + ">" : s;
  }
  const gcalRow = (cols, r, hiDay, w, label) => gcalCells(cols.map((c) => c[r]), w || 3, hiDay, label);
  const GCAL_HELP = "gcal: The Gregorian calendar program (GNU cal) 4.1\n\nCopyright (c) 1994, 95, 96, 1997, 2000 Thomas Esken\n" +
    "Copyright (c) 2010, 2011, 2012, 2014 Free Software Foundation, Inc.\n\nUsage:  gcal [[OPTION...] [%DATE] [@FILE...]] [COMMAND]\n\n" +
    "Usage:  gcal [-|/{[?|h|??|hh|L|V]|{CDFIPHKNORSXbcfijnpqrsuv}}] [[MM] [YYYY]]\n\n" +
    "  -h,            Display this help text and quit program\n  -hh, --usage[=ARG]   Display extended help text and quit program\n" +
    "  -L,  --license       Display software license and quit program\n  -V,  --version       Display version information and quit program\n" +
    "  -p,  --pager         Direct output through simple internal pager\nUse `gcal --usage[=ARG]|[=?] --pager' for more information.\n\n" +
    "Email bug reports to <bug-gcal@gnu.org>\nGNU gcal home page: <http://www.gnu.org/software/gcal>\nGeneral help using GNU software: <http://www.gnu.org/gethelp/>\n";
  reg("gcal", {
    pkg: "gcal", version: "4.1", ownHelp: true, summary: "the GNU Gregorian calendar program",
    usage: "gcal [[OPTION...] [%DATE] [@FILE...]] [COMMAND]",
    versionText: "gcal (GNU cal) 4.1\nCopyright (c) 1994, 95, 96, 1997, 2000 Thomas Esken\nCopyright (c) 2010, 2011, 2012, 2014 Free Software Foundation, Inc.\n" +
      "This is free software; see the source for copying conditions.\nThere is NO warranty, without even the implied warranty of\nMERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.\n",
    flags: {
      "-s": "starting day of week: -s0 Sunday, -s1 Monday ... (or a day name)", "--starting-day": "starting day of week",
      "-H": "highlighting: --highlighting=no turns off the <today> marker", "--highlighting": "highlighting of today (yes or no)",
      "-i": "use the standard (horizontal, cal-like) calendar format", "--type": "calendar format: standard or special",
      "-K": "show the ISO-8601 week number of each column", "--with-week-number": "show the ISO-8601 week number of each column",
      "-j": "show day-of-year numbers instead of day-of-month numbers", "--day-of-year": "show day-of-year numbers",
      "-h": "display a short help text and quit", "-V": "display version information and quit",
    },
    description: "gcal prints calendars. With no arguments it shows the current month with the weekdays down the left side and today's date marked as <16>. 'gcal 2027' shows a year, 'gcal 2 2027' one month. gcal can also compute holidays and remind you of dates from resource files; this sandbox covers the calendar display only.",
    examples: [["gcal", "this month, today marked"], ["gcal 2027", "a whole year"], ["gcal -s1", "weeks starting on Monday"], ["gcal .", "last, this and next month"]],
    seeAlso: ["cal"],
    fn(ctx) {
      let start = 0, hilite = true, standard = false, weeks = false, yday = false;
      const rest = [];
      const args = ctx.args.slice();
      const dayArg = (v) => {
        v = String(v).toLowerCase();
        if (/^[0-6]$/.test(v)) return +v;
        if (v === "today") return calWday(new Date(ctx.now()).getUTCFullYear(), new Date(ctx.now()).getUTCMonth() + 1, new Date(ctx.now()).getUTCDate());
        const k = WEEKDAY.findIndex((d) => v.length >= 2 && d.toLowerCase().startsWith(v));
        return k;
      };
      const GUSE = "Usage:  gcal [-|/{[?|h|??|hh|L|V]|{CDFIPHKNORSXbcfijnpqrsuv}}] [[MM] [YYYY]]\nUse `gcal --usage[=ARG]|[=?] --pager' for more information.\n";
      for (let i = 0; i < args.length; i++) {
        const a = args[i];
        let m;
        if (a === "-H" && i + 1 < args.length && /^(yes|no|true|false)$/i.test(args[i + 1])) { hilite = /^(yes|true)$/i.test(args[++i]); continue; }
        if (a === "-H") { ctx.err("gcal: option requires an argument -- H\n" + GUSE); return 126; }
        if ((m = /^(?:-s|--starting-day=?)(.*)$/.exec(a))) {
          let v = m[1];
          if (v === "") { if (i + 1 >= args.length) { ctx.err("gcal: option requires an argument -- s\n" + GUSE); return 126; } v = args[++i]; }
          const k = dayArg(v);
          if (k < 0) { ctx.err("gcal: option with invalid argument -- s" + v + "\n" + GUSE); return 126; }
          start = k;
          continue;
        }
        if (a === "-H" || a === "--highlighting=no" || a === "-Hno" || a === "--highlighting=false") { hilite = false; continue; }
        if (/^--highlighting=/.test(a)) continue;
        if (a === "-i" || a === "--type=standard") { standard = true; continue; }
        if (a === "-i-" || a === "--type=special") { standard = false; continue; }
        if (a === "-K" || a === "--with-week-number") { weeks = true; continue; }
        if (a === "-j" || a === "--day-of-year") { yday = true; continue; }
        if (a === "-h" || a === "-?" || a === "--help") { ctx.out(GCAL_HELP); return 0; }
        if (a === "-V" || a === "--version") { ctx.out(ctx.def.versionText); return 0; }
        if (a[0] === "-") {
          ctx.err((/^--/.test(a) ? "gcal: unrecognized option `" + a + "'" : "gcal: option with invalid argument -- " + a.slice(1)) + "\n" + GUSE);
          return 126;
        }
        rest.push(a);
      }
      const now = new Date(ctx.now());
      const ty = now.getUTCFullYear(), tm = now.getUTCMonth() + 1, td = now.getUTCDate();
      let y = ty, m = tm, year = false, list = null, hdr = null;
      const shift = (yy, mm, k) => { const t = yy * 12 + (mm - 1) + k; return [Math.floor(t / 12), (t % 12) + 1]; };
      if (rest.length === 1 && /^\.(\.|\+|-)?$/.test(rest[0])) {
        // ".": last, this and next month; ".+": this and the next two; ".-": the two before and this; "..": this quarter
        const w = rest[0];
        const first = w === "." ? -1 : w === ".+" ? 0 : w === ".-" ? -2 : -((tm - 1) % 3);
        list = [0, 1, 2].map((k) => shift(ty, tm, first + k));
      } else if (rest.length === 1) { if (/^\d+$/.test(rest[0]) && +rest[0] > 12) { y = +rest[0]; year = true; } else { m = parseMonth(rest[0]); } }
      else if (rest.length >= 2) { m = parseMonth(rest[0]); y = +rest[1]; }
      if (!list && (!(m >= 1 && m <= 12) || !(y >= 1 && y <= 9999))) { ctx.err("gcal: invalid date given\n"); return 126; }
      if (year) list = Array.from({ length: 12 }, (x, k) => [y, k + 1]);
      if (list) { const a0 = list[0][0], a1 = list[list.length - 1][0]; hdr = pad(a0, 4, "0") + (a1 !== a0 ? "/" + pad(a1, 4, "0") : ""); }
      const hi = (yy, mm) => (hilite && yy === ty && mm === tm ? td : null);
      const label = yday ? (yy, mm) => (d) => calYday(yy, mm, d) : () => null;
      const NAMES2 = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
      if (standard) {
        // the cal-like layout: a leading blank, two-letter day names, cells " dd"
        const w = yday ? 4 : 3;
        const block = (yy, mm) => {
          const { order, cols } = gcalCols(yy, mm, start);
          const cells = [];
          for (let c = 0; c < 6; c++) for (let r = 0; r < 7; r++) cells.push(cols[c][r]);
          const head = order.map((k) => " ".repeat(w - 2) + NAMES2[k]).join("");
          const rows = [];
          for (let r = 0; r < 6; r++) rows.push(gcalCells(cells.slice(r * 7, r * 7 + 7), w, hi(yy, mm), label(yy, mm) || undefined));
          return { head, rows, width: 7 * w };
        };
        if (!list) {
          const b = block(y, m);
          const title = MONTH[m - 1] + " " + pad(y, 4, "0");
          ctx.out("\n" + " ".repeat(Math.max(0, Math.floor((b.width + 1 - title.length) / 2))) + title + "\n" + b.head + "\n" + b.rows.join("\n") + "\n");
          return 0;
        }
        const blocks = list.map(([yy, mm]) => Object.assign(block(yy, mm), { name: MONTH[mm - 1] }));
        const W = blocks[0].width, sep = "     ", total = W * 3 + sep.length * 2;
        const L = ["", "", " ".repeat(Math.floor((total - hdr.length) / 2)) + hdr, ""];
        for (let g = 0; g < blocks.length; g += 3) {
          const grp = blocks.slice(g, g + 3);
          L.push("", grp.map((b, k) => (k ? " ".repeat(sep.length) : "") + rpad(" ".repeat(Math.floor((W - 1 - b.name.length) / 2)) + b.name, W)).join("").replace(/\s+$/, ""));
          L.push(grp.map((b) => b.head).join(sep));
          for (let r = 0; r < 6; r++) L.push(grp.map((b) => b.rows[r]).join(sep));
          if (g + 3 < blocks.length) L.push("");
        }
        ctx.out(L.join("\n") + "\n");
        return 0;
      }
      if (!list) {
        const { order, cols } = gcalCols(y, m, start);
        const w = yday ? 4 : 3;
        let s = "\n" + MONTH[m - 1] + " " + pad(y, 4, "0") + "\n\n";
        for (let r = 0; r < 7; r++) s += rpad(WEEKDAY[order[r]], 11) + gcalRow(cols, r, hi(y, m), w, label(y, m) || undefined) + "\n";
        if (weeks) {
          // the ISO-8601 week of the first day in each column
          const wk = cols.map((c) => { const d = c.find((x) => x != null); return d == null ? null : isoWeek(y, m, d); });
          s += "\n" + rpad("Week", 11) + wk.map((n) => (n == null ? " ".repeat(w) : pad(pad(n, 2, "0"), w))).join("") + "\n";
        }
        ctx.out(s);
        return 0;
      }
      const per = list.length === 3 ? 3 : 4;
      const total = 4 + 18 * per;
      let s = "\n\n" + " ".repeat(Math.round((total - hdr.length) / 2)) + hdr + "\n\n";
      for (let q = 0; q < list.length; q += per) {
        const grp = list.slice(q, q + per);
        s += "\n  " + grp.map(([yy, mm]) => "   " + rpad(MONTH[mm - 1], 15)).join("").replace(/\s+$/, "") + "\n\n";
        const blocks = grp.map(([yy, mm]) => gcalCols(yy, mm, start));
        for (let r = 0; r < 7; r++) {
          s += rpad(WDAY[blocks[0].order[r]].slice(0, 2), 4) + blocks.map((b, k) => gcalRow(b.cols, r, hi(grp[k][0], grp[k][1]))).join("") + "\n";
        }
        if (q + per < list.length) s += "\n";
      }
      ctx.out(s);
      return 0;
    },
  });

  /* ---------------------------------------------------------------- */
  /* GNU sharutils: uuencode, uudecode, shar, unshar                    */
  /* ---------------------------------------------------------------- */
  // bytes -> what we store in the VFS (UTF-8 text decoded, binary kept as bytes)
  const storeBytes = (b) => (isBinary(b) ? b : G.bytesToUtf8(b));
  function uuEncodeBody(bytes) {
    const enc = (c) => (c === 0 ? "`" : String.fromCharCode(c + 32));
    let out = "";
    for (let i = 0; i < bytes.length; i += 45) {
      const chunk = bytes.slice(i, i + 45);
      let line = enc(chunk.length);
      for (let j = 0; j < chunk.length; j += 3) {
        const a = chunk.charCodeAt(j), b = j + 1 < chunk.length ? chunk.charCodeAt(j + 1) : 0, c = j + 2 < chunk.length ? chunk.charCodeAt(j + 2) : 0;
        line += enc(a >> 2) + enc(((a << 4) | (b >> 4)) & 63) + enc(((b << 2) | (c >> 6)) & 63) + enc(c & 63);
      }
      out += line + "\n";
    }
    return out + "`\n";
  }
  function uuDecodeLine(line) {
    const dec = (ch) => (ch.charCodeAt(0) - 32) & 63;
    const n = dec(line[0] || "`");
    let out = "";
    for (let j = 1; out.length < n; j += 4) {
      const a = dec(line[j] || "`"), b = dec(line[j + 1] || "`"), c = dec(line[j + 2] || "`"), d = dec(line[j + 3] || "`");
      out += String.fromCharCode(((a << 2) | (b >> 4)) & 255, ((b << 4) | (c >> 2)) & 255, ((c << 6) | d) & 255);
    }
    return out.slice(0, n);
  }
  function uuEncode(bytes, name, mode, base64) {
    const m = (mode & 0o777).toString(8);
    if (base64) {
      const b = b64(bytes);
      let out = "begin-base64 " + m + " " + name + "\n";
      for (let i = 0; i < b.length; i += 60) out += b.slice(i, i + 60) + "\n";
      return out + "====\n";
    }
    return "begin " + m + " " + name + "\n" + uuEncodeBody(bytes) + "end\n";
  }
  // decode the first uuencoded block in text -> { name, mode, data } | { error }
  function uuDecode(text) {
    const L = text.split("\n");
    let i = 0;
    while (i < L.length && !/^begin(-base64)? [0-7]+ /.test(L[i])) i++;
    if (i >= L.length) return { error: "Invalid or missing 'begin' line\n", nobegin: true };
    const m = /^begin(-base64)? ([0-7]+) (.*)$/.exec(L[i]);
    const b64mode = !!m[1];
    let data = "";
    i++;
    if (b64mode) {
      let s = "";
      while (i < L.length && L[i] !== "====") s += L[i++];
      if (i >= L.length) return { error: "Short file" };
      try { data = unb64(s); } catch (e) { return { error: "Invalid base64 data" }; }
    } else {
      let sawZero = false;
      while (i < L.length && L[i] !== "end") { if (L[i] === "`") sawZero = true; else if (L[i] !== "") data += uuDecodeLine(L[i]); i++; }
      // GNU uudecode prints these two without a final newline
      if (i >= L.length) return { error: sawZero ? "No `end' line" : "Short file" };
    }
    return { name: m[3], mode: parseInt(m[2], 8), data, next: i + 1 };
  }
  reg("uuencode", {
    pkg: "sharutils", version: "4.15.2", summary: "encode a binary file as printable text",
    usage: "uuencode [-m] [IN-FILE] OUT-FILE",
    flags: { "-m": "use base64 encoding as defined in RFC 1521", "--base64": "use base64 encoding as defined in RFC 1521",
      "-e": "use the encoded file name (accepted)", "--encode-file-name": "encode the output file name (accepted)" },
    description: "uuencode turns any file into lines of printable characters so it can travel through systems that only carry text, such as old e-mail. The output starts with 'begin MODE NAME' and ends with 'end'; uudecode reverses it. OUT-FILE is the name the decoded file will get.",
    examples: [["uuencode fruit.txt fruit.txt > fruit.uu", "encode"], ["uuencode -m photo.jpg photo.jpg", "base64 instead of the traditional encoding"]],
    seeAlso: ["uudecode", "base64", "shar"],
    fn(ctx) {
      const r = ctx.getopt({ short: "me", long: { base64: "m", "encode-file-name": "e" } });
      if (r.error) return ctx.usage(r.error);
      if (!r.rest.length) return ctx.usage("missing output file name");
      if (r.rest.length > 2) return ctx.usage("too many arguments");
      let data, mode = 0o666 & ~ctx.fs.umask;
      if (r.rest.length === 2) {
        const f = r.rest[0];
        try { const n = ctx.fs.stat(f); data = ctx.fs.read(f); mode = n.mode; } catch (e) {
          if (!(e instanceof FsError)) throw e;
          ctx.err("uuencode fatal error:\nfserr " + ({ ENOENT: 2, EACCES: 13, EISDIR: 21, ENOTDIR: 20 }[e.code] || 5) + " (" + e.message + ") performing 'freopen of stdin' on " + f + "\n");
          return 1;
        }
      } else data = ctx.stdin;
      ctx.out(uuEncode(asBytes(data), r.rest[r.rest.length - 1], mode, r.opts.m));
      return 0;
    },
  });
  reg("uudecode", {
    pkg: "sharutils", version: "4.15.2", summary: "decode a file created by uuencode",
    usage: "uudecode [-o OUTFILE] [FILE]...",
    flags: { "-o": "direct output to FILE (- for standard output)", "--output-file": "direct output to FILE",
      "-c": "decode as many files as are in the input", "--continue": "decode as many files as are in the input" },
    description: "uudecode reads uuencoded (or base64 'begin-base64') text, from files or standard input, and recreates the original file with the name and permissions recorded on the 'begin' line, unless -o names another output.",
    examples: [["uudecode fruit.uu", "recreate the file named on the begin line"], ["uudecode -o - fruit.uu", "decode to the screen"]],
    seeAlso: ["uuencode"],
    fn(ctx) {
      const r = ctx.getopt({ short: "o:c", long: { "output-file": "o", continue: "c" } });
      if (r.error) return ctx.usage(r.error);
      const files = r.rest.length ? r.rest : ["-"];
      let st = 0;
      for (const f of files) {
        let text;
        if (f === "-") text = ctx.stdin;
        else {
          try { text = ctx.fs.read(f); } catch (e) { if (!(e instanceof FsError)) throw e; ctx.err("uudecode: " + f + ": " + e.message + "\n"); st = 4; continue; }
        }
        let first = true;
        for (;;) {
          const d = uuDecode(text);
          if (d.error) { if (first || !d.nobegin) { ctx.err("uudecode fatal error:\n" + (f === "-" ? "standard input" : f) + ": " + d.error); st = 2; } break; }
          first = false;
          const outName = r.opts.o != null ? r.opts.o : d.name;
          if (outName === "-" || outName === "/dev/stdout") ctx.out(d.data);
          else {
            try { ctx.fs.write(outName, storeBytes(d.data), { mode: d.mode }); ctx.fs.chmod(outName, d.mode & 0o777); }
            catch (e) {
              if (!(e instanceof FsError)) throw e;
              ctx.err("uudecode fatal error:\nfserr " + ({ ENOENT: 2, EACCES: 13, EISDIR: 21, ENOTDIR: 20 }[e.code] || 5) + " (" + e.message + ") performing 'freopen-ing for stdout' on " + outName + "\n");
              return 8;
            }
          }
          if (!r.opts.c) break;
          text = text.split("\n").slice(d.next).join("\n");
        }
      }
      return st;
    },
  });
  const SHAR_PROLOG = `MD5SUM=\${MD5SUM-md5sum}
f=\`\${MD5SUM} --version | egrep '^md5sum .*(core|text)utils'\`
test -n "\${f}" && md5check=true || md5check=false
\${md5check} || \\
  echo 'Note: not verifying md5sums.  Consider installing GNU coreutils.'
if test "X$1" = "X-c"
then keep_file=''
else keep_file=true
fi
echo=echo
save_IFS="\${IFS}"
IFS="\${IFS}:"
gettext_dir=
locale_dir=
set_echo=false

for dir in $PATH
do
  if test -f $dir/gettext \\
     && ($dir/gettext --version >/dev/null 2>&1)
  then
    case \`$dir/gettext --version 2>&1 | sed 1q\` in
      *GNU*) gettext_dir=$dir
      set_echo=true
      break ;;
    esac
  fi
done

if \${set_echo}
then
  set_echo=false
  for dir in $PATH
  do
    if test -f $dir/shar \\
       && ($dir/shar --print-text-domain-dir >/dev/null 2>&1)
    then
      locale_dir=\`$dir/shar --print-text-domain-dir\`
      set_echo=true
      break
    fi
  done

  if \${set_echo}
  then
    TEXTDOMAINDIR=$locale_dir
    export TEXTDOMAINDIR
    TEXTDOMAIN=sharutils
    export TEXTDOMAIN
    echo="$gettext_dir/gettext -s"
  fi
fi
IFS="$save_IFS"
if (echo "testing\\c"; echo 1,2,3) | grep c >/dev/null
then if (echo -n test; echo 1,2,3) | grep n >/dev/null
     then shar_n= shar_c='
'
     else shar_n=-n shar_c= ; fi
else shar_n= shar_c='\\c' ; fi
f=shar-touch.$$
st1=200112312359.59
st2=123123592001.59
st2tr=123123592001.5 # old SysV 14-char limit
st3=1231235901

if   touch -am -t \${st1} \${f} >/dev/null 2>&1 && \\
     test ! -f \${st1} && test -f \${f}; then
  shar_touch='touch -am -t $1$2$3$4$5$6.$7 "$8"'

elif touch -am \${st2} \${f} >/dev/null 2>&1 && \\
     test ! -f \${st2} && test ! -f \${st2tr} && test -f \${f}; then
  shar_touch='touch -am $3$4$5$6$1$2.$7 "$8"'

elif touch -am \${st3} \${f} >/dev/null 2>&1 && \\
     test ! -f \${st3} && test -f \${f}; then
  shar_touch='touch -am $3$4$5$6$2 "$8"'

else
  shar_touch=:
  echo
  \${echo} 'WARNING: not restoring timestamps.  Consider getting and
installing GNU '\\''touch'\\'', distributed in GNU coreutils...'
  echo
fi
rm -f \${st1} \${st2} \${st2tr} \${st3} \${f}
#
if test ! -d \${lock_dir} ; then :
else \${echo} "lock directory \${lock_dir} exists"
     exit 1
fi
if mkdir \${lock_dir}
then \${echo} "x - created lock directory \${lock_dir}."
else \${echo} "x - failed to create lock directory \${lock_dir}."
     exit 1
fi
`;
  reg("shar", {
    pkg: "sharutils", version: "4.15.2", summary: "create shell archives",
    usage: "shar [OPTION]... [FILE]...",
    flags: {
      "-q": "do not output verbose messages locally", "--quiet": "do not output verbose messages locally", "--silent": "do not output verbose messages locally",
      "-o": "save the archive to files PREFIX.01 through PREFIX.NN (here: one file)", "--output-prefix": "save the archive to a file",
      "-V": "produce very simple shell archives (vanilla)", "--vanilla-operation": "produce very simple shell archives",
      "-T": "treat all files as text", "--text-files": "treat all files as text",
      "-B": "treat all files as binary (uuencode them)", "--uuencode": "treat all files as binary",
    },
    description: "shar bundles files into a shell script. Running the script with sh (or unshar) recreates the files, with their permissions and dates, and checks them with md5sum. Text files are stored as here-documents; binary files are uuencoded.",
    examples: [["shar notes.txt fruit.txt > bundle.shar", "make an archive"], ["unshar bundle.shar", "unpack it (or: sh bundle.shar)"]],
    seeAlso: ["unshar", "uuencode", "tar"],
    fn(ctx) {
      const r = ctx.getopt({ short: "qo:VTB", long: { quiet: "q", silent: "q", "output-prefix": "o", "vanilla-operation": "V", "text-files": "T", uuencode: "B" } });
      if (r.error) return ctx.usage(r.error);
      const fs = ctx.fs;
      if (!r.rest.length) { ctx.err("shar: No input files\nTry 'shar --help' for more information.\n"); return 1; }
      const items = [];
      const add = (p) => {
        let n;
        try { n = fs.stat(p); } catch (e) { if (!(e instanceof FsError)) throw e; ctx.err("shar: " + p + ": " + e.message + "\n"); return false; }
        if (n.type === "dir") {
          items.push({ p: p.replace(/\/+$/, ""), dir: true, n });
          for (const c of fs.readdir(p)) add(p.replace(/\/+$/, "") + "/" + c);
        } else items.push({ p, n, data: fs.read(p) });
        return true;
      };
      for (const p of r.rest) add(p); // GNU shar reports a missing file and goes on
      const now = new Date(ctx.now());
      const lock = "_sh" + pad(ctx.sh && ctx.sh.vars && ctx.sh.vars.$ ? String(ctx.sh.vars.$).slice(-5) : "01234", 5, "0");
      let s = "#!/bin/sh\n# This is a shell archive (produced by GNU sharutils 4.15.2).\n# To extract the files from this archive, save it to some FILE, remove\n" +
        "# everything before the '#!/bin/sh' line above, then type 'sh FILE'.\n#\nlock_dir=" + lock + "\n" +
        "# Made on " + now.toISOString().slice(0, 16).replace("T", " ") + " UTC by <" + ctx.user.name + "@gnu>.\n" +
        "# Source directory was '" + ctx.fs.cwd + "'.\n#\n# Existing files will *not* be overwritten, unless '-c' is specified.\n#\n" +
        "# This shar contains:\n# length mode       name\n# ------ ---------- ------------------------------------------\n";
      for (const it of items) s += "# " + pad(it.dir ? 0 : asBytes(it.data).length, 6) + " " + G.modeString(it.n) + " " + it.p + "\n";
      s += "#\n" + SHAR_PROLOG;
      for (const it of items) {
        const q = G.quote(it.p).slice(1, -1).replace(/'\\''/g, "'\\''");
        if (it.dir) {
          if (!r.opts.q) ctx.err("shar: Saving " + it.p + " (directory)\n");
          s += "# ============= " + it.p + " ==============\nif test ! -d '" + q + "'; then\n  mkdir '" + q + "'\nif test $? -eq 0\nthen ${echo} \"x - created directory " + it.p + ".\"\n" +
            "else ${echo} \"x - failed to create directory " + it.p + ".\"\n     exit 1\nfi\nfi\n";
          continue;
        }
        const bin = r.opts.B || (!r.opts.T && isBinary(it.data));
        if (!r.opts.q) ctx.err("shar: Saving " + it.p + " (" + (bin ? "binary" : "text") + ")\n");
        const d = new Date(it.n.mtime);
        const t2 = (x) => pad(x, 2, "0");
        const yr = String(d.getUTCFullYear());
        const bytes = asBytes(it.data);
        s += "# ============= " + it.p + " ==============\n";
        s += "if test -n \"${keep_file}\" && test -f '" + q + "'\nthen\n${echo} \"x - SKIPPING " + it.p + " (file already exists)\"\n\nelse\n";
        if (bin) {
          s += "${echo} \"x - extracting " + it.p + " (binary)\"\n  sed 's/^X//' << 'SHAR_EOF' | uudecode -o '" + q + "' &&\n";
          s += uuEncode(bytes, it.p, it.n.mode, false).split("\n").filter((l, k, a) => k < a.length - 1).map((l) => "X" + l).join("\n") + "\nSHAR_EOF\n";
        } else {
          s += "${echo} \"x - extracting " + it.p + " (text)\"\n  sed 's/^X//' << 'SHAR_EOF' > '" + q + "' &&\n";
          const body = it.data.replace(/\n$/, "");
          if (it.data !== "") s += body.split("\n").map((l) => (/^(X|SHAR_EOF|[.~]|$)/.test(l) ? "X" + l : l)).join("\n") + "\n";
          s += "SHAR_EOF\n";
        }
        s += "  (set " + yr.slice(0, 2) + " " + yr.slice(2) + " " + t2(d.getUTCMonth() + 1) + " " + t2(d.getUTCDate()) + " " + t2(d.getUTCHours()) + " " +
          t2(d.getUTCMinutes()) + " " + t2(d.getUTCSeconds()) + " '" + q + "'\n   eval \"${shar_touch}\") && \\\n  chmod 0" + (it.n.mode & 0o777).toString(8) + " '" + q + "'\n";
        s += "if test $? -ne 0\nthen ${echo} \"restore of " + it.p + " failed\"\nfi\n  if ${md5check}\n  then (\n       ${MD5SUM} -c >/dev/null 2>&1 || ${echo} '" + it.p + "': 'MD5 check failed'\n" +
          "       ) << \\SHAR_EOF\n" + md5(bytes) + "  " + it.p + "\nSHAR_EOF\n\nelse\ntest `LC_ALL=C wc -c < '" + q + "'` -ne " + bytes.length + " && \\\n" +
          "  ${echo} \"restoration warning:  size of '" + it.p + "' is not " + bytes.length + "\"\n  fi\nfi\n";
      }
      s += "if rm -fr ${lock_dir}\nthen ${echo} \"x - removed lock directory ${lock_dir}.\"\nelse ${echo} \"x - failed to remove lock directory ${lock_dir}.\"\n     exit 1\nfi\nexit 0\n";
      if (r.opts.o) { try { fs.write(r.opts.o + ".01", s); } catch (e) { return ctx.fail(e, r.opts.o + ".01"); } }
      else ctx.out(s);
      return 0;
    },
  });
  reg("unshar", {
    pkg: "sharutils", version: "4.15.2", summary: "unpack a shell archive",
    usage: "unshar [OPTION]... [FILE]...",
    flags: {
      "-d": "unpack into directory DIR", "--directory": "unpack into directory DIR",
      "-c": "pass -c to the archive: overwrite existing files", "--overwrite": "overwrite existing files",
      "-f": "same as -c", "--force": "same as -c",
      "-e": "split input on 'exit 0' lines (accepted)", "--exit-0": "split input on 'exit 0' lines (accepted)",
    },
    description: "unshar skips any mail headers before the '#!/bin/sh' line of a shell archive and unpacks it, as 'sh FILE' would. In this sandbox it reads the archive's here-documents itself instead of running every line of the script.",
    examples: [["unshar bundle.shar", "recreate the files"], ["unshar -c bundle.shar", "overwrite files that already exist"]],
    seeAlso: ["shar"],
    fn(ctx) {
      const r = ctx.getopt({ short: "d:cfe", long: { directory: "d", overwrite: "c", force: "f", "exit-0": "e" } });
      if (r.error) return ctx.usage(r.error);
      const fs = ctx.fs;
      const files = r.rest.length ? r.rest : ["-"];
      const over = r.opts.c || r.opts.f;
      const base = r.opts.d ? fs.abs(r.opts.d) : fs.cwd;
      const P = (p) => (p[0] === "/" ? p : base + "/" + p);
      let st = 0;
      for (const f of files) {
        let text;
        if (f === "-") text = ctx.stdin;
        else {
          try { if (fs.stat(f).type === "dir") throw new FsError("EISDIR", f); text = fs.read(f); } catch (e) {
            if (!(e instanceof FsError)) throw e;
            ctx.err("fs error " + ({ ENOENT: 2, EACCES: 13, EISDIR: 21, ENOTDIR: 20 }[e.code] || 5) + " (" + e.message + ") stat-ing " + f + "\n");
            return 66;
          }
        }
        const start = text.search(/^#!\s*\/bin\/sh/m);
        if (start < 0) { ctx.err("unshar: Found no shell commands in " + (f === "-" ? "standard input" : f) + "\n"); continue; }
        // unshar names each archive; on a pipe its buffered line comes out after the script's own output
        const label = f === "-" ? "" : f + ":\n";
        if (ctx.tty) ctx.out(label);
        const L = text.slice(start).split("\n");
        const lockM = /^lock_dir=(\S+)/m.exec(text);
        if (lockM) ctx.out("x - created lock directory " + lockM[1] + ".\n");
        for (let i = 0; i < L.length; i++) {
          let m;
          if ((m = /^\s*mkdir '(.*)'$/.exec(L[i])) && /test ! -d/.test(L[i - 1] || "")) {
            const name = m[1].replace(/'\\''/g, "'");
            try { fs.mkdir(P(name)); ctx.out("x - created directory " + name + ".\n"); } catch (e) { if (!(e instanceof FsError)) throw e; }
            continue;
          }
          if ((m = /^\s*sed 's\/\^X\/\/' << 'SHAR_EOF' (\| uudecode -o|>) '(.*)' &&$/.exec(L[i]))) {
            const name = m[2].replace(/'\\''/g, "'");
            const bin = m[1] !== ">";
            const body = [];
            i++;
            while (i < L.length && L[i] !== "SHAR_EOF") { body.push(L[i].replace(/^X/, "")); i++; }
            let mode = null, stamp = null;
            for (let k = i; k < Math.min(L.length, i + 6); k++) {
              const cm = /chmod 0?([0-7]+) '/.exec(L[k]); if (cm) mode = parseInt(cm[1], 8);
              const tm = /\(set (\d\d) (\d\d) (\d\d) (\d\d) (\d\d) (\d\d) (\d\d) /.exec(L[k]); if (tm) stamp = Date.UTC(+(tm[1] + tm[2]), +tm[3] - 1, +tm[4], +tm[5], +tm[6], +tm[7]);
            }
            if (!over && fs.exists(P(name))) { ctx.out("x - SKIPPING " + name + " (file already exists)\n"); continue; }
            ctx.out("x - extracting " + name + " (" + (bin ? "binary" : "text") + ")\n");
            let data = body.length ? body.join("\n") + "\n" : "";
            if (bin) { const d = uuDecode(data); data = d.error ? "" : storeBytes(d.data); }
            try {
              fs.write(P(name), data);
              if (mode != null) fs.chmod(P(name), mode);
              if (stamp != null) fs.utimes(P(name), stamp, stamp);
            } catch (e) { if (!(e instanceof FsError)) throw e; ctx.out("restore of " + name + " failed\n"); st = 1; }
          }
        }
        if (lockM) ctx.out("x - removed lock directory " + lockM[1] + ".\n");
        if (!ctx.tty) ctx.out(label);
      }
      return st;
    },
  });

  /* ---------------------------------------------------------------- */
  /* Typesetting: groff/nroff/troff, enscript, Ghostscript, gv          */
  /* ---------------------------------------------------------------- */
  // characters PostScript / PDF standard fonts can show (latin1 + a few)
  const PS_MAP = { "\u2022": "\xb7", "\u2014": "--", "\u2013": "-", "\u2018": "`", "\u2019": "'", "\u201c": "\"", "\u201d": "\"", "\u2212": "-", "\u00a0": " " };
  const toLatin1 = (s) => String(s).replace(/[^\x00-\xff]/g, (c) => PS_MAP[c] || "?");
  const psStr = (s) => "(" + toLatin1(s).replace(/[\\()]/g, "\\$&").replace(/[\x80-\xff]/g, (c) => "\\" + c.charCodeAt(0).toString(8)) + ")";
  // pages: array of arrays of { text, x?, font? } or strings. opts: { creator, title, fonts, landscape, size, lead }
  function psDocument(pages, opts) {
    opts = opts || {};
    const size = opts.size || 10, lead = opts.lead || 12;
    const font = opts.font || "Times-Roman";
    const W = 612, H = 792;
    let s = "%!PS-Adobe-3.0\n";
    if (opts.bbox) s += "%%BoundingBox: " + opts.bbox + "\n";
    if (opts.title) s += "%%Title: " + opts.title + "\n";
    s += "%%Creator: " + opts.creator + "\n%%CreationDate: " + cTime(opts.now) + "\n" +
      "%%DocumentNeededResources: font " + font + "\n%%Pages: " + pages.length + "\n%%PageOrder: Ascend\n" +
      "%%DocumentMedia: " + (opts.media || "Default") + " " + W + " " + H + " 0 () ()\n%%Orientation: " + (opts.landscape ? "Landscape" : "Portrait") + "\n%%EndComments\n" +
      "%%BeginProlog\n/s { show } bind def\n/m { moveto } bind def\n/F { findfont exch scalefont setfont } bind def\n%%EndProlog\n" +
      "%%BeginSetup\n%%IncludeResource: font " + font + "\n%%EndSetup\n";
    pages.forEach((lines, k) => {
      s += "%%Page: " + (k + 1) + " " + (k + 1) + "\n%%BeginPageSetup\nsave\n" + (opts.landscape ? "90 rotate 0 -612 translate\n" : "") + "%%EndPageSetup\n";
      s += size + " /" + font + " F\n";
      const top = (opts.landscape ? W : H) - (opts.top || 72);
      lines.forEach((ln, i) => {
        const t = typeof ln === "string" ? ln : ln.text;
        if (t.replace(/\s+$/, "") === "") return;
        const lead0 = t.match(/^ */)[0].length;
        const x = (opts.left || 72) + (ln.x != null ? ln.x : lead0 * size * 0.5);
        s += x.toFixed(0) + " " + (top - i * lead).toFixed(0) + " m " + psStr(t.trim()) + " s\n";
      });
      s += "restore\nshowpage\n";
    });
    return s + "%%Trailer\n%%EOF\n";
  }
  // a real, minimal PDF 1.4 with one Type1 font; pages: arrays of strings
  function pdfDocument(pages, opts) {
    opts = opts || {};
    const font = opts.font || "Times-Roman", size = opts.size || 10, lead = opts.lead || 12;
    const objs = [];
    const add = (body) => { objs.push(body); return objs.length; };
    const catalog = add(null), pagesId = add(null), fontId = add("<< /Type /Font /Subtype /Type1 /BaseFont /" + font + " /Encoding /WinAnsiEncoding >>");
    const kids = [];
    for (const lines of pages) {
      let c = "BT\n/F1 " + size + " Tf\n" + lead + " TL\n";
      lines.forEach((ln, i) => {
        const t = typeof ln === "string" ? ln : ln.text;
        if (!t.trim()) return;
        const x = 72 + t.match(/^ */)[0].length * size * 0.5;
        c += "1 0 0 1 " + x.toFixed(0) + " " + (720 - i * lead) + " Tm " + psStr(t.trim()) + " Tj\n";
      });
      c += "ET\n";
      const cid = add("<< /Length " + c.length + " >>\nstream\n" + c + "endstream");
      kids.push(add("<< /Type /Page /Parent " + pagesId + " 0 R /MediaBox [0 0 612 792] /Contents " + cid + " 0 R /Resources << /Font << /F1 " + fontId + " 0 R >> >> >>"));
    }
    objs[catalog - 1] = "<< /Type /Catalog /Pages " + pagesId + " 0 R >>";
    objs[pagesId - 1] = "<< /Type /Pages /Kids [" + kids.map((k) => k + " 0 R").join(" ") + "] /Count " + kids.length + " >>";
    const info = add("<< /Producer (" + (opts.producer || "GNU groff version 1.24.1") + ") /CreationDate (D:" + new Date(opts.now || G.NOW).toISOString().replace(/[-:T]/g, "").slice(0, 14) + "Z) " + (opts.title ? "/Title " + psStr(opts.title) + " " : "") + ">>");
    let out = "%PDF-1.4\n%\xe2\xe3\xcf\xd3\n";
    const offs = [];
    objs.forEach((b, k) => { offs.push(out.length); out += (k + 1) + " 0 obj\n" + b + "\nendobj\n"; });
    const xref = out.length;
    out += "xref\n0 " + (objs.length + 1) + "\n0000000000 65535 f \n" + offs.map((o) => pad(o, 10, "0") + " 00000 n \n").join("");
    out += "trailer\n<< /Size " + (objs.length + 1) + " /Root " + catalog + " 0 R /Info " + info + " 0 R >>\nstartxref\n" + xref + "\n%%EOF\n";
    return out;
  }
  // text out of our PostScript or PDF: [[lines per page]]
  function psText(data) {
    const pages = [];
    let cur = null;
    const strRe = /\(((?:\\.|[^\\)])*)\)\s*(?:s|show|Tj|TJ)\b/g;
    const unesc = (x) => x.replace(/\\([0-7]{1,3}|.)/g, (m0, e) => (/^[0-7]/.test(e) ? String.fromCharCode(parseInt(e, 8)) : e === "n" ? "\n" : e));
    const isPdf = /^%PDF/.test(data);
    const parts = isPdf ? data.split(/\/Type \/Page\b(?!s)/).slice(1) : data.split(/%%Page:/).slice(1);
    if (isPdf) {
      // contents are separate objects: walk streams in order
      const streams = data.match(/stream\n[\s\S]*?endstream/g) || [];
      for (const st of streams) { const L = []; let m; strRe.lastIndex = 0; while ((m = strRe.exec(st))) L.push(unesc(m[1])); pages.push(L); }
      return pages;
    }
    for (const p of parts) { cur = []; let m; strRe.lastIndex = 0; while ((m = strRe.exec(p))) cur.push(unesc(m[1])); pages.push(cur); }
    return pages;
  }

  /* ---- a small troff: man, ms and plain requests -> text lines ---- */
  const TROFF_GLYPHS = { em: "\u2014", en: "\u2013", bu: "\u2022", co: "\u00a9", rg: "\u00ae", tm: "\u2122", lq: "\u201c", rq: "\u201d", oq: "\u2018", cq: "\u2019",
    aq: "'", dq: "\"", hy: "-", mi: "\u2212", "->": "\u2192", "<-": "\u2190", de: "\u00b0", "+-": "\u00b1", mu: "\u00d7", di: "\u00f7", ga: "`", ha: "^", ti: "~", sl: "/", rs: "\\", ba: "|", br: "\u2502", ul: "_", ru: "_", "<=": "\u2264", ">=": "\u2265", "!=": "\u2260", ss: "\u00df", Fo: "\u00ab", Fc: "\u00bb", "12": "\u00bd", "14": "\u00bc", "34": "\u00be", sc: "\u00a7", ps: "\u00b6", ct: "\u00a2", Po: "\u00a3", Eu: "\u20ac", eu: "\u20ac" };
  const TROFF_STRINGS = { R: "\u00ae", Tm: "\u2122", lq: "\u201c", rq: "\u201d" };
  // per-document state: strings (.ds) and number registers (.nr); reset by troffFormat
  let troffStr = Object.assign({}, TROFF_STRINGS), troffRegs = {}, troffMinus = "-";
  function troffInline(s, ascii) {
    // returns plain text; \x01 marks an unbreakable space
    let out = "";
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (c !== "\\") { out += c; continue; }
      const n = s[++i];
      if (n === undefined) break;
      if (n === "f") { if (s[i + 1] === "(") i += 3; else if (s[i + 1] === "[") { i = s.indexOf("]", i); } else i += 1; continue; }
      if (n === "(") { const g = s.substr(i + 1, 2); i += 2; out += TROFF_GLYPHS[g] != null ? TROFF_GLYPHS[g] : ""; continue; }
      if (n === "[") { const j = s.indexOf("]", i); const g = s.slice(i + 1, j); i = j; out += TROFF_GLYPHS[g] != null ? TROFF_GLYPHS[g] : ""; continue; }
      if (n === "*") { let g; if (s[i + 1] === "(") { g = s.substr(i + 2, 2); i += 3; } else if (s[i + 1] === "[") { const j = s.indexOf("]", i); g = s.slice(i + 2, j); i = j; } else { g = s[i + 1]; i += 1; } out += troffStr[g] || ""; continue; }
      if (n === "n") {
        let g;
        if (s[i + 1] === "+" || s[i + 1] === "-") i++;
        if (s[i + 1] === "(") { g = s.substr(i + 2, 2); i += 3; } else if (s[i + 1] === "[") { const j = s.indexOf("]", i); g = s.slice(i + 2, j < 0 ? s.length : j); i = j < 0 ? s.length : j; } else { g = s[i + 1] || ""; i += 1; }
        out += String(troffRegs[g] != null ? troffRegs[g] : 0);
        continue;
      }
      if (n === "s") { i++; if (s[i] === "+" || s[i] === "-") i++; if (/\d/.test(s[i])) { if (/\d/.test(s[i + 1])) i++; } else i--; continue; }
      if (n === "-") { out += troffMinus; continue; }
      if (n === "e" || n === "\\") { out += "\\"; continue; }
      if (n === "&" || n === "c" || n === "%" || n === "/" || n === ",") continue;
      if (n === " " || n === "~" || n === "0") { out += "\x01"; continue; }
      if (n === "|" || n === "^") continue;
      if (n === "\"") break;
      if (n === "'") { out += "\u00b4"; continue; }
      if (n === "`") { out += "`"; continue; }
      if (n === ".") { out += "."; continue; }
      if (n === "t") { out += "\t"; continue; }
      out += n;
    }
    if (ascii) {
      out = out.replace(/[\u2014]/g, "--").replace(/[\u2013\u2212]/g, "-").replace(/[\u201c\u201d]/g, "\"").replace(/[\u2018\u2019\u00b4]/g, "'").replace(/\u2022/g, "*")
        .replace(/\u00a9/g, "(C)").replace(/\u00ae/g, "(R)").replace(/\u00d7/g, "x").replace(/\u00b1/g, "+-").replace(/\u2192/g, "->").replace(/\u2190/g, "<-")
        .replace(/[\u2264]/g, "<=").replace(/[\u2265]/g, ">=").replace(/[\u2260]/g, "!=").replace(/[\u2122\u00b0]/g, "") // no ASCII form: groff warns and drops them
        .replace(/[^\x00-\x7f\x01]/g, "?");
    } else out = out.replace(/\u2014/g, "\u2014\u2014"); // a tty em dash is two cells wide in groff 1.24
    return out;
  }
  function troffArgs(s) {
    const a = [];
    let i = 0;
    while (i < s.length) {
      while (s[i] === " " || s[i] === "\t") i++;
      if (i >= s.length) break;
      if (s[i] === '"') {
        let j = i + 1, t = "";
        while (j < s.length && !(s[j] === '"' && s[j + 1] !== '"')) { if (s[j] === '"') j++; t += s[j++]; }
        a.push(t); i = j + 1;
      } else {
        let t = "";
        while (i < s.length && s[i] !== " " && s[i] !== "\t") { if (s[i] === "\\" && s[i + 1] === " ") { t += "\\ "; i += 2; continue; } t += s[i++]; }
        a.push(t);
      }
    }
    return a;
  }
  function troffFormat(src, o) {
    // o: { macros: "man"|"ms"|null, ascii, width }
    const sp = (n) => " ".repeat(Math.max(0, Math.min(10000, n | 0))); // never a negative or huge run of spaces
    const macros = o.macros;
    let LL = o.width || (macros === "man" ? 80 : 65);
    const LL0 = LL;
    troffStr = Object.assign({}, TROFF_STRINGS); troffRegs = {};
    troffMinus = o.ascii || macros === "man" ? "-" : "\u2212"; // an.tmac keeps \- a plain hyphen-minus
    const userMacros = Object.create(null);
    let expansions = 0;
    // nroff units -> character cells (1i = 10 cells, 1c = 240/2.54/24, 1p = 10/72, 1u = 1/24; default m/n = 1)
    const cells = (v, dflt) => {
      const mm = /^([+-]?)(\d*\.?\d+)([icpPmnvu]?)$/.exec(String(v || "").trim());
      if (!mm) return null;
      const k = { i: 10, c: 240 / 2.54 / 24, p: 10 / 72, P: 10 / 6, m: 1, n: 1, v: 1, u: 1 / 24, "": 1 }[mm[3]];
      const n = Math.round(parseFloat(mm[2]) * k);
      return mm[1] === "+" ? dflt + n : mm[1] === "-" ? dflt - n : n;
    };
    let carryLL = null;
    const gapOf = (w) => (w.sp != null ? w.sp : w.eos ? 2 : 1);
    const out = [];
    let words = [], fill = true, adjust = true, indent = macros === "man" ? 5 : 0, baseIndent = indent, tmpIndent = null, center = 0, pending = null;
    let afterHeading = false, dir = 0, rsStack = [], th = null, tag = null, firstAU = true, afterAuthor = false, ipWidth = 7, inTitle = null, rightIndent = 0;
    const sectionNums = [0, 0, 0, 0, 0];
    const blank = () => { if (out.length && out[out.length - 1] !== "") out.push(""); else if (!out.length && macros !== "man") out.push(""); };
    const emit = (line) => (afterHeading = afterHeading && line === "", out.push(line.replace(/\x01/g, " ").replace(/\s+$/, "")));
    // indents are kept between 0 and the line length minus one cell
    const lineStart = () => Math.max(0, Math.min(LL - 1, tmpIndent != null ? tmpIndent : indent));
    // keepLast: output only the lines that are full and keep the rest for later (.ll does not break)
    const flush = (last, keepLast) => {
      if (keepLast && (!fill || center > 0 || pending != null || !words.length)) return;
      if (!words.length) { if (pending != null) { emit(sp(pending.at) + pending.text); pending = null; } return; }
      let ind = lineStart();
      let prefix = sp(ind);
      if (pending != null) {
        const ptxt = sp(pending.at) + pending.text;
        if (ptxt.length < ind) prefix = ptxt + sp(ind - ptxt.length);
        else { emit(ptxt); }
        pending = null;
      }
      // a line begun before a .ll change keeps the old length (carryLL)
      let width = Math.max(1, (carryLL != null ? carryLL : LL) - ind - rightIndent);
      carryLL = null;
      let line = [];
      let len = 0;
      const put = (ws, isLast) => {
        let text;
        if (center > 0) { const t = ws.map((w) => w.t + (w.eos ? " " : "")).join(" ").trim(); text = sp(Math.max(0, Math.floor((LL - t.length) / 2))) + t; emit(text); center--; return; }
        const gaps = ws.map((w, k) => (k < ws.length - 1 ? gapOf(w) : 0));
        const natural = ws.reduce((n, w) => n + w.t.length, 0) + gaps.reduce((a, b) => a + b, 0);
        if (adjust && !isLast && ws.length > 1 && natural < width) {
          let extra = width - natural;
          const n = ws.length - 1;
          let k = dir ? n - 1 : 0;
          while (extra > 0) { gaps[k]++; extra--; k = dir ? (k - 1 + n) % n : (k + 1) % n; }
          dir = 1 - dir;
        }
        emit(prefix + ws.map((w, k) => w.t + sp(gaps[k])).join(""));
        prefix = sp(Math.min(indent, LL - 1));
        tmpIndent = null;
        width = Math.max(1, LL - indent - rightIndent);
      };
      for (const w of words) {
        const add = (line.length ? gapOf(line[line.length - 1]) : 0) + w.t.length;
        if (line.length && len + add > width) { put(line, false); line = []; len = 0; }
        len += (line.length ? gapOf(line[line.length - 1]) : 0) + w.t.length;
        line.push(w);
      }
      if (keepLast) { words = line; carryLL = LL; return; }
      if (line.length) put(line, true);
      words = [];
      tmpIndent = null;
      void last;
    };
    const text = (t) => {
      if (!fill || center > 0 && !fill) { flush(); emit(sp(lineStart()) + troffInline(t, o.ascii)); tmpIndent = null; return; }
      if (center > 0) { flush(); const s = troffInline(t, o.ascii).trim(); emit(sp(Math.max(0, Math.floor((LL - s.length) / 2))) + s); center--; return; }
      const plain = troffInline(t, o.ascii);
      // a line that starts with spaces breaks the line and keeps those spaces; spaces inside a line are kept too
      if (/^[ \t]/.test(t)) flush();
      const lead = /^[ \t]*/.exec(plain)[0].length;
      const parts = plain.slice(lead).split(/([ \t]+)/);
      const ws = [];
      for (let k = 0; k < parts.length; k += 2) if (parts[k]) ws.push({ t: parts[k], sp: parts[k + 1] != null && parts[k + 2] ? parts[k + 1].length : undefined });
      if (ws.length && lead) ws[0].t = "\x01".repeat(lead) + ws[0].t;
      ws.forEach((w, k) => words.push({ t: w.t, sp: w.sp, eos: k === ws.length - 1 && /[.?!]["')\]*]*$/.test(w.t) }));
      if (inTitle) inTitle.push(plain.trim());
    };
    const para = (ind) => { flush(); if (afterAuthor) { out.push("", ""); afterAuthor = false; } if (!afterHeading) blank(); afterHeading = false; indent = baseIndent + (ind || 0); tmpIndent = null; };
    const lines = src.split("\n");
    for (let li = 0; li < lines.length; li++) {
      let L = lines[li];
      while (/\\$/.test(L) && !/\\\\$/.test(L) && li + 1 < lines.length) L = L.slice(0, -1) + lines[++li];
      if (/^[.']\s*\\"/.test(L) || /^\.\s*$/.test(L)) continue;
      const m = /^[.']\s*([A-Za-z0-9_]{1,3}|[A-Za-z0-9_]+)\s*(.*)$/.exec(L);
      if (!m) {
        if (L.trim() === "" ) { if (fill) { flush(); blank(); } else emit(""); continue; }
        if (tag != null && tag.waiting) { tag.text = troffInline(L, o.ascii); tag.waiting = false; pending = { at: tag.at, text: tag.text }; continue; }
        text(L);
        continue;
      }
      const req = m[1], args = troffArgs(m[2]);
      const argText = (k) => (args.slice(k || 0).join(" "));
      if (req === "de" || req === "am") {
        // .de NAME ... ..: copy mode turns \\ into \ and reads \$N (no arguments yet) as nothing
        const body = [];
        while (li + 1 < lines.length && !/^[.']\.\s*$/.test(lines[li + 1])) body.push(lines[++li]);
        li++;
        const copy = body.map((b) => b.replace(/\\(\\|\$\d)?/g, (x, e) => (e === "\\" ? "\\" : e ? "" : x)));
        userMacros[args[0]] = (req === "am" && userMacros[args[0]] ? userMacros[args[0]] : []).concat(copy);
        continue;
      }
      if (userMacros[req]) {
        if (++expansions > 2000) { flush(); out.push("[troff: macro '" + req + "' expanded too many times; stopped]"); break; }
        const body = userMacros[req].map((b) => b.replace(/\\\$(\d)/g, (x, d) => args[+d - 1] || "").replace(/\\\$\*/g, args.join(" ")));
        lines.splice(li + 1, 0, ...body);
        continue;
      }
      if (req === "nr") {
        const cur = troffRegs[args[0]] || 0;
        const v = String(args[1] || "0");
        const n = parseInt(v.replace(/^[+-]/, ""), 10) || 0;
        troffRegs[args[0]] = /^\+/.test(v) ? cur + n : /^-/.test(v) ? cur - n : n; // +N and -N change the value
        continue;
      }
      if (req === "TS") {
        // a small tbl: options line ending in ';', format line(s) ending in '.', rows split on TAB or tab(X)
        flush();
        let tabc = "\t", k = li + 1;
        const fmt = [];
        if (lines[k] != null && /;\s*$/.test(lines[k])) { const tm = /tab\s*\((.)\)/.exec(lines[k]); if (tm) tabc = tm[1]; k++; }
        while (k < lines.length && !/^\.TE/.test(lines[k])) { fmt.push(lines[k]); k++; if (/\.\s*$/.test(fmt[fmt.length - 1])) break; }
        const spec = fmt.map((f) => f.replace(/\.\s*$/, "").trim().split(/[\s,]+/).map((c) => (c[0] || "l").toLowerCase()));
        const rows = [];
        while (k < lines.length && !/^\.TE/.test(lines[k])) { if (!/^[.']/.test(lines[k])) rows.push(lines[k].split(tabc).map((c) => troffInline(c.trim(), o.ascii))); k++; }
        li = k;
        const ncol = Math.max(0, ...rows.map((r) => r.length));
        const wid = Array.from({ length: ncol }, (x, c) => Math.max(0, ...rows.map((r) => (r[c] || "").length)));
        rows.forEach((r, ri) => {
          const rowSpec = spec[Math.min(ri, spec.length - 1)] || [];
          emit(sp(indent) + wid.map((w, c) => {
            const v = r[c] || "", a = rowSpec[Math.min(c, rowSpec.length - 1)] || "l";
            return a === "r" || a === "n" ? sp(w - v.length) + v : a === "c" ? rpad(sp(Math.floor((w - v.length) / 2)) + v, w) : rpad(v, w);
          }).join("   "));
        });
        continue;
      }
      if (tag != null && tag.waiting && ["B", "I", "BR", "BI", "IR", "RB", "RI", "IB", "SM", "SB"].indexOf(req) >= 0) {
        tag.text = troffInline(req.length === 2 ? args.join("") : args.join(" "), o.ascii);
        tag.waiting = false;
        pending = { at: tag.at, text: tag.text };
        continue;
      }
      switch (req) {
        // ---- man ----
        case "TH": th = args; break;
        case "SH": case "SS":
          if (macros === "ms" && req === "SH") { para(); afterAuthor = false; let h = argText(); if (!h && lines[li + 1] != null && !/^\./.test(lines[li + 1])) h = troffInline(lines[++li], o.ascii); emit(h); break; }
          flush();
          if (out.length && !(req === "SS" && afterHeading)) blank();
          indent = baseIndent = macros === "man" ? 5 : 0; rsStack = [];
          {
            let h = troffInline(argText(), o.ascii);
            if (!h && lines[li + 1] != null && !/^\./.test(lines[li + 1])) h = troffInline(lines[++li], o.ascii);
            emit((req === "SS" ? "   " : "") + h);
            afterHeading = true;
          }
          break;
        case "PP": case "LP": case "P":
          if (macros === "ms") { para(); if (req === "PP") tmpIndent = indent + 5; afterAuthor = false; }
          else { para(); }
          break;
        case "TP": para(); tag = { waiting: true, at: indent }; indent = baseIndent + (parseInt(args[0], 10) || 7); break;
        case "IP": {
          para();
          const w = args[1] != null ? parseInt(args[1], 10) : (macros === "ms" ? 5 : 7);
          ipWidth = isNaN(w) ? ipWidth : w;
          indent = baseIndent + ipWidth;
          if (args[0]) pending = { at: baseIndent, text: troffInline(args[0], o.ascii) };
          break;
        }
        case "HP": para(); tmpIndent = indent; indent = baseIndent + 7; break;
        case "RS": flush(); rsStack.push(baseIndent); baseIndent = baseIndent + (parseInt(args[0], 10) || 7); indent = baseIndent; break;
        case "RE": flush(); baseIndent = rsStack.length ? rsStack.pop() : baseIndent; indent = baseIndent; break;
        case "B": case "I": case "SM": case "SB": if (args.length) text(argText()); else if (lines[li + 1] != null) text(lines[++li]); break;
        case "BR": case "BI": case "IR": case "RB": case "RI": case "IB": text(args.join("")); break;
        case "EX": case "nf": flush(); fill = false; break;
        case "EE": case "fi": flush(); fill = true; break;
        case "br": flush(); break;
        case "sp": { flush(); const n = Math.min(10000, args[0] != null ? parseInt(args[0], 10) || 0 : 1); for (let k = 0; k < n; k++) out.push(""); break; }
        case "bp": flush(); out.push("\f"); break;
        case "ce": flush(); center = args[0] != null ? parseInt(args[0], 10) || 0 : 1; break;
        case "ad": adjust = args[0] !== "l"; break;
        case "na": adjust = false; break;
        case "in": { flush(); const v = args[0] || ""; const n = parseInt(v.replace(/[^\d-]/g, ""), 10) || 0; indent = /^\+/.test(v) ? indent + n : /^-/.test(v) ? indent + n : v === "" ? baseIndent : n; break; }
        case "ti": { flush(); const v = args[0] || "0"; const n = parseInt(v.replace(/[^\d-]/g, ""), 10) || 0; tmpIndent = /^[+-]/.test(v) ? indent + n : n; break; }
        case "ll": { flush(false, true); const n = args[0] == null ? LL0 : cells(args[0], LL); if (n != null && n > 0) LL = Math.min(n, 1000); break; } // .ll does not break the line
        case "UR": case "UE": case "MT": case "ME": if (args[0] && (req === "UR" || req === "MT")) text("<" + args[0] + ">"); break;
        case "SY": para(); text(argText()); break;
        case "YS": flush(); break;
        case "OP": text("[" + args.join(" ") + "]"); break;
        // ---- ms ----
        case "TL": flush(); out.push("", "", ""); center = 1000; inTitle = []; break;
        case "AU": flush(); center = 0; inTitle = null; if (firstAU) { out.push("", ""); firstAU = false; } center = 1000; afterAuthor = true; break;
        case "AI": flush(); center = 1000; break;
        case "AB": flush(); center = 0; out.push(""); emit(sp(Math.floor((LL - 8) / 2)) + "ABSTRACT"); out.push(""); break;
        case "AE": flush(); break;
        case "NH": {
          center = 0; inTitle = null;
          para();
          const lvl = Math.max(1, parseInt(args[0], 10) || 1);
          sectionNums[lvl - 1]++;
          for (let k = lvl; k < sectionNums.length; k++) sectionNums[k] = 0;
          const num = sectionNums.slice(0, lvl).join(".") + ".";
          let h = "";
          while (lines[li + 1] != null && !/^[.']/.test(lines[li + 1])) h += (h ? " " : "") + troffInline(lines[++li], o.ascii);
          emit(num + "  " + h);
          break;
        }
        case "QP": para(); indent = baseIndent + 5; rightIndent = 5; break;
        case "DS": flush(); blank(); fill = false; indent = baseIndent + (args[0] === "I" ? 5 : 0); break;
        case "DE": flush(); fill = true; indent = baseIndent; break;
        case "R": if (args.length) text(argText()); break;
        case "UL": text(argText()); break;
        case "TE": break;
        case "ds": troffStr[args[0]] = m[2].replace(/^\S+\s*/, "").replace(/^"/, ""); break;
        case "so": text("[.so " + argText() + ": included files are not supported in this sandbox]"); break;
        default: break; // unknown requests are ignored, as troff does
      }
      if (req !== "QP" && ["PP", "LP", "P", "IP", "SH", "NH"].indexOf(req) >= 0 && req !== "QP") rightIndent = req === "QP" ? 5 : 0;
      if (req !== "TL" && req !== "AU" && req !== "AI" && macros === "ms" && center >= 1000 && ["PP", "LP", "NH", "SH", "IP", "QP"].indexOf(req) >= 0) center = 0;
    }
    flush();
    if (macros === "man") {
      while (out.length && out[0] === "") out.shift();
      while (out.length && out[out.length - 1] === "") out.pop();
      if (!th) return [""].concat(out, ["", ""]); // no .TH: no page header or footer
      const t = th || [];
      const title = (t[0] || "") + "(" + (t[1] || "") + ")";
      const SECT = { 1: "General Commands Manual", 2: "System Calls Manual", 3: "Library Functions Manual", 4: "Kernel Interfaces Manual", 5: "File Formats Manual", 6: "Games Manual", 7: "Miscellaneous Information Manual", 8: "System Manager's Manual" };
      const mid = t[4] || SECT[(t[1] || "")[0]] || "";
      const three = (l, c, r) => { const start = Math.ceil((LL - c.length) / 2); let s = l; s = rpad(s, Math.max(start, s.length + 1)) + c; s = rpad(s, Math.max(LL - r.length, s.length + 1)) + r; return s; };
      return [three(title, mid, title), ""].concat(out, ["", three(t[3] || "", t[2] || "", title)]);
    }
    // paginate to 66-line pages (ms keeps 1-inch margins)
    const pages = [];
    if (macros === "ms") {
      const body = out.slice();
      while (body.length && body[0] === "") body.shift();
      let k = 0, p = 1;
      const startPad = out.length && out[0] === "" ? out.findIndex((x) => x !== "") : 0;
      while (k < body.length || p === 1) {
        const page = [];
        const top = p === 1 ? 6 + Math.max(0, startPad) : 6;
        for (let i = 0; i < top; i++) page.push(p > 1 && i === 3 ? sp(Math.floor((LL - 5) / 2)) + "- " + p + " -" : "");
        while (page.length < 60 && k < body.length) page.push(body[k++]);
        while (page.length < 66) page.push("");
        pages.push(page);
        p++;
        if (k >= body.length) break;
      }
    } else {
      let page = [];
      for (const l of out) {
        if (l === "\f") { while (page.length < 66) page.push(""); pages.push(page); page = []; continue; }
        page.push(l);
        if (page.length === 66) { pages.push(page); page = []; }
      }
      if (page.length || !pages.length) { while (page.length < 66) page.push(""); pages.push(page); }
    }
    const all = [];
    for (const pg of pages) for (const l of pg) all.push(l); // (a spread of thousands of pages overflows the stack)
    return all;
  }
  function groffRun(ctx, prog) {
    // options: -m NAME / -mNAME, -T DEV, -P ARG, -c -k -t -e -p -s -R -g -G -j -a -Z -z -i -E -C -b -l -U -S
    let macros = null, dev = prog === "nroff" ? "utf8" : prog === "troff" ? "ps-intermediate" : "ps", files = [];
    const a = ctx.args.slice();
    for (let i = 0; i < a.length; i++) {
      const x = a[i];
      let m;
      if (x === "-h" || x === "--help") {
        ctx.out("usage: " + prog + " [-abcCeEgGijklNpRsStUVXzZ] [-d ctext] [-d string=text] [-f font-family] [-m macro-package] [-P postprocessor-argument] [-r register=numeric-expression] [-T output-device] [-w warning-category] [file ...]\n" +
          "usage: " + prog + " {-v | --version}\nusage: " + prog + " {-h | --help}\n\n" + prog + " (GNU roff) is a typesetting system that reads plain text input files that\ninclude formatting commands to produce output in PostScript, PDF, HTML, or\nDVI formats or for display to a terminal.\n");
        return 0;
      }
      if (x === "-v" || x === "--version") {
        ctx.out("GNU " + (prog === "groff" ? "groff" : prog) + " version 1.24.1\nCopyright 1989-2026 Free Software Foundation, Inc. and others\n\nThis is free software, distributed under the terms of the GNU General Public\nLicense, version 3, or any later version, at your option.  There is NO warranty;\nnot even for MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.\n");
        return 0;
      }
      if ((m = /^-m(.*)$/.exec(x))) { macros = m[1] || a[++i]; continue; }
      if ((m = /^-T(.*)$/.exec(x))) { dev = m[1] || a[++i]; continue; }
      if (/^-[PdrnowWfFMIDKL]$/.test(x)) { i++; continue; }
      if (/^-[PdrnowWfFMIDKL]./.test(x)) continue;
      if (/^-[abcCeEgGijklNpRsStUVXzZ]+$/.test(x)) continue;
      if (x === "-") { files.push("-"); continue; }
      if (/^-/.test(x)) { ctx.err(prog + ": error: invalid option -- '" + x.slice(1, 2) + "'\nusage: " + prog + " [-abcCeEgGijklNpRsStUVXzZ] ... [file ...]\n"); return 2; }
      files.push(x);
    }
    if (macros === "an" || macros === "andoc" || macros === "doc") macros = "man";
    if (macros === "s" || macros === "gs") macros = "ms";
    if (macros && macros !== "man" && macros !== "ms") ctx.err(prog + ": warning: macro package '" + macros + "' is not available in this sandbox; formatting without it\n");
    let src = "";
    for (const f of files.length ? files : ["-"]) {
      let t;
      if (f === "-") t = ctx.stdin;
      else {
        try { if (ctx.fs.stat(f).type === "dir") throw new FsError("EISDIR", f); t = ctx.fs.read(f); } catch (e) {
          if (!(e instanceof FsError)) throw e;
          ctx.err("troff: fatal error: cannot open '" + f + "': " + e.message + "\n"); // troff stops at the first missing file
          return 4;
        }
      }
      src += t;
    }
    if (!macros && /^\.TH\s/m.test(src)) macros = null; // groff needs -man, like the real one
    const text = ["utf8", "ascii", "latin1", "ps-intermediate", "html", "xhtml"].indexOf(dev) >= 0 || /^(utf8|ascii|latin1|cp1047)$/.test(dev);
    if (!text && ["ps", "pdf", "dvi"].indexOf(dev) < 0) { ctx.err(prog + ": fatal error: cannot load 'DESC' description file for device '" + dev + "'\n"); return 3; }
    const ascii = dev === "ascii";
    const lines = troffFormat(src, { macros: macros === "man" || macros === "ms" ? macros : null, ascii });
    if (dev === "ps") {
      const pages = [];
      for (let k = 0; k < lines.length; k += 66) pages.push(lines.slice(k, k + 66));
      ctx.out(psDocument(macros === "man" ? [lines] : pages, { creator: "groff version 1.24.1", now: ctx.now(), font: "Times-Roman" }));
      return 0;
    }
    if (dev === "pdf") {
      const pages = [];
      const per = 60;
      for (let k = 0; k < lines.length; k += per) pages.push(lines.slice(k, k + per));
      ctx.out(pdfDocument(pages.length ? pages : [[]], { now: ctx.now(), font: "Times-Roman" }));
      return 0;
    }
    if (dev === "dvi") { ctx.err(prog + ": error: the dvi device is not available in this sandbox\n"); return 1; }
    if (dev === "html" || dev === "xhtml") {
      const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      ctx.out("<!DOCTYPE html>\n<html>\n<head>\n<meta name=\"generator\" content=\"groff -Thtml, see www.gnu.org\">\n<title></title>\n</head>\n<body>\n<pre>\n" + lines.map(esc).join("\n").replace(/\n+$/, "") + "\n</pre>\n</body>\n</html>\n");
      return 0;
    }
    if (dev === "ps-intermediate") {
      let s = "x T ps\nx res 72000 1 1\nx init\np1\n";
      lines.forEach((l, k) => { if (l.trim()) s += "V" + (12000 * (k + 1)) + "\nH72000\nt" + l.trim().replace(/ +/g, "\nwh2500\nt") + "\nn12000 0\n"; });
      ctx.out(s + "x trailer\nV792000\nx stop\n");
      return 0;
    }
    ctx.out(lines.join("\n") + "\n");
    return 0;
  }
  const GROFF_FLAGS = {
    "-m": "read the macro package NAME (-man for manual pages, -ms for documents)",
    "-T": "output device: utf8, ascii, latin1 (terminal text), ps (PostScript), pdf, html",
    "-P": "pass an option to the postprocessor (accepted)", "-t": "preprocess with tbl (accepted)", "-e": "preprocess with eqn (accepted)",
    "-p": "preprocess with pic (accepted)", "-k": "preprocess with preconv (accepted)", "-c": "disable color output (accepted)",
    "-h": "show usage and exit", "-v": "show version and exit",
  };
  const GROFF_DESC = [
    "groff formats text that contains formatting requests (lines starting with a dot, such as .SH or .PP) and inline escapes (\\fB for bold, \\fI for italic, \\fR for roman). -man formats manual pages, -ms general documents. -Tutf8 lays the result out for a terminal; -Tps and -Tpdf write PostScript or PDF to standard output, so redirect it into a file.",
    "In this sandbox the formatter covers the common man and ms macros and basic requests; bold and italic are shown as plain text, and PostScript/PDF pages use one font.",
  ];
  reg("groff", { pkg: "groff", version: "1.24.1", summary: "front end for the groff document formatting system", usage: "groff [-abcCeEgGijklNpRsStUVXzZ] [-m NAME] [-T DEV] [FILE]...",
    flags: GROFF_FLAGS, description: GROFF_DESC, ownHelp: true,
    examples: [["groff -man -Tutf8 hello.1", "render a man page in the terminal"], ["groff -ms -Tpdf notes.ms > notes.pdf", "typeset a document as PDF"]],
    seeAlso: ["nroff", "troff", "man"], fn: (ctx) => groffRun(ctx, "groff") });
  reg("nroff", { pkg: "groff", version: "1.24.1", summary: "format documents with groff for TTY (terminal) devices", usage: "nroff [-CchipStUv] [-m NAME] [-T DEV] [FILE]...",
    flags: GROFF_FLAGS, description: GROFF_DESC, ownHelp: true, examples: [["nroff -man hello.1", "a man page as terminal text"]], seeAlso: ["groff"], fn: (ctx) => groffRun(ctx, "nroff") });
  reg("troff", { pkg: "groff", version: "1.24.1", summary: "the troff processor of the groff text formatting system", usage: "troff [-abcCEiRUz] [-m NAME] [-T DEV] [FILE]...",
    flags: GROFF_FLAGS, description: GROFF_DESC.concat(["troff itself writes groff's device-independent intermediate output, which a postprocessor such as grops turns into PostScript."]),
    ownHelp: true, seeAlso: ["groff"], fn: (ctx) => groffRun(ctx, "troff") });

  /* ---- enscript ---- */
  reg("enscript", {
    pkg: "enscript", version: "1.6.6", summary: "convert text files to PostScript",
    usage: "enscript [OPTION]... [FILE]...",
    versionText: "GNU Enscript 1.6.6\nCopyright (C) 1995-2003, 2007, 2008, 2009, 2010 Free Software Foundation, Inc.\nGNU Enscript comes with NO WARRANTY, to the extent permitted by law.\n" +
      "You may redistribute copies of GNU Enscript under the terms of the GNU\nGeneral Public License, version 3 or, at your option, any later version.\nFor more information about these matters, see the files named COPYING.\n",
    flags: {
      "-p": "leave output to file FILE (- for standard output)", "--output": "leave output to file FILE", "-o": "same as -p",
      "-B": "no page headers", "--no-header": "no page headers",
      "-b": "set page header", "--header": "set page header",
      "--word-wrap": "wrap long lines at word boundaries", "-c": "cut lines that are too long for the page", "--truncate-lines": "cut lines that are too long for the page",
      "-1": "same as --columns=1", "-2": "same as --columns=2", "--columns": "specify the number of columns per page",
      "-r": "print in landscape mode", "--landscape": "print in landscape mode", "-R": "print in portrait mode", "--portrait": "print in portrait mode",
      "-f": "use font NAME (e.g. Courier10)", "--font": "use font NAME for body text",
      "-G": "same as --fancy-header", "--fancy-header": "use fancy page headers",
      "-n": "print NUM copies of each page", "--copies": "print NUM copies of each page",
      "-q": "make enscript really quiet", "--quiet": "make enscript really quiet", "--silent": "make enscript really quiet",
      "-E": "highlight source code (accepted, not rendered here)", "--highlight": "highlight source code (accepted)",
      "-M": "use output media NAME (Letter, A4)", "--media": "use output media NAME",
    },
    description: "enscript lays out plain text files as PostScript pages, with a header line (file name, date, page number) on each page, ready to print or to convert to PDF with ps2pdf. -2 prints two columns, -r rotates the page to landscape, -B drops the header. Without -p the output goes to the printer; this sandbox has none, so use -p FILE.",
    examples: [["enscript -p notes.ps notes.txt", "notes.txt as PostScript"], ["enscript -2 -r -p log.ps access.log", "two columns, landscape"], ["enscript -p - notes.txt | ps2pdf - notes.pdf", "straight to PDF"]],
    seeAlso: ["ps2pdf", "gs", "groff"],
    fn(ctx) {
      const r = ctx.getopt({ short: "p:o:Bb:12rRf:Gn:qEM:#:c", long: { output: "p", "no-header": "B", header: "b", columns: "columns:", landscape: "r", portrait: "R", font: "f", "fancy-header": "G::", copies: "n", quiet: "q", silent: "q", highlight: "E::", media: "M",
        "word-wrap": "word-wrap", "truncate-lines": "c" } });
      if (r.error) return ctx.usage(r.error);
      const o = r.opts;
      const out = o.p != null ? o.p : o.o;
      const cols = o.columns ? parseInt(o.columns, 10) || 1 : o["2"] ? 2 : 1;
      const land = !!o.r && !o.R;
      const files = r.rest.length ? r.rest : ["-"];
      const perLine = Math.floor((land ? 125 : 80) / cols) - (cols > 1 ? 2 : 0);
      const perPage = (land ? 47 : 62) - (o.B ? 0 : 2);
      const pages = [];
      let wrapped = 0;
      for (const f of files) {
        let t;
        if (f === "-") t = ctx.stdin;
        else {
          try { t = ctx.fs.read(f); } catch (e) {
            if (!(e instanceof FsError)) throw e;
            ctx.err("enscript: couldn't open input file \"" + f + "\": " + e.message + "\n");
            continue;
          }
        }
        let L = [];
        for (const l of lines(t.replace(/\t/g, "        "))) {
          if (l.length <= perLine) { L.push(l); continue; }
          if (o.c) { L.push(l.slice(0, perLine)); wrapped++; continue; } // -c cuts long lines
          wrapped++;
          if (o["word-wrap"]) {
            // --word-wrap breaks at the last space that fits
            let rest = l;
            while (rest.length > perLine) {
              let k = rest.lastIndexOf(" ", perLine);
              if (k <= 0) k = perLine;
              L.push(rest.slice(0, k));
              rest = rest.slice(k).replace(/^ /, "");
            }
            L.push(rest);
          } else for (let k = 0; k < l.length; k += perLine) L.push(l.slice(k, k + perLine));
        }
        if (!L.length) L = [""];
        const blockLines = perPage * cols;
        const nPages = Math.ceil(L.length / blockLines);
        for (let p = 0; p < nPages; p++) {
          const chunk = L.slice(p * blockLines, (p + 1) * blockLines);
          const page = [];
          if (!o.B) {
            const mt = (() => { try { return ctx.fs.stat(f).mtime; } catch (e) { return ctx.now(); } })();
            page.push((o.b != null ? o.b : (f === "-" ? "" : f) + "    " + cTime(mt) + "    Page " + (p + 1) + "/" + nPages), "");
          }
          for (let k = 0; k < perPage; k++) {
            let row = chunk[k] || "";
            for (let c = 1; c < cols; c++) row = rpad(row, perLine * c + 2 * c) + (chunk[k + c * perPage] || "");
            page.push(row);
          }
          pages.push(page);
        }
      }
      if (!pages.length) { ctx.err("no output generated\n"); return 0; }
      const ps = psDocument(pages, { creator: "GNU Enscript 1.6.6", title: "Enscript Output", now: ctx.now(), font: "Courier", size: 10, lead: 11.3, top: 50, left: 40, landscape: land, media: o.M || "Letter", bbox: "38 24 574 768" });
      const copies = parseInt(o.n || o["#"] || "1", 10) || 1;
      if (out == null) {
        ctx.err("enscript: no printer is available in this sandbox; use -p FILE to write the PostScript to a file\n");
        return 1;
      }
      if (out === "-") ctx.out(ps);
      else { try { ctx.fs.write(out, ps); } catch (e) { return ctx.fail(e, out); } }
      if (!o.q) {
        ctx.err("[ " + pages.length + " page" + (pages.length === 1 ? "" : "s") + " * " + copies + " cop" + (copies === 1 ? "y" : "ies") + " ] left in " + out + "\n");
        if (wrapped) ctx.err(wrapped + " line" + (wrapped === 1 ? " was" : "s were") + (o.c ? " truncated" : " wrapped") + "\n");
      }
      return 0;
    },
  });

  /* ---- Ghostscript ---- */
  const GS_BANNER = "GPL Ghostscript 10.07.1 (2026-05-19)\nCopyright (C) 2026 Artifex Software, Inc.  All rights reserved.\n" +
    "This software is supplied under the GNU AGPLv3 and comes with NO WARRANTY:\nsee the file COPYING for details.\n";
  const GS_DEVICES = ["bbox", "eps2write", "nullpage", "pdfwrite", "ps2write", "txtwrite"];
  // a very small PostScript subset for gs -c: numbers, (strings), arithmetic, stack words and printing
  function gsMini(ctx, code) {
    const stack = [];
    const show = (v, full) => (typeof v === "string" ? (full ? "(" + v + ")" : v) : Number.isInteger(v) ? String(v) : String(Math.round(v * 1e6) / 1e6));
    const toks = [];
    const re = /\s*(\((?:[^()\\]|\\.)*\)|\/?[^\s()\[\]{}\/%]+|%[^\n]*)/g;
    let m;
    while ((m = re.exec(code)) && m[1]) toks.push(m[1]);
    const num = () => { const v = stack.pop(); if (typeof v !== "number") throw { ps: "typecheck" }; return v; };
    for (const t of toks) {
      const saved = stack.slice();
      try {
        if (t[0] === "%") continue;
        if (t[0] === "(") { stack.push(t.slice(1, -1).replace(/\\n/g, "\n").replace(/\\(.)/g, "$1")); continue; }
        if (/^-?(\d+\.?\d*|\.\d+)(e-?\d+)?$/i.test(t)) { stack.push(parseFloat(t)); continue; }
        if (t[0] === "/") { stack.push(t.slice(1)); continue; }
        const need = (n) => { if (stack.length < n) throw { ps: "stackunderflow" }; };
        switch (t) {
          case "add": case "sub": case "mul": case "div": case "idiv": case "mod": {
            need(2); const b = num(), a = num();
            if ((t === "div" || t === "idiv" || t === "mod") && b === 0) throw { ps: "undefinedresult" };
            stack.push(t === "add" ? a + b : t === "sub" ? a - b : t === "mul" ? a * b : t === "div" ? a / b : t === "idiv" ? Math.trunc(a / b) : a % b);
            break;
          }
          case "neg": need(1); stack.push(-num()); break;
          case "abs": need(1); stack.push(Math.abs(num())); break;
          case "sqrt": need(1); stack.push(Math.sqrt(num())); break;
          case "dup": need(1); stack.push(stack[stack.length - 1]); break;
          case "pop": need(1); stack.pop(); break;
          case "exch": { need(2); const b = stack.pop(), a = stack.pop(); stack.push(b, a); break; }
          case "clear": stack.length = 0; break;
          case "count": stack.push(stack.length); break;
          case "=": need(1); ctx.out(show(stack.pop(), false) + "\n"); break;
          case "==": need(1); ctx.out(show(stack.pop(), true) + "\n"); break;
          case "print": { need(1); const v = stack.pop(); if (typeof v !== "string") throw { ps: "typecheck" }; ctx.out(v); break; }
          case "pstack": case "stack": for (let k = stack.length - 1; k >= 0; k--) ctx.out(show(stack[k], t === "pstack") + "\n"); break;
          case "quit": return { quit: true };
          case "showpage": case "flush": case "newpath": case "stroke": break;
          default: throw { ps: "undefined", name: true };
        }
      } catch (e) {
        if (!e || !e.ps) throw e;
        // operators show as --name-- and their operands go back on the stack
        const shown = e.name ? t : "--" + t + "--";
        const st = e.name ? stack : saved;
        ctx.out("Error: /" + e.ps + " in " + shown + "\nOperand stack:\n" + (st.length ? "   " + st.map((v) => show(v, true)).join("   ") + "\n" : "\n") +
          "Execution stack:\n   %interp_exit   .runexec2   --nostringval--   --nostringval--   --nostringval--   2   %stopped_push   --nostringval--   --nostringval--   --nostringval--   false   1   %stopped_push   .runexec2   --nostringval--   --nostringval--   --nostringval--   2   %stopped_push   --nostringval--\n" +
          "Dictionary stack:\n   --dict:740/1123(ro)(G)--   --dict:0/20(G)--   --dict:85/200(L)--\nCurrent allocation mode is local\n");
        return { error: true };
      }
    }
    return {};
  }
  function gsRun(ctx, name) {
    // gs prints an error's trace on standard output; ps2pdf sends it to standard error (-sstdout=%stderr)
    const trace = name === "ps2pdf" ? ctx.err : ctx.out;
    let device = null, outFile = null, quiet = false, batch = false;
    const inputs = [];
    const codes = [];
    for (let i = 0; i < ctx.args.length; i++) {
      const a = ctx.args[i];
      let m;
      if (a === "-h" || a === "-?" || a === "--help") {
        ctx.out("GPL Ghostscript 10.07.1 (2026-05-19)\nCopyright (C) 2026 Artifex Software, Inc.  All rights reserved.\nUsage: gs [switches] [file1.ps file2.ps ...]\n" +
          "Most frequently used switches: (you can use # in place of =)\n -dNOPAUSE           no pause after page   | -q       `quiet', fewer messages\n" +
          " -g<width>x<height>  page size in pixels   | -r<res>  pixels/inch resolution\n -sDEVICE=<devname>  select device         | -dBATCH  exit after last file\n" +
          " -sOutputFile=<file> select output file: - for stdout, |command for pipe,\n                                         embed %d or %ld for page #\n" +
          "Input formats: PostScript PostScriptLevel1 PostScriptLevel2 PostScriptLevel3 PDF\nDefault output device: x11alpha\nAvailable devices (in this sandbox):\n   " + GS_DEVICES.join(" ") + "\n" +
          "Search path:\n   /usr/share/ghostscript/Resource/Init : /usr/share/ghostscript/lib :\n   /usr/share/ghostscript/Resource/Font : /usr/share/ghostscript/fonts\n" +
          "For more information, see /usr/share/doc/ghostscript/Use.htm.\nPlease report bugs to bugs.ghostscript.com.\n");
        return 0;
      }
      if (a === "--version") { ctx.out("10.07.1\n"); return 0; }
      if (a === "-v" || a === "--revision") { ctx.out("GPL Ghostscript 10.07.1 (2026-05-19)\nCopyright (C) 2026 Artifex Software, Inc.  All rights reserved.\n"); return 0; }
      if ((m = /^-sDEVICE[=#](.*)$/.exec(a))) { device = m[1]; continue; }
      if ((m = /^-sOutputFile[=#](.*)$/.exec(a))) { outFile = m[1]; continue; }
      if (a === "-o") { outFile = ctx.args[++i]; batch = true; continue; }
      if ((m = /^-o(.+)$/.exec(a))) { outFile = m[1]; batch = true; continue; }
      if (a === "-q" || a === "-dQUIET") { quiet = true; continue; }
      if (a === "-dBATCH") { batch = true; continue; }
      if (a === "-c") { const c = []; while (i + 1 < ctx.args.length && ctx.args[i + 1][0] !== "-") c.push(ctx.args[++i]); codes.push(c.join(" ")); continue; }
      if (a === "-f") continue;
      if (/^-[dDsSgrf]/.test(a) || a === "-dNOPAUSE" || a === "-dSAFER") continue;
      if (a === "-") { inputs.push("-"); continue; }
      if (a[0] === "-") { ctx.err("Unknown switch " + a + " - ignoring\n"); continue; }
      inputs.push(a);
    }
    if (!quiet) ctx.out(GS_BANNER);
    if (device && GS_DEVICES.indexOf(device) < 0) {
      ctx.err("Unknown device: " + device + "\n" + (/png|jpeg|tiff|bmp|x11/.test(device) ? "(Image and screen devices are not available in this sandbox: try -sDEVICE=pdfwrite or txtwrite.)\n" : ""));
      return 1;
    }
    if (codes.length && !inputs.length) {
      // the trace of an error goes to standard output, the final line to standard error
      for (const c of codes) {
        const r = gsMini(ctx, c);
        if (r.quit) return 0;
        if (r.error) { ctx.err("GPL Ghostscript 10.07.1: Unrecoverable error, exit code 1\n"); return 1; }
      }
      if (batch || codes.length) return 0;
    }
    if (!inputs.length) {
      if (!quiet) ctx.out("GS>");
      ctx.err("\n(gs would now wait for PostScript commands at its GS> prompt; in this sandbox give it a file, e.g. gs -sDEVICE=pdfwrite -o out.pdf in.ps)\n");
      return 0;
    }
    if (!device) device = outFile ? "pdfwrite" : "x11alpha";
    let pages = [];
    for (const f of inputs) {
      const t = f === "-" ? ctx.stdin : tryRead(ctx.fs, f);
      if (t == null) {
        trace("Error: /undefinedfilename in (" + f + ")\nOperand stack:\n\nExecution stack:\n   %interp_exit   .runexec2   --nostringval--   --nostringval--   --nostringval--   2   %stopped_push   --nostringval--   --nostringval--   --nostringval--   false   1   %stopped_push\n" +
          "Dictionary stack:\n   --dict:741/1123(ro)(G)--   --dict:0/20(G)--   --dict:85/200(L)--\nCurrent allocation mode is local\nLast OS error: No such file or directory\n");
        ctx.err("GPL Ghostscript 10.07.1: Unrecoverable error, exit code 1\n");
        return 1;
      }
      if (!/^%!|^%PDF/.test(t)) {
        // not PostScript: the first word is an unknown name
        const w = (/\S+/.exec(t) || ["--nostringval--"])[0];
        trace("Error: /undefined in " + w + "\nOperand stack:\n\nExecution stack:\n   %interp_exit   .runexec2   --nostringval--   --nostringval--   --nostringval--   2   %stopped_push\n" +
          "Dictionary stack:\n   --dict:741/1123(ro)(G)--   --dict:0/20(G)--   --dict:85/200(L)--\nCurrent allocation mode is local\nCurrent file position is " + (t.indexOf(w) + w.length + 1) + "\n");
        ctx.err("GPL Ghostscript 10.07.1: Unrecoverable error, exit code 1\n");
        return 1;
      }
      pages = pages.concat(psText(t));
    }
    if (device === "x11alpha") {
      ctx.err("**** Unable to open the initial device, quitting.\n(There is no screen to draw on in this sandbox: use -sDEVICE=pdfwrite -o out.pdf.)\n");
      return 1;
    }
    if (!quiet && /\.pdf$/.test(inputs[0])) ctx.out("Processing pages 1 through " + pages.length + ".\n" + pages.map((p, k) => "Page " + (k + 1) + "\n").join(""));
    if (!quiet && !/\.pdf$/.test(inputs[0]) && (device === "pdfwrite" || device === "ps2write")) ctx.out("Loading NimbusMonoPS-Regular font from /usr/share/ghostscript/Resource/Font/NimbusMonoPS-Regular... 4374512 3041071 2015224 714691 1 done.\n");
    let data;
    if (device === "pdfwrite") data = pdfDocument(pages.length ? pages : [[]], { producer: "GPL Ghostscript 10.07.1", now: ctx.now(), font: "Courier" });
    else if (device === "ps2write" || device === "eps2write") data = psDocument(pages.length ? pages : [[]], { creator: "GPL Ghostscript 10071 (" + device + ")", now: ctx.now(), font: "Courier" });
    else if (device === "txtwrite") data = pages.map((p) => p.join("\n") + "\n").join("");
    else if (device === "bbox") { for (let k = 0; k < pages.length; k++) ctx.err("%%BoundingBox: 72 72 540 720\n%%HiResBoundingBox: 72.000000 72.000000 540.000000 720.000000\n"); return 0; }
    else return 0;
    if (!outFile || outFile === "-" || outFile === "%stdout") ctx.out(data);
    else { try { ctx.fs.write(outFile, data); } catch (e) { return ctx.fail(e, outFile); } }
    void batch; void name;
    return 0;
  }
  const GS_DEF = {
    pkg: "ghostscript", version: "10.07.1", summary: "PostScript and PDF language interpreter and previewer", sim: true, ownHelp: true,
    usage: "gs [options] [files] ...",
    flags: {
      "-sDEVICE=": "select the output device (pdfwrite, ps2write, txtwrite, bbox, nullpage)", "-o": "output file; implies -dBATCH -dNOPAUSE",
      "-sOutputFile=": "select the output file (- for standard output)", "-q": "quiet: fewer messages", "-dBATCH": "exit after the last file",
      "-dNOPAUSE": "no pause after each page", "-dSAFER": "restrict file operations", "-h": "print usage and the list of devices", "--version": "print the version number",
    },
    description: [
      "Ghostscript interprets PostScript and PDF. It renders pages to a device: a screen window, an image format, a printer, or a new PDF or PostScript file. The common job 'turn PostScript into PDF' is gs -sDEVICE=pdfwrite -o out.pdf in.ps, or the ps2pdf script.",
      "Ghostscript is made by Artifex under the GNU AGPL (it was once distributed as GNU Ghostscript). In this sandbox it reads the text of the PostScript or PDF it is given and writes real PDF or PostScript files with that text; it does not draw graphics.",
    ],
    examples: [["gs -sDEVICE=pdfwrite -o notes.pdf notes.ps", "PostScript to PDF"], ["gs -q -sDEVICE=txtwrite -o - notes.pdf", "the text in a PDF"]],
    seeAlso: ["ps2pdf", "enscript", "groff"],
  };
  reg("gs", Object.assign({}, GS_DEF, { fn: (ctx) => gsRun(ctx, "gs") }));
  reg("ghostscript", Object.assign({}, GS_DEF, { fn: (ctx) => gsRun(ctx, "ghostscript") }));
  reg("ps2pdf", {
    pkg: "ghostscript", version: "10.07.1", summary: "convert PostScript to PDF using ghostscript", sim: true,
    usage: "ps2pdf [options...] (input.[e]ps|-) [output.pdf|-]",
    flags: { "-": "read PostScript from standard input, or write the PDF to standard output", "-dPDFSETTINGS=": "accepted (e.g. /ebook, /printer)" },
    description: "ps2pdf runs Ghostscript with the pdfwrite device. With one file argument the output name is the input's with .pdf in place of .ps.",
    examples: [["ps2pdf notes.ps", "writes notes.pdf"], ["enscript -p - notes.txt | ps2pdf - notes.pdf", "from a pipe"]],
    seeAlso: ["gs"],
    fn(ctx) {
      const a = ctx.args.filter((x) => x === "-" || !/^-/.test(x));
      if (!a.length || a.length > 2) { ctx.err("Usage: ps2pdfwr [options...] (input.[e]ps|-) [output.pdf|-]\n"); return 1; }
      const out = a[1] || (a[0] === "-" ? "-" : a[0].replace(/^.*\//, "").replace(/\.e?ps$/i, "") + ".pdf");
      return gsRun(Object.assign({}, ctx, { args: ["-q", "-dSAFER", "-dNOPAUSE", "-dBATCH", "-sDEVICE=pdfwrite", "-sOutputFile=" + out, a[0]] }), "ps2pdf");
    },
  });
  reg("gv", {
    pkg: "gv", version: "3.7.4", summary: "a PostScript and PDF previewer", sim: true,
    usage: "gv [OPTION]... [FILE]",
    versionText: "gv 3.7.4\n",
    flags: { "--page": "show page LABEL first", "--scale": "set the scale", "--seascape": "rotate the page", "--spartan": "a simpler window" },
    description: "GNU gv shows PostScript and PDF files in a window on an X11 desktop, using Ghostscript to draw the pages. The sandbox has no display; to look inside a document here, try gs -q -sDEVICE=txtwrite -o - FILE.",
    seeAlso: ["gs"],
    fn(ctx) {
      const f = ctx.args.find((x) => !/^-/.test(x));
      if (f && !ctx.fs.exists(f)) { ctx.err("gv: Cannot open file " + f + " (No such file or directory)\n"); return 1; }
      ctx.err("gv: Unable to open the display.\n(gv draws in a window on a graphical desktop; this sandbox has no screen to show it on.)\n");
      return 1;
    },
  });

  /* ---------------------------------------------------------------- */
  /* aspell, diction, style, less, more, nano, emacs                    */
  /* ---------------------------------------------------------------- */
  // Common English words added to /usr/share/dict/words for spell checking.
  const COMMON_WORDS = (
    "a able about above accept according account across act action actually add address after again against age ago agree ahead air all allow almost alone along already also although always am among amount an and animal another answer any anyone anything appear apple apply approach are area argue arm around arrive art article as ask at attack attention author available away back bad bag ball bank bar base be beat beautiful because become bed been before begin behind being believe below best better between beyond big bill bird bit black blood blue board boat body book born both box boy break bring brother brown build building business but buy by call came camera can cancel car card care carry case cat catch cause center central century certain certainly chair chance change character charge check child children choice choose church city claim class clear clearly close coach cold collection college color come common community company compare computer concern condition consider contain continue control cost could country couple course court cover create crime cultural culture cup current customer cut dark data date daughter day dead deal death debate decade decide decision deep defense degree describe design despite detail determine develop development did die difference different difficult dinner direction director discover discuss discussion disease do doctor does dog done door down draw dream drive drop drug during each early east easy eat economic economy edge education effect effort eight either election else employee end energy enjoy enough enter entire environment especially establish even evening event ever every everybody everyone everything evidence exactly example executive exist expect experience expert explain eye face fact factor fail fall family far fast father fear federal feel feeling few field fight figure fill film final finally financial find fine finger finish fire firm first fish five floor fly focus follow food foot for force foreign forget form former forward four free friend from front full fund future game garden gas general generation get girl give glass go goal good got government great green ground group grow growth guess gun guy hair half hand hang happen happy hard has have he head health hear heard heart heat heavy help her here herself high him himself his history hit hold home hope hospital hot hotel hour house how however huge human hundred husband idea identify if image imagine impact important improve in include including increase indeed indicate individual industry information inside instead institution interest interesting international interview into investment involve is issue it item its itself job join just keep key kid kill kind kitchen know knowledge land language large last late later laugh law lawyer lay lead leader learn least leave left leg legal less let letter level lie life light like likely line list listen little live local long look lose loss lot love low machine made magazine main maintain major majority make man manage management manager many market marriage material matter may maybe me mean measure media medical meet meeting member memory mention message method middle might military million mind minute miss mission model modern moment money month more morning most mother mouth move movement movie much music must my myself name nation national natural nature near nearly necessary need network never new news newspaper next nice night no none nor north not note nothing notice now number occur of off offer office officer official often oh oil ok old on once one only onto open operation opportunity option or order organization other others our out outside over own owner page pain painting paper parent part participant particular particularly partner party pass past patient pattern pay peace people per perform performance perhaps period person personal phone physical pick picture piece place plan plant play player point police policy political politics poor popular population position positive possible power practice prepare present president pressure pretty prevent price private probably problem process produce product production professional professor program project property protect prove provide public pull purpose push put quality question quickly quite race radio raise range rate rather reach read ready real reality realize really reason receive recent recently recognize record red reduce reflect region relate relationship religious remain remember remove report represent require research resource respond response responsibility rest result return reveal rich right rise risk road rock role room rule run safe same save say scene school science scientist score sea season seat second section security see seek seem sell send senior sense series serious serve service set seven several shake share she shoot short shot should shoulder show side sign significant similar simple simply since sing single sister sit site situation six size skill skin small smile so social society soldier some somebody someone something sometimes son song soon sort sound source south southern space speak special specific speech spend sport spring staff stage stand standard star start state statement station stay step still stock stop store story strategy street strong structure student study stuff style subject success successful such suddenly suffer suggest summer support sure surface system table take talk task tax teach teacher team technology television tell ten tend term test than thank that the their them themselves then theory there these they thing think third this those though thought thousand threat three through throughout throw thus time to today together tonight too top total tough toward town trade traditional training travel treat treatment tree trial trip trouble true truth try turn two type under understand unit until up upon us use usually value various very victim view violence visit voice vote wait walk wall want war watch water way we weapon wear week weight well west western what whatever when where whether which while white who whole whom whose why wide wife will win wind window wish with within without woman wonder word work worker world worry would write writer wrong yard yeah year yes yet you young your yourself " +
    "abash asked chillest crumb extremity feathers gale heard hope kept perches sore storm strangest sweetest thing tune warm words sings never stops many bird little soul land " +
    "shopping milk eggs bread dentist tuesday meeting moved pm renew library books spare todo backup folder photos remember notes file files text editor program programs hello greeting " +
    "monday wednesday thursday friday saturday sunday january february march april june july august september october november december email online internet website software " +
    "sat ran went saw took made came gave got gone done seen taken given known shown begun began wrote written read said told thought brought bought caught taught " +
    "felt left meant met paid sent spent stood understood won lost held kept slept found sold built heard ate eaten drank drunk drove driven flew flown " +
    "linux gnu unix computer keyboard terminal command commands directory directories user users password server download upload install installed version " +
    // more everyday words (each one checked against the real aspell en_US dictionary)
    "ability absence absolute absorb abstract abuse academic accent access accident accompany accomplish accurate accuse achieve acid acknowledge acquire " +
    "activity actress adapt addition additional adequate adjust administration admire adopt advance advantage adventure advertise advice advise affair " +
    "afford afraid afternoon afterwards agenda aggressive agriculture aid aim alarm album alcohol alert alien alike alive alliance alphabet alter " +
    "alternative amazing ambition ambulance amuse analysis analyze ancestor ancient anger angle angry ankle anniversary announce annoy annual anxiety " +
    "anxious apart apartment apologize app apparent appeal appetite applause appliance application applications appointment appreciate approve " +
    "approximately apps apricot architect architecture archive archives argument arguments arise arrange arrangement arrest arrow artistic ash aside " +
    "asleep aspect assault assemble assess asset assign assignment assist assistant associate assume assure athlete atmosphere attach attempt attend " +
    "attitude attract attractive audience aunt automatic autumn average awake award aware awful awkward background backward bacon bake balance balcony " +
    "banana band bare bark barrel bash basic basin basis bat bath bathroom battery battle bay bean beard beauty bedroom bee beef beg beginners behave " +
    "behavior belief bell belong belt bench bend beneath benefit berry beside bet bicycle bike billion bin binary biology birth birthday biscuit bite " +
    "blade blame blank blanket blast blend bless blind block blow blueberry boil bold bomb bond bone bonus boot border bored boring borrow boss bottle " +
    "bottom bounce bound bowl branch brand brave breakfast breast breath breathe breed breeze brick bride bridge brief bright brilliant broad broadcast " +
    "broken brush bubble bucket bug bullet bunch burden burn burst bury bus bush busy button byte bytes cabin cabinet cable cake calculate calendar camp " +
    "cancer candidate candle candy cap capable capacity capital captain capture carbon cargo carpet carrot cash castle casual category cattle ceiling " +
    "celebrate cent ceremony chain chairman challenge chamber champion channel chapter charity charm chart chase cheap cheat cheek cheer cheese chef " +
    "chemical chemistry cherry chess chest chicken chief chin chip chocolate chop cigarette cinema circle circumstance citizen classic classroom clay " +
    "clean cleanup clerk clever click client cliff climate climb clinic clock closet cloth clothes clothing cloud club clue coal coat coconut code coffee " +
    "coin collapse collar colleague colony column columns combination combine comfort comfortable comment commercial commission commit commitment " +
    "committee communicate compact companion comparison compete competition competitor compile compiled compiler complain complaint complete complex " +
    "complicated component compose composition comprehensive compute concentrate concept concert conclude conclusion concrete conduct conference " +
    "confidence confident configuration confirm conflict confuse confusion congress connect connection conscious consequence conservative considerable " +
    "consist constant constitute construct construction consult consume consumer contact contemporary content contest context continent contract contrast " +
    "contribute contribution convenient conversation convert convince cookie cooperate cope copper core corn corporate correct cottage cotton couch cough " +
    "council counter county courage cousin cow crack craft crash crazy cream creative creature credit crew criminal crisis critic critical criticism crop " +
    "cross crowd crown crucial cruel crush cry crystal cupboard cure curious currency curtain curve cushion custom cycle damage dance danger dangerous " +
    "dare database deadline dear debt decent declare decline decorate decrease deer default defeat defend define definitely definition delay delete " +
    "deliberate delicate delicious delight deliver delivery demand democracy demonstrate dense deny depart department departure depend deposit depth " +
    "description desert deserve desire desk desperate destroy destruction detect device devote diagram dialog diamond diary dictionary diet differ " +
    "difficulty dig digital dip direct dirt dirty disagree disappear disaster discipline discount discovery dish disk dismiss display distance distant " +
    "distinct distribute district disturb dive divide division divorce document dollar domestic dominate donate dot double doubt dozen draft drag drama " +
    "dramatic dress drink drum dry duck due dull dust duty eager ear earn earth ease eastern edit edition educate effective efficient elbow elderberry " +
    "elderly elect electric electricity electronic element elephant elevator eliminate elsewhere embarrass emerge emergency emotion emotional emphasis " +
    "empire employ employer empty enable encounter encourage enemy engage engine engineer enhance enormous ensure entertain enthusiasm entrance entry " +
    "envelope episode equipment error essay essential estate estimate evaluate eve eventually evil exact exam examination examine excellent except " +
    "exchange excite excited exciting exclude excuse execute exercise exercises exhibit exhibition existence exit expand expectation expense expensive " +
    "experiment explanation explode explore explosion export expose express expression extend extension extent external extra extraordinary extreme fabric " +
    "facility factory failure faint fair fairly faith false familiar famous fan fancy fantastic fashion fat fate fault favor favorite feature fee feed " +
    "fellow female fence festival fever fifteen fifth fifty fig filename filenames filter finance fit fix flag flame flash flat flavor flight float flood " +
    "flour flow flower fold folk fond fool football forever forgive fork formal format formula fortune foundation fox frame freedom freeze frequent fresh " +
    "fridge frighten frog frozen fuel fulfill fun function functions funny fur furniture gain gallery gap garage garlic gate gather gear gender gene " +
    "generate generous gentle gentleman genuine gigabyte glad glance global glove glue goat god gold golden golf govern grab grade gradually graduate " +
    "grain grammar grand grandfather grandmother grant grape graph grass grateful grave gray greet grief grocery guarantee guard guest guide guilty guitar " +
    "habit hall hammer handle harbor harm hat hate headline healthy heaven height helmet hero hide highlight highway hint hip hire hobby hole holiday " +
    "hollow holy honest honey honor hook horizon horn horror host household humor hunger hungry hurry hurt ice ideal identity ignore ill illegal illness " +
    "illustrate immediate immediately implement imply import impose impossible impress impression incident income incredible independent index indoor " +
    "infant infection influence inform ingredient initial injury ink innocent input insect insert insist inspect inspire instance instant institute " +
    "instruction instrument insurance intend intense intention interior internal interpret interrupt interval introduce introduction invent invest " +
    "investigate invitation invite iron jacket jail jam jar jaw jazz jeans jet jewel joint joke journal journey joy judge juice jump jumps junior jury " +
    "justice keen kernel kick kilobyte king kiss kite kiwi knee knife knock knot label labor lack ladder lady lamp landscape lane laptop laser launch " +
    "laundry lawn lazy leaf league lean leather lecture lemon lend length lens lesson lessons liberal license lid lifestyle lift lime limit link lion lip " +
    "liquid literature load loan locate location lock log logs lonely loop loops loose lord loud luck lucky lunch lung mad magic mail male mall mango " +
    "manual manuals manufacture marble margin mark married marry mask mass master mat match mate math maximum mayor meat mechanic medicine medium megabyte " +
    "melon melt mental menu merchant mere merely mess metal midnight mild mill mine mineral minimum minister minor minority mirror mistake mix mixture " +
    "mobile modest module modules mom monitor monkey monster mood moral mortgage motion motor mount mouse mud multiply murder muscle museum mushroom " +
    "musical musician mystery nail naked narrow native navy nearby neat neck needle negative neighbor neighborhood neither nephew nerve nervous nest net " +
    "neutral niece nobody noise noisy nonsense noon normal northern nose novel nowhere nuclear nurse nut object objective obligation observe obtain " +
    "obvious obviously occasion occupy odd offend offense okay olive onion opera operate opinion opponent oppose opposite orchestra ordinary organ " +
    "organize origin original otherwise ought outcome outdoor outline output oven overall owe pace pack package packages packet pair palace pale palm pan " +
    "panel panic parade participate passage passenger passion passport pause peach peak pear pen penalty pencil penny pension percent perfect permanent " +
    "permission permit personality perspective persuade pet phase phenomenon philosophy photograph phrase physics piano pie pig pile pill pilot pin " +
    "pineapple pink pipe pipes pitch pity pizza plain planet plastic plate platform pleasant please pleasure plenty plot plum plus pocket poem poet poetry " +
    "poison pole polish polite pollution pond pool pop pork port portion portrait pose possess possession possibility possibly post pot potato potential " +
    "pound pour poverty powder practical praise pray prayer precise predict prefer preference pregnant premium presence preserve press pretend previous " +
    "pride priest primary prime prince princess principal principle prior priority prison prisoner prize procedure proceed profession profile profit " +
    "progress promise promote prompt proof proper proportion proposal propose prospect protection protest proud province publish pump punch punish pupil " +
    "purchase pure purple purse puzzle qualify quantity quarter queen query quit quote rabbit rail railway rank rapid rare rarely raspberry rat raw razor " +
    "react reaction reasonable recall receipt recipe recommend recover recovery refer reference reform refrigerator refuse regard register regret regular " +
    "regulation reject relation relative relax release relevant relief religion rely remark remind remote rent repair repeat replace reply republic " +
    "reputation request rescue reserve resident resist resolve resort respect responsible restaurant restore retain retire retirement revenue review " +
    "revolution reward rhythm rice rid ride rider ridge rifle ring rival roll romantic roof root rope rose rough round route routine row rows royal rub " +
    "rubber rubbish rude ruin rumor rural rush sad safety sail salad salary sale sales sample sand sandwich satisfy sauce scale scan schedule scheme " +
    "scholar scissors scream screen screw script scripts search secret secretary sector secure seize seldom select selection self senate senator sensitive " +
    "sentence separate sequence servant session settle setup severe sew sex shade shadow shall shallow shame shape sharp shave sheep sheet shelf shell " +
    "shelter shift shine shirt shock shop shore shout shut shy sick sight signal signature silence silent silk silly silver sin sink sir skirt slice slide " +
    "slight slightly slip slope slow slowly smart smell smoke smooth snake soap soccer sock soil solid solution solve somehow somewhat somewhere sorry " +
    "soup species speed spell spice spider spin spirit spite split spoon spot spread square squeeze stable stair stake stamp stare statue status steady " +
    "steak steal steam steel steep stick stiff stomach storage straight strange stranger straw strawberry stream strength stress stretch strict strike " +
    "string strip stroke struggle studio stupid submit substance succeed suck sudden suggestion suit super supply suppose surgery surprise surround survey " +
    "survive suspect swallow swear sweat sweater sweep sweet swim swing switch symbol sympathy tablet tail talent tank tap tape target taste tea tear " +
    "technical technique teenager telephone temperature temple tendency tennis tension tent terrible territory theater theme therefore thick thin thirsty " +
    "thirty thorough thread threaten throat thumb ticket tie tight till timber tiny tip tire tired tissue title toast tobacco toe toilet tomato tone " +
    "tongue tooth topic tour tourist towel tower toy trace track tradition traffic tragedy trail transfer transform translate transport trap tray trend " +
    "triangle trick troop truck truly trust tube tunnel turkey tutorial twelve twenty twice twin twist typical ugly umbrella uncle undergo underground " +
    "unemployment unfair unfortunately uniform union unique unite universe university unknown unless unlike unlikely unusual upset urban urge urgent usual " +
    "vacation valley valuable van variable variables variety vary vast vegetable vehicle venture vessel victory video violent virtual virus visible vision " +
    "visitor visual vital volume volunteer wage wake wallet wander wardrobe warn warning wash waste watermelon wave weak weakness wealth web wedding " +
    "weekend weigh welcome welfare wet whenever wherever whisper whistle wild wine wing wire wise withdraw witness wolf wood wooden wool worse worst worth " +
    "wound wrap wrist yesterday yield youth weird forty fourth truly"
  ).split(" ");
  let SPELL = null;
  function spellDict(fs) {
    if (SPELL && SPELL.fs === fs) return SPELL;
    const set = new Set();
    for (const w of COMMON_WORDS) if (w) set.add(w);
    const dict = tryRead(fs, "/usr/share/dict/words") || "";
    for (const w of dict.split("\n")) if (w) set.add(w.toLowerCase());
    const pers = tryRead(fs, HOME + "/.aspell.en.pws") || "";
    for (const w of pers.split("\n").slice(1)) if (w) set.add(w.toLowerCase());
    SPELL = { fs, set, list: Array.from(set).sort() };
    return SPELL;
  }
  const SPELL_DOUBLE = new Set("begin occur refer prefer permit admit commit control forget regret submit omit transfer equip upset compel propel rebel expel acquit patrol".split(" "));
  // past forms and little words that take no regular endings
  const SPELL_NOFORMS = new Set(("sat ran went saw took made came gave got gone done seen taken given known shown begun began wrote written read said told thought brought bought caught taught " +
    "felt left meant met paid sent spent stood understood won lost held kept slept found sold built heard ate eaten drank drunk drove driven flew flown " +
    "until unless upon which whose whom what when where while with without within about above after again also always because before both each either every from into " +
    "neither nor onto than that their them then there these they this those though through thus together toward towards very mom dad").split(" "));
  // regular forms of the dictionary words, offered as suggestions too (jumped, coming, writing)
  function spellForms(d) {
    if (d.forms) return d.forms;
    const f = new Set();
    for (const w of d.list) {
      if (w.length < 3 || /[^a-z]/.test(w)) continue;
      const base = /e$/.test(w) ? w.slice(0, -1) : w;
      const cvc = /[^aeiou][aeiou][bdgmnprt]$/.test(w) && w.length <= 4 || SPELL_DOUBLE.has(w);
      if (SPELL_NOFORMS.has(w)) continue;
      const dw = cvc ? w + w[w.length - 1] : w;
      f.add(/(s|x|z|ch|sh)$/.test(w) ? w + "es" : /[^aeiou]y$/.test(w) ? w.slice(0, -1) + "ies" : w + "s");
      f.add(/e$/.test(w) ? w + "d" : /[^aeiou]y$/.test(w) ? w.slice(0, -1) + "ied" : dw + "ed");
      f.add((/ie$/.test(w) ? w.slice(0, -2) + "y" : /[^e]e$/.test(w) ? base : dw) + "ing");
    }
    for (const w of d.list) f.delete(w);
    d.forms = Array.from(f);
    return d.forms;
  }
  function spellOk(d, w) {
    const l = w.toLowerCase().replace(/[\u2019]/g, "'");
    if (d.set.has(l)) return true;
    if (/^[^a-z]*$/.test(l)) return true;
    if (/^[a-z]$/.test(l)) return true; // the en dictionary has every single letter
    const stems = [];
    const m = /^(.*?)('s|'ve|'re|'ll|'d|n't|'m)$/.exec(l);
    if (m) { if (m[1] === "i" || m[1] === "you" || m[1] === "we" || m[1] === "they" || m[1] === "he" || m[1] === "she" || m[1] === "it" || m[1] === "don" || d.set.has(m[1]) || ["do", "does", "did", "is", "are", "was", "were", "has", "have", "had", "could", "would", "should", "can", "won", "ca"].indexOf(m[1]) >= 0) return true; }
    for (const [suf, rep] of [["ies", "y"], ["es", ""], ["s", ""], ["ed", ""], ["ed", "e"], ["ied", "y"], ["ing", ""], ["ing", "e"], ["ly", ""], ["ily", "y"], ["er", ""], ["er", "e"], ["est", ""], ["est", "e"], ["ier", "y"], ["iest", "y"], ["ness", ""], ["ment", ""], ["ful", ""], ["less", ""]]) {
      if (l.endsWith(suf) && l.length > suf.length + 1 && !(suf === "s" && /ss$/.test(l))) stems.push(l.slice(0, -suf.length) + rep);
    }
    // doubled consonant: stopped -> stop, running -> run
    const dbl = /^(.*([bdgklmnprt]))\2(ed|ing|er|est)$/.exec(l);
    if (dbl) stems.push(dbl[1]);
    // words that must double their last letter (occurred, beginning), and -ly forms that drop the e (truly)
    const single = /^(.*[^aeiou][aeiou][bdgklmnprt])(ed|ing|er)$/.exec(l);
    if (single && SPELL_DOUBLE.has(single[1])) return false;
    if (/^(true|due|whole)ly$/.test(l)) return false;
    return stems.some((s) => d.set.has(s));
  }
  // optimal string alignment distance (adjacent transpositions count as one edit)
  function editDistance(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    const d = [];
    for (let i = 0; i <= a.length; i++) { d[i] = [i]; }
    for (let j = 0; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) {
      let best = Infinity;
      for (let j = 1; j <= b.length; j++) {
        let v = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, d[i - 2][j - 2] + 1);
        d[i][j] = v;
        if (v < best) best = v;
      }
      if (best > max) return max + 1;
    }
    return d[a.length][b.length];
  }
  function spellSuggest(d, w) {
    const l = w.toLowerCase();
    const rank = new Map(COMMON_WORDS.map((x, k) => [x, k]));
    const out = [];
    for (const c of d.list) { const k = editDistance(l, c, 2); if (k <= 2) out.push([k, c]); }
    for (const c of spellForms(d)) { const k = editDistance(l, c, 1); if (k <= 1 && spellOk(d, c)) out.push([k, c]); } // close forms only
    const sorted = (x) => x.split("").sort().join("");
    const ls = sorted(l);
    // only letters added or dropped (helo -> hello, speling -> spelling) ranks before a changed letter
    const subseq = (x, y) => { let i = 0; for (const ch of y) if (ch === x[i]) i++; return i === x.length; };
    const key = (c) => [c[0], sorted(c[1]) === ls ? 0 : 1, subseq(l, c[1]) || subseq(c[1], l) ? 0 : 1, c[1][0] === l[0] ? 0 : 1, Math.abs(c[1].length - l.length), rank.has(c[1]) ? rank.get(c[1]) : 99999];
    out.sort((x, y) => { const a = key(x), b = key(y); for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i]; return x[1] < y[1] ? -1 : 1; });
    const cap = /^[A-Z]/.test(w);
    return out.slice(0, 15).map((x) => (cap ? x[1][0].toUpperCase() + x[1].slice(1) : x[1]));
  }
  const WORD_RE = /[A-Za-z][A-Za-z'\u2019]*[A-Za-z]|[A-Za-z]/g;
  reg("aspell", {
    pkg: "aspell", version: "0.60.8.1", summary: "interactive spell checker",
    usage: "aspell [options] <command>",
    versionText: "@(#) International Ispell Version 3.1.20 (but really Aspell 0.60.8.1)\n",
    ownHelp: true,
    flags: {
      "list": "produce a list of misspelled words from standard input", "-a": "\"ispell -a\" compatibility (pipe) mode", "pipe": "\"ispell -a\" compatibility (pipe) mode",
      "-c": "spellcheck a file interactively", "check": "spellcheck a file interactively", "-v": "print a version line", "version": "print a version line",
      "dump dicts": "list the available dictionaries", "--lang": "language code of the dictionary (en)", "-l": "language code of the dictionary (en)",
      "--mode": "filter mode (none, url, email, tex, html...)", "-?": "display a brief usage message", "help": "display a detailed help message",
    },
    description: [
      "aspell checks spelling. 'aspell list < file' prints each misspelled word; 'aspell -a' answers line by line in the ispell pipe format that editors use (* correct, & word count offset: suggestions, # word offset with no suggestions); 'aspell check FILE' walks through a file interactively and lets you pick replacements.",
      "This sandbox's dictionary is /usr/share/dict/words plus a list of common English words, much smaller than aspell's real one, so some ordinary words may be reported.",
    ],
    examples: [["aspell list < letter.txt", "the misspelled words"], ["echo 'teh cat' | aspell -a", "pipe mode with suggestions"], ["aspell check letter.txt", "interactive check"]],
    seeAlso: ["diction", "style"],
    fn(ctx) {
      const a = ctx.args.filter((x) => !/^--(lang|mode|encoding|master|home-dir|personal|sug-mode)=/.test(x) && !/^-d.|^-l.$/.test(x));
      const cmd = a[0];
      const d = spellDict(ctx.fs);
      if (cmd === "-v" || cmd === "version" || cmd === "--version") { ctx.out(ctx.def.versionText); return 0; }
      if (cmd === "-?" || cmd === "usage" || cmd === "help" || cmd === "--help") {
        ctx.out("\nAspell 0.60.8.1.  Copyright 2000-2023 by Kevin Atkinson.\n\nUsage: aspell [options] <command>\n\n<command> is one of:\n  -?|usage         display a brief usage message\n" +
          "  help             display a detailed help message\n  -c|check <file>  spellchecks a file\n  -a|pipe          \"ispell -a\" compatibility mode\n" +
          "  list             produce a list of misspelled words from standard input\n  -v|version       prints a version line\n  dump dicts       lists available dictionaries\n\n" +
          "[options] is any of the following:\n  --lang=<str>     language code\n  --mode=<str>     filter mode\n");
        return 0;
      }
      if (cmd === "dump" && a[1] === "dicts") { ctx.out("en\nen_US\n"); return 0; }
      if (cmd === "list") {
        for (const line of lines(ctx.stdin)) { let m; WORD_RE.lastIndex = 0; while ((m = WORD_RE.exec(line))) if (!spellOk(d, m[0])) ctx.out(m[0] + "\n"); }
        return 0;
      }
      if (cmd === "-a" || cmd === "pipe") {
        ctx.out("@(#) International Ispell Version 3.1.20 (but really Aspell 0.60.8.1)\n");
        for (let line of lines(ctx.stdin)) {
          if (line === "") continue;
          if (/^\*/.test(line)) { d.set.add(line.slice(1).trim().toLowerCase()); continue; }
          if (/^[@+\-~#!%&$]/.test(line)) continue;
          if (/^\^/.test(line)) line = " " + line.slice(1);
          let m; WORD_RE.lastIndex = 0;
          while ((m = WORD_RE.exec(line))) {
            if (spellOk(d, m[0])) { ctx.out("*\n"); continue; }
            const s = spellSuggest(d, m[0]);
            const off = m.index - (line !== ctx.stdin && /^ /.test(line) && false ? 1 : 0);
            ctx.out(s.length ? "& " + m[0] + " " + s.length + " " + off + ": " + s.join(", ") + "\n" : "# " + m[0] + " " + off + "\n");
          }
          ctx.out("\n");
        }
        return 0;
      }
      if (cmd === "-c" || cmd === "check") {
        const f = a[1];
        if (!f) { ctx.err("Error: You must specify a file name.\n"); return 1; }
        const t = readArg(ctx, f);
        if (t == null) return 1;
        if (!ctx.stdinTTY) { ctx.err("Error: Stdin not a terminal.\n"); return 255; }
        let n = 0;
        lines(t).forEach((line, k) => {
          let m; WORD_RE.lastIndex = 0;
          while ((m = WORD_RE.exec(line))) {
            if (spellOk(d, m[0])) continue;
            n++;
            const s = spellSuggest(d, m[0]).slice(0, 10);
            ctx.out("line " + (k + 1) + ": " + line.slice(0, m.index) + "[" + m[0] + "]" + line.slice(m.index + m[0].length) + "\n");
            ctx.out(s.map((x, i) => "  " + (i + 1) + ") " + x).join("") + "\n\n");
          }
        });
        ctx.out(n ? n + " misspelled word" + (n === 1 ? "" : "s") + " found in " + f + ".\n" : "No misspelled words found in " + f + ".\n");
        ctx.err("(The real 'aspell check' is a full-screen program: for each word you press a number to pick a replacement, i to ignore, a to add it to your dictionary, r to type a fix, and x to save and exit. This sandbox only lists what it would ask about; " + f + " is not changed.)\n");
        return 0;
      }
      if (!cmd) { ctx.err("Error: You must specify an action.\n"); return 1; }
      ctx.err("Error: Unknown Action: " + cmd + "\n");
      return 1;
    },
  });

  /* ---- diction and style (GNU diction 1.13) ---- */
  // phrase -> suggestion (a subset of diction's English database)
  // phrases and advice as in GNU diction 1.13's English database (a selection; "= x" references resolved)
  const DICTION_DB = [
    ["a considerable amount of", "much"], ["a large number of", "many"], ["a lot of", "Often obsolete, should sometimes be replaced by \"many\""],
    ["a majority of", "most"], ["a number of", "many, several"], ["a small number of", "few"], ["accomplish", "do "],
    ["along the lines of", "like (or omit)"], ["an indication of", ""],
    ["anticipate", "Use \"expect\" for simple predictions and \"anticipate\" for more complex actions in advance of an event."],
    ["as to whether", "whether"], ["at the present time", "now, at present, at this time"], ["at this point in time", "now"], ["basically", ""],
    ["by means of", "by, with"], ["despite the fact that", "although, though"], ["due to the fact that", "because"],
    ["during the course of", "during, while"], ["facilitate", "help"], ["final outcome", "outcome"], ["for the purpose of", "for"],
    ["for the reason that", "since, because"],
    ["however", "Means \"in whatever way, to whatever extent\" inside a sentence and \"nevertheless\" at the beginning of a sentence."],
    ["in an effort to", "to                 "], ["in close proximity", "close, near"], ["in close proximity to", "close to, near to                "],
    ["in order to", "to"], ["in regard to", "as regards, in regard to, about or another simple preposition"],
    ["in spite of the fact that", "though, although"], ["in the event that", "if"], ["in view of the fact that", "since, as, because"],
    ["initiate", "begin, start"], ["kind of", "Do not use as substitute for \"rather\" or \"something like.\""],
    ["literally", "Do not use to support exaggeration."], ["notwithstanding", ""], ["on a daily basis", "daily"], ["on account of", "because"],
    ["on the grounds that", "since, because"], ["owing to the fact that", "since, because"],
    ["possess", "Do not use as substitute for \"have\" or \"own.\""], ["prior to", "before"], ["quite", ""], ["respectively", ""],
    ["subsequent to", "after"], ["sufficient", "enough"], ["take into consideration", "consider"], ["terminate", "end"], ["the fact that", ""],
    ["there are", "(a dead phrase; rewrite the sentence and it will probably improve)"],
    ["there is", "(a dead phrase; rewrite the sentence and it will probably improve)"], ["unique", "(\"unique\" or \"uncommon\"?)"], ["utilize", "use"],
    ["very", "(use sparingly; try to use words that are strong in themselves for emphasis)"],
    ["whether or not", "(restrict to synonym for \"regardless of whether\" else simply use \"whether\")"], ["with reference to", "concerning, about"],
    ["with regard to", "concerning, about (or leave out)"], ["with respect to", "about"], ["with the exception of", "except"],
  ];
  const DICTION_BEGINNER = [["will", "(check if 'will' is needed; the present tense is often clearer)"], ["shall", "(use 'must' or 'will')"], ["would", "(check if a condition is meant)"]];
  // sentences with positions: [{ text, sl, sc, el, ec, para }]
  function sentencesOf(text) {
    const out = [];
    let line = 1, col = 0, cur = null, para = 0, blankRun = 0;
    const chars = Array.from(text);
    for (let i = 0; i < chars.length; i++) {
      const c = chars[i];
      if (c === "\n") {
        line++; col = 0;
        if (chars[i + 1] === "\n" || i + 1 >= chars.length) blankRun++;
        if (cur) cur.text += " ";
        continue;
      }
      col++;
      if (!cur) {
        if (/\s/.test(c)) continue;
        if (blankRun || !out.length) { para++; blankRun = 0; }
        cur = { text: "", sl: line, sc: col, para };
      }
      cur.text += c;
      if (/[.!?]/.test(c) && (i + 1 >= chars.length || /[\s"')]/.test(chars[i + 1]))) {
        let j = i + 1;
        while (j < chars.length && /["')]/.test(chars[j])) { cur.text += chars[j]; j++; col++; }
        i = j - 1;
        cur.el = line; cur.ec = col;
        cur.text = cur.text.replace(/\s+/g, " ").trim();
        if (/[A-Za-z0-9]/.test(cur.text)) out.push(cur);
        cur = null;
      }
    }
    if (cur && /[A-Za-z0-9]/.test(cur.text)) { cur.el = line; cur.ec = col; cur.text = cur.text.replace(/\s+/g, " ").trim(); out.push(cur); }
    return out;
  }
  reg("diction", {
    pkg: "diction", version: "1.13", summary: "print wordy and commonly misused phrases in sentences",
    usage: "diction [-b] [-d] [-f file [-n|-L language]] [-q] [-s] [file ...]",
    versionText: "GNU diction 1.13\nCopyright (C) 1997-2017 Michael Haardt\n\nThis program is free software: you can redistribute it and/or modify\nit under the terms of the GNU General Public License version 3.\n",
    flags: {
      "-b": "complain about typical mistakes of beginners", "--beginner": "complain about typical mistakes of beginners",
      "-d": "do not complain about double words", "--ignore-double-words": "do not complain about double words",
      "-s": "suggest better wording", "--suggest": "suggest better wording",
      "-f": "also read the specified database", "--file": "also read the specified database",
      "-n": "do not read the default phrase file", "--no-default-file": "do not read the default phrase file",
      "-L": "set document language", "--language": "set document language",
      "-q": "do not print input file name", "--quiet": "do not print input file name",
    },
    description: "diction finds sentences that contain wordy, overused or commonly misused phrases and prints each one with the phrase in [brackets]; -s adds a suggestion (a number of -> many, several). It also reports a word written twice in a row. The phrase list is a guide, not a rule: read each hit and decide.",
    examples: [["diction notes.txt", "show wordy phrases"], ["diction -s notes.txt", "with suggestions"]],
    seeAlso: ["style", "aspell"],
    fn(ctx) {
      const r = ctx.getopt({ short: "bdsf:nL:qh", long: { beginner: "b", "ignore-double-words": "d", suggest: "s", file: "f", "no-default-file": "n", language: "L", quiet: "q", help: "h" } });
      if (r.error) return ctx.usage(r.error);
      let db = r.opts.n ? [] : DICTION_DB.slice();
      if (r.opts.b) db = db.concat(DICTION_BEGINNER);
      if (r.opts.f) {
        const t = tryRead(ctx.fs, r.opts.f);
        if (t == null) { ctx.err("diction: Opening `" + r.opts.f + "' failed (No such file or directory).\n"); return 1; }
        for (const l of lines(t)) { const [p, s] = l.split("\t"); if (p) db.push([p, s || ""]); }
      }
      const files = r.rest.length ? r.rest : ["-"];
      let phrases = 0, sentences = 0;
      for (const f of files) {
        let t;
        if (f === "-") t = ctx.stdin;
        else { t = tryRead(ctx.fs, f); if (t == null) { ctx.err("diction: Opening `" + f + "' failed (No such file or directory).\n"); continue; } }
        const name = f === "-" ? "(stdin)" : f;
        for (const s of sentencesOf(t)) {
          sentences++;
          const hits = [];
          for (const [p, sug] of db) {
            const re = new RegExp("(^|[^A-Za-z])(" + G.escapeRegExp(p).replace(/ /g, "\\s+") + ")(?![A-Za-z])", "gi");
            let m;
            while ((m = re.exec(s.text))) hits.push({ at: m.index + m[1].length, len: m[2].length, sug });
          }
          if (!r.opts.d) {
            // a word repeated exactly (same case): the second one is marked, and it is not counted as a phrase
            const dw = /\b([A-Za-z]+)(\s+)\1\b/g;
            let m;
            while ((m = dw.exec(s.text))) { hits.push({ at: m.index + m[1].length + m[2].length, len: m[1].length, sug: "", dbl: true }); dw.lastIndex = m.index + m[1].length; }
          }
          if (!hits.length) continue;
          hits.sort((a, b) => a.at - b.at || b.len - a.len);
          const keep = [];
          let end = -1;
          for (const h of hits) if (h.at >= end) { keep.push(h); end = h.at + h.len; }
          let outS = "", p = 0;
          for (const h of keep) {
            outS += s.text.slice(p, h.at) + "[" + s.text.substr(h.at, h.len) + (r.opts.s && h.sug ? " -> " + h.sug : "") + "]";
            p = h.at + h.len;
          }
          outS += s.text.slice(p);
          const nPhr = keep.filter((h) => !h.dbl).length;
          phrases += nPhr;
          // GNU diction prints positions as L.C-L.C, but as L-L:C-C when it found only doubled words
          ctx.out((r.opts.q ? "" : name + ":") + (nPhr ? s.sl + "." + s.sc + "-" + s.el + "." + s.ec : s.sl + "-" + s.el + ":" + s.sc + "-" + s.ec) + ": " + outS + "\n\n");
        }
      }
      if (!sentences) ctx.out("No sentences found.\n");
      else ctx.out((phrases ? phrases : "No") + " phrase" + (phrases === 1 ? "" : "s") + " in " + sentences + " sentence" + (sentences === 1 ? "" : "s") + " found.\n");
      return 0;
    },
  });
  // GNU style's rule: groups of lower-case vowels (a e i o u), minus one for a final e or ed
  function syllables(w) {
    w = w.replace(/[^A-Za-z]/g, "");
    if (!w) return 0;
    const m = w.match(/[aeiou]+/g);
    let n = m ? m.length : 0;
    if (n > 1 && /(e|ed)$/.test(w)) n--;
    return Math.max(1, n);
  }
  const STYLE = {
    tobe: new Set("am are be been being is was were".split(" ")),
    aux: new Set("will would shall should can could may might must do does did".split(" ")),
    conj: new Set("and but or yet nor".split(" ")),
    pron: new Set("i me my mine myself you your yours yourself he him his himself she her hers herself it its itself we us our ours ourselves they them their theirs themselves this that these those".split(" ")),
    prep: new Set("about above across after against along among around at before behind below beneath beside between beyond by down during except for from in inside into like near of off on onto out outside over past since through throughout till to toward towards under underneath until up upon with within without".split(" ")),
    inter: new Set("who whom whose which what".split(" ")),
    sub: new Set("after although as because before if once since than though unless until when whenever where wherever whether while".split(" ")),
    art: new Set("a an the".split(" ")),
  };
  function lixYear(l) {
    if (l < 34) return "below school year 5";
    if (l < 38) return "school year 5";
    if (l < 41) return "school year 6";
    if (l < 43) return "school year 7";
    if (l < 46) return "school year 8";
    if (l < 49) return "school year 9";
    if (l < 52) return "school year 10";
    if (l < 55) return "school year 11";
    return "higher than school year 11";
  }
  reg("style", {
    pkg: "diction", version: "1.13", summary: "analyse surface characteristics of a document",
    usage: "style [-L language] [-l length] [-r ari] [-p] [-N] [-n] [file ...]",
    versionText: "GNU style 1.13\nCopyright (C) 1997-2017 Michael Haardt\n\nThis program is free software: you can redistribute it and/or modify\nit under the terms of the GNU General Public License version 3.\n",
    flags: {
      "-l": "print all sentences longer than LENGTH words", "--print-long": "print all sentences longer than LENGTH words",
      "-r": "print all sentences with an ARI greater than ARI", "--print-ari": "print all sentences with an ARI greater than ARI",
      "-p": "print all sentences phrased in the passive voice", "--print-passive": "print all sentences phrased in the passive voice",
      "-N": "print all sentences containing nominalizations", "--print-nom": "print all sentences containing nominalizations",
      "-n": "print sentences in the passive voice or with nominalizations", "--print-nom-passive": "print sentences in the passive voice or with nominalizations",
      "-L": "set the document language", "--language": "set the document language",
    },
    description: "style counts words, syllables and sentences and prints readability grades (Kincaid, ARI, Coleman-Liau, Flesch, Fog, Lix, SMOG), sentence lengths, and how often to-be verbs, pronouns, prepositions and nominalizations appear. Options print the sentences that are long, hard (high ARI) or passive. Passive voice is found with a simple heuristic.",
    examples: [["style poem.txt", "readability of a poem"], ["style -l 20 notes.txt", "list sentences longer than 20 words"]],
    seeAlso: ["diction"],
    fn(ctx) {
      const r = ctx.getopt({ short: "L:l:r:pNnh", long: { language: "L", "print-long": "l", "print-ari": "r", "print-passive": "p", "print-nom": "N", "print-nom-passive": "n", help: "h" } });
      if (r.error) return ctx.usage(r.error);
      const files = r.rest.length ? r.rest : ["-"];
      const S = [];
      for (const f of files) {
        let t;
        if (f === "-") t = ctx.stdin;
        else { t = tryRead(ctx.fs, f); if (t == null) { ctx.err("style: Opening `" + f + "' failed (No such file or directory).\n"); continue; } }
        for (const s of sentencesOf(t)) S.push(Object.assign(s, { file: f === "-" ? "(stdin)" : f }));
      }
      if (!S.length) { ctx.out("No sentences found.\n"); return 0; }
      let words = 0, chars = 0, syl = 0, complex = 0, long6 = 0, poly = 0, tobe = 0, aux = 0, conj = 0, pron = 0, prep = 0, nom = 0, quest = 0, passive = 0;
      const begin = { pron: 0, inter: 0, art: 0, sub: 0, conj: 0, prep: 0 };
      const paras = new Set();
      const info = [];
      for (const s of S) {
        const ws = s.text.match(/[A-Za-z0-9-]+/g) || [];
        let sc = 0, sl = 0, isPassive = false, hasNom = false;
        ws.forEach((w, k) => {
          const l = w.toLowerCase();
          const n = syllables(w);
          sl += n; sc += w.replace(/[^A-Za-z0-9]/g, "").length;
          if (n >= 3) { complex++; poly++; }
          if (w.length > 6) long6++;
          if (STYLE.tobe.has(l)) {
            tobe++;
            const nx = (ws[k + 1] || "").toLowerCase(), nx2 = (ws[k + 2] || "").toLowerCase();
            if (!/ing$/.test(nx) && !(/^not$/.test(nx) && /ing$/.test(nx2))) isPassive = true;
          }
          if (STYLE.aux.has(l)) aux++;
          if (STYLE.conj.has(l)) conj++;
          if (STYLE.pron.has(l)) pron++;
          if (STYLE.prep.has(l)) prep++;
          if (/(tion|ment|ence|ance)s?$/.test(l) && l.length > 7) { nom++; hasNom = true; }
        });
        const first = (ws[0] || "").toLowerCase();
        for (const k of ["pron", "inter", "art", "sub", "conj", "prep"]) if ((k === "pron" ? STYLE.pron : STYLE[k]).has(first)) { begin[k]++; break; }
        if (/\?["')]*$/.test(s.text)) quest++;
        if (isPassive) passive++;
        words += ws.length; chars += sc; syl += sl;
        paras.add(s.file + ":" + s.para);
        info.push({ s, n: ws.length, chars: sc, passive: isPassive, nom: hasNom, ari: 4.71 * (sc / Math.max(1, ws.length)) + 0.5 * ws.length - 21.43 });
      }
      const n = S.length, W = Math.max(1, words);
      const f1 = (x) => (Math.round(x * 10) / 10).toFixed(1);
      const f2 = (x) => (Math.round(x * 100) / 100).toFixed(2);
      const avg = words / n;
      const shortT = Math.max(1, Math.round(avg - 5)), longT = Math.round(avg + 10);
      const shortN = info.filter((x) => x.n <= shortT).length, longN = info.filter((x) => x.n >= longT).length;
      let longest = info[0], shortest = info[0];
      info.forEach((x) => { if (x.n > longest.n) longest = x; if (x.n < shortest.n) shortest = x; });
      const pct = (x) => Math.round((100 * x) / n);
      const pw = (x) => Math.round((100 * x) / W);
      // sentence listings first
      const show = (x) => ctx.out(x.s.file + ":" + x.s.sl + "." + x.s.sc + "-" + x.s.el + "." + x.s.ec + ": " + x.s.text + "\n");
      for (const x of info) {
        if ((r.opts.l != null && x.n > +r.opts.l) || (r.opts.r != null && x.ari > +r.opts.r) || (r.opts.p && x.passive) || (r.opts.N && x.nom) || (r.opts.n && (x.nom || x.passive))) show(x);
      }
      const kincaid = 11.8 * syl / W + 0.39 * words / n - 15.59;
      const ari = 4.71 * chars / W + 0.5 * words / n - 21.43;
      const cl = 5.879851 * chars / W - 29.587280 * n / W - 15.800804;
      const flesch = 206.835 - 84.6 * syl / W - 1.015 * words / n;
      const fog = 0.4 * (words / n + 100 * complex / W);
      const lix = words / n + 100 * long6 / W;
      const smog = Math.sqrt(poly * 30 / n) + 3;
      ctx.out("readability grades:\n        Kincaid: " + f1(kincaid) + "\n        ARI: " + f1(ari) + "\n        Coleman-Liau: " + f1(cl) + "\n        Flesch Index: " + f1(flesch) + "/100\n" +
        "        Fog Index: " + f1(fog) + "\n        Lix: " + f1(lix) + " = " + lixYear(lix) + "\n        SMOG-Grading: " + f1(smog) + "\n" +
        "sentence info:\n        " + chars + " characters\n        " + words + " words, average length " + f2(chars / W) + " characters = " + f2(syl / W) + " syllables\n" +
        "        " + n + " sentences, average length " + f1(avg) + " words\n        " + pct(shortN) + "% (" + shortN + ") short sentences (at most " + shortT + " words)\n" +
        "        " + pct(longN) + "% (" + longN + ") long sentences (at least " + longT + " words)\n        " + paras.size + " paragraphs, average length " + f1(n / paras.size) + " sentences\n" +
        "        " + pct(quest) + "% (" + quest + ") questions\n        " + pct(passive) + "% (" + passive + ") passive sentences\n" +
        "        longest sent " + longest.n + " wds at sent " + (info.indexOf(longest) + 1) + "; shortest sent " + shortest.n + " wds at sent " + (info.indexOf(shortest) + 1) + "\n" +
        "word usage:\n        verb types:\n        to be (" + tobe + ") auxiliary (" + aux + ") \n        types as % of total:\n" +
        "        conjunctions " + pw(conj) + "% (" + conj + ") pronouns " + pw(pron) + "% (" + pron + ") prepositions " + pw(prep) + "% (" + prep + ")\n" +
        "        nominalizations " + pw(nom) + "% (" + nom + ")\n" +
        "sentence beginnings:\n        pronoun (" + begin.pron + ") interrogative pronoun (" + begin.inter + ") article (" + begin.art + ")\n" +
        "        subordinating conjunction (" + begin.sub + ") conjunction (" + begin.conj + ") preposition (" + begin.prep + ")\n");
      return 0;
    },
  });

  /* ---- pagers ---- */
  const PAGER_NOTE = (name) => "(" + name + ": the sandbox prints the whole file at once. In a real terminal " + name + " shows one screen at a time: Space or f goes forward, " +
    (name === "less" ? "b goes back, /word searches, " : "") + "q quits.)\n";
  reg("less", {
    pkg: "less", version: "710", summary: "opposite of more: page through text one screen at a time",
    usage: "less [OPTION]... [FILE]...",
    versionText: "less 710 (POSIX regular expressions)\nCopyright (C) 1984-2025  Mark Nudelman\n\nless comes with NO WARRANTY, to the extent permitted by law.\nFor information about the terms of redistribution,\nsee the file named README in the less distribution.\nHome page: https://greenwoodsoftware.com/less\n",
    sim: true,
    flags: {
      "-N": "show line numbers", "--LINE-NUMBERS": "show line numbers", "-S": "chop long lines instead of wrapping", "--chop-long-lines": "chop long lines",
      "-i": "ignore case in searches", "-R": "show ANSI color escape sequences in raw form", "--RAW-CONTROL-CHARS": "output color escapes raw",
      "-F": "quit if the whole file fits on one screen", "--quit-if-one-screen": "quit if the whole file fits on one screen", "-X": "do not clear the screen on exit",
      "+": "+CMD runs a command at start, e.g. +G (go to end) or +/word",
    },
    description: "less shows a file or a program's output one screen at a time. Keys: Space or f next screen, b previous screen, g start, G end, /word search forward, n next match, q quit, h help. Unlike more it can scroll backwards and starts without reading the whole file. When its output is not a terminal (a pipe or a file), it simply copies its input, like cat.",
    examples: [["less /etc/os-release", "read a file"], ["ls -l /usr/bin | less", "page through long output"], ["less +G data/big.log", "start at the end"]],
    seeAlso: ["more", "cat"],
    fn(ctx) {
      const files = [];
      let num = false;
      for (const a of ctx.args) {
        if (a === "-N" || a === "--LINE-NUMBERS") num = true;
        else if (/^-[A-Za-z~]+$/.test(a) || /^--/.test(a) || /^\+/.test(a)) { if (/N/.test(a) && /^-[^-]/.test(a)) num = true; }
        else files.push(a);
      }
      const show = (t) => {
        if (num && ctx.tty) ctx.out(lines(t).map((l, k) => pad(k + 1, 7) + " " + l).join("\n") + "\n");
        else ctx.out(t);
      };
      if (!files.length) {
        if (ctx.stdinTTY) { ctx.err("Missing filename (\"less --help\" for help)\n"); return 1; }
        show(ctx.stdin);
        return 0;
      }
      let st = 0, shown = false;
      for (const f of files) {
        let n;
        try { n = ctx.fs.stat(f); } catch (e) { if (!(e instanceof FsError)) throw e; ctx.err(f + ": " + e.message + "\n"); st = 1; continue; }
        if (n.type === "dir") { ctx.err(f + " is a directory\n"); st = 1; continue; }
        let t;
        try { t = ctx.fs.read(f); } catch (e) { if (!(e instanceof FsError)) throw e; ctx.err(f + ": " + e.message + "\n"); st = 1; continue; }
        if (ctx.tty && isBinary(t)) { ctx.err("\"" + f + "\" may be a binary file.  See it anyway? (sandbox: not shown)\n"); continue; }
        show(t);
        shown = true;
      }
      if (ctx.tty && shown) ctx.err(PAGER_NOTE("less"));
      return st;
    },
  });
  reg("more", {
    pkg: "util-linux", version: "2.42.4", summary: "display the contents of a file in a terminal",
    usage: "more [options] <file>...",
    versionText: "more from util-linux 2.42.4\n", sim: true,
    flags: { "-d": "display help instead of ringing bell", "-s": "squeeze multiple blank lines into one", "-n": "the number of lines per screenful", "-p": "do not scroll, clean screen and display text" },
    description: "more shows a file one screen at a time; Space shows the next screen, Enter one more line, /word searches, q quits. With several files it prints each file's name between lines of colons. It comes from util-linux; less is the more capable GNU-licensed pager.",
    examples: [["more poem.txt", "page through a file"]],
    seeAlso: ["less"],
    fn(ctx) {
      const files = ctx.args.filter((a) => !/^-/.test(a) || a === "-");
      const squeeze = ctx.args.indexOf("-s") >= 0;
      const sq = (t) => (squeeze ? t.replace(/\n{3,}/g, "\n\n") : t);
      if (!files.length) {
        if (ctx.stdinTTY) { ctx.err("more: bad usage\nTry 'more --help' for more information.\n"); return 1; }
        ctx.out(sq(ctx.stdin));
        return 0;
      }
      let shown = false;
      for (const f of files) {
        let t;
        try { const n = ctx.fs.stat(f); if (n.type === "dir") { ctx.out("\n*** " + f + ": directory ***\n\n"); continue; } t = ctx.fs.read(f); }
        catch (e) { if (!(e instanceof FsError)) throw e; ctx.err("more: cannot open " + f + ": " + e.message + "\n"); continue; }
        // on a terminal the name is shown between files; through a pipe more names every file, like cat with headers
        if (files.length > 1 || !ctx.tty) ctx.out("::::::::::::::\n" + f + "\n::::::::::::::\n");
        shown = true;
        ctx.out(sq(t));
      }
      if (ctx.tty && shown) ctx.err(PAGER_NOTE("more"));
      return 0;
    },
  });

  /* ---- editors (screen pictures only) ---- */
  const EDITOR_NOTE = "(This sandbox cannot run full-screen editors, so this is a picture of the screen. To change files here, use ed, sed, or echo/printf with > and >>.)\n";
  reg("nano", {
    pkg: "nano", version: "9.2", summary: "Nano's ANOther editor, inspired by Pico", sim: true,
    usage: "nano [OPTIONS] [[+LINE[,COLUMN]] FILE]...",
    versionText: " GNU nano, version 9.2\n (C) 2026 the Free Software Foundation and various contributors\n Compiled options: --enable-utf8\n",
    flags: { "-l": "show line numbers in front of the text", "--linenumbers": "show line numbers in front of the text", "-v": "view mode (read-only)", "--view": "view mode (read-only)",
      "-m": "enable the use of the mouse", "-i": "automatically indent new lines", "-B": "save backups of existing files", "+": "+LINE starts at that line" },
    description: "nano is a small, easy editor for the terminal: you type to insert text, and the two bottom lines list the commands, where ^ means the Ctrl key: ^O (Ctrl+O) saves (writes out), ^X exits, ^W or ^F searches, ^K cuts a line and ^U pastes it. Settings live in ~/.config/nano/nanorc.",
    examples: [["nano notes.txt", "edit a file"], ["nano -l notes.txt", "with line numbers"]],
    seeAlso: ["ed", "emacs"],
    fn(ctx) {
      const files = ctx.args.filter((a) => !/^[-+]/.test(a));
      let num = ctx.args.some((a) => a === "-l" || a === "--linenumbers" || /^-[a-zA-Z]*l/.test(a));
      const rc = tryRead(ctx.fs, home(ctx) + "/.config/nano/nanorc") || tryRead(ctx.fs, home(ctx) + "/.nanorc") || "";
      if (/^\s*set\s+linenumbers/m.test(rc)) num = true;
      const f = files[0];
      let text = "", status;
      if (f) {
        try { const n = ctx.fs.stat(f); if (n.type === "dir") { status = "[ \"" + f + "\" is a directory ]"; } else { text = ctx.fs.read(f); const L = lines(text); status = "[ Read " + L.length + " line" + (L.length === 1 ? "" : "s") + " ]"; } }
        catch (e) { if (!(e instanceof FsError)) throw e; status = e.code === "ENOENT" ? "[ New File ]" : "[ Error reading " + f + ": " + e.message + " ]"; }
      } else status = "";
      const W = ctx.cols || 80, H = 24;
      const title = "  GNU nano 9.2";
      const head = title + center(f || "New Buffer", W - title.length * 2) + " ".repeat(title.length);
      const L = lines(text);
      const body = [];
      const nw = String(Math.max(L.length, 1)).length + 1;
      for (let k = 0; k < H - 5; k++) {
        const l = L[k];
        if (l == null) { body.push(""); continue; }
        body.push(((num ? pad(k + 1, nw) + " " : "") + l.replace(/\t/g, "        ")).slice(0, W));
      }
      const keys1 = ["^G Help", "^O Write Out", "^F Where Is", "^K Cut", "^T Execute", "^C Location"];
      const keys2 = ["^X Exit", "^R Read File", "^\\ Replace", "^U Paste", "^J Justify", "^/ Go To Line"];
      const cw = Math.floor(W / 6);
      ctx.out(head.slice(0, W) + "\n" + body.join("\n") + "\n" + center(status, W).replace(/\s+$/, "") + "\n" + keys1.map((k) => rpad(k, cw)).join("").replace(/\s+$/, "") + "\n" + keys2.map((k) => rpad(k, cw)).join("").replace(/\s+$/, "") + "\n");
      ctx.err(EDITOR_NOTE);
      return 0;
    },
  });
  reg("emacs", {
    pkg: "emacs", version: "31.1", summary: "GNU project Emacs editor", sim: true,
    usage: "emacs [OPTION-OR-FILENAME]...",
    versionText: "GNU Emacs 31.1\nCopyright (C) 2026 Free Software Foundation, Inc.\nGNU Emacs comes with ABSOLUTELY NO WARRANTY.\nYou may redistribute copies of GNU Emacs\nunder the terms of the GNU General Public License.\nFor more information about these matters, see the file named COPYING.\n",
    flags: { "-nw": "do not use a graphical window: run inside the terminal", "--batch": "do not do interactive display; implies -q", "-Q": "same as -q --no-site-file --no-splash",
      "-q": "do not load an init file", "--eval": "evaluate a Lisp expression (here: (message ...) and (princ ...) only)", "-l": "load the Lisp file FILE" },
    description: "GNU Emacs is an extensible editor written largely in its own Lisp. Keys use C- for Ctrl and M- for Alt: C-x C-f opens a file, C-x C-s saves, C-x C-c quits, C-g cancels, C-h t starts the built-in tutorial. Your settings go in ~/.emacs or ~/.emacs.d/init.el.",
    examples: [["emacs -nw notes.txt", "edit a file in the terminal"], ["emacs --batch --eval '(princ \"hi\\n\")'", "run Lisp without the editor"]],
    seeAlso: ["nano", "ed"],
    fn(ctx) {
      const a = ctx.args;
      if (a.indexOf("--batch") >= 0 || a.indexOf("-batch") >= 0) {
        for (let i = 0; i < a.length; i++) {
          if (a[i] !== "--eval" && a[i] !== "-eval") continue;
          const src = a[i + 1] || "";
          const m = /^\(\s*(message|princ|print)\s+"((?:\\.|[^"\\])*)"\s*([^)]*)\)\s*$/.exec(src);
          if (!m) { ctx.err("(This sandbox's Emacs only evaluates (message \"...\") and (princ \"...\").)\n"); return 255; }
          const str = m[2].replace(/\\n/g, "\n").replace(/\\t/g, "\t").replace(/\\(.)/g, "$1");
          const args = m[3].trim() ? m[3].trim().split(/\s+/).map((x) => x.replace(/^"|"$/g, "")) : [];
          let k = 0;
          const fmt = str.replace(/%[sd]/g, () => (args[k++] != null ? args[k - 1] : ""));
          if (m[1] === "message") ctx.err(fmt + "\n"); else if (m[1] === "print") ctx.out("\n\"" + fmt + "\"\n"); else ctx.out(fmt);
        }
        return 0;
      }
      const f = a.find((x) => !/^-/.test(x) && !/^\+/.test(x));
      const W = ctx.cols || 80;
      let text = "", mode = "Fundamental";
      if (f) {
        text = tryRead(ctx.fs, f) || "";
        mode = /\.c$|\.h$/.test(f) ? "C/*l" : /\.el$|^\.emacs$/.test(f.replace(/.*\//, "")) ? "ELisp/d" : /\.py$/.test(f) ? "Python" : /\.txt$|README/.test(f) ? "Text" : "Fundamental";
      }
      const L = f ? lines(text) : ["Welcome to GNU Emacs, one component of the GNU/Linux operating system.", "", "Get help           C-h  (Hold down CTRL and press h)",
        "Emacs manual       C-h r        Browse manuals     C-h i", "Emacs tutorial     C-h t        Undo changes       C-x u", "Exit Emacs         C-x C-c", ""];
      const body = [];
      for (let k = 0; k < 20; k++) body.push((L[k] != null ? L[k] : "").slice(0, W));
      const name = f ? f.replace(/.*\//, "") : "*GNU Emacs*";
      const modeLine = rpad("-UUU:----F1  " + rpad(name, 18) + " All   L1     (" + mode + ") ", W).replace(/ +$/, (m) => "-".repeat(m.length));
      ctx.out((a.indexOf("-nw") < 0 ? "" : "") + "File Edit Options Buffers Tools Help\n" + body.join("\n") + "\n" + modeLine + "\n" + (f && !ctx.fs.exists(f) ? "(New file)" : "") + "\n");
      ctx.err(EDITOR_NOTE.replace("editors", "editors such as Emacs"));
      return 0;
    },
  });

  /* ---------------------------------------------------------------- */
  /* GNU parallel and GNU screen                                        */
  /* ---------------------------------------------------------------- */
  const PAR_VERSION = "GNU parallel 20261022\nCopyright (C) 2007-2026 Ole Tange, http://ole.tange.dk and Free Software\nFoundation, Inc.\n" +
    "License GPLv3+: GNU GPL version 3 or later <https://gnu.org/licenses/gpl.html>\nThis is free software: you are free to change and redistribute it.\n" +
    "GNU parallel comes with no warranty.\n\nWeb site: https://www.gnu.org/software/parallel\n\nWhen using programs that use GNU Parallel to process data for publication\n" +
    "please cite as described in 'parallel --citation'.\n";
  const PAR_CITATION = "Academic tradition requires you to cite works you base your article on.\nIf you use programs that use GNU Parallel to process data for an article in a\n" +
    "scientific publication, please cite:\n\n@software{tange_2026_23745544,\n      author       = {Tange, Ole},\n      title        = {GNU Parallel 20261022 ('Lyc\u00e9e')},\n" +
    "      month        = Oct,\n      year         = 2026,\n      note         = {{GNU Parallel is a general parallelizer to run\n" +
    "                       multiple serial command line programs in parallel\n                       without changing them.}},\n      publisher    = {Zenodo},\n" +
    "      doi          = {10.5281/zenodo.23745544},\n      url          = {https://doi.org/10.5281/zenodo.23745544}\n}\n\n(Feel free to use \\nocite{tange_2026_23745544})\n\n" +
    "This helps funding further development; AND IT WON'T COST YOU A CENT.\nIf you pay 10000 EUR you should feel free to use GNU Parallel without citing.\n\n" +
    "More about funding GNU Parallel and the citation notice:\nhttps://lists.gnu.org/archive/html/parallel/2013-11/msg00006.html\n" +
    "https://www.gnu.org/software/parallel/parallel_design.html#citation-notice\nhttps://git.savannah.gnu.org/cgit/parallel.git/tree/doc/citation-notice-faq.txt\n\n";
  const PAR_NOTICE = "Academic tradition requires you to cite works you base your article on.\nIf you use programs that use GNU Parallel to process data for an article in a\n" +
    "scientific publication, please cite:\n\n  Tange, O. (2026, October 22). GNU Parallel 20261022 ('Lyc\u00e9e').\n  Zenodo. https://doi.org/10.5281/zenodo.23745544\n\n" +
    "This helps funding further development; AND IT WON'T COST YOU A CENT.\nIf you pay 10000 EUR you should feel free to use GNU Parallel without citing.\n\n" +
    "More about funding GNU Parallel and the citation notice:\nhttps://www.gnu.org/software/parallel/parallel_design.html#citation-notice\n\n" +
    "To silence this citation notice: run 'parallel --citation' once.\n\n";
  function parReplace(tmpl, args, seq, slot, hasRepl) {
    const q = (s) => G.quotef(s);
    const base = (s) => s.replace(/\/+$/, "").replace(/^.*\//, "");
    const dir = (s) => (s.indexOf("/") >= 0 ? s.replace(/\/[^/]*$/, "") || "/" : ".");
    const noext = (s) => s.replace(/\.[^./]*$/, "");
    const conv = (v, kind) => {
      switch (kind) {
        case "": return v;
        case ".": return noext(v);
        case "/": return base(v);
        case "//": return dir(v);
        case "/.": return noext(base(v));
        default: return v;
      }
    };
    const all = args.join(" ");
    let used = false;
    const out = tmpl.replace(/\{(\d*)(\/\/|\/\.|\.|\/|#|%)?\}/g, (m, n, kind) => {
      used = true;
      if (kind === "#") return String(seq);
      if (kind === "%") return String(slot);
      if (n) { const v = args[+n - 1]; return v == null ? "" : q(conv(v, kind || "")); }
      return args.map((a) => q(conv(a, kind || ""))).join(" ");
    });
    if (!used && !hasRepl) return out + (args.length ? " " + args.map(q).join(" ") : "");
    void all;
    return out;
  }
  reg("parallel", {
    pkg: "parallel", version: "20261022", summary: "build and execute shell command lines from standard input in parallel",
    usage: "parallel [options] [command [arguments]] ( ::: arguments | :::: argfile(s) ) ...",
    versionText: PAR_VERSION, ownHelp: true,
    flags: {
      ":::": "use the arguments that follow as input", "::::": "use the lines of the files that follow as input", ":::+": "link these arguments to the previous input source",
      "-j": "run N jobs in parallel (here they run one after another)", "--jobs": "run N jobs in parallel",
      "-k": "keep the output in the same order as the input", "--keep-order": "keep the output in the same order as the input",
      "--dry-run": "print the jobs that would run, without running them", "-v": "print each job before running it", "--verbose": "print each job before running it",
      "--will-cite": "do not show the citation notice", "--citation": "print the citation notice and BibTeX entry",
      "-a": "use the lines of FILE as input", "--arg-file": "use the lines of FILE as input",
      "--halt": "stop when a job fails: --halt now,fail=1 (or soon,fail=N, success=N)", "--results": "save each job's output in files under DIR instead of printing it",
      "-N": "use exactly N arguments per job, as {1} {2} ...", "-q": "quote the command (accepted; arguments are always quoted here)",
      "-n": "use at most N arguments per command line", "--max-args": "use at most N arguments per command line",
      "-X": "put as many arguments as possible on one command line", "--colsep": "split each input line into columns {1} {2} ... at REGEX", "-C": "column separator REGEX",
      "--tag": "prefix each output line with the arguments", "-I": "use STRING instead of {} as replacement string", "--link": "link input sources instead of combining every pair",
      "--version": "show the version", "-0": "input items are separated by NUL", "--null": "input items are separated by NUL", "-d": "input items are separated by DELIM",
    },
    description: [
      "parallel runs a command once for each input item, filling in replacement strings: {} the item, {.} without extension, {/} the base name, {//} the directory, {/.} base name without extension, {#} the job number, {%} the job slot, {1} {2} the item from each input source.",
      "Input comes from ::: lists, :::: files, or standard input (one item per line). With several ::: lists every combination runs. In this sandbox jobs run one after another, so -j changes nothing, and the output is always in input order.",
      "GNU parallel asks people who use it for published research to cite it: after a few runs in a terminal it prints a citation notice, which 'parallel --citation' (type: will cite) or --will-cite turns off.",
    ],
    examples: [["parallel echo ::: a b c", "three jobs"], ["parallel -k echo {1}-{2} ::: a b ::: 1 2", "every combination"], ["parallel --dry-run gzip --keep ::: *.txt", "show the commands only"],
      ["find . -name '*.log' | parallel -j 4 gzip", "items from standard input"]],
    seeAlso: ["xargs"],
    fn(ctx) {
      const a = ctx.args.slice();
      const o = { jobs: 4, keep: false, dry: false, verbose: false, cite: false, n: 0, X: false, colsep: null, tag: false, repl: null, link: false, argFiles: [], delim: "\n" };
      let i = 0;
      const need = (k) => { if (i + 1 >= a.length) { ctx.err("parallel: Error: Option " + k + " requires an argument.\n"); return null; } return a[++i]; };
      for (; i < a.length; i++) {
        const x = a[i];
        let m;
        if (x === "--help" || x === "-h") {
          ctx.out("Usage:\n\nparallel [options] [command [arguments]] < list_of_arguments\nparallel [options] [command [arguments]] (::: arguments|:::: argfile(s))...\n" +
            "cat ... | parallel --pipe [options] [command [arguments]]\n\n-j n            Run n jobs in parallel\n-k              Keep same order\n-X              Multiple arguments with context replace\n" +
            "--colsep regexp Split input on regexp for positional replacements\n{} {.} {/} {/.} {#} {%} {= perl code =} Replacement strings\n{3} {3.} {3/} {3/.} {=3 perl code =}    Positional replacement strings\n" +
            "With --plus:    {} = {+/}/{/} = {.}.{+.} = {+/}/{/.}.{+.} = {..}.{+..} =\n                {+/}/{/..}.{+..} = {...}.{+...} = {+/}/{/...}.{+...}\n\n" +
            "-S sshlogin     Example: foo@server.example.com\n--slf ..         Use ~/.parallel/sshloginfile as the list of sshlogins\n--trc {}.bar     Shorthand for --transfer --return {}.bar --cleanup\n" +
            "--onall         Run the given command with argument on all sshlogins\n--nonall        Run the given command with no arguments on all sshlogins\n\n--pipe          Split stdin (standard input) to multiple jobs.\n" +
            "--recend str    Record end separator for --pipe.\n--recstart str  Record start separator for --pipe.\n\nGNU Parallel can do much more. See 'man parallel' for details\n\n" +
            "Academic tradition requires you to cite works you base your article on.\nIf you use programs that use GNU Parallel to process data for an article in a\n" +
            "scientific publication, please cite:\n\n  Tange, O. (2026, October 22). GNU Parallel 20261022 ('Lyc\u00e9e').\n  Zenodo. https://doi.org/10.5281/zenodo.23745544\n\n" +
            "This helps funding further development; AND IT WON'T COST YOU A CENT.\nIf you pay 10000 EUR you should feel free to use GNU Parallel without citing.\n");
          return 0;
        }
        if (x === "--version" || x === "-V") { ctx.out(PAR_VERSION); return 0; }
        if (x === "--citation" || x === "--bibtex") {
          ctx.err(PAR_CITATION);
          const dir = home(ctx) + "/.parallel";
          const lines0 = lines(ctx.stdin);
          let k = 0;
          while (!ctx.fs.exists(dir + "/will-cite")) {
            ctx.out("\nType: 'will cite' and press enter.\n> ");
            if (k >= lines0.length) return 255;
            if (/will cite/i.test(lines0[k++])) {
              ensureDir(ctx.fs, dir);
              ctx.fs.write(dir + "/will-cite", "");
              ctx.err("\nThank you for your support: You are the reason why there is funding to\ncontinue maintaining GNU Parallel. On behalf of future versions of\n" +
                "GNU Parallel, which would not exist without your support:\n\n  THANK YOU SO MUCH\n\nIt is really appreciated. The citation notice is now silenced.\n\n");
            }
          }
          return 0;
        }
        if (x === "--will-cite" || x === "--no-notice") { o.cite = true; continue; }
        if (x === "-k" || x === "--keep-order") { o.keep = true; continue; }
        if (x === "--dry-run" || x === "--dryrun") { o.dry = true; continue; }
        if (x === "-v" || x === "--verbose") { o.verbose = true; continue; }
        if (x === "--tag") { o.tag = true; continue; }
        if (x === "--link" || x === "--xapply") { o.link = true; continue; }
        if (x === "-X" || x === "-m" || x === "--xargs") { o.X = true; continue; }
        if (x === "-0" || x === "--null") { o.delim = "\0"; continue; }
        if (x === "--pipe" || x === "--spreadstdin") { ctx.err("parallel: Error: --pipe is not available in this sandbox.\n"); return 255; }
        if ((m = /^(?:-j|--jobs=|-P)(\d+%?|\+\d+)$/.exec(x))) { o.jobs = parseInt(m[1], 10) || 4; continue; }
        if (x === "-j" || x === "--jobs" || x === "-P") { const v = need(x); if (v == null) return 255; o.jobs = parseInt(v, 10) || 4; continue; }
        if ((m = /^(?:-n|-N|--max-args=|--max-replace-args=)(\d+)$/.exec(x))) { o.n = +m[1]; continue; }
        if (x === "-q" || x === "--quote") continue; // arguments are always quoted here
        if ((m = /^--halt(?:-on-error)?(?:=(.*))?$/.exec(x))) {
          const v = m[1] != null ? m[1] : need(x);
          if (v == null) return 255;
          const hm = /^(?:(now|soon),)?(fail|success|done)=(\d+)(%?)$/.exec(v);
          if (hm) o.halt = { when: hm[1] || "now", what: hm[2], n: +hm[3] || 1 };
          else if (/^[12]$/.test(v)) o.halt = { when: v === "2" ? "now" : "soon", what: "fail", n: 1 };
          continue;
        }
        if ((m = /^--results(?:=(.*))?$/.exec(x)) || x === "--res") { const v = m && m[1] != null ? m[1] : need(x); if (v == null) return 255; o.results = v; continue; }
        if (x === "-n" || x === "--max-args" || x === "-N" || x === "--max-replace-args") { const v = need(x); if (v == null) return 255; o.n = parseInt(v, 10) || 1; continue; }
        if (x === "--colsep" || x === "-C") { const v = need(x); if (v == null) return 255; o.colsep = v; continue; }
        if ((m = /^--colsep=(.*)$/.exec(x))) { o.colsep = m[1]; continue; }
        if (x === "-a" || x === "--arg-file") { const v = need(x); if (v == null) return 255; o.argFiles.push(v); continue; }
        if (x === "-I") { const v = need(x); if (v == null) return 255; o.repl = v; continue; }
        if (x === "-d" || x === "--delimiter") { const v = need(x); if (v == null) return 255; o.delim = G.ansiC(v); continue; }
        if (/^--(halt|delay|timeout|joblog|results|memfree|load|nice|bar|progress|eta|plus|line-buffer|group|ungroup|lb|u|retries|tmpdir|header|trim)/.test(x)) {
          if (/^--(halt|delay|timeout|joblog|results|memfree|load|nice|retries|tmpdir|header|trim)$/.test(x)) i++;
          continue;
        }
        if (x[0] === "-" && x !== ":::" && x !== "::::" && x !== ":::+" && x !== "::::+") { ctx.err("parallel: Error: Unknown option: " + x.replace(/^-+/, "") + "\n"); return 255; }
        break;
      }
      const cmdWords = [];
      for (; i < a.length && [":::", "::::", ":::+", "::::+"].indexOf(a[i]) < 0; i++) cmdWords.push(a[i]);
      // input sources
      const sources = [];
      const linked = [];
      const readItems = (f) => {
        const t = readArg(ctx, f);
        if (t == null) return null;
        const parts = t.split(o.delim);
        if (parts.length && parts[parts.length - 1] === "") parts.pop();
        return parts;
      };
      while (i < a.length) {
        const sep = a[i++];
        const items = [];
        if (sep === ":::" || sep === ":::+") { while (i < a.length && [":::", "::::", ":::+", "::::+"].indexOf(a[i]) < 0) items.push(a[i++]); }
        else {
          while (i < a.length && [":::", "::::", ":::+", "::::+"].indexOf(a[i]) < 0) {
            const it = readItems(a[i++]);
            if (it == null) { ctx.err("parallel: Error: Cannot open input file '" + a[i - 1] + "'.\n"); return 255; }
            items.push(...it);
          }
        }
        sources.push(items);
        linked.push(/\+$/.test(sep));
      }
      for (const f of o.argFiles) { const it = readItems(f); if (it == null) { ctx.err("parallel: Error: Cannot open input file '" + f + "'.\n"); return 255; } sources.unshift(it); linked.unshift(false); }
      if (!sources.length) {
        const t = ctx.stdin.split(o.delim);
        if (t.length && t[t.length - 1] === "") t.pop();
        sources.push(t);
        linked.push(false);
      }
      // combine sources
      let combos = [[]];
      sources.forEach((src, k) => {
        if ((o.link || linked[k]) && k > 0) {
          combos = combos.map((c, j) => c.concat([src[j % Math.max(1, src.length)]]));
          return;
        }
        const next = [];
        for (const c of combos) for (const v of src) next.push(c.concat([v]));
        combos = next;
      });
      if (o.colsep != null) { const re = new RegExp(o.colsep); combos = combos.map((c) => [].concat(...c.map((v) => v.split(re)))); }
      if (o.n > 0 && sources.length === 1) {
        const flat = combos.map((c) => c[0]);
        combos = [];
        for (let k = 0; k < flat.length; k += o.n) combos.push(flat.slice(k, k + o.n));
      }
      if (o.X && sources.length === 1) combos = combos.length ? [combos.map((c) => c[0])] : [];
      if (combos.length > 20000) { ctx.err("parallel: Error: too many jobs for this sandbox (" + combos.length + ").\n"); return 255; }
      // citation notice (shown in a terminal, after several runs, until cited)
      const pdir = home(ctx) + "/.parallel";
      if (!o.cite && ctx.tty && !ctx.fs.exists(pdir + "/will-cite")) {
        try {
          ensureDir(ctx.fs, pdir);
          const runs = (parseInt(tryRead(ctx.fs, pdir + "/runs-without-willing-to-cite") || "0", 10) || 0) + 1;
          ctx.fs.write(pdir + "/runs-without-willing-to-cite", String(runs));
          if (runs >= 5) ctx.err(PAR_NOTICE);
          if (runs >= 10) ctx.err("Come on: You have run parallel " + runs + " times. Isn't it about time \nyou run 'parallel --citation' once to silence the citation notice?\n\n");
        } catch (e) { if (!(e instanceof FsError)) throw e; }
      }
      let tmpl = cmdWords.join(" ");
      const hasRepl = /\{(\d*)(\/\/|\/\.|\.|\/|#|%)?\}/.test(tmpl);
      if (o.repl) tmpl = tmpl.split(o.repl).join("{}");
      let failed = 0, seq = 0;
      for (const c of combos) {
        seq++;
        const slot = ((seq - 1) % Math.max(1, o.jobs)) + 1;
        let line;
        if (!tmpl) line = c.join(" ");
        else line = parReplace(tmpl, c, seq, slot, hasRepl || !!o.repl);
        if (o.dry) { ctx.out(line + "\n"); continue; }
        if (o.verbose) ctx.out(line + "\n");
        const res = ctx.sh.run(line);
        const tagp = o.tag ? c.join("\t") + "\t" : "";
        if (o.results) {
          // --results DIR: DIR/1/ARG1[/2/ARG2...]/{seq,stdout,stderr} instead of printing
          let d = o.results.replace(/\/+$/, "");
          c.forEach((v, k) => { d += "/" + (k + 1) + "/" + (String(v).replace(/\//g, "\\_") || "\\0"); });
          try {
            ensureDir(ctx.fs, d);
            ctx.fs.write(d + "/seq", String(seq)); // no newline, like GNU parallel
            ctx.fs.write(d + "/stdout", res.stdout || "");
            ctx.fs.write(d + "/stderr", res.stderr || "");
          } catch (e) { if (!(e instanceof FsError)) throw e; ctx.err("parallel: Error: Cannot write to " + d + ": " + e.message + "\n"); return 255; }
        } else {
          if (res.stdout) ctx.out(o.tag ? res.stdout.replace(/^(?=.)/gm, tagp) : res.stdout);
          if (res.stderr) ctx.err(o.tag ? res.stderr.replace(/^(?=.)/gm, tagp) : res.stderr);
        }
        if (res.status !== 0) failed++;
        if (o.halt) {
          const hit = o.halt.what === "fail" ? res.status !== 0 && failed >= o.halt.n : o.halt.what === "success" ? res.status === 0 && seq - failed >= o.halt.n : seq >= o.halt.n;
          if (hit) {
            if (o.halt.what === "fail") ctx.err("parallel: This job failed:\n" + line + "\n");
            return o.halt.what === "fail" ? Math.min(failed, 101) : res.status;
          }
        }
      }
      return Math.min(failed, 101);
    },
  });

  /* ---- GNU screen ---- */
  const SCREEN_DIR = "/run/screen/S-learner";
  function screenList(ctx) {
    const w = work(ctx.fs);
    return w.screens;
  }
  function screenFmt(s) { return "\t" + s.pid + "." + s.name + "\t(" + (s.attached ? "Attached" : "Detached") + ")\n"; }
  reg("screen", {
    pkg: "screen", version: "5.0.3", summary: "screen manager with VT100/ANSI terminal emulation", sim: true, ownHelp: true,
    usage: "screen [-opts] [cmd [args]]  or  screen -r [host.tty]",
    versionText: "Screen version 5.0.3 (build on 2026-11-27 00:00:00) \n",
    flags: {
      "-S": "name this session <pid>.sockname instead of <pid>.<tty>.<host>", "-ls": "list the sessions (same as -list)", "-list": "list the sessions",
      "-r": "reattach to a detached screen process", "-d": "detach the elsewhere running screen (and reattach here)", "-dm": "start the session in detached mode",
      "-X": "execute <cmd> as a screen command in the specified session (e.g. -X quit)", "-x": "attach to a not detached screen (multi display mode)",
      "-wipe": "do nothing, just clean up dead sessions", "-v": "print \"Screen version 5.0.3\"", "-R": "reattach if possible, otherwise start a new session",
    },
    description: [
      "screen keeps terminal sessions running on a computer after you disconnect. Start one with 'screen -S work', run something long, press Ctrl+A then D to detach; later 'screen -ls' lists sessions and 'screen -r work' reattaches. Inside screen, Ctrl+A C opens a new window, Ctrl+A N and Ctrl+A P switch windows, Ctrl+A ? lists the keys.",
      "This sandbox cannot attach a terminal to a session. 'screen -dmS NAME COMMAND' runs the command right away and keeps its output; 'screen -r NAME' shows that output; sessions are kept per terminal.",
    ],
    examples: [["screen -S work", "start a session named work"], ["screen -dmS backup tar czf /tmp/b.tgz data", "start a detached session running a command"], ["screen -ls", "list sessions"], ["screen -r backup", "reattach"]],
    seeAlso: ["tmux", "nohup"],
    fn(ctx) {
      const a = ctx.args;
      let name = null, list = false, resume = null, detach = false, detachedMode = false, cmd = [], xcmd = null, wipe = false, resumeFlag = false, Rflag = false;
      for (let i = 0; i < a.length; i++) {
        const x = a[i];
        if (x === "-v" || x === "-version" || x === "--version") { ctx.out(ctx.def.versionText); return 0; }
        if (x === "--help" || x === "-help") {
          ctx.out("Use: screen [-opts] [cmd [args]]\n or: screen -r [host.tty]\n\nOptions:\n-d (-r)       Detach the elsewhere running screen (and reattach here).\n" +
            "-dmS name     Start as daemon: Screen session in detached mode.\n-ls [match]   or\n-list         Do nothing, just list our SockDir [on possible match].\n" +
            "-r [session]  Reattach to a detached screen process.\n-R            Reattach if possible, otherwise start a new session.\n" +
            "-S sockname   Name this session <pid>.sockname instead of <pid>.<tty>.<host>.\n-v            Print \"Screen version 5.0.3\".\n-wipe [match] Do nothing, just clean up SockDir [on possible match].\n" +
            "-x            Attach to a not detached screen. (Multi display mode).\n-X            Execute <cmd> as a screen command in the specified session.\n");
          return 0;
        }
        if (x === "-ls" || x === "-list") { list = true; continue; }
        if (x === "-wipe") { wipe = true; continue; }
        if (x === "-S") { name = a[++i]; continue; }
        if (x === "-X") {
          xcmd = a.slice(i + 1);
          const k = xcmd.indexOf("-S");
          if (k >= 0) { name = xcmd[k + 1]; xcmd.splice(k, 2); }
          break;
        }
        if (/^-d?m?S$|^-dmS$|^-mdS$/.test(x)) { detachedMode = /m/.test(x) && /d/.test(x); name = a[++i]; continue; }
        if (x === "-dm" || x === "-md") { detachedMode = true; continue; }
        if (x === "-d" || x === "-D") { detach = true; if (a[i + 1] && a[i + 1][0] !== "-") resume = a[++i]; continue; }
        if (x === "-r" || x === "-x" || x === "-dr" || x === "-rd" || x === "-R" || x === "-DR") { resumeFlag = true; Rflag = /R/.test(x); if (a[i + 1] && a[i + 1][0] !== "-") resume = a[++i]; continue; }
        if (x[0] === "-") continue;
        cmd = a.slice(i);
        break;
      }
      const ss = screenList(ctx);
      const match = (q) => ss.filter((s) => q == null || (s.pid + "." + s.name).indexOf(q) >= 0 || s.name === q || String(s.pid) === q);
      if (list || wipe) {
        if (!ss.length) { ctx.out("No Sockets found in " + SCREEN_DIR + ".\n\n"); return 1; }
        ctx.out((ss.length === 1 ? "There is a screen on:\n" : "There are screens on:\n") + ss.map(screenFmt).join("") + ss.length + " Socket" + (ss.length === 1 ? "" : "s") + " in " + SCREEN_DIR + ".\n");
        return list ? 0 : 0;
      }
      if (xcmd) {
        const m = match(name);
        if (!m.length) { ctx.out("No screen session found.\n"); return 1; }
        if (xcmd[0] === "quit" || xcmd[0] === "kill") { const k = ss.indexOf(m[0]); ss.splice(k, 1); }
        else if (xcmd[0] === "stuff") { const res = ctx.sh.run(String(xcmd[1] || "").replace(/\\n|\r|\n/g, "\n").replace(/\n$/, "")); m[0].log += res.stdout + res.stderr; }
        return 0;
      }
      if (detach && !resumeFlag) {
        const m = match(resume || name);
        if (!m.length || m.every((s) => !s.attached)) { ctx.out("There is no screen to be detached" + (resume ? " matching " + resume : "") + ".\n"); return 1; }
        m[0].attached = false; ctx.out("[" + m[0].pid + "." + m[0].name + " detached.]\n");
        return 0;
      }
      if (resumeFlag) {
        const m = match(resume || name);
        if (!m.length) {
          if (Rflag) { resumeFlag = false; } else { ctx.out("There is no screen to be resumed" + (resume ? " matching " + resume : "") + ".\n"); return 1; }
        } else if (m.length > 1 && !(resume && m.filter((x) => x.pid + "." + x.name === resume || String(x.pid) === resume).length === 1)) {
          ctx.out("There are several suitable screens on:\n" + m.map(screenFmt).join("") + "Type \"screen [-d] -r [pid.]tty.host\" to resume one of them.\n");
          return 1;
        } else {
          if (!ctx.tty) { ctx.out("Must be connected to a terminal.\n"); return 1; }
          const s = m.length > 1 ? m.find((x) => x.pid + "." + x.name === resume || String(x.pid) === resume) : m[0];
          ctx.out(s.log);
          if (s.done) {
            ctx.out("\n[screen is terminating]\n");
            ss.splice(ss.indexOf(s), 1);
          } else {
            ctx.out("[detached from " + s.pid + "." + s.name + "]\n");
            ctx.err("(Reattached and detached again: in a real terminal you would now be inside session " + s.name + ", running '" + s.cmd + "'. Press Ctrl+A then D to detach.)\n");
          }
          return 0;
        }
      }
      // start a new session
      const w = work(ctx.fs);
      const pid = (w.pid += 37);
      const sname = name || "pts-0.gnu";
      const line = cmd.length ? cmd.map((x) => G.quotef(x)).join(" ") : (ctx.env.SHELL || "/bin/bash");
      const s = { pid, name: sname, cmd: line, log: "", attached: false, done: false };
      if (cmd.length) {
        // a shell runs on unless it was given a command with -c (or a script)
        const longRunning = /^(sleep|top|htop|watch|tail|less|more|vi|vim|nano|emacs|yes|ping|bash|sh|cat)$/.test(cmd[0]) && !(cmd[0] === "cat" && cmd.length > 1) &&
          !(/^(bash|sh)$/.test(cmd[0]) && cmd.length > 1) && !(cmd[0] === "tail" && cmd.indexOf("-f") < 0 && cmd.indexOf("-F") < 0);
        if (longRunning) s.log = "";
        else { const res = ctx.sh.run(line); s.log = res.stdout + res.stderr; s.done = true; }
      }
      ss.push(s);
      if (detachedMode) return 0;
      if (!ctx.tty) { ctx.out("Must be connected to a terminal.\n"); ss.pop(); return 1; }
      ctx.out("[detached from " + pid + "." + sname + "]\n");
      ctx.err("(Session " + pid + "." + sname + " started. In a real terminal you would now be inside it, at a fresh shell prompt" + (cmd.length ? " running " + line : "") +
        "; Ctrl+A then D detaches. This sandbox detaches it right away: list it with screen -ls, reattach with screen -r" + (sname === "pts-0.gnu" ? "" : " " + sname) + ".)\n");
      return 0;
    },
  });

  /* ---------------------------------------------------------------- */
  /* GnuPG (simulation with real hashes)                                */
  /* Keys are made-up "ed25519" keys: the fingerprint is the SHA-1 of a */
  /* v4 public-key packet built from the key material, signatures bind  */
  /* a SHA-256 digest of the data to the key, and encryption XORs the   */
  /* data with a SHA-256 keystream. Changing signed data makes --verify */
  /* fail; only a keyring holding the secret key can decrypt.           */
  /* ---------------------------------------------------------------- */
  const GPG_VERSION = "gpg (GnuPG) 2.4.9\nlibgcrypt 1.12.2-unknown\nCopyright (C) 2025 g10 Code GmbH\nLicense GNU GPL-3.0-or-later <https://gnu.org/licenses/gpl.html>\n" +
    "This is free software: you are free to change and redistribute it.\nThere is NO WARRANTY, to the extent permitted by law.\n\n";
  const GPG_ALGOS = "Supported algorithms:\nPubkey: RSA, ELG, DSA, ECDH, ECDSA, EDDSA\nCipher: IDEA, 3DES, CAST5, BLOWFISH, AES, AES192, AES256, TWOFISH,\n" +
    "        CAMELLIA128, CAMELLIA192, CAMELLIA256\nHash: SHA1, RIPEMD160, SHA256, SHA384, SHA512, SHA224\nCompression: Uncompressed, ZIP, ZLIB, BZIP2\n";
  const DAY = 86400000;
  function gpgMakeKey(uid, created, seed, opts) {
    opts = opts || {};
    const secret = sha256Bytes("gnush-secret:" + seed);
    const q = sha256Bytes("gnush-public:" + secret);
    const q2 = sha256Bytes("gnush-subkey:" + secret);
    const t = Math.floor(created / 1000);
    const body = "\x04" + u32be(t) + "\x16\x09\x2b\x06\x01\x04\x01\xda\x47\x0f\x01\x01\x07\x40" + q;
    const fpr = hexOf(sha1Bytes("\x99" + u16be(body.length) + body)).toUpperCase();
    const sbody = "\x04" + u32be(t) + "\x12\x0a\x2b\x06\x01\x04\x01\x97\x55\x01\x05\x01\x01\x07\x40" + q2;
    const sfpr = hexOf(sha1Bytes("\x99" + u16be(sbody.length) + sbody)).toUpperCase();
    return {
      fpr, keyid: fpr.slice(-16), created, expires: opts.expires || null, uids: [uid], q: hexOf(q),
      sub: { fpr: sfpr, keyid: sfpr.slice(-16), created, expires: opts.subExpires || null, q: hexOf(q2) },
      secret: opts.secret ? hexOf(secret) : null, ownertrust: opts.secret ? "ultimate" : "unknown", certs: [],
      keygrip: hexOf(sha1Bytes("grip:" + q)).toUpperCase(),
    };
  }
  // the pre-seeded key of the (sandbox) GNU Hello maintainer, and its signature on the tarball
  const HELLO_KEY = gpgMakeKey("GNU Hello Maintainer <bug-hello@gnu.org>", Date.UTC(2021, 10, 1, 12, 0, 0), "gnu-hello-maintainer", { secret: false });
  HELLO_KEY.secretSeed = "gnu-hello-maintainer";
  // the learner's own key pair, made when the sandbox "was set up"
  const LEARNER_KEY = gpgMakeKey("Learner <learner@gnu>", Date.UTC(2026, 10, 2, 10, 0, 0), "learner-at-gnu", { secret: true, expires: Date.UTC(2026, 10, 2, 10, 0, 0) + 1095 * 86400000 });
  const GPG_HOME = (ctx) => ((ctx.env && ctx.env.GNUPGHOME) || home(ctx) + "/.gnupg");
  const PUBRING = "/public-keys.d/pubring.db";
  function gpgLoad(ctx, quietCreate) {
    const fs = ctx.fs;
    const h = GPG_HOME(ctx);
    if (!fs.isDir(h)) {
      try {
        fs.mkdir(h, { parents: true, mode: 0o700 });
        fs.chmod(h, 0o700);
        fs.mkdir(h + "/public-keys.d", { mode: 0o700 });
        fs.mkdir(h + "/private-keys-v1.d", { mode: 0o700 });
        fs.write(h + "/common.conf", "use-keyboxd\n");
        const st = { keys: [JSON.parse(JSON.stringify(LEARNER_KEY)), JSON.parse(JSON.stringify(HELLO_KEY))], trustdb: true };
        fs.write(h + "/trustdb.gpg", "\x01gpg\x03\x03\x01\x05\x01\0\0\0" + u32be(Math.floor(LEARNER_KEY.created / 1000)));
        gpgSave(ctx, st);
        if (!quietCreate) ctx.err("gpg: directory '" + h + "' created\n");
      } catch (e) { if (!(e instanceof FsError)) throw e; }
    }
    const raw = tryRead(fs, h + PUBRING);
    let st = { keys: [], trustdb: false };
    if (raw) { try { st = JSON.parse(raw.slice(raw.indexOf("{"))); } catch (e) { /* damaged: start empty */ } }
    // secret parts live in private-keys-v1.d/<keygrip>.key
    for (const k of st.keys) {
      const sk = tryRead(fs, h + "/private-keys-v1.d/" + k.keygrip + ".key");
      const m = sk && /\(d #([0-9A-F]+)#\)/.exec(sk);
      k.secret = m ? m[1].toLowerCase() : null;
    }
    return st;
  }
  function gpgSave(ctx, st) {
    const fs = ctx.fs;
    const h = GPG_HOME(ctx);
    const keys = st.keys.map((k) => { const c = Object.assign({}, k); delete c.secret; return c; });
    fs.write(h + PUBRING, "SQLite format 3\0" + JSON.stringify({ keys, trustdb: st.trustdb }));
    for (const k of st.keys) {
      const p = h + "/private-keys-v1.d/" + k.keygrip + ".key";
      if (k.secret && !fs.exists(p)) {
        fs.write(p, "Created: " + new Date(k.created).toISOString().replace(/[-:]/g, "").slice(0, 15) + "\nKey: (private-key (ecc (curve Ed25519)(flags eddsa)(q #40" +
          k.q.toUpperCase() + "#)(d #" + k.secret.toUpperCase() + "#)))\n", { mode: 0o600 });
        try { fs.chmod(p, 0o600); } catch (e) { /* ignore */ }
      }
      if (!k.secret && fs.exists(p)) fs.unlink(p);
    }
  }
  function gpgFind(st, name, wantSecret) {
    if (name == null) return st.keys.filter((k) => !wantSecret || k.secret);
    let n = String(name).replace(/^0x/i, "");
    const up = n.toUpperCase().replace(/\s+/g, "");
    return st.keys.filter((k) => {
      if (wantSecret && !k.secret) return false;
      if (/^[0-9A-F]{8,40}$/.test(up) && (k.fpr.endsWith(up) || k.sub.fpr.endsWith(up))) return true;
      if (/^<.*>$/.test(n)) return k.uids.some((u) => u.indexOf(n) >= 0);
      if (n[0] === "=") return k.uids.some((u) => u === n.slice(1));
      return k.uids.some((u) => u.toLowerCase().indexOf(n.toLowerCase()) >= 0);
    });
  }
  function gpgValidity(st, k) {
    if (k.revoked) return "revoked";
    if (k.expires && k.expires < G.NOW) return "expired";
    if (k.ownertrust === "ultimate") return "ultimate";
    if (k.certs && k.certs.some((c) => { const s = st.keys.find((x) => x.fpr === c); return s && s.ownertrust === "ultimate"; })) return "full";
    return "unknown";
  }
  const VAL_PAD = { ultimate: "[ultimate]", full: "[  full  ]", marginal: "[marginal]", unknown: "[ unknown]", expired: "[ expired]", revoked: "[ revoked]" };
  function gpgListKey(st, k, o) {
    const sec = o.secret;
    const kid = o.long ? "/" + k.keyid : "";
    const exp = (e) => (e ? " [expires: " + isoDate(e) + "]" : "");
    let s = (sec ? "sec   " : "pub   ") + "ed25519" + kid + " " + isoDate(k.created) + " [SC]" + exp(k.expires) + "\n";
    s += "      " + (o.fingerprint ? k.fpr.replace(/(.{4})/g, "$1 ").replace(/^((?:\S{4} ){5})/, "$1 ").trim() : k.fpr) + "\n";
    const v = VAL_PAD[gpgValidity(st, k)];
    for (const u of k.uids) {
      s += "uid" + " ".repeat(o.long && sec ? 17 : o.long ? 17 : 11) + v + " " + u + "\n";
      if (o.sigs) {
        s += "sig" + (o.check ? "!" : " ") + "3        " + k.keyid + " " + isoDate(k.created) + "  [self-signature]\n";
        for (const c of k.certs || []) { const ck = st.keys.find((x) => x.fpr === c); s += "sig" + (o.check ? "!" : " ") + "         " + c.slice(-16) + " " + isoDate(G.NOW) + "  " + (ck ? ck.uids[0] : "[User ID not found]") + "\n"; }
      }
    }
    s += (sec ? "ssb   " : "sub   ") + "cv25519" + (o.long ? "/" + k.sub.keyid : "") + " " + isoDate(k.sub.created) + " [E]" + exp(k.sub.expires) + "\n";
    if (o.sigs) s += "sig" + (o.check ? "!" : " ") + "         " + k.keyid + " " + isoDate(k.created) + "  [self-signature]\n";
    return s + "\n";
  }
  /* ---- packets and armor ---- */
  function pkt(tag, body) {
    const n = body.length;
    let len;
    if (n < 192) len = String.fromCharCode(n);
    else if (n < 8384) { const m = n - 192; len = String.fromCharCode((m >> 8) + 192, m & 255); }
    else len = "\xff" + u32be(n);
    return String.fromCharCode(0xc0 | tag) + len + body;
  }
  function parsePackets(s) {
    const out = [];
    let i = 0;
    while (i < s.length) {
      const h = s.charCodeAt(i++);
      if (!(h & 0x80)) return null;
      let tag, len;
      if (h & 0x40) {
        tag = h & 63;
        const a = s.charCodeAt(i++);
        if (a < 192) len = a;
        else if (a < 224) { len = ((a - 192) << 8) + s.charCodeAt(i++) + 192; }
        else if (a === 255) { len = rdU32be(s, i); i += 4; }
        else return null;
      } else {
        tag = (h >> 2) & 15;
        const lt = h & 3;
        if (lt === 0) len = s.charCodeAt(i++);
        else if (lt === 1) { len = (s.charCodeAt(i) << 8) | s.charCodeAt(i + 1); i += 2; }
        else if (lt === 2) { len = rdU32be(s, i); i += 4; }
        else len = s.length - i;
      }
      if (i + len > s.length) return null;
      out.push({ tag, body: s.slice(i, i + len) });
      i += len;
    }
    return out;
  }
  function armor(type, bytes, headers) {
    const b = b64(bytes);
    let s = "-----BEGIN PGP " + type + "-----\n" + (headers || "") + "\n";
    for (let i = 0; i < b.length; i += 64) s += b.slice(i, i + 64) + "\n";
    const c = crc24(bytes);
    return s + "=" + b64(String.fromCharCode((c >> 16) & 255, (c >> 8) & 255, c & 255)) + "\n-----END PGP " + type + "-----\n";
  }
  // returns { type, bytes } or null; also handles clearsigned text
  function dearmor(text) {
    const m = /-----BEGIN PGP ([A-Z ]+)-----\r?\n([\s\S]*?)-----END PGP \1-----/.exec(text);
    if (!m) return null;
    const body = m[2].replace(/^(?:[A-Za-z-]+: .*\r?\n)*\r?\n/, "");
    const lines0 = body.split(/\r?\n/).filter((l) => l && l[0] !== "=");
    try { return { type: m[1], bytes: unb64(lines0.join("")) }; } catch (e) { return { type: m[1], bytes: "" }; }
  }
  const textCanon = (s) => asBytes(s).replace(/[ \t]+(\r?\n)/g, "$1").replace(/\r?\n/g, "\r\n");
  function sigMake(key, secretHex, dataBytes, created, cls) {
    const digest = sha256Bytes(dataBytes + "\x04" + String.fromCharCode(cls) + u32be(Math.floor(created / 1000)));
    const tag = sha256Bytes(unhex(key.q) + digest + "gnush-sig");
    void secretHex;
    const body = "\x04" + String.fromCharCode(cls) + "\x16\x08" + u32be(Math.floor(created / 1000)) + unhex(key.keyid) + unhex(key.fpr) + digest.slice(0, 2) + tag;
    return pkt(2, body);
  }
  function sigParse(body) {
    if (body.length < 4 + 4 + 8 + 20 + 2 + 32 || body.charCodeAt(0) !== 4) return null;
    return { cls: body.charCodeAt(1), created: rdU32be(body, 4) * 1000, keyid: hexOf(body.slice(8, 16)).toUpperCase(), fpr: hexOf(body.slice(16, 36)).toUpperCase(), left: body.slice(36, 38), tag: body.slice(38, 70) };
  }
  function sigCheck(key, sig, dataBytes) {
    const digest = sha256Bytes(dataBytes + "\x04" + String.fromCharCode(sig.cls) + u32be(Math.floor(sig.created / 1000)));
    return sha256Bytes(unhex(key.q) + digest + "gnush-sig") === sig.tag;
  }
  function keystream(seed, n) { return prngBytes(seed, n); }
  function xorBytes(a, k) { let o = ""; for (let i = 0; i < a.length; i++) o += String.fromCharCode(a.charCodeAt(i) ^ k.charCodeAt(i)); return o; }
  function exportKey(k, secret) {
    const t = u32be(Math.floor(k.created / 1000));
    let s = pkt(secret ? 5 : 6, "\x04" + t + "\x16\x09\x2b\x06\x01\x04\x01\xda\x47\x0f\x01\x01\x07\x40" + unhex(k.q) + (secret ? "\x00" + unhex(k.secret) : ""));
    for (const u of k.uids) s += pkt(13, toBytes(u));
    s += pkt(14, "\x04" + u32be(Math.floor(k.sub.created / 1000)) + "\x12\x0a\x2b\x06\x01\x04\x01\x97\x55\x01\x05\x01\x01\x07\x40" + unhex(k.sub.q));
    s += pkt(2, "\x04\x13\x16\x08" + t + unhex(k.keyid) + unhex(k.fpr) + "\x00\x00" + sha256Bytes(unhex(k.q) + "self" + (k.expires || "")).slice(0, 32) + (k.expires ? "E" + u32be(Math.floor(k.expires / 1000)) : ""));
    return s;
  }
  function importKeys(bytes) {
    const ps = parsePackets(bytes);
    if (!ps) return null;
    const keys = [];
    let cur = null;
    for (const p of ps) {
      if (p.tag === 6 || p.tag === 5) {
        const created = rdU32be(p.body, 1) * 1000;
        const q = p.body.slice(19, 51);
        const body = "\x04" + p.body.slice(1, 5) + "\x16\x09\x2b\x06\x01\x04\x01\xda\x47\x0f\x01\x01\x07\x40" + q;
        const fpr = hexOf(sha1Bytes("\x99" + u16be(body.length) + body)).toUpperCase();
        cur = { fpr, keyid: fpr.slice(-16), created, expires: null, uids: [], q: hexOf(q), sub: null, secret: p.tag === 5 ? hexOf(p.body.slice(52, 84)) : null,
          ownertrust: "unknown", certs: [], keygrip: hexOf(sha1Bytes("grip:" + q)).toUpperCase() };
        keys.push(cur);
      } else if (p.tag === 13 && cur) cur.uids.push(G.bytesToUtf8(p.body));
      else if (p.tag === 14 && cur) {
        const q2 = p.body.slice(-32);
        const sbody = "\x04" + p.body.slice(1, 5) + "\x12\x0a\x2b\x06\x01\x04\x01\x97\x55\x01\x05\x01\x01\x07\x40" + q2;
        const sfpr = hexOf(sha1Bytes("\x99" + u16be(sbody.length) + sbody)).toUpperCase();
        cur.sub = { fpr: sfpr, keyid: sfpr.slice(-16), created: rdU32be(p.body, 1) * 1000, expires: null, q: hexOf(q2) };
      } else if (p.tag === 2 && cur && p.body.charCodeAt(1) === 0x13) {
        const e = p.body.indexOf("E", 70);
        if (e === 70) cur.expires = rdU32be(p.body, 71) * 1000;
      }
    }
    return keys.filter((k) => k.sub && k.uids.length);
  }
  // signature on the sandbox hello-2.12 tarball (used by the virtual web)
  function helloSignature(data) {
    return sigMake(HELLO_KEY, null, data, Date.UTC(2022, 2, 20, 12, 0, 0), 0);
  }
  /* ---- the gpg program ---- */
  const GPG_FLAGS = {
    "--quick-generate-key": "generate a new key pair quickly: --quick-gen-key 'Name <email>'", "--quick-gen-key": "generate a new key pair quickly",
    "--generate-key": "generate a new key pair (asks for name and email)", "--gen-key": "generate a new key pair (asks for name and email)",
    "--full-generate-key": "full featured key pair generation", "-k": "list keys", "--list-keys": "list keys", "--list-public-keys": "list keys",
    "-K": "list secret keys", "--list-secret-keys": "list secret keys", "--list-signatures": "list keys and signatures", "--list-sigs": "list keys and signatures",
    "--check-signatures": "list and check key signatures", "--check-sigs": "list and check key signatures", "--fingerprint": "list keys and fingerprints",
    "-s": "make a signature", "--sign": "make a signature", "--clear-sign": "make a clear text signature", "--clearsign": "make a clear text signature",
    "-b": "make a detached signature", "--detach-sign": "make a detached signature", "-e": "encrypt data", "--encrypt": "encrypt data",
    "-c": "encryption only with symmetric cipher", "--symmetric": "encryption only with symmetric cipher", "-d": "decrypt data (default)", "--decrypt": "decrypt data (default)",
    "--verify": "verify a signature", "--import": "import/merge keys", "--export": "export keys", "--export-secret-keys": "export secret keys",
    "--delete-keys": "remove keys from the public keyring", "--delete-key": "remove keys from the public keyring", "--delete-secret-keys": "remove keys from the secret keyring",
    "--edit-key": "sign or edit a key (commands: trust, sign, lsign, fpr, list, quit, save)", "--sign-key": "sign a key", "--lsign-key": "sign a key locally",
    "--recv-keys": "import keys from a keyserver", "--send-keys": "export keys to a keyserver", "--search-keys": "search for keys on a keyserver",
    "--print-md": "print message digests (MD5, SHA1, SHA256)", "-a": "create ASCII armored output", "--armor": "create ASCII armored output",
    "-r": "encrypt for USER-ID", "--recipient": "encrypt for USER-ID", "-u": "use USER-ID to sign or decrypt", "--local-user": "use USER-ID to sign or decrypt",
    "-o": "write output to FILE", "--output": "write output to FILE", "--batch": "never ask questions", "--yes": "assume \"yes\" on most questions",
    "--passphrase": "use STRING as the passphrase (with --batch)", "--passphrase-file": "read the passphrase from FILE", "--pinentry-mode": "set the pinentry mode (loopback)",
    "--keyid-format": "select how to display key IDs (long, short, 0xlong)", "--homedir": "set the name of the home directory", "-v": "verbose", "-q": "be somewhat more quiet",
    "--version": "show the version and supported algorithms",
  };
  function gpgRun(ctx, prog) {
    const a = ctx.args;
    const o = { armor: false, out: null, recipients: [], locals: [], batch: false, yes: false, passphrase: null, long: false, quiet: false, verbose: false };
    let cmd = null;
    const rest = [];
    const cmdMap = { "-k": "list", "--list-keys": "list", "--list-public-keys": "list", "-K": "listsec", "--list-secret-keys": "listsec", "--list-sigs": "sigs", "--list-signatures": "sigs",
      "--check-sigs": "checksigs", "--check-signatures": "checksigs", "--fingerprint": "fpr", "-s": "sign", "--sign": "sign", "--clearsign": "clearsign", "--clear-sign": "clearsign",
      "-b": "detach", "--detach-sign": "detach", "-e": "encrypt", "--encrypt": "encrypt", "-c": "symmetric", "--symmetric": "symmetric", "-d": "decrypt", "--decrypt": "decrypt",
      "--verify": "verify", "--import": "import", "--export": "export", "--export-secret-keys": "exportsec", "--delete-keys": "delete", "--delete-key": "delete",
      "--delete-secret-keys": "deletesec", "--delete-secret-and-public-key": "deleteboth", "--edit-key": "edit", "--sign-key": "signkey", "--lsign-key": "lsignkey", "--recv-keys": "recv", "--receive-keys": "recv",
      "--send-keys": "send", "--search-keys": "search", "--print-md": "printmd", "--quick-gen-key": "quickgen", "--quick-generate-key": "quickgen", "--gen-key": "genkey",
      "--generate-key": "genkey", "--full-generate-key": "genkey", "--full-gen-key": "genkey", "--version": "version", "--help": "help", "-h": "help", "--list-config": "listconfig" };
    for (let i = 0; i < a.length; i++) {
      const x = a[i];
      let m;
      if (cmdMap[x]) {
        const c = cmdMap[x];
        if (cmd && cmd !== c && !((cmd === "sign" && c === "encrypt") || (cmd === "encrypt" && c === "sign") || (cmd === "list" && c === "fpr") || (cmd === "fpr" && c === "list") || (cmd === "fpr" && c === "fpr"))) {
          ctx.err(prog + ": conflicting commands\n"); return 2;
        }
        if (cmd === "encrypt" && c === "sign") cmd = "signencrypt";
        else if (cmd === "sign" && c === "encrypt") cmd = "signencrypt";
        else if (!(cmd === "list" && c === "fpr")) cmd = cmd === "fpr" && c === "list" ? "fpr" : c;
        continue;
      }
      if (/^-[a-zA-Z]{2,}$/.test(x) && x.slice(1).split("").every((c) => "absecdkKvqo".indexOf(c) >= 0 || c === "r" || c === "u")) {
        // bundled short options like -ae, -sa, -bao
        const exp = x.slice(1).split("").map((c) => "-" + c);
        a.splice(i, 1, ...exp);
        i--;
        continue;
      }
      if (x === "-a" || x === "--armor" || x === "--armour") { o.armor = true; continue; }
      if (x === "-o" || x === "--output") { o.out = a[++i]; continue; }
      if ((m = /^--output=(.*)$/.exec(x))) { o.out = m[1]; continue; }
      if (x === "-r" || x === "--recipient" || x === "--hidden-recipient" || x === "-R") { o.recipients.push(a[++i]); continue; }
      if (x === "-u" || x === "--local-user" || x === "--default-key") { o.locals.push(a[++i]); continue; }
      if (x === "--batch" || x === "--no-tty") { o.batch = true; continue; }
      if (x === "--yes") { o.yes = true; continue; }
      if (x === "--passphrase") { o.passphrase = a[++i]; continue; }
      if ((m = /^--passphrase=(.*)$/.exec(x))) { o.passphrase = m[1]; continue; }
      if (x === "--passphrase-file") { const f = a[++i]; const t = tryRead(ctx.fs, f); if (t == null) { ctx.err(prog + ": can't open '" + f + "': No such file or directory\n"); return 2; } o.passphrase = t.split("\n")[0]; continue; }
      if (x === "--pinentry-mode" || x === "--keyserver" || x === "--digest-algo" || x === "--cipher-algo" || x === "--trust-model" || x === "--status-fd" || x === "--compress-algo") { i++; continue; }
      if (x === "--keyid-format") { o.long = /long/.test(a[++i] || ""); continue; }
      if ((m = /^--keyid-format=(.*)$/.exec(x))) { o.long = /long/.test(m[1]); continue; }
      if (x === "--homedir") { ctx.env.GNUPGHOME = a[++i]; continue; }
      if (x === "-q" || x === "--quiet") { o.quiet = true; continue; }
      if (x === "-v" || x === "--verbose") { o.verbose = true; continue; }
      if (/^--(no-|with-|always-trust|textmode|no-armor|ignore-time-conflict|pinentry-mode=|keyserver=|trust-model=|status-fd=|personal|expert|no-permission-warning|use-agent|quick|default-recipient-self|throw-keyids|compress-level|z$)/.test(x)) continue;
      if (x === "--") { rest.push(...a.slice(i + 1)); break; }
      if (x[0] === "-" && x.length > 1) { ctx.err(prog + ": invalid option \"" + x + "\"\n"); return 2; }
      rest.push(x);
    }
    if (cmd === "version") { ctx.out(GPG_VERSION + "Home: " + GPG_HOME(ctx) + "\n" + GPG_ALGOS); return 0; }
    if (cmd === "help") {
      ctx.out(GPG_VERSION + "Home: " + GPG_HOME(ctx) + "\n" + GPG_ALGOS + "\nSyntax: gpg [options] [files]\nSign, check, encrypt or decrypt\nDefault operation depends on the input data\n\nCommands:\n \n" +
        Object.entries(GPG_FLAGS).filter(([k]) => k.startsWith("--") && !/^--(armor|recipient|local-user|output|batch|yes|passphrase|pinentry|keyid|homedir|version)/.test(k)).map(([k, v]) => " " + rpad(k, 26) + v + "\n").join("") +
        "\nOptions:\n \n -a, --armor                create ascii armored output\n -r, --recipient USER-ID    encrypt for USER-ID\n -u, --local-user USER-ID   use USER-ID to sign or decrypt\n" +
        " -o, --output FILE          write output to FILE\n -v, --verbose              verbose\n --batch                    never ask questions\n --yes                      assume \"yes\" on most questions\n\n" +
        "(See the man page for a complete listing of all commands and options)\n\nExamples:\n\n -se -r Bob [file]          sign and encrypt for user Bob\n" +
        " --clear-sign [file]        make a clear text signature\n --detach-sign [file]       make a detached signature\n --list-keys [names]        show keys\n --fingerprint [names]      show fingerprints\n\n" +
        "Please report bugs to <https://bugs.gnupg.org>.\n");
      return 0;
    }
    const fs = ctx.fs;
    const H = GPG_HOME(ctx);
    if (cmd === "printmd") {
      const algo = (rest[0] || "").toUpperCase();
      const files = rest.slice(1);
      const f = { MD5: (s) => md5(s), SHA1: (s) => sha1(s), SHA256: (s) => sha256(s) }[algo];
      if (!f) { ctx.err(prog + ": invalid hash algorithm '" + rest[0] + "'\n"); return 2; }
      for (const fn of files.length ? files : ["-"]) {
        const t = fn === "-" ? ctx.stdin : tryRead(fs, fn);
        if (t == null) { ctx.err(prog + ": can't open '" + fn + "': No such file or directory\n"); continue; }
        const hx = f(asBytes(t)).toUpperCase();
        const name = fn === "-" ? "" : fn + ": ";
        if (algo === "MD5") ctx.out(name + hx.match(/../g).map((x, k) => (k === 8 ? " " : "") + x).join(" ") + "\n");
        else if (algo === "SHA1") ctx.out(name + hx.match(/.{4}/g).map((x, k) => (k === 5 ? " " : "") + x).join(" ") + "\n");
        else {
          // groups of 8 hex digits, wrapped (under the name) before a line would pass 79 columns
          let s = name, col = name.length, first = true;
          for (const g of hx.match(/.{8}/g)) {
            if (!first && col + 9 > 79) { s += "\n" + " ".repeat(name.length); col = name.length; first = true; }
            s += (first ? "" : " ") + g; col += (first ? 0 : 1) + 8; first = false;
          }
          ctx.out(s + "\n");
        }
      }
      return 0;
    }
    const st = gpgLoad(ctx);
    const save = () => gpgSave(ctx, st);
    const now = ctx.now();
    const writeOut = (data, defName, isText) => {
      let target = o.out;
      if (target == null) target = defName;
      if (target == null || target === "-") { ctx.out(isText ? data : data); return true; }
      if (fs.exists(target) && !o.yes) {
        if (o.batch) { ctx.err(prog + ": signal: File '" + target + "' exists. Overwrite? (y/N) \n" + prog + ": Sorry, we are in batchmode - can't get input\n"); return false; }
        const ans = readLn(ctx);
        ctx.err("File '" + target + "' exists. Overwrite? (y/N) ");
        if (!ans || !/^y/i.test(ans)) { ctx.err("\nEnter new filename: \n" + prog + ": signing failed: File exists\n"); return false; }
      }
      try { fs.write(target, data); } catch (e) { if (!(e instanceof FsError)) throw e; ctx.err(prog + ": can't create '" + target + "': " + e.message + "\n"); return false; }
      return true;
    };
    const readIn = (f) => {
      if (f == null || f === "-") return ctx.stdin;
      const t = tryRead(fs, f);
      if (t == null) { ctx.err(prog + ": can't open '" + f + "': No such file or directory\n"); return null; }
      return t;
    };
    const signer = () => {
      const cands = o.locals.length ? gpgFind(st, o.locals[0], true) : st.keys.filter((k) => k.secret);
      return cands[0] || null;
    };
    const uidQ = (k) => "\"" + k.uids[0] + "\"";
    const announceVerify = (key, sig, good) => {
      ctx.err(prog + ": Signature made " + cTime(sig.created) + " UTC\n" + prog + ":                using EDDSA key " + sig.fpr + "\n");
      if (!key) { ctx.err(prog + ": Can't check signature: No public key\n"); return 2; }
      const v = gpgValidity(st, key);
      if (!good) { ctx.err(prog + ": BAD signature from " + uidQ(key) + " [" + v + "]\n"); return 1; }
      ctx.err(prog + ": Good signature from " + uidQ(key) + " [" + v + "]\n");
      for (const u of key.uids.slice(1)) ctx.err(prog + ":                 aka \"" + u + "\" [" + v + "]\n");
      if (v === "unknown") {
        ctx.err(prog + ": WARNING: This key is not certified with a trusted signature!\n" + prog + ":          There is no indication that the signature belongs to the owner.\n" +
          "Primary key fingerprint: " + key.fpr.replace(/(.{4})/g, "$1 ").replace(/^((?:\S{4} ){5})/, "$1 ").trim() + "\n");
      }
      return 0;
    };
    const keyOfSig = (sig) => st.keys.find((k) => k.fpr === sig.fpr) || null;
    const dataOf = (t) => asBytes(t);
    switch (cmd) {
      case "list": case "listsec": case "sigs": case "checksigs": case "fpr": {
        const sec = cmd === "listsec";
        let keys;
        if (rest.length) {
          keys = [];
          for (const n of rest) {
            const f = gpgFind(st, n, sec);
            if (!f.length) { ctx.err(prog + ": error reading key: " + (sec ? "No secret key" : "No public key") + "\n"); return 2; }
            for (const k of f) if (keys.indexOf(k) < 0) keys.push(k);
          }
        } else keys = st.keys.filter((k) => !sec || k.secret);
        if (!keys.length) return 0;
        let s = rest.length ? "" : "[keyboxd]\n---------\n";
        for (const k of keys) s += gpgListKey(st, k, { secret: sec, long: o.long, fingerprint: cmd === "fpr", sigs: cmd === "sigs" || cmd === "checksigs", check: cmd === "checksigs" });
        ctx.out(s);
        if (cmd === "checksigs") { const n = keys.reduce((x, k) => x + 2 + (k.certs || []).length, 0); ctx.err(prog + ": " + n + " good signatures\n"); }
        return 0;
      }
      case "quickgen": case "genkey": {
        let uid = rest[0];
        if (cmd === "genkey") {
          ctx.out("gpg (GnuPG) 2.4.9; Copyright (C) 2025 g10 Code GmbH\nThis is free software: you are free to change and redistribute it.\nThere is NO WARRANTY, to the extent permitted by law.\n\n" +
            "Note: Use \"gpg --full-generate-key\" for a full featured key generation dialog.\n\nGnuPG needs to construct a user ID to identify your key.\n\n");
          const rl = () => (readLn(ctx));
          ctx.out("Real name: ");
          const nm = rl();
          if (nm == null) { ctx.out("\n"); ctx.err(prog + ": Sorry, no terminal at all requested - can't get input\n(In this sandbox, give the answers on standard input, e.g. printf 'Ana Learner\\nana@example.org\\nO\\n' | gpg --gen-key, or use gpg --quick-gen-key 'Ana Learner <ana@example.org>'.)\n"); return 2; }
          ctx.out(nm.replace(/\n$/, "") + "\nEmail address: ");
          const em = (rl() || "").replace(/\n$/, "");
          ctx.out(em + "\nYou selected this USER-ID:\n    \"" + nm.replace(/\n$/, "") + (em ? " <" + em + ">" : "") + "\"\n\nChange (N)ame, (E)mail, or (O)kay/(Q)uit? ");
          const ok = (rl() || "o").trim();
          ctx.out(ok + "\n");
          if (/^q/i.test(ok)) return 2;
          uid = nm.replace(/\n$/, "") + (em ? " <" + em + ">" : "");
          ctx.out("We need to generate a lot of random bytes. It is a good idea to perform\nsome other action (type on the keyboard, move the mouse, utilize the\n" +
            "disks) during the prime generation; this gives the random number\ngenerator a better chance to gain enough entropy.\n");
        }
        if (!uid) { ctx.err("usage: gpg [options] --quick-generate-key user-id [algo [usage [expire]]]\n"); return 2; }
        if (gpgFind(st, "=" + uid).length && !o.yes) {
          if (cmd === "quickgen") { ctx.err(prog + ": A key for \"" + uid + "\" already exists\n" + prog + ": Create anyway? (y/N) " + prog + ": Key generation canceled.\n"); return 2; }
        }
        const expArg = rest[3];
        const expires = expArg === "never" || expArg === "none" || expArg === "0" ? null : now + 1095 * DAY;
        const k = gpgMakeKey(uid, now, uid + ":" + now + ":" + st.keys.length, { secret: true, expires, subExpires: cmd === "genkey" ? expires : null });
        st.keys.push(k);
        if (!st.trustdb) { ctx.err(prog + ": " + H + "/trustdb.gpg: trustdb created\n"); st.trustdb = true; fs.write(H + "/trustdb.gpg", "\x01gpg\x03\x03\x01\x05\x01\0\0\0" + u32be(Math.floor(now / 1000))); }
        ctx.err(prog + ": key " + k.keyid + " marked as ultimately trusted\n");
        if (!fs.isDir(H + "/openpgp-revocs.d")) { fs.mkdir(H + "/openpgp-revocs.d", { mode: 0o700 }); ctx.err(prog + ": directory '" + H + "/openpgp-revocs.d' created\n"); }
        fs.write(H + "/openpgp-revocs.d/" + k.fpr + ".rev", "This is a revocation certificate for the OpenPGP key:\n\npub   ed25519 " + isoDate(now) + " [SC]\n      " + k.fpr + "\nuid          " + uid +
          "\n\nA revocation certificate is a kind of \"kill switch\" to publicly\ndeclare that a key shall not anymore be used.  It is not possible\nto retract such a revocation certificate once it has been published.\n\n" +
          armor("PUBLIC KEY BLOCK", pkt(2, "\x04\x20\x16\x08" + u32be(Math.floor(now / 1000)) + unhex(k.keyid) + unhex(k.fpr)), "Comment: This is a revocation certificate\n").replace(/^-/m, ":-"));
        ctx.err(prog + ": revocation certificate stored as '" + H + "/openpgp-revocs.d/" + k.fpr + ".rev'\n");
        save();
        if (!o.batch) ctx.out("public and secret key created and signed.\n\n" + gpgListKey(st, k, {}).replace(/^uid {11}\[ultimate\] /m, "uid                      "));
        return 0;
      }
      case "sign": case "clearsign": case "detach": {
        const key = signer();
        if (!key) { ctx.err(prog + ": no default secret key: No secret key\n" + prog + ": signing failed: No secret key\n"); return 2; }
        const f = rest[0];
        const t = readIn(f);
        if (t == null) return 2;
        if (cmd === "clearsign") {
          const text = t.replace(/\n$/, "");
          const sig = sigMake(key, key.secret, textCanon(text), now, 1);
          const body = text.split("\n").map((l) => (/^-/.test(l) ? "- " + l : l)).join("\n");
          const out = "-----BEGIN PGP SIGNED MESSAGE-----\nHash: SHA256\n\n" + body + "\n" + armor("SIGNATURE", sig);
          return writeOut(out, f && f !== "-" ? f + ".asc" : null, true) ? 0 : 2;
        }
        const data = dataOf(t);
        const sig = sigMake(key, key.secret, data, now, 0);
        if (cmd === "detach") {
          return writeOut(o.armor ? armor("SIGNATURE", sig) : sig, f && f !== "-" ? f + (o.armor ? ".asc" : ".sig") : null) ? 0 : 2;
        }
        const name = f && f !== "-" ? f.replace(/.*\//, "") : "";
        const lit = pkt(11, "b" + String.fromCharCode(name.length) + name + u32be(Math.floor(now / 1000)) + data);
        const msg = lit + sig;
        return writeOut(o.armor ? armor("MESSAGE", msg) : msg, f && f !== "-" ? f + (o.armor ? ".asc" : ".gpg") : null) ? 0 : 2;
      }
      case "encrypt": case "signencrypt": case "symmetric": {
        const f = rest[0];
        const t = readIn(f);
        if (t == null) return 2;
        let plain = dataOf(t);
        if (cmd === "signencrypt") {
          const key = signer();
          if (!key) { ctx.err(prog + ": no default secret key: No secret key\n"); return 2; }
          const name = f && f !== "-" ? f.replace(/.*\//, "") : "";
          plain = pkt(11, "b" + String.fromCharCode(name.length) + name + u32be(Math.floor(now / 1000)) + plain) + sigMake(key, key.secret, plain, now, 0);
        } else {
          const name = f && f !== "-" ? f.replace(/.*\//, "") : "";
          plain = pkt(11, "b" + String.fromCharCode(name.length) + name + u32be(Math.floor(now / 1000)) + plain);
        }
        const nonce = sha256Bytes("nonce:" + now + ":" + plain.length + ":" + Math.random()).slice(0, 16);
        let head = "", seed;
        if (cmd === "symmetric") {
          if (o.passphrase == null) {
            ctx.err(prog + ": problem with the agent: No pinentry\n" + prog + ": error creating passphrase: Operation cancelled\n" + prog + ": symmetric encryption of '" + (f || "[stdin]") + "' failed: Operation cancelled\n" +
              "(In this sandbox there is no pinentry window to type a passphrase into: use gpg --batch --passphrase WORD -c FILE.)\n");
            return 2;
          }
          head = pkt(3, "\x04\x09\x03\x08" + nonce.slice(0, 8));
          seed = "sym:" + o.passphrase + ":" + hexOf(nonce.slice(0, 8));
        } else {
          if (!o.recipients.length) {
            ctx.err("You did not specify a user ID. (you may use \"-r\")\n\n" + prog + ": no valid addressees\n" + prog + ": " + (f || "[stdin]") + ": encryption failed: No user ID\n");
            return 2;
          }
          for (const rcp of o.recipients) {
            const k = gpgFind(st, rcp)[0];
            if (!k) { ctx.err(prog + ": " + rcp + ": skipped: No public key\n" + prog + ": " + (f || "[stdin]") + ": encryption failed: No public key\n"); return 2; }
            if (gpgValidity(st, k) === "unknown" && !o.batch) {
              ctx.err(prog + ": " + k.sub.keyid + ": There is no assurance this key belongs to the named user\n");
            }
            // the session seed is wrapped for each recipient (simulated: tied to the subkey)
            head += pkt(1, "\x03" + unhex(k.sub.keyid) + "\x12" + nonce);
          }
          seed = "pk:" + hexOf(nonce);
        }
        const mdc = sha256Bytes(plain).slice(0, 20);
        const ct = xorBytes(plain + mdc, keystream(seed, plain.length + 20));
        const msg = head + pkt(18, "\x01" + ct);
        return writeOut(o.armor ? armor("MESSAGE", msg) : msg, f && f !== "-" ? f + (o.armor ? ".asc" : ".gpg") : null) ? 0 : 2;
      }
      case "decrypt": case "verify": case null: {
        const f = rest[0];
        let t;
        if (f == null || f === "-") t = ctx.stdin;
        else {
          t = tryRead(fs, f);
          if (t == null) {
            ctx.err(prog + ": can't open '" + f + "': No such file or directory\n");
            if (cmd === "verify") ctx.err(prog + ": verify signatures failed: No such file or directory\n");
            else ctx.err(prog + ": decrypt_message failed: No such file or directory\n");
            return 2;
          }
        }
        // clearsigned text
        const cs = /-----BEGIN PGP SIGNED MESSAGE-----\r?\n((?:[A-Za-z]+: .*\r?\n)*)\r?\n([\s\S]*?)\r?\n(-----BEGIN PGP SIGNATURE-----[\s\S]*?-----END PGP SIGNATURE-----)/.exec(t);
        if (cs) {
          const text = cs[2].split("\n").map((l) => l.replace(/^- /, "")).join("\n");
          const ar = dearmor(cs[3]);
          const ps = ar && parsePackets(ar.bytes);
          const sig = ps && ps[0] && ps[0].tag === 2 ? sigParse(ps[0].body) : null;
          if (!sig) { ctx.err(prog + ": no valid OpenPGP data found.\n" + prog + ": the signature could not be verified.\n"); return 2; }
          if (cmd !== "verify") writeOut(text + "\n", null, true);
          const key = keyOfSig(sig);
          const stc = announceVerify(key, sig, key && sigCheck(key, sig, textCanon(text)));
          if (cmd === "verify" && f && /\.asc$/.test(f) && fs.exists(f.replace(/\.asc$/, "")) && stc === 0) ctx.err(prog + ": WARNING: not a detached signature; file '" + f.replace(/\.asc$/, "") + "' was NOT verified!\n");
          return stc;
        }
        let bytes = asBytes(t);
        const ar = dearmor(t);
        if (ar) bytes = ar.bytes;
        let ps = parsePackets(bytes);
        if (!ps || !ps.length) { ctx.err(prog + ": no valid OpenPGP data found.\n" + (cmd === "verify" ? prog + ": the signature could not be verified.\nPlease remember that the signature file (.sig or .asc)\nshould be the first file given on the command line.\n" : prog + ": decrypt_message failed: Unknown system error\n")); return 2; }
        // keys given to --decrypt / --verify by mistake
        if (ps[0].tag === 6 || ps[0].tag === 5) { ctx.err(prog + ": no signed data\n" + prog + ": can't hash datafile: No data\n"); return 2; }
        // encrypted message?
        if (ps.some((p) => p.tag === 18)) {
          if (cmd === "verify") { ctx.err(prog + ": verify signatures failed: Unexpected error\n"); return 2; }
          const enc = ps.find((p) => p.tag === 18).body.slice(1);
          let seed = null;
          const sk = ps.find((p) => p.tag === 3);
          if (sk) {
            ctx.err(prog + ": AES256.CFB encrypted data\n");
            if (o.passphrase == null) { ctx.err(prog + ": problem with the agent: No pinentry\n" + prog + ": encrypted with 1 passphrase\n" + prog + ": decryption failed: No secret key\n(In this sandbox there is no pinentry window: add --batch --passphrase WORD.)\n"); return 2; }
            ctx.err(prog + ": encrypted with 1 passphrase\n");
            seed = "sym:" + o.passphrase + ":" + hexOf(sk.body.slice(4, 12));
          } else {
            const pks = ps.filter((p) => p.tag === 1);
            let found = null;
            for (const p of pks) {
              const kid = hexOf(p.body.slice(1, 9)).toUpperCase();
              const k = st.keys.find((x) => x.sub && x.sub.keyid === kid);
              ctx.err(prog + ": encrypted with cv25519 key, ID " + kid + ", created " + (k ? isoDate(k.sub.created) : "?") + "\n      " + (k ? "\"" + k.uids[0] + "\"" : "") + "\n");
              if (k && k.secret && !found) found = { k, nonce: p.body.slice(10, 26) };
            }
            if (!found) { ctx.err(prog + ": decryption failed: No secret key\n"); return 2; }
            seed = "pk:" + hexOf(found.nonce);
          }
          const dec = xorBytes(enc, keystream(seed, enc.length));
          const plain = dec.slice(0, -20), mdc = dec.slice(-20);
          if (sha256Bytes(plain).slice(0, 20) !== mdc) {
            if (sk) { ctx.err(prog + ": decryption failed: Bad session key\n"); return 2; }
            ctx.err(prog + ": WARNING: encrypted message has been manipulated!\n" + prog + ": decryption failed: Bad signature\n"); return 2;
          }
          ps = parsePackets(plain) || [];
        }
        const lit = ps.find((p) => p.tag === 11);
        const sigP = ps.find((p) => p.tag === 2);
        if (lit) {
          const nl = lit.body.charCodeAt(1);
          const data = lit.body.slice(6 + nl);
          if (cmd !== "verify") {
            if (!writeOut(storeBytes(data), null, true)) return 2;
          }
          if (sigP) {
            const sig = sigParse(sigP.body);
            const key = sig && keyOfSig(sig);
            return announceVerify(key, sig, key && sigCheck(key, sig, data));
          }
          return 0;
        }
        if (sigP) {
          // detached signature: data file is the 2nd argument, or the name without .sig/.asc
          const sig = sigParse(sigP.body);
          if (!sig) { ctx.err(prog + ": invalid signature packet\n"); return 2; }
          let df = rest[1];
          if (df == null) {
            if (f && /\.(sig|asc)$/.test(f) && fs.exists(f.replace(/\.(sig|asc)$/, ""))) { df = f.replace(/\.(sig|asc)$/, ""); ctx.err(prog + ": assuming signed data in '" + df + "'\n"); }
            else { ctx.err(prog + ": no signed data\n" + prog + ": can't hash datafile: No data\n"); return 2; }
          }
          const d = df === "-" ? ctx.stdin : tryRead(fs, df);
          if (d == null) { ctx.err(prog + ": can't open signed data '" + df + "'\n" + prog + ": can't hash datafile: No such file or directory\n"); return 2; }
          const key = keyOfSig(sig);
          const bytesD = sig.cls === 1 ? textCanon(d) : dataOf(d);
          return announceVerify(key, sig, key && sigCheck(key, sig, bytesD));
        }
        ctx.err(prog + ": no signed data\n");
        return 2;
      }
      case "import": {
        const files = rest.length ? rest : ["-"];
        let processed = 0, imported = 0, unchanged = 0, secretRead = 0;
        for (const f of files) {
          const t = f === "-" ? ctx.stdin : tryRead(fs, f);
          if (t == null) { ctx.err(prog + ": can't open '" + f + "': No such file or directory\n"); continue; }
          let bytes = asBytes(t);
          const blocks = [];
          const re = /-----BEGIN PGP (?:PUBLIC|PRIVATE) KEY BLOCK-----[\s\S]*?-----END PGP (?:PUBLIC|PRIVATE) KEY BLOCK-----/g;
          let m;
          while ((m = re.exec(t))) { const d = dearmor(m[0]); if (d) blocks.push(d.bytes); }
          if (!blocks.length) blocks.push(bytes);
          for (const b of blocks) {
            const ks = importKeys(b);
            if (!ks || !ks.length) { ctx.err(prog + ": no valid OpenPGP data found.\n"); continue; }
            for (const k of ks) {
              processed++;
              const ex = st.keys.find((x) => x.fpr === k.fpr);
              if (ex) {
                if (k.secret && !ex.secret) { ex.secret = k.secret; secretRead++; ctx.err(prog + ": key " + k.keyid + ": secret key imported\n"); }
                else { unchanged++; ctx.err(prog + ": key " + k.keyid + ": \"" + k.uids[0] + "\" not changed\n"); }
                continue;
              }
              st.keys.push(k);
              imported++;
              ctx.err(prog + ": key " + k.keyid + ": public key \"" + k.uids[0] + "\" imported\n");
              if (k.secret) { secretRead++; ctx.err(prog + ": key " + k.keyid + ": secret key imported\n"); }
            }
          }
        }
        save();
        ctx.err(prog + ": Total number processed: " + processed + "\n" + (imported ? prog + ":               imported: " + imported + "\n" : "") + (unchanged ? prog + ":              unchanged: " + unchanged + "\n" : "") +
          (secretRead ? prog + ":       secret keys read: " + secretRead + "\n" + prog + ":   secret keys imported: " + secretRead + "\n" : ""));
        return processed ? 0 : 2;
      }
      case "export": case "exportsec": {
        const sec = cmd === "exportsec";
        let keys = rest.length ? [].concat(...rest.map((n) => gpgFind(st, n, sec))) : st.keys.filter((k) => !sec || k.secret);
        if (!keys.length) { ctx.err(prog + ": WARNING: nothing exported\n"); return 0; }
        const data = keys.map((k) => exportKey(k, sec)).join("");
        if (!o.armor && ctx.tty && o.out == null) {
          ctx.err(prog + ": (the exported key is binary; add -a to get text you can read or paste)\n");
        }
        return writeOut(o.armor ? armor(sec ? "PRIVATE KEY BLOCK" : "PUBLIC KEY BLOCK", data) : data, null) ? 0 : 2;
      }
      case "delete": case "deletesec": case "deleteboth": {
        if (!rest.length) { ctx.err("usage: gpg [options] --delete-keys name\n"); return 2; }
        for (const n of rest) {
          const k = gpgFind(st, n)[0];
          if (!k) { ctx.err(prog + ": key \"" + n + "\" not found: Not found\n" + prog + ": " + n + ": delete key failed: Not found\n"); return 2; }
          if (cmd === "delete" && k.secret) { ctx.err(prog + ": there is a secret key for public key \"" + n + "\"!\n" + prog + ": use option \"--delete-secret-keys\" to delete it first.\n"); return 2; }
          if (!o.batch || !o.yes) {
            if (o.batch) { ctx.err(prog + ": Sorry, we are in batchmode - can't get input\n"); return 2; }
            ctx.out("\npub  ed25519/" + k.keyid.slice(-8) + " " + isoDate(k.created) + " " + k.uids[0] + "\n\n" + (cmd === "delete" ? "Delete this key from the keyring? (y/N) " : "Delete this key from the keyring? (y/N) "));
            const ans = readLn(ctx);
            ctx.out((ans || "") .replace(/\n$/, "") + "\n");
            if (!ans || !/^y/i.test(ans)) return 0;
          }
          if (cmd === "deletesec") k.secret = null;
          else st.keys.splice(st.keys.indexOf(k), 1);
          if (cmd === "deleteboth") st.keys.splice(st.keys.indexOf(k), 1);
        }
        save();
        return 0;
      }
      case "signkey": case "lsignkey": {
        const me = signer();
        if (!me) { ctx.err(prog + ": no default secret key: No secret key\n" + prog + ": signing failed: No secret key\n"); return 2; }
        for (const n of rest) {
          const k = gpgFind(st, n)[0];
          if (!k) { ctx.err(prog + ": key \"" + n + "\" not found: No public key\n"); return 2; }
          if (k.certs.indexOf(me.fpr) < 0) k.certs.push(me.fpr);
          ctx.out("\npub  ed25519/" + k.keyid + "\n     created: " + isoDate(k.created) + "  expires: " + (k.expires ? isoDate(k.expires) : "never     ") + "  usage: SC  \n     trust: " + k.ownertrust + "       validity: " + gpgValidity(st, k) + "\n" +
            " Primary key fingerprint: " + k.fpr.replace(/(.{4})/g, "$1 ").replace(/^((?:\S{4} ){5})/, "$1 ").trim() + "\n\n     " + k.uids[0] + "\n\n");
        }
        save();
        return 0;
      }
      case "edit": {
        const k = gpgFind(st, rest[0])[0];
        if (!k) { ctx.err(prog + ": key \"" + (rest[0] || "") + "\" not found: No public key\n"); return 2; }
        const head = () => "pub  ed25519/" + k.keyid + "\n     created: " + isoDate(k.created) + "  expires: " + (k.expires ? isoDate(k.expires) : "never     ") + "  usage: SC  \n" +
          "     trust: " + rpad(k.ownertrust, 13) + " validity: " + gpgValidity(st, k) + "\n" + (k.secret ? "ssb" : "sub") + "  cv25519/" + k.sub.keyid + "\n     created: " + isoDate(k.sub.created) +
          "  expires: " + (k.sub.expires ? isoDate(k.sub.expires) : "never     ") + "  usage: E   \n" + k.uids.map((u, i) => VAL_PAD[gpgValidity(st, k)] + " (" + (i + 1) + "). " + u + "\n").join("");
        ctx.out("gpg (GnuPG) 2.4.9; Copyright (C) 2025 g10 Code GmbH\nThis is free software: you are free to change and redistribute it.\nThere is NO WARRANTY, to the extent permitted by law.\n\n" +
          (k.secret ? "Secret key is available.\n\n" : "\n") + head() + "\n");
        const cmds = rest.slice(1);
        const rl = () => { if (cmds.length) return cmds.shift(); const l = readLn(ctx); return l == null ? null : l.replace(/\n$/, ""); };
        let changed = false;
        for (;;) {
          ctx.out("gpg> ");
          const c = rl();
          if (c == null) { ctx.out("\n"); if (changed) { save(); } return 0; }
          ctx.out(c + "\n");
          const w = c.trim().split(/\s+/)[0];
          if (w === "quit" || w === "q") { if (changed) save(); return 0; }
          if (w === "save") { save(); return 0; }
          if (w === "fpr") { ctx.out("pub   ed25519/" + k.keyid + " " + isoDate(k.created) + " " + k.uids[0] + "\n Primary key fingerprint: " + k.fpr.replace(/(.{4})/g, "$1 ").replace(/^((?:\S{4} ){5})/, "$1 ").trim() + "\n\n"); continue; }
          if (w === "list") { ctx.out(head() + "\n"); continue; }
          if (w === "help") { ctx.out("quit        quit this menu\nsave        save and quit\nhelp        show this help\nfpr         show key fingerprint\nlist        list key and user IDs\nsign        sign selected user IDs [* see below for related commands]\nlsign       sign selected user IDs locally\ntrust       change the ownertrust\n"); continue; }
          if (w === "trust") {
            ctx.out(head() + "\nPlease decide how far you trust this user to correctly verify other users' keys\n(by looking at passports, checking fingerprints from different sources, etc.)\n\n" +
              "  1 = I don't know or won't say\n  2 = I do NOT trust\n  3 = I trust marginally\n  4 = I trust fully\n  5 = I trust ultimately\n  m = back to the main menu\n\nYour decision? ");
            const d = (rl() || "").trim();
            ctx.out(d + "\n");
            const map = { 1: "unknown", 2: "never", 3: "marginal", 4: "full", 5: "ultimate" };
            if (d === "5") {
              ctx.out("Do you really want to set this key to ultimate trust? (y/N) ");
              const y = (rl() || "").trim();
              ctx.out(y + "\n");
              if (!/^y/i.test(y)) continue;
            }
            if (map[d]) { k.ownertrust = map[d]; changed = true; ctx.out("\n" + head() + "Please note that the shown key validity is not necessarily correct\nunless you restart the program.\n\n"); }
            continue;
          }
          if (w === "sign" || w === "lsign" || w === "tsign") {
            const me = signer();
            if (!me) { ctx.out("No secret key\n\n"); continue; }
            if (me === k) { ctx.out("\"" + k.uids[0] + "\" was already signed by key " + k.keyid + "\nNothing to sign with key " + k.keyid + "\n\n"); continue; }
            ctx.out("\npub  ed25519/" + k.keyid + "\n     created: " + isoDate(k.created) + "  expires: " + (k.expires ? isoDate(k.expires) : "never     ") + "  usage: SC  \n     trust: " + k.ownertrust + "       validity: " + gpgValidity(st, k) +
              "\n Primary key fingerprint: " + k.fpr.replace(/(.{4})/g, "$1 ").replace(/^((?:\S{4} ){5})/, "$1 ").trim() + "\n\n     " + k.uids[0] + "\n\nAre you sure that you want to sign this key with your\nkey \"" + me.uids[0] + "\" (" + me.keyid + ")\n\nReally sign? (y/N) ");
            const y = (rl() || "").trim();
            ctx.out(y + "\n");
            if (/^y/i.test(y)) { if (k.certs.indexOf(me.fpr) < 0) k.certs.push(me.fpr); changed = true; }
            ctx.out("\n");
            continue;
          }
          ctx.out("Invalid command  (try \"help\")\n");
        }
      }
      case "recv": case "send": case "search": {
        for (const n of rest) if (cmd === "recv" && !/^(0x)?[0-9A-Fa-f]{8,40}$/.test(n)) { ctx.err(prog + ": \"" + n + "\" not a key ID: skipping\n"); }
        ctx.err(prog + ": keyserver " + (cmd === "recv" ? "receive" : cmd) + " failed: No keyserver available\n(This sandbox has no network. GNU's maintainers' keys are in the GNU keyring: wget https://ftp.gnu.org/gnu/gnu-keyring.gpg, then gpg --import gnu-keyring.gpg.)\n");
        return 2;
      }
      case "listconfig": ctx.out("cfg:version:2.4.9\ncfg:pubkey:1;16;17;18;19;22\ncfg:pubkeyname:RSA;ELG;DSA;ECDH;ECDSA;EDDSA\n"); return 0;
      default: ctx.err(prog + ": conflicting commands\n"); return 2;
    }
  }
  reg("gpg", {
    pkg: "gnupg", version: "2.4.9", summary: "OpenPGP encryption and signing tool", sim: true, ownHelp: true,
    usage: "gpg [options] [files]", versionText: GPG_VERSION, flags: GPG_FLAGS,
    description: [
      "gpg (GNU Privacy Guard) signs, verifies, encrypts and decrypts data with OpenPGP keys. You make a key pair once (gpg --quick-gen-key 'Your Name <you@example.org>'); you share the public key (gpg -a --export) and keep the secret key private. Others encrypt to you with -e -r and check your signatures with --verify.",
      "GNU releases come with a .sig file signed by the maintainer: download both, import the maintainer's key, run gpg --verify file.sig file, and look for 'Good signature'. 'BAD signature' means the file changed after it was signed.",
      "In this sandbox the keys and the cryptography are a simulation: fingerprints, signatures and encryption use real hash functions (SHA-1, SHA-256), so changing a signed file really breaks the signature, but the keys are not real OpenPGP keys and give no protection outside the sandbox. The keyring starts with your own key pair (Learner <learner@gnu>) and the public key of the sandbox's 'GNU Hello Maintainer', who signed hello-2.12.tar.gz on the virtual ftp.gnu.org.",
    ],
    examples: [["gpg --quick-gen-key 'Ana Learner <ana@example.org>'", "make a key pair"], ["gpg --verify hello-2.12.tar.gz.sig hello-2.12.tar.gz", "check a download"],
      ["gpg -a --export ana > ana.asc", "share your public key"], ["gpg -e -r ana notes.txt", "encrypt to notes.txt.gpg"], ["gpg -d notes.txt.gpg", "decrypt"]],
    seeAlso: ["gpgv", "gpg-agent", "pinentry"],
    fn: (ctx) => gpgRun(ctx, "gpg"),
  });
  reg("gpg2", { pkg: "gnupg", version: "2.4.9", summary: "OpenPGP encryption and signing tool (same as gpg)", sim: true, ownHelp: true, usage: "gpg2 [options] [files]", versionText: GPG_VERSION.replace("gpg (GnuPG)", "gpg2 (GnuPG)"), flags: GPG_FLAGS,
    description: "gpg2 is another name for gpg (GnuPG 2).", seeAlso: ["gpg"], fn: (ctx) => gpgRun(ctx, "gpg") });
  reg("gpgv", {
    pkg: "gnupg", version: "2.4.9", summary: "verify OpenPGP signatures", sim: true,
    usage: "gpgv [options] [files]", versionText: "gpgv (GnuPG) 2.4.9\nlibgcrypt 1.12.2-unknown\nCopyright (C) 2025 g10 Code GmbH\nLicense GNU GPL-3.0-or-later <https://gnu.org/licenses/gpl.html>\nThis is free software: you are free to change and redistribute it.\nThere is NO WARRANTY, to the extent permitted by law.\n",
    flags: { "--keyring": "take the keys from the keyring FILE (accepted; the sandbox uses your keyring)" },
    description: "gpgv only checks signatures, against keys you have explicitly marked as trusted (normally ~/.gnupg/trustedkeys.kbx). Scripts use it because it never asks questions. In this sandbox it checks against your normal keyring.",
    seeAlso: ["gpg"],
    fn(ctx) { const args = ctx.args.filter((x, i, a) => x !== "--keyring" && a[i - 1] !== "--keyring"); return gpgRun(Object.assign({}, ctx, { args: ["--verify"].concat(args) }), "gpgv"); },
  });
  const AGENT_DESC = "gpg-agent keeps secret keys and asks for passphrases (through pinentry) on behalf of gpg; gpg starts it automatically when needed.";
  reg("gpg-agent", {
    pkg: "gnupg", version: "2.4.9", summary: "secret key management for GnuPG", sim: true,
    usage: "gpg-agent [options] [command [args]]", versionText: "gpg-agent (GnuPG) 2.4.9\nlibgcrypt 1.12.2-unknown\nCopyright (C) 2025 g10 Code GmbH\nLicense GNU GPL-3.0-or-later <https://gnu.org/licenses/gpl.html>\n",
    flags: { "--daemon": "run in daemon mode (background)", "--server": "run in server mode (foreground)", "--homedir": "set the home directory" },
    description: AGENT_DESC, seeAlso: ["gpg", "gpgconf", "pinentry"],
    fn(ctx) {
      if (ctx.args.indexOf("--daemon") >= 0) { ctx.err("gpg-agent[" + (work(ctx.fs).pid += 3) + "]: gpg-agent running and available\n"); return 0; }
      ctx.err("gpg-agent: no gpg-agent running in this session\n");
      return 2;
    },
  });
  reg("gpgconf", {
    pkg: "gnupg", version: "2.4.9", summary: "modify .gnupg home directories", sim: true,
    usage: "gpgconf [options] --list-components|--list-dirs|--kill COMPONENT", versionText: "gpgconf (GnuPG) 2.4.9\nCopyright (C) 2025 g10 Code GmbH\n",
    flags: { "--list-components": "list all components", "--list-dirs": "show the directories used by GnuPG", "--kill": "kill a component (gpg-agent, dirmngr, keyboxd, all)",
      "--launch": "launch a component", "--reload": "reload a component", "--check-programs": "check all programs" },
    description: "gpgconf shows and changes GnuPG's configuration. A common use is gpgconf --kill gpg-agent, which stops the agent so it restarts with new settings.",
    seeAlso: ["gpg", "gpg-agent"],
    fn(ctx) {
      const a = ctx.args;
      const H = GPG_HOME(ctx);
      const comps = [["gpg", "OpenPGP", "/usr/bin/gpg"], ["gpgsm", "S/MIME", "/usr/bin/gpgsm"], ["keyboxd", "Public Keys", "/usr/libexec/keyboxd"], ["gpg-agent", "Private Keys", "/usr/bin/gpg-agent"],
        ["scdaemon", "Smartcards", "/usr/libexec/scdaemon"], ["dirmngr", "Network", "/usr/bin/dirmngr"], ["pinentry", "Passphrase Entry", "/usr/bin/pinentry"]];
      if (a[0] === "--list-components") { ctx.out(comps.map((c) => c[0] + ":" + c[1] + ":" + c[2] + "\n").join("")); return 0; }
      if (a[0] === "--list-dirs") {
        const r = "/run/user/1000/gnupg";
        ctx.out("sysconfdir:/etc/gnupg\nbindir:/usr/bin\nlibexecdir:/usr/libexec\nlibdir:/usr/lib64/gnupg\ndatadir:/usr/share/gnupg\nlocaledir:/usr/share/locale\n" +
          "socketdir:" + r + "\ndirmngr-socket:" + r + "/S.dirmngr\nkeyboxd-socket:" + r + "/S.keyboxd\nagent-ssh-socket:" + r + "/S.gpg-agent.ssh\nagent-extra-socket:" + r + "/S.gpg-agent.extra\n" +
          "agent-browser-socket:" + r + "/S.gpg-agent.browser\nagent-socket:" + r + "/S.gpg-agent\nhomedir:" + H + "\n");
        return 0;
      }
      if (a[0] === "--kill" || a[0] === "--launch" || a[0] === "--reload") return 0;
      if (a[0] === "--check-programs") { ctx.out(comps.map((c) => c[0] + ":" + c[1] + ":" + c[2].replace(/:/g, "%3a") + ":1:1:\n").join("")); return 0; }
      return ctx.usage("missing command");
    },
  });
  reg("gpg-connect-agent", {
    pkg: "gnupg", version: "2.4.9", summary: "communicate with a running agent", sim: true,
    usage: "gpg-connect-agent [options] [commands]", versionText: "gpg-connect-agent (GnuPG) 2.4.9\nCopyright (C) 2025 g10 Code GmbH\n",
    flags: { "--no-autostart": "do not start the agent if it is not running", "/bye": "end of commands (an Assuan command, not an option)" },
    description: "gpg-connect-agent sends Assuan protocol commands to gpg-agent and prints the replies (lines starting OK, ERR or D for data). Example: gpg-connect-agent 'getinfo version' /bye. 'reloadagent' makes the agent reread its configuration.",
    seeAlso: ["gpg-agent"],
    fn(ctx) {
      const cmds = ctx.args.filter((x) => !/^--/.test(x)).concat(lines(ctx.stdinTTY ? "" : ctx.stdin));
      for (const c of cmds) {
        const w = c.trim().toLowerCase();
        if (w === "/bye" || w === "bye") break;
        if (w === "getinfo version") ctx.out("D 2.4.9\nOK\n");
        else if (w === "getinfo pid") ctx.out("D " + (work(ctx.fs).pid + 1) + "\nOK\n");
        else if (w === "reloadagent" || w === "nop" || w === "updatestartuptty" || w === "killagent") ctx.out("OK\n");
        else if (w === "keyinfo --list") ctx.out(gpgLoad(ctx, true).keys.filter((k) => k.secret).map((k) => "S KEYINFO " + k.keygrip + " D - - - P - - -\n").join("") + "OK\n");
        else if (w) ctx.out("ERR 67109139 Unknown IPC command <GPG Agent>\n");
      }
      return 0;
    },
  });
  reg("dirmngr", {
    pkg: "gnupg", version: "2.4.9", summary: "CRL and OCSP daemon (and keyserver access for gpg)", sim: true,
    usage: "dirmngr [options] [command [args]]", versionText: "dirmngr (GnuPG) 2.4.9\nCopyright (C) 2025 g10 Code GmbH\n",
    flags: { "--daemon": "run in daemon mode", "--server": "run in server mode" },
    description: "dirmngr does GnuPG's network work: fetching keys from keyservers and checking certificate revocation lists. This sandbox has no network, so it has nothing to fetch.",
    seeAlso: ["gpg"],
    fn(ctx) { ctx.err("dirmngr[" + (work(ctx.fs).pid + 5) + "]: no network available in this sandbox\n"); return 2; },
  });
  reg("gpgsm", {
    pkg: "gnupg", version: "2.4.9", summary: "CMS encryption and signing tool (S/MIME, X.509)", sim: true,
    usage: "gpgsm [options] [files]", versionText: "gpgsm (GnuPG) 2.4.9\nlibgcrypt 1.12.2-unknown\nlibksba 1.6.7\nCopyright (C) 2025 g10 Code GmbH\n",
    flags: { "-k": "list keys", "--list-keys": "list keys", "-K": "list secret keys", "--import": "import certificates", "--gen-key": "generate a new key pair" },
    description: "gpgsm does for X.509 certificates and S/MIME (the e-mail encryption used by many companies) what gpg does for OpenPGP keys. The sandbox's gpgsm has no certificates.",
    seeAlso: ["gpg"],
    fn(ctx) {
      const a = ctx.args[0];
      if (a === "-k" || a === "--list-keys" || a === "-K" || a === "--list-secret-keys") return 0;
      ctx.err("gpgsm: no certificates in this sandbox\n");
      return 2;
    },
  });
  reg("pinentry", {
    pkg: "pinentry", version: "1.3.2", summary: "PIN or passphrase entry dialog for GnuPG", sim: true,
    usage: "pinentry [options]", versionText: "pinentry-curses (pinentry) 1.3.2\nCopyright (C) 2016 g10 Code GmbH\nLicense GPLv2+: GNU GPL version 2 or later <https://www.gnu.org/licenses/>\n",
    flags: { "--ttyname": "use FILE as the terminal" },
    description: "pinentry is the small dialog gpg-agent opens when it needs a passphrase. It speaks the Assuan protocol on standard input: SETDESC sets the text, GETPIN asks, BYE ends. In this sandbox there is no dialog; pass passphrases with gpg --batch --passphrase.",
    seeAlso: ["gpg-agent"],
    fn(ctx) {
      ctx.out("OK Pleased to meet you\n");
      for (const l of lines(ctx.stdin)) {
        const w = l.trim().split(/\s+/)[0].toUpperCase();
        if (w === "BYE") { ctx.out("OK closing connection\n"); return 0; }
        if (w === "GETPIN") ctx.out("ERR 83886179 Operation cancelled <Pinentry>\n");
        else if (w === "GETINFO") ctx.out("D 1.3.2\nOK\n");
        else ctx.out("OK\n");
      }
      return 0;
    },
  });

  /* ---------------------------------------------------------------- */
  /* A small virtual web (no network) and GNU Wget                       */
  /* ---------------------------------------------------------------- */
  const HELLO_C = `/* hello.c -- print a greeting (sandbox stand-in for GNU Hello) */
#include <stdio.h>
#include <string.h>

int main(int argc, char *argv[])
{
    const char *greeting = "Hello, world!";
    int i;

    for (i = 1; i < argc; i++) {
        if (strcmp(argv[i], "--version") == 0 || strcmp(argv[i], "-v") == 0) {
            printf("hello (GNU Hello) 2.12\\n");
            return 0;
        } else if (strcmp(argv[i], "--help") == 0 || strcmp(argv[i], "-h") == 0) {
            printf("Usage: hello [OPTION]...\\n");
            printf("Print a friendly, customizable greeting.\\n\\n");
            printf("  -t, --traditional       use traditional greeting\\n");
            printf("  -g, --greeting=TEXT     use TEXT as the greeting message\\n");
            return 0;
        } else if (strcmp(argv[i], "-t") == 0 || strcmp(argv[i], "--traditional") == 0) {
            greeting = "hello, world";
        } else if ((strcmp(argv[i], "-g") == 0 || strcmp(argv[i], "--greeting") == 0) && i + 1 < argc) {
            i++;
            greeting = argv[i];
        } else {
            printf("hello: unrecognized option '%s'\\n", argv[i]);
            return 1;
        }
    }
    printf("%s\\n", greeting);
    return 0;
}
`;
  const HELLO_FILES = [
    ["hello-2.12/", null, 0o755],
    ["hello-2.12/README", "This is a small stand-in for GNU Hello 2.12, made for the Carino Learn\nsandbox. The real package is at https://www.gnu.org/software/hello/.\n\n" +
      "GNU Hello prints a friendly greeting. Its purpose is to show how a GNU\npackage is laid out, built and installed:\n\n    ./configure\n    make\n    make check\n    make install\n\n" +
      "See the file INSTALL for details.\n", 0o644],
    ["hello-2.12/INSTALL", "Basic installation\n==================\n\n  1. 'cd' to the directory containing the package's source code and type\n     './configure' to configure the package for your system.\n\n" +
      "  2. Type 'make' to compile the package.\n\n  3. Optionally, type 'make check' to run the self-tests.\n\n  4. Type 'make install' to install the programs.\n     './configure --prefix=$HOME/.local' installs into your home directory.\n\n" +
      "  5. 'make clean' removes the program and object files.\n", 0o644],
    ["hello-2.12/COPYING", "GNU Hello is free software, released under the GNU General Public\nLicense, version 3 or later. The full text of the license is at\nhttps://www.gnu.org/licenses/gpl-3.0.html\n", 0o644],
    ["hello-2.12/AUTHORS", "GNU Hello is maintained by the GNU project. See\nhttps://www.gnu.org/software/hello/ for the people involved.\n", 0o644],
    ["hello-2.12/configure", "#!/bin/sh\n# configure -- sandbox stand-in for the configure script that Autoconf\n# generates for GNU Hello. It checks a few things and writes the Makefile.\n" +
      "prefix=/usr/local\nfor arg in \"$@\"; do\n  case $arg in\n    --prefix=*) prefix=${arg#--prefix=} ;;\n" +
      "    --help|-h) echo \"Usage: ./configure [OPTION]...\"; echo \"  --prefix=PREFIX   install files in PREFIX [/usr/local]\"; exit 0 ;;\n" +
      "    *) echo \"configure: error: unrecognized option: '$arg'\" >&2; exit 1 ;;\n  esac\ndone\n" +
      "echo \"checking for a BSD-compatible install... /usr/bin/install -c\"\necho \"checking whether build environment is sane... yes\"\n" +
      "echo \"checking for gcc... gcc\"\necho \"checking whether the C compiler works... yes\"\necho \"checking for C compiler default output file name... a.out\"\n" +
      "echo \"checking for suffix of executables... \"\necho \"checking whether we are cross compiling... no\"\necho \"checking for string.h... yes\"\n" +
      "echo \"configure: creating ./config.status\"\necho \"config.status: creating Makefile\"\n" +
      "sed \"s|@prefix@|$prefix|\" Makefile.in > Makefile\n", 0o755],
    ["hello-2.12/Makefile.in", "# Makefile.in -- configure turns this into Makefile\nprefix = @prefix@\nbindir = $(prefix)/bin\nCC = gcc\nCFLAGS = -g -O2\n\n" +
      "hello: src/hello.c\n\t$(CC) $(CFLAGS) -o hello src/hello.c\n\ncheck: hello\n\t./hello | grep -q 'Hello, world!' && echo 'PASS: hello'\n\n" +
      "install: hello\n\tmkdir -p $(DESTDIR)$(bindir)\n\tcp hello $(DESTDIR)$(bindir)/hello\n\nclean:\n\trm -f hello\n\n.PHONY: check install clean\n", 0o644],
    ["hello-2.12/src/", null, 0o755],
    ["hello-2.12/src/hello.c", HELLO_C, 0o644],
  ];
  let HELLO_TGZ = null;
  function helloTarball() {
    if (HELLO_TGZ) return HELLO_TGZ;
    const mt = Date.UTC(2022, 2, 20, 12, 0, 0);
    const tar = tarBuild(HELLO_FILES.map(([name, data, mode]) => ({ name, data: data || "", mode, type: data == null ? "dir" : "file", mtime: mt, uid: 1000, gid: 1000, uname: "", gname: "" })));
    HELLO_TGZ = gzipStore(tar, "hello-2.12.tar", mt);
    return HELLO_TGZ;
  }
  const page = (title, body) => "<!doctype html>\n<html>\n<head>\n<meta charset=\"utf-8\">\n<title>" + title + "</title>\n<link rel=\"stylesheet\" href=\"/docs/style.css\">\n</head>\n<body>\n" + body + "\n</body>\n</html>\n";
  const dirIndex = (path, entries) => "<!DOCTYPE HTML PUBLIC \"-//W3C//DTD HTML 3.2 Final//EN\">\n<html>\n <head>\n  <title>Index of " + path + "</title>\n </head>\n <body>\n<h1>Index of " + path + "</h1>\n<pre>\n" +
    entries.map((e) => "<a href=\"" + e + "\">" + e + "</a>").join("\n") + "\n</pre>\n</body></html>\n";
  // host -> { ip, ip6, files: { path: () => [data, type, mtime] } }
  const VWEB = {
    "ftp.gnu.org": {
      ip: "209.51.188.20", ip6: "2001:470:142:3::b",
      files: {
        "/": () => [dirIndex("/", ["gnu/"]), "text/html"],
        "/gnu/": () => [dirIndex("/gnu", ["hello/", "gnu-keyring.gpg"]), "text/html"],
        "/gnu/hello/": () => [dirIndex("/gnu/hello", ["hello-2.12.tar.gz", "hello-2.12.tar.gz.sig"]), "text/html"],
        "/gnu/hello/hello-2.12.tar.gz": () => [helloTarball(), "application/x-gzip", Date.UTC(2022, 2, 20, 12, 0, 0)],
        "/gnu/hello/hello-2.12.tar.gz.sig": () => [helloSignature(helloTarball()), "application/pgp-signature", Date.UTC(2022, 2, 20, 12, 0, 0)],
        "/gnu/gnu-keyring.gpg": () => [exportKey(HELLO_KEY, false), "application/octet-stream", Date.UTC(2026, 10, 1)],
      },
    },
    "www.gnu.org": {
      ip: "209.51.188.116", ip6: "2001:470:142:5::116",
      files: {
        "/": () => [page("The GNU Operating System and the Free Software Movement", "<h1>GNU</h1>\n<p>GNU is an operating system that is free software.</p>\n<p><a href=\"/software/hello/\">GNU Hello</a></p>"), "text/html"],
        "/software/hello/": () => [page("GNU Hello", "<h1>GNU Hello</h1>\n<p>Download: <a href=\"https://ftp.gnu.org/gnu/hello/\">https://ftp.gnu.org/gnu/hello/</a></p>"), "text/html"],
      },
    },
    "example.org": {
      ip: "203.0.113.10", ip6: "2001:db8::10",
      files: {
        "/": () => [page("Example Domain", "<h1>Example Domain</h1>\n<p>This domain is for use in documentation examples.</p>\n<p><a href=\"/docs/\">Docs</a></p>"), "text/html"],
        "/robots.txt": () => ["User-agent: *\nDisallow:\n", "text/plain"],
        "/docs/": () => [page("Docs", "<h1>Docs</h1>\n<ul>\n<li><a href=\"intro.html\">Introduction</a></li>\n<li><a href=\"usage.html\">Usage</a></li>\n<li><a href=\"notes.txt\">Notes</a></li>\n</ul>"), "text/html"],
        "/docs/intro.html": () => [page("Introduction", "<h1>Introduction</h1>\n<p>Start here. Next: <a href=\"usage.html\">Usage</a>.</p>\n<img src=\"logo.png\" alt=\"logo\">"), "text/html"],
        "/docs/usage.html": () => [page("Usage", "<h1>Usage</h1>\n<p>Run <code>hello</code>. Back to <a href=\"/docs/\">the index</a>.</p>"), "text/html"],
        "/docs/notes.txt": () => ["Notes for the example docs.\nThese files exist only in the sandbox's virtual web.\n", "text/plain"],
        "/docs/style.css": () => ["body { font-family: sans-serif; max-width: 40em; margin: auto; }\n", "text/css"],
        "/docs/logo.png": () => ["\x89PNG\r\n\x1a\n" + "\0\0\0\rIHDR\0\0\0\x01\0\0\0\x01\x08\x06\0\0\0\x1f\x15\xc4\x89" + "\0\0\0\rIDATx\x9cc\xf8\x0f\x00\x00\x01\x01\x00\x05\x18\xd8N" + "\0\0\0\0IEND\xaeB`\x82", "image/png"],
        "/data/numbers.csv": () => ["n,square\n1,1\n2,4\n3,9\n4,16\n5,25\n", "text/csv"],
      },
    },
  };
  VWEB["www.example.org"] = VWEB["example.org"];
  VWEB["gnu.org"] = VWEB["www.gnu.org"];
  function webParse(url) {
    let u = String(url);
    if (!/^[a-z]+:\/\//i.test(u)) u = "http://" + u;
    const m = /^(https?|ftp):\/\/([^/:?#]+)(?::(\d+))?([^?#]*)(\?[^#]*)?/i.exec(u);
    if (!m) return null;
    const scheme = m[1].toLowerCase();
    return { scheme, host: m[2].toLowerCase(), port: m[3] ? +m[3] : scheme === "https" ? 443 : scheme === "ftp" ? 21 : 80, path: m[4] || "/", query: m[5] || "", url: scheme + "://" + m[2] + (m[3] ? ":" + m[3] : "") + (m[4] || "/") + (m[5] || "") };
  }
  function webGet(u) {
    const host = VWEB[u.host];
    if (!host) return { dns: false };
    let f = host.files[u.path];
    if (!f && !/\/$/.test(u.path) && host.files[u.path + "/"]) return { dns: true, host, redirect: u.scheme + "://" + u.host + u.path + "/" };
    if (!f) return { dns: true, host, status: 404 };
    const [data, type, mtime] = f();
    return { dns: true, host, status: 200, data, type, mtime: mtime || Date.UTC(2026, 10, 1) };
  }
  const kSize = (n) => (n < 1024 ? n + "" : n < 1024 * 1024 ? (Math.round(n / 1024 * 100) / 100).toFixed(2) + "K" : (Math.round(n / 1048576 * 100) / 100).toFixed(2) + "M");
  const shortSize = (n) => (n < 1024 ? String(n) : n < 1048576 ? Math.round(n / 1024) + "K" : (n / 1048576).toFixed(1) + "M");
  const LQW = "‘", RQW = "’";
  reg("wget", {
    pkg: "wget", version: "1.25.0", summary: "the non-interactive network downloader", sim: true, ownHelp: true,
    usage: "wget [OPTION]... [URL]...",
    versionText: "GNU Wget 1.25.0 built on linux-gnu.\n\n-cares +digest -gpgme +https +ipv6 +iri +large-file -metalink +nls \n+ntlm +opie +psl +ssl/gnutls \n\n" +
      "Copyright (C) 2024 Free Software Foundation, Inc.\nLicense GPLv3+: GNU GPL version 3 or later\n<https://www.gnu.org/licenses/gpl.html>.\nThis is free software: you are free to change and redistribute it.\n" +
      "There is NO WARRANTY, to the extent permitted by law.\n\nOriginally written by Hrvoje Niksic <hniksic@xemacs.org>.\nPlease send bug reports and questions to <bug-wget@gnu.org>.\n",
    flags: {
      "-O": "write documents to FILE (- for standard output)", "--output-document": "write documents to FILE",
      "-q": "quiet (no output)", "--quiet": "quiet (no output)", "-nv": "turn off verboseness, without being quiet", "--no-verbose": "turn off verboseness",
      "-c": "resume getting a partially-downloaded file", "--continue": "resume getting a partially-downloaded file",
      "-r": "specify recursive download", "--recursive": "specify recursive download", "-l": "maximum recursion depth (inf or 0 for infinite)", "--level": "maximum recursion depth",
      "-m": "shortcut for -N -r -l inf --no-remove-listing", "--mirror": "mirror a site", "-k": "make links in downloaded HTML point to local files", "--convert-links": "convert links for local viewing",
      "-p": "get all images, etc. needed to display HTML page", "--page-requisites": "get all images etc. needed to display an HTML page",
      "-np": "don't ascend to the parent directory", "--no-parent": "don't ascend to the parent directory", "-nd": "don't create directories", "--no-directories": "don't create directories",
      "-P": "save files to PREFIX/..", "--directory-prefix": "save files to PREFIX/..", "--spider": "don't download anything, just check that the files exist",
      "-i": "download URLs found in local or external FILE", "--input-file": "download URLs listed in FILE", "-S": "print server response", "--server-response": "print server response",
      "-N": "don't re-retrieve files unless newer than local", "--timestamping": "don't re-retrieve files unless newer than local",
      "-V": "display the version of Wget and exit", "-h": "print this help",
    },
    description: [
      "wget downloads files from the web over HTTP, HTTPS and FTP without any interaction, so it works in scripts and keeps going after you log out. It shows progress, retries on errors, can resume (-c) and can copy whole sites (-r, -m).",
      "This sandbox has no network: wget reaches a small virtual web with ftp.gnu.org (the GNU Hello 2.12 tarball, its .sig and the GNU keyring), www.gnu.org and example.org. Any other host fails as if it did not exist.",
    ],
    examples: [["wget https://ftp.gnu.org/gnu/hello/hello-2.12.tar.gz", "download a release"], ["wget https://ftp.gnu.org/gnu/hello/hello-2.12.tar.gz.sig", "and its signature"],
      ["wget -O - -q https://example.org/", "print a page"], ["wget -r -np https://example.org/docs/", "copy a directory of a site"]],
    seeAlso: ["gpg", "tar"],
    fn(ctx) {
      const fs = ctx.fs;
      const o = { out: null, quiet: false, nv: false, cont: false, rec: false, level: 5, conv: false, req: false, np: false, nd: false, prefix: null, spider: false, input: null, server: false, N: false, nh: false };
      const urls = [];
      const a = ctx.args;
      for (let i = 0; i < a.length; i++) {
        const x = a[i];
        let m;
        if (x === "-h" || x === "--help") {
          ctx.out("GNU Wget 1.25.0, a non-interactive network retriever.\nUsage: wget [OPTION]... [URL]...\n\nMandatory arguments to long options are mandatory for short options too.\n\n" +
            Object.entries(ctx.def.flags).map(([k, v]) => "  " + rpad(k, 28) + v + "\n").join("") + "\nEmail bug reports, questions, discussions to <bug-wget@gnu.org>\nand/or open issues at https://savannah.gnu.org/bugs/?func=additem&group=wget.\n");
          return 0;
        }
        if (x === "-V" || x === "--version") { ctx.out(ctx.def.versionText); return 0; }
        if (x === "-O" || x === "--output-document") { o.out = a[++i]; continue; }
        if ((m = /^-O(.+)$|^--output-document=(.*)$/.exec(x))) { o.out = m[1] != null ? m[1] : m[2]; continue; }
        if (x === "-q" || x === "--quiet") { o.quiet = true; continue; }
        if (x === "-nv" || x === "--no-verbose") { o.nv = true; continue; }
        if (x === "-c" || x === "--continue") { o.cont = true; continue; }
        if (x === "-r" || x === "--recursive") { o.rec = true; continue; }
        if (x === "-m" || x === "--mirror") { o.rec = true; o.level = Infinity; o.N = true; continue; }
        if (x === "-l" || x === "--level") { const v = a[++i]; o.level = v === "inf" || v === "0" ? Infinity : parseInt(v, 10) || 5; continue; }
        if ((m = /^(?:-l|--level=)(\w+)$/.exec(x))) { o.level = m[1] === "inf" || m[1] === "0" ? Infinity : parseInt(m[1], 10) || 5; continue; }
        if (x === "-k" || x === "--convert-links") { o.conv = true; continue; }
        if (x === "-p" || x === "--page-requisites") { o.req = true; continue; }
        if (x === "-np" || x === "--no-parent") { o.np = true; continue; }
        if (x === "-nd" || x === "--no-directories") { o.nd = true; continue; }
        if (x === "-nH" || x === "--no-host-directories") { o.nh = true; continue; }
        if (x === "-P" || x === "--directory-prefix") { o.prefix = a[++i]; continue; }
        if ((m = /^-P(.+)$|^--directory-prefix=(.*)$/.exec(x))) { o.prefix = m[1] != null ? m[1] : m[2]; continue; }
        if (x === "--spider") { o.spider = true; continue; }
        if (x === "-i" || x === "--input-file") { o.input = a[++i]; continue; }
        if (x === "-S" || x === "--server-response") { o.server = true; continue; }
        if (x === "-N" || x === "--timestamping") { o.N = true; continue; }
        if (/^-[kprcqNS]{2,}$/.test(x)) { a.splice(i + 1, 0, ...x.slice(1).split("").map((c) => "-" + c)); continue; }
        if (/^-[A-Za-z]{2,}/.test(x) && !/^-n[vpdHc]$/.test(x)) {
          // bundled short options such as -qO- or -qO file.txt: a letter that takes a value takes the rest
          const parts = [];
          for (let k = 1; k < x.length; k++) {
            if ("OPlitTUwoae".indexOf(x[k]) >= 0) { parts.push("-" + x[k]); if (k + 1 < x.length) parts.push(x.slice(k + 1)); break; }
            parts.push("-" + x[k]);
          }
          a.splice(i + 1, 0, ...parts);
          continue;
        }
        if (/^--(no-check-certificate|https-only|show-progress|progress=.*|tries=.*|timeout=.*|wait=.*|limit-rate=.*|user-agent=.*|no-clobber|adjust-extension|restrict-file-names=.*|inet4-only|inet6-only|retry-connrefused)$/.test(x) || x === "-4" || x === "-6" || x === "-E" || x === "-nc" || x === "-t" || x === "-T" || x === "-U" || x === "-w") {
          if (/^-(t|T|U|w)$/.test(x)) i++;
          continue;
        }
        if (x[0] === "-") { ctx.err("wget: " + (x.startsWith("--") ? "unrecognized option '" + x + "'" : "invalid option -- '" + x.slice(1, 2) + "'") + "\nUsage: wget [OPTION]... [URL]...\n\nTry `wget --help' for more options.\n"); return 2; }
        urls.push(x);
      }
      if (o.input) { const t = o.input === "-" ? ctx.stdin : tryRead(fs, o.input); if (t == null) { ctx.err(o.input + ": No such file or directory\nNo URLs found in " + o.input + ".\n"); return 1; } urls.push(...lines(t).map((l) => l.trim()).filter((l) => l && l[0] !== "#")); }
      if (!urls.length) { ctx.err("wget: missing URL\nUsage: wget [OPTION]... [URL]...\n\nTry `wget --help' for more options.\n"); return 1; }
      const log = (s) => { if (!o.quiet && !o.nv) ctx.err(s); };
      const stamp = () => isoTime(ctx.now());
      const RATE = 2 * 1048576; // virtual bandwidth (bytes/s)
      let status = 0, files = 0, bytesTotal = 0;
      const t0 = ctx.now();
      const resolved = new Set();
      const savePath = (u, isDir) => {
        let p;
        if (o.out != null) return o.out;
        if (o.rec && !o.nd) p = (o.nh ? "" : u.host) + (u.path.endsWith("/") ? u.path + "index.html" : u.path);
        else { p = u.path.replace(/\/+$/, "").replace(/^.*\//, ""); if (!p || u.path.endsWith("/")) p = "index.html"; }
        void isDir;
        p = p.replace(/^\//, "");
        if (o.prefix) p = o.prefix.replace(/\/+$/, "") + "/" + p;
        return p;
      };
      const fetch = (url, depth) => {
        const u = webParse(url);
        if (!u) { ctx.err(url + ": Invalid URL " + url + ": Unsupported scheme\n"); status = Math.max(status, 1); return null; }
        log("--" + stamp() + "--  " + u.url + "\n");
        const r = webGet(u);
        const hostLabel = u.host + " (" + u.host + ")";
        if (!resolved.has(u.host)) {
          if (!r.dns) {
            log("Resolving " + hostLabel + "... failed: Name or service not known.\n");
            ctx.err("wget: unable to resolve host address " + LQW + u.host + RQW + "\n");
            status = Math.max(status, 4);
            return null;
          }
          log("Resolving " + hostLabel + "... " + r.host.ip + ", " + r.host.ip6 + "\n");
          log("Connecting to " + hostLabel + "|" + r.host.ip + "|:" + u.port + "... connected.\n");
          resolved.add(u.host);
        } else log("Reusing existing connection to " + u.host + ":" + u.port + ".\n");
        if (r.redirect) {
          log("HTTP request sent, awaiting response... 301 Moved Permanently\nLocation: " + r.redirect + " [following]\n");
          return fetch(r.redirect, depth);
        }
        if (r.status === 404) {
          log("HTTP request sent, awaiting response... 404 Not Found\n");
          if (o.spider) log("Remote file does not exist -- broken link!!!\n\n");
          else if (!o.quiet) ctx.err(stamp() + " ERROR 404: Not Found.\n\n");
          status = Math.max(status, 8);
          return null;
        }
        const data = r.data;
        const len = data.length;
        if (o.server) log("HTTP request sent, awaiting response... \n  HTTP/1.1 200 OK\n  Content-Type: " + r.type + "\n  Content-Length: " + len + "\n  Last-Modified: " + new Date(r.mtime).toUTCString() + "\n");
        if (o.spider) {
          if (!o.server) log("HTTP request sent, awaiting response... 200 OK\n");
          log("Length: " + len + (len >= 1024 ? " (" + shortSize(len) + ")" : "") + " [" + r.type + "]\nRemote file exists" + (r.type === "text/html" ? " and could contain further links,\nbut recursion is disabled -- not retrieving.\n\n" : ".\n\n"));
          return null;
        }
        const target = savePath(u);
        const toStdout = target === "-";
        let start = 0;
        let finalName = target;
        if (!toStdout && fs.exists(target)) {
          if (o.cont) {
            const have = fs.stat(target).size;
            if (have >= len) { if (!o.server) log("HTTP request sent, awaiting response... 416 Requested Range Not Satisfiable\n"); log("\n    The file is already fully retrieved; nothing to do.\n\n"); return { data, u, type: r.type, path: target }; }
            start = have;
          } else if (o.N && fs.stat(target).mtime >= r.mtime) {
            log("HTTP request sent, awaiting response... 304 Not Modified\nFile " + LQW + target + RQW + " not modified on server. Omitting download.\n\n");
            return { data, u, type: r.type, path: target };
          } else if (!o.rec && o.out == null) {
            let k = 1;
            while (fs.exists(target + "." + k)) k++;
            finalName = target + "." + k;
          }
        }
        if (!o.server) log("HTTP request sent, awaiting response... " + (start ? "206 Partial Content" : "200 OK") + "\n");
        // wget adds the human-readable size only from 1024 bytes up
        const hs = (n) => (n >= 1024 ? " (" + shortSize(n) + ")" : "");
        log("Length: " + (start ? len + hs(len) + ", " + (len - start) + hs(len - start) + " remaining" : len + hs(len)) + " [" + r.type + "]\n");
        log("Saving to: " + LQW + finalName + RQW + "\n\n");
        const secs = Math.max(0.001, (len - start) / RATE);
        ctx.sleep(Math.round(secs * 1000));
        const rate = (len - start) / secs;
        const rateS = rate >= 1048576 ? (rate / 1048576).toFixed(2) + "MB/s" : (rate / 1024).toFixed(1) + "KB/s";
        const tS = secs < 0.01 ? "0s" : secs < 1 ? secs.toFixed(secs < 0.1 ? 3 : 2).replace(/0+$/, "") + "s" : secs.toFixed(1) + "s";
        if (!o.quiet && !o.nv) {
          if (ctx.tty) {
            const name = finalName.replace(/.*\//, "");
            const W = (ctx.cols || 80);
            const barW = Math.max(10, W - 61);
            const shown = name.length > 19 ? name.slice(0, 16) + "..." : name;
            ctx.err(rpad(shown, 19) + " 100%[" + "=".repeat(barW - 1) + ">] " + pad(kSize(len), 7) + "  " + rpad(rateS, 9) + "  in " + rpad(tS, 7) + "\n\n");
          } else {
            let s = "";
            const chunk = 51200;
            for (let off = Math.floor(start / chunk) * chunk; off < len; off += chunk) {
              const n = Math.min(chunk, len - off);
              const dots = Math.ceil(n / 1024);
              let dl = "";
              for (let d = 0; d < 50; d++) { if (d && d % 10 === 0) dl += " "; dl += d < dots ? "." : " "; }
              const pct = Math.round(((off + n) / len) * 100);
              s += pad(Math.floor(off / 1024) + "K", 6) + " " + dl + " " + pad(pct + "%", 4) + " " + pad((rate / 1048576).toFixed(1) + "M", 6) + (off + n >= len ? "=" + tS : " 0s") + "\n";
            }
            ctx.err(s + "\n");
          }
          ctx.err(stamp() + " (" + rateS.replace(/([KM])B\/s$/, " $1B/s") + ") - " + LQW + finalName + RQW + " saved [" + len + "/" + len + "]\n\n");
        }
        if (o.nv) ctx.err(stamp() + " URL:" + u.url + " [" + len + "/" + len + "] -> \"" + finalName + "\" [1]\n");
        files++; bytesTotal += len - start;
        if (toStdout) ctx.out(data);
        else {
          const dir = finalName.replace(/\/[^/]*$/, "");
          if (dir !== finalName && dir) { try { fs.mkdir(dir, { parents: true }); } catch (e) { if (!(e instanceof FsError)) throw e; } }
          try {
            if (o.out != null && o.out !== "-" && files > 1) fs.write(finalName, data, { append: true });
            else fs.write(finalName, data);
            fs.utimes(finalName, r.mtime, r.mtime);
          } catch (e) { if (!(e instanceof FsError)) throw e; ctx.err(finalName + ": " + e.message + "\n"); status = Math.max(status, 3); return null; }
        }
        return { data, u, type: r.type, path: finalName, depth };
      };
      const got = [];
      for (const url of urls) {
        const first = fetch(url, 0);
        if (!first) continue;
        got.push(first);
        if (!o.rec && !o.req) continue;
        // recursive: follow links on the same host
        const seen = new Set([first.u.url]);
        const queue = [first];
        const base0 = first.u.path.replace(/[^/]*$/, "");
        while (queue.length) {
          const cur = queue.shift();
          if (cur.type !== "text/html") continue;
          if (cur.depth >= o.level && !o.req) continue;
          const re = /(?:href|src)="([^"#]+)"/g;
          let m;
          while ((m = re.exec(cur.data))) {
            const link = m[1];
            const isReq = /src=|\.css$/.test(m[0]);
            if (!o.rec && !isReq) continue;
            if (/^(mailto:|javascript:)/.test(link)) continue;
            let abs;
            if (/^[a-z]+:\/\//i.test(link)) abs = link;
            else if (link[0] === "/") abs = cur.u.scheme + "://" + cur.u.host + link;
            else abs = cur.u.scheme + "://" + cur.u.host + cur.u.path.replace(/[^/]*$/, "") + link;
            const nu = webParse(abs);
            if (!nu || nu.host !== cur.u.host) continue;
            nu.path = fs.abs.call({ cwd: "/" }, nu.path) + (/\/$/.test(nu.path) && nu.path !== "/" ? "/" : "");
            if (o.np && !nu.path.startsWith(base0) && !isReq) continue;
            const key = nu.scheme + "://" + nu.host + nu.path;
            if (seen.has(key)) continue;
            seen.add(key);
            const res = fetch(key, cur.depth + 1);
            if (res) { got.push(res); queue.push(res); }
          }
        }
      }
      if ((o.rec || o.req) && got.length && !o.quiet) {
        const el = (ctx.now() - t0) / 1000;
        ctx.err("FINISHED --" + stamp() + "--\nTotal wall clock time: " + (el < 0.1 ? "0.1s" : el.toFixed(1) + "s") + "\nDownloaded: " + files + " files, " + kSize(bytesTotal) + " in " + (bytesTotal / RATE).toFixed(3) + "s (" + (RATE / 1048576).toFixed(2) + " MB/s)\n");
      }
      if (o.conv && got.length) {
        let n = 0;
        for (const g of got) {
          if (g.type !== "text/html" || !g.path || g.path === "-") continue;
          const t = tryRead(fs, g.path);
          if (t == null) continue;
          const dirDepth = g.u.path.replace(/[^/]*$/, "").split("/").filter(Boolean).length;
          const conv = t.replace(/(href|src)="\/([^"]*)"/g, (m0, at, p) => at + "=\"" + "../".repeat(dirDepth) + (p === "" || /\/$/.test(p) ? p + "index.html" : p) + "\"")
            .replace(/(href|src)="([^":]*\/)"/g, (m0, at, p) => at + "=\"" + p + "index.html\"");
          if (conv !== t) fs.write(g.path, conv);
          n++;
        }
        if (!o.quiet) ctx.err("Converted links in " + n + " files in 0 seconds.\n");
      }
      return status;
    },
  });

  /* ---------------------------------------------------------------- */
  /* Disks: parted, fdisk, ddrescue, xorriso, mtools                    */
  /* ---------------------------------------------------------------- */
  const SECT = 512;
  const SDA_SECTORS = 134217728;          // 64 GiB
  const SDB_SECTORS = 30031872;           // the USB stick in /var/log/syslog (15.4 GB)
  // a failing /dev/sdb for ddrescue: two damaged 64 KiB areas, 2 KiB unreadable in each
  const SDB_BAD = [{ at: 0x1d4c0000, len: 0x10000, bad: [[0x7000, 0x400], [0x8c00, 0x400]] }, { at: 0x2a0000000, len: 0x10000, bad: [[0x3000, 0x800]] }];
  G.seedHooks.push((fs) => {
    if (!fs.lexists("/dev/sdb")) {
      const n = fs._put("/dev/sdb", "blk", { mode: 0o660, rdev: 0x810, uid: 0, gid: 6, mtime: G.NOW - 3600000 * 2 });
      void n;
      fs._put("/dev/sdb1", "blk", { mode: 0o660, rdev: 0x811, uid: 0, gid: 6, mtime: G.NOW - 3600000 * 2 });
    }
  });
  const DISK_INFO = {
    "/dev/sda": { sectors: SDA_SECTORS, model: "ATA QEMU HARDDISK (scsi)", fdiskModel: "QEMU HARDDISK   ", id: "6F1D2C3B-8A4E-4F5D-9B21-7C0E5A4D3E10",
      label: "gpt", parts: [{ start: 2048, end: 2099199, fs: "ext4", name: "", flags: [] }, { start: 2099200, end: SDA_SECTORS - 2049, fs: "ext4", name: "", flags: [] }] },
    "/dev/sdb": { sectors: SDB_SECTORS, model: "Generic Flash Disk (scsi)", fdiskModel: "Flash Disk      ", id: "0x2c6a91f4",
      label: "msdos", parts: [{ start: 2048, end: SDB_SECTORS - 1, fs: "fat32", type: "primary", flags: ["lba"], id: "c" }] },
  };
  function diskOpen(ctx, path, write) {
    const fs = ctx.fs;
    let n;
    try { n = fs.stat(path); } catch (e) { if (e instanceof FsError) return { error: e }; throw e; }
    const abs = fs.realpath(path);
    if (n.type === "blk") {
      const info = DISK_INFO[abs];
      if (!info) return { error: new FsError("ENXIO", path) };
      if (!fs.access(path, write ? "rw" : "r")) return { error: new FsError("EACCES", path) };
      const w = work(fs);
      if (!w.disks.has(abs)) w.disks.set(abs, { label: info.label, parts: JSON.parse(JSON.stringify(info.parts)), id: info.id });
      return { key: abs, abs, sectors: info.sectors, model: info.model, fdiskModel: info.fdiskModel, table: w.disks.get(abs), dev: true };
    }
    if (n.type !== "file") return { error: new FsError("EINVAL", path) };
    if (!fs.access(path, write ? "rw" : "r")) return { error: new FsError("EACCES", path) };
    const w = work(fs);
    const key = "ino:" + n.ino;
    if (!w.disks.has(key)) w.disks.set(key, { label: null, parts: [], id: null });
    return { key, abs, sectors: Math.floor(Math.max(n.size, n.data ? n.data.length : 0) / SECT), model: " (file)", table: w.disks.get(key), dev: false };
  }
  // parted's compact sizes: smallest SI unit that keeps the number under 10000
  function partedNum(v) { // whole numbers from 100 up, else 3 significant digits (99.98 shows as 100)
    if (v >= 100) return String(Math.round(v));
    let t = v >= 10 ? v.toFixed(1) : v.toFixed(2);
    if (parseFloat(t) >= 100) return String(Math.round(v));
    if (v < 10 && parseFloat(t) >= 10) t = v.toFixed(1);
    return t;
  }
  function partedSize(bytes, unit) {
    const U = { B: 1, kB: 1e3, MB: 1e6, GB: 1e9, TB: 1e12, KiB: 1024, MiB: 1048576, GiB: 1073741824, TiB: 1099511627776 };
    if (unit === "s") return Math.round(bytes / SECT) + "s";
    if (unit === "B") return Math.round(bytes) + "B";
    if (unit && U[unit]) return partedNum(bytes / U[unit]) + unit;
    for (const u of ["B", "kB", "MB", "GB", "TB"]) if (bytes / U[u] < 10000 || u === "TB") return (u === "B" ? Math.round(bytes) : partedNum(bytes / U[u])) + u;
    return bytes + "B";
  }
  function parseLoc(s, d, unit, isEnd) {
    // -> sector number; d: disk; unit: current default unit
    const total = d.sectors;
    let m = /^(-?[\d.]+)\s*(%|s|B|kB|KB|MB|GB|TB|KiB|MiB|GiB|TiB|k|M|G|T)?$/i.exec(String(s).trim());
    if (!m) return null;
    let v = parseFloat(m[1]);
    let u = m[2] || unit || "MB";
    const mult = { b: 1, kb: 1e3, k: 1e3, mb: 1e6, m: 1e6, gb: 1e9, g: 1e9, tb: 1e12, t: 1e12, kib: 1024, mib: 1048576, gib: 1073741824, tib: 1099511627776 };
    if (u === "%") {
      if (v >= 100) return { sector: total - 1, pct: true, full: true };
      const sec = Math.round((total * v) / 100);
      return { sector: isEnd ? sec - 1 : sec, pct: true };
    }
    if (u === "s") return { sector: Math.round(v), exact: true };
    const bytes = v * mult[u.toLowerCase()];
    const sector = Math.round(bytes / SECT);
    const exact = /i/i.test(u) || u === "B";
    return { sector: isEnd && exact ? sector - 1 : sector, exact };
  }
  function partedPrint(ctx, d, unit, free) {
    const t = d.table;
    const B = (s) => s * SECT;
    let s = "Model: " + d.model + "\nDisk " + d.abs + ": " + partedSize(B(d.sectors), unit === "%" ? null : unit).replace(/^.*$/, (x) => (unit === "%" ? "100%" : x)) + "\n" +
      "Sector size (logical/physical): 512B/512B\nPartition Table: " + (t.label || "unknown") + "\nDisk Flags: \n";
    if (!t.label) return s;
    const fmt = (sec) => (unit === "%" ? (sec * 100 / d.sectors >= 99.995 ? "100%" : (sec * 100 / d.sectors).toFixed(2) + "%") : partedSize(B(sec), unit));
    const gpt = t.label === "gpt";
    const head = gpt ? ["Number", "Start", "End", "Size", "File system", "Name", "Flags"] : ["Number", "Start", "End", "Size", "Type", "File system", "Flags"];
    const rows = [];
    const parts = t.parts.map((p, i) => Object.assign({ num: p.num || i + 1 }, p)).sort((a, b) => a.start - b.start);
    let prevEnd = gpt ? 33 : 0;
    const freeRow = (a, b) => { if (b - a >= 64) rows.push(["", fmt(a), fmt(b + (unit === "s" || unit === "B" ? 0 : 1)), fmt(b - a + 1), "Free Space", "", ""]); };
    for (const p of parts) {
      if (free) freeRow(prevEnd + 1, p.start - 1);
      const size = unit === "%" ? fmt(p.end - p.start + 1) : partedSize(B(p.end - p.start + 1), unit);
      rows.push(gpt ? [" " + p.num, fmt(p.start), fmt(p.end + (unit === "s" || unit === "B" ? 0 : 1)), size, p.fs || "", p.name || "", (p.flags || []).join(", ")]
        : [" " + p.num, fmt(p.start), fmt(p.end + (unit === "s" || unit === "B" ? 0 : 1)), size, p.type || "primary", p.fs || "", (p.flags || []).join(", ")]);
      prevEnd = p.end;
    }
    if (free) freeRow(prevEnd + 1, (gpt ? d.sectors - 34 : d.sectors - 1));
    const all = [head].concat(rows);
    const w = head.map((h, k) => Math.max(...all.map((r) => r[k].length)));
    s += "\n" + all.map((r) => r.map((c, k) => (k === r.length - 1 ? c : rpad(c, w[k]))).join("  ").replace(/\s+$/, "")).join("\n") + "\n";
    return s + "\n";
  }
  // parted -m: "BYT;" then device and partition lines separated by colons
  function partedMachine(d, unit) {
    const t = d.table;
    const B = (n) => n * SECT;
    const f = (n) => partedSize(B(n), unit);
    let s = "BYT;\n" + d.abs + ":" + f(d.sectors) + ":" + (d.dev ? "scsi" : "file") + ":512:512:" + (t.label || "unknown") + ":" + (d.dev ? d.model.replace(/ \(scsi\)$/, "") : "") + ":;\n";
    for (const p of t.parts.slice().sort((x, y) => x.start - y.start)) {
      const flags = (p.flags || []).join(", ");
      s += p.num + ":" + f(p.start) + ":" + f(p.end + (unit === "s" || unit === "B" ? 0 : 1)) + ":" + f(p.end - p.start + 1) + ":" + (p.fs || "") + ":" + (t.label === "gpt" ? p.name || "" : "") + ":" + flags + ";\n";
    }
    return s;
  }
  function partedCommand(ctx, d, words, st) {
    // returns false on error
    const t = d.table;
    const err = (m) => { ctx.err("Error: " + m + "\n"); return false; };
    const cmd = words.shift();
    switch (cmd) {
      case "print": case "p": {
        const what = words.shift();
        if (!t.label && what !== "devices") { ctx.err("Error: " + d.abs + ": unrecognised disk label\n"); ctx.out(st.machine ? partedMachine(d, st.unit) : partedPrint(ctx, d, st.unit, false)); return false; }
        if (what === "devices") { ctx.out("/dev/sda (68.7GB)\n/dev/sdb (15.4GB)\n"); return true; }
        ctx.out(st.machine ? partedMachine(d, st.unit) : partedPrint(ctx, d, st.unit, what === "free"));
        return true;
      }
      case "mklabel": case "mktable": {
        const l = (words.shift() || "").toLowerCase();
        if (["gpt", "msdos"].indexOf(l) < 0) { if (l) ctx.err("parted: invalid token: " + l + "\n"); return err("Expecting a disk label type."); }
        if (t.parts.length && !st.script) ctx.out("Warning: The existing disk label on " + d.abs + " will be destroyed and all data on this disk will be lost. Do you want to continue?\nYes/No? yes\n");
        t.label = l; t.parts = []; t.id = l === "gpt" ? sha1(d.abs + ctx.now()).toUpperCase().replace(/^(.{8})(.{4}).(.{3}).(.{3})(.{12}).*$/, "$1-$2-4$3-8$4-$5") : "0x" + sha1(d.abs + ctx.now()).slice(0, 8);
        return true;
      }
      case "mkpart": {
        if (!t.label) return err(d.abs + ": unrecognised disk label");
        const words0 = words.slice();
        let ptype = null, name = "", fsType = "";
        const FS = /^(ext[234]|xfs|btrfs|fat16|fat32|ntfs|linux-swap|hfs\+?|udf|f2fs)$/;
        if (t.label === "msdos") { if (/^(primary|logical|extended)$/.test(words[0])) ptype = words.shift(); else return err("Expecting a partition type."); }
        else if (words.length > 2 && !FS.test(words[0])) name = words.shift();
        if (words.length > 2 && FS.test(words[0])) fsType = words.shift();
        if (words.length < 2) return err("Expecting a " + (words.length ? "end" : "start") + " point.");
        const a = parseLoc(words.shift(), d, st.unit, false), b = parseLoc(words.shift(), d, st.unit, true);
        if (!a || !b) return err("Invalid number.");
        const gpt = t.label === "gpt";
        let start = a.sector, end = b.sector;
        const lastUsable = d.sectors - (gpt ? 34 : 1);
        if (b.full) {
          // parted aligns the end down to a MiB boundary when that is within its tolerance (half a percent of the disk)
          const aligned = Math.floor((lastUsable + 1) / 2048) * 2048 - 1;
          end = lastUsable - aligned <= d.sectors * 0.005 ? aligned : lastUsable;
        }
        if (!b.exact && !b.pct) end = end - 1;
        const first = gpt ? 34 : 1;
        const locs = words0.filter((w) => /^-?[\d.]+\s*(%|s|B|kB|KB|MB|GB|TB|KiB|MiB|GiB|TiB|k|M|G|T)?$/i.test(w));
        if (start > lastUsable) return err("The location " + locs[0] + " is outside of the device " + d.abs + ".");
        if (end > lastUsable + 1 && !b.full) return err("The location " + locs[locs.length - 1] + " is outside of the device " + d.abs + ".");
        // a start before the first usable sector moves up to it, unless that would overlap a partition
        if (start < first && start >= 0 && !t.parts.some((p) => p.type !== "logical" && !(end < p.start || first > p.end))) start = first;
        if (end > lastUsable) end = lastUsable;
        if (start < first || end > d.sectors - (gpt ? 34 : 1) || end <= start) {
          const rq = b.exact || b.pct ? end : end + 1;
          const cs = Math.max(start, first), ce = start < 2048 ? 2047 : Math.min(rq, d.sectors - (gpt ? 34 : 1));
          const sz = (n) => (n === 0 ? "0.00B" : partedSize(n));
          return err("You requested a partition from " + sz(start * SECT) + " to " + sz(rq * SECT) + " (sectors " + start + ".." + rq + ").\nThe closest location we can manage is " +
            sz(cs * SECT) + " to " + sz(ce * SECT) + " (sectors " + cs + ".." + ce + ").");
        }
        // logical partitions live inside the extended one (numbered from 5); the others must not overlap
        const ext = t.parts.find((p) => p.type === "extended");
        if (ptype === "logical") {
          if (!ext) return err("Can't create a logical partition without an extended partition.");
          if (start <= ext.start) start = ext.start + 2048 > end ? ext.start + 1 : start;
          if (start < ext.start || end > ext.end) return err("Can't have a logical partition outside of the extended partition on " + d.abs + ".");
          if (t.parts.some((p) => p.type === "logical" && !(end < p.start || start > p.end))) return err("Can't have overlapping partitions.");
        } else {
          if (ptype === "extended" && ext) return err("Too many extended partitions.");
          if (t.parts.some((p) => p.type !== "logical" && !(end < p.start || start > p.end))) return err("Can't have overlapping partitions.");
        }
        if (start % 2048) ctx.err("Warning: The resulting partition is not properly aligned for best performance: " + start + "s % 2048s != 0s\n");
        let num = ptype === "logical" ? 5 : 1;
        while (t.parts.some((p) => p.num === num)) num++;
        if (t.label === "msdos" && t.parts.filter((p) => p.type !== "logical").length >= 4 && ptype !== "logical") return err("Too many primary partitions.");
        t.parts.push({ num, start, end, name, fs: "", type: ptype || "primary", flags: t.label === "msdos" && (fsType === "fat32" || ptype === "extended") ? ["lba"] : [], mkfs: fsType });
        t.parts.sort((x, y) => x.start - y.start);
        t.parts.forEach((p, i) => { if (!p.num) p.num = i + 1; });
        return true;
      }
      case "rm": {
        const n = parseInt(words.shift(), 10);
        const k = t.parts.findIndex((p, i) => (p.num || i + 1) === n);
        if (k < 0) return err("Partition doesn't exist.");
        t.parts.splice(k, 1);
        return true;
      }
      case "name": {
        const n = parseInt(words.shift(), 10);
        const p = t.parts.find((x, i) => (x.num || i + 1) === n);
        if (!p) return err("Partition doesn't exist.");
        if (t.label !== "gpt") return err("msdos disk labels do not support partition names.");
        p.name = words.join(" ");
        return true;
      }
      case "set": case "toggle": {
        const n = parseInt(words.shift(), 10);
        const p = t.parts.find((x, i) => (x.num || i + 1) === n);
        if (!p) return err("Partition doesn't exist.");
        const flag = words.shift();
        const on = cmd === "toggle" ? p.flags.indexOf(flag) < 0 : words.shift() !== "off";
        // on GPT the boot flag is the EFI System Partition flag: parted shows both
        const same = t.label === "gpt" && (flag === "boot" || flag === "esp") ? ["boot", "esp"] : [flag];
        p.flags = p.flags.filter((f) => same.indexOf(f) < 0);
        if (on) p.flags.push(...same);
        return true;
      }
      case "resizepart": {
        const n = parseInt(words.shift(), 10);
        const p = t.parts.find((x, i) => (x.num || i + 1) === n);
        if (!p) return err("Partition doesn't exist.");
        const b = parseLoc(words.shift(), d, st.unit, true);
        if (!b) return err("Invalid number.");
        p.end = b.pct ? d.sectors - (t.label === "gpt" ? 34 : 1) : b.sector - (b.exact ? 0 : 1);
        return true;
      }
      case "unit": {
        const u = words.shift();
        if (!/^(s|B|kB|MB|GB|TB|KiB|MiB|GiB|TiB|%|cyl|chs|compact)$/.test(u || "")) return err("Invalid unit");
        st.unit = u === "compact" ? null : u;
        return true;
      }
      case "help": case "h": ctx.out(PARTED_HELP); return true;
      case "version": ctx.out("parted (GNU parted) 3.7.13\n"); return true;
      case "quit": case "q": st.quit = true; return true;
      case "select": return err("select is not available in this sandbox; give the device on the command line.");
      default: return err("Unknown command: " + cmd);
    }
  }
  const PARTED_HELP = "  align-check TYPE N                       check partition N for TYPE(min|opt) alignment\n  help [COMMAND]                           print general help, or help on COMMAND\n" +
    "  mklabel,mktable LABEL-TYPE               create a new disklabel (partition table)\n  mkpart PART-TYPE [FS-TYPE] START END     make a partition\n" +
    "  name NUMBER NAME                         name partition NUMBER as NAME\n  print [devices|free|list,all]            display the partition table, or available devices, or free space, or all found partitions\n" +
    "  quit                                     exit program\n  resizepart NUMBER END                    resize partition NUMBER\n  rm NUMBER                                delete partition NUMBER\n" +
    "  set NUMBER FLAG STATE                    change the FLAG on partition NUMBER\n  toggle [NUMBER [FLAG]]                   toggle the state of FLAG on partition NUMBER\n" +
    "  unit UNIT                                set the default unit to UNIT\n  version                                  display the version number and copyright information of GNU Parted\n";
  reg("parted", {
    pkg: "parted", version: "3.7.13", summary: "a partition manipulation program", sim: true, ownHelp: true,
    usage: "parted [OPTION]... [DEVICE [COMMAND [PARAMETERS]...]...]",
    versionText: "parted (GNU parted) 3.7.13\nCopyright (C) 2025 Free Software Foundation, Inc.\nLicense GPLv3+: GNU GPL version 3 or later <https://gnu.org/licenses/gpl.html>.\n" +
      "This is free software: you are free to change and redistribute it.\nThere is NO WARRANTY, to the extent permitted by law.\n\nWritten by <http://git.debian.org/?p=parted/parted.git;a=blob_plain;f=AUTHORS>.\n",
    flags: { "-l": "lists partition layout on all block devices", "--list": "lists partition layout on all block devices", "-s": "never prompts for user intervention",
      "--script": "never prompts for user intervention", "-m": "displays machine parseable output (accepted)", "-a": "alignment for new partitions (accepted)", "-h": "displays this help message", "-v": "displays the version",
      "print": "display the partition table", "mklabel": "create a new partition table: gpt or msdos", "mkpart": "make a partition: mkpart NAME|TYPE [FS] START END", "rm": "delete partition NUMBER", "unit": "set the unit: s, B, MB, GB, MiB, GiB, %" },
    description: [
      "parted creates, deletes, resizes and lists partitions. Give it a device (or a disk image file) and commands: parted -s disk.img mklabel gpt, parted -s disk.img mkpart primary ext4 1MiB 100%, parted disk.img print. Without commands it starts an interactive (parted) prompt, which reads from standard input here.",
      "In this sandbox /dev/sda (64 GiB, the system disk) and /dev/sdb (a 15.4 GB USB stick) belong to root, as on a real system; practise on an image file instead: truncate -s 1G disk.img. Partition tables are remembered per terminal; no data is moved.",
    ],
    examples: [["truncate -s 1G disk.img; parted -s disk.img mklabel gpt", "a new GPT label on an image"], ["parted -s disk.img mkpart data ext4 1MiB 100%", "one partition filling the disk"], ["parted disk.img unit MiB print", "show it in MiB"]],
    seeAlso: ["fdisk", "mkfs"],
    fn(ctx) {
      const a = ctx.args.slice();
      const st = { unit: null, script: false, quit: false };
      let machine = false;
      let list = false;
      while (a.length && /^-/.test(a[0])) {
        const x = a.shift();
        if (x === "-s" || x === "--script") st.script = true;
        else if (x === "-l" || x === "--list") list = true;
        else if (x === "-h" || x === "--help") { ctx.out("Usage: parted [OPTION]... [DEVICE [COMMAND [PARAMETERS]...]...]\nApply COMMANDs with PARAMETERS to DEVICE.  If no COMMAND(s) are given, run in\ninteractive mode.\n\nOPTIONs:\n" +
          "  -h, --help                      displays this help message\n  -l, --list                      lists partition layout on all block devices\n  -m, --machine                   displays machine parseable output\n" +
          "  -s, --script                    never prompts for user intervention\n  -v, --version                   displays the version\n  -a, --align=[none|cyl|min|opt]  alignment for new partitions\n\nCOMMANDs:\n" + PARTED_HELP + "\nReport bugs to bug-parted@gnu.org\n"); return 0; }
        else if (x === "-v" || x === "--version") { ctx.out(ctx.def.versionText); return 0; }
        else if (x === "-a" || x === "--align") a.shift();
        else if (x === "-m" || x === "--machine") machine = true;
        else if (/^(-f|--fix|--align=.*)$/.test(x)) continue;
        else { ctx.err("parted: invalid option -- '" + x.replace(/^-+/, "") + "'\nUsage: parted [OPTION]... [DEVICE [COMMAND [PARAMETERS]...]...]\n"); return 1; }
      }
      if (list) {
        let any = false;
        for (const dev of ["/dev/sda", "/dev/sdb"]) {
          const d = diskOpen(ctx, dev, false);
          if (d.error) continue;
          any = true;
          ctx.out(partedPrint(ctx, d, null, false));
        }
        if (!any) ctx.err("Error: no devices found: /dev/sda and /dev/sdb belong to root (try sudo parted -l)\n");
        return 0;
      }
      const devArg = a.shift() || "/dev/sda";
      const d = diskOpen(ctx, devArg, true);
      if (d.error) {
        if (d.error.code === "ENOENT") ctx.err("Error: Could not stat device " + devArg + " - No such file or directory.\n");
        else if (d.error.code === "EACCES") ctx.err("Error: Could not stat device " + devArg + " - Permission denied.\n");
        else ctx.err("Error: Error opening " + devArg + ": " + d.error.message + "\n");
        return 1;
      }
      if (d.dev && ctx.fs.mountOf && /^\/dev\/sda/.test(d.abs) && a.some((w) => /^(mklabel|mktable|rm|mkpart|resizepart)$/.test(w))) {
        ctx.err("Warning: Partition(s) on " + d.abs + " are being used.\n");
        if (st.script) return 1;
      }
      st.machine = machine;
      if (a.length) {
        // script: commands follow on the command line
        while (a.length) {
          const cmd = a[0];
          const n = { print: 0, p: 0, mklabel: 1, mktable: 1, mkpart: null, rm: 1, name: 2, set: 3, toggle: 2, unit: 1, resizepart: 2, help: 0, version: 0, quit: 0 }[cmd];
          let words;
          if (n === undefined) { ctx.out(PARTED_HELP.replace(/^/, "Usage: parted [OPTION]... [DEVICE [COMMAND [PARAMETERS]...]...]\n")); return 0; }
          if (cmd === "mkpart") {
            let k = 1;
            const rest = a.slice(1);
            const isLoc = (x) => /^-?[\d.]+\s*(%|s|B|kB|KB|MB|GB|TB|KiB|MiB|GiB|TiB)?$/i.test(x || "");
            let cnt = 0;
            for (; k < a.length; k++) { if (isLoc(a[k])) cnt++; if (cnt === 2) break; }
            void rest;
            words = a.splice(0, k + 1);
          } else if (cmd === "print" || cmd === "p") words = a.splice(0, a[1] === "free" || a[1] === "all" || a[1] === "devices" ? 2 : 1);
          else words = a.splice(0, n + 1);
          if (!partedCommand(ctx, d, words, st)) return 1;
          if (st.quit) break;
        }
        return 0;
      }
      // interactive: commands from standard input
      ctx.out("GNU Parted 3.7.13\nUsing " + d.abs + "\nWelcome to GNU Parted! Type 'help' to view a list of commands.\n");
      const L = lines(ctx.stdin);
      for (const l of L) {
        ctx.out("(parted) ");
        if (!l.trim()) { ctx.out("\n"); continue; }
        ctx.out(l + "\n");
        partedCommand(ctx, d, l.trim().split(/\s+/), st);
        if (st.quit) return 0;
      }
      ctx.out("(parted) ");
      if (ctx.stdinTTY) ctx.err("\n(parted reads its commands from standard input in this sandbox, e.g. printf 'print\\nquit\\n' | parted disk.img; or give them on the command line with -s.)\n");
      else ctx.out("\n");
      return 0;
    },
  });
  // util-linux style sizes: 511M, 63G, 14.3G
  function humanSize(bytes, spaced) {
    const u = ["B", "K", "M", "G", "T", "P"];
    let i = 0, v = bytes;
    while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
    let s = (Math.round(v * 10) / 10).toFixed(1).replace(/\.0$/, "");
    if (spaced) { s = (Math.round(v * 100) / 100).toFixed(2).replace(/\.?0+$/, ""); return s + " " + (i ? u[i] + "iB" : "B"); }
    return s + u[i];
  }
  const GPT_TYPES = { "": "Linux filesystem", ext4: "Linux filesystem", ext3: "Linux filesystem", xfs: "Linux filesystem", btrfs: "Linux filesystem", fat32: "Microsoft basic data", "linux-swap": "Linux swap", esp: "EFI System" };
  const DOS_TYPES = { 83: "Linux", c: "W95 FAT32 (LBA)", b: "W95 FAT32", 82: "Linux swap / Solaris", 7: "HPFS/NTFS/exFAT", 5: "Extended", ef: "EFI (FAT-12/16/32)", "8e": "Linux LVM" };
  function fdiskList(ctx, d, name) {
    const t = d.table;
    let s = "Disk " + name + ": " + humanSize(d.sectors * SECT, true) + ", " + d.sectors * SECT + " bytes, " + d.sectors + " sectors\n";
    if (d.dev) s += "Disk model: " + d.fdiskModel + "\n";
    s += "Units: sectors of 1 * 512 = 512 bytes\nSector size (logical/physical): 512 bytes / 512 bytes\nI/O size (minimum/optimal): 512 bytes / 512 bytes\n";
    if (!t.label) return s;
    s += "Disklabel type: " + (t.label === "msdos" ? "dos" : "gpt") + "\nDisk identifier: " + t.id + "\n";
    if (!t.parts.length) return s;
    const gpt = t.label === "gpt";
    const head = gpt ? ["Device", "Start", "End", "Sectors", "Size", "Type"] : ["Device", "Boot", "Start", "End", "Sectors", "Size", "Id", "Type"];
    const rows = t.parts.map((p, i) => {
      const dev = name + (/\d$/.test(name) ? "p" : "") + (p.num || i + 1);
      const sz = humanSize((p.end - p.start + 1) * SECT);
      if (gpt) return [dev, String(p.start), String(p.end), String(p.end - p.start + 1), sz, p.flags.indexOf("esp") >= 0 ? "EFI System" : p.ptype || GPT_TYPES[p.fs || p.mkfs || ""] || "Linux filesystem"];
      const id = p.id || (p.mkfs === "fat32" ? "c" : p.mkfs === "linux-swap" ? "82" : "83");
      return [dev, p.flags.indexOf("boot") >= 0 ? "*" : "", String(p.start), String(p.end), String(p.end - p.start + 1), sz, id, DOS_TYPES[id] || "Unknown"];
    });
    const all = [head].concat(rows);
    const w = head.map((h, k) => Math.max(...all.map((r) => r[k].length)));
    const left = gpt ? [0, 5] : [0, 1, 7];
    s += "\n" + all.map((r) => r.map((c, k) => (left.indexOf(k) >= 0 ? (k === r.length - 1 ? c : rpad(c, w[k])) : pad(c, w[k]))).join(" ").replace(/\s+$/, "")).join("\n") + "\n";
    return s;
  }
  reg("fdisk", {
    pkg: "util-linux", version: "2.42.4", summary: "manipulate disk partition table", sim: true,
    usage: "fdisk [options] <disk>      change partition table\n       fdisk [options] -l [<disk>...] list partition table(s)",
    versionText: "fdisk from util-linux 2.42.4\n",
    flags: { "-l": "display partitions and exit", "--list": "display partitions and exit", "-x": "like --list but with more details (accepted)", "-b": "physical and logical sector size (accepted)", "-w": "wipe signatures (accepted)" },
    description: [
      "fdisk is a menu-driven program for creating and changing partition tables (GPT and DOS/MBR). fdisk -l lists them. In the menu: m help, p print, g new GPT table, o new DOS table, n new partition, d delete, t change type, w write and quit, q quit without saving.",
      "fdisk comes from util-linux; GNU's partition editor is parted. In this sandbox fdisk reads its menu answers from standard input, e.g. printf 'g\\nn\\n\\n\\n+100M\\nw\\n' | fdisk disk.img.",
    ],
    examples: [["fdisk -l disk.img", "list the partitions of an image"], ["printf 'g\\nn\\n\\n\\n\\nw\\n' | fdisk disk.img", "new GPT table with one partition"]],
    seeAlso: ["parted"],
    fn(ctx) {
      const r = ctx.getopt({ short: "lxb:wL::u::", long: { list: "l", "list-details": "x", "sector-size": "b", wipe: "w", color: "L::", units: "u::" } });
      if (r.error) return ctx.usage(r.error);
      if (r.opts.l || r.opts.x) {
        const devs = r.rest.length ? r.rest : ["/dev/sda", "/dev/sdb"];
        let st = 0, first = true;
        for (const dv of devs) {
          const d = diskOpen(ctx, dv, false);
          if (d.error) { if (r.rest.length) { ctx.err("fdisk: cannot open " + dv + ": " + d.error.message + "\n"); st = 1; } continue; }
          ctx.out((first ? "" : "\n") + fdiskList(ctx, d, dv));
          first = false;
        }
        return st;
      }
      if (!r.rest.length) { ctx.err("Usage:\n fdisk [options] <disk>         change partition table\n fdisk [options] -l [<disk>...]  list partition table(s)\n\nDisplay or manipulate a disk partition table.\n\nFor more details see fdisk(8).\n"); return 1; }
      const name = r.rest[0];
      const d = diskOpen(ctx, name, true);
      if (d.error) { ctx.err("fdisk: cannot open " + name + ": " + d.error.message + "\n"); return 1; }
      const t = d.table;
      const work0 = JSON.parse(JSON.stringify(t));
      const tb = work0;
      ctx.out("\nWelcome to fdisk (util-linux 2.42.4).\nChanges will remain in memory only, until you decide to write them.\nBe careful before using the write command.\n\n");
      if (!tb.label) ctx.out("Device does not contain a recognized partition table.\nCreated a new DOS (MBR) disklabel with disk identifier 0x" + sha1(name).slice(0, 8) + ".\n");
      if (!tb.label) { tb.label = "msdos"; tb.id = "0x" + sha1(name).slice(0, 8); }
      const input = lines(ctx.stdin);
      let ip = 0, dosWarned = false;
      const ask = (q) => { ctx.out(q); return ip < input.length ? input[ip++] : null; };
      const view = () => ({ sectors: d.sectors, table: tb, dev: d.dev, fdiskModel: d.fdiskModel });
      for (;;) {
        const c = ask("\nCommand (m for help): ");
        if (c == null) { ctx.out("\n"); return 0; }
        const k = c.trim();
        if (k === "") continue;
        if (k === "m") {
          ctx.out("\nHelp:\n\n  Generic\n   d   delete a partition\n   F   list free unpartitioned space\n   l   list known partition types\n   n   add a new partition\n   p   print the partition table\n" +
            "   t   change a partition type\n   v   verify the partition table\n   i   print information about a partition\n\n  Save & Exit\n   w   write table to disk and exit\n   q   quit without saving changes\n\n" +
            "  Create a new label\n   g   create a new empty GPT partition table\n   G   create a new empty SGI (IRIX) partition table\n   o   create a new empty MBR (DOS) partition table\n   s   create a new empty Sun partition table\n\n");
          continue;
        }
        if (k === "p") { ctx.out(fdiskList(ctx, view(), name)); continue; }
        if (k === "g" || k === "o") {
          tb.label = k === "g" ? "gpt" : "msdos"; tb.parts = [];
          tb.id = k === "g" ? sha1(name + ip).toUpperCase().replace(/^(.{8})(.{4}).(.{3}).(.{3})(.{12}).*$/, "$1-$2-4$3-8$4-$5") : "0x" + sha1(name + ip).slice(0, 8);
          ctx.out(k === "g" ? "Created a new GPT disklabel (GUID: " + tb.id + ").\n" : "Created a new DOS (MBR) disklabel with disk identifier " + tb.id + ".\n");
          continue;
        }
        if (k === "q") return 0;
        if (k === "w") {
          t.label = tb.label; t.parts = tb.parts; t.id = tb.id;
          ctx.out("The partition table has been altered.\n" + (d.dev ? "Calling ioctl() to re-read partition table.\nSyncing disks.\n" : "") + "\n");
          return 0;
        }
        if (k === "d") {
          if (!tb.parts.length) { ctx.out("No partition is defined yet!\n"); continue; }
          let n = tb.parts.length === 1 ? tb.parts[0].num || 1 : parseInt(ask("Partition number (" + tb.parts.map((p, i) => p.num || i + 1).join(",") + ", default " + (tb.parts[tb.parts.length - 1].num || tb.parts.length) + "): ") || String(tb.parts[tb.parts.length - 1].num || tb.parts.length), 10);
          if (tb.parts.length === 1) ctx.out("Selected partition " + n + "\n");
          const idx = tb.parts.findIndex((p, i) => (p.num || i + 1) === n);
          if (idx < 0) { ctx.out("Value out of range.\n"); continue; }
          tb.parts.splice(idx, 1);
          ctx.out("Partition " + n + " has been deleted.\n");
          continue;
        }
        if (k === "n") {
          const gpt = tb.label === "gpt";
          if (gpt && t.label === "msdos" && !dosWarned) { dosWarned = true; ctx.out("The device contains 'dos' signature in the first sector; it will not be wiped unless you create a new partition table. Alternatively, use wipefs(8).\n".replace("contains 'dos'", "contains a 'dos'")); }
          const maxN = gpt ? 128 : 4;
          let num = 1; while (tb.parts.some((p) => p.num === num)) num++;
          if (num > maxN) { ctx.out("No free sectors available.\n"); continue; }
          if (!gpt) { const pt = ask("Partition type\n   p   primary (" + tb.parts.length + " primary, 0 extended, " + (4 - tb.parts.length) + " free)\n   e   extended (container for logical partitions)\nSelect (default p): "); if (pt == null || pt.trim() === "") ctx.out("\nUsing default response p.\n"); } // only when the answer is empty
          const nAns = ask("Partition number (" + num + "-" + maxN + ", default " + num + "): ");
          if (nAns && /^\d+$/.test(nAns.trim())) num = +nAns.trim();
          const lastUsable = gpt ? d.sectors - 34 : d.sectors - 1;
          let firstFree = 2048;
          for (const p of tb.parts.slice().sort((x, y) => x.start - y.start)) if (p.start <= firstFree && p.end >= firstFree) firstFree = Math.ceil((p.end + 1) / 2048) * 2048;
          const s1 = ask("First sector (" + firstFree + "-" + lastUsable + ", default " + firstFree + "): ");
          const start = s1 && /^\d+$/.test(s1.trim()) ? +s1.trim() : firstFree;
          let nextStart = lastUsable + 1;
          for (const p of tb.parts) if (p.start > start && p.start < nextStart) nextStart = p.start;
          const defEnd = gpt && nextStart > lastUsable ? Math.floor((lastUsable + 1) / 2048) * 2048 - 1 : nextStart - 1;
          const s2 = ask("Last sector, +/-sectors or +/-size{K,M,G,T,P} (" + start + "-" + (nextStart - 1) + ", default " + defEnd + "): ");
          let end = defEnd;
          const m = s2 && /^\+(\d+)([KMGTP])?$/i.exec(s2.trim());
          if (m) end = start + (m[2] ? Math.round(+m[1] * Math.pow(1024, " KMGTP".indexOf(m[2].toUpperCase())) / SECT) : +m[1]) - 1;
          else if (s2 && /^\d+$/.test(s2.trim())) end = +s2.trim();
          if (end > nextStart - 1 || end < start) { ctx.out("Value out of range.\n"); continue; }
          tb.parts.push({ num, start, end, name: "", fs: "", type: "primary", flags: [], mkfs: "" });
          tb.parts.sort((x, y) => x.start - y.start);
          ctx.out("\nCreated a new partition " + num + " of type '" + (gpt ? "Linux filesystem" : "Linux") + "' and of size " + humanSize((end - start + 1) * SECT).replace(/([KMGTP])$/, " $1iB") + ".\n");
          continue;
        }
        if (k === "t") {
          const n = tb.parts.length === 1 ? (tb.parts[0].num || 1) : parseInt(ask("Partition number: ") || "1", 10);
          const p = tb.parts.find((x, i) => (x.num || i + 1) === n);
          if (!p) { ctx.out("Value out of range.\n"); continue; }
          const ty = (ask("Partition type or alias (type L to list all): ") || "").trim();
          if (tb.label === "gpt") { p.ptype = { 1: "EFI System", 19: "Linux swap", 20: "Linux filesystem", 11: "Microsoft basic data", uefi: "EFI System", swap: "Linux swap", linux: "Linux filesystem" }[ty.toLowerCase()] || "Linux filesystem"; ctx.out("Changed type of partition 'Linux filesystem' to '" + p.ptype + "'.\n"); }
          else { const id = ty.toLowerCase().replace(/^0x/, ""); p.id = DOS_TYPES[id] ? id : "83"; ctx.out("Changed type of partition 'Linux' to '" + DOS_TYPES[p.id] + "'.\n"); }
          continue;
        }
        if (k === "v") { ctx.out("No errors detected.\n"); continue; }
        ctx.out(k + ": unknown command\n");
      }
    },
  });
  knownMissing("sfdisk", "cfdisk", "gdisk", "sgdisk", "partprobe", "mkfs", "mkfs.ext4", "mkfs.vfat", "ddrescuelog", "mmd", "mrd", "mlabel", "mattrib", "mmove", "mren", "mdeltree", "mkisofs", "genisoimage", "cdrecord");

  /* ---- GNU ddrescue ---- */
  function ddNum(n) {
    let v = n, k = 0;
    const p = ["B", "kB", "MB", "GB", "TB", "PB"];
    while (v >= 100000 && k < p.length - 1) { v = Math.floor(v / 1000); k++; }
    if (k === 0 && v >= 10000) { v = Math.floor(v / 1000); k = 1; }
    return v + " " + p[k];
  }
  function ddTime(s) {
    s = Math.round(s);
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    if (h) return h + "h " + m + "m";
    if (m) return m + "m " + sec + "s";
    return sec + "s";
  }
  function ddStatus(o) {
    const f11 = (s) => pad(s, 11), f12 = (s) => pad(s, 12);
    return "     ipos:" + f11(ddNum(o.ipos)) + ", non-trimmed:" + f11(ddNum(o.nontrim)) + ",   current rate:" + f12(ddNum(o.cur) + "/s") + "\n" +
      "     opos:" + f11(ddNum(o.ipos)) + ", non-scraped:" + f11(ddNum(o.nonscr)) + ",   average rate:" + f12(ddNum(o.avg) + "/s") + "\n" +
      "non-tried:" + f11(ddNum(o.nontried)) + ",  bad-sector:" + f11(ddNum(o.bad)) + ",     error rate:" + f12("0 B/s") + "\n" +
      "  rescued:" + f11(ddNum(o.rescued)) + ",   bad areas:" + f11(String(o.areas)) + ",       run time:" + f12(ddTime(o.time)) + "\n" +
      "pct rescued:" + pad((Math.floor((o.rescued / o.size) * 10000) / 100).toFixed(2) + "%", 9) + ", read errors:" + f11(String(o.errors)) + ", remaining time:" + f12("n/a") + "\n" +
      "                               time since last successful read:" + f12(o.time ? "0s" : "n/a") + "\n";
  }
  const hx = (n) => "0x" + pad(n.toString(16).toUpperCase(), 8, "0");
  reg("ddrescue", {
    pkg: "ddrescue", version: "1.30", summary: "data recovery tool", sim: true,
    usage: "ddrescue [options] infile outfile [mapfile]",
    versionText: "GNU ddrescue 1.30\nCopyright (C) 2025 Antonio Diaz Diaz.\nLicense GPLv2+: GNU GPL version 2 or later <http://gnu.org/licenses/gpl.html>\nThis is free software: you are free to change and redistribute it.\nThere is NO WARRANTY, to the extent permitted by law.\n",
    flags: { "-n": "skip the scraping phase", "--no-scrape": "skip the scraping phase", "-r": "exit after N retry passes (-1=infinity)", "--retry-passes": "exit after N retry passes",
      "-f": "overwrite non-regular output files", "--force": "overwrite non-regular output files", "-d": "use direct disc access for input file", "--idirect": "use direct disc access for input file",
      "-v": "be verbose", "--verbose": "be verbose", "-q": "suppress all messages", "--quiet": "suppress all messages", "-S": "use sparse writes for output file", "--sparse": "use sparse writes for output file" },
    description: [
      "ddrescue copies data from a failing disk, block by block. It copies the easy parts first, skips areas that fail to read, then comes back to trim and scrape them sector by sector. The mapfile records what is done, so you can stop and run the same command again to continue, or retry only the bad parts (-r).",
      "Always copy to an image file on a healthy disk and work on the copy. In this sandbox /dev/sdb is a 15.4 GB stick with two damaged spots; the image is kept as a sparse file (its size is real, its contents are not stored).",
    ],
    examples: [["sudo ddrescue -n /dev/sdb disk.img disk.map", "first pass: rescue the good areas"], ["sudo ddrescue -r3 /dev/sdb disk.img disk.map", "then retry the bad areas"], ["ddrescue old.img new.img new.map", "copy an image file"]],
    seeAlso: ["dd"],
    fn(ctx) {
      const r = ctx.getopt({ short: "nr:fdvqSb:", long: { "no-scrape": "n", "retry-passes": "r", force: "f", idirect: "d", verbose: "v", quiet: "q", sparse: "S", "sector-size": "b" } });
      if (r.error) return ctx.usage(r.error);
      const [inf, outf, mapf] = r.rest;
      if (!outf) { ctx.err("ddrescue: Both input and output files must be specified.\nTry 'ddrescue --help' for more information.\n"); return 1; }
      if (r.rest.length > 3) { ctx.err("ddrescue: Too many files.\nTry 'ddrescue --help' for more information.\n"); return 1; }
      const fs = ctx.fs;
      const quiet = r.opts.q;
      let n;
      try { n = fs.stat(inf); } catch (e) { if (!(e instanceof FsError)) throw e; ctx.err("ddrescue: " + inf + ": Can't open input file: " + e.message + "\n"); return 1; }
      if (!fs.access(inf, "r")) { ctx.err("ddrescue: " + inf + ": Can't open input file: Permission denied\n"); return 1; }
      if (!quiet) ctx.out("GNU ddrescue 1.30\n"); // printed once the input file opened
      const failing = n.type === "blk" && fs.realpath(inf) === "/dev/sdb";
      const size = n.type === "blk" ? (DISK_INFO[fs.realpath(inf)] || { sectors: 0 }).sectors * SECT : n.size;
      if (fs.exists(outf) && fs.stat(outf).type !== "file" && !r.opts.f) { ctx.err("ddrescue: Output file exists and is not a regular file.\nddrescue: Use '--force' if you really want to overwrite it, but be\n          aware that all existing data in the output file will be lost.\n"); return 1; }
      // blocks: [pos, size, status]
      let blocks = [[0, size, "?"]];
      const prior = mapf ? tryRead(fs, mapf) : null;
      const start = ctx.now();
      let pass = 1;
      if (prior) {
        const L = lines(prior).filter((l) => !/^#/.test(l));
        const bl = L.slice(1).map((l) => l.trim().split(/\s+/)).filter((x) => x.length >= 3).map((x) => [parseInt(x[0], 16), parseInt(x[1], 16), x[2]]);
        if (bl.length) blocks = bl;
      }
      const stat = () => {
        const o = { rescued: 0, nontried: 0, nontrim: 0, nonscr: 0, bad: 0, areas: 0 };
        for (const [, sz, s] of blocks) {
          if (s === "+") o.rescued += sz; else if (s === "?") o.nontried += sz; else if (s === "*") o.nontrim += sz; else if (s === "/") o.nonscr += sz; else if (s === "-") { o.bad += sz; o.areas++; }
        }
        return o;
      };
      if (prior && !quiet) {
        const s0 = stat();
        ctx.out("Press Ctrl-C to interrupt\nInitial status (read from mapfile)\nrescued: " + ddNum(s0.rescued) + ", tried: " + ddNum(s0.nontrim + s0.nonscr + s0.bad) + ", bad-sector: " + ddNum(s0.bad) + ", bad areas: " + s0.areas + "\n\nCurrent status\n");
      } else if (!quiet) ctx.out("Press Ctrl-C to interrupt\n");
      // simulate the passes
      const bad = failing ? SDB_BAD : [];
      const newBlocks = [];
      let errors = 0;
      const mark = (pos, sz, s) => { if (sz > 0) newBlocks.push([pos, sz, s]); };
      let cursor = 0;
      const prevStatus = (pos) => { for (const [p, sz, s] of blocks) if (pos >= p && pos < p + sz) return s; return "?"; };
      for (const b of bad) {
        mark(cursor, b.at - cursor, "+");
        const already = prevStatus(b.at);
        if (r.opts.n && already === "?") {
          // copy, trim: edges rescued, the middle stays non-scraped, the first and last bad sectors found
          const first = b.bad[0][0], lastEnd = b.bad[b.bad.length - 1][0] + b.bad[b.bad.length - 1][1];
          mark(b.at, first, "+");
          mark(b.at + first, SECT, "-");
          mark(b.at + first + SECT, lastEnd - first - 2 * SECT, "/");
          mark(b.at + lastEnd - SECT, SECT, "-");
          mark(b.at + lastEnd, b.len - lastEnd, "+");
          errors += 2;
        } else {
          let p = 0;
          for (const [o2, l2] of b.bad) { mark(b.at + p, o2 - p, "+"); mark(b.at + o2, l2, "-"); p = o2 + l2; errors += l2 / SECT; }
          mark(b.at + p, b.len - p, "+");
        }
        cursor = b.at + b.len;
      }
      mark(cursor, size - cursor, "+");
      // merge neighbours with the same status
      blocks = [];
      for (const b of newBlocks) { const l = blocks[blocks.length - 1]; if (l && l[2] === b[2] && l[0] + l[1] === b[0]) l[1] += b[1]; else blocks.push(b.slice()); }
      const s = stat();
      const rate = failing ? 30 * 1000 * 1000 : 200 * 1000 * 1000;
      const secs = prior ? (s.bad ? 41 : 1) : Math.max(0, Math.round(size / rate));
      ctx.sleep(secs * 1000);
      // write the output
      try {
        if (failing) {
          const node = fs.write(outf, "");
          node.size = size; // sparse image: the size is real, the contents are not stored
        } else {
          const data = fs.read(inf);
          fs.write(outf, data);
        }
      } catch (e) { if (!(e instanceof FsError)) throw e; ctx.err("ddrescue: " + outf + ": Can't open output file: " + e.message + "\n"); return 1; }
      if (!quiet) {
        ctx.out(ddStatus({ ipos: blocks.length ? Math.max(0, size - (size % 65536 || 65536)) : 0, nontrim: s.nontrim, nonscr: s.nonscr, nontried: s.nontried, bad: s.bad, rescued: s.rescued,
          areas: s.areas, cur: secs ? Math.round(size / Math.max(1, secs) / 1000) * 1000 : 0, avg: secs ? Math.round(s.rescued / secs) : s.rescued, time: secs, size, errors }) + "Finished\n");
      }
      if (mapf) {
        let m = "# Mapfile. Created by GNU ddrescue version 1.30\n# Command line: ddrescue " + ctx.args.join(" ") + "\n# Start time:   " + isoTime(start) + "\n# Current time: " + isoTime(ctx.now()) + "\n# Finished\n" +
          "# current_pos  current_status  current_pass\n" + hx(Math.max(0, size - 65536)) + "     +               " + pass + "\n#      pos        size  status\n";
        for (const [p, sz, st2] of blocks) m += hx(p) + "  " + hx(sz) + "  " + st2 + "\n";
        try { fs.write(mapf, m); } catch (e) { if (!(e instanceof FsError)) throw e; ctx.err("ddrescue: " + mapf + ": Can't open mapfile: " + e.message + "\n"); return 1; }
      }
      return 0;
    },
  });

  /* ---- GNU xorriso: real ISO 9660 images (with Rock Ridge names and modes) ---- */
  function isoDateRec(ms) {
    const d = new Date(ms);
    return String.fromCharCode(d.getUTCFullYear() - 1900, d.getUTCMonth() + 1, d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds(), 0);
  }
  const both32 = (n) => u32le(n) + u32be(n);
  const both16 = (n) => u16le(n) + u16be(n);
  function isoRecord(name, lba, len, isDir, mtime, su) {
    const nm = name;
    let r = String.fromCharCode(0) + "\0" + both32(lba) + both32(len) + isoDateRec(mtime) + String.fromCharCode(isDir ? 2 : 0) + "\0\0" + both16(1) + String.fromCharCode(nm.length) + nm;
    if (r.length % 2) r += "\0";
    r += su || "";
    return String.fromCharCode(r.length) + r.slice(1);
  }
  function rrEntries(realName, node, first) {
    let s = "";
    if (first) s += "SP\x07\x01\xbe\xef\x00";
    s += "PX\x2c\x01" + both32(node.mode | (node.type === "dir" ? 0o040000 : 0o100000)) + both32(node.nlink || 1) + both32(node.uid) + both32(node.gid) + both32(node.ino || 0);
    if (realName != null) s += "NM" + String.fromCharCode(5 + realName.length) + "\x01\x00" + realName;
    return s;
  }
  function isoName(name, isDir, used) {
    let base = name.toUpperCase().replace(/[^A-Z0-9_.]/g, "_");
    let ext = "";
    if (!isDir && base.indexOf(".") >= 0) { ext = base.slice(base.lastIndexOf(".") + 1).replace(/\./g, "_").slice(0, 3); base = base.slice(0, base.lastIndexOf(".")); }
    base = base.replace(/\./g, "_").slice(0, 8);
    let n = base + (isDir ? "" : "." + ext + ";1");
    let k = 1;
    while (used.has(n)) { const b2 = base.slice(0, 8 - String(k).length - 1) + "_" + k++; n = b2 + (isDir ? "" : "." + ext + ";1"); }
    used.add(n);
    return n;
  }
  function isoBuild(tree, volid, now) {
    // tree: { name, node, children: [...]|null, data }
    const S = 2048;
    const dirs = [];
    const files = [];
    (function walk(t, parent) { t.parent = parent; if (t.children) { dirs.push(t); t.children.sort((a, b) => (a.name < b.name ? -1 : 1)); for (const c of t.children) walk(c, t); } else files.push(t); })(tree, null);
    // directory sizes (each record list padded within sectors)
    const recLen = (name, su) => { let l = 33 + name.length; if (l % 2) l++; return l + su.length; };
    for (const d of dirs) {
      const used = new Set();
      for (const c of d.children || []) c.iso = isoName(c.name, !!c.children, used);
      let size = recLen("\0", rrEntries(null, d.node, d === tree)) + recLen("\x01", rrEntries(null, (d.parent || d).node, false));
      let inSector = size;
      for (const c of d.children) {
        const l = recLen(c.iso, rrEntries(c.name, c.node, false));
        if (inSector + l > S) { size += S - inSector; inSector = 0; }
        size += l; inSector += l;
      }
      d.size = Math.ceil(size / S) * S;
    }
    let lba = 20; // 16 system area + PVD + terminator + 2 path tables
    for (const d of dirs) { d.lba = lba; lba += d.size / S; }
    for (const f of files) { f.lba = f.data.length ? lba : 0; lba += Math.ceil(f.data.length / S); }
    const total = lba;
    const pad2k = (s) => s + "\0".repeat((S - (s.length % S)) % S);
    const dirData = (d) => {
      let out = "", sector = "";
      const add = (rec) => { if (sector.length + rec.length > S) { out += pad2k(sector); sector = ""; } sector += rec; };
      add(isoRecord("\0", d.lba, d.size, true, d.node.mtime, rrEntries(null, d.node, d === tree)));
      const p = d.parent || d;
      add(isoRecord("\x01", p.lba, p.size, true, p.node.mtime, rrEntries(null, p.node, false)));
      for (const c of d.children) add(isoRecord(c.iso, c.children ? c.lba : c.lba, c.children ? c.size : c.data.length, !!c.children, c.node.mtime, rrEntries(c.name, c.node, false)));
      out += sector;
      return pad2k(out);
    };
    // path table (L and M)
    let ptL = "", ptM = "";
    const idx = new Map();
    dirs.forEach((d, i) => idx.set(d, i + 1));
    for (const d of dirs) {
      const nm = d === tree ? "\0" : d.iso;
      const par = d === tree ? 1 : idx.get(d.parent);
      const rec = (le) => String.fromCharCode(nm.length, 0) + (le ? u32le(d.lba) + u16le(par) : u32be(d.lba) + u16be(par)) + nm + (nm.length % 2 ? "\0" : "");
      ptL += rec(true); ptM += rec(false);
    }
    const dt = (ms) => new Date(ms).toISOString().replace(/[-:T]/g, "").slice(0, 14) + "00\0";
    const rootRec = isoRecord("\0", tree.lba, tree.size, true, tree.node.mtime, "");
    let pvd = "\x01CD001\x01\0" + rpad("LINUX", 32) + rpad(volid, 32) + "\0".repeat(8) + both32(total) + "\0".repeat(32) + both16(1) + both16(1) + both16(S) +
      both32(ptL.length) + u32le(18) + u32le(0) + u32be(19) + u32be(0) + rootRec + rpad("", 128) + rpad("", 128) + rpad("", 128) + rpad("XORRISO-1.5.8 2025.01.01.000000, LIBISOBURN-1.5.8, LIBISOFS-1.5.8, LIBBURN-1.5.8", 128) +
      rpad("", 37) + rpad("", 37) + rpad("", 37) + dt(now) + dt(now) + "0000000000000000\0" + "0000000000000000\0" + "\x01\0";
    pvd = pad2k(pvd);
    const term = pad2k("\xffCD001\x01");
    let out = "\0".repeat(16 * S) + pvd + term + pad2k(ptL) + pad2k(ptM);
    for (const d of dirs) out += dirData(d);
    for (const f of files) out += pad2k(f.data);
    return { data: out, sectors: total, files: files.length + dirs.length - 1 };
  }
  function isoRead(data) {
    if (data.slice(0x8001, 0x8006) !== "CD001") return null;
    const S = 2048;
    const volid = data.slice(0x8028, 0x8048).replace(/ +$/, "");
    const sectors = rdU32le(data, 0x8050);
    const parseDir = (lba, len, path, out) => {
      let off = lba * S;
      const end = off + len;
      while (off < end) {
        const l = data.charCodeAt(off);
        if (!l) { off = (Math.floor(off / S) + 1) * S; continue; }
        const rec = data.slice(off, off + l);
        const elba = rdU32le(rec, 2), elen = rdU32le(rec, 10);
        const flags = rec.charCodeAt(25);
        const nlen = rec.charCodeAt(32);
        const raw = rec.slice(33, 33 + nlen);
        let su = rec.slice(33 + nlen + (nlen % 2 ? 0 : 1));
        let name = raw.replace(/;1$/, "").replace(/\.$/, "");
        let mode = flags & 2 ? 0o40755 : 0o100644, uid = 0, gid = 0;
        for (let i = 0; i + 4 <= su.length;) {
          const sig = su.slice(i, i + 2), sl = su.charCodeAt(i + 2);
          if (!sl) break;
          if (sig === "NM") name = su.slice(i + 5, i + sl);
          if (sig === "PX") { mode = rdU32le(su, i + 4); uid = rdU32le(su, i + 20); gid = rdU32le(su, i + 28); }
          i += sl;
        }
        const d = new Date(Date.UTC(1900 + rec.charCodeAt(18), rec.charCodeAt(19) - 1, rec.charCodeAt(20), rec.charCodeAt(21), rec.charCodeAt(22), rec.charCodeAt(23)));
        if (raw !== "\0" && raw !== "\x01") {
          const p = path + "/" + name;
          const ent = { path: p, name, dir: !!(flags & 2), size: elen, lba: elba, mode, uid, gid, mtime: d.getTime() };
          out.push(ent);
          if (ent.dir) parseDir(elba, elen, p, out);
        }
        off += l;
      }
      return out;
    };
    const root = data.slice(0x8000 + 156, 0x8000 + 156 + 34);
    const entries = parseDir(rdU32le(root, 2), rdU32le(root, 10), "", []);
    return { volid, sectors, entries, data };
  }
  const XORRISO_BANNER = "xorriso 1.5.8.pl02 : RockRidge filesystem manipulator, libburnia project.\n\n";
  function freeG(ctx) {
    try { const m = ctx.fs.mountOf(ctx.fs.cwd); return pad(Math.round(m.avail / 1073741824) + "g", 5); } catch (e) { return "  40g"; }
  }
  function xorrisoMkisofs(ctx, args, prog) {
    const fs = ctx.fs;
    let out = null, volid = "ISOIMAGE", quiet = false;
    const srcs = [];
    for (let i = 0; i < args.length; i++) {
      const x = args[i];
      if (x === "-o" || x === "-output") { out = args[++i]; continue; }
      if (x === "-V" || x === "-volid") { volid = args[++i]; continue; }
      if (x === "-quiet") { quiet = true; continue; }
      if (/^-(R|r|J|joliet|l|D|U|f|v|rational-rock|rock|graft-points|no-pad|pad|input-charset|iso-level|b|c|no-emul-boot|boot-load-size|boot-info-table|e|isohybrid-mbr|eltorito-alt-boot|isohybrid-gpt-basdat|A|p|P|publisher|preparer|appid)$/.test(x)) {
        if (/^-(input-charset|iso-level|b|c|boot-load-size|e|isohybrid-mbr|A|p|P|publisher|preparer|appid)$/.test(x)) i++;
        continue;
      }
      if (x === "-help" || x === "--help") { ctx.out("Usage: " + prog + " -as mkisofs [options] file...\n  -o FILE   Set output file name\n  -R        Generate Rock Ridge directory information\n  -J        Generate Joliet directory information\n  -V ID     Set Volume ID\n"); return 0; }
      if (x[0] === "-") { ctx.err("xorriso : FAILURE : -as mkisofs: Unrecognized option '" + x + "'\nxorriso : aborting : -abort_on 'FAILURE' encountered 'FAILURE'\n"); return 5; }
      srcs.push(x);
    }
    if (!quiet) ctx.err(XORRISO_BANNER);
    if (!out) { ctx.err("xorriso : FAILURE : -as mkisofs: No output file given (-o)\nxorriso : aborting : -abort_on 'FAILURE' encountered 'FAILURE'\n"); return 5; }
    if (!quiet) ctx.err("Drive current: -outdev 'stdio:" + out + "'\nMedia current: stdio file, overwriteable\nMedia status : is blank\nMedia summary: 0 sessions, 0 data blocks, 0 data, " + freeG(ctx) + " free\n");
    const now = ctx.now();
    const root = { name: "", node: { mode: 0o755, type: "dir", uid: 0, gid: 0, mtime: now, nlink: 2, ino: 1 }, children: [] };
    let count = 0;
    const build = (p, name) => {
      const n = fs.stat(p);
      count++;
      if (n.type === "dir") return { name, node: n, children: fs.readdir(p).map((c) => build(p.replace(/\/+$/, "") + "/" + c, c)) };
      return { name, node: n, data: asBytes(fs.read(p)) };
    };
    for (const s of srcs) {
      let n;
      try { n = fs.stat(s); } catch (e) {
        if (!(e instanceof FsError)) throw e;
        ctx.err("xorriso : FAILURE : Cannot determine attributes of source file '" + fs.abs(s) + "' : " + e.message + "\nxorriso : aborting : -abort_on 'FAILURE' encountered 'FAILURE'\n");
        return 5;
      }
      if (n.type === "dir") {
        if (srcs.length === 1) { const t = build(s, ""); root.node = t.node; root.children = t.children; count--; }
        else for (const c of fs.readdir(s)) root.children.push(build(s.replace(/\/+$/, "") + "/" + c, c));
        if (!quiet) ctx.err("Added to ISO image: directory '/'='" + fs.abs(s) + "'\n");
      } else { root.children.push(build(s, s.replace(/.*\//, ""))); if (!quiet) ctx.err("Added to ISO image: file '/" + s.replace(/.*\//, "") + "'='" + fs.abs(s) + "'\n"); }
    }
    const iso = isoBuild(root, volid, now);
    if (!quiet) ctx.err("xorriso : UPDATE : " + pad(count, 7) + " files added in 1 seconds\nxorriso : UPDATE : " + pad(count, 7) + " files added in 1 seconds\n" +
      "ISO image produced: " + iso.sectors + " sectors\nWritten to medium : " + iso.sectors + " sectors at LBA 0\nWriting to 'stdio:" + out + "' completed successfully.\n\n");
    try { if (out === "-") ctx.out(iso.data); else fs.write(out, iso.data); } catch (e) { if (!(e instanceof FsError)) throw e; ctx.err("xorriso : FAILURE : Cannot open '" + out + "': " + e.message + "\n"); return 5; }
    return 0;
  }
  function xorrisoNative(ctx, args) {
    const fs = ctx.fs;
    let iso = null, indev = null, osirrox = false;
    let banner = false, outdev = null, nvolid = null;
    const maps = [];
    const say = (s) => { if (!banner) { ctx.err(XORRISO_BANNER); banner = true; } ctx.err(s); };
    const fmtLs = (e) => {
      const d = new Date(e.mtime);
      return G.modeString({ type: e.dir ? "dir" : "file", mode: e.mode & 0o7777 }) + "    1 " + rpad(String(e.uid), 8) + " " + rpad(String(e.gid), 8) + " " + pad(e.size, 8) + " " +
        MON[d.getUTCMonth()] + " " + pad(d.getUTCDate(), 2) + " " + (ctx.now() - e.mtime > 182 * DAY ? " " + d.getUTCFullYear() : pad(d.getUTCHours(), 2, "0") + ":" + pad(d.getUTCMinutes(), 2, "0")) + " '" + e.name + "'";
    };
    for (let i = 0; i < args.length; i++) {
      const x = args[i];
      if (x === "-version" || x === "--version") { ctx.out("xorriso 1.5.8.pl02\nISO 9660 Rock Ridge filesystem manipulator and CD/DVD/BD burn program\nCopyright (C) 2025, Thomas Schmitt <scdbackup@gmx.net>, libburnia project.\n" +
        "xorriso version   :  1.5.8.pl02\nVersion timestamp :  2025.01.01.000000\nProvided under GNU GPL version 3 or later.\nThere is NO WARRANTY, to the extent permitted by law.\n"); return 0; }
      if (x === "-help" || x === "--help" || x === "-h") { ctx.out(XORRISO_BANNER + "usage: xorriso [settings|actions]\n  -indev FILE        load an ISO image\n  -outdev FILE       write an ISO image\n  -ls / -lsl PATH    list files in the image\n" +
        "  -find PATH         list all files below PATH\n  -osirrox on        allow copying files out of the image\n  -extract ISO DISK  copy a file or directory out of the image\n  -as mkisofs ...    behave like mkisofs\n"); return 0; }
      if (x === "-as") { const mode = args[++i]; if (mode === "mkisofs" || mode === "genisoimage" || mode === "xorrisofs") return xorrisoMkisofs(ctx, args.slice(i + 1), "xorriso"); ctx.err("xorriso : FAILURE : -as : Unknown personality '" + mode + "'\n"); return 5; }
      if (x === "-indev" || x === "-dev") {
        indev = args[++i];
        const t = tryRead(fs, indev);
        if (t == null) { say("xorriso : FAILURE : Cannot open '" + indev + "': No such file or directory\nxorriso : aborting : -abort_on 'FAILURE' encountered 'FAILURE'\n"); return 5; }
        iso = isoRead(t);
        if (!iso) { say("xorriso : SORRY : Not a valid ISO 9660 image: '" + indev + "'\n"); return 5; }
        say("xorriso : NOTE : Loading ISO image tree from LBA 0\nxorriso : UPDATE : " + pad(iso.entries.length, 7) + " nodes read in 1 seconds\nDrive current: -indev '" + indev + "'\n" +
          "Media current: stdio file, overwriteable\nMedia status : is written , is appendable\nMedia summary: 1 session, " + iso.sectors + " data blocks, " + pad(Math.round(iso.sectors * 2) + "k", 5) + " data, " + freeG(ctx) + " free\nVolume id    : '" + iso.volid + "'\n");
        continue;
      }
      if (x === "-osirrox") { osirrox = /^on/.test(args[++i] || ""); say("Copying of file objects from ISO image to disk filesystem is: " + (osirrox ? "Enabled" : "Disabled") + "\n"); continue; }
      if (x === "-ls" || x === "-lsl" || x === "-find" || x === "-lsd" || x === "-du") {
        const p = ((args[i + 1] && args[i + 1][0] !== "-") ? args[++i] : "/").replace(/\/+$/, "");
        if (!iso) { say("xorriso : SORRY : No ISO image loaded (use -indev FILE)\n"); return 5; }
        if (x === "-find") {
          // tests after the path: -name PATTERN, -type d|f
          let nameRe = null, type = null;
          while (args[i + 1] === "-name" || args[i + 1] === "-type") {
            const t = args[++i], v = args[++i] || "";
            if (t === "-name") nameRe = new RegExp("^" + v.replace(/[.+^${}()|\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".") + "$");
            else type = v;
          }
          const root = { path: p || "/", name: (p || "/").replace(/^.*\//, "") || "/", dir: true };
          const L = [root].concat(iso.entries.filter((e) => e.path.startsWith(p + "/") && e.path !== root.path))
            .filter((e) => (!nameRe || nameRe.test(e.name)) && (!type || (type === "d") === !!e.dir));
          ctx.out(L.map((e) => "'" + e.path + "'\n").join(""));
          continue;
        }
        const L = iso.entries.filter((e) => e.path.slice(0, e.path.lastIndexOf("/")) === p).sort((a, b) => (a.name < b.name ? -1 : 1));
        if (x === "-lsl") ctx.out("total " + L.length + "\n" + L.map((e) => fmtLs(e) + "\n").join(""));
        else ctx.out(L.map((e) => "'" + e.name + "'\n").join(""));
        continue;
      }
      if (x === "-extract") {
        const src = args[++i], dst = args[++i];
        if (!iso) { say("xorriso : SORRY : No ISO image loaded (use -indev FILE)\n"); return 5; }
        if (!osirrox) { say("xorriso : FAILURE : -extract: Copying files from ISO image to disk filesystem is disabled\nxorriso : aborting : -abort_on 'FAILURE' encountered 'FAILURE'\n"); return 5; }
        const s = src.replace(/\/+$/, "") || "/";
        const ents = iso.entries.filter((e) => e.path === s || e.path.startsWith(s === "/" ? "/" : s + "/"));
        if (!ents.length) { say("xorriso : FAILURE : Cannot find path '" + src + "' in loaded ISO image\n"); return 5; }
        let nfiles = 0, bytes = 0;
        for (const e of ents) {
          const target = fs.abs(dst) + e.path.slice(s === "/" ? 0 : s.length);
          if (e.dir) { try { fs.mkdir(target, { parents: true }); } catch (er) { if (!(er instanceof FsError)) throw er; } continue; }
          const d = iso.data.slice(e.lba * 2048, e.lba * 2048 + e.size);
          try { fs.mkdir(target.replace(/\/[^/]*$/, "") || "/", { parents: true }); } catch (er) { if (!(er instanceof FsError)) throw er; }
          fs.write(target, storeBytes(d)); fs.chmod(target, e.mode & 0o777); fs.utimes(target, e.mtime, e.mtime);
          nfiles++; bytes += e.size;
        }
        say("xorriso : UPDATE : " + pad(nfiles, 7) + " files restored (" + pad(bytes + "b", 7) + ") in 1 seconds = 0.0xD\nExtracted from ISO image: " + (ents.length === 1 && !ents[0].dir ? "file" : "directory") + " '" + src + "'='" + fs.abs(dst) + "'\n");
        continue;
      }
      if (/^-(report_about|abort_on|return_with|end|commit|rollback_end|no_rc|pkt_output)$/.test(x)) { if (/^-(report_about|abort_on|pkt_output)$/.test(x)) i++; continue; }
      if (x === "-pvd_info") {
        if (!iso) { say("xorriso : SORRY : No ISO image loaded (use -indev FILE)\n"); return 5; }
        const ts = isoTime16(ctx.now());
        ctx.out("Drive current: -indev '" + indev + "'\nPVD address  : 16s\nVolume Id    : " + iso.volid + "\nVolume Set Id: \nPublisher Id : \n" +
          "Preparer Id  : XORRISO-1.5.8 2026.05.22.150001, LIBISOBURN-1.5.8, LIBISOFS-1.5.8, LIBBURN-1.5.8\nApp Id       : \nSystem Id    : \nCopyrightFile: \nAbstract File: \nBiblio File  : \n" +
          "Creation Time: " + ts + "\nModif. Time  : " + ts + "\nExpir. Time  : 0000000000000000\nEff. Time    : 0000000000000000\n");
        continue;
      }
      if (x === "-outdev" || x === "-map" || x === "-add" || x === "-volid") {
        // native image building: -outdev FILE, -volid ID, -map DIR /  (or -add DIR); written when the run ends
        if (x === "-outdev") outdev = args[++i];
        else if (x === "-volid") nvolid = args[++i];
        else if (x === "-map") { const src = args[++i], tgt = args[++i]; if (tgt !== "/" && tgt != null) { say("xorriso : SORRY : this sandbox maps directories onto / only\n"); return 5; } maps.push(src); }
        else { while (args[i + 1] && args[i + 1][0] !== "-") maps.push(args[++i]); }
        continue;
      }
      say("xorriso : SORRY : Unknown option: '" + x + "'\n");
      return 5;
    }
    if (!banner && !args.length) { ctx.err(XORRISO_BANNER + "xorriso : NOTE : No option given. Try: xorriso -help\n"); return 0; }
    if (outdev) return xorrisoMkisofs(ctx, ["-o", outdev, "-R"].concat(nvolid ? ["-V", nvolid] : [], maps), "xorriso");
    return 0;
  }
  // ISO 9660 date as YYYYMMDDhhmmsscc
  function isoTime16(ms) { const d = new Date(ms); return d.getUTCFullYear() + [d.getUTCMonth() + 1, d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds()].map((x) => pad(x, 2, "0")).join("") + "00"; }
  const XORRISO_DEF = {
    pkg: "xorriso", version: "1.5.8", summary: "creates, loads, manipulates and writes ISO 9660 filesystem images", sim: true, ownHelp: true,
    usage: "xorriso [settings|actions]",
    flags: { "-as": "-as mkisofs: accept mkisofs options (-o FILE -R -J -V ID paths...)", "-indev": "load the ISO image FILE", "-ls": "list a directory of the loaded image", "-lsl": "long listing of a directory of the loaded image",
      "-find": "list every file below a path of the image", "-osirrox": "-osirrox on: allow copying files out of the image", "-extract": "copy ISO_PATH out of the image to DISK_PATH", "-version": "print the version" },
    description: [
      "xorriso works on ISO 9660 images, the file system of CDs, DVDs, Blu-ray discs and many installer images. -as mkisofs builds an image from directories (-o backup.iso -R -J dir); -indev image.iso -ls / lists one; -osirrox on -extract copies files out.",
      "In this sandbox images are real ISO 9660 files with Rock Ridge names and permissions, built in memory; burning to discs is not available.",
    ],
    examples: [["xorriso -as mkisofs -R -J -o backup.iso src", "make an image of src"], ["xorriso -indev backup.iso -ls /", "list it"], ["xorriso -indev backup.iso -osirrox on -extract /README README.copy", "copy a file out"]],
    seeAlso: ["mtools"],
  };
  reg("xorriso", Object.assign({}, XORRISO_DEF, { fn: (ctx) => xorrisoNative(ctx, ctx.args.slice()) }));
  reg("xorrisofs", Object.assign({}, XORRISO_DEF, { summary: "emulation of ISO 9660 program mkisofs by program xorriso", usage: "xorrisofs [options] [-o filename] pathspec [pathspecs ...]",
    fn: (ctx) => (ctx.args[0] === "-version" || ctx.args[0] === "--version" ? xorrisoNative(ctx, ["-version"]) : xorrisoMkisofs(ctx, ctx.args.slice(), "xorrisofs")) }));

  /* ---- GNU mtools: real FAT12 floppy images ---- */
  const FLOPPY = { total: 2880, spf: 9, rootEnt: 224, spt: 18, heads: 2, media: 0xf0 };
  const FAT = { reserved: 1, fats: 2, dataStart: 1 + 2 * 9 + 14 };
  function fatOpen(fs, img) {
    const d = fs.read(img);
    if (d.length < 1474560 || d.slice(510, 512) !== "\x55\xaa") return null;
    return { buf: d.split(""), img };
  }
  function fatGet(f, n) { const o = 512 + Math.floor(n * 1.5); const v = f.buf[o].charCodeAt(0) | (f.buf[o + 1].charCodeAt(0) << 8); return n & 1 ? v >> 4 : v & 0xfff; }
  function fatSet(f, n, val) {
    for (let k = 0; k < 2; k++) {
      const o = 512 + k * 9 * 512 + Math.floor(n * 1.5);
      let v = f.buf[o].charCodeAt(0) | (f.buf[o + 1].charCodeAt(0) << 8);
      v = n & 1 ? (v & 0x000f) | (val << 4) : (v & 0xf000) | val;
      f.buf[o] = String.fromCharCode(v & 255); f.buf[o + 1] = String.fromCharCode((v >> 8) & 255);
    }
  }
  const CLUSTERS = FLOPPY.total - FAT.dataStart;
  function fatEntries(f) {
    const out = [];
    let lfn = [];
    for (let i = 0; i < FLOPPY.rootEnt; i++) {
      const o = 19 * 512 + i * 32;
      const e = f.buf.slice(o, o + 32).join("");
      const c0 = e.charCodeAt(0);
      if (c0 === 0) break;
      if (c0 === 0xe5) { lfn = []; continue; }
      const attr = e.charCodeAt(11);
      if (attr === 0x0f) { let s = ""; for (const [a, b] of [[1, 11], [14, 26], [28, 32]]) for (let k = a; k < b; k += 2) { const ch = e.charCodeAt(k) | (e.charCodeAt(k + 1) << 8); if (ch === 0 || ch === 0xffff) break; s += String.fromCharCode(ch); } lfn.unshift(s); continue; }
      if (attr & 0x08) { lfn = []; continue; }
      const nt = e.charCodeAt(12);
      let base = e.slice(0, 8).replace(/ +$/, ""), ext = e.slice(8, 11).replace(/ +$/, "");
      const dispBase = nt & 0x08 ? base.toLowerCase() : base, dispExt = nt & 0x10 ? ext.toLowerCase() : ext;
      const time = rdU16le(e, 22), date = rdU16le(e, 24);
      out.push({ slot: i, base, ext, dispBase, dispExt, long: lfn.length ? lfn.join("") : null, name: lfn.length ? lfn.join("") : dispBase + (dispExt ? "." + dispExt : ""), size: rdU32le(e, 28), cluster: rdU16le(e, 26),
        date: (1980 + (date >> 9)) + "-" + pad((date >> 5) & 15, 2, "0") + "-" + pad(date & 31, 2, "0"), hour: time >> 11, min: (time >> 5) & 63, dir: !!(attr & 0x10) });
      lfn = [];
    }
    return out;
  }
  function fatRead(f, e) { let s = "", c = e.cluster; let n = 0; while (c >= 2 && c < 0xff8 && n++ < CLUSTERS) { const o = (FAT.dataStart + c - 2) * 512; s += f.buf.slice(o, o + 512).join(""); c = fatGet(f, c); } return s.slice(0, e.size); }
  function fatFree(f) { let n = 0; for (let c = 2; c < CLUSTERS + 2; c++) if (fatGet(f, c) === 0) n++; return n; }
  function fatDelete(f, e) {
    let c = e.cluster, n = 0;
    while (c >= 2 && c < 0xff8 && n++ < CLUSTERS) { const nx = fatGet(f, c); fatSet(f, c, 0); c = nx; }
    // mark the entry and its long-name entries deleted
    let i = e.slot;
    f.buf[19 * 512 + i * 32] = "\xe5";
    for (i = e.slot - 1; i >= 0; i--) { const o = 19 * 512 + i * 32; if (f.buf[o + 11] !== "\x0f" || f.buf[o] === "\xe5") break; f.buf[o] = "\xe5"; }
  }
  function fatWrite(f, name, data, now) {
    data = asBytes(data);
    const need = Math.ceil(data.length / 512);
    if (need > fatFree(f)) return "Disk full";
    // short name
    const up = name.toUpperCase();
    const m = /^([^.]{1,8})(?:\.([^.]{1,3}))?$/.exec(name);
    const valid83 = m && /^[A-Za-z0-9_$~!#%&'(){}^`@-]+$/.test(m[1]) && (!m[2] || /^[A-Za-z0-9_$~!#%&'(){}^`@-]+$/.test(m[2]));
    let base, ext, nt = 0, longName = null;
    const caseOk = (s) => s === s.toLowerCase() || s === s.toUpperCase();
    if (valid83 && caseOk(m[1]) && (!m[2] || caseOk(m[2]))) {
      base = m[1].toUpperCase(); ext = (m[2] || "").toUpperCase();
      if (m[1] !== base) nt |= 0x08;
      if (m[2] && m[2] !== ext) nt |= 0x10;
    } else {
      longName = name;
      const clean = up.replace(/[^A-Z0-9_.]/g, "");
      const dot = clean.lastIndexOf(".");
      ext = dot > 0 ? clean.slice(dot + 1).replace(/\./g, "").slice(0, 3) : "";
      let b = (dot > 0 ? clean.slice(0, dot) : clean).replace(/\./g, "");
      const used = new Set(fatEntries(f).map((e) => e.base + "." + e.ext));
      let k = 1;
      do { base = b.slice(0, 8 - String(k).length - 1) + "~" + k; k++; } while (used.has(base + "." + ext));
    }
    const short = rpad(base, 8) + rpad(ext, 3);
    let sum = 0;
    for (let i = 0; i < 11; i++) sum = (((sum & 1) << 7) + (sum >> 1) + short.charCodeAt(i)) & 255;
    const slots = [];
    if (longName) {
      const parts = [];
      for (let i = 0; i < longName.length; i += 13) parts.push(longName.slice(i, i + 13));
      parts.forEach((p, k) => {
        let chars = [];
        for (let j = 0; j < 13; j++) chars.push(j < p.length ? p.charCodeAt(j) : j === p.length ? 0 : 0xffff);
        const u = (a, b) => chars.slice(a, b).map((c) => u16le(c)).join("");
        slots.unshift(String.fromCharCode((k + 1) | (k === parts.length - 1 ? 0x40 : 0)) + u(0, 5) + "\x0f\x00" + String.fromCharCode(sum) + u(5, 11) + "\x00\x00" + u(11, 13));
      });
    }
    // clusters
    let first = 0, prev = 0, left = need;
    for (let c = 2; c < CLUSTERS + 2 && left; c++) {
      if (fatGet(f, c) !== 0) continue;
      if (!first) first = c;
      if (prev) fatSet(f, prev, c);
      fatSet(f, c, 0xfff);
      const o = (FAT.dataStart + c - 2) * 512;
      const chunk = data.slice((need - left) * 512, (need - left + 1) * 512);
      for (let j = 0; j < 512; j++) f.buf[o + j] = j < chunk.length ? chunk[j] : "\0";
      prev = c; left--;
    }
    const d = new Date(now);
    const time = (d.getUTCHours() << 11) | (d.getUTCMinutes() << 5) | Math.floor(d.getUTCSeconds() / 2);
    const date = ((d.getUTCFullYear() - 1980) << 9) | ((d.getUTCMonth() + 1) << 5) | d.getUTCDate();
    slots.push(short + "\x20" + String.fromCharCode(nt) + "\0" + u16le(time) + u16le(date) + u16le(date) + "\0\0" + u16le(time) + u16le(date) + u16le(first) + u32le(data.length));
    // find a run of free root slots
    let run = 0, at = -1;
    for (let i = 0; i < FLOPPY.rootEnt; i++) {
      const c0 = f.buf[19 * 512 + i * 32];
      if (c0 === "\0" || c0 === "\xe5") { run++; if (run === slots.length) { at = i - run + 1; break; } } else run = 0;
    }
    if (at < 0) return "Directory full";
    slots.forEach((s, k) => { for (let j = 0; j < 32; j++) f.buf[19 * 512 + (at + k) * 32 + j] = s[j]; });
    return null;
  }
  function fatFormat(now, label) {
    const serial = (Math.floor(now / 1000) >>> 0) ^ 0x5a5a1234;
    let boot = "\xeb\x3c\x90" + "MTOO4043" + u16le(512) + "\x01" + u16le(1) + "\x02" + u16le(224) + u16le(2880) + "\xf0" + u16le(9) + u16le(18) + u16le(2) + u32le(0) + u32le(0) +
      "\x00\x00\x29" + u32le(serial) + rpad(label || "NO NAME", 11) + "FAT12   ";
    boot += "\0".repeat(510 - boot.length) + "\x55\xaa";
    const fat = "\xf0\xff\xff" + "\0".repeat(9 * 512 - 3);
    return boot + fat + fat + "\0".repeat((FLOPPY.total - 19) * 512);
  }
  const fmtThousands = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  function mtoolsImage(ctx, args) {
    // pull -i IMAGE out of args
    const a = args.slice();
    let img = null;
    for (let i = 0; i < a.length; i++) if (a[i] === "-i") { img = a[i + 1]; a.splice(i, 2); i--; } else if (/^-i./.test(a[i])) { img = a[i].slice(2); a.splice(i, 1); i--; }
    return { img, args: a };
  }
  const MT_VERSION = (n) => n + " (GNU mtools) 4.0.50\nconfigured with the following options: enable-xdf disable-vold disable-new-vold disable-debug enable-raw-term \n";
  function mtSpec(s) { const m = /^(?:([a-zA-Z]):|::)(.*)$/.exec(s); return m ? (m[2] || "/").replace(/^\/+/, "") : null; }
  function mtCommand(ctx, name) {
    const fs = ctx.fs;
    const { img, args } = mtoolsImage(ctx, ctx.args);
    if (args.indexOf("-V") >= 0 || args.indexOf("--version") >= 0) { ctx.out(MT_VERSION(name)); return 0; }
    const flags = args.filter((x) => /^-[a-zA-Z]+$/.test(x)).join("");
    const ops = args.filter((x) => !/^-[a-zA-Z]+$/.test(x));
    if (!img) { ctx.err(name + ": Cannot initialize 'A:'\n(In this sandbox there is no floppy drive: give an image with -i FILE, e.g. " + name + " -i floppy.img ::)\n"); return 1; }
    if (name === "mformat") {
      const create = /C/.test(flags);
      if (!create && !fs.exists(img)) { ctx.err("mformat: Can't open " + img + ": No such file or directory\n"); return 1; }
      const lbl = (() => { const k = args.indexOf("-v"); return k >= 0 ? args[k + 1] : null; })();
      try { fs.write(img, fatFormat(ctx.now(), lbl ? lbl.toUpperCase() : null)); } catch (e) { return ctx.fail(e, img); }
      return 0;
    }
    let f;
    try { f = fatOpen(fs, img); } catch (e) { if (!(e instanceof FsError)) throw e; ctx.err("Can't open " + img + ": " + e.message + "\nCannot initialize '::'\n"); return 1; }
    if (!f) { ctx.err("init: non DOS media\nCannot initialize '::'\n"); return 1; }
    const save = () => fs.write(img, f.buf.join(""));
    const ents = fatEntries(f);
    const find = (p) => ents.find((e) => e.name.toLowerCase() === p.toLowerCase() || (e.base + (e.ext ? "." + e.ext : "")).toLowerCase() === p.toLowerCase());
    if (name === "mdir" || name === "mls") {
      const target = ops.length ? mtSpec(ops[0]) : "";
      const serial = rdU32le(f.buf.slice(39, 43).join(""), 0);
      let list = ents;
      if (target && target !== "/") { const e = find(target); if (!e) { ctx.err("mdir: File \"" + ops[0].replace(/^::(?!\/)/, "::/") + "\" not found\n"); return 1; } list = [e]; }
      if (/b/.test(flags)) { ctx.out(list.map((e) => "::/" + e.name + "\n").join("")); return 0; }
      const label = f.buf.slice(43, 54).join("").trim();
      let s = " Volume in drive : " + (label && label !== "NO NAME" ? "is " + rpad(label, 11) : "has no label") + "\n Volume Serial Number is " + pad(((serial >>> 16) & 0xffff).toString(16).toUpperCase(), 4, "0") + "-" + pad((serial & 0xffff).toString(16).toUpperCase(), 4, "0") + "\nDirectory for ::/\n\n";
      if (!list.length) s += "No files\n";
      else if (/w/.test(flags)) s += list.map((e) => rpad(e.name, 16)).join("") + "\n";
      else s += list.map((e) => rpad(e.dispBase, 8) + " " + rpad(e.dispExt, 3) + " " + pad(e.dir ? "<DIR>" : e.size, 9) + " " + e.date + "  " + pad(e.hour, 2) + ":" + pad(e.min, 2, "0") + " " + (e.long ? " " + e.long : "") + "\n").join("");
      if (list.length) s += pad(list.length, 9) + " " + rpad("file" + (list.length === 1 ? "" : "s"), 5) + pad(fmtThousands(list.reduce((n, e) => n + e.size, 0)), 20) + " bytes\n";
      s += pad(fmtThousands(fatFree(f) * 512), 35) + " bytes free\n\n";
      ctx.out(s);
      return 0;
    }
    if (name === "mtype") {
      let st = 0;
      for (const o of ops) { const p = mtSpec(o); const e = p && find(p); if (!e) { ctx.err("mtype: File \"" + o + "\" not found\n"); st = 1; continue; } ctx.out(storeBytes(fatRead(f, e))); }
      return st;
    }
    if (name === "mdel") {
      let st = 0;
      for (const o of ops) { const p = mtSpec(o); const e = p && find(p); if (!e) { ctx.err("mdel: File \"" + o + "\" not found\n"); st = 1; continue; } fatDelete(f, e); }
      save();
      return st;
    }
    if (name === "mcopy") {
      if (ops.length < 2 && !(ops.length === 1 && mtSpec(ops[0]) != null)) { ctx.err("Usage: mcopy [-spatnmQVBT] [-D clash_option] sourcefile targetfile\n       mcopy [-spatnmQVBT] [-D clash_option] sourcefile [sourcefiles...] targetdirectory\n"); return 1; }
      const dst = ops.length > 1 ? ops[ops.length - 1] : ".";
      const srcs = ops.length > 1 ? ops.slice(0, -1) : ops;
      const toImage = mtSpec(dst) != null;
      let st = 0;
      for (const s of srcs) {
        const sp = mtSpec(s);
        if (toImage) {
          if (sp != null) { ctx.err("mcopy: copying inside an image is not available in this sandbox\n"); st = 1; continue; }
          let data;
          try { if (fs.stat(s).type === "dir") { ctx.err("mcopy: " + s + ": Is a directory (use -s)\n"); st = 1; continue; } data = fs.read(s); } catch (e) { if (!(e instanceof FsError)) throw e; ctx.err(s + ": " + e.message + "\n"); st = 1; continue; }
          let tname = mtSpec(dst);
          if (!tname || tname === "/" || srcs.length > 1) tname = s.replace(/.*\//, "");
          const ex = fatEntries(f).find((e) => e.name.toLowerCase() === tname.toLowerCase());
          if (ex) {
            if (/[on]/.test(flags)) fatDelete(f, ex);
            else {
              ctx.err((ex.long ? "Long" : "Short") + " file name \"" + tname + "\" already exists.\na)utorename A)utorename-all r)ename R)ename-all o)verwrite O)verwrite-all\ns)kip S)kip-all q)uit (aArRoOsSq): \n");
              st = 1; continue;
            }
          }
          const er = fatWrite(f, tname, data, ctx.now());
          if (er) { ctx.err("mcopy: " + er + "\n"); st = 1; }
        } else {
          if (sp == null) { ctx.err("mcopy: both source and target are on the local disk; use cp\n"); st = 1; continue; }
          const e = find(sp);
          if (!e) { ctx.err("mcopy: File \"" + s + "\" not found\n"); st = 1; continue; }
          const data = storeBytes(fatRead(f, e));
          if (dst === "-") { ctx.out(data); continue; }
          let target = dst;
          if (fs.isDir(dst)) target = dst.replace(/\/+$/, "") + "/" + e.name;
          if (fs.exists(target) && !/[on]/.test(flags)) { ctx.err("File \"" + target + "\" exists.\na)utorename A)utorename-all r)ename R)ename-all o)verwrite O)verwrite-all\ns)kip S)kip-all q)uit (aArRoOsSq): \n"); st = 1; continue; }
          try { fs.write(target, data); } catch (er) { if (!(er instanceof FsError)) throw er; ctx.err(target + ": " + er.message + "\n"); st = 1; }
        }
      }
      if (toImage) save();
      return st;
    }
    return 1;
  }
  const MT_DESC = "GNU mtools reads and writes MS-DOS FAT file systems (floppy images, USB sticks, EFI partitions) without mounting them. Each command works like its DOS namesake, with drive letters or :: for the image given by -i: mformat -C -f 1440 -i floppy.img :: makes a blank 1.44 MB floppy image, mcopy -i floppy.img notes.txt :: copies a file onto it, mdir -i floppy.img :: lists it, mtype shows a file, mdel deletes one. In this sandbox images are real FAT12 floppies (root directory only).";
  const MT_EX = [["mformat -C -f 1440 -i floppy.img ::", "create a blank floppy image"], ["mcopy -i floppy.img notes.txt ::", "copy a file onto it"], ["mdir -i floppy.img ::", "list it"]];
  reg("mtools", { pkg: "mtools", version: "4.0.50", summary: "utilities to access DOS disks in Unix", sim: true, usage: "mtools [-V] | mtools -c COMMAND [ARGS]", versionText: MT_VERSION("mtools"),
    flags: { "-c": "run the mtools COMMAND (mdir, mcopy, ...)", "-V": "print the version" }, description: MT_DESC, examples: MT_EX, seeAlso: ["mdir", "mcopy", "mformat"],
    fn(ctx) {
      if (ctx.args[0] === "-V") { ctx.out(MT_VERSION("mtools")); return 0; }
      if (ctx.args[0] === "-c" && ctx.args[1]) { const sub = ctx.args[1]; if (["mdir", "mcopy", "mformat", "mtype", "mdel", "mls"].indexOf(sub) < 0) { ctx.err("mtools: " + sub + " is not available in this sandbox\n"); return 1; } return mtCommand(Object.assign({}, ctx, { args: ctx.args.slice(2), name: sub }), sub); }
      ctx.out("Supported commands:\nmattrib, mbadblocks, mcat, mcd, mcopy, mdel, mdeltree, mdir\nmdoctorfat, mdu, mformat, minfo, mlabel, mmd, mmount, mpartition\nmrd, mmove, mren, mshowfat, mshortname, mtoolstest, mtype, mzip\n");
      return 0;
    } });
  const MT_FLAGS = { "-i": "use the disk image FILE as drive ::", "-V": "print the version" };
  reg("mformat", { pkg: "mtools", version: "4.0.50", summary: "add an MSDOS filesystem to a low-level formatted floppy disk", sim: true, usage: "mformat [-C] [-f SIZE] [-v LABEL] -i IMAGE ::",
    versionText: MT_VERSION("mformat"), flags: Object.assign({ "-C": "create the disk image file", "-f": "size of the floppy in KB (1440)", "-v": "volume label" }, MT_FLAGS), description: MT_DESC, examples: MT_EX, seeAlso: ["mtools"], fn: (ctx) => mtCommand(ctx, "mformat") });
  reg("mdir", { pkg: "mtools", version: "4.0.50", summary: "display an MSDOS directory", sim: true, usage: "mdir [-w] [-b] [-a] -i IMAGE ::[/path]", versionText: MT_VERSION("mdir"),
    flags: Object.assign({ "-w": "wide output: names only", "-b": "bare output: one ::/path per line", "-a": "also list hidden files" }, MT_FLAGS), description: MT_DESC, examples: MT_EX, seeAlso: ["mtools"], fn: (ctx) => mtCommand(ctx, "mdir") });
  reg("mcopy", { pkg: "mtools", version: "4.0.50", summary: "copy MSDOS files to/from Unix", sim: true, usage: "mcopy [-on] -i IMAGE SOURCE... TARGET", versionText: MT_VERSION("mcopy"),
    flags: Object.assign({ "-o": "overwrite existing files without asking", "-n": "no confirmation when overwriting Unix files", "-t": "text file transfer (accepted)", "-m": "preserve the modification time (accepted)" }, MT_FLAGS),
    description: MT_DESC, examples: MT_EX, seeAlso: ["mtools"], fn: (ctx) => mtCommand(ctx, "mcopy") });
  reg("mtype", { pkg: "mtools", version: "4.0.50", summary: "display contents of an MSDOS file", sim: true, usage: "mtype -i IMAGE ::FILE...", versionText: MT_VERSION("mtype"), flags: MT_FLAGS, description: MT_DESC, examples: MT_EX, seeAlso: ["mtools"], fn: (ctx) => mtCommand(ctx, "mtype") });
  reg("mdel", { pkg: "mtools", version: "4.0.50", summary: "delete an MSDOS file", sim: true, usage: "mdel -i IMAGE ::FILE...", versionText: MT_VERSION("mdel"), flags: MT_FLAGS, description: MT_DESC, examples: MT_EX, seeAlso: ["mtools"], fn: (ctx) => mtCommand(ctx, "mdel") });

  /* ---------------------------------------------------------------- */
  /* Programs of these packages that the sandbox leaves out             */
  /* ---------------------------------------------------------------- */
  knownMissing("recdel", "recset", "recfix", "recfmt", "rec2csv", "csv2rec", "mdb2rec", "recutils", "ispell", "word-list-compress", "precat", "prezip",
    "a2ps", "pdf2ps", "ps2ps", "eps2eps", "grops", "grotty", "tbl", "eqn", "pic", "refer", "soelim", "preconv", "gxditview", "emacsclient", "etags", "rnano",
    "gpgtar", "gpg-wks-client", "gpgsplit", "watchgnupg", "kbxutil", "scdaemon", "wget2", "curl", "tmux", "sem", "niceload", "parcat", "sql", "env_parallel",
    "chkstow", "ncal", "dcgen");
  // names registered above are no longer "missing" (other files may have listed them)
  for (const n of Object.keys(G.commands)) G.knownButMissing.delete(n);
})();
