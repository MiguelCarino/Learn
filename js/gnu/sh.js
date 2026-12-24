/* =====================================================================
   Carino Learn — GNU terminal engine (window.GNUSH)
   A bash-subset shell, an in-memory POSIX-like file system and a seed
   GNU/Linux tree, all in plain browser JavaScript. No libraries.
   Command files (js/gnu/cmd-*.js) register programs into it; the
   terminal UI drives it with sh.run(line).

   ---------------------------------------------------------------------
   API (what command files and the UI code against)
   ---------------------------------------------------------------------
   GNUSH.register(name, def)
     def = { pkg: "coreutils", summary: "one line", usage: "ls [OPTION]... [FILE]...",
             flags: { "-l": "use a long listing format", "--all": "...", ... },
             fn(ctx) { ...; return exitStatus },      // SYNCHRONOUS
             sim: true,          // optional: teaching simulation, not faithful
             version: "9.11",    // optional: overrides GNUSH.pkgVersions[pkg]
             versionText: "...", // optional: full --version text
             ownHelp: true,      // optional: fn handles --help/--version itself
             description: "paragraph" | ["p1","p2"], examples: [["cmd","what it does"]],
             seeAlso: ["cat", "less"] }   // optional, used by man/info
     Register each alias separately. GNUSH.commands[name] -> def (programs win
     over builtins here, so `man echo` shows coreutils' page when present).
     GNUSH.programs[name] -> non-builtin defs; GNUSH.builtins[name] -> bash
     builtins (pkg "bash"). When a name is both, the shell runs the builtin
     (like bash); /usr/bin/NAME, `env NAME` and `command -p` reach the program.
     Unless def.ownHelp, the engine answers --help (usage + flags) and
     --version ("<name> (GNU <pkg>) <version>") before calling fn.

   ctx (given to fn):
     argv (argv[0] = name), args (argv without argv[0]), name,
     stdin  string, "" when none (binary = latin1 "byte string", codes 0-255),
     stdinTTY true when stdin is the terminal (nothing redirected or piped),
     out(str) / err(str): append to stdout / stderr. out() throws GNUSH.SIGPIPE
       once the stage's output passes GNUSH.PIPE_CAP; let it propagate.
     fs (the VFS), env (copy of exported vars; mutate freely), sh (the Shell;
       sh.run(line, {stdin}) runs a nested command line in a subshell and returns
       {status, stdout, stderr}; sh.runArgv(argv, {stdin, env, clearEnv}) runs
       ONE command from an argv array, no re-parsing or quoting: use it for
       xargs, find -exec, env, nice, nohup, timeout, time, watch...), user {name, uid, gid, groups}, now() virtual
       clock in ms, tty (stdout is the terminal), cols (80), cwd,
     getopt(spec) = GNUSH.getopt(ctx.args, spec) with messages prefixed by name,
     usage(msg, status=1): prints "name: msg" + "Try 'name --help' ..." and
       returns status, so `return ctx.usage(r.error)`.
     fail(e, path): prints "name: path: No such file or directory" style for a
       thrown GNUSH.FsError (rethrows anything else) and returns 1.
   Throwing a GNUSH.FsError out of fn prints "name: path: message", status 1.
   fn runs synchronously: never wrap ctx.out() in a catch-all. Let GNUSH.SIGPIPE
   and any error that is not your own propagate (catch FsError specifically),
   or a looping command can never be stopped. Text is ordinary (Unicode) JS
   strings; binary data is latin1 "byte strings" (GNUSH.utf8ToBytes(s).length
   counts bytes the way wc -c does).

   GNUSH.getopt(args, { short: "alhn:", long: { all: "a", lines: "n:",
                 "human-readable": "h", color: "color::" }, permute: true })
     -> { opts, rest, error, lists, order }
     opts.a === true (opts.v === 2 for -vv), opts.n === "5" (last one wins);
     lists.n = every value given; order = [[key, value], ...] in command-line
     order. Long values: a short letter (inherits its ":" from short), "x:"
     (requires an argument), "x::" (optional, only as --opt=value), or a
     long-only key. permute:false stops at the first operand (env, xargs...).
     error is GNU text WITHOUT the program name ("invalid option -- 'z'");
     print it with ctx.usage(error).

   VFS (ctx.fs, GNUSH.fs of the most recent shell, sh.fs). Paths are relative
   to fs.cwd. Errors throw GNUSH.FsError { code, path, message } where message
   is the strerror text ("No such file or directory"). Nodes:
     { type: "file"|"dir"|"symlink"|"fifo"|"chr"|"blk", data, target, mode,
       uid, gid, size, atime, mtime, ctime, ino, nlink, rdev }
   (treat nodes as read-only; change them through the methods below)
     abs(p) lexical absolute path   cwd   chdir(p)   stat(p)   lstat(p)
     exists(p)   isDir(p)   read(p, {bytes})   write(p, data, {append, mode})
     readdir(p)   mkdir(p, {parents, mode})   rmdir(p)   unlink(p)
     rename(a, b)   link(a, b)   symlink(target, p)   readlink(p)
     chmod(p, mode)   chown(p, uid, gid)  (-1 keeps)   utimes(p, atime, mtime)
     mknod(p, type, mode, rdev)   realpath(p)   glob(pattern)   access(p, "r"|"w"|"x")
     users() groups() -> parsed /etc/passwd, /etc/group;  userName(uid)
     groupName(gid)  uidOf(name)  gidOf(name)  homeOf(name)
     df() -> [{ source, fstype, size, used, avail, mount }] (bytes)
     mountOf(p) -> the df() entry holding p;   du helpers: walk(p, fn)
     now() virtual clock; umask (number)
   /dev/null discards, /dev/zero and /dev/urandom give `bytes` (default 64 KiB,
   max 4 MiB) of zeros / deterministic pseudo-random bytes, /dev/stdin reads
   the running command's stdin, /dev/stdout and /dev/stderr write to its output.

   Shell: GNUSH.createShell({ files: {path: data}, cwd, interactive: true,
                              env: {...}, seed: true }) -> sh
     sh.run(line, {stdin}) -> { status, stdout, stderr, chunks: [{fd, text}],
                                trace, clear?, exit? }
     trace: one entry per simple command, in order: { cmd, argv, stdin, stdout,
       stderr, status, pipelineIndex, stageIndex } (strings capped at 64 KiB).
     sh.history, sh.cwd, sh.env (snapshot of exported vars), sh.vars, sh.fs,
     sh.getVar(n), sh.setVar(n, v), sh.prompt() ("[learner@gnu ~]$ "),
     sh.onRun(fn(line, result)), sh.complete(lineUpToCursor) ->
     { candidates, replaceFrom }, sh.explain(line).
   GNUSH.explain(line, sh?) -> [{ text, kind: "cmd"|"flag"|"arg"|"op"|"redir"|
     "var"|"string", note, start, end }].
   GNUSH.SIGPIPE, GNUSH.FsError, GNUSH.knownButMissing (Set of GNU program names
   this sandbox lacks; add to it), GNUSH.binfmt (binfmt.elf = fn(ctx, node)
   runs files whose data starts "\x7fELF"), GNUSH.seed(fs), GNUSH.seedHooks
   (push fn(fs) to add files to every new sandbox), GNUSH.seedManifest(),
   GNUSH.version, GNUSH.NOW (the virtual "now", 2026-12-16T09:00:00Z).
   Helpers: GNUSH.quote(s) ('nope' for messages), GNUSH.quotef(s) (quotes only
   when needed), GNUSH.strerror(code), GNUSH.globToRegExp(pat),
   GNUSH.ereToRegExp(src, flags), GNUSH.bytesToUtf8 / utf8ToBytes, GNUSH.testEval
   (the `test` builtin: (args, ctx) -> status), GNUSH.helpText(name, def),
   GNUSH.versionText(name, def), GNUSH.manPage(name), GNUSH.usageError(ctx, msg).
   ===================================================================== */

