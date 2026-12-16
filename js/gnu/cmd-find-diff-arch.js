/* =====================================================================
   Carino Learn — GNU terminal: finding, comparing and archiving files
   find locate updatedb xargs (findutils), diff diff3 sdiff cmp
   (diffutils), patch, wdiff, tar, gzip gunzip zcat zless zgrep zdiff zcmp
   (gzip), cpio. Registers into window.GNUSH (js/gnu/sh.js).

   Real formats: tar writes GNU-format tar archives (512-byte headers with
   correct checksums, padded to 10240-byte records), gzip writes RFC 1952
   members, cpio writes the "newc" format. The DEFLATE compressor is a
   JavaScript port of gzip's own deflate.c and trees.c (gzip 1.14,
   Copyright (C) 1992-1993 Jean-loup Gailly, GPLv3+), so for the same input
   the sandbox makes the same bytes as GNU gzip. The diff engine follows
   GNU diffutils' analyze.c and gnulib's diffseq.h (Myers' O(ND)
   algorithm with GNU's line discarding and boundary shifting), so hunks
   match GNU diff.

   Exposed for labs:
     GNUSH.crc32(bytes[, crc])                     CRC-32 of a byte string
     GNUSH.deflate(bytes, {level: 1..9, trace})    raw DEFLATE byte string,
       or with trace: { data, tokens: [byte | [length, distance]], blocks:
       [{ type: "stored"|"fixed"|"dynamic", tokens, inBytes, outBits }] }
     GNUSH.inflate(bytes) -> { data, used }        (throws Error on bad data)
     GNUSH.gzip(bytes, {name, mtime, level})       one gzip member
     GNUSH.gunzip(bytes) -> { data, members: [{name, mtime, crc, size, csize, method}] }
     GNUSH.diffLines(a, b, opts) -> GNU edit script [{ line0, line1, deleted, inserted }]
     GNUSH.tarList(bytes) -> [{ name, type, mode, uid, gid, uname, gname, size, mtime, linkname }]
   ===================================================================== */

(() => {
  "use strict";
  const G = window.GNUSH;
  if (!G || !G.register) return;

  const FsError = G.FsError;
  const SIGPIPE = G.SIGPIPE;
  const quoteL = (s) => "‘" + s + "’";      // findutils/diffutils locale quotes (C.UTF-8)

  /* ---------------------------------------------------------------- */
  /* Byte strings                                                       */
  /* ---------------------------------------------------------------- */
  function toU8(s) {
    s = String(s);
    const u = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 255;
    return u;
  }
  function fromU8(u, start, end) {
    start = start || 0;
    end = end == null ? u.length : end;
    let s = "";
    for (let i = start; i < end; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, Math.min(end, i + 8192)));
    return s;
  }
  // text from a command line / Unicode string into bytes (what a file would hold)
  const enc = (s) => G.utf8ToBytes(String(s));
  const dec = (b) => G.bytesToUtf8(String(b));
  // file data is stored as JS strings; Unicode text and latin1 bytes both occur
  const isBytes = (s) => !/[^\x00-\xff]/.test(s);
  const asBytes = (s) => (isBytes(s) ? s : enc(s));

  /* ---------------------------------------------------------------- */
  /* CRC-32                                                             */
  /* ---------------------------------------------------------------- */
  const CRC_TABLE = (() => {
    const t = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c;
    }
    return t;
  })();
  function crc32(data, crc) {
    let c = (crc == null ? 0 : crc) ^ -1;
    if (typeof data === "string") for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data.charCodeAt(i)) & 255] ^ (c >>> 8);
    else for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 255] ^ (c >>> 8);
    return (c ^ -1) >>> 0;
  }
  G.crc32 = crc32;

  /* ---------------------------------------------------------------- */
  /* DEFLATE: a port of gzip 1.14 deflate.c + trees.c + bits.c          */
  /* ---------------------------------------------------------------- */
  const WSIZE = 0x8000, WMASK = WSIZE - 1, HASH_BITS = 15, HASH_SIZE = 1 << HASH_BITS, HASH_MASK = HASH_SIZE - 1;
  const MIN_MATCH = 3, MAX_MATCH = 258, MIN_LOOKAHEAD = MAX_MATCH + MIN_MATCH + 1, MAX_DIST = WSIZE - MIN_LOOKAHEAD;
  const H_SHIFT = ((HASH_BITS + MIN_MATCH - 1) / MIN_MATCH) | 0, TOO_FAR = 4096, NIL = 0;
  const WINDOW_SIZE = 2 * WSIZE;
  const CONFIG = [[0, 0, 0, 0], [4, 4, 8, 4], [4, 5, 16, 8], [4, 6, 32, 32], [4, 4, 16, 16], [8, 16, 32, 32],
    [8, 16, 128, 128], [8, 32, 128, 256], [32, 128, 258, 1024], [32, 258, 258, 4096]];
  const MAX_BITS = 15, MAX_BL_BITS = 7, LENGTH_CODES = 29, LITERALS = 256, END_BLOCK = 256;
  const L_CODES = LITERALS + 1 + LENGTH_CODES, D_CODES = 30, BL_CODES = 19;
  const EXTRA_LBITS = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
  const EXTRA_DBITS = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
  const EXTRA_BLBITS = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 3, 7];
  const BL_ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
  const LIT_BUFSIZE = 0x8000, DIST_BUFSIZE = 0x8000, HEAP_SIZE = 2 * L_CODES + 1;
  const REP_3_6 = 16, REPZ_3_10 = 17, REPZ_11_138 = 18;

  // static tables (ct_init)
  const lengthCode = new Uint8Array(256), distCode = new Uint8Array(512);
  const baseLength = new Int32Array(LENGTH_CODES), baseDist = new Int32Array(D_CODES);
  const biReverse = (code, len) => { let r = 0; do { r |= code & 1; code >>>= 1; r <<= 1; } while (--len > 0); return r >>> 1; };
  function makeTree(n) { return { fc: new Int32Array(n), dl: new Int32Array(n) }; } // fc = Freq|Code, dl = Dad|Len (C unions)
  const staticL = makeTree(L_CODES + 2), staticD = makeTree(D_CODES);
  (() => {
    let length = 0, code;
    for (code = 0; code < LENGTH_CODES - 1; code++) {
      baseLength[code] = length;
      for (let n = 0; n < (1 << EXTRA_LBITS[code]); n++) lengthCode[length++] = code;
    }
    lengthCode[length - 1] = code;
    let dist = 0;
    for (code = 0; code < 16; code++) {
      baseDist[code] = dist;
      for (let n = 0; n < (1 << EXTRA_DBITS[code]); n++) distCode[dist++] = code;
    }
    dist >>= 7;
    for (; code < D_CODES; code++) {
      baseDist[code] = dist << 7;
      for (let n = 0; n < (1 << (EXTRA_DBITS[code] - 7)); n++) distCode[256 + dist++] = code;
    }
    const blCount = new Int32Array(MAX_BITS + 1);
    let n = 0;
    while (n <= 143) { staticL.dl[n++] = 8; blCount[8]++; }
    while (n <= 255) { staticL.dl[n++] = 9; blCount[9]++; }
    while (n <= 279) { staticL.dl[n++] = 7; blCount[7]++; }
    while (n <= 287) { staticL.dl[n++] = 8; blCount[8]++; }
    genCodes(staticL, L_CODES + 1, blCount);
    for (n = 0; n < D_CODES; n++) { staticD.dl[n] = 5; staticD.fc[n] = biReverse(n, 5); }
  })();
  function genCodes(tree, maxCode, blCount) {
    const next = new Int32Array(MAX_BITS + 1);
    let code = 0;
    for (let bits = 1; bits <= MAX_BITS; bits++) next[bits] = code = ((code + blCount[bits - 1]) << 1) & 0xffff;
    for (let n = 0; n <= maxCode; n++) {
      const len = tree.dl[n];
      if (len === 0) continue;
      tree.fc[n] = biReverse(next[len]++, len);
    }
  }
  const dCode = (dist) => (dist < 256 ? distCode[dist] : distCode[256 + (dist >> 7)]);

  function gzDeflate(input, level, trace) {
    const window = new Uint8Array(WINDOW_SIZE + MAX_MATCH + 8);
    const prev = new Uint16Array(WSIZE), head = new Uint16Array(HASH_SIZE);
    let inPos = 0;
    const readBuf = (at, size) => {
      const n = Math.min(size, input.length - inPos);
      for (let i = 0; i < n; i++) window[at + i] = input.charCodeAt(inPos + i) & 255;
      inPos += n;
      return n;
    };
    // output (bits.c)
    let out = new Uint8Array(Math.max(1024, input.length + 64)), outLen = 0;
    const putByte = (b) => {
      if (outLen >= out.length) { const o = new Uint8Array(out.length * 2); o.set(out); out = o; }
      out[outLen++] = b & 255;
    };
    const putShort = (w) => { putByte(w & 255); putByte((w >>> 8) & 255); };
    let biBuf = 0, biValid = 0;
    const sendBits = (value, length) => {
      if (biValid > 16 - length) {
        biBuf = (biBuf | (value << biValid)) & 0xffff;
        putShort(biBuf);
        biBuf = ((value & 0xffff) >>> (16 - biValid)) & 0xffff;
        biValid += length - 16;
      } else {
        biBuf = (biBuf | (value << biValid)) & 0xffff;
        biValid += length;
      }
    };
    const biWindup = () => {
      if (biValid > 8) putShort(biBuf); else if (biValid > 0) putByte(biBuf);
      biBuf = 0; biValid = 0;
    };
    const copyBlock = (buf, len, header) => {
      biWindup();
      if (header) { putShort(len & 0xffff); putShort(~len & 0xffff); }
      for (let i = 0; i < len; i++) putByte(window[buf + i]);
    };

    // trees.c state
    const dynL = makeTree(HEAP_SIZE), dynD = makeTree(2 * D_CODES + 1), blTree = makeTree(2 * BL_CODES + 1);
    const lDesc = { tree: dynL, stree: staticL, extra: EXTRA_LBITS, base: LITERALS + 1, elems: L_CODES, maxLength: MAX_BITS, maxCode: 0 };
    const dDesc = { tree: dynD, stree: staticD, extra: EXTRA_DBITS, base: 0, elems: D_CODES, maxLength: MAX_BITS, maxCode: 0 };
    const blDesc = { tree: blTree, stree: null, extra: EXTRA_BLBITS, base: 0, elems: BL_CODES, maxLength: MAX_BL_BITS, maxCode: 0 };
    const blCount = new Int32Array(MAX_BITS + 1);
    const heap = new Int32Array(2 * L_CODES + 1);
    const depth = new Uint8Array(2 * L_CODES + 1);
    let heapLen = 0, heapMax = 0;
    const lBuf = new Uint8Array(LIT_BUFSIZE), dBuf = new Uint16Array(DIST_BUFSIZE), flagBuf = new Uint8Array(LIT_BUFSIZE / 8);
    let lastLit = 0, lastDist = 0, lastFlags = 0, flags = 0, flagBit = 1;
    let optLen = 0, staticLen = 0, compressedLen = 0;
    let tokens = trace ? [] : null, blockTokens = trace ? [] : null;
    const blocks = trace ? [] : null;

    function initBlock() {
      for (let n = 0; n < L_CODES; n++) dynL.fc[n] = 0;
      for (let n = 0; n < D_CODES; n++) dynD.fc[n] = 0;
      for (let n = 0; n < BL_CODES; n++) blTree.fc[n] = 0;
      dynL.fc[END_BLOCK] = 1;
      optLen = staticLen = 0;
      lastLit = lastDist = lastFlags = 0;
      flags = 0; flagBit = 1;
    }
    const smaller = (tree, n, m) => tree.fc[n] < tree.fc[m] || (tree.fc[n] === tree.fc[m] && depth[n] <= depth[m]);
    function pqdownheap(tree, k) {
      const v = heap[k];
      let j = k << 1;
      while (j <= heapLen) {
        if (j < heapLen && smaller(tree, heap[j + 1], heap[j])) j++;
        if (smaller(tree, v, heap[j])) break;
        heap[k] = heap[j]; k = j;
        j <<= 1;
      }
      heap[k] = v;
    }
    function genBitlen(desc) {
      const tree = desc.tree, extra = desc.extra, base = desc.base, maxCode = desc.maxCode, maxLength = desc.maxLength, stree = desc.stree;
      let h, n, m, bits, overflow = 0;
      for (bits = 0; bits <= MAX_BITS; bits++) blCount[bits] = 0;
      tree.dl[heap[heapMax]] = 0;
      for (h = heapMax + 1; h < HEAP_SIZE; h++) {
        n = heap[h];
        bits = tree.dl[tree.dl[n]] + 1;
        if (bits > maxLength) { bits = maxLength; overflow++; }
        tree.dl[n] = bits;
        if (n > maxCode) continue;
        blCount[bits]++;
        let xbits = 0;
        if (n >= base) xbits = extra[n - base];
        const f = tree.fc[n];
        optLen += f * (bits + xbits);
        if (stree) staticLen += f * (stree.dl[n] + xbits);
      }
      if (overflow === 0) return;
      do {
        bits = maxLength - 1;
        while (blCount[bits] === 0) bits--;
        blCount[bits]--;
        blCount[bits + 1] += 2;
        blCount[maxLength]--;
        overflow -= 2;
      } while (overflow > 0);
      for (bits = maxLength; bits !== 0; bits--) {
        n = blCount[bits];
        while (n !== 0) {
          m = heap[--h];
          if (m > maxCode) continue;
          if (tree.dl[m] !== bits) {
            optLen += (bits - tree.dl[m]) * tree.fc[m];
            tree.dl[m] = bits;
          }
          n--;
        }
      }
    }
    function buildTree(desc) {
      const tree = desc.tree, stree = desc.stree, elems = desc.elems;
      let n, m, maxCode = -1, node = elems;
      heapLen = 0; heapMax = HEAP_SIZE;
      for (n = 0; n < elems; n++) {
        if (tree.fc[n] !== 0) { heap[++heapLen] = maxCode = n; depth[n] = 0; } else tree.dl[n] = 0;
      }
      while (heapLen < 2) {
        const nw = heap[++heapLen] = maxCode < 2 ? ++maxCode : 0;
        tree.fc[nw] = 1;
        depth[nw] = 0;
        optLen--; if (stree) staticLen -= stree.dl[nw];
      }
      desc.maxCode = maxCode;
      for (n = heapLen >> 1; n >= 1; n--) pqdownheap(tree, n);
      do {
        n = heap[1]; heap[1] = heap[heapLen--]; pqdownheap(tree, 1);
        m = heap[1];
        heap[--heapMax] = n;
        heap[--heapMax] = m;
        tree.fc[node] = tree.fc[n] + tree.fc[m];
        depth[node] = (Math.max(depth[n], depth[m]) + 1) & 255;
        tree.dl[n] = tree.dl[m] = node;
        heap[1] = node++;
        pqdownheap(tree, 1);
      } while (heapLen >= 2);
      heap[--heapMax] = heap[1];
      genBitlen(desc);
      genCodes(tree, maxCode, blCount);
    }
    function scanTree(tree, maxCode) {
      let prevlen = -1, curlen, nextlen = tree.dl[0], count = 0, maxCount = 7, minCount = 4;
      if (nextlen === 0) { maxCount = 138; minCount = 3; }
      tree.dl[maxCode + 1] = 0xffff;
      for (let n = 0; n <= maxCode; n++) {
        curlen = nextlen; nextlen = tree.dl[n + 1];
        if (++count < maxCount && curlen === nextlen) continue;
        else if (count < minCount) blTree.fc[curlen] += count;
        else if (curlen !== 0) { if (curlen !== prevlen) blTree.fc[curlen]++; blTree.fc[REP_3_6]++; }
        else if (count <= 10) blTree.fc[REPZ_3_10]++;
        else blTree.fc[REPZ_11_138]++;
        count = 0; prevlen = curlen;
        if (nextlen === 0) { maxCount = 138; minCount = 3; }
        else if (curlen === nextlen) { maxCount = 6; minCount = 3; }
        else { maxCount = 7; minCount = 4; }
      }
    }
    const sendCode = (c, tree) => sendBits(tree.fc[c], tree.dl[c]);
    function sendTree(tree, maxCode) {
      let prevlen = -1, curlen, nextlen = tree.dl[0], count = 0, maxCount = 7, minCount = 4;
      if (nextlen === 0) { maxCount = 138; minCount = 3; }
      for (let n = 0; n <= maxCode; n++) {
        curlen = nextlen; nextlen = tree.dl[n + 1];
        if (++count < maxCount && curlen === nextlen) continue;
        else if (count < minCount) { do { sendCode(curlen, blTree); } while (--count !== 0); }
        else if (curlen !== 0) {
          if (curlen !== prevlen) { sendCode(curlen, blTree); count--; }
          sendCode(REP_3_6, blTree); sendBits(count - 3, 2);
        } else if (count <= 10) { sendCode(REPZ_3_10, blTree); sendBits(count - 3, 3); }
        else { sendCode(REPZ_11_138, blTree); sendBits(count - 11, 7); }
        count = 0; prevlen = curlen;
        if (nextlen === 0) { maxCount = 138; minCount = 3; }
        else if (curlen === nextlen) { maxCount = 6; minCount = 3; }
        else { maxCount = 7; minCount = 4; }
      }
    }
    function buildBlTree() {
      scanTree(dynL, lDesc.maxCode);
      scanTree(dynD, dDesc.maxCode);
      buildTree(blDesc);
      let maxBlindex;
      for (maxBlindex = BL_CODES - 1; maxBlindex >= 3; maxBlindex--) if (blTree.dl[BL_ORDER[maxBlindex]] !== 0) break;
      optLen += 3 * (maxBlindex + 1) + 5 + 5 + 4;
      return maxBlindex;
    }
    function sendAllTrees(lcodes, dcodes, blcodes) {
      sendBits(lcodes - 257, 5);
      sendBits(dcodes - 1, 5);
      sendBits(blcodes - 4, 4);
      for (let rank = 0; rank < blcodes; rank++) sendBits(blTree.dl[BL_ORDER[rank]], 3);
      sendTree(dynL, lcodes - 1);
      sendTree(dynD, dcodes - 1);
    }
    function compressBlock(ltree, dtree) {
      let lx = 0, dx = 0, fx = 0, flag = 0;
      if (lastLit !== 0) do {
        if ((lx & 7) === 0) flag = flagBuf[fx++];
        let lc = lBuf[lx++];
        if ((flag & 1) === 0) sendCode(lc, ltree);
        else {
          let code = lengthCode[lc];
          sendCode(code + LITERALS + 1, ltree);
          let extra = EXTRA_LBITS[code];
          if (extra !== 0) { lc -= baseLength[code]; sendBits(lc, extra); }
          let dist = dBuf[dx++];
          code = dCode(dist);
          sendCode(code, dtree);
          extra = EXTRA_DBITS[code];
          if (extra !== 0) { dist -= baseDist[code]; sendBits(dist, extra); }
        }
        flag >>= 1;
      } while (lx < lastLit);
      sendCode(END_BLOCK, ltree);
    }
    function flushBlock(buf, storedLen, eof) {
      flagBuf[lastFlags] = flags;
      buildTree(lDesc);
      buildTree(dDesc);
      const maxBlindex = buildBlTree();
      let optLenb = Math.floor((optLen + 3 + 7) / 8);
      const staticLenb = Math.floor((staticLen + 3 + 7) / 8);
      if (staticLenb <= optLenb) optLenb = staticLenb;
      const startBits = outLen * 8 + biValid;
      let type;
      if (storedLen + 4 <= optLenb && buf >= 0) {
        type = "stored";
        sendBits((0 << 1) + eof, 3);
        compressedLen = (compressedLen + 3 + 7) & ~7;
        compressedLen += (storedLen + 4) << 3;
        copyBlock(buf, storedLen, 1);
      } else if (staticLenb === optLenb) {
        type = "fixed";
        sendBits((1 << 1) + eof, 3);
        compressBlock(staticL, staticD);
        compressedLen += 3 + staticLen;
      } else {
        type = "dynamic";
        sendBits((2 << 1) + eof, 3);
        sendAllTrees(lDesc.maxCode + 1, dDesc.maxCode + 1, maxBlindex + 1);
        compressBlock(dynL, dynD);
        compressedLen += 3 + optLen;
      }
      if (blocks) { blocks.push({ type, tokens: blockTokens, inBytes: storedLen, outBits: outLen * 8 + biValid - startBits }); blockTokens = []; }
      initBlock();
      if (eof) { biWindup(); compressedLen += 7; }
    }
    let strstart = 0, blockStart = 0, lookahead = 0, eofile = false, insH = 0, prevLength = 0, matchStart = 0;
    function ctTally(dist, lc) {
      if (tokens) { const t = dist === 0 ? lc : [lc + MIN_MATCH, dist]; tokens.push(t); blockTokens.push(t); }
      lBuf[lastLit++] = lc;
      if (dist === 0) dynL.fc[lc]++;
      else {
        dist--;
        dynL.fc[lengthCode[lc] + LITERALS + 1]++;
        dynD.fc[dCode(dist)]++;
        dBuf[lastDist++] = dist;
        flags |= flagBit;
      }
      flagBit = (flagBit << 1) & 255;
      if ((lastLit & 7) === 0) { flagBuf[lastFlags++] = flags; flags = 0; flagBit = 1; }
      if (level > 2 && (lastLit & 0xfff) === 0) {
        let outLength = lastLit * 8;
        const inLength = strstart - blockStart;
        for (let dcode = 0; dcode < D_CODES; dcode++) outLength += dynD.fc[dcode] * (5 + EXTRA_DBITS[dcode]);
        outLength = Math.floor(outLength / 8);
        if (lastDist < (lastLit >>> 1) && outLength < Math.floor(inLength / 2)) return 1;
      }
      return lastLit === LIT_BUFSIZE - 1 || lastDist === DIST_BUFSIZE ? 1 : 0;
    }
    const cfg = CONFIG[level];
    const maxLazy = cfg[1], goodMatch = cfg[0], niceMatch = cfg[2], maxChain = cfg[3];
    const updateHash = (h, c) => ((h << H_SHIFT) ^ c) & HASH_MASK;
    const insertString = (s) => {
      insH = updateHash(insH, window[s + MIN_MATCH - 1]);
      const mh = head[insH];
      prev[s & WMASK] = mh;
      head[insH] = s;
      return mh;
    };
    function longestMatch(curMatch) {
      let chainLength = maxChain;
      const scan = strstart;
      let bestLen = prevLength;
      const limit = strstart > MAX_DIST ? strstart - MAX_DIST : NIL;
      const strend = strstart + MAX_MATCH;
      let scanEnd1 = window[scan + bestLen - 1], scanEnd = window[scan + bestLen];
      if (prevLength >= goodMatch) chainLength >>>= 2;
      do {
        const match = curMatch;
        if (window[match + bestLen] !== scanEnd || window[match + bestLen - 1] !== scanEnd1 ||
            window[match] !== window[scan] || window[match + 1] !== window[scan + 1]) continue;
        let s = scan + 2, m = match + 2;
        outer: for (;;) {
          for (let k = 0; k < 8; k++) { if (window[++s] !== window[++m]) break outer; }
          if (s >= strend) break;
        }
        const len = MAX_MATCH - (strend - s);
        if (len > bestLen) {
          matchStart = curMatch;
          bestLen = len;
          if (len >= niceMatch) break;
          scanEnd1 = window[scan + bestLen - 1];
          scanEnd = window[scan + bestLen];
        }
      } while ((curMatch = prev[curMatch & WMASK]) > limit && --chainLength !== 0);
      return bestLen;
    }
    function fillWindow() {
      let more = WINDOW_SIZE - lookahead - strstart;
      if (strstart >= WSIZE + MAX_DIST) {
        window.copyWithin(0, WSIZE, WSIZE + WSIZE);
        matchStart -= WSIZE;
        strstart -= WSIZE;
        blockStart -= WSIZE;
        for (let n = 0; n < HASH_SIZE; n++) { const m = head[n]; head[n] = m >= WSIZE ? m - WSIZE : NIL; }
        for (let n = 0; n < WSIZE; n++) { const m = prev[n]; prev[n] = m >= WSIZE ? m - WSIZE : NIL; }
        more += WSIZE;
      }
      if (!eofile) {
        const n = readBuf(strstart + lookahead, more);
        if (n === 0) {
          eofile = true;
          for (let i = 0; i < MIN_MATCH - 1; i++) window[strstart + lookahead + i] = 0;
        } else lookahead += n;
      }
    }
    const FLUSH = (eof) => flushBlock(blockStart >= 0 ? blockStart : -1, strstart - blockStart, eof);
    // lm_init
    initBlock();
    lookahead = readBuf(0, 2 * WSIZE);
    if (lookahead === 0) { eofile = true; lookahead = 0; }
    else {
      eofile = false;
      while (lookahead < MIN_LOOKAHEAD && !eofile) fillWindow();
      insH = 0;
      for (let j = 0; j < MIN_MATCH - 1; j++) insH = updateHash(insH, window[j]);
    }
    let flush = 0, hashHead;
    if (level <= 3) {
      // deflate_fast
      let matchLength = 0;
      prevLength = MIN_MATCH - 1;
      while (lookahead !== 0) {
        hashHead = insertString(strstart);
        if (hashHead !== NIL && strstart - hashHead <= MAX_DIST && strstart <= WINDOW_SIZE - MIN_LOOKAHEAD) {
          matchLength = longestMatch(hashHead);
          if (matchLength > lookahead) matchLength = lookahead;
        }
        if (matchLength >= MIN_MATCH) {
          flush = ctTally(strstart - matchStart, matchLength - MIN_MATCH);
          lookahead -= matchLength;
          if (matchLength <= maxLazy) {
            matchLength--;
            do { strstart++; hashHead = insertString(strstart); } while (--matchLength !== 0);
            strstart++;
          } else {
            strstart += matchLength;
            matchLength = 0;
            insH = window[strstart];
            insH = updateHash(insH, window[strstart + 1]);
          }
        } else {
          flush = ctTally(0, window[strstart]);
          lookahead--;
          strstart++;
        }
        if (flush) { FLUSH(0); blockStart = strstart; }
        while (lookahead < MIN_LOOKAHEAD && !eofile) fillWindow();
      }
    } else {
      let prevMatch, matchAvailable = false, matchLength = MIN_MATCH - 1;
      while (lookahead !== 0) {
        hashHead = insertString(strstart);
        prevLength = matchLength; prevMatch = matchStart;
        matchLength = MIN_MATCH - 1;
        if (hashHead !== NIL && prevLength < maxLazy && strstart - hashHead <= MAX_DIST && strstart <= WINDOW_SIZE - MIN_LOOKAHEAD) {
          matchLength = longestMatch(hashHead);
          if (matchLength > lookahead) matchLength = lookahead;
          if (matchLength === MIN_MATCH && strstart - matchStart > TOO_FAR) matchLength--;
        }
        if (prevLength >= MIN_MATCH && matchLength <= prevLength) {
          flush = ctTally(strstart - 1 - prevMatch, prevLength - MIN_MATCH);
          lookahead -= prevLength - 1;
          prevLength -= 2;
          do { strstart++; hashHead = insertString(strstart); } while (--prevLength !== 0);
          matchAvailable = false;
          matchLength = MIN_MATCH - 1;
          strstart++;
          if (flush) { FLUSH(0); blockStart = strstart; }
        } else if (matchAvailable) {
          flush = ctTally(0, window[strstart - 1]);
          if (flush) { FLUSH(0); blockStart = strstart; }
          strstart++;
          lookahead--;
        } else {
          matchAvailable = true;
          strstart++;
          lookahead--;
        }
        while (lookahead < MIN_LOOKAHEAD && !eofile) fillWindow();
      }
      if (matchAvailable) ctTally(0, window[strstart - 1]);
    }
    FLUSH(1);
    const data = fromU8(out, 0, outLen);
    return trace ? { data, tokens, blocks } : data;
  }

  /* ---------------------------------------------------------------- */
  /* INFLATE (RFC 1951)                                                 */
  /* ---------------------------------------------------------------- */
  const LBASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
  const DBASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073,
    4097, 6145, 8193, 12289, 16385, 24577];
  class InflateError extends Error {}
  function huffTable(lengths, n) {
    // canonical decoding table: counts + symbols (puff-style)
    const count = new Int32Array(16), symbol = new Int32Array(n);
    for (let i = 0; i < n; i++) count[lengths[i]]++;
    if (count[0] === n) return { count, symbol, empty: true };
    let left = 1;
    for (let len = 1; len < 16; len++) { left <<= 1; left -= count[len]; if (left < 0) throw new InflateError("over-subscribed"); }
    const offs = new Int32Array(16);
    for (let len = 1; len < 15; len++) offs[len + 1] = offs[len] + count[len];
    for (let i = 0; i < n; i++) if (lengths[i] !== 0) symbol[offs[lengths[i]]++] = i;
    return { count, symbol, incomplete: left > 0 };
  }
  let FIXED_L = null, FIXED_D = null;
  function inflateRaw(src, start) {
    // src: byte string. Returns { data, end } (end = byte offset after the last block)
    let pos = start || 0, bitBuf = 0, bitCnt = 0;
    const outArr = [];
    let out = new Uint8Array(Math.max(1024, (src.length - pos) * 4)), outLen = 0;
    const need = (n) => {
      while (bitCnt < n) {
        if (pos >= src.length) throw new InflateError("unexpected end of file");
        bitBuf |= (src.charCodeAt(pos++) & 255) << bitCnt;
        bitCnt += 8;
      }
    };
    const bits = (n) => {
      if (n === 0) return 0;
      need(n);
      const v = bitBuf & ((1 << n) - 1);
      bitBuf >>>= n; bitCnt -= n;
      return v;
    };
    const decode = (h) => {
      let code = 0, first = 0, index = 0;
      for (let len = 1; len < 16; len++) {
        code |= bits(1);
        const count = h.count[len];
        if (code - count < first) return h.symbol[index + (code - first)];
        index += count; first += count; first <<= 1; code <<= 1;
      }
      throw new InflateError("invalid compressed data--format violated");
    };
    const grow = (n) => {
      if (outLen + n > out.length) { const o = new Uint8Array(Math.max(out.length * 2, outLen + n)); o.set(out.subarray(0, outLen)); out = o; }
    };
    const codes = (lh, dh) => {
      for (;;) {
        let sym = decode(lh);
        if (sym < 256) { grow(1); out[outLen++] = sym; continue; }
        if (sym === 256) return;
        sym -= 257;
        if (sym >= 29) throw new InflateError("invalid compressed data--format violated");
        const len = LBASE[sym] + bits(EXTRA_LBITS[sym]);
        const ds = decode(dh);
        if (ds >= 30) throw new InflateError("invalid compressed data--format violated");
        const dist = DBASE[ds] + bits(EXTRA_DBITS[ds]);
        if (dist > outLen) throw new InflateError("invalid compressed data--format violated");
        grow(len);
        for (let i = 0; i < len; i++) { out[outLen] = out[outLen - dist]; outLen++; }
      }
    };
    let last;
    do {
      last = bits(1);
      const type = bits(2);
      if (type === 0) {
        bitBuf = 0; bitCnt = 0;
        if (pos + 4 > src.length) throw new InflateError("unexpected end of file");
        const len = (src.charCodeAt(pos) & 255) | ((src.charCodeAt(pos + 1) & 255) << 8);
        const nlen = (src.charCodeAt(pos + 2) & 255) | ((src.charCodeAt(pos + 3) & 255) << 8);
        pos += 4;
        if (len !== (~nlen & 0xffff)) throw new InflateError("invalid compressed data--format violated");
        if (pos + len > src.length) throw new InflateError("unexpected end of file");
        grow(len);
        for (let i = 0; i < len; i++) out[outLen++] = src.charCodeAt(pos++) & 255;
      } else if (type === 1) {
        if (!FIXED_L) {
          const l = new Int32Array(288);
          for (let i = 0; i < 288; i++) l[i] = i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8;
          FIXED_L = huffTable(l, 288);
          const d = new Int32Array(30).fill(5);
          FIXED_D = huffTable(d, 30);
        }
        codes(FIXED_L, FIXED_D);
      } else if (type === 2) {
        const nlen = bits(5) + 257, ndist = bits(5) + 1, ncode = bits(4) + 4;
        if (nlen > 286 || ndist > 30) throw new InflateError("invalid compressed data--format violated");
        const lens = new Int32Array(320);
        for (let i = 0; i < ncode; i++) lens[BL_ORDER[i]] = bits(3);
        const lencode = huffTable(lens, 19);
        const ll = new Int32Array(nlen + ndist);
        let idx = 0;
        while (idx < nlen + ndist) {
          let sym = decode(lencode);
          if (sym < 16) ll[idx++] = sym;
          else {
            let len = 0, rep;
            if (sym === 16) { if (idx === 0) throw new InflateError("invalid compressed data--format violated"); len = ll[idx - 1]; rep = 3 + bits(2); }
            else if (sym === 17) rep = 3 + bits(3);
            else rep = 11 + bits(7);
            if (idx + rep > nlen + ndist) throw new InflateError("invalid compressed data--format violated");
            while (rep--) ll[idx++] = len;
          }
        }
        const lh = huffTable(ll.subarray(0, nlen), nlen), dh = huffTable(ll.subarray(nlen), ndist);
        codes(lh, dh);
      } else throw new InflateError("invalid compressed data--format violated");
    } while (!last);
    outArr.push(fromU8(out, 0, outLen));
    return { data: outArr.join(""), end: pos };
  }

  G.deflate = (data, opts) => {
    opts = opts || {};
    const level = Math.min(9, Math.max(1, opts.level | 0 || 6));
    return gzDeflate(asBytes(String(data)), level, !!opts.trace);
  };
  G.inflate = (data) => {
    const r = inflateRaw(asBytes(String(data)), 0);
    return { data: r.data, used: r.end };
  };

  /* ---------------------------------------------------------------- */
  /* gzip container (RFC 1952)                                          */
  /* ---------------------------------------------------------------- */
  const le32 = (n) => String.fromCharCode(n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255);
  const rd32 = (s, i) => ((s.charCodeAt(i) & 255) | ((s.charCodeAt(i + 1) & 255) << 8) | ((s.charCodeAt(i + 2) & 255) << 16) | ((s.charCodeAt(i + 3) & 255) << 24)) >>> 0;
  const rd16 = (s, i) => (s.charCodeAt(i) & 255) | ((s.charCodeAt(i + 1) & 255) << 8);
  // data: byte string. opts: { name (bytes, no dirs) | null, mtime (seconds) , level }
  function gzipEncode(data, opts) {
    opts = opts || {};
    const level = opts.level || 6;
    let flg = 0;
    if (opts.name != null) flg |= 8;
    let h = "\x1f\x8b\x08" + String.fromCharCode(flg) + le32(opts.mtime > 0 && opts.mtime <= 0xffffffff ? opts.mtime : 0) +
      String.fromCharCode(level === 1 ? 4 : level === 9 ? 2 : 0) + "\x03";
    if (opts.name != null) h += opts.name + "\0";
    const body = gzDeflate(data, level, false);
    return { data: h + body + le32(crc32(data)) + le32(data.length >>> 0), header: h.length + 8 };
  }
  class GzError extends Error {
    constructor(msg, kind) { super(msg); this.kind = kind; }
  }
  // Decode all members. Throws GzError("not in gzip format") when the first
  // member has no magic; returns { data, members, trailing } otherwise.
  function gzipDecode(src, opts) {
    opts = opts || {};
    const members = [];
    const parts = [];
    let pos = 0, trailing = null;
    if (!src.length) throw new GzError("unexpected end of file", "eof");   // an empty .gz file is not a gzip file
    while (pos < src.length) {
      if (src.charCodeAt(pos) !== 0x1f || src.charCodeAt(pos + 1) !== 0x8b) {
        if (!members.length) {
          if (src.length - pos < 2 && src.length > 0) throw new GzError("unexpected end of file", "eof");
          throw new GzError("not in gzip format", "format");
        }
        trailing = /^\0+$/.test(src.slice(pos)) ? "zero" : "garbage";
        break;
      }
      const start = pos;
      if (pos + 10 > src.length) throw new GzError("unexpected end of file", "eof");
      const method = src.charCodeAt(pos + 2);
      if (method !== 8) throw new GzError("unknown method " + method + " -- not supported", "method");
      const flg = src.charCodeAt(pos + 3);
      const mtime = rd32(src, pos + 4);
      pos += 10;
      if (flg & 4) { const xlen = rd16(src, pos); pos += 2 + xlen; }
      let name = null;
      if (flg & 8) { const z = src.indexOf("\0", pos); if (z < 0) throw new GzError("unexpected end of file", "eof"); name = src.slice(pos, z); pos = z + 1; }
      if (flg & 16) { const z = src.indexOf("\0", pos); if (z < 0) throw new GzError("unexpected end of file", "eof"); pos = z + 1; }
      if (flg & 2) pos += 2;
      let r;
      try { r = inflateRaw(src, pos); } catch (e) {
        if (e instanceof InflateError) throw new GzError(e.message, /end of file/.test(e.message) ? "eof" : "data", members, parts);
        throw e;
      }
      pos = r.end;
      if (pos + 8 > src.length) throw new GzError("unexpected end of file", "eof");
      const crc = rd32(src, pos), size = rd32(src, pos + 4);
      pos += 8;
      const actual = crc32(r.data);
      if (crc !== actual) throw new GzError("invalid compressed data--crc error", "crc");
      if (size !== (r.data.length >>> 0)) throw new GzError("invalid compressed data--length error", "length");
      members.push({ name, mtime, crc, size: r.data.length, csize: pos - start, headerLen: 0, method: "defla" });
      parts.push(r.data);
      if (opts.first) break;
    }
    return { data: parts.join(""), members, trailing };
  }
  G.gzip = (data, opts) => {
    opts = opts || {};
    return gzipEncode(asBytes(String(data)), { name: opts.name != null ? opts.name : null, mtime: opts.mtime || 0, level: opts.level || 6 }).data;
  };
  G.gunzip = (data) => {
    const r = gzipDecode(asBytes(String(data)));
    return { data: r.data, members: r.members };
  };
  const isGzip = (s) => s.length >= 2 && s.charCodeAt(0) === 0x1f && s.charCodeAt(1) === 0x8b;

  /* ---------------------------------------------------------------- */
  /* Shared helpers                                                     */
  /* ---------------------------------------------------------------- */
  function validUtf8(s) { try { decodeURIComponent(escape(s)); return true; } catch (e) { return false; } }
  // A file's data as bytes. Text typed in the terminal is held as Unicode;
  // data a program wrote may be latin1 bytes. Tell them apart.
  function bytesOf(s) {
    s = s == null ? "" : String(s);
    if (!/[^\x00-\x7f]/.test(s)) return s;
    if (/[^\x00-\xff]/.test(s)) return enc(s);
    if (validUtf8(s)) return s;
    if (/[\x00-\x08\x0e-\x1f\x7f-\x9f]/.test(s)) return s;
    return enc(s);
  }
  // Bytes to what we store/print: Unicode when they are valid UTF-8 text.
  function textOf(b) {
    if (!/[\x80-\xff]/.test(b)) return b;
    try { return decodeURIComponent(escape(b)); } catch (e) { return b; }
  }
  const byteLen = (s) => bytesOf(s).length;
  const readBytes = (fs, p) => bytesOf(fs.read(p));
  const pad = (n, w, c) => { n = String(n); while (n.length < w) n = (c || " ") + n; return n; };
  const padR = (s, w) => { s = String(s); while (s.length < w) s += " "; return s; };
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const WDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  // all times print in UTC (the sandbox's TZ)
  function ymdhms(ms) {
    const d = new Date(ms);
    return { Y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), H: d.getUTCHours(), M: d.getUTCMinutes(),
      S: d.getUTCSeconds(), w: d.getUTCDay(), ms: ((ms % 1000) + 1000) % 1000, yday: 0 };
  }
  const p2 = (n) => pad(n, 2, "0");
  const isoTime = (ms) => { const t = ymdhms(ms); return t.Y + "-" + p2(t.m) + "-" + p2(t.d) + " " + p2(t.H) + ":" + p2(t.M); };
  const baseName = (p) => { p = String(p).replace(/\/+$/, ""); const i = p.lastIndexOf("/"); return p === "" ? "/" : i < 0 ? p : p.slice(i + 1) || "/"; };
  const dirName = (p) => { p = String(p).replace(/\/+$/, ""); const i = p.lastIndexOf("/"); return i < 0 ? "." : i === 0 ? "/" : p.slice(0, i); };
  const joinPath = (a, b) => (a === "" ? b : /\/$/.test(a) ? a + b : a + "/" + b);
  const tryStat = (fs, p, follow) => { try { return follow === false ? fs.lstat(p) : fs.stat(p); } catch (e) { return null; } };
  // Write bytes to a path; returns the node.
  function writeFileBytes(fs, p, bytes, mode) {
    const n = fs.write(p, textOf(bytes), mode != null ? { mode } : undefined);
    return n;
  }
  function vt(name, pkg, version, authors, extra) {
    return name + " (GNU " + pkg + ") " + version + "\nCopyright (C) " + extra.year + " Free Software Foundation, Inc.\n" +
      "License GPLv3+: GNU GPL version 3 or later <https://gnu.org/licenses/gpl.html>.\n" +
      "This is free software: you are free to change and redistribute it.\n" +
      "There is NO WARRANTY, to the extent permitted by law.\n\n" + authors + "\n" + (extra.tail || "");
  }
  // Run another sandbox command (grep, less, ...) and pass its output through.
  function pass(ctx, r) { if (r.stdout) ctx.out(r.stdout); if (r.stderr) ctx.err(r.stderr); return r.status; }
  const have = (name) => !!G.commands[name];

  /* ---------------------------------------------------------------- */
  /* gzip, gunzip, zcat                                                 */
  /* ---------------------------------------------------------------- */
  const GZIP_FLAGS = {
    "-c": "write on standard output, keep original files unchanged", "--stdout": "write on standard output, keep original files unchanged",
    "--to-stdout": "write on standard output, keep original files unchanged",
    "-d": "decompress", "--decompress": "decompress", "--uncompress": "decompress",
    "-f": "force overwrite of output file and compress links", "--force": "force overwrite of output file and compress links",
    "-h": "give this help",
    "-k": "keep (don't delete) input files", "--keep": "keep (don't delete) input files",
    "-l": "list compressed file contents", "--list": "list compressed file contents",
    "-L": "display software license", "--license": "display software license",
    "-n": "do not save or restore the original name and timestamp", "--no-name": "do not save or restore the original name and timestamp",
    "-N": "save or restore the original name and timestamp", "--name": "save or restore the original name and timestamp",
    "-q": "suppress all warnings", "--quiet": "suppress all warnings", "--silent": "suppress all warnings",
    "-r": "operate recursively on directories", "--recursive": "operate recursively on directories",
    "--rsyncable": "make rsync-friendly archive (accepted, no effect here)",
    "-S": "use suffix SUF on compressed files", "--suffix": "use suffix SUF on compressed files",
    "--synchronous": "synchronous output (safer if system crashes, but slower)",
    "-t": "test compressed file integrity", "--test": "test compressed file integrity",
    "-v": "verbose mode", "--verbose": "verbose mode",
    "-V": "display version number",
    "-1": "compress faster", "--fast": "compress faster", "-9": "compress better", "--best": "compress better",
    "-2": "compression level 2", "-3": "compression level 3", "-4": "compression level 4", "-5": "compression level 5",
    "-6": "compression level 6 (the default)", "-7": "compression level 7", "-8": "compression level 8",
  };
  const GZIP_SPEC = {
    short: "acdfhklLnNqrS:tvV123456789Z",
    long: { ascii: "a", stdout: "c", "to-stdout": "c", decompress: "d", uncompress: "d", force: "f", help: "h", keep: "k",
      list: "l", license: "L", "no-name": "n", name: "N", quiet: "q", silent: "q", recursive: "r", rsyncable: "rsyncable",
      suffix: "S:", synchronous: "synchronous", test: "t", verbose: "v", version: "V", fast: "1", best: "9" },
  };
  const GZ_SUFFIXES = [".gz", ".z", ".taz", ".tgz", "-gz", "-z", "_z"];
  function gzGetSuffix(name, zsuf) {
    const low = name.toLowerCase();
    const list = [zsuf.toLowerCase()].concat(GZ_SUFFIXES.filter((s) => s !== zsuf.toLowerCase()));
    for (const s of list) {
      if (low.length > s.length && low.endsWith(s) && name[name.length - s.length - 1] !== "/") return name.slice(name.length - s.length);
    }
    return null;
  }
  const ratio = (num, den) => {
    const v = den === 0 ? 0 : (100 * num) / den;
    return pad(v.toFixed(1), 5) + "%";
  };
  const GZ_VERSION = (name) => (name === "gzip"
    ? "gzip 1.14\nCopyright (C) 2025 Free Software Foundation, Inc.\nCopyright (C) 1993 Jean-loup Gailly.\n" +
      "This is free software.  You may redistribute copies of it under the terms of\n" +
      "the GNU General Public License <https://www.gnu.org/licenses/gpl.html>.\n" +
      "There is NO WARRANTY, to the extent permitted by law.\n\nWritten by Jean-loup Gailly.\n"
    : name + " (gzip) 1.14\nCopyright (C) 2025 Free Software Foundation, Inc.\n" +
      "This is free software.  You may redistribute copies of it under the terms of\n" +
      "the GNU General Public License <https://www.gnu.org/licenses/gpl.html>.\n" +
      "There is NO WARRANTY, to the extent permitted by law.\n\nWritten by " +
      (/^(zgrep|zdiff)$/.test(name) ? "Jean-loup Gailly" : "Paul Eggert") + ".\n");

  function gzipMain(ctx, mode) {
    const P = "gzip";
    const args = mode === "gunzip" ? ["-d"].concat(ctx.args) : mode === "zcat" ? ["-c", "-d"].concat(ctx.args) : ctx.args;
    const r = G.getopt(args, GZIP_SPEC);
    if (r.error) {
      ctx.err(P + ": " + r.error + "\nTry `" + P + " --help' for more information.\n");
      return 1;
    }
    const o = r.opts;
    if (o.h) { ctx.out(G.helpText(ctx.name, ctx.def)); return 0; }
    if (o.V) { ctx.out(GZ_VERSION(ctx.name)); return 0; }
    if (o.L) { ctx.out(GZ_VERSION("gzip").split("\n\nWritten")[0] + "\n"); return 0; }
    if (o.Z) { ctx.err(P + ": -Z not supported in this version\nTry `" + P + " --help' for more information.\n"); return 1; }
    const st = {
      decompress: !!(o.d || o.l || o.t), list: !!o.l, test: !!o.t, toStdout: !!(o.c || o.l || o.t), force: o.f ? (o.f === true ? 1 : o.f) : 0,
      keep: !!o.k, quiet: !!o.q, verbose: o.v === true ? 1 : o.v || 0, recursive: !!o.r, level: 6, zsuf: o.S != null ? o.S : ".gz",
      exit: 0, listFirst: true, totalIn: 0, totalOut: 0, headerBytes: 0,
    };
    for (const [k] of r.order) if (/^[1-9]$/.test(k)) st.level = +k;
    if (o.q && o.v) { /* last one wins in gzip: approximate */ }
    let noName = -1, noTime = -1;
    for (const [k] of r.order) { if (k === "n") noName = noTime = 1; if (k === "N") noName = noTime = 0; }
    if (noTime < 0) noTime = st.decompress ? 1 : 0;
    if (noName < 0) noName = st.decompress ? 1 : 0;
    st.noName = noName; st.noTime = noTime;
    if (o.S != null && (st.zsuf.length === 0 || st.zsuf.length > 30)) { ctx.err(P + ": invalid suffix '" + st.zsuf + "'\n"); return 1; }
    if (o.S != null && st.zsuf.indexOf("/") >= 0) { ctx.err(P + ": suffix contains '/'\n"); return 1; }
    const warn = (msg) => { if (!st.quiet) ctx.err(msg); if (st.exit === 0) st.exit = 2; };
    const error = (msg) => { ctx.err(msg); st.exit = 1; };
    const progerror = (name, e) => error(P + ": " + name + ": " + (e && e.message ? e.message : e) + "\n");
    const fs = ctx.fs;

    function doList(name, method, bytesIn, bytesOut, headerBytes, crc, mtime) {
      if (st.listFirst) {
        st.listFirst = false;
        let h = "";
        if (st.verbose) h += "method  crc     date  time  ";
        if (!st.quiet) h += pad("compressed", 19) + " " + pad("uncompressed", 19) + "  ratio uncompressed_name\n";
        ctx.out(h);
      }
      let line = "";
      if (st.verbose) {
        const t = ymdhms(mtime);
        line += "defla " + pad(crc.toString(16), 8, "0") + " " + MONTHS[t.m - 1] + pad(t.d, 3) + " " + p2(t.H) + ":" + p2(t.M) + " ";
      }
      line += pad(bytesIn, 19) + " " + pad(bytesOut, 19) + " ";
      st.totalIn += bytesIn; st.totalOut += bytesOut; st.headerBytes = headerBytes;
      line += ratio(bytesOut - (bytesIn - headerBytes), bytesOut) + " " + name + "\n";
      ctx.out(line);
    }
    function decodeOrReport(data, ifname) {
      try {
        const d = gzipDecode(data);
        if (d.trailing === "garbage") warn("\n" + P + ": " + ifname + ": decompression OK, trailing garbage ignored\n");
        else if (d.trailing === "zero" && st.verbose) warn("\n" + P + ": " + ifname + ": decompression OK, trailing zero bytes ignored\n");
        return d;
      } catch (e) {
        if (!(e instanceof GzError)) throw e;
        if (e.kind === "format" && st.force && st.toStdout && !st.list) return { passthrough: true, data, members: [] };
        if (e.kind === "format") error("\n" + P + ": " + ifname + ": not in gzip format\n");
        else if (e.kind === "eof") error("\n" + P + ": " + ifname + ": unexpected end of file\n");
        else error("\n" + P + ": " + ifname + ": " + e.message + "\n");
        return null;
      }
    }
    function compressData(data, name, mtimeSec) {
      return gzipEncode(data, { name: noName ? null : name, mtime: noTime ? 0 : mtimeSec, level: st.level });
    }

    function treatStdin() {
      if (!st.force && !st.list && (st.decompress ? ctx.stdinTTY : ctx.tty)) {
        if (!st.quiet) ctx.err(P + ": compressed data not " + (st.decompress ? "read from" : "written to") + " a terminal. Use -f to force " +
          (st.decompress ? "de" : "") + "compression.\nFor help, type: " + P + " -h\n");
        st.exit = 1;
        return;
      }
      const data = bytesOf(ctx.stdin);
      if (st.decompress && data.length === 0) { error("\n" + P + ": stdin: unexpected end of file\n"); return; }
      if (st.decompress) {
        const d = decodeOrReport(data, "stdin");
        if (!d) return;
        if (st.list) {
          for (const m of d.members.slice(0, 1)) doList("stdout", 8, data.length, d.data.length, gzHeaderLen(data), m.crc, 0);
          return;
        }
        if (!st.test) ctx.out(d.data);
        if (st.verbose && st.test) ctx.err(" OK\n");
      } else {
        const z = gzipEncode(data, { name: null, mtime: 0, level: st.level });
        ctx.out(z.data);
        if (st.verbose) ctx.err(ratio(data.length - (z.data.length - z.header), data.length) + "\n");
      }
    }

    function treatFile(iname) {
      if (iname === "-") {
        const save = st.toStdout;
        st.toStdout = true;
        treatStdin();
        st.toStdout = save;
        return;
      }
      // open_input_file
      let ifname = iname, node = null;
      const tryOpen = (p) => {
        const ln = fs.lstat(p);
        if (ln.type === "symlink" && !st.force && !st.toStdout) throw new FsError("ELOOP", p);
        const n = fs.stat(p);
        if (n.type !== "dir" && !fs._can(n, "r")) throw new FsError("EACCES", p);
        return n;
      };
      try { node = tryOpen(ifname); } catch (e) {
        if (!(e instanceof FsError)) throw e;
        if (!st.decompress || e.code !== "ENOENT" || gzGetSuffix(iname, st.zsuf)) return progerror(ifname, e);
        const sufs = [st.zsuf].concat([".gz", ".z", "-z", ".Z"].filter((s) => s !== st.zsuf));
        for (const s of sufs) {
          try { node = tryOpen(iname + s); ifname = iname + s; break; } catch (e2) {
            if (!(e2 instanceof FsError)) throw e2;
            if (e2.code !== "ENOENT") return progerror(iname + s, e2);
          }
        }
        if (!node) return progerror(iname + st.zsuf, new FsError("ENOENT", iname + st.zsuf));
      }
      if (node.type === "dir") {
        if (st.recursive) {
          let names;
          try { names = fs.readdir(ifname); } catch (e) { return progerror(ifname, e); }
          for (const n of names) treatFile(joinPath(ifname, n));
          return;
        }
        return warn(P + ": " + ifname + " is a directory -- ignored\n");
      }
      if (!st.toStdout) {
        if (node.type !== "file") return warn(P + ": " + ifname + " is not a directory or a regular file - ignored\n");
        if (node.mode & 0o4000) return warn(P + ": " + ifname + " is set-user-ID on execution - ignored\n");
        if (node.mode & 0o2000) return warn(P + ": " + ifname + " is set-group-ID on execution - ignored\n");
        if (!st.force) {
          if (node.mode & 0o1000) return warn(P + ": " + ifname + " has the sticky bit set - file ignored\n");
          if (node.nlink >= 2) return warn(P + ": " + ifname + " has " + (node.nlink - 1) + " other link" + (node.nlink === 2 ? "" : "s") + " -- file ignored\n");
        }
      }
      // make_ofname
      let ofname;
      if (st.toStdout && !st.test) ofname = "stdout";
      else {
        const suff = gzGetSuffix(ifname, st.zsuf);
        if (st.decompress) {
          if (!suff) {
            if (!st.recursive && st.test) ofname = ifname;
            else {
              // gzip only sets the warning status when it prints the warning
              if (st.verbose || (!st.recursive && !st.quiet)) warn(P + ": " + ifname + ": unknown suffix -- ignored\n");
              return;
            }
          } else {
            const low = suff.toLowerCase();
            ofname = ifname.slice(0, ifname.length - suff.length) + (low === ".tgz" || low === ".taz" ? ".tar" : "");
          }
        } else if (suff && !st.force) {
          if (st.verbose || (!st.recursive && !st.quiet)) ctx.err(P + ": " + ifname + " already has " + suff + " suffix -- unchanged\n");
          return;
        } else ofname = ifname + st.zsuf;
      }
      const data = bytesOf(node.data || "");
      const mtimeSec = Math.floor(node.mtime / 1000);
      let outData, headerBytes = 0, decoded = null;
      if (st.decompress) {
        decoded = decodeOrReport(data, ifname);
        if (!decoded) return;
        if (st.list) {
          const m = decoded.members[0];
          const hdr = m ? gzHeaderLen(data) : 0;
          return doList(!st.noName && m && m.name != null ? joinPath(ifname.indexOf("/") >= 0 ? dirName(ifname) : "", baseName(m.name)) : stripName(ifname), 8, data.length, decoded.data.length, hdr, m ? rd32(data, data.length - 8) : 0, node.mtime);
        }
        outData = decoded.data;
        headerBytes = decoded.members.length ? gzHeaderLen(data) : 0;
        if (!st.noName && !st.toStdout && decoded.members[0] && decoded.members[0].name != null) {
          ofname = joinPath(ifname.indexOf("/") >= 0 ? dirName(ifname) : "", baseName(decoded.members[0].name)).replace(/^\.\//, ifname.startsWith("./") ? "./" : "");
        }
      } else {
        const z = compressData(data, baseName(ifname), mtimeSec);
        outData = z.data;
        headerBytes = z.header;
      }
      if (st.toStdout) {
        if (!st.test) ctx.out(outData);
      } else {
        // create_outfile / check_ofname
        const existing = tryStat(fs, ofname, false);
        if (existing) {
          if (!st.force) {
            ctx.err(P + ": " + ofname + " already exists;\tnot overwritten\n");
            if (st.exit === 0) st.exit = 2;
            return;
          }
          try { fs.unlink(ofname); } catch (e) { return progerror(ofname, e); }
        }
        let on;
        try { on = st.decompress ? writeFileBytes(fs, ofname, outData, 0o600) : fs.write(ofname, outData, { mode: 0o600 }); } catch (e) { return progerror(ofname, e); }
        // copy_stat
        let mt = node.mtime;
        if (st.decompress && !st.noTime && decoded.members[0] && decoded.members[0].mtime) mt = decoded.members[0].mtime * 1000;
        try {
          on.atime = node.atime;
          on.mtime = mt;
          if (fs.user.uid === 0) { on.uid = node.uid; on.gid = node.gid; }
          on.mode = node.mode & 0o777;
        } catch (e) { /* not ours */ }
        if (!st.keep) {
          try { fs.unlink(ifname); } catch (e) { if (e instanceof FsError) warn(P + ": " + ifname + ": " + e.message + "\n"); else throw e; }
        }
      }
      if (st.verbose) {
        let s = ifname + ":\t";
        if (st.test) s += " OK";
        else if (st.decompress) s += ratio(outData.length - (data.length - headerBytes), outData.length);
        else s += ratio(data.length - (outData.length - headerBytes), data.length);
        if (!st.test) s += " -- " + (st.keep ? "created" : "replaced with") + " " + ofname;
        ctx.err(s + "\n");
      }
    }
    function stripName(ifname) {
      const suff = gzGetSuffix(ifname, st.zsuf);
      if (!suff) return ifname;
      const low = suff.toLowerCase();
      return ifname.slice(0, ifname.length - suff.length) + (low === ".tgz" || low === ".taz" ? ".tar" : "");
    }
    if (!r.rest.length) treatStdin();
    else for (const f of r.rest) treatFile(f);
    if (st.list && !st.quiet && r.rest.length > 1 && st.totalIn > 0 && st.totalOut > 0) {
      let line = st.verbose ? "                            " : "";
      line += pad(st.totalIn, 19) + " " + pad(st.totalOut, 19) + " ";
      line += ratio(st.totalOut - (st.totalIn - st.headerBytes), st.totalOut) + " (totals)\n";
      ctx.out(line);
    }
    return st.exit;
  }
  function gzHeaderLen(data) {
    const flg = data.charCodeAt(3);
    let pos = 10;
    if (flg & 4) pos += 2 + rd16(data, pos);
    if (flg & 8) pos = data.indexOf("\0", pos) + 1;
    if (flg & 16) pos = data.indexOf("\0", pos) + 1;
    if (flg & 2) pos += 2;
    return pos + 8;
  }

  const gzDescription = [
    "gzip makes files smaller. Each FILE is replaced by FILE.gz, which keeps the original's permissions and " +
    "modification time. The compression is DEFLATE (LZ77 plus Huffman coding); in this sandbox it is a JavaScript " +
    "port of gzip's own compressor, so it makes the same bytes as GNU gzip.",
    "With no FILE, or when FILE is -, gzip reads standard input and writes standard output.",
  ];
  G.register("gzip", {
    pkg: "gzip", version: "1.14", summary: "compress or expand files", usage: "gzip [OPTION]... [FILE]...", flags: GZIP_FLAGS,
    ownHelp: false, versionText: GZ_VERSION("gzip"), description: gzDescription,
    examples: [["gzip notes.txt", "replace notes.txt with notes.txt.gz"], ["gzip -k -9 access.log", "compress as much as possible and keep the original"],
      ["gzip -l notes.txt.gz", "show sizes and the compression ratio"], ["gzip -dc notes.txt.gz", "print the uncompressed contents"]],
    seeAlso: ["gunzip", "zcat", "tar"],
    fn: (ctx) => gzipMain(ctx, "gzip"),
  });
  G.register("gunzip", {
    pkg: "gzip", version: "1.14", summary: "decompress files", usage: "gunzip [OPTION]... [FILE]...", flags: GZIP_FLAGS,
    versionText: GZ_VERSION("gunzip"), description: "gunzip is the same as gzip -d: it replaces FILE.gz with FILE.",
    seeAlso: ["gzip", "zcat"], fn: (ctx) => gzipMain(ctx, "gunzip"),
  });
  G.register("zcat", {
    pkg: "gzip", version: "1.14", summary: "decompress files to standard output", usage: "zcat [OPTION]... [FILE]...", flags: GZIP_FLAGS,
    versionText: GZ_VERSION("zcat"), description: "zcat is the same as gzip -cd: it prints the uncompressed contents and leaves the files alone.",
    seeAlso: ["gzip", "zless", "zgrep"], fn: (ctx) => gzipMain(ctx, "zcat"),
  });

  // Uncompressed contents of a file for the z* wrappers (gzip -cdfq).
  function zread(ctx, name, who) {
    let data;
    if (name === "-") data = bytesOf(ctx.stdin);
    else {
      try { data = readBytes(ctx.fs, name); } catch (e) {
        if (e instanceof FsError) { ctx.err("gzip: " + name + ": " + e.message + "\n"); return null; }
        throw e;
      }
    }
    if (!isGzip(data)) return data;
    try { return gzipDecode(data).data; } catch (e) {
      if (!(e instanceof GzError)) throw e;
      ctx.err("\ngzip: " + name + ": " + e.message + "\n");
      return null;
    }
  }

  G.register("zless", {
    pkg: "gzip", version: "1.14", summary: "page through compressed text files", usage: "zless [OPTION]... [FILE]...",
    flags: { "-N": "show line numbers (passed to less)", "-S": "chop long lines (passed to less)", "-i": "ignore case in searches (passed to less)" },
    versionText: GZ_VERSION("zless"),
    description: "zless shows compressed (or plain) text files one screen at a time, like less. In this sandbox, when less is not available, it prints the text.",
    seeAlso: ["zcat", "less"],
    fn(ctx) {
      const opts = ctx.args.filter((a) => /^-./.test(a)), names = ctx.args.filter((a) => !/^-./.test(a));
      const files = names.length ? names : ["-"];
      let text = "", st = 0;
      for (const f of files) { const d = zread(ctx, f); if (d == null) { st = 1; continue; } text += d; }
      if (have("less") && ctx.tty) return pass(ctx, ctx.sh.runArgv(["less"].concat(opts), { stdin: textOf(text) })) || st;
      ctx.out(textOf(text));
      return st;
    },
  });

  G.register("zgrep", {
    pkg: "gzip", version: "1.14", summary: "search possibly compressed files for a pattern", usage: "zgrep [OPTION]... [-e] PATTERN [FILE]...",
    flags: { "-i": "ignore case (passed to grep)", "-v": "select non-matching lines (passed to grep)", "-c": "count matching lines (passed to grep)",
      "-n": "number lines (passed to grep)", "-l": "list matching files (passed to grep)", "-h": "never print file names",
      "-H": "always print file names", "-e": "use PATTERN as the pattern", "-E": "extended regular expressions (passed to grep)",
      "-F": "fixed strings (passed to grep)", "-w": "match whole words (passed to grep)", "-o": "print only the matches (passed to grep)" },
    versionText: GZ_VERSION("zgrep"),
    description: "zgrep runs grep on the uncompressed contents of each FILE, compressed with gzip or not. Every option goes to grep.",
    seeAlso: ["grep", "zcat"],
    fn(ctx) {
      if (!have("grep")) { ctx.err("zgrep: grep is not available in this sandbox\n"); return 2; }
      const opts = [], files = [];
      let pattern = null, seenE = false, i = 0;
      const a = ctx.args;
      for (; i < a.length; i++) {
        const x = a[i];
        if (x === "--") { i++; break; }
        if (/^-[efABCmd]$/.test(x) || /^--(regexp|file|after-context|before-context|context|max-count)$/.test(x)) {
          opts.push(x, a[++i]);
          if (x === "-e" || x === "--regexp" || x === "-f" || x === "--file") seenE = true;
          continue;
        }
        if (/^-./.test(x)) { opts.push(x); if (/^-[a-zA-Z]*e./.test(x) || /^--(regexp|file)=/.test(x)) seenE = true; continue; }
        if (!seenE && pattern == null) { pattern = x; continue; }
        files.push(x);
      }
      for (; i < a.length; i++) { if (!seenE && pattern == null) pattern = a[i]; else files.push(a[i]); }
      if (pattern == null && !seenE) { ctx.err("Usage: zgrep [OPTION]... [-e] PATTERN [FILE]...\nTry 'zgrep --help' for more information.\n"); return 2; }
      if (!files.length) files.push("-");
      const multi = files.length > 1;
      const noName = opts.some((x) => /^-[a-zA-Z]*h/.test(x) || x === "--no-filename");
      let status = 1;
      for (const f of files) {
        const data = zread(ctx, f);
        if (data == null) { status = 2; continue; }
        const argv = ["grep"].concat(opts);
        if (multi && !noName) argv.push("-H");
        if (pattern != null) argv.push("--", pattern);
        const r = ctx.sh.runArgv(argv, { stdin: textOf(data) });
        const label = f === "-" ? "(standard input)" : f;
        const fix = (s) => s.split("\n").map((l) => (l.startsWith("(standard input)") ? label + l.slice(16) : l)).join("\n");
        if (r.stdout) ctx.out(fix(r.stdout));
        if (r.stderr) ctx.err(r.stderr.replace(/^grep: \(standard input\)/gm, "grep: " + label));
        if (r.status === 0 && status !== 2) status = 0;
        else if (r.status >= 2) status = 2;
      }
      return status;
    },
  });

  /* ---------------------------------------------------------------- */
  /* tar                                                                */
  /* ---------------------------------------------------------------- */
  const BLOCK = 512, RECORD = 10240;
  const TYPE_OF = { file: "0", dir: "5", symlink: "2", chr: "3", blk: "4", fifo: "6" };
  const octal = (n, width) => { const s = Math.max(0, Math.floor(n)).toString(8); return (s.length >= width ? s.slice(-width) : "0".repeat(width - s.length) + s) + "\0"; };
  const field = (s, len) => { s = String(s); if (s.length > len) s = s.slice(0, len); return s + "\0".repeat(len - s.length); };
  function tarHeaderBlock(e) {
    // GNU format header (tar 1.35 default)
    let h = field(e.name, 100) + octal(e.mode & 0o7777, 7) + octal(e.uid, 7) + octal(e.gid, 7) + octal(e.size, 11) +
      octal(e.mtime, 11) + "        " + e.type + field(e.linkname || "", 100) + (e.magic != null ? e.magic : "ustar  \0") +
      field(e.uname || "", 32) + field(e.gname || "", 32);
    if (e.type === "3" || e.type === "4" || e.magic === "ustar\x0000") h += octal(e.devmajor || 0, 7) + octal(e.devminor || 0, 7);
    else h += "\0".repeat(16);
    h += "\0".repeat(BLOCK - h.length);
    let sum = 0;
    for (let i = 0; i < BLOCK; i++) sum += h.charCodeAt(i) & 255;
    const cs = pad(sum.toString(8), 6, "0") + "\0 ";
    return h.slice(0, 148) + cs + h.slice(156);
  }
  const padBlock = (n) => "\0".repeat((BLOCK - (n % BLOCK)) % BLOCK);
  // One member (with GNU long-name records when needed)
  function tarMember(e, data) {
    let s = "";
    const longRec = (type, text) => {
      const t = text + "\0";
      return tarHeaderBlock({ name: "././@LongLink", mode: 0o644, uid: 0, gid: 0, size: t.length, mtime: 0, type, uname: "root", gname: "root" }) + t + padBlock(t.length);
    };
    if (e.linkname && e.linkname.length > 100) s += longRec("K", e.linkname);
    if (e.name.length > 100) s += longRec("L", e.name);
    s += tarHeaderBlock(e);
    if (data) s += data + padBlock(data.length);
    return s;
  }
  const tarEnd = (len) => { let s = "\0".repeat(2 * BLOCK); const total = len + s.length; s += "\0".repeat((RECORD - (total % RECORD)) % RECORD); return s; };
  const parseOct = (s) => {
    s = s.replace(/^[\s\0]+/, "");
    const m = /^[0-7]*/.exec(s)[0];
    return m ? parseInt(m, 8) : 0;
  };
  const cstr = (s) => { const z = s.indexOf("\0"); return z < 0 ? s : s.slice(0, z); };
  class TarFormatError extends Error {}
  // Parse an archive. Returns { members: [{ name, type, mode, uid, gid, uname, gname, size, mtime, linkname, devmajor, devminor,
  //   data, offset, end }], end (offset of the end-of-archive blocks), lone (lone zero block at block N) }
  function tarParse(s) {
    const members = [];
    let pos = 0, longName = null, longLink = null, paxPath = null, paxLink = null;
    let sawHeader = false;
    while (pos + BLOCK <= s.length) {
      const h = s.slice(pos, pos + BLOCK);
      // a zero block ends the archive (GNU tar does not warn about a lone one by default)
      if (/^\0*$/.test(h)) return { members, end: pos };
      let sum = 0;
      for (let i = 0; i < BLOCK; i++) sum += i >= 148 && i < 156 ? 32 : h.charCodeAt(i) & 255;
      const stored = parseOct(h.slice(148, 156));
      if (stored !== sum) {
        if (!sawHeader) throw new TarFormatError("This does not look like a tar archive");
        throw new TarFormatError("Skipping to next header");
      }
      sawHeader = true;
      const type = h[156] === "\0" ? "0" : h[156];
      const size = parseOct(h.slice(124, 136));
      const start = pos;
      const dataStart = pos + BLOCK;
      const data = s.slice(dataStart, dataStart + size);
      pos = dataStart + Math.ceil(size / BLOCK) * BLOCK;
      if (type === "L") { longName = cstr(data); continue; }
      if (type === "K") { longLink = cstr(data); continue; }
      if (type === "x" || type === "g") {
        if (type === "x") for (const rec of data.split("\n")) {
          const m = /^\d+ ([^=]+)=(.*)$/.exec(rec);
          if (m && m[1] === "path") paxPath = m[2];
          if (m && m[1] === "linkpath") paxLink = m[2];
        }
        continue;
      }
      let name = cstr(h.slice(0, 100));
      const magic = h.slice(257, 263);
      if (magic === "ustar\0") { const prefix = cstr(h.slice(345, 500)); if (prefix) name = prefix + "/" + name; }
      if (longName != null) name = longName;
      if (paxPath != null) name = paxPath;
      let linkname = cstr(h.slice(157, 257));
      if (longLink != null) linkname = longLink;
      if (paxLink != null) linkname = paxLink;
      longName = longLink = paxPath = paxLink = null;
      members.push({
        name, type, mode: parseOct(h.slice(100, 108)), uid: parseOct(h.slice(108, 116)), gid: parseOct(h.slice(116, 124)),
        size, mtime: parseOct(h.slice(136, 148)), linkname, uname: cstr(h.slice(265, 297)), gname: cstr(h.slice(297, 329)),
        devmajor: parseOct(h.slice(329, 337)), devminor: parseOct(h.slice(337, 345)),
        data: type === "0" || type === "7" ? data : "", offset: start, end: pos,
      });
      if (pos > s.length) {
        // the archive ends inside this member's data: keep the whole blocks that are there
        const m = members[members.length - 1];
        if (m.data) m.data = m.data.slice(0, Math.floor((s.length - dataStart) / BLOCK) * BLOCK);
        return { members, end: s.length, truncated: true };
      }
    }
    if (!sawHeader) throw new TarFormatError("This does not look like a tar archive");
    return { members, end: Math.min(pos, s.length), noEnd: true };
  }
  G.tarList = (bytes) => tarParse(asBytes(String(bytes))).members.map((m) => ({
    name: m.name, type: ({ 0: "file", 5: "dir", 2: "symlink", 1: "link", 3: "chr", 4: "blk", 6: "fifo" })[m.type] || m.type,
    mode: m.mode, uid: m.uid, gid: m.gid, uname: m.uname, gname: m.gname, size: m.size, mtime: m.mtime * 1000, linkname: m.linkname,
  }));

  const TAR_LONG = {
    catenate: "A", concatenate: "A", create: "c", diff: "d", compare: "d", delete: "delete", append: "r", list: "t",
    update: "u", extract: "x", get: "x", file: "f:", directory: "C:", gzip: "z", gunzip: "z", ungzip: "z", bzip2: "j",
    xz: "J", lzma: "lzma", compress: "Z", uncompress: "Z", zstd: "zstd", "auto-compress": "a", verbose: "v",
    "keep-old-files": "k", "skip-old-files": "skip-old-files", overwrite: "overwrite", "to-stdout": "O",
    "preserve-permissions": "p", "same-permissions": "p", touch: "m", exclude: "exclude:", "exclude-from": "X:",
    "files-from": "T:", wildcards: "wildcards", "no-wildcards": "no-wildcards", "strip-components": "strip-components:",
    sort: "sort:", dereference: "h", "absolute-names": "P", "no-recursion": "no-recursion", recursion: "recursion",
    "numeric-owner": "numeric-owner", "full-time": "full-time", totals: "totals", "remove-files": "remove-files",
    "one-file-system": "one-file-system", "no-same-owner": "no-same-owner", "same-owner": "same-owner",
    "no-same-permissions": "no-same-permissions", "blocking-factor": "b:", "record-size": "record-size:",
    verify: "W", interactive: "w", confirmation: "w", "show-transformed-names": "show-transformed-names",
    help: "help", usage: "usage", version: "version", "exclude-vcs": "exclude-vcs", "check-links": "l",
  };
  const TAR_SHORT_ARG = "fCTXb";
  const TAR_SHORT = "AcdtruxfzjJZavkmOpChPTXWwbl";
  const TAR_FLAGS = {
    "-c": "create a new archive", "--create": "create a new archive",
    "-x": "extract files from an archive", "--extract": "extract files from an archive", "--get": "extract files from an archive",
    "-t": "list the contents of an archive", "--list": "list the contents of an archive",
    "-r": "append files to the end of an archive", "--append": "append files to the end of an archive",
    "-u": "only append files newer than copy in archive", "--update": "only append files newer than copy in archive",
    "--delete": "delete from the archive (not on mag tapes!)",
    "-A": "append tar files to an archive", "--catenate": "append tar files to an archive", "--concatenate": "append tar files to an archive",
    "-d": "find differences between archive and file system", "--diff": "find differences between archive and file system", "--compare": "find differences between archive and file system",
    "-f": "use archive file or device ARCHIVE (- means standard input/output)", "--file": "use archive file or device ARCHIVE (- means standard input/output)",
    "-C": "change to directory DIR", "--directory": "change to directory DIR",
    "-v": "verbosely list files processed (twice: long listing)", "--verbose": "verbosely list files processed (twice: long listing)",
    "-z": "filter the archive through gzip", "--gzip": "filter the archive through gzip", "--gunzip": "filter the archive through gzip",
    "-j": "filter the archive through bzip2 (not in this sandbox)", "--bzip2": "filter the archive through bzip2 (not in this sandbox)",
    "-J": "filter the archive through xz (not in this sandbox)", "--xz": "filter the archive through xz (not in this sandbox)",
    "-a": "use archive suffix to determine the compression program", "--auto-compress": "use archive suffix to determine the compression program",
    "-k": "don't replace existing files when extracting", "--keep-old-files": "don't replace existing files when extracting",
    "--skip-old-files": "don't replace existing files when extracting, silently skip over them",
    "--overwrite": "overwrite existing files when extracting",
    "-O": "extract files to standard output", "--to-stdout": "extract files to standard output",
    "-p": "extract information about file permissions", "--preserve-permissions": "extract information about file permissions",
    "--no-same-permissions": "apply the user's umask when extracting permissions from the archive (default for ordinary users)",
    "-m": "don't extract file modified time", "--touch": "don't extract file modified time",
    "--exclude": "exclude files, given as a PATTERN", "-X": "exclude patterns listed in FILE", "--exclude-from": "exclude patterns listed in FILE",
    "--exclude-vcs": "exclude version control system directories",
    "-T": "get names to extract or create from FILE", "--files-from": "get names to extract or create from FILE",
    "--wildcards": "use wildcards", "--no-wildcards": "verbatim string matching",
    "--strip-components": "strip NUMBER leading components from file names on extraction",
    "--sort": "directory sorting order: none (default), name or inode",
    "-h": "follow symlinks; archive and dump the files they point to", "--dereference": "follow symlinks; archive and dump the files they point to",
    "-P": "don't strip leading '/'s from file names", "--absolute-names": "don't strip leading '/'s from file names",
    "--no-recursion": "avoid descending automatically in directories", "--recursion": "recurse into directories (default)",
    "--numeric-owner": "always use numbers for user/group names", "--full-time": "print file time to its full resolution",
    "--totals": "print total bytes after processing the archive", "--remove-files": "remove files after adding them to the archive",
    "--one-file-system": "stay in local file system when creating archive",
    "--no-same-owner": "extract files as yourself (default for ordinary users)", "--same-owner": "try extracting files with the same ownership as exists in the archive (default for superuser)",
    "-b": "BLOCKS x 512 bytes per record", "--blocking-factor": "BLOCKS x 512 bytes per record",
    "-W": "attempt to verify the archive after writing it", "--verify": "attempt to verify the archive after writing it",
    "-w": "ask for confirmation for every action", "--interactive": "ask for confirmation for every action",
    "--usage": "give a short usage message",
  };
  const TAR_VERSION = vt("tar", "tar", "1.35", "Written by John Gilmore and Jay Fenlason.", { year: "2023" });

  function tarMain(ctx) {
    const fs = ctx.fs;
    const P = "tar";
    let args = ctx.args.slice();
    // old-style first argument: "cvf archive.tar files..."
    if (args.length && args[0] && args[0][0] !== "-") {
      const letters = args[0];
      const rest = args.slice(1);
      const out = [];
      let k = 0;
      for (const c of letters) {
        out.push("-" + c);
        if (TAR_SHORT_ARG.indexOf(c) >= 0 && k < rest.length) out.push(rest[k++]);
      }
      args = out.concat(rest.slice(k));
    }
    const o = { ops: [], verbose: 0, files: [], exclude: [], C: null, strip: 0, sort: "none", wildcards: null, compress: null, recursion: true };
    const usageErr = (msg, st) => { ctx.err(P + ": " + msg + "\nTry 'tar --help' or 'tar --usage' for more information.\n"); return st || 2; };
    let curC = null;
    const setOpt = (key, val) => {
      switch (key) {
        case "A": case "c": case "d": case "t": case "r": case "u": case "x": case "delete": o.ops.push(key); break;
        case "f": o.file = val; break;
        case "C": curC = curC != null && val[0] !== "/" ? joinPath(curC, val) : val; o.C = curC; break;
        case "z": case "j": case "J": case "Z": case "lzma": case "zstd": o.compress = key; o.compressSet = (o.compressSet || 0) + (o.compress === key ? 0 : 1); o.comps = (o.comps || new Set()).add(key); break;
        case "a": o.auto = true; break;
        case "v": o.verbose++; break;
        case "k": o.keep = true; break;
        case "skip-old-files": o.skipOld = true; break;
        case "overwrite": o.keep = false; break;
        case "O": o.toStdout = true; break;
        case "p": o.preserve = true; break;
        case "no-same-permissions": o.preserve = false; break;
        case "m": o.touch = true; break;
        case "exclude": o.exclude.push(val); break;
        case "X": {
          try { for (const l of fs.read(val).split("\n")) if (l) o.exclude.push(l); } catch (e) { if (!(e instanceof FsError)) throw e; o.fatal = val + ": Cannot open: " + e.message; }
          break;
        }
        case "exclude-vcs": o.exclude.push(".git", ".svn", ".hg", "CVS", ".bzr"); break;
        case "T": {
          try {
            const text = val === "-" ? ctx.stdin : fs.read(val);
            for (const l of text.split("\n")) if (l) o.files.push({ name: l, C: curC });
          } catch (e) { if (!(e instanceof FsError)) throw e; o.fatal = val + ": Cannot open: " + e.message; }
          break;
        }
        case "wildcards": o.wildcards = true; break;
        case "no-wildcards": o.wildcards = false; break;
        case "strip-components": o.strip = parseInt(val, 10) || 0; break;
        case "sort": o.sort = val; break;
        case "h": o.deref = true; break;
        case "P": o.absolute = true; break;
        case "no-recursion": o.recursion = false; break;
        case "recursion": o.recursion = true; break;
        case "numeric-owner": o.numeric = true; break;
        case "full-time": o.fullTime = true; break;
        case "totals": o.totals = true; break;
        case "remove-files": o.removeFiles = true; break;
        case "help": o.help = true; break;
        case "usage": o.usage = true; break;
        case "version": o.version = true; break;
        default: break;
      }
    };
    for (let i = 0; i < args.length; i++) {
      const a = args[i];
      if (a === "--") { for (i++; i < args.length; i++) o.files.push({ name: args[i], C: curC }); break; }
      if (a.startsWith("--")) {
        const eq = a.indexOf("=");
        const nm = eq >= 0 ? a.slice(2, eq) : a.slice(2);
        let hit = TAR_LONG[nm] != null ? nm : null;
        if (!hit) {
          const c = Object.keys(TAR_LONG).filter((k) => k.startsWith(nm));
          const vals = new Set(c.map((k) => TAR_LONG[k]));
          if (c.length === 1 || (c.length > 1 && vals.size === 1)) hit = c[0];
          else if (c.length > 1) return usageErr("option '" + a.split("=")[0] + "' is ambiguous; possibilities:" + c.map((x) => " '--" + x + "'").join(""), 64);
          else return usageErr("unrecognized option '" + a + "'", 64);
        }
        const spec = TAR_LONG[hit];
        const key = spec.replace(/:$/, "");
        if (/:$/.test(spec)) {
          let v;
          if (eq >= 0) v = a.slice(eq + 1);
          else if (i + 1 < args.length) v = args[++i];
          else return usageErr("option '--" + hit + "' requires an argument", 64);
          setOpt(key, v);
        } else {
          if (eq >= 0) return usageErr("option '--" + hit + "' doesn't allow an argument", 64);
          setOpt(key);
        }
        continue;
      }
      if (a.length > 1 && a[0] === "-") {
        for (let j = 1; j < a.length; j++) {
          const c = a[j];
          if (TAR_SHORT.indexOf(c) < 0) return usageErr("invalid option -- '" + c + "'", 64);
          if (TAR_SHORT_ARG.indexOf(c) >= 0) {
            let v = a.slice(j + 1);
            if (!v) { if (i + 1 < args.length) v = args[++i]; else return usageErr("option requires an argument -- '" + c + "'", 64); }
            setOpt(c, v);
            break;
          }
          setOpt(c);
        }
        continue;
      }
      o.files.push({ name: a, C: curC });
    }
    if (o.help) { ctx.out(G.helpText("tar", ctx.def)); return 0; }
    if (o.version) { ctx.out(TAR_VERSION); return 0; }
    if (o.usage) { ctx.out("Usage: tar [-AcdrtuxGnSkUWOmpsMBiajJzZhPlRvwo?] [-C DIR] [-f ARCHIVE] [-T FILE] [-X FILE] [FILE]...\n"); return 0; }
    const opset = new Set(o.ops);
    if (opset.size > 1) return usageErr("You may not specify more than one '-Acdtrux', '--delete' or  '--test-label' option");
    if (!opset.size) return usageErr("You must specify one of the '-Acdtrux', '--delete' or '--test-label' options");
    if (o.comps && o.comps.size > 1) return usageErr("Conflicting compression options");
    const op = o.ops[0];
    let errors = 0;
    const fatal = (msg) => { ctx.err(P + ": " + msg + "\n" + P + ": Error is not recoverable: exiting now\n"); return 2; };
    const error = (msg) => { ctx.err(P + ": " + msg + "\n"); errors++; };
    const finish = (st) => {
      if (errors) { ctx.err(P + ": Exiting with failure status due to previous errors\n"); return 2; }
      return st || 0;
    };
    if (o.fatal) return fatal(o.fatal);
    const archive = o.file != null ? o.file : (ctx.env.TAPE || "-");
    if (!o.compress && o.auto && archive !== "-") {
      if (/\.(tgz|taz|tar\.gz|gz)$/i.test(archive)) o.compress = "z";
      else if (/\.(tbz2?|tar\.bz2|bz2)$/i.test(archive)) o.compress = "j";
      else if (/\.(txz|tar\.xz|xz)$/i.test(archive)) o.compress = "J";
    }
    if (o.compress && o.compress !== "z") {
      const prog = { j: "bzip2", J: "xz", Z: "compress", lzma: "lzma", zstd: "zstd" }[o.compress];
      ctx.err(P + " (child): " + prog + ": Cannot exec: No such file or directory\n" + P + " (child): Error is not recoverable: exiting now\n");
      ctx.err("(In this sandbox only gzip compression is available: use -z.)\n");
      return 2;
    }
    const verboseOut = (s) => { if (archive === "-" && (op === "c" || op === "r" || op === "u")) ctx.err(s); else ctx.out(s); };
    const removedPrefixes = new Set();
    // GNU tar's safer_name_suffix(): drop leading slashes and everything up to the last ".." component
    const removeSlash = (name) => {
      if (o.absolute) return name;
      let cut = 0;
      while (name[cut] === "/") cut++;
      for (let i = cut; i < name.length;) {
        let j = name.indexOf("/", i);
        if (j < 0) j = name.length;
        if (name.slice(i, j) === "..") { cut = j; while (name[cut] === "/") cut++; }
        i = j + 1;
      }
      if (cut === 0) return name;
      const prefix = name.slice(0, cut);
      if (!removedPrefixes.has(prefix)) { ctx.err(P + ": Removing leading `" + prefix + "' from member names\n"); removedPrefixes.add(prefix); }
      name = name.slice(cut);
      if (name === "") name = "./";
      return name;
    };
    const excluded = (name) => {
      if (!o.exclude.length) return false;
      const n = name.replace(/\/$/, "");
      const parts = [n];
      for (let i = 0; i < n.length; i++) if (n[i] === "/") parts.push(n.slice(i + 1));
      return o.exclude.some((pat) => {
        const re = new RegExp("^" + G.globSource(pat).replace(/\[\^\/\]\*/g, ".*") + "(/.*)?$");
        return parts.some((p) => re.test(p));
      });
    };
    const userName = (uid) => fs.userName(uid);
    const groupName = (gid) => fs.groupName(gid);
    const listLine = (m, name) => {
      const typeChar = { 0: "-", 7: "-", 1: "h", 5: "d", 2: "l", 3: "c", 4: "b", 6: "p" }[m.type] || "?";
      const modeStr = typeChar + G.modeString({ type: "file", mode: m.mode }).slice(1);
      const user = m.uname && !o.numeric ? m.uname : String(m.uid);
      const group = m.gname && !o.numeric ? m.gname : String(m.gid);
      const size = m.type === "3" || m.type === "4" ? m.devmajor + "," + m.devminor : String(m.size);
      const t = ymdhms(m.mtime * 1000);
      let ts = t.Y + "-" + p2(t.m) + "-" + p2(t.d) + " " + p2(t.H) + ":" + p2(t.M);
      if (o.fullTime) ts += ":" + p2(t.S);
      const padn = user.length + 1 + group.length + 1 + size.length;
      if (padn > tarMain.ugswidth) tarMain.ugswidth = padn;
      let s = modeStr + " " + user + "/" + group + " " + pad(size, tarMain.ugswidth - padn + size.length) + " " + ts + " " + name;
      if (m.type === "2") s += " -> " + m.linkname;
      else if (m.type === "1") s += " link to " + m.linkname;
      return s + "\n";
    };
    tarMain.ugswidth = 19;

    // read the archive (for t, x, r, u, d, delete)
    const readArchive = (forUpdate) => {
      let raw;
      if (archive === "-") {
        if (ctx.stdinTTY) return { fatal: fatal("Refusing to read archive contents from terminal (missing -f option?)") };
        raw = bytesOf(ctx.stdin);
      } else {
        try {
          const n = fs.stat(archive);
          if (n.type === "dir") return { fatal: fatal(archive + ": Cannot read: Is a directory") };
          raw = readBytes(fs, archive);
        } catch (e) {
          if (!(e instanceof FsError)) throw e;
          if (forUpdate && e.code === "ENOENT") return { raw: "", members: [], end: 0, created: true };
          return { fatal: fatal(archive + ": Cannot open: " + e.message) };
        }
      }
      let data = raw;
      if (o.compress === "z" || (!o.compress && isGzip(raw))) {
        if (forUpdate) return { fatal: usageErr("Cannot update compressed archives") };
        if (!o.compress && archive === "-") return { fatal: fatal("Archive is compressed. Use -z option") };
        try { data = gzipDecode(raw).data; } catch (e) {
          if (!(e instanceof GzError)) throw e;
          ctx.err("\ngzip: stdin: " + e.message + "\n");
          return { fatal: fatal("Child returned status 1") };
        }
      }
      if (data.length === 0) {
        if (forUpdate) return { raw: "", members: [], end: 0 };
        error("This does not look like a tar archive");
        return { members: [], end: 0, bad: true };
      }
      try {
        const p = tarParse(data);
        return { raw: data, members: p.members, end: p.end, truncated: p.truncated };
      } catch (e) {
        if (!(e instanceof TarFormatError)) throw e;
        if (/does not look/.test(e.message)) {
          error("This does not look like a tar archive");
          if (data.length >= BLOCK) error("Skipping to next header");
          return { members: [], end: 0, bad: true };
        }
        error(e.message);
        return { members: [], end: 0, bad: true };
      }
    };
    // member selection for t/x
    const wild = o.wildcards !== false;   // Fedora's tar matches member names as wildcards by default
    const selectors = o.files.map((f) => ({ name: f.name.replace(/\/+$/, ""), used: false, re: wild && G.hasGlobMagic(f.name) ? new RegExp("^" + G.globSource(f.name.replace(/\/+$/, "")).replace(/\[\^\/\]\*/g, ".*") + "(/.*)?$") : null }));
    const selected = (name) => {
      if (!selectors.length) return true;
      const n = name.replace(/\/+$/, "");
      let hit = false;
      // like GNU tar, a member is credited to the first name that matches it
      for (const s of selectors) {
        if (s.re ? s.re.test(n) : n === s.name || n.startsWith(s.name + "/") || s.name === "") { s.used = true; hit = true; break; }
      }
      return hit;
    };
    const reportUnused = () => { for (const s of selectors) if (!s.used) error(s.name + ": Not found in archive"); };

    if (op === "t" || op === "x" || op === "d") {
      const A = readArchive(false);
      if (A.fatal != null) return A.fatal;
      const base = o.C;
      let baseChecked = !(op === "x" && base != null && !o.toStdout);
      const dirTimes = [];
      for (const m of A.members) {
        let name = m.name;
        if (op !== "t" && !o.absolute) name = removeSlash(name);
        if (!selected(m.name) && !selected(name)) continue;
        if (excluded(name)) continue;
        if (op === "t") {
          if (o.verbose > 1 || (o.verbose && op === "t")) ctx.out(o.verbose ? listLine(m, m.name) : m.name + "\n");
          else ctx.out(m.name + "\n");
          continue;
        }
        // strip components
        let target = name;
        if (o.strip) {
          const parts = target.split("/").filter((x, i, arr) => x !== "" || i === arr.length - 1);
          if (parts.length <= o.strip || (parts.length === o.strip + 1 && parts[o.strip] === "")) continue;
          target = parts.slice(o.strip).join("/");
        }
        if (o.verbose > 1) ctx.out(listLine(m, m.name));
        else if (o.verbose && !o.toStdout) ctx.out(m.name + "\n");
        else if (o.verbose && o.toStdout) ctx.err(m.name + "\n");
        if (op === "d") {
          const p = base != null ? joinPath(base, target) : target;
          const n = tryStat(fs, p, false);
          if (!n) { ctx.out(target.replace(/\/$/, "") + ": Warning: Cannot stat: No such file or directory\n"); errors++; continue; }
          if (m.type === "0" || m.type === "7") {
            const cur = bytesOf(n.data || "");
            if (Math.floor(n.mtime / 1000) !== m.mtime) { ctx.out(target + ": Mod time differs\n"); tarMain.diffs = true; }
            if (cur.length !== m.size) { ctx.out(target + ": Size differs\n"); tarMain.diffs = true; }
            else if (cur !== m.data) { ctx.out(target + ": Contents differ\n"); tarMain.diffs = true; }
            if ((n.mode & 0o7777) !== (m.mode & 0o7777)) { ctx.out(target + ": Mode differs\n"); tarMain.diffs = true; }
          }
          continue;
        }
        if (o.toStdout) { if (m.type === "0" || m.type === "7") ctx.out(textOf(m.data)); continue; }
        if (!baseChecked) {
          baseChecked = true;
          const n = tryStat(fs, base);
          if (!n) return fatal(base + ": Cannot open: No such file or directory");
          if (n.type !== "dir") return fatal(base + ": Cannot open: Not a directory");
        }
        const p = base != null ? joinPath(base, target) : target;
        const mode = o.preserve || fs.user.uid === 0 ? m.mode & 0o7777 : m.mode & 0o7777 & ~fs.umask;
        const ensureParent = (path) => {
          const d = dirName(path);
          if (d === "." || d === "/" || tryStat(fs, d)) return;
          fs.mkdir(d, { parents: true });
        };
        try {
          ensureParent(p.replace(/\/+$/, ""));
          if (m.type === "5") {
            const n = tryStat(fs, p);
            if (!n) fs.mkdir(p.replace(/\/+$/, ""), { mode: mode | 0o700 });
            else if (n.type !== "dir") { fs.unlink(p.replace(/\/+$/, "")); fs.mkdir(p.replace(/\/+$/, ""), { mode: mode | 0o700 }); }
            dirTimes.push([p.replace(/\/+$/, ""), mode, m.mtime]);
            continue;
          }
          const ex = tryStat(fs, p, false);
          if (ex) {
            if (o.skipOld) { if (o.verbose) ctx.err(P + ": " + target + ": skipping existing file\n"); continue; }
            if (o.keep) { error(target + ": Cannot open: File exists"); continue; }
            if (ex.type === "dir") {
              if (m.type === "0" || m.type === "7") { try { fs.rmdir(p); } catch (e) { error(target + ": Cannot open: Is a directory"); continue; } }
              else continue;
            } else fs.unlink(p);
          }
          if (m.type === "2") { fs.symlink(m.linkname, p); try { fs.utimes(p, null, m.mtime * 1000, true); } catch (e) { /* ignore */ } continue; }
          if (m.type === "1") {
            const t = base != null ? joinPath(base, removeSlash(m.linkname)) : removeSlash(m.linkname);
            try { fs.link(t, p); } catch (e) { if (!(e instanceof FsError)) throw e; error(target + ": Cannot hard link to " + G.quote(m.linkname) + ": " + e.message); }
            continue;
          }
          if (m.type === "3" || m.type === "4" || m.type === "6") {
            try { fs.mknod(p, m.type === "3" ? "chr" : m.type === "4" ? "blk" : "fifo", mode, (m.devmajor << 8) | m.devminor); } catch (e) {
              if (!(e instanceof FsError)) throw e; error(target + ": Cannot mknod: " + e.message);
            }
            continue;
          }
          const n = writeFileBytes(fs, p, m.data, 0o600);
          n.mode = mode;
          if (!o.touch) { n.mtime = m.mtime * 1000; n.atime = fs.now(); }
          if (fs.user.uid === 0 && !o.noSameOwner) { n.uid = m.uid; n.gid = m.gid; }
        } catch (e) {
          if (!(e instanceof FsError)) throw e;
          error(target + ": Cannot open: " + e.message);
        }
      }
      for (const [d, mode, mt] of dirTimes.reverse()) {
        try { fs.chmod(d, mode); if (!o.touch) fs.utimes(d, null, mt * 1000); } catch (e) { /* not ours */ }
      }
      if (A.truncated) {
        if (op === "x") ctx.err(P + ": Unexpected EOF in archive\n");
        return fatal("Unexpected EOF in archive");
      }
      reportUnused();
      if (op === "d" && tarMain.diffs) { tarMain.diffs = false; return errors ? finish(1) : 1; }
      return finish(0);
    }

    // ---- create / append / update
    const collect = (out, existing) => {
      const sortNames = (names) => names; // VFS readdir is already sorted by name
      const add = (path, name, isTop) => {
        if (excluded(name)) return;
        let node;
        try { node = o.deref ? fs.stat(path) : fs.lstat(path); } catch (e) {
          if (!(e instanceof FsError)) throw e;
          error(name.replace(/\/$/, "") + ": Cannot stat: " + e.message);
          return;
        }
        if (archiveNode && node === archiveNode) { ctx.err(P + ": " + name + ": archive cannot contain itself; not dumped\n"); return; }
        const e = { name, mode: node.mode, uid: node.uid, gid: node.gid, size: 0, mtime: Math.floor(node.mtime / 1000),
          type: TYPE_OF[node.type] || "0", uname: userName(node.uid), gname: groupName(node.gid), linkname: "" };
        if (/^\d+$/.test(e.uname)) e.uname = "";
        if (/^\d+$/.test(e.gname)) e.gname = "";
        let data = "";
        if (node.type === "dir") {
          if (!/\/$/.test(e.name)) e.name += "/";
        } else if (node.type === "symlink") e.linkname = node.target;
        else if (node.type === "chr" || node.type === "blk") { e.devmajor = (node.rdev >> 8) & 0xfff; e.devminor = node.rdev & 0xff; }
        else if (node.type === "file") {
          if (!fs._can(node, "r")) { error(name + ": Cannot open: Permission denied"); return; }
          data = bytesOf(node.data || "");
          e.size = data.length;
          if (node.nlink > 1) {
            const seenAs = hardlinks.get(node);
            if (seenAs) { e.type = "1"; e.linkname = seenAs; e.size = 0; data = ""; } else hardlinks.set(node, name);
          }
        }
        if (existing && node.type !== "dir") {
          const prev = existing.get(name);
          if (prev != null && prev >= e.mtime) return;
        }
        if (existing && node.type === "dir") {
          const prev = existing.get(name);
          if (prev == null || prev < e.mtime) out.push({ e, data, path });
        } else out.push({ e, data, path });
        if (node.type === "dir" && o.recursion) {
          let names;
          try { names = fs.readdir(path); } catch (er) {
            if (!(er instanceof FsError)) throw er;
            error(name.replace(/\/$/, "") + ": Cannot open: " + er.message);
            return;
          }
          for (const c of sortNames(names)) add(joinPath(path, c), joinPath(e.name, c), false);
        }
      };
      for (const f of o.files) {
        let path = f.C != null ? joinPath(f.C, f.name) : f.name;
        if (f.C != null) {
          const cn = tryStat(fs, f.C);
          if (!cn) { fatalMsg = f.C + ": Cannot open: No such file or directory"; return; }
        }
        add(path, removeSlash(f.name), true);
      }
    };
    let fatalMsg = null;
    const hardlinks = new Map();
    let archiveNode = archive !== "-" ? tryStat(fs, archive) : null;
    if (op === "c") {
      if (!o.files.length) return usageErr("Cowardly refusing to create an empty archive");
      if (archive === "-" && ctx.tty) return fatal("Refusing to write archive contents to terminal (missing -f option?)");
      if (archive !== "-") {
        // tar truncates/creates the archive before reading the files
        try {
          if (archiveNode && archiveNode.type === "dir") return fatal(archive + ": Cannot open: Is a directory");
          archiveNode = fs.write(archive, "");
        } catch (e) { if (!(e instanceof FsError)) throw e; return fatal(archive + ": Cannot open: " + e.message); }
      }
      const items = [];
      collect(items, null);
      if (fatalMsg) return fatal(fatalMsg);
      let body = "";
      for (const it of items) {
        if (o.verbose > 1) verboseOut(listLine(Object.assign({}, it.e, { mtime: it.e.mtime }), it.e.name));
        else if (o.verbose) verboseOut(it.e.name + "\n");
        body += tarMember(it.e, it.data);
      }
      body += tarEnd(body.length);
      const outBytes = o.compress === "z" ? gzipEncode(body, { name: null, mtime: 0, level: 6 }).data : body;
      if (archive === "-") ctx.out(outBytes);
      else fs.write(archive, outBytes);
      if (o.removeFiles) for (const it of items.slice().reverse()) {
        try { if (it.e.type === "5") fs.rmdir(it.path.replace(/\/+$/, "")); else fs.unlink(it.path); } catch (e) { /* keep */ }
      }
      if (o.totals) ctx.err("Total bytes written: " + body.length + " (" + humanBytes(body.length) + ", ? MiB/s)\n");
      return finish(0);
    }
    if (op === "r" || op === "u" || op === "A" || op === "delete") {
      if (archive === "-" && op !== "delete") return usageErr("Options '-Aru' are incompatible with '-f -'");
      if (o.compress === "z") return usageErr("Cannot update compressed archives");
      const A = readArchive(true);
      if (A.fatal != null) return A.fatal;
      if (A.bad) return finish(2);
      let head = (A.raw || "").slice(0, A.end || 0);
      if (op === "delete") {
        let body = "";
        for (const m of A.members) {
          if (selected(m.name)) { if (o.verbose) verboseOut(m.name + "\n"); continue; }
          body += A.raw.slice(m.offset, m.end);
        }
        // keep GNU long-name records attached to kept members (they precede offset)
        body += tarEnd(body.length);
        reportUnused();
        if (archive === "-") ctx.out(body); else fs.write(archive, body);
        return finish(0);
      }
      if (op === "A") {
        for (const f of o.files) {
          let raw;
          try { raw = readBytes(fs, f.name); } catch (e) { if (!(e instanceof FsError)) throw e; error(f.name + ": Cannot open: " + e.message); continue; }
          try { const p = tarParse(raw); head += raw.slice(0, p.end); } catch (e) { if (!(e instanceof TarFormatError)) throw e; error("This does not look like a tar archive"); }
        }
        fs.write(archive, head + tarEnd(head.length));
        return finish(0);
      }
      const existing = op === "u" ? new Map(A.members.map((m) => [m.name, m.mtime])) : null;
      const items = [];
      archiveNode = tryStat(fs, archive);
      collect(items, existing);
      if (fatalMsg) return fatal(fatalMsg);
      for (const it of items) {
        if (o.verbose > 1) verboseOut(listLine(it.e, it.e.name));
        else if (o.verbose) verboseOut(it.e.name + "\n");
        head += tarMember(it.e, it.data);
      }
      head += tarEnd(head.length);
      fs.write(archive, head);
      return finish(0);
    }
    return finish(0);
  }
  function humanBytes(n) {
    const u = ["B", "KiB", "MiB", "GiB"];
    let i = 0, v = n;
    while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
    return i === 0 ? n + " B" : v.toFixed(1) + " " + u[i];
  }
  G.register("tar", {
    pkg: "tar", version: "1.35", summary: "an archiving utility", usage: "tar [OPTION...] [FILE]...", flags: TAR_FLAGS, ownHelp: true,
    versionText: TAR_VERSION,
    description: ["GNU tar saves many files together into a single archive file and can restore individual files from it. " +
      "The archives it writes here are real GNU-format tar files: 512-byte headers with checksums, file data padded to 512 " +
      "bytes, and two zero blocks at the end, padded to 10240-byte records.",
    "Exactly one of -c (create), -x (extract), -t (list), -r (append), -u (update), -A or --delete chooses the operation. " +
      "-f names the archive (- means standard input or output) and -z filters it through gzip."],
    examples: [["tar -cvf data.tar data", "pack the data folder into data.tar"], ["tar -tvf data.tar", "list what is inside, with details"],
      ["tar -czf src.tar.gz src", "a gzip-compressed archive"], ["tar -xzf src.tar.gz -C /tmp", "unpack into /tmp"]],
    seeAlso: ["gzip", "cpio"],
    fn: tarMain,
  });

  /* ---------------------------------------------------------------- */
  /* cpio (newc, odc and bin formats)                                   */
  /* ---------------------------------------------------------------- */
  const S_IF = { file: 0o100000, dir: 0o040000, symlink: 0o120000, chr: 0o020000, blk: 0o060000, fifo: 0o010000 };
  const typeOfMode = (m) => {
    switch (m & 0o170000) {
      case 0o040000: return "dir"; case 0o120000: return "symlink"; case 0o020000: return "chr";
      case 0o060000: return "blk"; case 0o010000: return "fifo"; default: return "file";
    }
  };
  const hex8 = (n) => pad((n >>> 0).toString(16).toUpperCase(), 8, "0");
  const oct = (n, w) => { const s = Math.max(0, Math.floor(n)).toString(8); return s.length > w ? s.slice(-w) : pad(s, w, "0"); };
  const sh16 = (n) => String.fromCharCode(n & 255, (n >>> 8) & 255);
  function cpioEntry(fmt, h, data) {
    const name = h.name + "\0";
    if (fmt === "newc" || fmt === "crc") {
      let s = (fmt === "crc" ? "070702" : "070701") + hex8(h.ino) + hex8(h.mode) + hex8(h.uid) + hex8(h.gid) + hex8(h.nlink) + hex8(h.mtime) +
        hex8(data.length) + hex8(h.devmajor) + hex8(h.devminor) + hex8(h.rdevmajor) + hex8(h.rdevminor) + hex8(name.length) + hex8(0);
      s += name;
      s += "\0".repeat((4 - (s.length % 4)) % 4);
      s += data + "\0".repeat((4 - (data.length % 4)) % 4);
      return s;
    }
    if (fmt === "odc") {
      return "070707" + oct((h.devmajor << 8) | h.devminor, 6) + oct(h.ino, 6) + oct(h.mode, 6) + oct(h.uid, 6) + oct(h.gid, 6) +
        oct(h.nlink, 6) + oct((h.rdevmajor << 8) | h.rdevminor, 6) + oct(h.mtime, 11) + oct(name.length, 6) + oct(data.length, 11) + name + data;
    }
    // bin (little-endian old binary)
    let s = sh16(0o70707) + sh16((h.devmajor << 8) | h.devminor) + sh16(h.ino) + sh16(h.mode) + sh16(h.uid) + sh16(h.gid) + sh16(h.nlink) +
      sh16((h.rdevmajor << 8) | h.rdevminor) + sh16(h.mtime >>> 16) + sh16(h.mtime) + sh16(name.length) + sh16(data.length >>> 16) + sh16(data.length);
    s += name + (name.length % 2 ? "\0" : "");
    s += data + (data.length % 2 ? "\0" : "");
    return s;
  }
  function cpioParse(s) {
    const out = [];
    let pos = 0;
    for (;;) {
      if (pos >= s.length) return { entries: out, error: out.length ? "premature end of file" : "premature end of archive" };
      let h;
      const magic = s.slice(pos, pos + 6);
      if (magic === "070701" || magic === "070702") {
        const f = (i) => parseInt(s.slice(pos + 6 + i * 8, pos + 14 + i * 8), 16);
        h = { ino: f(0), mode: f(1), uid: f(2), gid: f(3), nlink: f(4), mtime: f(5), size: f(6), devmajor: f(7), devminor: f(8), rdevmajor: f(9), rdevminor: f(10) };
        const nsize = f(11);
        let p = pos + 110;
        h.name = s.slice(p, p + nsize - 1);
        p += nsize; p += (4 - (p % 4)) % 4;
        h.data = s.slice(p, p + h.size);
        p += h.size; p += (4 - (p % 4)) % 4;
        pos = p;
        h.format = "newc";
      } else if (magic === "070707") {
        const o = (a, b) => parseInt(s.slice(pos + a, pos + b), 8);
        const dev = o(6, 12), rdev = o(42, 48);
        h = { devmajor: dev >> 8, devminor: dev & 255, ino: o(12, 18), mode: o(18, 24), uid: o(24, 30), gid: o(30, 36), nlink: o(36, 42),
          rdevmajor: rdev >> 8, rdevminor: rdev & 255, mtime: o(48, 59), size: o(65, 76) };
        const nsize = o(59, 65);
        let p = pos + 76;
        h.name = s.slice(p, p + nsize - 1);
        p += nsize;
        h.data = s.slice(p, p + h.size);
        pos = p + h.size;
        h.format = "odc";
      } else if (rd16(s, pos) === 0o70707) {
        const w = (i) => rd16(s, pos + 2 * i);
        h = { devmajor: w(1) >> 8, devminor: w(1) & 255, ino: w(2), mode: w(3), uid: w(4), gid: w(5), nlink: w(6), rdevmajor: w(7) >> 8,
          rdevminor: w(7) & 255, mtime: w(8) * 65536 + w(9), size: w(11) * 65536 + w(12) };
        const nsize = w(10);
        let p = pos + 26;
        h.name = s.slice(p, p + nsize - 1);
        p += nsize + (nsize % 2);
        h.data = s.slice(p, p + h.size);
        pos = p + h.size + (h.size % 2);
        h.format = "bin";
      } else {
        if (!out.length) return { entries: out, error: "unrecognized" };
        return { entries: out, error: "premature end of archive" };
      }
      if (pos > s.length || h.data.length < h.size) { if (h.name !== "TRAILER!!!" && h.name) out.push(h); return { entries: out, error: "premature end of file" }; }
      if (h.name === "TRAILER!!!") return { entries: out, end: pos };
      out.push(h);
    }
  }
  const CPIO_FLAGS = {
    "-o": "create the archive (run in copy-out mode)", "--create": "create the archive (run in copy-out mode)",
    "-i": "extract files from an archive (run in copy-in mode)", "--extract": "extract files from an archive (run in copy-in mode)",
    "-t": "print a table of contents of the input", "--list": "print a table of contents of the input",
    "-p": "run in copy-pass mode", "--pass-through": "run in copy-pass mode",
    "-v": "verbosely list the files processed", "--verbose": "verbosely list the files processed",
    "-d": "create leading directories where needed", "--make-directories": "create leading directories where needed",
    "-u": "replace all files unconditionally", "--unconditional": "replace all files unconditionally",
    "-m": "retain previous file modification times when creating files", "--preserve-modification-time": "retain previous file modification times when creating files",
    "-H": "use given archive FORMAT (bin, odc, newc, crc)", "--format": "use given archive FORMAT (bin, odc, newc, crc)",
    "-c": "use the old portable (ASCII) archive format: same as -H newc",
    "-F": "use this FILE name instead of standard input or output", "--file": "use this FILE name instead of standard input or output",
    "-O": "archive filename to use instead of standard output", "-I": "archive filename to use instead of standard input",
    "-0": "filenames in the list are delimited by null characters", "--null": "filenames in the list are delimited by null characters",
    "-f": "extract files that do not match any of the given patterns", "--nonmatching": "extract files that do not match any of the given patterns",
    "-n": "in the verbose table of contents listing, show numeric UID and GID", "--numeric-uid-gid": "in the verbose table of contents listing, show numeric UID and GID",
    "--quiet": "do not print the number of blocks copied", "--to-stdout": "extract files to standard output", "--no-absolute-filenames": "create all files relative to the current directory",
    "-L": "dereference symbolic links", "--dereference": "dereference symbolic links",
    "-D": "change to directory DIR", "--directory": "change to directory DIR",
  };
  const CPIO_SPEC = {
    short: "oiptvdumH:cF:O:I:0fnLD:B",
    long: { create: "o", extract: "i", list: "t", "pass-through": "p", verbose: "v", "make-directories": "d", unconditional: "u",
      "preserve-modification-time": "m", format: "H:", file: "F:", null: "0", nonmatching: "f", "numeric-uid-gid": "n",
      quiet: "quiet", "no-absolute-filenames": "noabs", dereference: "L", directory: "D:", "block-size": "block-size:", "to-stdout": "to-stdout" },
  };
  function cpioMain(ctx) {
    const fs = ctx.fs, P = "cpio";
    const r = G.getopt(ctx.args, CPIO_SPEC);
    if (r.error) { ctx.err(P + ": " + r.error + "\nTry 'cpio --help' or 'cpio --usage' for more information.\n"); return 64; }
    const o = r.opts;
    const modes = ["o", "i", "p"].filter((k) => o[k]);
    let mode = modes[0];
    if (!mode && o.t) mode = "i";
    if (modes.length > 1) { ctx.err(P + ": Mode already defined\nTry 'cpio --help' or 'cpio --usage' for more information.\n"); return 2; }
    if (!mode) { ctx.err(P + ": You must specify one of -oipt options.\nTry 'cpio --help' or 'cpio --usage' for more information.\n"); return 2; }
    const fmt = o.c ? "newc" : o.H ? String(o.H).toLowerCase() : null;
    if (fmt && !/^(newc|odc|bin|crc|tar|ustar)$/.test(fmt)) { ctx.err(P + ": invalid archive format `" + o.H + "'; valid formats are:\ncrc newc odc bin ustar tar (all-caps also recognized)\nTry 'cpio --help' or 'cpio --usage' for more information.\n"); return 2; }
    const quiet = !!o.quiet;
    const base = o.D || null;
    const at = (p) => (base ? joinPath(base, p) : p);
    let errs = 0;
    const blocksMsg = (n) => { if (!quiet) ctx.err(Math.ceil(n / 512) + " block" + (Math.ceil(n / 512) === 1 ? "" : "s") + "\n"); };
    if (mode === "o" || mode === "p") {
      const list0 = o["0"] ? ctx.stdin.split("\0") : ctx.stdin.split("\n");
      if (list0.length && list0[list0.length - 1] === "") list0.pop();
      const list = [];
      for (const x of list0) {
        if (x === "") { ctx.err(P + ": blank line ignored\n"); continue; }
        list.push(x);
      }
      if (mode === "p") {
        const dest = r.rest[0];
        if (!dest) { ctx.err(P + ": Not enough arguments\nTry 'cpio --help' or 'cpio --usage' for more information.\n"); return 2; }
        let bytes = 0;
        for (const name of list) {
          let n;
          try { n = o.L ? fs.stat(name) : fs.lstat(name); } catch (e) { if (!(e instanceof FsError)) throw e; ctx.err(P + ": " + name + ": Cannot stat: " + e.message + "\n"); errs++; continue; }
          const target = joinPath(dest, name.replace(/^\/+/, ""));
          try {
            if (n.type === "dir") { if (!tryStat(fs, target)) fs.mkdir(target, { parents: !!o.d, mode: n.mode & 0o7777 }); }
            else {
              if (o.d && !tryStat(fs, dirName(target))) fs.mkdir(dirName(target), { parents: true });
              if (n.type === "symlink") { if (tryStat(fs, target, false)) fs.unlink(target); fs.symlink(n.target, target); }
              else { const nn = fs.write(target, n.data || ""); nn.mode = n.mode & 0o7777; if (o.m) nn.mtime = n.mtime; bytes += byteLen(n.data || ""); }
            }
            if (o.v) ctx.err(target + "\n");
          } catch (e) { if (!(e instanceof FsError)) throw e; ctx.err(P + ": " + target + ": " + e.message + "\n"); errs++; }
        }
        blocksMsg(bytes);
        return errs ? 2 : 0;
      }
      const f = fmt || "bin";
      let out = "";
      for (const name of list) {
        let n;
        try { n = o.L ? fs.stat(name) : fs.lstat(name); } catch (e) {
          if (!(e instanceof FsError)) throw e;
          ctx.err(P + ": " + name + ": Cannot stat: " + e.message + "\n");
          errs++;
          continue;
        }
        let data = "";
        if (n.type === "file") {
          if (!fs._can(n, "r")) { ctx.err(P + ": " + name + ": Cannot open: Permission denied\n"); errs++; continue; }
          data = bytesOf(n.data || "");
        } else if (n.type === "symlink") data = n.target;
        const h = { name: name.replace(/^(\.\/+)+(?=.)/, ""), ino: n.ino, mode: (S_IF[n.type] || 0) | (n.mode & 0o7777), uid: n.uid, gid: n.gid, nlink: n.nlink, mtime: Math.floor(n.mtime / 1000),
          devmajor: 8, devminor: 2, rdevmajor: (n.rdev >> 8) & 0xfff, rdevminor: n.rdev & 255 };
        if (f === "tar" || f === "ustar") {
          out += tarMember({ name: name + (n.type === "dir" && !/\/$/.test(name) ? "/" : ""), mode: n.mode & 0o7777, uid: n.uid, gid: n.gid,
            size: n.type === "file" ? data.length : 0, mtime: h.mtime, type: TYPE_OF[n.type] || "0", linkname: n.type === "symlink" ? n.target : "",
            uname: f === "ustar" ? fs.userName(n.uid) : "", gname: f === "ustar" ? fs.groupName(n.gid) : "",
            magic: f === "ustar" ? "ustar\x0000" : "\0".repeat(8), devmajor: h.rdevmajor, devminor: h.rdevminor }, n.type === "file" ? data : "");
          if (o.v) ctx.err(name + "\n");
          continue;
        }
        out += cpioEntry(f, h, data);
        if (o.v) ctx.err(name + "\n");
      }
      if (f === "tar" || f === "ustar") out += "\0".repeat(1024);
      else out += cpioEntry(f, { name: "TRAILER!!!", ino: 0, mode: 0, uid: 0, gid: 0, nlink: 1, mtime: 0, devmajor: 0, devminor: 0, rdevmajor: 0, rdevminor: 0 }, "");
      out += "\0".repeat((512 - (out.length % 512)) % 512);
      const file = o.F || o.O;
      if (file) { try { fs.write(file, out); } catch (e) { if (!(e instanceof FsError)) throw e; ctx.err(P + ": " + file + ": Cannot open: " + e.message + "\n"); return 2; } }
      else {
        if (ctx.tty) { /* real cpio writes binary to the terminal too */ }
        ctx.out(out);
      }
      blocksMsg(out.length);
      return errs ? 2 : 0;
    }
    // copy-in
    let src;
    const file = o.F || o.I;
    if (file) { try { src = readBytes(fs, file); } catch (e) { if (!(e instanceof FsError)) throw e; ctx.err(P + ": " + file + ": Cannot open: " + e.message + "\n"); return 2; } }
    else src = bytesOf(ctx.stdin);
    let p = cpioParse(src);
    if (p.error === "unrecognized") {
      // cpio also reads tar archives
      try {
        const t = tarParse(src);
        p = { entries: t.members.map((m) => ({ name: m.name.replace(/\/$/, ""), mode: m.mode | ({ 5: 0o040000, 2: 0o120000, 3: 0o020000, 4: 0o060000, 6: 0o010000 }[m.type] || 0o100000),
          uid: m.uid, gid: m.gid, nlink: 1, mtime: m.mtime, size: m.size, data: m.type === "2" ? m.linkname : m.data, rdevmajor: m.devmajor, rdevminor: m.devminor })), end: t.end + 512 };
      } catch (e) { if (!(e instanceof TarFormatError)) throw e; }
    }
    if (p.error === "unrecognized" || (!p.entries.length && p.error)) {
      ctx.err(P + ": " + (p.error === "unrecognized" ? "premature end of archive" : p.error) + "\n");
      return 2;
    }
    const pats = r.rest.map((x) => G.globToRegExp(x));
    const want = (name) => {
      if (!pats.length) return true;
      const m = pats.some((re) => re.test(name));
      return o.f ? !m : m;
    };
    let bytes = p.end || src.length;
    bytes = Math.ceil(bytes / 512) * 512;
    for (const h of p.entries) {
      let name = h.name;
      if (!want(name)) continue;
      const type = typeOfMode(h.mode);
      if (o.t) {
        if (o.v) {
          const now = ctx.now(), when = h.mtime * 1000;
          const d = new Date(when);
          const ct = WDAYS[d.getUTCDay()] + " " + MONTHS[d.getUTCMonth()] + " " + pad(d.getUTCDate(), 2) + " " + p2(d.getUTCHours()) + ":" +
            p2(d.getUTCMinutes()) + ":" + p2(d.getUTCSeconds()) + " " + d.getUTCFullYear();
          let tb = ct;
          const recent = now - 31556952000 / 2 < when && when < now;
          if (!recent) tb = tb.slice(0, 11) + " " + tb.slice(20, 24);
          tb = tb.slice(4, 16) + " ";
          const user = o.n ? padR(h.uid, 8) : padR(fs.userName(h.uid).slice(0, 8), 8);
          const group = o.n ? padR(h.gid, 8) : padR(fs.groupName(h.gid).slice(0, 8), 8);
          const size = type === "chr" || type === "blk" ? pad(h.rdevmajor, 3) + ", " + pad(h.rdevminor, 3) : pad(h.size, 8);
          ctx.out(G.modeString({ type, mode: h.mode }) + " " + pad(h.nlink, 3) + " " + user + " " + group + " " + size + " " + tb + name +
            (type === "symlink" ? " -> " + h.data : "") + "\n");
        } else ctx.out(name + "\n");
        continue;
      }
      if (o["to-stdout"]) { if (type === "file") ctx.out(textOf(h.data)); continue; }
      if (o.noabs) name = name.replace(/^\/+/, "") || ".";
      const path = at(name);
      try {
        const ex = tryStat(fs, path, false);
        if (ex && type !== "dir" && !o.u && Math.floor(ex.mtime / 1000) >= h.mtime) {
          ctx.err(P + ": " + name + " not created: newer or same age version exists\n");
          continue;
        }
        if (o.d) { const dn = dirName(path); if (dn !== "." && !tryStat(fs, dn)) fs.mkdir(dn, { parents: true }); }
        if (type === "dir") {
          if (!ex) fs.mkdir(path, { mode: h.mode & 0o7777 });
        } else if (type === "symlink") {
          if (ex) fs.unlink(path);
          fs.symlink(h.data, path);
        } else if (type === "file") {
          if (ex) fs.unlink(path);
          const n = writeFileBytes(fs, path, h.data, 0o600);
          n.mode = h.mode & 0o7777 & (fs.user.uid === 0 ? 0o7777 : ~0);
          if (o.m) n.mtime = h.mtime * 1000;
        } else {
          if (ex) fs.unlink(path);
          fs.mknod(path, type, h.mode & 0o7777, (h.rdevmajor << 8) | h.rdevminor);
        }
        if (o.v) ctx.err(name + "\n");
      } catch (e) {
        if (!(e instanceof FsError)) throw e;
        ctx.err(P + ": " + name + ": Cannot open: " + e.message + "\n");
        errs++;
      }
    }
    if (p.error) { ctx.err(P + ": " + p.error + "\n"); return 2; }
    blocksMsg(bytes);
    return errs ? 2 : 0;
  }
  G.register("cpio", {
    pkg: "cpio", version: "2.15", summary: "copy files to and from archives", usage: "cpio {-o|-i|-t|-p} [OPTION]... [PATTERN|DIRECTORY]...",
    flags: CPIO_FLAGS,
    versionText: vt("cpio", "cpio", "2.15", "Written by Phil Nelson, David MacKenzie, John Oleynick,\nand Sergey Poznyakoff.", { year: "2024" }),
    description: ["cpio copies files into or out of an archive. In copy-out mode (-o) it reads a list of file names, one per line, " +
      "on standard input (usually from find) and writes the archive to standard output. In copy-in mode (-i) it reads an archive " +
      "on standard input and extracts it; with -t it lists the contents instead.",
    "-H newc writes the SVR4 \"newc\" format, the one Linux uses for initramfs images. The default is the old binary format."],
    examples: [["find data -print | cpio -o -H newc > data.cpio", "archive the data folder"], ["cpio -itv < data.cpio", "list it in detail"],
      ["cpio -idv < data.cpio", "extract it, making directories as needed"]],
    seeAlso: ["tar", "find"],
    fn: cpioMain,
  });

  /* ---------------------------------------------------------------- */
  /* The diff engine (GNU diffutils analyze.c + gnulib diffseq.h)       */
  /* ---------------------------------------------------------------- */
  function splitLines(s) {
    const out = [];
    let i = 0;
    while (i < s.length) {
      const k = s.indexOf("\n", i);
      if (k < 0) { out.push(s.slice(i)); break; }
      out.push(s.slice(i, k + 1));
      i = k + 1;
    }
    return out;
  }
  const isSpace = (c) => c === " " || c === "\t" || c === "\n" || c === "\v" || c === "\f" || c === "\r";
  // Key a line for comparison under the ignore options.
  function lineKey(line, o) {
    const complete = line.endsWith("\n");
    let t = complete ? line.slice(0, -1) : line;
    if (o.stripCR && t.endsWith("\r")) t = t.slice(0, -1);
    if (o.ignoreCase) t = t.toLowerCase();
    let ws = o.ws || 0; // 0 none, 1 tab expansion, 2 trailing, 3 space change, 4 all
    if (ws === 4) t = t.replace(/[ \t\v\f\r]+/g, "");
    else if (ws === 3) t = t.replace(/[ \t\v\f\r]+$/, "").replace(/[ \t\v\f\r]+/g, " ");
    else if (ws === 2) t = t.replace(/[ \t\v\f\r]+$/, "");
    else if (ws === 1 || o.expandTabs) {
      let col = 0, r = "";
      for (const c of t) { if (c === "\t") { const n = 8 - (col % 8); r += " ".repeat(n); col += n; } else { r += c; col++; } }
      t = r;
    }
    if (!complete && ws < 2) t = "\u0000incomplete\u0000" + t;
    return t;
  }
  // Returns the GNU edit script: [{ line0, line1, deleted, inserted }] with 0-based absolute line numbers.
  function diffScript(A, B, o) {
    o = o || {};
    const na = A.length, nb = B.length;
    const hor = Math.max(o.horizon || 0, o.context || 0);
    // identical prefix and suffix (byte-exact)
    let pre = 0;
    while (pre < na && pre < nb && A[pre] === B[pre]) pre++;
    const P = Math.max(0, pre - hor);
    let suf = 0;
    const maxSuf = Math.min(na, nb) - P;
    while (suf < maxSuf && A[na - 1 - suf] === B[nb - 1 - suf]) suf++;
    // a partial last-line match does not count; GNU keeps HORIZON more lines in the middle
    const S = Math.max(0, suf - hor);
    const lenA = na - P - S, lenB = nb - P - S;
    // equivalence classes
    const classes = new Map();
    let nextClass = 1;
    const eqA = new Int32Array(lenA), eqB = new Int32Array(lenB);
    const classOf = (line) => {
      const k = lineKey(line, o);
      let c = classes.get(k);
      if (c == null) { c = nextClass++; classes.set(k, c); }
      return c;
    };
    for (let i = 0; i < lenA; i++) eqA[i] = classOf(A[P + i]);
    for (let i = 0; i < lenB; i++) eqB[i] = classOf(B[P + i]);
    // changed flags with a false sentinel at -1 and at the end
    const chA = new Uint8Array(lenA + 2), chB = new Uint8Array(lenB + 2);
    const changed = [chA, chB];  // index i stored at [i + 1]
    const files = [{ eq: eqA, n: lenA }, { eq: eqB, n: lenB }];
    // discard_confusing_lines
    const counts = [new Int32Array(nextClass), new Int32Array(nextClass)];
    for (let i = 0; i < lenA; i++) counts[0][eqA[i]]++;
    for (let i = 0; i < lenB; i++) counts[1][eqB[i]]++;
    const undisc = [], real = [];
    for (let f = 0; f < 2; f++) {
      const end = files[f].n, eqs = files[f].eq, other = counts[1 - f];
      const discards = new Uint8Array(end);
      let many = 5;
      if (end >= 64) many <<= (Math.floor(Math.log2(end)) >> 1) - 3;
      for (let i = 0; i < end; i++) {
        const nmatch = other[eqs[i]];
        if (nmatch === 0) discards[i] = 1;
        else if (nmatch > many) discards[i] = 2;
      }
      for (let i = 0; i < end; i++) {
        if (discards[i] === 2) discards[i] = 0;
        else if (discards[i] !== 0) {
          let provisional = 0, j;
          for (j = i; j < end; j++) { if (discards[j] === 0) break; if (discards[j] === 2) ++provisional; }
          while (j > i && discards[j - 1] === 2) { discards[--j] = 0; --provisional; }
          const length = j - i;
          if (length >> 2 < provisional) { while (j > i) if (discards[--j] === 2) discards[j] = 0; }
          else {
            const minimum = length < 4 ? 2 : (1 << ((Math.floor(Math.log2(length)) >> 1) - 1)) + 1;
            let consec = 0;
            for (j = 0; j < length; j++) {
              if (discards[i + j] !== 2) consec = 0;
              else if (minimum === ++consec) j -= consec;
              else if (minimum < consec) discards[i + j] = 0;
            }
            for (j = 0, consec = 0; j < length; j++) {
              if (j >= 8 && discards[i + j] === 1) break;
              if (discards[i + j] === 2) { consec = 0; discards[i + j] = 0; }
              else if (discards[i + j] === 0) consec = 0;
              else consec++;
              if (consec === 3) break;
            }
            i += length - 1;
            for (j = 0, consec = 0; j < length; j++) {
              if (j >= 8 && discards[i - j] === 1) break;
              if (discards[i - j] === 2) { consec = 0; discards[i - j] = 0; }
              else if (discards[i - j] === 0) consec = 0;
              else consec++;
              if (consec === 3) break;
            }
          }
        }
      }
      const u = [], r = [];
      for (let i = 0; i < end; i++) {
        if (o.minimal || discards[i] === 0) { u.push(eqs[i]); r.push(i); } else changed[f][i + 1] = 1;
      }
      undisc.push(u); real.push(r);
    }
    // compareseq / diag (Myers with GNU's heuristics)
    const xv = undisc[0], yv = undisc[1];
    const N0 = xv.length, N1 = yv.length;
    const diags = N0 + N1 + 3;
    const fd = new Int32Array(diags), bd = new Int32Array(diags);
    const off = N1 + 1;
    const tooExpensive = Math.max(4096, 1 << ((Math.floor(Math.log2(diags)) >> 1) + 1));
    const OFFSET_MAX = 0x7fffffff;
    const part = { xmid: 0, ymid: 0, lo: false, hi: false };
    function diag(xoff, xlim, yoff, ylim, findMinimal) {
      const dmin = xoff - ylim, dmax = xlim - yoff, fmid = xoff - yoff, bmid = xlim - ylim;
      let fmin = fmid, fmax = fmid, bmin = bmid, bmax = bmid;
      const odd = ((fmid - bmid) & 1) !== 0;
      fd[fmid + off] = xoff;
      bd[bmid + off] = xlim;
      for (let c = 1; ; ++c) {
        let d;
        if (fmin > dmin) fd[--fmin - 1 + off] = -1; else ++fmin;
        if (fmax < dmax) fd[++fmax + 1 + off] = -1; else --fmax;
        for (d = fmax; d >= fmin; d -= 2) {
          const tlo = fd[d - 1 + off], thi = fd[d + 1 + off];
          const x0 = tlo < thi ? thi : tlo + 1;
          let x = x0, y = x0 - d;
          while (x < xlim && y < ylim && xv[x] === yv[y]) { x++; y++; }
          fd[d + off] = x;
          if (odd && bmin <= d && d <= bmax && bd[d + off] <= x) { part.xmid = x; part.ymid = y; part.lo = part.hi = true; return; }
        }
        if (bmin > dmin) bd[--bmin - 1 + off] = OFFSET_MAX; else ++bmin;
        if (bmax < dmax) bd[++bmax + 1 + off] = OFFSET_MAX; else --bmax;
        for (d = bmax; d >= bmin; d -= 2) {
          const tlo = bd[d - 1 + off], thi = bd[d + 1 + off];
          const x0 = tlo < thi ? tlo : thi - 1;
          let x = x0, y = x0 - d;
          while (xoff < x && yoff < y && xv[x - 1] === yv[y - 1]) { x--; y--; }
          bd[d + off] = x;
          if (!odd && fmin <= d && d <= fmax && x <= fd[d + off]) { part.xmid = x; part.ymid = y; part.lo = part.hi = true; return; }
        }
        if (findMinimal) continue;
        if (c >= tooExpensive) {
          let fxybest = -1, fxbest = 0;
          for (d = fmax; d >= fmin; d -= 2) {
            let x = Math.min(fd[d + off], xlim), y = x - d;
            if (ylim < y) { x = ylim + d; y = ylim; }
            if (fxybest < x + y) { fxybest = x + y; fxbest = x; }
          }
          let bxybest = OFFSET_MAX, bxbest = 0;
          for (d = bmax; d >= bmin; d -= 2) {
            let x = Math.max(xoff, bd[d + off]), y = x - d;
            if (y < yoff) { x = yoff + d; y = yoff; }
            if (x + y < bxybest) { bxybest = x + y; bxbest = x; }
          }
          if ((xlim + ylim) - bxybest < fxybest - (xoff + yoff)) { part.xmid = fxbest; part.ymid = fxybest - fxbest; part.lo = true; part.hi = false; }
          else { part.xmid = bxbest; part.ymid = bxybest - bxbest; part.lo = false; part.hi = true; }
          return;
        }
      }
    }
    function compareseq(xoff, xlim, yoff, ylim, findMinimal) {
      for (;;) {
        while (xoff < xlim && yoff < ylim && xv[xoff] === yv[yoff]) { xoff++; yoff++; }
        while (xoff < xlim && yoff < ylim && xv[xlim - 1] === yv[ylim - 1]) { xlim--; ylim--; }
        if (xoff === xlim) { while (yoff < ylim) { changed[1][real[1][yoff] + 1] = 1; yoff++; } return; }
        if (yoff === ylim) { while (xoff < xlim) { changed[0][real[0][xoff] + 1] = 1; xoff++; } return; }
        diag(xoff, xlim, yoff, ylim, findMinimal);
        const xm = part.xmid, ym = part.ymid, lo = part.lo, hi = part.hi;
        let a, b;
        if ((xlim + ylim) - (xm + ym) < (xm + ym) - (xoff + yoff)) {
          a = [xm, xlim, ym, ylim, hi]; b = [xoff, xm, yoff, ym, lo];
        } else {
          a = [xoff, xm, yoff, ym, lo]; b = [xm, xlim, ym, ylim, hi];
        }
        compareseq(a[0], a[1], a[2], a[3], a[4]);
        xoff = b[0]; xlim = b[1]; yoff = b[2]; ylim = b[3]; findMinimal = b[4];
      }
    }
    compareseq(0, N0, 0, N1, !!o.minimal);
    // shift_boundaries
    for (let f = 0; f < 2; f++) {
      const ch = changed[f], oc = changed[1 - f], eqs = files[f].eq;
      const C = (i) => ch[i + 1], OC = (j) => oc[j + 1];
      let i = 0, j = 0;
      const iEnd = files[f].n;
      for (;;) {
        while (i < iEnd && !C(i)) { while (OC(j++)); i++; }
        if (i === iEnd) break;
        let start = i;
        while (C(++i));
        while (OC(j)) j++;
        let runlength, corresponding;
        do {
          runlength = i - start;
          while (start && eqs[start - 1] === eqs[i - 1]) {
            ch[--start + 1] = 1;
            ch[--i + 1] = 0;
            while (C(start - 1)) start--;
            while (OC(--j));
          }
          corresponding = OC(j - 1) ? i : iEnd;
          while (i !== iEnd && eqs[start] === eqs[i]) {
            ch[start++ + 1] = 0;
            ch[i++ + 1] = 1;
            while (C(i)) i++;
            while (OC(++j)) corresponding = i;
          }
        } while (runlength !== i - start);
        while (corresponding < i) {
          ch[--start + 1] = 1;
          ch[--i + 1] = 0;
          while (OC(--j));
        }
      }
    }
    // build_script (forward order)
    const script = [];
    let i0 = 0, i1 = 0;
    while (i0 < lenA || i1 < lenB) {
      if (chA[i0 + 1] || chB[i1 + 1]) {
        const s0 = i0, s1 = i1;
        while (chA[i0 + 1]) i0++;
        while (chB[i1 + 1]) i1++;
        script.push({ line0: s0 + P, line1: s1 + P, deleted: i0 - s0, inserted: i1 - s1 });
      }
      i0++; i1++;
    }
    return script;
  }
  G.diffLines = (a, b, opts) => diffScript(splitLines(String(a)), splitLines(String(b)), opts || {});

  // analyze_hunk: whether a group of changes is all ignorable (-B, -I)
  function hunkInfo(h, A, B, o) {
    const first0 = h[0].line0, first1 = h[0].line1;
    const last = h[h.length - 1];
    const last0 = last.line0 + last.deleted - 1, last1 = last.line1 + last.inserted - 1;
    let showFrom = 0, showTo = 0;
    let trivial = !!(o.ignoreBlank || o.ignoreRe);
    for (const c of h) {
      showFrom += c.deleted; showTo += c.inserted;
      if (!trivial) continue;
      const check = (line) => {
        let t = line.endsWith("\n") ? line.slice(0, -1) : line;
        if (o.ignoreBlank) {
          let s = t;
          if (o.ws >= 2) s = s.replace(/^[ \t\v\f\r]+$/, "");
          if (s.length === 0) return true;
        }
        if (o.ignoreRe && o.ignoreRe.some((re) => re.test(t))) return true;
        return false;
      };
      for (let i = c.line0; i < c.line0 + c.deleted && trivial; i++) if (!check(A[i])) trivial = false;
      for (let i = c.line1; i < c.line1 + c.inserted && trivial; i++) if (!check(B[i])) trivial = false;
    }
    const changes = trivial ? 0 : (showFrom ? 1 : 0) | (showTo ? 2 : 0);
    return { first0, last0, first1, last1, changes };
  }
  // group changes into hunks (find_hunk for context formats; one change each otherwise)
  function hunksOf(script, A, B, o, ctxLines) {
    if (o.ignoreBlank || o.ignoreRe) for (const c of script) c.ignore = !hunkInfo([c], A, B, o).changes;
    const hunks = [];
    let i = 0;
    while (i < script.length) {
      const h = [script[i]];
      if (ctxLines != null) {
        while (i + 1 < script.length) {
          const cur = script[i], next = script[i + 1];
          const top0 = cur.line0 + cur.deleted;
          const thresh = next.ignore ? ctxLines : 2 * ctxLines + 1;
          if (thresh <= next.line0 - top0) break;
          h.push(next);
          i++;
        }
      }
      hunks.push(h);
      i++;
    }
    return hunks;
  }
  const NO_NL = "\n\\ No newline at end of file\n";
  const emit = (flag, line) => (flag != null ? flag : "") + (line.endsWith("\n") ? line : line + NO_NL);
  function expandTabs(line, ts) {
    if (line.indexOf("\t") < 0) return line;
    let col = 0, r = "";
    for (const c of line) {
      if (c === "\t") { const n = ts - (col % ts); r += " ".repeat(n); col += n; }
      else if (c === "\n") r += c;
      else { r += c; col++; }
    }
    return r;
  }
  function fmtTime(ms) {
    const t = ymdhms(ms);
    return t.Y + "-" + p2(t.m) + "-" + p2(t.d) + " " + p2(t.H) + ":" + p2(t.M) + ":" + p2(t.S) + "." + pad(t.ms, 3, "0") + "000000 +0000";
  }
  function cQuoteName(s) {
    // c_maybe_quoting_style: quote only when needed; c_quoting_style when it has a space
    if (/ /.test(s) || /[\x00-\x1f"\\\x7f]/.test(s)) {
      return '"' + s.replace(/[\\"]/g, "\\$&").replace(/\n/g, "\\n").replace(/\t/g, "\\t").replace(/[\x00-\x1f\x7f]/g, (c) => "\\" + c.charCodeAt(0).toString(8).padStart(3, "0")) + '"';
    }
    return s;
  }
  // Render a two-file diff. Returns { text, changes }
  // printf-style number for diff's %[flags][width][.prec](d|o|x|X) directives
  function fmtNum(spec, conv, v) {
    const m = /^([-+ 0#']*)(\d*)(?:\.(\d+))?$/.exec(spec) || ["", "", "", null];
    let s = Math.abs(v).toString(conv === "o" ? 8 : conv === "x" || conv === "X" ? 16 : 10);
    if (conv === "X") s = s.toUpperCase();
    if (m[3] != null) s = s.padStart(Math.min(+m[3], 1 << 20), "0");
    let sign = v < 0 ? "-" : m[1].includes("+") ? "+" : m[1].includes(" ") ? " " : "";
    if (m[1].includes("#") && v !== 0) sign += conv === "o" ? "0" : conv === "x" ? "0x" : conv === "X" ? "0X" : "";
    const w = Math.min(+m[2] || 0, 1 << 20);
    if (m[1].includes("-")) return (sign + s).padEnd(w);
    if (m[1].includes("0") && m[3] == null) return sign + s.padStart(w - sign.length, "0");
    return (sign + s).padStart(w);
  }
  // diff -D NAME and the --GTYPE-group-format / --LTYPE-line-format options
  function renderIfdef(A, B, o) {
    const script = diffScript(A, B, o);
    const F = o.formats;
    const lineOut = (fmt, line, num) => {
      let out = "";
      for (let i = 0; i < fmt.length; i++) {
        const c = fmt[i];
        if (c !== "%") { out += c; continue; }
        const d = fmt[i + 1];
        if (d === "l") { out += line.replace(/\n$/, ""); i++; continue; }
        if (d === "L") { out += line; i++; continue; }
        if (d === "%") { out += "%"; i++; continue; }
        if (d === "c") { const m = /^c'(\\[0-7]{1,3}|[^'])'/.exec(fmt.slice(i + 1)); if (m) { out += m[1].length > 1 ? String.fromCharCode(parseInt(m[1].slice(1), 8)) : m[1]; i += m[0].length; continue; } }
        const m = /^([-+ 0#']*\d*(?:\.\d+)?)([doxX])n/.exec(fmt.slice(i + 1));
        if (m) { out += fmtNum(m[1], m[2], num); i += m[0].length; continue; }
        out += c;
      }
      return out;
    };
    const lines = (kind, X, from, to) => { let s = ""; for (let i = from; i <= to; i++) s += lineOut(F[kind + "Line"], X[i], i + 1); return s; };
    const groupOut = (fmt, g) => {
      let out = "";
      for (let i = 0; i < fmt.length; i++) {
        const c = fmt[i];
        if (c !== "%") { out += c; continue; }
        const d = fmt[i + 1];
        if (d === "<") { out += lines("old", A, g.f0, g.l0); i++; continue; }
        if (d === ">") { out += lines("new", B, g.f1, g.l1); i++; continue; }
        if (d === "=") { out += lines("unchanged", A, g.f0, g.l0); i++; continue; }
        if (d === "%") { out += "%"; i++; continue; }
        if (d === "c") { const m = /^c'(\\[0-7]{1,3}|[^'])'/.exec(fmt.slice(i + 1)); if (m) { out += m[1].length > 1 ? String.fromCharCode(parseInt(m[1].slice(1), 8)) : m[1]; i += m[0].length; continue; } }
        const m = /^([-+ 0#']*\d*(?:\.\d+)?)([doxX])([eflmnEFLMN])/.exec(fmt.slice(i + 1));
        if (m) {
          const up = m[3] === m[3].toUpperCase(), k = m[3].toLowerCase();
          const f = (up ? g.f1 : g.f0) + 1, l = (up ? g.l1 : g.l0) + 1;
          const v = k === "f" ? f : k === "l" ? l : k === "n" ? l - f + 1 : k === "e" ? f - 1 : l + 1;
          out += fmtNum(m[1], m[2], v); i += m[0].length; continue;
        }
        out += c;
      }
      return out;
    };
    let out = "", n0 = 0, n1 = 0, changes = false;
    const unchanged = (to0, to1) => { if (to0 > n0) out += groupOut(F.unchangedGroup, { f0: n0, l0: to0 - 1, f1: n1, l1: to1 - 1 }); n0 = to0; n1 = to1; };
    for (const h of hunksOf(script, A, B, o, null)) {
      const hi = hunkInfo(h, A, B, o);
      if (!hi.changes) continue;
      changes = true;
      const f0 = h[0].line0, f1 = h[0].line1, last = h[h.length - 1];
      const l0 = last.line0 + last.deleted - 1, l1 = last.line1 + last.inserted - 1;
      unchanged(f0, f1);
      const kind = l0 < f0 ? "newGroup" : l1 < f1 ? "oldGroup" : "changedGroup";
      out += groupOut(F[kind], { f0, l0, f1, l1 });
      n0 = l0 + 1; n1 = l1 + 1;
    }
    unchanged(A.length, B.length);
    return { text: out, changes };
  }
  function renderDiff(A, B, o, info) {
    if (o.style === "ifdef") return renderIfdef(A, B, o);
    const script = diffScript(A, B, o);
    if (o.expandTabs && o.style !== "side") { A = A.map((l) => expandTabs(l, o.tabsize || 8)); B = B.map((l) => expandTabs(l, o.tabsize || 8)); }
    let changes = script.length > 0;
    if (changes && (o.ignoreBlank || o.ignoreRe)) changes = script.some((c) => hunkInfo([c], A, B, o).changes);
    const style = o.style || "normal";
    if (!changes && style !== "side") return { text: "", changes: false };
    let out = "";
    const color = o.color;
    const C = (code, s) => (color ? "\x1b[" + code + "m" + s + "\x1b[m" : s);
    let headerDone = false;
    const header = () => {
      if (headerDone) return;
      headerDone = true;
      if (info.recursiveHeader) out += info.recursiveHeader + "\n";
      if (style === "unified" || style === "context") {
        const m1 = style === "unified" ? "---" : "***", m2 = style === "unified" ? "+++" : "---";
        const lab = (mark, f, label) => (label != null ? mark + " " + label : mark + " " + cQuoteName(f.name) + "\t" + fmtTime(f.mtime));
        out += C("1", lab(m1, info.files[0], o.labels[0])) + "\n" + C("1", lab(m2, info.files[1], o.labels[1])) + "\n";
      }
    };
    const na = A.length, nb = B.length;
    if (style === "normal" || style === "ed" || style === "rcs") {
      const hunks = hunksOf(script, A, B, o, null);
      const parts = [];
      for (const h of hunks) {
        const hi = hunkInfo(h, A, B, o);
        if (!hi.changes) continue;
        header();
        const range = (a, b) => (b > a ? (a + 1) + "," + (b + 1) : String(b + 1));
        if (style === "normal") {
          let s = C("36", range(hi.first0, hi.last0) + "?acd".charAt(hi.changes === 2 ? 1 : hi.changes === 1 ? 3 : 2) + range(hi.first1, hi.last1)) + "\n";
          const fl = o.initialTab ? "\t" : " ";
          if (hi.changes & 1) for (let i = hi.first0; i <= hi.last0; i++) s += color ? C("31", emit("<" + fl, A[i]).replace(/\n$/, "")) + "\n" : emit("<" + fl, A[i]);
          if (hi.changes === 3) s += "---\n";
          if (hi.changes & 2) for (let i = hi.first1; i <= hi.last1; i++) s += color ? C("32", emit(">" + fl, B[i]).replace(/\n$/, "")) + "\n" : emit(">" + fl, B[i]);
          parts.push(s);
        } else if (style === "ed") {
          let s = range(hi.first0, hi.last0) + "?acd".charAt(hi.changes === 2 ? 1 : hi.changes === 1 ? 3 : 2) + "\n";
          if (hi.changes === 2) s = (hi.last0 + 1) + "a\n";
          if (hi.changes & 2) {
            let insert = true;
            for (let i = hi.first1; i <= hi.last1; i++) {
              const l = B[i].endsWith("\n") ? B[i] : B[i] + "\n";
              if (!insert) { s += "a\n"; insert = true; }
              if (l === ".\n") { s += "..\n.\ns/.//\n"; insert = false; } else s += l;
            }
            if (insert) s += ".\n";
          }
          parts.unshift(s);
        } else {
          let s = "";
          if (hi.changes & 1) s += "d" + (hi.first0 + 1) + " " + (hi.last0 - hi.first0 + 1) + "\n";
          if (hi.changes & 2) {
            s += "a" + (hi.last0 + 1) + " " + (hi.last1 - hi.first1 + 1) + "\n";
            for (let i = hi.first1; i <= hi.last1; i++) s += B[i];
          }
          parts.push(s);
        }
      }
      out += parts.join("");
      return { text: out, changes: true };
    }
    if (style === "unified" || style === "context") {
      const ctxN = o.context;
      const hunks = hunksOf(script, A, B, o, ctxN);
      for (const h of hunks) {
        const hi = hunkInfo(h, A, B, o);
        if (!hi.changes) continue;
        header();
        const first0 = Math.max(hi.first0 - ctxN, 0), first1 = Math.max(hi.first1 - ctxN, 0);
        const last0 = hi.last0 < na - ctxN ? hi.last0 + ctxN : na - 1;
        const last1 = hi.last1 < nb - ctxN ? hi.last1 + ctxN : nb - 1;
        let fn = "";
        if (o.funcRe) {
          for (let i = first0 - 1; i >= 0; i--) {
            const t = A[i].replace(/\n$/, "");
            if (o.funcRe.test(t)) { fn = " " + t.replace(/^[ \t\v\f\r]+/, "").slice(0, 40).replace(/[ \t\v\f\r]+$/, ""); break; }
          }
        }
        if (style === "unified") {
          const ur = (a, b) => (b <= a ? (b < a ? (b + 1) + ",0" : String(b + 1)) : (a + 1) + "," + (b - a + 1));
          out += C("36", "@@ -" + ur(first0, last0) + " +" + ur(first1, last1) + " @@") + fn + "\n";
          let i = first0, j = first1, k = 0;
          while (i <= last0 || j <= last1) {
            const next = h[k];
            if (!next || i < next.line0) {
              const l = A[i++];
              out += (o.suppressBlankEmpty && l === "\n" ? "" : o.initialTab ? "\t" : " ") + (l.endsWith("\n") ? l : l + NO_NL);
              j++;
            } else {
              for (let n = 0; n < next.deleted; n++) {
                const l = A[i++];
                out += color ? C("31", "-" + (o.initialTab ? "\t" : "") + l.replace(/\n$/, "")) + (l.endsWith("\n") ? "\n" : NO_NL) : "-" + (o.initialTab ? "\t" : "") + (l.endsWith("\n") ? l : l + NO_NL);
              }
              for (let n = 0; n < next.inserted; n++) {
                const l = B[j++];
                out += color ? C("32", "+" + (o.initialTab ? "\t" : "") + l.replace(/\n$/, "")) + (l.endsWith("\n") ? "\n" : NO_NL) : "+" + (o.initialTab ? "\t" : "") + (l.endsWith("\n") ? l : l + NO_NL);
              }
              k++;
            }
          }
        } else {
          const cr = (a, b) => (b <= a ? String(b + 1) : (a + 1) + "," + (b + 1));
          out += "***************" + fn + "\n" + C("36", "*** " + cr(first0, last0) + " ****") + "\n";
          const flagFor = (i, side) => {
            for (const c of h) {
              const s = side ? c.line1 : c.line0, n = side ? c.inserted : c.deleted;
              if (i >= s && i < s + n) return side ? (c.deleted > 0 ? "!" : "+") : (c.inserted > 0 ? "!" : "-");
            }
            return " ";
          };
          const sep = o.initialTab ? "\t" : " ";
          if (hi.changes & 1) for (let i = first0; i <= last0; i++) out += emit(flagFor(i, 0) + sep, A[i]);
          out += C("36", "--- " + cr(first1, last1) + " ----") + "\n";
          if (hi.changes & 2) for (let i = first1; i <= last1; i++) out += emit(flagFor(i, 1) + sep, B[i]);
        }
      }
      return { text: out, changes: true };
    }
    if (style === "side") {
      header();
      const width = Math.min(o.width || 130, 1 << 20), tabsize = Math.min(o.tabsize || 8, 1 << 20);   // huge widths only pad (output is capped)
      const t = o.expandTabs ? 1 : tabsize, tg = t + 3;
      const unaligned = (width >> 1) + (tg >> 1) + (width & tg & 1);
      const offc = unaligned - (unaligned % t);
      const hw = Math.max(0, Math.min(offc - 3, width - offc));
      const c2o = hw ? offc : width;
      const tabFromTo = (from, to) => {
        let s = "";
        if (!o.expandTabs) for (let tab = from + tabsize - (from % tabsize); tab <= to; tab += tabsize) { s += "\t"; from = tab; }
        while (from++ < to) s += " ";
        return s;
      };
      const half = (line, bound) => {
        let inPos = 0, outPos = 0, s = "";
        for (const c of line) {
          if (c === "\n") break;
          if (c === "\t") {
            const tabstop = inPos + tabsize - (inPos % tabsize);
            if (inPos === outPos) {
              if (o.expandTabs) { const ts = Math.min(tabstop, bound); while (outPos < ts) { s += " "; outPos++; } }
              else if (tabstop < bound) { outPos = tabstop; s += c; }
            }
            inPos = tabstop;
          } else if (c === "\r") { s += c; inPos = outPos = 0; }
          else if (c === "\b") {
            if (inPos !== 0 && --inPos < bound) {
              if (outPos <= inPos) while (outPos < inPos) { s += " "; outPos++; }
              else { outPos = inPos; s += c; }
            }
          } else if (c === "\0" || c === "\x07" || c === "\f" || c === "\v") { if (inPos <= bound) s += c; }
          else { inPos++; if (inPos <= bound) { outPos = inPos; s += c; } }
        }
        return { s, col: outPos };
      };
      const line1 = (left, sep, right) => {
        let s = "", col = 0, nl = false;
        if (left != null) { nl = nl || left.endsWith("\n"); const h = half(left, hw); s += h.s; col = h.col; }
        if (sep !== " ") {
          s += tabFromTo(col, (hw + c2o - 1) >> 1);
          col = ((hw + c2o - 1) >> 1) + 1;
          if (sep === "|" && nl !== right.endsWith("\n")) sep = nl ? "/" : "\\";
          s += sep;
        }
        if (right != null) {
          nl = nl || right.endsWith("\n");
          if (right[0] !== "\n" && right !== "") {
            s += tabFromTo(col, c2o);
            s += half(right, hw).s;
          }
        }
        if (nl) s += "\n";
        return s;
      };
      let n0 = 0, n1 = 0;
      const common = (l0, l1) => {
        let i0 = n0, i1 = n1;
        if (!o.suppressCommon && (i0 !== l0 || i1 !== l1)) {
          if (o.mergeAssist) out += "i" + (l0 - i0) + "," + (l1 - i1) + "\n";
          if (!o.leftColumn) {
            while (i0 !== l0 && i1 !== l1) out += line1(A[i0++], " ", B[i1++]);
            while (i1 !== l1) out += line1(null, ")", B[i1++]);
          }
          while (i0 !== l0) out += line1(A[i0++], "(", null);
        }
        n0 = l0; n1 = l1;
      };
      for (const h of hunksOf(script, A, B, o, null)) {
        const hi = hunkInfo(h, A, B, o);
        if (!hi.changes) continue;
        let { first0, last0, first1, last1, changes: ch } = hi;
        common(first0, first1);
        if (o.mergeAssist) out += "c" + (last0 - first0 + 1) + "," + (last1 - first1 + 1) + "\n";
        if (ch === 3) {
          let i, j;
          for (i = first0, j = first1; i <= last0 && j <= last1; i++, j++) out += line1(A[i], "|", B[j]);
          ch = (i <= last0 ? 1 : 0) + (j <= last1 ? 2 : 0);
          n0 = first0 = i; n1 = first1 = j;
        }
        if (ch & 2) { let j; for (j = first1; j <= last1; ++j) out += line1(null, ">", B[j]); n1 = j; }
        if (ch & 1) { let i; for (i = first0; i <= last0; ++i) out += line1(A[i], "<", null); n0 = i; }
      }
      common(na, nb);
      return { text: out, changes };
    }
    return { text: out, changes: true };
  }

  /* ---------------------------------------------------------------- */
  /* diff                                                               */
  /* ---------------------------------------------------------------- */
  const DIFF_FLAGS = {
    "--normal": "output a normal diff (the default)",
    "-q": "report only when files differ", "--brief": "report only when files differ",
    "-s": "report when two files are the same", "--report-identical-files": "report when two files are the same",
    "-c": "output 3 lines of copied context", "-C": "output NUM lines of copied context", "--context": "output NUM (default 3) lines of copied context",
    "-u": "output 3 lines of unified context", "-U": "output NUM lines of unified context", "--unified": "output NUM (default 3) lines of unified context",
    "-e": "output an ed script", "--ed": "output an ed script",
    "-n": "output an RCS format diff", "--rcs": "output an RCS format diff",
    "-y": "output in two columns", "--side-by-side": "output in two columns",
    "-W": "output at most NUM (default 130) print columns", "--width": "output at most NUM (default 130) print columns",
    "--left-column": "output only the left column of common lines",
    "--suppress-common-lines": "do not output common lines",
    "-p": "show which C function each change is in", "--show-c-function": "show which C function each change is in",
    "-F": "show the most recent line matching RE", "--show-function-line": "show the most recent line matching RE",
    "--label": "use LABEL instead of file name and timestamp (can be repeated)",
    "-t": "expand tabs to spaces in output", "--expand-tabs": "expand tabs to spaces in output",
    "-T": "make tabs line up by prepending a tab", "--initial-tab": "make tabs line up by prepending a tab",
    "--tabsize": "tab stops every NUM (default 8) print columns",
    "--suppress-blank-empty": "suppress space or tab before empty output lines",
    "-r": "recursively compare any subdirectories found", "--recursive": "recursively compare any subdirectories found",
    "-N": "treat absent files as empty", "--new-file": "treat absent files as empty",
    "--unidirectional-new-file": "treat absent first files as empty",
    "-x": "exclude files that match PAT", "--exclude": "exclude files that match PAT",
    "-X": "exclude files that match any pattern in FILE", "--exclude-from": "exclude files that match any pattern in FILE",
    "-S": "start with FILE when comparing directories", "--starting-file": "start with FILE when comparing directories",
    "--from-file": "compare FILE1 to all operands", "--to-file": "compare all operands to FILE2",
    "-i": "ignore case differences in file contents", "--ignore-case": "ignore case differences in file contents",
    "-E": "ignore changes due to tab expansion", "--ignore-tab-expansion": "ignore changes due to tab expansion",
    "-Z": "ignore white space at line end", "--ignore-trailing-space": "ignore white space at line end",
    "-b": "ignore changes in the amount of white space", "--ignore-space-change": "ignore changes in the amount of white space",
    "-w": "ignore all white space", "--ignore-all-space": "ignore all white space",
    "-B": "ignore changes where lines are all blank", "--ignore-blank-lines": "ignore changes where lines are all blank",
    "-I": "ignore changes where all lines match RE", "--ignore-matching-lines": "ignore changes where all lines match RE",
    "-a": "treat all files as text", "--text": "treat all files as text",
    "--strip-trailing-cr": "strip trailing carriage return on input",
    "-d": "try hard to find a smaller set of changes", "--minimal": "try hard to find a smaller set of changes",
    "--horizon-lines": "keep NUM lines of the common prefix and suffix",
    "--speed-large-files": "assume large files and many scattered small changes",
    "--color": "color output; WHEN is 'never', 'always', or 'auto'",
    "--no-dereference": "don't follow symbolic links",
  };
  const DIFF_SPEC = {
    short: "qscC:uU:enyW:pF:tTrNx:X:S:iEZbwBI:adD:0123456789",
    long: { normal: "normal", brief: "q", "report-identical-files": "s", context: "context::", unified: "unified::", ed: "e", rcs: "n",
      "side-by-side": "y", width: "W:", "left-column": "left-column", "suppress-common-lines": "suppress-common-lines",
      "show-c-function": "p", "show-function-line": "F:", label: "label:", "expand-tabs": "t", "initial-tab": "T", tabsize: "tabsize:",
      "suppress-blank-empty": "suppress-blank-empty", recursive: "r", "new-file": "N", "unidirectional-new-file": "unidirectional-new-file",
      exclude: "x:", "exclude-from": "X:", "starting-file": "S:", "from-file": "from-file:", "to-file": "to-file:", "ignore-case": "i",
      "ignore-file-name-case": "ignore-file-name-case", "no-ignore-file-name-case": "no-ignore-file-name-case",
      "ignore-tab-expansion": "E", "ignore-trailing-space": "Z", "ignore-space-change": "b", "ignore-all-space": "w", "ignore-blank-lines": "B",
      "ignore-matching-lines": "I:", text: "a", "strip-trailing-cr": "strip-trailing-cr", minimal: "d", "horizon-lines": "horizon-lines:",
      "speed-large-files": "speed-large-files", color: "color::", "no-dereference": "no-dereference", "show-c-function-line": "p",
      paginate: "l", "line-format": "line-format:", "ifdef": "D:",
      "old-line-format": "old-line-format:", "new-line-format": "new-line-format:", "unchanged-line-format": "unchanged-line-format:",
      "old-group-format": "old-group-format:", "new-group-format": "new-group-format:", "unchanged-group-format": "unchanged-group-format:",
      "changed-group-format": "changed-group-format:" },
  };
  const DIFF_VERSION = (name) => vt(name, "diffutils", "3.12", "Written by " + ({ diff: "Paul Eggert, Mike Haertel, David Hayes,\nRichard Stallman, and Len Tower.",
    diff3: "Randy Smith.", sdiff: "Thomas Lord.", cmp: "Torbjorn Granlund and David MacKenzie." })[name], { year: "2025" });
  const reFromBRE = (src) => {
    // a basic regular expression for -I / -F: \( \) \{ \} \| are special, ( ) { } | + ? are literal
    let out = "";
    for (let i = 0; i < src.length; i++) {
      const c = src[i];
      if (c === "\\" && i + 1 < src.length) {
        const d = src[++i];
        if ("(){}|+?".indexOf(d) >= 0) out += d; else out += "\\" + d;
      } else if ("(){}|+?".indexOf(c) >= 0) out += "\\" + c;
      else if (c === "[") { const k = src.indexOf("]", i + 2); if (k > 0) { out += src.slice(i, k + 1); i = k; } else out += "\\["; }
      else out += c;
    }
    try { return new RegExp(out); } catch (e) { return new RegExp(G.escapeRegExp(src)); }
  };

  // glibc's complaint about a bad basic regular expression, or null
  function breError(src) {
    let paren = 0, brace = false;
    for (let i = 0; i < src.length; i++) {
      const c = src[i];
      if (c === "\\") {
        const d = src[++i];
        if (d == null) return "Trailing backslash";
        if (d === "(") paren++;
        else if (d === ")") { if (!paren) return "Unmatched ) or \\)"; paren--; }
        else if (d === "{") { if (brace) return "Invalid preceding regular expression"; brace = true; }
        else if (d === "}") { if (!brace) return "Unmatched \\{"; brace = false; }
        continue;
      }
      if (c === "[") {
        let k = i + 1;
        if (src[k] === "^") k++;
        if (src[k] === "]") k++;
        for (; k < src.length && src[k] !== "]"; k++) if (src[k] === "[" && /[:.=]/.test(src[k + 1] || "")) { const e = src.indexOf(src[k + 1] + "]", k + 2); if (e > 0) k = e + 1; }
        if (k >= src.length) return i === src.length - 1 ? "Invalid regular expression" : "Unmatched [, [^, [:, [., or [=";
        i = k;
      }
    }
    if (paren) return "Unmatched ( or \\(";
    if (brace) return "Unmatched \\{";
    return null;
  }
  function diffMain(ctx) {
    const fs = ctx.fs, P = "diff";
    const r = G.getopt(ctx.args, DIFF_SPEC);
    const usageErr = (msg) => { ctx.err(P + ": " + msg + "\n" + P + ": Try 'diff --help' for more information.\n"); return 2; };
    if (r.error) return usageErr(r.error);
    const o = { labels: [], ws: 0, context: 3, style: "normal" };
    const opts = r.opts;
    let ctxSet = null, styleCount = new Set(), digits = "";
    const fmts = {};
    for (const [k, v] of r.order) {
      if (/^[0-9]$/.test(k)) { digits += k; continue; }
      switch (k) {
        case "q": o.brief = true; break;
        case "s": o.reportSame = true; break;
        case "c": o.style = "context"; styleCount.add("c"); break;
        case "C": o.style = "context"; styleCount.add("c"); ctxSet = v; break;
        case "context": o.style = "context"; styleCount.add("c"); if (v !== "") ctxSet = v; break;
        case "u": o.style = "unified"; styleCount.add("u"); break;
        case "U": o.style = "unified"; styleCount.add("u"); ctxSet = v; break;
        case "unified": o.style = "unified"; styleCount.add("u"); if (v !== "") ctxSet = v; break;
        case "e": o.style = "ed"; styleCount.add("e"); break;
        case "n": o.style = "rcs"; styleCount.add("n"); break;
        case "y": o.style = "side"; styleCount.add("y"); break;
        case "normal": o.style = "normal"; styleCount.add("normal"); break;
        case "W": o.width = parseInt(v, 10); if (!(o.width > 0)) return usageErr("invalid width " + quoteL(v)); break;
        case "left-column": o.leftColumn = true; break;
        case "suppress-common-lines": o.suppressCommon = true; break;
        case "p": o.funcRe = /^[A-Za-z$_]/; break;
        case "F": { const e = breError(v); if (e) { ctx.err(P + ": '" + v + "': " + e + "\n"); return 2; } o.funcRe = reFromBRE(v); break; }
        case "label": o.labels.push(v); break;
        case "t": o.expandTabs = true; break;
        case "T": o.initialTab = true; break;
        case "tabsize": o.tabsize = parseInt(v, 10); if (!(o.tabsize > 0)) return usageErr("invalid tabsize " + quoteL(v)); break;
        case "suppress-blank-empty": o.suppressBlankEmpty = true; break;
        case "r": o.recursive = true; break;
        case "N": o.newFile = true; break;
        case "unidirectional-new-file": o.uniNewFile = true; break;
        case "x": (o.exclude = o.exclude || []).push(v); break;
        case "X": try { for (const l of fs.read(v).split("\n")) if (l) (o.exclude = o.exclude || []).push(l); } catch (e) { if (!(e instanceof FsError)) throw e; ctx.err(P + ": " + v + ": " + e.message + "\n"); return 2; } break;
        case "S": o.startFile = v; break;
        case "from-file": o.fromFile = v; break;
        case "to-file": o.toFile = v; break;
        case "i": o.ignoreCase = true; break;
        case "E": o.ws = Math.max(o.ws, 1); break;
        case "Z": o.ws = Math.max(o.ws, 2); break;
        case "b": o.ws = Math.max(o.ws, 3); break;
        case "w": o.ws = 4; break;
        case "B": o.ignoreBlank = true; break;
        case "I": { const e = breError(v); if (e) { ctx.err(P + ": '" + v + "': " + e + "\n"); return 2; } (o.ignoreRe = o.ignoreRe || []).push(reFromBRE(v)); break; }
        case "a": o.text = true; break;
        case "strip-trailing-cr": o.stripCR = true; break;
        case "d": o.minimal = true; break;
        case "horizon-lines": o.horizon = parseInt(v, 10) || 0; break;
        case "color": {
          const w = v === "" ? "auto" : v;
          if (!/^(never|always|auto)$/.test(w)) return usageErr("invalid color " + quoteL(w));
          o.color = w === "always" || (w === "auto" && ctx.tty && false);
          break;
        }
        case "l":
          ctx.err(P + ": the --paginate option is not available in this sandbox\n");
          return 2;
        case "D":
          if (o.ifdefName != null && o.ifdefName !== v) return usageErr("conflicting values for --ifdef options");
          o.ifdefName = v; o.style = "ifdef"; styleCount.add("D");
          break;
        case "line-format": fmts.oldLine = fmts.newLine = fmts.unchangedLine = v; o.style = "ifdef"; styleCount.add("D"); break;
        case "old-line-format": case "new-line-format": case "unchanged-line-format":
        case "old-group-format": case "new-group-format": case "unchanged-group-format": case "changed-group-format":
          fmts[k.replace(/-format$/, "").replace(/-(\w)/g, (x, c) => c.toUpperCase())] = v; o.style = "ifdef"; styleCount.add("D");
          break;
        default: break;
      }
    }
    if (digits) { ctxSet = digits; }
    if (o.style === "ifdef") {
      const N = o.ifdefName;
      o.formats = Object.assign({ oldLine: "%l\n", newLine: "%l\n", unchangedLine: "%l\n",
        oldGroup: N != null ? "#ifndef " + N + "\n%<#endif /* ! " + N + " */\n" : "%<",
        newGroup: N != null ? "#ifdef " + N + "\n%>#endif /* " + N + " */\n" : "%>",
        changedGroup: N != null ? "#ifndef " + N + "\n%<#else /* " + N + " */\n%>#endif /* " + N + " */\n" : "%<%>",
        unchangedGroup: "%=" }, fmts);
    }
    if (styleCount.size > 1 && !(styleCount.size === 2 && styleCount.has("normal") && false)) {
      return usageErr("conflicting output style options");
    }
    if (ctxSet != null) {
      if (!/^\d+$/.test(ctxSet)) return usageErr("invalid context length " + quoteL(ctxSet));
      o.context = parseInt(ctxSet, 10);
    }
    if (o.style !== "unified" && o.style !== "context") o.context = 0;
    if (o.style === "side") o.context = 0;
    // operands
    const rest = r.rest;
    let pairs;
    if (o.fromFile != null || o.toFile != null) {
      if (o.fromFile != null && o.toFile != null) return usageErr("--from-file and --to-file both specified");
      pairs = rest.map((x) => (o.fromFile != null ? [o.fromFile, x] : [x, o.toFile]));
      if (!pairs.length) return 0;
    } else {
      if (rest.length < 2) return usageErr("missing operand after " + quoteL(rest.length ? rest[rest.length - 1] : "diff"));
      if (rest.length > 2) return usageErr("extra operand " + quoteL(rest[2]));
      pairs = [[rest[0], rest[1]]];
    }
    const switchString = (() => {
      // the options as typed, before the operands
      const k = ctx.args.length - rest.length;
      const opArgs = [];
      let left = rest.slice();
      for (const a of ctx.args) { if (left.length && a === left[0] && !opArgs.includes(a)) { left.shift(); continue; } opArgs.push(a); }
      return opArgs.filter((a) => a !== "--").map((a) => " " + G.quotef(a)).join("");
    })();
    let status = 0;
    for (const [a, b] of pairs) status = Math.max(status, diffTop(ctx, a, b, o, switchString));
    return status;
  }
  // Read a file for diff: { name, data, mtime, isDir, missing, error }
  function diffOpen(ctx, name, allowMissing) {
    const fs = ctx.fs;
    if (injected) {
      // zdiff hands diff the uncompressed data of its operands
      for (let i = 0; i < 2; i++) {
        if (!injected.used[i] && injected.names[i] === name && injected.datas[i] != null) {
          injected.used[i] = true;
          return { name, data: injected.datas[i], mtime: ctx.now(), stdin: true };
        }
      }
    }
    if (name === "-") return { name, data: ctx._diffStdin != null ? ctx._diffStdin : (ctx._diffStdin = ctx.stdin), mtime: ctx.now(), stdin: true };
    let n;
    try { n = fs.stat(name); } catch (e) {
      if (!(e instanceof FsError)) throw e;
      if (e.code === "ENOENT" && allowMissing) return { name, data: "", mtime: 0, missing: true };
      return { name, error: e.message };
    }
    if (n.type === "dir") return { name, isDir: true, node: n, mtime: n.mtime };
    let data;
    try { data = fs.read(name); } catch (e) { if (!(e instanceof FsError)) throw e; return { name, error: e.message }; }
    return { name, data, mtime: n.mtime, node: n };
  }
  function diffTop(ctx, a, b, o, sw) {
    const P = "diff";
    let fa = diffOpen(ctx, a, o.newFile || o.uniNewFile), fb = diffOpen(ctx, b, o.newFile);
    if (fa.error || fb.error) {
      if (fa.error) ctx.err(P + ": " + a + ": " + fa.error + "\n");
      if (fb.error) ctx.err(P + ": " + b + ": " + fb.error + "\n");
      return 2;
    }
    if (fa.missing && fb.missing) { ctx.err(P + ": " + a + ": No such file or directory\n" + P + ": " + b + ": No such file or directory\n"); return 2; }
    if (fa.isDir && !fb.isDir && !fb.missing) {
      const nb = joinPath(a, baseName(b));
      fa = diffOpen(ctx, nb, false);
      if (fa.error) { ctx.err(P + ": " + nb + ": " + fa.error + "\n"); return 2; }
      return diffFiles(ctx, fa, fb, o, null);
    }
    if (fb.isDir && !fa.isDir && !fa.missing) {
      const nb = joinPath(b, baseName(a));
      fb = diffOpen(ctx, nb, false);
      if (fb.error) { ctx.err(P + ": " + nb + ": " + fb.error + "\n"); return 2; }
      return diffFiles(ctx, fa, fb, o, null);
    }
    if (fa.isDir || fb.isDir) return diffDirs(ctx, fa, fb, o, sw, true);
    return diffFiles(ctx, fa, fb, o, null);
  }
  function diffFiles(ctx, fa, fb, o, recursiveHeader) {
    if (fa.data == null) fa.data = "";
    if (fb.data == null) fb.data = "";
    const binary = !o.text && (fa.data.indexOf("\0") >= 0 || fb.data.indexOf("\0") >= 0);
    const label0 = o.labels[0] != null ? o.labels[0] : fa.name, label1 = o.labels[1] != null ? o.labels[1] : fb.name;
    if (binary) {
      if (fa.data === fb.data) { if (o.reportSame) ctx.out("Files " + label0 + " and " + label1 + " are identical\n"); return 0; }
      if (recursiveHeader && !o.brief) ctx.out(recursiveHeader + "\n");
      ctx.out((o.brief ? "Files " : "Binary files ") + label0 + " and " + label1 + " differ\n");
      return 1;
    }
    if (o.brief && !(o.ws || o.ignoreCase || o.ignoreBlank || o.ignoreRe || o.stripCR)) {
      if (fa.data === fb.data) { if (o.reportSame) ctx.out("Files " + label0 + " and " + label1 + " are identical\n"); return 0; }
      ctx.out("Files " + label0 + " and " + label1 + " differ\n");
      return 1;
    }
    const A = splitLines(fa.data), B = splitLines(fb.data);
    const res = renderDiff(A, B, o, { files: [fa, fb], recursiveHeader: o.brief ? null : recursiveHeader });
    if (!res.changes) {
      if (o.reportSame) ctx.out("Files " + label0 + " and " + label1 + " are identical\n");
      else if (!o.brief) ctx.out(res.text);
      return 0;
    }
    if (o.brief) { ctx.out("Files " + label0 + " and " + label1 + " differ\n"); return 1; }
    ctx.out(res.text);
    return 1;
  }
  function diffDirs(ctx, fa, fb, o, sw, top) {
    const fs = ctx.fs, P = "diff";
    const list = (f) => {
      if (!f.isDir) return [];
      try { return fs.readdir(f.name); } catch (e) { if (!(e instanceof FsError)) throw e; ctx.err(P + ": " + f.name + ": " + e.message + "\n"); return null; }
    };
    const la = list(fa), lb = list(fb);
    if (la == null || lb == null) return 2;
    const excluded = (n) => (o.exclude || []).some((p) => G.globToRegExp(p).test(n));
    let names = Array.from(new Set(la.concat(lb))).filter((n) => !excluded(n)).sort(G.cmpBytes);
    if (top && o.startFile) names = names.filter((n) => G.cmpBytes(n, o.startFile) >= 0);
    let status = 0;
    const sa = new Set(la), sb = new Set(lb);
    for (const n of names) {
      const pa = joinPath(fa.name, n), pb = joinPath(fb.name, n);
      const ina = sa.has(n), inb = sb.has(n);
      if (!(ina && inb) && !(o.newFile || (o.uniNewFile && inb))) {
        ctx.out("Only in " + (ina ? fa.name : fb.name) + ": " + n + "\n");
        status = Math.max(status, 1);
        continue;
      }
      const xa = ina ? diffOpen(ctx, pa, false) : { name: pa, data: "", mtime: 0, missing: true };
      const xb = inb ? diffOpen(ctx, pb, false) : { name: pb, data: "", mtime: 0, missing: true };
      if (xa.error) { ctx.err(P + ": " + pa + ": " + xa.error + "\n"); status = 2; continue; }
      if (xb.error) { ctx.err(P + ": " + pb + ": " + xb.error + "\n"); status = 2; continue; }
      if ((xa.isDir || xa.missing) && (xb.isDir || xb.missing)) {
        if (o.recursive) status = Math.max(status, diffDirs(ctx, xa, xb, o, sw, false));
        else { ctx.out("Common subdirectories: " + pa + " and " + pb + "\n"); }
        continue;
      }
      if (xa.isDir !== xb.isDir && !xa.missing && !xb.missing) {
        const kind = (x) => (x.isDir ? "directory" : (x.data === "" ? "regular empty file" : "regular file"));
        ctx.out("File " + pa + " is a " + kind(xa) + " while file " + pb + " is a " + kind(xb) + "\n");
        status = Math.max(status, 1);
        continue;
      }
      if (xa.isDir || xb.isDir) {
        // one side missing, the other a directory (with -N): recurse with an empty side
        if (o.recursive) status = Math.max(status, diffDirs(ctx, xa.isDir ? xa : { name: pa, isDir: true, missing: true }, xb.isDir ? xb : { name: pb, isDir: true, missing: true }, o, sw, false));
        continue;
      }
      status = Math.max(status, diffFiles(ctx, xa, xb, o, "diff" + sw + " " + cQuoteName(pa) + " " + cQuoteName(pb)));
    }
    return status;
  }
  G.register("diff", {
    pkg: "diffutils", version: "3.12", summary: "compare files line by line", usage: "diff [OPTION]... FILES", flags: DIFF_FLAGS,
    versionText: DIFF_VERSION("diff"),
    description: ["diff compares two files line by line and prints the changes that turn the first into the second. " +
      "It finds a shortest edit script with Eugene Myers' O(ND) algorithm, as GNU diff does, including GNU's handling of " +
      "lines that match nothing and its shifting of change boundaries, so its hunks are the same as GNU diff's.",
    "Exit status is 0 if the inputs are the same, 1 if they differ, and 2 if there was trouble."],
    examples: [["diff fruit.txt words.txt", "the classic \"normal\" format"], ["diff -u old.txt new.txt > fix.patch", "a unified diff that patch can apply"],
      ["diff -y -W 60 a b", "two columns side by side"], ["diff -r dir1 dir2", "compare two folders"]],
    seeAlso: ["cmp", "diff3", "sdiff", "patch"],
    fn: diffMain,
  });

  /* ---------------------------------------------------------------- */
  /* cmp                                                                */
  /* ---------------------------------------------------------------- */
  const sprintc = (c) => {
    if (c >= 128) { c -= 128; const s = sprintc(c); return "M-" + s; }
    if (c < 32) return "^" + String.fromCharCode(c + 64);
    if (c === 127) return "^?";
    return String.fromCharCode(c);
  };
  function cmpCore(ctx, n0, n1, d0, d1, o) {
    // d0, d1: byte strings (after skips)
    const lim = o.limit != null ? o.limit : Infinity;
    const a = d0.slice(0, lim), b = d1.slice(0, lim);
    const smaller = Math.min(a.length, b.length);
    if (o.mode === "all") {
      let differing = 0;
      const width = String(Math.min(Math.max(a.length, b.length), lim) + (o.skip0 || 0)).length;
      for (let i = 0; i < smaller; i++) {
        const c0 = a.charCodeAt(i), c1 = b.charCodeAt(i);
        if (c0 !== c1) {
          differing = -1;
          if (o.printBytes) ctx.out(pad(i + 1, width) + " " + pad(c0.toString(8), 3) + " " + padR(sprintc(c0), 4) + " " + pad(c1.toString(8), 3) + " " + sprintc(c1) + "\n");
          else ctx.out(pad(i + 1, width) + " " + pad(c0.toString(8), 3) + " " + pad(c1.toString(8), 3) + "\n");
        }
      }
      if (a.length !== b.length) {
        const which = a.length < b.length ? n0 : n1;
        ctx.err("cmp: EOF on " + quoteL(which) + (smaller === 0 ? " which is empty\n" : " after byte " + smaller + "\n"));
        return 1;
      }
      return differing ? 1 : 0;
    }
    let i = 0;
    while (i < smaller && a.charCodeAt(i) === b.charCodeAt(i)) i++;
    if (i < smaller) {
      if (o.mode === "status") return 1;
      let line = 1;
      for (let k = 0; k < i; k++) if (a.charCodeAt(k) === 10) line++;
      if (o.printBytes) {
        const c0 = a.charCodeAt(i), c1 = b.charCodeAt(i);
        ctx.out(n0 + " " + n1 + " differ: byte " + (i + 1) + ", line " + line + " is " + pad(c0.toString(8), 3) + " " + sprintc(c0) + " " + pad(c1.toString(8), 3) + " " + sprintc(c1) + "\n");
      } else ctx.out(n0 + " " + n1 + " differ: byte " + (i + 1) + ", line " + line + "\n");
      return 1;
    }
    if (a.length !== b.length) {
      if (o.mode === "status") return 1;
      let line = 1;
      for (let k = 0; k < smaller; k++) if (a.charCodeAt(k) === 10) line++;
      const atStart = smaller === 0 || a.charCodeAt(smaller - 1) === 10;
      const which = a.length < b.length ? n0 : n1;
      if (smaller === 0) ctx.err("cmp: EOF on " + quoteL(which) + " which is empty\n");
      else ctx.err("cmp: EOF on " + quoteL(which) + " after byte " + smaller + (atStart ? ", line " + (line - 1) : ", in line " + line) + "\n");
      return 1;
    }
    return 0;
  }
  const parseSkip = (s) => {
    const m = /^(\d+)([kKMGbB]?)(i?B?)$/.exec(String(s));
    if (!m) return null;
    const mult = { "": 1, b: 512, B: 1024, k: 1024, K: 1024, M: 1048576, G: 1073741824 }[m[2]];
    return parseInt(m[1], 10) * mult;
  };
  function cmpMain(ctx, opt) {
    const P = "cmp";
    const r = G.getopt(ctx.args, { short: "bci:ln:sv", long: { "print-bytes": "b", "ignore-initial": "i:", verbose: "l", bytes: "n:", quiet: "s", silent: "s" } });
    const usageErr = (msg) => { ctx.err(P + ": " + msg + "\n" + P + ": Try 'cmp --help' for more information.\n"); return 2; };
    if (r.error) return usageErr(r.error);
    const o = { mode: r.opts.s ? "status" : r.opts.l ? "all" : "first", printBytes: !!(r.opts.b || r.opts.c) };
    if (r.opts.l && r.opts.s) return usageErr("options -l and -s are incompatible");
    if (r.opts.n != null) { o.limit = parseSkip(r.opts.n); if (o.limit == null) return usageErr("invalid --bytes value " + quoteL(r.opts.n)); }
    const rest = r.rest;
    if (!rest.length) return usageErr("missing operand after " + quoteL("cmp"));
    if (rest.length > 4) return usageErr("extra operand " + quoteL(rest[4]));
    const names = [rest[0], rest[1] != null ? rest[1] : "-"];
    let skips = [0, 0];
    if (r.opts.i != null) {
      const parts = String(r.opts.i).split(":");
      skips = [parseSkip(parts[0]), parseSkip(parts.length > 1 ? parts[1] : parts[0])];
      if (skips[0] == null || skips[1] == null) return usageErr("invalid --ignore-initial value " + quoteL(r.opts.i));
    }
    for (const k of [2, 3]) {
      if (rest[k] == null) continue;
      skips[k - 2] = parseSkip(rest[k]);
      if (skips[k - 2] == null) return usageErr("invalid --ignore-initial value " + quoteL(rest[k]));
    }
    // the same file at the same offset: equal without reading it (GNU checks this first)
    if (!(opt && opt.data) && names[0] !== "-" && names[1] !== "-" && skips[0] === skips[1]) {
      const s0 = tryStat(ctx.fs, names[0]), s1 = tryStat(ctx.fs, names[1]);
      if (s0 && s0 === s1 && ctx.fs._can(s0, "r")) return 0;
    }
    const datas = [];
    for (const n of names) {
      if (opt && opt.data && opt.data[datas.length] != null) { datas.push(opt.data[datas.length]); continue; }
      if (n === "-") { datas.push(bytesOf(ctx._cmpStdin != null ? ctx._cmpStdin : (ctx._cmpStdin = ctx.stdin))); continue; }
      try {
        const st = ctx.fs.stat(n);
        if (st.type === "dir") { ctx.err(P + ": " + n + ": Is a directory\n"); return 2; }
        datas.push(readBytes(ctx.fs, n));
      } catch (e) { if (!(e instanceof FsError)) throw e; if (o.mode !== "status") ctx.err(P + ": " + n + ": " + e.message + "\n"); return 2; }
    }
    o.skip0 = skips[0];
    return cmpCore(ctx, opt && opt.names ? opt.names[0] : names[0], opt && opt.names ? opt.names[1] : names[1], datas[0].slice(skips[0]), datas[1].slice(skips[1]), o);
  }
  G.register("cmp", {
    pkg: "diffutils", version: "3.12", summary: "compare two files byte by byte", usage: "cmp [OPTION]... FILE1 [FILE2 [SKIP1 [SKIP2]]]",
    flags: { "-b": "print differing bytes", "--print-bytes": "print differing bytes",
      "-i": "skip first SKIP bytes of both inputs (SKIP1:SKIP2 for each)", "--ignore-initial": "skip first SKIP bytes of both inputs (SKIP1:SKIP2 for each)",
      "-l": "output byte numbers and differing byte values", "--verbose": "output byte numbers and differing byte values",
      "-n": "compare at most LIMIT bytes", "--bytes": "compare at most LIMIT bytes",
      "-s": "suppress all normal output", "--quiet": "suppress all normal output", "--silent": "suppress all normal output" },
    versionText: DIFF_VERSION("cmp"),
    description: "cmp compares two files byte by byte and reports the first difference: its byte number and line number. Exit status is 0 if the inputs are the same, 1 if they differ, 2 if there was trouble.",
    examples: [["cmp notes.txt notes.bak", "where do they first differ?"], ["cmp -l a.bin b.bin", "every differing byte, in octal"], ["cmp -s a b && echo same", "only the exit status"]],
    seeAlso: ["diff"],
    fn: (ctx) => cmpMain(ctx),
  });

  /* ---------------------------------------------------------------- */
  /* zdiff, zcmp                                                        */
  /* ---------------------------------------------------------------- */
  function zcompare(ctx, prog) {
    const opts = [], files = [];
    let filesOnly = false;
    const a = ctx.args;
    for (let i = 0; i < a.length; i++) {
      const x = a[i];
      if (!filesOnly && x === "--") { filesOnly = true; continue; }
      if (!filesOnly && /^-[CDFISUWXx]$/.test(x)) { opts.push(x, a[++i]); continue; }
      if (!filesOnly && /^-./.test(x)) { opts.push(x); continue; }
      if (x === "") { ctx.err(ctx.name + ": empty file name\n"); return 2; }
      if (files.length === 2) { ctx.err(ctx.name + ": extra operand '" + x + "'\n"); return 2; }
      files.push(x);
    }
    if (!files.length) { ctx.err(ctx.name + ": missing operand\n"); return 2; }
    const zsuf = /([-.]gz.*|[-.][zZ]|\.t[ga]z)$/;
    let names, datas;
    if (files.length === 1) {
      if (!zsuf.test(files[0])) { ctx.err(ctx.name + ": " + files[0] + ": unknown compressed file extension\n"); return 2; }
      const plain = files[0].replace(/[-.][zZtga]*$/, "");
      const d = zread(ctx, files[0]);
      if (d == null) return 2;
      names = ["-", plain];
      datas = [d, null];
    } else {
      const d0 = zsuf.test(files[0]) || files[0] === "-" ? zread(ctx, files[0]) : null;
      const d1 = zsuf.test(files[1]) || files[1] === "-" ? zread(ctx, files[1]) : null;
      if ((zsuf.test(files[0]) && d0 == null) || (zsuf.test(files[1]) && d1 == null)) return 2;
      if (d0 != null && d1 != null) names = ["/dev/fd/5", "-"];
      else if (d0 != null) names = ["-", files[1]];
      else if (d1 != null) names = [files[0], "-"];
      else names = files.slice();
      datas = [d0, d1];
    }
    // run diff/cmp on the uncompressed data
    const argv = [prog].concat(opts).concat(["--"]).concat(names);
    const sub = Object.assign({}, ctx, { args: argv.slice(1), argv, name: prog, out: ctx.out, err: ctx.err });
    if (prog === "cmp") {
      return cmpMain(sub, { names, data: datas.map((d) => (d == null ? null : bytesOf(d))) });
    }
    const files2 = names.map((n, i) => (datas[i] != null ? textOf(datas[i]) : null));
    sub._diffInject = files2;
    sub.stdin = "";
    return withInjected(names, files2, () => diffMain(sub));
  }
  let injected = null;
  function withInjected(names, datas, fn) {
    const saved = injected;
    injected = { names, datas, used: [false, false] };
    try { return fn(); } finally { injected = saved; }
  }
  G.register("zdiff", {
    pkg: "gzip", version: "1.14", summary: "compare compressed files line by line", usage: "zdiff [OPTION]... FILE1 [FILE2]",
    flags: { "-u": "unified diff (passed to diff)", "-c": "context diff (passed to diff)", "-q": "report only whether they differ (passed to diff)", "-y": "side by side (passed to diff)", "-i": "ignore case (passed to diff)", "-w": "ignore all white space (passed to diff)" },
    versionText: GZ_VERSION("zdiff"),
    description: "zdiff runs diff on the uncompressed contents of FILE1 and FILE2. With one FILE (say notes.txt.gz) it compares it with notes.txt. Every option goes to diff.",
    seeAlso: ["diff", "zcmp", "zcat"],
    fn: (ctx) => zcompare(ctx, "diff"),
  });
  G.register("zcmp", {
    pkg: "gzip", version: "1.14", summary: "compare compressed files byte by byte", usage: "zcmp [OPTION]... FILE1 [FILE2]",
    flags: { "-l": "list every differing byte (passed to cmp)", "-s": "silent (passed to cmp)", "-b": "print differing bytes (passed to cmp)" },
    versionText: GZ_VERSION("zcmp"),
    description: "zcmp runs cmp on the uncompressed contents of FILE1 and FILE2. Every option goes to cmp.",
    seeAlso: ["cmp", "zdiff"],
    fn: (ctx) => zcompare(ctx, "cmp"),
  });

  /* ---------------------------------------------------------------- */
  /* diff3 (GNU diffutils diff3.c)                                      */
  /* ---------------------------------------------------------------- */
  function diff3Main(ctx) {
    const P = "diff3";
    const r = G.getopt(ctx.args, { short: "aAeEiL:mTxX3v", long: { text: "a", "show-all": "A", ed: "e", "show-overlap": "E", label: "L:",
      merge: "m", "initial-tab": "T", "overlap-only": "x", easy_only: "3", "easy-only": "3", "strip-trailing-cr": "strip-trailing-cr", "diff-program": "diff-program:" } });
    const usageErr = (msg) => { ctx.err((msg ? P + ": " + msg + "\n" : "") + P + ": Try 'diff3 --help' for more information.\n"); return 2; };
    if (r.error) return usageErr(r.error);
    if (r.opts.v) { ctx.out(DIFF_VERSION("diff3")); return 0; }
    let showSecond = false, flagging = false, overlapOnly = false, simpleOnly = false, incompat = 0;
    const labels = r.lists.L || [];
    for (const [k] of r.order) {
      if (k === "A") { showSecond = true; flagging = true; incompat |= 1; }
      if (k === "x") { overlapOnly = true; incompat |= 2; }
      if (k === "3") { simpleOnly = true; incompat |= 4; }
      if (k === "X") { overlapOnly = true; incompat |= 8; }   // diffutils 3.12's -X does not bracket (checked against it)
      if (k === "E") { flagging = true; incompat |= 16; }
      if (k === "e") incompat |= 32;
    }
    const merge = !!r.opts.m;
    const edscript = !!incompat && !merge;
    showSecond = showSecond || (!incompat && merge);
    flagging = flagging || (!incompat && merge);
    if ((incompat & (incompat - 1)) || (r.opts.i && merge) || (labels.length > 3) || (labels.length && !flagging)) return usageErr("incompatible options");
    if (r.rest.length !== 3) {
      if (r.rest.length < 3) return usageErr("missing operand after " + quoteL(ctx.args.length ? ctx.args[ctx.args.length - 1] : "diff3"));
      return usageErr("extra operand " + quoteL(r.rest[3]));
    }
    const file = r.rest;
    const tags = [0, 1, 2].map((i) => (labels[i] != null ? labels[i] : file[i]));
    const texts = [];
    let stdinUsed = false;
    {
      // diff3 runs "diff FILE1 COMMON" and "diff FILE0 COMMON"; report as they would
      const common0 = 2 - (edscript || merge ? 1 : 0);
      const order = [[3 - common0 === 1 ? 1 : 2, common0], [0, common0]];
      for (const pair of order) {
        let bad = false;
        for (const k of pair) if (file[k] !== "-" && !tryStat(ctx.fs, file[k])) { ctx.err("diff: " + file[k] + ": No such file or directory\n"); bad = true; }
        if (bad) { ctx.err(P + ": subsidiary program " + quoteL("diff") + " failed (exit status 2)\n"); return 2; }
      }
    }
    for (const f of file) {
      if (f === "-") { texts.push(stdinUsed ? "" : ctx.stdin); stdinUsed = true; continue; }
      try {
        if (ctx.fs.stat(f).type === "dir") { ctx.err(P + ": " + f + ": Is a directory\n"); return 2; }
        texts.push(ctx.fs.read(f));
      } catch (e) { if (!(e instanceof FsError)) throw e; ctx.err(P + ": " + f + ": " + e.message + "\n"); return 2; }
    }
    if (!r.opts.a && texts.some((t) => t.indexOf("\0") >= 0)) { ctx.err(P + ": " + file[texts.findIndex((t) => t.indexOf("\0") >= 0)] + ": binary file\n"); return 2; }
    const L = texts.map(splitLines);
    const common = 2 - (edscript || merge ? 1 : 0);
    const mapping = [0, 3 - common, common];
    const rev = [];
    for (let i = 0; i < 3; i++) rev[mapping[i]] = i;
    const FO = 0, FC = 1, FILEC = 2;
    const twoWay = (Other, Common) => diffScript(Other, Common, { horizon: 100 }).map((c) => ({
      r: [[c.line0 + 1, c.line0 + c.deleted], [c.line1 + 1, c.line1 + c.inserted]],
      l: [Other.slice(c.line0, c.line0 + c.deleted), Common.slice(c.line1, c.line1 + c.inserted)],
    }));
    const C = L[rev[FILEC]];
    const thread1 = twoWay(L[rev[1]], C), thread0 = twoWay(L[rev[0]], C);
    const LOW = (b, f) => b.r[f][0], HIGH = (b, f) => b.r[f][1];
    const threads = [thread0, thread1];
    const cur = [0, 0];
    const blocks = [];
    let last = { r: [[0, 0], [0, 0], [0, 0]], l: [[], [], []] };
    while (cur[0] < thread0.length || cur[1] < thread1.length) {
      const using = [[], []];
      const base = cur[0] >= thread0.length ? 1 : cur[1] >= thread1.length ? 0 : LOW(thread0[cur[0]], FC) > LOW(thread1[cur[1]], FC) ? 1 : 0;
      let hw = base;
      const hwDiff = threads[hw][cur[hw]];
      let hwMark = HIGH(hwDiff, FC);
      using[hw].push(hwDiff);
      cur[hw]++;
      let other = hw ^ 1;
      let otherDiff = threads[other][cur[other]];
      while (otherDiff && LOW(otherDiff, FC) <= hwMark + 1) {
        using[other].push(otherDiff);
        cur[other]++;
        if (hwMark < HIGH(otherDiff, FC)) { hw ^= 1; hwMark = HIGH(otherDiff, FC); }
        other = hw ^ 1;
        otherDiff = threads[other][cur[other]];
      }
      // using_to_diff3_block
      const lowc = LOW(using[base][0], FC);
      const highc = HIGH(using[hw][using[hw].length - 1], FC);
      const low = [], high = [];
      for (let d = 0; d < 2; d++) {
        if (using[d].length) {
          low[d] = lowc - LOW(using[d][0], FC) + LOW(using[d][0], FO);
          const lu = using[d][using[d].length - 1];
          high[d] = highc - HIGH(lu, FC) + HIGH(lu, FO);
        } else {
          low[d] = lowc - HIGH(last, FILEC) + HIGH(last, d);
          high[d] = highc - HIGH(last, FILEC) + HIGH(last, d);
        }
      }
      const blk = { r: [[low[0], high[0]], [low[1], high[1]], [lowc, highc]], l: [[], [], []] };
      for (let d = 0; d < 2; d++) for (const p of using[d]) {
        const off = LOW(p, FC) - lowc;
        p.l[FC].forEach((x, k) => { blk.l[FILEC][off + k] = x; });
      }
      for (let d = 0; d < 2; d++) {
        const u = using[d], lo = low[d], hi = high[d];
        for (let i = 0; i + lo < (u.length ? LOW(u[0], FO) : hi + 1); i++) blk.l[d][i] = blk.l[FILEC][i];
        u.forEach((p, k) => {
          const off = LOW(p, FO) - lo;
          p.l[FO].forEach((x, j) => { blk.l[d][off + j] = x; });
          let linec = HIGH(p, FC) + 1 - lowc;
          const next = u[k + 1];
          for (let i = HIGH(p, FO) + 1 - lo; i < (next ? LOW(next, FO) : hi + 1) - lo; i++) blk.l[d][i] = blk.l[FILEC][linec++];
        });
      }
      if (!using[0].length) blk.type = 1;
      else if (!using[1].length) blk.type = 0;
      else {
        const a = blk.l[0], b = blk.l[1];
        blk.type = a.length === b.length && a.every((x, i) => x === b[i]) ? 2 : "all";
      }
      blocks.push(blk);
      last = blk;
    }
    const num = (b, f) => b.r[f][1] - b.r[f][0] + 1;
    const nl = (s) => (s == null ? "\n" : s);
    if (edscript) {
      // diffutils' output_diff3_edscript: blocks last to first
      let out = "", conflicts = false;
      const dotlines = (b, f) => {
        let lead = false;
        for (let k = 0; k < num(b, f); k++) { const l = nl(b.l[f][k]); if (l[0] === ".") { lead = true; out += "."; } out += l; }
        return lead;
      };
      const undotlines = (lead, start, n) => {
        out += ".\n";
        if (lead) out += (n === 1 ? start : start + "," + (start + n - 1)) + "s/^\\.//\n";
      };
      for (let bi = blocks.length - 1; bi >= 0; bi--) {
        const b = blocks[bi];
        const type = b.type === "all" ? "all" : rev[b.type];
        let conflict;
        if (type === 0) continue;
        if (type === 1) { if (!showSecond) continue; conflict = true; }
        else if (type === 2) { if (overlapOnly) continue; conflict = false; }
        else { if (simpleOnly) continue; conflict = flagging; }
        const low0 = b.r[mapping[0]][0], high0 = b.r[mapping[0]][1];
        if (conflict) {
          conflicts = true;
          out += high0 + "a\n";
          let lead = false;
          if (type === "all") {
            if (showSecond) { out += "||||||| " + tags[1] + "\n"; lead = dotlines(b, mapping[1]); }
            out += "=======\n";
            lead = dotlines(b, mapping[2]) || lead;
          }
          out += ">>>>>>> " + tags[2] + "\n";
          undotlines(lead, high0 + 2, num(b, mapping[1]) + num(b, mapping[2]) + 1);
          out += (low0 - 1) + "a\n<<<<<<< " + (type === "all" ? tags[0] : tags[1]) + "\n";
          lead = false;
          if (type === 1) { lead = dotlines(b, mapping[1]); out += "=======\n"; }
          undotlines(lead, low0 + 1, num(b, mapping[1]));
        } else if (num(b, mapping[2]) === 0) {
          out += (low0 === high0 ? String(low0) : low0 + "," + high0) + "d\n";
        } else {
          out += (high0 - low0 === -1 ? high0 + "a" : high0 === low0 ? high0 + "c" : low0 + "," + high0 + "c") + "\n";
          undotlines(dotlines(b, mapping[2]), low0, num(b, mapping[2]));
        }
      }
      if (r.opts.i) out += "w\nq\n";
      ctx.out(out);
      return conflicts ? 1 : 0;
    }
    if (!merge) {
      let out = "";
      const prefix = r.opts.T ? "\t" : "  ";
      const skew = [2, 3, 1];
      for (const b of blocks) {
        let odd, dontprint, x = "";
        if (b.type === "all") { dontprint = 3; odd = 3; }
        else { odd = rev[b.type]; x = String(odd + 1); dontprint = odd === 0 ? 1 : 0; }
        out += "====" + x + "\n";
        for (let i = 0; i < 3; i = odd === 1 ? skew[i] : i + 1) {
          const rf = mapping[i];
          const lo = b.r[rf][0], hi = b.r[rf][1];
          out += (i + 1) + ":";
          if (lo - hi === 1) out += (lo - 1) + "a\n";
          else if (lo === hi) out += lo + "c\n";
          else out += lo + "," + hi + "c\n";
          if (i === dontprint) continue;
          if (lo <= hi) for (let k = 0; k <= hi - lo; k++) {
            const s = nl(b.l[rf][k]);
            out += prefix + s;
            if (k === hi - lo && !s.endsWith("\n")) out += NO_NL;
          }
        }
      }
      ctx.out(out);
      return 0;
    }
    // merge
    const M = L[0];
    let out = "", linesread = 0, conflicts = false;
    for (const b of blocks) {
      const type = b.type === "all" ? "all" : rev[b.type];
      let fmt2 = "<<<<<<< ", conflict;
      if (type === 0) continue;
      if (type === 1) { if (!showSecond) continue; conflict = true; }
      else if (type === 2) { if (overlapOnly) continue; conflict = false; }
      else { if (simpleOnly) continue; conflict = flagging; fmt2 = "||||||| "; }
      const i0 = b.r[0][0] - linesread - 1;
      for (let k = 0; k < i0; k++) out += M[linesread + k];
      linesread += Math.max(0, i0);
      if (conflict) {
        conflicts = true;
        if (type === "all") {
          out += "<<<<<<< " + tags[0] + "\n";
          for (let k = 0; k < num(b, mapping[0]); k++) out += nl(b.l[mapping[0]][k]);
        }
        if (showSecond) {
          out += fmt2 + tags[1] + "\n";
          for (let k = 0; k < num(b, mapping[1]); k++) out += nl(b.l[mapping[1]][k]);
        }
        out += "=======\n";
      }
      for (let k = 0; k < num(b, mapping[2]); k++) out += nl(b.l[mapping[2]][k]);
      if (conflict) out += ">>>>>>> " + tags[2] + "\n";
      linesread += num(b, 0);
    }
    for (let k = linesread; k < M.length; k++) out += M[k];
    ctx.out(out);
    return conflicts ? 1 : 0;
  }
  G.register("diff3", {
    pkg: "diffutils", version: "3.12", summary: "compare three files line by line", usage: "diff3 [OPTION]... MYFILE OLDFILE YOURFILE",
    flags: { "-a": "treat all files as text", "--text": "treat all files as text",
      "-A": "output all changes, bracketing conflicts", "--show-all": "output all changes, bracketing conflicts",
      "-E": "like -e, but bracket conflicts", "--show-overlap": "like -e, but bracket conflicts",
      "-3": "like -e, but incorporate only nonoverlapping changes", "--easy-only": "like -e, but incorporate only nonoverlapping changes",
      "-x": "like -e, but incorporate only overlapping changes", "--overlap-only": "like -e, but incorporate only overlapping changes",
      "-X": "like -x, but bracket conflicts",
      "-m": "output actual merged file, according to -A if no other options are given", "--merge": "output actual merged file, according to -A if no other options are given",
      "-L": "use LABEL instead of file name (can be repeated up to three times)", "--label": "use LABEL instead of file name (can be repeated up to three times)",
      "-T": "make tabs line up by prepending a tab", "--initial-tab": "make tabs line up by prepending a tab",
      "--strip-trailing-cr": "strip trailing carriage return on input" },
    versionText: DIFF_VERSION("diff3"),
    description: ["diff3 compares three versions of a file: MYFILE (your changes), OLDFILE (the common ancestor) and YOURFILE (someone else's changes). " +
      "Each block of differences starts with ==== (all three differ) or ====N (only file N differs).",
    "With -m it writes the merged file: changes from both sides are combined, and where both sides changed the same lines it writes " +
      "a conflict between <<<<<<<, ||||||| , ======= and >>>>>>> markers. Exit status 1 means there were conflicts."],
    examples: [["diff3 mine.txt base.txt yours.txt", "show the three-way differences"], ["diff3 -m mine.txt base.txt yours.txt > merged.txt", "merge, marking conflicts"]],
    seeAlso: ["diff", "patch"],
    fn: diff3Main,
  });

  /* ---------------------------------------------------------------- */
  /* sdiff                                                              */
  /* ---------------------------------------------------------------- */
  G.register("sdiff", {
    pkg: "diffutils", version: "3.12", summary: "side-by-side merge of file differences", usage: "sdiff [OPTION]... FILE1 FILE2",
    flags: { "-o": "operate interactively, sending output to FILE (not available in this sandbox)", "--output": "operate interactively, sending output to FILE (not available in this sandbox)",
      "-i": "consider upper- and lower-case to be the same", "--ignore-case": "consider upper- and lower-case to be the same",
      "-E": "ignore changes due to tab expansion", "--ignore-tab-expansion": "ignore changes due to tab expansion",
      "-Z": "ignore white space at line end", "--ignore-trailing-space": "ignore white space at line end",
      "-b": "ignore changes in the amount of white space", "--ignore-space-change": "ignore changes in the amount of white space",
      "-W": "ignore all white space", "--ignore-all-space": "ignore all white space",
      "-B": "ignore changes whose lines are all blank", "--ignore-blank-lines": "ignore changes whose lines are all blank",
      "-I": "ignore changes all whose lines match RE", "--ignore-matching-lines": "ignore changes all whose lines match RE",
      "--strip-trailing-cr": "strip trailing carriage return on input", "-a": "treat all files as text", "--text": "treat all files as text",
      "-w": "output at most NUM (default 130) print columns", "--width": "output at most NUM (default 130) print columns",
      "-l": "output only the left column of common lines", "--left-column": "output only the left column of common lines",
      "-s": "do not output common lines", "--suppress-common-lines": "do not output common lines",
      "-t": "expand tabs to spaces in output", "--expand-tabs": "expand tabs to spaces in output",
      "--tabsize": "tab stops at every NUM (default 8) print columns",
      "-d": "try hard to find a smaller set of changes", "--minimal": "try hard to find a smaller set of changes",
      "-H": "assume large files, many scattered small changes", "--speed-large-files": "assume large files, many scattered small changes" },
    versionText: DIFF_VERSION("sdiff"),
    description: "sdiff shows two files side by side: | marks lines that differ, < lines only in FILE1 and > lines only in FILE2. It is the same output as diff -y.",
    examples: [["sdiff -w 60 fruit.txt fruit2.txt", "60 columns wide"], ["sdiff -s a b", "only the lines that differ"]],
    seeAlso: ["diff"],
    fn(ctx) {
      const P = "sdiff";
      const r = G.getopt(ctx.args, { short: "o:iEZbWBI:aw:lstdHv", long: { output: "o:", "ignore-case": "i", "ignore-tab-expansion": "E",
        "ignore-trailing-space": "Z", "ignore-space-change": "b", "ignore-all-space": "W", "ignore-blank-lines": "B", "ignore-matching-lines": "I:",
        "strip-trailing-cr": "strip-trailing-cr", text: "a", width: "w:", "left-column": "l", "suppress-common-lines": "s", "expand-tabs": "t",
        tabsize: "tabsize:", minimal: "d", "speed-large-files": "H", "diff-program": "diff-program:" } });
      const usageErr = (msg) => { ctx.err((msg ? P + ": " + msg + "\n" : "") + P + ": Try 'sdiff --help' for more information.\n"); return 2; };
      if (r.error) return usageErr(r.error);
      if (r.opts.v) { ctx.out(DIFF_VERSION("sdiff")); return 0; }
      if (r.opts.o != null) { ctx.err(P + ": interactive merging (-o) is not available in this sandbox\n"); return 2; }
      if (r.rest.length !== 2) {
        if (r.rest.length < 2) return usageErr("missing operand after " + quoteL(ctx.args.length ? ctx.args[ctx.args.length - 1] : "sdiff"));
        return usageErr("extra operand " + quoteL(r.rest[2]));
      }
      const o = { labels: [], ws: 0, context: 0, style: "side" };
      for (const [k, v] of r.order) {
        if (k === "i") o.ignoreCase = true;
        if (k === "E") o.ws = Math.max(o.ws, 1);
        if (k === "Z") o.ws = Math.max(o.ws, 2);
        if (k === "b") o.ws = Math.max(o.ws, 3);
        if (k === "W") o.ws = 4;
        if (k === "B") o.ignoreBlank = true;
        if (k === "I") (o.ignoreRe = o.ignoreRe || []).push(reFromBRE(v));
        if (k === "strip-trailing-cr") o.stripCR = true;
        if (k === "a") o.text = true;
        if (k === "w") { o.width = parseInt(v, 10); if (!/^\d+$/.test(v) || !(o.width > 0)) { ctx.err("diff: invalid width " + quoteL(v) + "\ndiff: Try 'diff --help' for more information.\n"); return 2; } }
        if (k === "l") o.leftColumn = true;
        if (k === "s") o.suppressCommon = true;
        if (k === "t") o.expandTabs = true;
        if (k === "d") o.minimal = true;
      }
      return diffTop(ctx, r.rest[0], r.rest[1], o, "");
    },
  });

  /* ---------------------------------------------------------------- */
  /* wdiff                                                              */
  /* ---------------------------------------------------------------- */
  G.register("wdiff", {
    pkg: "wdiff", version: "1.2.3", summary: "display word differences between text files", usage: "wdiff [OPTION]... FILE1 FILE2",
    flags: { "-1": "suppress deleted words", "--no-deleted": "suppress deleted words", "-2": "suppress inserted words", "--no-inserted": "suppress inserted words",
      "-3": "suppress common words", "--no-common": "suppress common words", "-i": "fold character case while comparing", "--ignore-case": "fold character case while comparing",
      "-s": "say how many words deleted, inserted etc.", "--statistics": "say how many words deleted, inserted etc.",
      "-w": "string to mark beginning of delete region", "--start-delete": "string to mark beginning of delete region",
      "-x": "string to mark end of delete region", "--end-delete": "string to mark end of delete region",
      "-y": "string to mark beginning of insert region", "--start-insert": "string to mark beginning of insert region",
      "-z": "string to mark end of insert region", "--end-insert": "string to mark end of insert region" },
    versionText: "wdiff (GNU wdiff) 1.2.3\nCopyright (C) 2014 Free Software Foundation, Inc.\nLicense GPLv3+: GNU GPL version 3 or later <http://gnu.org/licenses/gpl.html>.\nThis is free software: you are free to change and redistribute it.\nThere is NO WARRANTY, to the extent permitted by law.\n\nWritten by Franc,ois Pinard <pinard@iro.umontreal.ca>.\n",
    description: "wdiff compares two files word by word. Deleted words are shown as [-like this-] and inserted words as {+like this+}; the rest is printed from the second file.",
    examples: [["wdiff old.txt new.txt", "word-level differences"], ["wdiff -3 old.txt new.txt", "only the changes"]],
    seeAlso: ["diff"],
    fn(ctx) {
      const P = "wdiff";
      const r = G.getopt(ctx.args, { short: "123isw:x:y:z:", long: { "no-deleted": "1", "no-inserted": "2", "no-common": "3", "ignore-case": "i",
        statistics: "s", "start-delete": "w:", "end-delete": "x:", "start-insert": "y:", "end-insert": "z:" } });
      if (r.error) { ctx.err(P + ": " + r.error + "\nTry `" + P + " --help' for more information.\n"); return 2; }
      const o = r.opts;
      if (r.rest.length !== 2) { ctx.err(P + ": " + (r.rest.length < 2 ? "missing file arguments" : "too many file arguments") + "\nTry `" + P + " --help' for more information.\n"); return 2; }
      const texts = [];
      for (const f of r.rest) {
        try { texts.push(f === "-" ? ctx.stdin : ctx.fs.read(f)); } catch (e) { if (!(e instanceof FsError)) throw e; ctx.err(P + ": " + f + ": " + e.message + "\n"); return 2; }
      }
      // words and the whitespace before each one
      const tok = (text) => {
        const words = [];
        const re = /(\s*)(\S+)/g;
        let m, end = 0;
        while ((m = re.exec(text))) { words.push({ ws: m[1], w: m[2] }); end = re.lastIndex; }
        return { words, tail: text.slice(end) };
      };
      const A = tok(texts[0]), B = tok(texts[1]);
      const key = (w) => (o.i ? w.toLowerCase() : w) + "\n";
      const script = diffScript(A.words.map((x) => key(x.w)), B.words.map((x) => key(x.w)), {});
      const sd = o.w != null ? o.w : "[-", ed = o.x != null ? o.x : "-]", si = o.y != null ? o.y : "{+", ei = o.z != null ? o.z : "+}";
      const noDel = !!o["1"], noIns = !!o["2"], noCommon = !!o["3"];
      const fromA = noIns && !noDel;          // common text is copied from the file that is shown
      const SEP = "=".repeat(70) + "\n";
      const join = (arr, from, to) => arr.slice(from, to).map((x, k) => (k ? x.ws : "") + x.w).join("");
      let out = "", ia = 0, ib = 0;
      let common = 0, del = 0, ins = 0, chA = 0, chB = 0;
      const segmented = noCommon || (noDel && noIns);
      if (noCommon) out += "\n" + SEP;
      const commonRun = (toA, toB) => {
        let t = "";
        while (ia < toA) { const src = fromA ? A.words[ia] : B.words[ib]; t += src.ws + src.w; ia++; ib++; common++; }
        return t;
      };
      for (const c of script) {
        const ct = commonRun(c.line0, c.line1);
        if (!noCommon) out += ct;
        if (segmented && !noCommon && ct) out += "\n" + SEP;
        let h = "";
        if (c.deleted && !noDel) h += A.words[c.line0].ws + sd + join(A.words, c.line0, c.line0 + c.deleted) + ed;
        if (c.inserted && !noIns) h += B.words[c.line1].ws + si + join(B.words, c.line1, c.line1 + c.inserted) + ei;
        if (!c.deleted && !c.inserted) { /* nothing */ }
        if (noCommon) { if (h) out += h + "\n" + SEP; }
        else out += h;
        if (c.deleted && c.inserted) { chA += c.deleted; chB += c.inserted; } else { del += c.deleted; ins += c.inserted; }
        ia = c.line0 + c.deleted; ib = c.line1 + c.inserted;
      }
      const ct = commonRun(A.words.length, B.words.length);
      if (!noCommon) out += ct;
      if (!noCommon) out += fromA ? A.tail : B.tail;
      if (segmented && !noCommon && ct) out += "\n" + SEP;
      ctx.out(out);
      if (o.s) {
        const na = A.words.length, nb = B.words.length;
        const pc = (n, d) => (d ? Math.floor((100 * n + d / 2) / d) : 0) + "%";
        ctx.out(r.rest[0] + ": " + na + " words  " + common + " " + pc(common, na) + " common  " + del + " " + pc(del, na) + " deleted  " + chA + " " + pc(chA, na) + " changed\n" +
          r.rest[1] + ": " + nb + " words  " + common + " " + pc(common, nb) + " common  " + ins + " " + pc(ins, nb) + " inserted  " + chB + " " + pc(chB, nb) + " changed\n");
      }
      return script.length ? 1 : 0;
    },
  });

  /* ---------------------------------------------------------------- */
  /* patch (GNU patch 2.8)                                              */
  /* ---------------------------------------------------------------- */
  // Parse a patch into file sections: [{ type: "unified"|"context"|"normal", oldName, newName, oldHdr, newHdr, hunks, startLine }]
  // Each hunk: { first, newfirst, lines: [{ c: ' '|'-'|'+', t }], ptrn, repl, prefix, suffix, noNlOld, noNlNew }
  function parsePatch(text) {
    const lines = splitLines(text);
    const out = [];
    let i = 0;
    const timeSplit = (s) => {
      s = s.replace(/\n$/, "");
      const t = s.indexOf("\t");
      let name = t >= 0 ? s.slice(0, t) : s;
      let time = t >= 0 ? s.slice(t) : "";
      if (t < 0) { const m = /^(\S+)(\s+\d{4}-\d\d-\d\d \d\d:\d\d:\d\d.*)$/.exec(s); if (m) { name = m[1]; time = m[2]; } }
      if (/^".*"$/.test(name)) name = name.slice(1, -1).replace(/\\(.)/g, "$1");
      return { name, time };
    };
    let pendingIndex = null, prevEnd = 0;
    while (i < lines.length) {
      if (out.length && out[out.length - 1].end == null) { out[out.length - 1].end = i; prevEnd = i; }
      const l = lines[i];
      if (/^Index: /.test(l)) { pendingIndex = l.slice(7).replace(/\n$/, "").trim(); i++; continue; }
      if (/^--- /.test(l) && i + 2 <= lines.length && /^\+\+\+ /.test(lines[i + 1] || "") && /^@@ -/.test(lines[i + 2] || "")) {
        const sec = { type: "unified", hunks: [], startLine: i + 3, lead: lines.slice(prevEnd, i + 2), index: pendingIndex };
        pendingIndex = null;
        const a = timeSplit(l.slice(4)), b = timeSplit(lines[i + 1].slice(4));
        sec.oldName = a.name; sec.oldTime = a.time; sec.newName = b.name; sec.newTime = b.time;
        i += 2;
        while (i < lines.length && /^@@ -/.test(lines[i])) {
          const m = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@(.*)$/.exec(lines[i].replace(/\n$/, ""));
          if (!m) break;
          const h = { lines: [], fn: m[5] || "" };
          const os = +m[1], ol = m[2] != null ? +m[2] : 1, ns = +m[3], nl2 = m[4] != null ? +m[4] : 1;
          h.first = ol === 0 ? os + 1 : os;
          h.newfirst = nl2 === 0 ? ns + 1 : ns;
          i++;
          // GNU patch's another_hunk(): counts must match, missing trailing lines are taken
          // as chopped blank context lines, and a hunk must change something
          // (slot 0 holds the "***" line and slot 1 + ol the "---" line, as in pch.c)
          let fillsrc = 1, filldst = 2 + ol, lastNo = i, lastBuf = lines[i - 1], context = 0, prefixContext = -1;
          const pEnd = 1 + ol + nl2, pMax = ol + nl2 + 1;
          const bad = (no, buf) => { sec.hunks.push({ malformed: "malformed patch at line " + no + ": " + buf.replace(/\n?$/, "\n") }); return true; };
          let broken = false;
          while (fillsrc <= ol || filldst <= pEnd) {
            let x;
            if (i < lines.length) { x = lines[i++]; lastNo = i; }
            else if (pMax - filldst < 3) x = " \n";
            else { sec.hunks.push({ malformed: "unexpected end of file in patch" }); broken = true; break; }
            lastBuf = x;
            if (x[0] === "\\") { if (h.lines.length) h.lines[h.lines.length - 1].nonl = true; continue; }
            let c = x[0], t = x.slice(1);
            if (c === "\t" || c === "\n") { c = " "; t = x; }
            if (c === "=") c = " ";
            if (c === "-") { if (fillsrc > ol) { broken = bad(lastNo, x); break; } fillsrc++; }
            else if (c === " ") {
              if (fillsrc > ol || filldst > pEnd) { broken = bad(lastNo, x); break; }
              fillsrc++; filldst++; context++;
            } else if (c === "+") { if (filldst > pEnd) { broken = bad(lastNo, x); break; } filldst++; }
            else { broken = bad(lastNo, x); break; }
            if (c !== " ") { if (prefixContext < 0) prefixContext = context; context = 0; }
            h.lines.push({ c, t });
          }
          if (!broken && prefixContext < 0) broken = bad(lastNo, lastBuf);
          if (broken) { out.push(sec); return out; }
          while (i < lines.length && /^\\/.test(lines[i])) { if (h.lines.length) h.lines[h.lines.length - 1].nonl = true; i++; }
          finishHunk(h);
          sec.hunks.push(h);
        }
        out.push(sec);
        continue;
      }
      if (/^\*\*\* /.test(l) && /^--- /.test(lines[i + 1] || "") && /^\*{15}/.test(lines[i + 2] || "")) {
        const sec = { type: "context", hunks: [], startLine: i + 3, lead: lines.slice(prevEnd, i + 2), index: pendingIndex };
        pendingIndex = null;
        const a = timeSplit(l.slice(4)), b = timeSplit(lines[i + 1].slice(4));
        sec.oldName = a.name; sec.oldTime = a.time; sec.newName = b.name; sec.newTime = b.time;
        i += 2;
        while (i < lines.length && /^\*{15}/.test(lines[i])) {
          i++;
          const mo = /^\*\*\* (\d+)(?:,(\d+))? \*\*\*\*/.exec(lines[i] || "");
          if (!mo) break;
          i++;
          const oldL = [], newL = [];
          while (i < lines.length && /^[ !+-] |^\\/.test(lines[i])) {
            if (lines[i][0] === "\\") { if (oldL.length) oldL[oldL.length - 1].nonl = true; i++; continue; }
            oldL.push({ c: lines[i][0], t: lines[i].slice(2) }); i++;
          }
          const mn = /^--- (\d+)(?:,(\d+))? ----/.exec(lines[i] || "");
          if (!mn) break;
          i++;
          while (i < lines.length && /^[ !+-] |^\\/.test(lines[i])) {
            if (lines[i][0] === "\\") { if (newL.length) newL[newL.length - 1].nonl = true; i++; continue; }
            newL.push({ c: lines[i][0], t: lines[i].slice(2) }); i++;
          }
          const os = +mo[1], oe = mo[2] != null ? +mo[2] : os, ns = +mn[1], ne = mn[2] != null ? +mn[2] : ns;
          // rebuild as a unified-style line list
          const h = { lines: [], fn: "" };
          const oldCount = os === 0 && oe === 0 ? 0 : oe - os + 1;
          const newCount = ns === 0 && ne === 0 ? 0 : ne - ns + 1;
          const O = oldL.length ? oldL : null, N = newL.length ? newL : null;
          if (!O && N) { for (const x of N) h.lines.push({ c: x.c === "+" ? "+" : " ", t: x.t, nonl: x.nonl }); }
          else if (O && !N) { for (const x of O) h.lines.push({ c: x.c === "-" ? "-" : " ", t: x.t, nonl: x.nonl }); }
          else if (O && N) {
            let a = 0, b = 0;
            while (a < O.length || b < N.length) {
              if (a < O.length && O[a].c === "-") { h.lines.push({ c: "-", t: O[a].t, nonl: O[a].nonl }); a++; continue; }
              if (b < N.length && N[b].c === "+") { h.lines.push({ c: "+", t: N[b].t, nonl: N[b].nonl }); b++; continue; }
              if (a < O.length && O[a].c === "!") {
                while (a < O.length && O[a].c === "!") { h.lines.push({ c: "-", t: O[a].t, nonl: O[a].nonl }); a++; }
                while (b < N.length && N[b].c === "!") { h.lines.push({ c: "+", t: N[b].t, nonl: N[b].nonl }); b++; }
                continue;
              }
              if (a < O.length && b < N.length) { h.lines.push({ c: " ", t: N[b].t, nonl: N[b].nonl }); a++; b++; continue; }
              if (a < O.length) { h.lines.push({ c: " ", t: O[a].t }); a++; } else { h.lines.push({ c: " ", t: N[b].t }); b++; }
            }
          }
          h.first = oldCount === 0 ? os + 1 : os;
          h.newfirst = newCount === 0 ? ns + 1 : ns;
          finishHunk(h);
          sec.hunks.push(h);
        }
        out.push(sec);
        continue;
      }
      if (/^\d+(,\d+)?[acd]\d+(,\d+)?\n?$/.test(l)) {
        const sec = { type: "normal", hunks: [], startLine: i + 1, lead: lines.slice(prevEnd, i), index: pendingIndex };
        pendingIndex = null;
        while (i < lines.length) {
          const m = /^(\d+)(?:,(\d+))?([acd])(\d+)(?:,(\d+))?\n?$/.exec(lines[i]);
          if (!m) break;
          i++;
          const h = { lines: [], fn: "" };
          const o1 = +m[1], o2 = m[2] != null ? +m[2] : o1, n1 = +m[4], n2 = m[5] != null ? +m[5] : n1;
          if (m[3] !== "a") { for (let k = o1; k <= o2 && i < lines.length; k++) { if (!/^< /.test(lines[i])) break; h.lines.push({ c: "-", t: lines[i].slice(2) }); i++; if (/^\\/.test(lines[i] || "")) { h.lines[h.lines.length - 1].nonl = true; i++; } } }
          if (m[3] === "c") { if (/^---\n?$/.test(lines[i] || "")) i++; }
          if (m[3] !== "d") { for (let k = n1; k <= n2 && i < lines.length; k++) { if (!/^> /.test(lines[i])) break; h.lines.push({ c: "+", t: lines[i].slice(2) }); i++; if (/^\\/.test(lines[i] || "")) { h.lines[h.lines.length - 1].nonl = true; i++; } } }
          h.first = m[3] === "a" ? o1 + 1 : o1;
          h.newfirst = m[3] === "d" ? n1 + 1 : n1;
          finishHunk(h);
          sec.hunks.push(h);
        }
        out.push(sec);
        continue;
      }
      i++;
    }
    return out;
  }
  // patch -l: runs of blanks match runs of blanks (GNU patch's similar())
  function similarWs(a, b) {
    a = a.replace(/\n$/, ""); b = b.replace(/\n$/, "");
    let i = 0, j = 0;
    const blank = (c) => c === " " || c === "\t";
    for (;;) {
      if (j >= b.length || blank(b[j])) {
        while (j < b.length && blank(b[j])) j++;
        if (i < a.length) {
          if (!blank(a[i])) return false;
          do i++; while (i < a.length && blank(a[i]));
        }
        if (i >= a.length || j >= b.length) return (a.length - i) === (b.length - j);
      } else if (i >= a.length || a[i++] !== b[j++]) return false;
    }
  }
  function finishHunk(h) {
    for (const x of h.lines) if (x.nonl) x.t = x.t.replace(/\n$/, "");
    h.ptrn = h.lines.filter((x) => x.c !== "+");
    h.repl = h.lines.filter((x) => x.c !== "-");
    let p = 0;
    while (p < h.ptrn.length && h.ptrn[p].c === " ") p++;
    let s = 0;
    while (s < h.ptrn.length - p && h.ptrn[h.ptrn.length - 1 - s].c === " ") s++;
    h.prefix = p; h.suffix = s;
  }
  function reverseHunk(h) {
    const r = { lines: h.lines.map((x) => ({ c: x.c === "-" ? "+" : x.c === "+" ? "-" : " ", t: x.t, nonl: x.nonl })), fn: h.fn, first: h.newfirst, newfirst: h.first };
    // keep '-' before '+' within each change run
    const out = [];
    let k = 0;
    while (k < r.lines.length) {
      if (r.lines[k].c === " ") { out.push(r.lines[k++]); continue; }
      const minus = [], plus = [];
      while (k < r.lines.length && r.lines[k].c !== " ") { (r.lines[k].c === "-" ? minus : plus).push(r.lines[k]); k++; }
      out.push(...minus, ...plus);
    }
    r.lines = out;
    finishHunk(r);
    return r;
  }
  const PATCH_FLAGS = {
    "-p": "strip NUM leading components from file names", "--strip": "strip NUM leading components from file names",
    "-R": "assume patches were created with old and new files swapped", "--reverse": "assume patches were created with old and new files swapped",
    "-N": "ignore patches that seem to be reversed or already applied", "--forward": "ignore patches that seem to be reversed or already applied",
    "-i": "read patch from PATCHFILE instead of stdin", "--input": "read patch from PATCHFILE instead of stdin",
    "-o": "output patched files to FILE", "--output": "output patched files to FILE",
    "-r": "output rejects to FILE", "--reject-file": "output rejects to FILE",
    "-b": "back up the original contents of each file", "--backup": "back up the original contents of each file",
    "-z": "append SUFFIX to backup file names (default .orig)", "--suffix": "append SUFFIX to backup file names (default .orig)",
    "--no-backup-if-mismatch": "back up mismatches only if otherwise requested",
    "--dry-run": "do not actually change any files; just print what would happen",
    "-F": "set the fuzz factor to LINES for inexact matching", "--fuzz": "set the fuzz factor to LINES for inexact matching",
    "-l": "ignore white space changes between patch and input", "--ignore-whitespace": "ignore white space changes between patch and input",
    "-s": "work silently unless an error occurs", "--silent": "work silently unless an error occurs", "--quiet": "work silently unless an error occurs",
    "--verbose": "output extra information about the work being done",
    "-t": "ask no questions", "--batch": "ask no questions",
    "-f": "like -t, but ignore bad-Prereq patches, and assume unreversed", "--force": "like -t, but ignore bad-Prereq patches, and assume unreversed",
    "-E": "remove output files that are empty after patching", "--remove-empty-files": "remove output files that are empty after patching",
    "-d": "change the working directory to DIR first", "--directory": "change the working directory to DIR first",
    "-u": "interpret the patch as a unified diff", "--unified": "interpret the patch as a unified diff",
    "-c": "interpret the patch as a context difference", "--context": "interpret the patch as a context difference",
    "-n": "interpret the patch as a normal difference", "--normal": "interpret the patch as a normal difference",
  };
  const PATCH_VERSION = "GNU patch 2.8.1\nCopyright 1989-2026 Free Software Foundation, Inc.\nCopyright 1984-1988 Larry Wall\n\n" +
    "License GPLv3+: GNU GPL version 3 or later <http://gnu.org/licenses/gpl.html>.\nThis is free software: you are free to change and redistribute it.\n" +
    "There is NO WARRANTY, to the extent permitted by law.\n\nWritten by Larry Wall and Paul Eggert\n";
  function patchMain(ctx) {
    const fs = ctx.fs, P = "patch";
    const r = G.getopt(ctx.args, { short: "p:RNi:o:r:bz:F:lstfEd:ucnBv", long: { strip: "p:", reverse: "R", forward: "N", input: "i:", output: "o:",
      "reject-file": "r:", backup: "b", suffix: "z:", "no-backup-if-mismatch": "nobim", "backup-if-mismatch": "bim", "dry-run": "dry", fuzz: "F:",
      "ignore-whitespace": "l", silent: "s", quiet: "s", verbose: "verbose", batch: "t", force: "f", "remove-empty-files": "E", directory: "d:",
      unified: "u", context: "c", normal: "n", "posix": "posix", "version": "v" } });
    if (r.error) { ctx.err(P + ": " + r.error + "\n" + P + ": Try '" + P + " --help' for more information.\n"); return 2; }
    const o = r.opts;
    if (o.v) { ctx.out(PATCH_VERSION); return 0; }
    let strip = -1;
    if (o.p != null) {
      if (!/^\d+$/.test(o.p)) { ctx.err(P + ": **** strip count " + o.p + " is not a number\n"); return 2; }
      strip = +o.p;
    }
    const dry = !!o.dry, silent = !!o.s, reverseOpt = !!o.R, force = !!o.f, batch = !!(o.t || o.f);
    const maxfuzz = o.F != null ? +o.F : 2;
    const suffix = o.z != null ? o.z : ".orig";
    let out = "";
    const say = (s) => { out += s; };
    // with -o -, the patched text goes to standard output and the messages to standard error
    const flushOut = () => { if (out) { if (o.o === "-") ctx.err(out); else ctx.out(out); out = ""; } };
    let ptext;
    const pfile = o.i != null ? o.i : r.rest[1];
    if (pfile != null && pfile !== "-") {
      try { ptext = fs.read(pfile); } catch (e) { if (!(e instanceof FsError)) throw e; ctx.err(P + ": **** Can't open patch file " + pfile + " : " + e.message + "\n"); return 2; }
    } else ptext = ctx.stdin;
    const base = o.d != null ? o.d : null;
    if (base != null && !fs.isDir(base)) { ctx.err(P + ": **** Can't change to directory " + base + " : No such file or directory\n"); return 2; }
    const at = (p) => (base != null && p[0] !== "/" ? joinPath(base, p) : p);
    const sections = parsePatch(ptext);
    if (!sections.length) {
      if (ptext.length) { ctx.err(P + ": **** Only garbage was found in the patch input.\n"); return 2; }
      return 0;
    }
    const stripName = (n) => {
      if (n == null || n === "/dev/null") return null;
      const parts = n.replace(/\/{2,}/g, "/");
      if (strip < 0) { const b = parts.split("/").filter(Boolean); return b.length ? b[b.length - 1] : null; }
      const comps = parts.split("/");
      let s = strip, k = 0;
      if (s === 0) return parts;
      for (let j = 0; j < parts.length; j++) if (parts[j] === "/") { s--; if (s === 0) { k = j + 1; break; } }
      if (s > 0) return null;
      return parts.slice(k) || null;
    };
    let status = 0;
    for (const sec of sections) {
      let reverse = reverseOpt;
      let hunks = sec.hunks.map((h) => (reverse ? reverseHunk(h) : h));
      const nonexistentOld = sec.oldName === "/dev/null" || /\t1970-01-01 00:00:00(\.0+)? \+0000/.test(sec.oldTime || "");
      const nonexistentNew = sec.newName === "/dev/null" || /\t1970-01-01 00:00:00(\.0+)? \+0000/.test(sec.newTime || "");
      // choose the file
      let inname = r.rest[0] != null ? r.rest[0] : null;
      if (inname == null && sec.type !== "normal") {
        const cands = [stripName(sec.oldName), stripName(sec.newName), stripName(sec.index)];
        const exists = cands.map((c) => c != null && tryStat(fs, at(c)) != null);
        const pick = (ok) => {
          let best = -1;
          for (let k = 0; k < 3; k++) {
            if (!ok[k] || cands[k] == null) continue;
            if (best < 0) { best = k; continue; }
            const comp = (s) => s.split("/").length - 1;
            const a = cands[k], b = cands[best];
            if (comp(a) < comp(b) || (comp(a) === comp(b) && (baseName(a).length < baseName(b).length || (baseName(a).length === baseName(b).length && a.length < b.length)))) best = k;
          }
          return best;
        };
        let k = pick(exists);
        if (k < 0 && (reverse ? nonexistentNew : nonexistentOld)) k = pick(cands.map((c) => c != null));
        if (k >= 0) inname = cands[k];
      }
      const hunkCount = hunks.length;
      if (inname == null) {
        if (!silent) {
          say("can't find file to patch at input line " + sec.startLine + "\n");
          if (sec.type !== "normal") say(strip < 0 ? "Perhaps you should have used the -p or --strip option?\n" : "Perhaps you used the wrong -p or --strip option?\n");
          if (sec.lead && sec.lead.length) say("The text leading up to this was:\n--------------------------\n" + sec.lead.map((x) => "|" + x.replace(/\n?$/, "\n")).join("") + "--------------------------\n");
        }
        if (sec.type !== "normal" || true) {
          if (force || batch) say("No file to patch.  Skipping patch.\n");
          else say("File to patch: \nSkip this patch? [y] \n" + (silent ? "" : "Skipping patch.\n"));
        }
        say(hunkCount + " out of " + hunkCount + " hunk" + (hunkCount === 1 ? "" : "s") + " ignored\n");
        status = Math.max(status, 1);
        continue;
      }
      const path = at(inname);
      let node = tryStat(fs, path);
      let input = "";
      if (node) {
        if (node.type === "dir") { flushOut(); ctx.err(P + ": **** " + inname + " is not a regular file -- can't patch\n"); return 2; }
        try { input = fs.read(path); } catch (e) { if (!(e instanceof FsError)) throw e; flushOut(); ctx.err(P + ": **** Can't open file " + inname + " : " + e.message + "\n"); return 2; }
      }
      let skip = false;
      if (node && !dry && o.o == null && !fs._can(node, "w") && !silent) say("File " + inname + " is read-only; trying to patch anyway\n");
      if (!silent) say((dry ? "checking" : "patching") + " file " + (o.o != null ? o.o + (o.o !== inname ? " (read from " + inname + ")" : "") : inname) + "\n");
      const IN = splitLines(input);
      const outLines = [];
      let lastFrozen = 0, inOffset = 0, outOffset = 0, failed = 0, mismatch = false, rej = "";
      let applyAnyway = false;
      const matchAt = (h, base, prefixFuzz, suffixFuzz) => {
        const pat = h.ptrn.length - suffixFuzz;
        for (let pl = 1 + prefixFuzz; pl <= pat; pl++) {
          const line = IN[pl - 1 + base - 1];
          if (line == null) return false;
          const want = h.ptrn[pl - 1].t;
          if (o.l ? !similarWs(line, want) : line !== want) return false;
        }
        return true;
      };
      const locate = (h, fuzz) => {
        const firstGuess = h.first + inOffset;
        const patLines = h.ptrn.length;
        const context = Math.max(h.prefix, h.suffix);
        let prefixFuzz = fuzz + h.prefix - context;
        const suffixFuzz = fuzz + h.suffix - context;
        const maxWhere = IN.length - (patLines - suffixFuzz) + 1;
        const minWhere = lastFrozen + 1;
        const maxPos = maxWhere - firstGuess;
        let maxNeg = firstGuess - minWhere;
        const maxOffset = Math.max(maxPos, maxNeg);
        if (firstGuess <= maxNeg) maxNeg = firstGuess - 1;
        if (prefixFuzz < 0 && h.first <= 1) {
          if (suffixFuzz < 0 && (patLines !== IN.length || h.prefix < lastFrozen)) return 0;
          const offset = 1 - firstGuess;
          if (lastFrozen <= h.prefix && offset <= maxPos && matchAt(h, firstGuess + offset, 0, Math.max(0, suffixFuzz))) { inOffset += offset; return firstGuess + offset; }
          return 0;
        } else if (prefixFuzz < 0) prefixFuzz = 0;
        if (suffixFuzz < 0) {
          const offset = firstGuess - (IN.length - patLines + 1);
          if (offset <= maxNeg && matchAt(h, firstGuess - offset, prefixFuzz, 0)) { inOffset -= offset; return firstGuess - offset; }
          return 0;
        }
        const minOffset = maxPos < 0 ? firstGuess - maxWhere : maxNeg < 0 ? firstGuess - minWhere : 0;
        for (let off = minOffset; off <= maxOffset; off++) {
          if (off <= maxPos && matchAt(h, firstGuess + off, prefixFuzz, suffixFuzz)) { inOffset += off; return firstGuess + off; }
          if (off <= maxNeg && matchAt(h, firstGuess - off, prefixFuzz, suffixFuzz)) { inOffset -= off; return firstGuess - off; }
        }
        return 0;
      };
      const copyTill = (n) => { while (lastFrozen < n && lastFrozen < IN.length) outLines.push(IN[lastFrozen++]); };
      const applyHunk = (h, where) => {
        let inPos = where - 1;
        for (const x of h.lines) {
          if (x.c === " ") { copyTill(inPos + 1); inPos++; }
          else if (x.c === "-") { copyTill(inPos); lastFrozen++; inPos++; }
          else { copyTill(inPos); outLines.push(x.t); }
        }
        outOffset += h.repl.length - h.ptrn.length;
      };
      const rejHeader = () => {
        const tag = (a, b) => a + " " + b;
        if (sec.type === "unified") return (sec.index ? "Index: " + sec.index + "\n" : "") + tag("---", (reverse ? sec.newName : sec.oldName) + (reverse ? sec.newTime : sec.oldTime)) + "\n" + tag("+++", (reverse ? sec.oldName : sec.newName) + (reverse ? sec.oldTime : sec.newTime)) + "\n";
        if (sec.type === "context") return tag("***", (reverse ? sec.newName : sec.oldName) + (reverse ? sec.newTime : sec.oldTime)) + "\n" + tag("---", (reverse ? sec.oldName : sec.newName) + (reverse ? sec.oldTime : sec.newTime)) + "\n";
        return "*** /dev/null\n--- /dev/null\n";
      };
      const lineOut = (x) => (x.nonl ? x.t + NO_NL.slice(0) : x.t.endsWith("\n") ? x.t : x.t + "\n");
      const rejHunk = (h) => {
        let s = "";
        if (sec.type === "unified") {
          const ur = (start, count) => (count === 0 ? (start - 1) + ",0" : count === 1 ? String(start) : start + "," + count);
          s += "@@ -" + ur(h.first + outOffset, h.ptrn.length) + " +" + ur(h.newfirst + outOffset, h.repl.length) + " @@" + h.fn + "\n";
          for (const x of h.lines) s += x.c + lineOut(x);
        } else {
          const of = h.first + outOffset, nf = h.newfirst + outOffset;
          const ol = of + h.ptrn.length - 1, nl3 = nf + h.repl.length - 1;
          const rng = (a, b) => (b < a ? "0" : a === b ? String(a) : a + "," + b);
          const stars = sec.type === "normal" ? "" : " ****", minuses = sec.type === "normal" ? " -----" : " ----";
          s += "***************\n*** " + rng(of, ol) + stars + "\n";
          const changedRun = (k) => { if (sec.type === "normal") return false; let j = k; while (j > 0 && h.lines[j - 1].c !== " ") j--; let e = k; while (e < h.lines.length && h.lines[e].c !== " ") e++; const seg = h.lines.slice(j, e); return seg.some((y) => y.c === "-") && seg.some((y) => y.c === "+"); };
          if (h.ptrn.some((x) => x.c === "-")) h.lines.forEach((x, k) => { if (x.c !== "+") s += (x.c === "-" ? (changedRun(k) ? "!" : "-") : " ") + " " + lineOut(x); });
          s += "--- " + rng(nf, nl3) + minuses + "\n";
          if (h.repl.some((x) => x.c === "+")) h.lines.forEach((x, k) => { if (x.c !== "-") s += (x.c === "+" ? (changedRun(k) ? "!" : "+") : " ") + " " + lineOut(x); });
        }
        return s;
      };
      let hunkNo = 0;
      for (let hi = 0; hi < hunks.length; hi++) {
        let h = hunks[hi];
        if (h.malformed) { flushOut(); ctx.err(P + ": **** " + h.malformed + "\n"); return 2; }
        hunkNo++;
        let where = 0, fuzz = 0;
        const context = Math.max(h.prefix, h.suffix);
        const mymaxfuzz = Math.min(maxfuzz, context);
        if (!skip) {
          let incr;
          do {
            incr = true;
            where = locate(h, fuzz);
            if (!where || fuzz || inOffset) mismatch = true;
            if (hunkNo === 1 && !where && !(force || applyAnyway) && reverse === reverseOpt) {
              const sw = reverseHunk(h);
              const saveOff = inOffset;
              where = locate(sw, fuzz);
              if (where) {
                if (!silent || o.N) say((reverse ? "Unreversed" : "Reversed (or previously applied)") + " patch detected!");
                let ok = false;
                if (o.N) { say("  Skipping patch.\n"); skip = true; }
                else if (force) { if (!silent) say("  Applying it anyway.\n"); }
                else if (batch) { say(reverse ? "  Ignoring -R.\n" : "  Assuming -R.\n"); ok = true; }
                else {
                  say((reverse ? "  Ignore -R? [n] " : "  Assume -R? [n] ") + "\nApply anyway? [n] \n");
                  if (!silent) say("Skipping patch.\n");
                  skip = true;
                }
                if (ok) {
                  reverse = !reverse;
                  hunks = sec.hunks.map((x) => (reverse ? reverseHunk(x) : x));
                  h = hunks[hi];
                } else {
                  inOffset = saveOff;
                  applyAnyway = true; incr = false; where = 0;
                }
              } else inOffset = saveOff;
            }
          } while (!skip && !where && (fuzz += incr ? 1 : 0) <= mymaxfuzz);
        }
        const newwhere = (where ? where : h.first) + outOffset;
        if (skip || !where) {
          rej += (failed === 0 ? rejHeader() : "") + rejHunk(h);
          failed++;
          if (!skip && !silent) say("Hunk #" + hunkNo + " FAILED at " + newwhere + ".\n");
          else if (o.verbose) say("Hunk #" + hunkNo + " ignored at " + newwhere + ".\n");
        } else {
          applyHunk(h, where);
          if (o.verbose || (!silent && (fuzz || inOffset))) {
            let s = "Hunk #" + hunkNo + " succeeded at " + newwhere;
            if (fuzz) s += " with fuzz " + fuzz;
            if (inOffset) s += " (offset " + inOffset + " line" + (inOffset === 1 || inOffset === -1 ? "" : "s") + ")";
            say(s + ".\n");
          }
        }
      }
      copyTill(IN.length);
      if (!skip) {
        const result = outLines.join("");
        if (!dry) {
          const target = o.o != null ? o.o : path;
          const makeBackup = (o.b || (!o.nobim && (mismatch || failed))) && o.o == null && node;
          try {
            if (makeBackup) { const bk = path + suffix; if (tryStat(fs, bk)) fs.unlink(bk); fs.write(bk, input); const bn = fs.stat(bk); bn.mode = node.mode; bn.mtime = node.mtime; }
            const removing = (reverse ? nonexistentOld : nonexistentNew) && result === "";
            if ((removing || (o.E && result === "")) && o.o == null) { if (node) fs.unlink(path); }
            else {
              if (!node && dirName(target) !== "." && !tryStat(fs, dirName(target))) fs.mkdir(dirName(target), { parents: true });
              if (target === "-") ctx.out(result);
              else {
                // patch writes a new file and renames it into place, so a read-only file is no obstacle
                if (node && o.o == null && !fs._can(node, "w")) fs.unlink(target);
                fs.write(target, result);
                if (node && o.o == null) { const n2 = fs.stat(target); n2.mode = node.mode; }
              }
            }
          } catch (e) { if (!(e instanceof FsError)) throw e; flushOut(); ctx.err(P + ": **** Can't create file " + target + " : " + e.message + "\n"); return 2; }
        }
      }
      if (failed) {
        status = Math.max(status, 1);
        say(failed + " out of " + hunkNo + " hunk" + (hunkNo === 1 ? "" : "s") + " " + (skip ? "ignored" : "FAILED"));
        if (!dry) {
          const outName = o.o != null && o.o !== "-" ? o.o : null;
          const rejName = o.r != null ? o.r : (outName != null ? outName : path) + ".rej";
          if (o.r === "-") say("\n");
          else {
            say(" -- saving rejects to file " + (o.r != null ? o.r : (outName != null ? outName : inname) + ".rej") + "\n");
            fs.write(rejName, rej);
          }
        } else say("\n");
      }
    }
    flushOut();
    return status;
  }
  G.register("patch", {
    pkg: "patch", version: "2.8.1", summary: "apply a diff file to an original", usage: "patch [OPTION]... [ORIGFILE [PATCHFILE]]",
    flags: PATCH_FLAGS, versionText: PATCH_VERSION,
    description: ["patch reads a diff (unified, context or normal format) from standard input and applies it to the files it names. " +
      "When the text around a change has moved, patch finds it nearby and says so (\"Hunk #1 succeeded at 7 (offset 2 lines).\"); " +
      "with fuzz it can also ignore up to two lines of context that no longer match.",
    "A hunk that cannot be placed is saved in FILE.rej, and the exit status is 1. When a patch did not apply exactly, the " +
      "original is kept as FILE.orig."],
    examples: [["diff -u notes.txt new.txt > notes.patch", "make a patch"], ["patch < notes.patch", "apply it"],
      ["patch -R < notes.patch", "undo it"], ["patch --dry-run -p1 < fix.patch", "see what would happen"]],
    seeAlso: ["diff", "diff3"],
    fn: patchMain,
  });

  /* ---------------------------------------------------------------- */
  /* find (GNU findutils)                                               */
  /* ---------------------------------------------------------------- */
  const FIND_VERSION = vt("find", "findutils", "4.11.0", "Written by Eric B. Decker, James Youngman, Bernhard Voelker,\nand Kevin Dalley.", {
    year: "2026", tail: "Features enabled: D_TYPE O_NOFOLLOW(enabled) LEAF_OPTIMISATION FTS(FTS_CWDFD) CBO(level=1) \n" });
  const XARGS_VERSION = vt("xargs", "findutils", "4.11.0", "Written by Eric B. Decker, James Youngman, Bernhard Voelker,\nand Kevin Dalley.", { year: "2026" });
  const FIND_TESTS = {
    "-name": "base of file name matches shell PATTERN", "-iname": "like -name, but the match is case insensitive",
    "-path": "file name matches shell PATTERN (* and ? also match /)", "-ipath": "like -path, but case insensitive",
    "-wholename": "same as -path", "-iwholename": "same as -ipath",
    "-regex": "whole path matches regular expression PATTERN", "-iregex": "like -regex, but case insensitive",
    "-regextype": "regular expression dialect for -regex (emacs, posix-basic, posix-extended, egrep...)",
    "-type": "file is of type c: b c d p f l s (several: -type f,d)", "-xtype": "like -type, but for the target of a symbolic link",
    "-size": "file uses N units of space: c bytes, w words, b 512-byte blocks (default), k KiB, M MiB, G GiB; +N more, -N less",
    "-empty": "file is empty and is either a regular file or a directory",
    "-mtime": "data last modified N*24 hours ago (+N more, -N less)", "-atime": "last accessed N*24 hours ago",
    "-ctime": "status last changed N*24 hours ago", "-mmin": "data last modified N minutes ago", "-amin": "last accessed N minutes ago",
    "-cmin": "status last changed N minutes ago", "-newer": "modified more recently than FILE", "-anewer": "accessed more recently than FILE was modified",
    "-cnewer": "status changed more recently than FILE was modified", "-newermt": "modified after the date given",
    "-perm": "permission bits are exactly MODE; -MODE: all of these bits set; /MODE: any of these bits set",
    "-user": "file is owned by user NAME (or numeric ID)", "-group": "file belongs to group NAME (or numeric ID)",
    "-uid": "file's numeric user ID is N", "-gid": "file's numeric group ID is N", "-nouser": "no user corresponds to the file's numeric user ID",
    "-nogroup": "no group corresponds to the file's numeric group ID", "-links": "file has N hard links", "-inum": "file has inode number N",
    "-samefile": "file refers to the same inode as FILE", "-readable": "file is readable by you", "-writable": "file is writable by you",
    "-executable": "file is executable (or a directory you can search)", "-lname": "symbolic link whose target matches PATTERN",
    "-ilname": "like -lname, but case insensitive", "-true": "always true", "-false": "always false",
    "-maxdepth": "descend at most N levels below the starting points", "-mindepth": "do not apply tests at levels less than N",
    "-depth": "process each directory's contents before the directory itself", "-d": "same as -depth",
    "-xdev": "don't descend directories on other file systems", "-mount": "same as -xdev", "-daystart": "measure times from the beginning of today",
    "-follow": "follow symbolic links (deprecated; use -L)", "-noleaf": "accepted for compatibility", "-warn": "turn warnings on", "-nowarn": "turn warnings off",
    "-ignore_readdir_race": "accepted for compatibility",
    "-print": "print the full file name followed by a newline", "-print0": "print the full file name followed by a null character",
    "-printf": "print FORMAT, interpreting % directives and \\ escapes", "-ls": "list the file in ls -dils format",
    "-fprint": "print the file name into FILE", "-delete": "delete the file (implies -depth)",
    "-exec": "run COMMAND; {} is replaced by the file name; end with ';' (one file per run) or '+' (many files per run)",
    "-execdir": "like -exec, but run from the file's directory", "-ok": "like -exec, but ask first", "-okdir": "like -execdir, but ask first",
    "-prune": "don't descend into this directory", "-quit": "exit immediately",
    "(": "group: ( EXPR )", "!": "true if the expression is false", "-not": "same as !", "-a": "and (the default between tests)", "-and": "same as -a",
    "-o": "or", "-or": "same as -o", ",": "evaluate both, the value is the second's",
    "-H": "follow symbolic links given on the command line", "-L": "follow all symbolic links", "-P": "never follow symbolic links (default)",
  };
  const FIND_ARGS = { "-name": 1, "-iname": 1, "-path": 1, "-ipath": 1, "-wholename": 1, "-iwholename": 1, "-regex": 1, "-iregex": 1,
    "-regextype": 1, "-type": 1, "-xtype": 1, "-size": 1, "-mtime": 1, "-atime": 1, "-ctime": 1, "-mmin": 1, "-amin": 1, "-cmin": 1,
    "-newer": 1, "-anewer": 1, "-cnewer": 1, "-perm": 1, "-user": 1, "-group": 1, "-uid": 1, "-gid": 1, "-links": 1, "-inum": 1,
    "-samefile": 1, "-lname": 1, "-ilname": 1, "-maxdepth": 1, "-mindepth": 1, "-printf": 1, "-fprint": 1, "-fprint0": 1, "-fls": 1, "-used": 1 };
  const FIND_NOARG = new Set(["-empty", "-nouser", "-nogroup", "-readable", "-writable", "-executable", "-true", "-false", "-depth", "-d",
    "-xdev", "-mount", "-daystart", "-follow", "-noleaf", "-warn", "-nowarn", "-ignore_readdir_race", "-noignore_readdir_race", "-print",
    "-print0", "-ls", "-delete", "-prune", "-quit", "-help", "--help", "-version", "--version"]);
  const FIND_OPTIONS = new Set(["-maxdepth", "-mindepth", "-depth", "-d", "-xdev", "-mount", "-noleaf", "-ignore_readdir_race", "-noignore_readdir_race", "-follow"]);
  // emacs (find's default) regex -> JS
  class LocateRegexError { constructor(m) { this.m = m; } }
  function regexToJs(src, type, icase) {
    let out = "";
    const ere = /^(posix-extended|egrep|posix-egrep|awk|gnu-awk|posix-awk|findutils-default)$/.test(type) && type !== "findutils-default";
    for (let i = 0; i < src.length; i++) {
      const c = src[i];
      if (c === "\\" && i + 1 < src.length) {
        const d = src[++i];
        if (!ere && "(){}|".indexOf(d) >= 0) { out += d === "{" || d === "}" ? (type === "posix-basic" ? d : "\\" + d) : d; continue; }
        if (!ere && type === "posix-basic" && (d === "+" || d === "?")) { out += d; continue; }
        out += "\\" + d;
        continue;
      }
      if (c === "[") {
        const b = /^\[\^?\]?[^\]]*\]/.exec(src.slice(i));
        if (b) { out += b[0].replace(/\[:alpha:\]/g, "a-zA-Z").replace(/\[:digit:\]/g, "0-9").replace(/\[:alnum:\]/g, "a-zA-Z0-9").replace(/\[:space:\]/g, "\\s").replace(/\[:upper:\]/g, "A-Z").replace(/\[:lower:\]/g, "a-z").replace(/\\/g, "\\\\"); i += b[0].length - 1; continue; }
      }
      if (!ere && "(){}|".indexOf(c) >= 0) { out += "\\" + c; continue; }
      if (!ere && type === "posix-basic" && (c === "+" || c === "?")) { out += "\\" + c; continue; }
      if (c === "/") { out += "\\/"; continue; }
      out += c;
    }
    return new RegExp("^(?:" + out + ")$", icase ? "i" : "");
  }
  // symbolic or octal mode for -perm
  function parsePermMode(s) {
    if (/^[0-7]+$/.test(s)) return parseInt(s, 8);
    let mode = 0;
    for (const clause of s.split(",")) {
      const m = /^([ugoa]*)([-+=])([rwxXst]*)$/.exec(clause);
      if (!m) return null;
      let who = m[1] || "a";
      if (who.indexOf("a") >= 0) who = "ugo";
      let bits = 0;
      for (const p of m[3]) {
        if (p === "r") bits |= (who.includes("u") ? 0o400 : 0) | (who.includes("g") ? 0o40 : 0) | (who.includes("o") ? 0o4 : 0);
        if (p === "w") bits |= (who.includes("u") ? 0o200 : 0) | (who.includes("g") ? 0o20 : 0) | (who.includes("o") ? 0o2 : 0);
        if (p === "x" || p === "X") bits |= (who.includes("u") ? 0o100 : 0) | (who.includes("g") ? 0o10 : 0) | (who.includes("o") ? 0o1 : 0);
        if (p === "s") bits |= (who.includes("u") ? 0o4000 : 0) | (who.includes("g") ? 0o2000 : 0);
        if (p === "t") bits |= 0o1000;
      }
      if (m[2] === "+") mode |= bits;
      else if (m[2] === "-") mode &= ~bits;
      else {
        let mask = 0;
        if (who.includes("u")) mask |= 0o4700;
        if (who.includes("g")) mask |= 0o2070;
        if (who.includes("o")) mask |= 0o1007;
        mode = (mode & ~mask) | bits;
      }
    }
    return mode;
  }
  const blocksOf = (n) => (n.type === "dir" ? 8 : n.type === "file" ? Math.ceil(byteLen(n.data || "") / 4096) * 8 : 0);
  const sizeOf = (n) => (n.type === "file" ? byteLen(n.data || "") : n.type === "dir" ? 4096 : n.type === "symlink" ? (n.target || "").length : 0);
  function strftimeFind(c, ms) {
    const t = ymdhms(ms), d = new Date(ms);
    const ns = pad(t.ms * 1000000, 9, "0") + "0";
    switch (c) {
      case "a": return WDAYS[t.w]; case "A": return ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][t.w];
      case "b": case "h": return MONTHS[t.m - 1];
      case "B": return ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][t.m - 1];
      case "c": return WDAYS[t.w] + " " + MONTHS[t.m - 1] + " " + pad(t.d, 2) + " " + p2(t.H) + ":" + p2(t.M) + ":" + p2(t.S) + " " + t.Y;
      case "d": return p2(t.d); case "D": return p2(t.m) + "/" + p2(t.d) + "/" + p2(t.Y % 100);
      case "F": return t.Y + "-" + p2(t.m) + "-" + p2(t.d);
      case "H": return p2(t.H); case "I": return p2(((t.H + 11) % 12) + 1);
      case "j": { const start = Date.UTC(t.Y, 0, 1); return pad(Math.floor((ms - start) / 86400000) + 1, 3, "0"); }
      case "k": return pad(t.H, 2); case "l": return pad(((t.H + 11) % 12) + 1, 2);
      case "m": return p2(t.m); case "M": return p2(t.M); case "p": return t.H < 12 ? "AM" : "PM";
      case "r": return p2(((t.H + 11) % 12) + 1) + ":" + p2(t.M) + ":" + p2(t.S) + " " + (t.H < 12 ? "AM" : "PM");
      case "S": return p2(t.S) + "." + ns; case "s": return String(Math.floor(ms / 1000));
      case "T": return p2(t.H) + ":" + p2(t.M) + ":" + p2(t.S) + "." + ns;
      case "X": return p2(t.H) + ":" + p2(t.M) + ":" + p2(t.S) + "." + ns;
      case "x": return p2(t.m) + "/" + p2(t.d) + "/" + p2(t.Y % 100);
      case "u": return String(t.w === 0 ? 7 : t.w); case "w": return String(t.w);
      case "y": return p2(t.Y % 100); case "Y": return String(t.Y); case "Z": return "UTC"; case "z": return "+0000";
      case "C": return p2(Math.floor(t.Y / 100)); case "e": return pad(t.d, 2); case "R": return p2(t.H) + ":" + p2(t.M);
      case "n": return "\n"; case "t": return "\t"; case "%": return "%";
      case "W": { const jan1 = Date.UTC(t.Y, 0, 1); const yd = Math.floor((ms - jan1) / 86400000); return p2(Math.floor((yd + 7 - ((t.w + 6) % 7)) / 7)); }
      case "U": { const jan1 = new Date(Date.UTC(t.Y, 0, 1)); const yd = Math.floor((ms - jan1.getTime()) / 86400000); return p2(Math.floor((yd + 7 - t.w) / 7)); }
      case "+": return t.Y + "-" + p2(t.m) + "-" + p2(t.d) + "+" + p2(t.H) + ":" + p2(t.M) + ":" + p2(t.S) + "." + ns;
      case "@": return Math.floor(ms / 1000) + "." + ns;
      default: return null;
    }
  }
  const ctimeFind = (ms) => { const t = ymdhms(ms); return WDAYS[t.w] + " " + MONTHS[t.m - 1] + " " + pad(t.d, 2) + " " + p2(t.H) + ":" + p2(t.M) + ":" + p2(t.S) + "." + pad(t.ms * 1000000, 9, "0") + "0 " + t.Y; };
  // find's printf escapes and directives
  function findPrintf(fmt, f, fs) {
    let out = "";
    for (let i = 0; i < fmt.length; i++) {
      const c = fmt[i];
      if (c === "\\") {
        const d = fmt[++i];
        if (d == null) { out += "\\"; break; }
        const map = { a: "\x07", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v", "\\": "\\" };
        if (map[d] != null) out += map[d];
        else if (d === "c") return { text: out, stop: true };
        else if (/[0-7]/.test(d)) { let o = d; while (o.length < 3 && /[0-7]/.test(fmt[i + 1] || "")) o += fmt[++i]; out += String.fromCharCode(parseInt(o, 8)); }
        else out += "\\" + d;
        continue;
      }
      if (c !== "%") { out += c; continue; }
      const m = /^%([-+ #0]*)(\d*)(?:\.(\d+))?([a-zA-Z%@{}])/.exec(fmt.slice(i));
      if (!m) { out += "%"; continue; }
      i += m[0].length - 1;
      const flags = m[1], width = m[2] ? Math.min(+m[2], 1 << 20) : 0, prec = m[3] != null ? +m[3] : null;   // (the output is capped anyway)
      let conv = m[4], v, numeric = false;
      const n = f.node;
      const t = (kind) => (kind === "a" ? n.atime : kind === "c" ? n.ctime : n.mtime);
      switch (conv) {
        case "%": out += "%"; continue;
        case "p": v = f.path; break;
        case "f": v = f.base; break;
        case "h": { const k = f.path.lastIndexOf("/"); v = k < 0 ? "." : k === 0 ? "/" : f.path.slice(0, k); break; }
        case "P": v = f.depth === 0 ? "" : f.path.slice(f.start.length + (f.start.endsWith("/") ? 0 : 1)); break;
        case "H": v = f.start; break;
        case "d": v = String(f.depth); numeric = true; if (flags.includes("+")) v = "+" + v; else if (flags.includes(" ")) v = " " + v; break;
        case "s": v = String(sizeOf(n)); break;
        case "k": v = String(Math.ceil(blocksOf(n) / 2)); break;
        case "b": v = String(blocksOf(n)); break;
        case "m": v = (n.mode & 0o7777).toString(8); if (flags.includes("#")) v = "0" + v; numeric = true; break;
        case "M": v = G.modeString(n); break;
        case "u": v = fs.userName(n.uid); break;
        case "g": v = fs.groupName(n.gid); break;
        case "U": v = String(n.uid); break;
        case "G": v = String(n.gid); break;
        case "n": v = String(n.nlink); break;
        case "i": v = String(n.ino); break;
        case "l": v = n.type === "symlink" ? n.target : ""; break;
        case "y": v = G.typeChar(n.type) === "-" ? "f" : G.typeChar(n.type); break;
        case "Y": { let tn = n; if (n.type === "symlink") { tn = tryStat(fs, f.path); if (!tn) { v = "N"; break; } } v = G.typeChar(tn.type) === "-" ? "f" : G.typeChar(tn.type); break; }
        case "D": v = "2050"; break;
        case "F": v = f.path.startsWith("/tmp") ? "tmpfs" : "ext4"; break;
        case "S": v = "1"; break;
        case "a": case "c": case "t": v = ctimeFind(t(conv === "t" ? "m" : conv)); break;
        case "A": case "C": case "T": {
          const k = fmt[++i];
          v = strftimeFind(k, t(conv === "A" ? "a" : conv === "C" ? "c" : "m"));
          if (v == null) v = "%" + conv + (k || "");
          break;
        }
        default: out += "%" + conv; continue;
      }
      if (prec != null && !numeric) v = v.slice(0, prec);
      if (width && v.length < width) {
        if (flags.includes("-")) v = padR(v, width);
        else if (flags.includes("0") && numeric) { const sg = /^[+ ]/.test(v) ? v[0] : ""; v = sg + pad(v.slice(sg.length), width - sg.length, "0"); }
        else v = pad(v, width);
      }
      out += v;
    }
    return { text: out };
  }
  function findMain(ctx) {
    const fs = ctx.fs, P = "find";
    const args = ctx.args.slice();
    let i = 0, follow = "P";
    let status = 0;
    const fatal = (msg) => { ctx.err(P + ": " + msg + "\n"); return 1; };
    class DeniedStat {}
    for (; i < args.length; i++) {
      const a = args[i];
      if (a === "-H" || a === "-L" || a === "-P") { follow = a[1]; continue; }
      if (a === "-D") {
        const v = args[++i];
        if (v == null) return fatal("missing argument to `-D'");
        for (const fl of v.split(",")) if (!/^(exec|opt|rates|search|stat|tree|time|all|help)$/.test(fl)) ctx.err(P + ": Ignoring unrecognised debug flag " + quoteL(fl) + "\n");
        continue;
      }
      if (/^-O\d*$/.test(a)) continue;
      if (a === "--") { i++; break; }
      break;
    }
    if (args[i] === "-help" || args[i] === "--help") { ctx.out(G.helpText("find", ctx.def)); return 0; }
    if (args[i] === "-version" || args[i] === "--version") { ctx.out(FIND_VERSION); return 0; }
    const starts = [];
    const looksExpr = (a) => (a.length > 1 && a[0] === "-") || a === "(" || a === ")" || a === "!" || a === ",";
    // ")" and "," before the expression are starting points, as in GNU find
    while (i < args.length && (!looksExpr(args[i]) || args[i] === ")" || args[i] === ",")) starts.push(args[i++]);
    const toks = args.slice(i);
    // ---- parse
    const opt = { maxdepth: Infinity, mindepth: 0, depth: false, regextype: "emacs", warn: !!ctx.stdinTTY, daystart: false, explicitDepth: false };
    let pos = 0, hasAction = false, hasPrune = false, hasDelete = false, firstNonOption = null;
    const now = ctx.now();
    const err = (m) => { throw new FindErr(m); };
    class FindErr { constructor(m) { this.m = m; } }
    const need = (name) => { if (pos >= toks.length) err("missing argument to `" + name + "'"); return toks[pos++]; };
    const num = (name, s, allowSign) => {
      const m = /^([-+]?)(\d+)$/.exec(s);
      if (!m || (!allowSign && m[1])) err("invalid argument `" + s + "' to `" + name + "'");
      return { cmp: m[1] === "+" ? 1 : m[1] === "-" ? -1 : 0, n: +m[2] };
    };
    const cmpN = (c, v) => (c.cmp === 1 ? v > c.n : c.cmp === -1 ? v < c.n : v === c.n);
    const stamp = (name, refPath) => {
      const n = (follow === "L" ? tryStat(fs, refPath) : tryStat(fs, refPath, false)) || tryStat(fs, refPath);
      if (!n) err(quoteL(refPath) + ": No such file or directory");
      return n;
    };
    const timeTest = (field, arg, name, unit) => {
      const m = /^([-+]?)(\d+(?:\.\d+)?)$/.exec(arg);
      if (!m) err("invalid argument `" + arg + "' to `" + name + "'");
      const N = parseFloat(m[2]);
      let origin;
      if (unit === 60) origin = (opt.daystart ? dayStart() + 86400000 : now);
      else origin = (opt.daystart ? dayStart() : now - 86400000);
      if (unit !== 60 && m[1] === "-") origin += (86400 - 1) * 1000;
      const ref = origin - N * unit * 1000;
      const window = unit * 1000;
      return (f) => {
        const ts = f.node[field];
        if (m[1] === "+") return ts < ref;
        if (m[1] === "-") return ts > ref;
        const delta = ts - ref;
        return delta > 0 && delta <= window;
      };
    };
    const dayStart = () => { const d = new Date(now); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); };
    const typeSet = (name, s) => {
      const set = new Set();
      const parts = s.split(",");
      for (let k = 0; k < parts.length; k++) {
        const p = parts[k];
        if (p === "" && k === parts.length - 1) err("Last file type in list argument to " + name + " is missing, i.e., list is ending on: ','");
        if (p.length !== 1) { if (p.length > 1) err("Must separate multiple arguments to " + name + " using: ','"); err("Arguments to " + name + " should contain at least one letter"); }
        const map = { f: "file", d: "dir", l: "symlink", b: "blk", c: "chr", p: "fifo", s: "sock", D: "door" };
        if (!map[p]) err("Unknown argument to " + name + ": " + p);
        if (set.has(map[p])) err("Duplicate file type '" + p + "' in the argument list to " + name + ".");
        set.add(map[p]);
      }
      return set;
    };
    const globTest = (pat, icase, what) => {
      const re = new RegExp("^" + G.globSource(pat) + "$", icase ? "is" : "s");
      return (f) => re.test(what(f));
    };
    const execAction = (name) => {
      const cmd = [];
      let plus = false;
      for (;;) {
        if (pos >= toks.length) err("missing argument to `" + name + "'");
        const a = toks[pos++];
        if (a === ";") break;
        if (a === "+" && cmd.length && cmd[cmd.length - 1] === "{}" && (name === "-exec" || name === "-execdir")) { plus = true; break; }
        cmd.push(a);
      }
      if (!cmd.length) err("missing argument to `" + name + "'");
      if (plus && cmd.slice(0, -1).some((x) => x.indexOf("{}") >= 0)) err("Only one instance of {} is supported with " + name + " ... +");
      hasAction = true;
      const dir = name === "-execdir" || name === "-okdir";
      const ask = name === "-ok" || name === "-okdir";
      if (plus) {
        const batch = { cmd: cmd.slice(0, -1), dir, items: [], dirKey: null };
        batches.push(batch);
        return (f) => {
          const p = dir ? "./" + f.base : f.path;
          const dkey = dir ? dirName(f.path) : null;
          if (dir && batch.items.length && batch.dirKey !== dkey) flushBatch(batch);
          batch.dirKey = dkey;
          batch.items.push(p);
          if (batch.items.length >= 5000) flushBatch(batch);
          return true;
        };
      }
      return (f) => {
        const p = dir ? "./" + f.base : f.path;
        const argv = cmd.map((x) => x.split("{}").join(p));
        if (ask) {
          ctx.err("< " + cmd[0] + " ... " + p + " > ? ");
          let yes;
          if (ctx.stdinTTY) { ctx.err("y\n"); yes = true; }
          else { const l = ctx.readLine(); yes = !!(l && /^[yY]/.test(l.text)); }
          if (!yes) return false;
        }
        return runIn(dir ? dirName(f.path) : null, argv) === 0;
      };
    };
    const openOut = (file) => { try { fs.write(file, ""); } catch (e) { if (!(e instanceof FsError)) throw e; err(quoteL(file) + ": " + e.message); } };
    const checkFormat = (fmt) => {
      for (let k = 0; k < fmt.length; k++) {
        if (fmt[k] === "\\") { k++; continue; }
        if (fmt[k] !== "%") continue;
        const m = /^%[-+ #0]*\d*(?:\.\d+)?(.?)/.exec(fmt.slice(k));
        if (!m[1]) err("error: % at end of format string");
        k += m[0].length - 1;
        if (/[ACT]/.test(m[1])) { k++; continue; }
        if ("%abcdDfFgGhHiklmMnpPsStuUyYZ".indexOf(m[1]) < 0) ctx.err(P + ": warning: unrecognized format directive `%" + m[1] + "'\n");
      }
    };
    const batches = [];
    const runIn = (dir, argv) => {
      const saved = fs.cwd;
      try {
        if (dir) fs.chdir(dir);
        const bad = execCheck(ctx, argv[0]);
        if (bad) { ctx.err(P + ": " + quoteL(argv[0]) + ": " + bad.msg + "\n"); return bad.status; }
        const r = ctx.sh.runArgv(argv, { stdin: "", env: dir ? { PWD: fs.cwd } : undefined });
        if (r.stdout) ctx.out(r.stdout);
        if (r.stderr) ctx.err(r.stderr);
        return r.status;
      } finally { fs.cwd = saved; }
    };
    const flushBatch = (b) => {
      if (!b.items.length) return;
      const st = runIn(b.dir ? b.dirKey : null, b.cmd.concat(b.items));
      if (st !== 0) status = 1;
      b.items = [];
    };
    // expression grammar
    const isPrimaryStart = (t) => t != null && t !== ")" && t !== "-o" && t !== "-or" && t !== "," && t !== "-a" && t !== "-and";
    function parseComma() {
      let left = parseOr();
      while (toks[pos] === ",") { pos++; if (pos >= toks.length) err("expected an expression after ','"); const l = left, r = parseOr(); left = (f) => { l(f); return r(f); }; }
      return left;
    }
    function parseOr() {
      let left = parseAnd();
      while (toks[pos] === "-o" || toks[pos] === "-or") {
        const op = toks[pos++];
        if (!isPrimaryStart(toks[pos])) err(pos >= toks.length ? "expected an expression after '" + op + "'" : "invalid expression");
        const l = left, r = parseAnd();
        left = (f) => l(f) || r(f);
      }
      return left;
    }
    function parseAnd() {
      let left = parseNot();
      for (;;) {
        if (toks[pos] === "-a" || toks[pos] === "-and") {
          const op = toks[pos++];
          if (!isPrimaryStart(toks[pos])) err(pos >= toks.length ? "expected an expression after '" + op + "'" : "invalid expression");
        } else if (!isPrimaryStart(toks[pos])) break;
        const l = left, r = parseNot();
        left = (f) => l(f) && r(f);
      }
      return left;
    }
    function parseNot() {
      if (toks[pos] === "!" || toks[pos] === "-not") {
        const op = toks[pos++];
        if (pos >= toks.length) err("expected an expression after '" + op + "'");
        const e = parseNot();
        return (f) => !e(f);
      }
      return parsePrimary();
    }
    const NOSTAT = new Set(["(", "-name", "-iname", "-path", "-ipath", "-wholename", "-iwholename", "-regex", "-iregex", "-regextype", "-true", "-false",
      "-print", "-print0", "-fprint", "-fprint0", "-printf", "-fprintf", "-prune", "-quit", "-type", "-exec", "-execdir", "-ok", "-okdir", "-delete",
      "-maxdepth", "-mindepth", "-depth", "-d", "-xdev", "-mount", "-noleaf", "-follow", "-daystart", "-warn", "-nowarn"]);
    function parsePrimary() {
      const t = toks[pos];
      const fn = parsePrimary0();
      if (NOSTAT.has(t)) return fn;
      return (f) => { if (f.denied) throw new DeniedStat(); return fn(f); };
    }
    function parsePrimary0() {
      const t = toks[pos];
      if (t === "(") {
        pos++;
        if (pos >= toks.length) err("invalid expression; expected to find a ')' but didn't see one. Perhaps you need an extra predicate after '('");
        if (toks[pos] === ")") err("invalid expression; empty parentheses are not allowed.");
        const e = parseComma();
        if (toks[pos] !== ")") err("invalid expression; I was expecting to find a ')' somewhere but did not see one.");
        pos++;
        return e;
      }
      if (t === ")") err("you have too many ')'");
      if (t === "-o" || t === "-or" || t === "-a" || t === "-and" || t === ",") err("invalid expression; you have used a binary operator '" + t + "' with nothing before it.");
      pos++;
      if (!looksExpr(t)) {
        let msg = "paths must precede expression: `" + t + "'";
        if (fs.lexists(t) && pos >= 2) msg += "\n" + P + ": possible unquoted pattern after predicate `" + toks[pos - 2] + "'?";
        err(msg);
      }
      if (FIND_OPTIONS.has(t) && firstNonOption && opt.warn) {
        ctx.err(P + ": warning: you have specified the global option " + t + " after the argument " + firstNonOption + ", but global options are not positional, i.e., " + t + " affects tests specified before it as well as those specified after it.  Please specify global options before other arguments.\n");
      }
      if (!FIND_OPTIONS.has(t) && firstNonOption == null) firstNonOption = t;
      const T = () => true;
      switch (t) {
        case "-name": case "-iname": {
          const p = need(t);
          if (p.indexOf("/") >= 0 && p !== "/" && opt.warn) ctx.err(P + ": warning: " + t + " matches against basenames only, but the given pattern contains a directory separator (" + quoteL("/") + "), thus the expression will evaluate to false all the time.  Did you mean " + quoteL(t === "-name" ? "-wholename" : "-iwholename") + "?\n");
          return globTest(p, t === "-iname", (f) => f.base);
        }
        case "-path": case "-wholename": case "-ipath": case "-iwholename": return globTest(need(t), t[1] === "i", (f) => f.path);
        case "-lname": case "-ilname": { const g = globTest(need(t), t === "-ilname", (f) => f.node.type === "symlink" ? f.node.target : null); return (f) => f.node.type === "symlink" && g(f); }
        case "-regex": case "-iregex": { const re = regexToJs(need(t), opt.regextype, t === "-iregex"); return (f) => re.test(f.path); }
        case "-regextype": {
          const v = need(t);
          if (!/^(findutils-default|ed|emacs|gnu-awk|grep|posix-awk|awk|posix-basic|posix-egrep|egrep|posix-extended|posix-minimal-basic|sed)$/.test(v)) err("Unknown regular expression type " + quoteL(v) + "; valid types are " + ["findutils-default", "awk", "ed", "egrep", "emacs", "gnu-awk", "grep", "posix-awk", "posix-basic", "posix-egrep", "posix-extended"].map(quoteL).join(", ") + ", " + quoteL("posix-minimal-basic") + ", " + quoteL("sed") + ".");
          opt.regextype = v === "egrep" || v === "posix-egrep" || /awk/.test(v) ? "posix-extended" : v === "grep" || v === "ed" || v === "sed" || v === "posix-minimal-basic" ? "posix-basic" : v;
          return T;
        }
        case "-type": case "-xtype": {
          const set = typeSet(t, need(t));
          if (t === "-type") return (f) => set.has(f.node.type);
          return (f) => { let n = f.node; if (follow === "L") n = tryStat(fs, f.path, false) || n; else if (n.type === "symlink") n = tryStat(fs, f.path) || n; return set.has(n.type); };
        }
        case "-size": {
          const s = need(t);
          const m = /^([-+]?)(\d+)([bcwkMG]?)$/.exec(s);
          if (!m) {
            if (/^[-+]?\d+(.)$/.test(s)) err("invalid -size type `" + s[s.length - 1] + "'");
            err("Invalid argument `" + s + "' to -size");
          }
          const unit = { "": 512, b: 512, c: 1, w: 2, k: 1024, M: 1048576, G: 1073741824 }[m[3]];
          const c = { cmp: m[1] === "+" ? 1 : m[1] === "-" ? -1 : 0, n: +m[2] };
          return (f) => { const sz = sizeOf(f.node); return cmpN(c, Math.floor(sz / unit) + (sz % unit ? 1 : 0)); };
        }
        case "-empty": return (f) => (f.node.type === "file" ? (f.node.data || "").length === 0 : f.node.type === "dir" ? f.node.children.size === 0 : false);
        case "-mtime": return timeTest("mtime", need(t), t, 86400);
        case "-atime": return timeTest("atime", need(t), t, 86400);
        case "-ctime": return timeTest("ctime", need(t), t, 86400);
        case "-mmin": return timeTest("mtime", need(t), t, 60);
        case "-amin": return timeTest("atime", need(t), t, 60);
        case "-cmin": return timeTest("ctime", need(t), t, 60);
        case "-newer": case "-anewer": case "-cnewer": {
          const ref = stamp(t, need(t)).mtime;
          const field = t === "-newer" ? "mtime" : t === "-anewer" ? "atime" : "ctime";
          return (f) => f.node[field] > ref;
        }
        case "-newermt": case "-newerat": case "-newerct": {
          const s = need(t);
          let ms = Date.parse(s.replace(" ", "T") + (/[zZ]|[+-]\d\d:?\d\d$/.test(s) ? "" : /T|\d:\d/.test(s) ? "Z" : "T00:00:00Z"));
          if (/^@\d+$/.test(s)) ms = +s.slice(1) * 1000;
          if (isNaN(ms)) err("I cannot figure out how to interpret " + quoteL(s) + " as a date or time");
          const field = t[6] === "m" ? "mtime" : t[6] === "a" ? "atime" : "ctime";
          return (f) => f.node[field] > ms;
        }
        case "-newermm": case "-neweraa": case "-newercc": case "-newermc": case "-newercm": case "-newerma": case "-neweram": {
          const ref = stamp(t, need(t));
          const fx = { m: "mtime", a: "atime", c: "ctime" };
          const mine = fx[t[6]], theirs = fx[t[7]];
          return (f) => f.node[mine] > ref[theirs];
        }
        case "-perm": {
          const s = need(t);
          let kind = "exact", body = s;
          if (s[0] === "-") { kind = "all"; body = s.slice(1); } else if (s[0] === "/") { kind = "any"; body = s.slice(1); } else if (s[0] === "+" && /^\+[0-7]+$/.test(s)) err("invalid file mode " + quoteL(s));
          const mode = parsePermMode(body);
          if (mode == null) err("invalid file mode " + quoteL(s));
          return (f) => {
            const m = f.node.mode & 0o7777;
            if (kind === "exact") return m === mode;
            if (kind === "all") return (m & mode) === mode;
            return mode === 0 ? true : (m & mode) !== 0;
          };
        }
        case "-user": {
          const s = need(t);
          const uid = fs.uidOf(s);
          if (uid == null) err("invalid user name or UID argument to -user: " + quoteL(s));
          return (f) => f.node.uid === uid;
        }
        case "-group": {
          const s = need(t);
          const gid = fs.gidOf(s);
          if (gid == null) err("invalid group name or GID argument to -group: " + quoteL(s));
          return (f) => f.node.gid === gid;
        }
        case "-uid": { const c = num(t, need(t), true); return (f) => cmpN(c, f.node.uid); }
        case "-gid": { const c = num(t, need(t), true); return (f) => cmpN(c, f.node.gid); }
        case "-links": { const c = num(t, need(t), true); return (f) => cmpN(c, f.node.nlink); }
        case "-inum": { const c = num(t, need(t), true); return (f) => cmpN(c, f.node.ino); }
        case "-samefile": { const ref = stamp(t, need(t)); return (f) => f.node === ref || (tryStat(fs, f.path) === ref); }
        case "-nouser": return (f) => !fs.users().some((u) => u.uid === f.node.uid);
        case "-nogroup": return (f) => !fs.groups().some((g) => g.gid === f.node.gid);
        case "-readable": return (f) => fs._can(f.node, "r");
        case "-writable": return (f) => fs._can(f.node, "w");
        case "-executable": return (f) => fs._can(f.node, "x");
        case "-true": return T;
        case "-false": return () => false;
        case "-maxdepth": case "-mindepth": {
          const s = need(t);
          if (!/^\d+$/.test(s)) err("Expected a positive decimal integer argument to " + t + ", but got " + quoteL(s));
          opt[t.slice(1)] = +s;
          return T;
        }
        case "-depth": case "-d": opt.depth = true; opt.explicitDepth = true; return T;
        case "-xdev": case "-mount": case "-noleaf": case "-ignore_readdir_race": case "-noignore_readdir_race": return T;
        case "-follow": follow = "L"; return T;
        case "-daystart": opt.daystart = true; return T;
        case "-warn": opt.warn = true; return T;
        case "-nowarn": opt.warn = false; return T;
        case "-print": hasAction = true; return (f) => { ctx.out(f.path + "\n"); return true; };
        case "-print0": hasAction = true; return (f) => { ctx.out(f.path + "\0"); return true; };
        case "-printf": case "-fprintf": {
          const file = t === "-fprintf" ? need(t) : null;
          const fmt = need(t);
          hasAction = true;
          checkFormat(fmt);
          if (file != null) openOut(file);
          const emitOut = (text) => { if (file != null) fs.write(file, text, { append: true }); else ctx.out(text); };
          return (f) => { const r = findPrintf(fmt, f, fs); emitOut(r.text); return true; };
        }
        case "-fprint": case "-fprint0": case "-fls": {
          const file = need(t);
          hasAction = true;
          openOut(file);
          return (f) => { fs.write(file, t === "-fls" ? lsLine(f) : f.path + (t === "-fprint0" ? "\0" : "\n"), { append: true }); return true; };
        }
        case "-ls": hasAction = true; return (f) => { ctx.out(lsLine(f)); return true; };
        case "-delete": {
          hasAction = true; hasDelete = true; opt.depth = true;
          return (f) => {
            if (f.depth === 0 && (f.path === "." || f.path === "./")) return true;
            try {
              if (f.node.type === "dir") fs.rmdir(f.path); else fs.unlink(f.path);
              return true;
            } catch (e) {
              if (!(e instanceof FsError)) throw e;
              ctx.err(P + ": cannot delete " + quoteL(f.path) + ": " + e.message + "\n");
              status = 1;
              return false;
            }
          };
        }
        case "-exec": case "-execdir": case "-ok": case "-okdir": return execAction(t);
        case "-prune": hasPrune = true; return (f) => { f.prune = true; return true; };
        case "-quit": hasAction = true; return () => { quit = true; throw new FindQuit(); };
        case "-help": case "--help": ctx.out(G.helpText("find", ctx.def)); throw new FindDone(0);
        case "-version": case "--version": ctx.out(FIND_VERSION); throw new FindDone(0);
        default:
          if (FIND_ARGS[t]) { need(t); return T; }
          err((/^-newer..$/.test(t) ? "invalid" : "unknown") + " predicate `" + t + "'");
      }
      return T;
    }
    class FindDone { constructor(s) { this.s = s; } }
    class FindQuit {}
    let quit = false;
    let lsW = { ino: 9, blk: 6, nl: 3, own: 8, grp: 8, size: 8 };
    const lsLine = (f) => {
      const n = f.node;
      const ino = String(n.ino), blk = String(Math.ceil(blocksOf(n) / 2)), nl = String(n.nlink);
      lsW.ino = Math.max(lsW.ino, ino.length); lsW.blk = Math.max(lsW.blk, blk.length); lsW.nl = Math.max(lsW.nl, nl.length);
      const own = fs.userName(n.uid), grp = fs.groupName(n.gid);
      lsW.own = Math.max(lsW.own, own.length); lsW.grp = Math.max(lsW.grp, grp.length);
      const size = n.type === "chr" || n.type === "blk" ? ((n.rdev >> 8) & 0xfff) + ", " + (n.rdev & 255) : String(sizeOf(n));
      lsW.size = Math.max(lsW.size, size.length);
      const t = ymdhms(n.mtime);
      const recent = now / 1000 - 6 * 30 * 86400 <= n.mtime / 1000 && n.mtime / 1000 <= now / 1000 + 3600;
      const date = MONTHS[t.m - 1] + " " + pad(t.d, 2) + " " + (recent ? p2(t.H) + ":" + p2(t.M) : " " + t.Y);
      return pad(ino, lsW.ino) + " " + pad(blk, lsW.blk) + " " + G.modeString(n) + " " + pad(nl, lsW.nl) + " " + padR(own, lsW.own) + " " +
        padR(grp, lsW.grp) + " " + pad(size, lsW.size) + " " + date + " " + f.path + (n.type === "symlink" ? " -> " + n.target : "") + "\n";
    };
    let expr;
    try {
      if (!toks.length) expr = () => true;
      else {
        expr = parseComma();
        if (pos < toks.length) {
          if (toks[pos] === ")") err("you have too many ')'");
          err("unexpected extra predicate '" + toks[pos] + "'");
        }
      }
      if (hasDelete && hasPrune && !opt.explicitDepth) err("The -delete action automatically turns on -depth, but -prune does nothing when -depth is in effect.  If you want to carry on anyway, just explicitly use the -depth option.");
    } catch (e) {
      if (e instanceof FindDone) return e.s;
      if (e instanceof FindErr) return fatal(e.m);
      throw e;
    }
    if (!hasAction) { const e = expr; expr = (f) => { if (e(f)) ctx.out(f.path + "\n"); return true; }; }
    { const e = expr; expr = (f) => { try { return e(f); } catch (x) { if (x instanceof FindQuit) { quit = true; return true; } if (x instanceof DeniedStat) { ctx.err(P + ": " + quoteL(f.path) + ": Permission denied\n"); status = 1; return false; } throw x; } }; }
    if (!starts.length) starts.push(".");
    // ---- walk
    const ancestors = [];
    const visit = (path, depth, start, isTop, parent) => {
      if (quit) return;
      let node, denied = false;
      try {
        node = follow === "L" || (follow === "H" && isTop) ? fs.stat(path) : fs.lstat(path);
      } catch (e) {
        if (!(e instanceof FsError)) throw e;
        if (follow !== "P" && e.code === "ENOENT") { try { node = fs.lstat(path); } catch (e2) { /* fall through */ } }
        // a readable directory without search (x) permission: its entries are known by name only
        if (!node && e.code === "EACCES" && parent && parent.children && parent.children.get(baseName(path))) { node = parent.children.get(baseName(path)); denied = true; }
        if (!node) { ctx.err(P + ": " + quoteL(path) + ": " + e.message + "\n"); status = 1; return; }
      }
      if (follow !== "P" && node.type === "dir" && ancestors.indexOf(node) >= 0) {
        ctx.err(P + ": File system loop detected; the following directory is part of the cycle: " + quoteL(path) + "\n");
        status = 1;
        return;
      }
      let base = isTop ? (path === "/" ? "/" : baseName(path.replace(/\/+$/, "") || "/")) : baseName(path);
      if (isTop && /\/$/.test(path) && path !== "/") base = baseName(path.replace(/\/+$/, ""));
      const f = { path, base, depth, node, start, prune: false, denied };
      if (!opt.depth && depth >= opt.mindepth) expr(f);
      if (quit) return;
      if (node.type === "dir" && depth < opt.maxdepth && !(f.prune && !opt.depth)) {
        let names = null;
        try { names = fs.readdir(path); } catch (e) {
          if (!(e instanceof FsError)) throw e;
          ctx.err(P + ": " + quoteL(path) + ": " + e.message + "\n");
          status = 1;
        }
        ancestors.push(node);
        try {
          if (names) for (const nm of names) {
            visit(path.endsWith("/") ? path + nm : path + "/" + nm, depth + 1, start, false, node);
            if (quit) return;
          }
        } finally { ancestors.pop(); }
      }
      if (opt.depth && depth >= opt.mindepth) expr(f);
    };
    for (const s of starts) {
      if (s === "") { ctx.err(P + ": " + quoteL("") + ": No such file or directory\n"); status = 1; continue; }
      visit(s, 0, s, true);
      if (quit) break;
    }
    for (const b of batches) flushBatch(b);
    return status;
  }
  G.register("find", {
    pkg: "findutils", version: "4.11.0", summary: "search for files in a directory hierarchy",
    usage: "find [-H] [-L] [-P] [starting-point...] [expression]", flags: FIND_TESTS, ownHelp: true, versionText: FIND_VERSION,
    description: ["find walks the directory tree under each starting point (default: the current directory) and evaluates the " +
      "expression for every file: tests (-name, -type, -size, -mtime...), operators (! -o and the implicit -a, with parentheses) and " +
      "actions (-print, -exec, -delete...). Without an action, every file the expression accepts is printed.",
    "Note that a real find visits a directory's entries in the order the file system returns them; this sandbox visits them in name order."],
    examples: [["find . -name '*.txt'", "every .txt file below here"], ["find data -type f -size +1k", "files bigger than 1 KiB"],
      ["find . -mtime -7", "changed in the last week"], ["find src -name '*.c' -exec wc -l {} +", "count lines in each C file"],
      ["find /tmp -type f -empty -delete", "remove empty files"]],
    seeAlso: ["xargs", "locate", "ls"],
    fn: findMain,
  });

  /* ---------------------------------------------------------------- */
  /* xargs                                                              */
  /* ---------------------------------------------------------------- */
  function xargsMain(ctx) {
    const P = "xargs";
    const r = G.getopt(ctx.args, {
      short: "0a:d:E:e::I:i::L:l::n:oP:prs:tx", permute: false,
      long: { null: "0", "arg-file": "a:", delimiter: "d:", eof: "e::", "replace": "i::", "max-lines": "l::", "max-args": "n:",
        "open-tty": "o", "max-procs": "P:", interactive: "p", "no-run-if-empty": "r", "max-chars": "s:", verbose: "t", exit: "x",
        "process-slot-var": "process-slot-var:", "show-limits": "show-limits" },
    });
    if (r.error) { ctx.err(P + ": " + r.error + "\nTry 'xargs --help' for more information.\n"); return 1; }
    const o = r.opts;
    let replace = null, maxLines = null, maxArgs = null, eof = null;
    const excl = (option, offending) => ctx.err(P + ": warning: options " + offending + " and " + option + " are mutually exclusive, ignoring previous " + offending + " value\n");
    const badNum = (v, k, min) => {
      if (/^[-+]?\d+$/.test(v)) ctx.err(P + ": value " + v + " for -" + k + " option should be >= " + (min == null ? 1 : min) + "\nTry 'xargs --help' for more information.\n");
      else ctx.err(P + ": invalid number \"" + v + "\" for -" + k + " option\nTry 'xargs --help' for more information.\n");
      return 1;
    };
    for (const [k, v] of r.order) {
      if (k === "I" || k === "i") {
        replace = k === "i" && v === "" ? "{}" : v;
        if (maxArgs != null) { excl("--replace/-I/-i", "--max-args"); maxArgs = null; }
        if (maxLines != null) { excl("--replace/-I/-i", "--max-lines"); maxLines = null; }
      }
      if (k === "L" || k === "l") {
        const s2 = k === "l" && v === "" ? "1" : v;
        if (!/^\d+$/.test(s2) || +s2 < 1) return badNum(s2, k);
        maxLines = +s2;
        const name = k === "L" ? "-L" : "--max-lines/-l";
        if (maxArgs != null) { excl(name, "--max-args"); maxArgs = null; }
        if (replace != null) { excl(name, "--replace"); replace = null; }
      }
      if (k === "n") {
        if (!/^\d+$/.test(v) || +v < 1) return badNum(v, "n");
        maxArgs = +v;
        if (maxLines != null) { excl("--max-args/-n", "--max-lines"); maxLines = null; }
        if (replace != null) {
          if (maxArgs === 1) maxArgs = null;
          else { excl("--max-args/-n", "--replace"); replace = null; }
        }
      }
      if (k === "E") eof = v;
      if (k === "e") eof = v === "" ? null : v;
      if (k === "P" && !/^\d+$/.test(v)) return badNum(v, "P", 0);
      if (k === "s" && !/^\d+$/.test(v)) return badNum(v, "s");
      if (k === "s" && +v < 1) ctx.err(P + ": value " + v + " for -s option should be >= 1\n");   // a warning: GNU goes on with 1
    }
    if (o["show-limits"]) {
      ctx.err("Your environment variables take up 1024 bytes\nPOSIX upper limit on argument length (this system): 2091080\n" +
        "POSIX smallest allowable upper limit on argument length (all systems): 4096\nMaximum length of command we could actually use: 2090056\n" +
        "Size of command buffer we are actually using: 131072\nMaximum parallelism (--max-procs must be no greater): 2147483647\n");
    }
    let delim = null;
    if (o.d != null) {
      const d = o.d;
      if (d.length === 1) delim = d;
      else if (/^\\[abfnrtv\\]$/.test(d)) delim = { a: "\x07", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v", "\\": "\\" }[d[1]];
      else if (/^\\0[0-7]*$/.test(d)) delim = String.fromCharCode(parseInt(d.slice(1), 8));
      else if (/^\\x[0-9a-fA-F]+$/.test(d)) delim = String.fromCharCode(parseInt(d.slice(2), 16));
      else { ctx.err(P + ": Invalid input delimiter specification " + d + ": the delimiter must be either a single character or an escape sequence starting with \\.\n"); return 1; }
    }
    if (o["0"]) delim = "\0";
    let input;
    if (o.a != null) {
      try { input = o.a === "-" ? ctx.stdin : ctx.fs.read(o.a); } catch (e) { if (!(e instanceof FsError)) throw e; ctx.err(P + ": Cannot open input file " + quoteL(o.a) + ": " + e.message + "\n"); return 1; }
    } else input = ctx.stdin;
    const cmd = r.rest.length ? r.rest : ["echo"];
    // tokenize into items, remembering line boundaries (for -L)
    const items = []; // { arg, lineEnd }
    let inputError = null;
    if (delim != null) {
      const parts = input.split(delim);
      if (parts.length && parts[parts.length - 1] === "") parts.pop();
      for (const p of parts) { if (eof != null && p === eof) break; items.push({ arg: p, lineEnd: true }); }
    } else if (replace != null) {
      // -I: each line is one argument; leading blanks are ignored, quotes still processed
      const lines = input.split("\n");
      if (lines.length && lines[lines.length - 1] === "") lines.pop();
      for (const line0 of lines) {
        const line = line0.replace(/^[ \t]+/, "");
        if (line === "") continue;
        const t = xargsWords(line);
        if (t.error) { inputError = t.error; break; }
        if (eof != null && t.words[0] === eof) break;
        items.push({ arg: unquoteLine(line), lineEnd: true });
      }
    } else {
      const t = xargsWords(input);
      for (const w of t.words) {
        if (eof != null && w.arg === eof) break;
        items.push(w);
      }
      if (t.error) inputError = t.error;
    }
    let status = 0;
    const slotEnv = o["process-slot-var"] != null ? { [o["process-slot-var"]]: "0" } : undefined;
    const finish = (st) => {
      if (inputError) { ctx.err(P + ": " + inputError + "\n"); return 1; }
      return st;
    };
    const run = (argv) => {
      if (o.t || o.p) ctx.err(argv.map(shQuote).join(" ") + (o.p ? " ?..." : "\n"));
      if (o.p) {
        let yes;
        if (ctx.stdinTTY) { ctx.err("y\n"); yes = true; } else yes = false;
        if (!yes) return 0;
      }
      const bad = execCheck(ctx, argv[0]);
      if (bad) { ctx.err(P + ": failed to run command " + quoteL(argv[0]) + ": " + bad.msg + "\n"); return bad.status; }
      const res = ctx.sh.runArgv(argv, { stdin: "", env: slotEnv });
      if (res.stdout) ctx.out(res.stdout);
      if (res.stderr) ctx.err(res.stderr);
      if (res.status === 127) return 127;
      if (res.status === 126) return 126;
      if (res.status === 255) { ctx.err(P + ": " + argv[0] + ": exited with status 255; aborting\n"); return 124; }
      if (res.status >= 128) return 125;
      if (res.status !== 0) return 123;
      return 0;
    };
    const maxChars = o.s != null ? Math.max(1, +o.s) : 131072;
    const cmdLen = cmd.reduce((n, a) => n + byteLen(a) + 1, 0);
    if (cmdLen > maxChars) { ctx.err(P + ": cannot fit single argument within argument list size limit\n"); return 1; }
    if (!items.length) {
      if (o.r || replace != null || inputError) return finish(0);
      return finish(run(cmd.slice()));
    }
    let k = 0;
    while (k < items.length) {
      let batch = [];
      if (replace != null) {
        batch = [items[k++]];
        const argv = cmd.map((a) => a.split(replace).join(batch[0].arg));
        const st = run(argv);
        if (st === 127 || st === 126 || st === 124) return st;
        if (st) status = st;
        continue;
      }
      let lines = 0, chars = cmdLen;
      while (k < items.length) {
        const it = items[k];
        if (maxArgs != null && batch.length >= maxArgs) break;
        const len = byteLen(it.arg) + 1;
        if (chars + len > maxChars) {
          if (!batch.length) { ctx.err(P + ": argument line too long\n"); return 1; }
          if (o.x && (maxArgs != null || maxLines != null)) { ctx.err(P + ": argument list too long\n"); return 1; }
          break;
        }
        batch.push(it);
        chars += len;
        k++;
        if (maxLines != null && it.lineEnd) { lines++; if (lines >= maxLines) break; }
      }
      if (o.x && maxArgs != null && batch.length < maxArgs && k < items.length) { ctx.err(P + ": argument list too long\n"); return 1; }
      const st = run(cmd.concat(batch.map((x) => x.arg)));
      if (st === 127 || st === 126 || st === 124) return st;
      if (st) status = st;
    }
    return finish(status);
  }
  // xargs' default input splitting: blanks and newlines separate, quotes and
  // backslashes escape; a quote may not span lines. Returns { words: [{arg,
  // lineEnd}], error } (error: the message for an unmatched quote).
  function xargsWords(input) {
    const words = [];
    let cur = null, i = 0, prevBlank = false;
    const n = input.length;
    while (i < n) {
      const c = input[i];
      if (c === "\n") {
        if (cur != null) { words.push({ arg: cur, lineEnd: true }); cur = null; }
        else if (words.length && !prevBlank) words[words.length - 1].lineEnd = true;
        prevBlank = false; i++; continue;
      }
      if (c === " " || c === "\t") { if (cur != null) { words.push({ arg: cur, lineEnd: false }); cur = null; } prevBlank = true; i++; continue; }
      prevBlank = false;
      if (c === "'" || c === '"') {
        let k = i + 1;
        while (k < n && input[k] !== c && input[k] !== "\n") k++;
        if (k >= n || input[k] !== c) return { words, error: "unmatched " + (c === "'" ? "single" : "double") + " quote; by default quotes are special to xargs unless you use the -0 option" };
        cur = (cur || "") + input.slice(i + 1, k);
        i = k + 1;
        continue;
      }
      if (c === "\\") { if (i + 1 < n) cur = (cur || "") + input[i + 1]; i += 2; continue; }
      cur = (cur || "") + c;
      i++;
    }
    if (cur != null) words.push({ arg: cur, lineEnd: true });
    return { words };
  }
  function unquoteLine(line) {
    let out = "", i = 0;
    while (i < line.length) {
      const c = line[i];
      if (c === "'" || c === '"') { const k = line.indexOf(c, i + 1); if (k < 0) { out += line.slice(i + 1); break; } out += line.slice(i + 1, k); i = k + 1; continue; }
      if (c === "\\" && i + 1 < line.length) { out += line[i + 1]; i += 2; continue; }
      if (c === "\\") { i++; continue; }
      out += c; i++;
    }
    return out;
  }
  // how GNU tools quote an argument for display (quotearg's shell-escape style)
  function shQuote(a) {
    if (a === "") return "''";
    if (/^[A-Za-z0-9_@%+=:,.\/\u0080-\uffff-]+$/.test(a)) return a;
    if (/[\x00-\x1f\x7f]/.test(a)) {
      // control characters go in $'...' pieces: 'it'\''s here'$'\n'
      const esc = { "\n": "\\n", "\t": "\\t", "\r": "\\r", "\x07": "\\a", "\b": "\\b", "\f": "\\f", "\v": "\\v", "\x1b": "\\E" };
      return a.split(/([\x00-\x1f\x7f]+)/).filter((x) => x !== "").map((x) => (/^[\x00-\x1f\x7f]/.test(x)
        ? "$'" + Array.from(x, (c) => esc[c] || "\\" + c.charCodeAt(0).toString(8).padStart(3, "0")).join("") + "'"
        : "'" + x.replace(/'/g, "'\\''") + "'")).join("");
    }
    if (a.indexOf("'") < 0) return "'" + a + "'";
    if (!/["$`\\!]/.test(a)) return '"' + a + '"';
    return "'" + a.replace(/'/g, "'\\''") + "'";
  }
  // Would execvp() find argv0? null when yes, else { msg, status } as xargs and find report it.
  function execCheck(ctx, name) {
    const fs = ctx.fs;
    if (name.indexOf("/") >= 0) {
      let n;
      try { n = fs.stat(name); } catch (e) { if (!(e instanceof FsError)) throw e; return { msg: e.message, status: e.code === "EACCES" ? 126 : 127 }; }
      if (n.type === "dir" || !fs._can(n, "x")) return { msg: "Permission denied", status: 126 };
      return null;
    }
    const r = ctx.sh.lookup(name, true);
    if (r.kind === "missing") return { msg: "No such file or directory", status: 127 };
    if (r.kind === "denied") return { msg: "Permission denied", status: 126 };
    return null;
  }
  G.register("xargs", {
    pkg: "findutils", version: "4.11.0", summary: "build and execute command lines from standard input",
    usage: "xargs [OPTION]... COMMAND [INITIAL-ARGS]...",
    flags: { "-0": "items are separated by a null, not whitespace", "--null": "items are separated by a null, not whitespace",
      "-a": "read arguments from FILE, not standard input", "--arg-file": "read arguments from FILE, not standard input",
      "-d": "items in input stream are separated by CHARACTER, not by blank space", "--delimiter": "items in input stream are separated by CHARACTER, not by blank space",
      "-E": "set logical EOF string; if END occurs as a line of input, the rest of the input is ignored", "-e": "equivalent to -E END if END is specified", "--eof": "equivalent to -E END if END is specified",
      "-I": "replace R in INITIAL-ARGS with names read from standard input, one per line", "-i": "same as -I R (default {})", "--replace": "same as -I R (default {})",
      "-L": "use at most MAX-LINES non-blank input lines per command line", "-l": "same as -L 1 (or -L MAX-LINES)", "--max-lines": "use at most MAX-LINES non-blank input lines per command line",
      "-n": "use at most MAX-ARGS arguments per command line", "--max-args": "use at most MAX-ARGS arguments per command line",
      "-o": "reopen stdin as /dev/tty in the child process before executing the command", "--open-tty": "reopen stdin as /dev/tty in the child process",
      "-P": "run at most MAX-PROCS processes at a time (here they run one after another)", "--max-procs": "run at most MAX-PROCS processes at a time",
      "-p": "prompt before running commands", "--interactive": "prompt before running commands",
      "-r": "if there are no arguments, then do not run COMMAND", "--no-run-if-empty": "if there are no arguments, then do not run COMMAND",
      "-s": "limit length of command line to MAX-CHARS", "--max-chars": "limit length of command line to MAX-CHARS",
      "--show-limits": "show limits on command-line length",
      "-t": "print commands before executing them", "--verbose": "print commands before executing them",
      "-x": "exit if the size (see -s) is exceeded", "--exit": "exit if the size (see -s) is exceeded" },
    versionText: XARGS_VERSION,
    description: ["xargs reads items from standard input, separated by blanks or newlines (quotes and backslashes protect them), " +
      "and runs COMMAND (default echo) with as many of them as fit as extra arguments. It is the usual partner of find: " +
      "find . -name '*.log' -print0 | xargs -0 rm.",
    "Exit status: 0 on success, 123 if any run of COMMAND failed, 124 if it exited with 255, 126 if it could not run, 127 if it was not found."],
    examples: [["find . -name '*.txt' | xargs wc -l", "count lines in every .txt file"], ["printf '%s\\n' a b c d | xargs -n 2", "two arguments per command"],
      ["ls *.txt | xargs -I {} cp {} {}.bak", "one command per name, placed where {} is"], ["find . -type f -print0 | xargs -0 -t ls -l", "safe with spaces in names, showing each command"]],
    seeAlso: ["find"],
    fn: xargsMain,
  });

  /* ---------------------------------------------------------------- */
  /* locate, updatedb (findutils LOCATE02 database)                     */
  /* ---------------------------------------------------------------- */
  const LOCATE_DB = "/var/lib/locate/mlocate.db";
  const PRUNE = ["/tmp", "/var/tmp", "/proc", "/sys", "/dev", "/run", "/media", "/mnt"];
  function buildLocateDb(fs, prune, roots) {
    const paths = [];
    const walk = (p, node) => {
      paths.push(p);
      if (node.type !== "dir") return;
      for (const name of Array.from(node.children.keys()).sort(G.cmpBytes)) {
        const cp = p === "/" ? "/" + name : p + "/" + name;
        if (prune.indexOf(cp) >= 0) { paths.push(cp); continue; }
        walk(cp, node.children.get(name));
      }
    };
    for (const r of roots) { const n = tryStat(fs, r, false); if (n) walk(r, n); }
    // LOCATE02: front-compressed, sorted
    paths.sort(G.cmpBytes);
    let out = "\0LOCATE02\0", prev = "", prevCount = 0;
    for (const p of paths) {
      const b = enc(p);
      let common = 0;
      while (common < prev.length && common < b.length && prev[common] === b[common]) common++;
      const diff = common - prevCount;
      if (diff >= -127 && diff <= 127) out += String.fromCharCode(diff & 255);
      else out += "\x80" + String.fromCharCode((diff >> 8) & 255, diff & 255);
      out += b.slice(common) + "\0";
      prev = b; prevCount = common;
    }
    return { db: out, count: paths.length };
  }
  function readLocateDb(s) {
    if (!s.startsWith("\0LOCATE02\0")) return null;
    const out = [];
    let pos = 10, prev = "", count = 0;
    while (pos < s.length) {
      let d = s.charCodeAt(pos++);
      if (d === 0x80) { d = (s.charCodeAt(pos) << 8) | s.charCodeAt(pos + 1); if (d & 0x8000) d -= 0x10000; pos += 2; }
      else if (d > 127) d -= 256;
      count += d;
      const z = s.indexOf("\0", pos);
      const suffix = s.slice(pos, z < 0 ? s.length : z);
      pos = z < 0 ? s.length : z + 1;
      prev = prev.slice(0, count) + suffix;
      out.push(dec(prev));
    }
    return out;
  }
  G.seedHooks.push((fs) => {
    const r = buildLocateDb(fs, PRUNE, ["/"]);
    fs._put("/var/lib/locate", "dir", { mode: 0o755, uid: 0, gid: 0, mtime: G.NOW - 7 * 3600000 });
    fs._put(LOCATE_DB, "file", { mode: 0o644, uid: 0, gid: 0, data: r.db, mtime: G.NOW - 7 * 3600000, atime: G.NOW - 7 * 3600000, ctime: G.NOW - 7 * 3600000 });
  });
  G.register("updatedb", {
    pkg: "findutils", version: "4.11.0", summary: "update a file name database",
    usage: "updatedb [--localpaths='dir1 dir2...'] [--prunepaths='dir1 dir2...'] [--output=dbfile]",
    flags: { "--localpaths": "directories to put in the database (default /)", "--prunepaths": "directories not to put in the database",
      "--output": "the database file to build (default " + LOCATE_DB + ")", "--findoptions": "accepted for compatibility" },
    versionText: "updatedb (GNU findutils) 4.11.0\nCopyright (C) 2026 Free Software Foundation, Inc.\nLicense GPLv3+: GNU GPL version 3 or later <https://gnu.org/licenses/gpl.html>.\nThis is free software: you are free to change and redistribute it.\nThere is NO WARRANTY, to the extent permitted by law.\n",
    description: ["updatedb walks the file system and writes the list of every file name into the database that locate searches. " +
      "Systems run it once a day; files made since then are missing from locate's answers until it runs again.",
    "On a real system it must run as root (sudo updatedb); in this sandbox anyone may run it. The database here is in findutils' LOCATE02 format at " + LOCATE_DB + "."],
    seeAlso: ["locate", "find"],
    fn(ctx) {
      const fs = ctx.fs;
      let local = ["/"], prune = PRUNE.slice(), output = LOCATE_DB;
      for (const a of ctx.args) {
        let m;
        if ((m = /^--localpaths=(.*)$/.exec(a))) local = m[1].split(/\s+/).filter(Boolean);
        else if ((m = /^--prunepaths=(.*)$/.exec(a))) prune = m[1].split(/\s+/).filter(Boolean);
        else if ((m = /^--output=(.*)$/.exec(a))) output = m[1];
        else if (/^--(findoptions|netpaths|netuser|old-format|localuser|dbformat|prunefs)=/.test(a)) continue;
        else { ctx.err("updatedb: unknown option " + a + "\nUsage: updatedb [--findoptions='-option1 -option2...'] [--localpaths='dir1 dir2...'] [--netpaths='dir1 dir2...'] [--prunepaths='dir1 dir2...'] [--prunefs='fs1 fs2...'] [--output=dbfile] [--netuser=user] [--localuser=user] [--dbformat] [--version] [--help]\n"); return 1; }
      }
      const r = buildLocateDb(fs, prune, local);
      try {
        const n = tryStat(fs, output);
        if (n && output === LOCATE_DB) { n.data = r.db; n.size = r.db.length; n.mtime = n.ctime = fs.now(); }
        else {
          if (output === LOCATE_DB && !tryStat(fs, "/var/lib/locate")) fs._put("/var/lib/locate", "dir", { mode: 0o755, uid: 0, gid: 0 });
          if (output === LOCATE_DB) fs._put(LOCATE_DB, "file", { mode: 0o644, uid: 0, gid: 0, data: r.db, mtime: fs.now() });
          else fs.write(output, r.db);
        }
      } catch (e) { if (!(e instanceof FsError)) throw e; ctx.err("updatedb: " + output + ": " + e.message + "\n"); return 1; }
      return 0;
    },
  });
  G.register("locate", {
    pkg: "findutils", version: "4.11.0", summary: "list files in databases that match a pattern", usage: "locate [OPTION]... PATTERN...",
    flags: { "-b": "match only the base name of path names", "--basename": "match only the base name of path names",
      "-c": "only print the number of matches", "--count": "only print the number of matches",
      "-d": "use DBPATH instead of the default database", "--database": "use DBPATH instead of the default database",
      "-e": "only print entries for files that still exist", "--existing": "only print entries for files that still exist",
      "-i": "ignore case distinctions when matching patterns", "--ignore-case": "ignore case distinctions when matching patterns",
      "-l": "limit output (or counting) to LIMIT entries", "--limit": "limit output (or counting) to LIMIT entries",
      "-0": "separate entries with NUL on output", "--null": "separate entries with NUL on output",
      "-r": "PATTERN is a regular expression", "--regex": "PATTERN is a regular expression",
      "-S": "print statistics about each database", "--statistics": "print statistics about each database",
      "-A": "print only entries that match all patterns", "--all": "print only entries that match all patterns",
      "-w": "match the whole path name (default)", "--wholename": "match the whole path name (default)" },
    versionText: "locate (GNU findutils) 4.11.0\nCopyright (C) 2026 Free Software Foundation, Inc.\nLicense GPLv3+: GNU GPL version 3 or later <https://gnu.org/licenses/gpl.html>.\nThis is free software: you are free to change and redistribute it.\nThere is NO WARRANTY, to the extent permitted by law.\n\nWritten by Eric B. Decker, James Youngman, and Kevin Dalley.\n",
    description: ["locate prints the file names in its database that contain PATTERN. A PATTERN with wildcards (* ? [) must match the whole name instead. " +
      "It answers instantly because it never looks at the disk, only at the list updatedb wrote earlier, so new files are missing and " +
      "deleted files still appear until updatedb runs again (-e checks that each file still exists)."],
    examples: [["locate notes", "every path containing notes"], ["locate -i '*.CSV'", "case-insensitive wildcard"], ["locate -c .txt", "how many"],
      ["touch new.txt; locate new.txt; sudo updatedb; locate new.txt", "why the database must be refreshed"]],
    seeAlso: ["updatedb", "find"],
    fn(ctx) {
      const fs = ctx.fs, P = "locate";
      const r = G.getopt(ctx.args, { short: "bcd:eEil:0rSAwPLHm", long: { basename: "b", count: "c", database: "d:", existing: "e", "non-existing": "E",
        "ignore-case": "i", limit: "l:", null: "0", regex: "r", regextype: "regextype:", statistics: "S", all: "A", wholename: "w", "follow": "L", nofollow: "P" } });
      if (r.error) { ctx.err(P + ": " + r.error + "\nUsage: locate [-d path | --database=path] [-e | -E | --[non-]existing]\n      [-i | --ignore-case] [-w | --wholename] [-b | --basename] \n      [--limit=N | -l N] [-S | --statistics] [-0 | --null] [-c | --count]\n      [-P | -H | --nofollow] [-L | --follow] [-m | --mmap] [-s | --stdio]\n      [-A | --all] [-p | --print] [-r | --regex] [--regextype=TYPE]\n      [--max-database-age D] [--version] [--help]\n      pattern...\n"); return 1; }
      const o = r.opts;
      const dbPath = o.d || ctx.env.LOCATE_PATH || LOCATE_DB;
      let raw;
      try { raw = bytesOf(fs.read(dbPath)); } catch (e) {
        if (!(e instanceof FsError)) throw e;
        ctx.err(P + ": can not stat () " + quoteL(dbPath) + ": " + e.message + "\n");
        return 1;
      }
      const list = readLocateDb(raw);
      if (!list) { ctx.err(P + ": " + dbPath + ": not a valid locate database\n"); return 1; }
      if (o.S) {
        ctx.out("Database " + dbPath + " is in the LOCATE02 format.\nLocate database size: " + raw.length + " bytes\nAll Filenames: " + list.length + "\n" +
          "File names have a cumulative length of " + list.reduce((a, b) => a + byteLen(b), 0) + " bytes.\n");
        if (!r.rest.length) return 0;
      }
      if (!r.rest.length) { ctx.err(P + ": no pattern to search for specified\n"); return 1; }
      let matchers;
      try { matchers = r.rest.map((p) => {
        if (o.r) {
          // findutils' default (emacs) syntax: ( { | are literal, \( \{ \| are special; the match is not anchored
          const bad = breError(p);
          if (bad) throw new LocateRegexError(bad);
          let re;
          try { const a = regexToJs(p, o.regextype || "emacs", o.i).source; re = new RegExp(a.slice(4, -2), o.i ? "i" : ""); } catch (e) { throw new LocateRegexError("Invalid regular expression"); }
          return (s) => re.test(s);
        }
        if (G.hasGlobMagic(p)) { const re = new RegExp("^" + G.globSource(p) + "$", o.i ? "is" : "s"); return (s) => re.test(s); }
        const needle = o.i ? p.toLowerCase() : p;
        return (s) => (o.i ? s.toLowerCase() : s).indexOf(needle) >= 0;
      }); } catch (e) { if (!(e instanceof LocateRegexError)) throw e; ctx.err(P + ": " + e.m + "\n"); return 1; }
      const limit = o.l != null ? parseInt(o.l, 10) : Infinity;
      let n = 0;
      for (const path of list) {
        const subject = o.b ? baseName(path) : path;
        const ok = o.A ? matchers.every((m) => m(subject)) : matchers.some((m) => m(subject));
        if (!ok) continue;
        if (o.e && !fs.lexists(path)) continue;
        if (o.E && fs.lexists(path)) continue;
        n++;
        if (!o.c) ctx.out(path + (o["0"] ? "\0" : "\n"));
        if (n >= limit) break;
      }
      if (o.c) ctx.out(n + "\n");
      return n ? 0 : 1;
    },
  });
  G.knownButMissing = G.knownButMissing || new Set();
  G.missingNotes = G.missingNotes || {};
  // Compressors and helpers this sandbox leaves out (gzip is the one it has).
  const other = "(" + "%s compresses files like gzip but is not in this sandbox. Use gzip here; tar -z uses it too.)\n";
  for (const name of ["bzip2", "bunzip2", "bzcat", "xz", "unxz", "xzcat", "lzma", "zstd", "zip", "unzip"]) {
    if (G.commands[name]) continue;
    G.knownButMissing.add(name);
    if (!G.missingNotes[name]) G.missingNotes[name] = other.replace("%s", name);
  }
  for (const name of ["zmore", "znew", "zforce", "gzexe", "zegrep", "zfgrep", "frcode", "rmt"]) if (!G.commands[name]) G.knownButMissing.add(name);
})();