(() => {
  "use strict";

  const G = (window.GNUSH = window.GNUSH || {});
  G.version = "1.0.0";
  G.NOW = Date.UTC(2026, 11, 16, 9, 0, 0);
  G.PIPE_CAP = 1024 * 1024;          // bytes one command may write to a stream
  G.TRACE_CAP = 64 * 1024;           // bytes kept per trace string
  G.MAX_STEPS = 100000;              // loop iterations per run
  G.MAX_MS = 4000;                   // wall-clock budget per run
  G.commands = G.commands || {};
  G.programs = G.programs || {};
  G.builtins = G.builtins || {};
  G.knownButMissing = G.knownButMissing || new Set();
  G.missingNotes = G.missingNotes || {};
  G.binfmt = G.binfmt || {};
  G.seedHooks = G.seedHooks || [];

  // Versions as shipped by Fedora 45 (checked against the real tools).
  G.pkgVersions = {
    coreutils: "9.11", grep: "3.12", sed: "4.10", gawk: "5.4.1", findutils: "4.11.0",
    tar: "1.35", gzip: "1.14", bash: "5.3.15(1)-release",
  };

  /* ---------------------------------------------------------------- */
  /* Signals and errors                                                 */
  /* ---------------------------------------------------------------- */
  const SIGPIPE = { name: "SIGPIPE", toString() { return "SIGPIPE"; } };
  G.SIGPIPE = SIGPIPE;

  const STRERR = {
    ENOENT: "No such file or directory", EEXIST: "File exists", ENOTDIR: "Not a directory",
    EISDIR: "Is a directory", EACCES: "Permission denied", ENOTEMPTY: "Directory not empty",
    ELOOP: "Too many levels of symbolic links", EINVAL: "Invalid argument",
    EXDEV: "Invalid cross-device link", EPERM: "Operation not permitted",
    EBUSY: "Device or resource busy", ENOSPC: "No space left on device",
    ENAMETOOLONG: "File name too long", EBADF: "Bad file descriptor",
    EROFS: "Read-only file system", ENXIO: "No such device or address",
  };
  G.strerror = (code) => STRERR[code] || code;

  class FsError extends Error {
    constructor(code, path, syscall) {
      super(STRERR[code] || code);
      this.name = "FsError";
      this.code = code;
      this.path = path;
      this.syscall = syscall || "";
    }
  }
  G.FsError = FsError;

  // Control-flow signals inside the shell (never escape sh.run).
  class ExitSig { constructor(status) { this.status = status; } }
  class ReturnSig { constructor(status) { this.status = status; } }
  class LoopSig { constructor(kind, n) { this.kind = kind; this.n = n; } }
  class LimitSig { constructor(msg) { this.msg = msg; } }
  class ShSyntax extends Error {
    constructor(msg, token, line, eof) { super(msg); this.token = token; this.line = line; this.eof = eof; }
  }
  class ExpErr { constructor(msg, status, fatal) { this.msg = msg; this.status = status == null ? 1 : status; this.fatal = fatal; } }

  /* ---------------------------------------------------------------- */
  /* Small helpers                                                      */
  /* ---------------------------------------------------------------- */
  const SAFE_Q = /^[A-Za-z0-9_@%+=:,./-]+$/;
  G.quote = (s) => "'" + String(s).replace(/'/g, "'\\''") + "'";
  G.quotef = (s) => {
    s = String(s);
    if (s !== "" && SAFE_Q.test(s)) return s;
    return G.quote(s);
  };

  G.utf8ToBytes = (s) => unescape(encodeURIComponent(s));
  G.bytesToUtf8 = (b) => { try { return decodeURIComponent(escape(b)); } catch (e) { return b; } };

  function pad(n, w, c) { n = String(n); while (n.length < w) n = (c || " ") + n; return n; }
  G.pad = pad;

  // Deterministic PRNG (mulberry32).
  function prng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  G.prng = prng;

  /* ---------------------------------------------------------------- */
  /* Glob patterns                                                      */
  /* ---------------------------------------------------------------- */
  const CLASSES = {
    alpha: "a-zA-Z", digit: "0-9", alnum: "a-zA-Z0-9", upper: "A-Z", lower: "a-z",
    space: " \\t\\n\\r\\f\\v", blank: " \\t", punct: "!-\\/:-@\\[-`{-~", xdigit: "0-9A-Fa-f",
    cntrl: "\\x00-\\x1f\\x7f", print: "\\x20-\\x7e", graph: "\\x21-\\x7e", word: "A-Za-z0-9_",
  };
  G.POSIX_CLASSES = CLASSES;

  // Parses a bracket expression starting at s[i] === "[". Returns {src, end}
  // (end = index after "]") or null when it is not a valid bracket expression.
  function bracketToRe(s, i) {
    let j = i + 1, neg = false, out = "";
    if (s[j] === "!" || s[j] === "^") { neg = true; j++; }
    let first = true;
    while (j < s.length) {
      const c = s[j];
      if (c === "]" && !first) return { src: "[" + (neg ? "^" : "") + out + "]", end: j + 1 };
      first = false;
      if (c === "[" && s[j + 1] === ":") {
        const k = s.indexOf(":]", j + 2);
        if (k > 0) {
          const name = s.slice(j + 2, k);
          if (CLASSES[name] != null) { out += CLASSES[name]; j = k + 2; continue; }
        }
      }
      if (c === "[" && (s[j + 1] === "=" || s[j + 1] === ".")) {
        const close = s[j + 1] + "]";
        const k = s.indexOf(close, j + 2);
        if (k > 0) { out += s.slice(j + 2, k).replace(/[\\\]\[^-]/g, "\\$&"); j = k + 2; continue; }
      }
      if (c === "\\" && j + 1 < s.length) { out += "\\" + s[j + 1]; j += 2; continue; }
      if (c === "-" ) { out += (out === "" || s[j + 1] === "]") ? "\\-" : "-"; j++; continue; }
      out += /[\]\[^\\]/.test(c) ? "\\" + c : c;
      j++;
    }
    return null;
  }

  // Shell pattern -> RegExp source. Backslash escapes a character.
  function globSrc(p) {
    let re = "";
    for (let i = 0; i < p.length; i++) {
      const c = p[i];
      if (c === "\\") {
        if (i + 1 < p.length) { re += escRe(p[++i]); } else re += "\\\\";
      } else if (c === "*") re += "[\\s\\S]*";
      else if (c === "?") re += "[\\s\\S]";
      else if (c === "[") {
        const b = bracketToRe(p, i);
        if (b) { re += b.src; i = b.end - 1; } else re += "\\[";
      } else re += escRe(c);
    }
    return re;
  }
  function escRe(c) { return c.replace(/[.*+?^${}()|[\]\\\/]/g, "\\$&"); }
  G.escapeRegExp = (s) => String(s).replace(/[.*+?^${}()|[\]\\\/]/g, "\\$&");
  const globCache = new Map();
  G.globToRegExp = (p, flags) => {
    const key = p + "\u0000" + (flags || "");
    let r = globCache.get(key);
    if (!r) {
      r = new RegExp("^" + globSrc(p) + "$", flags || "");
      if (globCache.size > 2000) globCache.clear();
      globCache.set(key, r);
    }
    return r;
  };
  G.globSource = globSrc;
  function hasGlobMagic(p) {
    for (let i = 0; i < p.length; i++) {
      const c = p[i];
      if (c === "\\") { i++; continue; }
      if (c === "*" || c === "?") return true;
      if (c === "[" && bracketToRe(p, i)) return true;
    }
    return false;
  }
  G.hasGlobMagic = hasGlobMagic;
  function unescapeGlob(p) { return p.replace(/\\([\s\S])/g, "$1"); }
  function escapeGlob(s) { return s.replace(/[\\*?[\]]/g, "\\$&"); }
  G.escapeGlob = escapeGlob;

  // POSIX ERE -> JS RegExp (bracket classes, escapes). Used by [[ =~ ]].
  G.ereToRegExp = (src, flags) => {
    let out = "";
    for (let i = 0; i < src.length; i++) {
      const c = src[i];
      if (c === "\\" && i + 1 < src.length) { out += "\\" + src[++i]; continue; }
      if (c === "[") {
        const b = bracketToRe(src, i);
        if (b) { out += b.src; i = b.end - 1; continue; }
      }
      if (c === "/") { out += "\\/"; continue; }
      out += c;
    }
    return new RegExp(out, flags || "");
  };

  /* ---------------------------------------------------------------- */
  /* VFS                                                                */
  /* ---------------------------------------------------------------- */
  const S_IFMT_CHAR = { file: "-", dir: "d", symlink: "l", fifo: "p", chr: "c", blk: "b", sock: "s" };
  G.typeChar = (t) => S_IFMT_CHAR[t] || "?";
  G.modeString = (node) => {
    const m = node.mode;
    const r = (b, ch) => (m & b ? ch : "-");
    let s = G.typeChar(node.type);
    s += r(0o400, "r") + r(0o200, "w");
    s += m & 0o4000 ? (m & 0o100 ? "s" : "S") : r(0o100, "x");
    s += r(0o40, "r") + r(0o20, "w");
    s += m & 0o2000 ? (m & 0o10 ? "s" : "S") : r(0o10, "x");
    s += r(0o4, "r") + r(0o2, "w");
    s += m & 0o1000 ? (m & 0o1 ? "t" : "T") : r(0o1, "x");
    return s;
  };

  let urandomCache = null;
  function urandomBytes(n) {
    if (!urandomCache) {
      const r = prng(0xC0FFEE);
      const a = [];
      for (let i = 0; i < 65536; i++) a.push(String.fromCharCode((r() * 256) | 0));
      urandomCache = a.join("");
    }
    let s = urandomCache;
    while (s.length < n) s += s.split("").reverse().join("");
    return s.slice(0, n);
  }

  class VFS {
    constructor(opts) {
      opts = opts || {};
      this._ino = 2;
      this._clock = opts.clock || { t: G.NOW };
      this.user = opts.user || { name: "learner", uid: 1000, gid: 1000, groups: [1000, 10] };
      this.umask = 0o022;
      this.root = this._mk("dir", 0o755, 0, 0);
      this.root.ino = 2;
      this.root.parent = this.root;
      this.cwd = "/";
      this._io = null;
      this._pwCache = null;
    }
    now() { return this._clock.t; }
    _mk(type, mode, uid, gid) {
      const t = this.now();
      const n = {
        type, mode, uid: uid == null ? this.user.uid : uid, gid: gid == null ? this.user.gid : gid,
        size: 0, atime: t, mtime: t, ctime: t, ino: this._ino++, nlink: type === "dir" ? 2 : 1, rdev: 0,
      };
      if (type === "dir") { n.children = new Map(); n.size = 4096; }
      if (type === "file") n.data = "";
      return n;
    }
    // permission check for the current user
    _can(node, what) {
      const u = this.user;
      if (u.uid === 0) {
        if (what === "x" && node.type !== "dir") return (node.mode & 0o111) !== 0;
        return true;
      }
      const bit = what === "r" ? 4 : what === "w" ? 2 : 1;
      let m;
      if (node.uid === u.uid) m = (node.mode >> 6) & 7;
      else if (node.gid === u.gid || (u.groups || []).indexOf(node.gid) >= 0) m = (node.mode >> 3) & 7;
      else m = node.mode & 7;
      return (m & bit) !== 0;
    }
    abs(p) {
      p = String(p == null ? "" : p);
      if (p === "") return this.cwd;
      const full = p[0] === "/" ? p : (this.cwd === "/" ? "/" : this.cwd + "/") + p;
      const out = [];
      for (const part of full.split("/")) {
        if (part === "" || part === ".") continue;
        if (part === "..") out.pop();
        else out.push(part);
      }
      return "/" + out.join("/");
    }
    // Physical walk. Returns { node, parent, name, path } (node null if the
    // last component is missing). Throws for missing/invalid intermediates.
    _walk(p, follow, orig) {
      orig = orig == null ? p : orig;
      p = String(p);
      if (p === "") throw new FsError("ENOENT", orig);
      let comps = (p[0] === "/" ? p : this.cwd + "/" + p).split("/").filter((c) => c !== "" && c !== ".");
      const trailingSlash = /\/$/.test(p) && p !== "/";
      let stack = [this.root];
      let names = [];
      let links = 0;
      let i = 0;
      while (i < comps.length) {
        const name = comps[i];
        const dir = stack[stack.length - 1];
        const last = i === comps.length - 1;
        if (dir.type !== "dir") throw new FsError("ENOTDIR", orig);
        if (!this._can(dir, "x")) throw new FsError("EACCES", orig);
        if (name === "..") {
          if (stack.length > 1) { stack.pop(); names.pop(); }
          i++;
          continue;
        }
        const child = dir.children.get(name);
        if (!child) {
          if (last) return { node: null, parent: dir, name, path: "/" + names.concat(name).join("/") };
          throw new FsError("ENOENT", orig);
        }
        if (child.type === "symlink" && (!last || follow || trailingSlash)) {
          if (++links > 40) throw new FsError("ELOOP", orig);
          const t = child.target.split("/").filter((c) => c !== "" && c !== ".");
          if (child.target[0] === "/") { stack = [this.root]; names = []; }
          comps = t.concat(comps.slice(i + 1));
          i = 0;
          continue;
        }
        stack.push(child);
        names.push(name);
        i++;
      }
      const node = stack[stack.length - 1];
      if (trailingSlash && node.type !== "dir") throw new FsError("ENOTDIR", orig);
      const parent = stack.length > 1 ? stack[stack.length - 2] : this.root;
      return { node, parent, name: names[names.length - 1] || "/", path: "/" + names.join("/") };
    }
    _get(p, follow) {
      const w = this._walk(p, follow !== false);
      if (!w.node) throw new FsError("ENOENT", p);
      return w.node;
    }
    stat(p) { return this._get(p, true); }
    lstat(p) { return this._get(p, false); }
    exists(p) { try { this._get(p, true); return true; } catch (e) { return false; } }
    lexists(p) { try { this._get(p, false); return true; } catch (e) { return false; } }
    isDir(p) { try { return this._get(p, true).type === "dir"; } catch (e) { return false; } }
    access(p, what) {
      try {
        const n = this._get(p, true);
        for (const c of String(what || "f")) if (c !== "f" && !this._can(n, c)) return false;
        return true;
      } catch (e) { return false; }
    }
    get cwdNode() { return this._get(this.cwd, true); }
    chdir(p) {
      const w = this._walk(p, true);
      if (!w.node) throw new FsError("ENOENT", p);
      if (w.node.type !== "dir") throw new FsError("ENOTDIR", p);
      if (!this._can(w.node, "x")) throw new FsError("EACCES", p);
      this.cwd = p[0] === "/" ? this.abs(p) : this.abs(p);
      return this.cwd;
    }
    realpath(p) {
      const w = this._walk(p, true);
      if (!w.node) throw new FsError("ENOENT", p);
      return w.path;
    }
    read(p, opts) {
      const n = this._get(p, true);
      return this.readNode(n, opts, p);
    }
    readNode(n, opts, p) {
      if (n.type === "dir") throw new FsError("EISDIR", p);
      if (!this._can(n, "r")) throw new FsError("EACCES", p);
      n.atime = this.now();
      if (n.special) {
        const want = Math.min((opts && opts.bytes) || 65536, 4 * 1024 * 1024);
        switch (n.special) {
          case "null": case "tty": case "full": return "";
          case "zero": return "\0".repeat(want);
          case "random": case "urandom": return urandomBytes(want);
          case "stdin": return this._io ? this._io.stdin() : "";
          default: return "";
        }
      }
      if (n.type === "file") return n.data;
      if (n.type === "fifo") return "";
      return "";
    }
    write(p, data, opts) {
      opts = opts || {};
      data = data == null ? "" : String(data);
      const w = this._walk(p, true);
      let n = w.node;
      if (!n) {
        if (w.parent.type !== "dir") throw new FsError("ENOTDIR", p);
        if (!this._can(w.parent, "w")) throw new FsError("EACCES", p);
        if (/\/$/.test(p)) throw new FsError("EISDIR", p);
        n = this._mk("file", (opts.mode != null ? opts.mode : 0o666) & ~this.umask);
        w.parent.children.set(w.name, n);
        n.parent = w.parent;
        w.parent.mtime = w.parent.ctime = this.now();
      } else {
        if (n.type === "dir") throw new FsError("EISDIR", p);
        if (!this._can(n, "w")) throw new FsError("EACCES", p);
      }
      this.writeNode(n, data, opts.append);
      return n;
    }
    writeNode(n, data, append) {
      if (n.special) {
        if (n.special === "full") throw new FsError("ENOSPC", "/dev/full");
        if (n.special === "stdout" && this._io) this._io.out(data);
        else if ((n.special === "stderr" || n.special === "tty") && this._io) (n.special === "tty" ? this._io.tty : this._io.err)(data);
        return;
      }
      if (n.type !== "file") return;
      n.data = append ? n.data + data : data;
      n.size = n.data.length;
      n.mtime = n.ctime = this.now();
    }
    readdir(p) {
      const n = this._get(p == null ? "." : p, true);
      if (n.type !== "dir") throw new FsError("ENOTDIR", p);
      if (!this._can(n, "r")) throw new FsError("EACCES", p);
      n.atime = this.now();
      return Array.from(n.children.keys()).sort(cmpBytes);
    }
    // Raw children map (no permission check): for commands that need node objects.
    children(p) {
      const n = this._get(p, true);
      if (n.type !== "dir") throw new FsError("ENOTDIR", p);
      if (!this._can(n, "r")) throw new FsError("EACCES", p);
      return Array.from(n.children.keys()).sort(cmpBytes).map((name) => ({ name, node: n.children.get(name) }));
    }
    mkdir(p, opts) {
      opts = opts || {};
      const mode = (opts.mode != null ? opts.mode : 0o777) & ~(opts.mode != null ? 0 : this.umask);
      if (opts.parents) {
        const a = this.abs(p).split("/").filter(Boolean);
        let cur = "";
        let made = null;
        for (let i = 0; i < a.length; i++) {
          cur += "/" + a[i];
          const w = this._walk(cur, true, p);
          if (w.node) {
            if (w.node.type !== "dir") throw new FsError(i === a.length - 1 ? "EEXIST" : "ENOTDIR", p);
            continue;
          }
          made = this._mkdirAt(w, i === a.length - 1 ? mode : 0o777 & ~this.umask, p);
        }
        return made;
      }
      const w = this._walk(p, false);
      if (w.node) throw new FsError("EEXIST", p);
      return this._mkdirAt(w, mode, p);
    }
    _mkdirAt(w, mode, p) {
      if (!this._can(w.parent, "w")) throw new FsError("EACCES", p);
      const n = this._mk("dir", mode & 0o7777);
      if (w.parent.mode & 0o2000) { n.gid = w.parent.gid; n.mode |= 0o2000; }
      n.parent = w.parent;
      w.parent.children.set(w.name, n);
      w.parent.nlink++;
      w.parent.mtime = w.parent.ctime = this.now();
      return n;
    }
    _canDelete(parent, node, p) {
      if (!this._can(parent, "w") || !this._can(parent, "x")) throw new FsError("EACCES", p);
      if ((parent.mode & 0o1000) && this.user.uid !== 0 && node.uid !== this.user.uid && parent.uid !== this.user.uid)
        throw new FsError("EPERM", p);
    }
    _detach(w) {
      w.parent.children.delete(w.name);
      w.parent.mtime = w.parent.ctime = this.now();
      w.node.nlink--;
      w.node.ctime = this.now();
    }
    rmdir(p) {
      const w = this._walk(p, false);
      if (!w.node) throw new FsError("ENOENT", p);
      if (w.node.type !== "dir") throw new FsError("ENOTDIR", p);
      if (w.node === this.root) throw new FsError("EBUSY", p);
      if (/(^|\/)\.$/.test(p)) throw new FsError("EINVAL", p);
      if (w.node.children.size) throw new FsError("ENOTEMPTY", p);
      this._canDelete(w.parent, w.node, p);
      this._detach(w);
      w.parent.nlink--;
    }
    unlink(p) {
      const w = this._walk(p, false);
      if (!w.node) throw new FsError("ENOENT", p);
      if (w.node.type === "dir") throw new FsError("EISDIR", p);
      this._canDelete(w.parent, w.node, p);
      this._detach(w);
    }
    rename(a, b) {
      const wa = this._walk(a, false);
      if (!wa.node) throw new FsError("ENOENT", a);
      const wb = this._walk(b, false);
      const src = wa.node;
      if (wb.node === src) return;
      this._canDelete(wa.parent, src, a);
      if (!this._can(wb.parent, "w")) throw new FsError("EACCES", b);
      if (src.type === "dir") {
        // cannot move a directory inside itself
        for (let p = wb.parent; ; p = p.parent) {
          if (p === src) throw new FsError("EINVAL", b);
          if (p === this.root || !p.parent || p.parent === p) break;
        }
      }
      if (wb.node) {
        const dst = wb.node;
        if (dst.type === "dir" && src.type !== "dir") throw new FsError("EISDIR", b);
        if (dst.type !== "dir" && src.type === "dir") throw new FsError("ENOTDIR", b);
        if (dst.type === "dir" && dst.children.size) throw new FsError("ENOTEMPTY", b);
        this._canDelete(wb.parent, dst, b);
        this._detach(wb);
        if (dst.type === "dir") wb.parent.nlink--;
      }
      wa.parent.children.delete(wa.name);
      if (src.type === "dir") { wa.parent.nlink--; wb.parent.nlink++; }
      wb.parent.children.set(wb.name, src);
      src.parent = wb.parent;
      const t = this.now();
      wa.parent.mtime = wa.parent.ctime = wb.parent.mtime = wb.parent.ctime = src.ctime = t;
    }
    link(a, b) {
      const src = this._get(a, false);
      if (src.type === "dir") throw new FsError("EPERM", a);
      const wb = this._walk(b, false);
      if (wb.node) throw new FsError("EEXIST", b);
      if (!this._can(wb.parent, "w")) throw new FsError("EACCES", b);
      wb.parent.children.set(wb.name, src);
      src.nlink++;
      src.ctime = wb.parent.mtime = wb.parent.ctime = this.now();
    }
    symlink(target, p) {
      const w = this._walk(p, false);
      if (w.node) throw new FsError("EEXIST", p);
      if (!this._can(w.parent, "w")) throw new FsError("EACCES", p);
      const n = this._mk("symlink", 0o777);
      n.target = String(target);
      n.size = n.target.length;
      n.parent = w.parent;
      w.parent.children.set(w.name, n);
      w.parent.mtime = w.parent.ctime = this.now();
      return n;
    }
    readlink(p) {
      const n = this._get(p, false);
      if (n.type !== "symlink") throw new FsError("EINVAL", p);
      return n.target;
    }
    _owner(n, p) {
      if (this.user.uid !== 0 && n.uid !== this.user.uid) throw new FsError("EPERM", p);
    }
    chmod(p, mode) {
      const n = this._get(p, true);
      this._owner(n, p);
      n.mode = mode & 0o7777;
      n.ctime = this.now();
    }
    chown(p, uid, gid, nofollow) {
      const n = this._get(p, !nofollow);
      const u = this.user;
      if (u.uid !== 0) {
        if (uid != null && uid !== -1 && uid !== n.uid) throw new FsError("EPERM", p);
        if (gid != null && gid !== -1 && gid !== n.gid && (n.uid !== u.uid || (u.groups || []).indexOf(gid) < 0 && gid !== u.gid))
          throw new FsError("EPERM", p);
      }
      if (uid != null && uid !== -1) n.uid = uid;
      if (gid != null && gid !== -1) n.gid = gid;
      n.ctime = this.now();
    }
    utimes(p, atime, mtime, nofollow) {
      const n = this._get(p, !nofollow);
      if (this.user.uid !== 0 && n.uid !== this.user.uid && !this._can(n, "w")) throw new FsError("EACCES", p);
      if (atime != null) n.atime = atime;
      if (mtime != null) n.mtime = mtime;
      n.ctime = this.now();
    }
    mknod(p, type, mode, rdev) {
      const w = this._walk(p, false);
      if (w.node) throw new FsError("EEXIST", p);
      if ((type === "chr" || type === "blk") && this.user.uid !== 0) throw new FsError("EPERM", p);
      if (!this._can(w.parent, "w")) throw new FsError("EACCES", p);
      const n = this._mk(type, (mode == null ? 0o666 : mode) & ~this.umask);
      n.rdev = rdev || 0;
      n.parent = w.parent;
      w.parent.children.set(w.name, n);
      return n;
    }
    // Insert a node directly (seeding; no permission checks).
    _put(path, type, props) {
      const a = path.split("/").filter(Boolean);
      let dir = this.root;
      for (let i = 0; i < a.length - 1; i++) {
        let c = dir.children.get(a[i]);
        if (!c) {
          c = this._mk("dir", 0o755, 0, 0);
          c.parent = dir;
          dir.children.set(a[i], c);
          dir.nlink++;
        }
        dir = c;
      }
      const name = a[a.length - 1];
      let n = dir.children.get(name);
      if (!n || n.type !== type) {
        if (n && n.type === "dir") dir.nlink--;
        n = this._mk(type, 0o644, 0, 0);
        n.parent = dir;
        dir.children.set(name, n);
        if (type === "dir") dir.nlink++;
      }
      Object.assign(n, props || {});
      if (type === "file") n.size = (n.data || "").length;
      if (type === "symlink") n.size = n.target.length;
      return n;
    }
    // Pathname expansion. Backslash escapes; hidden names only match a
    // component pattern starting with ".". Sorted. [] when nothing matches.
    glob(pattern) {
      pattern = String(pattern);
      if (!hasGlobMagic(pattern)) {
        const lit = unescapeGlob(pattern);
        return this.lexists(lit) ? [lit] : [];
      }
      const absolute = pattern[0] === "/";
      const comps = pattern.split("/").filter((c, i) => c !== "" || i === 0);
      let cands = [absolute ? "/" : ""];
      const start = absolute ? 1 : 0;
      for (let ci = start; ci < comps.length; ci++) {
        const comp = comps[ci];
        if (comp === "") continue;
        const last = ci === comps.length - 1;
        const next = [];
        if (!hasGlobMagic(comp)) {
          const lit = unescapeGlob(comp);
          for (const c of cands) {
            const p = c === "" ? lit : c === "/" ? "/" + lit : c + "/" + lit;
            if (last ? this.lexists(p) : this.isDir(p)) next.push(p);
          }
        } else {
          const re = G.globToRegExp(comp);
          const dotOk = comp[0] === "." || comp.startsWith("\\.");
          for (const c of cands) {
            let names;
            try { names = this.readdir(c === "" ? "." : c); } catch (e) { continue; }
            for (const n of names) {
              if (n[0] === "." && !dotOk) continue;
              if (!re.test(n)) continue;
              const p = c === "" ? n : c === "/" ? "/" + n : c + "/" + n;
              if (!last && !this.isDir(p)) continue;
              next.push(p);
            }
          }
        }
        cands = next;
        if (!cands.length) return [];
      }
      if (/\/$/.test(pattern)) cands = cands.filter((c) => this.isDir(c)).map((c) => c + "/");
      return cands.sort(cmpBytes);
    }
    // Depth-first walk: fn(path, node, depth) ; return false to skip a dir.
    walk(p, fn, depth) {
      depth = depth || 0;
      const n = this._get(p, depth === 0);
      if (fn(p, n, depth) === false) return;
      if (n.type === "dir") {
        let names;
        try { names = this.readdir(p); } catch (e) { return; }
        for (const name of names) this.walk(p === "/" ? "/" + name : p + "/" + name, fn, depth + 1);
      }
    }
    _passwd() {
      let pw = "", gr = "";
      try { pw = this._get("/etc/passwd").data || ""; } catch (e) { /* none */ }
      try { gr = this._get("/etc/group").data || ""; } catch (e) { /* none */ }
      const key = pw + "\u0001" + gr;
      if (this._pwCache && this._pwCache.key === key) return this._pwCache;
      const users = pw.split("\n").filter(Boolean).map((l) => {
        const f = l.split(":");
        return { name: f[0], uid: +f[2], gid: +f[3], gecos: f[4] || "", home: f[5] || "/", shell: f[6] || "" };
      });
      const groups = gr.split("\n").filter(Boolean).map((l) => {
        const f = l.split(":");
        return { name: f[0], gid: +f[2], members: (f[3] || "").split(",").filter(Boolean) };
      });
      this._pwCache = { key, users, groups };
      return this._pwCache;
    }
    users() { return this._passwd().users; }
    groups() { return this._passwd().groups; }
    userName(uid) { const u = this.users().find((x) => x.uid === uid); return u ? u.name : String(uid); }
    groupName(gid) { const g = this.groups().find((x) => x.gid === gid); return g ? g.name : String(gid); }
    uidOf(name) { const u = this.users().find((x) => x.name === name); return u ? u.uid : (/^\d+$/.test(name) ? +name : null); }
    gidOf(name) { const g = this.groups().find((x) => x.name === name); return g ? g.gid : (/^\d+$/.test(name) ? +name : null); }
    homeOf(name) { const u = this.users().find((x) => x.name === name); return u ? u.home : null; }
    _treeBytes(n, seen) {
      if (seen.has(n)) return 0;
      seen.add(n);
      let s = n.type === "dir" ? 4096 : Math.ceil((n.size || 0) / 4096) * 4096;
      if (n.children) for (const c of n.children.values()) s += this._treeBytes(c, seen);
      return s;
    }
    df() {
      const GiB = 1024 * 1024 * 1024;
      const tmp = this._get("/tmp", true);
      const boot = this.root.children.get("boot");
      const tmpUsed = this._treeBytes(tmp, new Set()) - 4096;
      const homeUsed = this._treeBytes(this.root, new Set());
      const rootSize = 50 * GiB, bootSize = 1 * GiB, tmpSize = 4 * GiB;
      const rootUsed = 12 * GiB + 734003200 + homeUsed;
      const bootUsed = 287309824 + (boot ? this._treeBytes(boot, new Set()) : 0);
      return [
        { source: "/dev/sda2", fstype: "ext4", size: rootSize, used: rootUsed, avail: rootSize - rootUsed - Math.round(rootSize * 0.05), mount: "/" },
        { source: "devtmpfs", fstype: "devtmpfs", size: 4 * 1024 * 1024, used: 0, avail: 4 * 1024 * 1024, mount: "/dev" },
        { source: "tmpfs", fstype: "tmpfs", size: tmpSize, used: Math.max(0, tmpUsed), avail: tmpSize - Math.max(0, tmpUsed), mount: "/tmp" },
        { source: "/dev/sda1", fstype: "ext4", size: bootSize, used: bootUsed, avail: bootSize - bootUsed - 53687091, mount: "/boot" },
      ];
    }
    mountOf(p) {
      let a;
      try { a = this.realpath(p); } catch (e) { a = this.abs(p); }
      let best = null;
      for (const m of this.df()) {
        const mp = m.mount;
        if (a === mp || mp === "/" || a.startsWith(mp + "/")) if (!best || mp.length > best.mount.length) best = m;
      }
      return best;
    }
  }
  function cmpBytes(a, b) { return a < b ? -1 : a > b ? 1 : 0; }
  G.cmpBytes = cmpBytes;
  G.VFS = VFS;

  /* ---------------------------------------------------------------- */
  /* Seed tree                                                          */
  /* ---------------------------------------------------------------- */
  const DAY = 86400000;
  const at = (iso) => Date.parse(iso);

  const DICT = (
    "a able about above accept account across act action active actor add address admit adult " +
    "affect after again against age agency agent ago agree ahead air all allow almost alone along " +
    "already also always amount an and animal answer any anyone apple area argue arm army around " +
    "arrive art article artist as ask at attack attention author available avoid away baby back bad " +
    "bag ball bank bar base basket be beach bear beat beautiful because become bed before begin " +
    "behind believe best better between beyond big bill bird bit black blood blue board boat body " +
    "book born both box boy brain bread break bring brother brown budget build building business " +
    "but buy by call camera campaign can car card care carry case cat catch cause cell center " +
    "chair chance change character charge check child choice choose church city civil claim class " +
    "clear close coach coast cold collect college color come common company compare computer " +
    "concern condition consider contain continue control cook cool copy corner cost could country " +
    "couple course court cover create crime cultural cup current customer cut dark data daughter " +
    "day dead deal death debate decade decide deep degree design detail develop die difference " +
    "different difficult dinner direction discover discuss disease do doctor dog door down draw " +
    "dream drive drop drug during each early east easy eat economy edge effect effort egg eight " +
    "either else employee end energy enjoy enough enter entire environment equal escape even " +
    "evening event ever every evidence exactly example expect experience expert explain eye face " +
    "fact factor fail fall family far farm fast father fear feel few field fight figure file fill " +
    "film final find fine finger finish fire firm first fish five floor fly focus follow food foot " +
    "for force forest forget form forward four free friend from front fruit full fund future game " +
    "garden gas general get gift girl give glass go goal good great green ground group grow guess " +
    "gun guy hair half hand hang happen happy hard have he head health hear heart heat heavy help " +
    "her here high hill history hit hold home hope horse hospital hot hotel hour house how huge " +
    "human hundred hunt husband idea if image imagine impact important improve in include increase " +
    "indeed industry information inside instead interest into island issue it item job join just " +
    "keep key kid kill kind kitchen know lake land language large last late laugh law lawyer lay " +
    "lead learn least leave left leg less letter level library lie life light like line list " +
    "listen little live local long look lose loss lot love low machine magazine main maintain major " +
    "make man manage many map market marriage matter may maybe me meal measure media meet member " +
    "memory mention message method middle might milk million mind minute miss model modern moment " +
    "money month moon more morning most mother mountain mouth move movie much music must my name " +
    "nation natural nature near need network never new news next nice night nine no north note " +
    "nothing notice now number ocean of off offer office often oil old on once one only open " +
    "operation option or orange order other our out outside over own owner page pain paint paper " +
    "parent park part party pass past path patient pattern pay peace people pepper perform period " +
    "person phone photo pick picture piece place plan plant play player point police policy poor " +
    "popular position power practice prepare present pressure pretty prevent price print private " +
    "problem process produce program project protect prove public pull purpose push put quality " +
    "question quick quiet quite race radio rain raise range rate rather reach read ready real " +
    "reason receive record red reduce region remain remember remove report rest result return reveal " +
    "rich right rise risk river road rock role room rule run safe salt same save say scene school " +
    "science score sea season seat second section see seek sell send sense series serious serve " +
    "service set seven several shake share she ship shoe short shot should show side sign simple " +
    "since sing sister sit site six size skill skin sky sleep small smile snow so social soft " +
    "soldier some son song soon sort sound source south space speak special spend sport spring " +
    "staff stage stand star start state station stay step still stock stone stop store story " +
    "strategy street strong student study style subject success such sugar summer sun support sure " +
    "surface system table take talk task tax teach teacher team tell ten term test than thank that " +
    "the their them then theory there these they thing think third this those though thought " +
    "thousand three through throw time to today together tomorrow tonight too tool top total touch " +
    "toward town trade train travel treat tree trial trip trouble true truth try turn two type " +
    "under understand unit until up upon us use usually value very view village visit voice vote " +
    "wait walk wall want war warm watch water way we weapon wear weather week weight well west what " +
    "wheel when where whether which while white who whole why wide wife will win wind window winter " +
    "wish with within without woman wonder word work worker world worry would write writer wrong " +
    "yard yeah year yellow yes yet you young your yourself zero zone"
  ).split(" ");

  function accessLog() {
    const ips = ["203.0.113.7", "198.51.100.23", "192.0.2.14", "203.0.113.7", "198.51.100.88", "192.0.2.201"];
    const reqs = [
      ["GET", "/", 200, 5120], ["GET", "/about.html", 200, 2304], ["GET", "/css/site.css", 200, 1890],
      ["GET", "/img/logo.png", 200, 15342], ["GET", "/contact.html", 200, 1766], ["POST", "/login", 302, 0],
      ["GET", "/admin", 403, 512], ["GET", "/old-page.html", 404, 196], ["GET", "/blog/", 200, 7311],
      ["GET", "/blog/gnu-tools.html", 200, 9822], ["GET", "/favicon.ico", 404, 196], ["GET", "/robots.txt", 200, 68],
      ["GET", "/api/status", 500, 87], ["GET", "/downloads/notes.pdf", 200, 248113],
    ];
    const agents = ["Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0", "curl/8.11.1", "Wget/1.25.0"];
    const lines = [];
    let t = at("2026-12-15T08:02:11Z");
    const r = prng(42);
    for (let i = 0; i < 40; i++) {
      const ip = ips[(i * 7 + (i >> 2)) % ips.length];
      const q = reqs[(i * 5 + 3) % reqs.length];
      t += (37 + Math.floor(r() * 900)) * 1000;
      const d = new Date(t);
      const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getUTCMonth()];
      const ts = pad(d.getUTCDate(), 2, "0") + "/" + MON + "/" + d.getUTCFullYear() + ":" + pad(d.getUTCHours(), 2, "0") + ":" +
        pad(d.getUTCMinutes(), 2, "0") + ":" + pad(d.getUTCSeconds(), 2, "0") + " +0000";
      const ag = agents[i % 7 === 3 ? 1 : i % 11 === 5 ? 2 : 0];
      lines.push(ip + ' - - [' + ts + '] "' + q[0] + " " + q[1] + ' HTTP/1.1" ' + q[2] + " " + q[3] + ' "-" "' + ag + '"');
    }
    return lines.join("\n") + "\n";
  }

  function appLog() {
    const msgs = [
      ["INFO", "server started on port 8080"], ["INFO", "loaded 12 routes"], ["INFO", "connected to database"],
      ["WARN", "slow query took 1.8 s"], ["INFO", "user ana logged in"], ["ERROR", "could not open /var/cache/app/thumbs: Permission denied"],
      ["INFO", "user ben logged in"], ["WARN", "disk usage at 81%"], ["INFO", "backup finished"], ["ERROR", "timeout talking to mail server"],
      ["INFO", "user ana logged out"], ["INFO", "cache cleared"], ["WARN", "certificate expires in 20 days"], ["INFO", "user kim logged in"],
      ["ERROR", "payment API returned 502"], ["INFO", "report generated"], ["INFO", "user ben logged out"], ["WARN", "slow query took 2.3 s"],
      ["INFO", "server stopped"], ["INFO", "server started on port 8080"],
    ];
    let t = at("2026-12-14T07:58:00Z");
    return msgs.map(([lvl, m], i) => {
      t += (61 + ((i * 397) % 1800)) * 1000;
      return new Date(t).toISOString().replace(/\.\d+Z$/, "Z") + " " + lvl + " " + m;
    }).join("\n") + "\n";
  }

  function bigLog() {
    const out = [];
    let t = at("2026-11-01T00:00:00Z");
    const lv = ["INFO", "INFO", "INFO", "DEBUG", "WARN", "INFO", "DEBUG", "INFO", "ERROR", "INFO"];
    const what = ["request handled", "cache hit", "cache miss", "worker idle", "queue length 3", "request handled", "retrying job", "job done"];
    for (let i = 1; i <= 2000; i++) {
      t += 1307000;
      out.push(new Date(t).toISOString().replace(/\.\d+Z$/, "Z") + " " + lv[i % 10] + " [worker-" + (i % 4 + 1) + "] " + what[(i * 3) % 8] + " id=" + (10000 + i));
    }
    return out.join("\n") + "\n";
  }

  function syslog() {
    const L = [
      "systemd[1]: Started session-3.scope - Session 3 of User learner.",
      "kernel: usb 1-2: new high-speed USB device number 4 using xhci_hcd",
      "kernel: usb-storage 1-2:1.0: USB Mass Storage device detected",
      "kernel: sd 2:0:0:0: [sdb] 30031872 512-byte logical blocks: (15.4 GB/14.3 GiB)",
      "systemd[1]: Starting dnf-makecache.service - dnf makecache...",
      "systemd[1]: Finished dnf-makecache.service - dnf makecache.",
      "CRON[2211]: (learner) CMD (/home/learner/bin/backup.sh)",
      "systemd[1]: Started logrotate.service - Rotate log files.",
      "kernel: EXT4-fs (sda2): re-mounted. Quota mode: none.",
      "NetworkManager[812]: <info>  dhcp4 (enp1s0): state changed new lease, address=192.0.2.50",
      "systemd[1]: Started fstrim.service - Discard unused blocks on filesystems.",
      "chronyd[701]: Selected source 192.0.2.123 (pool.example.org)",
    ];
    let t = at("2026-12-16T06:00:04Z");
    return L.map((m, i) => {
      t += (173 + i * 211) * 1000;
      const d = new Date(t);
      return "Dec " + pad(d.getUTCDate(), 2) + " " + d.toISOString().slice(11, 19) + " gnu " + m;
    }).join("\n") + "\n";
  }

  function authLog() {
    const L = [
      "sshd[1402]: Failed password for invalid user admin from 203.0.113.50 port 50122 ssh2",
      "sshd[1402]: Failed password for invalid user admin from 203.0.113.50 port 50122 ssh2",
      "sshd[1405]: Failed password for root from 198.51.100.9 port 41870 ssh2",
      "sshd[1410]: Accepted publickey for learner from 192.0.2.10 port 52044 ssh2",
      "sshd[1410]: pam_unix(sshd:session): session opened for user learner(uid=1000) by learner(uid=0)",
      "sudo[1533]:  learner : TTY=pts/0 ; PWD=/home/learner ; USER=root ; COMMAND=/usr/bin/dnf upgrade",
      "sshd[1601]: Failed password for invalid user test from 203.0.113.50 port 50890 ssh2",
      "sshd[1610]: Failed password for root from 198.51.100.9 port 42002 ssh2",
      "sshd[1410]: pam_unix(sshd:session): session closed for user learner",
      "sshd[1702]: Failed password for invalid user oracle from 203.0.113.77 port 60311 ssh2",
    ];
    let t = at("2026-12-16T02:10:00Z");
    return L.map((m, i) => {
      t += (97 + i * 401) * 1000;
      const d = new Date(t);
      return "Dec " + pad(d.getUTCDate(), 2) + " " + d.toISOString().slice(11, 19) + " gnu " + m;
    }).join("\n") + "\n";
  }

  const JPEG = (n) => "\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00" + "\0".repeat(Math.max(0, n - 22)) + "\xff\xd9";
  let seedCache = null;

  // [path, type, mode, mtime, data|target, uid, gid]
  function seedEntries() {
    if (seedCache) return seedCache;
    const H = "/home/learner";
    const old = (d) => G.NOW - d * DAY;
    const E = [];
    const d = (p, mode, mt, uid, gid) => E.push([p, "dir", mode, mt, null, uid == null ? 0 : uid, gid == null ? 0 : gid]);
    const f = (p, mode, mt, data, uid, gid) => E.push([p, "file", mode, mt, data, uid == null ? 0 : uid, gid == null ? 0 : gid]);
    const l = (p, target, mt) => E.push([p, "symlink", 0o777, mt, target, 0, 0]);
    const sys = at("2026-11-02T10:14:00Z");
    const inst = at("2026-10-28T16:40:00Z");

    // top level
    for (const [p, m] of [["/boot", 0o555], ["/dev", 0o755], ["/etc", 0o755], ["/home", 0o755], ["/mnt", 0o755],
      ["/media", 0o755], ["/opt", 0o755], ["/proc", 0o555], ["/root", 0o550], ["/run", 0o755], ["/srv", 0o755],
      ["/sys", 0o555], ["/tmp", 0o1777], ["/usr", 0o755], ["/var", 0o755]]) d(p, m, inst);
    l("/bin", "usr/bin", inst); l("/sbin", "usr/sbin", inst); l("/lib", "usr/lib", inst); l("/lib64", "usr/lib64", inst);
    for (const p of ["/usr/bin", "/usr/sbin", "/usr/lib", "/usr/lib64", "/usr/local", "/usr/local/bin", "/usr/share",
      "/usr/share/dict", "/usr/share/doc", "/usr/share/man", "/usr/include", "/var/log", "/var/lib", "/var/cache", "/var/spool"]) d(p, 0o755, sys);
    d("/var/tmp", 0o1777, sys);

    // /etc
    f("/etc/passwd", 0o644, sys,
      "root:x:0:0:Super User:/root:/bin/bash\n" +
      "bin:x:1:1:bin:/bin:/usr/sbin/nologin\n" +
      "daemon:x:2:2:daemon:/sbin:/usr/sbin/nologin\n" +
      "adm:x:3:4:adm:/var/adm:/usr/sbin/nologin\n" +
      "lp:x:4:7:lp:/var/spool/lpd:/usr/sbin/nologin\n" +
      "sync:x:5:0:sync:/sbin:/bin/sync\n" +
      "shutdown:x:6:0:shutdown:/sbin:/sbin/shutdown\n" +
      "halt:x:7:0:halt:/sbin:/sbin/halt\n" +
      "mail:x:8:12:mail:/var/spool/mail:/usr/sbin/nologin\n" +
      "operator:x:11:0:operator:/root:/usr/sbin/nologin\n" +
      "ftp:x:14:50:FTP User:/var/ftp:/usr/sbin/nologin\n" +
      "sshd:x:74:74:Privilege-separated SSH:/usr/share/empty.sshd:/usr/sbin/nologin\n" +
      "nobody:x:65534:65534:Kernel Overflow User:/:/usr/sbin/nologin\n" +
      "learner:x:1000:1000:Learner:/home/learner:/bin/bash\n");
    f("/etc/group", 0o644, sys,
      "root:x:0:\nbin:x:1:\ndaemon:x:2:\nsys:x:3:\nadm:x:4:\ntty:x:5:\ndisk:x:6:\nlp:x:7:\nmem:x:8:\nkmem:x:9:\n" +
      "wheel:x:10:learner\nmail:x:12:\nusers:x:100:\nftp:x:50:\nsshd:x:74:\nnobody:x:65534:\nlearner:x:1000:\n");
    f("/etc/shadow", 0o000, sys, "root:!locked::0:99999:7:::\nlearner:$6$sandbox$notarealhash:20400:0:99999:7:::\n");
    f("/etc/hostname", 0o644, inst, "gnu\n");
    f("/etc/hosts", 0o644, inst,
      "127.0.0.1   localhost localhost.localdomain localhost4 localhost4.localdomain4\n" +
      "::1         localhost localhost.localdomain localhost6 localhost6.localdomain6\n" +
      "127.0.1.1   gnu\n");
    f("/etc/os-release", 0o644, inst,
      'NAME="GNU/Linux"\nVERSION="(Carino Learn sandbox)"\nID=gnu\nPRETTY_NAME="GNU/Linux (Carino Learn sandbox)"\n' +
      'HOME_URL="https://learn.carino.systems/"\n');
    f("/etc/fstab", 0o644, inst,
      "#\n# /etc/fstab: file systems mounted at boot\n#\n" +
      "/dev/sda2   /       ext4    defaults                1 1\n" +
      "/dev/sda1   /boot   ext4    defaults                1 2\n" +
      "tmpfs       /tmp    tmpfs   defaults,nosuid,nodev   0 0\n");
    f("/etc/shells", 0o644, inst, "/bin/sh\n/bin/bash\n/usr/bin/sh\n/usr/bin/bash\n");
    f("/etc/resolv.conf", 0o644, sys, "# Generated by NetworkManager\nnameserver 192.0.2.1\n");
    f("/etc/timezone", 0o644, inst, "Etc/UTC\n");
    d("/etc/skel", 0o755, inst);

    // /usr/share
    f("/usr/share/dict/words", 0o644, inst, Array.from(new Set(DICT)).sort(cmpBytes).join("\n") + "\n");
    d("/usr/share/doc/coreutils", 0o755, inst);
    f("/usr/share/doc/coreutils/README", 0o644, inst,
      "GNU coreutils: the basic file, shell and text manipulation utilities of the GNU system.\n" +
      "Home page: https://www.gnu.org/software/coreutils/\n" +
      "Read the full manual with: info coreutils\n");
    d("/usr/share/doc/bash", 0o755, inst);
    f("/usr/share/doc/bash/README", 0o644, inst,
      "Bash is the GNU Project's shell, the Bourne Again SHell.\nHome page: https://www.gnu.org/software/bash/\n");

    // /var/log
    f("/var/log/syslog", 0o644, at("2026-12-16T08:55:31Z"), syslog());
    f("/var/log/auth.log", 0o644, at("2026-12-16T08:41:07Z"), authLog());
    f("/var/log/dnf.log", 0o644, at("2026-12-15T22:03:00Z"), "2026-12-15T22:02:41Z INFO --- logging initialized ---\n2026-12-15T22:03:00Z INFO Nothing to do.\n");

    // /proc (read-only snapshots)
    f("/proc/cpuinfo", 0o444, G.NOW, [0, 1, 2, 3].map((i) =>
      "processor\t: " + i + "\nvendor_id\t: GenuineIntel\ncpu family\t: 6\nmodel name\t: Virtual CPU (Carino Learn sandbox)\n" +
      "cpu MHz\t\t: 2400.000\ncache size\t: 6144 KB\ncpu cores\t: 4\nflags\t\t: fpu vme de pse tsc msr pae mce cx8 apic sep mtrr sse sse2 ssse3 sse4_1 sse4_2 avx avx2\n").join("\n"));
    f("/proc/meminfo", 0o444, G.NOW,
      "MemTotal:        8048576 kB\nMemFree:         3120484 kB\nMemAvailable:    5967300 kB\nBuffers:          201632 kB\n" +
      "Cached:          2513200 kB\nSwapCached:            0 kB\nActive:          2864012 kB\nInactive:        1501844 kB\n" +
      "SwapTotal:       8388604 kB\nSwapFree:        8388604 kB\nShmem:            102344 kB\n");
    f("/proc/version", 0o444, G.NOW, "Linux version 6.12.0 (builder@gnu) (gcc (GCC) 14.2.1) #1 SMP PREEMPT_DYNAMIC (Carino Learn sandbox)\n");
    f("/proc/uptime", 0o444, G.NOW, "273611.42 1043288.17\n");
    f("/proc/loadavg", 0o444, G.NOW, "0.42 0.37 0.31 1/214 4242\n");
    f("/proc/filesystems", 0o444, G.NOW, "nodev\tsysfs\nnodev\ttmpfs\nnodev\tproc\nnodev\tdevtmpfs\n\text4\n\tvfat\n");

    // /boot
    f("/boot/vmlinuz-6.12.0", 0o755, inst, "\x7fELF-sandbox-kernel-image\n");
    f("/boot/initramfs-6.12.0.img", 0o600, inst, "070701sandbox-initramfs\n");
    d("/boot/grub2", 0o700, inst);

    // the learner's home
    d(H, 0o700, inst, 1000, 1000);
    const U = (p, mode, mt, data) => f(H + "/" + p, mode, mt, data, 1000, 1000);
    const UD = (p, mode, mt) => d(H + "/" + p, mode, mt, 1000, 1000);
    U(".bashrc", 0o644, inst,
      "# .bashrc\n\n# Source global definitions\nif [ -f /etc/bashrc ]; then\n    . /etc/bashrc\nfi\n\n" +
      "# User specific aliases and functions\nalias ll='ls -l'\nalias la='ls -A'\nexport EDITOR=nano\n");
    U(".profile", 0o644, inst,
      "# ~/.profile: read by login shells.\n\n# add your own bin folder to the search path\nif [ -d \"$HOME/bin\" ]; then\n    PATH=\"$HOME/bin:$PATH\"\nfi\n");
    U(".bash_history", 0o600, old(1), "ls\ncd data\nls -l\ncd ..\ncat notes.txt\n");
    UD(".config", 0o755, old(40));
    UD(".config/nano", 0o755, old(40));
    U(".config/nano/nanorc", 0o644, old(40), "set linenumbers\nset tabsize 4\n");
    U(".config/user-dirs.dirs", 0o644, old(40), 'XDG_DESKTOP_DIR="$HOME/Desktop"\nXDG_DOWNLOAD_DIR="$HOME/Downloads"\n');
    U("notes.txt", 0o644, old(2) + 3600000 * 3,
      "Shopping: milk, eggs, bread\nCall the dentist on Tuesday\nTODO: back up the photos folder\n" +
      "The meeting moved to 3 pm\nTODO: renew the library books\nRemember: the spare key is with Ana\n");
    U("fruit.txt", 0o644, old(5),
      "apple\nbanana\ncherry\napple\ndate\nbanana\nelderberry\nfig\napple\ngrape\ncherry\nkiwi\n");
    U("numbers.txt", 0o644, old(5), "42\n7\n19\n3\n100\n56\n7\n88\n23\n15\n");
    U("words.txt", 0o644, old(9),
      "the\nquick\nbrown\nfox\njumps\nover\nthe\nlazy\ndog\nThe\nDog\nsleeps\nfox\nruns\nquick\n");
    U("poem.txt", 0o644, old(30),
      "Hope is the thing with feathers\nThat perches in the soul,\nAnd sings the tune without the words,\nAnd never stops at all,\n\n" +
      "And sweetest in the gale is heard;\nAnd sore must be the storm\nThat could abash the little bird\nThat kept so many warm.\n\n" +
      "I've heard it in the chillest land,\nAnd on the strangest sea;\nYet, never, in extremity,\nIt asked a crumb of me.\n");
    U("people.csv", 0o644, old(3),
      "name,age,city,dept\nAna,34,Monterrey,Engineering\nBen,28,Austin,Sales\nCarla,45,Guadalajara,Engineering\n" +
      "David,39,Toronto,Support\nElena,23,Madrid,Marketing\nFarid,31,Austin,Engineering\nGrace,52,Toronto,Sales\n" +
      "Hiro,27,Osaka,Support\nInes,36,Lisbon,Marketing\nJamal,41,Monterrey,Sales\nKim,29,Seoul,Engineering\n" +
      "Luis,47,Guadalajara,Support\nMaya,33,Madrid,Engineering\nNoah,25,Austin,Marketing\nOlga,38,Lisbon,Sales\n");
    U("access.log", 0o644, at("2026-12-15T17:40:12Z"), accessLog());

    UD("data", 0o755, old(1));
    U("data/sales.csv", 0o644, old(12),
      "month,region,amount\n2026-01,north,1200\n2026-01,south,950\n2026-02,north,1340\n2026-02,south,1010\n" +
      "2026-03,north,1280\n2026-03,south,1125\n2026-04,north,1410\n2026-04,south,990\n2026-05,north,1505\n2026-05,south,1230\n");
    U("data/app.log", 0o644, old(1) + 3600000, appLog());
    U("data/big.log", 0o644, old(15), bigLog());
    U("data/old.log", 0o644, at("2025-09-03T14:20:00Z"),
      "2025-09-03T14:00:01Z INFO nightly job started\n2025-09-03T14:19:55Z ERROR nightly job failed: disk full\n");
    U("data/readme.txt", 0o644, old(60),
      "This folder holds sample data for the exercises.\nsales.csv  monthly sales by region\napp.log    a small application log\n" +
      "big.log    a larger log (2000 lines)\nold.log    a log from last year\n");
    U("data/empty.txt", 0o644, old(20), "");
    UD("data/archive", 0o755, old(90));
    U("data/archive/2025-q4.csv", 0o644, at("2026-01-05T11:00:00Z"),
      "month,region,amount\n2025-10,north,1100\n2025-10,south,870\n2025-11,north,1190\n2025-11,south,905\n2025-12,north,1610\n2025-12,south,1370\n");
    U("data/archive/notes-2025.txt", 0o644, at("2025-12-30T18:45:00Z"), "Year-end notes: archive the old logs, renew the domain.\n");

    UD("src", 0o755, old(4));
    U("src/hello.c", 0o644, old(4),
      '#include <stdio.h>\n#include "util.h"\n\nint main(void)\n{\n    printf("Hello, GNU!\\n");\n' +
      '    printf("2 + 3 = %d\\n", add(2, 3));\n    return 0;\n}\n');
    U("src/util.c", 0o644, old(4), '#include "util.h"\n\nint add(int a, int b)\n{\n    return a + b;\n}\n');
    U("src/util.h", 0o644, old(4), "#ifndef UTIL_H\n#define UTIL_H\n\nint add(int a, int b);\n\n#endif\n");
    U("src/Makefile", 0o644, old(4),
      "CC = gcc\nCFLAGS = -Wall -O2\n\nhello: hello.o util.o\n\t$(CC) $(CFLAGS) -o hello hello.o util.o\n\n" +
      "hello.o: hello.c util.h\n\t$(CC) $(CFLAGS) -c hello.c\n\nutil.o: util.c util.h\n\t$(CC) $(CFLAGS) -c util.c\n\n" +
      "clean:\n\trm -f hello *.o\n\n.PHONY: clean\n");
    U("src/README", 0o644, old(4),
      "hello: a tiny C program in two files.\n\nBuild it:  make\nRun it:    ./hello\nClean up:  make clean\n");

    UD("photos", 0o755, old(25));
    U("photos/beach.jpg", 0o644, at("2026-07-14T16:03:00Z"), JPEG(184320));
    U("photos/cat.jpg", 0o644, at("2026-09-02T09:31:00Z"), JPEG(92160));
    U("photos/mountain.jpg", 0o644, at("2026-08-21T07:12:00Z"), JPEG(307200));
    U("photos/party.jpg", 0o644, old(25), JPEG(51200));
    U("photos/sunset.jpg", 0o644, at("2025-11-30T17:55:00Z"), JPEG(131072));

    seedCache = E;
    return E;
  }

  G.seed = (fs) => {
    for (const [p, type, mode, mt, data, uid, gid] of seedEntries()) {
      const props = { mode, mtime: mt, atime: mt, ctime: mt, uid, gid };
      if (type === "file") props.data = data;
      if (type === "symlink") props.target = data;
      fs._put(p, type, props);
    }
    // devices
    const dev = [["null", "chr", 0o666, 0x103, "null"], ["zero", "chr", 0o666, 0x105, "zero"], ["full", "chr", 0o666, 0x107, "full"],
      ["random", "chr", 0o666, 0x108, "random"], ["urandom", "chr", 0o666, 0x109, "urandom"], ["tty", "chr", 0o666, 0x500, "tty"],
      ["stdin", "chr", 0o666, 0, "stdin"], ["stdout", "chr", 0o666, 0, "stdout"], ["stderr", "chr", 0o666, 0, "stderr"],
      ["sda", "blk", 0o660, 0x800], ["sda1", "blk", 0o660, 0x801], ["sda2", "blk", 0o660, 0x802]];
    for (const [n, type, mode, rdev, special] of dev) {
      const node = fs._put("/dev/" + n, type, { mode, rdev, uid: 0, gid: type === "blk" ? 6 : n === "tty" ? 5 : 0, mtime: G.NOW - 273611000 });
      if (special) node.special = special;
    }
    fs._put("/dev/fd", "dir", { mode: 0o755 });
    fs._put("/dev/shm", "dir", { mode: 0o1777 });
    // one stub per registered program, so `ls /usr/bin`, `which` and PATH lookup see them
    const names = Object.keys(G.programs).concat(Object.keys(G.builtins).filter((n) => /^(echo|printf|pwd|test|\[|true|false|kill|man|info)$/.test(n)));
    for (const name of names) {
      if (name.indexOf("/") >= 0) continue;
      const p = "/usr/bin/" + name;
      if (fs.root.children.get("usr").children.get("bin").children.has(name)) continue;
      fs._put(p, "file", { mode: 0o755, uid: 0, gid: 0, mtime: Date.UTC(2026, 9, 28, 16, 40), data: "\x7fELF\x02\x01\x01\x00GNUSH:" + name + "\n" });
    }
    fs._put("/usr/bin/bash", "file", { mode: 0o755, uid: 0, gid: 0, mtime: Date.UTC(2026, 9, 28, 16, 40), data: "\x7fELF\x02\x01\x01\x00GNUSH:bash\n" });
    if (!fs.root.children.get("usr").children.get("bin").children.has("sh")) fs._put("/usr/bin/sh", "symlink", { target: "bash", mtime: Date.UTC(2026, 9, 28, 16, 40) });
    for (const h of G.seedHooks) { try { h(fs); } catch (e) { /* a broken hook must not break the sandbox */ } }
    return fs;
  };

  // Plain description of the seed (for tests that rebuild it on a real disk).
  G.seedManifest = () => seedEntries().map(([path, type, mode, mtime, data, uid, gid]) => {
    const e = { path, type, mode, mtime, uid, gid };
    if (type === "file") e.data = data;
    if (type === "symlink") e.target = data;
    return e;
  });

  /* ---------------------------------------------------------------- */
  /* Lexer                                                              */
  /* ---------------------------------------------------------------- */
  const OPS = [";;&", "<<<", "<<-", "&>>", "&&", "||", ";;", ";&", "<<", ">>", "<&", ">&", "<>", ">|", "&>", "|&", "((",
    "|", "&", ";", "(", ")", "<", ">"];
  const REDIR_OPS = new Set(["<", ">", ">>", "<<", "<<-", "<<<", "<&", ">&", "<>", ">|", "&>", "&>>"]);
  const RESERVED = new Set(["if", "then", "elif", "else", "fi", "do", "done", "case", "esac", "while", "until", "for",
    "in", "function", "{", "}", "!", "[[", "]]", "time", "select", "coproc"]);
  const META = " \t\n;&|<>()";
  const ASSIGN_RE = /^([A-Za-z_][A-Za-z0-9_]*)(\[[^\]]*\])?(\+?)=/;
  const NAME_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;

  class Lexer {
    constructor(src) {
      this.s = src;
      this.i = 0;
      this.line = 1;
      this.pendingHd = [];
      this.peeked = null;
      this.warnings = [];
    }
    err(msg, eof) { throw new ShSyntax(msg, null, this.line, eof); }
    eofMatch(ch) {
      throw new ShSyntax("unexpected EOF while looking for matching `" + ch + "'", null, this.line + (ch === ")" ? 1 : 0), true);
    }
    count(a, b) { for (let k = a; k < b; k++) if (this.s[k] === "\n") this.line++; }
    peek() { if (!this.peeked) this.peeked = this._next(); return this.peeked; }
    next() { const t = this.peek(); this.peeked = null; return t; }
    _next() {
      const s = this.s;
      for (;;) {
        while (this.i < s.length && (s[this.i] === " " || s[this.i] === "\t" || s[this.i] === "\r")) this.i++;
        if (s[this.i] === "\\" && s[this.i + 1] === "\n") { this.i += 2; this.line++; continue; }
        if (s[this.i] === "#") { while (this.i < s.length && s[this.i] !== "\n") this.i++; continue; }
        break;
      }
      const start = this.i;
      if (this.i >= s.length) {
        if (this.pendingHd.length) this.readHeredocs();
        return { t: "EOF", v: "", s: start, e: start, line: this.line };
      }
      const c = s[this.i];
      if (c === "\n") {
        const line = this.line;
        this.i++;
        this.line++;
        if (this.pendingHd.length) this.readHeredocs();
        return { t: "NL", v: "\n", s: start, e: start + 1, line };
      }
      // IO number: digits directly followed by < or >
      const m = /^[0-9]+(?=[<>])/.exec(s.slice(this.i, this.i + 12));
      if (m && !(s[this.i + m[0].length + 1] === "(")) {
        this.i += m[0].length;
        return { t: "IO", v: m[0], s: start, e: this.i, line: this.line };
      }
      if ((c === "<" || c === ">") && s[this.i + 1] === "(") return this.readWord();
      for (const op of OPS) {
        if (s.startsWith(op, this.i)) {
          this.i += op.length;
          return { t: "OP", v: op, s: start, e: this.i, line: this.line };
        }
      }
      return this.readWord();
    }
    readWord() {
      const s = this.s;
      const start = this.i;
      const line = this.line;
      let raw = "";
      while (this.i < s.length) {
        const c = s[this.i];
        if (META.indexOf(c) >= 0) {
          if ((c === "<" || c === ">") && s[this.i + 1] === "(" && raw === "") {
            const j = this.scanParen(this.i + 1);
            raw += s.slice(this.i, j); this.count(this.i, j); this.i = j;
            continue;
          }
          if (c === "(" && /^[A-Za-z_][A-Za-z0-9_]*(\[[^\]]*\])?\+?=$/.test(raw)) {
            const j = this.scanParen(this.i);
            raw += s.slice(this.i, j); this.count(this.i, j); this.i = j;
            continue;
          }
          break;
        }
        if (c === "\\") {
          if (s[this.i + 1] === "\n") { this.i += 2; this.line++; continue; }
          raw += s.slice(this.i, this.i + 2);
          this.i += 2;
          continue;
        }
        let j;
        if (c === "'") { j = s.indexOf("'", this.i + 1); if (j < 0) this.eofMatch("'"); j++; }
        else if (c === '"') j = this.scanDq(this.i);
        else if (c === "`") j = this.scanBq(this.i);
        else if (c === "$" && s[this.i + 1] === "(") j = this.scanParen(this.i + 1);
        else if (c === "$" && s[this.i + 1] === "{") j = this.scanBrace(this.i + 1);
        else if (c === "$" && s[this.i + 1] === "'") j = this.scanAnsi(this.i + 1);
        else { raw += c; this.i++; continue; }
        raw += s.slice(this.i, j);
        this.count(this.i, j);
        this.i = j;
      }
      return { t: "W", v: raw, s: start, e: this.i, line };
    }
    scanDq(i) {
      const s = this.s;
      let j = i + 1;
      while (j < s.length) {
        const c = s[j];
        if (c === "\\") { j += 2; continue; }
        if (c === '"') return j + 1;
        if (c === "$" && s[j + 1] === "(") { j = this.scanParen(j + 1); continue; }
        if (c === "$" && s[j + 1] === "{") { j = this.scanBrace(j + 1); continue; }
        if (c === "`") { j = this.scanBq(j); continue; }
        j++;
      }
      this.eofMatch('"');
    }
    scanBq(i) {
      const s = this.s;
      let j = i + 1;
      while (j < s.length) {
        if (s[j] === "\\") { j += 2; continue; }
        if (s[j] === "`") return j + 1;
        j++;
      }
      this.eofMatch("`");
    }
    scanAnsi(i) {
      const s = this.s;
      let j = i + 1;
      while (j < s.length) {
        if (s[j] === "\\") { j += 2; continue; }
        if (s[j] === "'") return j + 1;
        j++;
      }
      this.eofMatch("'");
    }
    scanParen(i) {
      const s = this.s;
      let depth = 0, j = i;
      while (j < s.length) {
        const c = s[j];
        if (c === "\\") { j += 2; continue; }
        if (c === "'") { const k = s.indexOf("'", j + 1); if (k < 0) this.eofMatch("'"); j = k + 1; continue; }
        if (c === '"') { j = this.scanDq(j); continue; }
        if (c === "`") { j = this.scanBq(j); continue; }
        if (c === "$" && s[j + 1] === "{") { j = this.scanBrace(j + 1); continue; }
        if (c === "#" && (j === 0 || /[\s;(|&]/.test(s[j - 1]))) { while (j < s.length && s[j] !== "\n") j++; continue; }
        if (c === "(") depth++;
        else if (c === ")") { depth--; if (depth === 0) return j + 1; }
        j++;
      }
      this.eofMatch(")");
    }
    scanBrace(i) {
      const s = this.s;
      let depth = 0, j = i;
      while (j < s.length) {
        const c = s[j];
        if (c === "\\") { j += 2; continue; }
        if (c === "'" && depth > 0) { const k = s.indexOf("'", j + 1); if (k < 0) this.eofMatch("'"); j = k + 1; continue; }
        if (c === '"') { j = this.scanDq(j); continue; }
        if (c === "`") { j = this.scanBq(j); continue; }
        if (c === "$" && s[j + 1] === "(") { j = this.scanParen(j + 1); continue; }
        if (c === "{") depth++;
        else if (c === "}") { depth--; if (depth === 0) return j + 1; }
        j++;
      }
      this.eofMatch("}");
    }
    readHeredocs() {
      const s = this.s;
      for (const r of this.pendingHd) {
        const hd = r.heredoc;
        const lines = [];
        let found = false;
        const startLine = this.line;
        while (this.i < s.length) {
          let k = s.indexOf("\n", this.i);
          if (k < 0) k = s.length;
          let ln = s.slice(this.i, k);
          this.i = Math.min(k + 1, s.length);
          this.line++;
          if (hd.strip) ln = ln.replace(/^\t+/, "");
          if (ln === hd.delim) { found = true; break; }
          lines.push(ln);
        }
        if (!found) this.warnings.push("warning: here-document at line " + (startLine - 1) + " delimited by end-of-file (wanted `" + hd.delim + "')");
        hd.body = lines.length ? lines.join("\n") + "\n" : "";
      }
      this.pendingHd = [];
    }
    // after a "((" token: read up to the matching "))"
    readArith() {
      const s = this.s;
      let depth = 0, j = this.i;
      while (j < s.length) {
        const c = s[j];
        if (c === "(") depth++;
        else if (c === ")") {
          if (depth === 0 && s[j + 1] === ")") {
            const raw = s.slice(this.i, j);
            this.count(this.i, j);
            this.i = j + 2;
            return raw;
          }
          depth--;
        } else if (c === "'" || c === '"') {
          const k = c === "'" ? s.indexOf("'", j + 1) : this.scanDq(j) - 1;
          if (k < 0) this.eofMatch(c);
          j = k;
        }
        j++;
      }
      this.eofMatch("))");
    }
    // after a "[[" word: raw text up to the closing "]]"
    readCond() {
      const s = this.s;
      let j = this.i;
      while (j < s.length) {
        const c = s[j];
        if (c === "\\") { j += 2; continue; }
        if (c === "'") { const k = s.indexOf("'", j + 1); if (k < 0) this.eofMatch("'"); j = k + 1; continue; }
        if (c === '"') { j = this.scanDq(j); continue; }
        if (c === "$" && s[j + 1] === "(") { j = this.scanParen(j + 1); continue; }
        if (c === "$" && s[j + 1] === "{") { j = this.scanBrace(j + 1); continue; }
        if (c === "]" && s[j + 1] === "]" && /[\s]/.test(s[j - 1] || " ") && (j + 2 >= s.length || /[\s;&|)]/.test(s[j + 2]))) {
          const raw = s.slice(this.i, j);
          this.count(this.i, j);
          this.i = j + 2;
          return raw;
        }
        j++;
      }
      this.err("unexpected EOF while looking for `]]'", true);
    }
  }

  /* ---------------------------------------------------------------- */
  /* Parser -> AST                                                      */
  /* ---------------------------------------------------------------- */
  function tokText(t) {
    if (t.t === "EOF") return "end of file";
    if (t.t === "NL") return "newline";
    return t.v;
  }
  function delimOf(raw) {
    let out = "", quoted = false;
    for (let i = 0; i < raw.length; i++) {
      const c = raw[i];
      if (c === "\\") { quoted = true; out += raw[++i] || ""; }
      else if (c === "'" || c === '"') quoted = true;
      else out += c;
    }
    return { delim: out, quoted };
  }

  class Parser {
    constructor(src) { this.lx = new Lexer(src); this.src = src; }
    peek() { return this.lx.peek(); }
    next() { const t = this.lx.next(); this.lastEnd = t.e; return t; }
    unexpected(t, from) {
      if (t.t === "EOF") {
        if (from) throw new ShSyntax("syntax error: unexpected end of file from `" + from.word + "' command on line " + from.line, null, this.lx.line + 1, true);
        throw new ShSyntax("syntax error: unexpected end of file", null, this.lx.line + 1, true);
      }
      throw new ShSyntax("syntax error near unexpected token `" + tokText(t) + "'", tokText(t), t.line);
    }
    isWord(t, v) { return t.t === "W" && t.v === v; }
    skipNL() { while (this.peek().t === "NL") this.next(); }
    expectWord(v, from) {
      const t = this.next();
      if (!this.isWord(t, v)) this.unexpected(t, from);
      return t;
    }
    parseProgram() {
      const list = this.parseList([]);
      const t = this.peek();
      if (t.t !== "EOF") this.unexpected(t);
      return list;
    }
    isTerm(t, terms) {
      if (t.t === "OP" && (t.v === ")" || t.v === ";;" || t.v === ";&" || t.v === ";;&")) return true;
      return t.t === "W" && terms.indexOf(t.v) >= 0;
    }
    parseList(terms, from) {
      const items = [];
      this.skipNL();
      for (;;) {
        const t = this.peek();
        if (t.t === "EOF" || this.isTerm(t, terms)) break;
        const node = this.parseAndOr(from);
        const item = { node, bg: false, src: this.src.slice(t.s, this.lastEnd).trim() };
        items.push(item);
        const u = this.peek();
        if (u.t === "OP" && (u.v === ";" || u.v === "&")) {
          this.next();
          item.bg = u.v === "&";
          this.skipNL();
        } else if (u.t === "NL") this.skipNL();
        else break;
      }
      return { type: "list", items };
    }
    parseAndOr(from) {
      const first = this.parsePipeline(from);
      const rest = [];
      for (;;) {
        const t = this.peek();
        if (t.t === "OP" && (t.v === "&&" || t.v === "||")) {
          this.next();
          this.skipNL();
          rest.push({ op: t.v, pipeline: this.parsePipeline(from) });
        } else break;
      }
      return rest.length ? { type: "andor", first, rest } : first;
    }
    parsePipeline(from) {
      let bang = false, time = false;
      let t = this.peek();
      if (this.isWord(t, "time")) {
        this.next(); time = true;
        if (this.isWord(this.peek(), "-p")) this.next();
        t = this.peek();
      }
      while (this.isWord(t, "!")) { this.next(); bang = !bang; t = this.peek(); }
      if (time && (t.t === "EOF" || t.t === "NL" || (t.t === "OP" && t.v !== "(" && t.v !== "(("))) {
        return { type: "pipeline", cmds: [], bang, time, both: [] };
      }
      const cmds = [this.parseCommand(from)];
      const both = [];
      for (;;) {
        const u = this.peek();
        if (u.t === "OP" && (u.v === "|" || u.v === "|&")) {
          this.next();
          both.push(u.v === "|&");
          this.skipNL();
          cmds.push(this.parseCommand(from));
        } else break;
      }
      if (cmds.length === 1 && !bang && !time) return cmds[0];
      return { type: "pipeline", cmds, bang, time, both };
    }
    parseRedirs(node) {
      for (;;) {
        const t = this.peek();
        if (t.t === "IO" || (t.t === "OP" && REDIR_OPS.has(t.v))) node.redirs.push(this.parseRedir());
        else break;
      }
      return node;
    }
    parseRedir() {
      let t = this.next();
      let fd = null;
      if (t.t === "IO") { fd = +t.v; t = this.next(); if (!(t.t === "OP" && REDIR_OPS.has(t.v))) this.unexpected(t); }
      const op = t.v;
      const w = this.next();
      if (w.t !== "W") this.unexpected(w);
      const r = { fd, op, target: w.v, line: t.line };
      if (fd == null) r.fd = (op[0] === "<" ) ? 0 : (op === "&>" || op === "&>>") ? -1 : 1;
      if (op === "<<" || op === "<<-") {
        const d = delimOf(w.v);
        r.heredoc = { delim: d.delim, quoted: d.quoted, strip: op === "<<-", body: "" };
        this.lx.pendingHd.push(r);
      }
      return r;
    }
    parseCommand(from) {
      const t = this.peek();
      if (t.t === "OP") {
        if (t.v === "(") {
          this.next();
          const body = this.parseList([], { word: "(", line: t.line });
          const u = this.next();
          if (!(u.t === "OP" && u.v === ")")) this.unexpected(u);
          if (!body.items.length) this.unexpected(u);
          return this.parseRedirs({ type: "subshell", body, redirs: [], line: t.line });
        }
        if (t.v === "((") {
          this.next();
          const expr = this.lx.readArith();
          return this.parseRedirs({ type: "arith", expr, redirs: [], line: t.line });
        }
        if (REDIR_OPS.has(t.v)) return this.parseSimple();
        this.unexpected(t);
      }
      if (t.t === "IO") return this.parseSimple();
      if (t.t === "EOF" || t.t === "NL") this.unexpected(t, from);
      if (t.t === "W" && RESERVED.has(t.v)) {
        switch (t.v) {
          case "if": return this.parseIf();
          case "while": case "until": return this.parseWhile();
          case "for": return this.parseFor();
          case "case": return this.parseCase();
          case "{": return this.parseGroup();
          case "[[": return this.parseCond();
          case "function": return this.parseFunctionKw();
          case "time": case "]]": case "coproc": case "select": return this.parseSimple();
          default: this.unexpected(t);
        }
      }
      return this.parseSimple();
    }
    parseCompoundOnly() {
      const t = this.peek();
      if (t.t === "OP" && (t.v === "(" || t.v === "((")) return this.parseCommand();
      if (t.t === "W" && ["if", "while", "until", "for", "case", "{", "[["].indexOf(t.v) >= 0) return this.parseCommand();
      this.unexpected(t);
    }
    bodyList(terms, from) {
      const l = this.parseList(terms, from);
      if (!l.items.length) this.unexpected(this.peek(), from);
      return l;
    }
    parseIf() {
      const t0 = this.next();
      const from = { word: "if", line: t0.line };
      const clauses = [];
      let cond = this.bodyList(["then"], from);
      this.expectWord("then", from);
      let body = this.bodyList(["elif", "else", "fi"], from);
      clauses.push({ cond, body });
      let elseBody = null;
      for (;;) {
        const t = this.next();
        if (this.isWord(t, "elif")) {
          cond = this.bodyList(["then"], from);
          this.expectWord("then", from);
          body = this.bodyList(["elif", "else", "fi"], from);
          clauses.push({ cond, body });
        } else if (this.isWord(t, "else")) {
          elseBody = this.bodyList(["fi"], from);
          this.expectWord("fi", from);
          break;
        } else if (this.isWord(t, "fi")) break;
        else this.unexpected(t, from);
      }
      return this.parseRedirs({ type: "if", clauses, elseBody, redirs: [], line: t0.line });
    }
    parseWhile() {
      const t0 = this.next();
      const from = { word: t0.v, line: t0.line };
      const cond = this.bodyList(["do"], from);
      this.expectWord("do", from);
      const body = this.bodyList(["done"], from);
      this.expectWord("done", from);
      return this.parseRedirs({ type: "while", until: t0.v === "until", cond, body, redirs: [], line: t0.line });
    }
    parseDoBody(from) {
      this.skipNL();
      const t = this.peek();
      if (this.isWord(t, "{")) { const g = this.parseGroup(); return g.body; }
      this.expectWord("do", from);
      const body = this.bodyList(["done"], from);
      this.expectWord("done", from);
      return body;
    }
    parseFor() {
      const t0 = this.next();
      const from = { word: "for", line: t0.line };
      const p = this.peek();
      if (p.t === "OP" && p.v === "((") {
        this.next();
        const raw = this.lx.readArith();
        const parts = raw.split(";");
        if (parts.length !== 3) throw new ShSyntax("syntax error: arithmetic expression required", null, t0.line);
        const u = this.peek();
        if (u.t === "OP" && u.v === ";") this.next();
        const body = this.parseDoBody(from);
        return this.parseRedirs({ type: "cfor", init: parts[0], test: parts[1], step: parts[2], body, redirs: [], line: t0.line });
      }
      const nameTok = this.next();
      if (nameTok.t !== "W") this.unexpected(nameTok, from);
      if (!NAME_RE.test(nameTok.v)) throw new ShSyntax("`" + nameTok.v + "': not a valid identifier", null, t0.line);
      let words = null;
      this.skipNL();
      let u = this.peek();
      if (this.isWord(u, "in")) {
        this.next();
        words = [];
        for (;;) {
          u = this.peek();
          if (u.t === "W") { words.push(u.v); this.next(); continue; }
          if (u.t === "OP" && u.v === ";") { this.next(); break; }
          if (u.t === "NL") { this.next(); break; }
          this.unexpected(u, from);
        }
      } else if (u.t === "OP" && u.v === ";") this.next();
      const body = this.parseDoBody(from);
      return this.parseRedirs({ type: "for", name: nameTok.v, words, body, redirs: [], line: t0.line });
    }
    parseCase() {
      const t0 = this.next();
      const from = { word: "case", line: t0.line };
      const w = this.next();
      if (w.t !== "W") this.unexpected(w, from);
      this.skipNL();
      this.expectWord("in", from);
      this.skipNL();
      const items = [];
      for (;;) {
        let t = this.peek();
        if (this.isWord(t, "esac")) { this.next(); break; }
        if (t.t === "EOF") this.unexpected(t, from);
        if (t.t === "OP" && t.v === "(") { this.next(); t = this.peek(); }
        const pats = [];
        for (;;) {
          const p = this.next();
          if (p.t !== "W") this.unexpected(p, from);
          pats.push(p.v);
          const q = this.next();
          if (q.t === "OP" && q.v === "|") continue;
          if (q.t === "OP" && q.v === ")") break;
          this.unexpected(q, from);
        }
        const body = this.parseList(["esac"], from);
        let term = ";;";
        const e = this.peek();
        if (e.t === "OP" && (e.v === ";;" || e.v === ";&" || e.v === ";;&")) { this.next(); term = e.v; this.skipNL(); }
        else if (!this.isWord(e, "esac")) this.unexpected(e, from);
        items.push({ pats, body, term });
      }
      return this.parseRedirs({ type: "case", word: w.v, items, redirs: [], line: t0.line });
    }
    parseGroup() {
      const t0 = this.next();
      const from = { word: "{", line: t0.line };
      const body = this.bodyList(["}"], from);
      this.expectWord("}", from);
      return this.parseRedirs({ type: "group", body, redirs: [], line: t0.line });
    }
    parseCond() {
      const t0 = this.next();
      if (this.lx.peeked) throw new ShSyntax("syntax error in conditional expression", null, t0.line);
      const raw = this.lx.readCond();
      const expr = parseCondExpr(raw, t0.line);
      return this.parseRedirs({ type: "cond", expr, raw, redirs: [], line: t0.line });
    }
    parseFunctionKw() {
      const t0 = this.next();
      const name = this.next();
      if (name.t !== "W") this.unexpected(name);
      let t = this.peek();
      if (t.t === "OP" && t.v === "(") {
        this.next();
        const u = this.next();
        if (!(u.t === "OP" && u.v === ")")) this.unexpected(u);
      }
      this.skipNL();
      const body = this.parseCompoundOnly();
      return { type: "funcdef", name: name.v, body, src: this.src.slice(t0.s, this.lx.i), line: t0.line };
    }
    parseSimple() {
      const node = { type: "simple", assigns: [], words: [], redirs: [], line: this.peek().line };
      for (;;) {
        const t = this.peek();
        if (t.t === "IO" || (t.t === "OP" && REDIR_OPS.has(t.v))) { node.redirs.push(this.parseRedir()); continue; }
        if (t.t !== "W") break;
        if (!node.words.length && ASSIGN_RE.test(t.v)) { node.assigns.push(t.v); this.next(); continue; }
        if (!node.words.length && !node.assigns.length && !node.redirs.length) {
          this.next();
          const u = this.peek();
          if (u.t === "OP" && u.v === "(") {
            this.next();
            const v = this.next();
            if (!(v.t === "OP" && v.v === ")")) this.unexpected(v);
            this.skipNL();
            const body = this.parseCompoundOnly();
            return { type: "funcdef", name: t.v, body, src: this.src.slice(t.s, this.lx.i), line: t.line };
          }
          node.words.push(t.v);
          continue;
        }
        node.words.push(t.v);
        this.next();
      }
      if (!node.words.length && !node.assigns.length && !node.redirs.length) this.unexpected(this.peek());
      return node;
    }
  }

  /* [[ ... ]] conditional expressions */
  const COND_UNARY = new Set(["-a", "-b", "-c", "-d", "-e", "-f", "-g", "-h", "-k", "-p", "-r", "-s", "-t", "-u", "-w", "-x",
    "-G", "-L", "-N", "-O", "-S", "-z", "-n", "-o", "-v", "-R"]);
  const COND_BINARY = new Set(["==", "=", "!=", "=~", "<", ">", "-eq", "-ne", "-lt", "-le", "-gt", "-ge", "-nt", "-ot", "-ef"]);
  function condTokens(raw, line) {
    const toks = [];
    const lx = new Lexer(raw);
    let i = 0;
    let prev = null;
    while (i < raw.length) {
      const c = raw[i];
      if (c === " " || c === "\t" || c === "\n" || c === "\r") { i++; continue; }
      if (prev === "=~") {
        // regex: read to whitespace at depth 0, honouring quotes and brackets
        let j = i, depth = 0;
        while (j < raw.length) {
          const d = raw[j];
          if (d === "\\") { j += 2; continue; }
          if (d === "'") { j = raw.indexOf("'", j + 1) + 1; if (j <= 0) j = raw.length; continue; }
          if (d === '"') { lx.i = j; j = lx.scanDq(j); continue; }
          if (d === "(") depth++;
          else if (d === ")") { if (depth === 0) break; depth--; }
          else if ((d === " " || d === "\t") && depth === 0) break;
          j++;
        }
        toks.push({ k: "w", v: raw.slice(i, j), regex: true });
        prev = null;
        i = j;
        continue;
      }
      if (raw.startsWith("&&", i) || raw.startsWith("||", i)) { toks.push({ k: "op", v: raw.substr(i, 2) }); i += 2; prev = null; continue; }
      if (c === "(" || c === ")") { toks.push({ k: "op", v: c }); i++; prev = null; continue; }
      if (c === "<" || c === ">") { toks.push({ k: "w", v: c }); i++; prev = c; continue; }
      lx.i = i;
      lx.peeked = null;
      const w = lx.readWord();
      if (w.e === i) throw new ShSyntax("syntax error in conditional expression", null, line);
      toks.push({ k: "w", v: w.v });
      prev = w.v;
      i = w.e;
    }
    return toks;
  }
  function parseCondExpr(raw, line) {
    const toks = condTokens(raw, line);
    let p = 0;
    const fail = (t) => { throw new ShSyntax(t ? "syntax error in conditional expression: unexpected token `" + t.v + "'" : "syntax error in conditional expression", null, line); };
    const isOp = (v) => p < toks.length && toks[p].k === "op" && toks[p].v === v;
    function orE() {
      let l = andE();
      while (isOp("||")) { p++; l = { k: "or", l, r: andE() }; }
      return l;
    }
    function andE() {
      let l = notE();
      while (isOp("&&")) { p++; l = { k: "and", l, r: notE() }; }
      return l;
    }
    function notE() {
      if (p < toks.length && toks[p].k === "w" && toks[p].v === "!" ) { p++; return { k: "not", e: notE() }; }
      return prim();
    }
    function prim() {
      const t = toks[p];
      if (!t) fail();
      if (t.k === "op" && t.v === "(") {
        p++;
        const e = orE();
        if (!isOp(")")) fail(toks[p]);
        p++;
        return e;
      }
      if (t.k !== "w") fail(t);
      const n = toks[p + 1];
      if (COND_UNARY.has(t.v) && n && n.k === "w" && !(toks[p + 2] && toks[p + 2].k === "w" && COND_BINARY.has(n.v) === false && false)) {
        // "-n x" vs "-n == x": binary wins when the next-next token is a binary op
        if (!(toks[p + 2] && toks[p + 2].k === "w" && COND_BINARY.has(toks[p + 1].v))) {
          p += 2;
          return { k: "un", op: t.v, a: n.v };
        }
      }
      if (n && n.k === "w" && COND_BINARY.has(n.v)) {
        const r = toks[p + 2];
        if (!r || r.k !== "w") fail(r);
        p += 3;
        return { k: "bin", op: n.v, a: t.v, b: r.v, regex: !!r.regex };
      }
      p++;
      return { k: "word", a: t.v };
    }
    if (!toks.length) fail();
    const e = orE();
    if (p < toks.length) fail(toks[p]);
    return e;
  }

  G.parse = (src) => new Parser(src).parseProgram();
  G.Lexer = Lexer;

  /* ---------------------------------------------------------------- */
  /* Word structure for expansion                                       */
  /* ---------------------------------------------------------------- */
  const ANSI_SIMPLE = { a: "\x07", b: "\b", e: "\x1b", E: "\x1b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v", "\\": "\\", "'": "'", '"': '"', "?": "?" };
  function ansiC(s, echoMode) {
    // $'...' (and echo -e / printf %b when echoMode): returns {text, stop}
    let out = "";
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (c !== "\\" || i + 1 >= s.length) { out += c; continue; }
      const n = s[++i];
      if (ANSI_SIMPLE[n] != null && !(echoMode && (n === "'" || n === '"' || n === "?"))) { out += ANSI_SIMPLE[n]; continue; }
      if (n === "c") {
        if (echoMode) return { text: out, stop: true };
        const k = s[i + 1];
        if (k) { out += String.fromCharCode(k.toUpperCase().charCodeAt(0) ^ 0x40); i++; }
        continue;
      }
      if (n === "x") {
        const m = /^[0-9a-fA-F]{1,2}/.exec(s.slice(i + 1));
        if (m) { out += String.fromCharCode(parseInt(m[0], 16)); i += m[0].length; } else out += "\\x";
        continue;
      }
      if (n === "u" || n === "U") {
        const m = (n === "u" ? /^[0-9a-fA-F]{1,4}/ : /^[0-9a-fA-F]{1,8}/).exec(s.slice(i + 1));
        if (m) { out += String.fromCodePoint(Math.min(parseInt(m[0], 16), 0x10ffff)); i += m[0].length; } else out += "\\" + n;
        continue;
      }
      if (/[0-7]/.test(n)) {
        // $'\NNN' takes up to 3 octal digits; echo -e takes \0NNN (0 plus up to 3)
        let m;
        if (echoMode && n === "0") { m = /^[0-7]{0,3}/.exec(s.slice(i + 1)); out += String.fromCharCode(parseInt(m[0] || "0", 8) & 255); i += m[0].length; }
        else if (echoMode) { out += "\\" + n; }
        else { m = /^[0-7]{1,3}/.exec(s.slice(i)); out += String.fromCharCode(parseInt(m[0], 8) & 255); i += m[0].length - 1; }
        continue;
      }
      out += "\\" + n;
    }
    return { text: out, stop: false };
  }
  G.ansiC = (s) => ansiC(s, false).text;
  G.echoEscapes = (s) => ansiC(s, true);

  function parseParamInner(inner) {
    const p = { inner };
    if (inner === "") return { bad: true, inner };
    if (inner === "#" || inner === "!" || inner === "@" || inner === "*" || inner === "?" || inner === "$" || inner === "-") { p.name = inner; return p; }
    let s = inner;
    if (s[0] === "#" && /^#([A-Za-z_][A-Za-z0-9_]*(\[[^\]]*\])?|[0-9]+|[@*#?$!-])$/.test(s)) { p.length = true; s = s.slice(1); }
    else if (s[0] === "!" && s.length > 1) {
      const m = /^!([A-Za-z_][A-Za-z0-9_]*)([*@])$/.exec(s);
      if (m) { p.prefixNames = m[1]; p.star = m[2] === "*"; return p; }
      const k = /^!([A-Za-z_][A-Za-z0-9_]*)\[([@*])\]$/.exec(s);
      if (k) { p.keysOf = k[1]; p.star = k[2] === "*"; return p; }
      p.indirect = true;
      s = s.slice(1);
    }
    const m = /^([A-Za-z_][A-Za-z0-9_]*|[0-9]+|[@*#?$!0-])/.exec(s);
    if (!m) return { bad: true, inner };
    p.name = m[1];
    s = s.slice(m[1].length);
    if (s[0] === "[" && NAME_RE.test(p.name)) {
      let depth = 0, j = 0;
      for (; j < s.length; j++) {
        if (s[j] === "[") depth++;
        else if (s[j] === "]") { depth--; if (!depth) break; }
      }
      if (j >= s.length) return { bad: true, inner };
      p.index = s.slice(1, j);
      s = s.slice(j + 1);
    }
    if (p.length) { if (s) return { bad: true, inner }; return p; }
    if (!s) return p;
    const o = /^(:[-=?+]|[-=?+]|%%|%|##|#|\/\/|\/#|\/%|\/|\^\^|\^|,,|,|:|@[QEPAUuLaK])/.exec(s);
    if (!o) return { bad: true, inner };
    p.op = o[1];
    const arg = s.slice(o[1].length);
    if (p.op[0] === "/") {
      // split pattern/replacement on the first unescaped, unquoted "/"
      let j = 0, q = null;
      for (; j < arg.length; j++) {
        const c = arg[j];
        if (c === "\\") { j++; continue; }
        if (q) { if (c === q) q = null; continue; }
        if (c === "'" || c === '"') { q = c; continue; }
        if (c === "/") break;
      }
      p.pat = arg.slice(0, j);
      p.rep = j < arg.length ? arg.slice(j + 1) : null;
    } else if (p.op === ":") {
      let depth = 0, j = 0;
      for (; j < arg.length; j++) {
        const c = arg[j];
        if (c === "(" ) depth++;
        else if (c === ")") depth--;
        else if (c === ":" && depth === 0 && arg[j - 1] !== "?") break;
      }
      p.off = arg.slice(0, j);
      p.len = j < arg.length ? arg.slice(j + 1) : null;
    } else p.arg = arg;
    return p;
  }

  function scanner(raw) { return new Lexer(raw); }
  function parseDollar(s, i, lx, inDq) {
    const n = s[i + 1];
    if (n === "(") {
      const j = lx.scanParen(i + 1);
      if (s[i + 2] === "(" && s[j - 2] === ")") {
        // $(( ... )) unless it is really $( (subshell) )
        return { part: { t: "arith", src: s.slice(i + 3, j - 2) }, end: j };
      }
      return { part: { t: "cmd", src: s.slice(i + 2, j - 1) }, end: j };
    }
    if (n === "{") {
      const j = lx.scanBrace(i + 1);
      const inner = s.slice(i + 2, j - 1);
      return { part: Object.assign({ t: "param", raw: s.slice(i, j) }, parseParamInner(inner)), end: j };
    }
    if (n === "'" && !inDq) {
      const j = lx.scanAnsi(i + 1);
      return { part: { t: "q", v: ansiC(s.slice(i + 2, j - 1), false).text }, end: j };
    }
    if (n === '"' && !inDq) {
      const j = lx.scanDq(i + 1);
      return { part: { t: "dq", parts: parseDq(s.slice(i + 2, j - 1)) }, end: j };
    }
    if (n && /[A-Za-z_]/.test(n)) {
      const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(s.slice(i + 1));
      return { part: { t: "param", name: m[0], raw: "$" + m[0] }, end: i + 1 + m[0].length };
    }
    if (n && /[0-9@*#?$!0-]/.test(n)) return { part: { t: "param", name: n, raw: "$" + n }, end: i + 2 };
    return null;
  }
  function unBq(s) { return s.replace(/\\([\\`$])/g, "$1"); }
  function parseDq(s) {
    const parts = [];
    let lit = "";
    const flush = () => { if (lit) { parts.push({ t: "q", v: lit }); lit = ""; } };
    const lx = scanner(s);
    for (let i = 0; i < s.length;) {
      const c = s[i];
      if (c === "\\") {
        const n = s[i + 1];
        if (n === "\n") { i += 2; continue; }
        if (n === "$" || n === "`" || n === '"' || n === "\\") { lit += n; i += 2; continue; }
        lit += c; i++;
        continue;
      }
      if (c === "$") {
        const r = parseDollar(s, i, lx, true);
        if (r) { flush(); parts.push(r.part); i = r.end; continue; }
      }
      if (c === "`") {
        const j = lx.scanBq(i);
        flush();
        parts.push({ t: "cmd", src: unBq(s.slice(i + 1, j - 1)) });
        i = j;
        continue;
      }
      lit += c;
      i++;
    }
    flush();
    return parts;
  }
  const wordCache = new Map();
  function parseWord(raw, assign) {
    const key = (assign ? "A" : "W") + raw;
    let parts = wordCache.get(key);
    if (parts) return parts;
    parts = [];
    let lit = "";
    const flush = () => { if (lit) { parts.push({ t: "lit", v: lit }); lit = ""; } };
    const lx = scanner(raw);
    const tilde = (i) => {
      const m = (assign ? /^~([A-Za-z0-9_.+-]*)(?=\/|:|$)/ : /^~([A-Za-z0-9_.+-]*)(?=\/|$)/).exec(raw.slice(i));
      if (!m) return i;
      flush();
      parts.push({ t: "tilde", user: m[1] });
      return i + m[0].length;
    };
    let i = raw[0] === "~" ? tilde(0) : 0;
    if (i === 0 && (raw.startsWith("<(") || raw.startsWith(">(")) && raw.endsWith(")")) {
      parts.push({ t: "psub", dir: raw[0], src: raw.slice(2, -1) });
      i = raw.length;
    }
    while (i < raw.length) {
      const c = raw[i];
      if (c === "\\") {
        if (i + 1 < raw.length) { flush(); parts.push({ t: "q", v: raw[i + 1] }); i += 2; }
        else { lit += c; i++; }
        continue;
      }
      if (c === "'") {
        let j = raw.indexOf("'", i + 1);
        if (j < 0) j = raw.length;
        flush();
        parts.push({ t: "q", v: raw.slice(i + 1, j), sq: true });
        i = j + 1;
        continue;
      }
      if (c === '"') {
        let j;
        try { j = lx.scanDq(i); } catch (e) { j = raw.length; }
        flush();
        parts.push({ t: "dq", parts: parseDq(raw.slice(i + 1, j - 1)) });
        i = j;
        continue;
      }
      if (c === "$") {
        let r = null;
        try { r = parseDollar(raw, i, lx, false); } catch (e) { r = null; }
        if (r) { flush(); parts.push(r.part); i = r.end; continue; }
      }
      if (c === "`") {
        let j;
        try { j = lx.scanBq(i); } catch (e) { j = raw.length; }
        flush();
        parts.push({ t: "cmd", src: unBq(raw.slice(i + 1, j - 1)) });
        i = j;
        continue;
      }
      if (assign && c === ":" && raw[i + 1] === "~") { lit += c; i = tilde(i + 1); continue; }
      lit += c;
      i++;
    }
    flush();
    if (wordCache.size > 5000) wordCache.clear();
    wordCache.set(key, parts);
    return parts;
  }

  /* Brace expansion on a raw word: returns a list of raw words. */
  function braceExpand(raw, limit) {
    limit = limit || 100000;
    const lx = scanner(raw);
    let i = 0;
    while (i < raw.length) {
      const c = raw[i];
      if (c === "\\") { i += 2; continue; }
      if (c === "'") { const j = raw.indexOf("'", i + 1); i = j < 0 ? raw.length : j + 1; continue; }
      if (c === '"') { try { i = lx.scanDq(i); } catch (e) { return [raw]; } continue; }
      if (c === "`") { try { i = lx.scanBq(i); } catch (e) { return [raw]; } continue; }
      if (c === "$" && (raw[i + 1] === "{" || raw[i + 1] === "(")) {
        try { i = raw[i + 1] === "{" ? lx.scanBrace(i + 1) : lx.scanParen(i + 1); } catch (e) { return [raw]; }
        continue;
      }
      if (c === "{") {
        // find matching close, collecting top-level commas
        let depth = 0, j = i, commas = [];
        for (; j < raw.length; j++) {
          const d = raw[j];
          if (d === "\\") { j++; continue; }
          if (d === "'") { const k = raw.indexOf("'", j + 1); if (k < 0) { j = raw.length; break; } j = k; continue; }
          if (d === '"') { try { j = lx.scanDq(j) - 1; } catch (e) { j = raw.length; break; } continue; }
          if (d === "$" && raw[j + 1] === "{") { try { j = lx.scanBrace(j + 1) - 1; } catch (e) { j = raw.length; break; } continue; }
          if (d === "{") depth++;
          else if (d === "}") { depth--; if (depth === 0) break; }
          else if (d === "," && depth === 1) commas.push(j);
        }
        if (j >= raw.length) { i++; continue; }
        const pre = raw.slice(0, i), body = raw.slice(i + 1, j), post = raw.slice(j + 1);
        let alts = null;
        if (commas.length) {
          alts = [];
          let s = i + 1;
          for (const k of commas) { alts.push(raw.slice(s, k)); s = k + 1; }
          alts.push(raw.slice(s, j));
        } else {
          alts = braceSeq(body);
        }
        if (!alts) { i++; continue; }
        const out = [];
        const tails = braceExpand(post, limit);
        for (const a of alts) {
          for (const x of braceExpand(pre + a, limit)) {
            for (const t of tails) {
              out.push(x + t);
              if (out.length > limit) throw new ExpErr("brace expansion: too many words", 1);
            }
          }
        }
        // pre was already scanned: expand only alternatives; avoid re-expanding pre twice
        return dedupePre(out);
      }
      i++;
    }
    return [raw];
  }
  function dedupePre(a) { return a; }
  function braceSeq(body) {
    let m = /^(-?\d+)\.\.(-?\d+)(?:\.\.(-?\d+))?$/.exec(body);
    if (m) {
      const a = parseInt(m[1], 10), b = parseInt(m[2], 10);
      let step = m[3] ? Math.abs(parseInt(m[3], 10)) || 1 : 1;
      const width = (/^-?0\d/.test(m[1]) || /^-?0\d/.test(m[2])) ? Math.max(m[1].length, m[2].length) : 0;
      const out = [];
      const dir = a <= b ? 1 : -1;
      for (let x = a; dir > 0 ? x <= b : x >= b; x += dir * step) {
        let s = String(Math.abs(x));
        const w = width - (x < 0 ? 1 : 0);
        while (s.length < w) s = "0" + s;
        out.push((x < 0 ? "-" : "") + s);
        if (out.length > 100000) throw new ExpErr("brace expansion: too many words", 1);
      }
      return out;
    }
    m = /^([A-Za-z])\.\.([A-Za-z])(?:\.\.(-?\d+))?$/.exec(body);
    if (m) {
      const a = m[1].charCodeAt(0), b = m[2].charCodeAt(0);
      const step = m[3] ? Math.abs(parseInt(m[3], 10)) || 1 : 1;
      const out = [];
      const dir = a <= b ? 1 : -1;
      for (let x = a; dir > 0 ? x <= b : x >= b; x += dir * step) {
        const ch = String.fromCharCode(x);
        out.push(ch === "\\" || ch === "`" || ch === "^" || ch === "[" || ch === "]" || ch === "_" ? "\\" + ch : ch);
      }
      return out;
    }
    return null;
  }
  G.braceExpand = (w) => braceExpand(w);

  /* ---------------------------------------------------------------- */
  /* Arithmetic (64-bit, BigInt)                                        */
  /* ---------------------------------------------------------------- */
  const A_OPS = ["**=", "<<=", ">>=", "**", "<<", ">>", "<=", ">=", "==", "!=", "&&", "||", "++", "--", "+=", "-=", "*=", "/=",
    "%=", "&=", "^=", "|=", "+", "-", "*", "/", "%", "<", ">", "=", "!", "~", "&", "^", "|", "?", ":", ",", "(", ")"];
  const I64 = (x) => BigInt.asIntN(64, x);
  function arithTokens(src) {
    const toks = [];
    let i = 0;
    while (i < src.length) {
      const c = src[i];
      if (/\s/.test(c)) { i++; continue; }
      let m;
      if ((m = /^(0[xX][0-9a-fA-F]+|[0-9]+#[0-9a-zA-Z@_]+|[0-9]+)/.exec(src.slice(i)))) {
        toks.push({ k: "num", v: m[0], at: i });
        i += m[0].length;
        if (/^[A-Za-z_]/.test(src.slice(i))) throw { arith: "value too great for base", tok: src.slice(toks[toks.length - 1].at) };
        continue;
      }
      if ((m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(src.slice(i)))) {
        let name = m[0], idx = null;
        i += name.length;
        if (src[i] === "[") {
          let depth = 0, j = i;
          for (; j < src.length; j++) { if (src[j] === "[") depth++; else if (src[j] === "]") { depth--; if (!depth) break; } }
          idx = src.slice(i + 1, j);
          i = j + 1;
        }
        toks.push({ k: "id", v: name, idx, at: i - m[0].length });
        continue;
      }
      const op = A_OPS.find((o) => src.startsWith(o, i));
      if (!op) throw { arith: "syntax error: invalid arithmetic operator", tok: src.slice(i) };
      toks.push({ k: "op", v: op, at: i });
      i += op.length;
    }
    return toks;
  }
  function parseNum(v) {
    let m;
    if (/^0[xX]/.test(v)) return BigInt(v);
    if ((m = /^([0-9]+)#(.+)$/.exec(v))) {
      const base = parseInt(m[1], 10);
      if (base < 2 || base > 64) throw { arith: "invalid arithmetic base", tok: v };
      let r = 0n;
      for (const ch of m[2]) {
        let d;
        if (/[0-9]/.test(ch)) d = ch.charCodeAt(0) - 48;
        else if (/[a-z]/.test(ch)) d = ch.charCodeAt(0) - 97 + 10;
        else if (/[A-Z]/.test(ch)) d = base <= 36 ? ch.charCodeAt(0) - 65 + 10 : ch.charCodeAt(0) - 65 + 36;
        else if (ch === "@") d = 62;
        else d = 63;
        if (d >= base) throw { arith: "value too great for base", tok: v };
        r = r * BigInt(base) + BigInt(d);
      }
      return I64(r);
    }
    if (/^0[0-7]+$/.test(v)) return BigInt("0o" + v.slice(1));
    if (/^0[0-9]+$/.test(v)) throw { arith: "value too great for base", tok: v };
    return I64(BigInt(v));
  }
  function arithParse(toks, src) {
    let p = 0;
    const peek = () => toks[p];
    const isOp = (v) => toks[p] && toks[p].k === "op" && toks[p].v === v;
    const need = () => {
      if (p >= toks.length) throw { arith: "syntax error: operand expected", tok: p > 0 && src != null ? src.slice(toks[p - 1].at) : "" };
    };
    function comma() {
      let l = assign();
      while (isOp(",")) { p++; l = { k: "comma", l, r: assign() }; }
      return l;
    }
    const ASSIGN = new Set(["=", "+=", "-=", "*=", "/=", "%=", "<<=", ">>=", "&=", "^=", "|=", "**="]);
    function assign() {
      const t = peek();
      if (t && t.k === "id" && toks[p + 1] && toks[p + 1].k === "op" && ASSIGN.has(toks[p + 1].v)) {
        p += 2;
        return { k: "assign", name: t.v, idx: t.idx, op: toks[p - 1].v, r: assign() };
      }
      return ternary();
    }
    function ternary() {
      const c = bin(0);
      if (isOp("?")) {
        p++;
        const a = assign();
        if (!isOp(":")) throw { arith: "expected `:' for conditional expression", tok: toks[p] ? toks[p].v : "" };
        p++;
        const b = assign();
        return { k: "tern", c, a, b };
      }
      return c;
    }
    const LEVELS = [["||"], ["&&"], ["|"], ["^"], ["&"], ["==", "!="], ["<", ">", "<=", ">="], ["<<", ">>"], ["+", "-"], ["*", "/", "%"]];
    function bin(lv) {
      if (lv >= LEVELS.length) return power();
      let l = bin(lv + 1);
      while (toks[p] && toks[p].k === "op" && LEVELS[lv].indexOf(toks[p].v) >= 0) {
        const op = toks[p++].v;
        need();
        l = { k: "bin", op, l, r: bin(lv + 1) };
      }
      return l;
    }
    function power() {
      const l = unary();
      if (isOp("**")) { p++; need(); return { k: "bin", op: "**", l, r: power() }; }
      return l;
    }
    function unary() {
      const t = peek();
      need();
      if (t.k === "op") {
        if (t.v === "++" || t.v === "--") {
          p++;
          const u = peek();
          if (!u || u.k !== "id") throw { arith: "syntax error: operand expected", tok: u ? u.v : "" };
          p++;
          return { k: "pre", op: t.v, name: u.v, idx: u.idx };
        }
        if (t.v === "-" || t.v === "+" || t.v === "!" || t.v === "~") { p++; return { k: "un", op: t.v, e: unary() }; }
      }
      return postfix();
    }
    function postfix() {
      const t = peek();
      if (t.k === "id" && toks[p + 1] && toks[p + 1].k === "op" && (toks[p + 1].v === "++" || toks[p + 1].v === "--")) {
        p += 2;
        return { k: "post", op: toks[p - 1].v, name: t.v, idx: t.idx };
      }
      return primary();
    }
    function primary() {
      const t = peek();
      need();
      if (t.k === "num") { p++; return { k: "num", v: parseNum(t.v) }; }
      if (t.k === "id") { p++; return { k: "var", name: t.v, idx: t.idx }; }
      if (t.k === "op" && t.v === "(") {
        p++;
        const e = comma();
        if (!isOp(")")) throw { arith: "syntax error: missing `)'", tok: toks[p] ? toks[p].v : "" };
        p++;
        return e;
      }
      throw { arith: "syntax error: operand expected", tok: t.v, at: t.at };
    }
    if (!toks.length) return { k: "num", v: 0n };
    const e = comma();
    if (p < toks.length) throw { arith: "syntax error in expression", tok: toks[p].v, at: toks[p].at };
    return e;
  }

  /* ---------------------------------------------------------------- */
  /* Output sinks and input sources                                     */
  /* ---------------------------------------------------------------- */
  class BufSink {
    constructor(cap, tag, chunks) { this.parts = []; this.n = 0; this.cap = cap; this.tag = tag; this.chunks = chunks; this.tty = false; }
    write(s) {
      if (s == null) return;
      s = String(s);
      if (!s) return;
      if (this.n + s.length > this.cap) {
        const room = this.cap - this.n;
        if (room > 0) this._push(s.slice(0, room));
        this.n = this.cap;
        this.full = true;
        throw SIGPIPE;
      }
      this._push(s);
    }
    _push(s) {
      this.parts.push(s);
      this.n += s.length;
      this._d = null;
      if (this.chunks) {
        const last = this.chunks[this.chunks.length - 1];
        if (last && last.fd === this.tag) last.text += s; else this.chunks.push({ fd: this.tag, text: s });
      }
    }
    get data() { if (this._d == null) { this._d = this.parts.join(""); this.parts = [this._d]; } return this._d; }
  }
  class FileSink {
    constructor(fs, node, cap) { this.fs = fs; this.node = node; this.cap = cap; this.n = 0; this.tty = false; }
    write(s) {
      s = String(s);
      if (!s) return;
      this.n += s.length;
      if (this.n > this.cap) throw SIGPIPE;
      this.fs.writeNode(this.node, s, true);
    }
  }
  class NullSink {
    constructor() { this.n = 0; this.tty = false; }
    write(s) { this.n += String(s).length; if (this.n > 8 * 1024 * 1024) throw SIGPIPE; }
  }
  class ClosedSink { write() { throw new FsError("EBADF", ""); } }
  const TTY_IN = { tty: true, data: "", pos: 0 };

  /* ---------------------------------------------------------------- */
  /* Shell                                                              */
  /* ---------------------------------------------------------------- */
  const KEYWORDS = ["if", "then", "elif", "else", "fi", "case", "esac", "for", "select", "while", "until", "do", "done",
    "in", "function", "time", "{", "}", "!", "[[", "]]", "coproc"];

  class Shell {
    constructor(fs, opts) {
      opts = opts || {};
      this.fs = fs;
      this.interactive = opts.interactive !== false;
      this.vars = Object.create(null);
      this.attrs = Object.create(null);
      this.funcs = Object.create(null);
      this.aliases = Object.create(null);
      this.pos = [];
      this.argv0 = opts.argv0 || "bash";
      this.scriptName = opts.scriptName || null;
      this.frames = [];
      this.opts = { errexit: false, xtrace: false, pipefail: false, nounset: false, noglob: false, noclobber: false };
      this.history = [];
      this.jobs = [];
      this.dirstack = [];
      this.listeners = [];
      this.lastStatus = 0;
      this.pid = 4242;
      this._nextPid = 4300;
      this._lastBg = null;
      this._depth = 0;
      this._condDepth = 0;
      this._funcDepth = 0;
      this._line = 1;
      this.clock = fs._clock;
      this.cols = opts.cols || 80;
      this._rand = prng(1234);
      this.user = fs.user;
      const env = Object.assign({
        HOME: "/home/learner", USER: "learner", LOGNAME: "learner", SHELL: "/bin/bash",
        PATH: "/home/learner/.local/bin:/home/learner/bin:/usr/local/bin:/usr/bin",
        TERM: "xterm-256color", LANG: "C.UTF-8", PWD: fs.cwd, HOSTNAME: "gnu", SHLVL: "1",
      }, opts.env || {});
      for (const k of Object.keys(env)) { this.vars[k] = String(env[k]); this.attrs[k] = { x: true }; }
      this.vars.PS1 = "[\\u@\\h \\W]\\$ ";
      this.vars.PS2 = "> ";
      this.vars.PS4 = "+ ";
      this.vars.IFS = " \t\n";
      this.vars.OPTIND = "1";
      this.vars.BASH = "/usr/bin/bash";
      this.vars.BASH_VERSION = G.pkgVersions.bash;
      this.vars.MACHTYPE = "x86_64-redhat-linux-gnu";
      this.vars.OSTYPE = "linux-gnu";
      this.vars.HISTSIZE = "1000";
      this.vars.HOSTTYPE = "x86_64";
    }

    /* ---------- variables ---------- */
    _special(name) {
      switch (name) {
        case "?": return String(this.lastStatus);
        case "$": return String(this.pid);
        case "#": return String(this.pos.length);
        case "0": return this.argv0;
        case "!": return this._lastBg == null ? undefined : String(this._lastBg);
        case "-": return (this.opts.errexit ? "e" : "") + (this.opts.noglob ? "f" : "") + "h" + (this.interactive ? "im" : "") + (this.opts.nounset ? "u" : "") + (this.opts.xtrace ? "x" : "") + "B" + (this.opts.noclobber ? "C" : "") + (this.interactive ? "Hs" : "c");
        case "@": case "*": return this.pos.join(name === "*" ? this.ifsFirst() : " ");
        case "RANDOM": return String(Math.floor(this._rand() * 32768));
        case "SECONDS": return String(Math.floor((this.clock.t - G.NOW) / 1000) + 0);
        case "EPOCHSECONDS": return String(Math.floor(this.clock.t / 1000));
        case "EPOCHREALTIME": return (this.clock.t / 1000).toFixed(6);
        case "LINENO": return String(this._line);
        case "UID": case "EUID": return String(this.user.uid);
        case "PPID": return "4241";
        case "BASHPID": return String(this.pid);
        case "PWD": return this.vars.PWD != null ? this.vars.PWD : this.fs.cwd;
        case "FUNCNAME": return this.frames.length ? this.frames[this.frames.length - 1].name : undefined;
        case "PIPESTATUS": return this.vars.PIPESTATUS ? this.vars.PIPESTATUS[0] : String(this.lastStatus);
        case "GROUPS": return String(this.user.gid);
      }
      if (/^[0-9]+$/.test(name)) {
        const n = +name;
        return n === 0 ? this.argv0 : this.pos[n - 1];
      }
      return null;
    }
    ifsFirst() { const ifs = this.vars.IFS; return ifs == null ? " " : ifs.slice(0, 1); }
    getVar(name) {
      const s = this._special(name);
      if (s !== null) return s;
      const v = this.vars[name];
      if (v == null) return undefined;
      if (Array.isArray(v)) return v[0];
      if (v instanceof Map) return v.get("0");
      return v;
    }
    isSet(name) {
      if (/^[0-9]+$/.test(name)) return +name === 0 || this.pos.length >= +name;
      if ("?$#0-@*".indexOf(name) >= 0 && name.length === 1) return name === "@" || name === "*" ? this.pos.length > 0 : true;
      if (name === "!") return this._lastBg != null;
      if (name === "RANDOM" || name === "SECONDS" || name === "LINENO" || name === "UID" || name === "EUID" || name === "PPID") return true;
      return this.vars[name] != null;
    }
    setVar(name, value, opt) {
      opt = opt || {};
      if (!NAME_RE.test(name)) throw new ExpErr("`" + name + "': not a valid identifier", 1);
      const a = this.attrs[name];
      if (a && a.r && !opt.force) throw new ExpErr(name + ": readonly variable", 1);
      if (a && a.i && typeof value === "string") value = this.arith(value || "0");
      if (a && a.l && typeof value === "string") value = value.toLowerCase();
      if (a && a.u && typeof value === "string") value = value.toUpperCase();
      if (opt.index != null) {
        let arr = this.vars[name];
        if (arr instanceof Map) { arr.set(String(opt.index), value); return; }
        if (!Array.isArray(arr)) arr = this.vars[name] = arr == null ? [] : [arr];
        let i = opt.index;
        if (i < 0) i = arr.length + i;
        if (i < 0) throw new ExpErr(name + "[" + opt.index + "]: bad array subscript", 1);
        arr[i] = value;
        return;
      }
      if (opt.append) {
        const cur = this.vars[name];
        if (Array.isArray(value)) { this.vars[name] = (Array.isArray(cur) ? cur : cur == null ? [] : [cur]).concat(value); return; }
        if (Array.isArray(cur)) { cur[0] = (cur[0] || "") + value; return; }
        if (a && a.i) value = String(BigInt(cur || "0") + BigInt(value));
        else value = (cur == null ? "" : cur) + value;
      }
      if (name === "PWD" || name === "OLDPWD") { /* plain */ }
      this.vars[name] = value;
      if (this.opts.allexport) this.attr(name).x = true;
    }
    attr(name) { return this.attrs[name] || (this.attrs[name] = {}); }
    unsetVar(name) {
      const a = this.attrs[name];
      if (a && a.r) throw new ExpErr(name + ": cannot unset: readonly variable", 1);
      delete this.vars[name];
      if (a) delete this.attrs[name];
    }
    get env() {
      const e = {};
      for (const k of Object.keys(this.vars)) {
        const a = this.attrs[k];
        if (a && a.x && typeof this.vars[k] === "string") e[k] = this.vars[k];
      }
      e.PWD = this.vars.PWD || this.fs.cwd;
      return e;
    }
    get cwd() { return this.fs.cwd; }
    set cwd(p) { this.fs.chdir(p); this.vars.PWD = this.fs.cwd; }

    /* ---------- state save/restore for subshells ---------- */
    saveState() {
      const vars = Object.create(null);
      for (const k in this.vars) {
        const v = this.vars[k];
        vars[k] = Array.isArray(v) ? v.slice() : v instanceof Map ? new Map(v) : v;
      }
      const attrs = Object.create(null);
      for (const k in this.attrs) attrs[k] = Object.assign({}, this.attrs[k]);
      return {
        vars, attrs, funcs: Object.assign(Object.create(null), this.funcs), aliases: Object.assign(Object.create(null), this.aliases),
        pos: this.pos.slice(), opts: Object.assign({}, this.opts), cwd: this.fs.cwd, umask: this.fs.umask,
        dirstack: this.dirstack.slice(), frames: this.frames.slice(), lastStatus: this.lastStatus, argv0: this.argv0,
        interactive: this.interactive, scriptName: this.scriptName, condDepth: this._condDepth, funcDepth: this._funcDepth,
        traps: Object.assign({}, this.traps || {}), loopDepth: this._loopDepth || 0,
      };
    }
    restoreState(s) {
      this.vars = s.vars; this.attrs = s.attrs; this.funcs = s.funcs; this.aliases = s.aliases; this.pos = s.pos;
      this.opts = s.opts; this.fs.cwd = s.cwd; this.fs.umask = s.umask; this.dirstack = s.dirstack; this.frames = s.frames;
      this.argv0 = s.argv0; this.interactive = s.interactive; this.scriptName = s.scriptName;
      this._condDepth = s.condDepth; this._funcDepth = s.funcDepth; this.traps = s.traps; this._loopDepth = s.loopDepth;
    }
    subshell(fn) {
      const saved = this.saveState();
      const pid = this.pid;
      this._subDepth = (this._subDepth || 0) + 1;
      try {
        return fn();
      } catch (e) {
        if (e instanceof ExitSig) return e.status;
        if (e instanceof LoopSig) return 0;
        if (e instanceof ReturnSig) return e.status;
        throw e;
      } finally {
        const st = this.lastStatus;
        this._subDepth--;
        this.restoreState(saved);
        this.lastStatus = st;
        this.pid = pid;
      }
    }

    /* ---------- guards ---------- */
    step(n) {
      this._steps += n || 1;
      if (this._steps > G.MAX_STEPS) throw new LimitSig("sandbox: stopped after " + G.MAX_STEPS + " loop iterations (is the loop endless?)");
      if ((this._steps & 255) === 0 && Date.now() - this._t0 > G.MAX_MS) throw new LimitSig("sandbox: stopped after " + G.MAX_MS / 1000 + " seconds");
    }
    prefix(line) {
      if (this.interactive) return "bash: ";
      if (this.scriptName) return this.scriptName + ": line " + (line || this._line) + ": ";
      return "bash: line " + (line || this._line) + ": ";
    }

    /* ---------- running ---------- */
    onRun(fn) { this.listeners.push(fn); return () => { this.listeners = this.listeners.filter((f) => f !== fn); }; }
    prompt() {
      const ps1 = this.vars.PS1 || "$ ";
      const home = this.vars.HOME || "";
      const pwd = this.fs.cwd;
      const short = home && (pwd === home || pwd.startsWith(home + "/")) ? "~" + pwd.slice(home.length) : pwd;
      return ps1.replace(/\\([uhHwW$n\\])/g, (m, c) => {
        switch (c) {
          case "u": return this.user.name;
          case "h": case "H": return (this.vars.HOSTNAME || "gnu").split(".")[0];
          case "w": return short;
          case "W": return short === "~" ? "~" : pwd === "/" ? "/" : pwd.split("/").pop();
          case "$": return this.user.uid === 0 ? "#" : "$";
          case "n": return "\n";
          default: return "\\";
        }
      });
    }
    run(line, opts) {
      opts = opts || {};
      line = String(line == null ? "" : line);
      if (this._depth > 0) return this.nestedRun(line, opts);
      this._t0 = Date.now();
      this._steps = 0;
      this._trace = [];
      this._pipeCount = 0;
      this._pipeIdx = 0;
      this._stageIdx = 0;
      this._stageDepth = 0;
      const chunks = [];
      const out = new BufSink(G.PIPE_CAP, 1, chunks);
      out.tty = true;
      const err = new BufSink(G.PIPE_CAP, 2, chunks);
      err.tty = true;
      this.termOut = out;
      this.termErr = err;
      const result = { status: 0, stdout: "", stderr: "", chunks, trace: this._trace };
      this._result = result;
      // report background jobs that finished
      if (this.interactive && this.jobs.length && !opts.noJobs) {
        const done = this.jobs.filter((j) => j.reported === false);
        done.forEach((j, k) => { try { err.write(jobLine(j, k === done.length - 1 ? "+" : "-")); } catch (e) { /* cap */ } j.reported = true; });
        this.jobs = this.jobs.filter((j) => !j.reported);
      }
      if (line.trim() && !opts.noHistory && this.interactive) this.history.push(line.replace(/\n+$/, ""));
      const io = { fds: [opts.stdin != null ? { data: String(opts.stdin), pos: 0 } : TTY_IN, out, err] };
      let status = 0;
      this._depth++;
      try {
        status = this.interactive ? this.runSource(line, io, true) : this.withExitTrap(io, () => this.runSource(line, io, true));
      } catch (e) {
        status = this.topCatch(e, err, result);
      } finally {
        this._depth--;
        this.fs._io = null;
      }
      this.lastStatus = status;
      result.status = status;
      result.stdout = out.data;
      result.stderr = err.data;
      for (const fn of this.listeners) { try { fn(line, result); } catch (e) { /* listener errors are not ours */ } }
      return result;
    }
    topCatch(e, err, result) {
      const w = (s) => { try { err.write(s); } catch (x) { /* full */ } };
      if (e instanceof ExitSig) { result.exit = true; return e.status; }
      if (e === SIGPIPE) { w("\n[sandbox: output stopped after " + Math.round(G.PIPE_CAP / 1024) + " KiB]\n"); return 141; }
      if (e instanceof LimitSig) { w("bash: " + e.msg + "\n"); return 1; }
      if (e instanceof LoopSig) return 0;
      if (e instanceof ReturnSig) return e.status;
      if (e instanceof ExpErr) { w(this.prefix() + e.msg + "\n"); return e.status; }
      if (e instanceof RangeError) { w("bash: sandbox: too much recursion\n"); return 1; }
      w("bash: sandbox internal error: " + (e && e.message ? e.message : String(e)) + "\n");
      return 1;
    }
    nestedRun(line, opts) {
      return this.nested(opts, (io) => this.runSource(line, io, false));
    }
    // Run one command from an argv array (no parsing or quoting involved), as
    // a child process would: xargs, find -exec, env, nice, nohup, timeout...
    // opts: { stdin, env: {NAME: value} (exported for the child), clearEnv }
    runArgv(argv, opts) {
      argv = (argv || []).map(String);
      if (!argv.length) return { status: 0, stdout: "", stderr: "", trace: [] };
      return this.nested(opts || {}, (io) => this.invoke(argv, io, [], null));
    }
    nested(opts, fn) {
      opts = opts || {};
      const out = new BufSink(G.PIPE_CAP, 1, null);
      const err = new BufSink(G.PIPE_CAP, 2, null);
      const io = { fds: [opts.stdin != null ? { data: String(opts.stdin), pos: 0 } : { data: "", pos: 0 }, out, err] };
      const savedIo = this.fs._io, savedTrace = this._trace;
      const top = !this._depth;
      if (top) { this._t0 = Date.now(); this._steps = 0; }
      this._trace = null;
      this._depth++;
      let status;
      try {
        status = this.subshell(() => {
          if (opts.clearEnv) for (const k of Object.keys(this.attrs)) if (this.attrs[k].x) { delete this.vars[k]; delete this.attrs[k]; }
          if (opts.env) for (const k of Object.keys(opts.env)) { this.vars[k] = String(opts.env[k]); this.attr(k).x = true; }
          return fn(io);
        });
      } catch (e) {
        if (e instanceof LimitSig && !top) throw e;
        status = e === SIGPIPE ? 141 : this.topCatch(e, err, {});
      } finally {
        this._depth--;
        this.fs._io = savedIo;
        this._trace = savedTrace;
      }
      return { status, stdout: out.data, stderr: err.data, trace: [] };
    }
    parseOrReport(src, io) {
      try {
        const p = new Parser(src);
        const ast = p.parseProgram();
        for (const w of p.lx.warnings) io.fds[2].write(this.prefix(p.lx.line) + w + "\n");
        return ast;
      } catch (e) {
        if (!(e instanceof ShSyntax)) throw e;
        const lines = src.split("\n");
        if (this.interactive) {
          io.fds[2].write("bash: " + e.message + "\n");
        } else {
          const pre = this.scriptName ? this.scriptName + ": line " + e.line + ": " : "bash: -c: line " + e.line + ": ";
          io.fds[2].write(pre + e.message + "\n");
          if (e.token != null) io.fds[2].write(pre + "`" + (lines[e.line - 1] || "").trim() + "'\n");
        }
        return null;
      }
    }
    runSource(src, io, top) {
      const ast = this.parseOrReport(src, io);
      if (!ast) return 2;
      return this.exec(ast, io);
    }

    /* ---------- AST execution ---------- */
    exec(node, io) {
      let st;
      switch (node.type) {
        case "list": return this.execList(node, io);
        case "andor": return this.execAndOr(node, io);
        case "pipeline": return this.execPipeline(node, io);
        case "simple": st = this.execSimple(node, io); break;
        case "funcdef":
          this.funcs[node.name] = node;
          st = 0;
          break;
        default: st = this.execCompound(node, io);
      }
      this.lastStatus = st;
      return st;
    }
    execList(node, io) {
      let st = 0;
      for (const item of node.items) {
        if (item.bg) { st = this.execBackground(item, io); this.lastStatus = st; continue; }
        this._skipErr = false;
        this.beginPipeline(item.node);
        st = this.exec(item.node, io);
        this.lastStatus = st;
        if (st !== 0 && this.opts.errexit && this._condDepth === 0 && !this._skipErr) throw new ExitSig(st);
      }
      return st;
    }
    execBackground(item, io) {
      const id = (this.jobs.length ? this.jobs[this.jobs.length - 1].id : 0) + 1;
      const pid = this._nextPid++;
      this._lastBg = pid;
      if (this.interactive) io.fds[2].write("[" + id + "] " + pid + "\n");
      const bio = { fds: [{ data: "", pos: 0 }, io.fds[1], io.fds[2]] };
      let st;
      try { st = this.subshell(() => this.exec(item.node, bio)); } catch (e) { if (e === SIGPIPE) st = 141; else throw e; }
      this.jobs.push({ id, pid, cmd: item.src || "job", status: st, reported: false });
      return 0;
    }
    execAndOr(node, io) {
      this._condDepth++;
      let st;
      this.beginPipeline(node.first);
      try { st = this.exec(node.first, io); } finally { this._condDepth--; }
      this.lastStatus = st;
      let ranLast = node.rest.length === 0;
      for (let k = 0; k < node.rest.length; k++) {
        const r = node.rest[k];
        if ((r.op === "&&" && st !== 0) || (r.op === "||" && st === 0)) continue;
        const last = k === node.rest.length - 1;
        if (!last) this._condDepth++;
        this.beginPipeline(r.pipeline);
        try { st = this.exec(r.pipeline, io); } finally { if (!last) this._condDepth--; }
        this.lastStatus = st;
        if (last) ranLast = true;
      }
      this._skipErr = !ranLast;
      return st;
    }
    // trace bookkeeping: each pipeline (or lone command) at list level gets a new index
    beginPipeline(node) {
      if (this._stageDepth || !node || node.type === "andor" || node.type === "pipeline") return;
      this._pipeIdx = this._pipeCount++;
      this._stageIdx = 0;
    }
    execPipeline(node, io) {
      const t0 = this.clock.t;
      if (node.bang) this._condDepth++;
      let st;
      try {
        if (!node.cmds.length) st = 0;
        else if (node.cmds.length === 1) {
          if (!this._stageDepth) { this._pipeIdx = this._pipeCount++; this._stageIdx = 0; }
          st = this.exec(node.cmds[0], io);
          this.vars.PIPESTATUS = [String(st)];
        } else {
          const pidx = this._stageDepth ? this._pipeIdx : this._pipeCount++;
          const outerStage = this._stageIdx;
          let src = io.fds[0];
          const statuses = [];
          for (let i = 0; i < node.cmds.length; i++) {
            const last = i === node.cmds.length - 1;
            const sink = last ? io.fds[1] : new BufSink(G.PIPE_CAP, 1, null);
            const fds = io.fds.slice();
            fds[0] = src;
            fds[1] = sink;
            if (!last && node.both[i]) fds[2] = sink;
            this._pipeIdx = pidx;
            this._stageIdx = this._stageDepth ? outerStage : i;
            let s;
            this._stageDepth = (this._stageDepth || 0) + 1;
            try {
              s = this.subshell(() => this.exec(node.cmds[i], { fds }));
            } catch (e) {
              if (e === SIGPIPE && !last) s = 141;
              else throw e;
            } finally { this._stageDepth--; }
            statuses.push(s);
            if (!last) src = { data: sink.data, pos: 0 };
          }
          this.vars.PIPESTATUS = statuses.map(String);
          st = statuses[statuses.length - 1];
          if (this.opts.pipefail) for (let i = statuses.length - 1; i >= 0; i--) if (statuses[i] !== 0) { st = statuses[i]; break; }
        }
      } finally { if (node.bang) this._condDepth--; }
      if (node.time) {
        const ms = Math.max(1, this.clock.t - t0);
        const f = (x) => Math.floor(x / 60000) + "m" + (x % 60000 / 1000).toFixed(3) + "s";
        io.fds[2].write("\nreal\t" + f(ms + 2) + "\nuser\t" + f(1) + "\nsys\t" + f(1) + "\n");
      }
      if (node.bang) { st = st === 0 ? 1 : 0; this._skipErr = true; }
      return st;
    }
    withRedirs(node, io, fn) {
      if (!node.redirs || !node.redirs.length) return fn(io);
      let io2;
      try { io2 = this.applyRedirs(node.redirs, io); } catch (e) {
        if (e instanceof RedirErr) { io.fds[2].write(this.prefix(node.line) + e.msg + "\n"); return 1; }
        throw e;
      }
      try { return fn(io2); } finally { this.cleanupPsub(); }
    }
    cond(list, io) {
      this._condDepth++;
      try { return this.exec(list, io); } finally { this._condDepth--; }
    }
    execCompound(node, io) {
      if (node.type === "while" || node.type === "for" || node.type === "cfor") {
        this._loopDepth = (this._loopDepth || 0) + 1;
        try { return this.execCompound2(node, io); } finally { this._loopDepth--; }
      }
      return this.execCompound2(node, io);
    }
    execCompound2(node, io) {
      switch (node.type) {
        case "subshell": return this.withRedirs(node, io, (io2) => this.subshell(() => this.exec(node.body, io2)));
        case "group": return this.withRedirs(node, io, (io2) => this.exec(node.body, io2));
        case "if": return this.withRedirs(node, io, (io2) => {
          for (const c of node.clauses) {
            if (this.cond(c.cond, io2) === 0) return this.exec(c.body, io2);
          }
          return node.elseBody ? this.exec(node.elseBody, io2) : 0;
        });
        case "while": return this.withRedirs(node, io, (io2) => {
          let st = 0;
          for (;;) {
            this.step();
            const c = this.cond(node.cond, io2);
            if (node.until ? c === 0 : c !== 0) break;
            try { st = this.exec(node.body, io2); } catch (e) {
              if (e instanceof LoopSig) { if (e.n > 1) { e.n--; throw e; } if (e.kind === "break") break; continue; }
              throw e;
            }
          }
          return st;
        });
        case "for": return this.withRedirs(node, io, (io2) => {
          const items = node.words ? this.expandWords(node.words, io2) : this.pos.slice();
          if (items === null) return 1;
          let st = 0;
          for (const it of items) {
            this.step();
            this.setVar(node.name, it);
            try { st = this.exec(node.body, io2); } catch (e) {
              if (e instanceof LoopSig) { if (e.n > 1) { e.n--; throw e; } if (e.kind === "break") break; continue; }
              throw e;
            }
          }
          return st;
        });
        case "cfor": return this.withRedirs(node, io, (io2) => {
          let st = 0;
          if (node.init.trim()) this.arithIn(node.init, io2);
          for (;;) {
            this.step();
            if (node.test.trim() && this.arithIn(node.test, io2) === "0") break;
            try { st = this.exec(node.body, io2); } catch (e) {
              if (e instanceof LoopSig) { if (e.n > 1) { e.n--; throw e; } if (e.kind === "break") break; }
              else throw e;
            }
            if (node.step.trim()) this.arithIn(node.step, io2);
          }
          return st;
        });
        case "case": return this.withRedirs(node, io, (io2) => {
          const w = this.expandStr(node.word, io2);
          let st = 0, fall = false;
          for (let k = 0; k < node.items.length; k++) {
            const it = node.items[k];
            let hit = fall;
            if (!hit) for (const p of it.pats) {
              const pat = this.expandPattern(p, io2);
              if (G.globToRegExp(pat).test(w)) { hit = true; break; }
            }
            if (!hit) continue;
            st = this.exec(it.body, io2);
            if (it.term === ";;") return st;
            fall = it.term === ";&";
          }
          return st;
        });
        case "arith": return this.withRedirs(node, io, (io2) => {
          try { return this.arithIn(node.expr, io2) === "0" ? 1 : 0; } catch (e) {
            if (e instanceof ExpErr) { io2.fds[2].write(this.prefix(node.line) + e.msg + "\n"); return 1; }
            throw e;
          }
        });
        case "cond": return this.withRedirs(node, io, (io2) => {
          this._line = node.line;
          try { return this.evalCond(node.expr, io2) ? 0 : 1; } catch (e) {
            if (e instanceof ExpErr) { io2.fds[2].write(this.prefix(node.line) + e.msg + "\n"); return e.status || 2; }
            throw e;
          }
        });
      }
      return 0;
    }

    /* ---------- [[ ]] ---------- */
    evalCond(e, io) {
      switch (e.k) {
        case "and": return this.evalCond(e.l, io) && this.evalCond(e.r, io);
        case "or": return this.evalCond(e.l, io) || this.evalCond(e.r, io);
        case "not": return !this.evalCond(e.e, io);
        case "word": return this.expandStr(e.a, io) !== "";
        case "un": {
          const a = this.expandStr(e.a, io);
          const r = testUnary(e.op, a, this, io);
          if (r && r.error) throw new ExpErr(r.error, 2);
          return r;
        }
        case "bin": {
          const a = this.expandStr(e.a, io);
          if (e.op === "==" || e.op === "=" || e.op === "!=") {
            const pat = this.expandPattern(e.b, io);
            const m = G.globToRegExp(pat).test(a);
            return e.op === "!=" ? !m : m;
          }
          if (e.op === "=~") {
            const src = this.expandRegex(e.b, io);
            let re;
            try { re = G.ereToRegExp(src); } catch (x) { throw new ExpErr("", 2); }
            const m = re.exec(a);
            if (!m) { this.vars.BASH_REMATCH = []; return false; }
            this.vars.BASH_REMATCH = Array.from(m, (x) => (x == null ? "" : x));
            return true;
          }
          const b = this.expandStr(e.b, io);
          if (e.op === "<") return a < b;
          if (e.op === ">") return a > b;
          if (/^-(eq|ne|lt|le|gt|ge)$/.test(e.op)) {
            const x = BigInt(this.arith(a || "0")), y = BigInt(this.arith(b || "0"));
            return intCmp(e.op, x, y);
          }
          return testFileBinary(e.op, a, b, this.fs);
        }
      }
      return false;
    }

    /* ---------- arithmetic ---------- */
    arithIn(src, io) {
      // $(( )) and (( )): expand $vars and $(cmd) first, as in double quotes
      const text = src.indexOf("$") >= 0 || src.indexOf("`") >= 0 ? this.expandDqText(src, io) : src;
      return this.arith(text, src);
    }
    arith(text, orig) {
      orig = orig == null ? text : orig;
      let ast;
      try {
        ast = arithParse(arithTokens(text), text);
        return String(this.arithEval(ast, 0));
      } catch (e) {
        if (e && e.arith) {
          const tok = e.tok != null ? e.tok : "";
          const msg = /syntax error/.test(e.arith) ? "arithmetic " + e.arith : e.arith;
          const shown = /value too great|invalid arithmetic base/.test(e.arith) ? tok : text.replace(/^\s+/, "");
          throw new ExpErr(shown + ": " + msg + " (error token is \"" + tok + "\")", 1);
        }
        throw e;
      }
    }
    arithVar(name, idx, depth) {
      let v;
      if (idx != null) {
        const arr = this.vars[name];
        const i = arr instanceof Map ? null : BigInt(this.arith(idx));
        if (arr instanceof Map) v = arr.get(this.expandDqText(idx, null));
        else if (Array.isArray(arr)) v = arr[Number(i < 0n ? BigInt(arr.length) + i : i)];
        else v = i === 0n ? arr : undefined;
      } else v = this.getVar(name);
      if (v == null || v === "") {
        if (this.opts.nounset && v == null) throw new ExpErr(name + ": unbound variable", this.interactive ? 1 : 127);
        return 0n;
      }
      v = String(v).trim();
      if (/^-?[0-9]+$/.test(v)) return I64(BigInt(v));
      if (depth > 16) throw { arith: "expression recursion level exceeded", tok: v };
      return this.arithEval(arithParse(arithTokens(v)), depth + 1);
    }
    arithStore(name, idx, val) {
      if (idx != null) this.setVar(name, String(val), { index: Number(BigInt(this.arith(idx))) });
      else this.setVar(name, String(val));
      return val;
    }
    arithEval(n, depth) {
      switch (n.k) {
        case "num": return n.v;
        case "var": return this.arithVar(n.name, n.idx, depth);
        case "comma": this.arithEval(n.l, depth); return this.arithEval(n.r, depth);
        case "tern": return this.arithEval(n.c, depth) !== 0n ? this.arithEval(n.a, depth) : this.arithEval(n.b, depth);
        case "un": {
          const v = this.arithEval(n.e, depth);
          if (n.op === "-") return I64(-v);
          if (n.op === "+") return v;
          if (n.op === "!") return v === 0n ? 1n : 0n;
          return I64(~v);
        }
        case "pre": case "post": {
          const old = this.arithVar(n.name, n.idx, depth);
          const nv = I64(n.op === "++" ? old + 1n : old - 1n);
          this.arithStore(n.name, n.idx, nv);
          return n.k === "pre" ? nv : old;
        }
        case "assign": {
          let v = this.arithEval(n.r, depth);
          if (n.op !== "=") v = binop(n.op.slice(0, -1), this.arithVar(n.name, n.idx, depth), v);
          return this.arithStore(n.name, n.idx, v);
        }
        case "bin": {
          if (n.op === "&&") return this.arithEval(n.l, depth) !== 0n && this.arithEval(n.r, depth) !== 0n ? 1n : 0n;
          if (n.op === "||") return this.arithEval(n.l, depth) !== 0n || this.arithEval(n.r, depth) !== 0n ? 1n : 0n;
          return binop(n.op, this.arithEval(n.l, depth), this.arithEval(n.r, depth));
        }
      }
      return 0n;
    }

    /* ---------- expansion ---------- */
    expandWords(raws, io) {
      const out = [];
      for (const raw of raws) {
        for (const b of braceExpand(raw)) {
          for (const f of this.expand(b, io, { split: true, glob: true })) out.push(f);
        }
      }
      return out;
    }
    expandStr(raw, io, assign) {
      const fs = this.expand(raw, io, { split: false, glob: false, assign, join: true });
      return fs;
    }
    expandPattern(raw, io) { return this.expand(raw, io, { split: false, glob: false, pattern: true }); }
    expandRegex(raw, io) { return this.expand(raw, io, { split: false, glob: false, regex: true }); }
    // double-quote style expansion of a free text (heredocs, arithmetic)
    expandDqText(text, io) {
      let r = "";
      for (const p of parseDq(text)) r += p.t === "q" ? p.v : this.partValue(p, io, true).join(" ");
      return r;
    }
    expandHeredoc(text, io) {
      // in here-documents only \$ \` \\ and \newline are special; quotes are literal
      let out = "";
      const lx = scanner(text);
      for (let i = 0; i < text.length;) {
        const c = text[i];
        if (c === "\\") {
          const n = text[i + 1];
          if (n === "\n") { i += 2; continue; }
          if (n === "$" || n === "`" || n === "\\") { out += n; i += 2; continue; }
          out += c; i++; continue;
        }
        if (c === "$") {
          let r = null;
          try { r = parseDollar(text, i, lx, true); } catch (e) { r = null; }
          if (r) { out += this.partValue(r.part, io, true).join(" "); i = r.end; continue; }
        }
        if (c === "`") {
          let j;
          try { j = lx.scanBq(i); } catch (e) { out += c; i++; continue; }
          out += this.cmdSubst(unBq(text.slice(i + 1, j - 1)), io);
          i = j;
          continue;
        }
        out += c;
        i++;
      }
      return out;
    }
    // Value(s) of one expansion part. Returns an array (several for "$@").
    partValue(p, io, quoted) {
      switch (p.t) {
        case "param": return this.paramValue(p, io, quoted);
        case "cmd": return [this.cmdSubst(p.src, io)];
        case "arith": return [this.arithIn(p.src, io)];
        case "tilde": return [this.tildeValue(p.user)];
        case "psub": return [this.procSubst(p, io)];
        case "q": case "lit": return [p.v];
        case "dq": {
          let s = "";
          for (const q of p.parts) s += q.t === "q" ? q.v : this.partValue(q, io, true).join(" ");
          return [s];
        }
      }
      return [""];
    }
    tildeValue(user) {
      if (user === "") return this.getVar("HOME") || "/home/learner";
      if (user === "+") return this.vars.PWD || this.fs.cwd;
      if (user === "-") return this.vars.OLDPWD != null ? this.vars.OLDPWD : "~-";
      const h = this.fs.homeOf(user);
      return h == null ? "~" + user : h;
    }
    expand(raw, io, mode) {
      const parts = parseWord(raw, mode.assign);
      const fields = [];
      let cur = null;
      const ensure = () => { if (!cur) { cur = { s: "", pat: "", keep: false }; fields.push(cur); } return cur; };
      const esc = mode.regex ? G.escapeRegExp : escapeGlob;
      const addQ = (v) => { const f = ensure(); f.s += v; f.pat += esc(v); f.keep = true; };
      const addU = (v) => { if (v === "") return; const f = ensure(); f.s += v; f.pat += v; };
      const brk = () => { cur = null; };
      const ifs = this.vars.IFS == null ? " \t\n" : this.vars.IFS;
      const addSplit = (v) => {
        if (!mode.split || ifs === "") { addU(v); return; }
        let ws = "", nws = "";
        for (const c of ifs) (c === " " || c === "\t" || c === "\n" ? (ws += c) : (nws += c));
        let i = 0;
        const n = v.length;
        while (i < n && ws.indexOf(v[i]) >= 0) i++;
        if (i > 0) brk();
        let buf = "";
        while (i < n) {
          const c = v[i];
          if (ifs.indexOf(c) >= 0) {
            let k = i;
            while (k < n && ws.indexOf(v[k]) >= 0) k++;
            let hadN = false;
            if (k < n && nws.indexOf(v[k]) >= 0) { hadN = true; k++; while (k < n && ws.indexOf(v[k]) >= 0) k++; }
            if (buf) { addU(buf); buf = ""; }
            if (hadN) ensure().keep = true;
            brk();
            i = k;
          } else { buf += c; i++; }
        }
        if (buf) addU(buf);
      };
      for (const p of parts) {
        if (p.t === "lit") { addU(p.v); continue; }
        if (p.t === "q") { addQ(p.v); continue; }
        if (p.t === "tilde" || p.t === "psub") { addQ(this.partValue(p, io, false)[0]); continue; }
        if (p.t === "dq") {
          const only = p.parts.length === 1 && p.parts[0].t === "param" && isListParam(p.parts[0]);
          if (!only) ensure().keep = true;
          for (const q of p.parts) {
            if (q.t === "q") { addQ(q.v); continue; }
            if (q.t === "param" && isListParam(q) && !q.length && !q.op) {
              const vals = this.paramValue(q, io, true, true);
              if (vals.star) { addQ(vals.join(this.ifsFirst())); continue; }
              vals.forEach((v, k) => { if (k > 0) brk(); addQ(v); });
              continue;
            }
            const vals = this.partValue(q, io, true);
            if (vals.list && !vals.star && vals.length !== 1) { vals.forEach((v, k) => { if (k > 0) brk(); addQ(v); }); continue; }
            addQ(vals.list ? vals.join(vals.star ? this.ifsFirst() : " ") : vals.join(" "));
          }
          continue;
        }
        // unquoted expansions
        const vals = this.partValue(p, io, false);
        if (vals.list) {
          if (!mode.split) { addU(vals.join(vals.star && p.t === "param" ? this.ifsFirst() : " ")); continue; }
          vals.forEach((v, k) => { if (k > 0) brk(); addSplit(v); });
          continue;
        }
        addSplit(vals[0] == null ? "" : vals[0]);
      }
      if (mode.pattern || mode.regex) return fields.map((f) => f.pat).join("");
      if (!mode.split) return fields.map((f) => f.s).join("");
      const out = [];
      for (const f of fields) {
        if (!f.keep && f.s === "") continue;
        if (mode.glob && !this.opts.noglob && hasGlobMagic(f.pat)) {
          let m = [];
          try { m = this.fs.glob(f.pat); } catch (e) { m = []; }
          if (m.length) { for (const x of m) out.push(x); continue; }
          if (this.shopt && this.shopt.nullglob) continue;
        }
        out.push(f.s);
      }
      return out;
    }
    paramValue(p, io, quoted) {
      if (p.bad) throw new ExpErr((p.raw || "${" + p.inner + "}") + ": bad substitution", 1);
      if (p.prefixNames != null) {
        const names = Object.keys(this.vars).filter((k) => k.startsWith(p.prefixNames)).sort(cmpBytes);
        const r = names.slice(); r.list = true; r.star = p.star; return r;
      }
      if (p.keysOf != null) {
        const v = this.vars[p.keysOf];
        let keys = [];
        if (Array.isArray(v)) v.forEach((x, i) => { if (x !== undefined) keys.push(String(i)); });
        else if (v instanceof Map) keys = Array.from(v.keys());
        else if (v != null) keys = ["0"];
        keys.list = true; keys.star = p.star; return keys;
      }
      let name = p.name;
      if (p.indirect) {
        const ref = this.getVar(name);
        if (ref == null || ref === "") throw new ExpErr(name + ": invalid indirect expansion", 1);
        const q = parseParamInner(ref);
        if (q.bad || q.op) throw new ExpErr(ref + ": invalid variable name", 1);
        name = q.name;
        if (q.index != null) p = Object.assign({}, p, { index: q.index });
      }
      // gather the value: scalar string, undefined, or a list
      let val, list = null, star = false;
      if (name === "@" || name === "*") { list = this.pos.slice(); star = name === "*"; }
      else if (p.index != null) {
        const arr = this.vars[name];
        if (p.index === "@" || p.index === "*") {
          star = p.index === "*";
          if (Array.isArray(arr)) list = arr.filter((x) => x !== undefined);
          else if (arr instanceof Map) list = Array.from(arr.values());
          else list = arr == null ? [] : [arr];
        } else if (arr instanceof Map) val = arr.get(this.expandStr(p.index, io));
        else {
          let i = Number(this.arith(this.expandDqText(p.index, io) || "0"));
          if (Array.isArray(arr)) { if (i < 0) i += arr.length; val = arr[i]; }
          else val = i === 0 || i === -1 ? arr : undefined;
        }
      } else {
        val = this.getVar(name);
        if (Array.isArray(this.vars[name]) && this.vars[name][0] === undefined) val = undefined;
      }
      if (p.length) {
        if (list) return [String(list.length)];
        if (val == null && this.opts.nounset && !this.isSet(name)) throw new ExpErr(name + ": unbound variable", this.interactive ? 1 : 127);
        return [String(val == null ? 0 : [...G.bytesToUtf8(val)].length)];
      }
      const isNull = list ? list.length === 0 || (list.length === 1 && list[0] === "" && false) : val == null || val === "";
      const isUnset = list ? list.length === 0 : val == null;
      const op = p.op;
      const wrap = (arr) => { arr.list = true; arr.star = star; return arr; };
      if (op === ":-" || op === "-") {
        if (op === ":-" ? isNull : isUnset) return [this.expandStr(p.arg, io)];
      } else if (op === ":=" || op === "=") {
        if (op === ":=" ? isNull : isUnset) {
          const v = this.expandStr(p.arg, io);
          if (!NAME_RE.test(name)) throw new ExpErr("$" + name + ": cannot assign in this way", 1);
          this.setVar(name, v);
          return [v];
        }
      } else if (op === ":?" || op === "?") {
        if (op === ":?" ? isNull : isUnset) {
          const msg = p.arg ? this.expandStr(p.arg, io) : (op === ":?" ? "parameter null or not set" : "parameter not set");
          throw new ExpErr(name + ": " + msg, this.interactive ? 1 : 127, !this.interactive);
        }
      } else if (op === ":+" || op === "+") {
        if (op === ":+" ? isNull : isUnset) return [""];
        return [this.expandStr(p.arg, io)];
      }
      if (val == null && !list) {
        if (this.opts.nounset && !op && !this.isSet(name) && name !== "@" && name !== "*") throw new ExpErr(name + ": unbound variable", this.interactive ? 1 : 127);
        if (!op || /^:?[-=?+]$/.test(op)) return [""];
        val = "";
      }
      if (!op || /^:?[-=?+]$/.test(op)) return list ? wrap(list) : [val];
      const apply = (s) => this.paramOp(p, s, io);
      if (op === ":" && list) {
        // slice of positional params / array
        let off = Number(this.arith(this.expandDqText(p.off, io) || "0"));
        const base = name === "@" || name === "*" ? [this.argv0].concat(list) : list;
        if (off < 0) off += base.length;
        let r = base.slice(Math.max(0, off));
        if (name === "@" || name === "*") { if (p.off.trim() === "" || off > 0) { /* ok */ } }
        if (name === "@" || name === "*") r = off === 0 ? base.slice(0) : base.slice(off);
        if (p.len != null) {
          const len = Number(this.arith(this.expandDqText(p.len, io) || "0"));
          r = len < 0 ? r.slice(0, Math.max(0, r.length + len)) : r.slice(0, len);
        }
        return wrap(r);
      }
      if (list) return wrap(list.map(apply));
      return [apply(val)];
    }
    paramOp(p, s, io) {
      const op = p.op;
      switch (op) {
        case "#": case "##": case "%": case "%%": {
          const pat = this.expandPattern(p.arg, io);
          const re = G.globToRegExp(pat);
          const chars = s;
          if (op === "#" || op === "##") {
            if (op === "#") { for (let k = 0; k <= chars.length; k++) if (re.test(chars.slice(0, k))) return chars.slice(k); }
            else { for (let k = chars.length; k >= 0; k--) if (re.test(chars.slice(0, k))) return chars.slice(k); }
          } else {
            if (op === "%") { for (let k = chars.length; k >= 0; k--) if (re.test(chars.slice(k))) return chars.slice(0, k); }
            else { for (let k = 0; k <= chars.length; k++) if (re.test(chars.slice(k))) return chars.slice(0, k); }
          }
          return s;
        }
        case "/": case "//": case "/#": case "/%": {
          const pat = this.expandPattern(p.pat, io);
          const rep = p.rep == null ? "" : this.expandStr(p.rep, io);
          if (pat === "") return s;
          const src = G.globSource(pat);
          if (op === "/#") { const m = new RegExp("^(?:" + src + ")").exec(s); return m ? rep + s.slice(m[0].length) : s; }
          if (op === "/%") {
            for (let k = 0; k <= s.length; k++) if (new RegExp("^(?:" + src + ")$").test(s.slice(k))) return s.slice(0, k) + rep;
            return s;
          }
          // leftmost match, as long as possible; empty matches are not replaced
          const re = new RegExp(src, op === "//" ? "g" : "");
          return s.replace(re, (m0) => (m0 === "" ? "" : rep.replace(/\$/g, "$$$$")));
        }
        case "^^": case ",,": case "^": case ",": {
          const pat = p.arg ? this.expandPattern(p.arg, io) : "?";
          const re = G.globToRegExp(pat);
          const up = op[0] === "^";
          const conv = (c) => (re.test(c) ? (up ? c.toUpperCase() : c.toLowerCase()) : c);
          if (op.length === 2) return s.split("").map(conv).join("");
          return s ? conv(s[0]) + s.slice(1) : s;
        }
        case ":": {
          const chars = [...G.bytesToUtf8(s)];
          let off = Number(this.arith(this.expandDqText(p.off, io) || "0"));
          if (off < 0) off = Math.max(0, chars.length + off);
          let r = chars.slice(off);
          if (p.len != null) {
            const len = Number(this.arith(this.expandDqText(p.len, io) || "0"));
            if (len < 0) {
              if (chars.length + len < off) throw new ExpErr(p.len.trim() + ": substring expression < 0", 1);
              r = chars.slice(off, chars.length + len);
            } else r = r.slice(0, len);
          }
          return G.utf8ToBytes(r.join(""));
        }
        case "@Q": return s === "" ? "''" : G.quote(s);
        case "@U": return s.toUpperCase();
        case "@u": return s ? s[0].toUpperCase() + s.slice(1) : s;
        case "@L": return s.toLowerCase();
        case "@E": return ansiC(s, false).text;
        case "@P": return s;
        case "@A": return p.name + "=" + G.quote(s);
        case "@a": return (this.attrs[p.name] && this.attrs[p.name].x ? "x" : "");
        case "@K": return G.quote(s);
      }
      return s;
    }
    cmdSubst(src, io) {
      const sink = new BufSink(G.PIPE_CAP, 1, null);
      const fds = io ? io.fds.slice() : [{ data: "", pos: 0 }, null, this.termErr];
      fds[1] = sink;
      if (fds[0] && fds[0].tty) fds[0] = { data: "", pos: 0 };
      let st;
      try {
        st = this.subshell(() => {
          if (/^\s*<\s*\S+\s*$/.test(src)) {
            // $(< file) reads the file
            const f = this.expandStr(src.trim().slice(1).trim(), { fds });
            try { sink.write(this.fs.read(f)); return 0; } catch (e) { if (e instanceof FsError) { fds[2].write(this.prefix() + f + ": " + e.message + "\n"); return 1; } throw e; }
          }
          return this.runSource(src, { fds }, false);
        });
      } catch (e) {
        if (e === SIGPIPE) st = 141; else throw e;
      }
      this._subStatus = st;
      return sink.data.replace(/\n+$/, "");
    }
    procSubst(p, io) {
      if (p.dir === ">") throw new ExpErr("process substitution >(...) is not supported in this sandbox", 1);
      const out = this.cmdSubstRaw(p.src, io);
      this._psubN = (this._psubN || 63);
      const path = "/dev/fd/" + this._psubN--;
      const saveUser = this.fs.user;
      this.fs.user = { name: "root", uid: 0, gid: 0, groups: [0] };
      try { this.fs.write(path, out); this.fs.chmod(path, 0o444); this.fs.chown(path, saveUser.uid, saveUser.gid); } finally { this.fs.user = saveUser; }
      (this._psubFiles || (this._psubFiles = [])).push(path);
      return path;
    }
    cmdSubstRaw(src, io) {
      const sink = new BufSink(G.PIPE_CAP, 1, null);
      const fds = io.fds.slice();
      fds[1] = sink;
      fds[0] = { data: "", pos: 0 };
      try { this.subshell(() => this.runSource(src, { fds }, false)); } catch (e) { if (e !== SIGPIPE) throw e; }
      return sink.data;
    }
    cleanupPsub() {
      if (!this._psubFiles) return;
      const saveUser = this.fs.user;
      this.fs.user = { name: "root", uid: 0, gid: 0, groups: [0] };
      for (const p of this._psubFiles) { try { this.fs.unlink(p); } catch (e) { /* gone */ } }
      this.fs.user = saveUser;
      this._psubFiles = null;
      this._psubN = 63;
    }

    /* ---------- redirections ---------- */
    applyRedirs(redirs, io) {
      const fds = io.fds.slice();
      const fs = this.fs;
      for (const r of redirs) {
        const op = r.op;
        if (r.heredoc) {
          const body = r.heredoc.quoted ? r.heredoc.body : this.expandHeredoc(r.heredoc.body, { fds });
          fds[r.fd] = { data: body, pos: 0 };
          continue;
        }
        if (op === "<<<") {
          fds[r.fd] = { data: this.expandStr(r.target, { fds }) + "\n", pos: 0 };
          continue;
        }
        if ((op === ">&" || op === "<&") && /^([0-9]+-?|-)$/.test(r.target)) {
          if (r.target === "-") { fds[r.fd] = op === "<&" ? { data: "", pos: 0 } : new ClosedSink(); continue; }
          const n = parseInt(r.target, 10);
          if (fds[n] == null) throw new RedirErr(n + ": Bad file descriptor");
          fds[r.fd] = fds[n];
          if (/-$/.test(r.target)) fds[n] = new ClosedSink();
          continue;
        }
        let words = this.expandWords([r.target], { fds });
        if (words.length !== 1 || words[0] === "") {
          if (words.length === 0 || words.length > 1 || r.target.indexOf("$") >= 0) throw new RedirErr(r.target + ": ambiguous redirect");
          throw new RedirErr(": No such file or directory");
        }
        const path = words[0];
        const both = op === "&>" || op === "&>>" || (op === ">&" && r.fd === 1 && r.fdDefault !== false);
        try {
          if (op === "<" || op === "<>") {
            let node;
            try { node = fs.stat(path); } catch (e) {
              if (op === "<>" && e.code === "ENOENT") { fs.write(path, ""); node = fs.stat(path); } else throw e;
            }
            if (node.special === "stdin") { fds[r.fd] = fds[0]; continue; }
            if (node.type === "dir") { fds[r.fd] = { data: "", pos: 0, dirError: path }; continue; }
            fds[r.fd] = { data: fs.readNode(node, { bytes: 65536 }, path), pos: 0 };
            continue;
          }
          const append = op === ">>" || op === "&>>";
          const sink = this.openOut(path, append, fds);
          if (both) { fds[1] = sink; fds[2] = sink; } else fds[r.fd] = sink;
        } catch (e) {
          if (e instanceof FsError) throw new RedirErr(path + ": " + e.message);
          throw e;
        }
      }
      return { fds };
    }
    openOut(path, append, fds) {
      const fs = this.fs;
      let node = null;
      try { node = fs.stat(path); } catch (e) { if (e.code !== "ENOENT") throw e; }
      if (node && node.special) {
        if (node.special === "stdout") return fds[1];
        if (node.special === "stderr") return fds[2];
        if (node.special === "tty") return this.termOut;
        if (node.special === "full") throw new FsError("ENOSPC", path);
        return new NullSink();
      }
      if (node && node.type === "dir") throw new FsError("EISDIR", path);
      if (node && (node.type === "chr" || node.type === "blk" || node.type === "fifo")) return new NullSink();
      if (!node) node = fs.write(path, "");
      else if (!fs._can(node, "w")) throw new FsError("EACCES", path);
      else if (this.opts.noclobber && !append && node.type === "file") throw new RedirErr(path + ": cannot overwrite existing file");
      else if (!append) fs.writeNode(node, "", false);
      return new FileSink(fs, node, 8 * 1024 * 1024);
    }

    /* ---------- simple commands ---------- */
    execSimple(node, io) {
      this.step();
      this._line = node.line || this._line;
      // aliases (interactive shells, plain first word)
      if (node.words.length && this.interactive && !node._aliased) {
        const w0 = node.words[0];
        const al = this.aliases[w0];
        if (al != null && /^[^'"\\$`]+$/.test(w0)) {
          let sub = null;
          try { sub = new Parser(al + " ").parseProgram(); } catch (e) { sub = null; }
          if (sub && sub.items.length === 1 && !sub.items[0].bg && sub.items[0].node.type === "simple") {
            const s = sub.items[0].node;
            const n2 = { type: "simple", assigns: node.assigns.concat(s.assigns), words: s.words.concat(node.words.slice(1)),
              redirs: s.redirs.concat(node.redirs), line: node.line, _aliased: true };
            return this.execSimple(n2, io);
          }
          return this.runSource(al + " " + node.words.slice(1).join(" "), io, false);
        }
      }
      this._subStatus = null;
      let argv;
      const assigns = [];
      try {
        for (const a of node.assigns) assigns.push(this.evalAssign(a, io));
        argv = this.expandWords(node.words, io);
      } catch (e) {
        this.cleanupPsub();
        if (e instanceof ExpErr) {
          io.fds[2].write(this.prefix(node.line) + e.msg + "\n");
          if (e.fatal || !this.interactive) throw new ExitSig(e.status);
          return e.status;
        }
        throw e;
      }
      try {
        if (!argv.length) {
          // assignments only (and maybe redirections)
          if (node.redirs.length) {
            try { this.applyRedirs(node.redirs, io); } catch (e) {
              if (e instanceof RedirErr) { io.fds[2].write(this.prefix(node.line) + e.msg + "\n"); return 1; }
              throw e;
            }
          }
          for (const a of assigns) {
            try { this.doAssign(a); } catch (e) {
              if (e instanceof ExpErr) {
                io.fds[2].write(this.prefix(node.line) + e.msg + "\n");
                if (!this.interactive) throw new ExitSig(e.status);
                return 1;
              }
              throw e;
            }
            if (this.opts.xtrace) io.fds[2].write((this.vars.PS4 || "+ ") + a.name + "=" + xq(Array.isArray(a.value) ? "(" + a.value.join(" ") + ")" : a.value) + "\n");
          }
          return this._subStatus != null ? this._subStatus : 0;
        }
        let io2 = io;
        if (node.redirs.length) {
          try { io2 = this.applyRedirs(node.redirs, io); } catch (e) {
            if (e instanceof RedirErr) { io.fds[2].write(this.prefix(node.line) + e.msg + "\n"); return 1; }
            if (e instanceof ExpErr) { io.fds[2].write(this.prefix(node.line) + e.msg + "\n"); return 1; }
            throw e;
          }
        }
        if (this.opts.xtrace) io.fds[2].write((this.vars.PS4 || "+ ") + argv.map(xq).join(" ") + "\n");
        return this.invoke(argv, io2, assigns, node);
      } finally {
        this.cleanupPsub();
      }
    }
    evalAssign(word, io) {
      const m = ASSIGN_RE.exec(word);
      const name = m[1];
      const index = m[2] ? m[2].slice(1, -1) : null;
      const append = m[3] === "+";
      const rhs = word.slice(m[0].length);
      if (rhs[0] === "(" && rhs[rhs.length - 1] === ")" && index == null) {
        // array assignment: name=(a b [3]=c)
        const inner = rhs.slice(1, -1);
        const lx = new Lexer(inner);
        const words = [];
        for (;;) {
          const t = lx.next();
          if (t.t === "EOF") break;
          if (t.t === "NL") continue;
          if (t.t !== "W") throw new ExpErr("syntax error near unexpected token `" + t.v + "'", 1);
          words.push(t.v);
        }
        const arr = [];
        const map = this.vars[name] instanceof Map || (this.attrs[name] && this.attrs[name].A) ? new Map() : null;
        let k = 0;
        for (const w of words) {
          const km = /^\[([^\]]*)\]=([\s\S]*)$/.exec(w);
          if (km) {
            const v = this.expandStr(km[2], io, true);
            if (map) map.set(this.expandStr(km[1], io), v);
            else { k = Number(this.arith(this.expandDqText(km[1], io))); arr[k++] = v; }
          } else {
            for (const v of this.expandWords([w], io)) { if (map) map.set(String(k++), v); else arr[k++] = v; }
          }
        }
        return { name, value: map || arr, append };
      }
      const value = this.expandStr(rhs, io, true);
      return { name, index, value, append };
    }
    doAssign(a) {
      if (a.index != null) {
        const arr = this.vars[a.name];
        if (arr instanceof Map) { this.setVar(a.name, a.value, { index: this.expandStr(a.index, null) }); return; }
        const i = Number(this.arith(this.expandDqText(a.index, null) || "0"));
        if (a.append) { const cur = Array.isArray(arr) ? arr[i] : i === 0 ? arr : undefined; this.setVar(a.name, (cur || "") + a.value, { index: i }); return; }
        this.setVar(a.name, a.value, { index: i });
        return;
      }
      if (a.value instanceof Map) { if (this.attrs[a.name] && this.attrs[a.name].r) throw new ExpErr(a.name + ": readonly variable", 1); this.vars[a.name] = a.value; return; }
      this.setVar(a.name, a.value, { append: a.append });
    }
    // command lookup: {kind, def, path, node, fn}
    lookup(name, noFunc) {
      if (name.indexOf("/") >= 0) return { kind: "file", path: name };
      if (!noFunc && this.funcs[name]) return { kind: "function", fn: this.funcs[name] };
      if (G.builtins[name] && !(this.disabled && this.disabled[name])) return { kind: "builtin", def: G.builtins[name] };
      const PATH = this.vars.PATH == null ? "" : this.vars.PATH;
      let denied = null;
      for (const dir of PATH.split(":")) {
        const p = (dir === "" ? "." : dir) + "/" + name;
        let node;
        try { node = this.fs.stat(p); } catch (e) { continue; }
        if (node.type !== "file") continue;
        if (!this.fs._can(node, "x")) { denied = denied || p; continue; }
        const stub = stubName(node);
        if (stub && (G.programs[stub] || G.builtins[stub])) return { kind: "program", def: G.programs[stub] || G.builtins[stub], path: canon(dir, name) };
        return { kind: "file", path: canon(dir, name), node };
      }
      if (G.programs[name] && !this.fs.lexists("/usr/bin/" + name) && PATH.split(":").indexOf("/usr/bin") >= 0) {
        return { kind: "program", def: G.programs[name], path: "/usr/bin/" + name };
      }
      if (denied) return { kind: "denied", path: denied };
      return { kind: "missing" };
    }
    invoke(argv, io, assigns, node) {
      const name = argv[0];
      const line = node ? node.line : this._line;
      const entry = this.traceStart(argv, io);
      let st;
      try {
        st = this.invokeInner(argv, io, assigns || [], entry, line);
      } catch (e) {
        if (entry) { entry.status = e === SIGPIPE ? 141 : e instanceof ExitSig ? e.status : 1; }
        throw e;
      }
      if (entry) entry.status = st;
      void name;
      return st;
    }
    traceStart(argv, io) {
      if (!this._trace || this._depth > 1 && false) return null;
      // commands inside a script (./configure runs thousands) stop at 4000,
      // so the ones typed on the line itself (make, ./greet) still get traced
      if (this._trace.length >= (this._depth > 1 ? 4000 : 5000)) return null;
      const src = io.fds[0];
      const e = {
        cmd: argv[0], argv: argv.slice(), stdin: src && !src.tty ? capStr(src.data.slice(src.pos)) : "",
        stdout: "", stderr: "", status: 0, pipelineIndex: this._pipeIdx, stageIndex: this._stageIdx,
      };
      this._trace.push(e);
      return e;
    }
    invokeInner(argv, io, assigns, entry, line) {
      const name = argv[0];
      const r = this.lookup(name);
      const errw = (s) => io.fds[2].write(s);
      if (r.kind === "missing") {
        for (const a of assigns) void a;
        if (name.indexOf("/") < 0) {
          let msg = this.prefix(line) + name + ": command not found\n";
          if (G.knownButMissing.has(name)) {
            msg += G.missingNotes[name] || ("(" + name + " is a real GNU program, but this sandbox does not include it. Try it on a GNU/Linux system.)\n");
          }
          if (this.vars.PATH === undefined || this.vars.PATH === "") msg = this.prefix(line) + name + ": No such file or directory\n";
          errw(msg);
        }
        if (entry) entry.stderr = "command not found";
        return 127;
      }
      if (r.kind === "denied") { errw(this.prefix(line) + r.path + ": Permission denied\n"); return 126; }
      if (r.kind === "function") return this.withTempAssigns(assigns, false, () => this.callFunction(r.fn, argv, io));
      if (r.kind === "builtin") return this.withTempAssigns(assigns, false, () => this.runDef(r.def, argv, io, null, entry, true));
      if (r.kind === "program") return this.runDef(r.def, argv, io, assigns, entry, false);
      // a path
      return this.execPath(r.path, argv, io, assigns, entry, line);
    }
    withTempAssigns(assigns, keep, fn) {
      if (!assigns.length) return fn();
      const saved = assigns.map((a) => ({ name: a.name, had: a.name in this.vars, v: this.vars[a.name], attr: this.attrs[a.name] }));
      for (const a of assigns) { this.doAssign(a); this.attr(a.name).x = true; }
      try { return fn(); } finally {
        if (!keep) for (const s of saved.reverse()) {
          if (s.had) this.vars[s.name] = s.v; else delete this.vars[s.name];
          if (s.attr) this.attrs[s.name] = s.attr; else delete this.attrs[s.name];
        }
      }
    }
    makeCtx(def, argv, io, assigns, entry, builtin) {
      const sh = this;
      const fs = this.fs;
      const src = io.fds[0];
      const env = this.env;
      if (assigns) for (const a of assigns) env[a.name] = Array.isArray(a.value) ? a.value.join(" ") : String(a.value);
      const out = io.fds[1], err = io.fds[2];
      let calls = 0;
      const guard = () => {
        // a command looping on output must still stop when time runs out
        if ((++calls & 4095) === 0 && sh._t0 && Date.now() - sh._t0 > G.MAX_MS) throw new LimitSig("sandbox: stopped after " + G.MAX_MS / 1000 + " seconds");
      };
      const ctx = {
        argv, args: argv.slice(1), name: argv[0], fs, env, sh, io, user: this.user, builtin,
        tty: !!(out && out.tty), cols: this.cols, cwd: fs.cwd, def,
        stdinTTY: !!(src && src.tty),
        now: () => sh.clock.t,
        out: (s) => {
          if (s == null || s === "") return;
          s = String(s);
          guard();
          if (entry && entry.stdout.length < G.TRACE_CAP) entry.stdout = capStr(entry.stdout + s);
          out.write(s);
        },
        err: (s) => {
          if (s == null || s === "") return;
          s = String(s);
          guard();
          if (entry && entry.stderr.length < G.TRACE_CAP) entry.stderr = capStr(entry.stderr + s);
          err.write(s);
        },
        getopt: (spec) => {
          const r = G.getopt(ctx.args, spec);
          if (r.error) r.message = ctx.name + ": " + r.error;
          return r;
        },
        usage: (msg, status) => {
          if (msg) ctx.err(ctx.name + ": " + msg + "\n");
          ctx.err("Try '" + ctx.name + " --help' for more information.\n");
          return status == null ? 1 : status;
        },
        fail: (e, path) => {
          if (!(e instanceof FsError)) throw e;
          ctx.err(ctx.name + ": " + (path != null ? path : e.path) + ": " + e.message + "\n");
          return 1;
        },
        sleep: (ms) => { sh.clock.t += Math.max(0, ms | 0); },
      };
      let consumed = false;
      Object.defineProperty(ctx, "stdin", {
        enumerable: true,
        get() {
          if (!src || src.tty) return "";
          const d = consumed ? "" : src.data.slice(src.pos);
          if (!consumed) { src.pos = src.data.length; consumed = true; ctx._stdinData = d; return d; }
          return ctx._stdinData;
        },
      });
      // read one line from stdin (for the read builtin; advances the shared source)
      ctx.readLine = (delim) => {
        if (!src || src.tty) return null;
        if (src.pos >= src.data.length) return null;
        const d = delim == null ? "\n" : delim;
        let k = d === "" ? src.data.indexOf("\0", src.pos) : src.data.indexOf(d, src.pos);
        if (k < 0) { const s = src.data.slice(src.pos); src.pos = src.data.length; return { text: s, eof: true }; }
        const s = src.data.slice(src.pos, k);
        src.pos = k + (d === "" ? 1 : d.length);
        return { text: s, eof: false };
      };
      ctx.readChars = (n) => {
        if (!src || src.tty || src.pos >= src.data.length) return null;
        const s = src.data.slice(src.pos, src.pos + n);
        src.pos += s.length;
        return s;
      };
      return ctx;
    }
    runDef(def, argv, io, assigns, entry, builtin) {
      const ctx = this.makeCtx(def, argv, io, assigns, entry, builtin);
      const fs = this.fs;
      const prevIo = fs._io;
      fs._io = { stdin: () => ctx.stdin, out: ctx.out, err: ctx.err, tty: (s) => this.termOut.write(s) };
      if (io.fds[0] && io.fds[0].dirError && !builtin) {
        ctx.err(ctx.name + ": -: Is a directory\n");
        fs._io = prevIo;
        return 1;
      }
      try {
        if (!builtin && !def.ownHelp) {
          // programs that run another command (env, nice, xargs...) stop parsing their own options
          // at the first operand, so `env false --help` asks false, not env, for help
          const stopAtOperand = /^(env|nice|nohup|timeout|stdbuf|chroot|runcon|xargs|time|watch|parallel|sudo|su|setsid|flock|ionice|taskset|find)$/.test(def.name || ctx.name);
          const lim = stopAtOperand ? ctx.args.findIndex((a) => a === "-" || !/^-/.test(a)) : -1;
          const scan = lim >= 0 ? ctx.args.slice(0, lim) : ctx.args;
          const k = scan.findIndex((a) => a === "--help" || a === "--version" || a === "--");
          if (k >= 0 && ctx.args[k] === "--help") { ctx.out(G.helpText(ctx.name, def)); return 0; }
          if (k >= 0 && ctx.args[k] === "--version") { ctx.out(G.versionText(ctx.name, def)); return 0; }
        }
        // bash: a builtin whose first argument is --help prints `help NAME` and returns 2
        // (echo, test, [, true, false and : do not; man/info/clear are not bash builtins)
        if (builtin && ctx.args[0] === "--help" && G.builtins.help && G.builtins[ctx.name] === def &&
            !/^(echo|test|\[|true|false|:|man|info|clear)$/.test(ctx.name)) {
          G.builtins.help.fn(Object.assign({}, ctx, { name: "help", argv: ["help", ctx.name], args: [ctx.name] }));
          return 2;
        }
        const st = def.fn(ctx);
        return normStatus(st);
      } catch (e) {
        if (e === SIGPIPE || e instanceof ExitSig || e instanceof LimitSig || e instanceof LoopSig || e instanceof ReturnSig) throw e;
        if (e instanceof FsError) { ctx.err(ctx.name + ": " + (e.path || "") + (e.path ? ": " : "") + e.message + "\n"); return 1; }
        if (e instanceof ExpErr) { ctx.err(this.prefix() + e.msg + "\n"); return e.status; }
        if (e instanceof RangeError) { ctx.err(ctx.name + ": sandbox: too much recursion\n"); return 1; }
        ctx.err(ctx.name + ": sandbox error: " + (e && e.message ? e.message : String(e)) + "\n");
        return 1;
      } finally {
        fs._io = prevIo;
      }
    }
    callFunction(fn, argv, io) {
      if (this._funcDepth >= 200) throw new ExpErr(argv[0] + ": maximum function nesting level exceeded (200)", 1);
      const savedPos = this.pos;
      const frame = { name: argv[0], saved: new Map() };
      this.pos = argv.slice(1);
      this.frames.push(frame);
      this._funcDepth++;
      let st;
      try {
        st = this.exec(fn.body, io);
      } catch (e) {
        if (e instanceof ReturnSig) st = e.status;
        else throw e;
      } finally {
        this._funcDepth--;
        this.frames.pop();
        this.pos = savedPos;
        for (const [name, s] of frame.saved) {
          if (s.had) this.vars[name] = s.v; else delete this.vars[name];
          if (s.attr) this.attrs[name] = s.attr; else delete this.attrs[name];
        }
      }
      return st;
    }
    declareLocal(name) {
      const f = this.frames[this.frames.length - 1];
      if (!f.saved.has(name)) {
        f.saved.set(name, { had: name in this.vars, v: this.vars[name], attr: this.attrs[name] ? Object.assign({}, this.attrs[name]) : null });
      }
    }
    execPath(path, argv, io, assigns, entry, line) {
      const fs = this.fs;
      const errw = (s) => io.fds[2].write(this.prefix(line) + s + "\n");
      let node;
      try { node = fs.stat(path); } catch (e) {
        if (e instanceof FsError) { errw(path + ": " + e.message); return e.code === "ENOENT" || e.code === "ENOTDIR" ? 127 : 126; }
        throw e;
      }
      if (node.type === "dir") { errw(path + ": Is a directory"); return 126; }
      if (!fs._can(node, "x")) { errw(path + ": Permission denied"); return 126; }
      const stub = stubName(node);
      if (stub) {
        const def = G.programs[stub] || G.builtins[stub];
        if (stub === "bash" || stub === "sh") return this.runBash(argv, io, assigns, entry);
        if (def) return this.runDef(def, argv, io, assigns, entry, false);
      }
      const data = node.data || "";
      if (data.startsWith("\x7fELF")) {
        if (G.binfmt.elf) {
          const ctx = this.makeCtx({ name: argv[0] }, argv, io, assigns, entry, false);
          try { return normStatus(G.binfmt.elf(ctx, node)); } catch (e) {
            if (e === SIGPIPE || e instanceof LimitSig) throw e;
            ctx.err(argv[0] + ": " + (e && e.message ? e.message : String(e)) + "\n");
            return 1;
          }
        }
        errw(path + ": cannot execute binary file: Exec format error");
        return 126;
      }
      if (!fs._can(node, "r")) { errw(path + ": Permission denied"); return 126; }
      if (data.startsWith("#!")) {
        const first = data.slice(2).split("\n")[0].trim();
        const parts = first.split(/\s+/).filter(Boolean);
        let interp = parts[0] || "";
        let iargs = parts.slice(1);
        if (/(^|\/)env$/.test(interp) && iargs.length) { interp = iargs[0]; iargs = iargs.slice(1); if (iargs[0] === "-S") iargs = iargs.slice(1); }
        const base = interp.split("/").pop();
        if (base === "bash" || base === "sh") return this.runScript(path, data, argv, io, assigns);
        const def = G.programs[base] || (G.builtins[base] && !/^(cd|exit|return|source|\.)$/.test(base) ? G.builtins[base] : null);
        if (def && (interp.indexOf("/") < 0 || fs.exists(interp) || /(^|\/)env$/.test(parts[0]))) {
          return this.runDef(def, [base].concat(iargs, [path], argv.slice(1)), io, assigns, entry, false);
        }
        errw(path + ": " + interp + ": bad interpreter: No such file or directory");
        return 126;
      }
      return this.runScript(path, data, argv, io, assigns);
    }
    // run text as a script in a child shell (new process: exported vars only)
    runScript(path, text, argv, io, assigns) {
      return this.subshell(() => {
        const keep = Object.create(null), keepA = Object.create(null);
        for (const k in this.vars) if (this.attrs[k] && this.attrs[k].x) { keep[k] = this.vars[k]; keepA[k] = this.attrs[k]; }
        for (const k of ["PS4", "IFS", "BASH", "BASH_VERSION", "OPTIND", "MACHTYPE", "OSTYPE", "HOSTTYPE"]) if (this.vars[k] != null) keep[k] = this.vars[k];
        this.vars = keep;
        this.attrs = keepA;
        for (const a of assigns || []) { this.doAssign(a); this.attr(a.name).x = true; }
        this.funcs = Object.create(null);
        this.aliases = Object.create(null);
        this.frames = [];
        this._funcDepth = 0;
        this._condDepth = 0;
        this.opts = { errexit: false, xtrace: false, pipefail: false, nounset: false, noglob: false, noclobber: false };
        this.interactive = false;
        this.scriptName = path;
        this.argv0 = path;
        this.pos = argv.slice(1);
        this.vars.SHLVL = String((+this.vars.SHLVL || 1) + 1);
        this.traps = {};
        this._loopDepth = 0;
        this._depth++;
        try { return this.withExitTrap(io, () => this.runSource(text, io, false)); } finally { this._depth--; }
      });
    }
    withExitTrap(io, fn) {
      let st;
      try { st = fn(); } catch (e) {
        if (!(e instanceof ExitSig) || !this.traps || !this.traps.EXIT) throw e;
        st = e.status;
      }
      if (this.traps && this.traps.EXIT) {
        const act = this.traps.EXIT;
        delete this.traps.EXIT;
        this.lastStatus = st;
        try { this.runSource(act, io, false); } catch (e) { if (!(e instanceof ExitSig)) throw e; return e.status; }
      }
      return st;
    }
    // `bash -c 'cmds' name args`, `bash script args`, `bash` (reads stdin)
    runBash(argv, io, assigns, entry) {
      const args = argv.slice(1);
      let i = 0, cmd = null, xopts = [];
      while (i < args.length && /^[-+]/.test(args[i]) && args[i] !== "-" && args[i] !== "--") {
        const a = args[i];
        if (a === "-c") { cmd = args[i + 1]; i += 2; break; }
        if (a === "--version") {
          io.fds[1].write("GNU bash, version " + G.pkgVersions.bash + " (x86_64-redhat-linux-gnu)\n" +
            "Copyright (C) 2025 Free Software Foundation, Inc.\n" +
            "License GPLv3+: GNU GPL version 3 or later <http://gnu.org/licenses/gpl.html>\n\n" +
            "This is free software; you are free to change and redistribute it.\n" +
            "There is NO WARRANTY, to the extent permitted by law.\n");
          return 0;
        }
        if (a === "--help") {
          io.fds[1].write("GNU bash, version " + G.pkgVersions.bash + "-(x86_64-redhat-linux-gnu)\n" +
            "Usage:\tbash [GNU long option] [option] ...\n\tbash [GNU long option] [option] script-file ...\n" +
            "GNU long options:\n" +
            ["debug", "debugger", "dump-po-strings", "dump-strings", "help", "init-file", "login", "noediting",
              "noprofile", "norc", "posix", "pretty-print", "rcfile", "rpm-requires", "restricted", "verbose",
              "version"].map((o) => "\t--" + o + "\n").join("") +
            "Shell options:\n\t-ilrsD or -c command or -O shopt_option\t\t(invocation only)\n" +
            "\t-abefhkmnptuvxBCEHPT or -o option\n" +
            "Type `bash -c \"help set\"' for more information about shell options.\n" +
            "Type `bash -c help' for more information about shell builtin commands.\n" +
            "Use the `bashbug' command to report bugs.\n\n" +
            "bash home page: <http://www.gnu.org/software/bash>\n" +
            "General help using GNU software: <http://www.gnu.org/gethelp/>\n");
          return 0;
        }
        if (/^-[exuv]+$/.test(a)) xopts.push(a);
        i++;
      }
      if (args[i] === "--") i++;
      if (cmd != null) {
        if (cmd === undefined) { io.fds[2].write("bash: -c: option requires an argument\n"); return 2; }
        const rest = args.slice(i);
        return this.subshell(() => {
          this.interactive = false;
          this.scriptName = null;
          this.argv0 = rest.length ? rest[0] : "bash";
          this.pos = rest.slice(1);
          this.funcs = Object.create(null);
          if (xopts.join("").indexOf("x") >= 0) this.opts.xtrace = true;
          if (xopts.join("").indexOf("e") >= 0) this.opts.errexit = true;
          this.traps = {};
          this._loopDepth = 0;
          this._depth++;
          try { return this.withExitTrap(io, () => this.runSource(cmd, io, false)); } finally { this._depth--; }
        });
      }
      if (i < args.length) {
        const path = args[i];
        let text;
        try { text = this.fs.read(path); } catch (e) {
          if (e instanceof FsError) { io.fds[2].write("bash: " + path + ": " + e.message + "\n"); return 127; }
          throw e;
        }
        return this.runScript(path, text, [path].concat(args.slice(i + 1)), io, assigns);
      }
      const src = io.fds[0];
      const text = src && !src.tty ? src.data.slice(src.pos) : "";
      if (src && !src.tty) src.pos = src.data.length;
      return this.runScript("bash", text, ["bash"], { fds: [{ data: "", pos: 0 }, io.fds[1], io.fds[2]] }, assigns);
    }

    /* ---------- tab completion ---------- */
    complete(line) {
      try { return complete(this, String(line == null ? "" : line)); } catch (e) { return { candidates: [], replaceFrom: String(line || "").length }; }
    }
    explain(line) { return G.explain(line, this); }
  }

  class RedirErr { constructor(msg) { this.msg = msg; } }
  function isListParam(p) { return !p.length && (p.name === "@" || p.name === "*" || p.index === "@" || p.index === "*" || p.prefixNames != null || p.keysOf != null); }
  function normStatus(st) {
    if (st == null || st === true) return 0;
    if (st === false) return 1;
    st = Number(st);
    if (!isFinite(st)) return 1;
    return ((st % 256) + 256) % 256;
  }
  function capStr(s) { return s.length > G.TRACE_CAP ? s.slice(0, G.TRACE_CAP) : s; }
  function stubName(node) {
    const d = node.data;
    if (!d || d.charCodeAt(0) !== 0x7f) return null;
    const m = /^\x7fELF\x02\x01\x01\x00GNUSH:([^\n]+)\n/.exec(d);
    return m ? m[1] : null;
  }
  function canon(dir, name) { return (dir === "" ? "." : dir.replace(/\/+$/, "")) + "/" + name; }
  function xq(s) {
    s = String(s);
    if (s === "") return "''";
    return /^[A-Za-z0-9_@%+=:,./-]+$/.test(s) ? s : "'" + s.replace(/'/g, "'\\''") + "'";
  }
  function jobLine(j, mark) {
    const st = j.status === 0 ? "Done" : "Exit " + j.status;
    return "[" + j.id + "]" + mark + "  " + (st + " ".repeat(24)).slice(0, 24) + j.cmd + "\n";
  }
  function intCmp(op, x, y) {
    switch (op) {
      case "-eq": return x === y;
      case "-ne": return x !== y;
      case "-lt": return x < y;
      case "-le": return x <= y;
      case "-gt": return x > y;
      default: return x >= y;
    }
  }
  function binop(op, a, b) {
    switch (op) {
      case "+": return I64(a + b);
      case "-": return I64(a - b);
      case "*": return I64(a * b);
      case "/": if (b === 0n) throw { arith: "division by 0", tok: String(b) }; return I64(a / b);
      case "%": if (b === 0n) throw { arith: "division by 0", tok: String(b) }; return I64(a % b);
      case "**": if (b < 0n) throw { arith: "exponent less than 0", tok: String(b) }; return I64(b > 4096n ? (a === 0n || a === 1n ? a : a === -1n ? (b % 2n ? -1n : 1n) : 0n) : a ** b);
      case "<<": return I64(a << (b & 63n));
      case ">>": return I64(a >> (b & 63n));
      case "&": return I64(a & b);
      case "|": return I64(a | b);
      case "^": return I64(a ^ b);
      case "<": return a < b ? 1n : 0n;
      case ">": return a > b ? 1n : 0n;
      case "<=": return a <= b ? 1n : 0n;
      case ">=": return a >= b ? 1n : 0n;
      case "==": return a === b ? 1n : 0n;
      case "!=": return a !== b ? 1n : 0n;
    }
    throw { arith: "syntax error: invalid arithmetic operator", tok: op };
  }
  G.Shell = Shell;

  /* ---------------------------------------------------------------- */
  /* Registry                                                           */
  /* ---------------------------------------------------------------- */
  G.register = (name, def) => {
    if (!name || !def || typeof def.fn !== "function") return;
    def.name = def.name || name;
    def.flags = def.flags || {};
    if (def.builtin === true || (def.pkg === "bash" && def.builtin !== false)) {
      def.builtin = true;
      G.builtins[name] = def;
      if (!G.programs[name]) G.commands[name] = def;
    } else {
      G.programs[name] = def;
      G.commands[name] = def;
    }
  };

  /* ---------------------------------------------------------------- */
  /* getopt                                                             */
  /* ---------------------------------------------------------------- */
  G.getopt = (args, spec) => {
    spec = spec || {};
    const shortSpec = {};
    const s = spec.short || "";
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (c === ":") continue;
      let k = 0;
      if (s[i + 1] === ":") { k = 1; if (s[i + 2] === ":") k = 2; }
      shortSpec[c] = k;
    }
    const longSpec = {};
    for (const [lname, v] of Object.entries(spec.long || {})) {
      const m = /^([^:]*)(:{0,2})$/.exec(String(v));
      const key = m[1] || lname;
      let arg = m[2].length;
      if (!m[2] && key.length === 1 && shortSpec[key] != null) arg = shortSpec[key];
      longSpec[lname] = { key, arg };
    }
    const opts = {}, lists = {}, order = [], rest = [];
    const set = (key, val) => {
      if (val === undefined) opts[key] = opts[key] ? (opts[key] === true ? 2 : opts[key] + 1) : true;
      else { opts[key] = val; (lists[key] || (lists[key] = [])).push(val); }
      order.push([key, val === undefined ? true : val]);
    };
    const permute = spec.permute !== false;
    let i = 0;
    for (; i < args.length; i++) {
      const a = args[i];
      if (a === "--") { i++; break; }
      if (a.startsWith("--")) {
        const eq = a.indexOf("=");
        const nm = eq >= 0 ? a.slice(2, eq) : a.slice(2);
        let hit = longSpec[nm] ? nm : null;
        if (!hit) {
          const cands = Object.keys(longSpec).filter((k) => k.startsWith(nm));
          const keys = new Set(cands.map((k) => longSpec[k].key + "/" + longSpec[k].arg));
          if (cands.length === 1 || (cands.length > 1 && keys.size === 1)) hit = cands[0];
          else if (cands.length > 1) {
            return { opts, rest, lists, order, error: "option '" + a.split("=")[0] + "' is ambiguous; possibilities:" + cands.map((c) => " '--" + c + "'").join("") };
          } else return { opts, rest, lists, order, error: "unrecognized option '" + a + "'" };
        }
        const L = longSpec[hit];
        if (L.arg === 0) {
          if (eq >= 0) return { opts, rest, lists, order, error: "option '--" + hit + "' doesn't allow an argument" };
          set(L.key);
        } else if (L.arg === 1) {
          if (eq >= 0) set(L.key, a.slice(eq + 1));
          else if (i + 1 < args.length) set(L.key, args[++i]);
          else return { opts, rest, lists, order, error: "option '--" + hit + "' requires an argument" };
        } else set(L.key, eq >= 0 ? a.slice(eq + 1) : "");
        continue;
      }
      if (a.length > 1 && a[0] === "-") {
        for (let j = 1; j < a.length; j++) {
          const c = a[j];
          const k = shortSpec[c];
          if (k == null) return { opts, rest, lists, order, error: "invalid option -- '" + c + "'" };
          if (k === 0) { set(c); continue; }
          const tail = a.slice(j + 1);
          if (tail) set(c, tail);
          else if (k === 2) set(c, "");
          else if (i + 1 < args.length) set(c, args[++i]);
          else return { opts, rest, lists, order, error: "option requires an argument -- '" + c + "'" };
          break;
        }
        continue;
      }
      rest.push(a);
      if (!permute) { i++; break; }
    }
    for (; i < args.length; i++) rest.push(args[i]);
    return { opts, rest, lists, order, error: null };
  };
  G.usageError = (ctx, msg, status) => {
    if (msg) ctx.err(ctx.name + ": " + msg + "\n");
    ctx.err("Try '" + ctx.name + " --help' for more information.\n");
    return status == null ? 1 : status;
  };

  /* ---------------------------------------------------------------- */
  /* test / [                                                           */
  /* ---------------------------------------------------------------- */
  const T_UNARY = new Set(["-b", "-c", "-d", "-e", "-f", "-g", "-h", "-k", "-L", "-p", "-r", "-s", "-S", "-t", "-u", "-w", "-x",
    "-O", "-G", "-N", "-z", "-n", "-v", "-o", "-a", "-R"]);
  const T_BINARY = new Set(["=", "==", "!=", "<", ">", "-eq", "-ne", "-lt", "-le", "-gt", "-ge", "-nt", "-ot", "-ef"]);
  class TestErr { constructor(msg) { this.msg = msg; } }
  function testUnary(op, a, sh, io) {
    const fs = sh.fs;
    const st = (follow) => { try { return follow === false ? fs.lstat(a) : fs.stat(a); } catch (e) { return null; } };
    let n;
    switch (op) {
      case "-z": return a === "";
      case "-n": return a !== "";
      case "-e": case "-a": return !!st();
      case "-f": return !!((n = st()) && n.type === "file");
      case "-d": return !!((n = st()) && n.type === "dir");
      case "-h": case "-L": return !!((n = st(false)) && n.type === "symlink");
      case "-b": return !!((n = st()) && n.type === "blk");
      case "-c": return !!((n = st()) && n.type === "chr");
      case "-p": return !!((n = st()) && n.type === "fifo");
      case "-S": return !!((n = st()) && n.type === "sock");
      case "-s": return !!((n = st()) && (n.type === "dir" ? true : n.size > 0));
      case "-r": return fs.access(a, "r");
      case "-w": return fs.access(a, "w");
      case "-x": return fs.access(a, "x");
      case "-u": return !!((n = st()) && n.mode & 0o4000);
      case "-g": return !!((n = st()) && n.mode & 0o2000);
      case "-k": return !!((n = st()) && n.mode & 0o1000);
      case "-O": return !!((n = st()) && n.uid === sh.user.uid);
      case "-G": return !!((n = st()) && n.gid === sh.user.gid);
      case "-N": return !!((n = st()) && n.mtime > n.atime);
      case "-t": {
        const fd = parseInt(a, 10);
        const f = io && io.fds[fd];
        return !!(f && f.tty);
      }
      case "-v": {
        const m = /^([A-Za-z_][A-Za-z0-9_]*)(?:\[(.*)\])?$/.exec(a);
        if (!m) return false;
        if (m[2] != null) { const v = sh.vars[m[1]]; return Array.isArray(v) ? v[+m[2]] !== undefined : v instanceof Map ? v.has(m[2]) : m[2] === "0" && v != null; }
        return sh.isSet(a);
      }
      case "-R": return false;
      case "-o": return !!sh.opts[a];
    }
    return false;
  }
  function toInt(s) {
    const t = String(s).trim();
    if (!/^[+-]?[0-9]+$/.test(t)) throw new TestErr(s + ": integer expected");
    return BigInt(t);
  }
  function testFileBinary(op, a, b, fs) {
    const st = (p) => { try { return fs.stat(p); } catch (e) { return null; } };
    const x = st(a), y = st(b);
    if (op === "-nt") return !!x && (!y || x.mtime > y.mtime);
    if (op === "-ot") return !!y && (!x || x.mtime < y.mtime);
    if (op === "-ef") return !!x && x === y;
    return false;
  }
  function testBinary(a, op, b, sh) {
    switch (op) {
      case "=": case "==": return a === b;
      case "!=": return a !== b;
      case "<": return a < b;
      case ">": return a > b;
      case "-eq": case "-ne": case "-lt": case "-le": case "-gt": case "-ge": return intCmp(op, toInt(a), toInt(b));
      default: return testFileBinary(op, a, b, sh.fs);
    }
  }
  function testCore(a, sh, io) {
    const n = a.length;
    if (n === 0) return false;
    if (n === 1) return a[0] !== "";
    if (n === 2) {
      if (a[0] === "!") return a[1] === "";
      if (T_UNARY.has(a[0])) return testUnary(a[0], a[1], sh, io);
      throw new TestErr(a[0] + ": unary operator expected");
    }
    if (n === 3) {
      if (T_BINARY.has(a[1])) return testBinary(a[0], a[1], a[2], sh);
      if (a[1] === "-a") return a[0] !== "" && a[2] !== "";
      if (a[1] === "-o") return a[0] !== "" || a[2] !== "";
      if (a[0] === "!") return !testCore([a[1], a[2]], sh, io);
      if (a[0] === "(" && a[2] === ")") return a[1] !== "";
      throw new TestErr(a[1] + ": binary operator expected");
    }
    if (n === 4) {
      if (a[0] === "!") return !testCore(a.slice(1), sh, io);
      if (a[0] === "(" && a[3] === ")") return testCore([a[1], a[2]], sh, io);
    }
    let p = 0;
    const orE = () => { let l = andE(); while (a[p] === "-o") { p++; const r = andE(); l = l || r; } return l; };
    const andE = () => { let l = notE(); while (a[p] === "-a") { p++; const r = notE(); l = l && r; } return l; };
    const notE = () => { if (a[p] === "!") { p++; return !notE(); } return prim(); };
    const prim = () => {
      if (p >= n) throw new TestErr("argument expected");
      if (a[p] === "(") {
        p++;
        const v = orE();
        if (a[p] !== ")") throw new TestErr("`)' expected");
        p++;
        return v;
      }
      if (p + 2 < n + 0 && T_BINARY.has(a[p + 1])) { const v = testBinary(a[p], a[p + 1], a[p + 2], sh); p += 3; return v; }
      if (T_UNARY.has(a[p]) && p + 1 < n) { const v = testUnary(a[p], a[p + 1], sh, io); p += 2; return v; }
      return a[p++] !== "";
    };
    const v = orE();
    if (p < n) throw new TestErr("too many arguments");
    return v;
  }
  G.testEval = (args, ctx) => {
    let a = args.slice();
    const name = ctx && ctx.name ? ctx.name : "test";
    const sh = ctx && ctx.sh;
    const pre = sh ? sh.prefix() : "";
    if (name === "[") {
      if (a[a.length - 1] !== "]") { ctx.err(pre + "[: missing `]'\n"); return 2; }
      a.pop();
    }
    try {
      return testCore(a, sh, ctx && ctx.io) ? 0 : 1;
    } catch (e) {
      if (e instanceof TestErr) { if (ctx) ctx.err(pre + name + ": " + e.msg + "\n"); return 2; }
      throw e;
    }
  };

  /* ---------------------------------------------------------------- */
  /* printf                                                             */
  /* ---------------------------------------------------------------- */
  function cEsc(s, i) {
    // one backslash escape in a printf format at s[i] === "\\" -> {text, len, stop}
    const n = s[i + 1];
    if (n == null) return { text: "\\", len: 1 };
    if (ANSI_SIMPLE[n] != null && n !== "?") return { text: ANSI_SIMPLE[n], len: 2 };
    if (n === "c") return { text: "", len: 2, stop: true };
    let m;
    if (n === "x" && (m = /^[0-9a-fA-F]{1,2}/.exec(s.slice(i + 2)))) return { text: String.fromCharCode(parseInt(m[0], 16)), len: 2 + m[0].length };
    if ((n === "u" || n === "U") && (m = (n === "u" ? /^[0-9a-fA-F]{1,4}/ : /^[0-9a-fA-F]{1,8}/).exec(s.slice(i + 2))))
      return { text: String.fromCodePoint(Math.min(parseInt(m[0], 16), 0x10ffff)), len: 2 + m[0].length };
    if ((m = /^[0-7]{1,3}/.exec(s.slice(i + 1)))) return { text: String.fromCharCode(parseInt(m[0], 8) & 255), len: 1 + m[0].length };
    return { text: "\\" + n, len: 2 };
  }
  function cNum(arg, errs, unsigned) {
    if (arg == null || arg === "") return 0n;
    const t = arg.replace(/^\s+/, "");
    if (/^['"]/.test(t)) return BigInt(t.length > 1 ? G.bytesToUtf8(t.slice(1)).codePointAt(0) : 0);
    let m = /^([+-]?)(0[xX][0-9a-fA-F]+|0[0-7]*|[1-9][0-9]*)/.exec(t);
    let v = 0n;
    if (m) {
      const body = m[2];
      v = /^0[xX]/.test(body) ? BigInt(body) : /^0[0-7]+$/.test(body) ? BigInt("0o" + body.slice(1)) : BigInt(body);
      if (m[1] === "-") v = -v;
    }
    if (!m || m[0].length !== t.length) errs.push(arg + ": invalid number");
    return unsigned ? BigInt.asUintN(64, v) : BigInt.asIntN(64, v);
  }
  function cFloat(arg, errs) {
    if (arg == null || arg === "") return 0;
    const t = arg.trim();
    if (/^['"]/.test(t)) return t.length > 1 ? G.bytesToUtf8(t.slice(1)).codePointAt(0) : 0;
    if (/^[+-]?(inf|infinity)$/i.test(t)) return t[0] === "-" ? -Infinity : Infinity;
    if (/^[+-]?nan$/i.test(t)) return NaN;
    const m = /^[+-]?(0[xX][0-9a-fA-F]+|(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?)/.exec(t);
    if (!m) { errs.push(arg + ": invalid number"); return 0; }
    if (m[0].length !== t.length) errs.push(arg + ": invalid number");
    return /0[xX]/.test(m[0]) ? parseInt(m[0], 16) : parseFloat(m[0]);
  }
  // Exact decimal value of a finite double x >= 0: x = N / 10^scale.
  function exactDec(x) {
    const buf = new DataView(new ArrayBuffer(8));
    buf.setFloat64(0, x);
    const hi = buf.getUint32(0), lo = buf.getUint32(4);
    const bexp = (hi >>> 20) & 0x7ff;
    let mant = (BigInt(hi & 0xfffff) << 32n) | BigInt(lo);
    let e2;
    if (bexp === 0) e2 = -1074; else { mant |= 1n << 52n; e2 = bexp - 1075; }
    if (e2 >= 0) return { N: mant << BigInt(e2), scale: 0 };
    return { N: mant * 5n ** BigInt(-e2), scale: -e2 };
  }
  // round N/10^drop to an integer, ties to even (glibc's default rounding)
  function roundDrop(N, drop) {
    if (drop <= 0) return N * 10n ** BigInt(-drop);
    const d = 10n ** BigInt(drop);
    const q = N / d, r = N % d, half = d / 2n;
    return r > half || (r === half && (q & 1n) === 1n) ? q + 1n : q;
  }
  function fixedC(x, f) {
    const { N, scale } = exactDec(x);
    const q = roundDrop(N, scale - f).toString().padStart(f + 1, "0");
    return f ? q.slice(0, q.length - f) + "." + q.slice(q.length - f) : q;
  }
  function expParts(x, P) {
    // P significant digits -> { digits, exp }
    if (x === 0) return { digits: "0".repeat(P), exp: 0 };
    const { N, scale } = exactDec(x);
    const D = N.toString().length;
    let exp = D - 1 - scale;
    let q = roundDrop(N, D - P).toString();
    if (q.length > P) { q = q.slice(0, P); exp++; }
    return { digits: q, exp };
  }
  function expC(x, prec) {
    const { digits, exp } = expParts(x, prec + 1);
    return digits[0] + (prec ? "." + digits.slice(1) : "") + "e" + (exp < 0 ? "-" : "+") + String(Math.abs(exp)).padStart(2, "0");
  }
  function fmtG(x, prec, alt, upper) {
    const P = prec === 0 ? 1 : prec == null ? 6 : prec;
    let s;
    if (x === 0) s = alt ? fixedC(0, P - 1) : "0";
    else {
      const e = expParts(x, P).exp;
      if (e < -4 || e >= P) {
        s = expC(x, P - 1);
        if (!alt) s = s.replace(/\.?0+e/, "e");
      } else {
        s = fixedC(x, Math.max(0, P - 1 - e));
        if (!alt && s.indexOf(".") >= 0) s = s.replace(/\.?0+$/, "");
      }
    }
    return upper ? s.toUpperCase() : s;
  }
  G.formatFloat = (x, conv, prec, alt) => {
    const neg = x < 0 || Object.is(x, -0);
    const ax = Math.abs(x);
    let s;
    if (!isFinite(ax)) s = isNaN(ax) ? "nan" : "inf";
    else if (conv === "f" || conv === "F") s = fixedC(ax, prec == null ? 6 : prec) + (alt && prec === 0 ? "." : "");
    else if (conv === "e" || conv === "E") s = expC(ax, prec == null ? 6 : prec);
    else s = fmtG(ax, prec, alt, false);
    if (conv === conv.toUpperCase()) s = s.toUpperCase();
    return (neg && !isNaN(x) ? "-" : "") + s;
  };
  function padField(s, width, left, zero) {
    if (width == null || s.length >= width) return s;
    if (left) return s + " ".repeat(width - s.length);
    if (zero) {
      const m = /^([+-]|0[xX])?/.exec(s);
      const sign = m[0] || "";
      return sign + "0".repeat(width - s.length) + s.slice(sign.length);
    }
    return " ".repeat(width - s.length) + s;
  }
  G.printf = (fmt, args) => {
    const errs = [];
    let out = "";
    let ai = 0;
    let stop = false;
    const nextArg = () => (ai < args.length ? args[ai++] : undefined);
    let first = true;
    while (first || (ai < args.length && ai > 0)) {
      first = false;
      const startAi = ai;
      for (let i = 0; i < fmt.length && !stop;) {
        const c = fmt[i];
        if (c === "\\") { const r = cEsc(fmt, i); out += r.text; i += r.len; if (r.stop) stop = true; continue; }
        if (c !== "%") { out += c; i++; continue; }
        if (fmt[i + 1] === "%") { out += "%"; i += 2; continue; }
        const m = /^%([-+ #0']*)(\*|\d+)?(?:\.(\*|\d*))?(hh|h|ll|l|L|q|j|z|t)?([diouxXeEfFgGaAcsbqQ])/.exec(fmt.slice(i));
        if (!m) {
          const bad = fmt[i + 1];
          if (bad == null) { errs.push("%: missing format character"); return { out, errs, status: 1 }; }
          errs.push("`" + bad + "': invalid format character");
          return { out, errs, status: 1 };
        }
        i += m[0].length;
        const flags = m[1];
        let width = m[2] === "*" ? Number(cNum(nextArg(), errs)) : m[2] != null ? parseInt(m[2], 10) : null;
        let prec = m[3] === "*" ? Number(cNum(nextArg(), errs)) : m[3] != null ? parseInt(m[3] || "0", 10) : null;
        let left = flags.indexOf("-") >= 0;
        if (width != null && width < 0) { left = true; width = -width; }
        const zero = flags.indexOf("0") >= 0 && !left;
        const plus = flags.indexOf("+") >= 0, space = flags.indexOf(" ") >= 0, alt = flags.indexOf("#") >= 0;
        const conv = m[5];
        const arg = nextArg();
        let s;
        switch (conv) {
          case "s": s = arg == null ? "" : arg; if (prec != null) s = s.slice(0, prec); out += padField(s, width, left, false); break;
          case "q": s = arg == null ? "''" : shQuote(arg); out += padField(s, width, left, false); break;
          case "Q": s = arg == null ? "''" : shQuote(prec != null ? arg.slice(0, prec) : arg); out += padField(s, width, left, false); break;
          case "b": {
            const r = ansiC(arg == null ? "" : arg, true);
            s = r.text;
            if (prec != null) s = s.slice(0, prec);
            out += padField(s, width, left, false);
            if (r.stop) stop = true;
            break;
          }
          case "c": s = arg == null || arg === "" ? "\0" : arg[0]; out += padField(s, width, left, false); break;
          case "d": case "i": {
            const v = cNum(arg, errs, false);
            let digits = (v < 0n ? -v : v).toString();
            if (prec != null) { digits = digits.padStart(prec, "0"); if (prec === 0 && v === 0n) digits = ""; }
            s = (v < 0n ? "-" : plus ? "+" : space ? " " : "") + digits;
            out += padField(s, width, left, zero && prec == null);
            break;
          }
          case "o": case "u": case "x": case "X": {
            const v = cNum(arg, errs, true);
            let digits = v.toString(conv === "o" ? 8 : conv === "u" ? 10 : 16);
            if (conv === "X") digits = digits.toUpperCase();
            if (prec != null) { digits = digits.padStart(prec, "0"); if (prec === 0 && v === 0n) digits = ""; }
            if (alt && v !== 0n) digits = (conv === "o" ? (digits[0] === "0" ? "" : "0") : conv === "x" ? "0x" : conv === "X" ? "0X" : "") + digits;
            out += padField(digits, width, left, zero && prec == null);
            break;
          }
          default: {
            const x = cFloat(arg, errs);
            if (conv === "a" || conv === "A") s = (x < 0 ? "-" : "") + Math.abs(x).toString(16);
            else s = G.formatFloat(x, conv, prec, alt);
            if (s[0] !== "-") s = (plus ? "+" : space ? " " : "") + s;
            out += padField(s, width, left, zero && isFinite(x));
          }
        }
      }
      if (stop || ai === startAi) break;
    }
    return { out, errs, status: errs.length ? 1 : 0 };
  };
  function shQuote(s) {
    if (s === "") return "''";
    if (/[\x00-\x1f\x7f]/.test(s)) {
      return "$'" + s.replace(/[\\'\x00-\x1f\x7f]/g, (c) => {
        const t = { "\\": "\\\\", "'": "\\'", "\n": "\\n", "\t": "\\t", "\r": "\\r", "\x1b": "\\E", "\x07": "\\a", "\b": "\\b", "\f": "\\f", "\v": "\\v" }[c];
        return t || "\\" + c.charCodeAt(0).toString(8).padStart(3, "0");
      }) + "'";
    }
    return s.replace(/[^A-Za-z0-9_@%+=:,./\-\x80-\xff]/g, "\\$&").replace(/^~/, "\\~");
  }
  G.shQuote = shQuote;

  /* ---------------------------------------------------------------- */
  /* Help, version and man pages from the registry                      */
  /* ---------------------------------------------------------------- */
  function flagRows(def) {
    const rows = [];
    const byDesc = new Map();
    for (const [k, v] of Object.entries(def.flags || {})) {
      const key = String(v);
      if (byDesc.has(key) && /^--/.test(k) && !/^--/.test(byDesc.get(key).keys[byDesc.get(key).keys.length - 1]) === true) {
        byDesc.get(key).keys.push(k);
        continue;
      }
      const row = { keys: [k], desc: key };
      byDesc.set(key, row);
      rows.push(row);
    }
    return rows;
  }
  function wrap(text, width, indent) {
    const words = String(text).split(/\s+/).filter(Boolean);
    const lines = [];
    let cur = "";
    for (const w of words) {
      if (cur && (cur + " " + w).length > width) { lines.push(cur); cur = w; } else cur = cur ? cur + " " + w : w;
    }
    if (cur) lines.push(cur);
    return lines.map((l) => indent + l).join("\n");
  }
  G.helpText = (name, def) => {
    def = def || G.commands[name] || {};
    let s = "Usage: " + (def.usage || name + " [OPTION]...") + "\n";
    if (def.summary) s += def.summary.charAt(0).toUpperCase() + def.summary.slice(1) + (/[.!?]$/.test(def.summary) ? "" : ".") + "\n";
    const rows = flagRows(def);
    if (rows.length) {
      s += "\n";
      for (const r of rows) {
        const keys = "  " + r.keys.join(", ");
        s += keys.length < 28 ? keys.padEnd(30) + r.desc + "\n" : keys + "\n" + " ".repeat(30) + r.desc + "\n";
      }
    }
    if (!def.builtin) s += "      --help        display this help and exit\n      --version     output version information and exit\n";
    if (def.pkg) s += "\nGNU " + def.pkg + " home page: <https://www.gnu.org/software/" + def.pkg + "/>\n";
    if (def.sim) s += "(In this sandbox, " + name + " is a teaching simulation, not the full program.)\n";
    return s;
  };
  G.versionText = (name, def) => {
    def = def || G.commands[name] || {};
    if (def.versionText) return def.versionText.replace(/\n?$/, "\n");
    const v = def.version || G.pkgVersions[def.pkg] || "";
    return name + " (GNU " + (def.pkg || name) + ") " + v + "\n" +
      "License GPLv3+: GNU GPL version 3 or later <https://gnu.org/licenses/gpl.html>.\n" +
      "This is free software: you are free to change and redistribute it.\n" +
      "There is NO WARRANTY, to the extent permitted by law.\n";
  };
  G.manPage = (name) => {
    const def = G.commands[name];
    if (!def) return null;
    const up = name.toUpperCase() + "(1)";
    const title = def.builtin ? "Bash Builtins" : "User Commands";
    const head = up + " ".repeat(Math.max(1, Math.floor((78 - title.length) / 2) - up.length)) + title;
    let s = head + " ".repeat(Math.max(1, 78 - head.length - up.length)) + up + "\n\n";
    s += "NAME\n       " + name + " - " + (def.summary || "") + "\n\n";
    s += "SYNOPSIS\n       " + (def.usage || name) + "\n\n";
    const desc = def.description ? [].concat(def.description) : [def.summary ? def.summary.charAt(0).toUpperCase() + def.summary.slice(1) + "." : ""];
    s += "DESCRIPTION\n" + desc.map((p) => wrap(p, 71, "       ")).join("\n\n") + "\n\n";
    const rows = flagRows(def);
    if (rows.length) {
      s += "OPTIONS\n";
      for (const r of rows) {
        const k = r.keys.join(", ");
        if (k.length < 7) s += "       " + k.padEnd(7) + wrap(r.desc, 64, "").split("\n").join("\n              ") + "\n\n";
        else s += "       " + k + "\n" + wrap(r.desc, 64, "              ") + "\n\n";
      }
    }
    if (def.examples && def.examples.length) {
      s += "EXAMPLES\n";
      for (const [cmd, what] of def.examples) s += "       " + cmd + "\n" + wrap(what || "", 64, "              ") + "\n\n";
    }
    if (def.seeAlso && def.seeAlso.length) s += "SEE ALSO\n       " + def.seeAlso.map((x) => x + "(1)").join(", ") + "\n\n";
    if (def.sim) s += "NOTES\n       In this sandbox " + name + " is a teaching simulation, not the full program.\n\n";
    const foot = (def.pkg === "bash" ? "GNU Bash " + G.pkgVersions.bash.replace(/\(.*/, "") : "GNU " + (def.pkg || "") + " " + (def.version || G.pkgVersions[def.pkg] || "")).trim();
    s += foot + " ".repeat(Math.max(1, 78 - foot.length - up.length)) + up + "\n";
    return s;
  };
  G.infoPage = (name) => {
    const def = G.commands[name];
    if (!def) return null;
    const pkg = def.pkg || name;
    const head = "'" + name + "': " + (def.summary || "");
    let s = "File: " + pkg + ".info,  Node: " + name + " invocation,  Up: " + pkg + "\n\n" + head + "\n" + "=".repeat(head.length) + "\n\n";
    s += "Synopsis:\n\n     " + (def.usage || name) + "\n\n";
    if (def.description) s += [].concat(def.description).map((p) => wrap(p, 72, "")).join("\n\n") + "\n\n";
    const rows = flagRows(def);
    if (rows.length) {
      s += "The program accepts the following options.\n\n";
      for (const r of rows) s += "'" + r.keys.join("'\n'") + "'\n" + wrap(r.desc, 68, "     ") + "\n\n";
    }
    if (def.examples && def.examples.length) {
      s += "Examples:\n\n";
      for (const [cmd, what] of def.examples) s += "     " + cmd + "\n" + wrap(what || "", 68, "          ") + "\n\n";
    }
    return s;
  };

  /* ---------------------------------------------------------------- */
  /* Unparser (type, declare -f)                                        */
  /* ---------------------------------------------------------------- */
  function unparse(n, ind) {
    const I = "    ".repeat(ind);
    const redirs = (r) => (r || []).map((x) => {
      const defFd = x.op[0] === "<" ? 0 : 1;
      const fd = x.fd != null && x.fd >= 0 && x.fd !== defFd ? String(x.fd) : "";
      if (x.heredoc) return " " + fd + x.op + " " + x.target + "\n" + x.heredoc.body + x.heredoc.delim;
      if ((x.op === ">&" || x.op === "<&") && /^[0-9]+-?$|^-$/.test(x.target)) return " " + fd + x.op + x.target;
      return " " + fd + x.op + " " + x.target;
    }).join("");
    // "group": separators between items; "body": a terminator after every item
    const list = (l, ind2, mode) => l.items.map((it, k) => "    ".repeat(ind2) + unparse(it.node, ind2) +
      (it.bg ? " &" : mode === "body" || k < l.items.length - 1 ? ";" : "")).join("\n");
    const inline = (l) => l.items.map((it, k) => unparse(it.node, ind) + (it.bg ? " &" : k < l.items.length - 1 ? ";" : "")).join(" ");
    switch (n.type) {
      case "simple": return n.assigns.concat(n.words).join(" ") + redirs(n.redirs);
      case "pipeline": return (n.time ? "time " : "") + (n.bang ? "! " : "") + n.cmds.map((c) => unparse(c, ind)).join(" | ");
      case "andor": return unparse(n.first, ind) + n.rest.map((r) => " " + r.op + " " + unparse(r.pipeline, ind)).join("");
      case "list": return inline(n);
      case "group": return "{ \n" + list(n.body, ind + 1, "group") + "\n" + I + "}" + redirs(n.redirs);
      case "subshell": return "( " + inline(n.body) + " )" + redirs(n.redirs);
      case "if": {
        const one = (clauses, elseBody, ind2) => {
          const J = "    ".repeat(ind2);
          const c = clauses[0];
          let t = "if " + inline(c.cond) + "; then\n" + list(c.body, ind2 + 1, "body");
          if (clauses.length > 1) t += "\n" + J + "else\n" + "    ".repeat(ind2 + 1) + one(clauses.slice(1), elseBody, ind2 + 1) + ";";
          else if (elseBody) t += "\n" + J + "else\n" + list(elseBody, ind2 + 1, "body");
          return t + "\n" + J + "fi";
        };
        return one(n.clauses, n.elseBody, ind) + redirs(n.redirs);
      }
      case "while": return (n.until ? "until " : "while ") + inline(n.cond) + "; do\n" + list(n.body, ind + 1, "body") + "\n" + I + "done" + redirs(n.redirs);
      case "for": return "for " + n.name + (n.words ? " in " + n.words.join(" ") : "") + ";\n" + I + "do\n" + list(n.body, ind + 1, "body") + "\n" + I + "done" + redirs(n.redirs);
      case "cfor": return "for ((" + n.init.trim() + "; " + n.test.trim() + "; " + n.step.trim() + "))\n" + I + "do\n" + list(n.body, ind + 1, "body") + "\n" + I + "done" + redirs(n.redirs);
      case "case": return "case " + n.word + " in \n" + n.items.map((it) => I + "    " + it.pats.join(" | ") + ")\n" +
        list(it.body, ind + 2, "group") + "\n" + I + "    " + it.term).join("\n") + "\n" + I + "esac" + redirs(n.redirs);
      case "arith": return "(( " + n.expr.trim() + " ))";
      case "cond": return "[[ " + n.raw.trim() + " ]]";
      case "funcdef": return n.name + " () \n" + I + unparse(n.body, ind);
    }
    return "";
  }
  G.unparse = (n) => unparse(n, 0);
  function funcText(name, fn) { return name + " () \n" + unparse(fn.body, 0) + "\n"; }

  /* ---------------------------------------------------------------- */
  /* Builtins                                                           */
  /* ---------------------------------------------------------------- */
  const B = (name, usage, summary, fn, extra) => G.register(name, Object.assign({ pkg: "bash", usage, summary, fn, flags: {} }, extra || {}));
  const berr = (ctx, msg) => { ctx.err(ctx.sh.prefix() + msg + "\n"); };
  const declQuote = (v) => '"' + String(v).replace(/(["\\$`])/g, "\\$1") + '"';
  function declLine(sh, name, forExport) {
    const v = sh.vars[name];
    const a = sh.attrs[name] || {};
    let f = "";
    if (Array.isArray(v)) f += "a";
    if (v instanceof Map) f += "A";
    if (a.i) f += "i";
    if (a.l) f += "l";
    if (a.r) f += "r";
    if (a.u) f += "u";
    if (a.x) f += "x";
    let s = "declare -" + (f || "-") + " " + name;
    if (v == null) return s;
    if (Array.isArray(v)) {
      const parts = [];
      v.forEach((x, i) => { if (x !== undefined) parts.push("[" + i + "]=" + declQuote(x)); });
      return s + "=(" + parts.join(" ") + ")";
    }
    if (v instanceof Map) return s + "=(" + Array.from(v, ([k, x]) => "[" + k + "]=" + declQuote(x)).join(" ") + " )";
    void forExport;
    return s + "=" + declQuote(v);
  }
  function setQuote(v) {
    if (v === "") return "''";
    if (/[\x00-\x1f\x7f]/.test(v)) return shQuote(v);
    return /^[A-Za-z0-9_@%+=:,./\-]+$/.test(v) ? v : "'" + v.replace(/'/g, "'\\''") + "'";
  }

  B("cd", "cd [-L|[-P [-e]]] [dir]", "change the shell working directory", (ctx) => {
    const sh = ctx.sh, fs = ctx.fs;
    let args = ctx.args, physical = false;
    while (args.length && /^-[LPe@]+$/.test(args[0])) { if (args[0].indexOf("P") >= 0) physical = true; args = args.slice(1); }
    if (args[0] === "--") args = args.slice(1);
    if (args.length > 1) { berr(ctx, "cd: too many arguments"); return 2; }
    let dir = args[0], print = false;
    if (dir == null) { dir = sh.vars.HOME; if (dir == null) { berr(ctx, "cd: HOME not set"); return 1; } }
    else if (dir === "-") { dir = sh.vars.OLDPWD; if (dir == null) { berr(ctx, "cd: OLDPWD not set"); return 1; } print = true; }
    if (dir === "") return 0;
    const cur = sh.vars.PWD || fs.cwd;
    const target = dir[0] === "/" ? dir : (cur === "/" ? "/" : cur + "/") + dir;
    try {
      if (physical) { fs.chdir(target); fs.cwd = fs.realpath("."); }
      else {
        try { fs.chdir(fs.abs(target)); } catch (e) { fs.chdir(target); fs.cwd = fs.realpath("."); }
      }
    } catch (e) {
      if (e instanceof FsError) { berr(ctx, "cd: " + dir + ": " + e.message); return 1; }
      throw e;
    }
    sh.vars.OLDPWD = cur;
    sh.attr("OLDPWD").x = true;
    sh.vars.PWD = fs.cwd;
    if (print) ctx.out(fs.cwd + "\n");
    return 0;
  });
  B("pwd", "pwd [-LP]", "print the name of the current working directory", (ctx) => {
    const P = ctx.args.some((a) => /^-[LP]*P[LP]*$/.test(a));
    const bad = ctx.args.find((a) => /^-./.test(a) && !/^-[LP]+$/.test(a));
    if (bad) { berr(ctx, "pwd: " + bad.slice(0, 2) + ": invalid option"); ctx.err("pwd: usage: pwd [-LP]\n"); return 2; }
    let p = ctx.sh.vars.PWD || ctx.fs.cwd;
    if (P) { try { p = ctx.fs.realpath("."); } catch (e) { /* keep */ } }
    ctx.out(p + "\n");
    return 0;
  }, { flags: { "-L": "print the value of $PWD (the logical path, default)", "-P": "print the physical directory, without any symbolic links" } });
  B("echo", "echo [-neE] [arg ...]", "write arguments to the standard output", (ctx) => {
    let args = ctx.args, nl = true, esc = false;
    while (args.length && /^-[neE]+$/.test(args[0])) {
      for (const c of args[0].slice(1)) { if (c === "n") nl = false; else if (c === "e") esc = true; else esc = false; }
      args = args.slice(1);
    }
    let s = args.join(" ");
    if (esc) { const r = ansiC(s, true); s = r.text; if (r.stop) nl = false; }
    ctx.out(s + (nl ? "\n" : ""));
    return 0;
  }, { flags: { "-n": "do not output the trailing newline", "-e": "enable interpretation of backslash escapes", "-E": "disable interpretation of backslash escapes (default)" } });
  B("printf", "printf [-v var] format [arguments]", "format and print arguments under control of the format", (ctx) => {
    let args = ctx.args, v = null;
    if (args[0] === "-v") { v = args[1]; args = args.slice(2); }
    if (args[0] === "--") args = args.slice(1);
    if (!args.length) { berr(ctx, "printf: usage: printf [-v var] format [arguments]"); return 2; }
    const r = G.printf(args[0], args.slice(1));
    if (v) {
      try { ctx.sh.setVar(v.replace(/\[.*$/, ""), r.out, /\[(.*)\]$/.test(v) ? { index: Number(/\[(.*)\]$/.exec(v)[1]) } : undefined); }
      catch (e) { if (e instanceof ExpErr) { berr(ctx, "printf: " + e.msg); return 1; } throw e; }
    } else ctx.out(r.out);
    for (const e of r.errs) berr(ctx, "printf: " + e);
    return r.status;
  }, { flags: { "-v": "assign the output to shell variable VAR rather than display it" } });
  B("read", "read [-ers] [-a array] [-d delim] [-n nchars] [-N nchars] [-p prompt] [-t timeout] [name ...]", "read a line from the standard input and split it into fields", (ctx) => {
    const sh = ctx.sh;
    let raw = false, arr = null, delim = "\n", nchars = null, exact = false, prompt = null;
    const a = ctx.args;
    let i = 0;
    for (; i < a.length; i++) {
      const x = a[i];
      if (x === "--") { i++; break; }
      if (!/^-./.test(x)) break;
      for (let j = 1; j < x.length; j++) {
        const c = x[j];
        if ("rse".indexOf(c) >= 0) { if (c === "r") raw = true; continue; }
        if ("adnNptuIi".indexOf(c) >= 0) {
          const val = x.slice(j + 1) || a[++i];
          if (val == null) { berr(ctx, "read: -" + c + ": option requires an argument"); return 2; }
          if (c === "a") arr = val;
          else if (c === "d") delim = val === "" ? "" : val[0];
          else if (c === "n") nchars = parseInt(val, 10);
          else if (c === "N") { nchars = parseInt(val, 10); exact = true; }
          else if (c === "p") prompt = val;
          break;
        }
        berr(ctx, "read: -" + c + ": invalid option");
        ctx.err("read: usage: read [-ers] [-a array] [-d delim] [-i text] [-n nchars] [-N nchars] [-p prompt] [-t timeout] [-u fd] [name ...]\n");
        return 2;
      }
    }
    const names = a.slice(i);
    if (prompt != null && ctx.stdinTTY) ctx.err(prompt);
    let text, eof;
    if (nchars != null) {
      let s = ctx.readChars(nchars);
      if (s == null) return 1;
      if (!exact && delim !== "" && s.indexOf(delim) >= 0) {
        const k = s.indexOf(delim);
        ctx.io.fds[0].pos -= s.length - k - 1;
        s = s.slice(0, k);
      }
      text = s; eof = false;
    } else {
      const r = ctx.readLine(delim);
      if (r == null) {
        if (arr) sh.vars[arr] = []; else for (const n of names.length ? names : ["REPLY"]) sh.setVar(n, "");
        return 1;
      }
      text = r.text; eof = r.eof;
      if (!raw) {
        while (/(^|[^\\])(\\\\)*\\$/.test(text) && delim === "\n") {
          const more = ctx.readLine(delim);
          text = text.slice(0, -1);
          if (!more) { eof = true; break; }
          text += more.text;
          eof = more.eof;
        }
      }
    }
    const unesc = (s) => (raw ? s : s.replace(/\\([\s\S])/g, "$1"));
    const ifs = sh.vars.IFS == null ? " \t\n" : sh.vars.IFS;
    let ws = "", nws = "";
    for (const c of ifs) (" \t\n".indexOf(c) >= 0 ? (ws += c) : (nws += c));
    const isIfs = (s, k) => ifs.indexOf(s[k]) >= 0 && (raw || s[k - 1] !== "\\");
    const fields = (s, max) => {
      const out = [];
      let k = 0;
      while (k < s.length && ws.indexOf(s[k]) >= 0) k++;
      while (k < s.length && (max == null || out.length < max - 1)) {
        let start = k;
        while (k < s.length && !isIfs(s, k)) { if (!raw && s[k] === "\\") k++; k++; }
        out.push(s.slice(start, k));
        while (k < s.length && ws.indexOf(s[k]) >= 0) k++;
        if (k < s.length && nws.indexOf(s[k]) >= 0) { k++; while (k < s.length && ws.indexOf(s[k]) >= 0) k++; }
      }
      if (k < s.length) {
        let r = s.slice(k);
        let e = r.length;
        while (e > 0 && ws.indexOf(r[e - 1]) >= 0 && (raw || r[e - 2] !== "\\")) e--;
        r = r.slice(0, e);
        if (max != null && nws && r.length && nws.indexOf(r[r.length - 1]) >= 0 && r.slice(0, -1).split("").every((c) => nws.indexOf(c) < 0)) r = r.slice(0, -1);
        out.push(r);
      }
      return out;
    };
    try {
      if (arr) {
        sh.vars[arr] = fields(text, null).map(unesc);
      } else if (!names.length) {
        sh.setVar("REPLY", unesc(text));
      } else {
        const f = fields(text, names.length);
        names.forEach((n, k) => sh.setVar(n, unesc(f[k] || "")));
      }
    } catch (e) {
      if (e instanceof ExpErr) { berr(ctx, "read: " + e.msg); return 1; }
      throw e;
    }
    return eof ? 1 : 0;
  }, { flags: { "-r": "do not treat backslashes as escape characters", "-p": "print PROMPT before reading", "-a": "read the words into an indexed array", "-d": "stop at DELIM instead of newline", "-n": "return after reading NCHARS characters", "-s": "do not echo input" } });
  B("export", "export [-fn] [name[=value] ...] or export -p", "set the export attribute for shell variables", (ctx) => {
    const sh = ctx.sh;
    let args = ctx.args, un = false, fn = false;
    while (args.length && /^-[fnp]+$/.test(args[0])) { if (args[0].indexOf("n") >= 0) un = true; if (args[0].indexOf("f") >= 0) fn = true; args = args.slice(1); }
    if (args[0] === "--") args = args.slice(1);
    if (!args.length) {
      for (const k of Object.keys(sh.vars).sort(cmpBytes)) if (sh.attrs[k] && sh.attrs[k].x) ctx.out(declLine(sh, k).replace(/^declare -[a-zA-Z-]+/, "declare -x".replace("-x", "-" + flagsOf(sh, k))) + "\n");
      return 0;
    }
    let st = 0;
    for (const a of args) {
      const m = /^([A-Za-z_][A-Za-z0-9_]*)(\+?)=([\s\S]*)$/.exec(a);
      const name = m ? m[1] : a;
      if (!NAME_RE.test(name)) { berr(ctx, "export: `" + a + "': not a valid identifier"); st = 1; continue; }
      if (fn) continue;
      try { if (m) sh.setVar(name, m[3], { append: m[2] === "+" }); } catch (e) { if (e instanceof ExpErr) { berr(ctx, "export: " + e.msg); st = 1; continue; } throw e; }
      sh.attr(name).x = !un;
    }
    return st;
  });
  function flagsOf(sh, k) {
    const a = sh.attrs[k] || {}, v = sh.vars[k];
    return (Array.isArray(v) ? "a" : "") + (v instanceof Map ? "A" : "") + (a.i ? "i" : "") + (a.r ? "r" : "") + (a.x ? "x" : "") || "-";
  }
  B("unset", "unset [-f] [-v] [name ...]", "unset values and attributes of shell variables and functions", (ctx) => {
    const sh = ctx.sh;
    let args = ctx.args, f = false, v = false;
    while (args.length && /^-[fvn]+$/.test(args[0])) { if (args[0].indexOf("f") >= 0) f = true; if (args[0].indexOf("v") >= 0) v = true; args = args.slice(1); }
    let st = 0;
    for (const a of args) {
      const m = /^([A-Za-z_][A-Za-z0-9_]*)\[(.+)\]$/.exec(a);
      if (m && !f) {
        const arr = sh.vars[m[1]];
        if (Array.isArray(arr)) { const i = Number(sh.arith(m[2])); delete arr[i < 0 ? arr.length + i : i]; }
        else if (arr instanceof Map) arr.delete(m[2]);
        continue;
      }
      if (!NAME_RE.test(a)) { berr(ctx, "unset: `" + a + "': not a valid identifier"); st = 1; continue; }
      if (f) { delete sh.funcs[a]; continue; }
      if (sh.vars[a] == null && !v && sh.funcs[a]) { delete sh.funcs[a]; continue; }
      try { sh.unsetVar(a); } catch (e) { if (e instanceof ExpErr) { berr(ctx, "unset: " + a + ": cannot unset: readonly variable"); st = 1; } else throw e; }
    }
    return st;
  });
  const SET_OPTS = ["allexport", "braceexpand", "emacs", "errexit", "errtrace", "functrace", "hashall", "histexpand", "history",
    "ignoreeof", "interactive-comments", "keyword", "monitor", "noclobber", "noexec", "noglob", "nolog", "notify", "nounset",
    "onecmd", "physical", "pipefail", "posix", "privileged", "verbose", "vi", "xtrace"];
  const SET_LETTER = { e: "errexit", x: "xtrace", u: "nounset", f: "noglob", C: "noclobber", a: "allexport", v: "verbose", n: "noexec", h: "hashall", B: "braceexpand", m: "monitor", b: "notify", H: "histexpand", T: "functrace", E: "errtrace", P: "physical", k: "keyword", t: "onecmd", p: "privileged" };
  function optOn(sh, name) {
    if (name in sh.opts) return !!sh.opts[name];
    if (["braceexpand", "hashall", "interactive-comments"].indexOf(name) >= 0) return true;
    if (["emacs", "history", "monitor", "histexpand"].indexOf(name) >= 0) return sh.interactive;
    return false;
  }
  B("set", "set [-abefhkmnptuvxBCEHPT] [-o option-name] [--] [-] [arg ...]", "set or unset values of shell options and positional parameters", (ctx) => {
    const sh = ctx.sh;
    const a = ctx.args;
    if (!a.length) {
      for (const k of Object.keys(sh.vars).sort(cmpBytes)) {
        const v = sh.vars[k];
        if (Array.isArray(v)) ctx.out(k + "=(" + v.map((x, i) => (x === undefined ? null : "[" + i + "]=" + declQuote(x))).filter(Boolean).join(" ") + ")\n");
        else if (v instanceof Map) ctx.out(k + "=(" + Array.from(v, ([kk, x]) => "[" + kk + "]=" + declQuote(x)).join(" ") + " )\n");
        else ctx.out(k + "=" + setQuote(v) + "\n");
      }
      for (const f of Object.keys(sh.funcs).sort(cmpBytes)) ctx.out(funcText(f, sh.funcs[f]));
      return 0;
    }
    for (let i = 0; i < a.length; i++) {
      const x = a[i];
      if (x === "--") { sh.pos = a.slice(i + 1); return 0; }
      if (x === "-") { sh.opts.xtrace = false; sh.opts.verbose = false; if (i + 1 < a.length) sh.pos = a.slice(i + 1); return 0; }
      if (/^[-+]o$/.test(x)) {
        const on = x[0] === "-";
        const name = a[i + 1];
        if (name == null) {
          for (const o of SET_OPTS) ctx.out(on ? o.padEnd(15) + "\t" + (optOn(sh, o) ? "on" : "off") + "\n" : "set " + (optOn(sh, o) ? "-o " : "+o ") + o + "\n");
          return 0;
        }
        if (SET_OPTS.indexOf(name) < 0) { berr(ctx, "set: " + name + ": invalid option name"); return 2; }
        sh.opts[name] = on;
        i++;
        continue;
      }
      if (/^[-+][a-zA-Z]+$/.test(x)) {
        const on = x[0] === "-";
        for (const c of x.slice(1)) {
          // like bash, each o in a bundle takes the next word as an option name: set -euo pipefail
          if (c === "o") {
            const oname = a[i + 1];
            if (oname == null) {
              for (const o of SET_OPTS) ctx.out(on ? o.padEnd(15) + "\t" + (optOn(sh, o) ? "on" : "off") + "\n" : "set " + (optOn(sh, o) ? "-o " : "+o ") + o + "\n");
              continue;
            }
            if (SET_OPTS.indexOf(oname) < 0) { berr(ctx, "set: " + oname + ": invalid option name"); return 2; }
            sh.opts[oname] = on;
            i++;
            continue;
          }
          const name = SET_LETTER[c];
          if (!name) { berr(ctx, "set: " + x[0] + c + ": invalid option"); ctx.err("set: usage: set [-abefhkmnptuvxBCEHPT] [-o option-name] [--] [-] [arg ...]\n"); return 2; }
          sh.opts[name] = on;
        }
        continue;
      }
      sh.pos = a.slice(i);
      return 0;
    }
    return 0;
  }, { flags: { "-e": "exit immediately if a command exits with a non-zero status", "-x": "print commands and their arguments as they are executed", "-u": "treat unset variables as an error when substituting", "-o": "set the option named OPTION-NAME (for example pipefail)", "-f": "disable file name generation (globbing)", "-C": "do not let > overwrite existing files" } });
  B("alias", "alias [-p] [name[=value] ... ]", "define or display aliases", (ctx) => {
    const sh = ctx.sh;
    const args = ctx.args.filter((x) => x !== "-p");
    const show = (n) => "alias " + n + "=" + G.quote(sh.aliases[n]) + "\n";
    if (!args.length) { for (const n of Object.keys(sh.aliases).sort(cmpBytes)) ctx.out(show(n)); return 0; }
    let st = 0;
    for (const a of args) {
      const k = a.indexOf("=");
      if (k > 0) { sh.aliases[a.slice(0, k)] = a.slice(k + 1); continue; }
      if (sh.aliases[a] != null) ctx.out(show(a));
      else { berr(ctx, "alias: " + a + ": not found"); st = 1; }
    }
    return st;
  });
  B("unalias", "unalias [-a] name [name ...]", "remove each name from the list of defined aliases", (ctx) => {
    const sh = ctx.sh;
    if (ctx.args[0] === "-a") { sh.aliases = Object.create(null); return 0; }
    if (!ctx.args.length) { ctx.err("unalias: usage: unalias [-a] name [name ...]\n"); return 2; }
    let st = 0;
    for (const a of ctx.args) { if (sh.aliases[a] != null) delete sh.aliases[a]; else { berr(ctx, "unalias: " + a + ": not found"); st = 1; } }
    return st;
  });
  function sourceFile(ctx, name) {
    const sh = ctx.sh, fs = ctx.fs;
    const args = ctx.args;
    if (!args.length) { berr(ctx, name + ": filename argument required"); ctx.err(name + ": usage: " + name + " filename [arguments]\n"); return 2; }
    let path = args[0];
    if (path.indexOf("/") < 0 && !fs.exists(path)) {
      for (const d of (sh.vars.PATH || "").split(":")) { const p = (d || ".") + "/" + path; if (fs.exists(p) && !fs.isDir(p)) { path = p; break; } }
    }
    let text;
    try { if (fs.isDir(path)) throw new FsError("EISDIR", path); text = fs.read(path); } catch (e) {
      if (e instanceof FsError) { berr(ctx, args[0] + ": " + e.message); return 1; }
      throw e;
    }
    const savedPos = sh.pos;
    if (args.length > 1) sh.pos = args.slice(1);
    sh._sourceDepth = (sh._sourceDepth || 0) + 1;
    try { return sh.runSource(text, ctx.io, false); } catch (e) {
      if (e instanceof ReturnSig) return e.status;
      throw e;
    } finally {
      sh._sourceDepth--;
      if (args.length > 1) sh.pos = savedPos;
    }
  }
  B("source", "source filename [arguments]", "execute commands from a file in the current shell", (ctx) => sourceFile(ctx, "source"));
  B(".", ". filename [arguments]", "execute commands from a file in the current shell", (ctx) => sourceFile(ctx, "."));
  function describe(sh, name, mode, all) {
    // mode: "type" | "t" | "p" | "P" | "v" | "V"
    const out = [];
    if (mode !== "P") {
      if (sh.aliases[name] != null) {
        out.push(mode === "t" ? "alias" : mode === "v" ? "alias " + name + "=" + G.quote(sh.aliases[name]) : mode === "p" ? null : name + " is aliased to `" + sh.aliases[name] + "'");
        if (!all) return out;
      }
      if (KEYWORDS.indexOf(name) >= 0) {
        out.push(mode === "t" ? "keyword" : mode === "v" ? name : mode === "p" ? null : name + " is a shell keyword");
        if (!all) return out;
      }
      if (sh.funcs[name]) {
        out.push(mode === "t" ? "function" : mode === "v" ? name : mode === "p" ? null : name + " is a function\n" + funcText(name, sh.funcs[name]).replace(/\n$/, ""));
        if (!all) return out;
      }
      if (G.builtins[name]) {
        out.push(mode === "t" ? "builtin" : mode === "v" ? name : mode === "p" ? null : name + " is a shell builtin");
        if (!all) return out;
      }
    }
    const paths = [];
    if (name.indexOf("/") >= 0) { if (sh.fs.exists(name) && sh.fs.access(name, "x")) paths.push(name); }
    else {
      for (const d of (sh.vars.PATH || "").split(":")) {
        const p = (d || ".") + "/" + name;
        try { const n = sh.fs.stat(p); if (n.type === "file" && sh.fs._can(n, "x") && paths.indexOf(p) < 0) paths.push(p); } catch (e) { /* skip */ }
      }
      if (!paths.length && G.programs[name] && !sh.fs.lexists("/usr/bin/" + name)) paths.push("/usr/bin/" + name);
    }
    for (const p of all ? paths : paths.slice(0, 1)) out.push(mode === "t" ? "file" : mode === "v" || mode === "p" || mode === "P" ? p : name + " is " + p);
    return out;
  }
  B("type", "type [-afptP] name [name ...]", "display information about command type", (ctx) => {
    const sh = ctx.sh;
    let mode = "type", all = false;
    const names = [];
    for (const a of ctx.args) {
      if (/^-[afptP]+$/.test(a)) { for (const c of a.slice(1)) { if (c === "a") all = true; else if (c !== "f") mode = c; } continue; }
      names.push(a);
    }
    let st = 0;
    for (const n of names) {
      const d = describe(sh, n, mode, all).filter((x) => x != null);
      if (!d.length) { if (mode === "type") berr(ctx, "type: " + n + ": not found"); st = 1; continue; }
      ctx.out(d.join("\n") + "\n");
    }
    return st;
  }, { flags: { "-t": "print a single word: alias, keyword, function, builtin or file", "-a": "show every place that contains a command called NAME", "-p": "print the path of the file that would run" } });
  B("command", "command [-pVv] command [arg ...]", "run a command, ignoring shell functions, or describe it", (ctx) => {
    const sh = ctx.sh;
    let a = ctx.args, mode = null;
    while (a.length && /^-[pVv]+$/.test(a[0])) { if (a[0].indexOf("v") >= 0) mode = "v"; if (a[0].indexOf("V") >= 0) mode = "V"; a = a.slice(1); }
    if (a[0] === "--") a = a.slice(1);
    if (!a.length) return 0;
    if (mode) {
      let st = 0;
      for (const n of a) {
        const d = describe(sh, n, mode === "v" ? "v" : "type", false);
        if (!d.length) { if (mode === "V") berr(ctx, "command: " + n + ": not found"); st = 1; continue; }
        ctx.out(d.join("\n") + "\n");
      }
      return st;
    }
    const r = sh.lookup(a[0], true);
    if (r.kind === "builtin") return sh.runDef(r.def, a, ctx.io, null, null, true);
    if (r.kind === "program") return sh.runDef(r.def, a, ctx.io, null, null, false);
    if (r.kind === "file") return sh.execPath(r.path, a, ctx.io, [], null, sh._line);
    if (r.kind === "denied") { berr(ctx, r.path + ": Permission denied"); return 126; }
    berr(ctx, a[0] + ": command not found");
    return 127;
  });
  B("builtin", "builtin [shell-builtin [arg ...]]", "run a shell builtin, ignoring functions", (ctx) => {
    if (!ctx.args.length) return 0;
    const d = G.builtins[ctx.args[0]];
    if (!d) { berr(ctx, "builtin: " + ctx.args[0] + ": not a shell builtin"); return 1; }
    return ctx.sh.runDef(d, ctx.args, ctx.io, null, null, true);
  });
  B("hash", "hash [-lr] [-p pathname] [-dt] [name ...]", "remember or display program locations", (ctx) => {
    if (!ctx.args.length) ctx.out("hash: hash table empty\n");
    return 0;
  });
  B("history", "history [-c] [n]", "display or manipulate the history list", (ctx) => {
    const sh = ctx.sh;
    if (ctx.args[0] === "-c") { sh.history.length = 0; return 0; }
    let h = sh.history.map((c, i) => [i + 1, c]);
    if (ctx.args[0] != null) {
      if (!/^\d+$/.test(ctx.args[0])) { berr(ctx, "history: " + ctx.args[0] + ": numeric argument required"); return 1; }
      h = h.slice(-parseInt(ctx.args[0], 10));
    }
    for (const [n, c] of h) ctx.out(pad(n, 5) + "  " + c + "\n");
    return 0;
  }, { flags: { "-c": "clear the history list" } });
  B("help", "help [-s] [pattern ...]", "display information about builtin commands", (ctx) => {
    const args = ctx.args.filter((x) => x !== "-s" && x !== "-d" && x !== "-m");
    if (!args.length) {
      let s = "GNU bash, version " + G.pkgVersions.bash + " (x86_64-redhat-linux-gnu)\n" +
        "These shell commands are defined internally.  Type `help' to see this list.\n" +
        "Type `help name' to find out more about the function `name'.\n" +
        "Use `info bash' to find out more about the shell in general.\n" +
        "Use `man -k' or `info' to find out more about commands not in this list.\n\n";
      const names = Object.keys(G.builtins).sort(cmpBytes);
      for (const n of names) s += " " + G.builtins[n].usage + "\n";
      ctx.out(s);
      return 0;
    }
    let st = 0;
    for (const a of args) {
      const re = G.globToRegExp(a);
      const hits = Object.keys(G.builtins).filter((n) => n === a || re.test(n)).sort(cmpBytes);
      if (!hits.length) { berr(ctx, "help: no help topics match `" + a + "'.  Try `help help' or `man -k " + a + "' or `info " + a + "'."); st = 1; continue; }
      for (const n of hits) {
        const d = G.builtins[n];
        let s = n + ": " + d.usage + "\n    " + d.summary.charAt(0).toUpperCase() + d.summary.slice(1) + ".\n";
        const rows = flagRows(d);
        if (rows.length) { s += "    \n    Options:\n"; for (const r of rows) s += "      " + r.keys.join(", ").padEnd(10) + r.desc + "\n"; }
        ctx.out(s);
      }
    }
    return st;
  });
  B("exit", "exit [n]", "exit the shell", (ctx) => {
    const sh = ctx.sh;
    let st = sh.lastStatus;
    if (ctx.args.length) {
      if (!/^\s*[+-]?\d+\s*$/.test(ctx.args[0])) { berr(ctx, "exit: " + ctx.args[0] + ": numeric argument required"); st = 2; }
      else if (ctx.args.length > 1) { berr(ctx, "exit: too many arguments"); return 1; }
      else st = ((parseInt(ctx.args[0], 10) % 256) + 256) % 256;
    }
    if (sh.interactive && sh._depth === 1 && !sh._subDepth) ctx.err("exit\n");
    throw new ExitSig(st);
  });
  B("logout", "logout [n]", "exit a login shell", (ctx) => { berr(ctx, "logout: not login shell: use `exit'"); return 1; });
  B("return", "return [n]", "return from a shell function", (ctx) => {
    const sh = ctx.sh;
    if (!sh._funcDepth && !sh._sourceDepth) { berr(ctx, "return: can only `return' from a function or sourced script"); return 2; }
    let st = sh.lastStatus;
    if (ctx.args.length) {
      if (!/^\s*[+-]?\d+\s*$/.test(ctx.args[0])) { berr(ctx, "return: " + ctx.args[0] + ": numeric argument required"); st = 2; }
      else st = ((parseInt(ctx.args[0], 10) % 256) + 256) % 256;
    }
    throw new ReturnSig(st);
  });
  B("shift", "shift [n]", "shift positional parameters", (ctx) => {
    const sh = ctx.sh;
    const n = ctx.args.length ? parseInt(ctx.args[0], 10) : 1;
    if (isNaN(n) || n < 0) { berr(ctx, "shift: " + ctx.args[0] + ": numeric argument required"); return 1; }
    if (n > sh.pos.length) return 1;
    sh.pos = sh.pos.slice(n);
    return 0;
  });
  function declareCore(ctx, isLocal) {
    const sh = ctx.sh;
    const flags = {}, unflags = {};
    let print = false, funcs = false, fnames = false, global = false;
    const names = [];
    for (const a of ctx.args) {
      if (/^[-+][aAilrtuxpfFgn]+$/.test(a) && !names.length) {
        for (const c of a.slice(1)) {
          if (c === "p") print = true;
          else if (c === "f") funcs = true;
          else if (c === "F") fnames = true;
          else if (c === "g") global = true;
          else if (a[0] === "-") flags[c] = true; else unflags[c] = true;
        }
        continue;
      }
      names.push(a);
    }
    if (isLocal && !sh._funcDepth) { berr(ctx, "local: can only be used in a function"); return 1; }
    if (funcs || fnames) {
      const list = names.length ? names : Object.keys(sh.funcs).sort(cmpBytes);
      let st = 0;
      for (const n of list) {
        if (!sh.funcs[n]) { st = 1; continue; }
        ctx.out(fnames ? "declare -f " + n + "\n" : funcText(n, sh.funcs[n]));
      }
      return st;
    }
    if (!names.length || (print && !names.some((n) => n.indexOf("=") >= 0))) {
      let list = names.length ? names : Object.keys(sh.vars).sort(cmpBytes);
      if (!names.length && Object.keys(flags).length) list = list.filter((k) => { const at = sh.attrs[k] || {}; return (!flags.x || at.x) && (!flags.r || at.r) && (!flags.i || at.i) && (!flags.a || Array.isArray(sh.vars[k])); });
      let st = 0;
      for (const n of list) {
        if (sh.vars[n] == null && !sh.attrs[n]) { berr(ctx, (isLocal ? "local" : "declare") + ": " + n + ": not found"); st = 1; continue; }
        ctx.out(declLine(sh, n) + "\n");
      }
      return st;
    }
    let st = 0;
    for (const a of names) {
      const m = /^([A-Za-z_][A-Za-z0-9_]*)(\[[^\]]*\])?(\+?)=([\s\S]*)$/.exec(a);
      const name = m ? m[1] : a;
      if (!NAME_RE.test(name)) { berr(ctx, (isLocal ? "local" : "declare") + ": `" + a + "': not a valid identifier"); st = 1; continue; }
      if ((isLocal || (sh._funcDepth && !global))) sh.declareLocal(name);
      if ((isLocal || (sh._funcDepth && !global)) && !m) { delete sh.vars[name]; }
      const at = sh.attr(name);
      if (at.r && m) { berr(ctx, (isLocal ? "local" : "declare") + ": " + name + ": readonly variable"); st = 1; continue; }
      for (const c of Object.keys(unflags)) { if (c === "x") at.x = false; if (c === "i") at.i = false; if (c === "l") at.l = false; if (c === "u") at.u = false; }
      if (flags.A && !(sh.vars[name] instanceof Map)) sh.vars[name] = new Map();
      if (flags.a && !Array.isArray(sh.vars[name])) sh.vars[name] = sh.vars[name] == null ? [] : [sh.vars[name]];
      if (flags.i) at.i = true;
      if (flags.l) { at.l = true; at.u = false; }
      if (flags.u) { at.u = true; at.l = false; }
      if (flags.x) at.x = true;
      try {
        if (m) {
          const rhs = m[4];
          if (/^\(.*\)$/s.test(rhs) && !m[2]) {
            const as = sh.evalAssign(name + "=" + rhs, ctx.io);
            if (flags.A && Array.isArray(as.value)) { const mp = new Map(); as.value.forEach((v, i) => mp.set(String(i), v)); as.value = mp; }
            sh.doAssign(as);
          } else if (m[2]) {
            sh.doAssign({ name, index: m[2].slice(1, -1), value: rhs, append: m[3] === "+" });
          } else sh.setVar(name, rhs, { append: m[3] === "+" });
        }
      } catch (e) { if (e instanceof ExpErr) { berr(ctx, "declare: " + e.msg); st = 1; continue; } throw e; }
      if (flags.r) at.r = true;
    }
    return st;
  }
  B("declare", "declare [-aAfFgilnrtux] [name[=value] ...] or declare -p [-aAfFilnrtux] [name ...]", "set variable values and attributes", (ctx) => declareCore(ctx, false),
    { flags: { "-a": "make NAMEs indexed arrays", "-A": "make NAMEs associative arrays", "-i": "make NAMEs have the integer attribute", "-r": "make NAMEs readonly", "-x": "make NAMEs export", "-p": "display the attributes and value of each NAME", "-f": "show function definitions" } });
  B("typeset", "typeset [-aAfFgilnrtux] name[=value] ...", "set variable values and attributes (same as declare)", (ctx) => declareCore(ctx, false));
  B("local", "local [option] name[=value] ...", "define local variables inside a function", (ctx) => declareCore(ctx, true));
  B("readonly", "readonly [-aAf] [name[=value] ...] or readonly -p", "mark shell variables as unchangeable", (ctx) => {
    const sh = ctx.sh;
    const names = ctx.args.filter((a) => !/^-[aAfp]+$/.test(a));
    if (!names.length) { for (const k of Object.keys(sh.attrs).sort(cmpBytes)) if (sh.attrs[k].r) ctx.out(declLine(sh, k) + "\n"); return 0; }
    let st = 0;
    for (const a of names) {
      const m = /^([A-Za-z_][A-Za-z0-9_]*)=([\s\S]*)$/.exec(a);
      const name = m ? m[1] : a;
      if (!NAME_RE.test(name)) { berr(ctx, "readonly: `" + a + "': not a valid identifier"); st = 1; continue; }
      try { if (m) sh.setVar(name, m[2]); } catch (e) { if (e instanceof ExpErr) { berr(ctx, e.msg); st = 1; continue; } throw e; }
      sh.attr(name).r = true;
    }
    return st;
  });
  B("let", "let arg [arg ...]", "evaluate arithmetic expressions", (ctx) => {
    if (!ctx.args.length) { berr(ctx, "let: expression expected"); return 1; }
    let v = "0";
    try { for (const a of ctx.args) v = ctx.sh.arith(a); } catch (e) {
      if (e instanceof ExpErr) { berr(ctx, "let: " + e.msg); return 1; }
      throw e;
    }
    return v === "0" ? 1 : 0;
  });
  B("eval", "eval [arg ...]", "execute arguments as a shell command", (ctx) => {
    const src = ctx.args.join(" ");
    if (!src.trim()) return 0;
    return ctx.sh.runSource(src, ctx.io, false);
  });
  B("test", "test [expr]", "evaluate a conditional expression", (ctx) => G.testEval(ctx.args, ctx), {
    flags: { "-e": "FILE exists", "-f": "FILE exists and is a regular file", "-d": "FILE exists and is a directory", "-r": "FILE exists and is readable",
      "-w": "FILE exists and is writable", "-x": "FILE exists and is executable", "-s": "FILE exists and is not empty", "-L": "FILE exists and is a symbolic link",
      "-z": "the length of STRING is zero", "-n": "the length of STRING is not zero", "-eq": "INTEGER1 is equal to INTEGER2", "-ne": "INTEGER1 is not equal to INTEGER2",
      "-lt": "INTEGER1 is less than INTEGER2", "-le": "INTEGER1 is less than or equal to INTEGER2", "-gt": "INTEGER1 is greater than INTEGER2",
      "-ge": "INTEGER1 is greater than or equal to INTEGER2", "-nt": "FILE1 is newer (modification date) than FILE2", "-a": "EXPR1 and EXPR2 are both true", "-o": "either EXPR1 or EXPR2 is true" },
  });
  B("[", "[ arg... ]", "evaluate a conditional expression (same as test; the last argument must be ])", (ctx) => G.testEval(ctx.args, ctx));
  B("true", "true", "return a successful result", () => 0);
  B("false", "false", "return an unsuccessful result", () => 1);
  B(":", ": [arguments]", "null command: does nothing and succeeds", () => 0);
  B("jobs", "jobs [-lnprs] [jobspec ...]", "display status of jobs", (ctx) => {
    const sh = ctx.sh;
    const l = ctx.args.indexOf("-l") >= 0, p = ctx.args.indexOf("-p") >= 0;
    sh.jobs.forEach((j, k) => {
      if (p) { ctx.out(j.pid + "\n"); return; }
      const mark = k === sh.jobs.length - 1 ? "+" : k === sh.jobs.length - 2 ? "-" : " ";
      const st = j.status === 0 ? "Done" : "Exit " + j.status;
      ctx.out("[" + j.id + "]" + mark + "  " + (l ? j.pid + " " : "") + (st + " ".repeat(24)).slice(0, 24) + j.cmd + "\n");
      j.reported = true;
    });
    sh.jobs = sh.jobs.filter((j) => !j.reported);
    return 0;
  });
  B("wait", "wait [-fn] [id ...]", "wait for job completion and return exit status", (ctx) => {
    const sh = ctx.sh;
    let st = 0;
    for (const a of ctx.args) {
      const j = sh.jobs.find((x) => "%" + x.id === a || String(x.pid) === a);
      if (j) st = j.status;
      else if (/^\d+$/.test(a)) { berr(ctx, "wait: pid " + a + " is not a child of this shell"); st = 127; }
    }
    return st;
  });
  B("umask", "umask [-p] [-S] [mode]", "display or set file mode mask", (ctx) => {
    const fs = ctx.fs;
    const S = ctx.args.indexOf("-S") >= 0;
    const mode = ctx.args.find((a) => !/^-[pS]+$/.test(a));
    if (mode == null) {
      if (S) {
        const m = ~fs.umask & 0o777;
        const part = (sh) => ((m >> sh) & 4 ? "r" : "") + ((m >> sh) & 2 ? "w" : "") + ((m >> sh) & 1 ? "x" : "");
        ctx.out("u=" + part(6) + ",g=" + part(3) + ",o=" + part(0) + "\n");
      } else ctx.out(fs.umask.toString(8).padStart(4, "0") + "\n");
      return 0;
    }
    if (/^[0-7]{1,4}$/.test(mode)) { fs.umask = parseInt(mode, 8) & 0o777; return 0; }
    let allow = ~fs.umask & 0o777;
    for (const cl of mode.split(",")) {
      const m = /^([ugoa]*)([=+-])([rwx]*)$/.exec(cl);
      if (!m) { berr(ctx, "umask: `" + mode[0] + "': invalid symbolic mode operator"); return 1; }
      const who = m[1] || "a";
      let bits = 0;
      for (const c of m[3]) bits |= c === "r" ? 4 : c === "w" ? 2 : 1;
      for (const w of who === "a" ? "ugo" : who) {
        const sh = w === "u" ? 6 : w === "g" ? 3 : 0;
        if (m[2] === "=") allow = (allow & ~(7 << sh)) | (bits << sh);
        else if (m[2] === "+") allow |= bits << sh;
        else allow &= ~(bits << sh);
      }
    }
    fs.umask = ~allow & 0o777;
    return 0;
  });
  B("exec", "exec [-cl] [-a name] [command [argument ...]]", "replace the shell with the given command", (ctx) => {
    if (!ctx.args.length) return 0;
    const st = ctx.sh.invokeInner(ctx.args, ctx.io, [], null, ctx.sh._line);
    throw new ExitSig(st);
  });
  B("trap", "trap [-lp] [[action] signal_spec ...]", "trap signals and other events", (ctx) => {
    const sh = ctx.sh;
    sh.traps = sh.traps || {};
    if (!ctx.args.length || ctx.args[0] === "-p") {
      for (const [sig, act] of Object.entries(sh.traps)) ctx.out("trap -- " + G.quote(act) + " " + sig + "\n");
      return 0;
    }
    if (ctx.args[0] === "-l") { ctx.out(" 1) SIGHUP\t 2) SIGINT\t 3) SIGQUIT\t 4) SIGILL\t 5) SIGTRAP\n 6) SIGABRT\t 7) SIGBUS\t 8) SIGFPE\t 9) SIGKILL\t10) SIGUSR1\n11) SIGSEGV\t12) SIGUSR2\t13) SIGPIPE\t14) SIGALRM\t15) SIGTERM\n"); return 0; }
    const act = ctx.args[0];
    for (let s of ctx.args.slice(1)) {
      s = s.replace(/^SIG/, "");
      if (s === "0") s = "EXIT";
      if (act === "-" ) delete sh.traps[s]; else sh.traps[s] = act;
    }
    return 0;
  });
  const SIGNALS = ["HUP", "INT", "QUIT", "ILL", "TRAP", "ABRT", "BUS", "FPE", "KILL", "USR1", "SEGV", "USR2", "PIPE", "ALRM", "TERM",
    "STKFLT", "CHLD", "CONT", "STOP", "TSTP", "TTIN", "TTOU", "URG", "XCPU", "XFSZ", "VTALRM", "PROF", "WINCH", "IO", "PWR", "SYS"];
  B("kill", "kill [-s sigspec | -n signum | -sigspec] pid | jobspec ... or kill -l [sigspec]", "send a signal to a job or process", (ctx) => {
    const sh = ctx.sh;
    let a = ctx.args;
    if (a[0] === "-l" || a[0] === "-L") {
      if (a[1]) { const n = parseInt(a[1], 10); ctx.out((isNaN(n) ? String(SIGNALS.indexOf(a[1].replace(/^SIG/, "")) + 1) : SIGNALS[(n & 127) - 1] || "") + "\n"); return 0; }
      let s = "";
      SIGNALS.forEach((n, i) => { s += pad(i + 1, 2) + ") SIG" + n + ((i + 1) % 5 === 0 ? "\n" : "\t"); });
      ctx.out(s.replace(/\t$/, "\n"));
      return 0;
    }
    if (a[0] === "-s" || a[0] === "-n") a = a.slice(2);
    else if (a[0] && /^-/.test(a[0])) a = a.slice(1);
    if (!a.length) { ctx.err("kill: usage: kill [-s sigspec | -n signum | -sigspec] pid | jobspec ... or kill -l [sigspec]\n"); return 2; }
    let st = 0;
    for (const t of a) {
      if (/^%/.test(t)) { if (!sh.jobs.find((j) => "%" + j.id === t)) { berr(ctx, "kill: " + t + ": no such job"); st = 1; } continue; }
      if (!/^-?\d+$/.test(t)) { berr(ctx, "kill: " + t + ": arguments must be process or job IDs"); st = 1; continue; }
      if (+t === sh.pid) continue;
      berr(ctx, "kill: (" + t + ") - No such process");
      st = 1;
    }
    return st;
  });
  B("clear", "clear", "clear the terminal screen", (ctx) => { if (ctx.sh._result) ctx.sh._result.clear = true; return 0; });
  B("man", "man [section] name", "show the manual page of a command", (ctx) => {
    const args = ctx.args.filter((a) => !/^-/.test(a) && !/^[1-9]$/.test(a));
    if (!args.length) { ctx.err("What manual page do you want?\nFor example, try 'man man'.\n"); return 1; }
    let st = 0;
    for (const n of args) {
      const page = G.manPage(n);
      if (!page) { ctx.err("No manual entry for " + n + "\n"); st = 16; continue; }
      ctx.out(page);
    }
    return st;
  });
  B("info", "info [name]", "show the Info documentation of a command", (ctx) => {
    const args = ctx.args.filter((a) => !/^-/.test(a));
    if (!args.length) { ctx.out("File: dir,\tNode: Top\n\nThis sandbox has Info pages for the commands it includes.\nTry: info ls\n"); return 0; }
    const page = G.infoPage(args[0]);
    if (!page) { ctx.err("info: No menu item '" + args[0] + "' in node '(dir)Top'\n"); return 1; }
    ctx.out(page);
    return 0;
  });
  const loopCtl = (kind) => (ctx) => {
    const sh = ctx.sh;
    const n = ctx.args.length ? parseInt(ctx.args[0], 10) : 1;
    if (isNaN(n) || n < 1) { berr(ctx, kind + ": " + ctx.args[0] + ": loop count out of range"); return 1; }
    if (!sh._loopDepth) { berr(ctx, kind + ": only meaningful in a `for', `while', or `until' loop"); return 0; }
    throw new LoopSig(kind, n);
  };
  B("break", "break [n]", "exit for, while, or until loops", loopCtl("break"));
  B("continue", "continue [n]", "resume the next iteration of a loop", loopCtl("continue"));
  B("getopts", "getopts optstring name [arg ...]", "parse option arguments", (ctx) => {
    const sh = ctx.sh;
    const [optstring, name] = ctx.args;
    if (name == null) { ctx.err("getopts: usage: getopts optstring name [arg ...]\n"); return 2; }
    const args = ctx.args.length > 2 ? ctx.args.slice(2) : sh.pos;
    const silent = optstring[0] === ":";
    let optind = parseInt(sh.vars.OPTIND || "1", 10);
    if (optind !== sh._optLastInd) sh._optChar = 1;
    const arg = args[optind - 1];
    if (arg == null || arg[0] !== "-" || arg === "-" ) { sh.setVar(name, "?"); return 1; }
    if (arg === "--") { sh.vars.OPTIND = String(optind + 1); sh.setVar(name, "?"); return 1; }
    const c = arg[sh._optChar || 1];
    let k = optstring.indexOf(c);
    const advance = () => {
      sh._optChar = (sh._optChar || 1) + 1;
      if (sh._optChar >= arg.length) { optind++; sh._optChar = 1; }
    };
    delete sh.vars.OPTARG;
    if (k < 0 || c === ":") {
      advance();
      sh.vars.OPTIND = String(optind); sh._optLastInd = optind;
      sh.setVar(name, "?");
      if (silent) sh.vars.OPTARG = c; else berr(ctx, "illegal option -- " + c);
      return 0;
    }
    if (optstring[k + 1] === ":") {
      const rest = arg.slice((sh._optChar || 1) + 1);
      if (rest) { sh.vars.OPTARG = rest; optind++; }
      else if (args[optind] != null) { sh.vars.OPTARG = args[optind]; optind += 2; }
      else {
        optind++;
        sh.vars.OPTIND = String(optind); sh._optLastInd = optind; sh._optChar = 1;
        if (silent) { sh.setVar(name, ":"); sh.vars.OPTARG = c; } else { sh.setVar(name, "?"); berr(ctx, "option requires an argument -- " + c); }
        return 0;
      }
      sh._optChar = 1;
    } else advance();
    sh.vars.OPTIND = String(optind); sh._optLastInd = optind;
    sh.setVar(name, c);
    return 0;
  });
  function dirsLine(sh) {
    const home = sh.vars.HOME;
    const t = (p) => (home && (p === home || p.startsWith(home + "/")) ? "~" + p.slice(home.length) : p);
    return [sh.fs.cwd].concat(sh.dirstack).map(t).join(" ") + "\n";
  }
  B("dirs", "dirs [-clpv]", "display the directory stack", (ctx) => {
    const sh = ctx.sh;
    if (ctx.args.indexOf("-c") >= 0) { sh.dirstack = []; return 0; }
    if (ctx.args.indexOf("-v") >= 0) { [sh.fs.cwd].concat(sh.dirstack).forEach((d, i) => ctx.out(pad(i, 2) + "  " + d + "\n")); return 0; }
    ctx.out(dirsLine(sh));
    return 0;
  });
  B("pushd", "pushd [-n] [dir]", "add a directory to the top of the directory stack and change to it", (ctx) => {
    const sh = ctx.sh;
    const dir = ctx.args[0];
    const cur = sh.fs.cwd;
    if (dir == null) {
      if (!sh.dirstack.length) { berr(ctx, "pushd: no other directory"); return 1; }
      const top = sh.dirstack.shift();
      try { sh.fs.chdir(top); } catch (e) { berr(ctx, "pushd: " + top + ": " + e.message); sh.dirstack.unshift(top); return 1; }
      sh.dirstack.unshift(cur);
    } else {
      try { sh.fs.chdir(dir); } catch (e) { if (e instanceof FsError) { berr(ctx, "pushd: " + dir + ": " + e.message); return 1; } throw e; }
      sh.dirstack.unshift(cur);
    }
    sh.vars.OLDPWD = cur; sh.vars.PWD = sh.fs.cwd;
    ctx.out(dirsLine(sh));
    return 0;
  });
  B("popd", "popd [-n] [+N | -N]", "remove the top directory from the stack and change to the new top", (ctx) => {
    const sh = ctx.sh;
    if (!sh.dirstack.length) { berr(ctx, "popd: directory stack empty"); return 1; }
    const top = sh.dirstack.shift();
    const cur = sh.fs.cwd;
    try { sh.fs.chdir(top); } catch (e) { berr(ctx, "popd: " + top + ": " + e.message); return 1; }
    sh.vars.OLDPWD = cur; sh.vars.PWD = sh.fs.cwd;
    ctx.out(dirsLine(sh));
    return 0;
  });
  const SHOPTS = ["autocd", "cdspell", "checkwinsize", "cmdhist", "dotglob", "expand_aliases", "extglob", "failglob", "globstar",
    "histappend", "nocaseglob", "nocasematch", "nullglob"];
  B("shopt", "shopt [-pqsu] [-o] [optname ...]", "set and unset shell options", (ctx) => {
    const sh = ctx.sh;
    sh.shopt = sh.shopt || { expand_aliases: sh.interactive, checkwinsize: true, cmdhist: true, histappend: true };
    let mode = null, q = false;
    const names = [];
    for (const a of ctx.args) {
      if (a === "-s") mode = true; else if (a === "-u") mode = false; else if (a === "-q") q = true; else if (!/^-/.test(a)) names.push(a);
    }
    if (mode != null) {
      for (const n of names) {
        if (SHOPTS.indexOf(n) < 0) { berr(ctx, "shopt: " + n + ": invalid shell option name"); return 1; }
        sh.shopt[n] = mode;
      }
      return 0;
    }
    let st = 0;
    for (const n of names.length ? names : SHOPTS) {
      if (SHOPTS.indexOf(n) < 0) { berr(ctx, "shopt: " + n + ": invalid shell option name"); st = 1; continue; }
      if (!sh.shopt[n]) st = names.length ? 1 : st;
      if (!q) ctx.out(n.padEnd(15) + "\t" + (sh.shopt[n] ? "on" : "off") + "\n");
    }
    return st;
  });
  const mapfile = (ctx) => {
    const sh = ctx.sh;
    let strip = false, count = 0, skip = 0, delim = "\n";
    const a = ctx.args;
    let i = 0;
    for (; i < a.length && /^-/.test(a[i]); i++) {
      if (a[i] === "-t") strip = true;
      else if (a[i] === "-n") count = parseInt(a[++i], 10);
      else if (a[i] === "-s") skip = parseInt(a[++i], 10);
      else if (a[i] === "-d") delim = a[++i] || "\0";
    }
    const name = a[i] || "MAPFILE";
    const arr = [];
    let r;
    let n = 0;
    while ((r = ctx.readLine(delim)) != null) {
      if (r.eof && r.text === "") break;
      if (n++ < skip) continue;
      arr.push(strip || r.eof ? r.text : r.text + delim);
      if (count && arr.length >= count) break;
    }
    sh.vars[name] = arr;
    return 0;
  };
  B("mapfile", "mapfile [-d delim] [-n count] [-s count] [-t] [array]", "read lines from the standard input into an array variable", mapfile);
  B("readarray", "readarray [-d delim] [-n count] [-s count] [-t] [array]", "read lines into an array variable (same as mapfile)", mapfile);
  B("bg", "bg [job_spec ...]", "move jobs to the background", (ctx) => { berr(ctx, "bg: current: no such job"); return 1; });
  B("fg", "fg [job_spec]", "move a job to the foreground", (ctx) => { berr(ctx, "fg: current: no such job"); return 1; });
  B("disown", "disown [-h] [-ar] [jobspec ... | pid ...]", "remove jobs from the current shell", () => 0);
  B("times", "times", "display process times", (ctx) => { ctx.out("0m0.012s 0m0.004s\n0m0.000s 0m0.000s\n"); return 0; });
  B("ulimit", "ulimit [-SHabcdefiklmnpqrstuvxPRT] [limit]", "modify shell resource limits", (ctx) => {
    ctx.out(ctx.args.indexOf("-n") >= 0 ? "1024\n" : ctx.args.indexOf("-a") >= 0 ? "open files                          (-n) 1024\nmax user processes                  (-u) 31337\n" : "unlimited\n");
    return 0;
  });
  B("enable", "enable [-a] [-dnps] [-f filename] [name ...]", "enable and disable shell builtins", (ctx) => {
    const sh = ctx.sh;
    sh.disabled = sh.disabled || {};
    if (ctx.args[0] === "-n") { for (const n of ctx.args.slice(1)) sh.disabled[n] = true; return 0; }
    if (!ctx.args.length) { for (const n of Object.keys(G.builtins).sort(cmpBytes)) if (!sh.disabled[n]) ctx.out("enable " + n + "\n"); return 0; }
    for (const n of ctx.args) delete sh.disabled[n];
    return 0;
  });
  B("caller", "caller [expr]", "return the context of the current subroutine call", (ctx) => (ctx.sh._funcDepth ? (ctx.out(ctx.sh._line + " main\n"), 0) : 1));
  B("compgen", "compgen [-abcdefgjksuv] [-W wordlist] [word]", "display possible completions", (ctx) => {
    const sh = ctx.sh;
    let word = "", kinds = [], wl = null;
    for (let i = 0; i < ctx.args.length; i++) {
      const a = ctx.args[i];
      if (a === "-W") wl = ctx.args[++i];
      else if (/^-[abcdefgjksuv]+$/.test(a)) kinds.push(...a.slice(1));
      else word = a;
    }
    let c = [];
    if (wl != null) c = c.concat(wl.split(/\s+/).filter(Boolean));
    if (kinds.indexOf("c") >= 0 || kinds.indexOf("b") >= 0) c = c.concat(Object.keys(G.builtins));
    if (kinds.indexOf("c") >= 0) c = c.concat(Object.keys(G.programs), Object.keys(sh.funcs), Object.keys(sh.aliases), KEYWORDS);
    if (kinds.indexOf("a") >= 0) c = c.concat(Object.keys(sh.aliases));
    if (kinds.indexOf("v") >= 0) c = c.concat(Object.keys(sh.vars));
    if (kinds.indexOf("f") >= 0 || kinds.indexOf("d") >= 0) {
      try { c = c.concat(sh.fs.glob(escapeGlob(word) + "*").filter((p) => kinds.indexOf("f") >= 0 || sh.fs.isDir(p))); } catch (e) { /* none */ }
    }
    c = Array.from(new Set(c.filter((x) => x.startsWith(word)))).sort(cmpBytes);
    if (!c.length) return 1;
    ctx.out(c.join("\n") + "\n");
    return 0;
  });
  B("bash", "bash [-c command [name [arg ...]]] [file [arg ...]]", "run a new copy of the shell", (ctx) => ctx.sh.runBash(ctx.argv, ctx.io, [], null), { builtin: false, ownHelp: true });
  B("sh", "sh [-c command] [file [arg ...]]", "run a new copy of the shell", (ctx) => ctx.sh.runBash(ctx.argv, ctx.io, [], null), { builtin: false, ownHelp: true });

  /* ---------------------------------------------------------------- */
  /* explain(line): annotate each token for an explainshell-style pane  */
  /* ---------------------------------------------------------------- */
  const OP_NOTES = {
    "|": "pipe: the output of the command on the left becomes the input of the command on the right",
    "|&": "pipe both the output and the error messages of the left command into the right command",
    "&&": "AND: run the next command only if the previous one succeeded (exit status 0)",
    "||": "OR: run the next command only if the previous one failed",
    ";": "run the commands one after the other",
    "&": "run the command in the background",
    "(": "start a subshell: the commands inside run in a copy of the shell",
    ")": "end of the subshell",
    ";;": "end of this case branch",
  };
  const REDIR_NOTES = {
    ">": "send the output (stdout) to a file, replacing what it held",
    ">>": "append the output (stdout) to the end of a file",
    "<": "read the input (stdin) from a file",
    "2>": "send error messages (stderr) to a file",
    "2>>": "append error messages (stderr) to a file",
    "&>": "send both output and error messages to a file",
    "&>>": "append both output and error messages to a file",
    "2>&1": "send error messages (stderr) to the same place as the output (stdout)",
    ">&2": "send the output (stdout) to where error messages go (stderr)",
    "1>&2": "send the output (stdout) to where error messages go (stderr)",
    "<<": "here-document: the lines that follow, up to the end marker, become the input",
    "<<-": "here-document with leading tabs removed",
    "<<<": "here-string: the word that follows becomes the input",
    ">|": "send the output to a file even when noclobber is set",
    "<>": "open a file for reading and writing as the input",
  };
  const KEYWORD_NOTES = {
    if: "start a condition: run the next commands, then check their exit status", then: "the commands to run when the condition succeeded",
    elif: "another condition, tried when the ones before failed", else: "the commands to run when no condition succeeded",
    fi: "end of the if block", for: "loop: run the body once for each word", in: "the list of words the loop goes through",
    do: "start of the loop body", done: "end of the loop body", while: "loop while the condition succeeds",
    until: "loop until the condition succeeds", case: "compare a word against patterns", esac: "end of the case block",
    function: "define a function", "{": "start of a group of commands", "}": "end of the group", "!": "invert the exit status of the pipeline",
    "[[": "start a conditional expression (bash)", "]]": "end of the conditional expression", time: "time how long the pipeline takes",
  };
  function flagNote(def, w) {
    const f = (def && def.flags) || {};
    if (f[w] != null) return f[w];
    if (/^--[^=]+=/.test(w)) {
      const k = w.slice(0, w.indexOf("="));
      if (f[k] != null) return f[k] + " (value: " + w.slice(k.length + 1) + ")";
      const k2 = Object.keys(f).find((x) => x.startsWith(k + "="));
      if (k2) return f[k2] + " (value: " + w.slice(k.length + 1) + ")";
    }
    if (/^--/.test(w)) {
      const k = Object.keys(f).find((x) => x.replace(/[=[].*$/, "") === w);
      if (k) return f[k];
      const pre = Object.keys(f).filter((x) => x.startsWith(w));
      if (pre.length === 1) return f[pre[0]];
      return null;
    }
    if (/^-[A-Za-z0-9]{2,}$/.test(w)) {
      const notes = [];
      for (let i = 1; i < w.length; i++) {
        const k = "-" + w[i];
        const fk = Object.keys(f).find((x) => x === k || x.startsWith(k + " ") || x.startsWith(k + ","));
        if (fk == null) { notes.push(k + ": " + (/^[0-9]$/.test(w[i]) ? "value " + w.slice(i) : "(not described here)")); if (/^[0-9]$/.test(w[i])) break; continue; }
        notes.push(k + ": " + f[fk]);
      }
      return notes.join("; ");
    }
    const fk = Object.keys(f).find((x) => x.startsWith(w + " ") || x.startsWith(w + ","));
    return fk ? f[fk] : null;
  }
  G.explain = (line, sh) => {
    const out = [];
    try {
      line = String(line == null ? "" : line);
      const lx = new Lexer(line);
      let cmdPos = true, def = null, cmdName = null, pendingRedir = false, inCase = false;
      let guard = 0;
      for (;;) {
        if (guard++ > 2000) break;
        let t;
        try { t = lx.next(); } catch (e) {
          out.push({ text: line.slice(lx.i), kind: "string", note: "unfinished quote or bracket", start: lx.i, end: line.length });
          break;
        }
        if (t.t === "EOF") break;
        const text = line.slice(t.s, t.e);
        if (t.t === "NL") { cmdPos = true; def = null; continue; }
        if (t.t === "IO") {
          const op = lx.next();
          const full = line.slice(t.s, op.e);
          let target = null;
          if (op.v === ">&" || op.v === "<&") {
            const w = lx.peek();
            if (w.t === "W" && /^[0-9]+-?$|^-$/.test(w.v)) { lx.next(); target = w; }
          }
          const key = target ? full + line.slice(target.s, target.e) : full;
          const endAt = target ? target.e : op.e;
          out.push({ text: line.slice(t.s, endAt), kind: "redir", note: REDIR_NOTES[key.replace(/\s+/g, "")] || REDIR_NOTES[t.v + op.v] || "redirection of file descriptor " + t.v, start: t.s, end: endAt });
          pendingRedir = !target;
          continue;
        }
        if (t.t === "OP") {
          if (REDIR_OPS.has(t.v)) {
            let target = null;
            if (t.v === ">&" || t.v === "<&") {
              const w = lx.peek();
              if (w.t === "W" && /^[0-9]+-?$|^-$/.test(w.v)) { lx.next(); target = w; }
            }
            const endAt = target ? target.e : t.e;
            const key = line.slice(t.s, endAt).replace(/\s+/g, "");
            out.push({ text: line.slice(t.s, endAt), kind: "redir", note: REDIR_NOTES[key] || REDIR_NOTES[t.v] || "redirection", start: t.s, end: endAt });
            pendingRedir = !target;
            continue;
          }
          out.push({ text, kind: "op", note: OP_NOTES[t.v] || (t.v === "((" ? "arithmetic evaluation" : "operator"), start: t.s, end: t.e });
          if (t.v !== ")") { cmdPos = true; def = null; }
          continue;
        }
        // words
        const w = t.v;
        const hasQuote = /['"]/.test(w) || /^\$'/.test(w);
        if (pendingRedir) {
          pendingRedir = false;
          out.push({ text, kind: "arg", note: /^[A-Z]+$/.test(w) ? "the end marker of the here-document" : "the file this redirection uses", start: t.s, end: t.e });
          continue;
        }
        if (cmdPos) {
          if (inCase && w !== "esac") { out.push({ text, kind: "string", note: "a pattern for this case branch", start: t.s, end: t.e }); continue; }
          if (KEYWORD_NOTES[w]) {
            out.push({ text, kind: "op", note: "shell keyword: " + KEYWORD_NOTES[w], start: t.s, end: t.e });
            if (w === "esac") inCase = false;
            if (w === "for" || w === "case") { cmdPos = false; cmdName = w; def = null; }
            continue;
          }
          const am = ASSIGN_RE.exec(w);
          if (am) { out.push({ text, kind: "var", note: "set the variable " + am[1] + (am[3] ? " (append)" : "") + " to " + (w.slice(am[0].length) ? "the value after =" : "an empty value"), start: t.s, end: t.e }); continue; }
          cmdName = w.replace(/^\\/, "");
          def = G.commands[cmdName] || null;
          let note;
          if (sh && sh.aliases && sh.aliases[cmdName] != null) note = "alias for: " + sh.aliases[cmdName];
          else if (sh && sh.funcs && sh.funcs[cmdName]) note = "a shell function defined in this session";
          else if (def) note = (def.builtin ? "shell builtin: " : "") + (def.summary || "") + (def.pkg && !def.builtin ? " (GNU " + def.pkg + ")" : "");
          else if (/\//.test(cmdName)) note = "run the program or script at this path";
          else if (G.knownButMissing.has(cmdName)) note = "a GNU program this sandbox does not include";
          else note = "command (not known to this sandbox)";
          out.push({ text, kind: "cmd", note, start: t.s, end: t.e });
          cmdPos = false;
          continue;
        }
        if (cmdName === "case") {
          out.push({ text, kind: w === "in" ? "op" : "string", note: w === "in" ? "shell keyword: the patterns follow" : "the word to compare", start: t.s, end: t.e });
          if (w === "in") { inCase = true; cmdPos = true; cmdName = null; }
          continue;
        }
        if (cmdName === "for" && (w === "in" || w === "do")) { out.push({ text, kind: "op", note: "shell keyword: " + KEYWORD_NOTES[w], start: t.s, end: t.e }); if (w === "do") cmdPos = true; continue; }
        if (/^-/.test(w) && w !== "-" && !hasQuote) {
          const note = flagNote(def, w);
          out.push({ text, kind: "flag", note: note || (w === "--" ? "end of options: what follows are operands" : "an option of " + cmdName), start: t.s, end: t.e });
          continue;
        }
        if (/^\$[A-Za-z_{]/.test(w) && !/[\s]/.test(w)) {
          const nm = (/^\$\{?([A-Za-z_][A-Za-z0-9_]*)/.exec(w) || [])[1];
          let val = sh && nm ? sh.getVar(nm) : undefined;
          out.push({ text, kind: "var", note: "the value of the variable " + nm + (val != null ? " (now: " + JSON.stringify(String(val).slice(0, 60)) + ")" : " (not set now)"), start: t.s, end: t.e });
          continue;
        }
        if (/^\$\(/.test(w)) { out.push({ text, kind: "string", note: "command substitution: replaced by the output of the command inside", start: t.s, end: t.e }); continue; }
        if (hasQuote) { out.push({ text, kind: "string", note: /^'/.test(w) ? "a quoted string: the shell takes it literally" : "a quoted string: variables inside are still expanded", start: t.s, end: t.e }); continue; }
        let note = "an argument";
        if (hasGlobMagic(w)) note = "a pattern: the shell replaces it with the matching file names";
        else if (/^\{.*[,.].*\}$|\{.*\}/.test(w) && /[,.]{1,2}/.test(w)) note = "brace expansion: the shell turns it into several words";
        else if (w[0] === "~") note = "a path starting at a home directory";
        else if (sh) {
          try {
            const n = sh.fs.stat(w);
            note = n.type === "dir" ? "a directory" : "a file";
          } catch (e) { /* not a path */ }
        }
        out.push({ text, kind: "arg", note, start: t.s, end: t.e });
      }
    } catch (e) { /* never throw from explain */ }
    return out;
  };

  /* ---------------------------------------------------------------- */
  /* Tab completion                                                     */
  /* ---------------------------------------------------------------- */
  function complete(sh, line) {
    const m = /(?:\\.|[^\s;|&<>()])*$/.exec(line);
    let word = m ? m[0] : "";
    const from = line.length - word.length;
    const before = line.slice(0, from);
    const bt = before.replace(/\s+$/, "");
    const cmdPos = bt === "" || /(\|\||&&|[;|&(`]|\$\(|\b(then|do|else|elif|sudo|time|xargs|exec|command|env|nohup|nice|watch|!))$/.test(bt) && !/[<>]$/.test(bt);
    const uniq = (a) => Array.from(new Set(a)).sort(cmpBytes);
    const unesc = (s) => s.replace(/\\(.)/g, "$1");
    const esc = (s) => s.replace(/([\s'"\\$`&;|<>()*?[\]#!{}])/g, "\\$1");
    // $VAR
    const vm = /\$\{?([A-Za-z_][A-Za-z0-9_]*)?$/.exec(word);
    if (vm && word.lastIndexOf("$") >= 0) {
      const k = word.lastIndexOf("$");
      const brace = word[k + 1] === "{";
      const pre = vm[1] || "";
      const names = Object.keys(sh.vars).concat(["HOME", "PATH", "PWD", "USER", "RANDOM"]).filter((n) => n.startsWith(pre));
      return { candidates: uniq(names).map((n) => word.slice(0, k) + "$" + (brace ? "{" + n + "}" : n)), replaceFrom: from };
    }
    if (cmdPos && word.indexOf("/") < 0) {
      const names = Object.keys(G.builtins).concat(Object.keys(G.programs), Object.keys(sh.funcs), Object.keys(sh.aliases), KEYWORDS.filter((k) => k.length > 1));
      for (const d of (sh.vars.PATH || "").split(":")) { try { names.push(...sh.fs.readdir(d || ".")); } catch (e) { /* skip */ } }
      const c = uniq(names.filter((n) => n.startsWith(word) && n !== "[" ));
      return { candidates: c, replaceFrom: from };
    }
    if (/^-/.test(word)) {
      const segs = before.split(/\|\||&&|[;|&(]/);
      const seg = segs[segs.length - 1].trim().split(/\s+/);
      let name = seg[0] || "";
      if ((name === "sudo" || name === "time" || name === "command") && seg[1]) name = seg[1];
      const def = G.commands[name];
      if (def && def.flags) {
        const flags = Object.keys(def.flags).map((k) => k.split(/[ ,=[]/)[0]).filter((k) => k.startsWith(word));
        if (/^--/.test(word) && !G.builtins[name]) flags.push(...["--help", "--version"].filter((k) => k.startsWith(word)));
        return { candidates: uniq(flags), replaceFrom: from };
      }
      return { candidates: [], replaceFrom: from };
    }
    // paths
    let w = unesc(word);
    let dirPart = w.slice(0, w.lastIndexOf("/") + 1);
    const base = w.slice(dirPart.length);
    let lookDir = dirPart;
    if (/^~/.test(dirPart)) {
      const tm = /^~([^/]*)/.exec(dirPart);
      lookDir = sh.tildeValue(tm[1]) + dirPart.slice(tm[0].length);
    } else if (/^~[^/]*$/.test(w) && !dirPart) {
      const users = sh.fs.users().map((u) => "~" + u.name).filter((u) => u.startsWith(w));
      return { candidates: uniq(users.map((u) => u + "/")), replaceFrom: from };
    }
    let names;
    try { names = sh.fs.readdir(lookDir || "."); } catch (e) { return { candidates: [], replaceFrom: from }; }
    const wantDirs = /\b(cd|pushd|rmdir)\s+$/.test(before) || /^\s*(cd|pushd|rmdir)\s/.test(before.split(/[;|&]/).pop());
    const c = [];
    for (const n of names) {
      if (!n.startsWith(base)) continue;
      if (n[0] === "." && base[0] !== ".") continue;
      const isDir = sh.fs.isDir((lookDir || "./") + n);
      if (wantDirs && !isDir) continue;
      c.push(esc(dirPart) + esc(n) + (isDir ? "/" : ""));
    }
    return { candidates: uniq(c), replaceFrom: from };
  }
  G.complete = (line, sh) => complete(sh, line);

  /* ---------------------------------------------------------------- */
  /* Creating a sandbox                                                 */
  /* ---------------------------------------------------------------- */
  G.createShell = (opts) => {
    opts = opts || {};
    const fs = new VFS({ clock: { t: opts.now || G.NOW } });
    if (opts.seed !== false) G.seed(fs);
    const home = "/home/learner";
    const files = opts.files || {};
    const list = Array.isArray(files) ? files : Object.keys(files).map((p) => ({ path: p, data: files[p] }));
    for (const f of list) {
      const p = f.path[0] === "/" ? f.path : home + "/" + f.path;
      const parts = p.split("/").filter(Boolean);
      for (let i = 1; i < parts.length; i++) {
        const d = "/" + parts.slice(0, i).join("/");
        if (!fs.lexists(d)) fs._put(d, "dir", { mode: 0o755, uid: 1000, gid: 1000 });
      }
      if (f.type === "dir" || /\/$/.test(f.path)) fs._put(p.replace(/\/$/, ""), "dir", { mode: f.mode || 0o755, uid: 1000, gid: 1000 });
      else if (f.type === "symlink") fs._put(p, "symlink", { target: f.target, uid: 1000, gid: 1000 });
      else fs._put(p, "file", { data: String(f.data == null ? "" : f.data), mode: f.mode || 0o644, uid: 1000, gid: 1000, mtime: f.mtime || G.NOW });
    }
    try { fs.chdir(opts.cwd || home); } catch (e) { fs.cwd = "/"; }
    const sh = new Shell(fs, opts);
    sh.vars.PWD = fs.cwd;
    G.fs = fs;
    if (sh.interactive && opts.rc !== false && fs.exists(home + "/.bashrc")) {
      try { sh.run("source ~/.bashrc", { noHistory: true, noJobs: true }); } catch (e) { /* a broken rc must not break the shell */ }
    }
    sh.lastStatus = 0;
    return sh;
  };
})();
