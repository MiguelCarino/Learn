/* =====================================================================
   Carino Learn — GNU toolchain commands (teaching simulations)
   gcc cc g++ c++ cpp as ld nm objdump readelf strings size strip ar ranlib
   addr2line gdb make autoconf autoheader autoreconf automake aclocal libtool
   libtoolize m4 bison yacc flex gperf gettext ngettext msgfmt msgmerge
   msginit xgettext makeinfo texi2any install-info help2man indent cflow hello

   How it fits together
   - A tiny C front end (preprocessor, parser, type checker) prints GCC-style
     diagnostics and feeds two back ends: an x86-64 code generator (for -S,
     objdump, nm, size, addr2line, gdb addresses) and an interpreter that
     runs the program. Object files and executables are ELF-looking byte
     strings ("\x7fELF" + a real 64-byte header) that carry the preprocessed
     source as JSON after a marker; GNUSH.binfmt.elf runs them.
   - make, m4 and the gettext tools are real (small) implementations; the
     Autotools, bison, flex, gperf and makeinfo produce plausible output.
   Everything is a teaching simulation (def.sim = true).
   ===================================================================== */
(() => {
  "use strict";
  const G = window.GNUSH;
  if (!G || !G.register) return;

  const GCC_VER = "16.2.1";
  const GCC_FULL = "16.2.1 20261029 (Red Hat 16.2.1-3)";
  const BINUTILS_VER = "2.47.20260726";
  const LQ = "‘", RQ = "’";            // GCC quotes in a UTF-8 locale
  const q = (s) => LQ + s + RQ;
  const MARK = "\x00GNUSH-CC\x00";               // where our payload starts
  const ESC = { n: "\n", t: "\t", r: "\r", "0": "\0", a: "\x07", b: "\b", f: "\f", v: "\v", "\\": "\\", "'": "'", '"': '"', "?": "?", e: "\x1b" };

  const hex = (n, w) => { let s = (n >>> 0 === n ? n : Number(n)).toString(16); if (w) while (s.length < w) s = "0" + s; return s; };
  const hex64 = (n) => hex(n, 16);
  const dirOf = (p) => { const k = p.lastIndexOf("/"); return k < 0 ? "." : k === 0 ? "/" : p.slice(0, k); };
  const baseOf = (p) => p.slice(p.lastIndexOf("/") + 1);
  const stripExt = (p) => { const b = baseOf(p); const k = b.lastIndexOf("."); return k > 0 ? b.slice(0, k) : b; };
  const extOf = (p) => { const b = baseOf(p); const k = b.lastIndexOf("."); return k > 0 ? b.slice(k + 1) : ""; };
  const join = (d, f) => (f.charAt(0) === "/" ? f : (d === "." ? f : d.replace(/\/$/, "") + "/" + f));
  function readText(ctx, p) { return ctx.fs.read(p); }
  function tryRead(fs, p) { try { const st = fs.stat(p); if (st.type === "dir") return null; return fs.read(p); } catch (e) { if (e instanceof G.FsError) return null; throw e; } }
  function writeFile(ctx, p, data, mode) {
    ctx.fs.write(p, data);
    if (mode != null) { try { ctx.fs.chmod(p, mode & ~(ctx.fs.umask == null ? 0o022 : ctx.fs.umask)); } catch (e) { if (!(e instanceof G.FsError)) throw e; } }
  }
  function lev(a, b) {
    const m = a.length, n = b.length;
    const d = []; for (let i = 0; i <= m; i++) { d[i] = [i]; }
    for (let j = 1; j <= n; j++) d[0][j] = j;
    for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[m][n];
  }
  function suggest(name, cands) {
    let best = null, bd = Infinity;
    for (const c of cands) {
      if (c === name || c.startsWith("__")) continue;
      const d = lev(name, c);
      // gcc's get_edit_distance_cutoff(): lengths within one of each other round down
      const mx = Math.max(name.length, c.length), mn = Math.min(name.length, c.length);
      const lim = mx <= 1 ? 0 : mx - mn <= 1 ? Math.max(Math.floor(mx / 3), 1) : Math.floor((mx + 2) / 3);
      if (d > lim) continue;
      // on a tie the later declaration wins (gcc looks through the bindings newest first)
      if (d <= bd) { bd = d; best = c; }
    }
    return best;
  }
  // display column (tabs to 8) of a 0-based index in a line
  function dcol(line, idx) { let c = 0; for (let i = 0; i < idx && i < line.length; i++) c = line[i] === "\t" ? (c + 8) - (c % 8) : c + 1; return c + 1; }
  const expandTabs = (s) => { let o = "", c = 0; for (const ch of s) { if (ch === "\t") { const n = 8 - (c % 8); o += " ".repeat(n); c += n; } else { o += ch; c++; } } return o; };
  const pad = (s, w) => { s = String(s); while (s.length < w) s = " " + s; return s; };
  const rpad = (s, w) => { s = String(s); while (s.length < w) s += " "; return s; };
  function le(n, bytes) { let s = ""; let v = BigInt.asUintN(bytes * 8, BigInt(Math.trunc(Number(n)))); for (let i = 0; i < bytes; i++) { s += String.fromCharCode(Number(v & 0xffn)); v >>= 8n; } return s; }
  function cEscape(s) {  // for .string directives and gdb
    let o = "";
    for (const ch of s) {
      const c = ch.charCodeAt(0);
      if (ch === "\n") o += "\\n"; else if (ch === "\t") o += "\\t"; else if (ch === '"') o += '\\"'; else if (ch === "\\") o += "\\\\";
      else if (c < 32 || c >= 127) o += "\\" + c.toString(8).padStart(3, "0"); else o += ch;
    }
    return o;
  }

  /* ---------------------------------------------------------------- */
  /* System headers (also written to /usr/include in every sandbox)     */
  /* ---------------------------------------------------------------- */
  const H = {};
  H["stdc-predef.h"] = `/* Copyright (C) 1991-2026 Free Software Foundation, Inc.
   This file is part of the GNU C Library.  */
#ifndef _STDC_PREDEF_H
#define _STDC_PREDEF_H 1
#define __STDC_IEC_559__ 1
#define __STDC_ISO_10646__ 201706L
#endif
`;
  H["stddef.h"] = `#ifndef _STDDEF_H
#define _STDDEF_H
typedef unsigned long size_t;
typedef long ptrdiff_t;
typedef int wchar_t;
#define NULL ((void *)0)
#define offsetof(TYPE, MEMBER) __builtin_offsetof (TYPE, MEMBER)
#endif
`;
  H["stdio.h"] = `/* Define ISO C stdio on top of C++ iostreams.
   Copyright (C) 1991-2026 Free Software Foundation, Inc.
   This file is part of the GNU C Library.  */
#ifndef _STDIO_H
#define _STDIO_H 1
typedef unsigned long size_t;
typedef struct _IO_FILE FILE;
#define NULL ((void *)0)
#define EOF (-1)
#define BUFSIZ 8192
#define SEEK_SET 0
#define SEEK_CUR 1
#define SEEK_END 2
extern FILE *stdin;
extern FILE *stdout;
extern FILE *stderr;
#define stdin stdin
#define stdout stdout
#define stderr stderr
extern int remove (const char *__filename);
extern int rename (const char *__old, const char *__new);
extern int fclose (FILE *__stream);
extern int fflush (FILE *__stream);
extern FILE *fopen (const char *__restrict __filename, const char *__restrict __modes);
extern int fprintf (FILE *__restrict __stream, const char *__restrict __format, ...);
extern int printf (const char *__restrict __format, ...);
extern int sprintf (char *__restrict __s, const char *__restrict __format, ...);
extern int snprintf (char *__restrict __s, size_t __maxlen, const char *__restrict __format, ...);
extern int fscanf (FILE *__restrict __stream, const char *__restrict __format, ...);
extern int scanf (const char *__restrict __format, ...);
extern int sscanf (const char *__restrict __s, const char *__restrict __format, ...);
extern int fgetc (FILE *__stream);
extern int getc (FILE *__stream);
extern int getchar (void);
extern int fputc (int __c, FILE *__stream);
extern int putc (int __c, FILE *__stream);
extern int putchar (int __c);
extern char *fgets (char *__restrict __s, int __n, FILE *__restrict __stream);
extern int fputs (const char *__restrict __s, FILE *__restrict __stream);
extern int puts (const char *__s);
extern int ungetc (int __c, FILE *__stream);
extern size_t fread (void *__restrict __ptr, size_t __size, size_t __n, FILE *__restrict __stream);
extern size_t fwrite (const void *__restrict __ptr, size_t __size, size_t __n, FILE *__restrict __s);
extern int fseek (FILE *__stream, long int __off, int __whence);
extern long int ftell (FILE *__stream);
extern void rewind (FILE *__stream);
extern int feof (FILE *__stream);
extern int ferror (FILE *__stream);
extern void perror (const char *__s);
#endif
`;
  H["stdlib.h"] = `#ifndef _STDLIB_H
#define _STDLIB_H 1
typedef unsigned long size_t;
#define NULL ((void *)0)
#define EXIT_FAILURE 1
#define EXIT_SUCCESS 0
#define RAND_MAX 2147483647
extern double atof (const char *__nptr);
extern int atoi (const char *__nptr);
extern long int atol (const char *__nptr);
extern double strtod (const char *__restrict __nptr, char **__restrict __endptr);
extern long int strtol (const char *__restrict __nptr, char **__restrict __endptr, int __base);
extern unsigned long int strtoul (const char *__restrict __nptr, char **__restrict __endptr, int __base);
extern int rand (void);
extern void srand (unsigned int __seed);
extern void *malloc (size_t __size);
extern void *calloc (size_t __nmemb, size_t __size);
extern void *realloc (void *__ptr, size_t __size);
extern void free (void *__ptr);
extern void abort (void);
extern void exit (int __status);
extern char *getenv (const char *__name);
extern int system (const char *__command);
extern void qsort (void *__base, size_t __nmemb, size_t __size, int (*__compar) (const void *, const void *));
extern int abs (int __x);
extern long int labs (long int __x);
#endif
`;
  H["string.h"] = `#ifndef _STRING_H
#define _STRING_H 1
typedef unsigned long size_t;
#define NULL ((void *)0)
extern void *memcpy (void *__restrict __dest, const void *__restrict __src, size_t __n);
extern void *memmove (void *__dest, const void *__src, size_t __n);
extern void *memset (void *__s, int __c, size_t __n);
extern int memcmp (const void *__s1, const void *__s2, size_t __n);
extern char *strcpy (char *__restrict __dest, const char *__restrict __src);
extern char *strncpy (char *__restrict __dest, const char *__restrict __src, size_t __n);
extern char *strcat (char *__restrict __dest, const char *__restrict __src);
extern char *strncat (char *__restrict __dest, const char *__restrict __src, size_t __n);
extern int strcmp (const char *__s1, const char *__s2);
extern int strncmp (const char *__s1, const char *__s2, size_t __n);
extern char *strdup (const char *__s);
extern char *strchr (const char *__s, int __c);
extern char *strrchr (const char *__s, int __c);
extern char *strstr (const char *__haystack, const char *__needle);
extern char *strtok (char *__restrict __s, const char *__restrict __delim);
extern size_t strlen (const char *__s);
extern char *strerror (int __errnum);
#endif
`;
  H["math.h"] = `#ifndef _MATH_H
#define _MATH_H 1
#define M_PI 3.14159265358979323846
#define M_E 2.7182818284590452354
#define INFINITY (__builtin_inff ())
#define NAN (__builtin_nanf (""))
extern double sqrt (double __x);
extern double pow (double __x, double __y);
extern double fabs (double __x);
extern double floor (double __x);
extern double ceil (double __x);
extern double round (double __x);
extern double trunc (double __x);
extern double fmod (double __x, double __y);
extern double sin (double __x);
extern double cos (double __x);
extern double tan (double __x);
extern double asin (double __x);
extern double acos (double __x);
extern double atan (double __x);
extern double atan2 (double __y, double __x);
extern double exp (double __x);
extern double log (double __x);
extern double log10 (double __x);
extern double log2 (double __x);
extern double hypot (double __x, double __y);
extern double cbrt (double __x);
#endif
`;
  H["ctype.h"] = `#ifndef _CTYPE_H
#define _CTYPE_H 1
extern int isalnum (int);
extern int isalpha (int);
extern int iscntrl (int);
extern int isdigit (int);
extern int islower (int);
extern int isgraph (int);
extern int isprint (int);
extern int ispunct (int);
extern int isspace (int);
extern int isupper (int);
extern int isxdigit (int);
extern int tolower (int __c);
extern int toupper (int __c);
#endif
`;
  H["stdbool.h"] = `#ifndef _STDBOOL_H
#define _STDBOOL_H
#define bool _Bool
#define true 1
#define false 0
#endif
`;
  H["limits.h"] = `#ifndef _LIBC_LIMITS_H_
#define _LIBC_LIMITS_H_ 1
#define CHAR_BIT 8
#define SCHAR_MIN (-128)
#define SCHAR_MAX 127
#define UCHAR_MAX 255
#define CHAR_MIN SCHAR_MIN
#define CHAR_MAX SCHAR_MAX
#define SHRT_MIN (-32768)
#define SHRT_MAX 32767
#define USHRT_MAX 65535
#define INT_MIN (-INT_MAX - 1)
#define INT_MAX 2147483647
#define UINT_MAX 4294967295U
#define LONG_MAX 9223372036854775807L
#define LONG_MIN (-LONG_MAX - 1L)
#define ULONG_MAX 18446744073709551615UL
#define LLONG_MAX 9223372036854775807LL
#define LLONG_MIN (-LLONG_MAX - 1LL)
#endif
`;
  H["stdint.h"] = `#ifndef _STDINT_H
#define _STDINT_H 1
typedef signed char int8_t;
typedef short int int16_t;
typedef int int32_t;
typedef long int int64_t;
typedef unsigned char uint8_t;
typedef unsigned short int uint16_t;
typedef unsigned int uint32_t;
typedef unsigned long int uint64_t;
typedef long int intptr_t;
typedef unsigned long int uintptr_t;
#define INT8_MAX (127)
#define INT16_MAX (32767)
#define INT32_MAX (2147483647)
#define INT64_MAX (9223372036854775807L)
#define UINT8_MAX (255)
#define UINT16_MAX (65535)
#define UINT32_MAX (4294967295U)
#endif
`;
  H["time.h"] = `#ifndef _TIME_H
#define _TIME_H 1
typedef long int time_t;
typedef long int clock_t;
#define CLOCKS_PER_SEC ((clock_t) 1000000)
#define NULL ((void *)0)
extern time_t time (time_t *__timer);
extern clock_t clock (void);
extern double difftime (time_t __time1, time_t __time0);
#endif
`;
  H["unistd.h"] = `#ifndef _UNISTD_H
#define _UNISTD_H 1
typedef int pid_t;
extern unsigned int sleep (unsigned int __seconds);
extern int usleep (unsigned int __useconds);
extern pid_t getpid (void);
extern pid_t getppid (void);
extern unsigned int getuid (void);
#endif
`;
  H["assert.h"] = `#ifndef _ASSERT_H
#define _ASSERT_H 1
extern void __assert_fail (const char *__assertion, const char *__file, unsigned int __line, const char *__function);
#endif
#undef assert
#ifdef NDEBUG
# define assert(expr) ((void) 0)
#else
# define assert(expr) ((expr) ? (void) 0 : __assert_fail (#expr, __FILE__, __LINE__, __func__))
#endif
`;
  H["errno.h"] = `#ifndef _ERRNO_H
#define _ERRNO_H 1
extern int errno;
#define ENOENT 2
#define EACCES 13
#define EINVAL 22
#endif
`;
  H["locale.h"] = `#ifndef _LOCALE_H
#define _LOCALE_H 1
#define LC_CTYPE 0
#define LC_NUMERIC 1
#define LC_TIME 2
#define LC_COLLATE 3
#define LC_MONETARY 4
#define LC_MESSAGES 5
#define LC_ALL 6
extern char *setlocale (int __category, const char *__locale);
#endif
`;
  H["libintl.h"] = `#ifndef _LIBINTL_H
#define _LIBINTL_H 1
extern char *gettext (const char *__msgid);
extern char *dgettext (const char *__domainname, const char *__msgid);
extern char *ngettext (const char *__msgid1, const char *__msgid2, unsigned long int __n);
extern char *textdomain (const char *__domainname);
extern char *bindtextdomain (const char *__domainname, const char *__dirname);
#endif
`;
  H["stdarg.h"] = `#ifndef _STDARG_H
#define _STDARG_H
typedef char *va_list;
#endif
`;
  H["signal.h"] = `#ifndef _SIGNAL_H
#define _SIGNAL_H
#define SIGINT 2
#define SIGSEGV 11
#define SIGTERM 15
extern int raise (int __sig);
#endif
`;
  // C++: a small stand-in for libstdc++'s <iostream> (the parser turns std::cout << x,
  // std::cerr << x and std::cin >> x into stdio calls), and the <cNAME> wrappers.
  H["c++/16/iostream"] = `// Standard iostream objects -*- C++ -*-
// Copyright (C) 1997-2026 Free Software Foundation, Inc.
// This file is part of the GNU ISO C++ Library.
#ifndef _GLIBCXX_IOSTREAM
#define _GLIBCXX_IOSTREAM 1
#include <stdio.h>
#endif
`;
  for (const c of ["stdio", "stdlib", "string", "math", "ctype", "limits", "stdint", "time", "cassert", "errno", "locale", "stdarg", "signal", "stddef"]) {
    const n = c === "cassert" ? "assert" : c;
    H["c++/16/c" + n] = "// -*- C++ -*- forwarding header.\n#include <" + n + ".h>\n";
  }
  // which header declares a library function (for "include '<stdio.h>'" notes)
  const FN_HEADER = {};
  for (const [h, txt] of Object.entries(H)) {
    const re = /extern [^;(]*?\**\b([A-Za-z_]\w*) \(/g; let m;
    while ((m = re.exec(txt))) if (!FN_HEADER[m[1]]) FN_HEADER[m[1]] = h;
  }
  // GCC knows these as built-in functions (incompatible implicit declaration warning)
  const GCC_BUILTINS = new Set(("printf fprintf sprintf snprintf scanf fscanf sscanf puts putchar fputs fputc putc " +
    "malloc calloc realloc free exit abort abs labs strlen strcpy strncpy strcat strncat strcmp strncmp strchr strrchr " +
    "strstr strdup memcpy memmove memset memcmp sqrt pow fabs floor ceil round trunc fmod sin cos tan asin acos atan " +
    "atan2 exp log log10 log2 hypot cbrt isalnum isalpha iscntrl isdigit islower isgraph isprint ispunct isspace isupper " +
    "isxdigit tolower toupper").split(" "));
  const LIBM = new Set("sqrt pow floor ceil round trunc fmod sin cos tan asin acos atan atan2 exp log log10 log2 hypot cbrt".split(" "));

  G.seedHooks.push((fs) => {
    const put = (p, d) => { if (fs._put) fs._put(p, "file", { mode: 0o644, uid: 0, gid: 0, mtime: Date.UTC(2026, 9, 28, 16, 40), data: d }); };
    const dir = (p) => { if (fs._put && !fs.exists(p)) fs._put(p, "dir", { mode: 0o755, uid: 0, gid: 0, mtime: Date.UTC(2026, 9, 28, 16, 40) }); };
    dir("/usr/include"); dir("/usr/include/sys"); dir("/usr/include/c++"); dir("/usr/include/c++/16");
    for (const [n, t] of Object.entries(H)) put("/usr/include/" + n, t);
    dir("/usr/share/aclocal"); dir("/usr/share/autoconf"); dir("/usr/share/automake-1.18");
    put("/usr/share/aclocal/libtool.m4", "# libtool.m4 - Configure libtool for the host system. -*-Autoconf-*-\n");
  });

  /* ---------------------------------------------------------------- */
  /* Diagnostics (GCC format)                                           */
  /* ---------------------------------------------------------------- */
  // A Diag collects messages for one compilation and renders them the way
  // GCC 16 does in a UTF-8 locale without colour.
  class Diag {
    constructor(files, opts) {
      this.files = files || {};     // path -> text (for caret lines)
      this.opts = opts || {};
      this.out = "";
      this.errors = 0;
      this.warnings = 0;
      this.ctx = undefined;         // function context last announced
      this.werror = false;
      this.fatal = false;
    }
    lineText(file, line) {
      const t = this.files[file];
      if (t == null) return null;
      const ls = t.split("\n");
      return ls[line - 1] == null ? null : ls[line - 1];
    }
    announce(file, fnName) {
      if (fnName === this.ctx) return;
      if (fnName) this.out += file + ": In function " + q(fnName) + ":\n";
      else if (this.ctx) this.out += file + ": At top level:\n";
      this.ctx = fnName;
    }
    // loc {f, l, c}; extra: { range: [c0, c1] (display cols, inclusive start, exclusive end),
    //   fix: "text", next: {l, c0, c1} secondary line, labels: [...], fn: name, opt: "-Wfoo" }
    emit(kind, loc, msg, extra) {
      extra = extra || {};
      if (kind === "warning" && this.opts.w) return;
      let opt = extra.opt;
      if (kind === "warning" && this.werror) { kind = "error"; this.werrorCount = (this.werrorCount || 0) + 1; if (opt) opt = opt.replace(/^-W(?!error)/, "-Werror="); }
      if (kind === "error") this.errors++;
      if (kind === "warning") this.warnings++;
      if (extra.fn !== undefined && loc && loc.f) this.announce(loc.f, extra.fn);
      const where = loc ? loc.f + (loc.l ? ":" + loc.l + (loc.c ? ":" + loc.c : "") : "") + ": " : "";
      this.out += where + kind + ": " + msg + (opt ? " [" + opt + "]" : "") + "\n";
      if (loc && loc.l && !extra.noCaret) this.out += this.caret(loc, extra);
    }
    note(loc, msg, extra) { this.emit("note", loc, msg, extra); }
    caret(loc, extra) {
      if (loc.f === "<stdin>") return "";   // gcc cannot show lines it read from a pipe
      const src = this.lineText(loc.f, loc.l);
      if (src == null) return "";
      const gut = (n) => pad(n, 5) + " | ";
      const blank = "      | ";
      let s = gut(loc.l) + expandTabs(src) + "\n";
      let width = Math.max(loc.c, extra.range ? extra.range[1] - 1 : 0);
      if (extra.under) for (const [, b] of extra.under) width = Math.max(width, b);
      const marks = new Array(width + 1).fill(" ");
      if (extra.under) for (const [a, b] of extra.under) for (let c = a; c < b; c++) if (marks[c - 1] === " ") marks[c - 1] = "~";
      if (extra.range) for (let c = extra.range[0]; c < extra.range[1]; c++) marks[c - 1] = "~";
      marks[loc.c - 1] = "^";
      s += blank + marks.join("").replace(/\s+$/, "") + "\n";
      if (extra.labels && extra.labels.length) {
        // labels: [{c, text}] sorted by column; GCC draws pipes then the texts right to left
        const ls = extra.labels.slice().sort((a, b) => a.c - b.c);
        const row = (arr) => blank + arr.join("").replace(/\s+$/, "") + "\n";
        const W = Math.max(...ls.map((l) => l.c + l.text.length)) + 1;
        let pipes = new Array(W).fill(" ");
        for (const l of ls) pipes[l.c - 1] = "|";
        s += row(pipes);
        for (let k = ls.length - 1; k >= 0; k--) {
          const r = new Array(W).fill(" ");
          for (let j = 0; j < k; j++) r[ls[j].c - 1] = "|";
          const l = ls[k];
          for (let j = 0; j < l.text.length; j++) r[l.c - 1 + j] = l.text[j];
          // labels that fit side by side on one row (GCC does this when they do not overlap)
          if (k > 0 && ls[k - 1].c + ls[k - 1].text.length < l.c && ls.length === 2) {
            const p = ls[k - 1];
            for (let j = 0; j < p.text.length; j++) r[p.c - 1 + j] = p.text[j];
            s += row(r);
            break;
          }
          s += row(r);
        }
      }
      if (extra.fix != null) s += blank + " ".repeat((extra.fixCol || loc.c) - 1) + extra.fix + "\n";
      if (extra.next) {
        const n = extra.next;
        const t = this.lineText(loc.f, n.l);
        if (t != null) {
          s += gut(n.l) + expandTabs(t) + "\n";
          let m = " ".repeat(n.c0 - 1) + "~".repeat(Math.max(1, n.c1 - n.c0));
          while (m.length < loc.c) m += " ";
          s += blank + m + "\n";
        }
      }
      return s;
    }
  }

  /* ---------------------------------------------------------------- */
  /* Preprocessor                                                       */
  /* ---------------------------------------------------------------- */
  const PUNCTS = ["%:%:", "...", "<<=", ">>=", "->", "++", "--", "<<", ">>", "<=", ">=", "==", "!=", "&&", "||", "+=", "-=", "*=", "/=", "%=", "&=", "|=", "^=", "##",
    "[", "]", "(", ")", "{", "}", ".", "&", "*", "+", "-", "~", "!", "/", "%", "<", ">", "^", "|", "?", ":", ";", "=", ",", "#"];
  // pp-tokenize one logical line; tokens keep their start index (for columns)
  function ppLex(s) {
    const toks = [];
    let i = 0;
    while (i < s.length) {
      const c = s[i];
      if (c === " " || c === "\t" || c === "\r" || c === "\f" || c === "\v") { let j = i; while (j < s.length && /[ \t\r\f\v]/.test(s[j])) j++; toks.push({ t: "ws", v: s.slice(i, j), i }); i = j; continue; }
      if (/[A-Za-z_$]/.test(c)) {
        let j = i + 1; while (j < s.length && /[\w$]/.test(s[j])) j++;
        // string/char prefixes L"x" u8"x"
        if ((s[j] === '"' || s[j] === "'") && /^(L|u|U|u8)$/.test(s.slice(i, j))) { const r = lexQuoted(s, j); toks.push({ t: s[j] === '"' ? "str" : "chr", v: s.slice(i, r), i }); i = r; continue; }
        toks.push({ t: "id", v: s.slice(i, j), i }); i = j; continue;
      }
      if (/[0-9]/.test(c) || (c === "." && /[0-9]/.test(s[i + 1] || ""))) {
        let j = i + 1;
        while (j < s.length && (/[\w.]/.test(s[j]) || ((s[j] === "+" || s[j] === "-") && /[eEpP]/.test(s[j - 1])))) j++;
        toks.push({ t: "num", v: s.slice(i, j), i }); i = j; continue;
      }
      if (c === '"' || c === "'") { const r = lexQuoted(s, i); toks.push({ t: c === '"' ? "str" : "chr", v: s.slice(i, r), i, open: r > s.length || s[r - 1] !== c }); i = r; continue; }
      let p = null;
      for (const P of PUNCTS) if (s.startsWith(P, i)) { p = P; break; }
      if (p) { toks.push({ t: "p", v: p, i }); i += p.length; continue; }
      toks.push({ t: "other", v: c, i }); i++;
    }
    return toks;
  }
  function lexQuoted(s, i) {
    const qc = s[i]; let j = i + 1;
    while (j < s.length && s[j] !== qc) { if (s[j] === "\\") j++; j++; }
    return Math.min(j + 1, s.length + (j >= s.length ? 1 : 0));
  }
  const tokText = (ts) => ts.map((t) => t.v).join("");

  // Remove comments (keeping line structure) and join continuation lines.
  // Returns [{text, line}] logical lines with their first physical line.
  function ppLines(text, keepCols) {
    const src = text.replace(/\r\n/g, "\n");
    let o = "";
    let i = 0;
    while (i < src.length) {
      const c = src[i];
      if (c === '"' || c === "'") {
        let j = i + 1;
        while (j < src.length && src[j] !== c && src[j] !== "\n") { if (src[j] === "\\") j++; j++; }
        o += src.slice(i, j + 1); i = j + 1; continue;
      }
      if (c === "/" && src[i + 1] === "*") {
        let j = src.indexOf("*/", i + 2); if (j < 0) j = src.length - 2;
        const body = src.slice(i, j + 2);
        if (keepCols) o += body.replace(/[^\n]/g, " ");
        else { const nl = (body.match(/\n/g) || []).length; o += nl ? " " + "\n".repeat(nl) : " "; }
        i = j + 2; continue;
      }
      if (c === "/" && src[i + 1] === "/") {
        let j = src.indexOf("\n", i); if (j < 0) j = src.length;
        while (src[j - 1] === "\\" && j < src.length) { j = src.indexOf("\n", j + 1); if (j < 0) j = src.length; }
        o += keepCols ? " ".repeat(j - i) : ""; i = j; continue;
      }
      o += c; i++;
    }
    const phys = o.split("\n");
    if (phys.length && phys[phys.length - 1] === "") phys.pop();
    const out = [];
    for (let k = 0; k < phys.length; k++) {
      let t = phys[k]; const line = k + 1; let extra = 0;
      while (/\\$/.test(t) && k + 1 < phys.length) { t = t.slice(0, -1) + phys[++k]; extra++; }
      out.push({ text: t, line, extra });
    }
    return out;
  }

  class CPP {
    constructor(fs, opts) {
      this.fs = fs;
      this.opts = opts || {};
      this.macros = new Map();
      this.files = {};            // path -> raw text (for diagnostics)
      this.out = [];
      this.diag = opts.diag;
      this.counter = 0;
      this.deps = [];
      this.sysUsed = [];
      this.depth = 0;
      const now = opts.now ? new Date(opts.now) : new Date(G.NOW);
      const mon = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][now.getUTCMonth()];
      this.date = '"' + mon + " " + pad(now.getUTCDate(), 2) + " " + now.getUTCFullYear() + '"';
      this.time = '"' + [now.getUTCHours(), now.getUTCMinutes(), now.getUTCSeconds()].map((n) => String(n).padStart(2, "0")).join(":") + '"';
      const pre = { __STDC__: "1", __STDC_VERSION__: opts.cxx ? null : (opts.stdVersion || "202311L"), __STDC_HOSTED__: "1", __GNUC__: "16", __GNUC_MINOR__: "2",
        __GNUC_PATCHLEVEL__: "1", __VERSION__: '"' + GCC_FULL + '"', __x86_64__: "1", __x86_64: "1", __linux__: "1", __linux: "1", __unix__: "1", __unix: "1",
        __ELF__: "1", __CHAR_BIT__: "8", __SIZEOF_INT__: "4", __SIZEOF_LONG__: "8", __SIZEOF_POINTER__: "8", __LP64__: "1", _LP64: "1",
        __OPTIMIZE__: opts.O > 0 ? "1" : null, __cplusplus: opts.cxx ? "202002L" : null, __GNUG__: opts.cxx ? "16" : null,
        __restrict: "", __inline: "inline", __extension__: "", __signed__: "signed" };
      for (const [k, v] of Object.entries(pre)) if (v != null) this.macros.set(k, { name: k, body: ppLex(v), builtin: true });
      for (const d of opts.defines || []) {
        if (d[0] === "U") { this.macros.delete(d[1]); continue; }
        const m = /^([A-Za-z_]\w*)(\([^)]*\))?(?:=([\s\S]*))?$/.exec(d[1]);
        if (!m) continue;
        this.define(m[1], m[2] ? m[2].slice(1, -1).split(",").map((x) => x.trim()).filter(Boolean) : null, ppLex(m[3] == null ? "1" : m[3]), !!m[2]);
      }
    }
    define(name, params, body, isFn) {
      const variadic = !!(params && params.length && params[params.length - 1] === "...");
      this.macros.set(name, { name, params: isFn ? (variadic ? params.slice(0, -1).concat(["__VA_ARGS__"]) : params) : null, variadic, body: trimWs(body) });
    }
    marker(line, file, flags) { this.out.push("# " + line + ' "' + file + '"' + (flags ? " " + flags : "")); }
    // locate an include file
    findInclude(name, angled, fromDir) {
      const dirs = [];
      if (!angled) dirs.push(fromDir);
      for (const d of this.opts.iquote || []) if (!angled) dirs.push(d);
      for (const d of this.opts.includeDirs || []) dirs.push(d);
      if (this.opts.cxx) dirs.push("/usr/include/c++/16");
      dirs.push("/usr/local/include", "/usr/include");
      for (const d of dirs) {
        const p = join(d, name);
        const t = tryRead(this.fs, p);
        if (t != null) return { path: p.replace(/^\.\//, ""), text: t, sys: /^\/usr\/(local\/)?include\//.test(p) };
      }
      // built-in copy when /usr/include was deleted?  No: a missing header is an error (as on a real system).
      return null;
    }
    run(path, text) {
      this.marker(0, path); this.marker(0, "<built-in>"); this.marker(0, "<command-line>");
      if (!this.opts.cxx) { this.marker(1, "/usr/include/stdc-predef.h", "1 3"); this.marker(0, "<command-line>", "2"); }
      this.marker(1, path);
      this.file(path, text, false);
      return this.out.join("\n") + "\n";
    }
    file(path, text, sys) {
      this.files[path] = text;
      if (this.depth > 200) { this.err({ f: path, l: 1, c: 1 }, "#include nested depth 200 exceeds maximum of 200 (use -fmax-include-depth=DEPTH to increase the maximum)"); return; }
      this.depth++;
      const lines = ppLines(text, !this.opts.E);
      const stack = [];        // {active, done, parentActive, else}
      const active = () => stack.every((s) => s.active);
      let emittedLine = 1;     // next line number the output is "at"
      const sync = (line) => {
        const gap = line - emittedLine;
        if (gap > 0 && gap <= 8) for (let k = 0; k < gap; k++) this.out.push("");
        else if (gap !== 0) this.marker(line, path, sys ? "3" : "");
        emittedLine = line;
      };
      for (let li = 0; li < lines.length; li++) {
        if (this.diag && this.diag.fatal) break;
        const { text: t, line, extra } = lines[li];
        const toks = ppLex(t);
        let k = 0; while (k < toks.length && toks[k].t === "ws") k++;
        if (toks[k] && toks[k].v === "#") {
          let j = k + 1; while (j < toks.length && toks[j].t === "ws") j++;
          const dname = toks[j] ? toks[j].v : "";
          const rest = toks.slice(j + 1);
          const loc = { f: path, l: line, c: dcol(t, toks[j] ? toks[j].i : toks[k].i) };
          const restText = tokText(rest).trim();
          const isActive = active();
          switch (dname) {
            case "if": case "ifdef": case "ifndef": {
              let v = false;
              if (isActive) {
                if (dname === "if") v = this.evalIf(rest, loc) !== 0n;
                else {
                  const nm = (rest.find((x) => x.t !== "ws") || {}).v;
                  if (!nm) this.err(loc, "no macro name given in #" + dname + " directive");
                  v = this.macros.has(nm); if (dname === "ifndef") v = !v;
                }
              }
              stack.push({ active: isActive && v, done: v, parent: isActive, loc });
              break;
            }
            case "elif": case "elifdef": case "elifndef": {
              const s = stack[stack.length - 1];
              if (!s) { this.err(loc, "#" + dname + " without #if"); break; }
              if (s.done || !s.parent) s.active = false;
              else {
                let v;
                if (dname === "elif") v = this.evalIf(rest, loc) !== 0n;
                else { const nm = (rest.find((x) => x.t !== "ws") || {}).v; v = this.macros.has(nm); if (dname === "elifndef") v = !v; }
                s.active = v; if (v) s.done = true;
              }
              break;
            }
            case "else": { const s = stack[stack.length - 1]; if (!s) { this.err(loc, "#else without #if"); break; } s.active = s.parent && !s.done; s.done = true; break; }
            case "endif": if (!stack.length) this.err(loc, "#endif without #if"); else stack.pop(); break;
            default:
              if (!isActive) break;
              if (dname === "define") {
                const r = rest.filter((x, n) => !(n === 0 && x.t === "ws"));
                const nm = r[0];
                if (!nm || nm.t !== "id") { this.err(loc, nm ? "macro names must be identifiers" : "no macro name given in #define directive"); break; }
                if (r[1] && r[1].v === "(") {
                  let e = 2; const ps = [];
                  while (e < r.length && r[e].v !== ")") { if (r[e].t === "id" || r[e].v === "...") ps.push(r[e].v); e++; }
                  this.define(nm.v, ps, r.slice(e + 1), true);
                } else this.define(nm.v, null, r.slice(1), false);
              } else if (dname === "undef") {
                const nm = rest.find((x) => x.t !== "ws"); if (nm) this.macros.delete(nm.v);
              } else if (dname === "include" || dname === "include_next") {
                let spec = rest.filter((x) => x.t !== "ws");
                if (spec.length && spec[0].t === "id") spec = this.expand(spec, new Set()).filter((x) => x.t !== "ws");
                let name = null, angled = false, col = loc.c;
                const st = rest.find((x) => x.t !== "ws");
                if (st) col = dcol(t, st.i);
                if (spec[0] && spec[0].t === "str") name = spec[0].v.slice(1, -1);
                else if (spec[0] && spec[0].v === "<") { angled = true; name = tokText(rest).trim().replace(/^<|>.*$/g, ""); }
                if (!name) { this.err(loc, "#include expects \"FILENAME\" or <FILENAME>"); break; }
                const f = this.findInclude(name, angled, dirOf(path));
                const ilen = (angled ? name.length + 2 : name.length + 2);
                if (!f) {
                  this.diag.emit("fatal error", { f: path, l: line, c: col }, name + ": No such file or directory", { range: [col, col + ilen] });
                  this.diag.out += "compilation terminated.\n";
                  if (this.opts.cxx && angled && !/\./.test(name)) this.diag.out += "[sandbox: g++ here compiles the C subset of C++; the C++ standard library (" + name + ") is not included]\n";
                  this.diag.fatal = true; this.diag.errors++;
                  return;
                }
                if (f.sys) this.sysUsed.push(name);
                else this.deps.push(f.path);
                sync(line);
                this.marker(1, f.path, "1" + (f.sys ? " 3" : ""));
                this.file(f.path, f.text, f.sys);
                this.marker(line + 1 + extra, path, "2" + (sys ? " 3" : ""));
                emittedLine = line + 1 + extra;
                continue;
              } else if (dname === "error" || dname === "warning") {
                this.diag.emit(dname === "error" ? "error" : "warning", loc, "#" + dname + " " + restText, { opt: dname === "warning" ? "-Wcpp" : null });
              } else if (dname === "pragma") {
                sync(line); this.out.push("#pragma " + restText); emittedLine++; continue;
              } else if (dname === "line" || dname === "" || dname === "ident") {
                /* ignored */
              } else if (/^\d/.test(dname)) {
                /* linemarker in input */
              } else this.err(loc, "invalid preprocessing directive #" + dname);
          }
          // a directive becomes an empty line
          continue;
        }
        if (!active()) continue;
        // ordinary text line
        let used = false;
        const ex = this.expandLine(toks, path, line, () => { used = true; });
        if (!toks.length) continue;
        sync(line);
        const lineOut = used ? tokText(ex) : t;
        this.out.push(this.opts.E ? lineOut.replace(/\s+$/, "") : lineOut);
        emittedLine = line + 1;
        if (extra) { for (let e = 0; e < extra; e++) this.out.push(""); emittedLine += extra; }
      }
      if (stack.length && !(this.diag && this.diag.fatal)) {
        const s = stack[stack.length - 1];
        this.err(s.loc, "unterminated #" + (s.kind || "if"));
      }
      this.depth--;
    }
    err(loc, msg) { this.diag.emit("error", loc, msg, {}); }
    expandLine(toks, path, line, onUse) {
      this.curFile = path; this.curLine = line;
      let any = false;
      for (const t of toks) if (t.t === "id" && (this.macros.has(t.v) || t.v === "__FILE__" || t.v === "__LINE__" || t.v === "__DATE__" || t.v === "__TIME__" || t.v === "__COUNTER__")) { any = true; break; }
      if (!any) return toks;
      onUse();
      return this.expand(toks, new Set());
    }
    builtinMacro(name) {
      if (name === "__FILE__") return [{ t: "str", v: '"' + this.curFile + '"' }];
      if (name === "__LINE__") return [{ t: "num", v: String(this.curLine) }];
      if (name === "__DATE__") return [{ t: "str", v: this.date }];
      if (name === "__TIME__") return [{ t: "str", v: this.time }];
      if (name === "__COUNTER__") return [{ t: "num", v: String(this.counter++) }];
      return null;
    }
    expand(input, hideAll) {
      const toks = input.map((t) => Object.assign({}, t));
      const out = [];
      let i = 0;
      let guard = 0;
      while (i < toks.length) {
        if (++guard > 20000) break;
        const tk = toks[i];
        if (tk.t !== "id" || tk.noexp || (tk.hide && tk.hide.has(tk.v)) || hideAll.has(tk.v)) { out.push(tk); i++; continue; }
        const b = this.builtinMacro(tk.v);
        if (b) { out.push(...b); i++; continue; }
        const m = this.macros.get(tk.v);
        if (!m) { out.push(tk); i++; continue; }
        if (!m.params) {
          const hide = new Set(tk.hide || []); hide.add(m.name);
          const rep = this.subst(m, null, hide);
          toks.splice(i, 1, ...rep);
          continue;
        }
        // function-like: needs '('
        let j = i + 1; while (j < toks.length && toks[j].t === "ws") j++;
        if (!toks[j] || toks[j].v !== "(") { out.push(tk); i++; continue; }
        let depth = 0, e = j; const args = [[]];
        for (; e < toks.length; e++) {
          const v = toks[e].v;
          if (v === "(") { depth++; if (depth === 1) continue; }
          if (v === ")") { depth--; if (depth === 0) break; }
          if (v === "," && depth === 1 && !(m.variadic && args.length === m.params.length)) { args.push([]); continue; }
          args[args.length - 1].push(toks[e]);
        }
        if (e >= toks.length) { out.push(tk); i++; continue; }   // unterminated call: leave as is
        if (m.params.length === 0 && args.length === 1 && !args[0].some((x) => x.t !== "ws")) args.length = 0;
        if (args.length !== m.params.length && !(m.variadic && args.length === m.params.length - 1)) {
          this.err({ f: this.curFile, l: this.curLine, c: 1 }, "macro " + q(m.name) + " requires " + m.params.length + " arguments, but only " + args.length + " given");
          out.push(tk); i++; continue;
        }
        const hide = new Set(tk.hide || []); hide.add(m.name);
        const rep = this.subst(m, args.map(trimWs), hide);
        toks.splice(i, e - i + 1, ...rep);
      }
      return out;
    }
    subst(m, args, hide) {
      const body = m.body;
      const res = [];
      const pidx = (v) => (m.params ? m.params.indexOf(v) : -1);
      for (let k = 0; k < body.length; k++) {
        const t = body[k];
        if (m.params && t.v === "#" && t.t === "p") {
          let n = k + 1; while (body[n] && body[n].t === "ws") n++;
          const pi = body[n] ? pidx(body[n].v) : -1;
          if (pi >= 0) { res.push({ t: "str", v: '"' + tokText(args[pi] || []).replace(/\s+/g, " ").trim().replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"' }); k = n; continue; }
        }
        if (t.v === "##") {
          // paste with the next non-ws token
          while (res.length && res[res.length - 1].t === "ws") res.pop();
          let n = k + 1; while (body[n] && body[n].t === "ws") n++;
          if (!body[n]) continue;
          const pi = pidx(body[n].v);
          const right = pi >= 0 ? (args[pi] || []) : [body[n]];
          const left = res.pop();
          const glued = ppLex((left ? left.v : "") + (right[0] ? right[0].v : ""));
          res.push(...glued, ...right.slice(1));
          k = n; continue;
        }
        const pi = t.t === "id" ? pidx(t.v) : -1;
        if (pi >= 0) {
          let n = k + 1; while (body[n] && body[n].t === "ws") n++;
          const raw = args[pi] || [];
          if (body[n] && body[n].v === "##") res.push(...raw.map((x) => Object.assign({}, x)));
          else res.push(...this.expand(raw, new Set()));
          continue;
        }
        res.push(Object.assign({}, t));
      }
      for (const r of res) { r.hide = new Set([...(r.hide || []), ...hide]); delete r.i; }
      return res;
    }
    evalIf(rest, loc) {
      // defined X / defined(X) first, then expand, then evaluate
      const a = [];
      for (let k = 0; k < rest.length; k++) {
        const t = rest[k];
        if (t.t === "id" && t.v === "defined") {
          let n = k + 1; while (rest[n] && rest[n].t === "ws") n++;
          let name;
          if (rest[n] && rest[n].v === "(") { n++; while (rest[n] && rest[n].t === "ws") n++; name = rest[n] && rest[n].v; n++; while (rest[n] && rest[n].t === "ws") n++; }
          else name = rest[n] && rest[n].v;
          a.push({ t: "num", v: this.macros.has(name) || /^__(FILE|LINE|DATE|TIME)__$/.test(name || "") ? "1" : "0" });
          k = n; continue;
        }
        a.push(t);
      }
      const ex = this.expand(a, new Set()).filter((t) => t.t !== "ws");
      let p = 0;
      const peek = () => (ex[p] ? ex[p].v : null);
      const self = this;
      function prim() {
        const t = ex[p++];
        if (!t) { self.err(loc, "#if with no expression"); return 0n; }
        if (t.v === "(") { const v = cond(); if (peek() === ")") p++; return v; }
        if (t.v === "!") return prim() === 0n ? 1n : 0n;
        if (t.v === "-") return -prim();
        if (t.v === "+") return prim();
        if (t.v === "~") return ~prim();
        if (t.t === "num") { const v = parseIntLit(t.v); return v == null ? 0n : BigInt(v.v); }
        if (t.t === "chr") return BigInt(charValue(t.v));
        if (t.t === "id") return 0n;
        self.err(loc, "token " + q(t.v) + " is not valid in preprocessor expressions");
        return 0n;
      }
      const B = [["*", "/", "%"], ["+", "-"], ["<<", ">>"], ["<", ">", "<=", ">="], ["==", "!="], ["&"], ["^"], ["|"], ["&&"], ["||"]];
      function bin(lv) {
        if (lv < 0) return prim();
        let l = bin(lv - 1);
        while (B[lv].includes(peek())) {
          const op = ex[p++].v; const r = bin(lv - 1);
          switch (op) {
            case "*": l *= r; break; case "/": l = r === 0n ? 0n : l / r; break; case "%": l = r === 0n ? 0n : l % r; break;
            case "+": l += r; break; case "-": l -= r; break; case "<<": l <<= r; break; case ">>": l >>= r; break;
            case "<": l = l < r ? 1n : 0n; break; case ">": l = l > r ? 1n : 0n; break; case "<=": l = l <= r ? 1n : 0n; break; case ">=": l = l >= r ? 1n : 0n; break;
            case "==": l = l === r ? 1n : 0n; break; case "!=": l = l !== r ? 1n : 0n; break;
            case "&": l &= r; break; case "^": l ^= r; break; case "|": l |= r; break;
            case "&&": l = l && r ? 1n : 0n; break; case "||": l = l || r ? 1n : 0n; break;
          }
        }
        return l;
      }
      function cond() { const c = bin(B.length - 1); if (peek() === "?") { p++; const a1 = cond(); if (peek() === ":") p++; const b1 = cond(); return c ? a1 : b1; } return c; }
      try { return cond(); } catch (e) { return 0n; }
    }
  }
  function trimWs(ts) { let a = 0, b = ts.length; while (a < b && ts[a].t === "ws") a++; while (b > a && ts[b - 1].t === "ws") b--; return ts.slice(a, b); }
  function charValue(s) {
    const m = /^[LuU]?'([\s\S]*)'$/.exec(s); if (!m) return 0;
    const body = m[1];
    if (body[0] !== "\\") return body.charCodeAt(0) > 127 ? (body.charCodeAt(0) << 24 >> 24) : body.charCodeAt(0);
    const r = unescapeC(body);
    const c = r.charCodeAt(0);
    return c > 127 ? (c << 24) >> 24 : c;
  }
  function unescapeC(s) {
    let o = "";
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (c !== "\\") { o += c; continue; }
      const n = s[++i];
      if (n === "x") { let j = i + 1; while (j < s.length && /[0-9a-fA-F]/.test(s[j])) j++; o += String.fromCharCode(parseInt(s.slice(i + 1, j) || "0", 16) & 255); i = j - 1; }
      else if (/[0-7]/.test(n)) { let j = i; while (j < s.length && j < i + 3 && /[0-7]/.test(s[j])) j++; o += String.fromCharCode(parseInt(s.slice(i, j), 8) & 255); i = j - 1; }
      else o += ESC[n] != null ? ESC[n] : n;
    }
    return o;
  }
  // integer literal -> {v: BigInt-ish string, uns, long}
  function parseIntLit(s) {
    const m = /^(0[xX][0-9a-fA-F]+|0[bB][01]+|0[0-7]*|[1-9][0-9]*)([uUlL]*)$/.exec(s);
    if (!m) return null;
    let body = m[1];
    let v;
    if (/^0[bB]/.test(body)) v = BigInt("0b" + body.slice(2));
    else if (/^0[xX]/.test(body)) v = BigInt(body);
    else if (body.length > 1 && body[0] === "0") v = BigInt("0o" + body.slice(1));
    else v = BigInt(body);
    const suf = m[2].toLowerCase();
    return { v, uns: suf.includes("u"), long: (suf.match(/l/g) || []).length, dec: !/^0/.test(body) || body === "0" };
  }

  /* ---------------------------------------------------------------- */
  /* C types                                                            */
  /* ---------------------------------------------------------------- */
  const IT = (name, size, uns, rank, gname) => ({ k: "int", name, size, uns: !!uns, rank, gname: gname || name });
  const T = {
    void: { k: "void", size: 1, name: "void" },
    bool: IT("bool", 1, true, 0, "_Bool"),
    char: IT("char", 1, false, 1), schar: IT("signed char", 1, false, 1), uchar: IT("unsigned char", 1, true, 1),
    short: IT("short", 2, false, 2, "short int"), ushort: IT("unsigned short", 2, true, 2, "short unsigned int"),
    int: IT("int", 4, false, 3), uint: IT("unsigned int", 4, true, 3),
    long: IT("long", 8, false, 4, "long int"), ulong: IT("unsigned long", 8, true, 4, "long unsigned int"),
    llong: IT("long long", 8, false, 5, "long long int"), ullong: IT("unsigned long long", 8, true, 5, "long long unsigned int"),
    float: { k: "flt", size: 4, name: "float" }, double: { k: "flt", size: 8, name: "double" }, ldouble: { k: "flt", size: 16, name: "long double" },
    err: { k: "err", size: 1, name: "<error>" },
  };
  T.bool.bool = true;
  const ptr = (t) => ({ k: "ptr", to: t, size: 8 });
  const arr = (t, n) => ({ k: "arr", of: t, n, size: n == null ? 0 : n * t.size });
  const fnT = (ret, params, variadic, proto) => ({ k: "fn", ret, params, variadic: !!variadic, proto: proto !== false, size: 1 });
  const isInt = (t) => t.k === "int";
  const isFlt = (t) => t.k === "flt";
  const isArith = (t) => t.k === "int" || t.k === "flt";
  const isPtr = (t) => t.k === "ptr";
  const isScalar = (t) => isArith(t) || isPtr(t);
  const isErr = (t) => !t || t.k === "err";
  const isStruct = (t) => t.k === "struct";
  const is64 = (t) => t.k === "int" && t.size === 8;
  function alignOf(t) {
    if (t.k === "arr") return alignOf(t.of);
    if (t.k === "struct") return t.align || 1;
    if (t.k === "flt") return Math.min(t.size, 16);
    if (t.k === "fn" || t.k === "void") return 1;
    return t.size;
  }
  function unqual(t) { if (!t.c && !t.td) return t; const u = Object.assign({}, t); delete u.c; delete u.td; return u; }
  function qual(t, c) { if (!c) return t; const u = Object.assign({}, t); u.c = true; return u; }
  function sameType(a, b) {
    if (a === b) return true;
    if (!a || !b) return false;
    if (a.k !== b.k) return false;
    switch (a.k) {
      case "int": return a.size === b.size && a.uns === b.uns && a.rank === b.rank && !!a.bool === !!b.bool && (a.name === "char") === (b.name === "char");
      case "flt": return a.size === b.size;
      case "ptr": return sameType(a.to, b.to);
      case "arr": return sameType(a.of, b.of) && (a.n == null || b.n == null || a.n === b.n);
      case "struct": return a.id === b.id;
      case "fn": return sameType(a.ret, b.ret) && (!a.proto || !b.proto || (a.params.length === b.params.length && a.params.every((p, i) => sameType(unqual(p), unqual(b.params[i])))));
      default: return true;
    }
  }
  // GCC's spelling of a type in messages ("long unsigned int", "char *")
  function tname(t, aka) {
    if (!t) return "?";
    if (t.td && aka !== false) return t.td;
    const c = t.c ? "const " : "";
    switch (t.k) {
      case "int": return c + (t.enumName ? "enum " + t.enumName : t.gname);
      case "flt": return c + t.name;
      case "void": return c + "void";
      case "struct": return c + (t.union ? "union " : "struct ") + (t.tag || "<anonymous>");
      case "ptr": {
        if (t.to.k === "fn") return tname(t.to.ret, false) + " (*)(" + fnParams(t.to) + ")";
        if (t.to.k === "arr") return tname(t.to.of, false) + " (*)[" + (t.to.n == null ? "" : t.to.n) + "]";
        const inner = tname(t.to, false);
        return inner + (/\*$/.test(inner) ? "*" : " *") + (t.c ? " const" : "");
      }
      case "arr": return tname(t.of, false) + "[" + (t.n == null ? "" : t.n) + "]";
      case "fn": return tname(t.ret, false) + "(" + fnParams(t) + ")";
      default: return t.name || "?";
    }
  }
  function fnParams(f) { return f.params.length ? f.params.map((p) => tname(p, false)).join(", ") + (f.variadic ? ", ..." : "") : (f.proto ? "void" : ""); }
  // a quoted type for messages: ‘size_t’ {aka ‘long unsigned int’}; lname: for labels
  function qt(t) {
    if (t && t.td) { const inner = tname(t, false); if (inner !== t.td) return q(t.td) + " {aka " + q(inner) + "}"; }
    return q(tname(t));
  }
  function lname(t) {
    if (t && t.td) { const inner = tname(t, false); if (inner !== t.td) return t.td + " {aka " + inner + "}"; }
    return tname(t);
  }
  function promote(t) {
    if (t.k === "int" && (t.size < 4 || t.bool)) return T.int;
    return t;
  }
  function arithType(a, b) {
    if (isFlt(a) || isFlt(b)) {
      if (a.size === 16 || b.size === 16) return T.ldouble;
      if ((isFlt(a) && a.size === 8) || (isFlt(b) && b.size === 8)) return T.double;
      return T.float;
    }
    a = unqual(promote(a)); b = unqual(promote(b));
    if (a.uns === b.uns) return a.rank >= b.rank ? a : b;
    const u = a.uns ? a : b, s = a.uns ? b : a;
    if (u.rank >= s.rank) return u;
    if (s.size > u.size) return s;
    return [T.uint, T.uint, T.uint, T.uint, T.ulong, T.ullong][s.rank];
  }
  function structLayout(st) {
    let off = 0, al = 1;
    for (const f of st.fields) {
      const a = alignOf(f.t);
      al = Math.max(al, a);
      if (st.union) { f.off = 0; off = Math.max(off, f.t.size); }
      else { off = Math.ceil(off / a) * a; f.off = off; off += f.t.size; }
    }
    st.align = al;
    st.size = Math.ceil(off / al) * al || 0;
    st.complete = true;
  }

  /* ---------------------------------------------------------------- */
  /* C lexer (reads preprocessor output with linemarkers)              */
  /* ---------------------------------------------------------------- */
  const KEYWORDS = new Set(("auto break case char const continue default do double else enum extern float for goto if inline int long " +
    "register restrict return short signed sizeof static struct switch typedef union unsigned void volatile while _Bool bool true false " +
    "nullptr _Static_assert static_assert typeof __typeof__ alignof _Alignof _Noreturn __attribute__ __builtin_offsetof __asm__ asm __volatile__ " +
    "__builtin_inff __builtin_nanf __builtin_va_list").split(" "));
  function clex(text, opts) {
    const toks = [];
    const lines = text.split("\n");
    let file = "<stdin>", line = 0, sys = false;
    const cxx = opts && opts.cxx;
    for (let li = 0; li < lines.length; li++) {
      const s = lines[li];
      const mk = /^# (\d+) "((?:[^"\\]|\\.)*)"((?: \d)*)\s*$/.exec(s);
      if (mk) { line = +mk[1]; file = mk[2]; sys = /\b3\b/.test(mk[3]); continue; }
      if (/^#pragma\b/.test(s) || /^\s*#\s*(ident|line)\b/.test(s)) { line++; continue; }
      const L = line;
      let i = 0;
      while (i < s.length) {
        const c = s[i];
        if (c === " " || c === "\t" || c === "\r" || c === "\f" || c === "\v") { i++; continue; }
        const start = i;
        let tok;
        if (/[A-Za-z_$]/.test(c)) {
          let j = i + 1; while (j < s.length && /[\w$]/.test(s[j])) j++;
          if (s[j] === '"' && /^(L|u|U|u8)$/.test(s.slice(i, j))) { i = j; continue; }
          const v = s.slice(i, j);
          tok = { k: KEYWORDS.has(v) || (cxx && /^(class|namespace|using|public|private|template|new|delete|this|operator)$/.test(v)) ? "kw" : "id", v };
          i = j;
        } else if (/[0-9]/.test(c) || (c === "." && /[0-9]/.test(s[i + 1] || ""))) {
          let j = i + 1;
          while (j < s.length && (/[\w.]/.test(s[j]) || ((s[j] === "+" || s[j] === "-") && /[eE]/.test(s[j - 1]) && !/^0[xX]/.test(s.slice(i, j))) || ((s[j] === "+" || s[j] === "-") && /[pP]/.test(s[j - 1])))) j++;
          tok = { k: "num", v: s.slice(i, j) };
          i = j;
        } else if (c === '"' || c === "'") {
          let j = i + 1;
          while (j < s.length && s[j] !== c) { if (s[j] === "\\") j++; j++; }
          tok = { k: c === '"' ? "str" : "chr", v: s.slice(i, j + 1), unterminated: j >= s.length };
          i = j + 1;
        } else {
          let p = null;
          for (const P of PUNCTS) if (s.startsWith(P, i)) { p = P; break; }
          if (cxx && s.startsWith("::", i)) p = "::";
          if (!p) p = c;
          tok = { k: "p", v: p };
          i += p.length;
        }
        tok.f = file; tok.l = L; tok.c = dcol(s, start); tok.ec = dcol(s, i); tok.sys = sys;
        toks.push(tok);
      }
      line++;
    }
    const last = toks[toks.length - 1];
    toks.push({ k: "eof", v: "", f: last ? last.f : file, l: last ? last.l : 1, c: last ? last.c : 1, ec: last ? last.ec : 1, sys: false });
    return toks;
  }

  /* ---------------------------------------------------------------- */
  /* Parser + type checker (one pass, like GCC, so diagnostics come in  */
  /* source order)                                                      */
  /* ---------------------------------------------------------------- */
  class CError { constructor(msg) { this.msg = msg; } }
  let structId = 0;
  const IOSTREAM_OBJS = { cout: "out", cerr: "out", clog: "out", cin: "in", endl: "endl" };
  const FMT_FNS = { printf: [0, "p"], fprintf: [1, "p"], sprintf: [1, "p"], snprintf: [2, "p"], scanf: [0, "s"], fscanf: [1, "s"], sscanf: [1, "s"] };
  class Parser {
    constructor(toks, diag, opts) {
      this.toks = toks; this.p = 0; this.diag = diag; this.opts = opts || {};
      this.W = this.opts.W || {};
      this.scopes = [new Map()];
      this.tags = [new Map()];
      this.globals = [];        // global var syms in order
      this.funcs = new Map();   // name -> sym (definition or declaration)
      this.fnDefs = [];         // function definitions in order
      this.fn = null;           // current function sym
      this.strings = [];
      this.undeclNoted = false;
      this.mainFile = this.opts.mainFile;
      this.c89 = !!this.opts.c89;
      this.c23 = !this.opts.c89 && !this.opts.preC23;
      this.labels = null;
    }
    get t() { return this.toks[this.p]; }
    peek(n) { return this.toks[Math.min(this.p + (n || 0), this.toks.length - 1)]; }
    next() { const t = this.toks[this.p]; if (this.p < this.toks.length - 1) this.p++; return t; }
    is(v) { const t = this.t; return (t.k === "p" || t.k === "kw") && t.v === v; }
    accept(v) { if (this.is(v)) { this.prevTok = this.t; return this.next(); } return null; }
    prev() { return this.toks[this.p - 1] || this.t; }
    loc(t) { t = t || this.t; return { f: t.f, l: t.l, c: t.c }; }
    fname() { return this.fn ? this.fn.name : null; }
    // --- diagnostics
    tokDesc(t) {
      if (t.k === "eof") return "end of input";
      if (t.k === "num") return "numeric constant";
      if (t.k === "str") return "string constant";
      if (t.k === "chr") return "character constant";
      if (t.k === "p") return q(t.v) + " token";
      return q(t.v);
    }
    error(loc, msg, extra) { if (loc && this.isSys(loc)) return; this.diag.emit("error", loc, msg, Object.assign({ fn: this.fname() }, extra || {})); }
    warn(opt, loc, msg, extra) {
      if (loc && this.isSys(loc)) return;
      const key = opt.replace(/^-W/, "").replace(/=$/, "");
      if (this.W[key] === false) return;
      if (this.W[key] !== true && !this.W.default.has(key)) return;
      this.diag.emit("warning", loc, msg, Object.assign({ fn: this.fname(), opt }, extra || {}));
    }
    note(loc, msg, extra) { this.diag.emit("note", loc, msg, Object.assign({ fn: this.fname() }, extra || {})); }
    isSys(loc) { return loc && loc.f && /^\/usr\/(local\/)?include\//.test(loc.f); }
    expected(what, opts) {
      // "expected ‘;’ before ‘return’" and friends
      const t = this.t;
      const pv = this.prev();
      const msg = "expected " + what + (t.k === "eof" ? " at end of input" : " before " + this.tokDesc(t));
      if (opts && opts.after) {
        const loc = { f: pv.f, l: pv.l, c: pv.ec };
        const ex = { fix: opts.fix };
        if (t.k !== "eof" && t.l === pv.l) ex.range = [pv.ec + 1, t.ec];
        else if (t.k !== "eof") ex.next = { l: t.l, c0: t.c, c1: t.ec };
        this.error(loc, msg, ex);
      } else {
        const ea = t.k === "eof" && opts && opts.eofAt;
        const ex = { range: ea ? [ea.c + 1, ea.ec] : t.k === "eof" ? null : [t.c + 1, t.ec] };
        if (opts && opts.under) ex.under = [opts.under];
        if (opts && opts.fix) ex.fix = opts.fix;
        this.error(ea ? this.loc(ea) : t.k === "eof" ? this.loc(pv) : this.loc(t), msg, ex);
      }
    }
    fail(what, opts) { this.expected(what, opts); throw new CError(what); }
    expect(v, opts) {
      if (this.accept(v)) return this.prev();
      if (v === ";") { this.expected(q(";"), { after: true, fix: ";" }); return null; }
      this.fail(q(v), opts);
    }
    // --- scopes
    push() { this.scopes.push(new Map()); this.tags.push(new Map()); }
    pop() {
      const sc = this.scopes.pop(); this.tags.pop();
      if (this.fn) {
        const syms = [...sc.values()].filter((s) => s.kind === "var" && !s.global && !s.isStatic || (s.kind === "var" && s.local)).reverse();
        for (const s of syms) {
          if (s.param) continue;
          if (!s.read && !s.addr) {
            if (s.set) this.warn("-Wunused-but-set-variable=", s.loc, "variable " + q(s.name) + " set but not used", { range: [s.loc.c + 1, s.loc.c + s.name.length] });
            else this.warn("-Wunused-variable", s.loc, "unused variable " + q(s.name), { range: [s.loc.c + 1, s.loc.c + s.name.length] });
          }
        }
      }
      return sc;
    }
    lookup(name) { for (let i = this.scopes.length - 1; i >= 0; i--) { const s = this.scopes[i].get(name); if (s) return s; } return null; }
    lookupTag(name) { for (let i = this.tags.length - 1; i >= 0; i--) { const s = this.tags[i].get(name); if (s) return s; } return null; }
    declare(sym) {
      const sc = this.scopes[this.scopes.length - 1];
      const old = sc.get(sym.name);
      if (old && sym.unknownType) return sym;   // a declaration with an unknown type name declares nothing
      if (old && !(old.kind === "fn" && sym.kind === "fn") && !(old.extern || sym.extern) && !(old.kind === "typedef" && sym.kind === "typedef")) {
        if (this.scopes.length === 1 && old.kind === "var" && sym.kind === "var" && !old.init) { /* tentative definition */ }
        else {
          this.error(sym.loc, "redeclaration of " + q(sym.name) + (old.kind === "var" && !old.global ? " with no linkage" : ""), { range: [sym.loc.c + 1, sym.loc.c + sym.name.length] });
          this.note(old.loc, "previous " + (old.init || old.kind === "var" ? "definition" : "declaration") + " of " + q(old.name) + " with type " + qt(old.t), { range: [old.loc.c + 1, old.loc.c + old.name.length] });
        }
      }
      sc.set(sym.name, sym);
      return sym;
    }
    isTypeStart(t) {
      t = t || this.t;
      if (t.k === "kw") return /^(void|char|short|int|long|float|double|signed|unsigned|_Bool|bool|struct|union|enum|const|volatile|restrict|static|extern|typedef|auto|register|inline|_Noreturn|typeof|__typeof__|__attribute__|__builtin_va_list)$/.test(t.v);
      if (t.k === "id") { const s = this.lookup(t.v); return !!(s && s.kind === "typedef"); }
      return false;
    }

    /* ---------------- translation unit ---------------- */
    parse() {
      while (this.t.k !== "eof") {
        if (this.diag.errors > 50) break;
        try { this.external(); } catch (e) {
          if (!(e instanceof CError)) throw e;
          this.recoverTop();
        }
      }
      // functions declared and used but never defined are resolved at link time
      return this;
    }
    recoverTop() {
      // skip to the end of the current top-level construct
      let depth = 0;
      while (this.t.k !== "eof") {
        const v = this.t.v;
        if (v === "{") depth++;
        else if (v === "}") { depth--; if (depth <= 0) { this.next(); break; } }
        else if (v === ";" && depth === 0) { this.next(); break; }
        this.next();
      }
      while (this.scopes.length > 1) { this.scopes.pop(); this.tags.pop(); }
      this.fn = null;
    }
    external() {
      if (this.accept(";")) return;
      const start = this.t;
      if (this.is("}")) { this.fn = null; this.error(this.loc(), "expected identifier or " + q("(") + " before " + this.tokDesc(this.t)); this.next(); return; }
      if (this.is("_Static_assert") || this.is("static_assert")) { this.staticAssert(); return; }
      let specs = this.declSpecs();
      if (!specs.hadType) {
        if (this.t.k === "id" && !specs.storage) {
          this.fn = null;
          const isFn = this.peek(1).v === "(";
          const msg = isFn ? "return type defaults to " + q("int") : "type defaults to " + q("int") + " in declaration of " + q(start.v);
          if (this.c89) { /* implicit int is fine in C89 */ }
          else this.error(this.loc(start), msg, { range: [start.c + 1, start.ec], opt: "-Wimplicit-int" });
        } else if (!specs.storage) { this.fail("identifier or " + q("(")); }
        specs.t = T.int;
      }
      if (this.accept(";")) return;   // struct/enum declaration
      for (;;) {
        const d = this.declarator(specs.t, false);
        if (!d.name) this.fail("identifier or " + q("("));
        if (d.t.k === "fn" && (this.is("{") || (this.isTypeStart() && !d.t.proto))) {
          if (this.isTypeStart()) this.krParams(d);
          this.funcDef(d, specs);
          return;
        }
        this.globalDecl(d, specs);
        if (this.accept(",")) continue;
        if (!this.accept(";")) {
          // at end of input gcc points at the start of the unfinished declaration
          this.fail(q("=") + ", " + q(",") + ", " + q(";") + ", " + q("asm") + " or " + q("__attribute__"), { eofAt: start });
        }
        return;
      }
    }
    krParams(d) {
      // old-style parameter declarations: int f(a, b) int a; int b; { ... }
      while (this.isTypeStart()) {
        const sp = this.declSpecs();
        do {
          const pd = this.declarator(sp.t, false);
          const p = d.params.find((x) => x.name === pd.name);
          if (p) { p.t = pd.t; }
        } while (this.accept(","));
        this.expect(";");
      }
      d.t = fnT(d.t.ret, d.params.map((p) => p.t || T.int), false, false);
    }
    staticAssert() {
      const kw = this.next(); this.expect("(");
      const e = this.assign();
      let msg = null;
      if (this.accept(",")) msg = this.next();
      this.expect(")"); this.expect(";");
      const v = this.constVal(e);
      if (v != null && Number(v) === 0) this.error(this.loc(kw), "static assertion failed" + (msg ? ": " + msg.v : ""));
    }
    globalDecl(d, specs) {
      if (specs.storage === "typedef") { this.declare({ kind: "typedef", name: d.name, t: Object.assign({}, d.t, { td: d.name }), loc: d.loc }); return; }
      if (d.t.k === "fn") {
        const old = this.funcs.get(d.name);
        if (old && old.t.proto && d.t.proto && !sameType(old.t, d.t) && !old.implicit) {
          this.error(d.loc, "conflicting types for " + q(d.name) + "; have " + q(tname(d.t)), { range: [d.loc.c + 1, d.loc.c + d.name.length] });
          this.note(old.loc, "previous " + (old.def ? "definition" : "declaration") + " of " + q(d.name) + " with type " + q(tname(old.t)), { range: [old.loc.c + 1, old.loc.c + old.name.length] });
        }
        const sym = old && !old.implicit ? old : { kind: "fn", name: d.name, t: d.t, loc: d.loc, params: d.params, global: true, sys: this.isSys(d.loc), isStatic: specs.storage === "static" };
        if (old && old.implicit) { Object.assign(old, { t: d.t, loc: d.loc, params: d.params, implicit: false }); }
        if (!old || !old.t.proto) { sym.t = d.t; sym.params = d.params; }
        this.funcs.set(d.name, old || sym);
        this.scopes[0].set(d.name, old || sym);
        return;
      }
      const sym = { kind: "var", name: d.name, t: d.t, loc: d.loc, global: true, extern: specs.storage === "extern", isStatic: specs.storage === "static", sys: this.isSys(d.loc) };
      const old = this.scopes[0].get(d.name);
      if (old && old.kind === "var") { if (!old.t.n && d.t.n) old.t = d.t; sym.t = old.t; }
      if (this.accept("=")) {
        sym.init = this.initializer(sym.t, sym);
        if (sym.t.k === "arr" && sym.t.n == null) sym.t = this.fixArraySize(sym.t, sym.init);
        sym.extern = false;
      }
      if (old && old.kind === "var") { if (sym.init) { old.init = sym.init; old.extern = false; old.t = sym.t; } if (!sym.extern) old.extern = false; return; }
      this.declare(sym);
      this.globals.push(sym);
    }
    funcDef(d, specs) {
      let sym = this.funcs.get(d.name);
      if (sym && sym.def) {
        this.error(d.loc, "redefinition of " + q(d.name), { range: [d.loc.c + 1, d.loc.c + d.name.length], fn: null });
        this.note(sym.loc, "previous definition of " + q(d.name) + " with type " + q(tname(sym.t)), { range: [sym.loc.c + 1, sym.loc.c + d.name.length] });
      } else if (sym && !sym.implicit && sym.t.proto && d.t.proto && !sameType(sym.t, d.t) && !sym.sys) {
        this.error(d.loc, "conflicting types for " + q(d.name) + "; have " + q(tname(d.t)), { range: [d.loc.c + 1, d.loc.c + d.name.length], fn: null });
        this.note(sym.loc, "previous declaration of " + q(d.name) + " with type " + q(tname(sym.t)), { range: [sym.loc.c + 1, sym.loc.c + d.name.length] });
      }
      if (!sym) { sym = { kind: "fn", name: d.name, global: true }; this.funcs.set(d.name, sym); this.scopes[0].set(d.name, sym); }
      const wasImplicit = sym.implicit;
      Object.assign(sym, { t: d.t, loc: d.loc, params: d.params, def: true, implicit: false, isStatic: specs.storage === "static" });
      if (wasImplicit && sym.t.ret.k !== "int") {
        this.error(d.loc, "conflicting types for " + q(d.name) + "; have " + q(tname(d.t)), { range: [d.loc.c + 1, d.loc.c + d.name.length], fn: null });
      }
      this.fn = sym;
      sym.locals = [];
      sym.frame = 0;
      this.labels = new Map();
      this.push();
      sym.paramSyms = [];
      for (const p of d.params) {
        if (!p.name) continue;
        const ps = { kind: "var", name: p.name, t: p.t, loc: p.loc, param: true, declC0: p.c0, declEc: p.ec, local: true };
        this.allocLocal(ps);
        this.declare(ps);
        sym.paramSyms.push(ps);
      }
      if (d.params.length && d.params.some((p) => !p.name) && !this.c23) {
        const p = d.params.find((x) => !x.name);
        this.error(p.loc, "parameter name omitted");
      }
      const funcSym = { kind: "var", name: "__func__", t: arr(qual(T.char, true), d.name.length + 1), func: d.name, global: true, read: true };
      this.scopes[this.scopes.length - 1].set("__func__", funcSym);
      const open = this.t;
      sym.bodyLoc = this.loc(open);
      let body;
      try {
        body = this.compound(true);
      } catch (e) {
        if (!(e instanceof CError)) throw e;
        this.skipBlock(open);
        while (this.scopes.length > 1) { this.scopes.pop(); this.tags.pop(); }
        this.fn = null;
        sym.body = { k: "block", items: [] };
        sym.broken = true;
        return;
      }
      sym.body = body;
      sym.endLoc = this.loc(this.prev());
      // gotos to missing labels
      for (const [n, l] of this.labels) if (!l.defined) this.error(l.loc, "label " + q(n) + " used but not defined");
      // reaching the end of a non-void function
      if (sym.t.ret.k !== "void" && d.name !== "main" && fallsThrough(body)) {
        const cl = this.prev();
        this.warn("-Wreturn-type", { f: cl.f, l: cl.l, c: cl.c }, "control reaches end of non-void function");
      }
      // unused parameters (-Wextra) and the function scope's locals
      const sc = this.pop();
      void sc;
      for (const ps of sym.paramSyms.slice().reverse()) void ps;
      for (const ps of sym.paramSyms) {
        if (!ps.read && !ps.addr && !ps.set) this.warn("-Wunused-parameter", ps.loc, "unused parameter " + q(ps.name), { range: [ps.loc.c + 1, ps.declEc || ps.loc.c + ps.name.length], under: [[ps.declC0, ps.loc.c]] });
      }
      this.fnDefs.push(sym);
      this.fn = null;
    }
    skipBlock(open) {
      // skip the rest of a function body after a syntax error
      let depth = 0;
      for (let i = this.toks.indexOf(open); i < this.toks.length; i++) {
        const v = this.toks[i].v;
        if (this.toks[i].k === "p" && v === "{") depth++;
        if (this.toks[i].k === "p" && v === "}") { depth--; if (depth === 0) { this.p = Math.max(this.p, i + 1); return; } }
      }
      this.p = this.toks.length - 1;
    }
    allocLocal(s) {
      const f = this.fn;
      const a = Math.max(1, alignOf(s.t));
      f.frame = Math.ceil((f.frame + Math.max(s.t.size, 1)) / a) * a;
      s.off = -f.frame;
      s.local = true;
      f.locals.push(s);
    }

    /* ---------------- declarations ---------------- */
    declSpecs() {
      const r = { t: null, storage: null, hadType: false, c: false, inline: false };
      let base = null, signed = null, sh = 0, lg = 0, intKw = false, cnt = 0;
      for (;;) {
        const t = this.t;
        if (t.k === "kw") {
          const v = t.v;
          if (/^(typedef|extern|static|auto|register)$/.test(v)) { r.storage = v === "auto" || v === "register" ? r.storage : v; this.next(); continue; }
          if (/^(inline|_Noreturn)$/.test(v)) { r.inline = true; this.next(); continue; }
          if (/^(const|volatile|restrict)$/.test(v)) { if (v === "const") r.c = true; this.next(); continue; }
          if (v === "__attribute__") { this.skipAttr(); continue; }
          if (v === "signed" || v === "unsigned") { signed = v === "signed"; this.next(); cnt++; continue; }
          if (v === "short") { sh++; this.next(); cnt++; continue; }
          if (v === "long") { lg++; this.next(); cnt++; continue; }
          if (v === "int") { intKw = true; this.next(); cnt++; continue; }
          if (base) break;
          if (v === "void" || v === "char" || v === "float" || v === "double" || v === "_Bool" || (v === "bool" && this.c23)) {
            base = v === "void" ? T.void : v === "char" ? T.char : v === "float" ? T.float : v === "double" ? T.double : T.bool;
            if (v === "bool") base = T.bool;
            this.next(); cnt++; continue;
          }
          if (v === "__builtin_va_list") { base = ptr(T.char); this.next(); cnt++; continue; }
          if (v === "struct" || v === "union") { base = this.structSpec(); cnt++; continue; }
          if (v === "enum") { base = this.enumSpec(); cnt++; continue; }
          if (v === "typeof" || v === "__typeof__") {
            this.next(); this.expect("(");
            if (this.isTypeStart()) base = this.typeName(); else { const e = this.expr(); base = e.t; }
            this.expect(")"); cnt++; continue;
          }
          break;
        }
        if (t.k === "id" && !base && !cnt) {
          const s = this.lookup(t.v);
          if (s && s.kind === "typedef") { base = s.t; this.next(); cnt++; continue; }
        }
        break;
      }
      if (!cnt) { r.t = null; return r; }
      r.hadType = true;
      let ty;
      if (base && base.k !== "int") ty = base;
      else if (base === T.bool) ty = T.bool;
      else if (base === T.char) ty = signed == null ? T.char : signed ? T.schar : T.uchar;
      else if (base && base.k === "int" && !sh && !lg && signed == null) ty = base;
      else if (sh) ty = signed === false ? T.ushort : T.short;
      else if (lg >= 2) ty = signed === false ? T.ullong : T.llong;
      else if (lg === 1) ty = base === T.double ? T.ldouble : signed === false ? T.ulong : T.long;
      else ty = signed === false ? T.uint : T.int;
      if (lg && base === T.double) ty = T.ldouble;
      void intKw;
      r.t = qual(ty, r.c);
      return r;
    }
    skipAttr() {
      this.next();
      if (!this.is("(")) return;
      let depth = 0;
      do { if (this.is("(")) depth++; if (this.is(")")) depth--; this.next(); } while (depth > 0 && this.t.k !== "eof");
    }
    structSpec() {
      const kw = this.next();
      const union = kw.v === "union";
      while (this.is("__attribute__")) this.skipAttr();
      let tag = null, tloc = null;
      if (this.t.k === "id") { tloc = this.loc(); tag = this.next().v; }
      let st = tag ? this.lookupTag(tag) : null;
      if (this.is("{")) {
        if (!st || this.tags[this.tags.length - 1].get(tag) !== st || st.complete) {
          st = { k: "struct", tag, union, fields: [], size: 0, align: 1, complete: false, id: ++structId, loc: tloc };
          if (tag) this.tags[this.tags.length - 1].set(tag, st);
        }
        this.next();
        const fields = [];
        while (!this.is("}") && this.t.k !== "eof") {
          const sp = this.declSpecs();
          if (!sp.hadType) this.fail("specifier-qualifier-list");
          if (this.accept(";")) { if (sp.t.k === "struct" && !sp.t.tag) for (const f of sp.t.fields) fields.push(Object.assign({}, f)); continue; }
          do {
            const d = this.declarator(sp.t, false);
            if (this.accept(":")) this.condExpr();   // bit-field width (stored as a whole int here)
            if (fields.some((f) => f.name === d.name)) this.error(d.loc, "duplicate member " + q(d.name));
            fields.push({ name: d.name, t: d.t, loc: d.loc });
          } while (this.accept(","));
          if (!this.accept(";")) this.expected(q(";"), { after: true, fix: ";" });
        }
        this.expect("}");
        st.fields = fields;
        structLayout(st);
        while (this.is("__attribute__")) this.skipAttr();
        return st;
      }
      if (!tag) this.fail(q("{"));
      if (!st) { st = { k: "struct", tag, union, fields: [], size: 0, align: 1, complete: false, id: ++structId, loc: tloc }; this.tags[0].set(tag, st); }
      return st;
    }
    enumSpec() {
      this.next();
      let tag = null;
      if (this.t.k === "id") tag = this.next().v;
      const et = Object.assign({}, T.int, { enumName: tag || "<anonymous>" });
      if (tag && !this.is("{")) { const e = this.lookupTag("enum " + tag); return e || et; }
      if (tag) this.tags[this.tags.length - 1].set("enum " + tag, et);
      this.expect("{");
      let v = 0;
      while (!this.is("}") && this.t.k !== "eof") {
        const nt = this.next();
        if (nt.k !== "id") this.fail("identifier");
        if (this.accept("=")) { const e = this.condExpr(); const cv = this.constVal(e); if (cv == null) this.error(this.loc(nt), "enumerator value for " + q(nt.v) + " is not an integer constant"); else v = Number(cv); }
        this.declare({ kind: "enumc", name: nt.v, t: T.int, val: v, loc: this.loc(nt) });
        v++;
        if (!this.accept(",")) break;
      }
      this.expect("}");
      return et;
    }
    // declarator: returns {name, t, loc, params}
    declarator(base, abstract) {
      let ptrs = [];
      while (this.is("*")) {
        this.next();
        let c = false;
        while (this.t.k === "kw" && /^(const|volatile|restrict|__restrict)$/.test(this.t.v)) { if (this.t.v === "const") c = true; this.next(); }
        ptrs.push(c);
      }
      while (this.is("__attribute__")) this.skipAttr();
      let inner = null, name = null, loc = null, params = null;
      if (this.is("(") && (this.peek(1).v === "*" || (this.peek(1).k === "id" && !this.isTypeStart(this.peek(1)) && !abstract) || this.peek(1).v === "(" || this.peek(1).v === "^")) {
        this.next();
        inner = this.declarator(T.void, abstract);
        this.expect(")");
      } else if (this.t.k === "id") {
        loc = this.loc(); name = this.next().v;
      }
      const suffix = [];
      for (;;) {
        if (this.is("[")) {
          this.next();
          while (this.t.k === "kw" && /^(static|const|restrict|volatile)$/.test(this.t.v)) this.next();
          let n = null, vla = null;
          if (!this.is("]")) {
            const e = this.assign();
            const cv = this.constVal(e);
            if (cv == null) { if (!isInt(e.t) && !isErr(e.t)) this.error(this.loc(), "size of array " + (name ? q(name) + " " : "") + "has non-integer type"); vla = this.rv(e); }
            else {
              n = Number(cv);
              if (n < 0) this.error(loc || this.loc(), "size of array " + (name ? q(name) + " " : "") + "is negative");
            }
          }
          this.expect("]");
          suffix.push({ arr: true, n, vla });
          continue;
        }
        if (this.is("(")) {
          this.next();
          const r = this.paramList();
          suffix.push({ fn: true, r });
          if (!params) params = r.params;
          continue;
        }
        break;
      }
      while (this.is("__attribute__")) this.skipAttr();
      if (this.t.k === "kw" && (this.t.v === "asm" || this.t.v === "__asm__")) this.skipAttr();
      let t = base;
      for (const c of ptrs) t = qual(ptr(t), c);
      for (let k = suffix.length - 1; k >= 0; k--) {
        const s = suffix[k];
        if (s.arr) { if (t.k === "fn") this.error(loc || this.loc(), "declaration of " + q(name || "type name") + " as array of functions"); t = arr(t, s.n); if (s.vla) t.vla = s.vla; }
        else t = fnT(t, s.r.params.map((p) => p.t), s.r.variadic, s.r.proto);
      }
      if (inner) {
        // substitute: inner was built on void; rebuild with t
        const rebuilt = this.rebase(inner.t, t);
        return { name: inner.name, loc: inner.loc, t: rebuilt, params: inner.params || params };
      }
      return { name, loc, t, params: params || [] };
    }
    rebase(t, base) {
      if (t === T.void || (t.k === "void" && !t.c)) return base;
      if (t.k === "ptr") return Object.assign({}, t, { to: this.rebase(t.to, base) });
      if (t.k === "arr") return Object.assign({}, t, { of: this.rebase(t.of, base), size: (t.n || 0) * this.rebase(t.of, base).size });
      if (t.k === "fn") return Object.assign({}, t, { ret: this.rebase(t.ret, base) });
      return base;
    }
    paramList() {
      const params = [];
      let variadic = false, proto = true;
      if (this.accept(")")) return { params, variadic, proto: this.c23 };
      if (this.is("void") && this.peek(1).v === ")") { this.next(); this.next(); return { params, variadic, proto: true }; }
      // K&R identifier list
      if (this.t.k === "id" && !this.isTypeStart() && (this.peek(1).v === "," || this.peek(1).v === ")")) {
        do { const n = this.next(); params.push({ name: n.v, t: T.int, loc: this.loc(n), c0: n.c }); } while (this.accept(","));
        this.expect(")");
        return { params, variadic: false, proto: false };
      }
      do {
        if (this.accept("...")) { variadic = true; break; }
        const st = this.t;
        const sp = this.declSpecs();
        if (!sp.hadType) {
          if (this.t.k === "id") { this.error(this.loc(), "unknown type name " + q(this.t.v), { range: [this.t.c + 1, this.t.ec] }); this.next(); sp.t = T.int; }
          else this.fail("declaration specifiers or " + q("..."));
        }
        const d = this.declarator(sp.t, true);
        let t = d.t;
        if (t.k === "arr") t = qual(ptr(t.of), false);
        if (t.k === "fn") t = ptr(t);
        params.push({ name: d.name, t, loc: d.loc || this.loc(st), c0: st.c, ec: this.prev().ec });
      } while (this.accept(","));
      this.expect(")");
      return { params, variadic, proto };
    }
    typeName() {
      const sp = this.declSpecs();
      if (!sp.hadType) this.fail("type name");
      return this.declarator(sp.t, true).t;
    }
    fixArraySize(t, init) {
      let n = 0;
      if (init.k === "list") n = init.maxIndex + 1;
      else if (init.k === "str") n = init.v.length + 1;
      return Object.assign({}, t, { n, size: n * t.of.size });
    }
    // initializer for type t -> {k:"expr", e} | {k:"list", items:[{idx|field, init}], maxIndex} | {k:"str", v}
    // "excess elements in ... initializer" has no [-W...] tag and is followed by a note
    excessInit(loc, what) {
      const before = this.diag.out.length;
      this.warn("-Wexcess-initializers", loc, "excess elements in " + what + " initializer", { opt: undefined });
      if (this.diag.out.length > before && this.initName) this.note(loc, "(near initialization for " + q(this.initName) + ")", { noCaret: true });
    }
    initializer(t, sym) {
      if (sym) this.initName = sym.name;
      if (this.is("{")) {
        const open = this.next();
        const items = [];
        let idx = 0, maxIndex = -1;
        while (!this.is("}") && this.t.k !== "eof") {
          let target = idx, field = null;
          if (this.is("[")) { this.next(); const e = this.condExpr(); target = Number(this.constVal(e) || 0); this.expect("]"); this.expect("="); }
          else if (this.is(".") && this.peek(1).k === "id") { this.next(); field = this.next().v; this.expect("="); }
          let sub;
          if (t.k === "arr") sub = t.of;
          else if (t.k === "struct") {
            const fi = field != null ? t.fields.findIndex((f) => f.name === field) : target;
            if (field != null && fi < 0) this.error(this.loc(), "unknown field " + q(field) + " specified in initializer");
            target = fi; sub = t.fields[fi] ? t.fields[fi].t : null;
          } else sub = t;
          const elTok = this.t;   // gcc points at the first token of the extra element
          if (!sub) {
            const e = this.is("{") ? this.initializer(T.int, null) : { k: "expr", e: this.assign() };
            void e;
            if (t.k === "struct" || t.k === "arr") this.excessInit(this.loc(elTok), t.k === "arr" ? "array" : "struct");
          } else {
            const init = this.initializer(sub, null);
            if (t.k === "arr" && t.n != null && target >= t.n) this.excessInit(this.loc(elTok), "array");
            else if (t.k !== "arr" && t.k !== "struct" && items.length >= 1) this.excessInit(this.loc(elTok), "scalar");
            else items.push({ idx: target, init, t: sub });
          }
          maxIndex = Math.max(maxIndex, target);
          idx = target + 1;
          if (!this.accept(",")) break;
        }
        if (!this.accept("}")) this.fail(q("}"), { under: [open.c, open.c + 1] });
        if (t.k !== "arr" && t.k !== "struct") {
          // braces around a scalar
          return items[0] ? items[0].init : { k: "expr", e: this.mkNum(0, T.int) };
        }
        return { k: "list", items, maxIndex };
      }
      if (t.k === "arr" && (isInt(t.of) && t.of.size === 1) && this.t.k === "str") {
        const e = this.primary();
        const s = e.v;
        if (t.n != null && s.length > t.n) this.warn("-Wdefault", this.loc(), "initializer-string for array of " + q(tname(t.of)) + " is too long");
        return { k: "str", v: s };
      }
      const st = this.t;
      const e = this.assign();
      if (t.k === "arr" || (t.k === "struct" && !isStruct(e.t))) {
        if (t.k === "arr") this.error(this.loc(st), "invalid initializer");
        else this.error(this.loc(st), "invalid initializer");
        return { k: "expr", e };
      }
      return { k: "expr", e: this.convAssign(t, e, { kind: "init", st }) };
    }

    /* ---------------- statements ---------------- */
    compound(isFnBody) {
      const open = this.expect("{");
      if (!isFnBody) this.push();
      const items = [];
      while (!this.is("}")) {
        if (this.t.k === "eof") {
          // gcc's end-of-input location is the first token of the last line; the error is
          // repeated, without the source line, for each enclosing block still open
          let k = this.p - 1;
          while (k > 0 && this.toks[k - 1].l === this.toks[k].l && this.toks[k - 1].f === this.toks[k].f) k--;
          const at = this.toks[Math.max(0, k)];
          this.error(this.loc(at), "expected declaration or statement at end of input", { range: [at.c + 1, at.ec] });
          const e = new CError("eof"); e.eofTok = at; throw e;
        }
        try { items.push(this.blockItem()); } catch (e) {
          if (e instanceof CError && e.eofTok) this.error(this.loc(e.eofTok), "expected declaration or statement at end of input", { noCaret: true });
          throw e;
        }
      }
      const close = this.next();
      if (!isFnBody) this.pop();
      return { k: "block", items, l: open.l, endL: close.l };
    }
    blockItem() {
      if (this.isTypeStart() && !(this.t.k === "id" && this.peek(1).v === ":")) return this.localDecl();
      // "foo_t x;" with foo_t unknown: gcc reads a declaration whose type it does not know
      if (this.t.k === "id" && this.peek(1).k === "id" && !this.lookup(this.t.v)) {
        const t = this.t;
        this.error(this.loc(t), "unknown type name " + q(t.v), { range: [t.c + 1, t.ec] });
        return this.localDecl(T.int);
      }
      if (this.is("_Static_assert") || this.is("static_assert")) { this.staticAssert(); return { k: "empty" }; }
      return this.stmt();
    }
    localDecl(unknownType) {
      const st = this.t;
      let specs;
      if (unknownType) { this.next(); specs = { t: unknownType, storage: null, hadType: true, c: false, inline: false, unknown: true }; }
      else specs = this.declSpecs();
      const decls = [];
      if (this.accept(";")) return { k: "decl", vars: decls, l: st.l };
      for (;;) {
        const d = this.declarator(specs.t, false);
        if (!d.name) this.fail("identifier or " + q("("));
        if (specs.storage === "typedef") { this.declare({ kind: "typedef", name: d.name, t: Object.assign({}, d.t, { td: d.name }), loc: d.loc }); }
        else if (d.t.k === "fn" || specs.storage === "extern") {
          if (d.t.k === "fn") { const old = this.funcs.get(d.name); const s = old || { kind: "fn", name: d.name, t: d.t, loc: d.loc, params: d.params, global: true }; if (!old) this.funcs.set(d.name, s); this.scopes[this.scopes.length - 1].set(d.name, s); }
          else { const g = this.scopes[0].get(d.name); this.scopes[this.scopes.length - 1].set(d.name, g || { kind: "var", name: d.name, t: d.t, global: true, extern: true, loc: d.loc, read: true }); }
        } else {
          if (d.t.k === "void") { this.error(d.loc, "variable or field " + q(d.name) + " declared void"); d.t = T.int; }
          const sym = { kind: "var", name: d.name, t: d.t, loc: d.loc, stmtL: st.l, unknownType: !!specs.unknown };
          if (specs.storage === "static") { sym.global = true; sym.isStatic = true; sym.local = true; sym.uniq = this.fn.name + "." + d.name; this.globals.push(sym); }
          let init = null;
          if (this.accept("=")) {
            this.declare(sym);
            init = this.initializer(d.t, sym);
            sym.init = init;
            if (sym.t.k === "arr" && sym.t.n == null) sym.t = this.fixArraySize(sym.t, init);
            this.scopes[this.scopes.length - 1].delete(d.name);
          } else if (sym.t.k === "arr" && sym.t.n == null && !sym.global) {
            this.error(d.loc, "array size missing in " + q(d.name), { range: [d.loc.c + 1, d.loc.c + d.name.length] });
            sym.t = arr(sym.t.of, 1);
          }
          if (!sym.global) this.allocLocal(sym);
          if (sym.t.k === "struct" && !sym.t.complete) { this.error(d.loc, "storage size of " + q(d.name) + " isn" + RQ + "t known", { range: [d.loc.c + 1, d.loc.c + d.name.length] }); sym.t = T.int; }
          this.declare(sym);
          if (init) sym.hasInit = true;
          decls.push({ sym, init, l: d.loc.l });
        }
        if (this.accept(",")) continue;
        if (this.accept(";")) break;
        // GCC: "expected ‘,’ or ‘;’ before ‘int’" (after an unknown type name it lists more)
        this.expected(unknownType ? q("=") + ", " + q(",") + ", " + q(";") + ", " + q("asm") + " or " + q("__attribute__") : q(",") + " or " + q(";"));
        // skip to the next ';' and carry on
        while (!this.is(";") && !this.is("}") && this.t.k !== "eof") this.next();
        this.accept(";");
        break;
      }
      return { k: "decl", vars: decls, l: st.l, sc: this.scopes.slice(1) };
    }
    stmt() {
      const n = this.stmt0();
      if (n && !n.sc) n.sc = this.scopes.slice(1);
      return n;
    }
    stmt0() {
      const t = this.t;
      const L = t.l;
      if (t.k === "id" && this.peek(1).v === ":" ) {
        this.next(); this.next();
        const lab = this.labels.get(t.v) || { name: t.v };
        if (lab.defined) this.error(this.loc(t), "duplicate label " + q(t.v));
        lab.defined = true; lab.loc = this.loc(t);
        this.labels.set(t.v, lab);
        if (this.is("}")) return { k: "label", name: t.v, body: { k: "empty" }, l: L };
        return { k: "label", name: t.v, body: this.stmt(), l: L };
      }
      if (t.k === "p" && t.v === "{") return this.compound(false);
      if (t.k === "p" && t.v === ";") { this.next(); return { k: "empty", l: L }; }
      if (t.k === "kw") {
        switch (t.v) {
          case "if": {
            this.next(); const open = this.expect("(");
            const c = this.cond(open);
            this.expect(")", { under: [open.c, open.c + 1], fix: ")" });
            const a = this.subStmt();
            let b = null;
            if (this.accept("else")) b = this.subStmt();
            return { k: "if", c, a, b, l: L, pc: open && open.c };
          }
          case "while": {
            this.next(); const open = this.expect("(");
            const c = this.cond(open);
            this.expect(")", { under: [open.c, open.c + 1], fix: ")" });
            this.loopDepth = (this.loopDepth || 0) + 1;
            const body = this.subStmt();
            this.loopDepth--;
            return { k: "while", c, body, l: L };
          }
          case "do": {
            this.next();
            this.loopDepth = (this.loopDepth || 0) + 1;
            const body = this.subStmt();
            this.loopDepth--;
            if (!this.accept("while")) this.fail(q("while"));
            const open = this.expect("(");
            const c = this.cond(open);
            this.expect(")");
            const cl = this.t.l;
            this.expect(";");
            return { k: "do", c, body, l: L, cl };
          }
          case "for": {
            this.next(); const open = this.expect("(");
            this.push();
            let init = null;
            if (this.isTypeStart()) init = this.localDecl();
            else if (!this.accept(";")) { init = { k: "expr", e: this.expr(), l: L }; this.expect(";"); }
            let c = null;
            if (!this.is(";")) c = this.cond(open);
            this.expect(";");
            let step = null;
            if (!this.is(")")) step = this.expr();
            this.expect(")", { under: [open.c, open.c + 1], fix: ")" });
            this.loopDepth = (this.loopDepth || 0) + 1;
            const body = this.subStmt();
            this.loopDepth--;
            const sc = this.scopes.slice(1);
            this.pop();
            return { k: "for", init, c, step, body, l: L, sc };
          }
          case "return": {
            this.next();
            const f = this.fn;
            let e = null;
            if (!this.is(";")) {
              const st = this.t;
              e = this.expr();
              if (f.t.ret.k === "void" && !isErr(e.t)) {
                if (e.t.k !== "void") {
                  this.error(this.loc(st), q("return") + " with a value, in function returning void", { opt: "-Wreturn-mismatch" });
                  this.note(f.loc, "declared here");
                }
                e = null;
              } else if (f.t.ret.k !== "void") e = this.convAssign(f.t.ret, e, { kind: "return", st });
            } else if (f.t.ret.k !== "void") {
              this.error(this.loc(t), q("return") + " with no value, in function returning non-void", { range: [t.c + 1, t.ec], opt: "-Wreturn-mismatch" });
              this.note(f.loc, "declared here", { range: [f.loc.c + 1, f.loc.c + f.name.length] });
            }
            this.expect(";");
            return { k: "ret", e, l: L };
          }
          case "break": this.next(); if (!this.loopDepth && !this.switchDepth) this.error(this.loc(t), "break statement not within loop or switch"); this.expect(";"); return { k: "break", l: L };
          case "continue": this.next(); if (!this.loopDepth) this.error(this.loc(t), "continue statement not within a loop"); this.expect(";"); return { k: "cont", l: L };
          case "goto": {
            this.next(); const n = this.next();
            if (!this.labels.has(n.v)) this.labels.set(n.v, { name: n.v, loc: this.loc(n) });
            this.labels.get(n.v).used = true;
            this.expect(";");
            return { k: "goto", name: n.v, l: L };
          }
          case "switch": {
            this.next(); const open = this.expect("(");
            let e = this.rv(this.expr());
            if (!isInt(e.t) && !isErr(e.t)) this.error(this.loc(open), "switch quantity not an integer");
            else e = this.conv(e, promote(e.t));
            this.expect(")");
            this.switchDepth = (this.switchDepth || 0) + 1;
            const saved = this.cases; this.cases = [];
            const body = this.subStmt();
            const cases = this.cases; this.cases = saved;
            this.switchDepth--;
            return { k: "switch", e, body, cases, l: L };
          }
          case "case": {
            this.next();
            const e = this.condExpr();
            const v = this.constVal(e);
            if (v == null) this.error(this.loc(t), "case label does not reduce to an integer constant");
            this.expect(":");
            if (!this.cases) this.error(this.loc(t), "case label not within a switch statement");
            const node = { k: "case", v: v == null ? 0 : Number(v), l: L };
            if (this.cases) this.cases.push(node);
            if (this.is("}")) return node;
            node.body = this.stmtOrDecl();
            return node;
          }
          case "default": {
            this.next(); this.expect(":");
            const node = { k: "case", def: true, l: L };
            if (this.cases) this.cases.push(node); else this.error(this.loc(t), "default label not within a switch statement");
            if (this.is("}")) return node;
            node.body = this.stmtOrDecl();
            return node;
          }
          case "else": this.fail("expression");
        }
      }
      const e = this.expr();
      this.checkUnusedValue(e);
      this.expect(";");
      return { k: "expr", e, l: L };
    }
    stmtOrDecl() { return this.isTypeStart() ? this.localDecl() : this.stmt(); }
    subStmt() {
      if (this.isTypeStart() && this.t.k === "kw") {
        this.error(this.loc(), "a label can only be part of a statement and a declaration is not a statement");
      }
      return this.stmt();
    }
    checkUnusedValue(e) {
      if (!e || isErr(e.t) || e.ios) return;
      if (e.k === "bin" && /^(==|!=|<|>|<=|>=|\+|-|\*|\/)$/.test(e.op)) this.warn("-Wunused-value", { f: e.f, l: e.l, c: e.opc || e.c }, "statement with no effect", {});
    }
    cond(open) {
      const st = this.t;
      const e = this.expr();
      if (e.k === "asg" && e.op === "=" && !e.paren) {
        this.warn("-Wparentheses", { f: st.f, l: st.l, c: st.c }, "suggest parentheses around assignment used as truth value");
      }
      return this.truth(e);
    }
    truth(e) {
      e = this.rv(e);
      if (!isScalar(e.t) && !isErr(e.t)) { this.error({ f: e.f, l: e.l, c: e.c }, "used " + (isStruct(e.t) ? "struct type value" : q(tname(e.t)) + " value") + " where scalar is required"); }
      return e;
    }

    /* ---------------- expressions ---------------- */
    mk(k, t, at, extra) {
      const n = Object.assign({ k, t, f: at.f, l: at.l, c: at.c, ec: at.ec }, extra || {});
      return n;
    }
    mkNum(v, t, at) { return Object.assign({ k: "num", v: is64(t) ? BigInt(v) : v, t }, at ? { f: at.f, l: at.l, c: at.c, ec: at.ec } : {}); }
    span(n, a, b) { n.f = a.f; n.l = a.l; n.c = a.c; n.ec = b.l === a.l ? b.ec : (b.ec || a.ec); n.l1 = b.l1 || b.l; return n; }
    rv(e) {
      // lvalue-to-rvalue: arrays decay, functions decay
      if (!e || !e.t) return e;
      if (e.t.k === "arr") return Object.assign({}, e, { k: "decay", e, t: ptr(e.t.of), lv: false });
      if (e.t.k === "fn") return Object.assign({}, e, { k: "fnaddr", e, t: ptr(e.t), lv: false });
      return e;
    }
    conv(e, t) {
      if (isErr(e.t) || isErr(t)) return e;
      if (sameType(unqual(e.t), unqual(t)) && !(t.bool && !e.t.bool)) return e;
      if (e.k === "num" && isArith(t) && isArith(e.t)) {
        return Object.assign({}, e, { v: constCast(e.v, e.t, t), t });
      }
      return Object.assign({}, e, { k: "conv", e, t, lv: false });
    }
    useVar(sym, asWrite) { if (!sym) return; if (asWrite) sym.set = true; else sym.read = true; }
    convAssign(t, e, how) {
      e = this.rv(e);
      if (isErr(e.t) || isErr(t)) return e;
      const at = how.st ? this.loc(how.st) : { f: e.f, l: e.l, c: e.c };
      const range = [at.c + 1, e.l === at.l ? e.ec : at.c + 1];
      const what = how.kind === "init" ? "initialization of " + qt(t) + " from " : how.kind === "assign" ? "assignment to " + qt(t) + " from " : how.kind === "return" ? "returning " + qt(e.t) + " from a function with return type " + qt(t) : null;
      const argMsg = (m) => "passing argument " + how.argn + " of " + q(how.fname) + " " + m;
      const argNote = () => { if (how.param && how.param.loc) this.note(how.param.loc, "expected " + qt(t) + " but argument is of type " + qt(e.t), { range: [how.param.loc.c + 1, how.param.loc.c + (how.param.name || "").length], under: how.param.c0 ? [[how.param.c0, how.param.loc.c]] : null }); };
      if (isArith(t) && isArith(e.t)) return this.conv(e, t);
      if (t.bool && isPtr(e.t)) return this.conv(e, t);
      if (isPtr(t) && isPtr(e.t)) {
        const a = unqual(t.to), b = unqual(e.t.to);
        if (a.k === "void" || b.k === "void" || sameType(a, b)) {
          if (e.t.to.c && !t.to.c && how.kind !== "return" && e.k !== "str" && !(e.k === "decay" && e.e.k === "str")) {
            const m = how.kind === "arg" ? argMsg("discards " + q("const") + " qualifier from pointer target type") : (how.kind === "init" ? "initialization" : "assignment") + " discards " + q("const") + " qualifier from pointer target type";
            this.warn("-Wdiscarded-qualifiers", at, m, { range });
            if (how.kind === "arg") argNote();
          }
          return this.conv(e, t);
        }
        if (how.kind === "arg") { this.error(at, argMsg("from incompatible pointer type"), { range, opt: "-Wincompatible-pointer-types" }); argNote(); }
        else if (how.kind === "return") this.error(at, "returning " + qt(e.t) + " from a function with incompatible return type " + qt(t), { range, opt: "-Wincompatible-pointer-types" });
        else this.error(at, (how.kind === "init" ? "initialization of " : "assignment to ") + qt(t) + " from incompatible pointer type " + qt(e.t), { range, opt: "-Wincompatible-pointer-types" });
        return this.conv(e, t);
      }
      if (isPtr(t) && isInt(e.t)) {
        const cv = this.constVal(e);
        if (cv != null && Number(cv) === 0) return this.conv(e, t);
        if (how.kind === "arg") {
          this.error(at, argMsg("makes pointer from integer without a cast"), { opt: "-Wint-conversion", labels: [{ c: at.c, text: lname(e.t) }] });
          if (e.k === "id" || e.k === "idx") this.note(at, "possible fix: take the address with " + q("&"), { fix: "&" });
          argNote();
        } else this.error(at, what + (how.kind === "return" ? "" : qt(e.t)) + " makes pointer from integer without a cast", { range, opt: "-Wint-conversion" });
        return this.conv(e, t);
      }
      if (isInt(t) && isPtr(e.t)) {
        if (how.kind === "arg") { this.error(at, argMsg("makes integer from pointer without a cast"), { opt: "-Wint-conversion", labels: [{ c: at.c, text: lname(e.t) }] }); argNote(); }
        else this.error(at, what + (how.kind === "return" ? "" : qt(e.t)) + " makes integer from pointer without a cast", { range, opt: "-Wint-conversion" });
        return this.conv(e, t);
      }
      if (isStruct(t) && isStruct(e.t) && t.id === e.t.id) return e;
      const kindWord = how.kind === "init" ? "initializing" : how.kind === "assign" ? "assigning to" : how.kind === "return" ? "returning" : "passing";
      if (how.kind === "arg") { this.error(at, "incompatible type for argument " + how.argn + " of " + q(how.fname)); argNote(); }
      else if (how.kind === "return") this.error(at, "incompatible types when returning type " + qt(e.t) + " but " + qt(t) + " was expected");
      else this.error(at, "incompatible types when " + kindWord + " type " + qt(t) + " " + (how.kind === "init" ? "using" : "from") + " type " + qt(e.t), { range });
      return Object.assign({}, e, { t: T.err });
    }
    expr() {
      let e = this.assign();
      while (this.is(",")) {
        this.next();
        const r = this.rv(this.assign());
        e = this.span({ k: "comma", a: e, b: r, t: r.t }, e, r);
      }
      return e;
    }
    assign() {
      const st = this.t;
      const lhs = this.condExpr();
      const op = this.t.v;
      if (this.t.k === "p" && /^(=|\+=|-=|\*=|\/=|%=|<<=|>>=|&=|\|=|\^=)$/.test(op)) {
        const opTok = this.next();
        const rst = this.t;
        const rhs = this.assign();
        if (isErr(lhs.t) || isErr(rhs.t)) return this.span({ k: "asg", op, a: lhs, b: rhs, t: T.err }, st, rhs);
        if (!lhs.lv) { this.error(this.loc(opTok), "lvalue required as left operand of assignment", { range: null }); return this.span({ k: "asg", op, a: lhs, b: rhs, t: T.err }, st, rhs); }
        if (lhs.t.k === "arr") { this.error(this.loc(opTok), "assignment to expression with array type"); return this.span({ k: "asg", op, a: lhs, b: rhs, t: T.err }, st, rhs); }
        if (lhs.t.c || (lhs.k === "id" && lhs.sym && lhs.sym.t.c)) {
          this.error(this.loc(opTok), lhs.k === "id" ? "assignment of read-only variable " + q(lhs.sym.name) : "assignment of read-only location " + q(srcText(this, lhs)));
        }
        if (lhs.sym) { lhs.sym.set = true; if (op !== "=") lhs.sym.read = lhs.sym.read || false; }
        let b;
        if (op === "=") b = this.convAssign(lhs.t, rhs, { kind: "assign", st: rst });
        else {
          const bop = op.slice(0, -1);
          const r = this.rv(rhs);
          if (isPtr(lhs.t) && (bop === "+" || bop === "-") && isInt(r.t)) b = this.conv(r, T.long);
          else if (!isArith(lhs.t) || !isArith(r.t)) { this.error(this.loc(opTok), "invalid operands to binary " + bop + " (have " + qt(lhs.t) + " and " + qt(r.t) + ")"); b = r; }
          else b = r;
          if ((bop === "/" || bop === "%") && isInt(r.t)) { const cv = this.constVal(r); if (cv != null && Number(cv) === 0) this.warn("-Wdiv-by-zero", this.loc(opTok), "division by zero"); }
        }
        return this.span({ k: "asg", op, a: lhs, b, t: unqual(lhs.t), ct: op !== "=" && isArith(lhs.t) ? arithType(lhs.t, b.t) : null, opc: opTok.c }, st, rhs);
      }
      return lhs;
    }
    condExpr() {
      const st = this.t;
      const c = this.binary(0);
      if (!this.is("?")) return c;
      this.next();
      const a = this.rv(this.expr());
      this.expect(":");
      const b = this.rv(this.condExpr());
      let t;
      if (isArith(a.t) && isArith(b.t)) t = arithType(a.t, b.t);
      else if (isPtr(a.t) && isPtr(b.t)) t = a.t.to.k === "void" ? b.t : a.t;
      else if (isPtr(a.t)) t = a.t;
      else if (isPtr(b.t)) t = b.t;
      else if (isStruct(a.t)) t = a.t;
      else t = a.t.k === "void" || b.t.k === "void" ? T.void : a.t;
      const ca = isArith(t) && isArith(a.t) ? this.conv(a, t) : a;
      const cb = isArith(t) && isArith(b.t) ? this.conv(b, t) : b;
      return this.span({ k: "cond", test: this.truth(c), a: ca, b: cb, t }, st, b);
    }
    binary(minPrec) {
      const PREC = { "||": 1, "&&": 2, "|": 3, "^": 4, "&": 5, "==": 6, "!=": 6, "<": 7, ">": 7, "<=": 7, ">=": 7, "<<": 8, ">>": 8, "+": 9, "-": 9, "*": 10, "/": 10, "%": 10 };
      let l = this.unary();
      for (;;) {
        const t = this.t;
        const pr = t.k === "p" ? PREC[t.v] : undefined;
        if (pr == null || pr <= minPrec) break;
        this.next();
        const r = this.binary(pr);
        l = l.ios && (t.v === (l.ios === "in" ? ">>" : "<<")) ? this.iosBin(t, l, r) : this.mkBin(t, l, r);
      }
      return l;
    }
    // C++ iostreams, the common beginner forms only: std::cout << x << std::endl, std::cerr << x,
    // std::cin >> x >> y (also as a loop condition).  Each << or >> becomes a stdio call.
    iosObject(t) {
      const o = IOSTREAM_OBJS[t.v];
      if (o === "endl") return this.span({ k: "num", v: 0, t: T.int, endl: true }, t, t);
      const sym = this.lookup(o === "in" ? "stdin" : t.v === "cout" ? "stdout" : "stderr");
      if (!sym) return this.undeclared(t);
      const base = this.span({ k: "id", name: sym.name, sym, t: sym.t, lv: true }, t, t);
      return Object.assign({}, base, { ios: o === "in" ? "in" : "out", base, first: true });
    }
    iosCall(name, at, args) {
      const sym = this.lookup(name);
      const callee = this.rv(this.span({ k: "id", name, sym, t: sym.t, lv: false }, at, at));
      return this.span({ k: "call", callee, args, t: T.int, name, lib: true }, at, at);
    }
    iosBin(opTok, l, r0) {
      const r = this.rv(r0);
      const node = (n) => Object.assign(n, { ios: l.ios, base: l.base });
      if (isErr(r.t)) return node({ k: "num", v: 0, t: T.err });
      const strNode = (s) => { const n = this.span({ k: "str", v: s, t: arr(T.char, s.length + 1), lv: true }, r0, r0); this.strings.push(n); return this.rv(n); };
      if (l.ios === "out") {
        let fmt, args = [];
        if (r0.endl) fmt = "\n";
        else if (r.ios) { this.error(this.loc(opTok), "invalid operands to binary " + q("<<")); return node({ k: "num", v: 0, t: T.err }); }
        else {
          const t = r.t;
          if (isPtr(t) && t.to.k === "int" && t.to.size === 1) fmt = "%s";
          else if (isPtr(t)) fmt = "%p";
          else if (isFlt(t)) fmt = t.size === 16 ? "%Lg" : "%g";
          else if (isInt(t) && t.size === 1 && !t.bool) fmt = "%c";
          else if (isInt(t)) fmt = "%" + (t.size === 8 ? (t.rank === 5 ? "ll" : "l") : "") + (t.uns && !t.bool ? "u" : "d");
          else { this.error(this.loc(opTok), "no match for " + q("operator<<") + " (operand types are " + q("std::ostream") + " and " + q(tname(t)) + ")"); return node({ k: "num", v: 0, t: T.err }); }
          args = [isFlt(t) && t.size === 4 ? this.conv(r, T.double) : isInt(t) ? this.conv(r, promote(t)) : r];
        }
        let e = this.iosCall("fprintf", opTok, [l.base, strNode(fmt)].concat(args));
        if (r0.endl) e = { k: "comma", a: e, b: this.iosCall("fflush", opTok, [l.base]), t: T.int };
        return node(l.first ? e : { k: "comma", a: l, b: e, t: T.int });
      }
      // input: x must be something we can store into
      const t = r0.t;
      let fmt;
      if (t.k === "arr" && t.of.k === "int" && t.of.size === 1) fmt = "%s";
      else if (!r0.lv || r0.ios || r0.endl) { this.error(this.loc(opTok), "no match for " + q("operator>>") + " (operand types are " + q("std::istream") + " and " + q(tname(r.t)) + ")"); return node({ k: "num", v: 0, t: T.err }); }
      else if (isFlt(t)) fmt = t.size === 4 ? "%f" : t.size === 8 ? "%lf" : "%Lf";
      else if (isInt(t) && t.size === 1 && !t.bool) fmt = " %c";
      else if (isInt(t) && !t.bool) fmt = "%" + (t.size === 8 ? "l" : t.size === 2 ? "h" : "") + (t.uns ? "u" : "d");
      else if (isPtr(t) && t.to.k === "int" && t.to.size === 1) fmt = "%s";
      else { this.error(this.loc(opTok), "no match for " + q("operator>>") + " (operand types are " + q("std::istream") + " and " + q(tname(t)) + ")"); return node({ k: "num", v: 0, t: T.err }); }
      if (r0.sym) { r0.sym.set = true; r0.sym.addr = true; }
      const target = fmt === "%s" ? r : this.span({ k: "addr", e: r0, t: ptr(t) }, r0, r0);
      const call = this.iosCall("fscanf", opTok, [l.base, strNode(fmt), target]);
      const one = { k: "num", v: 1, t: T.int };
      const ok = { k: "bin", op: "==", a: call, b: one, t: T.int, ct: T.int };
      return node(l.first ? ok : { k: "bin", op: "&&", a: this.truth(l), b: this.truth(ok), t: T.int });
    }
    mkBin(opTok, l0, r0) {
      const op = opTok.v;
      const l = this.rv(l0), r = this.rv(r0);
      const node = this.span({ k: "bin", op, a: l, b: r, opc: opTok.c }, l0, r0);
      if (isErr(l.t) || isErr(r.t)) { node.t = T.err; return node; }
      const bad = () => {
        this.error(this.loc(opTok), "invalid operands to binary " + op + " (have " + qt(l.t) + " and " + qt(r.t) + ")", { under: [[l0.c, l0.l === opTok.l ? l0.ec : l0.c + 1], [r0.c, r0.l === opTok.l ? r0.ec : r0.c + 1]] });
        node.t = T.err; return node;
      };
      if (op === "&&" || op === "||") { node.a = this.truth(l); node.b = this.truth(r); node.t = T.int; return node; }
      if ((op === "/" || op === "%") && isInt(r.t)) { const cv = this.constVal(r); if (cv != null && Number(cv) === 0) this.warn("-Wdiv-by-zero", this.loc(opTok), "division by zero"); }
      if (/^(==|!=|<|>|<=|>=)$/.test(op)) {
        node.t = T.int;
        if (isArith(l.t) && isArith(r.t)) {
          const ct = arithType(l.t, r.t);
          // -Wsign-compare (-Wextra): a signed operand converted to unsigned for the comparison
          if (isInt(ct) && ct.uns && isInt(l.t) && isInt(r.t)) {
            const pl = promote(l.t), pr = promote(r.t);
            const signedSide = !pl.uns ? l : !pr.uns ? r : null;
            const cv = signedSide ? this.constVal(signedSide) : null;
            if (signedSide && !(cv != null && cv >= 0)) this.warn("-Wsign-compare", this.loc(opTok), "comparison of integer expressions of different signedness: " + qt(unqual(pl)) + " and " + qt(unqual(pr)), { range: [opTok.c + 1, opTok.ec] });
          }
          node.a = this.conv(l, ct); node.b = this.conv(r, ct); node.ct = ct; return node;
        }
        if (isPtr(l.t) && isPtr(r.t)) { node.ct = T.ulong; node.ptrcmp = true; return node; }
        if (isPtr(l.t) || isPtr(r.t)) {
          const other = isPtr(l.t) ? r : l;
          const cv = isInt(other.t) ? this.constVal(other) : null;
          if (!isInt(other.t)) return bad();
          if (cv == null || Number(cv) !== 0) this.warn("-Wdefault", this.loc(opTok), "comparison between pointer and integer");
          node.a = this.conv(l, T.ulong); node.b = this.conv(r, T.ulong); node.ct = T.ulong; node.ptrcmp = true;
          return node;
        }
        return bad();
      }
      if (op === "+" || op === "-") {
        if (isArith(l.t) && isArith(r.t)) { const ct = arithType(l.t, r.t); node.a = this.conv(l, ct); node.b = this.conv(r, ct); node.t = ct; return node; }
        if (isPtr(l.t) && isInt(r.t)) { node.k = "padd"; node.neg = op === "-"; node.p = l; node.i = this.conv(r, T.long); node.t = l.t; node.esz = Math.max(1, l.t.to.size); return node; }
        if (op === "+" && isInt(l.t) && isPtr(r.t)) { node.k = "padd"; node.p = r; node.i = this.conv(l, T.long); node.t = r.t; node.esz = Math.max(1, r.t.to.size); return node; }
        if (op === "-" && isPtr(l.t) && isPtr(r.t)) { node.k = "pdiff"; node.t = Object.assign({}, T.long, { td: "ptrdiff_t" }); node.t = T.long; node.esz = Math.max(1, l.t.to.size); return node; }
        return bad();
      }
      if (op === "*" || op === "/") {
        if (!isArith(l.t) || !isArith(r.t)) return bad();
        const ct = arithType(l.t, r.t); node.a = this.conv(l, ct); node.b = this.conv(r, ct); node.t = ct; return node;
      }
      // integer-only ops
      if (!isInt(l.t) || !isInt(r.t)) return bad();
      if (op === "<<" || op === ">>") { node.t = promote(l.t); node.a = this.conv(l, node.t); node.b = this.conv(r, promote(r.t)); return node; }
      const ct = arithType(l.t, r.t); node.a = this.conv(l, ct); node.b = this.conv(r, ct); node.t = ct; return node;
    }
    unary() {
      const t = this.t;
      if (t.k === "p") {
        switch (t.v) {
          case "++": case "--": {
            this.next(); const e = this.unary();
            if (isErr(e.t)) return e;
            if (!e.lv) { this.error(this.loc(t), "lvalue required as " + (t.v === "++" ? "increment" : "decrement") + " operand"); return Object.assign({}, e, { t: T.err }); }
            if (e.sym) { e.sym.set = true; }
            return this.span({ k: "inc", pre: true, d: t.v === "++" ? 1 : -1, e, t: unqual(e.t), esz: isPtr(e.t) ? Math.max(1, e.t.to.size) : 1 }, t, e);
          }
          case "-": case "+": case "~": case "!": {
            this.next(); const e0 = this.castExpr(); const e = this.rv(e0);
            if (isErr(e.t)) return Object.assign({}, e, { t: T.err });
            if (t.v === "!") { if (!isScalar(e.t)) { this.error(this.loc(t), "wrong type argument to unary exclamation mark"); } return this.span({ k: "not", e, t: T.int }, t, e0); }
            if (t.v === "~" ? !isInt(e.t) : !isArith(e.t)) { this.error(this.loc(t), "wrong type argument to " + (t.v === "~" ? "bit-complement" : "unary " + (t.v === "-" ? "minus" : "plus"))); return Object.assign({}, e, { t: T.err }); }
            const pt = promote(e.t);
            if (e.k === "num" && t.v === "-") return this.span(Object.assign({}, e, { v: constCast(typeof e.v === "bigint" ? -e.v : -e.v, pt, pt), t: pt }), t, e0);
            return this.span({ k: "neg", op: t.v, e: this.conv(e, pt), t: pt }, t, e0);
          }
          case "*": {
            this.next(); const e0 = this.castExpr(); const e = this.rv(e0);
            if (isErr(e.t)) return e;
            if (!isPtr(e.t)) { this.error(this.loc(t), "invalid type argument of unary " + q("*") + " (have " + qt(e.t) + ")"); return Object.assign({}, e, { t: T.err }); }
            if (e.t.to.k === "void") this.warn("-Wdefault", this.loc(t), "dereferencing " + q("void *") + " pointer");
            return this.span({ k: "deref", e, t: e.t.to, lv: e.t.to.k !== "fn" || true }, t, e0);
          }
          case "&": {
            this.next(); const e = this.castExpr();
            if (isErr(e.t)) return e;
            if (e.k === "fnaddr" || e.t.k === "fn") return this.span({ k: "fnaddr", e: e.e || e, t: ptr(e.t.k === "fn" ? e.t : e.t.to) }, t, e);
            if (!e.lv) { this.error(this.loc(t), "lvalue required as unary " + q("&") + " operand"); return Object.assign({}, e, { t: T.err }); }
            if (e.sym) e.sym.addr = true;
            return this.span({ k: "addr", e, t: ptr(e.t) }, t, e);
          }
          case "(": {
            if (this.isTypeStart(this.peek(1))) return this.castExpr();
            break;
          }
        }
      }
      if (t.k === "kw" && t.v === "sizeof") {
        this.next();
        let ty;
        if (this.is("(") && this.isTypeStart(this.peek(1))) {
          this.next(); ty = this.typeName(); const cl = this.expect(")");
          if (this.is("{")) { const e = this.compoundLiteral(ty, t); return this.span({ k: "num", v: BigInt(e.t.size), t: Object.assign({}, T.ulong, { td: "size_t" }) }, t, cl); }
          if (ty.k === "struct" && !ty.complete) this.error(this.loc(t), "invalid application of " + q("sizeof") + " to incomplete type " + qt(ty));
          return this.span({ k: "num", v: BigInt(ty.size), t: Object.assign({}, T.ulong, { td: "size_t" }) }, t, cl);
        }
        const e = this.unary();
        if (e.t.vla) return this.span({ k: "vlasize", e, t: Object.assign({}, T.ulong, { td: "size_t" }) }, t, e);
        return this.span({ k: "num", v: BigInt(e.t.k === "fn" ? 1 : e.t.size), t: Object.assign({}, T.ulong, { td: "size_t" }) }, t, e);
      }
      if (t.k === "kw" && (t.v === "alignof" || t.v === "_Alignof")) {
        this.next(); this.expect("("); const ty = this.typeName(); const cl = this.expect(")");
        return this.span({ k: "num", v: BigInt(alignOf(ty)), t: Object.assign({}, T.ulong, { td: "size_t" }) }, t, cl);
      }
      return this.postfix();
    }
    castExpr() {
      const t = this.t;
      if (this.is("(") && this.isTypeStart(this.peek(1))) {
        this.next();
        const ty = this.typeName();
        const cl = this.expect(")");
        if (this.is("{")) return this.postfixOps(this.compoundLiteral(ty, t));
        const e0 = this.castExpr();
        const e = this.rv(e0);
        if (isErr(e.t)) return e;
        if (ty.k === "void") return this.span({ k: "cast", e, t: T.void }, t, e0);
        if (!isScalar(ty) || !isScalar(e.t)) {
          if (!(isStruct(ty) && isStruct(e.t) && ty.id === e.t.id)) { this.error(this.loc(t), "conversion to non-scalar type requested"); return Object.assign({}, e, { t: T.err }); }
        }
        if (isPtr(ty) && isFlt(e.t) || isFlt(ty) && isPtr(e.t)) { this.error(this.loc(t), "pointer value used where a floating-point was expected"); return Object.assign({}, e, { t: T.err }); }
        if (e.k === "num" && isArith(ty)) return this.span(Object.assign({}, e, { v: constCast(e.v, e.t, ty), t: unqual(ty), cast: true }), t, e0);
        void cl;
        return this.span({ k: "conv", e, t: unqual(ty), cast: true }, t, e0);
      }
      return this.unary();
    }
    compoundLiteral(ty, at) {
      const sym = { kind: "var", name: "(compound literal)", t: ty, loc: this.loc(at), read: true };
      const init = this.initializer(ty, sym);
      if (ty.k === "arr" && ty.n == null) sym.t = this.fixArraySize(ty, init);
      sym.init = init;
      if (this.fn) this.allocLocal(sym); else { sym.global = true; this.globals.push(sym); }
      return this.span({ k: "complit", sym, t: sym.t, lv: true }, at, this.prev());
    }
    postfix() { return this.postfixOps(this.primary()); }
    postfixOps(e) {
      for (;;) {
        const t = this.t;
        if (t.k !== "p") break;
        if (t.v === "[") {
          this.next();
          const i0 = this.expr();
          const cl = this.expect("]");
          let a = this.rv(e), i = this.rv(i0);
          if (isErr(a.t) || isErr(i.t)) { e = this.span({ k: "deref", e: a, t: T.err }, e, cl); continue; }
          if (isInt(a.t) && isPtr(i.t)) { const tmp = a; a = i; i = tmp; }
          if (!isPtr(a.t)) { this.error(this.loc(t), "subscripted value is neither array nor pointer nor vector"); e = Object.assign({}, e, { t: T.err }); continue; }
          if (!isInt(i.t)) { this.error(this.loc(t), "array subscript is not an integer"); e = Object.assign({}, e, { t: T.err }); continue; }
          if (e.t.k === "arr" && e.t.n != null && i.k === "num" && (Number(i.v) >= e.t.n || Number(i.v) < 0)) {
            this.warn("-Warray-bounds", this.loc(t), "array subscript " + Number(i.v) + " is " + (Number(i.v) < 0 ? "below" : "above") + " array bounds of " + q(tname(e.t)));
          }
          if (i.t.name === "char" && this.W["char-subscripts"]) this.warn("-Wchar-subscripts", this.loc(t), "array subscript has type " + q("char"));
          const pe = { k: "padd", p: a, i: this.conv(i, T.long), t: a.t, esz: Math.max(1, a.t.to.size) };
          e = this.span({ k: "deref", e: pe, t: a.t.to, lv: true, sym: null, base: e }, e, cl);
          if (e.base && e.base.sym) e.base.sym.read = true;
          continue;
        }
        if (t.v === "(") { e = this.call(e); continue; }
        if (t.v === "." || t.v === "->") {
          this.next();
          const nt = this.next();
          if (nt.k !== "id") { this.p--; this.fail("identifier"); }
          let st = e.t;
          let base = e;
          if (t.v === "->") {
            const r = this.rv(e);
            if (isErr(r.t)) { e = Object.assign({}, e, { t: T.err }); continue; }
            if (!isPtr(r.t) || !isStruct(r.t.to)) { this.error(this.loc(t), "invalid type argument of " + q("->") + " (have " + qt(r.t) + ")"); e = Object.assign({}, e, { t: T.err }); continue; }
            st = r.t.to; base = { k: "deref", e: r, t: st, lv: true, f: e.f, l: e.l, c: e.c, ec: e.ec };
          } else if (!isStruct(st)) {
            if (!isErr(st)) this.error(this.loc(t), "request for member " + q(nt.v) + " in something not a structure or union");
            e = Object.assign({}, e, { t: T.err }); continue;
          }
          if (!st.complete) { this.error(this.loc(t), "invalid use of undefined type " + qt(st)); e = Object.assign({}, e, { t: T.err }); continue; }
          const fld = st.fields.find((f) => f.name === nt.v);
          if (!fld) {
            const s = suggest(nt.v, st.fields.map((f) => f.name));
            // gcc points at the member name when it has a suggestion, else at the . or ->
            if (s) this.error(this.loc(nt), qt(st) + " has no member named " + q(nt.v) + "; did you mean " + q(s) + "?", { range: [nt.c + 1, nt.ec], fix: s });
            else this.error(this.loc(t), qt(st) + " has no member named " + q(nt.v), { range: [t.c + 1, t.ec] });
            e = Object.assign({}, e, { t: T.err }); continue;
          }
          if (e.sym) e.sym.read = true;
          e = this.span({ k: "member", e: base, off: fld.off, t: e.t && e.t.c ? qual(fld.t, true) : fld.t, lv: true, name: nt.v }, e, nt);
          continue;
        }
        if (t.v === "++" || t.v === "--") {
          this.next();
          if (isErr(e.t)) continue;
          if (!e.lv) { this.error(this.loc(t), "lvalue required as " + (t.v === "++" ? "increment" : "decrement") + " operand"); e = Object.assign({}, e, { t: T.err }); continue; }
          if (e.sym) e.sym.set = true;
          e = this.span({ k: "inc", pre: false, d: t.v === "++" ? 1 : -1, e, t: unqual(e.t), esz: isPtr(e.t) ? Math.max(1, e.t.to.size) : 1 }, e, t);
          continue;
        }
        break;
      }
      return e;
    }
    call(fe) {
      const open = this.next();
      const args = [];
      const argToks = [];
      if (!this.is(")")) {
        do { argToks.push(this.t); args.push(this.assign()); } while (this.accept(","));
      }
      const close = this.expect(")", { under: [open.c, open.c + 1], fix: ")" });
      let f = fe;
      if (isErr(f.t)) return this.span({ k: "call", callee: f, args, t: T.err }, fe, close);
      let ft = f.t;
      if (ft.k === "ptr" && ft.to.k === "fn") ft = ft.to;
      if (ft.k !== "fn") {
        this.error(this.loc(open), "called object " + (fe.k === "id" ? q(fe.name) + " " : "") + "is not a function or function pointer", { under: [[fe.c, fe.ec]] });
        return this.span({ k: "call", callee: f, args, t: T.err }, fe, close);
      }
      const name = fe.k === "id" ? fe.name : null;
      const sym = fe.k === "id" ? fe.sym : null;
      if (sym && sym.kind === "fn") sym.used = true;
      const ps = ft.params;
      if (ft.proto && (args.length < ps.length || (args.length > ps.length && !ft.variadic))) {
        const few = args.length < ps.length;
        this.error({ f: fe.f, l: fe.l, c: fe.c }, "too " + (few ? "few" : "many") + " arguments to function " + q(name || srcText(this, fe)) + "; expected " + (ft.variadic ? "at least " : "") + ps.length + ", have " + args.length, { range: [fe.c + 1, fe.ec] });
        if (sym && sym.loc && !sym.sys) this.note(sym.loc, "declared here", { range: [sym.loc.c + 1, sym.loc.c + sym.name.length] });
      }
      const cargs = args.map((a, i) => {
        if (isErr(a.t)) return a;
        if (ft.proto && i < ps.length) {
          const param = sym && sym.params ? sym.params[i] : null;
          return this.convAssign(ps[i], a, { kind: "arg", argn: i + 1, fname: name || "?", param, st: argToks[i] });
        }
        const r = this.rv(a);
        if (r.t.k === "void") { this.error({ f: a.f, l: a.l, c: a.c }, "invalid use of void expression"); return r; }
        if (isFlt(r.t) && r.t.size === 4) return this.conv(r, T.double);
        if (isInt(r.t)) return this.conv(r, promote(r.t));
        return r;
      });
      if (name && FMT_FNS[name] && sym && sym.sys) this.checkFormat(name, fe, args, cargs, argToks);
      return this.span({ k: "call", callee: this.rv(f), args: cargs, t: ft.ret, name: sym && sym.kind === "fn" ? name : null, lib: !!(sym && sym.sys) }, fe, close);
    }
    checkFormat(name, fe, args, cargs, argToks) {
      const [fi, kind] = FMT_FNS[name];
      const fa = args[fi];
      if (!fa || fa.k !== "str") return;
      const fmtTok = argToks[fi];
      const fmt = fa.v;
      // map each byte of the format to a display column (only when the literal is one token on one line)
      const raw = fmtTok && fmtTok.k === "str" && fmtTok.l === fa.l ? fmtTok.v : null;
      const colOf = (bi) => {
        if (!raw) return fa.c;
        // walk the raw literal counting decoded bytes
        let b = 0, i = 1;
        while (i < raw.length - 1 && b < bi) { if (raw[i] === "\\") { i++; if (raw[i] === "x") { i++; while (/[0-9a-fA-F]/.test(raw[i])) i++; } else if (/[0-7]/.test(raw[i])) { let k = 0; while (k < 3 && /[0-7]/.test(raw[i])) { i++; k++; } } else i++; } else i++; b++; }
        return fmtTok.c + i;
      };
      let argi = fi + 1;
      const re = /%([-+ #0'I]*)(\*|\d+)?(?:\.(\*|\d*))?(hh|h|ll|l|L|z|j|t|q)?([diouxXeEfFgGaAcspnm%[])/g;
      let m;
      const used = [];
      while ((m = re.exec(fmt))) {
        if (m[5] === "%") continue;
        if (m[5] === "m") continue;
        if (m[2] === "*") argi++;
        if (m[3] === "*") argi++;
        const conv = m[5], len = m[4] || "";
        const dirStart = colOf(m.index), dirEnd = colOf(m.index + m[0].length);
        let exp;
        if (kind === "p") exp = fmtExpected(conv, len);
        else exp = scanExpected(conv, len, m[1]);
        if (!exp) continue;
        if (m[5] === "[") { /* scanset: consume the class */ const close = fmt.indexOf("]", re.lastIndex + 1); if (close > 0) re.lastIndex = close + 1; }
        const a = args[argi];
        const ca = cargs[argi];
        used.push(argi);
        const dirText = "%" + m[1] + (m[2] || "") + (m[3] != null ? "." + m[3] : "") + len + conv;
        if (!a) {
          this.warn("-Wformat=", { f: fa.f, l: fa.l, c: dirEnd - 1 }, "format " + q(dirText) + " expects a matching " + q(exp.name) + " argument", { range: [dirStart, dirEnd - 1], labels: [{ c: dirEnd - 1, text: exp.name }] });
          argi++;
          continue;
        }
        const at = ca && ca.k === "conv" && !ca.cast ? ca.e.t : (ca ? ca.t : a.t);
        if (!isErr(at) && !exp.ok(at)) {
          const argCol = a.k === "bin" && a.opc ? a.opc : a.c;
          const labels = [{ c: dirEnd - 1, text: exp.name }];
          const same = a.l === fa.l;
          if (same) labels.push({ c: argCol, text: lname(at) });
          const fix = kind === "p" ? fixFor(at, m) : null;
          this.warn("-Wformat=", { f: fa.f, l: fa.l, c: dirEnd - 1 }, "format " + q(dirText) + " expects argument of type " + q(exp.name) + ", but argument " + (argi + 1) + " has type " + qt(at),
            { range: [dirStart, dirEnd - 1], under: same ? [[a.c, a.ec]] : null, labels, fix: fix || undefined, fixCol: dirStart });
        }
        argi++;
      }
      if (argi < args.length && kind === "p") {
        this.warn("-Wformat-extra-args", { f: fa.f, l: fa.l, c: fa.c }, "too many arguments for format", { range: [fa.c + 1, fa.ec] });
      }
    }
    primary() {
      const t = this.t;
      switch (t.k) {
        case "num": {
          this.next();
          return this.span(numLiteral(t.v, this, t), t, t);
        }
        case "chr": {
          this.next();
          if (t.unterminated) this.warn("-Wdefault", this.loc(t), "missing terminating ' character");
          return this.span({ k: "num", v: charValue(t.v), t: this.opts.cxx ? T.char : T.int }, t, t);
        }
        case "str": {
          let s = "";
          let last = t;
          let wide = false;
          while (this.t.k === "str") {
            const st = this.next();
            last = st;
            if (st.unterminated) { this.error(this.loc(st), "missing terminating \" character"); }
            const m = /^(L|u8|u|U)?"([\s\S]*)"?$/.exec(st.v);
            if (m[1] === "L") wide = true;
            s += G.utf8ToBytes(unescapeC(m[2].replace(/"$/, "")));
          }
          void wide;
          const node = this.span({ k: "str", v: s, t: arr(T.char, s.length + 1), lv: true }, t, last);
          this.strings.push(node);
          return node;
        }
        case "id": {
          this.next();
          const sym = this.lookup(t.v);
          if (!sym && this.opts.iostream && IOSTREAM_OBJS[t.v]) return this.iosObject(t);
          if (!sym) return this.undeclared(t);
          if (sym.kind === "typedef") { this.p--; this.fail("expression"); }
          if (sym.kind === "enumc") return this.span({ k: "num", v: sym.val, t: T.int, enumc: t.v }, t, t);
          if (sym.kind === "var") { if (!this.isNextAssign()) sym.read = true; }
          if (sym.func) return this.span({ k: "str", v: sym.func, t: sym.t, lv: true, funcName: true }, t, t);
          return this.span({ k: "id", name: t.v, sym, t: sym.t, lv: sym.kind === "var" }, t, t);
        }
        case "kw": {
          if (t.v === "true" || t.v === "false") { this.next(); return this.span({ k: "num", v: t.v === "true" ? 1 : 0, t: T.bool }, t, t); }
          if (t.v === "nullptr") { this.next(); return this.span({ k: "num", v: 0, t: ptr(T.void) }, t, t); }
          if (t.v === "__builtin_inff" || t.v === "__builtin_nanf") { this.next(); this.expect("("); if (this.t.k === "str") this.next(); const cl = this.expect(")"); return this.span({ k: "num", v: t.v === "__builtin_inff" ? Infinity : NaN, t: T.float }, t, cl); }
          if (t.v === "__builtin_offsetof") {
            this.next(); this.expect("("); const ty = this.typeName(); this.expect(","); const f = this.next(); const cl = this.expect(")");
            const fld = ty.fields ? ty.fields.find((x) => x.name === f.v) : null;
            return this.span({ k: "num", v: BigInt(fld ? fld.off : 0), t: Object.assign({}, T.ulong, { td: "size_t" }) }, t, cl);
          }
          break;
        }
        case "p":
          if (t.v === "(") {
            this.next();
            const e = this.expr();
            const cl = this.expect(")", { under: [t.c, t.c + 1], fix: ")" });
            const r = Object.assign({}, e);
            r.paren = true;
            return this.span(r, t, cl);
          }
          break;
      }
      this.fail("expression");
    }
    isNextAssign() { return this.t.k === "p" && /^(=|\+=|-=|\*=|\/=|%=|<<=|>>=|&=|\|=|\^=)$/.test(this.t.v); }
    undeclared(t) {
      const name = t.v;
      if (this.is("(")) {
        // implicit declaration of a function
        const visible = [];
        for (const sc of this.scopes) for (const [n, s] of sc) if (s.kind === "fn" || s.kind === "var") visible.push(n);
        for (const n of Object.keys(FN_HEADER)) if (this.funcs.has(n)) visible.push(n);
        const s = suggest(name, visible.filter((n) => this.lookup(n) && this.lookup(n).kind === "fn"));
        const msg = "implicit declaration of function " + q(name) + (s ? "; did you mean " + q(s) + "?" : "");
        const ex = { range: [t.c + 1, t.ec], opt: "-Wimplicit-function-declaration", fix: s || undefined };
        let shown = false;
        if (!this.c89) { this.error(this.loc(t), msg, ex); shown = true; }
        else if (this.opts.wall && this.W["implicit-function-declaration"] !== false) { this.warn("-Wimplicit-function-declaration", this.loc(t), msg, ex); shown = true; }
        const hdr = FN_HEADER[name];
        if (shown && hdr && !s) this.includeNote(name, hdr);
        if (GCC_BUILTINS.has(name) && !s) {
          const before = this.diag.out.length;
          this.warn("-Wbuiltin-declaration-mismatch", this.loc(t), "incompatible implicit declaration of built-in function " + q(name), { range: [t.c + 1, t.ec], opt: "-Wbuiltin-declaration-mismatch" });
          if (hdr && this.diag.out.length > before) { if (shown) this.note(this.loc(t), "include " + q("<" + hdr + ">") + " or provide a declaration of " + q(name), { noCaret: true }); else this.includeNote(name, hdr); }
        }
        const sym = { kind: "fn", name, t: fnT(T.int, [], false, false), loc: this.loc(t), implicit: true, global: true };
        this.scopes[0].set(name, sym);
        this.funcs.set(name, sym);
        return this.span({ k: "id", name, sym, t: sym.t }, t, t);
      }
      if (!this.fn) {
        this.error(this.loc(t), q(name) + " undeclared here (not in a function)", { range: [t.c + 1, t.ec] });
      } else {
        const visible = [];
        for (const sc of this.scopes) for (const [n, s] of sc) if (s.kind === "var" || s.kind === "enumc" || s.kind === "fn") if (!s.sys) visible.push(n);
        const s = suggest(name, visible);
        this.error(this.loc(t), q(name) + " undeclared (first use in this function)" + (s ? "; did you mean " + q(s) + "?" : ""), { range: [t.c + 1, t.ec], fix: s || undefined });
        if (!this.undeclNoted) { this.note(this.loc(t), "each undeclared identifier is reported only once for each function it appears in", { noCaret: true }); this.undeclNoted = true; }
      }
      const sym = { kind: "var", name, t: T.err, loc: this.loc(t), read: true, global: true };
      this.scopes[this.scopes.length > 1 ? 1 : 0].set(name, sym);
      return this.span({ k: "id", name, sym, t: T.err }, t, t);
    }
    includeNote(name, hdr) {
      const src = this.diag.files[this.mainFile] || "";
      const lines = src.split("\n");
      let after = 0;
      lines.forEach((l, i) => { if (/^\s*#\s*include\b/.test(l)) after = i + 1; });
      const L = after + 1;
      const saved = this.diag.out;
      this.note({ f: this.mainFile, l: L, c: 1 }, "include " + q("<" + hdr + ">") + " or provide a declaration of " + q(name), { noCaret: true });
      void saved;
      this.diag.out += "  +++ |+#include <" + hdr + ">\n";
      const text = lines[L - 1];
      if (text != null) this.diag.out += pad(L, 5) + " | " + expandTabs(text) + "\n";
    }
    // constant folding (integer constant expressions)
    constVal(e) {
      if (!e) return null;
      switch (e.k) {
        case "num": return typeof e.v === "bigint" ? e.v : isFlt(e.t) ? null : BigInt(Math.trunc(e.v));
        case "conv": { if (!isInt(e.t)) return null; const v = this.constVal(e.e); if (v == null) { if (isFlt(e.e.t) && e.e.k === "num") return BigInt(Math.trunc(e.e.v)); return null; } return BigInt(constCast(v, T.llong, e.t)); }
        case "neg": { const v = this.constVal(e.e); if (v == null) return null; return e.op === "-" ? -v : e.op === "~" ? ~v : v; }
        case "not": { const v = this.constVal(e.e); return v == null ? null : v === 0n ? 1n : 0n; }
        case "bin": {
          const a = this.constVal(e.a), b = this.constVal(e.b);
          if (a == null || b == null) return null;
          switch (e.op) {
            case "+": return a + b; case "-": return a - b; case "*": return a * b;
            case "/": return b === 0n ? null : a / b; case "%": return b === 0n ? null : a % b;
            case "<<": return a << b; case ">>": return a >> b; case "&": return a & b; case "|": return a | b; case "^": return a ^ b;
            case "<": return a < b ? 1n : 0n; case ">": return a > b ? 1n : 0n; case "<=": return a <= b ? 1n : 0n; case ">=": return a >= b ? 1n : 0n;
            case "==": return a === b ? 1n : 0n; case "!=": return a !== b ? 1n : 0n; case "&&": return a && b ? 1n : 0n; case "||": return a || b ? 1n : 0n;
          }
          return null;
        }
        case "cond": { const c = this.constVal(e.test); if (c == null) return null; return c ? this.constVal(e.a) : this.constVal(e.b); }
        default: return null;
      }
    }
  }
  function srcText(p, e) {
    const t = p.diag.lineText(e.f, e.l);
    return t ? expandTabs(t).slice(e.c - 1, e.ec - 1) : "?";
  }
  function numLiteral(s, p, tok) {
    const low = s.toLowerCase();
    const isHex = /^0x/.test(low);
    if ((!isHex && /[.e]/.test(low)) || (isHex && /p/.test(low))) {
      const f = /f$/.test(low), l = /l$/.test(low);
      const v = parseFloat(isHex ? hexFloat(low.replace(/[fl]$/, "")) : low.replace(/[fl]$/, ""));
      return { k: "num", v: f ? Math.fround(v) : v, t: f ? T.float : l ? T.ldouble : T.double };
    }
    const r = parseIntLit(s);
    if (!r) { p.error(p.loc(tok), "invalid suffix " + q(s.replace(/^[0-9a-fA-FxX]+/, "")) + " on integer constant"); return { k: "num", v: 0, t: T.int }; }
    const v = r.v;
    let t;
    const cands = r.long >= 2 ? (r.uns ? [T.ullong] : r.dec ? [T.llong] : [T.llong, T.ullong]) : r.long === 1 ? (r.uns ? [T.ulong] : r.dec ? [T.long] : [T.long, T.ulong]) : r.uns ? [T.uint, T.ulong] : r.dec ? [T.int, T.long] : [T.int, T.uint, T.long, T.ulong];
    for (const c of cands) { const max = c.uns ? (1n << BigInt(c.size * 8)) - 1n : (1n << BigInt(c.size * 8 - 1)) - 1n; if (v <= max) { t = c; break; } }
    if (!t) { t = T.ulong; p.warn("-Wdefault", p.loc(tok), "integer constant is too large for its type"); }
    return { k: "num", v: is64(t) ? (t.uns ? BigInt.asUintN(64, v) : BigInt.asIntN(64, v)) : Number(v), t };
  }
  function hexFloat(s) {
    const m = /^0x([0-9a-f]*)\.?([0-9a-f]*)p([+-]?\d+)$/.exec(s); if (!m) return "0";
    const mant = parseInt((m[1] || "0") + (m[2] || ""), 16) / Math.pow(16, (m[2] || "").length);
    return String(mant * Math.pow(2, +m[3]));
  }
  // convert a constant between arithmetic types (C semantics)
  function constCast(v, from, to) {
    if (isFlt(to)) { const n = Number(v); return to.size === 4 ? Math.fround(n) : n; }
    if (!isInt(to)) return v;
    let b;
    if (typeof v === "bigint") b = v;
    else { const n = Number(v); if (!isFinite(n)) b = to.size === 8 ? -(1n << 63n) : -(1n << 31n); else b = BigInt(Math.trunc(n)); }
    if (to.bool) return Number(v) !== 0 || (typeof v === "bigint" && v !== 0n) ? 1 : 0;
    const bits = BigInt(to.size * 8);
    const r = to.uns ? BigInt.asUintN(Number(bits), b) : BigInt.asIntN(Number(bits), b);
    return to.size === 8 ? r : Number(r);
  }
  // printf: what each conversion expects
  function fmtExpected(conv, len) {
    const intOk = (want) => (t) => isInt(t) && (want === "any" || promote(unqual(t)).size === want);
    if ("di".includes(conv)) {
      if (len === "l" || len === "j" || len === "z" || len === "t") return { name: len === "z" ? "long unsigned int" : "long int", ok: intOk(8) };
      if (len === "ll" || len === "q") return { name: "long long int", ok: intOk(8) };
      return { name: "int", ok: intOk(4) };
    }
    if ("ouxX".includes(conv)) {
      if (len === "l" || len === "z") return { name: "long unsigned int", ok: intOk(8) };
      if (len === "ll") return { name: "long long unsigned int", ok: intOk(8) };
      return { name: "unsigned int", ok: intOk(4) };
    }
    if ("eEfFgGaA".includes(conv)) return len === "L" ? { name: "long double", ok: (t) => isFlt(t) && t.size === 16 } : { name: "double", ok: (t) => isFlt(t) && t.size !== 16 };
    if (conv === "c") return { name: "int", ok: intOk(4) };
    if (conv === "s") return { name: "char *", ok: (t) => isPtr(t) && isInt(t.to) && t.to.size === 1 };
    if (conv === "p") return { name: "void *", ok: (t) => isPtr(t) };
    if (conv === "n") return { name: "int *", ok: (t) => isPtr(t) };
    return null;
  }
  function scanExpected(conv, len, flags) {
    if (flags && flags.includes("*")) return null;
    const p = (name, test) => ({ name, ok: (t) => isPtr(t) && test(unqual(t.to)) });
    if ("di".includes(conv)) return len === "l" ? p("long int *", (t) => isInt(t) && t.size === 8) : len === "ll" ? p("long long int *", (t) => isInt(t) && t.size === 8) : len === "hh" ? p("char *", (t) => isInt(t) && t.size === 1) : len === "h" ? p("short int *", (t) => isInt(t) && t.size === 2) : p("int *", (t) => isInt(t) && t.size === 4);
    if ("ouxX".includes(conv)) return len === "l" ? p("long unsigned int *", (t) => isInt(t) && t.size === 8) : p("unsigned int *", (t) => isInt(t) && t.size === 4);
    if ("eEfFgGaA".includes(conv)) return len === "l" ? p("double *", (t) => isFlt(t) && t.size === 8) : len === "L" ? p("long double *", (t) => isFlt(t) && t.size === 16) : p("float *", (t) => isFlt(t) && t.size === 4);
    if (conv === "s" || conv === "c" || conv === "[") return p("char *", (t) => isInt(t) && t.size === 1);
    return null;
  }
  function fixFor(t, m) {
    const flags = m[1] + (m[2] || "") + (m[3] != null ? "." + m[3] : "");
    if (isFlt(t)) return "%" + flags + (t.size === 16 ? "L" : "") + (/[eEgGaA]/.test(m[5]) ? m[5] : "f");
    if (isPtr(t)) return isInt(t.to) && t.to.size === 1 ? "%" + flags + "s" : "%" + flags + "p";
    if (isInt(t)) {
      const sz = promote(unqual(t)).size;
      const L = sz === 8 ? (t.rank === 5 ? "ll" : "l") : "";
      const c = /[diouxXc]/.test(m[5]) ? m[5] : "d";
      return "%" + flags + L + c;
    }
    return null;
  }
  // can control reach the end of this statement?
  function fallsThrough(s) {
    if (!s) return true;
    switch (s.k) {
      case "ret": return false;
      case "block": {
        for (const it of s.items) if (!fallsThrough(it)) return false;
        return true;
      }
      case "if": return !s.b ? true : fallsThrough(s.a) || fallsThrough(s.b);
      case "expr": return !(s.e && s.e.k === "call" && s.e.name && /^(exit|abort|__assert_fail)$/.test(s.e.name));
      case "while": return !(s.c && s.c.k === "num" && Number(s.c.v) !== 0) || hasBreak(s.body);
      case "for": return !(s.c == null || (s.c.k === "num" && Number(s.c.v) !== 0)) || hasBreak(s.body);
      case "do": return fallsThrough(s.body) || hasBreak(s.body) || !(s.c.k === "num" && Number(s.c.v) !== 0);
      case "switch": {
        const hasDef = s.cases.some((c) => c.def);
        if (!hasDef || hasBreak(s.body, true)) return true;
        return fallsThrough(s.body);
      }
      case "label": return fallsThrough(s.body);
      case "case": return s.body ? fallsThrough(s.body) : true;
      default: return true;
    }
  }
  function hasBreak(s, inSwitch) {
    if (!s) return false;
    switch (s.k) {
      case "break": return true;
      case "block": return s.items.some((x) => hasBreak(x, inSwitch));
      case "if": return hasBreak(s.a, inSwitch) || hasBreak(s.b, inSwitch);
      case "label": case "case": return hasBreak(s.body, inSwitch);
      default: return false;   // nested loops/switches own their breaks
    }
  }

  /* ---------------------------------------------------------------- */
  /* The C interpreter (runs ./a.out)                                   */
  /* ---------------------------------------------------------------- */
  // Signals raised while a program runs
  class CExit { constructor(code) { this.code = code; } }
  class CSignal { constructor(sig, msg) { this.sig = sig; this.msg = msg; } }
  class CLimit { constructor() { } }
  class GdbQuit { constructor() { } }
  const MEM_SIZE = 8 * 1024 * 1024;
  const RODATA = 0x1000, STACK_TOP = MEM_SIZE - 0x1000, STACK_LOW = MEM_SIZE - 2 * 1024 * 1024;
  const FNBASE = 0x10000000;
  const BRK = 1, CNT = 2, RET = 3, GOTO = 4;
  // virtual addresses shown to people (%p, gdb)
  function vaddr(a) {
    if (a >= FNBASE) return a;
    if (a === 0) return 0;
    if (a >= STACK_LOW) return 0x7fffffffe000 - (STACK_TOP - a) + 0x60;
    if (a >= 0x100000) return 0x4052a0 + (a - 0x100000);
    return 0x402000 + a - RODATA;
  }

  function glibcRand(seed) {
    const r = new Array(344 + 1);
    let s = seed >>> 0; if (s === 0) s = 1;
    r[0] = s | 0;
    for (let i = 1; i < 31; i++) {
      // r[i] = (16807 * r[i-1]) % 2147483647 with Schrage's method, as glibc does
      const hi = Math.trunc(r[i - 1] / 127773), lo = r[i - 1] % 127773;
      let word = 16807 * lo - 2836 * hi;
      if (word < 0) word += 2147483647;
      r[i] = word;
    }
    for (let i = 31; i < 34; i++) r[i] = r[i - 31];
    const st = r.slice(0, 34);
    let k = 34;
    const next = () => { const v = (st[k - 31] + st[k - 3]) | 0; st.push(v); k++; return v; };
    for (let i = 34; i < 344; i++) next();
    return () => (next() >>> 1);
  }

  class Machine {
    constructor(prog, ctx, opts) {
      this.prog = prog; this.ctx = ctx; this.opts = opts || {};
      this.buf = new ArrayBuffer(MEM_SIZE);
      this.dv = new DataView(this.buf);
      this.u8 = new Uint8Array(this.buf);
      this.sp = STACK_TOP;
      this.ro = RODATA;
      this.heap = 0x100000;
      this.blocks = new Map();
      this.fnAddr = new Map(); this.fnByAddr = new Map();
      this.compiled = new Map();
      this.globalAddr = new Map();
      this.outBuf = ""; this.errBuf = "";
      this.stdinBytes = null; this.inPos = 0;
      this.rand = glibcRand(1);
      this.steps = 0;
      this.t0 = Date.now();
      this.frames = [];
      this.files = new Map();   // FILE* address -> stream
      this.dbg = null;
      this.errno = 0;
      this.tmpRing = 0x0f0000; this.tmpPos = 0;
      this.retVal = undefined;
      this.goto = null;
      this.depth = 0;
      this.notedTTY = false;
    }
    /* ---- memory ---- */
    segv() { throw new CSignal(11, "Segmentation fault"); }
    chk(a, n) { if (a < 0x1000 || a + n > MEM_SIZE || a !== a) this.segv(); }
    // string literals live in read-only memory (.rodata): writing to one is a segfault
    wchk(a, n) {
      this.chk(a, n);
      if (this.litLo != null && a < this.litHi && a + n > this.litLo) for (const [lo, hi] of this.lits) if (a < hi && a + n > lo) this.segv();
    }
    litString(s) {
      const a = this.alloc(s.length + 1, 1);
      this.putStr(a, s);
      (this.lits = this.lits || []).push([a, a + s.length + 1]);
      this.litLo = Math.min(this.litLo == null ? a : this.litLo, a); this.litHi = Math.max(this.litHi || 0, a + s.length + 1);
      return a;
    }
    alloc(size, align) { align = align || 8; this.ro = Math.ceil(this.ro / align) * align; const a = this.ro; this.ro += Math.max(size, 1); if (this.ro >= this.heap) this.segv(); return a; }
    tmp(size) { if (this.tmpPos + size > 0x10000) this.tmpPos = 0; const a = this.tmpRing + this.tmpPos; this.tmpPos += Math.ceil(size / 16) * 16; return a; }
    load(t, a) {
      const dv = this.dv;
      switch (t.k) {
        case "int":
          this.chk(a, t.size);
          switch (t.size) {
            case 1: return t.uns ? dv.getUint8(a) : dv.getInt8(a);
            case 2: return t.uns ? dv.getUint16(a, true) : dv.getInt16(a, true);
            case 4: return t.uns ? dv.getUint32(a, true) : dv.getInt32(a, true);
            default: return t.uns ? dv.getBigUint64(a, true) : dv.getBigInt64(a, true);
          }
        case "flt": this.chk(a, t.size === 4 ? 4 : 8); return t.size === 4 ? dv.getFloat32(a, true) : dv.getFloat64(a, true);
        case "ptr": this.chk(a, 8); return dv.getUint32(a, true) + dv.getUint32(a + 4, true) * 4294967296;
        default: return a;   // arrays, structs: their address
      }
    }
    store(t, a, v) {
      const dv = this.dv;
      switch (t.k) {
        case "int":
          this.wchk(a, t.size);
          switch (t.size) {
            case 1: dv.setUint8(a, Number(v) & 255); return;
            case 2: dv.setUint16(a, Number(v) & 0xffff, true); return;
            case 4: dv.setUint32(a, Number(v) >>> 0, true); return;
            default: dv.setBigUint64(a, BigInt.asUintN(64, typeof v === "bigint" ? v : BigInt(Math.trunc(Number(v)))), true); return;
          }
        case "flt": this.wchk(a, t.size === 4 ? 4 : 8); if (t.size === 4) dv.setFloat32(a, v, true); else dv.setFloat64(a, v, true); return;
        case "ptr": this.wchk(a, 8); dv.setUint32(a, v % 4294967296 >>> 0, true); dv.setUint32(a + 4, Math.floor(v / 4294967296) >>> 0, true); return;
        case "struct": case "arr": this.wchk(a, t.size); this.chk(v, t.size); this.u8.copyWithin(a, v, v + t.size); return;
      }
    }
    cstr(a, max) {
      if (a === 0) return null;
      let s = "";
      const lim = max == null ? 1 << 20 : max;
      for (let i = 0; i < lim; i++) { this.chk(a + i, 1); const c = this.u8[a + i]; if (!c) break; s += String.fromCharCode(c); }
      return s;
    }
    putStr(a, s, nul) { this.wchk(a, s.length + (nul === false ? 0 : 1)); for (let i = 0; i < s.length; i++) this.u8[a + i] = s.charCodeAt(i) & 255; if (nul !== false) this.u8[a + s.length] = 0; }
    roString(s) { const a = this.alloc(s.length + 1, 1); this.putStr(a, s); return a; }
    /* ---- program setup ---- */
    setup() {
      // FILE objects for stdin/stdout/stderr
      const mkFile = (fd) => { const a = this.alloc(16, 8); this.files.set(a, { fd, std: true, eof: false }); return a; };
      this.stdinA = mkFile(0); this.stdoutA = mkFile(1); this.stderrA = mkFile(2);
      this.libVars = { stdin: this.stdinA, stdout: this.stdoutA, stderr: this.stderrA };
      let k = 0;
      for (const tu of this.prog.tus) {
        for (const fsym of tu.fnDefs) {
          const vA = tu.addrOf ? tu.addrOf(fsym.name) : null;
          const a = FNBASE + (k++) * 16;
          fsym.rtAddr = a;
          this.fnByAddr.set(a, { sym: fsym, tu, vaddr: vA });
          if (!fsym.isStatic) this.fnAddr.set(fsym.name, a);
        }
      }
      // globals: allocate, then initialise in order
      for (const tu of this.prog.tus) {
        for (const g of tu.globals) {
          if (g.extern && !g.init) continue;
          if (!g.isStatic && this.globalAddr.has(g.name)) { g.addr = this.globalAddr.get(g.name); continue; }
          g.addr = this.alloc(Math.max(g.t.size, 1), Math.max(1, alignOf(g.t)));
          if (!g.isStatic) this.globalAddr.set(g.name, g.addr);
        }
      }
      for (const tu of this.prog.tus) {
        for (const g of tu.globals) if (g.extern && !g.init && g.addr == null) g.addr = this.globalAddr.has(g.name) ? this.globalAddr.get(g.name) : this.libVarAddr(g.name);
        for (const g of tu.globals) if (g.init && g.addr != null) this.initVar(g.t, g.addr, g.init, tu, 0);
      }
    }
    libVarAddr(name) {
      if (this.libVars[name] != null) { const a = this.alloc(8, 8); this.store(ptr(T.void), a, this.libVars[name]); this.libVars["&" + name] = a; return a; }
      if (name === "errno") { if (!this.errnoA) this.errnoA = this.alloc(4, 4); return this.errnoA; }
      return this.alloc(8, 8);
    }
    initVar(t, a, init, tu, bp) {
      if (init.k === "str") { const s = init.v; const n = t.n == null ? s.length + 1 : t.n; for (let i = 0; i < n; i++) this.u8[a + i] = i < s.length ? s.charCodeAt(i) : 0; return; }
      if (init.k === "list") {
        if (t.k === "arr" || t.k === "struct") this.u8.fill(0, a, a + t.size);
        for (const it of init.items) {
          const off = t.k === "arr" ? it.idx * t.of.size : t.fields[it.idx] ? t.fields[it.idx].off : 0;
          this.initVar(it.t, a + off, it.init, tu, bp);
        }
        return;
      }
      const f = this.ce(init.e, tu);
      const v = f(bp);
      if (t.k === "struct") { this.store(t, a, v); return; }
      this.store(t, a, v);
    }
    /* ---- compiling expressions to closures ---- */
    // address of an lvalue
    ca(e, tu) {
      switch (e.k) {
        case "id": {
          const s = e.sym;
          if (s.kind === "fn") { return () => this.fnAddr.get(s.name) || 0; }
          if (s.local && !s.global) { const off = s.off; return (bp) => bp + off; }
          return () => this.symAddr(s);
        }
        case "deref": { const f = this.ce(e.e, tu); return (bp) => f(bp); }
        case "member": { const b = this.ca(e.e, tu); const off = e.off; return (bp) => b(bp) + off; }
        case "str": { let a = null; const s = e.v; return () => (a == null ? (a = this.litString(s)) : a); }
        case "complit": { const s = e.sym; const init = s.init; return (bp) => { const a = s.global ? this.symAddr(s) : bp + s.off; if (!s.global) this.initVar(s.t, a, init, tu, bp); return a; }; }
        case "conv": case "decay": return this.ca(e.e, tu);
        case "comma": { const a = this.ce(e.a, tu), b = this.ca(e.b, tu); return (bp) => { a(bp); return b(bp); }; }
        case "call": { const f = this.ce(e, tu); return (bp) => f(bp); }   // struct-returning call: value is an address
        case "asg": { const f = this.ce(e, tu); return (bp) => f(bp); }
        case "cond": { const f = this.ce(e, tu); return (bp) => f(bp); }
      }
      throw new Error("cannot take the address of this expression");
    }
    symAddr(s) {
      if (s.addr == null) {
        if (s.isStatic && s.local) { s.addr = this.alloc(Math.max(1, s.t.size), Math.max(1, alignOf(s.t))); if (s.init) this.initVar(s.t, s.addr, s.init, null, 0); }
        else if (this.globalAddr.has(s.name)) s.addr = this.globalAddr.get(s.name);
        else s.addr = this.libVarAddr(s.name);
      }
      return s.addr;
    }
    ce(e, tu) {
      const m = this;
      switch (e.k) {
        case "num": { const v = e.v; return () => v; }
        case "str": case "id": case "deref": case "member": case "complit": {
          if (e.k === "id" && e.sym.kind === "fn") { const name = e.sym.name; return () => m.fnAddr.get(name) || 0; }
          const a = this.ca(e, tu);
          const t = e.t;
          if (t.k === "arr" || t.k === "struct" || t.k === "fn") return a;
          if (t.k === "int" && t.size === 4 && !t.uns) return (bp) => { const p = a(bp); if (p < 0x1000 || p > MEM_SIZE - 4) m.segv(); return m.dv.getInt32(p, true); };
          return (bp) => m.load(t, a(bp));
        }
        case "decay": return this.ca(e.e, tu);
        case "fnaddr": {
          const inner = e.e;
          if (inner.k === "id" && inner.sym && inner.sym.kind === "fn") { const name = inner.sym.name; const s = inner.sym; return () => (s.rtAddr != null && s.isStatic ? s.rtAddr : m.fnAddr.get(name) || m.libFnAddr(name)); }
          return this.ce(inner, tu);
        }
        case "addr": return this.ca(e.e, tu);
        case "conv": return this.convFn(this.ce(e.e, tu), e.e.t, e.t);
        case "cast": { const f = this.ce(e.e, tu); return (bp) => { f(bp); }; }
        case "comma": { const a = this.ce(e.a, tu), b = this.ce(e.b, tu); return (bp) => { a(bp); return b(bp); }; }
        case "cond": { const c = this.truthFn(e.test, tu), a = this.ce(e.a, tu), b = this.ce(e.b, tu); return (bp) => (c(bp) ? a(bp) : b(bp)); }
        case "not": { const c = this.truthFn(e.e, tu); return (bp) => (c(bp) ? 0 : 1); }
        case "neg": {
          const f = this.ce(e.e, tu); const t = e.t;
          if (e.op === "+") return f;
          if (e.op === "~") return t.size === 8 ? (t.uns ? (bp) => BigInt.asUintN(64, ~f(bp)) : (bp) => ~f(bp)) : t.uns ? (bp) => (~f(bp)) >>> 0 : (bp) => ~f(bp);
          if (isFlt(t)) return (bp) => -f(bp);
          return t.size === 8 ? (t.uns ? (bp) => BigInt.asUintN(64, -f(bp)) : (bp) => BigInt.asIntN(64, -f(bp))) : t.uns ? (bp) => (-f(bp)) >>> 0 : (bp) => (-f(bp)) | 0;
        }
        case "bin": return this.binFn(e, tu);
        case "padd": {
          const p = this.ce(e.p, tu), i = this.ce(e.i, tu), sz = e.esz, neg = e.neg;
          return (bp) => { const n = Number(i(bp)); return p(bp) + (neg ? -n : n) * sz; };
        }
        case "pdiff": { const a = this.ce(e.a, tu), b = this.ce(e.b, tu), sz = e.esz; return (bp) => BigInt(Math.trunc((a(bp) - b(bp)) / sz)); }
        case "asg": return this.asgFn(e, tu);
        case "inc": {
          const a = this.ca(e.e, tu), t = e.t, d = e.d, pre = e.pre;
          if (isPtr(t)) { const sz = e.esz; return (bp) => { const p = a(bp); const o = m.load(t, p); const n = o + d * sz; m.store(t, p, n); return pre ? n : o; }; }
          const norm = this.convFn((x) => x, isFlt(t) ? T.double : t.size === 8 ? T.llong : T.llong, t);
          if (isFlt(t)) return (bp) => { const p = a(bp); const o = m.load(t, p); const n = t.size === 4 ? Math.fround(o + d) : o + d; m.store(t, p, n); return pre ? n : o; };
          if (t.size === 8) return (bp) => { const p = a(bp); const o = m.load(t, p); const n = t.uns ? BigInt.asUintN(64, o + BigInt(d)) : BigInt.asIntN(64, o + BigInt(d)); m.store(t, p, n); return pre ? n : o; };
          void norm;
          const wrap = this.wrapFn(t);
          return (bp) => { const p = a(bp); const o = m.load(t, p); const n = wrap(o + d); m.store(t, p, n); return pre ? n : o; };
        }
        case "call": return this.callFn(e, tu);
        case "vlasize": { const s = e.e.sym; return () => BigInt(s && s.vlaSize != null ? s.vlaSize : e.e.t.size); }
      }
      throw new Error("cannot run expression " + e.k);
    }
    wrapFn(t) {
      if (t.bool) return (v) => (v ? 1 : 0);
      if (t.size === 1) return t.uns ? (v) => v & 255 : (v) => (v << 24) >> 24;
      if (t.size === 2) return t.uns ? (v) => v & 0xffff : (v) => (v << 16) >> 16;
      return t.uns ? (v) => v >>> 0 : (v) => v | 0;
    }
    convFn(f, from, to) {
      if (to.k === "void") return (bp) => { f(bp); };
      if (to.bool || (to.k === "int" && to.bool)) {
        if (from.k === "int" && from.size === 8) return (bp) => (f(bp) !== 0n ? 1 : 0);
        return (bp) => (f(bp) ? 1 : 0);
      }
      const fromK = from.k === "arr" || from.k === "fn" ? "ptr" : from.k;
      if (to.k === "flt") {
        const r = to.size === 4 ? Math.fround : (x) => x;
        if (fromK === "int" && from.size === 8) return (bp) => r(Number(f(bp)));
        return (bp) => r(Number(f(bp)));
      }
      if (to.k === "ptr") {
        if (fromK === "int" && from.size === 8) return (bp) => Number(BigInt.asUintN(64, f(bp)));
        if (fromK === "int") return (bp) => f(bp) >>> 0;
        return f;
      }
      if (to.k === "int") {
        if (to.size === 8) {
          const as = to.uns ? (v) => BigInt.asUintN(64, v) : (v) => BigInt.asIntN(64, v);
          if (fromK === "int" && from.size === 8) return (bp) => as(f(bp));
          if (fromK === "flt") return (bp) => { const v = f(bp); return isFinite(v) ? as(BigInt(Math.trunc(v))) : -(1n << 63n); };
          return (bp) => as(BigInt(f(bp)));
        }
        const w = this.wrapFn(to);
        if (fromK === "int" && from.size === 8) return (bp) => w(Number(BigInt.asIntN(32, f(bp))));
        if (fromK === "flt") return (bp) => { const v = f(bp); if (!isFinite(v) || Math.abs(v) >= 2147483648) return w(to.uns && v >= 0 && v < 4294967296 ? Math.trunc(v) : -2147483648); return w(Math.trunc(v)); };
        if (fromK === "ptr") return (bp) => w(f(bp) % 4294967296);
        return (bp) => w(f(bp));
      }
      return f;
    }
    truthFn(e, tu) {
      const f = this.ce(e, tu);
      if (e.t.k === "int" && e.t.size === 8) return (bp) => f(bp) !== 0n;
      return (bp) => !!f(bp);
    }
    arith(op, t, a, b) {
      // returns closure computing a op b in type t
      const m = this;
      if (isFlt(t)) {
        const r = t.size === 4 ? Math.fround : (x) => x;
        switch (op) {
          case "+": return (bp) => r(a(bp) + b(bp));
          case "-": return (bp) => r(a(bp) - b(bp));
          case "*": return (bp) => r(a(bp) * b(bp));
          case "/": return (bp) => r(a(bp) / b(bp));
        }
      }
      if (t.size === 8) {
        const as = t.uns ? (v) => BigInt.asUintN(64, v) : (v) => BigInt.asIntN(64, v);
        switch (op) {
          case "+": return (bp) => as(a(bp) + b(bp));
          case "-": return (bp) => as(a(bp) - b(bp));
          case "*": return (bp) => as(a(bp) * b(bp));
          case "/": return (bp) => { const y = b(bp); if (y === 0n) m.fpe(); return as(a(bp) / y); };
          case "%": return (bp) => { const y = b(bp); if (y === 0n) m.fpe(); return as(a(bp) % y); };
          case "&": return (bp) => as(a(bp) & b(bp));
          case "|": return (bp) => as(a(bp) | b(bp));
          case "^": return (bp) => as(a(bp) ^ b(bp));
          case "<<": return (bp) => as(a(bp) << BigInt(Number(b(bp)) & 63));
          case ">>": return (bp) => as(a(bp) >> BigInt(Number(b(bp)) & 63));
        }
      }
      const w = t.uns ? (v) => v >>> 0 : (v) => v | 0;
      switch (op) {
        case "+": return (bp) => w(a(bp) + b(bp));
        case "-": return (bp) => w(a(bp) - b(bp));
        case "*": return t.uns ? (bp) => Math.imul(a(bp), b(bp)) >>> 0 : (bp) => Math.imul(a(bp), b(bp));
        case "/": return (bp) => { const y = b(bp); if (y === 0) m.fpe(); const x = a(bp); if (!t.uns && x === -2147483648 && y === -1) m.fpe(); return w(Math.trunc(x / y)); };
        case "%": return (bp) => { const y = b(bp); if (y === 0) m.fpe(); return w(a(bp) % y); };
        case "&": return (bp) => w(a(bp) & b(bp));
        case "|": return (bp) => w(a(bp) | b(bp));
        case "^": return (bp) => w(a(bp) ^ b(bp));
        case "<<": return (bp) => w(a(bp) << (Number(b(bp)) & 31));
        case ">>": return t.uns ? (bp) => a(bp) >>> (Number(b(bp)) & 31) : (bp) => a(bp) >> (Number(b(bp)) & 31);
      }
      throw new Error("operator " + op);
    }
    fpe() { throw new CSignal(8, "Floating point exception"); }
    binFn(e, tu) {
      const op = e.op;
      if (op === "&&") { const a = this.truthFn(e.a, tu), b = this.truthFn(e.b, tu); return (bp) => (a(bp) && b(bp) ? 1 : 0); }
      if (op === "||") { const a = this.truthFn(e.a, tu), b = this.truthFn(e.b, tu); return (bp) => (a(bp) || b(bp) ? 1 : 0); }
      let a = this.ce(e.a, tu), b = this.ce(e.b, tu);
      if (/^(==|!=|<|>|<=|>=)$/.test(op)) {
        if (e.ptrcmp) { const fa = a, fb = b; const toN = (t) => (t.k === "int" && t.size === 8 ? (f) => (bp) => Number(f(bp)) : (f) => f); a = toN(e.a.t)(fa); b = toN(e.b.t)(fb); }
        switch (op) {
          case "==": return (bp) => (a(bp) === b(bp) ? 1 : 0);
          case "!=": return (bp) => (a(bp) !== b(bp) ? 1 : 0);
          case "<": return (bp) => (a(bp) < b(bp) ? 1 : 0);
          case ">": return (bp) => (a(bp) > b(bp) ? 1 : 0);
          case "<=": return (bp) => (a(bp) <= b(bp) ? 1 : 0);
          case ">=": return (bp) => (a(bp) >= b(bp) ? 1 : 0);
        }
      }
      return this.arith(op, e.t, a, b);
    }
    asgFn(e, tu) {
      const m = this;
      const lt = e.a.t;
      const addr = this.ca(e.a, tu);
      const rhs = this.ce(e.b, tu);
      if (e.op === "=") {
        if (lt.k === "struct") return (bp) => { const d = addr(bp); const s = rhs(bp); m.store(lt, d, s); return d; };
        if (lt.k === "int" && lt.size === 4 && !lt.uns) return (bp) => { const d = addr(bp); const v = rhs(bp); if (d < 0x1000 || d > MEM_SIZE - 4) m.segv(); m.dv.setInt32(d, v, true); return v; };
        return (bp) => { const d = addr(bp); const v = rhs(bp); m.store(lt, d, v); return v; };
      }
      const bop = e.op.slice(0, -1);
      if (isPtr(lt)) {
        const sz = Math.max(1, lt.to.size), neg = bop === "-";
        return (bp) => { const d = addr(bp); const v = m.load(lt, d) + (neg ? -1 : 1) * Number(rhs(bp)) * sz; m.store(lt, d, v); return v; };
      }
      // compute in the common type, convert back
      const ct = e.ct || arithType(lt, e.b.t);
      let cur = null;
      const curF = (bp) => cur;
      const lhsC = this.convFn(curF, lt, ct);
      const rhsC = this.convFn(rhs, e.b.t, bop === "<<" || bop === ">>" ? e.b.t : ct);
      const op = this.arith(bop, bop === "<<" || bop === ">>" ? promote(lt) : ct, bop === "<<" || bop === ">>" ? this.convFn(curF, lt, promote(lt)) : lhsC, rhsC);
      const back = this.convFn((bp) => cur, bop === "<<" || bop === ">>" ? promote(lt) : ct, lt);
      return (bp) => {
        const d = addr(bp);
        const r = rhsC === rhs ? rhs : null; void r;
        cur = m.load(lt, d);
        const res = op(bp);
        cur = res;
        const v = back(bp);
        m.store(lt, d, v);
        return v;
      };
    }
    libFnAddr(name) {
      if (!this.libAddrs) this.libAddrs = new Map();
      if (!this.libAddrs.has(name)) { const a = FNBASE + 0x800000 + this.libAddrs.size * 16; this.libAddrs.set(name, a); this.fnByAddr.set(a, { lib: name }); }
      return this.libAddrs.get(name);
    }
    callFn(e, tu) {
      const m = this;
      const args = e.args.map((a) => this.ce(a, tu));
      const types = e.args.map((a) => a.t);
      const n = args.length;
      const line = e.l;
      if (e.name && e.callee.k === "fnaddr") {
        const name = e.name;
        const sym = e.callee.e.sym;
        return (bp) => {
          const vals = new Array(n);
          for (let i = 0; i < n; i++) vals[i] = args[i](bp);
          m.callLine = line;
          return m.callName(name, vals, types, sym, tu);
        };
      }
      const f = this.ce(e.callee, tu);
      return (bp) => {
        const fa = f(bp);
        const vals = new Array(n);
        for (let i = 0; i < n; i++) vals[i] = args[i](bp);
        const ent = m.fnByAddr.get(fa);
        if (!ent) m.segv();
        if (ent.lib) return m.callName(ent.lib, vals, types, null, tu);
        return m.invoke(ent.sym, ent.tu, vals);
      };
    }
    callName(name, vals, types, sym, tu) {
      if (sym && sym.def && sym.isStatic) return this.invoke(sym, tu, vals);
      const a = this.fnAddr.get(name);
      if (a != null) { const ent = this.fnByAddr.get(a); return this.invoke(ent.sym, ent.tu, vals); }
      const lib = LIBC[name];
      if (!lib) throw new CSignal(11, "Segmentation fault");
      const r = lib(this, vals, types);
      const rt = sym && sym.t && sym.t.ret;
      if (rt && rt.k === "int") { if (rt.size === 8 && typeof r === "number") return rt.uns ? BigInt.asUintN(64, BigInt(Math.trunc(r))) : BigInt(Math.trunc(r)); if (rt.size < 8 && typeof r === "bigint") return Number(BigInt.asIntN(32, r)); }
      return r;
    }
    invoke(fsym, tu, vals) {
      let c = this.compiled.get(fsym);
      if (!c) { c = this.compileFn(fsym, tu); this.compiled.set(fsym, c); }
      if (++this.depth > 4000) this.segv();
      const frameSize = Math.ceil((fsym.frame + 16) / 16) * 16;
      const savedSp = this.sp;
      this.sp -= frameSize;
      if (this.sp < STACK_LOW) this.segv();
      const bp = this.sp + frameSize;
      const ps = fsym.paramSyms;
      for (let i = 0; i < ps.length && i < vals.length; i++) this.store(ps[i].t, bp + ps[i].off, vals[i]);
      const fr = { fn: fsym, tu, bp, line: fsym.loc ? fsym.loc.l : 0, args: vals };
      this.frames.push(fr);
      this.retVal = undefined;
      if (this.dbg) this.dbg.enter(fr);
      let r;
      try {
        try { r = c(bp); } catch (e) {
          if (this.dbg && !e.handled && (e instanceof CSignal || e instanceof RangeError)) { const sig = e instanceof CSignal ? e.sig : 11; e.handled = true; this.dbg.fault(sig); if (!(e instanceof CSignal)) { const ne = new CSignal(11, "Segmentation fault"); ne.handled = true; throw ne; } }
          throw e;
        }
        let rv = r === RET ? this.retVal : undefined;
        if (fsym.t.ret.k === "struct" && rv != null) { const tmp = this.tmp(fsym.t.ret.size); this.u8.copyWithin(tmp, rv, rv + fsym.t.ret.size); rv = tmp; }
        if (rv === undefined && fsym.t.ret.k !== "void") rv = fsym.name === "main" ? 0 : (is64(fsym.t.ret) ? 0n : isPtr(fsym.t.ret) ? 0 : 0);
        if (this.dbg) this.dbg.leave(fr, rv);
        return rv;
      } finally {
        this.frames.pop();
        this.sp = savedSp;
        this.depth--;
      }
    }
    compileFn(fsym, tu) {
      return this.cs(fsym.body, tu, fsym);
    }
    tick() {
      if ((++this.steps & 0x3fff) === 0 && Date.now() - this.t0 > (this.opts.maxMs || G.MAX_MS * 0.8)) throw new CLimit();
    }
    // statements -> closures returning a completion code
    cs(s, tu, fsym) {
      const m = this;
      const run = this.cs0(s, tu, fsym);
      if (!run || s.k === "block") return run;
      const line = s.l;
      if (!line) return run;
      return (bp) => {
        if (m.dbg) { const fr = m.frames[m.frames.length - 1]; fr.line = line; fr.stmt = s; m.dbg.stmt(fr, s); }
        return run(bp);
      };
    }
    cs0(s, tu, fsym) {
      const m = this;
      switch (s.k) {
        case "empty": return () => 0;
        case "expr": { const f = this.ce(s.e, tu); return (bp) => { f(bp); return 0; }; }
        case "decl": {
          const parts = [];
          for (const d of s.vars) {
            const sym = d.sym;
            if (sym.global) continue;
            if (sym.t.vla) {
              const nf = this.ce(sym.t.vla, tu);
              const et = sym.t.of;
              parts.push((bp) => {
                const n = Number(nf(bp));
                if (n < 0 || n * et.size > 1024 * 1024) m.segv();
                m.sp -= Math.ceil(n * et.size / 16) * 16;
                if (m.sp < STACK_LOW) m.segv();
                m.store(ptr(T.void), bp + sym.off, m.sp);
                sym.vlaSize = n * et.size;
              });
              sym.vlaPtr = true;
              continue;
            }
            if (!d.init) continue;
            const init = d.init;
            parts.push((bp) => m.initVar(sym.t, bp + sym.off, init, tu, bp));
          }
          if (!parts.length) return () => 0;
          return (bp) => { for (const p of parts) p(bp); return 0; };
        }
        case "block": {
          const items = s.items.map((it) => this.cs(it, tu, fsym));
          const labels = new Map();
          s.items.forEach((it, i) => { let x = it; while (x && x.k === "label") { labels.set(x.name, i); x = x.body; } });
          const n = items.length;
          return (bp) => {
            for (let i = 0; i < n; i++) {
              const r = items[i](bp);
              if (r) {
                if (r === GOTO && labels.has(m.goto)) { i = labels.get(m.goto) - 1; m.goto = null; m.tick(); continue; }
                return r;
              }
            }
            return 0;
          };
        }
        case "label": return this.cs(s.body, tu, fsym);
        case "goto": { const name = s.name; return () => { m.goto = name; return GOTO; }; }
        case "if": {
          const c = this.truthFn(s.c, tu), a = this.cs(s.a, tu, fsym), b = s.b ? this.cs(s.b, tu, fsym) : null;
          return (bp) => (c(bp) ? a(bp) : b ? b(bp) : 0);
        }
        case "while": {
          const c = this.truthFn(s.c, tu), body = this.cs(s.body, tu, fsym);
          const line = s.l;
          return (bp) => {
            let first = true;
            for (;;) {
              m.tick();
              if (m.dbg && !first) { const fr = m.frames[m.frames.length - 1]; fr.line = line; fr.stmt = s; m.dbg.stmt(fr, s, true); }
              first = false;
              if (!c(bp)) return 0;
              const r = body(bp);
              if (r === BRK) return 0;
              if (r && r !== CNT) return r;
            }
          };
        }
        case "do": {
          const c = this.truthFn(s.c, tu), body = this.cs(s.body, tu, fsym);
          // the "while (cond);" line of a do loop is a line of its own for gdb
          const condS = s.cl && s.cl !== s.l ? Object.assign(Object.create(s), { k: "docond", l: s.cl }) : null;
          return (bp) => {
            for (;;) {
              m.tick();
              const r = body(bp);
              if (r === BRK) return 0;
              if (r && r !== CNT) return r;
              if (m.dbg && condS) { const fr = m.frames[m.frames.length - 1]; fr.line = condS.l; fr.stmt = condS; m.dbg.stmt(fr, condS); }
              if (!c(bp)) return 0;
            }
          };
        }
        case "for": {
          const init = s.init ? (s.init.k === "decl" ? this.cs0(s.init, tu, fsym) : (() => { const f = this.ce(s.init.e, tu); return (bp) => { f(bp); }; })()) : null;
          const c = s.c ? this.truthFn(s.c, tu) : null;
          const step = s.step ? this.ce(s.step, tu) : null;
          const body = this.cs(s.body, tu, fsym);
          const line = s.l;
          return (bp) => {
            if (init) init(bp);
            for (;;) {
              m.tick();
              if (c && !c(bp)) return 0;
              const r = body(bp);
              if (r === BRK) return 0;
              if (r && r !== CNT) return r;
              if (m.dbg) { const fr = m.frames[m.frames.length - 1]; fr.line = line; fr.stmt = s; m.dbg.stmt(fr, s, true); }
              if (step) step(bp);
            }
          };
        }
        case "ret": {
          if (!s.e) return () => { m.retVal = undefined; return RET; };
          const f = this.ce(s.e, tu);
          return (bp) => { m.retVal = f(bp); return RET; };
        }
        case "break": return () => BRK;
        case "cont": return () => CNT;
        case "case": { if (!s.body) return () => 0; return this.cs(s.body, tu, fsym); }
        case "switch": {
          const ef = this.ce(s.e, tu);
          const body = s.body;
          const items = body.k === "block" ? body.items : [body];
          const runs = items.map((it) => this.cs(it, tu, fsym));
          const caseVals = items.map((it) => { const vs = []; let def = false; let x = it; while (x && x.k === "case") { if (x.def) def = true; else vs.push(x.v); x = x.body; } return { vs, def }; });
          const big = is64(s.e.t);
          return (bp) => {
            const v = big ? Number(ef(bp)) : ef(bp);
            let start = -1;
            for (let i = 0; i < caseVals.length; i++) if (caseVals[i].vs.includes(v)) { start = i; break; }
            if (start < 0) start = caseVals.findIndex((c) => c.def);
            if (start < 0) return 0;
            for (let i = start; i < runs.length; i++) {
              const r = runs[i](bp);
              if (r === BRK) return 0;
              if (r) return r;
            }
            return 0;
          };
        }
      }
      throw new Error("cannot run statement " + s.k);
    }
    /* ---- program I/O ---- */
    flushOut() { if (this.outBuf) { this.ctx.out(G.bytesToUtf8(this.outBuf)); this.outBuf = ""; } }
    writeFd(fd, s) {
      if (fd === 2) { this.flushErrLike(); this.ctx.err(G.bytesToUtf8(s)); return; }
      this.outBuf += s;
      if (this.ctx.tty) { const k = this.outBuf.lastIndexOf("\n"); if (k >= 0) { this.ctx.out(G.bytesToUtf8(this.outBuf.slice(0, k + 1))); this.outBuf = this.outBuf.slice(k + 1); } }
      else if (this.outBuf.length >= 4096) { const n = this.outBuf.length - (this.outBuf.length % 4096); this.ctx.out(G.bytesToUtf8(this.outBuf.slice(0, n))); this.outBuf = this.outBuf.slice(n); }
    }
    flushErrLike() { if (this.ctx.tty && this.outBuf && this.opts.unbufferedTerm) this.flushOut(); }
    stdinData() {
      if (this.stdinBytes == null) {
        if (this.ctx.stdinTTY && !this.opts.stdin) {
          this.stdinBytes = "";
          if (!this.notedTTY) { this.notedTTY = true; this.flushOut(); this.ctx.err("[sandbox: this program reads standard input. Type-ahead is not possible here: give it input with a pipe or a file, e.g. echo 5 | ./a.out or ./a.out < input.txt]\n"); }
        } else this.stdinBytes = G.utf8ToBytes(this.opts.stdin != null ? this.opts.stdin : this.ctx.stdin);
      }
      return this.stdinBytes;
    }
    stream(fp) { const s = this.files.get(fp); if (!s) this.segv(); return s; }
    getc(fp) {
      const s = this.stream(fp);
      if (s.fd === 0) { const d = this.stdinData(); if (this.inPos >= d.length) { s.eof = true; return -1; } return d.charCodeAt(this.inPos++); }
      if (s.mode !== "r") return -1;
      if (s.pos >= s.data.length) { s.eof = true; return -1; }
      return s.data.charCodeAt(s.pos++);
    }
    ungetc(fp, c) { const s = this.stream(fp); if (c < 0) return -1; if (s.fd === 0) { if (this.inPos > 0) this.inPos--; } else if (s.pos > 0) s.pos--; s.eof = false; return c; }
    putc(fp, str) {
      const s = this.stream(fp);
      if (s.fd === 1 || s.fd === 2) { this.writeFd(s.fd, str); return; }
      if (s.fd === 0 || s.mode === "r") { s.err = true; return; }
      s.data += str;
    }
    closeAll() {
      for (const [, s] of this.files) if (!s.std && !s.closed && s.mode !== "r") this.flushFile(s);
    }
    flushFile(s) { try { this.ctx.fs.write(s.path, G.bytesToUtf8(s.data)); } catch (e) { if (!(e instanceof G.FsError)) throw e; } }
  }

  /* ---------------------------------------------------------------- */
  /* printf / scanf                                                     */
  /* ---------------------------------------------------------------- */
  function fmtNum(conv, v, prec) {
    if (!isFinite(v)) { const s = isNaN(v) ? "-nan" : v < 0 ? "-inf" : "inf"; return /[A-Z]/.test(conv) ? s.toUpperCase() : s; }
    const neg = v < 0 || Object.is(v, -0);
    const a = Math.abs(v);
    let s;
    const lc = conv.toLowerCase();
    if (lc === "f") s = a < 1e21 ? fixedStr(a, prec) : bigFixed(a, prec);
    else if (lc === "e") s = expForm(a, prec);
    else if (lc === "g") {
      const P = prec === 0 ? 1 : prec;
      if (a === 0) s = "0";
      else {
        const X = Math.floor(Math.log10(a));
        let ex = parseInt(a.toExponential(P - 1).split("e")[1], 10);
        void X;
        if (P > ex && ex >= -4) s = fixedStr(a, Math.max(0, P - 1 - ex));
        else s = expForm(a, P - 1);
      }
      s = s.replace(/(\.\d*?)0+(e|$)/, "$1$2").replace(/\.(e|$)/, "$1");
    } else if (lc === "a") s = "0x" + a.toString(16) + "p+0";
    else s = String(a);
    if (/[A-Z]/.test(conv)) s = s.toUpperCase();
    return (neg ? "-" : "") + s;
  }
  // glibc rounds an exact halfway case to even (printf("%.1f", 2.25) is 2.2); JavaScript's
  // toFixed/toExponential round it up.  halfEven(a, k) is the even neighbour of a*10^k when
  // a*10^k is exactly halfway between two integers, else null.
  function halfEven(a, k) {
    if (!(a > 0) || !isFinite(a) || Math.abs(k) > 400) return null;
    const dv = new DataView(new ArrayBuffer(8)); dv.setFloat64(0, a);
    const hi = dv.getUint32(0), lo = dv.getUint32(4), bexp = (hi >>> 20) & 0x7ff;
    let m = (BigInt(hi & 0xfffff) << 32n) | BigInt(lo), e;
    if (bexp === 0) e = -1074; else { m |= 1n << 52n; e = bexp - 1075; }
    let num = m, den = 1n;
    if (k >= 0) num *= 10n ** BigInt(k); else den *= 10n ** BigInt(-k);
    if (e >= 0) num <<= BigInt(e); else den <<= BigInt(-e);
    if ((2n * num) % den !== 0n) return null;
    const q2 = (2n * num) / den;
    if (q2 % 2n === 0n) return null;
    const low = q2 / 2n;
    return low % 2n === 0n ? low : low + 1n;
  }
  function fixedStr(a, prec) {
    const n = halfEven(a, prec);
    if (n == null) return a.toFixed(prec);
    const d = n.toString().padStart(prec + 1, "0");
    return prec ? d.slice(0, d.length - prec) + "." + d.slice(d.length - prec) : d;
  }
  function expForm(a, prec) {
    let s = a.toExponential(Math.min(prec, 100));
    if (a > 0 && prec <= 100) {
      const x0 = parseInt(a.toExponential().split("e")[1], 10);
      const n = halfEven(a, prec - x0);
      if (n != null && n.toString().length === prec + 1) { const d = n.toString(); s = d[0] + (prec ? "." + d.slice(1) : "") + "e" + (x0 < 0 ? "-" : "+") + Math.abs(x0); }
    }
    const m = /^(.*)e([+-])(\d+)$/.exec(s);
    return m[1] + "e" + m[2] + (m[3].length < 2 ? "0" + m[3] : m[3]);
  }
  function bigFixed(a, prec) { return BigInt(Math.round(a)).toString() + (prec ? "." + "0".repeat(prec) : ""); }
  function cFormat(m, fmt, vals, types, start) {
    let out = "";
    let ai = start;
    const next = () => vals[ai++];
    const nextT = () => types[ai - 1];
    for (let i = 0; i < fmt.length; i++) {
      const c = fmt[i];
      if (c !== "%") { out += c; continue; }
      const mm = /^%([-+ #0']*)(\*|\d+)?(?:\.(\*|\d*))?(hh|h|ll|l|L|z|j|t|q)?([diouxXeEfFgGaAcspnm%])/.exec(fmt.slice(i));
      if (!mm) { out += c; continue; }
      i += mm[0].length - 1;
      let flags = mm[1];
      let width = mm[2] === "*" ? Number(next()) : mm[2] ? +mm[2] : 0;
      if (width < 0) { flags += "-"; width = -width; }
      let prec = mm[3] == null ? null : mm[3] === "*" ? Number(next()) : +(mm[3] || 0);
      if (prec != null && prec < 0) prec = null;
      const len = mm[4] || "", conv = mm[5];
      let s;
      if (conv === "%") { out += "%"; continue; }
      if (conv === "m") { s = G.strerror(ERRNO_CODES[m.errno] || "") || "Success"; out += s; continue; }
      const v = next();
      const vt = nextT() || T.int;
      const toBig = (x) => (typeof x === "bigint" ? x : BigInt(Math.trunc(Number(x) || 0)));
      if ("di".includes(conv)) {
        let n = toBig(v);
        n = len === "hh" ? BigInt.asIntN(8, n) : len === "h" ? BigInt.asIntN(16, n) : /^(l|ll|z|j|t|q)$/.test(len) ? BigInt.asIntN(64, n) : BigInt.asIntN(32, n);
        let digits = (n < 0n ? -n : n).toString();
        if (prec != null) { if (prec === 0 && n === 0n) digits = ""; while (digits.length < prec) digits = "0" + digits; }
        const sign = n < 0n ? "-" : flags.includes("+") ? "+" : flags.includes(" ") ? " " : "";
        s = padNum(sign, digits, width, flags, prec != null);
      } else if ("ouxX".includes(conv)) {
        let n = toBig(v);
        n = len === "hh" ? BigInt.asUintN(8, n) : len === "h" ? BigInt.asUintN(16, n) : /^(l|ll|z|j|t|q)$/.test(len) ? BigInt.asUintN(64, n) : BigInt.asUintN(32, n);
        let digits = n.toString(conv === "o" ? 8 : conv === "u" ? 10 : 16);
        if (conv === "X") digits = digits.toUpperCase();
        if (prec != null) { if (prec === 0 && n === 0n) digits = ""; while (digits.length < prec) digits = "0" + digits; }
        let pre = "";
        if (flags.includes("#") && n !== 0n) { if (conv === "x") pre = "0x"; else if (conv === "X") pre = "0X"; else if (conv === "o" && digits[0] !== "0") digits = "0" + digits; }
        s = padNum(pre, digits, width, flags, prec != null);
      } else if ("eEfFgGaA".includes(conv)) {
        const x = Number(v);
        let body = fmtNum(conv, Math.abs(x) * (x < 0 || Object.is(x, -0) ? 1 : 1), prec == null ? 6 : prec);
        if (/^g$/i.test(conv) && flags.includes("#")) body = fmtNum("f", x, prec == null ? 6 : prec);
        let sign = "";
        if (body[0] === "-") { sign = "-"; body = body.slice(1); }
        else if (flags.includes("+")) sign = "+"; else if (flags.includes(" ")) sign = " ";
        if (x < 0 && !sign) sign = "-";
        s = padNum(sign, body, width, isFinite(x) ? flags : flags.replace(/0/g, ""), false);
      } else if (conv === "c") {
        s = String.fromCharCode(Number(toBig(v) & 255n));
        s = padStr(s, width, flags);
      } else if (conv === "s") {
        const a = Number(v);
        let str = a === 0 ? (prec != null && prec < 6 ? "" : "(null)") : m.cstr(a, prec == null ? undefined : prec);
        if (prec != null) str = str.slice(0, prec);
        s = padStr(str, width, flags);
      } else if (conv === "p") {
        const a = Number(v);
        s = a === 0 ? "(nil)" : "0x" + vaddr(a).toString(16);
        s = padStr(s, width, flags);
      } else if (conv === "n") {
        if (vt) m.store(T.int, Number(v), out.length);
        s = "";
      }
      out += s;
    }
    return out;
  }
  function padNum(sign, digits, width, flags, hasPrec) {
    const body = sign + digits;
    if (body.length >= width) return body;
    if (flags.includes("-")) return body + " ".repeat(width - body.length);
    if (flags.includes("0") && !hasPrec) return sign + "0".repeat(width - body.length) + digits;
    return " ".repeat(width - body.length) + body;
  }
  function padStr(s, width, flags) {
    if (s.length >= width) return s;
    return flags.includes("-") ? s + " ".repeat(width - s.length) : " ".repeat(width - s.length) + s;
  }
  const ERRNO_CODES = { 2: "ENOENT", 13: "EACCES", 21: "EISDIR", 22: "EINVAL", 20: "ENOTDIR", 17: "EEXIST" };
  const ERRNO_OF = { ENOENT: 2, EACCES: 13, EISDIR: 21, EINVAL: 22, ENOTDIR: 20, EEXIST: 17 };
  // scanf over a character source {get(), unget(c)}
  function cScan(m, src, fmt, vals, start) {
    let ai = start, assigned = 0, any = false;
    const isWs = (c) => c === 32 || (c >= 9 && c <= 13);
    for (let i = 0; i < fmt.length; i++) {
      const fc = fmt.charCodeAt(i);
      if (isWs(fc)) { let c; while ((c = src.get()) >= 0 && isWs(c)); if (c >= 0) src.unget(c); continue; }
      if (fmt[i] !== "%") {
        const c = src.get();
        if (c < 0) return any ? assigned : -1;
        if (c !== fc) { src.unget(c); return assigned; }
        continue;
      }
      const mm = /^%(\*)?(\d+)?(hh|h|ll|l|L|z|j)?([diouxXeEfgGacs%[])/.exec(fmt.slice(i));
      if (!mm) return assigned;
      i += mm[0].length - 1;
      const skip = !!mm[1], width = mm[2] ? +mm[2] : Infinity, len = mm[3] || "", conv = mm[4];
      if (conv === "%") { let c; while ((c = src.get()) >= 0 && isWs(c)); if (c !== 37) { if (c >= 0) src.unget(c); return assigned; } continue; }
      if (conv !== "c" && conv !== "[") { let c; while ((c = src.get()) >= 0 && isWs(c)); if (c < 0) return any || assigned ? assigned : -1; src.unget(c); }
      let text = "";
      if (conv === "c") {
        const w = width === Infinity ? 1 : width;
        for (let k = 0; k < w; k++) { const c = src.get(); if (c < 0) break; text += String.fromCharCode(c); }
        if (!text.length) return any || assigned ? assigned : -1;
        any = true;
        if (!skip) { m.putStr(Number(vals[ai++]), text, false); assigned++; }
        continue;
      }
      if (conv === "s") {
        let c;
        while (text.length < width && (c = src.get()) >= 0 && !isWs(c)) text += String.fromCharCode(c);
        if (c >= 0 && isWs(c)) src.unget(c);
        if (!text.length) return any || assigned ? assigned : -1;
        any = true;
        if (!skip) { m.putStr(Number(vals[ai++]), text); assigned++; }
        continue;
      }
      if (conv === "[") {
        let j = i + 1; let neg = false;
        if (fmt[j] === "^") { neg = true; j++; }
        let set = "";
        if (fmt[j] === "]") { set += "]"; j++; }
        while (j < fmt.length && fmt[j] !== "]") set += fmt[j++];
        i = j;
        const inSet = (ch) => { for (let k = 0; k < set.length; k++) { if (set[k + 1] === "-" && k + 2 < set.length) { if (ch >= set[k] && ch <= set[k + 2]) return true; k += 2; } else if (set[k] === ch) return true; } return false; };
        let c;
        while (text.length < width && (c = src.get()) >= 0 && inSet(String.fromCharCode(c)) !== neg) text += String.fromCharCode(c);
        if (c >= 0 && !(inSet(String.fromCharCode(c)) !== neg && text.length < width)) src.unget(c);
        if (!text.length) return c < 0 && !any ? -1 : assigned;
        any = true;
        if (!skip) { m.putStr(Number(vals[ai++]), text); assigned++; }
        continue;
      }
      // numbers
      const flt = "eEfgGa".includes(conv);
      let c = src.get();
      const allowed = flt ? /[0-9.eE+\-]/ : conv === "x" || conv === "X" ? /[0-9a-fA-FxX+\-]/ : conv === "o" ? /[0-7+\-]/ : conv === "i" ? /[0-9a-fA-FxX+\-]/ : /[0-9+\-]/;
      while (c >= 0 && text.length < width && allowed.test(String.fromCharCode(c))) {
        const ch = String.fromCharCode(c);
        if ((ch === "+" || ch === "-") && text.length && !(flt && /[eE]$/.test(text))) break;
        if (flt && ch === "." && text.includes(".")) break;
        if (flt && /[eE]/.test(ch) && (/[eE]/.test(text) || !/\d/.test(text))) break;
        if (!flt && /[xX]/.test(ch) && !/^[+-]?0$/.test(text)) break;
        text += ch; c = src.get();
      }
      if (c >= 0) src.unget(c);
      if (!/\d/.test(text)) return any || assigned ? assigned : (c < 0 ? -1 : 0);
      any = true;
      if (skip) continue;
      const p = Number(vals[ai++]);
      if (flt) {
        const v = parseFloat(text);
        if (len === "l" || len === "L") m.store(T.double, p, v); else m.store(T.float, p, v);
      } else {
        let base = conv === "x" || conv === "X" ? 16 : conv === "o" ? 8 : 10;
        let tx = text;
        let neg = false;
        if (/^[+-]/.test(tx)) { neg = tx[0] === "-"; tx = tx.slice(1); }
        if (conv === "i") { if (/^0[xX]/.test(tx)) { base = 16; tx = tx.slice(2); } else if (/^0/.test(tx) && tx.length > 1) base = 8; }
        else if (base === 16) tx = tx.replace(/^0[xX]/, "");
        let n = 0n;
        for (const ch of tx) { const d = parseInt(ch, base); if (isNaN(d)) break; n = n * BigInt(base) + BigInt(d); }
        if (neg) n = -n;
        const t = len === "hh" ? T.char : len === "h" ? T.short : /^(l|ll|z|j)$/.test(len) ? T.long : T.int;
        m.store(t, p, t.size === 8 ? n : Number(BigInt.asIntN(32, n)));
      }
      assigned++;
    }
    return assigned;
  }

  /* ---------------------------------------------------------------- */
  /* The C library                                                      */
  /* ---------------------------------------------------------------- */
  const stdinSrc = (m) => ({ get: () => m.getc(m.stdinA), unget: (c) => m.ungetc(m.stdinA, c) });
  const N = (v) => Number(v);
  const LIBC = {
    printf: (m, a, t) => { const s = cFormat(m, m.cstr(N(a[0])), a, t, 1); m.writeFd(1, s); return G.utf8ToBytes(s).length; },
    fprintf: (m, a, t) => { const s = cFormat(m, m.cstr(N(a[1])), a, t, 2); m.putc(N(a[0]), s); return s.length; },
    sprintf: (m, a, t) => { const s = cFormat(m, m.cstr(N(a[1])), a, t, 2); m.putStr(N(a[0]), s); return s.length; },
    snprintf: (m, a, t) => { const s = cFormat(m, m.cstr(N(a[2])), a, t, 3); const n = N(a[1]); if (n > 0) m.putStr(N(a[0]), s.slice(0, n - 1)); return s.length; },
    puts: (m, a) => { const s = m.cstr(N(a[0])); if (s == null) m.segv(); m.writeFd(1, s + "\n"); return 1; },
    putchar: (m, a) => { m.writeFd(1, String.fromCharCode(N(a[0]) & 255)); return N(a[0]) & 255; },
    fputs: (m, a) => { m.putc(N(a[1]), m.cstr(N(a[0]))); return 1; },
    fputc: (m, a) => { m.putc(N(a[1]), String.fromCharCode(N(a[0]) & 255)); return N(a[0]) & 255; },
    putc: (m, a) => LIBC.fputc(m, a),
    getchar: (m) => m.getc(m.stdinA),
    fgetc: (m, a) => m.getc(N(a[0])),
    getc: (m, a) => m.getc(N(a[0])),
    ungetc: (m, a) => m.ungetc(N(a[1]), N(a[0])),
    fgets: (m, a) => {
      const p = N(a[0]), n = N(a[1]), fp = N(a[2]);
      let s = "";
      while (s.length < n - 1) { const c = m.getc(fp); if (c < 0) break; s += String.fromCharCode(c); if (c === 10) break; }
      if (!s.length) return 0;
      m.putStr(p, s);
      return p;
    },
    scanf: (m, a) => cScan(m, stdinSrc(m), m.cstr(N(a[0])), a, 1),
    fscanf: (m, a) => { const fp = N(a[0]); return cScan(m, { get: () => m.getc(fp), unget: (c) => m.ungetc(fp, c) }, m.cstr(N(a[1])), a, 2); },
    sscanf: (m, a) => { const s = m.cstr(N(a[0])); let k = 0; return cScan(m, { get: () => (k < s.length ? s.charCodeAt(k++) : (k++, -1)), unget: () => { k--; } }, m.cstr(N(a[1])), a, 2); },
    fopen: (m, a) => {
      const path = G.bytesToUtf8(m.cstr(N(a[0]))), mode = m.cstr(N(a[1])) || "r";
      const fs = m.ctx.fs;
      let data = "";
      try {
        if (mode[0] === "r") { const st = fs.stat(path); if (st.type === "dir" && !mode.includes("+")) { /* fopen of a directory for reading succeeds on Linux */ } data = G.utf8ToBytes(fs.read(path)); }
        else if (mode[0] === "a") { data = fs.exists(path) ? G.utf8ToBytes(fs.read(path)) : ""; fs.write(path, G.bytesToUtf8(data)); }
        else fs.write(path, "");
      } catch (e) { if (!(e instanceof G.FsError)) throw e; m.errno = ERRNO_OF[e.code] || 2; if (m.errnoA) m.store(T.int, m.errnoA, m.errno); return 0; }
      const fa = m.alloc(16, 8);
      m.files.set(fa, { path, mode: mode[0] === "r" && !mode.includes("+") ? "r" : "w", data, pos: 0, eof: false });
      return fa;
    },
    fclose: (m, a) => { const s = m.stream(N(a[0])); if (s.std) return 0; if (s.mode !== "r") m.flushFile(s); s.closed = true; m.files.delete(N(a[0])); return 0; },
    fflush: (m, a) => { if (!N(a[0]) || N(a[0]) === m.stdoutA) m.flushOut(); return 0; },
    feof: (m, a) => (m.stream(N(a[0])).eof ? 1 : 0),
    ferror: () => 0,
    fread: (m, a) => { const fp = N(a[3]); const n = N(a[1]) * N(a[2]); let s = ""; while (s.length < n) { const c = m.getc(fp); if (c < 0) break; s += String.fromCharCode(c); } m.putStr(N(a[0]), s, false); return BigInt(Math.floor(s.length / Math.max(1, N(a[1])))); },
    fwrite: (m, a) => { const n = N(a[1]) * N(a[2]); let s = ""; for (let i = 0; i < n; i++) s += String.fromCharCode(m.u8[N(a[0]) + i]); m.putc(N(a[3]), s); return a[2]; },
    fseek: (m, a) => { const s = m.stream(N(a[0])); const w = N(a[2]); s.pos = (w === 0 ? 0 : w === 1 ? s.pos : s.data.length) + N(a[1]); s.eof = false; return 0; },
    ftell: (m, a) => BigInt(m.stream(N(a[0])).pos || 0),
    rewind: (m, a) => { const s = m.stream(N(a[0])); s.pos = 0; s.eof = false; },
    perror: (m, a) => { const p = N(a[0]) ? m.cstr(N(a[0])) : ""; m.flushOut(); m.writeFd(2, (p ? p + ": " : "") + (G.strerror(ERRNO_CODES[m.errno] || "") || "Success") + "\n"); },
    remove: (m, a) => { try { m.ctx.fs.unlink(G.bytesToUtf8(m.cstr(N(a[0])))); return 0; } catch (e) { if (!(e instanceof G.FsError)) throw e; m.errno = ERRNO_OF[e.code] || 2; return -1; } },
    rename: (m, a) => { try { m.ctx.fs.rename(G.bytesToUtf8(m.cstr(N(a[0]))), G.bytesToUtf8(m.cstr(N(a[1])))); return 0; } catch (e) { if (!(e instanceof G.FsError)) throw e; m.errno = ERRNO_OF[e.code] || 2; return -1; } },
    // stdlib
    malloc: (m, a) => cMalloc(m, N(a[0])),
    calloc: (m, a) => { const n = N(a[0]) * N(a[1]); const p = cMalloc(m, n); if (p) m.u8.fill(0, p, p + n); return p; },
    realloc: (m, a) => {
      const old = N(a[0]), n = N(a[1]);
      if (!old) return cMalloc(m, n);
      const b = m.blocks.get(old);
      if (!b || b.freed) cAbort(m, "realloc(): invalid pointer");
      const p = cMalloc(m, n);
      m.u8.copyWithin(p, old, old + Math.min(n, b.size));
      b.freed = true;
      return p;
    },
    free: (m, a) => {
      const p = N(a[0]);
      if (!p) return;
      const b = m.blocks.get(p);
      if (!b) cAbort(m, "free(): invalid pointer");
      if (b.freed) cAbort(m, "free(): double free detected in tcache 2");
      b.freed = true;
    },
    exit: (m, a) => { throw new CExit(N(a[0]) & 255); },
    abort: (m) => { throw new CSignal(6, "Aborted"); },
    atoi: (m, a) => { const s = m.cstr(N(a[0])) || ""; const mm = /^\s*([+-]?\d+)/.exec(s); return mm ? Number(BigInt.asIntN(32, BigInt(mm[1]))) : 0; },
    atol: (m, a) => { const s = m.cstr(N(a[0])) || ""; const mm = /^\s*([+-]?\d+)/.exec(s); return mm ? BigInt.asIntN(64, BigInt(mm[1])) : 0n; },
    atof: (m, a) => { const s = m.cstr(N(a[0])) || ""; const v = parseFloat(s.trim()); return isNaN(v) ? 0 : v; },
    strtol: (m, a) => cStrtol(m, a, false),
    strtoul: (m, a) => cStrtol(m, a, true),
    strtod: (m, a) => { const s = m.cstr(N(a[0])) || ""; const mm = /^\s*[+-]?(\d+\.?\d*(e[+-]?\d+)?|\.\d+(e[+-]?\d+)?|inf(inity)?|nan)/i.exec(s); if (N(a[1])) m.store(ptr(T.char), N(a[1]), N(a[0]) + (mm ? mm[0].length : 0)); return mm ? parseFloat(mm[0].trim().replace(/^([+-]?)inf(inity)?$/i, "$1Infinity")) : 0; },
    rand: (m) => m.rand(),
    srand: (m, a) => { m.rand = glibcRand(N(a[0])); },
    abs: (m, a) => (Math.abs(N(a[0])) | 0),
    labs: (m, a) => (a[0] < 0n ? -a[0] : a[0]),
    getenv: (m, a) => { const n = m.cstr(N(a[0])); const v = m.ctx.env[n]; if (v == null) return 0; if (!m.envCache) m.envCache = {}; if (m.envCache[n] == null) m.envCache[n] = m.roString(G.utf8ToBytes(String(v))); return m.envCache[n]; },
    system: (m, a) => { m.flushOut(); const r = m.ctx.sh.run(G.bytesToUtf8(m.cstr(N(a[0])))); m.ctx.out(r.stdout); m.ctx.err(r.stderr); return (r.status & 255) << 8; },
    qsort: (m, a) => {
      const base = N(a[0]), n = N(a[1]), sz = N(a[2]), cmp = N(a[3]);
      const ent = m.fnByAddr.get(cmp);
      if (!ent) m.segv();
      const items = [];
      for (let i = 0; i < n; i++) items.push(m.u8.slice(base + i * sz, base + (i + 1) * sz));
      const ta = m.tmp(sz), tb = m.tmp(sz);
      items.sort((x, y) => { m.u8.set(x, ta); m.u8.set(y, tb); return Number(ent.lib ? 0 : m.invoke(ent.sym, ent.tu, [ta, tb])); });
      items.forEach((it, i) => m.u8.set(it, base + i * sz));
    },
    // string.h
    strlen: (m, a) => { const p = N(a[0]); if (!p) m.segv(); let n = 0; while (m.u8[p + n]) { n++; if (p + n >= MEM_SIZE) m.segv(); } return BigInt(n); },
    strcpy: (m, a) => { m.putStr(N(a[0]), m.cstr(N(a[1]))); return N(a[0]); },
    strncpy: (m, a) => { const s = m.cstr(N(a[1])); const n = N(a[2]); for (let i = 0; i < n; i++) m.u8[N(a[0]) + i] = i < s.length ? s.charCodeAt(i) : 0; return N(a[0]); },
    strcat: (m, a) => { const d = m.cstr(N(a[0])); m.putStr(N(a[0]) + d.length, m.cstr(N(a[1]))); return N(a[0]); },
    strncat: (m, a) => { const d = m.cstr(N(a[0])); m.putStr(N(a[0]) + d.length, m.cstr(N(a[1])).slice(0, N(a[2]))); return N(a[0]); },
    strcmp: (m, a) => cmpStr(m.cstr(N(a[0])), m.cstr(N(a[1]))),
    strncmp: (m, a) => cmpStr(m.cstr(N(a[0])).slice(0, N(a[2])), m.cstr(N(a[1])).slice(0, N(a[2]))),
    strdup: (m, a) => { const s = m.cstr(N(a[0])); const p = cMalloc(m, s.length + 1); m.putStr(p, s); return p; },
    strchr: (m, a) => { const p = N(a[0]); const s = m.cstr(p); const c = N(a[1]) & 255; if (c === 0) return p + s.length; const k = s.indexOf(String.fromCharCode(c)); return k < 0 ? 0 : p + k; },
    strrchr: (m, a) => { const p = N(a[0]); const s = m.cstr(p); const c = N(a[1]) & 255; if (c === 0) return p + s.length; const k = s.lastIndexOf(String.fromCharCode(c)); return k < 0 ? 0 : p + k; },
    strstr: (m, a) => { const p = N(a[0]); const k = m.cstr(p).indexOf(m.cstr(N(a[1]))); return k < 0 ? 0 : p + k; },
    strtok: (m, a) => {
      let p = N(a[0]);
      const delim = m.cstr(N(a[1]));
      if (!p) p = m.strtokPos || 0;
      if (!p) return 0;
      while (m.u8[p] && delim.includes(String.fromCharCode(m.u8[p]))) p++;
      if (!m.u8[p]) { m.strtokPos = 0; return 0; }
      let e = p;
      while (m.u8[e] && !delim.includes(String.fromCharCode(m.u8[e]))) e++;
      if (m.u8[e]) { m.wchk(e, 1); m.u8[e] = 0; m.strtokPos = e + 1; } else m.strtokPos = 0;
      return p;
    },
    strerror: (m, a) => m.roString(G.strerror(ERRNO_CODES[N(a[0])] || "") || "Unknown error " + N(a[0])),
    memset: (m, a) => { const p = N(a[0]), n = N(a[2]); m.wchk(p, n); m.u8.fill(N(a[1]) & 255, p, p + n); return p; },
    memcpy: (m, a) => { const d = N(a[0]), s = N(a[1]), n = N(a[2]); m.wchk(d, n); m.chk(s, n); m.u8.copyWithin(d, s, s + n); return d; },
    memmove: (m, a) => LIBC.memcpy(m, a),
    memcmp: (m, a) => { for (let i = 0; i < N(a[2]); i++) { const x = m.u8[N(a[0]) + i], y = m.u8[N(a[1]) + i]; if (x !== y) return x - y; } return 0; },
    // ctype
    isalnum: (m, a) => (/[A-Za-z0-9]/.test(String.fromCharCode(N(a[0]))) ? 8 : 0),
    isalpha: (m, a) => (/[A-Za-z]/.test(String.fromCharCode(N(a[0]))) ? 1024 : 0),
    iscntrl: (m, a) => (N(a[0]) < 32 || N(a[0]) === 127 ? 2 : 0),
    isdigit: (m, a) => (N(a[0]) >= 48 && N(a[0]) <= 57 ? 2048 : 0),
    islower: (m, a) => (N(a[0]) >= 97 && N(a[0]) <= 122 ? 512 : 0),
    isupper: (m, a) => (N(a[0]) >= 65 && N(a[0]) <= 90 ? 256 : 0),
    isgraph: (m, a) => (N(a[0]) > 32 && N(a[0]) < 127 ? 32768 : 0),
    isprint: (m, a) => (N(a[0]) >= 32 && N(a[0]) < 127 ? 16384 : 0),
    ispunct: (m, a) => (/[!-\/:-@\[-`{-~]/.test(String.fromCharCode(N(a[0]))) ? 4 : 0),
    isspace: (m, a) => (N(a[0]) === 32 || (N(a[0]) >= 9 && N(a[0]) <= 13) ? 8192 : 0),
    isxdigit: (m, a) => (/[0-9A-Fa-f]/.test(String.fromCharCode(N(a[0]))) ? 4096 : 0),
    tolower: (m, a) => (N(a[0]) >= 65 && N(a[0]) <= 90 ? N(a[0]) + 32 : N(a[0])),
    toupper: (m, a) => (N(a[0]) >= 97 && N(a[0]) <= 122 ? N(a[0]) - 32 : N(a[0])),
    // math
    sqrt: (m, a) => Math.sqrt(a[0]), pow: (m, a) => Math.pow(a[0], a[1]), fabs: (m, a) => Math.abs(a[0]), floor: (m, a) => Math.floor(a[0]),
    ceil: (m, a) => Math.ceil(a[0]), round: (m, a) => (a[0] < 0 ? -Math.round(-a[0]) : Math.round(a[0])), trunc: (m, a) => Math.trunc(a[0]), fmod: (m, a) => a[0] % a[1],
    sin: (m, a) => Math.sin(a[0]), cos: (m, a) => Math.cos(a[0]), tan: (m, a) => Math.tan(a[0]), asin: (m, a) => Math.asin(a[0]), acos: (m, a) => Math.acos(a[0]),
    atan: (m, a) => Math.atan(a[0]), atan2: (m, a) => Math.atan2(a[0], a[1]), exp: (m, a) => Math.exp(a[0]), log: (m, a) => Math.log(a[0]),
    log10: (m, a) => Math.log10(a[0]), log2: (m, a) => Math.log2(a[0]), hypot: (m, a) => Math.hypot(a[0], a[1]), cbrt: (m, a) => Math.cbrt(a[0]),
    // time, unistd
    time: (m, a) => { const t = BigInt(Math.floor(m.ctx.now() / 1000)); if (N(a[0])) m.store(T.long, N(a[0]), t); return t; },
    clock: (m) => BigInt(Math.round((Date.now() - m.t0) * 1000)),
    difftime: (m, a) => Number(a[0]) - Number(a[1]),
    sleep: (m, a) => { m.flushOut(); m.ctx.sleep(N(a[0]) * 1000); return 0; },
    usleep: (m, a) => { m.ctx.sleep(N(a[0]) / 1000); return 0; },
    getpid: (m) => m.pid || 4242, getppid: () => 4200, getuid: (m) => m.ctx.user.uid,
    raise: (m, a) => { throw new CSignal(N(a[0]), N(a[0]) === 11 ? "Segmentation fault" : N(a[0]) === 15 ? "Terminated" : N(a[0]) === 2 ? "" : "Killed"); },
    __assert_fail: (m, a) => {
      m.flushOut();
      m.writeFd(2, (m.progName || "a.out") + ": " + m.cstr(N(a[1])) + ":" + N(a[2]) + ": " + m.cstr(N(a[3])) + ": Assertion `" + m.cstr(N(a[0])) + "' failed.\n");
      throw new CSignal(6, "Aborted");
    },
    // locale and gettext (reads .mo files written by msgfmt)
    setlocale: (m, a) => { const v = N(a[1]) ? m.cstr(N(a[1])) : null; const l = v === "" ? (m.ctx.env.LC_ALL || m.ctx.env.LC_MESSAGES || m.ctx.env.LANG || "C") : v || "C"; return m.roString(l); },
    textdomain: (m, a) => { if (N(a[0])) m.domain = m.cstr(N(a[0])); return m.roString(m.domain || "messages"); },
    bindtextdomain: (m, a) => { const d = m.cstr(N(a[0])); if (!m.bound) m.bound = {}; if (N(a[1])) m.bound[d] = m.cstr(N(a[1])); return N(a[1]) || m.roString("/usr/share/locale"); },
    gettext: (m, a) => cGettext(m, null, N(a[0]), 0, 0),
    dgettext: (m, a) => cGettext(m, m.cstr(N(a[0])), N(a[1]), 0, 0),
    ngettext: (m, a) => cGettext(m, null, N(a[0]), N(a[1]), Number(a[2])),
  };
  function cmpStr(a, b) { if (a == null || b == null) throw new CSignal(11, "Segmentation fault"); for (let i = 0; ; i++) { const x = i < a.length ? a.charCodeAt(i) : 0, y = i < b.length ? b.charCodeAt(i) : 0; if (x !== y) return x - y; if (!x) return 0; } }
  function cMalloc(m, n) {
    if (n < 0 || n > 4 * 1024 * 1024) return 0;
    m.heap = Math.ceil((m.heap + 16) / 16) * 16;
    const p = m.heap;
    m.heap += Math.max(n, 1);
    if (m.heap >= STACK_LOW - 0x10000) return 0;
    m.blocks.set(p, { size: n, freed: false });
    return p;
  }
  function cAbort(m, msg) { m.flushOut(); m.writeFd(2, msg + "\n"); throw new CSignal(6, "Aborted"); }
  function cStrtol(m, a, uns) {
    const p = N(a[0]); const s = m.cstr(p) || "";
    let base = N(a[2]);
    const mm = /^(\s*)([+-]?)(0[xX])?/.exec(s);
    let i = mm[0].length;
    if ((base === 0 || base === 16) && mm[3]) base = 16; else { if (mm[3]) i -= 2; if (base === 0) base = s[i] === "0" ? 8 : 10; }
    let n = 0n, any = false;
    while (i < s.length) { const d = parseInt(s[i], 36); if (isNaN(d) || d >= base) break; n = n * BigInt(base) + BigInt(d); i++; any = true; }
    if (N(a[1])) m.store(ptr(T.char), N(a[1]), any ? p + i : p);
    if (mm[2] === "-") n = -n;
    return uns ? BigInt.asUintN(64, n) : BigInt.asIntN(64, n);
  }
  function cGettext(m, dom, idA, pluA, n) {
    const id = m.cstr(idA);
    const domain = dom || m.domain || "messages";
    const env = m.ctx.env;
    const langs = [];
    if (env.LANGUAGE && (env.LC_ALL || env.LC_MESSAGES || env.LANG || "C") !== "C") langs.push(...env.LANGUAGE.split(":"));
    const loc = env.LC_ALL || env.LC_MESSAGES || env.LANG || "";
    if (loc && loc !== "C" && loc !== "POSIX") { langs.push(loc.replace(/\..*$/, "")); langs.push(loc.replace(/[._@].*$/, "")); }
    const dir = (m.bound && m.bound[domain]) || "/usr/share/locale";
    for (const l of langs) {
      if (!l) continue;
      const cat = readMo(m.ctx.fs, dir.replace(/\/$/, "") + "/" + l + "/LC_MESSAGES/" + domain + ".mo");
      if (!cat) continue;
      const key = pluA ? id + "\0" + m.cstr(pluA) : id;
      const tr = cat.map.get(key);
      if (tr == null) continue;
      let out = tr;
      if (pluA) { const forms = tr.split("\0"); out = forms[Math.min(forms.length - 1, pluralIndex(cat.plural, n))]; }
      if (!m.gtCache) m.gtCache = new Map();
      if (!m.gtCache.has(out)) m.gtCache.set(out, m.roString(out));
      return m.gtCache.get(out);
    }
    if (pluA) return n === 1 ? idA : pluA;
    return idA;
  }

  /* ---------------------------------------------------------------- */
  /* x86-64 code generation (GCC -O0 style) for -S, objdump, nm, gdb    */
  /* ---------------------------------------------------------------- */
  // Operands: {r:"eax"} {i:5} {i:".LC0", sym:true} {m:{d:-4, b:"rbp", x:"rax", s:4, sym:".LC0", rip:true}} {l:".L2"} {f:"printf"}
  const R = (r) => ({ r });
  const I = (i) => ({ i });
  const M = (d, b, x, s) => ({ m: { d: d || 0, b, x, s } });
  const RIP = (sym, d) => ({ m: { d: d || 0, sym, rip: true } });
  const REG64 = ["rax", "rcx", "rdx", "rbx", "rsp", "rbp", "rsi", "rdi", "r8", "r9", "r10", "r11", "r12", "r13", "r14", "r15"];
  const REG32 = ["eax", "ecx", "edx", "ebx", "esp", "ebp", "esi", "edi", "r8d", "r9d", "r10d", "r11d", "r12d", "r13d", "r14d", "r15d"];
  const REG16 = ["ax", "cx", "dx", "bx", "sp", "bp", "si", "di", "r8w", "r9w", "r10w", "r11w", "r12w", "r13w", "r14w", "r15w"];
  const REG8 = ["al", "cl", "dl", "bl", "spl", "bpl", "sil", "dil", "r8b", "r9b", "r10b", "r11b", "r12b", "r13b", "r14b", "r15b"];
  function regInfo(r) {
    let k;
    if ((k = REG64.indexOf(r)) >= 0) return { n: k, sz: 8 };
    if ((k = REG32.indexOf(r)) >= 0) return { n: k, sz: 4 };
    if ((k = REG16.indexOf(r)) >= 0) return { n: k, sz: 2 };
    if ((k = REG8.indexOf(r)) >= 0) return { n: k, sz: 1 };
    if (/^xmm(\d+)$/.test(r)) return { n: +r.slice(3), sz: 16, x: true };
    return { n: 0, sz: 4 };
  }
  const ARGREG = { 4: ["edi", "esi", "edx", "ecx", "r8d", "r9d"], 8: ["rdi", "rsi", "rdx", "rcx", "r8", "r9"], 1: ["edi", "esi", "edx", "ecx", "r8d", "r9d"], 2: ["edi", "esi", "edx", "ecx", "r8d", "r9d"] };
  const sfx = (sz) => ({ 1: "b", 2: "w", 4: "l", 8: "q" }[sz] || "l");
  const regOf = (sz, n) => (sz === 8 ? REG64 : sz === 2 ? REG16 : sz === 1 ? REG8 : REG32)[n];

  class CodeGen {
    constructor(tu, opts) {
      this.tu = tu; this.opts = opts || {};
      this.lc = 0; this.label = 2;
      this.ro = [];          // [{label, s}] string literals
      this.consts = [];      // [{label, words}] double constants
      this.funcs = [];
      this.calls = new Set();
    }
    nl() { return ".L" + this.label++; }
    strLabel(s) {
      const ex = this.ro.find((r) => r.s === s);
      if (ex) return ex.label;
      const label = ".LC" + this.lc++;
      this.ro.push({ label, s, fnIndex: this.fi });
      return label;
    }
    dblLabel(v, sz) {
      const b = new DataView(new ArrayBuffer(8));
      if (sz === 4) b.setFloat32(0, v, true); else b.setFloat64(0, v, true);
      const words = sz === 4 ? [b.getInt32(0, true)] : [b.getInt32(0, true), b.getInt32(4, true)];
      const ex = this.consts.find((c) => c.words.join() === words.join());
      if (ex) return ex.label;
      const label = ".LC" + this.lc++;
      this.consts.push({ label, words, sz, fnIndex: this.fi });
      return label;
    }
    gen() {
      this.tu.fnDefs.forEach((f, i) => {
        this.fi = i;
        try { this.funcs.push(this.genFn(f)); }
        catch (e) {
          // never let the code generator break a build: emit a minimal body instead
          this.code = [{ op: "pushq", ops: [R("rbp")], line: f.loc.l }, { op: "movq", ops: [R("rsp"), R("rbp")], line: f.loc.l }, { op: "movl", ops: [I(0), R("eax")], line: f.loc.l }, { op: "popq", ops: [R("rbp")], line: f.loc.l }, { op: "ret", ops: [], line: f.loc.l }];
          this.funcs.push({ name: f.name, code: this.code, isStatic: f.isStatic, sym: f, ro: [], broken: String(e && e.message) });
        }
      });
      return this;
    }
    emit(op, ...ops) { const ins = { op, ops, line: this.curLine }; this.code.push(ins); return ins; }
    lab(l) { this.code.push({ label: l }); }
    genFn(f) {
      this.code = [];
      this.curLine = (f.body && f.body.l) || f.loc.l;   // gcc gives the prologue the line of the opening brace
      this.fn = f;
      // frame layout: locals first, then parameters (as GCC does)
      let off = 0;
      const slot = new Map();
      const place = (s) => { const a = Math.max(1, alignOf(s.t)); off = Math.ceil((off + Math.max(1, s.t.size)) / a) * a; slot.set(s, -off); };
      for (const s of f.locals) if (!s.param) place(s);
      for (const s of f.paramSyms) place(s);
      this.slot = slot;
      this.leaf = !hasCall(f.body);
      const frame = Math.ceil(off / 16) * 16;
      this.retLabel = null;
      this.emit("pushq", R("rbp")).cfi = [".cfi_def_cfa_offset 16", ".cfi_offset 6, -16"];
      this.emit("movq", R("rsp"), R("rbp")).cfi = [".cfi_def_cfa_register 6"];
      if (!this.leaf && frame) this.emit("subq", I(frame), R("rsp"));
      else if (this.leaf && frame > 128) this.emit("subq", I(frame - 128), R("rsp"));
      // spill parameters
      f.paramSyms.forEach((p, i) => {
        if (isFlt(p.t)) this.emit(p.t.size === 4 ? "movss" : "movsd", R("xmm" + i), M(slot.get(p), "rbp"));
        else if (i < 6) { const sz = isPtr(p.t) || p.t.k === "arr" ? 8 : Math.max(1, Math.min(8, p.t.size)); this.emit("mov" + sfx(sz), R(regOf(sz, REG32.indexOf(ARGREG[4][i]))), M(slot.get(p), "rbp")); }
      });
      this.stmt(f.body);
      const isMain = f.name === "main";
      const last = f.body.items[f.body.items.length - 1];
      if (this.retLabel) this.lab(this.retLabel);
      else if (isMain && !(last && last.k === "ret")) { this.curLine = f.endLoc ? f.endLoc.l : this.curLine; this.emit("movl", I(0), R("eax")); }
      if (isMain && this.retLabel && !(last && last.k === "ret")) void 0;
      this.curLine = f.endLoc ? f.endLoc.l : this.curLine;
      if (!this.leaf && frame) this.emit("leave").cfi = [".cfi_def_cfa 7, 8"];
      else this.emit("popq", R("rbp")).cfi = [".cfi_def_cfa 7, 8"];
      this.emit("ret");
      // peephole: drop "jmp L" right before "L:", then labels nobody jumps to
      let code = this.code;
      code = code.filter((c, i) => !(c.op === "jmp" && c.ops[0].l && code[i + 1] && code[i + 1].label === c.ops[0].l));
      const used = new Set(code.filter((c) => c.ops && c.ops[0] && c.ops[0].l).map((c) => c.ops[0].l));
      code = code.filter((c) => !c.label || used.has(c.label));
      this.code = code;
      return { name: f.name, code: this.code, isStatic: f.isStatic, sym: f, ro: [] };
    }
    // ---- statements
    stmt(s) {
      if (!s) return;
      if (s.l) this.curLine = s.l;
      switch (s.k) {
        case "block": for (const it of s.items) this.stmt(it); return;
        case "decl":
          for (const d of s.vars) {
            if (!d.init || d.sym.global) continue;
            this.curLine = d.l;
            this.initLocal(d.sym, d.init, this.slot.get(d.sym));
          }
          return;
        case "expr": this.expr(s.e, true); return;
        case "if": {
          const Lelse = this.nl(); const Lend = s.b ? this.nl() : Lelse;
          this.jfalse(s.c, Lelse);
          this.stmt(s.a);
          if (s.b) { if (!endsInJump(s.a)) this.emit("jmp", { l: Lend }); this.lab(Lelse); this.stmt(s.b); this.lab(Lend); }
          else this.lab(Lelse);
          return;
        }
        case "while": {
          const Lcond = this.nl(), Lbody = this.nl(), Lend = this.nl();
          this.emit("jmp", { l: Lcond });
          this.loops = (this.loops || []).concat([{ brk: Lend, cont: Lcond }]);
          this.lab(Lbody); this.stmt(s.body);
          this.lab(Lcond); this.curLine = s.l; this.jtrue(s.c, Lbody);
          this.lab(Lend);
          this.loops.pop();
          return;
        }
        case "do": {
          const Lbody = this.nl(), Lcond = this.nl(), Lend = this.nl();
          this.loops = (this.loops || []).concat([{ brk: Lend, cont: Lcond }]);
          this.lab(Lbody); this.stmt(s.body);
          this.lab(Lcond); this.curLine = s.cl || s.l; this.jtrue(s.c, Lbody);
          this.lab(Lend);
          this.loops.pop();
          return;
        }
        case "for": {
          if (s.init) { if (s.init.k === "decl") this.stmt(s.init); else this.expr(s.init.e, true); }
          const Lcond = this.nl(), Lbody = this.nl(), Lstep = this.nl(), Lend = this.nl();
          this.emit("jmp", { l: Lcond });
          this.loops = (this.loops || []).concat([{ brk: Lend, cont: Lstep }]);
          this.lab(Lbody); this.stmt(s.body);
          this.lab(Lstep); this.curLine = s.l;
          if (s.step) this.expr(s.step, true);
          this.lab(Lcond); this.curLine = s.l;
          if (s.c) this.jtrue(s.c, Lbody); else this.emit("jmp", { l: Lbody });
          this.lab(Lend);
          this.loops.pop();
          return;
        }
        case "ret": {
          if (s.e) this.expr(s.e);
          if (!this.retLabel) this.retLabel = this.nl();
          this.pendingRet = true;
          this.emit("jmp", { l: this.retLabel });
          return;
        }
        case "break": if (this.loops && this.loops.length) this.emit("jmp", { l: this.loops[this.loops.length - 1].brk }); return;
        case "cont": { const lp = (this.loops || []).filter((x) => x.cont).pop(); if (lp) this.emit("jmp", { l: lp.cont }); return; }
        case "switch": {
          this.expr(s.e);
          const Lend = this.nl();
          const items = s.body.k === "block" ? s.body.items : [s.body];
          const labels = items.map((it) => (it.k === "case" ? this.nl() : null));
          let def = null;
          items.forEach((it, i) => { let x = it; while (x && x.k === "case") { if (x.def) def = labels[i]; else { this.emit("cmpl", I(x.v), R("eax")); this.emit("je", { l: labels[i] }); } x = x.body; } });
          this.emit("jmp", { l: def || Lend });
          this.loops = (this.loops || []).concat([{ brk: Lend }]);
          items.forEach((it, i) => { if (labels[i]) this.lab(labels[i]); let x = it; while (x && x.k === "case") x = x.body; this.stmt(x); });
          this.loops.pop();
          this.lab(Lend);
          return;
        }
        case "case": { let x = s; while (x && x.k === "case") x = x.body; this.stmt(x); return; }
        case "label": this.lab(".L_" + s.name); this.stmt(s.body); return;
        case "goto": this.emit("jmp", { l: ".L_" + s.name }); return;
        default: return;
      }
    }
    initLocal(sym, init, off) {
      const t = sym.t;
      if (init.k === "str") {
        const bytes = init.v + "\0".repeat(Math.max(0, (t.n || init.v.length + 1) - init.v.length));
        let k = 0;
        while (k < bytes.length) {
          const n = bytes.length - k >= 8 ? 8 : bytes.length - k >= 4 ? 4 : bytes.length - k >= 2 ? 2 : 1;
          let v = 0n; for (let j = n - 1; j >= 0; j--) v = (v << 8n) | BigInt(bytes.charCodeAt(k + j) & 255);
          if (n === 8) { this.emit("movabsq", I(BigInt.asIntN(64, v)), R("rax")); this.emit("movq", R("rax"), M(off + k, "rbp")); }
          else this.emit("mov" + sfx(n), I(Number(BigInt.asIntN(n * 8, v))), M(off + k, "rbp"));
          k += n;
        }
        return;
      }
      if (init.k === "list") {
        if (t.k === "arr" || t.k === "struct") {
          // zero then fill (GCC zeroes with a few stores)
          const total = t.size;
          const given = new Set(init.items.map((it) => it.idx));
          for (const it of init.items) {
            const eo = t.k === "arr" ? it.idx * t.of.size : (t.fields[it.idx] ? t.fields[it.idx].off : 0);
            this.initLocal({ t: it.t }, it.init, off + eo);
          }
          if (t.k === "arr" && given.size < (t.n || 0)) {
            for (let i = 0; i < t.n; i++) if (!given.has(i) && t.of.size <= 8 && isScalar(t.of)) this.emit("mov" + sfx(t.of.size), I(0), M(off + i * t.of.size, "rbp"));
          }
          void total;
        }
        return;
      }
      const e = init.e;
      const cv = constIntOf(e);
      if (cv != null && (isInt(t) || isPtr(t))) { this.emit("mov" + sfx(isPtr(t) ? 8 : t.size), I(cv), M(off, "rbp")); return; }
      this.expr(e);
      this.storeTo(t, M(off, "rbp"));
    }
    storeTo(t, mem) {
      if (isFlt(t)) this.emit(t.size === 4 ? "movss" : "movsd", R("xmm0"), mem);
      else if (t.k === "struct") { /* struct copy: pointer in rax */ this.emit("movq", R("rax"), mem); }
      else { const sz = isPtr(t) ? 8 : t.size; this.emit("mov" + sfx(sz), R(regOf(sz, 0)), mem); }
    }
    // ---- conditions
    jfalse(e, L) { this.cjump(e, L, false); }
    jtrue(e, L) { this.cjump(e, L, true); }
    cjump(e, L, when) {
      const inv = { "==": "!=", "!=": "==", "<": ">=", ">=": "<", ">": "<=", "<=": ">" };
      if (e.k === "bin" && /^(==|!=|<|>|<=|>=)$/.test(e.op) && !isFlt(e.a.t)) {
        const op = when ? e.op : inv[e.op];
        const uns = (e.ct && e.ct.uns) || e.ptrcmp;
        const sz = isPtr(e.a.t) || (e.ct && e.ct.size === 8) ? 8 : 4;
        const rb = this.simple(e.b);
        const ra0 = this.simple(e.a);
        if (rb && rb.i != null && ra0 && ra0.m) { this.emit("cmp" + sfx(sz), rb, ra0); }
        else if (rb) { this.expr(e.a); this.emit("cmp" + sfx(sz), rb, R(regOf(sz, 0))); }
        else if (this.simple(e.a) && isInt(e.b.t)) {
          const ra = this.simple(e.a);
          this.expr(e.b);
          this.emit("cmp" + sfx(sz), R(regOf(sz, 0)), ra.m ? ra : R(regOf(sz, 0)));
          if (!ra.m) void 0;
          const sw = { "==": "==", "!=": "!=", "<": ">", ">": "<", "<=": ">=", ">=": "<=" }[op];
          this.emit(jcc(sw, uns), { l: L }); return;
        } else { this.expr(e.b); this.emit("pushq", R("rax")); this.expr(e.a); this.emit("popq", R("rdx")); this.emit("cmp" + sfx(sz), R(regOf(sz, 2)), R(regOf(sz, 0))); }
        this.emit(jcc(op, uns), { l: L });
        return;
      }
      if (e.k === "bin" && (e.op === "&&" || e.op === "||")) {
        const and = e.op === "&&";
        if (and === when) { const Lskip = this.nl(); this.cjump(e.a, Lskip, !when); this.cjump(e.b, L, when); this.lab(Lskip); }
        else { this.cjump(e.a, L, when); this.cjump(e.b, L, when); }
        return;
      }
      if (e.k === "not") { this.cjump(e.e, L, !when); return; }
      const s = this.simple(e);
      if (s && s.m && isInt(e.t)) { this.emit("cmp" + sfx(e.t.size), I(0), s); this.emit(when ? "jne" : "je", { l: L }); return; }
      this.expr(e);
      if (isFlt(e.t)) { this.emit("pxor", R("xmm1"), R("xmm1")); this.emit("ucomisd", R("xmm1"), R("xmm0")); this.emit(when ? "jne" : "je", { l: L }); return; }
      const sz = isPtr(e.t) || is64(e.t) ? 8 : 4;
      this.emit("test" + sfx(sz), R(regOf(sz, 0)), R(regOf(sz, 0)));
      this.emit(when ? "jne" : "je", { l: L });
    }
    // an operand usable directly (constant, local, global), or null
    simple(e) {
      if (e.k === "num" && isInt(e.t)) return I(Number(e.v));
      if (e.k === "id" && e.sym && e.sym.kind === "var" && isScalar(e.t) && e.t.size >= 4) {
        if (this.slot.has(e.sym)) return M(this.slot.get(e.sym), "rbp");
        if (e.sym.global) return RIP(e.sym.uniq ? e.sym.name + "." + (this.fi || 0) : e.sym.name);
      }
      return null;
    }
    addrOf(e) {
      // address of an lvalue into %rax
      switch (e.k) {
        case "id": {
          if (this.slot.has(e.sym)) { this.emit("leaq", M(this.slot.get(e.sym), "rbp"), R("rax")); return; }
          this.emit("movl", { i: e.sym.uniq ? e.sym.name + "." + (this.fi || 0) : e.sym.name, sym: true }, R("eax")); return;
        }
        case "deref": this.expr(e.e); return;
        case "member": this.addrOf(e.e); if (e.off) this.emit("addq", I(e.off), R("rax")); return;
        case "str": this.emit("movl", { i: this.strLabel(e.v), sym: true }, R("eax")); return;
        case "decay": this.addrOf(e.e); return;
        default: this.expr(e);
      }
    }
    load(t) {
      // value at (%rax) into eax/rax/xmm0
      if (isFlt(t)) { this.emit(t.size === 4 ? "movss" : "movsd", M(0, "rax"), R("xmm0")); return; }
      if (t.k === "arr" || t.k === "struct") return;
      const sz = isPtr(t) ? 8 : t.size;
      if (sz === 1) this.emit(t.uns ? "movzbl" : "movsbl", M(0, "rax"), R("eax"));
      else if (sz === 2) this.emit(t.uns ? "movzwl" : "movswl", M(0, "rax"), R("eax"));
      else this.emit("mov" + sfx(sz), M(0, "rax"), R(regOf(sz, 0)));
    }
    // ---- expressions: result in %eax / %rax / %xmm0
    expr(e, discard) {
      if (!e || isErr(e.t)) return;
      switch (e.k) {
        case "num":
          if (isFlt(e.t)) { this.emit(e.t.size === 4 ? "movss" : "movsd", RIP(this.dblLabel(e.v, e.t.size)), R("xmm0")); return; }
          if (isPtr(e.t)) { this.emit("movl", I(0), R("eax")); return; }
          if (is64(e.t) && (e.v > 2147483647n || e.v < -2147483648n)) { this.emit("movabsq", I(e.v), R("rax")); return; }
          this.emit(is64(e.t) ? "movq" : "movl", I(Number(e.v)), R(is64(e.t) ? "rax" : "eax")); return;
        case "str": case "decay": case "addr": case "fnaddr":
          if (e.k === "fnaddr" && e.e.k === "id") { this.emit("movl", { i: e.e.name, sym: true }, R("eax")); return; }
          this.addrOf(e.k === "str" ? e : e.e); return;
        case "id": case "deref": case "member": case "complit": {
          const s = this.simple(e);
          if (s && s.m) {
            const t = e.t;
            if (isFlt(t)) this.emit(t.size === 4 ? "movss" : "movsd", s, R("xmm0"));
            else { const sz = isPtr(t) ? 8 : t.size; this.emit("mov" + sfx(sz), s, R(regOf(sz, 0))); }
            return;
          }
          if (e.k === "id" && this.slot.has(e.sym) && isInt(e.t) && e.t.size < 4) { this.emit(e.t.uns ? (e.t.size === 1 ? "movzbl" : "movzwl") : (e.t.size === 1 ? "movsbl" : "movswl"), M(this.slot.get(e.sym), "rbp"), R("eax")); return; }
          if (e.k === "id" && this.slot.has(e.sym) && (e.t.k === "arr" || e.t.k === "struct")) { this.emit("leaq", M(this.slot.get(e.sym), "rbp"), R("rax")); return; }
          if (e.k === "deref" && e.e.k === "padd" && e.e.p.k === "decay" && e.e.p.e.k === "id" && this.slot.has(e.e.p.e.sym) && isScalar(e.t)) {
            // a[i] on a local array: movl -48(%rbp,%rax,4), %eax
            this.expr(e.e.i);
            const sz = e.e.esz;
            const base = this.slot.get(e.e.p.e.sym);
            if (sz === 1 || sz === 2 || sz === 4 || sz === 8) {
              const mem = M(base, "rbp", "rax", sz);
              if (isFlt(e.t)) this.emit(e.t.size === 4 ? "movss" : "movsd", mem, R("xmm0"));
              else if (e.t.size === 1) this.emit(e.t.uns ? "movzbl" : "movsbl", mem, R("eax"));
              else this.emit("mov" + sfx(isPtr(e.t) ? 8 : e.t.size), mem, R(regOf(isPtr(e.t) ? 8 : e.t.size, 0)));
              return;
            }
          }
          this.addrOf(e); this.load(e.t); return;
        }
        case "conv": {
          const from = e.e.t, to = e.t;
          this.expr(e.e);
          if (to.k === "void") return;
          if (isFlt(to) && isInt(from)) { this.emit("pxor", R("xmm0"), R("xmm0")); this.emit(to.size === 4 ? (from.size === 8 ? "cvtsi2ssq" : "cvtsi2ssl") : (from.size === 8 ? "cvtsi2sdq" : "cvtsi2sdl"), R(from.size === 8 ? "rax" : "eax"), R("xmm0")); return; }
          if (isInt(to) && isFlt(from)) { this.emit(from.size === 4 ? "cvttss2sil" : "cvttsd2sil", R("xmm0"), R("eax")); if (to.size === 8) this.emit("cltq"); return; }
          if (isFlt(to) && isFlt(from) && to.size !== from.size) { this.emit(to.size === 4 ? "cvtsd2ss" : "cvtss2sd", R("xmm0"), R("xmm0")); return; }
          if ((isInt(to) && to.size === 8 || isPtr(to)) && isInt(from) && from.size === 4 && !from.uns) { this.emit("cltq"); return; }
          if (isInt(to) && to.bool) { this.emit("testl", R("eax"), R("eax")); this.emit("setne", R("al")); this.emit("movzbl", R("al"), R("eax")); return; }
          if (isInt(to) && to.size === 1 && from.size > 1) { this.emit(to.uns ? "movzbl" : "movsbl", R("al"), R("eax")); return; }
          return;
        }
        case "cast": this.expr(e.e, true); return;
        case "comma": this.expr(e.a, true); this.expr(e.b, discard); return;
        case "not": { this.expr(e.e); this.emit("testl", R("eax"), R("eax")); this.emit("sete", R("al")); this.emit("movzbl", R("al"), R("eax")); return; }
        case "neg": {
          this.expr(e.e);
          if (e.op === "+") return;
          if (isFlt(e.t)) { this.emit("movsd", RIP(this.dblLabel(-0, 8)), R("xmm1")); this.emit("xorpd", R("xmm1"), R("xmm0")); return; }
          const sz = e.t.size === 8 ? 8 : 4;
          this.emit((e.op === "-" ? "neg" : "not") + sfx(sz), R(regOf(sz, 0)));
          return;
        }
        case "cond": {
          const Lb = this.nl(), Lend = this.nl();
          this.jfalse(e.test, Lb); this.expr(e.a); this.emit("jmp", { l: Lend }); this.lab(Lb); this.expr(e.b); this.lab(Lend);
          return;
        }
        case "bin": return this.bin(e);
        case "padd": {
          this.expr(e.i);
          if (e.i.t.size !== 8) this.emit("cltq");
          if (e.esz !== 1) this.emit("leaq", M(0, null, "rax", e.esz <= 8 && [1, 2, 4, 8].includes(e.esz) ? e.esz : 1), R("rdx"));
          else this.emit("movq", R("rax"), R("rdx"));
          if (e.neg) { this.emit("negq", R("rdx")); }
          const s = this.simple(e.p);
          if (s && s.m) this.emit("movq", s, R("rax")); else { this.emit("pushq", R("rdx")); this.expr(e.p); this.emit("popq", R("rdx")); }
          this.emit("addq", R("rdx"), R("rax"));
          return;
        }
        case "pdiff": { this.expr(e.b); this.emit("pushq", R("rax")); this.expr(e.a); this.emit("popq", R("rdx")); this.emit("subq", R("rdx"), R("rax")); if (e.esz > 1) { this.emit("sarq", I(Math.log2(e.esz) | 0), R("rax")); } return; }
        case "asg": return this.asg(e);
        case "inc": {
          const t = e.t;
          const s = this.simple(e.e);
          const step = isPtr(t) ? e.esz : 1;
          const sz = isPtr(t) ? 8 : t.size;
          if (s && s.m && isInt(t) || (s && s.m && isPtr(t))) {
            if (!discard && !e.pre) this.emit("mov" + sfx(sz), s, R(regOf(sz, 0)));
            this.emit((e.d > 0 ? "add" : "sub") + sfx(sz), I(step), s);
            if (!discard && e.pre) this.emit("mov" + sfx(sz), s, R(regOf(sz, 0)));
            return;
          }
          this.addrOf(e.e);
          this.emit((e.d > 0 ? "add" : "sub") + sfx(Math.max(sz, 1)), I(step), M(0, "rax"));
          return;
        }
        case "call": return this.call(e);
        default: return;
      }
    }
    bin(e) {
      const op = e.op;
      if (op === "&&" || op === "||" || /^(==|!=|<|>|<=|>=)$/.test(op)) {
        if (/^(==|!=|<|>|<=|>=)$/.test(op) && !isFlt(e.a.t)) {
          const rb = this.simple(e.b);
          const sz = isPtr(e.a.t) || (e.ct && e.ct.size === 8) ? 8 : 4;
          if (rb) { this.expr(e.a); this.emit("cmp" + sfx(sz), rb, R(regOf(sz, 0))); }
          else { this.expr(e.b); this.emit("pushq", R("rax")); this.expr(e.a); this.emit("popq", R("rdx")); this.emit("cmp" + sfx(sz), R(regOf(sz, 2)), R(regOf(sz, 0))); }
          const uns = (e.ct && e.ct.uns) || e.ptrcmp;
          this.emit(setcc(op, uns), R("al"));
          this.emit("movzbl", R("al"), R("eax"));
          return;
        }
        const Lf = this.nl(), Lend = this.nl();
        this.jfalse(e, Lf);
        this.emit("movl", I(1), R("eax")); this.emit("jmp", { l: Lend });
        this.lab(Lf); this.emit("movl", I(0), R("eax")); this.lab(Lend);
        return;
      }
      if (isFlt(e.t)) {
        const ins = { "+": "add", "-": "sub", "*": "mul", "/": "div" }[op] + (e.t.size === 4 ? "ss" : "sd");
        this.expr(e.b); this.emit(e.t.size === 4 ? "movss" : "movsd", R("xmm0"), M(-8, "rsp"));
        this.expr(e.a); this.emit(e.t.size === 4 ? "movss" : "movsd", M(-8, "rsp"), R("xmm1"));
        this.emit(ins, R("xmm1"), R("xmm0"));
        return;
      }
      const sz = e.t.size === 8 ? 8 : 4;
      const A = R(regOf(sz, 0)), D = R(regOf(sz, 2));
      const rb = this.simple(e.b);
      if (op === "/" || op === "%") {
        if (rb && rb.m) { this.expr(e.a); this.emit(sz === 8 ? "cqto" : "cltd"); this.emit((e.t.uns ? "div" : "idiv") + sfx(sz), rb); }
        else { this.expr(e.b); this.emit("movl", R("eax"), R("ecx")); this.expr(e.a); this.emit(sz === 8 ? "cqto" : "cltd"); this.emit((e.t.uns ? "div" : "idiv") + sfx(sz), R(regOf(sz, 1))); }
        if (op === "%") this.emit("mov" + sfx(sz), D, A);
        return;
      }
      if (op === "<<" || op === ">>") {
        const ins = (op === "<<" ? "sal" : e.t.uns ? "shr" : "sar") + sfx(sz);
        if (rb && rb.i != null) { this.expr(e.a); this.emit(ins, I(rb.i), A); return; }
        this.expr(e.b); this.emit("movl", R("eax"), R("ecx")); this.expr(e.a); this.emit(ins, R("cl"), A);
        return;
      }
      const base = { "+": "add", "-": "sub", "*": "imul", "&": "and", "|": "or", "^": "xor" }[op];
      const ra1 = this.simple(e.a);
      if (rb && rb.m && e.a.k === "id" && e.b.k === "id" && e.a.sym === e.b.sym) { this.expr(e.a); this.emit(base + sfx(sz), A, A); return; }
      // gcc -O0: a + b loads a into %edx and b into %eax; a - b, a * b ... use b straight from memory
      if (op === "+" && rb && rb.m && ra1 && ra1.m) { this.emit("mov" + sfx(sz), ra1, D); this.expr(e.b); this.emit(base + sfx(sz), D, A); return; }
      if (rb) {
        this.expr(e.a);
        if (base === "imul" && rb.i != null) this.emit("imul" + sfx(sz), rb, A, A);
        else this.emit(base + sfx(sz), rb, A);
        return;
      }
      const ra = this.simple(e.a);
      if (ra && ra.m && (op === "+" || op === "*" || op === "&" || op === "|" || op === "^")) { this.expr(e.b); this.emit(base + sfx(sz), ra, A); return; }
      this.expr(e.b); this.emit("pushq", R("rax")); this.expr(e.a); this.emit("popq", R("rdx"));
      this.emit(base + sfx(sz), D, A);
    }
    asg(e) {
      const t = e.a.t;
      const dst = this.simple(e.a);
      if (e.op === "=") {
        const cv = constIntOf(e.b);
        if (dst && dst.m && cv != null && (isInt(t) || isPtr(t))) { this.emit("mov" + sfx(isPtr(t) ? 8 : t.size), I(cv), dst); return; }
        // *p = 42 and p->x = n: gcc -O0 puts the address in %rax first, then stores
        if (!dst && (e.a.k === "deref" || e.a.k === "member") && (isInt(t) || isPtr(t))) {
          const sz = isPtr(t) ? 8 : t.size;
          const rb = this.simple(e.b);
          if (cv != null) { this.addrOf(e.a); this.emit("mov" + sfx(sz), I(cv), M(0, "rax")); return; }
          if (rb && rb.m && e.b.t.size === sz) { this.addrOf(e.a); this.emit("mov" + sfx(sz), rb, R(regOf(sz, 2))); this.emit("mov" + sfx(sz), R(regOf(sz, 2)), M(0, "rax")); return; }
        }
        if (e.a.k === "deref" && e.a.e.k === "padd" && e.a.e.p.k === "decay" && e.a.e.p.e.k === "id" && this.slot.has(e.a.e.p.e.sym) && isInt(t) && [1, 2, 4, 8].includes(e.a.e.esz)) {
          const base = this.slot.get(e.a.e.p.e.sym);
          if (e.b.k === "num") { this.expr(e.a.e.i); if (e.a.e.i.t.size !== 8) this.emit("cltq"); this.emit("mov" + sfx(t.size), I(Number(e.b.v)), M(base, "rbp", "rax", e.a.e.esz)); return; }
          this.expr(e.b); this.emit("movl", R("eax"), R("edx")); this.expr(e.a.e.i); if (e.a.e.i.t.size !== 8) this.emit("cltq");
          this.emit("mov" + sfx(t.size), R(regOf(t.size, 2)), M(base, "rbp", "rax", e.a.e.esz));
          return;
        }
        this.expr(e.b);
        if (dst && dst.m) { this.storeTo(t, dst); return; }
        if (isFlt(t)) { this.emit("movsd", R("xmm0"), M(-8, "rsp")); this.addrOf(e.a); this.emit("movsd", M(-8, "rsp"), R("xmm0")); this.storeTo(t, M(0, "rax")); return; }
        this.emit("pushq", R("rax")); this.addrOf(e.a); this.emit("popq", R("rdx"));
        const sz = isPtr(t) ? 8 : t.size;
        this.emit("mov" + sfx(sz), R(regOf(sz, 2)), M(0, "rax"));
        return;
      }
      const bop = e.op.slice(0, -1);
      const base = { "+": "add", "-": "sub", "&": "and", "|": "or", "^": "xor" }[bop];
      const sz = isPtr(t) ? 8 : t.size;
      if (dst && dst.m && base && isInt(t) && isInt(e.b.t)) {
        if (e.b.k === "num") { this.emit(base + sfx(sz), I(Number(e.b.v)), dst); return; }
        this.expr(e.b); this.emit(base + sfx(sz), R(regOf(sz, 0)), dst); return;
      }
      // general: compute then store
      const fake = { k: "bin", op: bop, a: e.a, b: e.b, t: e.ct || t, ct: e.ct };
      this.bin(fake);
      if (dst && dst.m) this.storeTo(t, dst);
      else { this.emit("pushq", R("rax")); this.addrOf(e.a); this.emit("popq", R("rdx")); this.emit("mov" + sfx(sz), R(regOf(sz, 2)), M(0, "rax")); }
    }
    call(e) {
      let name = e.name;
      let args = e.args;
      // printf("text\n") -> puts("text"), printf("%s\n", s) -> puts(s), printf("x") -> putchar('x')
      if (name === "printf" && e.lib && args[0] && args[0].k === "decay" && args[0].e.k === "str") {
        const f = args[0].e.v;
        if (args.length === 1 && /\n$/.test(f) && f.indexOf("%") < 0 && f.length > 1) { name = "puts"; args = [Object.assign({}, args[0], { e: Object.assign({}, args[0].e, { v: f.slice(0, -1) }) })]; }
        else if (args.length === 1 && f.length === 1 && f !== "%") { name = "putchar"; args = [{ k: "num", v: f.charCodeAt(0), t: T.int }]; }
        else if (args.length === 2 && f === "%s\n") { name = "puts"; args = [args[1]]; }
      }
      if (e.lib && name && LIBM.has(name) && args.length && args.every((a) => a.k === "num")) {
        // GCC folds math on constants at compile time: no call, no need for -lm
        const v = LIBC[name] ? LIBC[name](null, args.map((a) => Number(a.v))) : 0;
        this.emit("movsd", RIP(this.dblLabel(v, 8)), R("xmm0"));
        return;
      }
      if (name) this.calls.add(name);
      const ints = [], flts = [];
      args.forEach((a, i) => { if (isFlt(a.t)) flts.push(i); else ints.push(i); });
      // an argument is "safe" when computing it only touches %rax (or %xmm0): then gcc -O0
      // computes each one, right to left, straight into its register (no push/pop)
      const safe = (a) => !!(this.simple(a) || (a.k === "decay" && a.e.k === "str") || a.k === "num" ||
        (a.k === "deref" && isScalar(a.t) && !isFlt(a.t) && safe(a.e)) ||
        (a.k === "conv" && !isFlt(a.t) && !isFlt(a.e.t) && safe(a.e)) ||
        (a.k === "conv" && isFlt(a.t) && isFlt(a.e.t) && this.simple(a.e)) ||
        (a.k === "member" && a.e.k === "deref" && isScalar(a.t) && !isFlt(a.t) && safe(a.e.e)));
      const complex = args.some((a) => !safe(a));
      const place = (a, i) => {
        const fi = flts.indexOf(i), ii = ints.indexOf(i);
        if (isFlt(a.t)) { this.expr(a); if (fi > 0) this.emit("movapd", R("xmm0"), R("xmm" + fi)); return; }
        const sz = isPtr(a.t) || is64(a.t) || a.k === "decay" ? 8 : 4;
        if (ii >= 6) { this.expr(a); this.emit("pushq", R("rax")); return; }
        const reg = (sz === 8 ? ARGREG[8] : ARGREG[4])[ii];
        if (a.k === "num" && isInt(a.t)) { this.emit(sz === 8 ? "movq" : "movl", I(Number(a.v)), R(reg)); return; }
        if (a.k === "decay" && a.e.k === "str") { this.emit("movl", { i: this.strLabel(a.e.v), sym: true }, R(REG32[REG64.indexOf(ARGREG[8][ii])])); return; }
        this.expr(a);
        this.emit(sz === 8 ? "movq" : "movl", R(sz === 8 ? "rax" : "eax"), R(reg));
      };
      if (!complex) for (let i = args.length - 1; i >= 0; i--) place(args[i], i);
      else {
        for (let i = args.length - 1; i >= 0; i--) { this.expr(args[i]); if (isFlt(args[i].t)) { this.emit("movq", R("xmm0"), R("rax")); } this.emit("pushq", R("rax")); }
        args.forEach((a, i) => {
          const fi = flts.indexOf(i), ii = ints.indexOf(i);
          if (isFlt(a.t)) { this.emit("popq", R("rax")); this.emit("movq", R("rax"), R("xmm" + fi)); }
          else if (ii < 6) this.emit("popq", R(ARGREG[8][ii]));
        });
      }
      const ft = e.callee.t.k === "ptr" ? e.callee.t.to : e.callee.t;
      if ((ft.variadic || !ft.proto) && name !== "puts" && name !== "putchar") this.emit("movl", I(flts.length), R("eax"));
      if (name) this.emit("call", { f: name });
      else { this.expr(e.callee); this.emit("movq", R("rax"), R("rdx")); this.emit("call", { ind: "rdx" }); }
    }
  }
  function hasCall(s) {
    let found = false;
    const visit = (n) => {
      if (!n || found || typeof n !== "object") return;
      if (Array.isArray(n)) { n.forEach(visit); return; }
      if (n.k === "call") { found = true; return; }
      for (const k of ["e", "a", "b", "c", "test", "callee", "i", "p", "body", "items", "init", "step", "args", "vars"]) if (n[k]) visit(n[k]);
      if (n.k === "decl") n.vars.forEach((d) => { if (d.init) visit(d.init.e || (d.init.items ? d.init.items.map((x) => x.init) : null)); });
    };
    visit(s);
    return found;
  }
  function endsInJump(s) { if (!s) return false; if (s.k === "ret" || s.k === "break" || s.k === "cont" || s.k === "goto") return true; if (s.k === "block" && s.items.length) return endsInJump(s.items[s.items.length - 1]); return false; }
  function jcc(op, uns) { return { "==": "je", "!=": "jne", "<": uns ? "jb" : "jl", ">": uns ? "ja" : "jg", "<=": uns ? "jbe" : "jle", ">=": uns ? "jae" : "jge" }[op]; }
  function setcc(op, uns) { return { "==": "sete", "!=": "setne", "<": uns ? "setb" : "setl", ">": uns ? "seta" : "setg", "<=": uns ? "setbe" : "setle", ">=": uns ? "setae" : "setge" }[op]; }

  /* ---- AT&T text (gcc -S) ---- */
  function attOp(o) {
    if (o.r) return "%" + o.r;
    if (o.i != null) return "$" + (o.sym ? o.i : typeof o.i === "bigint" ? o.i.toString() : o.i);
    if (o.m) { const m = o.m; if (m.rip) return (m.sym || "") + (m.d ? (m.d > 0 ? "+" : "") + m.d : "") + "(%rip)"; return (m.d || (!m.b && m.x) ? m.d : "") + "(" + (m.b ? "%" + m.b : "") + (m.x ? ",%" + m.x + "," + (m.s || 1) : "") + ")"; }
    if (o.l) return o.l;
    if (o.f) return o.f;
    if (o.ind) return "*%" + o.ind;
    return "?";
  }
  // where gcc puts and how it aligns a variable: x86-64 gives arrays and structs of 8, 16 or
  // 32 bytes and more that alignment; a const object (or array of const) goes to .rodata
  function dataAlign(t) {
    const al = Math.max(1, alignOf(t));
    if (t.k === "arr" || t.k === "struct") return Math.max(al, t.size >= 32 ? 32 : t.size >= 16 ? 16 : t.size >= 8 ? 8 : 1);
    return al;
  }
  function constType(t) { return !!t && (t.c || (t.k === "arr" && constType(t.of))); }
  // an integer constant (also one converted to another integer or pointer type: int *p = 0)
  function constIntOf(e) {
    if (!e) return null;
    if (e.k === "num" && isInt(e.t)) return Number(e.v);
    if ((e.k === "conv" || e.k === "cast") && e.e && (isInt(e.t) || isPtr(e.t)) && (isInt(e.e.t) || isPtr(e.e.t))) {
      const v = constIntOf(e.e);
      if (v != null && Math.abs(v) < 0x80000000) return Number(constCast(v, T.long, isPtr(e.t) ? T.long : e.t));
    }
    return null;
  }
  function asmText(tu, cg, srcName, opts) {
    const O = opts.O || 0;
    let s = "\t.file\t\"" + baseOf(srcName) + "\"\n\t.text\n";
    let section = ".text";
    const sect = (name, line) => { if (section !== name) { s += line + "\n"; section = name; } };
    // globals
    const dataSyms = tu.globals.filter((g) => !g.extern || g.init);
    const isZero = (g) => !g.init || (g.init.k === "expr" && g.init.e.k === "num" && Number(g.init.e.v) === 0);
    const done = new Set();
    for (const g of dataSyms) {
      if (done.has(g.name) || g.t.k === "err") continue; done.add(g.name);
      const name = g.uniq ? g.name + "." + 0 : g.name;
      const zero = isZero(g) && g.init == null || (isZero(g) && g.init);
      const al = dataAlign(g.t);
      // a static with no initializer is a local common symbol (gcc puts it in .bss through .comm)
      if (g.isStatic && zero) { s += "\t.local\t" + name + "\n\t.comm\t" + name + "," + g.t.size + "," + al + "\n"; continue; }
      if (!g.isStatic) s += "\t.globl\t" + name + "\n";
      if (zero) sect(".bss", "\t.bss");
      else if (constType(g.t)) sect(".rodata", "\t.section\t.rodata");
      else sect(".data", "\t.data");
      if (al > 1) s += "\t.align " + al + "\n";
      s += "\t.type\t" + name + ", @object\n\t.size\t" + name + ", " + g.t.size + "\n" + name + ":\n";
      s += zero ? "\t.zero\t" + g.t.size + "\n" : dataDirectives(g.t, g.init, cg);
    }
    cg.funcs.forEach((f, idx) => {
      const ro = cg.ro.filter((r) => r.fnIndex === idx);
      if (ro.length) {
        s += O > 0 ? "\t.section\t.rodata.str1.1,\"aMS\",@progbits,1\n" : "\t.section\t.rodata\n";
        section = ".rodata";
        for (const r of ro) s += r.label + ":\n\t.string\t\"" + cEscape(r.s) + "\"\n";
      }
      if (O > 0 && f.name === "main") { s += "\t.section\t.text.startup,\"ax\",@progbits\n"; section = ".text.startup"; }
      else sect(".text", "\t.text");
      if (O > 0) s += "\t.p2align 4\n";
      if (!f.isStatic) s += "\t.globl\t" + f.name + "\n";
      s += "\t.type\t" + f.name + ", @function\n" + f.name + ":\n.LFB" + idx + ":\n\t.cfi_startproc\n";
      for (const ins of f.code) {
        if (ins.label) { s += ins.label + ":\n"; continue; }
        s += "\t" + ins.op + (ins.ops.length ? "\t" + ins.ops.map(attOp).join(", ") : "") + "\n";
        if (ins.cfi) for (const c of ins.cfi) s += "\t" + c + "\n";
      }
      s += "\t.cfi_endproc\n.LFE" + idx + ":\n\t.size\t" + f.name + ", .-" + f.name + "\n";
    });
    if (cg.consts.length) {
      s += "\t.section\t.rodata\n";
      for (const c of cg.consts) s += "\t.align " + (c.sz === 4 ? 4 : 8) + "\n" + c.label + ":\n" + c.words.map((w) => "\t.long\t" + w + "\n").join("");
    }
    s += "\t.ident\t\"GCC: (GNU) " + GCC_FULL + "\"\n\t.section\t.note.GNU-stack,\"\",@progbits\n";
    return s;
  }
  function dataDirectives(t, init, cg) {
    if (!init) return "\t.zero\t" + t.size + "\n";
    if (init.k === "str") return "\t.string\t\"" + cEscape(init.v) + "\"\n" + (t.n && t.n > init.v.length + 1 ? "\t.zero\t" + (t.n - init.v.length - 1) + "\n" : "");
    if (init.k === "list") {
      let s = "";
      let pos = 0;
      const items = init.items.slice().sort((a, b) => a.idx - b.idx);
      for (const it of items) {
        const off = t.k === "arr" ? it.idx * t.of.size : (t.fields[it.idx] ? t.fields[it.idx].off : 0);
        if (off > pos) s += "\t.zero\t" + (off - pos) + "\n";
        s += dataDirectives(it.t, it.init, cg);
        pos = off + it.t.size;
      }
      if (t.size > pos) s += "\t.zero\t" + (t.size - pos) + "\n";
      return s;
    }
    const e = init.e;
    if (e.k === "num") {
      if (isFlt(t)) { const b = new DataView(new ArrayBuffer(8)); if (t.size === 4) { b.setFloat32(0, Number(e.v), true); return "\t.long\t" + b.getInt32(0, true) + "\n"; } b.setFloat64(0, Number(e.v), true); return "\t.long\t" + b.getInt32(0, true) + "\n\t.long\t" + b.getInt32(4, true) + "\n"; }
      const d = { 1: ".byte", 2: ".value", 4: ".long", 8: ".quad" }[t.size] || ".long";
      return "\t" + d + "\t" + e.v.toString() + "\n";
    }
    if (e.k === "decay" && e.e.k === "str") return "\t.quad\t" + cg.strLabel(e.e.v) + "\n";
    return "\t.zero\t" + t.size + "\n";
  }

  /* ---- machine code (for objdump, sizes, addresses) ---- */
  const ALU = { add: [0x01, 0x03, 0], or: [0x09, 0x0b, 1], and: [0x21, 0x23, 4], sub: [0x29, 0x2b, 5], xor: [0x31, 0x33, 6], cmp: [0x39, 0x3b, 7], mov: [0x89, 0x8b, null], test: [0x85, 0x85, null] };
  const JCC = { jo: 0, jno: 1, jb: 2, jae: 3, je: 4, jne: 5, jbe: 6, ja: 7, js: 8, jns: 9, jl: 0xc, jge: 0xd, jle: 0xe, jg: 0xf };
  const SETCC = { sete: 0x94, setne: 0x95, setl: 0x9c, setge: 0x9d, setle: 0x9e, setg: 0x9f, setb: 0x92, setae: 0x93, setbe: 0x96, seta: 0x97 };
  function splitOp(op) {
    // "movl" -> ["mov", 4]; "movzbl" stays; "cltq" stays
    if (/^(movz|movs)(b|w)(l|q)$/.test(op) || /^(cltq|cltd|cqto|cwtl|leave|ret|nop|movsd|movss|movapd|pxor|xorpd|ucomisd|comisd)$/.test(op) || /^(add|sub|mul|div)(sd|ss)$/.test(op) || /^cvt/.test(op) || /^(j|set|call)/.test(op)) return [op, 0];
    if (op === "movabsq") return ["movabs", 8];
    if (op === "movslq") return ["movslq", 8];
    const m = /^(.*?)([bwlq])$/.exec(op);
    if (m && /^(mov|add|sub|and|or|xor|cmp|test|imul|lea|push|pop|neg|not|idiv|div|sal|sar|shr|shl|inc|dec)$/.test(m[1])) return [m[1], { b: 1, w: 2, l: 4, q: 8 }[m[2]]];
    return [op, 0];
  }
  class Enc {
    constructor() { this.b = []; this.relocs = []; }
    byte(...x) { for (const v of x) this.b.push(v & 255); }
    imm(v, n) { let x = BigInt.asUintN(n * 8, BigInt(v)); for (let i = 0; i < n; i++) { this.b.push(Number(x & 255n)); x >>= 8n; } }
    // REX + opcode + ModRM(+SIB+disp) for reg field `reg` and r/m operand `rm`
    modrm(opcode, reg, rm, w, pre) {
      let rex = w ? 8 : 0;
      if (reg >= 8) rex |= 4;
      let mod, rmv, sib = null, disp = null, dispN = 0;
      if (rm.r) {
        const ri = regInfo(rm.r).n;
        if (ri >= 8) rex |= 1;
        mod = 3; rmv = ri & 7;
        if (rm.r8rex && ri >= 4 && ri < 8) rex |= 0x40;
      } else {
        const m = rm.m;
        if (m.rip) { mod = 0; rmv = 5; disp = m.d || 0; dispN = 4; if (m.sym) this.reloc = { sym: m.sym, at: -1, kind: "pc32", add: m.d || 0 }; }
        else if (m.x) {
          const xi = regInfo(m.x).n; if (xi >= 8) rex |= 2;
          const sc = { 1: 0, 2: 1, 4: 2, 8: 3 }[m.s || 1];
          if (!m.b) { mod = 0; rmv = 4; sib = (sc << 6) | ((xi & 7) << 3) | 5; disp = m.d || 0; dispN = 4; }
          else { const bi = regInfo(m.b).n; if (bi >= 8) rex |= 1; rmv = 4; sib = (sc << 6) | ((xi & 7) << 3) | (bi & 7); if (!m.d && (bi & 7) !== 5) mod = 0; else if (m.d >= -128 && m.d <= 127) { mod = 1; disp = m.d; dispN = 1; } else { mod = 2; disp = m.d; dispN = 4; } }
        } else {
          const bi = regInfo(m.b).n; if (bi >= 8) rex |= 1;
          rmv = bi & 7;
          if (!m.d && (bi & 7) !== 5) mod = 0; else if (m.d >= -128 && m.d <= 127) { mod = 1; disp = m.d; dispN = 1; } else { mod = 2; disp = m.d; dispN = 4; }
          if ((bi & 7) === 4) sib = 0x24;
        }
      }
      if (pre) this.byte(...pre);
      if (rex) this.byte(0x40 | rex);
      this.byte(...[].concat(opcode));
      this.byte((mod << 6) | ((reg & 7) << 3) | rmv);
      if (sib != null) this.byte(sib);
      if (this.reloc && this.reloc.at === -1) { this.reloc.at = this.b.length; this.relocs.push(this.reloc); }
      this.reloc = null;
      if (dispN) this.imm(disp, dispN);
    }
  }
  function encode(ins) {
    const e = new Enc();
    const op = ins.op, o = ins.ops;
    const [base, sz] = splitOp(op);
    const w = sz === 8;
    const pre16 = sz === 2 ? [0x66] : null;
    const reg = (x) => regInfo(x.r).n;
    switch (true) {
      case op === "pushq": { const n = reg(o[0]); if (n >= 8) e.byte(0x41); e.byte(0x50 + (n & 7)); break; }
      case op === "popq": { const n = reg(o[0]); if (n >= 8) e.byte(0x41); e.byte(0x58 + (n & 7)); break; }
      case op === "leave": e.byte(0xc9); break;
      case op === "ret": e.byte(0xc3); break;
      case op === "nop": e.byte(0x90); break;
      case op === "cltq": e.byte(0x48, 0x98); break;
      case op === "cltd": e.byte(0x99); break;
      case op === "cqto": e.byte(0x48, 0x99); break;
      case op === "call": if (o[0].ind) e.modrm(0xff, 2, R(o[0].ind), false); else { e.byte(0xe8); e.relocs.push({ sym: o[0].f, at: e.b.length, kind: "call" }); e.imm(0, 4); } break;
      case op === "jmp": e.byte(0xe9); e.relocs.push({ sym: o[0].l, at: e.b.length, kind: "jmp" }); e.imm(0, 4); e.jmp = true; break;
      case JCC[op] != null: e.byte(0x0f, 0x80 + JCC[op]); e.relocs.push({ sym: o[0].l, at: e.b.length, kind: "jmp" }); e.imm(0, 4); e.jmp = true; break;
      case SETCC[op] != null: e.modrm([0x0f, SETCC[op]], 0, Object.assign({ r8rex: true }, o[0]), false); break;
      case /^(movz|movs)(b|w)(l|q)$/.test(op): { const opc = op[3] === "z" ? (op[4] === "b" ? 0xb6 : 0xb7) : (op[4] === "b" ? 0xbe : 0xbf); e.modrm([0x0f, opc], reg(o[1]), o[0].r ? Object.assign({ r8rex: true }, o[0]) : o[0], op[5] === "q"); break; }
      case op === "movslq": e.modrm(0x63, reg(o[1]), o[0], true); break;
      case op === "movabsq": { const n = reg(o[1]); e.byte(0x48 | (n >= 8 ? 1 : 0), 0xb8 + (n & 7)); e.imm(o[0].i, 8); break; }
      case base === "lea": e.modrm(0x8d, reg(o[1]), o[0], w); break;
      case base === "imul": {
        if (o.length === 3) { const v = Number(o[0].i); if (v >= -128 && v <= 127) { e.modrm(0x6b, reg(o[2]), o[1], w, pre16); e.imm(v, 1); } else { e.modrm(0x69, reg(o[2]), o[1], w, pre16); e.imm(v, 4); } }
        else e.modrm([0x0f, 0xaf], reg(o[1]), o[0], w, pre16);
        break;
      }
      case /^(neg|not|idiv|div)$/.test(base): e.modrm(sz === 1 ? 0xf6 : 0xf7, { neg: 3, not: 2, idiv: 7, div: 6 }[base], o[0], w, pre16); break;
      case /^(sal|sar|shr|shl)$/.test(base): {
        const ext = { sal: 4, shl: 4, sar: 7, shr: 5 }[base];
        if (o[0].r === "cl") e.modrm(0xd3, ext, o[1], w, pre16);
        else if (Number(o[0].i) === 1) e.modrm(0xd1, ext, o[1], w, pre16);
        else { e.modrm(0xc1, ext, o[1], w, pre16); e.imm(o[0].i, 1); }
        break;
      }
      case ALU[base] != null: {
        const [mr, rm, ext] = ALU[base];
        const b8 = sz === 1 ? -1 : 0;
        if (o[0].i != null) {
          // immediate source
          if (base === "mov") {
            if (o[1].r) { const n = reg(o[1]); if (w) { e.modrm(0xc7, 0, o[1], true); } else { if (n >= 8) e.byte(0x41); if (pre16) e.byte(0x66); e.byte((sz === 1 ? 0xb0 : 0xb8) + (n & 7)); } }
            else e.modrm(sz === 1 ? 0xc6 : 0xc7, 0, o[1], w, pre16);
            if (o[0].sym) { e.relocs.push({ sym: o[0].i, at: e.b.length, kind: "abs32" }); e.imm(0, 4); }
            else e.imm(o[0].i, sz === 1 ? 1 : sz === 2 ? 2 : 4);
          } else if (base === "test") { e.modrm(sz === 1 ? 0xf6 : 0xf7, 0, o[1], w, pre16); e.imm(o[0].i, sz === 1 ? 1 : 4); }
          else {
            const v = Number(o[0].i);
            if (sz === 1) { e.modrm(0x80, ext, o[1], false); e.imm(v, 1); }
            else if (v >= -128 && v <= 127) { e.modrm(0x83, ext, o[1], w, pre16); e.imm(v, 1); }
            else if (o[1].r && reg(o[1]) === 0) { if (w) e.byte(0x48); if (pre16) e.byte(0x66); e.byte(mr + 4); e.imm(v, 4); }
            else { e.modrm(0x81, ext, o[1], w, pre16); e.imm(v, 4); }
          }
          void b8;
          break;
        }
        if (o[0].r && !o[1].r) { e.modrm(sz === 1 ? mr - 1 : mr, reg(o[0]), o[1], w, pre16); break; }    // reg -> mem
        if (!o[0].r && o[1].r) { e.modrm(sz === 1 ? rm - 1 : rm, reg(o[1]), o[0], w, pre16); break; }    // mem -> reg
        e.modrm(sz === 1 ? mr - 1 : mr, reg(o[0]), o[1], w, pre16);    // reg -> reg
        break;
      }
      case /^(movsd|movss)$/.test(op): {
        const p = op === "movsd" ? 0xf2 : 0xf3;
        if (o[1].r && regInfo(o[1].r).x) e.modrm([0x0f, 0x10], reg(o[1]), o[0], false, [p]);
        else e.modrm([0x0f, 0x11], reg(o[0]), o[1], false, [p]);
        break;
      }
      case op === "movapd": e.modrm([0x0f, 0x28], reg(o[1]), o[0], false, [0x66]); break;
      case op === "pxor": e.modrm([0x0f, 0xef], reg(o[1]), o[0], false, [0x66]); break;
      case op === "xorpd": e.modrm([0x0f, 0x57], reg(o[1]), o[0], false, [0x66]); break;
      case op === "ucomisd" || op === "comisd": e.modrm([0x0f, op === "ucomisd" ? 0x2e : 0x2f], reg(o[1]), o[0], false, [0x66]); break;
      case /^(add|sub|mul|div)(sd|ss)$/.test(op): e.modrm([0x0f, { add: 0x58, mul: 0x59, sub: 0x5c, div: 0x5e }[op.slice(0, 3)]], reg(o[1]), o[0], false, [op.endsWith("sd") ? 0xf2 : 0xf3]); break;
      case /^cvtsi2(sd|ss)(l|q)$/.test(op): e.modrm([0x0f, 0x2a], reg(o[1]), o[0], op.endsWith("q"), [op[6] === "d" ? 0xf2 : 0xf3]); break;
      case /^cvtt(sd|ss)2si(l|q)?$/.test(op): e.modrm([0x0f, 0x2c], reg(o[1]), o[0], op.endsWith("q"), [op[5] === "d" ? 0xf2 : 0xf3]); break;
      case op === "cvtsd2ss" || op === "cvtss2sd": e.modrm([0x0f, 0x5a], reg(o[1]), o[0], false, [op === "cvtsd2ss" ? 0xf2 : 0xf3]); break;
      default: e.byte(0x90);
    }
    // movq between xmm and general registers
    if (op === "movq" && o[0].r && o[1].r && (regInfo(o[0].r).x || regInfo(o[1].r).x)) {
      const e2 = new Enc();
      if (regInfo(o[1].r).x) e2.modrm([0x0f, 0x6e], reg(o[1]), o[0], true, [0x66]);
      else e2.modrm([0x0f, 0x7e], reg(o[0]), o[1], true, [0x66]);
      return e2;
    }
    return e;
  }
  // Assemble one function: returns {bytes, insns:[{off, bytes, ins}], labels, relocs, lines:[{off,line}]}
  function assemble(code) {
    const items = code.map((c) => (c.label ? c : Object.assign({ enc: encode(c) }, c)));
    // jump relaxation: start short, grow when needed
    const short = new Map();
    for (const it of items) if (it.enc && it.enc.jmp) short.set(it, true);
    let layout;
    for (let pass = 0; pass < 6; pass++) {
      let off = 0; const labels = new Map();
      for (const it of items) { if (it.label) { labels.set(it.label, off); continue; } it.off = off; off += it.enc.jmp && short.get(it) ? 2 : it.enc.b.length; }
      let changed = false;
      for (const it of items) if (it.enc && it.enc.jmp && short.get(it)) {
        const tgt = labels.get(it.ops[0].l);
        if (tgt == null) continue;
        const d = tgt - (it.off + 2);
        if (d < -128 || d > 127) { short.set(it, false); changed = true; }
      }
      layout = { labels, size: off };
      if (!changed) break;
    }
    const out = []; const relocs = []; const lines = [];
    let all = [];
    for (const it of items) {
      if (it.label) continue;
      let bytes = it.enc.b.slice();
      if (it.enc.jmp) {
        const tgt = layout.labels.get(it.ops[0].l);
        const isJmp = it.op === "jmp";
        if (short.get(it)) { bytes = [isJmp ? 0xeb : 0x70 + JCC[it.op], 0]; bytes[1] = ((tgt == null ? 0 : tgt - (it.off + 2)) & 255); }
        else { const d = tgt == null ? 0 : tgt - (it.off + bytes.length); const k = isJmp ? 1 : 2; for (let i = 0; i < 4; i++) bytes[k + i] = (d >> (8 * i)) & 255; }
        it.target = tgt;
      }
      for (const r of it.enc.relocs) if (r.kind !== "jmp") relocs.push(Object.assign({}, r, { off: it.off + r.at, end: it.off + bytes.length }));
      if (!lines.length || lines[lines.length - 1].line !== it.line) lines.push({ off: it.off, line: it.line });
      out.push({ off: it.off, bytes, ins: it });
      all = all.concat(bytes);
    }
    return { bytes: all, insns: out, labels: layout.labels, relocs, lines, size: all.length };
  }

  /* ---------------------------------------------------------------- */
  /* Object files, executables, archives                                */
  /* ---------------------------------------------------------------- */
  const END = "\x00GNUSH-END\x00";
  function elfHeader(type, opts) {
    opts = opts || {};
    const exec = type !== 1;
    let h = "\x7fELF\x02\x01\x01\x00" + "\0".repeat(8);
    h += le(type, 2) + le(0x3e, 2) + le(1, 4);
    h += le(opts.entry || 0, 8) + le(exec ? 64 : 0, 8) + le(opts.shoff || 0, 8);
    h += le(0, 4) + le(64, 2) + le(exec ? 56 : 0, 2) + le(exec ? 13 : 0, 2) + le(64, 2) + le(opts.shnum || 0, 2) + le(opts.shstrndx || 0, 2);
    return h;
  }
  function packElf(payload, type, size, hdr) {
    const json = JSON.stringify(payload);
    let body = elfHeader(type, hdr) + MARK + G.utf8ToBytes(json) + END;
    if (body.length < size) body += "\0".repeat(size - body.length);
    return body;
  }
  function readPayload(data) {
    if (!data || data.charCodeAt(0) !== 0x7f || data.slice(1, 4) !== "ELF") return null;
    const a = data.indexOf(MARK); if (a < 0) return null;
    const b = data.indexOf(END, a); if (b < 0) return null;
    try { return JSON.parse(G.bytesToUtf8(data.slice(a + MARK.length, b))); } catch (e) { return null; }
  }
  // the hidden link between gcc -S output and the source it came from (so `as` can rebuild an object)
  const ASM_CACHE = new Map();
  function asmKey(s) { return s.replace(/\s+/g, " ").trim(); }

  // Compile one C file to an analysis record (parser + codegen), from preprocessed text.
  const ANALYSIS = new Map();
  function analyze(obj) {
    const key = JSON.stringify([obj.pp, obj.std, obj.O, obj.cxx]);
    if (ANALYSIS.has(key)) return ANALYSIS.get(key);
    const diag = new Diag({}, { w: true });
    const toks = clex(obj.pp, { cxx: obj.cxx });
    const p = new Parser(toks, diag, { W: { default: new Set() }, mainFile: obj.src, c89: /^(c89|c90|gnu89|gnu90|ansi|iso9899:1990)$/.test(obj.std || ""), preC23: /^(c99|c11|c17|c18|gnu99|gnu11|gnu17|gnu18)$/.test(obj.std || ""), cxx: !!obj.cxx, iostream: !!obj.cxx && /^# \d+ "[^"]*\/iostream" 1/m.test(obj.pp) });
    if (obj.cxx) cxxPrelude(p);
    try { p.parse(); } catch (e) { if (!(e instanceof CError)) throw e; }
    const cg = new CodeGen(p, { O: obj.O }).gen();
    const funcs = cg.funcs.map((f) => Object.assign(f, assemble(f.code)));
    // text layout inside the object
    let off = 0;
    for (const f of funcs) { if (obj.O > 0) off = Math.ceil(off / 16) * 16; f.off = off; off += f.size; }
    const roSize = cg.ro.reduce((n, r) => n + r.s.length + 1, 0) + cg.consts.reduce((n, c) => n + c.words.length * 4, 0);
    const defined = new Set(funcs.filter((f) => !f.isStatic).map((f) => f.name));
    const local = new Set(funcs.map((f) => f.name));
    const undef = [];
    for (const f of funcs) for (const r of f.relocs) if (r.kind === "call" && !local.has(r.sym) && !undef.includes(r.sym)) undef.push(r.sym);
    for (const g of p.globals) if (g.extern && !g.init && g.read !== false && !undef.includes(g.name) && !/^__/.test(g.name)) { if (g.read || g.set || g.addr) undef.push(g.name); }
    const data = [];
    for (const g of p.globals) {
      if ((g.extern && !g.init) || g.t.k === "err") continue;
      if (data.some((d) => d.name === (g.uniq || g.name))) continue;
      const zero = !g.init || (g.init.k === "expr" && g.init.e.k === "num" && Number(g.init.e.v) === 0);
      data.push({ name: g.uniq ? g.name + ".0" : g.name, size: g.t.size, kind: zero ? "B" : constType(g.t) ? "R" : "D", isStatic: !!g.isStatic, align: dataAlign(g.t), local: !!g.uniq, comm: !!g.isStatic && zero });
    }
    const res = { p, cg, funcs, textSize: off, roSize, defined, undef, data, src: obj.src };
    if (ANALYSIS.size > 40) ANALYSIS.delete(ANALYSIS.keys().next().value);
    ANALYSIS.set(key, res);
    return res;
  }
  function objFileSize(a) {
    return 1000 + a.textSize + a.roSize + a.funcs.length * 72 + a.undef.length * 40 + a.data.length * 30 + (a.funcs.length ? 96 : 0);
  }

  /* ---- executable layout (addresses the way ld lays out a small non-PIE program) ---- */
  const CRT = [["_start", 0x30, "T"], ["_dl_relocate_static_pie", 0x10, "T"], ["_dl_relocate_static_pie_ifunc", 0x10, "T"], ["deregister_tm_clones", 0x30, "t"],
    ["register_tm_clones", 0x40, "t"], ["__do_global_dtors_aux", 0x30, "t"], ["frame_dummy", 0x6, "t"]];
  const GLIBC_VER = { __libc_start_main: "GLIBC_2.34", __isoc23_scanf: "GLIBC_2.38", __isoc23_sscanf: "GLIBC_2.38", __isoc23_fscanf: "GLIBC_2.38", __isoc23_strtol: "GLIBC_2.38", __isoc23_strtoul: "GLIBC_2.38", __assert_fail: "GLIBC_2.2.5" };
  function linkName(n, std) {
    if (/^(scanf|sscanf|fscanf|strtol|strtoul)$/.test(n) && !/^(c89|c90|gnu89|gnu90|ansi|c99|c11|c17|c18|gnu99|gnu11|gnu17|gnu18)$/.test(std || "")) return "__isoc23_" + n;
    return n;
  }
  const LAYOUTS = new WeakMap();
  function layoutExec(ex) {
    if (LAYOUTS.has(ex)) return LAYOUTS.get(ex);
    const objs = ex.objs.map((o) => ({ o, a: o.asm ? null : analyze(o) }));
    const imports = [];
    const definedAll = new Set();
    for (const { a } of objs) if (a) for (const n of a.defined) definedAll.add(n);
    for (const { o, a } of objs) if (a) for (const u of a.undef) { const ln = linkName(u, o.std); if (!definedAll.has(u) && !imports.includes(ln) && !(ex.dynSyms || []).includes(u)) imports.push(ln); }
    for (const s of ex.dynSyms || []) void s;
    const n = Math.max(1, imports.length);
    const plt = 0x401020;
    // no imported functions: no .plt at all, .text starts right after .init
    const text = imports.length ? Math.ceil((plt + 16 * (n + 1)) / 16) * 16 : plt;
    const syms = [];   // {name, addr, size, kind}
    let pc = text;
    for (const [name, size, kind] of CRT) { syms.push({ name, addr: pc, size, kind, crt: true }); pc += size; }
    const fnAt = new Map();
    const funcs = [];
    const O = ex.O || 0;
    for (const { o, a } of objs) {
      if (!a) continue;
      for (const f of a.funcs) {
        if (O > 0) pc = Math.ceil(pc / 16) * 16;
        const ent = { name: f.name, addr: pc, size: f.size, kind: f.isStatic ? "t" : "T", f, obj: o, a };
        syms.push(ent); funcs.push(ent);
        if (!f.isStatic || !fnAt.has(f.name)) fnAt.set(f.name, pc);
        pc += f.size;
      }
    }
    const textEnd = pc;
    const fini = Math.ceil(textEnd / 4) * 4;
    const ro0 = 0x4004a8 + 0x18 * (n - 1);
    let ro = ro0 + 0x10;
    const roAt = new Map();
    for (const { a } of objs) {
      if (!a) continue;
      for (const r of a.cg.ro) { roAt.set(a.src + "\0" + r.label, ro); ro += r.s.length + 1; }
      for (const c of a.cg.consts) { ro = Math.ceil(ro / 8) * 8; roAt.set(a.src + "\0" + c.label, ro); ro += c.words.length * 4; }
    }
    const roEnd = ro;
    let data = 0x403008 + 8 * (n - 1);
    const dataStart = data;
    data += 4;
    const dataSyms = [];
    for (const { a } of objs) if (a) for (const d of a.data.filter((x) => x.kind === "D")) { data = Math.ceil(data / d.align) * d.align; dataSyms.push(Object.assign({ addr: data }, d)); data += d.size; }
    const edata = data;
    let bss = edata;
    const completed = bss; bss += 4;
    for (const { a } of objs) if (a) for (const d of a.data.filter((x) => x.kind === "B")) { bss = Math.ceil(bss / d.align) * d.align; dataSyms.push(Object.assign({ addr: bss }, d)); bss += d.size; }
    for (const { a } of objs) if (a) for (const d of a.data.filter((x) => x.kind === "R")) { ro = Math.ceil(ro / d.align) * d.align; dataSyms.push(Object.assign({ addr: ro }, d)); ro += d.size; }
    const end = Math.ceil(Math.max(bss, edata + 4) / 8) * 8;
    const userText = funcs.reduce((s, f) => s + f.size, 0);
    const userRo = roEnd - ro0 - 0x10 + (ro - roEnd);
    const userData = edata - dataStart - 4, userBss = bss - completed - 4;
    const L = { imports, plt, text, textEnd, fini, ro0, roEnd, roAt, syms, funcs, fnAt, dataSyms, dataStart, edata, completed, end, n,
      sizes: { text: 940 + userText + userRo + 32 * funcs.length + 24 + 48 + 73 * (n - 1), data: 532 + userData + 8 * (n - 1), bss: 4 + userBss },
      fileSize: 12608 + (userText - 89) + (userRo - 12) + 48 * (funcs.length - 2) + 64 * (n - 1) + userData + dataSyms.length * 32 + (ex.g ? 2600 + userText * 6 : 0) - (ex.stripped ? 6400 : 0) };
    L.entry = text;
    L.mainAddr = fnAt.get("main") || 0;
    LAYOUTS.set(ex, L);
    return L;
  }
  function addrToLine(ex, addr) {
    const L = layoutExec(ex);
    for (const f of L.funcs) {
      if (addr >= f.addr && addr < f.addr + f.size) {
        const off = addr - f.addr;
        let line = null;
        for (const l of f.f.lines) if (l.off <= off) line = l.line;
        return { fn: f.name, file: f.obj.src, line, off };
      }
    }
    return null;
  }
  function lineToAddr(ex, file, line) {
    const L = layoutExec(ex);
    let best = null;
    for (const f of L.funcs) {
      if (file && baseOf(f.obj.src) !== baseOf(file)) continue;
      for (const l of f.f.lines) if (l.line >= line && (!best || l.line < best.line || (l.line === best.line && f.addr + l.off < best.addr))) best = { addr: f.addr + l.off, line: l.line, fn: f.name, file: f.obj.src };
    }
    return best;
  }
  // the address after the prologue of a function (where gdb puts a breakpoint)
  function fnBreakAddr(ex, name) {
    const L = layoutExec(ex);
    const f = L.funcs.find((x) => x.name === name);
    if (!f) return null;
    const ls = f.f.lines;
    const second = ls.find((l) => l.line !== ls[0].line) || ls[0];
    return { addr: f.addr + second.off, line: second.line, file: f.obj.src, fn: name };
  }

  /* ---- ar archives (the real format) ---- */
  function arParse(data) {
    if (!data || !data.startsWith("!<arch>\n")) return null;
    const members = [];
    let p = 8, names = "";
    while (p + 60 <= data.length) {
      const h = data.slice(p, p + 60);
      let name = h.slice(0, 16).trim();
      const mtime = parseInt(h.slice(16, 28), 10) || 0;
      const uid = parseInt(h.slice(28, 34), 10) || 0, gid = parseInt(h.slice(34, 40), 10) || 0;
      const mode = parseInt(h.slice(40, 48), 8) || 0o644;
      const size = parseInt(h.slice(48, 58), 10) || 0;
      const body = data.slice(p + 60, p + 60 + size);
      p += 60 + size + (size % 2);
      if (name === "/" || name === "/SYM64/") { members.symtab = body; continue; }
      if (name === "//") { names = body; continue; }
      if (/^\/\d+$/.test(name)) { const k = +name.slice(1); name = names.slice(k, names.indexOf("/\n", k)); }
      else name = name.replace(/\/$/, "");
      members.push({ name, mtime, uid, gid, mode, size, data: body });
    }
    return members;
  }
  function arBuild(members, withIndex) {
    let out = "!<arch>\n";
    const hdr = (name, m, size) => rpad(name, 16) + rpad(String(m.mtime || 0), 12) + rpad(String(m.uid || 0), 6) + rpad(String(m.gid || 0), 6) + rpad((m.mode || 0o644).toString(8), 8) + rpad(String(size), 10) + "`\n";
    if (withIndex) {
      const syms = [];
      members.forEach((m, i) => { const p = readPayload(m.data); if (p && p.kind === "rel" && !p.asm) { const a = analyze(p); for (const n of a.defined) syms.push([n, i]); for (const d of a.data) if (!d.isStatic) syms.push([d.name, i]); } });
      // offsets are filled with plausible values (big-endian 32-bit), names follow
      let body = le(0, 0);
      const cnt = syms.length;
      body = String.fromCharCode((cnt >>> 24) & 255, (cnt >>> 16) & 255, (cnt >>> 8) & 255, cnt & 255);
      for (const [, i] of syms) { const off = 8 + 60 + i * 60; body += String.fromCharCode((off >>> 24) & 255, (off >>> 16) & 255, (off >>> 8) & 255, off & 255); }
      body += syms.map((s) => s[0] + "\0").join("");
      out += hdr("/", { mtime: 0 }, body.length) + body + (body.length % 2 ? "\n" : "");
    }
    for (const m of members) {
      out += hdr(m.name + "/", m, m.data.length) + m.data + (m.data.length % 2 ? "\n" : "");
    }
    return out;
  }

  /* ---------------------------------------------------------------- */
  /* gcc / cc / g++ / c++ / cpp / as / ld                               */
  /* ---------------------------------------------------------------- */
  function hashName(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"; let o = ""; for (let i = 0; i < 6; i++) { o += A[(h >>> 0) % 62]; h = Math.imul(h ^ (h >>> 13), 2654435761); } return o; }
  const WALL = ["format", "format-extra-args", "unused-variable", "unused-but-set-variable", "unused-value", "return-type", "parentheses", "uninitialized", "char-subscripts", "implicit-function-declaration", "misleading-indentation", "unused-function"];
  const WDEF = ["builtin-declaration-mismatch", "div-by-zero", "int-conversion", "incompatible-pointer-types", "discarded-qualifiers", "default", "excess-initializers", "implicit-int", "return-mismatch", "overflow", "cpp", "implicit-function-declaration", "array-bounds", "stringop-overflow"];
  function parseGccArgs(ctx, args, cxx) {
    const o = { files: [], E: false, S: false, c: false, out: null, defines: [], inc: [], libdirs: [], libs: [], O: 0, g: false, std: cxx ? "gnu++20" : "gnu23", W: {}, Wall: false, Wextra: false, Werror: false, w: false, v: false, P: false, M: null, MF: null, MT: null, shared: false, staticLink: false, syntax: false, lang: null, saveTemps: false, pedantic: false, pie: false, order: [] };
    let lang = null;
    for (let i = 0; i < args.length; i++) {
      const a = args[i];
      const MISSING = { "-o": "missing filename after", "-MF": "missing filename after", "-MT": "missing makefile target after", "-MQ": "missing makefile target after", "-include": "missing filename after", "-I": "missing path after", "-iquote": "missing path after", "-isystem": "missing path after", "-D": "macro name missing after", "-U": "macro name missing after" };
      const val = (flag) => { if (a.length > flag.length) return a.slice(flag.length); i++; if (i >= args.length) { if (!o.err) o.err = (MISSING[flag] || "missing argument to") + " " + q(flag); return ""; } return args[i]; };
      if (a === "-") { o.files.push({ path: "-", lang: lang || "c" }); continue; }
      if (a[0] !== "-" || a === "-") { o.files.push({ path: a, lang }); o.order.push({ file: a }); continue; }
      if (a === "-E") o.E = true;
      else if (a === "-S") o.S = true;
      else if (a === "-c") o.c = true;
      else if (a.startsWith("-o")) o.out = val("-o");
      else if (a.startsWith("-D")) o.defines.push(["D", val("-D")]);
      else if (a.startsWith("-U")) o.defines.push(["U", val("-U")]);
      else if (a.startsWith("-I")) o.inc.push(val("-I"));
      else if (a.startsWith("-iquote")) o.inc.push(val("-iquote"));
      else if (a.startsWith("-isystem")) o.inc.push(val("-isystem"));
      else if (a.startsWith("-L")) o.libdirs.push(val("-L"));
      else if (a.startsWith("-l")) { const l = val("-l"); o.libs.push(l); o.order.push({ lib: l }); }
      else if (/^-O([0-3sgz]|fast)?$/.test(a)) o.O = a === "-O0" ? 0 : a === "-O" || a === "-O1" || a === "-Og" ? 1 : a === "-Os" || a === "-Oz" ? 2 : a === "-O3" || a === "-Ofast" ? 3 : 2;
      else if (/^-g/.test(a)) o.g = !/^-g0$/.test(a);
      else if (a.startsWith("-std=")) o.std = a.slice(5);
      else if (a === "-ansi") o.std = cxx ? "c++98" : "c90";
      else if (a === "-Wall") o.Wall = true;
      else if (a === "-Wextra" || a === "-W") o.Wextra = true;
      else if (a === "-Werror") o.Werror = true;
      else if (a.startsWith("-Werror=")) { o.W[a.slice(8)] = true; (o.werrorList = o.werrorList || []).push(a.slice(8)); }
      else if (a.startsWith("-Wno-")) o.W[a.slice(5).replace(/=.*/, "")] = false;
      else if (a.startsWith("-Wl,") || a.startsWith("-Wa,") || a.startsWith("-Wp,")) { if (a.startsWith("-Wl,")) for (const x of a.slice(4).split(",")) { if (o.wantRpath) { o.rpath = (o.rpath ? o.rpath + ":" : "") + x; o.wantRpath = false; } else if (x === "-rpath" || x === "-R") o.wantRpath = true; else if (/^-rpath=/.test(x)) o.rpath = x.slice(7); } }
      else if (a.startsWith("-W")) o.W[a.slice(2).replace(/=.*/, "")] = true;
      else if (a === "-w") o.w = true;
      else if (a === "-v") o.v = true;
      else if (a === "-P") o.P = true;
      else if (a === "-M" || a === "-MM" || a === "-MD" || a === "-MMD") o.M = a;
      else if (a === "-MF") o.MF = args[++i];
      else if (a === "-MT") o.MT = args[++i];
      else if (a === "-MP") o.MP = true;
      else if (a === "-shared") o.shared = true;
      else if (a === "-static") o.staticLink = true;
      else if (a === "-fsyntax-only") o.syntax = true;
      else if (a === "-pedantic" || a === "-Wpedantic" || a === "-pedantic-errors") o.pedantic = true;
      else if (a === "-save-temps" || a.startsWith("-save-temps=")) o.saveTemps = true;
      else if (a === "-x") { lang = args[++i]; if (lang === "none") lang = null; }
      else if (a === "-pie" || a === "-fPIE" || a === "-fpie") o.pie = true;
      else if (a === "-no-pie") o.pie = false;
      else if (a === "-dumpversion") o.dumpversion = true;
      else if (a === "-dumpmachine") o.dumpmachine = true;
      else if (a === "-print-search-dirs") o.printSearch = true;
      else if (a === "-pthread" || a === "-pipe" || /^-f/.test(a) || /^-m/.test(a) || a === "-rdynamic" || a === "-s" || a === "-###" || a === "-time") { if (a === "-s") o.strip = true; }
      else if (a === "--help") o.help = true;
      else if (a === "--version") o.version = true;
      else { o.unknown = a; }
    }
    return o;
  }
  function gccW(o) {
    const def = new Set(WDEF);
    if (o.Wall) for (const w of WALL) def.add(w);
    if (o.Wextra) { def.add("unused-parameter"); def.add("sign-compare"); def.add("missing-field-initializers"); if (!o.Wall) def.add("unused-but-set-parameter"); }
    if (o.Wextra && !o.Wall) def.delete("unused-parameter");
    if (o.Wextra && o.Wall) def.add("unused-parameter");
    const W = Object.assign({}, o.W);
    if (W.unused === true) for (const w of ["unused-variable", "unused-but-set-variable", "unused-value", "unused-function"]) def.add(w);
    if (W.unused === false) for (const w of ["unused-variable", "unused-but-set-variable", "unused-value", "unused-function", "unused-parameter"]) def.delete(w);
    if (W.format === false) { def.delete("format"); def.delete("format-extra-args"); }
    if (W.format === true) def.add("format-extra-args");
    W.default = def;
    return W;
  }
  const C89 = /^(c89|c90|gnu89|gnu90|ansi|iso9899:1990)$/;
  const PRE23 = /^(c99|c9x|c11|c1x|c17|c18|gnu99|gnu9x|gnu11|gnu1x|gnu17|gnu18|iso9899:\d+)$/;
  function stdVersion(std) {
    if (C89.test(std)) return null;
    if (/99|9x/.test(std)) return "199901L";
    if (/11|1x/.test(std)) return "201112L";
    if (/17|18/.test(std)) return "201710L";
    return "202311L";
  }
  // Preprocess + compile one C file. Returns {ok, pp, parser, diagText}
  function compileC(ctx, path, o, cxx) {
    let text;
    if (path === "-") text = ctx.stdin;
    else {
      try {
        const st = ctx.fs.stat(path);
        if (st.type === "dir") { ctx.err("cc1: fatal error: " + path + ": Is a directory\ncompilation terminated.\n"); return { ok: false }; }
        text = ctx.fs.read(path);
      } catch (e) {
        if (!(e instanceof G.FsError)) throw e;
        ctx.err((cxx ? "cc1plus" : "cc1") + ": fatal error: " + path + ": " + e.message + "\ncompilation terminated.\n");
        return { ok: false };
      }
    }
    const name = path === "-" ? "<stdin>" : path;
    const diag = new Diag({ [name]: text }, { w: o.w });
    if (o.Werror) diag.werror = true;
    const cpp = new CPP(ctx.fs, { diag, defines: o.defines, includeDirs: o.inc, E: o.E, cxx, O: o.O, now: ctx.now(), stdVersion: stdVersion(o.std) });
    cpp.files[name] = text;
    diag.files = cpp.files;
    const pp = cpp.run(name, text);
    if (diag.fatal || diag.errors) { ctx.err(diag.out); return { ok: false, pp, cpp }; }
    if (o.E || o.M === "-M" || o.M === "-MM") { ctx.err(diag.out); return { ok: true, pp, cpp, name, text }; }
    const toks = clex(pp, { cxx });
    const p = new Parser(toks, diag, { W: gccW(o), mainFile: name, c89: C89.test(o.std), preC23: PRE23.test(o.std), wall: o.Wall, cxx: !!cxx, iostream: !!cxx && cpp.sysUsed.indexOf("iostream") >= 0 });
    if (cxx) cxxPrelude(p);
    try { p.parse(); } catch (e) { if (!(e instanceof CError)) throw e; }
    // the middle-end warnings still come when -Werror turned earlier warnings into errors
    if (!(diag.errors - (diag.werrorCount || 0))) { uninitPass(p); stringopPass(p); }
    let out = diag.out;
    if (diag.werror && diag.warnings === 0 && diag.errors && /\[-Werror=/.test(out)) out += "cc1: all warnings being treated as errors\n";
    ctx.err(out);
    return { ok: diag.errors === 0, pp, cpp, parser: p, name, text };
  }
  // a small C++ prelude so `std::cout << "hi" << std::endl;` programs can run
  // (`using namespace std;` is dropped and `std::NAME` read as NAME; the parser does the rest)
  function cxxPrelude(p) {
    const out = [];
    const ts = p.toks;
    for (let i = 0; i < ts.length; i++) {
      const t = ts[i];
      if (t.k === "kw" && t.v === "using" && ts[i + 1] && ts[i + 1].v === "namespace" && ts[i + 2] && ts[i + 2].v === "std" && ts[i + 3] && ts[i + 3].v === ";") { i += 3; continue; }
      if (t.k === "id" && t.v === "std" && ts[i + 1] && ts[i + 1].k === "p" && ts[i + 1].v === "::" && ts[i + 2] && ts[i + 2].k === "id") { i++; continue; }
      out.push(t);
    }
    p.toks = out;
  }
  // -Wuninitialized for the common case: a local scalar read before anything assigns it
  // -Wstringop-overflow (on by default): strcpy of a string literal into a smaller array
  function stringopPass(p) {
    for (const f of p.fnDefs) {
      const seen = new Set();
      const visit = (n) => {
        if (!n || typeof n !== "object" || seen.has(n)) return;
        seen.add(n);
        if (Array.isArray(n)) { n.forEach(visit); return; }
        if (n.k === "call" && n.lib && n.name === "strcpy" && n.args.length === 2) {
          const d = n.args[0], src = n.args[1];
          const dst = d && d.k === "decay" && d.e && d.e.k === "id" && d.e.sym ? d.e.sym : null;
          const lit = src && src.k === "decay" && src.e && src.e.k === "str" ? src.e.v : null;
          if (dst && lit != null && dst.t.k === "arr" && dst.t.n != null && dst.t.of.size === 1 && lit.length + 1 > dst.t.n) {
            p.fn = f;
            p.warn("-Wstringop-overflow=", { f: n.f, l: n.l, c: n.c }, q("__builtin_memcpy") + " writing " + (lit.length + 1) + " bytes into a region of size " + dst.t.n + " overflows the destination", { range: [n.c + 1, n.l1 && n.l1 !== n.l ? n.c + 1 : n.ec] });
            if (dst.loc) p.note(dst.loc, "destination object " + q(dst.name) + " of size " + dst.t.n, { range: [dst.loc.c + 1, dst.loc.c + dst.name.length] });
            p.fn = null;
          }
        }
        for (const [k, v] of Object.entries(n)) if (v && typeof v === "object" && k !== "sym" && k !== "t" && k !== "sc" && k !== "ct" && k !== "callee") visit(v);
      };
      visit(f.body);
    }
  }
  function uninitPass(p) {
    if (!p.W.default.has("uninitialized") && p.W.uninitialized !== true) return;
    if (p.W.uninitialized === false) return;
    for (const f of p.fnDefs) {
      const cand = new Map();
      for (const s of f.locals) if (!s.param && !s.hasInit && !s.global && isScalar(s.t)) cand.set(s, true);
      if (!cand.size) continue;
      const assigned = new Set();
      let warned = new Set();
      let loopDepth = 0;
      const exprUses = (e, stmtE, onRead) => {
        if (!e || typeof e !== "object") return;
        if (e.k === "asg") { exprUses(e.b, stmtE, onRead); if (e.a.k === "id" && e.op === "=") { assigned.add(e.a.sym); return; } exprUses(e.a, stmtE, onRead); return; }
        if (e.k === "addr") { if (e.e.k === "id") assigned.add(e.e.sym); else exprUses(e.e, stmtE, onRead); return; }
        if (e.k === "inc" && e.e.k === "id") { onRead(e.e, stmtE); assigned.add(e.e.sym); return; }
        if (e.k === "id" && e.sym && cand.has(e.sym)) { onRead(e, stmtE); return; }
        for (const k of ["e", "a", "b", "test", "i", "p", "callee"]) if (e[k] && typeof e[k] === "object") exprUses(e[k], stmtE, onRead);
        if (e.args) for (const a of e.args) exprUses(a, stmtE, onRead);
      };
      const onRead = (idn, stmtE) => {
        const s = idn.sym;
        if (assigned.has(s) || warned.has(s) || loopDepth > 0) return;
        warned.add(s);
        p.fn = f;
        // where gcc reports it: an assignment at its operator (the whole assignment underlined),
        // an initializer at the variable being declared, a call at the call, else at the read
        let at, ex;
        const oneLine = stmtE.l1 == null || stmtE.l1 === stmtE.l;
        if (stmtE.declAt) { at = stmtE.declAt; ex = {}; }
        else if (stmtE.condAt) { at = stmtE.condAt; ex = {}; }   // an if condition: at its "("
        else if (stmtE.k === "asg" && stmtE.opc) { at = { f: stmtE.f, l: stmtE.l, c: stmtE.opc }; ex = oneLine ? { under: [[stmtE.c, stmtE.ec]] } : {}; }
        else if (stmtE.k === "bin" && stmtE.opc && /^(==|!=|<|>|<=|>=)$/.test(stmtE.op)) { at = { f: stmtE.f, l: stmtE.l, c: stmtE.opc }; ex = oneLine ? { under: [[stmtE.c, stmtE.ec]] } : {}; }
        else if (stmtE.k === "call") { at = { f: stmtE.f, l: stmtE.l, c: stmtE.c }; ex = { range: [stmtE.c + 1, oneLine ? stmtE.ec : stmtE.c + 1] }; }
        else { at = { f: idn.f, l: idn.l, c: idn.c }; ex = {}; }
        p.warn("-Wuninitialized", at, q(s.name) + " is used uninitialized", ex);
        p.note(s.loc, q(s.name) + " was declared here");
        p.fn = null;
      };
      const walk = (s) => {
        if (!s) return;
        switch (s.k) {
          case "block": s.items.forEach(walk); return;
          case "decl": for (const d of s.vars) if (d.init && d.init.k === "expr") exprUses(d.init.e, { declAt: d.sym.loc }, onRead); return;
          case "expr": exprUses(s.e, s.e, onRead); return;
          case "ret": if (s.e) exprUses(s.e, s.e, onRead); return;
          case "if": exprUses(s.c, s.pc ? { condAt: { f: s.c.f, l: s.l, c: s.pc } } : s.c, onRead); { const before = new Set(assigned); walk(s.a); const afterA = new Set(assigned); assigned.clear(); for (const x of before) assigned.add(x); walk(s.b); for (const x of afterA) assigned.add(x); } return;
          case "while": case "do": case "for":
            if (s.k === "for" && s.init) { if (s.init.k === "decl") walk(s.init); else exprUses(s.init.e, s.init.e, onRead); }
            if (s.k !== "do" && s.c) exprUses(s.c, s.c, onRead);
            loopDepth++; walk(s.body); if (s.step) exprUses(s.step, s.step, onRead); loopDepth--;
            return;
          case "switch": exprUses(s.e, s.e, onRead); loopDepth++; walk(s.body); loopDepth--; return;
          case "label": case "case": walk(s.body); return;
        }
      };
      walk(f.body);
    }
  }
  function gccHelp(cxx) {
    const n = cxx ? "g++" : "gcc";
    return "Usage: " + n + " [options] file...\nOptions:\n" +
      "  -pass-exit-codes         Exit with highest error code from a phase.\n" +
      "  --help                   Display this information.\n" +
      "  --version                Display compiler version information.\n" +
      "  -dumpversion             Display the version of the compiler.\n" +
      "  -dumpmachine             Display the compiler's target processor.\n" +
      "  -print-search-dirs       Display the directories in the compiler's search path.\n" +
      "  -save-temps              Do not delete intermediate files.\n" +
      "  -std=<standard>          Assume that the input sources are for <standard>.\n" +
      "  -v                       Display the programs invoked by the compiler.\n" +
      "  -E                       Preprocess only; do not compile, assemble or link.\n" +
      "  -S                       Compile only; do not assemble or link.\n" +
      "  -c                       Compile and assemble, but do not link.\n" +
      "  -o <file>                Place the output into <file>.\n" +
      "  -shared                  Create a shared library.\n" +
      "  -x <language>            Specify the language of the following input files.\n" +
      "                           Permissible languages include: c c++ assembler none\n" +
      "                           'none' means revert to the default behavior of\n" +
      "                           guessing the language based on the file's extension.\n\n" +
      "Options starting with -g, -f, -m, -O, -W, or --param are automatically\n" +
      " passed on to the various sub-processes invoked by " + n + ".  In order to pass\n" +
      " other options on to these processes the -W<letter> options must be used.\n\n" +
      "For bug reporting instructions, please see:\n<https://bugzilla.redhat.com/bugzilla>.\n" +
      "(In this sandbox, " + n + " is a teaching simulation: a small C compiler and interpreter.)\n";
  }
  const GCC_FLAGS = {
    "-E": "preprocess only; do not compile, assemble or link", "-S": "compile only; do not assemble or link (writes FILE.s)",
    "-c": "compile and assemble, but do not link (writes FILE.o)", "-o FILE": "place the output into FILE",
    "-Wall": "enable the most useful warnings", "-Wextra": "enable extra warnings (unused parameters and more)", "-Werror": "make all warnings into errors",
    "-w": "inhibit all warnings", "-Wno-WARNING": "turn off one warning", "-g": "produce debugging information (for gdb)",
    "-O0": "do not optimize (the default)", "-O1": "optimize", "-O2": "optimize more", "-O3": "optimize yet more", "-Os": "optimize for size",
    "-I DIR": "add DIR to the list of directories searched for header files", "-L DIR": "add DIR to the list of directories searched for libraries (-l)",
    "-l LIB": "link with the library LIB (libLIB.so or libLIB.a)", "-D NAME[=VALUE]": "define a preprocessor macro", "-U NAME": "undefine a preprocessor macro",
    "-std=STANDARD": "assume the sources are for STANDARD (c89, c99, c11, c17, c23, gnu17, gnu23...)", "-ansi": "same as -std=c90",
    "-pedantic": "issue all the warnings demanded by strict ISO C", "-v": "display the programs invoked by the compiler",
    "-M": "output a make rule describing the dependencies of each source file", "-MM": "like -M but leave out system headers",
    "-MD": "like -M but write the rule to FILE.d while compiling", "-MMD": "like -MD but leave out system headers", "-MF FILE": "write dependency output to FILE",
    "-P": "with -E, do not generate linemarkers", "-shared": "create a shared library", "-fPIC": "generate position-independent code (for shared libraries)",
    "-static": "link statically", "-fsyntax-only": "check the syntax only", "-x LANGUAGE": "specify the language of the following input files",
    "-save-temps": "do not delete intermediate files (.i, .s)", "-dumpversion": "display the version of the compiler", "-dumpmachine": "display the compiler's target processor",
    "-print-search-dirs": "display the directories in the compiler's search path", "-pthread": "link with the POSIX threads library",
    "-Wl,OPTIONS": "pass comma-separated OPTIONS on to the linker",
    "-lm": "link with the math library, libm (needed for sqrt, pow, sin...)", "-O": "optimize (same as -O1)", "-Og": "optimize for debugging", "-Wpedantic": "same as -pedantic",
    "-Wformat": "check calls to printf and scanf", "-Wunused": "warn about unused variables, parameters and functions", "-Wshadow": "warn when a local variable shadows another one", "-no-pie": "do not produce a position independent executable", "-fPIE": "generate position-independent code for executables",
  };
  function libSearch(ctx, o, name) {
    const dirs = o.libdirs.concat(["/usr/local/lib64", "/usr/local/lib", "/usr/lib64", "/lib64", "/usr/lib"]);
    for (const d of dirs) {
      for (const ext of o.staticLink ? [".a"] : [".so", ".a"]) {
        const p = join(d, "lib" + name + ext);
        const t = tryRead(ctx.fs, p);
        if (t != null) return { path: p, data: t, ext };
      }
    }
    return null;
  }
  const SYSLIBS = new Set(["c", "m", "pthread", "dl", "rt", "util", "stdc++", "gcc", "gcc_s", "crypt", "resolv"]);
  // link objects; prints ld errors; returns an exec payload or null
  function linkObjs(ctx, objs, o, outName) {
    const ld = "/usr/bin/ld.bfd: ";
    let err = "";
    const libsUsed = new Set();
    const needed = (o.extraSo || []).map((x) => ({ soname: baseOf(x.path), path: x.path }));
    const dynSyms = [];
    for (const x of o.extraSo || []) for (const ob of x.so.objs) { if (!ob.asm) dynSyms.push(...analyze(ob).defined); }
    const list = objs.slice();
    // libraries, in command-line order: like ld, a static library only supplies what the
    // files named BEFORE it on the command line still need (so "gcc -lutil hello.o" fails)
    const libPos = (o.order || []).map((x, i) => (x.lib != null ? i : -1)).filter((i) => i >= 0);
    for (const [li, l] of o.libs.entries()) {
      const pos = libPos[li] != null ? libPos[li] : Infinity;
      const before = (ob) => { if (ob.pulled) return true; const k = (o.order || []).findIndex((x) => x.file === ob.name); return k < 0 || k < pos; };
      const f = libSearch(ctx, o, l);
      if (SYSLIBS.has(l) && (!f || !o.libdirs.some((d) => f.path.startsWith(d === "." ? "lib" : d)))) { libsUsed.add(l); continue; }
      if (!f) { err += ld + "cannot find -l" + l + ": No such file or directory\n"; continue; }
      if (f.ext === ".so") {
        const p = readPayload(f.data);
        if (p && p.kind === "dyn") { needed.push({ soname: baseOf(f.path), path: f.path }); for (const x of p.objs) { const a = x.asm ? null : analyze(x); if (a) dynSyms.push(...a.defined); } }
        continue;
      }
      const mem = arParse(f.data);
      if (!mem) { err += scriptErr(f.path, f.data); continue; }
      // pull members that define something still undefined
      let changed = true;
      const taken = new Set();
      while (changed) {
        changed = false;
        const def = new Set(), und = new Set();
        for (const ob of list) { const a = ob.p.asm ? null : analyze(ob.p); if (!a) continue; a.defined.forEach((n) => def.add(n)); a.data.forEach((d) => { if (!d.isStatic) def.add(d.name); }); }
        for (const ob of list) { if (!before(ob)) continue; const a = ob.p.asm ? null : analyze(ob.p); if (!a) continue; a.undef.forEach((n) => { if (!def.has(n)) und.add(n); }); }
        mem.forEach((m, i) => {
          if (taken.has(i)) return;
          const p = readPayload(m.data);
          if (!p || p.kind !== "rel") return;
          const a = analyze(p);
          if ([...a.defined].some((n) => und.has(n)) || a.data.some((d) => und.has(d.name))) { taken.add(i); list.push({ p, name: m.name, display: f.path + "(" + m.name + ")", pulled: true }); changed = true; }
        });
      }
    }
    if (err) { ctx.err(err + "collect2: error: ld returned 1 exit status\n"); return null; }
    // symbol tables
    const defs = new Map();
    for (const ob of list) {
      if (ob.p.asm) { for (const n of ob.p.asm.globals || []) defs.set(n, ob); continue; }
      const a = analyze(ob.p);
      for (const f of a.funcs) {
        if (f.isStatic) continue;
        if (defs.has(f.name)) {
          const first = defs.get(f.name);
          err += ld + ob.display + ": in function `" + f.name + "':\n" + a.src + ":(.text+0x" + hex(f.off) + "): multiple definition of `" + f.name + "'; " + first.display + ":" + analyze(first.p).src + ":(.text+0x" + hex((analyze(first.p).funcs.find((x) => x.name === f.name) || { off: 0 }).off) + "): first defined here\n";
          continue;
        }
        defs.set(f.name, ob);
      }
      for (const d of a.data) {
        if (d.isStatic || d.local) continue;
        if (defs.has(d.name)) { err += ld + ob.display + ":(." + (d.kind === "B" ? "bss" : "data") + "+0x0): multiple definition of `" + d.name + "'; " + defs.get(d.name).display + ":(." + (d.kind === "B" ? "bss" : "data") + "+0x0): first defined here\n"; continue; }
        defs.set(d.name, ob);
      }
    }
    const haveLibm = libsUsed.has("m") || o.cxx;
    const libcHas = (n) => (LIBC[n] && !(LIBM.has(n) && !haveLibm)) || /^(stdin|stdout|stderr|errno|__isoc23_.*)$/.test(n) || (n === "__assert_fail");
    if (!o.shared) {
      for (const ob of list) {
        if (ob.p.asm) continue;
        const a = analyze(ob.p);
        for (const f of a.funcs) {
          let announced = false;
          for (const r of f.relocs) {
            if (r.kind !== "call") continue;
            const n = r.sym;
            if (a.funcs.some((x) => x.name === n) || defs.has(n) || libcHas(n) || dynSyms.includes(n)) continue;
            if (!announced) { err += ld + ob.display + ": in function `" + f.name + "':\n"; announced = true; }
            err += a.src + ":(.text+0x" + hex(f.off + r.off) + "): undefined reference to `" + n + "'\n";
          }
        }
        for (const u of a.undef) {
          if (a.funcs.some((x) => x.name === u) || defs.has(u) || libcHas(u) || dynSyms.includes(u)) continue;
          if (a.funcs.some((f) => f.relocs.some((r) => r.sym === u && r.kind === "call"))) continue;
          const user = a.funcs.find((f) => f.relocs.some((r) => r.sym === u)) || a.funcs[0];
          err += ld + ob.display + ": in function `" + (user ? user.name : "main") + "':\n" + a.src + ":(.text+0x" + hex(user ? user.off + 0x10 : 0) + "): undefined reference to `" + u + "'\n";
        }
      }
      if (!defs.has("main")) err += ld + "/usr/lib/gcc/x86_64-redhat-linux/16/../../../../lib64/crt1.o: in function `_start':\n(.text+0x1b): undefined reference to `main'\n";
    }
    if (err) { ctx.err(err + "collect2: error: ld returned 1 exit status\n"); return null; }
    const ex = { kind: o.shared ? "dyn" : "exec", objs: list.map((x) => x.p), libs: [...libsUsed], needed: needed.map((n) => n.soname), rpath: o.rpath || null, O: o.O, g: o.g, std: o.std, name: outName, stripped: !!o.strip, dynSyms };
    return ex;
  }
  function writeExec(ctx, path, ex) {
    const L = ex.kind === "dyn" ? null : layoutExec(ex);
    const size = L ? L.fileSize : 15000 + ex.objs.length * 600;
    const data = packElf(ex, ex.kind === "dyn" ? 3 : 2, size, { entry: L ? L.entry : 0x1040, shoff: size - (ex.stripped ? 29 : 32) * 64, shnum: ex.stripped ? 29 : ex.g ? 38 : 32, shstrndx: ex.stripped ? 28 : ex.g ? 37 : 31 });
    try { if (ctx.fs.exists(path)) ctx.fs.unlink(path); } catch (e) { if (!(e instanceof G.FsError)) throw e; }
    ctx.fs.write(path, data, { mode: 0o777 });
    try { ctx.fs.chmod(path, 0o777 & ~ctx.fs.umask); } catch (e) { if (!(e instanceof G.FsError)) throw e; }
  }
  function objPayload(c, o, srcName, cxx) {
    return { kind: "rel", src: srcName, pp: c.pp, std: o.std, O: o.O, g: o.g, cxx: !!cxx };
  }
  function writeObj(ctx, path, payload) {
    const a = payload.asm ? null : analyze(payload);
    const size = a ? objFileSize(a) + (payload.g ? 3200 + a.textSize * 4 : 0) : 900;
    const data = packElf(payload, 1, size, { shoff: size - 14 * 64, shnum: a && a.roSize ? 14 : 13, shstrndx: a && a.roSize ? 13 : 12 });
    ctx.fs.write(path, data);
  }
  function depRule(ctx, c, o, target) {
    const deps = [c.name];
    const sys = o.M === "-M" || o.M === "-MD";
    if (sys) deps.push("/usr/include/stdc-predef.h");
    for (const f of Object.keys(c.cpp.files)) { if (f === c.name) continue; const isSys = /^\/usr\/(local\/)?include\//.test(f); if (isSys && !sys) continue; if (!deps.includes(f)) deps.push(f); }
    let line = target + ":";
    let s = "";
    for (const d of deps) { if (line.length + d.length + 1 > 78) { s += line + " \\\n"; line = " " + d; } else line += " " + d; }
    s += line + "\n";
    if (o.MP) for (const d of deps.slice(1)) s += "\n" + d + ":\n";
    return s;
  }
  function gccMain(ctx, cxx) {
    const name = ctx.name;
    const o = parseGccArgs(ctx, ctx.args, cxx);
    o.cxx = cxx;
    if (o.help) { ctx.out(gccHelp(cxx)); return 0; }
    if (o.version) { ctx.out((cxx ? (name === "c++" ? "c++" : "g++") : name === "cc" ? "cc" : "gcc") + " (GCC) " + GCC_FULL + "\nCopyright (C) 2026 Free Software Foundation, Inc.\nThis is free software; see the source for copying conditions.  There is NO\nwarranty; not even for MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.\n\n"); return 0; }
    if (o.dumpversion) { ctx.out("16\n"); return 0; }
    if (o.dumpmachine) { ctx.out("x86_64-redhat-linux\n"); return 0; }
    if (o.printSearch) { ctx.out("install: /usr/lib/gcc/x86_64-redhat-linux/16/\nprograms: =/usr/libexec/gcc/x86_64-redhat-linux/16/:/usr/lib/gcc/x86_64-redhat-linux/16/:/usr/bin/\nlibraries: =/usr/lib/gcc/x86_64-redhat-linux/16/:/usr/lib64/:/lib64/:/usr/lib/\n"); return 0; }
    if (o.err) { ctx.err(name + ": error: " + o.err + "\n" + (o.files.length ? "" : name + ": fatal error: no input files\ncompilation terminated.\n")); return 1; }
    if (o.unknown) { ctx.err(name + ": error: unrecognized command-line option " + q(o.unknown) + "\n"); }
    if (o.v) ctx.err("Using built-in specs.\nCOLLECT_GCC=" + name + "\nCOLLECT_LTO_WRAPPER=/usr/libexec/gcc/x86_64-redhat-linux/16/lto-wrapper\nOFFLOAD_TARGET_NAMES=nvptx-none:amdgcn-amdhsa\nTarget: x86_64-redhat-linux\nThread model: posix\nSupported LTO compression algorithms: zlib zstd\ngcc version " + GCC_FULL + " (GCC) \n");
    if (o.unknown) return 1;
    if (!o.files.length) {
      if (o.v) return 0;
      ctx.err(name + ": fatal error: no input files\ncompilation terminated.\n");
      return 1;
    }
    const multiOut = o.files.length > 1 && o.out && (o.c || o.S || (o.E && o.out));
    if (multiOut) { ctx.err(name + ": fatal error: cannot specify " + q("-o") + " with " + q("-c") + ", " + q("-S") + " or " + q("-E") + " with multiple files\ncompilation terminated.\n"); return 1; }
    let status = 0;
    const objs = [];
    for (const f of o.files) {
      const ext = extOf(f.path);
      const lang = f.lang || (/^(c|h)$/.test(ext) ? "c" : /^(cc|cpp|cxx|C|c\+\+|hpp)$/.test(ext) ? "c++" : /^(s|S)$/.test(ext) ? "assembler" : /^(i)$/.test(ext) ? "cpp-output" : ext === "o" || ext === "a" || ext === "so" || !ext ? "object" : "object");
      if (f.path === "-" && !f.lang) { ctx.err(name + ": error: -E or -x required when input is from standard input\n"); return 1; }
      if (lang === "object") {
        if (o.c || o.S || o.E) { ctx.err(name + ": warning: " + f.path + ": linker input file unused because linking not done\n"); continue; }
        let data;
        try { data = ctx.fs.read(f.path); } catch (e) {
          if (!(e instanceof G.FsError)) throw e;
          objs.push({ missing: f.path });
          continue;
        }
        if (ext === "a") { const mem = arParse(data); if (mem) { o.libs.unshift(); objs.push({ archive: mem, path: f.path }); continue; } }
        const p = readPayload(data);
        if (!p) { if (/\.(c|txt|h)$/.test(f.path) || /^[\x09\x0a\x20-\x7e]*$/.test(data.slice(0, 200))) { ctx.err(scriptErr(f.path, data) + "collect2: error: ld returned 1 exit status\n"); return 1; } ctx.err("/usr/bin/ld.bfd: " + f.path + ": file not recognized: file format not recognized\ncollect2: error: ld returned 1 exit status\n"); return 1; }
        if (p.kind === "dyn") { objs.push({ so: p, path: f.path }); continue; }
        if (p.kind === "exec") { ctx.err("/usr/bin/ld.bfd: " + f.path + ": in function `_start':\n(.text+0x0): multiple definition of `_start'; /usr/lib/gcc/x86_64-redhat-linux/16/../../../../lib64/crt1.o:(.text+0x0): first defined here\ncollect2: error: ld returned 1 exit status\n"); return 1; }
        objs.push({ p, name: f.path, display: f.path });
        continue;
      }
      if (lang === "assembler") {
        if (o.S || o.E) { if (o.E) ctx.out(ctx.fs.read(f.path)); continue; }
        const r = assembleFile(ctx, f.path, "as");
        if (!r) { status = 1; continue; }
        const objName = o.c ? (o.out || stripExt(f.path) + ".o") : null;
        if (objName) writeObj(ctx, objName, r);
        else objs.push({ p: r, name: f.path, display: "/tmp/cc" + hashName(f.path + "s") + ".o" });
        continue;
      }
      const c = compileC(ctx, f.path, o, lang === "c++");
      if (!c.ok) { status = 1; continue; }
      if (o.M === "-M" || o.M === "-MM") {
        const rule = depRule(ctx, c, o, o.MT || stripExt(f.path) + ".o");
        if (o.MF) writeFile(ctx, o.MF, rule); else if (o.out) writeFile(ctx, o.out, rule); else ctx.out(rule);
        continue;
      }
      if (o.E) {
        let text = c.pp;
        if (o.P) text = text.split("\n").filter((l) => !/^# \d+ "/.test(l) && l.trim() !== "").map((l) => l + "\n").join("");
        if (o.out && o.out !== "-") writeFile(ctx, o.out, text); else ctx.out(text);
        continue;
      }
      if (o.M === "-MD" || o.M === "-MMD") {
        const target = o.MT || (o.out && o.c ? o.out : stripExt(f.path) + ".o");
        writeFile(ctx, o.MF || (o.out ? stripExt(o.out) : stripExt(f.path)) + ".d", depRule(ctx, c, o, target));
      }
      if (o.syntax) continue;
      const srcName = c.name;
      const payload = objPayload(c, o, srcName, lang === "c++");
      if (o.g) payload.dir = ctx.fs.cwd;   // like DW_AT_comp_dir: gdb reads the source file from there
      if (o.saveTemps) { writeFile(ctx, stripExt(f.path) + ".i", c.pp); }
      if (o.S || o.saveTemps) {
        const a = analyze(payload);
        const text = asmText(a.p, a.cg, srcName, o);
        ASM_CACHE.set(asmKey(text), payload);
        if (ASM_CACHE.size > 60) ASM_CACHE.delete(ASM_CACHE.keys().next().value);
        if (o.S) { const outp = o.out || stripExt(f.path) + ".s"; if (outp === "-") ctx.out(text); else writeFile(ctx, outp, text); continue; }
        writeFile(ctx, stripExt(f.path) + ".s", text);
      }
      if (o.c) { writeObj(ctx, o.out || stripExt(f.path) + ".o", payload); continue; }
      objs.push({ p: payload, name: f.path, display: "/tmp/cc" + hashName(f.path + objs.length + JSON.stringify(o.files)) + ".o" });
    }
    if (status || o.c || o.S || o.E || o.syntax || (o.M === "-M" || o.M === "-MM")) return status;
    // link
    const missing = objs.filter((x) => x.missing);
    if (missing.length) { ctx.err(missing.map((m) => "/usr/bin/ld.bfd: cannot find " + m.missing + ": No such file or directory\n").join("") + "collect2: error: ld returned 1 exit status\n"); return 1; }
    const real = [];
    for (const x of objs) {
      if (x.p) real.push(x);
      else if (x.archive) {
        // archives named on the command line behave like -l
        const pseudo = "__archive_" + real.length;
        void pseudo;
        for (const m of x.archive) { const p = readPayload(m.data); if (p && p.kind === "rel") real.push({ p, name: m.name, display: x.path + "(" + m.name + ")", fromArchive: true }); }
      } else if (x.so) { o.libs.push("__so__"); real.so = (real.so || []).concat([x]); }
    }
    o.libs = o.libs.filter((l) => l !== "__so__");
    o.extraSo = real.so || [];
    const outName = o.out || (o.shared ? "a.out" : "a.out");
    const ex = linkObjs(ctx, real.filter((r) => !r.fromArchive || needsMember(real, r)), o, outName);
    if (!ex) return 1;
    writeExec(ctx, outName, ex);
    return 0;
  }
  function needsMember(real, r) { void real; void r; return true; }

  // as: assemble a .s file. Output of gcc -S is recognised and keeps its C meaning.
  function assembleFile(ctx, path, who) {
    let text;
    try { text = ctx.fs.read(path); } catch (e) { if (!(e instanceof G.FsError)) throw e; ctx.err(path + ": Assembler messages:\nError: can't open " + path + " for reading: " + e.message + "\n"); return null; }
    const cached = ASM_CACHE.get(asmKey(text));
    if (cached) return cached;
    // hand-written or edited assembly: check the syntax roughly, keep the symbols
    const lines = text.split("\n");
    const errs = [];
    const globals = [], calls = [];
    lines.forEach((l, i) => {
      const s = l.replace(/#.*$/, "").trim();
      if (!s) return;
      let m;
      if ((m = /^\.globl\s+(\S+)/.exec(s))) globals.push(m[1]);
      else if ((m = /^call\s+([A-Za-z_][\w.@]*)/.exec(s))) calls.push(m[1].replace(/@PLT$/, ""));
      else if (/^[A-Za-z_.$][\w.$]*:$/.test(s) || /^\./.test(s)) { /* label or directive */ }
      else if (!/^[a-z][a-z0-9]*(\s|$)/.test(s)) errs.push(path + ":" + (i + 1) + ": Error: no such instruction: `" + s + "'");
    });
    if (errs.length) { ctx.err(path + ": Assembler messages:\n" + errs.join("\n") + "\n"); return null; }
    return { kind: "rel", src: path, asm: { globals, calls }, std: "gnu23" };
  }

  /* ---- running programs (binfmt) ---- */
  const prevElf = G.binfmt.elf;
  G.binfmt.elf = function (ctx, node) {
    const p = readPayload(node.data || "");
    if (!p) {
      if (prevElf) return prevElf(ctx, node);
      ctx.err("bash: " + ctx.argv[0] + ": cannot execute binary file: Exec format error\n");
      return 126;
    }
    if (p.kind === "rel") { ctx.err("bash: " + ctx.argv[0] + ": cannot execute binary file: Exec format error\n"); return 126; }
    if (p.kind === "dyn") { ctx.err("Segmentation fault (core dumped)\n"); return 139; }
    return runProgram(ctx, p, {});
  };
  function loadNeeded(ctx, ex) {
    const objs = ex.objs.slice();
    for (const so of ex.needed || []) {
      const dirs = [].concat((ctx.env.LD_LIBRARY_PATH || "").split(":").filter(Boolean), ex.rpath ? ex.rpath.split(":") : [], ["/usr/local/lib64", "/usr/lib64", "/lib64"]);
      let found = null;
      for (const d of dirs) { const t = tryRead(ctx.fs, join(d, so)); if (t != null) { found = readPayload(t); break; } }
      if (!found) return { error: so };
      objs.push(...found.objs);
    }
    return { objs };
  }
  function runProgram(ctx, ex, opts) {
    const ld = loadNeeded(ctx, ex);
    if (ld.error) { ctx.err(ctx.argv[0] + ": error while loading shared libraries: " + ld.error + ": cannot open shared object file: No such file or directory\n"); return 127; }
    if (ex.objs.some((x) => x.asm)) { ctx.err("[sandbox: this program was built from hand-written assembly, which this simulation cannot run]\n"); return 1; }
    const tus = ld.objs.map((o) => { const p = analyze(o).p; p.__obj = o; return p; });
    const L = ex.kind === "exec" ? layoutExec(ex) : null;
    const m = new Machine({ tus }, ctx, opts);
    m.progName = ctx.argv[0];
    m.pid = 4242 + (ctx.now() / 1000 % 1000 | 0);
    for (const tu of tus) { tu.addrOf = L ? (n) => L.fnAt.get(n) : null; for (const g of tu.globals) delete g.addr; }
    let status = 0;
    try {
      m.setup();
      const mainA = m.fnAddr.get("main");
      const ent = mainA != null ? m.fnByAddr.get(mainA) : null;
      if (!ent) { ctx.err("[sandbox: no main function]\n"); return 1; }
      // argv
      const argv = ctx.argv;
      const ptrs = argv.map((a) => m.roString(G.utf8ToBytes(a)));
      const arr = m.alloc(8 * (ptrs.length + 1), 8);
      ptrs.forEach((p, i) => m.store(ptr(T.void), arr + 8 * i, p));
      m.store(ptr(T.void), arr + 8 * ptrs.length, 0);
      const np = ent.sym.paramSyms.length;
      const args = np >= 2 ? [argv.length, arr] : np === 1 ? [argv.length] : [];
      if (opts.dbg) { m.dbg = opts.dbg; opts.dbg.attach(m, ex); }
      const r = m.invoke(ent.sym, ent.tu, args);
      status = r == null ? 0 : Number(r) & 255;
      m.flushOut();
      m.closeAll();
    } catch (e) {
      if (e instanceof CExit) { m.flushOut(); m.closeAll(); status = e.code; }
      else if (e instanceof CSignal) {
        if (opts.dbg) { status = opts.dbg.signal(e) ; return status; }
        const name = { 11: "Segmentation fault", 6: "Aborted", 8: "Floating point exception", 15: "Terminated", 9: "Killed" }[e.sig] || e.msg;
        ctx.err(name + (e.sig === 15 || e.sig === 2 ? "" : " (core dumped)") + "\n");
        status = 128 + e.sig;
      } else if (e instanceof CLimit) { m.flushOut(); ctx.err("\n[sandbox: " + ctx.argv[0] + " ran for too long and was stopped]\n"); status = 137; }
      else if (e instanceof GdbQuit) { throw e; }
      else if (e instanceof RangeError) { if (opts.dbg) return opts.dbg.signal(new CSignal(11, "Segmentation fault")); ctx.err("Segmentation fault (core dumped)\n"); status = 139; }
      else throw e;
    }
    return status;
  }

  /* ---------------------------------------------------------------- */
  /* Disassembly text (objdump style)                                   */
  /* ---------------------------------------------------------------- */
  const sh0x = (v) => (v < 0 ? "-0x" + (-v).toString(16) : "0x" + v.toString(16));
  function immHex(v, sz) { let b = BigInt.asUintN(sz * 8, BigInt(v)); return "0x" + b.toString(16); }
  function opSize(ins) {
    const [, sz] = splitOp(ins.op);
    if (sz) return sz;
    for (const o of ins.ops) if (o.r) { const ri = regInfo(o.r); if (!ri.x) return ri.sz; }
    return 4;
  }
  // ctx: {addr (of this insn), next (addr after), symAt(addr) -> "<fn+0x..>", reloc: {kind, value}}
  function disasm(ins, ctx, intel) {
    let [base, sz] = splitOp(ins.op);
    const o = ins.ops;
    const hasReg = o.some((x) => x.r && !regInfo(x.r).x);
    let mn = ins.op;
    const special = { cltq: ["cltq", "cdqe"], cltd: ["cltd", "cdq"], cqto: ["cqto", "cqo"], movabsq: ["movabs", "movabs"], movslq: ["movslq", "movsxd"] };
    if (special[ins.op]) mn = special[ins.op][intel ? 1 : 0];
    else if (/^(movz|movs)(b|w)(l|q)$/.test(ins.op)) mn = intel ? (ins.op[3] === "z" ? "movzx" : "movsx") : ins.op;
    else if (/^cvtsi2(sd|ss)(l|q)$/.test(ins.op)) mn = intel || o[0].r ? ins.op.slice(0, 8) : ins.op;
    else if (/^cvtt(sd|ss)2si(l|q)$/.test(ins.op)) mn = ins.op.slice(0, 9);
    else if (sz && (hasReg || intel || /^(push|pop|call|lea)$/.test(base))) mn = base === "sal" ? "shl" : base;
    else if (sz) mn = (base === "sal" ? "shl" : base) + sfx(sz);
    if (ins.op === "pushq" || ins.op === "popq") mn = base;
    const size = sz || opSize(ins);
    const ptrW = { 1: "BYTE", 2: "WORD", 4: "DWORD", 8: "QWORD", 16: "XMMWORD" };
    const fmtOp = (x, i) => {
      if (x.r) return intel ? x.r : "%" + x.r;
      if (x.i != null) {
        if (x.sym) { const v = ctx.reloc != null ? ctx.reloc : 0; return (intel ? "" : "$") + "0x" + v.toString(16); }
        const isz = ins.op === "movabsq" ? 8 : (size === 8 ? 8 : size === 2 ? 2 : size === 1 ? 1 : 4);
        return (intel ? "" : "$") + immHex(x.i, isz);
      }
      if (x.m) {
        const m = x.m;
        let s;
        if (m.rip) {
          const d = ctx.ripDisp != null ? ctx.ripDisp : 0;
          s = intel ? "[rip+" + sh0x(d) + "]" : sh0x(d) + "(%rip)";
        } else if (intel) {
          let inner = "";
          if (m.b) inner += m.b;
          if (m.x) inner += (inner ? "+" : "") + m.x + "*" + (m.s || 1);
          if (m.d || (!m.b && m.x)) inner += (m.d < 0 ? "-" : "+") + "0x" + Math.abs(m.d).toString(16);
          s = "[" + inner + "]";
        } else {
          s = (m.d || (!m.b && m.x) || (m.b === "rbp" && !m.x) ? sh0x(m.d) : "") + "(" + (m.b ? "%" + m.b : "") + (m.x ? ",%" + m.x + "," + (m.s || 1) : "") + ")";
        }
        if (intel && ins.op !== "leaq" && ins.op !== "lea") {
          let w = size;
          if (/^movs[sd]$|sd$|ss$/.test(ins.op)) w = ins.op.endsWith("ss") ? 4 : 8;
          if (/^cvtsi2/.test(ins.op)) w = ins.op.endsWith("q") ? 8 : 4;
          if (/^(movz|movs)(b|w)/.test(ins.op)) w = ins.op[4] === "b" ? 1 : 2;
          if (ins.op === "movslq") w = 4;
          s = ptrW[w] + " PTR " + s;
        }
        void i;
        return s;
      }
      if (x.l != null || x.f != null) return ctx.target != null ? ctx.target.toString(16) + " " + ctx.symAt(ctx.target) : "?";
      if (x.ind) return intel ? x.ind : "*%" + x.ind;
      return "?";
    };
    let ops = o.map(fmtOp);
    if (intel) ops = ops.reverse();
    if (intel && o.length === 3) ops = [fmtOp(o[2]), fmtOp(o[1]), fmtOp(o[0])];
    let s = ops.length ? rpad(mn, 6) + " " + ops.join(",") : mn;
    if (ctx.comment) s += ctx.comment;
    return s;
  }
  function byteRows(addr, bytes, w) {
    const out = [];
    for (let i = 0; i < bytes.length; i += 7) {
      const chunk = bytes.slice(i, i + 7).map((b) => hex(b, 2) + " ").join("");
      out.push({ addr: addr + i, text: pad(hex(addr + i), w) + ":\t" + (i === 0 ? rpad(chunk, 21) + "\t" : chunk) });
    }
    return out;
  }
  // canned crt0 code (from a real Fedora build), re-addressed for each program
  const CRT_TEXT = `401040:f3 0f 1e fa:endbr64
401044:31 ed:xor    %ebp,%ebp
401046:49 89 d1:mov    %rdx,%r9
401049:5e:pop    %rsi
40104a:48 89 e2:mov    %rsp,%rdx
40104d:48 83 e4 f0:and    $0xfffffffffffffff0,%rsp
401051:50:push   %rax
401052:54:push   %rsp
401053:45 31 c0:xor    %r8d,%r8d
401056:31 c9:xor    %ecx,%ecx
401058:48 c7 c7 MAIN:mov    $0xMAINHEX,%rdi
40105f:ff 15 73 1f 00 00:call   *0x1f73(%rip)        # 402fd8 <__libc_start_main@GLIBC_2.34>
401065:f4:hlt
401066:66 2e 0f 1f 84 00 00 00 00 00:cs nopw 0x0(%rax,%rax,1)
@_dl_relocate_static_pie
401070:f3 0f 1e fa:endbr64
401074:c3:ret
401075:66 66 2e 0f 1f 84 00 00 00 00 00:data16 cs nopw 0x0(%rax,%rax,1)
@_dl_relocate_static_pie_ifunc
401080:f3 0f 1e fa:endbr64
401084:c3:ret
401085:66 2e 0f 1f 84 00 00 00 00 00:cs nopw 0x0(%rax,%rax,1)
40108f:90:nop
@deregister_tm_clones
401090:b8 10 30 40 00:mov    $0x403010,%eax
401095:48 3d 10 30 40 00:cmp    $0x403010,%rax
40109b:74 13:je     4010b0 <deregister_tm_clones+0x20>
40109d:b8 00 00 00 00:mov    $0x0,%eax
4010a2:48 85 c0:test   %rax,%rax
4010a5:74 09:je     4010b0 <deregister_tm_clones+0x20>
4010a7:bf 10 30 40 00:mov    $0x403010,%edi
4010ac:ff e0:jmp    *%rax
4010ae:66 90:xchg   %ax,%ax
4010b0:c3:ret
4010b1:0f 1f 40 00:nopl   0x0(%rax)
4010b5:66 66 2e 0f 1f 84 00 00 00 00 00:data16 cs nopw 0x0(%rax,%rax,1)
@register_tm_clones
4010c0:be 10 30 40 00:mov    $0x403010,%esi
4010c5:48 81 ee 10 30 40 00:sub    $0x403010,%rsi
4010cc:48 89 f0:mov    %rsi,%rax
4010cf:48 c1 ee 3f:shr    $0x3f,%rsi
4010d3:48 c1 f8 03:sar    $0x3,%rax
4010d7:48 01 c6:add    %rax,%rsi
4010da:48 d1 fe:sar    $1,%rsi
4010dd:74 11:je     4010f0 <register_tm_clones+0x30>
4010df:b8 00 00 00 00:mov    $0x0,%eax
4010e4:48 85 c0:test   %rax,%rax
4010e7:74 07:je     4010f0 <register_tm_clones+0x30>
4010e9:bf 10 30 40 00:mov    $0x403010,%edi
4010ee:ff e0:jmp    *%rax
4010f0:c3:ret
4010f1:0f 1f 40 00:nopl   0x0(%rax)
4010f5:66 66 2e 0f 1f 84 00 00 00 00 00:data16 cs nopw 0x0(%rax,%rax,1)
@__do_global_dtors_aux
401100:f3 0f 1e fa:endbr64
401104:80 3d 01 1f 00 00 00:cmpb   $0x0,0x1f01(%rip)        # 40300c <completed.0>
40110b:75 13:jne    401120 <__do_global_dtors_aux+0x20>
40110d:55:push   %rbp
40110e:48 89 e5:mov    %rsp,%rbp
401111:e8 7a ff ff ff:call   401090 <deregister_tm_clones>
401116:c6 05 ef 1e 00 00 01:movb   $0x1,0x1eef(%rip)        # 40300c <completed.0>
40111d:5d:pop    %rbp
40111e:c3:ret
40111f:90:nop
401120:c3:ret
401121:0f 1f 40 00:nopl   0x0(%rax)
401125:66 66 2e 0f 1f 84 00 00 00 00 00:data16 cs nopw 0x0(%rax,%rax,1)
@frame_dummy
401130:f3 0f 1e fa:endbr64
401134:eb 8a:jmp    4010c0 <register_tm_clones>`;
  function intelize(s) {
    // rough AT&T -> Intel for the canned crt lines
    const m = /^(\S+)(\s+)(.*?)(\s+#.*)?$/.exec(s);
    if (!m || !m[3]) return s;
    const conv = (x) => x.replace(/^\$/, "").replace(/^%/, "").replace(/^(-?0x[0-9a-f]+)?\(%(\w+)(?:,%(\w+),(\d))?\)$/, (all, d, b, xr, sc) => "[" + b + (xr ? "+" + xr + "*" + sc : "") + (d && d !== "0x0" ? (d[0] === "-" ? d : "+" + d) : "") + "]").replace(/^\*%?/, "");
    const parts = m[3].split(/,(?![^(]*\))/);
    if (/^\d|^[0-9a-f]+ </.test(m[3])) return s;
    return rpad(m[1].replace(/^cltq$/, "cdqe"), 6) + " " + parts.map(conv).reverse().join(",") + (m[4] || "");
  }
  function objdumpExec(ex, opts) {
    const L = layoutExec(ex);
    const intel = opts.intel;
    let s = "";
    const symAt = (a) => {
      if (a >= L.plt && a < L.text) { const k = Math.floor((a - L.plt) / 16) - 1; return k < 0 ? "<_init+0x" + hex(0x20 + (a - L.plt)) + ">" : "<" + L.imports[k] + "@plt>"; }
      for (const sy of L.syms) if (a >= sy.addr && a < sy.addr + sy.size) return "<" + sy.name + (a > sy.addr ? "+0x" + hex(a - sy.addr) : "") + ">";
      return "<_fini>";
    };
    const W = 8;
    const show = (addr, bytes, text) => {
      const rows = byteRows(addr, bytes, W);
      if (opts.noRaw) return pad(hex(addr), W) + ":\t" + text + "\n";
      return rows.map((r, i) => (i === 0 ? r.text + text : r.text)).join("\n") + "\n";
    };
    const sect = (name) => { if (!opts.only || opts.only === name) { s += "\nDisassembly of section " + name + ":\n"; return true; } return false; };
    if (sect(".init")) {
      s += "\n0000000000401000 <_init>:\n";
      const lines = [["f3 0f 1e fa", "endbr64"], ["48 83 ec 08", "sub    $0x8,%rsp"], ["48 8b 05 d1 1f 00 00", "mov    0x1fd1(%rip),%rax        # 402fe0 <__gmon_start__>"], ["48 85 c0", "test   %rax,%rax"], ["74 02", "je     401016 <_init+0x16>"], ["ff d0", "call   *%rax"], ["48 83 c4 08", "add    $0x8,%rsp"], ["c3", "ret"]];
      let a = 0x401000;
      for (const [b, t] of lines) { const bytes = b.split(" ").map((x) => parseInt(x, 16)); s += show(a, bytes, intel ? intelize(t) : t); a += bytes.length; }
    }
    if (sect(".plt")) {
      s += "\n0000000000401020 <" + (L.imports[0] || "printf") + "@plt-0x10>:\n";
      s += show(0x401020, [0xff, 0x35, 0xca, 0x1f, 0, 0], intel ? "push   QWORD PTR [rip+0x1fca]        # 402ff0 <_GLOBAL_OFFSET_TABLE_+0x8>" : "push   0x1fca(%rip)        # 402ff0 <_GLOBAL_OFFSET_TABLE_+0x8>");
      s += show(0x401026, [0xff, 0x25, 0xcc, 0x1f, 0, 0], intel ? "jmp    QWORD PTR [rip+0x1fcc]        # 402ff8 <_GLOBAL_OFFSET_TABLE_+0x10>" : "jmp    *0x1fcc(%rip)        # 402ff8 <_GLOBAL_OFFSET_TABLE_+0x10>");
      s += show(0x40102c, [0x0f, 0x1f, 0x40, 0x00], intel ? "nop    DWORD PTR [rax+0x0]" : "nopl   0x0(%rax)");
      L.imports.forEach((imp, i) => {
        const a = 0x401030 + 16 * i;
        const got = 0x403000 + 8 * i;
        const d = got - (a + 6);
        const ver = GLIBC_VER[imp] || "GLIBC_2.2.5";
        s += "\n" + hex64(a) + " <" + imp + "@plt>:\n";
        s += show(a, [0xff, 0x25].concat(le(d, 4).split("").map((c) => c.charCodeAt(0))), (intel ? "jmp    QWORD PTR [rip+0x" + hex(d) + "]" : "jmp    *0x" + hex(d) + "(%rip)") + "        # " + hex(got) + " <" + imp + "@" + ver + ">");
        s += show(a + 6, [0x68].concat(le(i, 4).split("").map((c) => c.charCodeAt(0))), intel ? "push   0x" + hex(i) : "push   $0x" + hex(i));
        const back = 0x401020 - (a + 16);
        s += show(a + 11, [0xe9].concat(le(back, 4).split("").map((c) => c.charCodeAt(0))), "jmp    401020 <_init+0x20>");
      });
    }
    if (sect(".text")) {
      const delta = L.text - 0x401040;
      const shift = (t) => t.replace(/\b(40[0-9a-f]{4})\b/g, (h) => { const v = parseInt(h, 16); return v >= 0x401040 && v < 0x401136 ? hex(v + delta) : h; });
      for (const ln of CRT_TEXT.split("\n")) {
        if (ln[0] === "@") { s += "\n" + hex64(L.syms.find((x) => x.name === ln.slice(1)).addr) + " <" + ln.slice(1) + ">:\n"; continue; }
        if (ln.startsWith("401040")) s += "\n" + hex64(L.text) + " <_start>:\n";
        const [a, b, t] = ln.split(/:(.*?):/).filter((x, i) => i < 3);
        let bytes = b.split(" ");
        let text = t;
        if (bytes.includes("MAIN")) { bytes = bytes.filter((x) => x !== "MAIN").concat(le(L.mainAddr, 4).split("").map((c) => hex(c.charCodeAt(0), 2))); text = text.replace("MAINHEX", hex(L.mainAddr)); }
        s += show(parseInt(a, 16) + delta, bytes.map((x) => parseInt(x, 16)), intel ? intelize(shift(text)) : shift(text));
      }
      for (const f of L.funcs) s += disasmFn(f, f.addr, symAt, { exec: true, L, intel, noRaw: opts.noRaw, src: opts.source ? f.obj : null, ex });
    }
    if (sect(".fini")) {
      s += "\n" + hex64(L.fini) + " <_fini>:\n";
      const lines = [["f3 0f 1e fa", "endbr64"], ["48 83 ec 08", "sub    $0x8,%rsp"], ["48 83 c4 08", "add    $0x8,%rsp"], ["c3", "ret"]];
      let a = L.fini;
      for (const [b, t] of lines) { const bytes = b.split(" ").map((x) => parseInt(x, 16)); s += show(a, bytes, intel ? intelize(t) : t); a += bytes.length; }
    }
    return s;
  }
  function disasmFn(f, base, symAt, o) {
    const W = o.exec ? 8 : Math.max(4, hex(o.maxAddr || 0).length + 2);
    let s = "\n" + hex64(base) + " <" + f.name + ">:\n";
    let lastLine = 0;
    const srcLines = o.src ? srcOf(o.src) : null;
    for (const it of f.f.insns) {
      const addr = base + it.off;
      const next = addr + it.bytes.length;
      const ins = it.ins;
      const ctx = { symAt };
      let bytes = it.bytes.slice();
      if (srcLines) {
        const ln = ins.line;
        if (ln && ln !== lastLine) {
          const from = lastLine && ln > lastLine && ln - lastLine < 6 ? lastLine + 1 : ln;
          const fromFn = !lastLine ? Math.max(1, (f.f.sym && f.f.sym.loc ? f.f.sym.loc.l : ln) - 0) : from;
          let a0 = !lastLine ? fromFn : from;
          if (!lastLine) { a0 = Math.max(1, ln); let k = ln - 1; while (k >= 1 && srcLines[k - 1] !== undefined && !/^\s*}\s*$/.test(srcLines[k - 1]) && k > ln - 8) k--; a0 = k + 1; }
          for (let k = a0; k <= ln; k++) s += (srcLines[k - 1] != null ? srcLines[k - 1] : "") + "\n";
          lastLine = ln;
        }
      }
      // branch targets and relocations
      const op0 = ins.ops[0];
      if (op0 && op0.l != null) ctx.target = it.ins.target != null ? base + it.ins.target : next;
      if (op0 && op0.f != null) {
        if (o.exec) {
          const L = o.L;
          const user = L.fnAt.get(op0.f);
          if (user != null) ctx.target = user;
          else { const k = L.imports.indexOf(linkName(op0.f, o.ex && o.ex.std)); ctx.target = 0x401030 + 16 * Math.max(0, k); }
          const d = ctx.target - next;
          bytes = [0xe8].concat(le(d, 4).split("").map((c) => c.charCodeAt(0)));
        } else ctx.target = next;
      }
      const symImm = ins.ops.find((x) => x.i != null && x.sym);
      if (symImm) {
        if (o.exec) {
          const v = o.L.roAt.get(f.obj.src + "\0" + symImm.i) || o.L.fnAt.get(symImm.i) || (o.L.dataSyms.find((d) => d.name === symImm.i) || {}).addr || 0;
          ctx.reloc = v;
          const k = bytes.length - 4;
          const b4 = le(v, 4).split("").map((c) => c.charCodeAt(0));
          for (let j = 0; j < 4; j++) bytes[k + j] = b4[j];
        } else ctx.reloc = 0;
      }
      const ripOp = ins.ops.find((x) => x.m && x.m.rip);
      if (ripOp) {
        if (o.exec) {
          const tgt = o.L.roAt.get(f.obj.src + "\0" + ripOp.m.sym) || (o.L.dataSyms.find((d) => d.name === ripOp.m.sym) || {}).addr || 0;
          const d = tgt - next;
          ctx.ripDisp = d;
          const rel = it.ins.enc.relocs.find((r) => r.kind === "pc32");
          if (rel) { const b4 = le(d, 4).split("").map((c) => c.charCodeAt(0)); for (let j = 0; j < 4; j++) bytes[rel.at + j] = b4[j]; }
          ctx.comment = "        # " + hex(tgt) + " " + (symNear(o.L, tgt));
        } else { ctx.ripDisp = 0; ctx.comment = "        # " + hex(next) + " " + symAt(next); }
      }
      const text = disasm(ins, ctx, o.intel);
      if (o.noRaw) s += pad(hex(addr), W) + ":\t" + text + "\n";
      else s += byteRows(addr, bytes, W).map((r, i) => (i === 0 ? r.text + text : r.text)).join("\n") + "\n";
    }
    return s;
  }
  function symNear(L, a) {
    for (const d of L.dataSyms) if (a >= d.addr && a < d.addr + Math.max(1, d.size)) return "<" + d.name + (a > d.addr ? "+0x" + hex(a - d.addr) : "") + ">";
    if (a >= L.ro0 && a < L.roEnd + 0x100) return "<__dso_handle+0x" + hex(a - (L.ro0 + 8)) + ">";
    return "<_end>";
  }
  function srcOf(obj, fs) {
    // gdb and objdump -S read the source file itself (it may have changed since: so does the real gdb)
    if (fs && obj.dir && obj.src && obj.src !== "<stdin>") {
      const t = tryRead(fs, obj.src[0] === "/" ? obj.src : join(obj.dir, obj.src));
      if (t != null) { const ls = t.split("\n"); if (ls.length && ls[ls.length - 1] === "") ls.pop(); return ls; }
    }
    // otherwise the source lines of the main file, recovered from the preprocessed text
    const out = [];
    let file = null, line = 0;
    for (const l of obj.pp.split("\n")) {
      const m = /^# (\d+) "([^"]*)"/.exec(l);
      if (m) { line = +m[1]; file = m[2]; continue; }
      if (file === obj.src) out[line - 1] = l;
      line++;
    }
    for (let i = 0; i < out.length; i++) if (out[i] == null) out[i] = "";
    return out;
  }

  /* ---------------------------------------------------------------- */
  /* Binary inspection helpers                                          */
  /* ---------------------------------------------------------------- */
  // read a file and classify it: {kind: "rel"|"exec"|"dyn"|"ar"|"elf"(foreign)|"text", payload, members}
  function openBin(ctx, prog, path, errStyle) {
    let data;
    try {
      const st = ctx.fs.stat(path);
      if (st.type === "dir") { ctx.err(prog + ": Warning: '" + path + "' is a directory\n"); return null; }
      data = ctx.fs.read(path);
    } catch (e) {
      if (!(e instanceof G.FsError)) throw e;
      if (errStyle === "readelf") ctx.err("readelf: Error: '" + path + "': No such file\n");
      else ctx.err(prog + ": '" + path + "': No such file\n");
      return null;
    }
    if (data.startsWith("!<arch>\n")) return { kind: "ar", members: arParse(data), data };
    const p = readPayload(data);
    if (p) return { kind: p.kind, payload: p, data };
    if (data.startsWith("\x7fELF")) return { kind: "elf", data, stub: /GNUSH:([^\n]+)/.exec(data) };
    return { kind: "text", data };
  }
  function notRecognized(ctx, prog, path) { ctx.err(prog + ": " + path + ": file format not recognized\n"); return 1; }
  // symbols of an object payload: [{name, value, kind, size}]
  function objSyms(p) {
    if (p.asm) return p.asm.globals.map((n) => ({ name: n, value: 0, kind: "T", size: 0 })).concat(p.asm.calls.filter((c) => !p.asm.globals.includes(c)).map((n) => ({ name: n, kind: "U" })));
    const a = analyze(p);
    const syms = [];
    for (const f of a.funcs) syms.push({ name: f.name, value: f.off, kind: f.isStatic ? "t" : "T", size: f.size });
    let d = 0, b = 0, r = a.roSize;
    // the assembler lays out .bss first and the local common symbols (.comm) after it
    for (const x of a.data.filter((y) => !y.comm).concat(a.data.filter((y) => y.comm))) {
      if (x.kind === "D") { d = Math.ceil(d / x.align) * x.align; syms.push({ name: x.name, value: d, kind: x.isStatic ? "d" : "D", size: x.size }); d += x.size; }
      else if (x.kind === "B") { b = Math.ceil(b / x.align) * x.align; syms.push({ name: x.name, value: b, kind: x.isStatic ? "b" : "B", size: x.size }); b += x.size; }
      else { r = Math.ceil(r / x.align) * x.align; syms.push({ name: x.name, value: r, kind: x.isStatic ? "r" : "R", size: x.size }); r += x.size; }
    }
    for (const u of a.undef) syms.push({ name: linkName(u, p.std), kind: "U" });
    return syms;
  }
  function execSyms(ex) {
    const L = layoutExec(ex);
    const n = L.n;
    const sy = [
      { name: "_DYNAMIC", value: 0x402e08 + 8 * (n - 1), kind: "d" }, { name: "_GLOBAL_OFFSET_TABLE_", value: 0x402fe8 + 8 * (n - 1), kind: "d" },
      { name: "_IO_stdin_used", value: L.ro0, kind: "R", size: 4 }, { name: "__FRAME_END__", value: 0x4005c0 + 0x18 * (n - 1) + 0x20 * (L.funcs.length - 2), kind: "r" },
      { name: "__GNU_EH_FRAME_HDR", value: Math.ceil(L.roEnd / 4) * 4, kind: "r" }, { name: "__TMC_END__", value: L.end, kind: "D" },
      { name: "__abi_tag", value: 0x400608 + 0x18 * (n - 1) + 0x20 * (L.funcs.length - 2), kind: "r" }, { name: "__bss_start", value: L.edata, kind: "B" },
      { name: "__data_start", value: L.dataStart, kind: "D" }, { name: "__do_global_dtors_aux_fini_array_entry", value: 0x402e00 + 8 * (n - 1), kind: "d" },
      { name: "__dso_handle", value: L.ro0 + 8, kind: "R" }, { name: "__frame_dummy_init_array_entry", value: 0x402df8 + 8 * (n - 1), kind: "d" },
      { name: "__gmon_start__", kind: "w" }, { name: "__libc_start_main@GLIBC_2.34", kind: "U" },
      { name: "_edata", value: L.edata, kind: "D" }, { name: "_end", value: L.end, kind: "B" }, { name: "_fini", value: L.fini, kind: "T" }, { name: "_init", value: 0x401000, kind: "T" },
      { name: "completed.0", value: L.completed, kind: "b", size: 1 }, { name: "data_start", value: L.dataStart, kind: "W" },
    ];
    for (const c of L.syms) sy.push({ name: c.name, value: c.addr, kind: c.kind, size: c.size });
    for (const d of L.dataSyms) sy.push({ name: d.name, value: d.addr, kind: d.isStatic ? d.kind.toLowerCase() : d.kind, size: d.size });
    for (const imp of L.imports) {
      if (/^(stdin|stdout|stderr)$/.test(imp)) { sy.push({ name: imp + "@GLIBC_2.2.5", value: L.end, kind: "B", size: 8 }); continue; }
      sy.push({ name: imp + "@" + (GLIBC_VER[imp] || "GLIBC_2.2.5"), kind: "U" });
    }
    for (const so of ex.needed || []) void so;
    return sy;
  }
  function nmCompare(a, b) { return a < b ? -1 : a > b ? 1 : 0; }

  /* ---- nm ---- */
  function nmMain(ctx) {
    const r = ctx.getopt({ short: "aABCDgnoprSuluPt:Vhfs", long: { "debug-syms": "a", "extern-only": "g", "numeric-sort": "n", "no-sort": "p", "reverse-sort": "r", "print-size": "S", "undefined-only": "u", "defined-only": "defined-only", demangle: "C", dynamic: "D", "print-file-name": "A", portability: "P", "line-numbers": "l", radix: "t:", format: "f:", "size-sort": "size-sort", "special-syms": "special-syms" } });
    if (r.error) return ctx.usage(r.error);
    const o = r.opts;
    const files = r.rest.length ? r.rest : ["a.out"];
    let st = 0;
    const multi = files.length > 1;
    const fmtVal = (v) => (v == null ? " ".repeat(16) : o.t === "d" ? String(v).padStart(16, "0") : o.t === "o" ? v.toString(8).padStart(16, "0") : hex64(v));
    const printSyms = (syms, label) => {
      let list = syms.slice();
      if (o.g) list = list.filter((s) => /[A-Z]/.test(s.kind) || s.kind === "w");
      if (o.u) list = list.filter((s) => s.kind === "U" || s.kind === "w");
      if (o["defined-only"]) list = list.filter((s) => s.kind !== "U" && s.kind !== "w");
      if (o["size-sort"]) list = list.filter((s) => s.size).sort((a, b) => a.size - b.size || nmCompare(a.name, b.name));
      else if (o.n) list.sort((a, b) => (a.value == null ? -1 : 0) - (b.value == null ? -1 : 0) || (a.value || 0) - (b.value || 0) || nmCompare(a.name, b.name));
      else if (!o.p) list.sort((a, b) => nmCompare(a.name, b.name));
      if (o.r) list.reverse();
      let s = "";
      for (const x of list) {
        const pre = o.A || o.o ? label + ":" : "";
        if (o.P) { s += pre + x.name + " " + x.kind + " " + (x.value != null ? hex(x.value) : "") + (o.S && x.size ? " " + hex(x.size) : "") + "\n"; continue; }
        s += pre + fmtVal(x.value) + (o.S && x.size != null && x.value != null ? " " + hex64(x.size) : "") + " " + x.kind + " " + x.name + "\n";
      }
      return s;
    };
    for (const f of files) {
      const b = openBin(ctx, "nm", f);
      if (!b) { st = 1; continue; }
      if (b.kind === "text" || b.kind === "elf") {
        if (b.kind === "elf") { ctx.err("nm: " + f + ": no symbols\n"); continue; }
        notRecognized(ctx, "nm", f); st = 1; continue;
      }
      if (b.kind === "ar") {
        const named = o.A || o.o;
        if (!named) ctx.out("\n");
        b.members.forEach((m, i) => {
          const p = readPayload(m.data);
          if (!named) ctx.out((i ? "\n" : "") + m.name + ":\n");
          if (p && p.kind === "rel") ctx.out(printSyms(objSyms(p), f + ":" + m.name));
        });
        continue;
      }
      const p = b.payload;
      if (p.stripped && !o.D) { ctx.err("nm: " + f + ": no symbols\n"); continue; }
      if (multi && !(o.A || o.o)) ctx.out("\n" + f + ":\n");
      if (p.kind === "rel") ctx.out(printSyms(objSyms(p), f));
      else if (p.kind === "dyn") ctx.out(printSyms(p.objs.flatMap((x) => objSyms(x).filter((s) => s.kind !== "U").map((s) => Object.assign({}, s, { value: 0x1100 + (s.value || 0) }))), f));
      else if (o.D) ctx.out(printSyms(execSyms(p).filter((s) => /@/.test(s.name) || s.name === "__gmon_start__").map((s) => Object.assign({}, s, { name: s.name.replace(/@/, "@") })), f));
      else ctx.out(printSyms(execSyms(p), f));
    }
    return st;
  }

  /* ---- objdump ---- */
  function objdumpMain(ctx) {
    const r = ctx.getopt({ short: "dDShtfrxsCglM:j:waRTpve", long: { disassemble: "d", "disassemble-all": "D", source: "S", "section-headers": "h", headers: "h", syms: "t", "file-headers": "f", "all-headers": "x", "full-contents": "s", "disassembler-options": "M:", section: "j:", "no-show-raw-insn": "no-raw", "line-numbers": "l", demangle: "C", reloc: "r", wide: "w", "dynamic-syms": "T", "private-headers": "p", "visualize-jumps": "vis" } });
    if (r.error) return ctx.usage(r.error);
    const o = r.opts;
    if (!o.d && !o.D && !o.S && !o.h && !o.t && !o.f && !o.x && !o.s && !o.r && !o.T && !o.p) {
      ctx.err("Usage: objdump <option(s)> <file(s)>\n Display information from object <file(s)>.\n At least one of the following switches must be given:\n  -a, --archive-headers    Display archive header information\n  -f, --file-headers       Display the contents of the overall file header\n  -h, --[section-]headers  Display the contents of the section headers\n  -x, --all-headers        Display the contents of all headers\n  -d, --disassemble        Display assembler contents of executable sections\n  -D, --disassemble-all    Display assembler contents of all sections\n  -S, --source             Intermix source code with disassembly\n  -s, --full-contents      Display the full contents of all sections requested\n  -t, --syms               Display the contents of the symbol table(s)\n  -r, --reloc              Display the relocation entries in the file\n");
      return 2;
    }
    const intel = /intel/.test(o.M || "");
    const files = r.rest.length ? r.rest : ["a.out"];
    let st = 0;
    for (const f of files) {
      const b = openBin(ctx, "objdump", f);
      if (!b) { st = 1; continue; }
      if (b.kind === "text") { notRecognized(ctx, "objdump", f); st = 1; continue; }
      if (b.kind === "elf") { ctx.out("\n" + f + ":     file format elf64-x86-64\n\n"); continue; }
      const objs = b.kind === "ar" ? b.members.map((m) => ({ name: m.name, p: readPayload(m.data) })).filter((x) => x.p) : [{ name: f, p: b.payload }];
      if (b.kind === "ar") ctx.out("In archive " + f + ":\n");
      for (const { name, p } of objs) {
        let s = "\n" + name + ":     file format elf64-x86-64\n";
        const isExec = p.kind === "exec";
        if (o.f || o.x) {
          s += "architecture: i386:x86-64, flags 0x" + (isExec ? "00000112" : p.kind === "dyn" ? "00000150" : "00000011") + ":\n" + (isExec ? "EXEC_P, HAS_SYMS, D_PAGED" : p.kind === "dyn" ? "HAS_SYMS, DYNAMIC, D_PAGED" : "HAS_RELOC, HAS_SYMS") + "\nstart address 0x" + hex64(isExec ? layoutExec(p).entry : 0) + "\n\n";
        }
        if (o.h || o.x) s += sectionHeadersObjdump(p);
        if (o.t || o.x) s += "\nSYMBOL TABLE:\n" + symtabObjdump(p) + "\n\n";
        if ((o.r || o.x) && !o.d && !o.D && !o.S && p.kind === "rel" && !p.asm) s += relocsObjdump(p);
        if (o.d || o.D || o.S) {
          if (isExec) s += "\n" + objdumpExec(p, { intel, noRaw: o["no-raw"], source: o.S && p.g, only: o.j });
          else if (p.kind === "dyn") { s += "\n"; for (const x of p.objs) s += disasmObj(x, intel, o, 0x1100); }
          else s += disasmObj(p, intel, o, 0);
        }
        ctx.out(s);
      }
    }
    return st;
  }
  // objdump -r: the relocations gcc leaves in an object file for the linker to fill in
  function relocsObjdump(p) {
    const a = analyze(p);
    const add = (n) => (n < 0 ? "-0x" + hex64(-n) : n > 0 ? "+0x" + hex64(n) : "");
    const ro = new Map(); let off = 0;
    for (const r of a.cg.ro) { ro.set(r.label, off); off += r.s.length + 1; }
    for (const c of a.cg.consts) { off = Math.ceil(off / 8) * 8; ro.set(c.label, off); off += c.words.length * 4; }
    // where each static variable sits inside its section (relocations name the section)
    const statics = new Map(); const pos = { B: 0, D: 0, R: 0 };
    for (const d of a.data.filter((y) => !y.comm).concat(a.data.filter((y) => y.comm))) { pos[d.kind] = Math.ceil(pos[d.kind] / d.align) * d.align; if (d.isStatic || d.local) statics.set(d.name, { sect: d.kind === "B" ? ".bss" : d.kind === "D" ? ".data" : ".rodata", off: pos[d.kind] }); pos[d.kind] += d.size; }
    const row = (o2, type, val) => hex64(o2) + " " + rpad(type, 18) + val + "\n";
    let s = "\nRELOCATION RECORDS FOR [.text]:\nOFFSET           TYPE              VALUE\n";
    for (const f of a.funcs) for (const r of f.relocs || []) {
      const at = f.off + r.off;
      if (r.kind === "call") s += row(at, "R_X86_64_PLT32", linkName(r.sym, p.std) + add(-4));
      else if (r.kind === "abs32") s += row(at, "R_X86_64_32", ro.has(r.sym) ? ".rodata" + add(ro.get(r.sym)) : r.sym);
      else if (r.kind === "pc32") {
        const back = -4 - (r.end != null ? r.end - (r.off + 4) : 0) + (r.add || 0);
        if (ro.has(r.sym)) s += row(at, "R_X86_64_PC32", ".rodata" + add(ro.get(r.sym) + back));
        else if (statics.has(r.sym)) { const st = statics.get(r.sym); s += row(at, "R_X86_64_PC32", st.sect + add(st.off + back)); }
        else s += row(at, "R_X86_64_PC32", r.sym + add(back));
      }
    }
    s += "\n\nRELOCATION RECORDS FOR [.eh_frame]:\nOFFSET           TYPE              VALUE\n";
    a.funcs.forEach((f, i) => { s += row(0x20 + 0x20 * i, "R_X86_64_PC32", ".text" + add(f.off)); });
    return s + "\n\n";
  }
  function disasmObj(p, intel, o, base) {
    if (p.asm) return "\n\nDisassembly of section .text:\n\n0000000000000000 <" + (p.asm.globals[0] || ".text") + ">:\n   0:\t90                   \tnop\n";
    const a = analyze(p);
    let s = "\n\nDisassembly of section .text:\n";
    const max = base + a.textSize;
    const symAt = (addr) => { for (const f of a.funcs) if (addr - base >= f.off && addr - base < f.off + f.size) return "<" + f.name + (addr - base > f.off ? "+0x" + hex(addr - base - f.off) : "") + ">"; return "<.text>"; };
    for (const f of a.funcs) s += disasmFn({ name: f.name, f, obj: p }, base + f.off, symAt, { intel, noRaw: o["no-raw"], maxAddr: max, src: o.S && p.g ? p : null });
    return s;
  }
  function sectionHeadersObjdump(p) {
    let s = "Sections:\nIdx Name          Size      VMA               LMA               File off  Algn\n";
    const rows = sectionRows(p);
    rows.forEach((r, i) => {
      const name = r[0].length >= 13 ? r[0] : rpad(r[0], 13);
      s += pad(i, 3) + " " + name + " " + hex(r[1], 8) + "  " + hex64(r[2]) + "  " + hex64(r[2]) + "  " + hex(r[3], 8) + "  2**" + r[4] + "\n                  " + r[5] + "\n";
    });
    return s;
  }
  // [name, size, vma, file offset, log2 alignment, flags] for each section objdump -h and size -A show
  function sectionRows(p) {
    const rows = [];
    if (p.kind === "exec") {
      const L = layoutExec(p);
      rows.push([".interp", 0x1c, 0x40033c, 0x33c, 0, "CONTENTS, ALLOC, LOAD, READONLY, DATA"], [".rodata", L.roEnd - L.ro0, L.ro0, L.ro0 - 0x400000, 3, "CONTENTS, ALLOC, LOAD, READONLY, DATA"],
        [".init", 0x1b, 0x401000, 0x1000, 2, "CONTENTS, ALLOC, LOAD, READONLY, CODE"], [".plt", 16 * (L.n + 1), 0x401020, 0x1020, 4, "CONTENTS, ALLOC, LOAD, READONLY, CODE"],
        [".text", L.textEnd - L.text, L.text, L.text - 0x400000, 4, "CONTENTS, ALLOC, LOAD, READONLY, CODE"], [".fini", 0xd, L.fini, L.fini - 0x400000, 2, "CONTENTS, ALLOC, LOAD, READONLY, CODE"],
        [".data", L.edata - L.dataStart, L.dataStart, L.dataStart - 0x401000, 0, "CONTENTS, ALLOC, LOAD, DATA"], [".bss", L.end - L.edata, L.edata, L.edata - 0x401000, 0, "ALLOC"],
        [".comment", 0x2e, 0, 0x200c, 0, "CONTENTS, READONLY"]);
    } else {
      const a = analyze(p);
      let off = 0x40;
      const reloc = a.funcs.some((f) => (f.relocs || []).some((r) => r.kind !== "jmp")) ? "RELOC, " : "";
      rows.push([".text", a.textSize, 0, off, 0, "CONTENTS, ALLOC, LOAD, " + reloc + "READONLY, CODE"]); off += a.textSize;
      // sizes and alignment (as a power of two) of .data and .bss, laid out like objSyms does
      const sect = (kind) => { let n = 0, al = 1; for (const d of a.data) if (d.kind === kind) { n = Math.ceil(n / d.align) * d.align + d.size; al = Math.max(al, d.align); } return [n, Math.round(Math.log2(al))]; };
      const [dsz, dal] = sect("D"), [bsz, bal] = sect("B");
      off = Math.ceil(off / (1 << dal)) * (1 << dal);
      rows.push([".data", dsz, 0, off, dal, "CONTENTS, ALLOC, LOAD, DATA"]); off += dsz;
      rows.push([".bss", bsz, 0, off, bal, "ALLOC"]);
      if (a.roSize) { rows.push([".rodata", a.roSize, 0, off, 0, "CONTENTS, ALLOC, LOAD, READONLY, DATA"]); off += a.roSize; }
      rows.push([".comment", 0x2f, 0, off, 0, "CONTENTS, READONLY"]); off += 0x2f;
      rows.push([".note.GNU-stack", 0, 0, off, 0, "CONTENTS, READONLY"]);
      rows.push([".note.gnu.property", 0x30, 0, Math.ceil(off / 8) * 8, 3, "CONTENTS, ALLOC, LOAD, READONLY, DATA"]);
      rows.push([".eh_frame", 0x18 + 0x20 * a.funcs.length, 0, Math.ceil(off / 8) * 8 + 0x30, 3, "CONTENTS, ALLOC, LOAD, RELOC, READONLY, DATA"]);
    }
    return rows;
  }
  function symtabObjdump(p) {
    let s = "";
    if (p.kind === "exec") {
      for (const x of execSyms(p).filter((x) => x.value != null).sort((a, b) => a.value - b.value)) {
        const glob = /[A-Z]/.test(x.kind);
        const sec = /[Tt]/.test(x.kind) ? ".text" : /[Rr]/.test(x.kind) ? ".rodata" : /[Bb]/.test(x.kind) ? ".bss" : ".data";
        s += hex64(x.value) + " " + (glob ? "g" : "l") + "     " + (/[Tt]/.test(x.kind) ? "F" : "O") + " " + sec + "\t" + hex64(x.size || 0) + " " + x.name + "\n";
      }
      return s;
    }
    const a = p.asm ? null : analyze(p);
    s += hex64(0) + " l    df *ABS*\t" + hex64(0) + " " + baseOf(p.src) + "\n" + hex64(0) + " l    d  .text\t" + hex64(0) + " .text\n";
    if (a && a.roSize) s += hex64(0) + " l    d  .rodata\t" + hex64(0) + " .rodata\n";
    for (const x of objSyms(p)) {
      if (x.kind === "U") { s += hex64(0) + "         *UND*\t" + hex64(0) + " " + x.name + "\n"; continue; }
      const glob = /[A-Z]/.test(x.kind);
      const sec = /[Tt]/.test(x.kind) ? ".text" : /[Rr]/.test(x.kind) ? ".rodata" : /[Bb]/.test(x.kind) ? ".bss" : ".data";
      s += hex64(x.value) + " " + (glob ? "g" : "l") + "     " + (/[Tt]/.test(x.kind) ? "F" : "O") + " " + sec + "\t" + hex64(x.size || 0) + " " + x.name + "\n";
    }
    return s;
  }

  /* ---- readelf ---- */
  function readelfMain(ctx) {
    const r = ctx.getopt({ short: "ahlSsdrnWHV", long: { all: "a", "file-header": "h", "program-headers": "l", segments: "l", "section-headers": "S", sections: "S", syms: "s", symbols: "s", dynamic: "d", relocs: "r", notes: "n", wide: "W", headers: "e", "string-dump": "p:", "hex-dump": "x:", "debug-dump": "debug-dump::" } });
    if (r.error) return ctx.usage(r.error);
    const o = r.opts;
    if (o.e) { o.h = o.l = o.S = true; }
    if (o.a) { o.h = o.l = o.S = o.s = o.d = o.r = o.n = true; }
    if (!o.h && !o.l && !o.S && !o.s && !o.d && !o.r && !o.n && !o.p && !o.x) {
      ctx.err("Usage: readelf <option(s)> elf-file(s)\n Display information about the contents of ELF format files\n Options are:\n  -a --all               Equivalent to: -h -l -S -s -r -d -V -A -I\n  -h --file-header       Display the ELF file header\n  -l --program-headers   Display the program headers\n  -S --section-headers   Display the sections' header\n  -s --syms              Display the symbol table\n  -d --dynamic           Display the dynamic section (if present)\n  -W --wide              Allow output width to exceed 80 characters\n");
      return 1;
    }
    if (!r.rest.length) { ctx.err("readelf: Warning: Nothing to do.\n"); ctx.err("Usage: readelf <option(s)> elf-file(s)\n"); return 1; }
    let st = 0;
    for (const f of r.rest) {
      const b = openBin(ctx, "readelf", f, "readelf");
      if (!b) { st = 1; continue; }
      if (b.kind === "text" || b.kind === "ar" && !b.members.length) { ctx.err(b.data.length < 16 ? "readelf: Error: " + f + ": Failed to read file's magic number\n" : "readelf: Error: Not an ELF file - it has the wrong magic bytes at the start\n"); st = 1; continue; }
      if (r.rest.length > 1) ctx.out("\nFile: " + f + "\n");
      const items = b.kind === "ar" ? b.members.map((m) => ({ name: f + "(" + m.name + ")", p: readPayload(m.data) })).filter((x) => x.p) : [{ name: f, p: b.payload || { kind: "exec", objs: [] } }];
      for (const { name, p } of items) {
        if (b.kind === "ar") ctx.out("\nFile: " + name + "\n");
        let s = "";
        const exec = p.kind !== "rel";
        const L = p.kind === "exec" && p.objs.length ? layoutExec(p) : null;
        const shnum = p.kind === "rel" ? (analyze(p).roSize ? 14 : 13) : p.g ? 38 : 32;
        const fsize = b.data.length;
        if (o.h) {
          s += "ELF Header:\n  Magic:   7f 45 4c 46 02 01 01 00 00 00 00 00 00 00 00 00 \n  Class:                             ELF64\n  Data:                              2's complement, little endian\n  Version:                           1 (current)\n  OS/ABI:                            UNIX - System V\n  ABI Version:                       0\n";
          s += "  Type:                              " + (p.kind === "rel" ? "REL (Relocatable file)" : p.kind === "dyn" ? "DYN (Shared object file)" : "EXEC (Executable file)") + "\n";
          s += "  Machine:                           Advanced Micro Devices X86-64\n  Version:                           0x1\n";
          s += "  Entry point address:               0x" + hex(L ? L.entry : p.kind === "dyn" ? 0 : 0) + "\n";
          s += "  Start of program headers:          " + (exec ? 64 : 0) + " (bytes into file)\n";
          s += "  Start of section headers:          " + (fsize - shnum * 64) + " (bytes into file)\n";
          s += "  Flags:                             0x0\n  Size of this header:               64 (bytes)\n";
          s += "  Size of program headers:           " + (exec ? 56 : 0) + " (bytes)\n  Number of program headers:         " + (exec ? (p.kind === "dyn" ? 11 : 13) : 0) + "\n";
          s += "  Size of section headers:           64 (bytes)\n  Number of section headers:         " + shnum + "\n  Section header string table index: " + (shnum - 1) + "\n";
        }
        if (o.S) s += (o.h ? "\n" : "") + readelfSections(p, L, fsize, shnum, o.W);
        if (o.l && exec) s += "\nElf file type is " + (p.kind === "dyn" ? "DYN (Shared object file)" : "EXEC (Executable file)") + "\nEntry point 0x" + hex(L ? L.entry : 0) + "\nThere are 13 program headers, starting at offset 64\n\nProgram Headers:\n  Type           Offset             VirtAddr           PhysAddr\n                 FileSiz            MemSiz              Flags  Align\n  PHDR           0x0000000000000040 0x0000000000400040 0x0000000000400040\n                 0x00000000000002d8 0x00000000000002d8  R      0x8\n  INTERP         0x0000000000000318 0x0000000000400318 0x0000000000400318\n                 0x000000000000001c 0x000000000000001c  R      0x1\n      [Requesting program interpreter: /lib64/ld-linux-x86-64.so.2]\n  LOAD           0x0000000000000000 0x0000000000400000 0x0000000000400000\n                 0x0000000000000628 0x0000000000000628  R      0x1000\n  LOAD           0x0000000000001000 0x0000000000401000 0x0000000000401000\n                 0x000000000000019d 0x000000000000019d  R E    0x1000\n";
        else if (o.l) s += "\nThere are no program headers in this file.\n";
        if (o.d) s += exec ? "\nDynamic section at offset 0x1e08 contains 24 entries:\n  Tag        Type                         Name/Value\n" + ["libc.so.6"].concat(p.needed || []).map((n) => " 0x0000000000000001 (NEEDED)             Shared library: [" + n + "]\n").join("") + (p.kind === "dyn" ? " 0x000000000000000e (SONAME)             Library soname: [" + baseOf(name) + "]\n" : "") + " 0x000000000000000c (INIT)               0x401000\n 0x000000000000000d (FINI)               0x" + hex(L ? L.fini : 0x1190) + "\n 0x0000000000000000 (NULL)               0x0\n" : "\nThere is no dynamic section in this file.\n";
        if (o.s) s += readelfSyms(p, name);
        ctx.out(s);
      }
    }
    return st;
  }
  function readelfSections(p, L, fsize, shnum, wide) {
    const rows = [["", "NULL", 0, 0, 0, 0, "", 0, 0, 0]];
    if (p.kind === "rel") {
      const a = analyze(p);
      let off = 0x40;
      rows.push([".text", "PROGBITS", 0, off, a.textSize, 0, "AX", 0, 0, 1]); off += a.textSize;
      rows.push([".rela.text", "RELA", 0, 0, 0x18 * (a.funcs.reduce((n, f) => n + f.relocs.length, 0) || 1), 0x18, "I", shnum - 3, 1, 8]);
      rows.push([".data", "PROGBITS", 0, off, 0, 0, "WA", 0, 0, 1]);
      rows.push([".bss", "NOBITS", 0, off, 0, 0, "WA", 0, 0, 1]);
      if (a.roSize) { rows.push([".rodata", "PROGBITS", 0, off, a.roSize, 0, "A", 0, 0, 1]); off += a.roSize; }
      rows.push([".comment", "PROGBITS", 0, off, 0x2f, 1, "MS", 0, 0, 1]); off += 0x2f;
      rows.push([".note.GNU-stack", "PROGBITS", 0, off, 0, 0, "", 0, 0, 1]);
      off = Math.ceil(off / 8) * 8;
      rows.push([".note.gnu.property", "NOTE", 0, off, 0x30, 0, "A", 0, 0, 8]); off += 0x30;
      rows.push([".eh_frame", "PROGBITS", 0, off, 0x18 + 0x20 * a.funcs.length, 0, "A", 0, 0, 8]); off += 0x18 + 0x20 * a.funcs.length;
      rows.push([".rela.eh_frame", "RELA", 0, 0, 0x18 * a.funcs.length, 0x18, "I", shnum - 3, rows.length - 1, 8]);
      rows.push([".symtab", "SYMTAB", 0, off, 0x18 * (4 + a.funcs.length + a.undef.length), 0x18, "", shnum - 2, 4, 8]);
      rows.push([".strtab", "STRTAB", 0, off, 0x20, 0, "", 0, 0, 1]);
      rows.push([".shstrtab", "STRTAB", 0, fsize - shnum * 64 - 0x74, 0x74, 0, "", 0, 0, 1]);
      // fix up offsets for the relocation sections
      rows[2][3] = off + 0x60; rows[rows.length - 4][3] = off + 0x78;
    } else {
      const n = L ? L.n : 1;
      const d = 0x18 * (n - 1);
      const T = L || { ro0: 0x4004a8, roEnd: 0x4004c4, text: 0x401040, textEnd: 0x40118f, fini: 0x401190, dataStart: 0x403008, edata: 0x40300c, end: 0x403010 };
      rows.push([".note.gnu.build-id", "NOTE", 0x400318, 0x318, 0x24, 0, "A", 0, 0, 4], [".interp", "PROGBITS", 0x40033c, 0x33c, 0x1c, 0, "A", 0, 0, 1],
        [".gnu.hash", "GNU_HASH", 0x400358, 0x358, 0x1c, 0, "A", 4, 0, 8], [".dynsym", "DYNSYM", 0x400378, 0x378, 0x60 + d, 0x18, "A", 5, 1, 8],
        [".dynstr", "STRTAB", 0x4003d8 + d, 0x3d8 + d, 0x4a + 8 * (n - 1), 0, "A", 0, 0, 1], [".gnu.version", "VERSYM", 0x400422 + d, 0x422 + d, 0x8 + 2 * (n - 1), 2, "A", 4, 0, 2],
        [".gnu.version_r", "VERNEED", 0x400430 + d, 0x430 + d, 0x30, 0, "A", 5, 1, 8], [".rela.dyn", "RELA", 0x400460 + d, 0x460 + d, 0x30, 0x18, "A", 4, 0, 8],
        [".rela.plt", "RELA", 0x400490 + d, 0x490 + d, 0x18 * n, 0x18, "AI", 4, 23, 8], [".rodata", "PROGBITS", T.ro0, T.ro0 - 0x400000, T.roEnd - T.ro0, 0, "A", 0, 0, 8],
        [".eh_frame_hdr", "PROGBITS", T.roEnd, T.roEnd - 0x400000, 0x3c, 0, "A", 0, 0, 4], [".eh_frame", "PROGBITS", T.roEnd + 0x3c, T.roEnd + 0x3c - 0x400000, 0xc4, 0, "A", 0, 0, 8],
        [".init", "PROGBITS", 0x401000, 0x1000, 0x1b, 0, "AX", 0, 0, 4], [".plt", "PROGBITS", 0x401020, 0x1020, 0x10 * (n + 1), 0x10, "AX", 0, 0, 16],
        [".text", "PROGBITS", T.text, T.text - 0x400000, T.textEnd - T.text, 0, "AX", 0, 0, 16], [".fini", "PROGBITS", T.fini, T.fini - 0x400000, 0xd, 0, "AX", 0, 0, 4],
        [".init_array", "INIT_ARRAY", 0x402df8, 0x1df8, 8, 8, "WA", 0, 0, 8], [".fini_array", "FINI_ARRAY", 0x402e00, 0x1e00, 8, 8, "WA", 0, 0, 8],
        [".dynamic", "DYNAMIC", 0x402e08, 0x1e08, 0x1d0, 0x10, "WA", 5, 0, 8], [".got", "PROGBITS", 0x402fd8, 0x1fd8, 0x10, 8, "WA", 0, 0, 8],
        [".got.plt", "PROGBITS", 0x402fe8, 0x1fe8, 0x18 + 8 * n, 8, "WA", 0, 0, 8], [".data", "PROGBITS", T.dataStart, T.dataStart - 0x401000, T.edata - T.dataStart, 0, "WA", 0, 0, 1],
        [".bss", "NOBITS", T.edata, T.edata - 0x401000, T.end - T.edata, 0, "WA", 0, 0, 1], [".comment", "PROGBITS", 0, T.edata - 0x401000, 0x2e, 1, "MS", 0, 0, 1]);
      if (p.g) rows.push([".debug_aranges", "PROGBITS", 0, 0x203a, 0x30, 0, "", 0, 0, 1], [".debug_info", "PROGBITS", 0, 0x206a, 0x15a, 0, "", 0, 0, 1], [".debug_abbrev", "PROGBITS", 0, 0x21c4, 0xf0, 0, "", 0, 0, 1], [".debug_line", "PROGBITS", 0, 0x22b4, 0x93, 0, "", 0, 0, 1], [".debug_str", "PROGBITS", 0, 0x2347, 0xdf, 1, "MS", 0, 0, 1], [".debug_line_str", "PROGBITS", 0, 0x2426, 0x2d, 1, "MS", 0, 0, 1]);
      if (!p.stripped) rows.push([".annobin.notes", "PROGBITS", 0, 0x203a, 0x14f, 1, "MS", 0, 0, 1], [".gnu.build.attributes", "NOTE", 0x405010, 0x218c, 0x144, 0, "", 0, 0, 4], [".symtab", "SYMTAB", 0, fsize - shnum * 64 - 0x670, 0x360, 0x18, "", shnum - 2, 18, 8], [".strtab", "STRTAB", 0, fsize - shnum * 64 - 0x310, 0x1d0, 0, "", 0, 0, 1]);
      rows.push([".shstrtab", "STRTAB", 0, fsize - shnum * 64 - 0x13b, 0x13b, 0, "", 0, 0, 1]);
    }
    const shoff = fsize - rows.length * 64;
    let s = "There are " + rows.length + " section headers, starting at offset 0x" + hex(shoff) + ":\n\nSection Headers:\n";
    if (wide) {
      s += "  [Nr] Name              Type            Address          Off    Size   ES Flg Lk Inf Al\n";
      rows.forEach((r, i) => { s += "  [" + pad(i, 2) + "] " + rpad(r[0], 17) + " " + rpad(r[1], 15) + " " + hex64(r[2]) + " " + hex(r[3], 6) + " " + hex(r[4], 6) + " " + hex(r[5], 2) + " " + pad(r[6], 3) + " " + pad(r[7], 2) + " " + pad(r[8], 3) + " " + pad(r[9], 2) + "\n"; });
    } else {
      s += "  [Nr] Name              Type             Address           Offset\n       Size              EntSize          Flags  Link  Info  Align\n";
      rows.forEach((r, i) => {
        const nm = r[0].length > 17 ? r[0].slice(0, 12) + "[...]" : r[0];
        s += "  [" + pad(i, 2) + "] " + rpad(nm, 17) + " " + rpad(r[1], 16) + " " + hex64(r[2]) + "  " + hex(r[3], 8) + "\n       " + hex64(r[4]) + "  " + hex64(r[5]) + " " + pad(r[6], 3) + "    " + pad(r[7], 4) + "  " + pad(r[8], 4) + "     " + r[9] + "\n";
      });
    }
    s += "Key to Flags:\n  W (write), A (alloc), X (execute), M (merge), S (strings), I (info),\n  L (link order), O (extra OS processing required), G (group), T (TLS),\n  C (compressed), x (unknown), o (OS specific), E (exclude),\n  D (mbind), l (large), p (processor specific)\n";
    return s;
  }
  function readelfSyms(p, name) {
    void name;
    let rows = [];
    if (p.kind === "rel") {
      const a = p.asm ? null : analyze(p);
      rows.push([0, 0, "NOTYPE", "LOCAL", "UND", ""], [0, 0, "FILE", "LOCAL", "ABS", baseOf(p.src)], [0, 0, "SECTION", "LOCAL", "1", ".text"]);
      if (a && a.roSize) rows.push([0, 0, "SECTION", "LOCAL", "5", ".rodata"]);
      for (const x of objSyms(p)) {
        if (x.kind === "U") rows.push([0, 0, "NOTYPE", "GLOBAL", "UND", x.name]);
        else rows.push([x.value, x.size || 0, /[Tt]/.test(x.kind) ? "FUNC" : "OBJECT", /[A-Z]/.test(x.kind) ? "GLOBAL" : "LOCAL", /[Tt]/.test(x.kind) ? "1" : /[Bb]/.test(x.kind) ? "4" : /[Rr]/.test(x.kind) ? "5" : "3", x.name]);
      }
      // locals first, as in a real symbol table
      rows = rows.filter((r) => r[3] === "LOCAL").concat(rows.filter((r) => r[3] !== "LOCAL"));
    } else {
      const L = layoutExec(p);
      const imps = L.imports.map((i) => [0, 0, "FUNC", "GLOBAL", "UND", i + "@" + (GLIBC_VER[i] || "GLIBC_2.2.5") + " (2)"]);
      let s = "\nSymbol table '.dynsym' contains " + (imps.length + 2) + " entries:\n   Num:    Value          Size Type    Bind   Vis      Ndx Name\n";
      [[0, 0, "NOTYPE", "LOCAL", "UND", ""]].concat(imps, [[0, 0, "NOTYPE", "WEAK", "UND", "__gmon_start__"]]).forEach((r, i) => { s += pad(i, 6) + ": " + hex64(r[0]) + " " + pad(r[1], 5) + " " + rpad(r[2], 7) + " " + rpad(r[3], 6) + " DEFAULT  " + pad(r[4], 3) + " " + r[5] + "\n"; });
      if (p.stripped) return s;
      rows.push([0, 0, "NOTYPE", "LOCAL", "UND", ""]);
      for (const x of execSyms(p)) rows.push([x.value || 0, x.size || 0, /[Tt]/.test(x.kind) ? "FUNC" : x.kind === "U" || x.kind === "w" ? (x.kind === "w" ? "NOTYPE" : "FUNC") : "OBJECT", /[A-Z]/.test(x.kind) ? "GLOBAL" : x.kind === "w" ? "WEAK" : "LOCAL", x.kind === "U" || x.kind === "w" ? "UND" : /[Tt]/.test(x.kind) ? "16" : "24", x.name]);
      rows = rows.filter((r) => r[3] === "LOCAL").concat(rows.filter((r) => r[3] !== "LOCAL"));
      s += "\nSymbol table '.symtab' contains " + rows.length + " entries:\n   Num:    Value          Size Type    Bind   Vis      Ndx Name\n";
      rows.forEach((r, i) => { s += pad(i, 6) + ": " + hex64(r[0]) + " " + pad(r[1], 5) + " " + rpad(r[2], 7) + " " + rpad(r[3], 6) + " DEFAULT  " + pad(r[4], 3) + " " + r[5] + "\n"; });
      return s;
    }
    let s = "\nSymbol table '.symtab' contains " + rows.length + " entries:\n   Num:    Value          Size Type    Bind   Vis      Ndx Name\n";
    rows.forEach((r, i) => { s += pad(i, 6) + ": " + hex64(r[0]) + " " + pad(r[1], 5) + " " + rpad(r[2], 7) + " " + rpad(r[3], 6) + " DEFAULT  " + pad(r[4], 3) + " " + r[5] + "\n"; });
    return s;
  }

  /* ---- size ---- */
  function sizeMain(ctx) {
    const r = ctx.getopt({ short: "ABGdoxtV", long: { format: "format:", radix: "radix:", totals: "t", "common": "common" } });
    if (r.error) return ctx.usage(r.error);
    const o = r.opts;
    const sysv = o.A || o.format === "sysv" || o.format === "SysV";
    const files = r.rest.length ? r.rest : ["a.out"];
    let st = 0, header = false;
    const tot = [0, 0, 0];
    const radix = o.o ? 8 : o.x ? 16 : o.radix ? +o.radix : 10;
    const num = (n) => (radix === 16 ? "0x" + hex(n) : radix === 8 ? "0" + n.toString(8) : String(n));
    for (const f of files) {
      const b = openBin(ctx, "size", f);
      if (!b) { st = 1; continue; }
      if (b.kind === "text") { notRecognized(ctx, "size", f); st = 1; continue; }
      const items = b.kind === "ar" ? b.members.map((m) => ({ name: m.name + " (ex " + f + ")", p: readPayload(m.data) })).filter((x) => x.p) : [{ name: f, p: b.payload }];
      for (const { name, p } of items) {
        let t, d, bs;
        if (!p) { t = 1000; d = 500; bs = 8; }
        else if (p.kind === "rel") { if (p.asm) { t = 16; d = 0; bs = 0; } else { const a = analyze(p); t = a.textSize + a.roSize + (a.funcs.length ? 48 + 24 + 32 * a.funcs.length : 0) + a.data.filter((x) => x.kind === "R").reduce((n, x) => n + x.size, 0); d = a.data.filter((x) => x.kind === "D").reduce((n, x) => n + x.size, 0); bs = a.data.filter((x) => x.kind === "B").reduce((n, x) => n + x.size, 0); } }
        else if (p.kind === "dyn") { t = 1200 + p.objs.length * 200; d = 600; bs = 8; }
        else { const L = layoutExec(p); t = L.sizes.text; d = L.sizes.data; bs = L.sizes.bss; }
        tot[0] += t; tot[1] += d; tot[2] += bs;
        if (sysv) {
          // size -A: one line per section, columns as wide as their longest entry
          const rows = p && !p.asm && (p.kind === "rel" || p.kind === "exec") ? sectionRows(p).map((x) => [x[0], x[1], x[2]]) : [[".text", t, 0], [".data", d, 0], [".bss", bs, 0]];
          const total = rows.reduce((n, x) => n + x[1], 0);
          const W = Math.max(7, ...rows.map((x) => x[0].length)) + 3;
          const S = Math.max(4, ...rows.map((x) => num(x[1]).length), num(total).length);
          const A = Math.max(4, ...rows.map((x) => num(x[2]).length)) + 3;
          let out = name + "  :\n" + rpad("section", W) + pad("size", S) + pad("addr", A) + "\n";
          for (const x of rows) out += rpad(x[0], W) + pad(num(x[1]), S) + pad(num(x[2]), A) + "\n";
          ctx.out(out + rpad("Total", W) + pad(num(total), S) + "\n\n\n");
          continue;
        }
        if (!header) { ctx.out("   text\t   data\t    bss\t    " + (radix === 16 ? "hex" : radix === 8 ? "oct" : "dec") + "\t    hex\tfilename\n"); header = true; }
        ctx.out(pad(num(t), 7) + "\t" + pad(num(d), 7) + "\t" + pad(num(bs), 7) + "\t" + pad(radix === 10 ? t + d + bs : num(t + d + bs), 7) + "\t" + pad(hex(t + d + bs), 7) + "\t" + name + "\n");
      }
    }
    if (o.t && !sysv) ctx.out(pad(tot[0], 7) + "\t" + pad(tot[1], 7) + "\t" + pad(tot[2], 7) + "\t" + pad(tot[0] + tot[1] + tot[2], 7) + "\t" + pad(hex(tot[0] + tot[1] + tot[2]), 7) + "\t(TOTALS)\n");
    return st;
  }

  /* ---- strings ---- */
  function stringsOfPayload(p) {
    const lits = [];
    const objs = p.kind === "rel" ? [p] : p.objs || [];
    for (const o of objs) { if (o.asm) continue; const a = analyze(o); for (const r of a.cg.ro) if (r.s.length >= 4) lits.push(...r.s.split(/[\x00-\x08\x0e-\x1f\x7f-\xff]/).filter((x) => x.length >= 4).map((x) => x.replace(/\n$/, ""))); }
    if (p.kind === "rel") {
      const a = p.asm ? null : analyze(p);
      return lits.concat(["GCC: (GNU) " + GCC_FULL, baseOf(p.src)], a ? a.funcs.map((f) => f.name).filter((n) => n.length >= 4) : [], a ? a.undef.filter((n) => n.length >= 4) : [], [".symtab", ".strtab", ".shstrtab", ".rela.text", ".data", ".bss", ".rodata", ".comment", ".note.GNU-stack", ".note.gnu.property", ".rela.eh_frame"]);
    }
    const L = p.kind === "exec" ? layoutExec(p) : null;
    const imps = L ? L.imports : [];
    return ["/lib64/ld-linux-x86-64.so.2", "__libc_start_main"].concat(imps.filter((n) => n.length >= 4), ["libc.so.6", "GLIBC_2.2.5", "GLIBC_2.34"], imps.some((i) => /isoc23/.test(i)) ? ["GLIBC_2.38"] : [], ["__gmon_start__"], lits, ["PTE1", "GCC: (GNU) " + GCC_FULL],
      p.stripped ? [] : ["crt1.o", "__abi_tag", "crtbegin.o", "deregister_tm_clones", "__do_global_dtors_aux", "completed.0", "__do_global_dtors_aux_fini_array_entry", "frame_dummy", "__frame_dummy_init_array_entry"].concat(objs.map((o) => baseOf(o.src)), ["crtend.o", "__FRAME_END__", "_DYNAMIC", "__GNU_EH_FRAME_HDR", "_GLOBAL_OFFSET_TABLE_", "__libc_start_main@GLIBC_2.34", "_edata", "_fini"], L ? L.funcs.map((f) => f.name).filter((n) => n.length >= 4) : [], imps.map((i) => i + "@" + (GLIBC_VER[i] || "GLIBC_2.2.5")), ["__data_start", "__gmon_start__", "__dso_handle", "_IO_stdin_used", "_end", "_dl_relocate_static_pie", "__bss_start", "main", "_dl_relocate_static_pie_ifunc", "__TMC_END__", "_init", ".symtab", ".strtab"]),
      [".shstrtab", ".note.gnu.build-id", ".interp", ".gnu.hash", ".dynsym", ".dynstr", ".gnu.version", ".gnu.version_r", ".rela.dyn", ".rela.plt", ".rodata", ".eh_frame_hdr", ".eh_frame", ".note.gnu.property", ".note.ABI-tag", ".init", ".text", ".fini", ".init_array", ".fini_array", ".dynamic", ".got", ".got.plt", ".data", ".bss", ".comment"]).filter((x) => x.length >= 4);
  }
  function stringsMain(ctx) {
    const args = ctx.args.map((a) => (/^-\d+$/.test(a) ? "-n" + a.slice(1) : a));
    const r = G.getopt(args, { short: "an:t:fdwe:o", long: { all: "a", bytes: "n:", radix: "t:", "print-file-name": "f", data: "d", "include-all-whitespace": "w", encoding: "e:" } });
    if (r.error) return ctx.usage(r.error);
    const o = r.opts;
    const min = o.n ? parseInt(o.n, 10) : 4;
    if (!(min > 0)) { ctx.err("strings: invalid minimum string length " + o.n + "\n"); return 1; }
    const radix = o.o ? "o" : o.t;
    const files = r.rest.length ? r.rest : ["-"];
    let st = 0;
    for (const f of files) {
      let data;
      if (f === "-") data = G.utf8ToBytes(ctx.stdin);
      else {
        try { const s = ctx.fs.stat(f); if (s.type === "dir") { ctx.err("strings: Warning: '" + f + "' is a directory\n"); st = 1; continue; } data = ctx.fs.read(f); }
        catch (e) { if (!(e instanceof G.FsError)) throw e; ctx.err("strings: '" + f + "': No such file\n"); st = 1; continue; }
      }
      const p = readPayload(data);
      const pre = o.f ? f + ": " : "";
      if (p) {
        // offsets: the strings are laid out one after another from .rodata (objects) or
        // .interp (programs), each followed by its NUL byte
        let off = p.kind === "rel" ? 0x40 + (p.asm ? 0 : analyze(p).textSize) : 0x318;
        for (const s of stringsOfPayload(p)) {
          if (s.length >= min) ctx.out(pre + (radix ? pad(radix === "x" ? hex(off) : radix === "o" ? off.toString(8) : String(off), 7) + " " : "") + s + "\n");
          off += s.length + 1;
        }
        continue;
      }
      const bytes = f === "-" ? data : G.utf8ToBytes(data);
      let cur = "", start = 0;
      const flush = (end) => {
        if (cur.length >= min) {
          const off = radix === "x" ? hex(start) : radix === "o" ? start.toString(8) : radix === "d" ? String(start) : null;
          ctx.out(pre + (off != null ? pad(off, 7) + " " : "") + G.bytesToUtf8(cur) + "\n");
        }
        cur = ""; void end;
      };
      for (let i = 0; i < bytes.length; i++) {
        const c = bytes.charCodeAt(i);
        const printable = (c >= 32 && c < 127) || c === 9 || (o.w && (c === 10 || c === 13));
        if (printable) { if (!cur) start = i; cur += bytes[i]; }
        else flush(i);
      }
      flush(bytes.length);
    }
    return st;
  }

  /* ---- strip ---- */
  function stripMain(ctx) {
    const r = ctx.getopt({ short: "sgSdo:KNv", long: { "strip-all": "s", "strip-debug": "g", "strip-unneeded": "u", "output-file": "o:", "only-keep-debug": "k", verbose: "v", "keep-symbol": "K:", "remove-section": "R:" } });
    if (r.error) return ctx.usage(r.error);
    if (!r.rest.length) { ctx.err("Usage: strip <option(s)> in-file(s)\n Removes symbols and sections from files\n"); return 1; }
    let st = 0;
    for (const f of r.rest) {
      const b = openBin(ctx, "strip", f);
      if (!b) { st = 1; continue; }
      if (b.kind === "text") { ctx.err("strip: " + f + ": file format not recognized\n"); st = 1; continue; }
      if (!b.payload) continue;
      const p = b.payload;
      if (r.opts.g || r.opts.S || r.opts.d) p.g = false;
      else p.stripped = true;
      const out = r.opts.o || f;
      if (p.kind === "rel") writeObj(ctx, out, p);
      else { const mode = ctx.fs.stat(f).mode; writeExec(ctx, out, p); try { ctx.fs.chmod(out, mode & 0o7777); } catch (e) { if (!(e instanceof G.FsError)) throw e; } }
      if (r.opts.v) ctx.out("copy from `" + f + "' [elf64-x86-64] to `" + out + "' [elf64-x86-64]\n");
    }
    return st;
  }

  /* ---- ar / ranlib ---- */
  const AR_USAGE = "Usage: ar [emulation options] [-]{dmpqrstx}[abcDfilMNoOPsSTuvV] [--plugin <name>] [member-name] [count] archive-file file...\n       ar -M [<mri-script]\n commands:\n  d            - delete file(s) from the archive\n  m[ab]        - move file(s) in the archive\n  p            - print file(s) found in the archive\n  q[f]         - quick append file(s) to the archive\n  r[ab][f][u]  - replace existing or insert new file(s) into the archive\n  s            - act as ranlib\n  t[O][v]      - display contents of the archive\n  x[o]         - extract file(s) from the archive\n command specific modifiers:\n  [a]          - put file(s) after [member-name]\n  [b]          - put file(s) before [member-name] (same as [i])\n  [D]          - use zero for timestamps and uids/gids\n  [U]          - use actual timestamps and uids/gids (default)\n  [N]          - use instance [count] of name\n  [f]          - truncate inserted file names\n  [P]          - use full path names when matching\n  [o]          - preserve original dates\n  [O]          - display offsets of files in the archive\n  [u]          - only replace files that are newer than current archive contents\n generic modifiers:\n  [c]          - do not warn if the library had to be created\n  [s]          - create an archive index (cf. ranlib)\n  [l <text> ]  - specify the dependencies of this library\n  [S]          - do not build a symbol table\n  [T]          - deprecated, use --thin instead\n  [v]          - be verbose\n  [V]          - display the version number\n  @<file>      - read options from <file>\n  --target=BFDNAME - specify the target object format as BFDNAME\n  --output=DIRNAME - specify the output directory for extraction operations\n  --record-libdeps=<text> - specify the dependencies of this library\n  --thin       - make a thin archive\n optional:\n  --plugin <p> - load the specified plugin\n emulation options: \n  No emulation specific options\nar: supported targets: elf64-x86-64 elf32-i386 elf32-x86-64 pei-i386 pe-x86-64 pei-x86-64 elf64-little elf64-big elf32-little elf32-big pe-bigobj-x86-64 pe-i386 pe-bigobj-i386 pdb elf64-bpfle elf64-bpfbe srec symbolsrec verilog tekhex binary ihex plugin\n";
  function arMain(ctx) {
    const args = ctx.args.slice();
    if (!args.length) { ctx.err(AR_USAGE); return 1; }
    let key = args.shift().replace(/^-/, "");
    const op = (key.match(/[dmpqrtx]/) || [null])[0];
    const mods = key.replace(/[dmpqrtx]/, "");
    if (!op && !mods.includes("s")) { ctx.err("ar: no operation specified\n"); return 1; }
    const archive = args.shift();
    if (!archive) { ctx.err(AR_USAGE); return 1; }
    const v = mods.includes("v");
    let data = tryRead(ctx.fs, archive);
    let members, changed0 = false;
    if (data == null) {
      if (op === "t" || op === "x" || op === "p" || (!op && mods.includes("s"))) { ctx.err("ar: " + archive + ": No such file or directory\n"); return 9; }
      members = [];
      if (op === "d") changed0 = true;   // like the real ar, "ar d" on a missing archive creates an empty one
      if (!mods.includes("c")) ctx.err("ar: creating " + archive + "\n");
    } else {
      members = arParse(data);
      if (!members) { ctx.err("ar: " + archive + ": file format not recognized\n"); return 1; }
    }
    const nowS = Math.floor(ctx.now() / 1000);
    const modeStr = (m) => { let s = ""; const bits = "rwxrwxrwx"; for (let i = 0; i < 9; i++) s += m & (1 << (8 - i)) ? bits[i] : "-"; return s; };
    const dateStr = (t) => { const d = new Date(t * 1000); const mon = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getUTCMonth()]; return mon + " " + pad(d.getUTCDate(), 2) + " " + String(d.getUTCHours()).padStart(2, "0") + ":" + String(d.getUTCMinutes()).padStart(2, "0") + " " + d.getUTCFullYear(); };
    const st = 0;
    let changed = changed0;
    switch (op) {
      case "t":
        for (const m of members) { if (args.length && !args.includes(m.name)) continue; ctx.out(v ? modeStr(m.mode) + " " + m.uid + "/" + m.gid + " " + pad(m.size, 6) + " " + dateStr(m.mtime) + " " + m.name + "\n" : m.name + "\n"); }
        for (const a of args) if (!members.some((m) => m.name === a)) ctx.err("no entry " + a + " in archive\n");
        break;
      case "p":
        for (const m of members) { if (args.length && !args.includes(m.name)) continue; if (v) ctx.out("\n<" + m.name + ">\n\n"); ctx.out(m.data); }
        break;
      case "x":
        for (const m of members) {
          if (args.length && !args.includes(m.name)) continue;
          if (v) ctx.out("x - " + m.name + "\n");
          ctx.fs.write(m.name, m.data);
          try { ctx.fs.chmod(m.name, m.mode & 0o777); if (mods.includes("o")) ctx.fs.utimes(m.name, m.mtime * 1000, m.mtime * 1000); } catch (e) { if (!(e instanceof G.FsError)) throw e; }
        }
        for (const a of args) if (!members.some((m) => m.name === a)) ctx.err("no entry " + a + " in archive\n");
        break;
      case "d":
        for (const a of args) {
          const k = members.findIndex((m) => m.name === a);
          if (k < 0) { if (v) ctx.out("No member named `" + a + "'\n"); continue; }
          if (v) ctx.out("d - " + a + "\n");
          members.splice(k, 1); changed = true;
        }
        break;
      case "r": case "q": {
        for (const a of args) {
          let d, s;
          try { s = ctx.fs.stat(a); d = ctx.fs.read(a); } catch (e) { if (!(e instanceof G.FsError)) throw e; ctx.err("ar: " + a + ": No such file or directory\n"); return 1; }
          const ent = { name: baseOf(a), mtime: Math.floor(s.mtime / 1000), uid: s.uid, gid: s.gid, mode: s.mode & 0o7777 | 0o100000, size: d.length, data: d };
          const k = members.findIndex((m) => m.name === ent.name);
          if (op === "r" && k >= 0) {
            if (mods.includes("u") && members[k].mtime >= ent.mtime) continue;
            members[k] = ent; if (v) ctx.out("r - " + ent.name + "\n");
          } else { members.push(ent); if (v) ctx.out("a - " + ent.name + "\n"); }
          changed = true;
        }
        if (!args.length) changed = true;
        break;
      }
      case "m": changed = true; break;
      default: changed = true;
    }
    if (changed || (!op && mods.includes("s"))) {
      const index = mods.includes("s") || (data != null && members.symtab != null) || op === "r" || op === "q";
      ctx.fs.write(archive, arBuild(members.map((m) => ({ name: m.name, mtime: m.mtime, uid: m.uid, gid: m.gid, mode: m.mode, data: m.data })), index && !mods.includes("S")));
    }
    void nowS;
    return st;
  }
  function ranlibMain(ctx) {
    const r = ctx.getopt({ short: "tDUv", long: { version: "V" } });
    if (r.error) return ctx.usage(r.error);
    if (!r.rest.length) { ctx.err("Usage: ranlib [options] archive\n Generate an index to speed access to archives\n"); return 1; }
    for (const f of r.rest) {
      const d = tryRead(ctx.fs, f);
      if (d == null) { ctx.err("ranlib: '" + f + "': No such file\n"); return 1; }
      const m = arParse(d);
      if (!m) { ctx.err("ranlib: " + f + ": file format not recognized\n"); return 1; }
      ctx.fs.write(f, arBuild(m, true));
    }
    return 0;
  }

  /* ---- addr2line ---- */
  function addr2lineMain(ctx) {
    const r = ctx.getopt({ short: "e:fCsiapj:", long: { exe: "e:", functions: "f", demangle: "C", basenames: "s", inlines: "i", addresses: "a", "pretty-print": "p", section: "j:" } });
    if (r.error) return ctx.usage(r.error);
    const o = r.opts;
    const exe = o.e || "a.out";
    const b = openBin(ctx, "addr2line", exe);
    if (!b) return 1;
    if (!b.payload) { ctx.err("addr2line: " + exe + ": file format not recognized\n"); return 1; }
    const p = b.payload;
    const addrs = r.rest.length ? r.rest : ctx.stdin.split(/\s+/).filter(Boolean);
    for (const a of addrs) {
      const n = parseInt(a.replace(/^0x/i, ""), 16);
      let info = null;
      if (p.kind === "exec") info = addrToLine(p, n);
      else if (p.kind === "rel") { const an = analyze(p); for (const f of an.funcs) if (n >= f.off && n < f.off + f.size) { let line = null; for (const l of f.lines) if (l.off <= n - f.off) line = l.line; info = { fn: f.name, file: p.src, line }; } }
      const file = info && p.g ? (o.s ? baseOf(info.file) : "/home/learner/" + info.file.replace(/^\/home\/learner\//, "")) : null;
      const where = info && p.g && info.line ? file + ":" + info.line : "??:0";
      const where2 = info && !p.g ? "??:?" : where;
      if (o.p) { ctx.out((o.a ? "0x" + hex64(n) + ": " : "") + (o.f ? (info ? info.fn : "??") + " at " : "") + (info ? where2 : "??:0") + "\n"); continue; }
      if (o.a) ctx.out("0x" + hex64(n) + "\n");
      if (o.f) ctx.out((info ? info.fn : "??") + "\n");
      ctx.out((info ? where2 : "??:0") + "\n");
    }
    return 0;
  }

  /* ---- as, ld, cpp ---- */
  function asMain(ctx) {
    const r = ctx.getopt({ short: "o:gvWaI:", long: { "64": "x64", "32": "x32", version: "V", gstabs: "g", gdwarf: "g", statistics: "stat" } });
    if (r.error) return ctx.usage(r.error);
    if (r.opts.v) ctx.err("GNU assembler version " + BINUTILS_VER + " (x86_64-redhat-linux) using BFD version (GNU Binutils) " + BINUTILS_VER + "\n");
    if (!r.rest.length) { if (r.opts.v) return 0; ctx.err("[sandbox: as reads assembly from files here; give it a .s file, e.g. as hello.s -o hello.o]\n"); return 1; }
    const out = r.opts.o || "a.out";
    const objs = [];
    for (const f of r.rest) { const p = assembleFile(ctx, f, "as"); if (!p) return 1; objs.push(p); }
    writeObj(ctx, out, objs[0]);
    return 0;
  }
  // ld reads a file it does not recognize as a linker script, and fails on its first line(s)
  function scriptErr(path, data) {
    const n = Math.max(0, String(data || "").replace(/\n$/, "").split("\n").length - 1);
    return "/usr/bin/ld.bfd:" + path + ": file format not recognized; treating as linker script\n/usr/bin/ld.bfd:" + path + ":" + Math.min(n, 1) + ": syntax error\n";
  }
  function ldMain(ctx) {
    const args = ctx.args;
    const LDP = "/usr/bin/ld.bfd: ";   // ld is a link to ld.bfd, which names itself in messages
    const o = { libs: [], libdirs: [], files: [], out: "a.out", O: 0, std: "gnu23" };
    for (let i = 0; i < args.length; i++) {
      const a = args[i];
      if (a === "-o") o.out = args[++i];
      else if (a.startsWith("-o")) o.out = a.slice(2);
      else if (a.startsWith("-l")) o.libs.push(a.length > 2 ? a.slice(2) : args[++i]);
      else if (a.startsWith("-L")) o.libdirs.push(a.length > 2 ? a.slice(2) : args[++i]);
      else if (a === "-shared") o.shared = true;
      else if (a === "-e" || a === "--entry" || a === "-dynamic-linker" || a === "-m") i++;
      else if (a === "-v" || a === "--version") { ctx.out("GNU ld version " + BINUTILS_VER + "\n"); return 0; }
      else if (a[0] === "-") { /* ignore */ }
      else o.files.push(a);
    }
    if (!o.files.length) { ctx.err(LDP + "no input files\n"); return 1; }
    const objs = [];
    for (const f of o.files) {
      const d = tryRead(ctx.fs, f);
      if (d == null) { ctx.err(LDP + "cannot find " + f + ": No such file or directory\n"); return 1; }
      const p = readPayload(d);
      if (!p || p.kind !== "rel") { ctx.err(scriptErr(f, d)); return 1; }
      objs.push({ p, name: f, display: f });
    }
    // plain ld has no C runtime: no _start, no libc unless -lc
    let warnStart = true;
    const hasLibc = o.libs.includes("c");
    let err = "";
    for (const ob of objs) {
      if (ob.p.asm) { if (ob.p.asm.globals.includes("_start")) warnStart = false; continue; }
      const a = analyze(ob.p);
      for (const f of a.funcs) {
        let ann = false;
        for (const rl of f.relocs) {
          if (rl.kind !== "call" || a.funcs.some((x) => x.name === rl.sym) || objs.some((x) => !x.p.asm && analyze(x.p).defined.has(rl.sym))) continue;
          if (hasLibc && LIBC[rl.sym]) continue;
          if (!ann) { err += LDP + ob.name + ": in function `" + f.name + "':\n"; ann = true; }
          err += a.src + ":(.text+0x" + hex(f.off + rl.off) + "): undefined reference to `" + linkName(rl.sym, ob.p.std) + "'\n";
        }
      }
    }
    if (warnStart && !o.shared) ctx.err(LDP + "warning: cannot find entry symbol _start; defaulting to 0000000000401000\n");
    if (err) { ctx.err(err); return 1; }
    const ex = { kind: o.shared ? "dyn" : "exec", objs: objs.map((x) => x.p), libs: hasLibc ? ["c"] : [], needed: [], O: 0, g: false, std: "gnu23", name: o.out, dynSyms: [] };
    writeExec(ctx, o.out, ex);
    return 0;
  }
  function cppMain(ctx) {
    const args = ctx.args.slice();
    const o = parseGccArgs(ctx, args.filter((a) => a !== "-dM"), false);
    if (o.help) { ctx.out(gccHelp(false).replace(/gcc/g, "cpp")); return 0; }
    if (o.version) { ctx.out("cpp (GCC) " + GCC_FULL + "\nCopyright (C) 2026 Free Software Foundation, Inc.\nThis is free software; see the source for copying conditions.  There is NO\nwarranty; not even for MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.\n\n"); return 0; }
    o.E = true;
    const input = o.files[0] ? o.files[0].path : "-";
    if (o.files[1] && !o.out) o.out = o.files[1].path;
    const c = compileC(ctx, input, o, false);
    if (!c.ok) return 1;
    if (args.includes("-dM")) {
      let s = "";
      for (const [k, m] of c.cpp.macros) s += "#define " + k + (m.params ? "(" + m.params.map((x) => (x === "__VA_ARGS__" ? "..." : x)).join(",") + ")" : "") + (m.body.length ? " " + tokText(m.body) : "") + "\n";
      ctx.out(s);
      return 0;
    }
    let text = c.pp;
    if (o.P) text = text.split("\n").filter((l) => !/^# \d+ "/.test(l) && l.trim() !== "").map((l) => l + "\n").join("");
    if (o.out) writeFile(ctx, o.out, text); else ctx.out(text);
    return 0;
  }

  /* ---------------------------------------------------------------- */
  /* gdb: a scripted debugger driven by the C interpreter               */
  /* ---------------------------------------------------------------- */
  class GdbErr { constructor(msg) { this.msg = msg; } }
  const SIGNAMES = { 11: ["SIGSEGV", "Segmentation fault"], 6: ["SIGABRT", "Aborted"], 8: ["SIGFPE", "Arithmetic exception"], 15: ["SIGTERM", "Terminated"], 2: ["SIGINT", "Interrupt"], 9: ["SIGKILL", "Killed"] };
  function gdbFloat(v, sz) {
    if (!isFinite(v)) return isNaN(v) ? "-nan(0x8000000000000)" : v < 0 ? "-inf" : "inf";
    if (Number.isInteger(v) && Math.abs(v) < 1e16) return String(v);
    let s = v.toPrecision(sz === 4 ? 9 : 17);
    if (/e/.test(s)) { const [m, e] = s.split("e"); return m.replace(/\.?0+$/, "") + "e" + (e[0] === "+" ? "+" : "") + e.replace(/^[+-]/, (x) => (x === "-" ? "-" : "")); }
    return s.replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
  }
  function gdbChar(c) {
    const esc = { 0: "\\000", 7: "\\a", 8: "\\b", 9: "\\t", 10: "\\n", 11: "\\v", 12: "\\f", 13: "\\r", 27: "\\033", 39: "\\'", 92: "\\\\" };
    if (esc[c & 255] != null) return esc[c & 255];
    if ((c & 255) < 32 || (c & 255) >= 127) return "\\" + (c & 255).toString(8).padStart(3, "0");
    return String.fromCharCode(c);
  }
  function gdbStr(s, max) {
    // a C string the way gdb prints it, with <repeats N times> runs
    let out = "", cur = "", i = 0;
    const flush = () => { if (cur) { out += (out ? ", " : "") + '"' + cur + '"'; cur = ""; } };
    while (i < s.length && i < (max || 200)) {
      let j = i; while (j < s.length && s[j] === s[i]) j++;
      const run = j - i;
      if (run >= 10) { flush(); out += (out ? ", " : "") + "'" + gdbChar(s.charCodeAt(i)).replace(/^'$/, "\\'") + "' <repeats " + run + " times>"; i = j; continue; }
      const ch = s.charCodeAt(i);
      cur += ch === 34 ? '\\"' : ch === 39 ? "'" : gdbChar(ch);
      i++;
    }
    flush();
    if (s.length > (max || 200)) out += "...";
    return out || '""';
  }
  class Debugger {
    constructor(ctx, ex, opts) {
      this.ctx = ctx; this.ex = ex; this.opts = opts;
      this.cmds = opts.cmds.slice();
      this.bps = []; this.nextBp = 1;
      this.hist = []; this.displays = [];
      this.mode = null; this.stepDepth = 0;
      this.m = null; this.running = false;
      this.pid = 1000 + (Math.floor(ctx.now() / 1000) % 9000);
      this.args = opts.progArgs || [];
      this.out = (s) => ctx.out(s);
      this.selected = 0;
      this.lastList = null;
      this.g = !!ex.g;
    }
    // ---------- program interface ----------
    attach(m, ex) { this.m = m; void ex; }
    enter(fr) {
      fr.depth = this.m.frames.length;
      fr.entered = true;
      if (!this.g) {
        for (const b of this.bps) {
          if (b.kind !== "break" || !b.enabled || b.deleted || b.fn !== fr.fn.name) continue;
          b.hits++;
          this.out("\n" + (b.temp ? "Temporary breakpoint " : "Breakpoint ") + b.num + ", 0x" + hex64(b.addr) + " in " + b.fn + " ()\n");
          if (b.temp) b.deleted = true;
          this.pendingPc = b.addr;
          this.stopped(fr, null);
          return;
        }
      }
    }
    leave(fr, rv) {
      if (!this.g && (this.mode === "next" || this.mode === "step") && this.m.frames.length <= this.stepDepth) {
        this.m.flushOut();
        if (this.m.frames.length <= 1) this.out("0x00007ffff7c2a1ca in __libc_start_call_main () from /lib64/libc.so.6\n");
        else { const caller = this.m.frames[this.m.frames.length - 2]; this.pendingPc = this.retAddr(caller, fr); this.out("0x" + hex64(this.pendingPc) + " in " + caller.fn.name + " ()\n"); }
        this.mode = null;
        this.nogOutside = this.m.frames.length <= 1;
        this.stopped(this.m.frames.length <= 1 ? null : this.m.frames[this.m.frames.length - 2], null);
        return;
      }
      if (this.mode === "finish" && fr === this.finishFrame) {
        this.mode = null;
        const caller = this.m.frames[this.m.frames.length - 2];
        const val = rv === undefined ? null : this.fmtValue(rv, fr.fn.t.ret);
        if (caller) {
          const ra = this.retAddr(caller, fr);
          if (!this.opts.batch) this.out("Run till exit from #0  " + this.frameDesc(fr) + "\n");
          this.pendingPc = ra;
          this.out("0x" + hex64(ra) + " in " + this.frameDesc(caller, true) + "\n" + this.srcLine(caller, caller.line));
          if (val != null) { this.hist.push(val); this.out("Value returned is $" + this.hist.length + " = " + val + "\n"); }
          this.stopped(caller, null, true);
        }
        return;
      }
      if ((this.mode === "next" || this.mode === "step") && this.m.frames.length <= this.stepDepth && this.g) {
        // stop on the closing brace of the function, as gdb does
        const endL = fr.fn.endLoc ? fr.fn.endLoc.l : null;
        if (endL && fr.line !== endL) {
          fr.line = endL;
          if (!this.stepFrame || fr.fn !== this.stepFrame.fn) this.out(this.frameDesc(fr) + "\n");
          this.out(this.srcLine(fr, endL));
          this.stepDepth = this.m.frames.length - 1;
          this.stopped(fr, null, true);
        }
        if (fr.fn.name === "main" && (this.mode === "next" || this.mode === "step") && this.m.frames.length <= 1) {
          this.out("__libc_start_call_main (main=main@entry=0x" + hex(this.fnVaddr("main")) + " <main>, argc=argc@entry=1, argv=argv@entry=0x7fffffffe1c8) at ../sysdeps/nptl/libc_start_call_main.h:74\n74\t../sysdeps/nptl/libc_start_call_main.h: No such file or directory.\n");
          this.mode = "continue";
          this.afterMain = true;
          this.stopped(null, null, true);
        }
      }
    }
    // revisit: a for/while line seen again at the next iteration; a breakpoint on that line
    // sits on the loop's first instruction, so gdb stops there only once
    stmt(fr, s, revisit) {
      if (!this.g) return;
      const m = this.m;
      const depth = m.frames.length;
      // watchpoints
      for (const w of this.bps) {
        if (w.kind !== "watch" || !w.enabled) continue;
        if (w.frame && !m.frames.includes(w.frame)) {
          this.out("\nWatchpoint " + w.num + " deleted because the program has left the block in\nwhich its expression is valid.\n");
          w.enabled = false; w.deleted = true;
          this.out("0x" + hex64(this.lineAddr(fr, fr.line)) + " in " + this.frameDesc(fr, true) + "\n" + this.srcLine(fr, fr.line));
          this.stopped(fr, s);
          return;
        }
        let nv;
        try { nv = this.evalIn(w.expr, w.frame || fr).text; } catch (e) { continue; }
        if (nv !== w.old) {
          const old = w.old; w.old = nv; w.hits++;
          this.out("\nHardware watchpoint " + w.num + ": " + w.expr + "\n\nOld value = " + old + "\nNew value = " + nv + "\n");
          this.out(this.frameDesc(fr, false) + "\n" + this.srcLine(fr, s.l));
          this.mode = null;
          this.stopped(fr, s);
          return;
        }
      }
      // breakpoints
      for (const b of this.bps) {
        if (b.kind !== "break" || !b.enabled || b.deleted) continue;
        // a line breakpoint sits on the first instruction of the line: only the first statement
        // that runs there (not the body of "for (...) s += i;" on the same line) stops
        const hitLine = !revisit && b.line != null && s.l === b.line && (!b.file || baseOf(b.file) === baseOf(fr.tu.__obj.src)) && (!b.atStmt || b.atStmt === s);
        const hitFn = b.fn && fr.fn.name === b.fn && fr.entered && !fr.bpDone;
        if (!hitLine && !hitFn) continue;
        if (b.cond) { try { const v = this.evalIn(b.cond, fr); if (!v.truth) continue; } catch (e) { continue; } }
        if (b.ignore > 0) { b.ignore--; b.hits++; continue; }
        fr.bpDone = true; fr.lastBpLine = s.l; fr.lastBpStmt = s;
        if (hitLine && !b.atStmt) b.atStmt = s;
        b.hits++;
        this.mode = null;
        this.out("\n" + (b.temp ? "Temporary breakpoint " : "Breakpoint ") + b.num + ", " + this.frameDesc(fr) + "\n" + this.srcLine(fr, s.l));
        if (b.temp) b.deleted = true;
        this.stopped(fr, s);
        return;
      }
      fr.entered = false;
      if (this.mode === "step" || (this.mode === "next" && depth <= this.stepDepth) || (this.mode === "until" && depth <= this.stepDepth && s.l > this.untilLine) || (this.mode === "advance" && s.l === this.advanceLine)) {
        if (s === this.lastStmt && depth === this.lastDepth && s.k !== "for" && s.k !== "while" && this.mode !== "step") return;
        const newFrame = this.mode === "step" && fr !== this.stepFrame && depth > this.stepDepth;
        const changedFrame = !this.stepFrame || fr.fn !== this.stepFrame.fn;
        this.mode = null;
        if (newFrame || changedFrame) this.out(this.frameDesc(fr) + "\n");
        this.out(this.srcLine(fr, s.l));
        this.stopped(fr, s);
      }
    }
    fault(sig) {
      const fr = this.m.frames[this.m.frames.length - 1];
      const [name, desc] = SIGNAMES[sig] || ["SIG" + sig, "Signal " + sig];
      this.m.flushOut();
      this.out("\nProgram received signal " + name + ", " + desc + ".\n");
      if (fr) this.pendingPc = this.faultAddr(fr, fr.line);
      if (fr && this.g) this.out("0x" + hex64(this.pendingPc) + " in " + this.frameDesc(fr, true) + "\n" + this.srcLine(fr, fr.line));
      else if (fr) this.out("0x" + hex64(this.pendingPc) + " in " + fr.fn.name + " ()\n");
      this.faulted = { sig, name, desc };
      this.stopped(fr || null, null);
    }
    signal(e) {
      // called when the program ends with a signal
      if (!this.faulted) this.fault(e.sig);
      return this.finishProgram(128 + e.sig, true);
    }
    // ---------- formatting ----------
    fnVaddr(name) { const L = layoutExec(this.ex); return L.fnAt.get(name) || 0; }
    lineAddr(fr, line) {
      const L = layoutExec(this.ex);
      const f = L.funcs.find((x) => x.name === fr.fn.name);
      if (!f) return 0;
      const l = f.f.lines.find((x) => x.line === line);
      return f.addr + (l ? l.off : 0);
    }
    // where a bad pointer dereference on this line faults: the first instruction that reads
    // or writes memory through a register other than %rbp, %rsp or %rip
    faultAddr(fr, line) {
      const L = layoutExec(this.ex);
      const f = L.funcs.find((x) => x.name === fr.fn.name);
      if (!f || !f.f.insns) return this.lineAddr(fr, line) + 7;
      const ls = f.f.lines, k = ls.findIndex((x) => x.line === line);
      if (k < 0) return this.lineAddr(fr, line) + 7;
      const from = ls[k].off, to = k + 1 < ls.length ? ls[k + 1].off : f.size;
      const hit = f.f.insns.find((it) => it.off >= from && it.off < to && it.ins && it.ins.op !== "leaq" && (it.ins.ops || []).some((o) => o.m && o.m.b && !/^(rbp|rsp)$/.test(o.m.b) && !o.m.rip));
      return f.addr + (hit ? hit.off : from + 7);
    }
    retAddr(caller, callee) {
      const L = layoutExec(this.ex);
      const f = L.funcs.find((x) => x.name === caller.fn.name);
      if (!f) return 0;
      for (let i = 0; i < f.f.insns.length; i++) {
        const it = f.f.insns[i];
        if (it.ins.op === "call" && it.ins.ops[0].f === callee.fn.name && it.ins.line === caller.line) return f.addr + it.off + it.bytes.length;
      }
      const any = f.f.insns.find((it) => it.ins.op === "call" && it.ins.ops[0].f === callee.fn.name);
      return any ? f.addr + any.off + any.bytes.length : f.addr;
    }
    frameDesc(fr, noArgsVals) {
      void noArgsVals;
      // without debug information gdb knows neither the arguments nor the line
      const args = !this.g ? "" : fr.fn.paramSyms.map((p) => p.name + "=" + this.fmtValue(this.m.load(p.t, fr.bp + p.off), p.t, true)).join(", ");
      return fr.fn.name + " (" + args + ")" + (this.g ? " at " + baseOf(fr.tu.__obj.src) + ":" + fr.line : "");
    }
    srcLines(fr) { if (!fr.tu.__src) fr.tu.__src = srcOf(fr.tu.__obj, this.ctx.fs); return fr.tu.__src; }
    srcLine(fr, line) { const ls = this.srcLines(fr); return line + "\t" + (ls[line - 1] != null ? ls[line - 1] : "") + "\n"; }
    fmtValue(v, t, short) {
      const m = this.m;
      if (!t || isErr(t)) return String(v);
      if (t.k === "int") {
        if (t.bool) return v ? "true" : "false";
        if (t.size === 1 && !t.enumName) return String(v) + " '" + gdbChar(Number(v) & 255) + "'";
        return String(v);
      }
      if (t.k === "flt") return gdbFloat(v, t.size);
      if (t.k === "ptr") {
        if (t.to.k === "fn") { const ent = m.fnByAddr.get(v); return "{" + tname(t.to.ret) + " (" + fnParams(t.to) + ")} 0x" + hex(ent && ent.sym ? this.fnVaddr(ent.sym.name) : 0) + (ent && ent.sym ? " <" + ent.sym.name + ">" : ""); }
        if (v === 0) return short || (isInt(t.to) && t.to.size === 1) ? "0x0" : "(" + tname(t) + ") 0x0";
        const a = "0x" + hex(vaddr(v));
        if (isInt(t.to) && t.to.size === 1) { let s; try { s = m.cstr(v, 200); } catch (e) { return a + " <error: Cannot access memory at address " + a + ">"; } return a + " " + gdbStr(s); }
        return short ? a : "(" + tname(t) + ") " + a;
      }
      if (t.k === "arr") {
        const n = t.n || 0;
        if (isInt(t.of) && t.of.size === 1) {
          let s = ""; for (let i = 0; i < n; i++) s += String.fromCharCode(m.u8[v + i]);
          // trailing NULs collapse into repeats like gdb does
          return gdbStr(s);
        }
        const items = [];
        for (let i = 0; i < Math.min(n, 200); i++) items.push(this.fmtValue(m.load(t.of, v + i * t.of.size), t.of, true));
        const out = [];
        for (let i = 0; i < items.length;) { let j = i; while (j < items.length && items[j] === items[i]) j++; if (j - i >= 10) { out.push(items[i] + " <repeats " + (j - i) + " times>"); i = j; } else { out.push(items[i]); i++; } }
        return "{" + out.join(", ") + (n > 200 ? "..." : "") + "}";
      }
      if (t.k === "struct") return "{" + t.fields.map((f) => f.name + " = " + this.fmtValue(m.load(f.t, v + f.off), f.t, true)).join(", ") + "}";
      if (t.k === "fn") return "{" + tname(t.ret) + " (" + fnParams(t) + ")} 0x" + hex(this.fnVaddr(v)) + " <" + v + ">";
      return String(v);
    }
    fmtFormat(v, t, f) {
      if (!f) return this.fmtValue(v, t);
      const n = typeof v === "bigint" ? v : BigInt(Math.trunc(Number(v) || 0));
      const sz = t && t.size ? Math.min(8, t.size) : 4;
      const u = BigInt.asUintN(sz * 8, n);
      switch (f) {
        case "x": return "0x" + u.toString(16);
        case "o": return "0" + u.toString(8);
        case "t": return u.toString(2);
        case "d": return BigInt.asIntN(sz * 8, n).toString();
        case "u": return u.toString();
        case "c": return String(Number(BigInt.asIntN(8, n))) + " '" + gdbChar(Number(n) & 255) + "'";
        case "f": return gdbFloat(Number(v), 8);
        case "a": return "0x" + u.toString(16);
        default: return this.fmtValue(v, t);
      }
    }
    // ---------- expressions ----------
    frameAt(k) { const fs = this.m.frames; return fs[fs.length - 1 - k]; }
    evalIn(text, fr) {
      if (!this.m) return this.evalConst(text);
      const tu = fr ? fr.tu : this.m.prog.tus[0];
      const toks = clex(text, {});
      const diag = new Diag({}, { w: true });
      const p = new Parser(toks, diag, { W: { default: new Set() } });
      p.scopes = [tu.scopes[0]].concat(fr && fr.stmt && fr.stmt.sc ? fr.stmt.sc : fr && fr.fn.body.sc ? [] : []);
      if (fr) {
        const all = new Map();
        for (const s of fr.fn.paramSyms) all.set(s.name, s);
        p.scopes.splice(1, 0, all);
        if (!(fr.stmt && fr.stmt.sc)) { const loc = new Map(); for (const s of fr.fn.locals) loc.set(s.name, s); p.scopes.push(loc); }
      }
      p.tags = [new Map()];
      p.fn = fr ? fr.fn : null;
      p.undeclared = (t) => { throw new GdbErr("No symbol \"" + t.v + "\" in current context."); };
      p.error = (loc, msg) => { throw new GdbErr(msg.replace(/[‘’]/g, "")); };
      let e;
      try { e = p.expr(); } catch (err) {
        if (err instanceof GdbErr) throw err;
        if (err instanceof CError) throw new GdbErr("A syntax error in expression, near `" + (p.t.k === "eof" ? "" : text.slice(Math.max(0, p.t.c - 1))) + "'.");
        throw err;
      }
      if (p.t.k !== "eof") throw new GdbErr("A syntax error in expression, near `" + text.slice(p.t.c - 1) + "'.");
      if (e.k === "id" && e.sym && e.sym.kind === "fn") return { text: "{" + tname(e.sym.t.ret) + " (" + fnParams(e.sym.t) + ")} 0x" + hex(this.fnVaddr(e.name)) + " <" + e.name + ">", t: e.sym.t };
      const f = this.m.ce(e, tu);
      let v;
      try { v = f(fr ? fr.bp : 0); } catch (err) {
        if (err instanceof CSignal) throw new GdbErr("Cannot access memory at address 0x0");
        throw err;
      }
      const t = e.t;
      return { v, t, text: this.fmtValue(v, t), truth: t.k === "int" && t.size === 8 ? v !== 0n : !!v };
    }
    // before "run" there is no program memory: gdb still works out constant expressions
    // (print 1+2, print 7/2.0, print sizeof(int), print 'A')
    evalConst(text) {
      const nosym = (name) => new GdbErr(this.g ? "No symbol \"" + name + "\" in current context." : "No symbol table is loaded.  Use the \"file\" command.");
      const p = new Parser(clex(text, {}), new Diag({}, { w: true }), { W: { default: new Set() } });
      p.undeclared = (t) => { throw nosym(t.v); };
      p.error = (loc, msg) => { throw new GdbErr(msg.replace(/[‘’]/g, "")); };
      let e;
      try { e = p.expr(); } catch (err) {
        if (err instanceof GdbErr) throw err;
        if (err instanceof CError) throw new GdbErr("A syntax error in expression, near `" + (p.t.k === "eof" ? "" : text.slice(Math.max(0, p.t.c - 1))) + "'.");
        throw err;
      }
      if (p.t.k !== "eof") throw new GdbErr("A syntax error in expression, near `" + text.slice(p.t.c - 1) + "'.");
      const ev = (n) => {
        switch (n.k) {
          case "num": return isFlt(n.t) ? Number(n.v) : BigInt(typeof n.v === "bigint" ? n.v : Math.trunc(n.v));
          case "conv": { const v = ev(n.e); if (isFlt(n.t)) return Number(v); return BigInt(constCast(typeof v === "number" ? BigInt(Math.trunc(v)) : v, T.llong, n.t)); }
          case "neg": { const v = ev(n.e); return n.op === "-" ? -v : n.op === "~" ? ~v : v; }
          case "not": { const v = ev(n.e); return v == 0 ? 1n : 0n; }   // eslint-disable-line eqeqeq
          case "bin": {
            const a = ev(n.a), b = ev(n.b);
            if (typeof a === "number" || typeof b === "number") {
              const x = Number(a), y = Number(b);
              const r = { "+": x + y, "-": x - y, "*": x * y, "/": x / y, "<": +(x < y), ">": +(x > y), "<=": +(x <= y), ">=": +(x >= y), "==": +(x === y), "!=": +(x !== y), "&&": +(!!x && !!y), "||": +(!!x || !!y) }[n.op];
              if (r == null) throw new GdbErr("Argument to arithmetic operation not a number or boolean.");
              return isFlt(n.t) ? r : BigInt(r);
            }
            if ((n.op === "/" || n.op === "%") && b === 0n) throw new GdbErr("Division by zero");
            const r = { "+": () => a + b, "-": () => a - b, "*": () => a * b, "/": () => a / b, "%": () => a % b, "<<": () => a << b, ">>": () => a >> b, "&": () => a & b, "|": () => a | b, "^": () => a ^ b,
              "<": () => BigInt(a < b), ">": () => BigInt(a > b), "<=": () => BigInt(a <= b), ">=": () => BigInt(a >= b), "==": () => BigInt(a === b), "!=": () => BigInt(a !== b), "&&": () => BigInt(!!a && !!b), "||": () => BigInt(!!a || !!b) }[n.op];
            return BigInt(constCast(r(), T.llong, n.t));
          }
          case "cond": return ev(n.test) != 0 ? ev(n.a) : ev(n.b);   // eslint-disable-line eqeqeq
          default: throw new GdbErr("evaluation of this expression requires the target program to be active");
        }
      };
      const t = e.t;
      let v = ev(e);
      if (isInt(t) && t.size < 8) v = Number(v);
      return { v, t, text: this.fmtValue(v, t), truth: !!Number(v) };
    }
    // ---------- the command loop ----------
    stopped(fr, s) {
      // pc0: where frame #0 stopped when that is not the start of a line (gdb then shows "0x... in")
      this.pc0 = this.pendingPc != null ? this.pendingPc : null; this.pendingPc = null;
      this.listObj = null; this.lastList = null;   // "list" now shows the lines around where the program stopped
      this.cur = fr; this.selected = 0; this.lastStmt = s; this.lastDepth = this.m ? this.m.frames.length : 0;
      if (this.m) this.m.flushOut();
      for (const d of this.displays) { if (!d.enabled) continue; try { const r = this.evalIn(d.expr, fr); this.out(d.num + ": " + (d.fmt ? "/" + d.fmt + " " : "") + d.expr + " = " + (d.fmt ? this.fmtFormat(r.v, r.t, d.fmt) : r.text) + "\n"); } catch (e) { if (!(e instanceof GdbErr)) throw e; } }
      for (;;) {
        const line = this.nextCmd();
        if (line == null) { throw new GdbQuit(); }
        const r = this.exec(line);
        if (r === "resume") return;
      }
    }
    nextCmd() {
      if (!this.cmds.length) return null;
      const c = this.cmds.shift();
      if (this.opts.echo) this.out(c + "\n");
      return c;
    }
    finishProgram(status, signalled) {
      if (this.m) this.m.flushOut();
      this.running = false;
      if (signalled) return status;
      return status;
    }
    // run the whole session
    session() {
      for (;;) {
        const line = this.nextCmd();
        if (line == null) break;
        const r = this.exec(line);
        if (r === "quit") break;
      }
    }
    startProgram(tempMain) {
      void tempMain;
      const ctx = this.ctx;
      const argv = [this.opts.progPath].concat(this.args);
      let stdin = null;
      const redir = this.args.findIndex((a) => a === "<");
      if (redir >= 0) { try { stdin = ctx.fs.read(this.args[redir + 1]); } catch (e) { if (!(e instanceof G.FsError)) throw e; this.out(this.args[redir + 1] + ": No such file or directory.\n"); return; } argv.splice(redir + 1, 2); }
      if (!this.opts.batch) this.out("Starting program: " + this.opts.fullPath + (this.args.length ? " " + this.args.join(" ") : "") + " \n");
      this.out("[Thread debugging using libthread_db enabled]\nUsing host libthread_db library \"/lib64/libthread_db.so.1\".\n");
      for (const w of this.bps) if (w.kind === "watch") w.old = undefined;
      this.running = true;
      this.faulted = null;
      this.mode = "continue";
      const pctx = Object.assign({}, ctx, { argv, args: argv.slice(1), stdinTTY: stdin == null && ctx.stdinTTY });
      Object.defineProperty(pctx, "stdin", { value: stdin != null ? stdin : "" });
      pctx.out = ctx.out; pctx.err = ctx.err;
      let status;
      try {
        status = runProgram(pctx, this.ex, { dbg: this, stdin: stdin != null ? stdin : "" });
      } catch (e) {
        if (e instanceof GdbQuit) { this.running = false; this.killedAtEnd = true; return "quit"; }
        throw e;
      }
      this.running = false;
      this.m = this.m || null;
      if (this.faulted) {
        if (this.faultContinue) this.out("\nProgram terminated with signal " + this.faulted.name + ", " + this.faulted.desc + ".\nThe program no longer exists.\n");
        return;
      }
      if (this.afterMain) this.out("");
      this.out("[Inferior 1 (process " + this.pid + ") exited " + (status ? "with code " + String(status).padStart(2, "0").replace(/^(\d)$/, "0$1") : "normally") + "]\n");
      this.exitCode = status;
      this.m = null;
    }
    exec(line) {
      line = line.trim();
      if (!line || line[0] === "#") return;
      const m = /^(\S+)\s*(.*)$/.exec(line);
      let cmd = m[1], arg = m[2].trim();
      const fmtM = /^(p|print|output|call|display|x|inspect)\/(\S+)$/.exec(cmd);
      let fmt = null;
      if (fmtM) { cmd = fmtM[1]; fmt = fmtM[2]; }
      const ALIAS = { r: "run", c: "continue", cont: "continue", n: "next", s: "step", b: "break", br: "break", p: "print", inspect: "print", bt: "backtrace", where: "backtrace", q: "quit", l: "list", i: "info", fin: "finish", u: "until", disp: "display", d: "delete", k: "kill", f: "frame", tb: "tbreak", wa: "watch", ni: "next", si: "step", h: "help" };
      cmd = ALIAS[cmd] || cmd;
      try {
        switch (cmd) {
          case "run": case "start": {
            if (this.running) { this.out("The program being debugged has been started already.\nStart it from the beginning? (y or n) [answered Y; input not from terminal]\n"); throw new GdbQuit(); }
            if (arg) this.args = arg.split(/\s+/);
            if (cmd === "start") {
              const fb = fnBreakAddr(this.ex, "main");
              const num = this.nextBp++;
              this.bps.push({ num, kind: "break", fn: "main", temp: true, enabled: true, hits: 0, addr: fb ? fb.addr : 0, line: null });
              this.out("Temporary breakpoint " + num + " at 0x" + hex(fb ? fb.addr : 0) + (this.g && fb ? ": file " + baseOf(fb.file) + ", line " + fb.line + "." : "") + "\n");
            }
            return this.startProgram();
          }
          case "continue": {
            if (!this.running) { this.out("The program is not being run.\n"); return; }
            if (this.faulted) { this.faultContinue = true; this.m.flushOut(); this.out("\nProgram terminated with signal " + this.faulted.name + ", " + this.faulted.desc + ".\nThe program no longer exists.\n"); { const ce = new CSignal(this.faulted.sig, this.faulted.desc); ce.handled = true; throw ce; } }
            const n = parseInt(arg, 10);
            if (n > 1) { const b = this.bps.find((x) => x.hits && x.kind === "break"); if (b) { b.ignore = n - 1; this.out("Will ignore next " + (n - 1) + " crossings of breakpoint " + b.num + ".  Continuing.\n"); } }
            this.mode = "continue";
            if (!this.opts.batch) this.out("Continuing.\n");
            return "resume";
          }
          case "next": case "step": case "until": case "advance": {
            if (!this.running) { this.out("The program is not being run.\n"); return; }
            if (this.faulted) { this.faultContinue = true; this.out("\nProgram terminated with signal " + this.faulted.name + ", " + this.faulted.desc + ".\nThe program no longer exists.\n"); const ce = new CSignal(this.faulted.sig, this.faulted.desc); ce.handled = true; throw ce; }
            if (this.afterMain) { this.out("Single stepping until exit from function __libc_start_call_main,\nwhich has no line number information.\n"); this.mode = "continue"; return "resume"; }
            const fr = this.cur;
            if (!this.g) {
              if (this.nogOutside) { this.out("Single stepping until exit from function __libc_start_call_main,\nwhich has no line number information.\n"); this.mode = "continue"; return "resume"; }
              this.out("Single stepping until exit from function " + (fr ? fr.fn.name : "main") + ",\nwhich has no line number information.\n");
              this.mode = cmd; this.stepDepth = this.m.frames.indexOf(fr) + 1; this.stepFrame = fr;
              return "resume";
            }
            const count = cmd === "next" || cmd === "step" ? parseInt(arg, 10) || 1 : 1;
            if (count > 1) { for (let i = 1; i < count; i++) this.cmds.unshift(cmd); }
            this.mode = cmd === "advance" ? "advance" : cmd;
            if (cmd === "advance") this.advanceLine = parseInt(arg, 10);
            this.stepDepth = this.m.frames.indexOf(fr) + 1 || this.m.frames.length;
            this.untilLine = fr ? fr.line : 0;
            this.stepFrame = fr;
            if (cmd === "until" && arg) { this.mode = "advance"; this.advanceLine = parseInt(arg, 10); }
            return "resume";
          }
          case "finish": {
            if (!this.running) { this.out("The program is not being run.\n"); return; }
            const fr = this.frameAt(this.selected);
            if (this.m.frames.indexOf(fr) === 0) { this.out("\"finish\" not meaningful in the outermost frame.\n"); return; }
            this.mode = "finish"; this.finishFrame = fr;
            return "resume";
          }
          case "kill":
            if (!this.running) { this.out("The program is not being run.\n"); return; }
            this.out("Kill the program being debugged? (y or n) [answered Y; input not from terminal]\n[Inferior 1 (process " + this.pid + ") killed]\n");
            throw new GdbQuit();
          case "quit":
            if (this.running && !this.opts.batch) this.out("A debugging session is active.\n\n\tInferior 1 [process " + this.pid + "] will be killed.\n\nQuit anyway? (y or n) [answered Y; input not from terminal]\n");
            if (this.running) throw new GdbQuit();
            return "quit";
          case "break": case "tbreak": return this.cmdBreak(arg, cmd === "tbreak");
          case "watch": case "rwatch": case "awatch": {
            if (!arg) { this.out("Argument required (expression to compute).\n"); return; }
            const fr = this.running ? this.frameAt(this.selected) : null;
            let cur;
            try { cur = this.evalIn(arg, fr); } catch (e) { if (e instanceof GdbErr) { this.out(e.msg + "\n"); return; } throw e; }
            const num = this.nextBp++;
            const local = fr && /^[A-Za-z_]\w*$/.test(arg) && !fr.tu.scopes[0].has(arg);
            this.bps.push({ num, kind: "watch", expr: arg, old: cur.text, enabled: true, hits: 0, frame: local ? fr : null });
            this.out((this.running ? "Hardware watchpoint " : "Watchpoint ") + num + ": " + arg + "\n");
            return;
          }
          case "delete": case "clear": {
            if (cmd === "clear") { const L = parseInt(arg, 10); const rm = this.bps.filter((b) => !b.deleted && b.line === L); rm.forEach((b) => (b.deleted = true)); this.out(rm.length ? "Deleted breakpoint" + (rm.length > 1 ? "s " : " ") + rm.map((b) => b.num).join(" ") + " \n" : "No breakpoint at " + arg + ".\n"); return; }
            if (/^display/.test(arg)) { this.displays = []; return; }
            if (!arg) { for (const b of this.bps) b.deleted = true; return; }
            for (const n of arg.split(/\s+/)) { const b = this.bps.find((x) => x.num === +n && !x.deleted); if (!b) this.out("No breakpoint number " + n + ".\n"); else b.deleted = true; }
            return;
          }
          case "disable": case "enable": {
            const nums = arg ? arg.split(/\s+/).filter((x) => /^\d+$/.test(x)).map(Number) : this.bps.map((b) => b.num);
            for (const n of nums) { const b = this.bps.find((x) => x.num === n); if (b) b.enabled = cmd === "enable"; else this.out("No breakpoint number " + n + ".\n"); }
            return;
          }
          case "condition": {
            const mm = /^(\d+)\s*(.*)$/.exec(arg);
            const b = mm && this.bps.find((x) => x.num === +mm[1]);
            if (!b) { this.out("No breakpoint number " + (mm ? mm[1] : arg) + ".\n"); return; }
            b.cond = mm[2] || null;
            if (!b.cond) this.out("Breakpoint " + b.num + " now unconditional.\n");
            return;
          }
          case "ignore": { const [n, c] = arg.split(/\s+/); const b = this.bps.find((x) => x.num === +n); if (b) { b.ignore = +c; this.out("Will ignore next " + c + " crossings of breakpoint " + n + ".\n"); } return; }
          case "print": case "output": case "call": {
            if (!arg) { if (this.hist.length) this.out("$" + (this.hist.length + 1) + " = " + this.hist[this.hist.length - 1] + "\n"), this.hist.push(this.hist[this.hist.length - 1]); else this.out("$1 = <error: No value history>\n"); return; }
            if (!this.g && this.ex.objs.length && /^[A-Za-z_]\w*$/.test(arg) && layoutExec(this.ex).funcs.some((f) => f.name === arg)) { this.hist.push("{<text variable, no debug info>} 0x" + hex(this.fnVaddr(arg)) + " <" + arg + ">"); this.out("$" + this.hist.length + " = " + this.hist[this.hist.length - 1] + "\n"); return; }
            if (!this.g && !/^\$|^[\d(\-+~!']|^sizeof\b/.test(arg)) { this.out("No symbol table is loaded.  Use the \"file\" command.\n"); return; }
            if (/^\$\d+$/.test(arg)) { const v = this.hist[+arg.slice(1) - 1]; if (v == null) { this.out("History has not yet reached " + arg + ".\n"); return; } this.hist.push(v); this.out("$" + this.hist.length + " = " + v + "\n"); return; }
            let r;
            if (/^sizeof\b/.test(arg) || this.running || /^[\d\s+\-*/%()'.]+$/.test(arg)) r = this.evalIn(arg, this.running ? this.frameAt(this.selected) : null);
            else {
              // not running: only globals and constants
              const name = (arg.match(/^[A-Za-z_]\w*/) || [null])[0];
              // look the name up in every object file (a function may live in util.c, not hello.c)
              let sym = null;
              for (const ob of this.ex.objs) { if (ob.asm) continue; const c = name ? analyze(ob).p.scopes[0].get(name) : null; if (c && (!sym || (c.kind === "fn" && c.def) || (c.kind === "var" && !c.extern))) sym = c; }
              if (sym && sym.kind === "fn") { this.hist.push("{" + tname(sym.t.ret) + " (" + fnParams(sym.t) + ")} 0x" + hex(this.fnVaddr(name)) + " <" + name + ">"); this.out("$" + this.hist.length + " = " + this.hist[this.hist.length - 1] + "\n"); return; }
              if (sym && sym.kind === "var" && sym.global) {
                const init = sym.init && sym.init.k === "expr" && sym.init.e.k === "num" ? sym.init.e.v : 0;
                this.hist.push(this.fmtValueStatic(init, sym.t)); this.out("$" + this.hist.length + " = " + this.hist[this.hist.length - 1] + "\n"); return;
              }
              if (name && !sym) { this.out("No symbol \"" + name + "\" in current context.\n"); return; }
              r = this.evalIn(arg, null);
            }
            const text = fmt ? this.fmtFormat(r.v, r.t, fmt.replace(/^\d+/, "")) : r.text;
            if (cmd === "output") { this.out(text); return; }
            if (cmd === "call" && r.t && r.t.k === "void") return;
            this.hist.push(text);
            this.out("$" + this.hist.length + " = " + text + "\n");
            return;
          }
          case "set": {
            const mm = /^(?:var(?:iable)?\s+)?(.*)$/.exec(arg);
            if (/^(args)\b/.test(arg)) { this.args = arg.replace(/^args\s*/, "").split(/\s+/).filter(Boolean); return; }
            if (/^(listsize|pagination|confirm|print|width|height|logging|style)\b/.test(arg)) return;
            if (!this.running) { this.out("The program is not being run.\n"); return; }
            this.evalIn(mm[1], this.frameAt(this.selected));
            return;
          }
          case "display": {
            if (!arg) { for (const d of this.displays) { const r = this.evalIn(d.expr, this.cur); this.out(d.num + ": " + d.expr + " = " + r.text + "\n"); } return; }
            const num = this.displays.length + 1;
            const d = { num, expr: arg, enabled: true, fmt: fmt };
            this.displays.push(d);
            if (this.running) { let r; try { r = this.evalIn(arg, this.frameAt(this.selected)); } catch (e) { if (e instanceof GdbErr) return; throw e; } this.out(num + ": " + (fmt ? "/" + fmt + " " : "") + arg + " = " + (fmt ? this.fmtFormat(r.v, r.t, fmt) : r.text) + "\n"); }
            return;
          }
          case "undisplay": if (!arg) this.displays = []; else this.displays = this.displays.filter((d) => !arg.split(/\s+/).includes(String(d.num))); return;
          case "backtrace": {
            if (!this.running) { this.out("No stack.\n"); return; }
            const fs = this.m.frames;
            const lim = parseInt(arg, 10) || fs.length;
            for (let k = 0; k < Math.min(lim, fs.length); k++) {
              const fr = fs[fs.length - 1 - k];
              const callee = fs[fs.length - k];
              const pre = k === 0 ? (this.pc0 != null ? "0x" + hex64(this.pc0) + " in " : "") : "0x" + hex64(this.retAddr(fr, callee)) + " in ";
              this.out("#" + rpad(k, 2) + " " + pre + this.frameDesc(fr) + "\n");
              if (/full/.test(arg)) this.out(this.localsText(fr).replace(/^/gm, "        "));
            }
            if (lim < fs.length) this.out("(More stack frames follow...)\n");
            return;
          }
          case "frame": case "up": case "down": {
            if (!this.running) { this.out("No stack.\n"); return; }
            const fs = this.m.frames;
            let k = this.selected;
            if (cmd === "frame") k = arg ? parseInt(arg, 10) : k;
            else if (cmd === "up") k += parseInt(arg, 10) || 1;
            else k -= parseInt(arg, 10) || 1;
            if (k >= fs.length) { this.out("Initial frame selected; you cannot go up.\n"); return; }
            if (k < 0) { this.out("Bottom (innermost) frame selected; you cannot go down.\n"); return; }
            this.selected = k;
            const fr = this.frameAt(k);
            this.out("#" + rpad(k, 2) + " " + (k ? "0x" + hex64(this.retAddr(fr, fs[fs.length - k])) + " in " : this.pc0 != null ? "0x" + hex64(this.pc0) + " in " : "") + this.frameDesc(fr) + "\n" + (this.g ? this.srcLine(fr, fr.line) : ""));
            return;
          }
          case "info": return this.cmdInfo(arg);
          case "list": return this.cmdList(arg);
          case "ptype": case "whatis": {
            if (!this.g) { this.out("No symbol table is loaded.  Use the \"file\" command.\n"); return; }
            const fr = this.running ? this.frameAt(this.selected) : null;
            let t;
            if (/^(struct|union)\s+\w+$/.test(arg) || /^(int|char|double|float|long|short|unsigned)\b/.test(arg)) {
              const tu0 = analyze(this.ex.objs[0]).p;
              const mm = /^(struct|union)\s+(\w+)$/.exec(arg);
              t = mm ? tu0.tags[0].get(mm[2]) : null;
              if (!t && !mm) { this.out("type = " + arg + "\n"); return; }
              if (!t) { this.out("No struct type named " + mm[2] + ".\n"); return; }
            } else t = this.evalIn(arg, fr).t;
            if (cmd === "ptype" && t.k === "struct") this.out("type = " + (t.union ? "union " : "struct ") + (t.tag || "{...}") + " {\n" + t.fields.map((f) => "    " + declStr(f.t, f.name) + ";\n").join("") + "}\n");
            else this.out("type = " + tname(t) + "\n");
            return;
          }
          case "x": {
            if (!this.running) { this.out("Cannot access memory at address 0x0\n"); return; }
            const fm = /^(\d*)([xduotacfs]?)([bhwg]?)$/.exec(fmt || "") || [];
            const count = parseInt(fm[1], 10) || 1;
            const f = fm[2] || "x";
            const unit = { b: 1, h: 2, w: 4, g: 8 }[fm[3]] || (f === "c" ? 1 : 4);
            const r = this.evalIn(arg, this.frameAt(this.selected));
            let a = typeof r.v === "number" ? r.v : Number(r.v);
            if (f === "s") { const s = this.m.cstr(a, 200); this.out("0x" + hex(vaddr(a)) + ":\t" + gdbStr(s) + "\n"); return; }
            let lineS = "";
            for (let i = 0; i < count; i++) {
              if (i % (unit === 8 ? 2 : unit === 1 ? 8 : 4) === 0) { if (lineS) this.out(lineS + "\n"); lineS = "0x" + hex(vaddr(a)) + ":"; }
              const v = this.m.load({ k: "int", size: unit, uns: f !== "d" }, a);
              lineS += "\t" + (f === "x" ? "0x" + BigInt(v).toString(16).padStart(unit * 2, "0") : f === "c" ? v + " '" + gdbChar(v) + "'" : String(v));
              a += unit;
            }
            if (lineS) this.out(lineS + "\n");
            return;
          }
          case "help": this.out(arg ? "Undefined command: \"" + arg + "\".  Try \"help\".\n" : "List of classes of commands:\n\naliases -- User-defined aliases of other commands.\nbreakpoints -- Making program stop at certain points.\ndata -- Examining data.\nfiles -- Specifying and examining files.\nrunning -- Running the program.\nstack -- Examining the stack.\nstatus -- Status inquiries.\n\nType \"help\" followed by a class name for a list of commands in that class.\nType \"help all\" for the list of all commands.\n"); return;
          case "echo": this.out(arg.replace(/\\n/g, "\n").replace(/\\t/g, "\t").replace(/\\(.)/g, "$1")); return;
          case "file": return;
          default:
            this.out("Undefined command: \"" + cmd + "\".  Try \"help\".\n");
            return;
        }
      } catch (e) {
        if (e instanceof GdbErr) { this.out(e.msg + "\n"); return; }
        throw e;
      }
    }
    fmtValueStatic(v, t) {
      if (t.k === "int") return t.size === 1 ? v + " '" + gdbChar(Number(v)) + "'" : String(v);
      if (t.k === "flt") return gdbFloat(Number(v), t.size);
      if (t.k === "ptr") return "0x0";
      return String(v);
    }
    startProgramQuiet() {
      // run to completion without stopping (used after stepping out of code without line info)
      const saveMode = this.mode; this.mode = "continue"; this.g0 = this.g; this.g = false;
      const r = this.startProgramNoBanner();
      this.g = this.g0; this.mode = saveMode;
      return r;
    }
    startProgramNoBanner() {
      const ctx = this.ctx;
      const argv = [this.opts.progPath].concat(this.args);
      this.running = true;
      let status;
      try { status = runProgram(Object.assign({}, ctx, { argv, out: ctx.out, err: ctx.err, stdinTTY: ctx.stdinTTY }), this.ex, { dbg: this, stdin: "" }); }
      catch (e) { if (e instanceof GdbQuit) return "quit"; throw e; }
      this.running = false;
      this.out("[Inferior 1 (process " + this.pid + ") exited " + (status ? "with code " + String(status).padStart(2, "0") : "normally") + "]\n");
    }
    localsText(fr) {
      const st = fr.stmt;
      const scopes = st && st.sc ? st.sc.slice().reverse() : [];
      let s = "";
      const seen = new Set();
      for (const sc of scopes) for (const [n, sym] of sc) {
        if (sym.kind !== "var" || sym.param || sym.global && !sym.isStatic || seen.has(n) || n === "__func__") continue;
        seen.add(n);
        const a = sym.global ? this.m.symAddr(sym) : fr.bp + sym.off;
        s += n + " = " + this.fmtValue(this.m.load(sym.t, a), sym.t) + "\n";
      }
      return s;
    }
    cmdInfo(arg) {
      const [what, ...rest] = arg.split(/\s+/);
      const W = { b: "breakpoints", br: "breakpoints", break: "breakpoints", breakpoints: "breakpoints", watchpoints: "watchpoints", locals: "locals", args: "args", frame: "frame", f: "frame", registers: "registers", r: "registers", reg: "registers", display: "display", line: "line", source: "source", functions: "functions", variables: "variables", program: "program", s: "stack", stack: "stack", all: "registers", "all-registers": "registers", sharedlibrary: "sharedlibrary", inferiors: "inferiors", signals: "signals" }[what];
      if (!what) { this.out("List of info subcommands:\n\ninfo args -- All argument variables of current stack frame or those matching REGEXPs.\ninfo breakpoints -- Status of specified breakpoints (all user-settable breakpoints if no argument).\ninfo display -- Expressions to display when program stops.\ninfo frame -- All about the selected stack frame.\ninfo functions -- All function names or those matching REGEXPs.\ninfo locals -- All local variables of current stack frame or those matching REGEXPs.\ninfo registers -- List of integer registers and their contents, for selected stack frame.\ninfo source -- Information about the current source file.\ninfo variables -- All global and static variable names or those matching REGEXPs.\ninfo watchpoints -- Status of specified watchpoints (all watchpoints if no argument).\n"); return; }
      switch (W) {
        case "breakpoints": case "watchpoints": {
          const list = this.bps.filter((b) => !b.deleted && (W === "breakpoints" || b.kind === "watch"));
          if (!list.length) { this.out(W === "breakpoints" ? "No breakpoints, watchpoints, tracepoints, or catchpoints.\n" : "No watchpoints.\n"); return; }
          let s = "Num     Type           Disp Enb Address            What\n";
          for (const b of list) {
            if (b.kind === "watch") s += rpad(b.num, 8) + rpad("hw watchpoint", 15) + "keep " + (b.enabled ? "y" : "n") + "                      " + b.expr + "\n";
            else s += rpad(b.num, 8) + rpad("breakpoint", 15) + (b.temp ? "del  " : "keep ") + (b.enabled ? "y" : "n") + "   0x" + hex64(b.addr) + " " + (this.g ? "in " + b.where + " at " + b.fileShort + ":" + b.lineShown : "<" + b.fn + "+" + (b.addr - this.fnVaddr(b.fn)) + ">") + "\n";
            if (b.cond) s += "\tstop only if " + b.cond + "\n";
            if (b.hits) s += "\tbreakpoint already hit " + b.hits + " time" + (b.hits > 1 ? "s" : "") + "\n";
          }
          this.out(s);
          return;
        }
        case "locals": {
          if (!this.running) { this.out("No frame selected.\n"); return; }
          if (!this.g) { this.out("No symbol table info available.\n"); return; }
          const s = this.localsText(this.frameAt(this.selected));
          this.out(s || "No locals.\n");
          return;
        }
        case "args": {
          if (!this.running) { this.out("No frame selected.\n"); return; }
          const fr = this.frameAt(this.selected);
          if (!fr.fn.paramSyms.length) { this.out("No arguments.\n"); return; }
          for (const p of fr.fn.paramSyms) this.out(p.name + " = " + this.fmtValue(this.m.load(p.t, fr.bp + p.off), p.t) + "\n");
          return;
        }
        case "frame": {
          if (!this.running) { this.out("No stack.\n"); return; }
          const fr = this.frameAt(this.selected);
          const sp = 0x7fffffffe0f0 - this.selected * 0x20;
          this.out("Stack level " + this.selected + ", frame at 0x" + hex(sp + 0x10) + ":\n rip = 0x" + hex(this.lineAddr(fr, fr.line)) + " in " + fr.fn.name + " (" + baseOf(fr.tu.__obj.src) + ":" + fr.line + "); saved rip = 0x7ffff7c2a1ca\n source language c.\n Arglist at 0x" + hex(sp) + ", args: " + fr.fn.paramSyms.map((p) => p.name + "=" + this.fmtValue(this.m.load(p.t, fr.bp + p.off), p.t, true)).join(", ") + "\n Locals at 0x" + hex(sp) + ", Previous frame's sp is 0x" + hex(sp + 0x10) + "\n Saved registers:\n  rbp at 0x" + hex(sp) + ", rip at 0x" + hex(sp + 8) + "\n");
          return;
        }
        case "registers": {
          if (!this.running) { this.out("The program has no registers now.\n"); return; }
          const fr = this.frameAt(this.selected);
          const rip = this.lineAddr(fr, fr.line);
          const regs = [["rax", 0x1c], ["rbx", 0x7fffffffe1c8], ["rcx", 0x403e18], ["rdx", 0x7fffffffe1d8], ["rsi", 0x7fffffffe1c8], ["rdi", 1], ["rbp", 0x7fffffffe0b0], ["rsp", 0x7fffffffe0a0], ["rip", rip]];
          const want = rest.filter(Boolean).map((r) => r.replace(/^\$/, ""));
          for (const [n, v] of regs) if (!want.length || want.includes(n)) this.out(rpad(n, 15) + rpad("0x" + hex(v), 19) + " " + (n === "rip" ? "0x" + hex(v) + " <" + fr.fn.name + "+" + (v - this.fnVaddr(fr.fn.name)) + ">" : n === "rbp" || n === "rsp" ? "0x" + hex(v) : String(v)) + "\n");
          if (!want.length) this.out("eflags         0x246               [ IF ZF PF ]\n");
          return;
        }
        case "display": {
          if (!this.displays.length) { this.out("There are no auto-display expressions now.\n"); return; }
          this.out("Auto-display expressions now in effect:\nNum Enb Expression\n" + this.displays.map((d) => d.num + ":   " + (d.enabled ? "y" : "n") + "  " + d.expr + "\n").join(""));
          return;
        }
        case "line": {
          const fr = this.running ? this.frameAt(this.selected) : null;
          if (!fr) { this.out("No line number information available.\n"); return; }
          this.out("Line " + fr.line + " of \"" + baseOf(fr.tu.__obj.src) + "\" starts at address 0x" + hex(this.lineAddr(fr, fr.line)) + " <" + fr.fn.name + "+" + (this.lineAddr(fr, fr.line) - this.fnVaddr(fr.fn.name)) + "> and ends at 0x" + hex(this.lineAddr(fr, fr.line) + 7) + " <" + fr.fn.name + "+" + (this.lineAddr(fr, fr.line) + 7 - this.fnVaddr(fr.fn.name)) + ">.\n");
          return;
        }
        case "source": {
          if (!this.running) { this.out("No current source file.\n"); return; }
          const fr = this.frameAt(this.selected);
          this.out("Current source file is " + baseOf(fr.tu.__obj.src) + "\nCompilation directory is /home/learner\nLocated in /home/learner/" + fr.tu.__obj.src + "\nContains " + this.srcLines(fr).length + " lines.\nSource language is c.\nProducer is GNU C23 " + GCC_FULL + " -mtune=generic -march=x86-64 -g.\nCompiled with DWARF 5 debugging format.\nDoes not include preprocessor macro info.\n");
          return;
        }
        case "functions": {
          const re = rest.join(" ");
          let rx;
          try { rx = new RegExp(re); } catch (e) { this.out("Invalid regexp: " + re + "\n"); return; }
          let s = re ? "All functions matching regular expression \"" + re + "\":\n" : "All defined functions:\n";
          if (!this.ex.objs.length) { this.out(s); return; }
          const L = layoutExec(this.ex);
          const byFile = new Map();
          if (this.g) for (const f of L.funcs) { if (!rx.test(f.name)) continue; const k = f.obj.src; if (!byFile.has(k)) byFile.set(k, []); byFile.get(k).push(f); }
          for (const file of [...byFile.keys()].sort()) s += "\nFile " + file + ":\n" + byFile.get(file).sort((a, b) => nmCompare(a.name, b.name)).map((f) => f.f.sym.loc.l + ":\t" + (f.isStatic || f.f.isStatic ? "static " : "") + declStr(f.f.sym.t, f.name, true).replace(/\(\)$/, "(void)") + ";\n").join("");
          // the startup code from crt1.o and crtbegin.o has no debug information
          const nd = [[0x401000, "_init"]].concat(L.imports.map((i, k) => [0x401030 + 16 * k, i + "@plt"]), [[L.text, "_start"], [L.text + 0x30, "_dl_relocate_static_pie"], [L.text + 0x40, "_dl_relocate_static_pie_ifunc"],
            [L.text + 0x50, "deregister_tm_clones"], [L.text + 0x80, "register_tm_clones"], [L.text + 0xc0, "__do_global_dtors_aux"], [L.text + 0xf0, "frame_dummy"], [L.fini, "_fini"]]);
          if (!this.g) for (const f of L.funcs) nd.push([f.addr, f.name]);
          const shown = nd.filter((x) => rx.test(x[1])).sort((a, b) => a[0] - b[0]);
          if (shown.length) s += "\nNon-debugging symbols:\n" + shown.map((x) => "0x" + hex64(x[0]) + "  " + x[1] + "\n").join("");
          this.out(s);
          return;
        }
        case "variables": {
          const tu0 = analyze(this.ex.objs[0]).p;
          this.out("All defined variables:\n" + (tu0.globals.length ? "\nFile " + tu0.mainFile + ":\n" + tu0.globals.filter((g) => !g.extern).map((g) => (g.loc ? g.loc.l : 0) + ":\t" + (g.isStatic ? "static " : "") + declStr(g.t, g.uniq ? g.name : g.name) + ";\n").join("") : "") + "\nNon-debugging symbols:\n0x00000000004004a8  _IO_stdin_used\n");
          return;
        }
        case "program": this.out(this.running ? "\tUsing the running image of child process " + this.pid + ".\nProgram stopped at 0x" + hex(this.cur ? this.lineAddr(this.cur, this.cur.line) : 0) + ".\nIt stopped at a breakpoint that has since been deleted.\n" : "The program being debugged is not being run.\n"); return;
        case "stack": return this.exec("backtrace");
        case "sharedlibrary": this.out(this.running ? "From                To                  Syms Read   Shared Object Library\n0x00007ffff7fc5000  0x00007ffff7fee1f4  Yes         /lib64/ld-linux-x86-64.so.2\n0x00007ffff7c2a3c0  0x00007ffff7da1b9d  Yes         /lib64/libc.so.6\n" : "No shared libraries loaded at this time.\n"); return;
        case "inferiors": this.out("  Num  Description       Connection           Executable        \n* 1    " + (this.running ? rpad("process " + this.pid, 17) + " " + rpad("1 (native)", 20) : rpad("<null>", 17) + " " + rpad("", 20)) + " " + this.opts.fullPath + " \n"); return;
        default: this.out("Undefined info command: \"" + arg + "\".  Try \"help info\".\n");
      }
    }
    cmdBreak(arg, temp) {
      const L = layoutExec(this.ex);
      let fn = null, line = null, file = null, cond = null;
      const cm = /^(.*?)\s+if\s+(.*)$/.exec(arg);
      if (cm) { arg = cm[1]; cond = cm[2]; }
      if (!arg) {
        if (!this.running) { this.out("No default breakpoint location now selected.\n"); return; }
        line = this.cur ? this.cur.line : null;
      } else if (/^\d+$/.test(arg)) line = +arg;
      else if (/^[\w./-]+:\d+$/.test(arg)) { file = arg.split(":")[0]; line = +arg.split(":")[1]; }
      else if (/^\*0x[0-9a-f]+$/i.test(arg)) { const a = parseInt(arg.slice(1), 16); const info = addrToLine(this.ex, a); if (info) { fn = null; line = info.line; } }
      else fn = arg.replace(/^.*:/, "");
      const num = this.nextBp++;
      if (fn) {
        const fb = fnBreakAddr(this.ex, fn);
        if (!fb) {
          if (L.imports.includes(fn) || LIBC[fn]) { const k = L.imports.indexOf(fn); const a = k >= 0 ? 0x401030 + 16 * k + 4 : 0x401030; this.bps.push({ num, kind: "break", fn: "__never__", temp, enabled: true, hits: 0, addr: a, where: fn, fileShort: "", lineShown: 0 }); this.out("Breakpoint " + num + " at 0x" + hex(a) + "\n"); return; }
          this.nextBp--;
          this.out("Function \"" + fn + "\" not defined.\n");
          if (!this.opts.batch) this.out("Make breakpoint pending on future shared library load? (y or [n]) [answered N; input not from terminal]\n");
          return;
        }
        if (!this.g) {
          // no line table: gdb's prologue analysis skips "push %rbp; mov %rsp,%rbp" and a "sub $N,%rsp"
          const lf = L.funcs.find((x) => x.name === fn), ins = lf && lf.f.insns;
          if (ins && ins.length > 2) { const k = ins[2].ins && ins[2].ins.op === "subq" ? 3 : 2; fb.addr = lf.addr + (ins[k] ? ins[k].off : ins[2].off); }
        }
        const b = { num, kind: "break", fn, temp, enabled: true, hits: 0, addr: fb.addr, where: fn, fileShort: baseOf(fb.file), lineShown: fb.line, cond };
        this.bps.push(b);
        this.out((temp ? "Temporary breakpoint " : "Breakpoint ") + num + " at 0x" + hex(fb.addr) + (this.g ? ": file " + baseOf(fb.file) + ", line " + fb.line + "." : "") + "\n");
        return;
      }
      if (!this.g) { this.nextBp--; this.out("No symbol table is loaded.  Use the \"file\" command.\n"); return; }
      const la = lineToAddr(this.ex, file, line);
      if (!la) {
        this.nextBp--;
        if (file && !L.funcs.some((f) => baseOf(f.obj.src) === baseOf(file))) this.out("No source file named " + file + ".\n");
        else this.out("No line " + line + " in " + (file ? "file \"" + file + "\"" : "the current file") + ".\n");
        if (!this.opts.batch) this.out("Make breakpoint pending on future shared library load? (y or [n]) [answered N; input not from terminal]\n");
        return;
      }
      const b = { num, kind: "break", line: la.line, file, temp, enabled: true, hits: 0, addr: la.addr, where: la.fn, fileShort: baseOf(la.file), lineShown: la.line, cond };
      this.bps.push(b);
      this.out((temp ? "Temporary breakpoint " : "Breakpoint ") + num + " at 0x" + hex(la.addr) + ": file " + baseOf(la.file) + ", line " + la.line + ".\n");
    }
    cmdList(arg) {
      if (!this.g) { this.out("No symbol table is loaded.  Use the \"file\" command.\n"); return; }
      const L = layoutExec(this.ex);
      let obj = this.listObj || (this.running && this.cur ? this.cur.tu.__obj : (L.funcs.find((f) => f.name === "main") || L.funcs[0] || {}).obj);
      // "list FUNCTION", "list FILE:LINE", "list FILE:FUNCTION" switch to that function's source file
      const where = /^([^:\s]+):(.+)$/.exec(arg || "");
      if (where && /\.[A-Za-z]+$/.test(where[1])) {
        const o2 = L.funcs.map((f) => f.obj).find((ob) => baseOf(ob.src) === baseOf(where[1]));
        if (!o2) { this.out("No source file named " + where[1] + ".\n"); return; }
        obj = o2; arg = where[2]; this.lastList = null;
      } else if (arg && /^[A-Za-z_]\w*$/.test(arg)) {
        const f = L.funcs.find((x) => x.name === arg);
        if (f) { obj = f.obj; this.lastList = null; }
      }
      if (!obj) return;
      this.listObj = obj;
      const lines = srcOf(obj, this.ctx.fs);
      let first;
      if (!arg) {
        if (this.lastList != null) first = this.lastList;
        else if (this.running && this.cur) first = Math.max(1, this.cur.line - 5);
        else { const mf = L.funcs.find((f) => f.name === "main"); first = Math.max(1, (mf ? mf.f.sym.loc.l : 1) - 4); }
      } else if (/^\d+$/.test(arg)) first = Math.max(1, +arg - 5);
      else if (/^\d+,\d*$/.test(arg)) { const [a, b] = arg.split(","); first = +a; if (b) { for (let k = first; k <= +b && k <= lines.length; k++) this.out(k + "\t" + lines[k - 1] + "\n"); this.lastList = +b + 1; return; } }
      else if (arg === "-") first = Math.max(1, (this.lastListStart || 11) - 10);
      else {
        const f = L.funcs.find((x) => x.name === arg.replace(/^.*:/, ""));
        if (!f) { this.out("Function \"" + arg + "\" not defined.\n"); return; }
        first = Math.max(1, f.f.sym.loc.l - 4);
      }
      if (first > lines.length) {
        if (!arg && this.lastList != null) { this.out("End of the file was already reached, use \"list .\" to list the current location again\n"); return; }
        this.out("Line number " + first + " out of range; \"" + baseOf(obj.src) + "\" has " + lines.length + " lines.\n"); return;
      }
      for (let k = first; k < first + 10 && k <= lines.length; k++) this.out(k + "\t" + lines[k - 1] + "\n");
      this.lastListStart = first;
      this.lastList = first + 10;
    }
  }
  function declStr(t, name, fnStyle) {
    if (t.k === "arr") return declStr(t.of, name + "[" + (t.n == null ? "" : t.n) + "]");
    if (t.k === "ptr" && t.to.k === "fn") return tname(t.to.ret) + " (*" + name + ")(" + fnParams(t.to) + ")";
    if (t.k === "ptr") { const inner = tname(t); return inner + (/\*$/.test(inner) ? "" : " ") + name; }
    if (t.k === "fn") return tname(t.ret) + " " + name + "(" + fnParams(t) + ")";
    void fnStyle;
    return tname(t) + " " + name;
  }

  function gdbMain(ctx) {
    const args = ctx.args.slice();
    const o = { batch: false, quiet: false, cmds: [], files: [], progArgs: [] };
    for (let i = 0; i < args.length; i++) {
      const a = args[i];
      if (a === "-batch" || a === "--batch") { o.batch = true; o.quiet = true; }
      else if (a === "-q" || a === "-quiet" || a === "-silent" || a === "--quiet" || a === "--silent") o.quiet = true;
      else if (a === "-ex" || a === "--ex" || a === "-eval-command" || a === "--eval-command") o.cmds.push(args[++i]);
      else if (a.startsWith("--eval-command=")) o.cmds.push(a.slice(15));
      else if (a === "-x" || a === "--command") { const f = args[++i]; try { o.cmds.push(...ctx.fs.read(f).split("\n")); } catch (e) { if (!(e instanceof G.FsError)) throw e; ctx.err(f + ": No such file or directory.\n"); } }
      else if (a === "--args" || a === "-args") { o.files.push(args[i + 1]); o.progArgs = args.slice(i + 2); break; }
      else if (a === "-tui" || a === "--tui") { ctx.err("[sandbox: the text user interface needs a real terminal; using the plain command line]\n"); }
      else if (a === "-nx" || a === "--nx" || a === "-n" || a === "--nh") { /* no init files */ }
      else if (a === "--help" || a === "-help") { ctx.out("This is the GNU debugger.  Usage:\n\n    gdb [options] [executable-file [core-file or process-id]]\n    gdb [options] --args executable-file [inferior-arguments ...]\n\nSelection of debuggee and its files:\n\n  --args             Arguments after executable-file are passed to inferior.\n\nInitial commands and command files:\n\n  --command=FILE, -x Execute GDB commands from FILE.\n  --eval-command=COMMAND, -ex\n                     Execute a single GDB command.\n\nOutput and user interface control:\n\n  --batch            Exit after processing options.\n  --quiet, -q        Do not print version number on startup.\n\n(In this sandbox, gdb is a teaching simulation driven by a C interpreter.)\n"); return 0; }
      else if (a === "--version" || a === "-v") { ctx.out("GNU gdb (Fedora Linux) 18.1-1.fc45\nCopyright (C) 2026 Free Software Foundation, Inc.\nLicense GPLv3+: GNU GPL version 3 or later <http://gnu.org/licenses/gpl.html>\nThis is free software: you are free to change and redistribute it.\nThere is NO WARRANTY, to the extent permitted by law.\n"); return 0; }
      else if (a[0] === "-") { ctx.err(ctx.name + ": unrecognized option '" + a + "'\nUse `" + ctx.name + " --help' for a complete list of options.\n"); return 1; }
      else o.files.push(a);
    }
    if (!o.batch) {
      if (!o.quiet) ctx.out("GNU gdb (Fedora Linux) 18.1-1.fc45\nCopyright (C) 2026 Free Software Foundation, Inc.\nLicense GPLv3+: GNU GPL version 3 or later <http://gnu.org/licenses/gpl.html>\nThis is free software: you are free to change and redistribute it.\nThere is NO WARRANTY, to the extent permitted by law.\nType \"show copying\" and \"show warranty\" for details.\nThis GDB was configured as \"x86_64-redhat-linux-gnu\".\nType \"show configuration\" for configuration details.\nFor bug reporting instructions, please see:\n<https://www.gnu.org/software/gdb/bugs/>.\nFind the GDB manual and other documentation resources online at:\n    <http://www.gnu.org/software/gdb/documentation/>.\n\nFor help, type \"help\".\nType \"apropos word\" to search for commands related to \"word\".\n");
      // commands from stdin (gdb reads them like a terminal would)
      if (!ctx.stdinTTY) o.cmds.push(...ctx.stdin.split("\n"));
      else if (!o.cmds.length) { o.cmds.push(); }
    }
    const prog = o.files[0];
    if (!prog) {
      if (!o.batch && ctx.stdinTTY && !o.cmds.length) { ctx.err("[sandbox: gdb is not interactive here. Give it commands with -ex or a pipe, e.g. gdb -batch -ex 'break main' -ex run -ex bt ./a.out]\n"); return 0; }
      const dbg = new Debugger(ctx, { kind: "exec", objs: [], g: false }, Object.assign(o, { progPath: "", fullPath: "" }));
      dbg.session();
      return 0;
    }
    let data;
    try { data = ctx.fs.read(prog); } catch (e) {
      if (!(e instanceof G.FsError)) throw e;
      ctx.out(prog + ": No such file or directory.\n");
      if (o.batch || o.cmds.length) { for (const c of o.cmds) if (/^\s*(r|run|start)\b/.test(c)) ctx.out("No executable file specified.\nUse the \"file\" or \"exec-file\" command.\n"); }
      return 1;
    }
    const ex = readPayload(data);
    if (!ex || ex.kind !== "exec") {
      ctx.out("\"" + ctx.fs.abs(prog) + "\": not in executable format: file format not recognized\n");
      return 1;
    }
    if (!o.quiet || !o.batch) { if (!o.batch) ctx.out("Reading symbols from " + prog + "...\n" + (ex.g ? "" : "(No debugging symbols found in " + prog + ")\n")); }
    const progPath = prog.indexOf("/") >= 0 ? prog : "./" + prog;
    const dbg = new Debugger(ctx, ex, Object.assign(o, { progPath, fullPath: ctx.fs.abs(prog) }));
    if (!o.batch && !ctx.stdinTTY) dbg.out = (s) => ctx.out(s);
    const interactive = !o.batch;
    if (interactive) {
      // show prompts the way gdb does when commands come from a pipe
      const origNext = dbg.nextCmd.bind(dbg);
      dbg.nextCmd = () => { ctx.out("(gdb) "); const c = origNext(); return c; };
    }
    for (const tu of ex.objs.map((x) => analyze(x).p)) void tu;
    try { dbg.session(); } catch (e) { if (!(e instanceof GdbQuit)) throw e; }
    if (dbg.running) { if (o.batch) { /* batch mode kills the program quietly */ } }
    return 0;
  }

  /* ---------------------------------------------------------------- */
  /* make: a real (small) GNU make                                      */
  /* ---------------------------------------------------------------- */
  class MakeErr { constructor(msg, status) { this.msg = msg; this.status = status == null ? 2 : status; } }
  const MAKE_VERSION = "4.4.1";
  const BUILTIN_VARS = {
    AR: "ar", ARFLAGS: "-rv", AS: "as", CC: "cc", CXX: "g++", CPP: "$(CC) -E", FC: "f77", LEX: "lex", YACC: "yacc", MAKEINFO: "makeinfo", TEX: "tex", RM: "rm -f",
    "COMPILE.c": "$(CC) $(CFLAGS) $(CPPFLAGS) $(TARGET_ARCH) -c", "LINK.c": "$(CC) $(CFLAGS) $(CPPFLAGS) $(LDFLAGS) $(TARGET_ARCH)", "LINK.o": "$(CC) $(LDFLAGS) $(TARGET_ARCH)",
    "COMPILE.cc": "$(CXX) $(CXXFLAGS) $(CPPFLAGS) $(TARGET_ARCH) -c", "LINK.cc": "$(CXX) $(CXXFLAGS) $(CPPFLAGS) $(LDFLAGS) $(TARGET_ARCH)",
    "COMPILE.cpp": "$(COMPILE.cc)", "LINK.cpp": "$(LINK.cc)", "COMPILE.s": "$(AS) $(ASFLAGS) $(TARGET_MACH)", "YACC.y": "$(YACC) $(YFLAGS)", "LEX.l": "$(LEX) $(LFLAGS) -t",
    OUTPUT_OPTION: "-o $@", ".SHELLFLAGS": "-c", SHELL: "/bin/sh", MAKE_VERSION, ".FEATURES": "target-specific order-only second-expansion else-if shortest-stem undefine oneshell nocomment grouped-target extra-prereqs notintermediate shell-export jobserver output-sync check-symlink load",
  };
  const BUILTIN_RULES = [
    ["%.o", ["%.c"], ["$(COMPILE.c) $(OUTPUT_OPTION) $<"]],
    ["%.o", ["%.cc"], ["$(COMPILE.cc) $(OUTPUT_OPTION) $<"]],
    ["%.o", ["%.cpp"], ["$(COMPILE.cpp) $(OUTPUT_OPTION) $<"]],
    ["%.o", ["%.s"], ["$(COMPILE.s) -o $@ $<"]],
    ["%", ["%.o"], ["$(LINK.o) $^ $(LOADLIBES) $(LDLIBS) -o $@"]],
    ["%", ["%.c"], ["$(LINK.c) $^ $(LOADLIBES) $(LDLIBS) -o $@"]],
    ["%", ["%.cc"], ["$(LINK.cc) $^ $(LOADLIBES) $(LDLIBS) -o $@"]],
    ["%", ["%.cpp"], ["$(LINK.cpp) $^ $(LOADLIBES) $(LDLIBS) -o $@"]],
    ["%.c", ["%.y"], ["$(YACC.y) $<", "mv -f y.tab.c $@"]],
    ["%.c", ["%.l"], ["@$(RM) $@", "$(LEX.l) $< > $@"]],
    ["%.info", ["%.texi"], ["$(MAKEINFO) $(MAKEINFO_FLAGS) $< -o $@"]],
  ];
  function mSplit(s) { return s.split(/\s+/).filter(Boolean); }
  function patMatch(pat, name) {
    const k = pat.indexOf("%");
    if (k < 0) return pat === name ? "" : null;
    const pre = pat.slice(0, k), suf = pat.slice(k + 1);
    // patterns without a slash match the file name part only (GNU make rule)
    if (pat.indexOf("/") < 0 && name.indexOf("/") >= 0) {
      const d = name.slice(0, name.lastIndexOf("/") + 1), b = name.slice(d.length);
      const st = patMatch(pat, b);
      return st == null ? null : d + st;
    }
    if (name.length < pre.length + suf.length || !name.startsWith(pre) || !name.endsWith(suf)) return null;
    return name.slice(pre.length, name.length - suf.length);
  }
  function patSubst(pat, stem) {
    if (pat.indexOf("%") < 0) return pat;
    const sl = stem.lastIndexOf("/");
    if (sl >= 0 && pat.indexOf("/") < 0) return stem.slice(0, sl + 1) + pat.replace("%", stem.slice(sl + 1));
    return pat.replace("%", stem);
  }
  function patsubstWord(from, to, w) {
    const k = from.indexOf("%");
    if (k < 0) return w === from ? to : w;
    const st = patMatch(from, w);
    if (st == null || (from.indexOf("/") < 0 && w.indexOf("/") >= 0 && !w.startsWith(from.slice(0, k)))) {
      if (st == null) return w;
    }
    const pre = from.slice(0, k), suf = from.slice(k + 1);
    if (!w.startsWith(pre) || !w.endsWith(suf) || w.length < pre.length + suf.length) return w;
    const stem = w.slice(pre.length, w.length - suf.length);
    return to.indexOf("%") >= 0 ? to.replace("%", stem) : to;
  }
  class Make {
    constructor(ctx, opts) {
      this.ctx = ctx; this.opts = opts;
      this.vars = new Map();
      this.rules = new Map();       // target -> {prereqs, oo, recipe, file, line, dcolon}
      this.patterns = [];           // user pattern rules
      this.phony = new Set();
      this.order = [];
      this.defaultGoal = null;
      this.level = +(ctx.env.MAKELEVEL || 0);
      this.name = "make" + (this.level ? "[" + this.level + "]" : "");
      this.done = new Map();
      this.targetVars = new Map();
      this.silentAll = false;
      this.errors = 0;
      for (const [k, v] of Object.entries(BUILTIN_VARS)) this.vars.set(k, { v, flavor: "recursive", origin: "default" });
      this.vars.set("MAKE", { v: "make", flavor: "recursive", origin: "default" });
      this.vars.set("CURDIR", { v: ctx.fs.cwd, flavor: "simple", origin: "file" });
      this.vars.set("MAKELEVEL", { v: String(this.level), flavor: "simple", origin: "environment" });
      for (const [k, v] of Object.entries(ctx.env)) if (!this.vars.has(k) || this.vars.get(k).origin === "default") { if (/^[A-Za-z_][\w.]*$/.test(k) && k !== "SHELL" && k !== "MAKELEVEL" && k !== "MAKEFLAGS") this.vars.set(k, { v: String(v), flavor: "recursive", origin: "environment", env: true }); }
      for (const [k, v] of opts.cmdVars) this.vars.set(k, { v, flavor: "recursive", origin: "command line" });
      if (opts.noBuiltinVars) for (const k of Object.keys(BUILTIN_VARS)) if (this.vars.get(k).origin === "default") this.vars.delete(k);
      this.vars.set("MAKEFLAGS", { v: opts.flagsStr, flavor: "simple", origin: "file" });
      this.vars.set("MAKEFILE_LIST", { v: "", flavor: "simple", origin: "file" });
    }
    out(s) { this.ctx.out(s); }
    err(s) { this.ctx.err(s); }
    /* ---- expansion ---- */
    getVar(name, auto) {
      if (auto && Object.prototype.hasOwnProperty.call(auto, name)) return auto[name];
      const m = /^([@<^+?*%])([DF])$/.exec(name);
      if (m && auto && auto[m[1]] != null) {
        return mSplit(auto[m[1]]).map((w) => (m[2] === "D" ? (w.indexOf("/") >= 0 ? w.slice(0, w.lastIndexOf("/")) || "/" : ".") : baseOf(w))).join(" ");
      }
      if (auto && auto.__tv && auto.__tv.has(name)) { const tv = auto.__tv.get(name); return tv.flavor === "simple" ? tv.v : this.expand(tv.v, auto); }
      const v = this.vars.get(name);
      if (!v) return "";
      if (v.flavor === "simple") return v.v;
      if (v.busy) throw new MakeErr((v.defLoc || this.loc()) + "*** Recursive variable '" + name + "' references itself (eventually).  Stop.");
      v.busy = true;
      try { return this.expand(v.v, auto); } finally { v.busy = false; }
    }
    loc() { return this.curFile ? this.curFile + ":" + this.curLine + ": " : this.name + ": "; }
    expand(s, auto) {
      if (s.indexOf("$") < 0) return s;
      let out = "";
      for (let i = 0; i < s.length; i++) {
        const c = s[i];
        if (c !== "$") { out += c; continue; }
        const n = s[i + 1];
        if (n === undefined) break;
        if (n === "$") { out += "$"; i++; continue; }
        if (n === "(" || n === "{") {
          const close = n === "(" ? ")" : "}";
          let depth = 1, j = i + 2;
          for (; j < s.length; j++) { if (s[j] === n) depth++; else if (s[j] === close) { depth--; if (!depth) break; } }
          if (j >= s.length) throw new MakeErr(this.loc() + "*** unterminated variable reference.  Stop.");
          out += this.ref(s.slice(i + 2, j), auto);
          i = j;
          continue;
        }
        out += this.getVar(n, auto);
        i++;
      }
      return out;
    }
    ref(body, auto) {
      // function call?
      const fm = /^([a-z-]+)[ \t]+([\s\S]*)$/.exec(body) || /^([a-z-]+),([\s\S]*)$/.exec(body);
      if (fm && MAKE_FUNCS[fm[1]]) return MAKE_FUNCS[fm[1]](this, fm[2], auto);
      // substitution reference $(VAR:a=b)
      const sm = /^([^:=]+):([^=]*)=([\s\S]*)$/.exec(body);
      if (sm && body.indexOf("$") < 0) {
        const val = this.getVar(sm[1], auto);
        let from = sm[2], to = sm[3];
        if (from.indexOf("%") < 0) { from = "%" + from; to = "%" + to; }
        return mSplit(val).map((w) => patsubstWord(from, to, w)).join(" ");
      }
      const name = body.indexOf("$") >= 0 ? this.expand(body, auto) : body;
      const sm2 = /^([^:=]+):([^=]*)=([\s\S]*)$/.exec(name);
      if (sm2) { let from = sm2[2], to = sm2[3]; if (from.indexOf("%") < 0) { from = "%" + from; to = "%" + to; } return mSplit(this.getVar(sm2[1], auto)).map((w) => patsubstWord(from, to, w)).join(" "); }
      return this.getVar(name, auto);
    }
    // split a function's argument string on top-level commas
    args(s, n) {
      const out = [];
      let depth = 0, cur = "";
      for (let i = 0; i < s.length; i++) {
        const c = s[i];
        if (c === "(" || c === "{") depth++;
        else if (c === ")" || c === "}") depth--;
        if (c === "," && depth === 0 && (n == null || out.length < n - 1)) { out.push(cur); cur = ""; continue; }
        cur += c;
      }
      out.push(cur);
      return out;
    }
    setVar(name, op, value, origin, target) {
      this.setVar0(name, op, value, origin, target);
      // remember where it was defined: "Recursive variable 'X' references itself" points there
      const v = (target ? this.tvFor(target) : this.vars).get(name);
      if (v && this.curFile) { v.defLoc = this.curFile + ":" + this.curLine + ": "; v.defFile = this.curFile; v.defLine = this.curLine; }
    }
    setVar0(name, op, value, origin, target) {
      const store = target ? this.tvFor(target) : this.vars;
      const old = store.get(name);
      if (old && old.origin === "command line" && origin !== "override" && origin !== "command line") return;
      if (op === "?=") { if (old && !(old.origin === "default" && false)) return; store.set(name, { v: value, flavor: "recursive", origin: origin || "file" }); return; }
      if (op === "+=") {
        if (old) { if (old.flavor === "simple") old.v = (old.v ? old.v + " " : "") + this.expand(value); else old.v = (old.v ? old.v + " " : "") + value; if (old.origin === "default" || old.origin === "environment") old.origin = "file"; return; }
        store.set(name, { v: value, flavor: "recursive", origin: origin || "file" }); return;
      }
      if (op === ":=" || op === "::=") { store.set(name, { v: this.expand(value), flavor: "simple", origin: origin || "file", export: old && old.export }); return; }
      if (op === ":::=") { store.set(name, { v: this.expand(value).replace(/\$/g, "$$$$"), flavor: "recursive", origin: origin || "file" }); return; }
      if (op === "!=") { const r = this.shell(this.expand(value)); store.set(name, { v: r, flavor: "simple", origin: origin || "file" }); return; }
      store.set(name, { v: value, flavor: "recursive", origin: origin || "file", export: old && old.export });
    }
    tvFor(t) { if (!this.targetVars.has(t)) this.targetVars.set(t, new Map()); return this.targetVars.get(t); }
    shell(cmd) {
      const r = this.ctx.sh.run(cmd, { env: this.exportEnv() });
      if (r.stderr) this.err(r.stderr);
      this.lastShellStatus = r.status;
      return r.stdout.replace(/\n+$/, "").replace(/\n/g, " ");
    }
    exportEnv(auto) {
      const env = { MAKELEVEL: String(this.level + 1) };
      if (this.opts.flagsStr) env.MAKEFLAGS = this.opts.flagsStr;
      for (const [k, v] of this.vars) if (v.export || (v.origin === "command line") || (this.exportAll && /^[A-Za-z_]\w*$/.test(k) && v.origin !== "default")) env[k] = this.getVar(k, auto);
      return env;
    }
    /* ---- reading makefiles ---- */
    readFile(path, text) {
      this.vars.get("MAKEFILE_LIST").v += " " + path;
      const lines = text.replace(/\r\n/g, "\n").split("\n");
      if (lines.length && lines[lines.length - 1] === "") lines.pop();
      const cond = [];   // {active, done, parent}
      const active = () => cond.every((c) => c.active);
      let rule = null;   // current rule for recipe lines
      let defining = null;
      const prefix = () => { const v = this.vars.get(".RECIPEPREFIX"); return v && v.v ? v.v[0] : "\t"; };
      for (let i = 0; i < lines.length; i++) {
        let line = lines[i];
        const lineno = i + 1;
        this.curFile = path; this.curLine = lineno;
        if (defining) {
          if (/^\s*endef\s*(#.*)?$/.test(line)) { if (active()) this.setVar(defining.name, defining.op, defining.body.join("\n"), defining.origin); defining = null; continue; }
          defining.body.push(line);
          continue;
        }
        // recipe line?
        if (line[0] === prefix() && rule && !/^\t\s*(ifeq|ifneq|ifdef|ifndef|else|endif)\b/.test(line)) {
          let full = line.slice(1);
          let extra = 0;
          while (/\\$/.test(full) && i + 1 < lines.length) { i++; extra++; full += "\n" + lines[i].replace(/^\t/, ""); }
          if (active()) rule.recipe.push({ text: full, line: lineno, file: path });
          continue;
        }
        // logical line with continuations
        while (/\\$/.test(line) && i + 1 < lines.length) { i++; line = line.slice(0, -1).replace(/\s+$/, "") + " " + lines[i].replace(/^\s+/, ""); }
        if (line[0] === prefix() && !rule) {
          if (!line.trim() || /^\t\s*#/.test(line)) continue;
          if (active()) throw new MakeErr(path + ":" + lineno + ": *** recipe commences before first target.  Stop.");
          continue;
        }
        const stripped = stripComment(line);
        const t = stripped.trim();
        // conditionals
        const cm = /^(ifeq|ifneq|ifdef|ifndef)\b\s*(.*)$/.exec(t);
        if (cm) { const parentActive = active(); const v = parentActive ? this.evalCond(cm[1], cm[2]) : false; cond.push({ active: parentActive && v, done: v, parent: parentActive }); continue; }
        const em = /^else\b\s*(.*)$/.exec(t);
        if (em) {
          const c = cond[cond.length - 1];
          if (!c) throw new MakeErr(path + ":" + lineno + ": *** extraneous 'else'.  Stop.");
          const sub = /^(ifeq|ifneq|ifdef|ifndef)\b\s*(.*)$/.exec(em[1]);
          if (sub && !c.done && c.parent) { const v = this.evalCond(sub[1], sub[2]); c.active = v; if (v) c.done = true; }
          else { c.active = c.parent && !c.done; c.done = true; }
          continue;
        }
        if (/^endif\b/.test(t)) { if (!cond.length) throw new MakeErr(path + ":" + lineno + ": *** extraneous 'endif'.  Stop."); cond.pop(); continue; }
        if (!active()) continue;
        if (!t) continue;
        // define
        const dm = /^(override\s+)?define\s+([^\s=:?+]+)\s*(=|:=|::=|\?=|\+=)?\s*$/.exec(t);
        if (dm) { defining = { name: dm[2], op: dm[3] || "=", body: [], origin: dm[1] ? "override" : "file" }; continue; }
        // include
        const im = /^(-|s)?include\s+(.*)$/.exec(t);
        if (im) {
          for (const f of mSplit(this.expand(im[2]))) {
            const txt = tryRead(this.ctx.fs, f) != null ? tryRead(this.ctx.fs, f) : (this.opts.inc || []).map((d) => tryRead(this.ctx.fs, join(d, f))).find((x) => x != null);
            if (txt == null) {
              if (im[1]) continue;
              // GNU make tries to remake missing includes
              if (this.rules.has(f) || this.findImplicit(f)) { this.pendingIncludes = (this.pendingIncludes || []).concat([{ f, path, lineno }]); continue; }
              throw new MakeErr(path + ":" + lineno + ": " + f + ": No such file or directory", 2, true);
            }
            const saveF = this.curFile, saveL = this.curLine;
            this.readFile(f, txt);
            this.curFile = saveF; this.curLine = saveL;
          }
          rule = null;
          continue;
        }
        // export / unexport / override / vpath
        const xm = /^(export|unexport)(?:\s+(.*))?$/.exec(t);
        if (xm && !/[=:]/.test(xm[2] || "")) {
          if (!xm[2]) { this.exportAll = xm[1] === "export"; continue; }
          for (const n of mSplit(this.expand(xm[2]))) { const v = this.vars.get(n) || { v: "", flavor: "recursive", origin: "file" }; v.export = xm[1] === "export"; this.vars.set(n, v); }
          continue;
        }
        if (/^vpath\b/.test(t)) continue;
        if (/^undefine\s+/.test(t)) { this.vars.delete(t.replace(/^undefine\s+/, "").trim()); continue; }
        // assignment or rule
        const a = findAssign(stripped);
        if (a && a.kind === "assign") {
          let name = this.expand(a.lhs.trim());
          let origin = "file";
          let exp = false;
          let mm;
          if ((mm = /^override\s+(.*)$/.exec(name))) { name = mm[1].trim(); origin = "override"; }
          if ((mm = /^export\s+(.*)$/.exec(name))) { name = mm[1].trim(); exp = true; }
          if (/\s/.test(name)) throw new MakeErr(path + ":" + lineno + ": *** missing separator.  Stop.");
          this.setVar(name, a.op, a.rhs.replace(/^[ \t]+/, ""), origin);
          if (exp) this.vars.get(name).export = true;
          rule = null;
          continue;
        }
        if (a && a.kind === "rule") {
          rule = this.addRule(a, path, lineno);
          continue;
        }
        // anything else is an error
        const lead = /^( +)/.exec(line);
        // make only adds the hint when the line starts with 8 spaces (cmd_prefix is a tab)
        if (lead && lead[1].length >= 8) throw new MakeErr(path + ":" + lineno + ": *** missing separator (did you mean TAB instead of 8 spaces?).  Stop.");
        throw new MakeErr(path + ":" + lineno + ": *** missing separator.  Stop.");
      }
      if (cond.length) throw new MakeErr(path + ":" + lines.length + ": *** missing 'endif'.  Stop.");
      if (defining) throw new MakeErr(path + ":" + lines.length + ": *** missing 'endef', unterminated 'define'.  Stop.");
      this.curFile = null;
    }
    evalCond(kind, rest) {
      if (kind === "ifdef" || kind === "ifndef") {
        const n = this.expand(rest.trim());
        const v = this.vars.get(n);
        const def = !!(v && v.v !== "");
        return kind === "ifdef" ? def : !def;
      }
      let a, b;
      const s = rest.trim();
      if (s[0] === "(") {
        const inner = s.slice(1, s.lastIndexOf(")"));
        const parts = this.args(inner, 2);
        a = this.expand(parts[0] || "").trim(); b = this.expand(parts[1] || "").trim();
      } else {
        const m = /^(["'])(.*?)\1\s+(["'])(.*?)\3$/.exec(s);
        if (!m) throw new MakeErr(this.loc() + "*** invalid syntax in conditional.  Stop.");
        a = this.expand(m[2]); b = this.expand(m[4]);
      }
      return kind === "ifeq" ? a === b : a !== b;
    }
    addRule(a, path, lineno) {
      const targets = mSplit(this.expand(a.lhs));
      let rhs = a.rhs;
      let inlineRecipe = null;
      const semi = indexTop(rhs, ";");
      if (semi >= 0) { inlineRecipe = rhs.slice(semi + 1).replace(/^\s+/, ""); rhs = rhs.slice(0, semi); }
      // target-specific variable
      const tv = findAssign(rhs);
      if (tv && tv.kind === "assign") {
        let name = tv.lhs.trim().replace(/^(override|export)\s+/, "");
        for (const t of targets) this.setVar(this.expand(name), tv.op, tv.rhs.trim(), "file", t);
        return null;
      }
      // static pattern rule: targets: target-pattern: prereq-patterns
      const second = indexTop(rhs, ":");
      let staticPat = null;
      if (second >= 0 && !/^:/.test(rhs)) { staticPat = { tp: this.expand(rhs.slice(0, second)).trim(), pp: rhs.slice(second + 1) }; }
      const dcolon = /^:/.test(rhs) && !staticPat;
      if (dcolon) rhs = rhs.slice(1);
      const pr = staticPat ? staticPat.pp : rhs;
      const bar = indexTop(pr, "|");
      const normal = mSplit(this.expand(bar >= 0 ? pr.slice(0, bar) : pr));
      const oo = bar >= 0 ? mSplit(this.expand(pr.slice(bar + 1))) : [];
      const recipe = [];
      if (inlineRecipe != null) recipe.push({ text: inlineRecipe, line: lineno, file: path });
      const R = { targets, prereqs: normal, oo, recipe, file: path, line: lineno, dcolon };
      // special targets
      for (const t of targets) {
        if (t === ".PHONY") { normal.forEach((p) => this.phony.add(p)); return R; }
        if (t === ".DEFAULT_GOAL") { return R; }
        if (t === ".SILENT") { if (!normal.length) this.silentAll = true; else (this.silentT = this.silentT || new Set()) && normal.forEach((p) => this.silentT.add(p)); return R; }
        if (t === ".SUFFIXES") { if (!normal.length) this.noSuffixes = true; return R; }
        if (/^\.(PRECIOUS|INTERMEDIATE|SECONDARY|DELETE_ON_ERROR|IGNORE|LOW_RESOLUTION_TIME|EXPORT_ALL_VARIABLES|NOTPARALLEL|ONESHELL|POSIX|NOTINTERMEDIATE|SECONDEXPANSION)$/.test(t)) { if (t === ".EXPORT_ALL_VARIABLES") this.exportAll = true; if (t === ".ONESHELL") this.oneshell = true; if (t === ".IGNORE") this.ignoreAll = true; return R; }
      }
      if (staticPat) {
        for (const t of targets) {
          const stem = patMatch(staticPat.tp, t);
          if (stem == null) { this.err(path + ":" + lineno + ": target '" + t + "' doesn't match the target pattern\n"); continue; }
          const rr = { targets: [t], prereqs: normal.map((p) => patSubst(p, stem)), oo: oo.map((p) => patSubst(p, stem)), recipe, file: path, line: lineno, stem };
          this.mergeRule(t, rr);
        }
        return R;
      }
      if (targets.some((t) => t.indexOf("%") >= 0)) {
        this.patterns.push({ targets, prereqs: normal, oo, recipe, file: path, line: lineno });
        return R;
      }
      for (const t of targets) this.mergeRule(t, R);
      if (!this.defaultGoal) { const first = targets.find((t) => t[0] !== "." || t.indexOf("/") >= 0); if (first) this.defaultGoal = first; }
      return R;
    }
    mergeRule(t, R) {
      const old = this.rules.get(t);
      if (!old) { this.rules.set(t, { prereqs: R.prereqs.slice(), oo: R.oo.slice(), parts: [R], file: R.file, line: R.line, stem: R.stem }); return; }
      for (const p of R.prereqs) if (!old.prereqs.includes(p)) old.prereqs.push(p);
      for (const p of R.oo) if (!old.oo.includes(p)) old.oo.push(p);
      old.parts.push(R);
      if (R.stem != null) old.stem = R.stem;
    }
    finalizeRules() {
      for (const [t, r] of this.rules) {
        const withRecipe = r.parts.filter((p) => p.recipe.length);
        if (withRecipe.length > 1 && !r.warned) {
          const last = withRecipe[withRecipe.length - 1], prev = withRecipe[withRecipe.length - 2];
          this.err(last.file + ":" + last.line + ": warning: overriding recipe for target '" + t + "'\n" + prev.file + ":" + prev.line + ": warning: ignoring old recipe for target '" + t + "'\n");
          r.warned = true;
        }
        const use = withRecipe[withRecipe.length - 1];
        r.recipe = use ? use.recipe : [];
        if (use) { r.file = use.file; if (use.stem != null) r.stem = use.stem; }
      }
    }
    // find an implicit rule for target t: {rule, stem, prereqs}
    findImplicit(t, depth) {
      depth = depth || 0;
      if (depth > 2) return null;
      const all = this.patterns.concat(this.opts.noBuiltinRules || this.noSuffixes ? [] : BUILTIN_RULES.map(([tp, pp, rc]) => ({ targets: [tp], prereqs: pp, oo: [], recipe: rc.map((x) => ({ text: x, line: 0, file: "<builtin>" })), builtin: true })));
      const cands = [];
      for (const r of all) {
        for (const tp of r.targets) {
          const stem = patMatch(tp, t);
          if (stem == null || (tp === "%" && /\.(c|h|o|cc|cpp|y|l|s|texi|in|am|ac)$/.test(t) && r.builtin)) continue;
          if (tp === "%" && r.builtin && (this.rules.has(t) && this.rules.get(t).recipe && this.rules.get(t).recipe.length)) continue;
          cands.push({ r, stem, tp });
        }
      }
      // shortest stem first (GNU make), user rules before built-in ones on ties
      cands.sort((a, b) => a.stem.length - b.stem.length);
      for (const chain of [false, true]) {
        if (chain && depth >= 1) break;
        for (const { r, stem } of cands) {
          const ps = r.prereqs.map((p) => patSubst(p, stem));
          const ok = ps.every((p) => this.exists(p) || this.rules.has(p) || (chain && this.findImplicit(p, depth + 1)));
          if (!ok) continue;
          if (!r.recipe.length && !r.builtin) continue;
          return { rule: r, stem, prereqs: ps, oo: (r.oo || []).map((p) => patSubst(p, stem)) };
        }
      }
      return null;
    }
    exists(p) { try { this.ctx.fs.stat(p); return true; } catch (e) { if (e instanceof G.FsError) return false; throw e; } }
    mtime(p) { try { return this.ctx.fs.stat(p).mtime; } catch (e) { if (e instanceof G.FsError) return null; throw e; } }
    /* ---- updating ---- */
    update(t, parent, stack) {
      if (this.done.has(t)) return this.done.get(t);
      stack = stack || [];
      if (stack.includes(t)) { this.err(this.name + ": Circular " + parent + " <- " + t + " dependency dropped.\n"); return { ok: true, remade: false }; }
      const st = stack.concat([t]);
      const rule = this.rules.get(t);
      let recipe = rule && rule.recipe && rule.recipe.length ? rule.recipe : null;
      let prereqs = rule ? rule.prereqs.slice() : [];
      let oo = rule ? rule.oo.slice() : [];
      let stem = rule && rule.stem ? rule.stem : "";
      let builtinRecipe = false;
      let recipeFile = rule ? rule.file : null;
      const phony = this.phony.has(t);
      if (!recipe && !phony) {
        const imp = this.findImplicit(t);
        if (imp && (!this.exists(t) || imp.prereqs.length)) {
          recipe = imp.rule.recipe; stem = imp.stem; builtinRecipe = !!imp.rule.builtin;
          recipeFile = imp.rule.builtin ? "<builtin>" : imp.rule.file;
          prereqs = imp.prereqs.concat(prereqs.filter((p) => !imp.prereqs.includes(p)));
          oo = oo.concat(imp.oo);
        }
      }
      if (!rule && !recipe) {
        if (this.exists(t)) { const r = { ok: true, remade: false, file: true }; this.done.set(t, r); return r; }
        if (phony) { const r = { ok: true, remade: false }; this.done.set(t, r); return r; }
        const msg = this.name + ": *** No rule to make target '" + t + "'" + (parent ? ", needed by '" + parent + "'" : "") + ".";
        if (this.opts.k) { this.err(msg + "\n"); const r = { ok: false }; this.done.set(t, r); return r; }
        throw new MakeErr(msg + "  Stop.");
      }
      let ok = true;
      let anyRemade = false;
      for (const p of prereqs.concat(oo)) {
        const r = this.update(p, t, st);
        if (!r.ok) { ok = false; if (!this.opts.k) { const res = { ok: false }; this.done.set(t, res); return res; } }
        if (r.remade && !oo.includes(p)) anyRemade = true;
      }
      if (!ok) {
        if (this.opts.k) { this.err(this.name + ": Target '" + t + "' not remade because of errors.\n"); }
        const res = { ok: false }; this.done.set(t, res); return res;
      }
      const tm = this.mtime(t);
      let need = phony || tm == null || this.opts.B;
      const newer = [];
      for (const p of prereqs) {
        const pm = this.mtime(p);
        if (this.phony.has(p)) { need = true; newer.push(p); continue; }
        if (tm == null || pm == null || pm > tm || this.opts.B) newer.push(p);
        if (pm != null && tm != null && pm > tm) need = true;
        if (pm == null && !this.phony.has(p)) need = true;
      }
      if (anyRemade && !need) {
        for (const p of prereqs) { const pm = this.mtime(p); if (pm != null && tm != null && pm > tm) need = true; }
      }
      if (this.opts.q) { const res = { ok: true, remade: need, hasRecipe: !!recipe }; this.done.set(t, res); if (need && recipe) this.qNeed = true; return res; }
      if (!need) { const res = { ok: true, remade: false, hasRecipe: !!recipe }; this.done.set(t, res); return res; }
      if (!recipe) { const res = { ok: true, remade: anyRemade || phony || tm == null, hasRecipe: false, noRecipe: true }; this.done.set(t, res); return res; }
      const auto = {
        "@": t, "<": prereqs[0] || "", "^": dedupe(prereqs).join(" "), "+": prereqs.join(" "), "?": dedupe(newer).join(" "), "*": stem || (builtinRecipe ? stripSuffix(t) : ""), "|": oo.join(" "),
        __tv: this.targetVarsFor(t),
      };
      if (this.opts.t && !phony) {
        if (!this.opts.s) this.out("touch " + t + "\n");
        this.touch(t);
        const res = { ok: true, remade: true }; this.done.set(t, res); return res;
      }
      const res = this.runRecipe(t, recipe, auto, recipeFile, builtinRecipe);
      this.done.set(t, res);
      return res;
    }
    touch(t) { const now = this.ctx.now(); if (this.exists(t)) this.ctx.fs.utimes(t, now, now); else this.ctx.fs.write(t, ""); }
    targetVarsFor(t) {
      const m = new Map();
      for (const [k, tv] of this.targetVars) {
        if (k === t || (k.indexOf("%") >= 0 && patMatch(k, t) != null)) for (const [n, v] of tv) m.set(n, v);
      }
      return m.size ? m : null;
    }
    runRecipe(t, recipe, auto, file, builtin) {
      // advance the virtual clock so the new files are newer than their sources
      this.ctx.sleep(1000);
      const silentT = this.silentAll || (this.silentT && this.silentT.has(t));
      const cmds = [];
      for (const rl of recipe) {
        this.curFile = rl.file; this.curLine = rl.line;
        let text;
        try { text = this.expand(rl.text, auto); } finally { this.curFile = null; }
        // one recipe line may expand into several lines (define blocks)
        const parts = text.indexOf("\n") >= 0 && !/\\\n/.test(rl.text) ? text.split("\n") : [text];
        for (const p of parts) cmds.push({ text: p, line: rl.line, file: rl.file });
      }
      for (const c of cmds) {
        let s = c.text;
        let silent = this.opts.s || silentT, ignore = this.opts.i || this.ignoreAll, force = false;
        let m;
        while ((m = /^[ \t]*([@+-])/.exec(s))) { if (m[1] === "@") silent = true; else if (m[1] === "-") ignore = true; else force = true; s = s.slice(m[0].length); }
        s = s.replace(/^[ \t]+/, "");
        const recursive = /\$\(MAKE\)|\$\{MAKE\}/.test(recipe.find((r) => r.line === c.line) ? recipe.find((r) => r.line === c.line).text : "") || /(^|[\s;&|(])make(\s|$)/.test(s) && /\$\(MAKE\)/.test(c.text);
        if (!silent || (this.opts.n && !force)) this.out(s.replace(/\\\n/g, "\\\n") + "\n");
        if (this.opts.n && !force && !recursive) continue;
        if (!s.trim()) continue;
        let shellCmd = s.replace(/\\\n/g, "");
        // when stdout and stderr both go to the terminal, keep their order
        const io = this.ctx.io;
        if (io && io.fds && io.fds[1] && io.fds[1].tty && io.fds[2] && io.fds[2].tty) shellCmd = "{ " + shellCmd + "\n} 2>&1";
        const r = this.ctx.sh.run(shellCmd, { env: this.exportEnv(auto) });
        if (r.stdout) this.out(r.stdout);
        if (r.stderr) this.err(r.stderr);
        if (r.status !== 0) {
          const where = (builtin ? "<builtin>" : (file || c.file)) + (builtin ? "" : ":" + c.line);
          const code = r.status > 128 && r.status < 160 ? null : r.status;
          if (ignore) { this.err(this.name + ": [" + where + ": " + t + "] Error " + r.status + " (ignored)\n"); continue; }
          this.err(this.name + ": *** [" + where + ": " + t + "] " + (code == null ? ({ 139: "Segmentation fault (core dumped)", 134: "Aborted (core dumped)", 136: "Floating point exception (core dumped)" }[r.status] || "Error " + r.status) : "Error " + code) + "\n");
          this.errors++;
          if (!this.opts.k) throw new MakeErr(null, 2);
          return { ok: false };
        }
      }
      return { ok: true, remade: true };
    }
  }
  function dedupe(a) { const s = new Set(); return a.filter((x) => (s.has(x) ? false : (s.add(x), true))); }
  function stripSuffix(t) { const b = baseOf(t); const k = b.lastIndexOf("."); return k > 0 ? t.slice(0, t.length - (b.length - k)) : t; }
  function stripComment(line) {
    let depth = 0;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (c === "\\" && line[i + 1] === "#") { i++; continue; }
      if (c === "$" && (line[i + 1] === "(" || line[i + 1] === "{")) { depth++; i++; continue; }
      if ((c === ")" || c === "}") && depth) { depth--; continue; }
      if (c === "#" && !depth) return line.slice(0, i).replace(/\\#/g, "#");
    }
    return line.replace(/\\#/g, "#");
  }
  function indexTop(s, ch) {
    let depth = 0;
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (c === "$" && (s[i + 1] === "(" || s[i + 1] === "{")) { depth++; i++; continue; }
      if ((c === ")" || c === "}") && depth) { depth--; continue; }
      if (c === ch && !depth) return i;
    }
    return -1;
  }
  // classify a line: assignment (lhs, op, rhs) or rule (lhs, rhs)
  function findAssign(s) {
    let depth = 0;
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (c === "$" && (s[i + 1] === "(" || s[i + 1] === "{")) { depth++; i++; continue; }
      if ((c === ")" || c === "}") && depth) { depth--; continue; }
      if (depth) continue;
      if (c === "=") {
        const p = s[i - 1];
        if (p === "?" || p === "+" || p === "!") return { kind: "assign", lhs: s.slice(0, i - 1), op: p + "=", rhs: s.slice(i + 1) };
        return { kind: "assign", lhs: s.slice(0, i), op: "=", rhs: s.slice(i + 1) };
      }
      if (c === ":") {
        if (s.startsWith(":::=", i)) return { kind: "assign", lhs: s.slice(0, i), op: ":::=", rhs: s.slice(i + 4) };
        if (s.startsWith("::=", i)) return { kind: "assign", lhs: s.slice(0, i), op: "::=", rhs: s.slice(i + 3) };
        if (s[i + 1] === "=") return { kind: "assign", lhs: s.slice(0, i), op: ":=", rhs: s.slice(i + 2) };
        // drive letters and the like are not an issue here
        return { kind: "rule", lhs: s.slice(0, i), rhs: s.slice(i + 1) };
      }
    }
    return null;
  }
  const MAKE_FUNCS = {
    subst: (m, a, au) => { const [f, t, x] = m.args(a, 3).map((v) => m.expand(v, au)); return f ? x.split(f).join(t) : x; },
    patsubst: (m, a, au) => { const [f, t, x] = m.args(a, 3).map((v) => m.expand(v, au)); return mSplit(x).map((w) => patsubstWord(f.trim(), t.trim(), w)).join(" "); },
    strip: (m, a, au) => mSplit(m.expand(a, au)).join(" "),
    findstring: (m, a, au) => { const [f, x] = m.args(a, 2).map((v) => m.expand(v, au)); return x.indexOf(f) >= 0 ? f : ""; },
    filter: (m, a, au) => { const [p, x] = m.args(a, 2).map((v) => m.expand(v, au)); const ps = mSplit(p); return mSplit(x).filter((w) => ps.some((q) => patMatchFull(q, w))).join(" "); },
    "filter-out": (m, a, au) => { const [p, x] = m.args(a, 2).map((v) => m.expand(v, au)); const ps = mSplit(p); return mSplit(x).filter((w) => !ps.some((q) => patMatchFull(q, w))).join(" "); },
    sort: (m, a, au) => [...new Set(mSplit(m.expand(a, au)))].sort().join(" "),
    word: (m, a, au) => { const [n, x] = m.args(a, 2).map((v) => m.expand(v, au)); const k = parseInt(n, 10); if (!(k > 0)) throw new MakeErr(m.loc() + "*** first argument to 'word' function must be greater than 0.  Stop."); return mSplit(x)[k - 1] || ""; },
    wordlist: (m, a, au) => { const [s, e, x] = m.args(a, 3).map((v) => m.expand(v, au)); return mSplit(x).slice(+s - 1, +e).join(" "); },
    words: (m, a, au) => String(mSplit(m.expand(a, au)).length),
    firstword: (m, a, au) => mSplit(m.expand(a, au))[0] || "",
    lastword: (m, a, au) => { const w = mSplit(m.expand(a, au)); return w[w.length - 1] || ""; },
    dir: (m, a, au) => mSplit(m.expand(a, au)).map((w) => (w.indexOf("/") >= 0 ? w.slice(0, w.lastIndexOf("/") + 1) : "./")).join(" "),
    notdir: (m, a, au) => mSplit(m.expand(a, au)).map((w) => w.slice(w.lastIndexOf("/") + 1)).join(" "),
    suffix: (m, a, au) => mSplit(m.expand(a, au)).map((w) => { const b = w.slice(w.lastIndexOf("/") + 1); const k = b.lastIndexOf("."); return k >= 0 ? b.slice(k) : null; }).filter((x) => x != null).join(" "),
    basename: (m, a, au) => mSplit(m.expand(a, au)).map((w) => { const b = w.slice(w.lastIndexOf("/") + 1); const k = b.lastIndexOf("."); return k >= 0 ? w.slice(0, w.length - (b.length - k)) : w; }).join(" "),
    addsuffix: (m, a, au) => { const [s, x] = m.args(a, 2).map((v) => m.expand(v, au)); return mSplit(x).map((w) => w + s).join(" "); },
    addprefix: (m, a, au) => { const [p, x] = m.args(a, 2).map((v) => m.expand(v, au)); return mSplit(x).map((w) => p + w).join(" "); },
    join: (m, a, au) => { const [x, y] = m.args(a, 2).map((v) => mSplit(m.expand(v, au))); const n = Math.max(x.length, y.length); const o = []; for (let i = 0; i < n; i++) o.push((x[i] || "") + (y[i] || "")); return o.join(" "); },
    wildcard: (m, a, au) => mSplit(m.expand(a, au)).flatMap((p) => { const g = m.ctx.fs.glob(p); return g.length ? g : (/[*?[]/.test(p) || !m.exists(p) ? [] : [p]); }).join(" "),
    realpath: (m, a, au) => mSplit(m.expand(a, au)).map((w) => { try { return m.ctx.fs.realpath(w); } catch (e) { return null; } }).filter(Boolean).join(" "),
    abspath: (m, a, au) => mSplit(m.expand(a, au)).map((w) => m.ctx.fs.abs(w)).join(" "),
    if: (m, a, au) => { const [c, t, e] = m.args(a, 3); return m.expand(c, au).trim() ? m.expand(t || "", au) : m.expand(e || "", au); },
    or: (m, a, au) => { for (const x of m.args(a)) { const v = m.expand(x, au).trim(); if (v) return v; } return ""; },
    and: (m, a, au) => { let v = ""; for (const x of m.args(a)) { v = m.expand(x, au).trim(); if (!v) return ""; } return v; },
    foreach: (m, a, au) => {
      const [v, l, t] = m.args(a, 3);
      const name = m.expand(v, au).trim();
      const saved = m.vars.get(name);
      const out = [];
      for (const w of mSplit(m.expand(l, au))) { m.vars.set(name, { v: w, flavor: "simple", origin: "automatic" }); out.push(m.expand(t, au)); }
      if (saved) m.vars.set(name, saved); else m.vars.delete(name);
      return out.join(" ");
    },
    call: (m, a, au) => {
      const parts = m.args(a);
      const name = m.expand(parts[0], au).trim();
      const saved = new Map();
      const vals = parts.slice(1).map((x) => m.expand(x, au));
      for (let i = 0; i <= Math.max(vals.length, 9); i++) { saved.set(String(i), m.vars.get(String(i))); m.vars.set(String(i), { v: i === 0 ? name : vals[i - 1] || "", flavor: "simple", origin: "automatic" }); }
      try { const v = m.vars.get(name); return v ? (v.flavor === "simple" ? v.v : m.expand(v.v, au)) : ""; }
      finally { for (const [k, v] of saved) { if (v) m.vars.set(k, v); else m.vars.delete(k); } }
    },
    value: (m, a) => { const v = m.vars.get(a.trim()); return v ? v.v : ""; },
    origin: (m, a, au) => { const n = m.expand(a, au).trim(); if (au && /^[@<^+?*%]$/.test(n)) return "automatic"; const v = m.vars.get(n); return v ? v.origin : "undefined"; },
    flavor: (m, a, au) => { const v = m.vars.get(m.expand(a, au).trim()); return v ? (v.flavor === "simple" ? "simple" : "recursive") : "undefined"; },
    shell: (m, a, au) => m.shell(m.expand(a, au)),
    info: (m, a, au) => { m.out(m.expand(a, au) + "\n"); return ""; },
    warning: (m, a, au) => { m.err(m.loc() + m.expand(a, au) + "\n"); return ""; },
    error: (m, a, au) => { throw new MakeErr(m.loc() + "*** " + m.expand(a, au) + ".  Stop."); },
    eval: (m, a, au) => { const text = m.expand(a, au); const sf = m.curFile, sl = m.curLine; m.readFile(sf || "<eval>", text); m.curFile = sf; m.curLine = sl; return ""; },
    file: (m, a, au) => { const [op, ...rest] = m.args(a, 2); const s = op.trim(); const txt = rest.length ? m.expand(rest[0], au) : null; const mm = /^(>>?|<)\s*(.*)$/.exec(s); if (!mm) return ""; if (mm[1] === "<") return (tryRead(m.ctx.fs, mm[2]) || "").replace(/\n$/, ""); m.ctx.fs.write(mm[2], (mm[1] === ">>" ? tryRead(m.ctx.fs, mm[2]) || "" : "") + (txt != null ? txt + "\n" : "")); return ""; },
  };
  function patMatchFull(p, w) { const k = p.indexOf("%"); if (k < 0) return p === w; const pre = p.slice(0, k), suf = p.slice(k + 1); return w.length >= pre.length + suf.length && w.startsWith(pre) && w.endsWith(suf); }

  function makeMain(ctx) {
    const args = ctx.args.slice();
    const o = { files: [], goals: [], cmdVars: [], k: false, n: false, s: false, B: false, i: false, q: false, t: false, C: [], inc: [], printDir: null, flags: [] };
    for (let i = 0; i < args.length; i++) {
      let a = args[i];
      const val = (flag) => (a.length > flag.length ? a.slice(flag.length) : args[++i]);
      if (a === "--") { o.goals.push(...args.slice(i + 1)); break; }
      if (/^[A-Za-z_][\w.-]*\s*(:?:?=|\+=|\?=)/.test(a) && a[0] !== "-") { const m = /^([^:+?=\s]+)\s*(:?:?=|\+=|\?=)([\s\S]*)$/.exec(a); o.cmdVars.push([m[1], m[3]]); continue; }
      if (a[0] !== "-" || a === "-") { o.goals.push(a); continue; }
      if (a.startsWith("--")) {
        const [ln, lv] = a.slice(2).split(/=(.*)/s);
        const L = { file: "f", makefile: "f", directory: "C", "keep-going": "k", "just-print": "n", "dry-run": "n", recon: "n", silent: "s", quiet: "s", "always-make": "B", "ignore-errors": "i", question: "q", touch: "t", jobs: "j", "include-dir": "I", "no-builtin-rules": "r", "no-builtin-variables": "R", "print-directory": "w", "no-print-directory": "no-print-directory", "environment-overrides": "e", "print-data-base": "p", debug: "d", "warn-undefined-variables": "warn-undef", trace: "trace", "no-silent": "no-silent", "output-sync": "O" }[ln];
        if (ln === "help") { ctx.out(makeHelp()); return 0; }
        if (ln === "version") { ctx.out("GNU Make " + MAKE_VERSION + "\nBuilt for x86_64-redhat-linux-gnu\nCopyright (C) 1988-2023 Free Software Foundation, Inc.\nLicense GPLv3+: GNU GPL version 3 or later <https://gnu.org/licenses/gpl.html>\nThis is free software: you are free to change and redistribute it.\nThere is NO WARRANTY, to the extent permitted by law.\n"); return 0; }
        if (!L) { ctx.err("make: unrecognized option '" + a + "'\nUsage: make [options] [target] ...\n"); return 2; }
        const needs = /^(f|C|I|j|O)$/.test(L);
        const v = needs ? (lv != null ? lv : args[++i]) : null;
        if (L === "f") o.files.push(v); else if (L === "C") o.C.push(v); else if (L === "I") o.inc.push(v); else if (L === "j" || L === "O") { /* sequential here */ }
        else if (L === "no-print-directory") o.printDir = false; else if (L === "w") o.printDir = true; else if (L === "r") o.noBuiltinRules = true; else if (L === "R") { o.noBuiltinVars = true; o.noBuiltinRules = true; }
        else o[L] = true;
        if (L.length === 1 && /[knsBiqtre]/.test(L)) o.flags.push(L);
        continue;
      }
      // bundled short options
      for (let k = 1; k < a.length; k++) {
        const c = a[k];
        if ("fCIjlO".includes(c)) {
          const rest = a.slice(k + 1);
          let v = rest || (c === "j" || c === "l" ? (/^\d+$/.test(args[i + 1] || "") ? args[++i] : "") : args[++i]);
          if (c === "f") o.files.push(v); else if (c === "C") o.C.push(v); else if (c === "I") o.inc.push(v);
          if (v == null && (c === "f" || c === "C" || c === "I")) { ctx.err("make: option requires an argument -- '" + c + "'\nUsage: make [options] [target] ...\n"); return 2; }
          break;
        }
        if (c === "h") { ctx.out(makeHelp()); return 0; }
        if (c === "v") { ctx.out("GNU Make " + MAKE_VERSION + "\nBuilt for x86_64-redhat-linux-gnu\n"); return 0; }
        if (c === "w") { o.printDir = true; continue; }
        if (c === "r") { o.noBuiltinRules = true; continue; }
        if (c === "R") { o.noBuiltinVars = true; o.noBuiltinRules = true; continue; }
        if ("knsBiqtepd".includes(c)) { o[c] = true; o.flags.push(c); continue; }
        if (c === "S") { o.k = false; continue; }
        ctx.err("make: invalid option -- '" + c + "'\nUsage: make [options] [target] ...\n");
        return 2;
      }
    }
    // flags inherited from a parent make
    const inh = (ctx.env.MAKEFLAGS || "").split(" -- ")[0].trim().replace(/^-/, "");
    if (/^[a-zA-Z]*$/.test(inh)) for (const c of inh) if ("knsBiqte".includes(c) && !o[c]) { o[c] = true; o.flags.push(c); }
    o.flagsStr = o.flags.filter((f) => f !== "p" && f !== "d").join("") + (o.cmdVars.length ? " -- " + o.cmdVars.map(([k, v]) => k + "=" + v).join(" ") : "");
    const level = +(ctx.env.MAKELEVEL || 0);
    const name = "make" + (level ? "[" + level + "]" : "");
    const fs = ctx.fs;
    const savedCwd = fs.cwd;
    let enterMsg = false;
    try {
      for (const d of o.C) {
        try { fs.chdir(d); } catch (e) { if (!(e instanceof G.FsError)) throw e; ctx.err(name + ": *** " + d + ": " + e.message + ".  Stop.\n"); return 2; }
      }
      if ((o.C.length && o.printDir !== false && !o.s) || o.printDir || (level > 0 && o.printDir !== false && !o.s)) { enterMsg = true; ctx.out(name + ": Entering directory '" + fs.cwd + "'\n"); }
      const status = makeRun(ctx, o, name);
      return status;
    } finally {
      if (enterMsg) ctx.out(name + ": Leaving directory '" + fs.cwd + "'\n");
      if (fs.cwd !== savedCwd) { try { fs.chdir(savedCwd); } catch (e) { if (!(e instanceof G.FsError)) throw e; } }
      ctx.sleep(1000);
    }
  }
  // make -p: the data base (variables, implicit rules, files), printed on stdout at exit
  function makeDataBase(ctx, mk) {
    const d = new Date(ctx.now());
    const stamp = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getUTCDay()] + " " + ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getUTCMonth()] + " " + String(d.getUTCDate()).padStart(2, " ") + " " + [d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds()].map((n) => String(n).padStart(2, "0")).join(":") + " " + d.getUTCFullYear();
    let s = "# GNU Make " + MAKE_VERSION + "\n# Built for x86_64-redhat-linux-gnu\n# Copyright (C) 1988-2023 Free Software Foundation, Inc.\n# License GPLv3+: GNU GPL version 3 or later <https://gnu.org/licenses/gpl.html>\n# This is free software: you are free to change and redistribute it.\n# There is NO WARRANTY, to the extent permitted by law.\n\n";
    s += "# Make data base, printed on " + stamp + "\n\n# Variables\n\n";
    for (const [k, v] of [...mk.vars.entries()].sort((a, b) => nmCompare(a[0], b[0]))) {
      const origin = v.origin === "file" ? "makefile" + (v.defFile ? " (from '" + v.defFile + "', line " + v.defLine + ")" : "") : v.origin;
      s += "# " + origin + "\n" + k + (v.flavor === "simple" ? " := " : " = ") + v.v + "\n";
    }
    s += "\n# Pattern-specific Variable Values\n\n# No pattern-specific variable values.\n\n# Implicit Rules\n\n";
    const recipeText = (r) => r.recipe.map((x) => "\t" + x.text.replace(/\n/g, "\n\t") + "\n").join("");
    const pats = mk.patterns.slice();
    if (!(mk.opts.noBuiltinRules || mk.noSuffixes)) for (const [tp, pp, rc] of BUILTIN_RULES) pats.push({ targets: [tp], prereqs: pp, oo: [], recipe: rc.map((x) => ({ text: x })), builtin: true });
    for (const r of pats) {
      s += r.targets.join(" ") + ":" + (r.prereqs.length ? " " + r.prereqs.join(" ") : "") + (r.oo && r.oo.length ? " | " + r.oo.join(" ") : "") + "\n";
      if (r.recipe.length) s += "#  recipe to execute (" + (r.builtin ? "built-in" : "from '" + r.file + "', line " + (r.recipe[0].line || r.line) + "") + "):\n" + recipeText(r);
      s += "\n";
    }
    s += "# " + pats.length + " implicit rules, 0 (0.0%) terminal.\n# Files\n\n";
    for (const [t, r] of mk.rules) {
      s += t + ":" + (r.prereqs && r.prereqs.length ? " " + r.prereqs.join(" ") : "") + (r.oo && r.oo.length ? " | " + r.oo.join(" ") : "") + "\n";
      if (mk.phony.has(t)) s += "#  Phony target (prerequisite of .PHONY).\n";
      s += "#  Implicit rule search has not been done.\n#  Modification time never checked.\n#  File has not been updated.\n";
      if (r.recipe && r.recipe.length) s += "#  recipe to execute (from '" + (r.file || r.recipe[0].file) + "', line " + r.recipe[0].line + "):\n" + recipeText(r);
      s += "\n";
    }
    if (mk.phony.size) s += ".PHONY: " + [...mk.phony].join(" ") + "\n#  Implicit rule search has not been done.\n#  Modification time never checked.\n#  File has not been updated.\n\n";
    s += "# VPATH Search Paths\n\n# No 'vpath' search paths.\n\n# No general ('VPATH' variable) search path.\n\n# Finished Make data base on " + stamp + "\n\n";
    return s;
  }
  function makeRun(ctx, o, name) {
    const mk = new Make(ctx, o);
    mk.name = name;
    if (!o.p) return makeRun1(ctx, o, name, mk);
    let st;
    try { st = makeRun1(ctx, o, name, mk); } finally { try { ctx.out(makeDataBase(ctx, mk)); } catch (e) { if (e === G.SIGPIPE) throw e; } }
    return st;
  }
  function makeRun1(ctx, o, name, mk) {
    try {
      let files = o.files;
      if (!files.length) { for (const f of ["GNUmakefile", "makefile", "Makefile"]) if (tryRead(ctx.fs, f) != null) { files = [f]; break; } }
      for (const f of files) {
        const text = f === "-" ? ctx.stdin : tryRead(ctx.fs, f);
        if (text == null) {
          if (mk.findImplicit(f) || mk.rules.has(f)) continue;
          ctx.err(name + ": " + f + ": No such file or directory\n");
          throw new MakeErr(name + ": *** No rule to make target '" + f + "'.  Stop.");
        }
        mk.readFile(f, text);
      }
      mk.finalizeRules();
      // remake missing included makefiles, then read them
      if (mk.pendingIncludes) {
        for (const inc of mk.pendingIncludes) { mk.update(inc.f, null); const txt = tryRead(ctx.fs, inc.f); if (txt != null) mk.readFile(inc.f, txt); }
        mk.finalizeRules();
        mk.done.clear();
      }
      const dg = mk.vars.get(".DEFAULT_GOAL");
      let goals = o.goals.length ? o.goals : [];
      if (!goals.length) {
        const g = dg && dg.v ? mk.expand(dg.v).trim() : mk.defaultGoal;
        if (!g) {
          if (!files.length) throw new MakeErr(name + ": *** No targets specified and no makefile found.  Stop.");
          throw new MakeErr(name + ": *** No targets.  Stop.");
        }
        goals = [g];
      }
      let status = 0;
      for (const g of goals) {
        const r = mk.update(g, null);
        if (!r.ok) { status = 2; if (!o.k) break; continue; }
        if (o.q) continue;
        if (!r.remade && !o.n) {
          const rule = mk.rules.get(g);
          const hasRecipe = r.hasRecipe || (rule && rule.recipe && rule.recipe.length);
          if (hasRecipe && !mk.phony.has(g) && !r.noRecipe) ctx.out(name + ": '" + g + "' is up to date.\n");
          else if (!r.file || mk.phony.has(g) || rule) ctx.out(name + ": Nothing to be done for '" + g + "'.\n");
          else ctx.out(name + ": Nothing to be done for '" + g + "'.\n");
        } else if (r.noRecipe && !r.remade && !o.n) ctx.out(name + ": Nothing to be done for '" + g + "'.\n");
      }
      if (o.q) return mk.qNeed ? 1 : 0;
      return status || (mk.errors ? 2 : 0);
    } catch (e) {
      if (e instanceof MakeErr) { if (e.msg) ctx.err(e.msg + "\n"); return e.status; }
      throw e;
    }
  }
  function makeHelp() {
    return "Usage: make [options] [target] ...\nOptions:\n" +
      "  -B, --always-make           Unconditionally make all targets.\n" +
      "  -C DIRECTORY, --directory=DIRECTORY\n                              Change to DIRECTORY before doing anything.\n" +
      "  -e, --environment-overrides\n                              Environment variables override makefiles.\n" +
      "  -f FILE, --file=FILE, --makefile=FILE\n                              Read FILE as a makefile.\n" +
      "  -h, --help                  Print this message and exit.\n" +
      "  -i, --ignore-errors         Ignore errors from recipes.\n" +
      "  -I DIRECTORY, --include-dir=DIRECTORY\n                              Search DIRECTORY for included makefiles.\n" +
      "  -j [N], --jobs[=N]          Allow N jobs at once; infinite jobs with no arg.\n" +
      "  -k, --keep-going            Keep going when some targets can't be made.\n" +
      "  -n, --just-print, --dry-run, --recon\n                              Don't actually run any recipe; just print them.\n" +
      "  -q, --question              Run no recipe; exit status says if up to date.\n" +
      "  -r, --no-builtin-rules      Disable the built-in implicit rules.\n" +
      "  -R, --no-builtin-variables  Disable the built-in variable settings.\n" +
      "  -s, --silent, --quiet       Don't echo recipes.\n" +
      "  -t, --touch                 Touch targets instead of remaking them.\n" +
      "  -v, --version               Print the version number of make and exit.\n" +
      "  -w, --print-directory       Print the current directory.\n" +
      "  --no-print-directory        Turn off -w, even if it was turned on implicitly.\n" +
      "\nThis program built for x86_64-redhat-linux-gnu\nReport bugs to <bug-make@gnu.org>\n" +
      "(In this sandbox, make is a small but real implementation of GNU make; -j runs jobs one after another.)\n";
  }

  /* ---------------------------------------------------------------- */
  /* m4: a real (small) GNU m4                                          */
  /* ---------------------------------------------------------------- */
  class M4Exit { constructor(code, msg, sandbox) { this.code = code; this.msg = msg; this.sandbox = sandbox; } }
  class M4 {
    constructor(ctx, opts) {
      this.ctx = ctx; this.opts = opts || {};
      this.lq = "`"; this.rq = "'";
      this.cs = "#"; this.ce = "\n";
      this.defs = new Map();       // name -> [ {kind:"user", body} | {kind:"builtin", name} ] (pushdef stack)
      this.div = 0;
      this.divs = new Map();       // number -> text
      this.out = "";
      this.input = [];             // stack of {s, i, file, line}
      this.wraps = [];
      this.sysval = 0;
      this.depth = 0;
      this.calls = 0; this.t0 = Date.now();
      this.file = "stdin";
      const pfx = this.opts.P ? "m4_" : "";
      for (const n of Object.keys(M4_BUILTINS)) if (!(this.opts.G && /^(__gnu__|builtin|indir|esyscmd|format|patsubst|regexp|__file__|__line__|__program__|debugmode|debugfile)$/.test(n))) this.defs.set(pfx + n, [{ kind: "builtin", name: n }]);
      if (!this.opts.G) this.defs.set(pfx + "__gnu__", [{ kind: "user", body: "" }]);
      this.defs.set(pfx + "__unix__", [{ kind: "user", body: "" }]);
      if (!this.opts.P) this.defs.set("unix", [{ kind: "user", body: "" }]);
    }
    warn(msg) { if (this.out) { this.ctx.out(this.out); this.out = ""; } this.ctx.err("m4:" + this.loc() + ": " + msg + "\n"); }
    loc() { const top = this.input[this.input.length - 1] || this.lastIn; return (top ? top.file : this.file) + ":" + (top ? top.line : 1); }
    emit(s) {
      if (!s) return;
      if (this.div === 0) this.out += s;
      else if (this.div > 0) this.divs.set(this.div, (this.divs.get(this.div) || "") + s);
      if (this.out.length + (this.divs.get(this.div) || "").length > 4 * 1024 * 1024) throw new M4Exit(1, null, "m4 stopped after 4 MiB of output: a macro probably expands to itself forever");
    }
    // ---- input ----
    push(s, file) { if (s) this.input.push({ s, i: 0, file: file || (this.input.length ? this.input[this.input.length - 1].file : this.file), line: this.input.length ? this.input[this.input.length - 1].line : 1, pushed: !file }); }
    top() { while (this.input.length && this.input[this.input.length - 1].i >= this.input[this.input.length - 1].s.length) { const t = this.input.pop(); if (!t.pushed) this.lastIn = t; } return this.input[this.input.length - 1]; }
    peek() { const t = this.top(); return t ? t.s[t.i] : null; }
    startsWith(str) {
      if (!str) return false;
      // may span input layers; check the top layer only (good enough for quotes and comments)
      const t = this.top(); if (!t) return false;
      return t.s.startsWith(str, t.i);
    }
    take(n) {
      let r = "";
      while (n-- > 0) {
        const t = this.top(); if (!t) break;
        const c = t.s[t.i++];
        if (c === "\n" && !t.pushed) t.line++;
        r += c;
      }
      return r;
    }
    // read a quoted string (opening quote already at the cursor); returns the contents
    readQuoted() {
      this.take(this.lq.length);
      let depth = 1, s = "";
      for (;;) {
        const t = this.top();
        if (!t) throw new M4Exit(1, "ERROR: end of file in string");
        if (this.rq && this.startsWith(this.rq)) { depth--; if (!depth) { this.take(this.rq.length); return s; } s += this.take(this.rq.length); continue; }
        if (this.startsWith(this.lq)) { depth++; s += this.take(this.lq.length); continue; }
        s += this.take(1);
      }
    }
    readComment() {
      let s = this.take(this.cs.length);
      for (;;) {
        const t = this.top(); if (!t) return s;
        if (this.startsWith(this.ce)) return s + this.take(this.ce.length);
        s += this.take(1);
      }
    }
    // next token: {k:"name", v} | {k:"str", v} | {k:"comment", v} | {k:"ch", v}
    token() {
      const t = this.top();
      if (!t) return null;
      if (this.lq && this.startsWith(this.lq)) return { k: "str", v: this.readQuoted() };
      if (this.cs && this.startsWith(this.cs)) return { k: "comment", v: this.readComment() };
      const c = t.s[t.i];
      if (/[A-Za-z_]/.test(c)) {
        let j = t.i; while (j < t.s.length && /\w/.test(t.s[j])) j++;
        const v = t.s.slice(t.i, j); t.i = j;
        return { k: "name", v };
      }
      return { k: "ch", v: this.take(1) };
    }
    // ---- main loop ----
    run(text, file) {
      this.file = file || "stdin";
      this.push(text, this.file);
      this.expandAll((s) => this.emit(s));
    }
    expandAll(sink) {
      for (;;) {
        const tk = this.token();
        if (!tk) return;
        if (tk.k === "str") { sink(tk.v); continue; }
        if (tk.k === "comment" || tk.k === "ch") { sink(tk.v); continue; }
        this.maybeCall(tk.v, sink);
      }
    }
    maybeCall(name, sink) {
      const d = this.defs.get(name);
      const def = d && d[d.length - 1];
      if (!def) { sink(name); return; }
      let args = null;
      // like expand_macro(): the nesting level counts from here, argument collection included
      // (no limit by default; -L N sets one)
      const lim = +this.opts.L > 0 ? +this.opts.L : 0;
      if (++this.depth > lim && lim) throw new M4Exit(1, "recursion limit of " + lim + " exceeded, use -L<N> to change it");
      if (this.peek() === "(") { const at = this.loc(); this.take(1); try { args = this.collectArgs(); } catch (e) { if (e instanceof M4Exit && !this.errLoc) this.errLoc = at; this.depth--; throw e; } }
      if (def.kind === "builtin" && args == null && M4_NEEDS_ARGS.has(def.name)) { this.depth--; sink(name); return; }
      // a macro that expands to itself (define(`r', `r')r) makes the real m4 loop forever
      if (++this.calls > 1000000 || ((this.calls & 4095) === 0 && Date.now() - this.t0 > 5000)) throw new M4Exit(1, null, "m4 ran for too long and was stopped: a macro probably expands to itself forever");
      try {
        const argv = [name].concat(args || []);
        let res;
        if (def.kind === "builtin") res = M4_BUILTINS[def.name](this, argv, args != null);
        else res = this.substitute(def.body, argv);
        if (res) this.push(res);
      } finally { this.depth--; }
    }
    collectArgs() {
      const args = [];
      let cur = "";
      let depth = 0;
      // skip leading whitespace of the first argument
      const skipWs = () => { while (/[ \t\n\r]/.test(this.peek() || "")) this.take(1); };
      skipWs();
      for (;;) {
        const tk = this.token();
        if (!tk) throw new M4Exit(1, "ERROR: end of file in argument list");
        if (tk.k === "str") { cur += tk.v; continue; }
        if (tk.k === "comment") { cur += tk.v; continue; }
        if (tk.k === "name") { this.maybeCall(tk.v, (s) => { cur += s; }); continue; }
        const c = tk.v;
        if (c === "(") { depth++; cur += c; continue; }
        if (c === ")") { if (!depth) { args.push(cur); return args; } depth--; cur += c; continue; }
        if (c === "," && !depth) { args.push(cur); cur = ""; skipWs(); continue; }
        cur += c;
      }
    }
    substitute(body, argv) {
      let out = "";
      for (let i = 0; i < body.length; i++) {
        const c = body[i];
        if (c !== "$" || i + 1 >= body.length) { out += c; continue; }
        const n = body[i + 1];
        if (/\d/.test(n)) {
          let j = i + 1; while (j < body.length && /\d/.test(body[j])) j++;
          const k = parseInt(body.slice(i + 1, j), 10);
          out += argv[k] != null ? argv[k] : "";
          i = j - 1; continue;
        }
        if (n === "#") { out += String(argv.length - 1); i++; continue; }
        if (n === "*") { out += argv.slice(1).join(","); i++; continue; }
        if (n === "@") { out += argv.slice(1).map((a) => this.lq + a + this.rq).join(","); i++; continue; }
        out += c;
      }
      return out;
    }
    quote(s) { return this.lq + s + this.rq; }
    finish() {
      while (this.wraps.length) { const w = this.wraps.splice(0); this.push(w.join(""), this.file); this.expandAll((s) => this.emit(s)); }
      const keys = [...this.divs.keys()].filter((k) => k > 0).sort((a, b) => a - b);
      for (const k of keys) { this.out += this.divs.get(k); this.divs.delete(k); }
    }
  }
  const M4_NEEDS_ARGS = new Set(["define", "undefine", "defn", "pushdef", "popdef", "indir", "builtin", "ifdef", "ifelse", "shift", "include", "sinclude", "len", "index", "substr", "translit", "regexp", "patsubst", "format", "incr", "decr", "eval", "syscmd", "esyscmd", "errprint", "m4wrap", "maketemp", "mkstemp", "debugfile", "changeword"]);
  function m4Regex(re) {
    // GNU Emacs regex syntax -> JS
    let o = "";
    for (let i = 0; i < re.length; i++) {
      const c = re[i];
      if (c === "\\") {
        const n = re[++i];
        if (n === "(" || n === ")" || n === "|") o += n;
        else if (n === "{" || n === "}") o += n;
        else if (n === "<" || n === ">") o += "\\b";
        else if (n === "`") o += "^";
        else if (n === "'") o += "$";
        else if (/[wWbBsS]/.test(n)) o += "\\" + n;
        else if (/\d/.test(n)) o += "\\" + n;
        else o += "\\" + (n || "\\");
        continue;
      }
      if (c === "(" || c === ")" || c === "|" || c === "{" || c === "}") { o += "\\" + c; continue; }
      if (c === "[") { let j = i + 1; if (re[j] === "^") j++; if (re[j] === "]") j++; while (j < re.length && re[j] !== "]") j++; o += re.slice(i, j + 1).replace(/\\/g, "\\\\"); i = j; continue; }
      o += c;
    }
    return new RegExp(o, "g");
  }
  function m4Repl(rep, m) {
    let o = "";
    for (let i = 0; i < rep.length; i++) {
      if (rep[i] === "\\" && i + 1 < rep.length) { const n = rep[++i]; if (n === "&") o += m[0]; else if (/\d/.test(n)) o += m[+n] || ""; else o += n; continue; }
      o += rep[i];
    }
    return o;
  }
  function m4Eval(m, expr, radix, width) {
    const s = expr;
    let p = 0;
    const ws = () => { while (/\s/.test(s[p] || "")) p++; };
    const bad = () => { throw new M4Exit(-1, "bad expression in eval (" + (p < s.length && started ? "excess input" : "bad input") + "): " + expr); };
    let started = false;
    const i32 = (x) => x | 0;
    function prim() {
      ws();
      const c = s[p];
      if (p >= s.length) throw new M4Exit(-1, "bad expression in eval: " + expr);
      if (c === "(") { p++; const v = cond(); ws(); if (s[p] !== ")") bad(); p++; return v; }
      if (c === "-") { p++; return i32(-prim()); }
      if (c === "+") { p++; return prim(); }
      if (c === "~") { p++; return ~prim(); }
      if (c === "!" && s[p + 1] !== "=") { p++; return prim() ? 0 : 1; }
      const mm = /^(0[xX][0-9a-fA-F]+|0[bB][01]+|0r\d+:[0-9a-zA-Z]+|0[0-7]*|[1-9]\d*)/.exec(s.slice(p));
      if (!mm) bad();
      p += mm[0].length;
      const t = mm[0];
      if (/^0[xX]/.test(t)) return i32(parseInt(t.slice(2), 16));
      if (/^0[bB]/.test(t)) return i32(parseInt(t.slice(2), 2));
      if (/^0r/.test(t)) { const [r, d] = t.slice(2).split(":"); return i32(parseInt(d, +r)); }
      if (t.length > 1 && t[0] === "0") return i32(parseInt(t, 8));
      return i32(Number(t));
    }
    function power() { const b = prim(); ws(); if (s.startsWith("**", p)) { p += 2; const e = power(); if (e < 0) throw new M4Exit(-1, "negative exponent in eval: " + expr); let r = 1; for (let k = 0; k < e; k++) r = Math.imul(r, b); return r; } return b; }
    const levels = [["*", "/", "%"], ["+", "-"], ["<<", ">>"], ["<=", ">=", "<", ">"], ["==", "!="], ["&"], ["^"], ["|"], ["&&"], ["||"]];
    function bin(lv) {
      if (lv < 0) return power();
      let l = bin(lv - 1);
      for (;;) {
        ws();
        const op = levels[lv].find((o) => s.startsWith(o, p) && !(o === "&" && s[p + 1] === "&") && !(o === "|" && s[p + 1] === "|") && !(o === "<" && s[p + 1] === "<") && !(o === ">" && s[p + 1] === ">") && !(o === "*" && s[p + 1] === "*"));
        if (!op) return l;
        p += op.length;
        const r = bin(lv - 1);
        switch (op) {
          case "*": l = Math.imul(l, r); break;
          case "/": if (!r) throw new M4Exit(-1, "divide by zero in eval: " + expr); l = i32(Math.trunc(l / r)); break;
          case "%": if (!r) throw new M4Exit(-1, "modulo by zero in eval: " + expr); l = i32(l % r); break;
          case "+": l = i32(l + r); break; case "-": l = i32(l - r); break;
          case "<<": l = l << r; break; case ">>": l = l >> r; break;
          case "<": l = l < r ? 1 : 0; break; case ">": l = l > r ? 1 : 0; break; case "<=": l = l <= r ? 1 : 0; break; case ">=": l = l >= r ? 1 : 0; break;
          case "==": l = l === r ? 1 : 0; break; case "!=": l = l !== r ? 1 : 0; break;
          case "&": l = l & r; break; case "^": l = l ^ r; break; case "|": l = l | r; break;
          case "&&": l = l && r ? 1 : 0; break; case "||": l = l || r ? 1 : 0; break;
        }
      }
    }
    function cond() { const c = bin(levels.length - 1); ws(); if (s[p] === "?") { p++; const a = cond(); ws(); if (s[p] !== ":") bad(); p++; const b = cond(); return c ? a : b; } return c; }
    let v;
    try {
      ws(); if (p >= s.length) throw new M4Exit(-1, "empty string treated as 0 in builtin `eval'");
      v = cond(); ws();
      started = true;
      if (p < s.length) bad();
    } catch (e) {
      if (e instanceof M4Exit && e.code === -1) { m.warn(e.msg ? (/^empty/.test(e.msg) ? "Warning: " + e.msg : e.msg) : "bad expression"); if (/^empty/.test(e.msg || "")) return "0"; return ""; }
      throw e;
    }
    const r = radix ? parseInt(radix, 10) : 10;
    let str = Math.abs(v).toString(r);
    const w = width ? parseInt(width, 10) : 1;
    while (str.length < w) str = "0" + str;
    return (v < 0 ? "-" : "") + str;
  }
  const M4_BUILTINS = {
    define: (m, a) => { if (a.length < 2) return ""; m.defs.set(a[1], [{ kind: "user", body: a[2] || "" }]); return ""; },
    pushdef: (m, a) => { if (a.length < 2) return ""; const d = m.defs.get(a[1]) || []; d.push({ kind: "user", body: a[2] || "" }); m.defs.set(a[1], d); return ""; },
    popdef: (m, a) => { for (const n of a.slice(1)) { const d = m.defs.get(n); if (d) { d.pop(); if (!d.length) m.defs.delete(n); } } return ""; },
    undefine: (m, a) => { for (const n of a.slice(1)) m.defs.delete(n); return ""; },
    defn: (m, a) => a.slice(1).map((n) => { const d = m.defs.get(n); if (!d) { m.warn("Warning: undefined macro `" + n + "'"); return ""; } const top = d[d.length - 1]; return top.kind === "user" ? m.quote(top.body) : ""; }).join(""),
    ifdef: (m, a) => (m.defs.has(a[1]) ? a[2] || "" : a[3] || ""),
    ifelse: (m, a, hadArgs) => {
      if (a.length === 2) return "";
      if (a.length < 4) { m.warn("Warning: too few arguments to builtin `ifelse'"); return ""; }
      let i = 1;
      while (i + 2 < a.length) { if (a[i] === a[i + 1]) return a[i + 2]; i += 3; }
      void hadArgs;
      return i < a.length ? a[i] : "";
    },
    shift: (m, a) => a.slice(2).map((x) => m.quote(x)).join(","),
    changequote: (m, a) => { if (a.length === 1) { m.lq = "`"; m.rq = "'"; return ""; } m.lq = a[1] || ""; m.rq = a.length > 2 ? a[2] : a[1] ? "'" : ""; if (!m.lq) { m.rq = ""; } return ""; },
    changecom: (m, a) => { if (a.length === 1) { m.cs = ""; m.ce = ""; return ""; } m.cs = a[1] || ""; m.ce = a.length > 2 && a[2] ? a[2] : "\n"; return ""; },
    dnl: (m) => { for (;;) { const c = m.peek(); if (c == null) break; m.take(1); if (c === "\n") break; } return ""; },
    divert: (m, a) => { m.div = a.length > 1 && a[1] !== "" ? parseInt(a[1], 10) || 0 : 0; return ""; },
    undivert: (m, a) => {
      const nums = a.length > 1 ? a.slice(1) : [...m.divs.keys()].sort((x, y) => x - y).map(String);
      let s = "";
      for (const n of nums) {
        if (/^\d+$/.test(n.trim())) { const k = +n; if (k === m.div) continue; s += m.divs.get(k) || ""; m.divs.delete(k); }
        else { const t = tryRead(m.ctx.fs, n); if (t == null) m.warn("cannot undivert `" + n + "': No such file or directory"); else s += t; }
      }
      m.emit(s);
      return "";
    },
    divnum: (m) => String(m.div),
    include: (m, a) => m4Include(m, a[1], false),
    sinclude: (m, a) => m4Include(m, a[1], true),
    len: (m, a) => String((a[1] || "").length),
    index: (m, a) => { if (a.length < 3) { m.warn("Warning: too few arguments to builtin `index'"); return "0"; } return String((a[1] || "").indexOf(a[2])); },
    substr: (m, a) => { const s = a[1] || ""; let from = parseInt(a[2], 10) || 0; if (a.length < 3) { m.warn("Warning: too few arguments to builtin `substr'"); return s; } const len = a.length > 3 && a[3] !== "" ? parseInt(a[3], 10) : s.length - from; if (from < 0) from = 0; return s.substr(from, Math.max(0, len)); },
    translit: (m, a) => {
      const expand = (x) => { let o = ""; for (let i = 0; i < x.length; i++) { if (x[i + 1] === "-" && i + 2 < x.length) { const a0 = x.charCodeAt(i), b0 = x.charCodeAt(i + 2); if (a0 <= b0) for (let c = a0; c <= b0; c++) o += String.fromCharCode(c); else for (let c = a0; c >= b0; c--) o += String.fromCharCode(c); i += 2; } else o += x[i]; } return o; };
      const from = expand(a[2] || ""), to = expand(a[3] || "");
      let o = "";
      for (const c of a[1] || "") { const k = from.indexOf(c); if (k < 0) o += c; else if (k < to.length) o += to[k]; }
      return o;
    },
    regexp: (m, a) => {
      if (a.length < 3) { m.warn("Warning: too few arguments to builtin `regexp'"); return "0"; }
      let re; try { re = m4Regex(a[2]); } catch (e) { m.warn("bad regular expression: `" + a[2] + "'"); return ""; }
      re.lastIndex = 0;
      const mm = re.exec(a[1] || "");
      if (a.length < 4) return String(mm ? mm.index : -1);
      return mm ? m4Repl(a[3], mm) : "";
    },
    patsubst: (m, a) => {
      if (a.length < 3) return a[1] || "";
      let re; try { re = m4Regex(a[2]); } catch (e) { m.warn("bad regular expression: `" + a[2] + "'"); return a[1]; }
      return (a[1] || "").replace(re, (...g) => { const mm = g.slice(0, -2); return m4Repl(a[3] || "", mm); });
    },
    format: (m, a) => {
      let k = 2;
      return (a[1] || "").replace(/%([-+ #0]*)(\d+|\*)?(?:\.(\d+))?(l?)([sdioxXcfeEgG%])/g, (all, fl, w, pr, l, c) => {
        if (c === "%") return "%";
        if (w === "*") w = a[k++];
        const v = a[k++] || "";
        let s;
        if (c === "s") s = pr != null ? v.slice(0, +pr) : v;
        else if (c === "c") s = String.fromCharCode(parseInt(v, 10) || 0);
        else if ("dioxX".includes(c)) { const n = parseInt(v, 10) || 0; s = c === "x" ? (n >>> 0).toString(16) : c === "X" ? (n >>> 0).toString(16).toUpperCase() : c === "o" ? (n >>> 0).toString(8) : String(n); }
        else s = fmtNum(c, parseFloat(v) || 0, pr != null ? +pr : 6);
        if (w && s.length < +w) s = fl.includes("-") ? s + " ".repeat(+w - s.length) : (fl.includes("0") && c !== "s" ? "0".repeat(+w - s.length) + s : " ".repeat(+w - s.length) + s);
        return s;
      });
    },
    incr: (m, a) => { const v = (a[1] || "").trim(); if (!/^[+-]?\d+$/.test(v)) { m.warn((v === "" ? "empty string treated as 0" : "non-numeric argument to builtin `incr'")); if (v !== "") return ""; } return String((parseInt(v, 10) || 0) + 1); },
    decr: (m, a) => { const v = (a[1] || "").trim(); if (!/^[+-]?\d+$/.test(v)) { m.warn((v === "" ? "empty string treated as 0" : "non-numeric argument to builtin `decr'")); if (v !== "") return ""; } return String((parseInt(v, 10) || 0) - 1); },
    eval: (m, a) => m4Eval(m, a[1] || "", a[2], a[3]),
    syscmd: (m, a) => { m.flush(); const r = m.ctx.sh.run(a[1] || ""); m.ctx.out(r.stdout); m.ctx.err(r.stderr); m.sysval = r.status; return ""; },
    esyscmd: (m, a) => { const r = m.ctx.sh.run(a[1] || ""); m.ctx.err(r.stderr); m.sysval = r.status; return r.stdout; },
    sysval: (m) => String(m.sysval),
    errprint: (m, a) => { m.ctx.err(a.slice(1).join(" ")); return ""; },
    __file__: (m) => m.quote(m.input.length ? m.input[m.input.length - 1].file : m.file),
    __line__: (m) => String(m.input.length ? m.input[m.input.length - 1].line : 1),
    __program__: (m) => m.quote("m4"),
    m4exit: (m, a) => { throw new M4Exit(parseInt(a[1], 10) || 0); },
    m4wrap: (m, a) => { m.wraps.push(a.slice(1).join(" ")); return ""; },
    maketemp: (m, a) => (a[1] || "").replace(/X+$/, (x) => String(4242).padStart(x.length, "0").slice(-x.length)),
    mkstemp: (m, a) => { const n = (a[1] || "").replace(/X+$/, (x) => "a1b2c3d4".slice(0, x.length)); try { m.ctx.fs.write(n, ""); } catch (e) { if (!(e instanceof G.FsError)) throw e; } return m.quote(n); },
    indir: (m, a) => { const d = m.defs.get(a[1]); if (!d) { m.warn("undefined macro `" + a[1] + "'"); return ""; } const top = d[d.length - 1]; const argv = a.slice(1); return top.kind === "builtin" ? M4_BUILTINS[top.name](m, argv, true) : m.substitute(top.body, argv); },
    builtin: (m, a) => { const f = M4_BUILTINS[a[1]]; if (!f) { m.warn("undefined builtin `" + a[1] + "'"); return ""; } return f(m, a.slice(1), true); },
    dumpdef: (m, a) => { const names = a.length > 1 ? a.slice(1) : [...m.defs.keys()].sort(); for (const n of names) { const d = m.defs.get(n); if (!d) { m.warn("Warning: undefined macro `" + n + "'"); continue; } const t = d[d.length - 1]; m.ctx.err(n + ":\t" + (t.kind === "builtin" ? "<" + t.name + ">" : t.body) + "\n"); } return ""; },
    traceon: () => "", traceoff: () => "", debugmode: () => "", debugfile: () => "",
  };
  M4.prototype.flush = function () { this.ctx.out(this.out); this.out = ""; };
  function m4Include(m, f, silent) {
    if (!f) return "";
    let t = tryRead(m.ctx.fs, f);
    if (t == null) for (const d of m.opts.I || []) { t = tryRead(m.ctx.fs, join(d, f)); if (t != null) break; }
    if (t == null) { if (!silent) { m.warn("cannot open `" + f + "': No such file or directory"); m.failed = true; } return ""; }
    m.input.push({ s: t, i: 0, file: f, line: 1 });
    return "";
  }
  function m4Main(ctx) {
    const r = ctx.getopt({ short: "D:U:I:PEGQsB:H:L:R:F:t:", long: { define: "D:", undefine: "U:", include: "I:", "prefix-builtins": "P", "fatal-warnings": "E", traditional: "G", quiet: "Q", silent: "Q", synclines: "s", "nesting-limit": "L:", "reload-state": "R:", "freeze-state": "F:", trace: "t:", "debug": "debug::", "gnu": "gnu" } });
    if (r.error) return ctx.usage(r.error);
    const o = r.opts;
    const m = new M4(ctx, { P: o.P, G: o.G, I: r.lists.I || [], L: o.L });
    for (const [k, v] of r.order) {
      if (k === "D") { const [n, ...rest] = v.split("="); m.defs.set(n, [{ kind: "user", body: rest.join("=") }]); }
      else if (k === "U") m.defs.delete(v);
    }
    const files = r.rest.length ? r.rest : ["-"];
    let status = 0;
    try {
      for (const f of files) {
        let text;
        if (f === "-") { text = ctx.stdin; m.file = "stdin"; }
        else {
          text = tryRead(ctx.fs, f);
          if (text == null) for (const d of r.lists.I || []) { text = tryRead(ctx.fs, join(d, f)); if (text != null) break; }
          if (text == null) { ctx.err("m4: cannot open `" + f + "': No such file or directory\n"); status = 1; continue; }
        }
        m.run(text, f === "-" ? "stdin" : f);
        if (m.failed) status = 1;
      }
      m.finish();
    } catch (e) {
      // nesting too deep for the JavaScript stack: the real m4 reports its own stack overflow
      if (e instanceof RangeError) { ctx.out(m.out); ctx.err("m4: stack overflow\n"); return 1; }
      if (!(e instanceof M4Exit)) throw e;
      if (e.sandbox) { ctx.out(m.out); ctx.err("\n[sandbox: " + e.sandbox + "]\n"); return 1; }
      if (e.msg) { ctx.out(m.out); m.out = ""; ctx.err("m4:" + (/argument list/.test(e.msg) && m.errLoc ? m.errLoc : m.loc()) + ": " + e.msg + "\n"); return 1; }
      if (e.code !== 0) { ctx.out(m.out); return e.code; }
      m.finish();
    }
    ctx.out(m.out);
    return status;
  }

  /* ---------------------------------------------------------------- */
  /* GNU gettext: xgettext msginit msgmerge msgfmt gettext ngettext     */
  /* ---------------------------------------------------------------- */
  const GETTEXT_VER = "1.0";
  const LANGS = {
    en: ["English", "nplurals=2; plural=(n != 1);"], de: ["German", "nplurals=2; plural=(n != 1);"], es: ["Spanish", "nplurals=2; plural=(n != 1);"],
    it: ["Italian", "nplurals=2; plural=(n != 1);"], nl: ["Dutch", "nplurals=2; plural=(n != 1);"], sv: ["Swedish", "nplurals=2; plural=(n != 1);"],
    da: ["Danish", "nplurals=2; plural=(n != 1);"], nb: ["Norwegian Bokmal", "nplurals=2; plural=(n != 1);"], fi: ["Finnish", "nplurals=2; plural=(n != 1);"],
    pt: ["Portuguese", "nplurals=2; plural=(n != 1);"], pt_BR: ["Brazilian Portuguese", "nplurals=2; plural=(n > 1);"], el: ["Greek", "nplurals=2; plural=(n != 1);"],
    fr: ["French", "nplurals=2; plural=(n > 1);"], tr: ["Turkish", "nplurals=2; plural=(n != 1);"], hu: ["Hungarian", "nplurals=2; plural=(n != 1);"],
    ja: ["Japanese", "nplurals=1; plural=0;"], zh: ["Chinese", "nplurals=1; plural=0;"], ko: ["Korean", "nplurals=1; plural=0;"], vi: ["Vietnamese", "nplurals=1; plural=0;"],
    ru: ["Russian", "nplurals=3; plural=(n%10==1 && n%100!=11 ? 0 : n%10>=2 && n%10<=4 && (n%100<10 || n%100>=20) ? 1 : 2);"],
    uk: ["Ukrainian", "nplurals=3; plural=(n%10==1 && n%100!=11 ? 0 : n%10>=2 && n%10<=4 && (n%100<10 || n%100>=20) ? 1 : 2);"],
    pl: ["Polish", "nplurals=3; plural=(n==1 ? 0 : n%10>=2 && n%10<=4 && (n%100<10 || n%100>=20) ? 1 : 2);"],
    cs: ["Czech", "nplurals=3; plural=(n==1) ? 0 : (n>=2 && n<=4) ? 1 : 2;"], sk: ["Slovak", "nplurals=3; plural=(n==1) ? 0 : (n>=2 && n<=4) ? 1 : 2;"],
    ca: ["Catalan", "nplurals=2; plural=(n != 1);"], eo: ["Esperanto", "nplurals=2; plural=(n != 1);"], ga: ["Irish", "nplurals=5; plural=(n==1 ? 0 : n==2 ? 1 : n<7 ? 2 : n<11 ? 3 : 4);"],
    ar: ["Arabic", "nplurals=6; plural=(n==0 ? 0 : n==1 ? 1 : n==2 ? 2 : n%100>=3 && n%100<=10 ? 3 : n%100>=11 ? 4 : 5);"],
  };
  const poQ = (s) => s.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\t/g, "\\t").replace(/\r/g, "\\r");
  // format a string as one or more po lines: msgid "..."  (splitting at \n like GNU gettext)
  function poStr(kw, s, width) {
    width = width || 79;
    const esc = poQ(s).replace(/\n/g, "\\n");
    if (s.indexOf("\n") < 0 || s.indexOf("\n") === s.length - 1) {
      const one = kw + ' "' + esc + '"';
      if (one.length <= width) return one + "\n";
    }
    // split after each \n and wrap long pieces at spaces
    const pieces = [];
    let cur = "";
    for (let i = 0; i < esc.length; i++) {
      cur += esc[i];
      if (esc[i] === "\\" && esc[i + 1] === "n") { cur += "n"; i++; pieces.push(cur); cur = ""; }
    }
    if (cur) pieces.push(cur);
    const out = [];
    for (const p of pieces) {
      let rest = p;
      while (rest.length + 2 > width) {
        let k = rest.lastIndexOf(" ", width - 3);
        if (k <= 0) break;
        out.push(rest.slice(0, k + 1)); rest = rest.slice(k + 1);
      }
      out.push(rest);
    }
    return kw + ' ""\n' + out.map((x) => '"' + x + '"\n').join("");
  }
  function poParse(text, file, errs) {
    const entries = [];
    let e = null;
    let last = null;
    const lines = text.split("\n");
    const flush = () => { if (e && (e.msgid != null)) entries.push(e); e = null; last = null; };
    const unq = (s, ln) => {
      const m = /^"((?:[^"\\]|\\.)*)"\s*$/.exec(s.trim());
      if (!m) { const eol = /^"((?:[^"\\]|\\.)*)$/.test(s.trim()); errs.push(file + ":" + (eol ? ln + 1 : ln) + ": " + (eol ? "end-of-line within string" : "syntax error")); return ""; }
      return m[1].replace(/\\(n|t|r|"|\\|a|b|f|v|[0-7]{1,3})/g, (a, c) => ({ n: "\n", t: "\t", r: "\r", '"': '"', "\\": "\\", a: "\x07", b: "\b", f: "\f", v: "\v" }[c] != null ? { n: "\n", t: "\t", r: "\r", '"': '"', "\\": "\\", a: "\x07", b: "\b", f: "\f", v: "\v" }[c] : String.fromCharCode(parseInt(c, 8))));
    };
    for (let i = 0; i < lines.length; i++) {
      let l = lines[i];
      const ln = i + 1;
      if (!l.trim()) { if (e && e.msgid != null && last && /^msgstr/.test(last)) flush(); continue; }
      let obsolete = false;
      if (/^#~/.test(l)) { obsolete = true; l = l.replace(/^#~\s?/, ""); if (/^#/.test(l)) continue; }
      if (/^#/.test(l)) {
        if (e && e.msgid != null && last && /^msgstr/.test(last)) flush();
        if (!e) e = { comments: [], refs: [], flags: [], extracted: [], prev: [] };
        if (/^#:/.test(l)) e.refs.push(...l.slice(2).trim().split(/\s+/));
        else if (/^#,/.test(l)) e.flags.push(...l.slice(2).split(",").map((x) => x.trim()).filter(Boolean));
        else if (/^#\./.test(l)) e.extracted.push(l.slice(2).trim());
        else if (/^#\|/.test(l)) e.prev.push(l.slice(2).trim());
        else e.comments.push(l.replace(/^#\s?/, ""));
        continue;
      }
      let m;
      if ((m = /^(msgctxt|msgid_plural|msgid|msgstr(?:\[(\d+)\])?)\s+(".*)$/.exec(l))) {
        if (m[1] === "msgid" || (m[1] === "msgctxt")) { if (e && e.msgid != null) flush(); if (!e) e = { comments: [], refs: [], flags: [], extracted: [], prev: [] }; }
        if (!e) e = { comments: [], refs: [], flags: [], extracted: [], prev: [] };
        if (obsolete) e.obsolete = true;
        const v = unq(m[3], ln);
        if (m[1] === "msgctxt") e.msgctxt = v;
        else if (m[1] === "msgid") { e.msgid = v; e.idLine = ln; }
        else if (m[1] === "msgid_plural") e.plural = v;
        else if (m[2] != null) { (e.msgstrs = e.msgstrs || [])[+m[2]] = v; if (e.strLine == null) e.strLine = ln; }
        else { e.msgstr = v; e.strLine = ln; }
        last = m[1].replace(/\[.*/, "") + (m[2] != null ? m[2] : "");
        continue;
      }
      if (/^\s*"/.test(l) && e && last) {
        const v = unq(l, ln);
        if (last === "msgctxt") e.msgctxt += v;
        else if (last === "msgid") e.msgid += v;
        else if (last === "msgid_plural") e.plural += v;
        else if (/^msgstr\d/.test(last)) e.msgstrs[+last.slice(6)] += v;
        else e.msgstr += v;
        continue;
      }
      errs.push(file + ":" + ln + ": keyword \"" + (l.split(/\s+/)[0]) + "\" unknown");
    }
    flush();
    return entries;
  }
  function poWrite(entries) {
    let s = "";
    entries.forEach((e, i) => {
      if (i) s += "\n";
      const ob = e.obsolete ? "#~ " : "";
      for (const c of e.comments || []) s += c === "" ? "#\n" : "# " + c + "\n";
      for (const c of e.extracted || []) s += "#. " + c + "\n";
      if (e.refs && e.refs.length && !e.obsolete) { let line = "#:"; for (const r of e.refs) { if (line.length + r.length + 1 > 79 && line !== "#:") { s += line + "\n"; line = "#:"; } line += " " + r; } s += line + "\n"; }
      if (e.flags && e.flags.length) s += "#, " + e.flags.join(", ") + "\n";
      for (const p of e.prev || []) s += "#| " + p + "\n";
      const add = (kw, v) => { s += poStr(kw, v).split("\n").filter(Boolean).map((x) => ob + x).join("\n") + "\n"; };
      if (e.msgctxt != null) add("msgctxt", e.msgctxt);
      add("msgid", e.msgid);
      if (e.plural != null) { add("msgid_plural", e.plural); (e.msgstrs || ["", ""]).forEach((v, k) => add("msgstr[" + k + "]", v || "")); }
      else add("msgstr", e.msgstr || "");
    });
    return s;
  }
  function headerFields(h) { const o = {}; for (const l of (h || "").split("\n")) { const k = l.indexOf(":"); if (k > 0) o[l.slice(0, k).trim()] = l.slice(k + 1).trim(); } return o; }
  function nowStamp(ctx) { const d = new Date(ctx.now()); const p2 = (n) => String(n).padStart(2, "0"); return d.getUTCFullYear() + "-" + p2(d.getUTCMonth() + 1) + "-" + p2(d.getUTCDate()) + " " + p2(d.getUTCHours()) + ":" + p2(d.getUTCMinutes()) + "+0000"; }
  // ---- .mo files (the real format) ----
  function moBuild(entries) {
    const items = [];
    for (const e of entries) {
      if (e.obsolete) continue;
      if ((e.flags || []).includes("fuzzy") && e.msgid !== "") continue;
      const key = (e.msgctxt != null ? e.msgctxt + "\x04" : "") + e.msgid + (e.plural != null ? "\0" + e.plural : "");
      const val = e.plural != null ? (e.msgstrs || []).join("\0") : e.msgstr;
      if (!val || (e.plural != null && (e.msgstrs || []).every((x) => !x))) continue;
      items.push([G.utf8ToBytes(key), G.utf8ToBytes(val)]);
    }
    items.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    const N = items.length;
    const O = 28, Tt = O + 8 * N, H = Tt + 8 * N;
    const u32 = (n) => le(n, 4);
    let head = u32(0x950412de) + u32(0) + u32(N) + u32(O) + u32(Tt) + u32(0) + u32(H);
    let off = H;
    let ot = "", tt = "", data = "";
    for (const [k] of items) { ot += u32(k.length) + u32(off); data += k + "\0"; off += k.length + 1; }
    for (const [, v] of items) { tt += u32(v.length) + u32(off); data += v + "\0"; off += v.length + 1; }
    return { data: head + ot + tt + data, n: N };
  }
  function readMo(fs, path) {
    const d = tryRead(fs, path);
    if (d == null) return null;
    const b = d;
    const r32 = (o) => (b.charCodeAt(o) | (b.charCodeAt(o + 1) << 8) | (b.charCodeAt(o + 2) << 16) | (b.charCodeAt(o + 3) << 24)) >>> 0;
    if (r32(0) !== 0x950412de) return null;
    const n = r32(8), O = r32(12), Tt = r32(16);
    const map = new Map();
    for (let i = 0; i < n; i++) {
      const kl = r32(O + 8 * i), ko = r32(O + 8 * i + 4), vl = r32(Tt + 8 * i), vo = r32(Tt + 8 * i + 4);
      map.set(G.bytesToUtf8(b.slice(ko, ko + kl)), G.bytesToUtf8(b.slice(vo, vo + vl)));
    }
    const hdr = headerFields(map.get("") || "");
    const pf = /plural=([^;]+);?/.exec(hdr["Plural-Forms"] || "");
    // plural lookups use only the singular msgid as key
    const m2 = new Map();
    for (const [k, v] of map) { const z = k.indexOf("\0"); m2.set(z >= 0 ? k.slice(0, z) + "\0" + k.slice(z + 1) : k, v); if (z >= 0) m2.set(k.slice(0, z), v); }
    return { map: m2, plural: pf ? pf[1] : "n != 1", header: hdr };
  }
  function pluralIndex(expr, n) {
    // evaluate a C plural expression safely: only n, numbers and operators
    // a tiny C expression evaluator (no eval): n, numbers, ?: || && == != < > <= >= + - * / % ! ( )
    const s = String(expr || "");
    let p = 0;
    const ws = () => { while (/\s/.test(s[p] || "")) p++; };
    const prim = () => {
      ws();
      if (s[p] === "(") { p++; const v = cond(); ws(); p++; return v; }
      if (s[p] === "!") { p++; return prim() ? 0 : 1; }
      if (s[p] === "-") { p++; return -prim(); }
      if (s[p] === "n") { p++; return n; }
      const m = /^\d+/.exec(s.slice(p)); if (!m) throw new Error("bad plural");
      p += m[0].length; return +m[0];
    };
    const L = [["*", "/", "%"], ["+", "-"], ["<=", ">=", "<", ">"], ["==", "!="], ["&&"], ["||"]];
    const bin = (lv) => {
      if (lv < 0) return prim();
      let l = bin(lv - 1);
      for (;;) {
        ws();
        const op = L[lv].find((o) => s.startsWith(o, p) && !(o === "<" && s[p + 1] === "=") && !(o === ">" && s[p + 1] === "="));
        if (!op) return l;
        p += op.length;
        const r = bin(lv - 1);
        l = op === "*" ? l * r : op === "/" ? (r ? Math.trunc(l / r) : 0) : op === "%" ? (r ? l % r : 0) : op === "+" ? l + r : op === "-" ? l - r : op === "<" ? +(l < r) : op === ">" ? +(l > r) : op === "<=" ? +(l <= r) : op === ">=" ? +(l >= r) : op === "==" ? +(l === r) : op === "!=" ? +(l !== r) : op === "&&" ? +(l && r) : +(l || r);
      }
    };
    const cond = () => { const c = bin(L.length - 1); ws(); if (s[p] === "?") { p++; const a = cond(); ws(); p++; const b = cond(); return c ? a : b; } return c; };
    try { return cond(); } catch (e) { return n === 1 ? 0 : 1; }
  }
  function moLookup(ctx, domain, msgid, plural, n) {
    const env = ctx.env;
    const loc = env.LC_ALL || env.LC_MESSAGES || env.LANG || "";
    const langs = [];
    if (env.LANGUAGE && loc && loc !== "C" && loc !== "POSIX") langs.push(...env.LANGUAGE.split(":"));
    if (loc && loc !== "C" && loc !== "POSIX" && !/^C\./.test(loc)) { langs.push(loc.replace(/\.[^@]*/, "")); langs.push(loc.replace(/[._@].*$/, "")); }
    const dir = env.TEXTDOMAINDIR || "/usr/share/locale";
    for (const l of langs) {
      if (!l) continue;
      const cat = readMo(ctx.fs, dir.replace(/\/$/, "") + "/" + l + "/LC_MESSAGES/" + domain + ".mo");
      if (!cat) continue;
      const tr = cat.map.get(plural != null ? msgid : msgid);
      if (tr == null) continue;
      if (plural != null) { const forms = tr.split("\0"); return forms[Math.min(forms.length - 1, pluralIndex(cat.plural, n))]; }
      return tr;
    }
    return plural != null ? (n === 1 ? msgid : plural) : msgid;
  }

  /* ---- xgettext ---- */
  function xgettextExtract(text, file, keywords, addComments) {
    const out = [];
    // strip comments but remember TRANSLATORS comments before a line
    const lines = text.split("\n");
    let i = 0;
    const src = text;
    const kws = keywords;
    const re = new RegExp("\\b(" + Object.keys(kws).map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")\\s*\\(", "g");
    let m;
    const lineAt = (pos) => src.slice(0, pos).split("\n").length;
    const strip = src.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (c) => c.replace(/[^\n]/g, " "));
    while ((m = re.exec(strip))) {
      const kw = kws[m[1]];
      // read the arguments as string literals
      let p = m.index + m[0].length;
      const args = [];
      let argStart = p;
      let depth = 0, cur = null, ok = true;
      for (; p < strip.length; p++) {
        const c = strip[p];
        if (c === '"') {
          let j = p + 1; let s = "";
          while (j < strip.length && strip[j] !== '"') { if (strip[j] === "\\") { s += strip[j] + strip[j + 1]; j += 2; continue; } s += strip[j++]; }
          cur = (cur || "") + unescapeC(s);
          p = j;
          continue;
        }
        if (c === "(") depth++;
        else if (c === ")") { if (!depth) { args.push(cur); break; } depth--; }
        else if (c === "," && !depth) { args.push(cur); cur = null; argStart = p + 1; continue; }
        else if (!/\s/.test(c) && depth === 0 && cur != null && c !== "\\") { /* string followed by something else */ }
      }
      void argStart; void ok;
      const idArg = args[kw[0] - 1];
      if (idArg == null) continue;
      const plArg = kw[1] ? args[kw[1] - 1] : null;
      const line = lineAt(m.index);
      let comment = null;
      if (addComments != null) {
        // only a comment on the line(s) right above the keyword counts
        const k = line - 2;
        const cm = /^\s*\/[*/]\s*(.*?)\s*(\*\/)?\s*$/.exec(lines[k] || "");
        if (cm && cm[1].startsWith(addComments)) comment = cm[1];
      }
      const before = strip.slice(Math.max(0, m.index - 40), m.index);
      const inFormat = /\b(printf|fprintf\s*\([^,]*,|sprintf\s*\([^,]*,|snprintf\s*\([^,]*,[^,]*,|error\s*\([^,]*,[^,]*,)\s*\(?\s*$/.test(before) || /\bprintf\s*\(\s*$/.test(before);
      out.push({ msgid: idArg, plural: plArg, ref: file + ":" + line, comment, ctx: kw.ctx ? args[kw.ctx - 1] : null, fmt: inFormat });
    }
    void i;
    return out;
  }
  function isCFormat(s) { return /%(\d+\$)?[-+ #0']*(\d+|\*)?(\.(\d+|\*))?(hh|h|ll|l|L|z|j|t)?[diouxXeEfFgGaAcspn%]/.test(s) && !/^%%$/.test(s) && /%(?!%)/.test(s); }
  function xgettextMain(ctx) {
    const r = ctx.getopt({ short: "o:d:p:k::L:jcsnaF", long: { output: "o:", "default-domain": "d:", "output-dir": "p:", keyword: "k::", language: "L:", "join-existing": "j", "add-comments": "c::", "sort-output": "s", "sort-by-file": "F", "add-location": "n", "no-location": "no-location", "extract-all": "a", "from-code": "from-code:", "package-name": "package-name:", "package-version": "package-version:", "msgid-bugs-address": "msgid-bugs-address:", "copyright-holder": "copyright-holder:", "foreign-user": "foreign-user", "files-from": "f:", "force-po": "force-po", width: "w:", "no-wrap": "no-wrap", "omit-header": "omit-header" } });
    if (r.error) return ctx.usage(r.error);
    const o = r.opts;
    if (!r.rest.length && !o.f) { ctx.err("xgettext: no input file given\nTry 'xgettext --help' for more information.\n"); return 1; }
    const kws = { _: [1], N_: [1], gettext: [1], dgettext: [2], dcgettext: [2], ngettext: [1, 2], dngettext: [2, 3], pgettext: [2], gettext_noop: [1] };
    kws.pgettext.ctx = 1;
    for (const k of r.lists.k || []) { if (k === "") { for (const x of Object.keys(kws)) delete kws[x]; continue; } const [n, spec] = k.split(":"); kws[n] = spec ? spec.split(",").map(Number) : [1]; }
    const files = r.rest.slice();
    if (o.f) files.push(...(tryRead(ctx.fs, o.f) || "").split("\n").filter((l) => l.trim() && !/^#/.test(l)));
    const msgs = new Map();
    const order = [];
    for (const f of files) {
      const t = tryRead(ctx.fs, f);
      if (t == null) { ctx.err("xgettext: error while opening \"" + f + "\" for reading: No such file or directory\n"); return 1; }
      let found;
      if (/\.(sh|bash)$/.test(f) || o.L === "Shell") found = [...t.matchAll(/(?:\$"([^"]*)"|\b(?:gettext|eval_gettext)\s+["']([^"']*)["'])/g)].map((mm) => ({ msgid: mm[1] || mm[2], ref: f + ":" + t.slice(0, mm.index).split("\n").length }));
      else if (/\.py$/.test(f) || o.L === "Python") found = [...t.matchAll(/\b_\(\s*["']([^"']*)["']\s*\)/g)].map((mm) => ({ msgid: mm[1], ref: f + ":" + t.slice(0, mm.index).split("\n").length }));
      else found = xgettextExtract(t, f, kws, o.c != null ? (o.c === true ? "" : o.c) : null);
      for (const x of found) {
        if (x.msgid === "") { ctx.err(x.ref + ": warning: Empty msgid.  It is reserved by GNU gettext:\n                gettext(\"\") returns the header entry with\n                meta information, not the empty string.\n"); continue; }
        const key = (x.ctx != null ? x.ctx + "\x04" : "") + x.msgid;
        if (!msgs.has(key)) { msgs.set(key, { msgid: x.msgid, plural: x.plural, refs: [], flags: [], comments: [], extracted: [], msgctxt: x.ctx }); order.push(key); }
        const e = msgs.get(key);
        if (!o["no-location"]) e.refs.push(x.ref);
        if (x.plural && !e.plural) e.plural = x.plural;
        if (x.comment && !e.extracted.includes(x.comment)) e.extracted.push(x.comment);
        if ((x.fmt || isCFormat(x.msgid)) && !e.flags.includes("c-format") && !/\.(sh|py)$/.test(f)) e.flags.push("c-format");
      }
    }
    let list = order.map((k) => msgs.get(k));
    if (o.s) list.sort((a, b) => (a.msgid < b.msgid ? -1 : a.msgid > b.msgid ? 1 : 0));
    for (const e of list) if (e.plural) e.msgstrs = ["", ""];
    const domain = o.d || "messages";
    const out = o.o || join(o.p || ".", domain + ".po");
    let existing = [];
    if (o.j) { const t = tryRead(ctx.fs, out); if (t != null) existing = poParse(t, out, []); }
    const header = {
      comments: ["SOME DESCRIPTIVE TITLE.", "Copyright (C) YEAR " + (o["copyright-holder"] || "THE PACKAGE'S COPYRIGHT HOLDER"), "This file is distributed under the same license as the " + (o["package-name"] || "PACKAGE") + " package.", "FIRST AUTHOR <EMAIL@ADDRESS>, YEAR.", ""],
      flags: ["fuzzy"], refs: [], extracted: [], prev: [],
      msgid: "",
      msgstr: "Project-Id-Version: " + (o["package-name"] ? o["package-name"] + (o["package-version"] ? " " + o["package-version"] : "") : "PACKAGE VERSION") + "\nReport-Msgid-Bugs-To: " + (o["msgid-bugs-address"] || "") + "\nPOT-Creation-Date: " + nowStamp(ctx) + "\nPO-Revision-Date: YEAR-MO-DA HO:MI+ZONE\nLast-Translator: FULL NAME <EMAIL@ADDRESS>\nLanguage-Team: LANGUAGE <LL@li.org>\nLanguage: \nMIME-Version: 1.0\nContent-Type: text/plain; charset=CHARSET\nContent-Transfer-Encoding: 8bit\n" + (list.some((e) => e.plural) ? "Plural-Forms: nplurals=INTEGER; plural=EXPRESSION;\n" : ""),
    };
    if (existing.length) { const known = new Set(existing.map((e) => e.msgid)); list = existing.filter((e) => e.msgid !== "").concat(list.filter((e) => !known.has(e.msgid))); }
    if (!list.length && !o["force-po"]) return 0;
    const text = poWrite((o["omit-header"] ? [] : [header]).concat(list));
    if (out === "-") ctx.out(text); else writeFile(ctx, out, text);
    return 0;
  }
  /* ---- msginit ---- */
  const MSGINIT_PRINCIPAL = new Set(("af_ZA am_ET ar_SA as_IN az_AZ be_BY bg_BG bn_IN bo_CN br_FR bs_BA ca_ES cs_CZ cy_GB da_DK de_DE dz_BT el_GR en_US " +
    "es_ES et_EE fa_IR fi_FI fil_PH fo_FO fr_FR ga_IE gd_GB gl_ES gu_IN he_IL hi_IN hr_HR hu_HU hy_AM id_ID is_IS it_IT ja_JP ka_GE kk_KZ km_KH kn_IN " +
    "ko_KR lo_LA lt_LT lv_LV mg_MG mk_MK ml_IN mn_MN mr_IN ms_MY mt_MT my_MM nb_NO ne_NP nl_NL nn_NO pa_IN pl_PL ps_AF pt_PT ro_RO ru_RU sk_SK sl_SI " +
    "sq_AL sr_RS sv_SE sw_KE ta_IN te_IN tg_TJ th_TH tk_TM tr_TR uk_UA ur_PK uz_UZ vi_VN wo_SN xh_ZA zu_ZA").split(" "));
  function msginitMain(ctx) {
    const r = ctx.getopt({ short: "i:o:l:w:", long: { input: "i:", output: "o:", "output-file": "o:", locale: "l:", "no-translator": "no-translator", width: "w:", "no-wrap": "no-wrap" } });
    if (r.error) return ctx.usage(r.error);
    const o = r.opts;
    let input = o.i;
    if (!input) { const pots = ctx.fs.glob("*.pot"); if (pots.length === 1) input = pots[0]; else if (!pots.length) { ctx.err("msginit: found no .pot file in the current directory\nPlease specify the input .pot file through the --input option.\n"); return 1; } else { ctx.err("msginit: found more than one .pot file.\nPlease specify the input .pot file through the --input option.\n"); return 1; } }
    const text = tryRead(ctx.fs, input);
    if (text == null) { ctx.err("msginit: error while opening \"" + input + "\" for reading: No such file or directory\n"); return 1; }
    const locale = o.l || (ctx.env.LANG && ctx.env.LANG !== "C" && !/^C\./.test(ctx.env.LANG) ? ctx.env.LANG : null);
    if (!locale) { ctx.err("msginit: Locale charset \"ANSI_X3.4-1968\" is different from\ninput file charset \"CHARSET\".\nOutput of 'msginit' might be incorrect.\nPossible workarounds are:\n- Set LC_ALL to a locale with encoding UTF-8.\n- Convert the translation catalog to UTF-8 using 'msgconv',\n  then apply 'msginit',\n  then convert back to ASCII using 'msgconv'.\n"); return 1; }
    const lang = locale.replace(/[.@].*$/, "");
    const short = lang.replace(/_.*$/, "");
    // msginit names the catalog after the language alone only for its principal territory
    // (es_ES -> es, fr_FR -> fr); es_MX, pt_BR, zh_CN keep the territory
    const catalog = MSGINIT_PRINCIPAL.has(lang) ? short : lang;
    const info = LANGS[lang] || LANGS[short] || [short, "nplurals=2; plural=(n != 1);"];
    const out = o.o || catalog + ".po";
    if (tryRead(ctx.fs, out) != null) { ctx.err("msginit: output file \"" + out + "\" already exists.\nPlease specify the locale through the --locale option or\nthe output .po file through the --output-file option.\n"); return 1; }
    const errs = [];
    const entries = poParse(text, input, errs);
    const h = entries.find((e) => e.msgid === "") || { msgid: "", msgstr: "", comments: [], flags: [] };
    const f = headerFields(h.msgstr);
    const pkg = (f["Project-Id-Version"] || "PACKAGE VERSION").replace(/ .*$/, "");
    const year = new Date(ctx.now()).getUTCFullYear();
    h.comments = [info[0] + " translations for " + (pkg === "PACKAGE" ? "PACKAGE" : pkg) + " package.", "Copyright (C) " + year + " THE PACKAGE'S COPYRIGHT HOLDER", "This file is distributed under the same license as the " + (pkg === "PACKAGE" ? "PACKAGE" : pkg) + " package.", o["no-translator"] ? "Automatically generated, " + year + "." : ctx.user.name + " <" + ctx.user.name + "@gnu>, " + year + ".", ""];
    h.flags = [];
    const pv = f["Project-Id-Version"] || "PACKAGE VERSION";
    h.msgstr = "Project-Id-Version: " + pv + "\nReport-Msgid-Bugs-To: " + (f["Report-Msgid-Bugs-To"] || "") + "\nPOT-Creation-Date: " + (f["POT-Creation-Date"] || nowStamp(ctx)) + "\nPO-Revision-Date: " + nowStamp(ctx) + "\nLast-Translator: " + (o["no-translator"] ? "Automatically generated" : ctx.user.name + " <" + ctx.user.name + "@gnu>") + "\nLanguage-Team: " + (o["no-translator"] ? "none" : info[0]) + "\nLanguage: " + catalog + "\nMIME-Version: 1.0\nContent-Type: text/plain; charset=UTF-8\nContent-Transfer-Encoding: 8bit\nPlural-Forms: " + info[1] + "\n";
    const n = (info[1].match(/nplurals=(\d+)/) || [0, 2])[1];
    for (const e of entries) if (e.plural != null) e.msgstrs = new Array(+n).fill("");
    writeFile(ctx, out, poWrite(entries));
    ctx.out("Created " + out + ".\n");
    return 0;
  }
  /* ---- msgmerge ---- */
  function similarity(a, b) { if (!a || !b) return 0; const d = lev(a.slice(0, 200), b.slice(0, 200)); return 1 - d / Math.max(a.length, b.length); }
  function msgmergeMain(ctx) {
    const r = ctx.getopt({ short: "o:UqvNs", long: { output: "o:", "output-file": "o:", update: "U", quiet: "q", silent: "q", verbose: "v", "no-fuzzy-matching": "N", previous: "previous", backup: "backup:", suffix: "suffix:", "sort-output": "s", "no-wrap": "no-wrap", lang: "lang:" } });
    if (r.error) return ctx.usage(r.error);
    const o = r.opts;
    if (r.rest.length < 2) { ctx.err("msgmerge: " + (r.rest.length ? "missing arguments" : "no input files given") + "\nTry 'msgmerge --help' for more information.\n"); return 1; }
    const [defF, refF] = r.rest;
    const dt = tryRead(ctx.fs, defF), rt = tryRead(ctx.fs, refF);
    if (dt == null) { ctx.err("msgmerge: error while opening \"" + defF + "\" for reading: No such file or directory\n"); return 1; }
    if (rt == null) { ctx.err("msgmerge: error while opening \"" + refF + "\" for reading: No such file or directory\n"); return 1; }
    const errs = [];
    const old = poParse(dt, defF, errs), ref = poParse(rt, refF, errs);
    const oldMap = new Map(old.filter((e) => !e.obsolete).map((e) => [e.msgid, e]));
    const used = new Set();
    const out = [];
    let dots = "";
    for (const e of ref) {
      dots += ".";
      if (e.msgid === "") {
        const oh = oldMap.get("");
        const h = Object.assign({}, oh || e);
        if (oh) { const nf = headerFields(e.msgstr); h.msgstr = oh.msgstr.replace(/POT-Creation-Date: .*\n/, "POT-Creation-Date: " + (nf["POT-Creation-Date"] || nowStamp(ctx)) + "\n"); used.add(""); }
        out.push(h);
        continue;
      }
      const exact = oldMap.get(e.msgid);
      const ne = { msgid: e.msgid, plural: e.plural, refs: e.refs, flags: e.flags.filter((f) => f !== "fuzzy"), comments: exact ? exact.comments : [], extracted: e.extracted, prev: [], msgctxt: e.msgctxt };
      if (exact) {
        used.add(e.msgid);
        ne.msgstr = exact.msgstr; ne.msgstrs = exact.msgstrs;
        if ((exact.flags || []).includes("fuzzy")) ne.flags.unshift("fuzzy"), ne.prev = exact.prev;
      } else if (!o.N) {
        let best = null, bs = 0.6;
        for (const oe of old) { if (oe.msgid === "" || oe.obsolete || !oe.msgstr && !oe.msgstrs) continue; const s = similarity(e.msgid, oe.msgid); if (s > bs) { bs = s; best = oe; } }
        if (best && (best.msgstr || (best.msgstrs || []).some(Boolean))) {
          used.add(best.msgid);
          ne.msgstr = best.msgstr; ne.msgstrs = best.msgstrs;
          ne.flags.unshift("fuzzy");
          if (o.previous) ne.prev = ['msgid "' + poQ(best.msgid).replace(/\n/g, "\\n") + '"'];
        } else { ne.msgstr = ""; if (e.plural != null) ne.msgstrs = e.msgstrs || ["", ""]; }
      } else { ne.msgstr = ""; if (e.plural != null) ne.msgstrs = e.msgstrs || ["", ""]; }
      out.push(ne);
    }
    for (const oe of old) if (!used.has(oe.msgid) && oe.msgid !== "" && (oe.msgstr || (oe.msgstrs || []).some(Boolean))) out.push(Object.assign({}, oe, { obsolete: true, refs: [], flags: (oe.flags || []).filter((f) => f === "fuzzy") }));
    const text = poWrite(out);
    if (!o.q) ctx.err(dots + " done.\n");
    if (o.U) { if (text !== dt) { writeFile(ctx, defF + (o.suffix || "~"), dt); writeFile(ctx, defF, text); } }
    else if (o.o) writeFile(ctx, o.o, text);
    else ctx.out(text);
    return 0;
  }
  /* ---- msgfmt ---- */
  function msgfmtMain(ctx) {
    const r = ctx.getopt({ short: "o:cvfD:", long: { output: "o:", "output-file": "o:", check: "c", "check-format": "check-format", "check-header": "check-header", statistics: "statistics", verbose: "v", "use-fuzzy": "f", directory: "D:", strict: "strict", "no-hash": "no-hash" } });
    if (r.error) return ctx.usage(r.error);
    const o = r.opts;
    if (!r.rest.length) { ctx.err("msgfmt: no input file given\nTry 'msgfmt --help' for more information.\n"); return 1; }
    const all = [];
    const errs = [];
    for (const f of r.rest) {
      const t = f === "-" ? ctx.stdin : tryRead(ctx.fs, o.D ? join(o.D, f) : f);
      if (t == null) { ctx.err("msgfmt: error while opening \"" + f + "\" for reading: No such file or directory\n"); return 1; }
      all.push(...poParse(t, f, errs).map((e) => Object.assign(e, { file: f })));
    }
    // checks (as GNU msgfmt: duplicates and the leading/trailing newline rule always,
    // format strings with -c or --check-format)
    const seen = new Map();
    for (const e of all) {
      if (e.obsolete || !e.file) continue;
      const key = (e.msgctxt != null ? e.msgctxt + "\x04" : "") + e.msgid;
      if (seen.has(key)) { const f = seen.get(key); errs.push(e.file + ":" + e.idLine + ": duplicate message definition...\n" + f.file + ":" + (f.strLine || f.idLine) + ": ...this is the location of the first definition"); continue; }
      seen.set(key, e);
    }
    for (const e of all) {
      if (e.obsolete || !e.msgid || ((e.flags || []).includes("fuzzy") && !o.f)) continue;
      const at = e.file + ":" + (e.strLine || e.idLine) + ": ";
      for (const [edge, test] of [["begin", (x) => x[0] === "\n"], ["end", (x) => x[x.length - 1] === "\n"]]) {
        const want = test(e.msgid);
        if (e.plural != null && test(e.plural) !== want) errs.push(at + "'msgid' and 'msgid_plural' entries do not both " + edge + " with '\\n'");
        if (e.msgstrs) e.msgstrs.forEach((x, i) => { if (x && test(x) !== want) errs.push(at + "'msgid' and 'msgstr[" + i + "]' entries do not both " + edge + " with '\\n'"); });
        else if (e.msgstr && test(e.msgstr) !== want) errs.push(at + "'msgid' and 'msgstr' entries do not both " + edge + " with '\\n'");
      }
      if ((o.c || o["check-format"]) && e.msgstr && (e.flags || []).includes("c-format")) {
        const dirs = (s) => (s.match(/%(%|[-+ #0']*\d*(\.\d+)?(hh|h|ll|l|L|z|j|t)?[diouxXeEfFgGcsp])/g) || []).filter((x) => x !== "%%").map((x) => x.replace(/^%[-+ #0']*\d*(\.\d+)?/, ""));
        const kind = (d) => (/[diouxX]$/.test(d) ? "i" + d.slice(0, -1).replace(/^h+$/, "") : /[eEfFgG]$/.test(d) ? "f" + d.slice(0, -1) : d);
        const a = dirs(e.msgid), b = dirs(e.msgstr);
        if (a.length !== b.length) errs.push(at + "number of format specifications in 'msgid' and 'msgstr' does not match");
        else { const k = a.findIndex((x, i) => kind(x) !== kind(b[i])); if (k >= 0) errs.push(at + "format specifications in 'msgid' and 'msgstr' for argument " + (k + 1) + " are not the same"); }
      }
    }
    if (errs.length) { ctx.err(errs.map((e) => e + "\n").join("") + "msgfmt: found " + errs.length + " fatal error" + (errs.length > 1 ? "s" : "") + "\n"); return 1; }
    const use = o.f ? all.map((e) => Object.assign({}, e, { flags: (e.flags || []).filter((f) => f !== "fuzzy") })) : all;
    const mo = moBuild(use);
    const out = o.o || "messages.mo";
    if (out === "-") ctx.out(mo.data); else ctx.fs.write(out, G.bytesToUtf8(mo.data) === mo.data ? mo.data : mo.data);
    if (o.statistics || o.v) {
      let tr = 0, fz = 0, un = 0;
      for (const e of all) { if (e.msgid === "" || e.obsolete) continue; if ((e.flags || []).includes("fuzzy")) fz++; else if (e.msgstr || (e.msgstrs || []).some(Boolean)) tr++; else un++; }
      const pl = (n, w) => n + " " + w + (n === 1 ? "" : w === "fuzzy translation" ? "s" : "s");
      let s = (o.v ? r.rest[0] + ": " : "") + pl(tr, "translated message");
      if (fz) s += ", " + pl(fz, "fuzzy translation");
      if (un) s += ", " + pl(un, "untranslated message");
      ctx.err(s + ".\n");
    }
    return 0;
  }
  /* ---- gettext / ngettext ---- */
  function gettextMain(ctx, plural) {
    const r = G.getopt(ctx.args, { short: "d:c:eEhnsV", long: { domain: "d:", context: "c:", help: "h", version: "V" }, permute: false });
    if (r.error) return ctx.usage(r.error);
    const o = r.opts;
    const esc0 = (s) => (o.e ? unescapeC(s.replace(/\\c[\s\S]*$/, "")) : s);
    let rest = r.rest.map(esc0);
    const esc = (s) => s;
    if (plural) {
      if (rest.length < 3) { ctx.err("ngettext: " + (rest.length ? "missing arguments" : "missing arguments") + "\nTry 'ngettext --help' for more information.\n"); return 1; }
      let domain = o.d || ctx.env.TEXTDOMAIN;
      if (rest.length > 3) { domain = rest.shift(); }
      const n = parseInt(rest[2], 10);
      if (isNaN(n)) { ctx.err("ngettext: invalid count `" + rest[2] + "'\n"); return 1; }
      const s = domain ? moLookup(ctx, domain, rest[0], rest[1], n) : (n === 1 ? rest[0] : rest[1]);
      ctx.out(esc(s));
      return 0;
    }
    if (!rest.length) { ctx.err("gettext: missing arguments\nTry 'gettext --help' for more information.\n"); return 1; }
    if (o.s) {
      const domain = o.d || ctx.env.TEXTDOMAIN;
      ctx.out(rest.map((a) => esc(domain ? moLookup(ctx, domain, a) : a)).join(" ") + (o.n ? "" : "\n"));
      return 0;
    }
    let domain = o.d || ctx.env.TEXTDOMAIN;
    if (rest.length === 2 && !o.d) { domain = rest[0]; rest = rest.slice(1); }
    else if (rest.length > 2) { ctx.err("gettext: too many arguments\nTry 'gettext --help' for more information.\n"); return 1; }
    const s = domain ? moLookup(ctx, domain, rest[0]) : rest[0];
    ctx.out(esc(s));
    return 0;
  }

  /* ---------------------------------------------------------------- */
  /* The GNU build system: aclocal autoconf autoheader automake         */
  /* autoreconf libtoolize libtool                                      */
  /* ---------------------------------------------------------------- */
  const AC_VER = "2.73", AM_VER = "1.18.1", LT_VER = "2.5.4";
  // parse m4-style macro calls with [ ] quoting: [{name, args, line}]
  function acParse(text) {
    const out = [];
    const re = /\b([A-Z][A-Z0-9_]*)\b/g;
    const clean = text.replace(/(^|\n)\s*(dnl|#)[^\n]*/g, (m) => m.replace(/[^\n]/g, " "));
    let m;
    while ((m = re.exec(clean))) {
      const name = m[1];
      if (!/^(AC_|AM_|LT_|PKG_|AH_)/.test(name)) continue;
      let p = re.lastIndex;
      const args = [];
      if (clean[p] === "(") {
        p++;
        let depth = 0, q = 0, cur = "";
        for (; p < clean.length; p++) {
          const c = clean[p];
          if (c === "[") { q++; if (q === 1) continue; }
          else if (c === "]") { q--; if (q === 0) continue; }
          else if (!q && c === "(") depth++;
          else if (!q && c === ")") { if (!depth) { args.push(cur.trim()); break; } depth--; }
          else if (!q && c === "," && !depth) { args.push(cur.trim()); cur = ""; continue; }
          cur += c;
        }
        re.lastIndex = p + 1;
      }
      out.push({ name, args, line: text.slice(0, m.index).split("\n").length });
    }
    return out;
  }
  function acInfo(text) {
    const calls = acParse(text);
    const get = (n) => calls.find((c) => c.name === n);
    const all = (n) => calls.filter((c) => c.name === n);
    const init = get("AC_INIT");
    const info = {
      calls, name: init ? init.args[0] || "" : "", version: init ? init.args[1] || "" : "", bugs: init ? init.args[2] || "" : "",
      tarname: init && init.args[3] ? init.args[3] : init ? (init.args[0] || "").toLowerCase().replace(/^gnu /, "").replace(/[^a-z0-9_]+/g, "-") : "",
      url: init && init.args[4] ? init.args[4] : init && /^GNU /.test(init.args[0] || "") ? "https://www.gnu.org/software/" + (init.args[0] || "").slice(4).toLowerCase() + "/" : "",
      automake: !!get("AM_INIT_AUTOMAKE"), amOpts: get("AM_INIT_AUTOMAKE") ? (get("AM_INIT_AUTOMAKE").args[0] || "").split(/\s+/).filter(Boolean) : [],
      cc: !!get("AC_PROG_CC") || !!get("AC_PROG_CC_C99"), cxx: !!get("AC_PROG_CXX"), ranlib: !!get("AC_PROG_RANLIB"), libtool: !!get("LT_INIT") || !!get("AC_PROG_LIBTOOL"), ar: !!get("AM_PROG_AR"),
      headers: all("AC_CONFIG_HEADERS").concat(all("AC_CONFIG_HEADER")).flatMap((c) => (c.args[0] || "").split(/\s+/).filter(Boolean)),
      files: all("AC_CONFIG_FILES").flatMap((c) => (c.args[0] || "").split(/\s+/).filter(Boolean)),
      checkHeaders: all("AC_CHECK_HEADERS").concat(all("AC_CHECK_HEADER")).flatMap((c) => (c.args[0] || "").split(/\s+/).filter(Boolean)),
      checkFuncs: all("AC_CHECK_FUNCS").flatMap((c) => (c.args[0] || "").split(/\s+/).filter(Boolean)),
      checkLibs: all("AC_CHECK_LIB").map((c) => ({ lib: c.args[0], fn: c.args[1] })),
      searchLibs: all("AC_SEARCH_LIBS").map((c) => ({ fn: c.args[0], libs: (c.args[1] || "").split(/\s+/).filter(Boolean) })),
      defines: all("AC_DEFINE").concat(all("AC_DEFINE_UNQUOTED")).map((c) => ({ name: c.args[0], value: c.args[1] == null || c.args[1] === "" ? "1" : c.args[1], desc: c.args[2] || "" })),
      substs: all("AC_SUBST").map((c) => ({ name: c.args[0], value: c.args[1] })),
      enables: all("AC_ARG_ENABLE").map((c) => ({ name: c.args[0], help: c.args[1] || "" })),
      withs: all("AC_ARG_WITH").map((c) => ({ name: c.args[0], help: c.args[1] || "" })),
      gettext: !!get("AM_GNU_GETTEXT"), macroDir: (get("AC_CONFIG_MACRO_DIRS") || get("AC_CONFIG_MACRO_DIR") || { args: [null] }).args[0],
      auxDir: (get("AC_CONFIG_AUX_DIR") || { args: ["."] }).args[0] || ".",
      srcdir: (get("AC_CONFIG_SRCDIR") || { args: [null] }).args[0],
      output: !!get("AC_OUTPUT"), pkg: all("PKG_CHECK_MODULES"),
      prereq: (get("AC_PREREQ") || { args: [null] }).args[0],
    };
    return info;
  }
  const shq = (s) => "'" + String(s).replace(/'/g, "'\\''") + "'";
  const cname = (s) => s.toUpperCase().replace(/[^A-Z0-9]/g, "_");
  function readAc(ctx) {
    for (const f of ["configure.ac", "configure.in"]) { const t = tryRead(ctx.fs, f); if (t != null) return { file: f, text: t }; }
    return null;
  }
  /* ---- aclocal ---- */
  function aclocalMain(ctx) {
    const r = ctx.getopt({ short: "I:W:", long: { install: "install", force: "force", verbose: "verbose", output: "output:", "system-acdir": "system-acdir:", "print-ac-dir": "print-ac-dir", warnings: "W:" } });
    if (r.error) return ctx.usage(r.error);
    if (r.opts["print-ac-dir"]) { ctx.out("/usr/share/aclocal\n"); return 0; }
    const ac = readAc(ctx);
    if (!ac) { ctx.err("aclocal: error: 'configure.ac' is required\n"); return 1; }
    for (const d of r.lists.I || []) if (!ctx.fs.isDir(d)) { ctx.err("aclocal: error: couldn't open directory '" + d + "': No such file or directory\n"); return 1; }
    const info = acInfo(ac.text);
    if (r.opts.verbose) ctx.err("aclocal: found macro AM_INIT_AUTOMAKE in /usr/share/aclocal-" + AM_VER.replace(/\.\d+$/, "") + "/init.m4: 0\naclocal: running autom4te --language=Autoconf-without-aclocal-m4 --trace=... configure.ac\n");
    const used = ["AM_INIT_AUTOMAKE", "AM_AUTOMAKE_VERSION", "AM_SET_CURRENT_AUTOMAKE_VERSION", "AM_AUX_DIR_EXPAND", "AM_CONDITIONAL", "AM_DEP_TRACK", "AM_MAKE_INCLUDE", "AM_MISSING_PROG", "AM_PROG_INSTALL_SH", "AM_SET_LEADING_DOT", "AM_SILENT_RULES"];
    if (info.cc) used.push("_AM_PROG_CC_C_O", "_AM_DEPENDENCIES");
    if (info.libtool) used.push("LT_INIT");
    let s = "# generated automatically by aclocal " + AM_VER + " -*- Autoconf -*-\n\n# Copyright (C) 1996-2026 Free Software Foundation, Inc.\n\n# This file is free software; the Free Software Foundation\n# gives unlimited permission to copy and/or distribute it,\n# with or without modifications, as long as this notice is preserved.\n\n# This program is distributed in the hope that it will be useful,\n# but WITHOUT ANY WARRANTY, to the extent permitted by law; without\n# even the implied warranty of MERCHANTABILITY or FITNESS FOR A\n# PARTICULAR PURPOSE.\n\nm4_ifndef([AC_CONFIG_MACRO_DIRS], [m4_defun([_AM_CONFIG_MACRO_DIRS], [])m4_defun([AC_CONFIG_MACRO_DIRS], [_AM_CONFIG_MACRO_DIRS($@)])])\nm4_ifndef([AC_AUTOCONF_VERSION],\n  [m4_copy([m4_PACKAGE_VERSION], [AC_AUTOCONF_VERSION])])dnl\n\n";
    if (info.automake || info.libtool) for (const u of used) s += "# " + u + "\n# " + "-".repeat(u.length) + "\nAC_DEFUN([" + u + "], [...])\n\n";
    if (!ctx.fs.isDir("autom4te.cache")) ctx.fs.mkdir("autom4te.cache");
    ctx.fs.write("autom4te.cache/requests", "# autom4te.cache: traces of configure.ac\n");
    writeFile(ctx, r.opts.output || "aclocal.m4", s);
    return 0;
  }
  /* ---- autoconf ---- */
  function autoconfMain(ctx) {
    const r = ctx.getopt({ short: "o:fvdI:B:W:it:", long: { output: "o:", force: "f", verbose: "v", debug: "d", include: "I:", prepend_include: "B:", warnings: "W:", initialization: "i", trace: "t:" } });
    if (r.error) return ctx.usage(r.error);
    const inF = r.rest[0];
    const ac = inF ? { file: inF, text: tryRead(ctx.fs, inF) } : readAc(ctx);
    if (!ac || ac.text == null) { ctx.err("autoconf: error: no input file\n"); return 1; }
    const info = acInfo(ac.text);
    const missing = [];
    const haveAclocal = tryRead(ctx.fs, "aclocal.m4") != null;
    for (const c of info.calls) if (/^(AM_|LT_)/.test(c.name) && !haveAclocal && !missing.some((x) => x.name === c.name)) missing.push(c);
    if (missing.length) {
      for (const c of missing) ctx.err(ac.file + ":" + c.line + ": error: possibly undefined macro: " + c.name + "\n      If this token and others are legitimate, please use m4_pattern_allow.\n      See the Autoconf documentation.\n");
      return 1;
    }
    if (!info.calls.some((c) => c.name === "AC_INIT")) { ctx.err(ac.file + ":1: error: AC_INIT should be called before any other macro\n"); }
    if (!info.output) ctx.err(ac.file + ": warning: AC_OUTPUT was never used\n");
    const text = genConfigure(info, ctx);
    const out = r.opts.o || "configure";
    if (out === "-") ctx.out(text);
    else { writeFile(ctx, out, text); ctx.fs.chmod(out, 0o755 & ~ctx.fs.umask); }
    if (!ctx.fs.isDir("autom4te.cache")) ctx.fs.mkdir("autom4te.cache");
    return 0;
  }
  function autoheaderMain(ctx) {
    const r = ctx.getopt({ short: "fvdI:W:", long: { force: "f", verbose: "v", debug: "d", include: "I:", warnings: "W:" } });
    if (r.error) return ctx.usage(r.error);
    const ac = readAc(ctx);
    if (!ac) { ctx.err("autoheader: error: no input file\n"); return 1; }
    const info = acInfo(ac.text);
    if (!info.headers.length) { ctx.err("autoheader: error: AC_CONFIG_HEADERS not found in " + ac.file + "\n"); return 1; }
    const h = info.headers[0].split(":")[0];
    writeFile(ctx, h + ".in", genConfigHin(info));
    return 0;
  }
  function configDefs(info) {
    const defs = [];
    const add = (name, desc, value) => { if (!defs.some((d) => d.name === name)) defs.push({ name, desc, value }); };
    for (const hdr of info.checkHeaders) add("HAVE_" + cname(hdr), "Define to 1 if you have the <" + hdr + "> header file.", "1");
    for (const f of info.checkFuncs) add("HAVE_" + cname(f), "Define to 1 if you have the '" + f + "' function.", "1");
    for (const l of info.checkLibs) add("HAVE_LIB" + cname(l.lib), "Define to 1 if you have the '" + l.lib + "' library (-l" + l.lib + ").", "1");
    if (info.cc && (info.checkHeaders.length || info.checkFuncs.length)) { for (const h of ["inttypes.h", "stdint.h", "stdio.h", "stdlib.h", "string.h", "strings.h", "sys/stat.h", "sys/types.h", "unistd.h"]) add("HAVE_" + cname(h), "Define to 1 if you have the <" + h + "> header file.", "1"); add("STDC_HEADERS", "Define to 1 if all of the C89 standard headers exist (not just the ones\n   required in a freestanding environment). This macro is provided for\n   backward compatibility; new code need not use it.", "1"); }
    for (const d of info.defines) add(d.name, d.desc || "", d.value);
    if (info.automake) add("PACKAGE", "Name of package", '"' + info.tarname + '"');
    add("PACKAGE_BUGREPORT", "Define to the address where bug reports for this package should be sent.", '"' + info.bugs + '"');
    add("PACKAGE_NAME", "Define to the full name of this package.", '"' + info.name + '"');
    add("PACKAGE_STRING", "Define to the full name and version of this package.", '"' + info.name + " " + info.version + '"');
    add("PACKAGE_TARNAME", "Define to the one symbol short name of this package.", '"' + info.tarname + '"');
    add("PACKAGE_URL", "Define to the home page for this package.", '"' + info.url + '"');
    add("PACKAGE_VERSION", "Define to the version of this package.", '"' + info.version + '"');
    if (info.automake) add("VERSION", "Version number of package", '"' + info.version + '"');
    return defs.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  }
  function genConfigHin(info) {
    let s = "/* config.h.in.  Generated from configure.ac by autoheader.  */\n";
    for (const d of configDefs(info)) s += "\n/* " + d.desc + " */\n#undef " + d.name + "\n";
    return s;
  }
  function genConfigure(info, ctx) {
    const pn = info.name || "", pv = info.version || "";
    const L = [];
    const P = (s) => L.push(s);
    P("#! /bin/sh");
    P("# Guess values for system-dependent variables and create Makefiles.");
    P("# Generated by GNU Autoconf " + AC_VER + (pn ? " for " + pn + " " + pv : "") + ".");
    P("#");
    if (info.bugs) { P("# Report bugs to <" + info.bugs + ">."); P("#"); }
    P("#");
    P("# Copyright (C) 1992-1996, 1998-2017, 2020-2026 Free Software Foundation,");
    P("# Inc.");
    P("#");
    P("#");
    P("# This configure script is free software; the Free Software Foundation");
    P("# gives unlimited permission to copy, distribute and modify it.");
    P("#");
    P("# (Carino Learn sandbox: a shortened configure script that does the same");
    P("# job as the real one: check the system, then write config.status and run it.)");
    P("");
    P("PACKAGE_NAME=" + shq(pn)); P("PACKAGE_TARNAME=" + shq(info.tarname)); P("PACKAGE_VERSION=" + shq(pv));
    P("PACKAGE_STRING=" + shq(pn + " " + pv)); P("PACKAGE_BUGREPORT=" + shq(info.bugs)); P("PACKAGE_URL=" + shq(info.url));
    P("prefix=/usr/local");
    P("exec_prefix='${prefix}'");
    P("srcdir=.");
    P("ac_cfg_args=");
    P("ac_defs=");
    const enables = info.enables.map((e) => e.name);
    P("for ac_option");
    P("do");
    P("  ac_cfg_args=\"$ac_cfg_args '$ac_option'\"");
    P("  case $ac_option in");
    P("  --prefix=*) prefix=${ac_option#*=} ;;");
    P("  --exec-prefix=*) exec_prefix=${ac_option#*=} ;;");
    P("  --bindir=*|--libdir=*|--includedir=*|--datadir=*|--mandir=*|--sysconfdir=*|--localstatedir=*|--host=*|--build=*|--srcdir=*) ;;");
    P("  --disable-dependency-tracking|--enable-dependency-tracking|--enable-silent-rules|--disable-silent-rules|--disable-option-checking|-q|--quiet|--silent|-C|--cache-file=*) ;;");
    for (const e of enables) {
      const v = "enable_" + e.replace(/-/g, "_");
      P("  --enable-" + e + ") " + v + "=yes ;;"); P("  --enable-" + e + "=*) " + v + "=${ac_option#*=} ;;"); P("  --disable-" + e + ") " + v + "=no ;;");
    }
    for (const w of info.withs) { const v = "with_" + w.name.replace(/-/g, "_"); P("  --with-" + w.name + ") " + v + "=yes ;;"); P("  --with-" + w.name + "=*) " + v + "=${ac_option#*=} ;;"); P("  --without-" + w.name + ") " + v + "=no ;;"); }
    P("  -h|--help|--help=*)");
    P("    cat <<_ACEOF");
    P("'configure' configures " + pn + " " + pv + " to adapt to many kinds of systems.");
    P("");
    P("Usage: ./configure [OPTION]... [VAR=VALUE]...");
    P("");
    P("To assign environment variables (e.g., CC, CFLAGS...), specify them as");
    P("VAR=VALUE.  See below for descriptions of some of the useful variables.");
    P("");
    P("Defaults for the options are specified in brackets.");
    P("");
    P("Configuration:");
    P("  -h, --help              display this help and exit");
    P("  -V, --version           display version information and exit");
    P("  -q, --quiet, --silent   do not print \\`checking ...' messages");
    P("");
    P("Installation directories:");
    P("  --prefix=PREFIX         install architecture-independent files in PREFIX");
    P("                          [/usr/local]");
    P("  --exec-prefix=EPREFIX   install architecture-dependent files in EPREFIX");
    P("                          [PREFIX]");
    if (enables.length || info.automake) {
      P(""); P("Optional Features:");
      P("  --disable-option-checking  ignore unrecognized --enable/--with options");
      P("  --disable-FEATURE       do not include FEATURE (same as --enable-FEATURE=no)");
      P("  --enable-FEATURE[=ARG]  include FEATURE [ARG=yes]");
      if (info.automake) { P("  --enable-silent-rules   less verbose build output (undo: \"make V=1\")"); P("  --disable-silent-rules  verbose build output (undo: \"make V=0\")"); P("  --enable-dependency-tracking"); P("                          do not reject slow dependency extractors"); P("  --disable-dependency-tracking"); P("                          speeds up one-time build"); }
      for (const e of info.enables) P("  " + (e.help.replace(/^AS_HELP_STRING\(\[?|\]?\)$/g, "").replace(/\],\s*\[/, "  ") || "--enable-" + e.name));
    }
    if (info.cc) {
      P(""); P("Some influential environment variables:");
      P("  CC          C compiler command"); P("  CFLAGS      C compiler flags");
      P("  LDFLAGS     linker flags, e.g. -L<lib dir> if you have libraries in a"); P("              nonstandard directory <lib dir>");
      P("  LIBS        libraries to pass to the linker, e.g. -l<library>");
      P("  CPPFLAGS    (Objective) C/C++ preprocessor flags, e.g. -I<include dir> if"); P("              you have headers in a nonstandard directory <include dir>");
    }
    P("");
    P("Use these variables to override the choices made by \\`configure' or to help");
    P("it to find libraries and programs with nonstandard names/locations.");
    P("");
    if (info.bugs) P("Report bugs to <" + info.bugs + ">.");
    if (info.url) P(pn + " home page: <" + info.url + ">.");
    P("_ACEOF");
    P("    exit 0 ;;");
    P("  -V|--version)");
    P("    echo " + shq(pn + " configure " + pv));
    P("    echo 'generated by GNU Autoconf " + AC_VER + "'");
    P("    echo");
    P("    echo 'Copyright (C) 2026 Free Software Foundation, Inc.'");
    P("    echo 'This configure script is free software; the Free Software Foundation'");
    P("    echo 'gives unlimited permission to copy, distribute and modify it.'");
    P("    exit 0 ;;");
    P("  *=*) ac_var=${ac_option%%=*}; ac_val=${ac_option#*=}; eval \"$ac_var=\\$ac_val\"; export $ac_var ;;");
    P("  -*) echo \"configure: error: unrecognized option: \\`$ac_option'\" >&2");
    P("      echo \"Try \\`./configure --help' for more information\" >&2; exit 1 ;;");
    P("  *) ;;");
    P("  esac");
    P("done");
    P("test -n \"$exec_prefix\" || exec_prefix='${prefix}'");
    P("ac_cat () { while IFS= read -r ac_l || test -n \"$ac_l\"; do printf '%s\\n' \"$ac_l\"; done; }");
    P("ac_cat > config.log <<_ACEOF");
    P("This file contains any messages produced by compilers while");
    P("running configure, to aid debugging if configure makes a mistake.");
    P("");
    P("It was created by " + pn + " configure " + pv + ", which was");
    P("generated by GNU Autoconf " + AC_VER + ".  Invocation command line was");
    P("");
    P("  \\$ ./configure$ac_cfg_args");
    P("");
    P("## --------- ##");
    P("## Platform. ##");
    P("## --------- ##");
    P("");
    P("hostname = gnu");
    P("uname -m = x86_64");
    P("uname -s = Linux");
    P("");
    P("_ACEOF");
    P("ac_msg () { printf '%s' \"checking $1... \"; echo \"configure: checking $1\" >> config.log; }");
    P("ac_res () { echo \"$1\"; echo \"configure: result: $1\" >> config.log; }");
    P("ac_error () { echo \"configure: error: $1\" >&2; echo \"configure: error: $1\" >> config.log; exit 1; }");
    if (info.srcdir) { P("if test ! -f " + shq(info.srcdir) + "; then"); P("  ac_error \"cannot find sources (" + info.srcdir + ") in . or ..\""); P("fi"); }
    if (info.automake) {
      P("ac_msg 'for a BSD-compatible install'; ac_res '/usr/bin/install -c'");
      P("ac_msg 'whether sleep supports fractional seconds'; ac_res yes");
      P("ac_msg 'filesystem timestamp resolution'; ac_res 0.01");
      P("ac_msg 'whether build environment is sane'; ac_res yes");
      P("ac_msg 'for a race-free mkdir -p'; ac_res '/usr/bin/mkdir -p'");
      P("ac_msg 'for gawk'; if command -v gawk >/dev/null 2>&1; then ac_res gawk; AWK=gawk; else ac_res no; AWK=awk; fi");
      P("ac_msg 'whether make sets $(MAKE)'; ac_res yes");
      P("ac_msg 'whether make supports nested variables'; ac_res yes");
      P("ac_msg 'xargs -n works'; ac_res yes");
      P("ac_msg \"whether UID '" + ctx.user.uid + "' is supported by ustar format\"; ac_res yes");
      P("ac_msg \"whether GID '" + ctx.user.gid + "' is supported by ustar format\"; ac_res yes");
      P("ac_msg 'how to create a ustar tar archive'; ac_res gnutar");
    }
    if (info.cc) {
      P("ac_msg 'for gcc'");
      P("if test -n \"$CC\"; then ac_res \"$CC\"; elif command -v gcc >/dev/null 2>&1; then CC=gcc; ac_res gcc; else ac_res no; ac_msg 'for cc'; if command -v cc >/dev/null 2>&1; then CC=cc; ac_res cc; else ac_res no; ac_error \"in '$PWD':\nconfigure: error: no acceptable C compiler found in \\$PATH\nSee 'config.log' for more details\"; fi; fi");
      P("ac_msg 'whether the C compiler works'");
      P("printf 'int\\nmain (void)\\n{\\n\\n  ;\\n  return 0;\\n}\\n' > conftest.c");
      P("if $CC $CFLAGS $CPPFLAGS conftest.c -o conftest $LDFLAGS $LIBS >> config.log 2>&1; then ac_res yes; else ac_res no; rm -f conftest conftest.c; ac_error \"in '$PWD':\nconfigure: error: C compiler cannot create executables\nSee 'config.log' for more details\"; fi");
      P("ac_msg 'for C compiler default output file name'; ac_res a.out");
      P("ac_msg 'for suffix of executables'; ac_res ''");
      P("ac_msg 'whether we are cross compiling'; ac_res no");
      P("ac_msg 'for suffix of object files'; ac_res o");
      P("ac_msg 'whether the compiler supports GNU C'; ac_res yes");
      P("ac_msg \"whether $CC accepts -g\"; ac_res yes");
      P("ac_msg \"for $CC option to enable C23 features\"; ac_res 'none needed'");
      P("rm -f conftest conftest.c");
      P("test -n \"$CFLAGS\" || CFLAGS='-g -O2'");
      if (info.automake) {
        P("ac_msg \"whether $CC understands -c and -o together\"; ac_res yes");
        P("ac_msg 'whether make supports the include directive'; ac_res 'yes (GNU style)'");
        P("ac_msg \"dependency style of $CC\"; ac_res gcc3");
      }
    }
    if (info.cxx) { P("ac_msg 'for g++'; if command -v g++ >/dev/null 2>&1; then CXX=g++; ac_res g++; else ac_res no; CXX=g++; fi"); P("ac_msg 'whether the compiler supports GNU C++'; ac_res yes"); P("ac_msg \"whether $CXX accepts -g\"; ac_res yes"); P("test -n \"$CXXFLAGS\" || CXXFLAGS='-g -O2'"); }
    if (info.ranlib || info.libtool) P("ac_msg 'for ranlib'; ac_res ranlib; RANLIB=ranlib");
    if (info.ar) P("ac_msg 'for ar'; ac_res ar; AR=ar; ac_msg 'the archiver (ar) interface'; ac_res ar");
    if (info.libtool) {
      P("ac_msg 'build system type'; ac_res x86_64-pc-linux-gnu");
      P("ac_msg 'host system type'; ac_res x86_64-pc-linux-gnu");
      P("ac_msg 'how to print strings'; ac_res printf");
      P("ac_msg 'for a sed that does not truncate output'; ac_res /usr/bin/sed");
      P("ac_msg 'for ld used by gcc'; ac_res /usr/bin/ld");
      P("ac_msg 'if the linker (/usr/bin/ld) is GNU ld'; ac_res yes");
      P("ac_msg 'whether the shell understands some XSI constructs'; ac_res yes");
      P("ac_msg 'for objdir'; ac_res .libs");
      P("ac_msg 'if gcc supports -fno-rtti -fno-exceptions'; ac_res no");
      P("ac_msg 'for gcc option to produce PIC'; ac_res '-fPIC -DPIC'");
      P("ac_msg 'whether -lc should be explicitly linked in'; ac_res no");
      P("ac_msg 'dynamic linker characteristics'; ac_res 'GNU/Linux ld.so'");
      P("ac_msg 'whether to build shared libraries'; ac_res yes");
      P("ac_msg 'whether to build static libraries'; ac_res yes");
    }
    const defLines = [];
    if (info.checkHeaders.length || info.checkFuncs.length) for (const h of ["stdio.h", "stdlib.h", "string.h", "inttypes.h", "stdint.h", "strings.h", "sys/stat.h", "sys/types.h", "unistd.h"]) { P("ac_msg 'for " + h + "'; if test -f /usr/include/" + h + "; then ac_res yes; ac_defs=\"$ac_defs HAVE_" + cname(h) + "=1\"; else ac_res no; fi"); }
    if (info.checkHeaders.length || info.checkFuncs.length) P("ac_defs=\"$ac_defs STDC_HEADERS=1\"");
    for (const h of info.checkHeaders) P("ac_msg 'for " + h + "'; if test -f /usr/include/" + h + "; then ac_res yes; ac_defs=\"$ac_defs HAVE_" + cname(h) + "=1\"; else ac_res no; fi");
    for (const f of info.checkFuncs) P("ac_msg 'for " + f + "'; ac_res " + (LIBC[f] || /^(fork|pipe|setenv|unsetenv|getline|stat|lstat|mmap|alarm)$/.test(f) ? "yes; ac_defs=\"$ac_defs HAVE_" + cname(f) + "=1\"" : "no"));
    for (const l of info.checkLibs) P("ac_msg 'for " + l.fn + " in -l" + l.lib + "'; if test -f /usr/lib64/lib" + l.lib + ".so || test -f /usr/lib64/lib" + l.lib + ".a || test " + l.lib + " = m || test " + l.lib + " = pthread; then ac_res yes; LIBS=\"-l" + l.lib + " $LIBS\"; ac_defs=\"$ac_defs HAVE_LIB" + cname(l.lib) + "=1\"; else ac_res no; fi");
    for (const sl of info.searchLibs) P("ac_msg 'for library containing " + sl.fn + "'; ac_res " + (LIBC[sl.fn] && !LIBM.has(sl.fn) ? "'none required'" : sl.libs.includes("m") && LIBM.has(sl.fn) ? "-lm; LIBS=\"-lm $LIBS\"" : "no"));
    for (const e of info.enables) { const v = "enable_" + e.name.replace(/-/g, "_"); void v; }
    for (const pk of info.pkg) P("ac_msg 'for " + (pk.args[1] || pk.args[0]) + "'; ac_res no; ac_error \"Package requirements (" + (pk.args[1] || "") + ") were not met:\n\nNo package '" + (pk.args[1] || "").split(/\s/)[0] + "' found\"");
    void defLines;
    if (info.automake) P("ac_msg 'that generated files are newer than configure'; ac_res done");
    // config.status
    const files = info.files.slice();
    const headers = info.headers.map((h) => h.split(":")[0]);
    const defs = configDefs(info);
    const subst = { PACKAGE: info.tarname, VERSION: pv, PACKAGE_NAME: pn, PACKAGE_TARNAME: info.tarname, PACKAGE_VERSION: pv, PACKAGE_STRING: pn + " " + pv, PACKAGE_BUGREPORT: info.bugs, PACKAGE_URL: info.url };
    P("echo 'configure: creating ./config.status'");
    P("ac_cat > config.status <<_ACEOF");
    P("#! /bin/sh");
    P("# Generated by configure.");
    P("# Run this file to recreate the current configuration.");
    P("# Compiler output produced by configure, useful for debugging");
    P("# configure, is in config.log if it exists.");
    P("");
    P("CC='$CC'");
    P("CFLAGS='$CFLAGS'");
    P("CPPFLAGS='$CPPFLAGS'");
    P("LDFLAGS='$LDFLAGS'");
    P("LIBS='$LIBS'");
    P("CXX='$CXX'");
    P("CXXFLAGS='$CXXFLAGS'");
    P("prefix='$prefix'");
    P("exec_prefix='$exec_prefix'");
    P("ac_defs='$ac_defs'");
    P("AWK='$AWK'");
    P("_ACEOF");
    P("ac_cat >> config.status <<'_ACEOF'");
    P("ac_cat () { while IFS= read -r ac_l || test -n \"$ac_l\"; do printf '%s\\n' \"$ac_l\"; done; }");
    const vars = Object.assign({ CC: "$CC", CFLAGS: "$CFLAGS", CPPFLAGS: "$CPPFLAGS", LDFLAGS: "$LDFLAGS", LIBS: "$LIBS", CXX: "$CXX", CXXFLAGS: "$CXXFLAGS", prefix: "$prefix", exec_prefix: "$exec_prefix", bindir: "${exec_prefix}/bin", libdir: "${exec_prefix}/lib64", includedir: "${prefix}/include", datarootdir: "${prefix}/share", datadir: "${datarootdir}", mandir: "${datarootdir}/man", infodir: "${datarootdir}/info", docdir: "${datarootdir}/doc/${PACKAGE_TARNAME}", localedir: "${datarootdir}/locale", sysconfdir: "${prefix}/etc", DEFS: "-DHAVE_CONFIG_H", INSTALL: "/usr/bin/install -c", INSTALL_PROGRAM: "${INSTALL}", INSTALL_DATA: "${INSTALL} -m 644", INSTALL_SCRIPT: "${INSTALL}", MKDIR_P: "/usr/bin/mkdir -p", AWK: "$AWK", SET_MAKE: "", srcdir: ".", top_srcdir: ".", top_builddir: ".", abs_srcdir: "$PWD", abs_builddir: "$PWD", RANLIB: "ranlib", AR: "ar", EXEEXT: "", OBJEXT: "o", DEPDIR: ".deps", am__include: "include", am__quote: "", AMDEP_TRUE: "", AMDEP_FALSE: "#", am__fastdepCC_TRUE: "", am__fastdepCC_FALSE: "#", CCDEPMODE: "depmode=gcc3", configure_input: "Makefile.  Generated from Makefile.in by configure.", SHELL: "/bin/sh", ACLOCAL: "aclocal-1.18", AUTOCONF: "autoconf", AUTOMAKE: "automake-1.18", AUTOHEADER: "autoheader", MAKEINFO: "makeinfo", host: "x86_64-pc-linux-gnu", build: "x86_64-pc-linux-gnu", LIBTOOL: "$(SHELL) $(top_builddir)/libtool", am__isrc: "", CYGPATH_W: "echo", V: "" }, subst);
    for (const s2 of info.substs) if (s2.name) vars[s2.name] = s2.value != null ? s2.value : "$" + s2.name;
    if (!headers.length) {
      // no AC_CONFIG_HEADERS: every definition goes on the compiler command line, as -DNAME=value
      const dq = (v) => String(v).replace(/[\\"' $`]/g, (c) => "\\" + c);
      const fixed = [["PACKAGE_NAME", '"' + info.name + '"'], ["PACKAGE_TARNAME", '"' + info.tarname + '"'], ["PACKAGE_VERSION", '"' + info.version + '"'], ["PACKAGE_STRING", '"' + info.name + " " + info.version + '"'], ["PACKAGE_BUGREPORT", '"' + info.bugs + '"'], ["PACKAGE_URL", '"' + info.url + '"']]
        .concat(info.automake ? [["PACKAGE", '"' + info.tarname + '"'], ["VERSION", '"' + info.version + '"']] : [], info.defines.map((d) => [d.name, d.value]));
      P("ac_DEFS=" + shq(fixed.map(([n, v]) => "-D" + n + "=" + dq(v)).join(" ")));
      P("for ac_d in $ac_defs; do ac_DEFS=\"$ac_DEFS -D$ac_d\"; done");
      vars.DEFS = "$ac_DEFS";
    }
    for (const [k, v] of Object.entries(vars)) P("ac_v_" + canon(k) + "=" + (/^\$[A-Za-z_]+$/.test(v) ? "\"" + v + "\"" : shq(v)));
    P("subst () {");
    P("  while IFS= read -r ac_line || test -n \"$ac_line\"; do");
    // (prefix + value + suffix rather than ${ac_line//@K@/$v}: a value such as ${INSTALL} must
    // reach the Makefile unchanged)
    for (const [k, v] of Object.entries(vars)) P("    while case $ac_line in *@" + k + "@*) true ;; *) false ;; esac; do ac_line=${ac_line%%@" + k + "@*}$ac_v_" + canon(k) + "${ac_line#*@" + k + "@}; done");
    P("    printf '%s\\n' \"$ac_line\"");
    P("  done");
    P("}");
    P("for ac_f in " + files.map((f) => f.split(":")[0]).join(" ") + "; do");
    P("  ac_in=$ac_f.in");
    P("  if test ! -f \"$ac_in\"; then echo \"config.status: error: cannot find input file: '$ac_in'\" >&2; exit 1; fi");
    P("  echo \"config.status: creating $ac_f\"");
    P("  case $ac_f in */*) mkdir -p \"${ac_f%/*}\" ;; esac");
    P("  subst < \"$ac_in\" > \"$ac_f\"");
    P("done");
    for (const h of headers) {
      P("echo 'config.status: creating " + h + "'");
      P("if test ! -f " + h + ".in; then echo \"config.status: error: cannot find input file: '" + h + ".in'\" >&2; exit 1; fi");
      P("{");
      P("  echo '/* " + h + ".  Generated from " + h + ".in by configure.  */'");
      P("  while IFS= read -r ac_line || test -n \"$ac_line\"; do");
      P("    case $ac_line in");
      for (const d of defs) {
        if (/^HAVE_|^STDC_HEADERS$/.test(d.name) && !info.defines.some((x) => x.name === d.name)) P("      '#undef " + d.name + "') case \" $ac_defs \" in *' " + d.name + "=1 '*) echo '#define " + d.name + " 1' ;; *) echo '/* #undef " + d.name + " */' ;; esac ;;");
        else P("      '#undef " + d.name + "') echo " + shq("#define " + d.name + " " + d.value) + " ;;");
      }
      P("      '#undef '*) echo \"/* $ac_line */\" ;;");
      P("      *) printf '%s\\n' \"$ac_line\" ;;");
      P("    esac");
      P("  done < " + h + ".in");
      P("} > " + h + ".tmp");
      P("ac_cat < " + h + ".tmp > " + h + "; rm -f " + h + ".tmp");
      if (info.automake) P("echo timestamp for " + h + " > stamp-h1");
    }
    if (info.automake && info.cc) {
      P("echo 'config.status: executing depfiles commands'");
      P("for ac_mf in " + files.filter((f) => /Makefile$/.test(f.split(":")[0])).map((f) => f.split(":")[0]).join(" ") + "; do");
      P("  ac_dir=.; case $ac_mf in */*) ac_dir=${ac_mf%/*} ;; esac");
      P("  while IFS= read -r ac_line; do case $ac_line in include*'$(DEPDIR)/'*.Po*) ac_dep=${ac_line#*'$(DEPDIR)/'}; ac_dep=${ac_dep%%.Po*}.Po; test -d \"$ac_dir/.deps\" || mkdir -p \"$ac_dir/.deps\"; test -f \"$ac_dir/.deps/$ac_dep\" || echo '# dummy' > \"$ac_dir/.deps/$ac_dep\" ;; esac; done < \"$ac_mf\"");
      P("done");
    }
    if (info.libtool) { P("echo 'config.status: executing libtool commands'"); P("printf '#! /bin/sh\\n# libtool - Provide generalized library-building support services.\\n# Generated automatically by config.status (" + info.tarname + ") " + pv + "\\nexec libtool \"$@\"\\n' > libtool; chmod +x libtool"); }
    P("_ACEOF");
    P("chmod +x config.status 2>/dev/null");
    P("/bin/sh ./config.status || exit 1");
    void ctx;
    return L.join("\n") + "\n";
  }

  /* ---- automake ---- */
  function amParse(text) {
    const vars = new Map(), order = [];
    const extra = [];
    const lines = text.replace(/\\\n/g, " ").split("\n");
    let inRule = false;
    for (const l of lines) {
      if (/^\t/.test(l)) { if (inRule) extra.push(l); continue; }
      const t = l.replace(/#.*$/, "");
      const m = /^\s*([A-Za-z_][\w.]*)\s*(\+?=|:=)\s*(.*)$/.exec(t);
      if (m) { inRule = false; const v = m[3].trim(); if (m[2] === "+=" && vars.has(m[1])) vars.set(m[1], vars.get(m[1]) + " " + v); else { vars.set(m[1], v); order.push(m[1]); } continue; }
      if (/^[^\s#][^=]*:/.test(t)) { inRule = true; extra.push(l); continue; }
      if (!t.trim()) { if (inRule) extra.push(""); inRule = false; }
    }
    return { vars, order, extra };
  }
  const canon = (s) => s.replace(/[^A-Za-z0-9_@]/g, "_");
  function genMakefileIn(am, info, dir) {
    const v = am.vars;
    const get = (k) => v.get(k) || "";
    const progs = [];
    for (const k of ["bin_PROGRAMS", "sbin_PROGRAMS", "noinst_PROGRAMS", "check_PROGRAMS", "libexec_PROGRAMS"]) for (const p of get(k).split(/\s+/).filter(Boolean)) progs.push({ name: p, where: k.replace(/_PROGRAMS$/, "") });
    const libs = [];
    for (const k of ["lib_LIBRARIES", "noinst_LIBRARIES", "lib_LTLIBRARIES", "noinst_LTLIBRARIES"]) for (const p of get(k).split(/\s+/).filter(Boolean)) libs.push({ name: p, where: k.replace(/_(LT)?LIBRARIES$/, ""), lt: /LT/.test(k) });
    const subdirs = get("SUBDIRS").split(/\s+/).filter(Boolean);
    const L = [];
    const P = (s) => L.push(s);
    P("# Makefile.in generated by automake " + AM_VER + " from Makefile.am.");
    P("# @configure_input@");
    P("");
    P("# Copyright (C) 1994-2026 Free Software Foundation, Inc.");
    P("");
    P("# This Makefile.in is free software; the Free Software Foundation");
    P("# gives unlimited permission to copy and/or distribute it,");
    P("# with or without modifications, as long as this notice is preserved.");
    P("");
    P("# This program is distributed in the hope that it will be useful,");
    P("# but WITHOUT ANY WARRANTY, to the extent permitted by law; without");
    P("# even the implied warranty of MERCHANTABILITY or FITNESS FOR A");
    P("# PARTICULAR PURPOSE.");
    P("");
    P("@SET_MAKE@");
    P("");
    P("# (Carino Learn sandbox: a shortened Makefile.in with the same targets as");
    P("# the real one: all, install, uninstall, clean, distclean, check, dist.)");
    P("");
    P("srcdir = @srcdir@");
    P("top_srcdir = @top_srcdir@");
    P("top_builddir = @top_builddir@");
    P("prefix = @prefix@");
    P("exec_prefix = @exec_prefix@");
    P("bindir = @bindir@");
    P("libdir = @libdir@");
    P("includedir = @includedir@");
    P("datarootdir = @datarootdir@");
    P("datadir = @datadir@");
    P("docdir = @docdir@");
    P("mandir = @mandir@");
    P("infodir = @infodir@");
    P("PACKAGE = @PACKAGE@");
    P("VERSION = @VERSION@");
    P("PACKAGE_STRING = @PACKAGE_STRING@");
    P("CC = @CC@");
    P("CFLAGS = @CFLAGS@");
    P("CPPFLAGS = @CPPFLAGS@");
    P("LDFLAGS = @LDFLAGS@");
    P("LIBS = @LIBS@");
    P("DEFS = @DEFS@");
    P("DEPDIR = @DEPDIR@");
    P("INSTALL = @INSTALL@");
    P("INSTALL_PROGRAM = @INSTALL_PROGRAM@");
    P("INSTALL_DATA = @INSTALL_DATA@");
    P("MKDIR_P = @MKDIR_P@");
    P("RANLIB = @RANLIB@");
    P("AR = ar");
    P("ARFLAGS = cr");
    P("DEFAULT_INCLUDES = -I." + (dir !== "." ? " -I$(top_builddir)" : ""));
    for (const k of am.order) if (!/(_SOURCES|_PROGRAMS|_LIBRARIES|SUBDIRS)$/.test(k)) P(k + " = " + get(k));
    P("distdir = $(PACKAGE)-$(VERSION)");
    const headers = info.headers.map((h) => h.split(":")[0]);
    const objsOf = (n) => { const srcs = (get(canon(n) + "_SOURCES") || n.replace(/\.(a|la)$/, "") + ".c").split(/\s+/).filter((x) => /\.(c|cc|cpp)$/.test(x)); return { srcs, objs: srcs.map((s) => s.replace(/\.(c|cc|cpp)$/, (libs.some((l) => l.lt && l.name === n) ? ".lo" : ".o"))) }; };
    const allTargets = progs.filter((p) => p.where !== "check").map((p) => p.name).concat(libs.map((l) => l.name));
    const allObjs = [];
    P("");
    // automake: "all" only re-runs make when it must first build config.h
    if (headers.length && dir === ".") { P("all: " + headers.join(" ")); P("\t$(MAKE) $(AM_MAKEFLAGS) all-" + (subdirs.length ? "recursive" : "am")); }
    else P("all: all-" + (subdirs.length ? "recursive" : "am"));
    P("");
    P("all-am: Makefile " + allTargets.join(" "));
    if (subdirs.length) { P(""); P("all-recursive:"); P("\t@for subdir in " + subdirs.join(" ") + "; do \\"); P("\t  if test \"$$subdir\" = .; then $(MAKE) $(AM_MAKEFLAGS) all-am || exit 1; else (cd $$subdir && $(MAKE) $(AM_MAKEFLAGS) all) || exit 1; fi; \\"); P("\tdone"); }
    for (const p of progs) {
      const { srcs, objs } = objsOf(p.name);
      allObjs.push(...srcs.map((s) => ({ src: s })));
      const ld = get(canon(p.name) + "_LDADD") || get("LDADD");
      P("");
      P(p.name + ": " + objs.join(" ") + " $(" + canon(p.name) + "_DEPENDENCIES)");
      P("\t@rm -f " + p.name);
      P("\t$(CC) " + (get(canon(p.name) + "_CFLAGS") ? "$(" + canon(p.name) + "_CFLAGS) " : "") + "$(AM_CFLAGS) $(CFLAGS) $(AM_LDFLAGS) $(LDFLAGS) -o $@ " + objs.join(" ") + " " + ld + " $(LIBS)");
    }
    for (const l of libs) {
      const { srcs, objs } = objsOf(l.name);
      allObjs.push(...srcs.map((s) => ({ src: s, lt: l.lt })));
      P("");
      P(l.name + ": " + objs.join(" ") + " $(" + canon(l.name) + "_DEPENDENCIES)");
      if (l.lt) { P("\tlibtool --mode=link $(CC) $(AM_CFLAGS) $(CFLAGS) $(LDFLAGS) -o $@ -rpath $(libdir) " + objs.join(" ") + " $(LIBS)"); }
      else { P("\t-rm -f " + l.name); P("\t$(AR) $(ARFLAGS) " + l.name + " " + objs.join(" ")); P("\t$(RANLIB) " + l.name); }
    }
    for (const o of allObjs) {
      const base = o.src.replace(/\.(c|cc|cpp)$/, "");
      P("");
      if (o.lt) { P(base + ".lo: " + o.src); P("\tlibtool --mode=compile $(CC) $(DEFS) $(DEFAULT_INCLUDES) $(AM_CPPFLAGS) $(CPPFLAGS) $(AM_CFLAGS) $(CFLAGS) -c -o $@ " + o.src); continue; }
      P(base + ".o: " + o.src);
      P("\t$(CC) $(DEFS) $(DEFAULT_INCLUDES) $(INCLUDES) $(AM_CPPFLAGS) $(CPPFLAGS) $(AM_CFLAGS) $(CFLAGS) -MT $@ -MD -MP -MF $(DEPDIR)/" + base + ".Tpo -c -o $@ $<");
      P("\tmv -f $(DEPDIR)/" + base + ".Tpo $(DEPDIR)/" + base + ".Po");
    }
    if (headers.length && dir === ".") {
      for (const h of headers) { P(""); P(h + ": stamp-h1"); P("\t@test -f $@ || rm -f stamp-h1"); P("\t@test -f $@ || $(MAKE) $(AM_MAKEFLAGS) stamp-h1"); P(""); P("stamp-h1: $(srcdir)/" + h + ".in $(top_builddir)/config.status"); P("\t@rm -f stamp-h1"); P("\tcd $(top_builddir) && $(SHELL) ./config.status " + h); }
    }
    P("");
    P("Makefile: $(srcdir)/Makefile.in $(top_builddir)/config.status");
    P("\tcd $(top_builddir) && $(SHELL) ./config.status");
    // install
    const binProgs = progs.filter((p) => p.where === "bin" || p.where === "sbin");
    const instLibs = libs.filter((l) => l.where === "lib");
    P("");
    P("install: all");
    P("\t$(MAKE) $(AM_MAKEFLAGS) install-am");
    P("");
    P("install-am: all-am");
    if (binProgs.length) { P("\t$(MKDIR_P) '$(DESTDIR)$(bindir)'"); P("\t$(INSTALL_PROGRAM) " + binProgs.map((p) => p.name).join(" ") + " '$(DESTDIR)$(bindir)'"); }
    if (instLibs.length) { P("\t$(MKDIR_P) '$(DESTDIR)$(libdir)'"); P("\t$(INSTALL_DATA) " + instLibs.map((l) => l.name).join(" ") + " '$(DESTDIR)$(libdir)'"); }
    const incl = get("include_HEADERS").split(/\s+/).filter(Boolean);
    if (incl.length) { P("\t$(MKDIR_P) '$(DESTDIR)$(includedir)'"); P("\t$(INSTALL_DATA) " + incl.join(" ") + " '$(DESTDIR)$(includedir)'"); }
    const docs = (get("dist_doc_DATA") + " " + get("doc_DATA")).split(/\s+/).filter(Boolean);
    if (docs.length) { P("\t$(MKDIR_P) '$(DESTDIR)$(docdir)'"); P("\t$(INSTALL_DATA) " + docs.join(" ") + " '$(DESTDIR)$(docdir)'"); }
    const mans = (get("dist_man_MANS") + " " + get("man_MANS")).split(/\s+/).filter(Boolean);
    if (mans.length) { P("\t$(MKDIR_P) '$(DESTDIR)$(mandir)/man1'"); P("\t$(INSTALL_DATA) " + mans.join(" ") + " '$(DESTDIR)$(mandir)/man1'"); }
    if (subdirs.length) P("\t@for subdir in " + subdirs.filter((s) => s !== ".").join(" ") + "; do (cd $$subdir && $(MAKE) $(AM_MAKEFLAGS) install) || exit 1; done");
    P("");
    P("uninstall:");
    for (const p of binProgs) P("\trm -f '$(DESTDIR)$(bindir)/" + p.name + "'");
    for (const l of instLibs) P("\trm -f '$(DESTDIR)$(libdir)/" + l.name + "'");
    // check
    const tests = get("TESTS").split(/\s+/).filter(Boolean);
    const checkProgs = progs.filter((p) => p.where === "check").map((p) => p.name);
    P("");
    P("check: all " + checkProgs.join(" "));
    if (tests.length) {
      P("\t@pass=0; fail=0; for t in " + tests.join(" ") + "; do \\");
      P("\t  if ./$$t > $$t.log 2>&1; then echo \"PASS: $$t\"; pass=$$((pass+1)); else echo \"FAIL: $$t\"; fail=$$((fail+1)); fi; \\");
      P("\tdone; \\");
      P("\techo '============================================================================'; \\");
      P("\techo \"Testsuite summary for $(PACKAGE_STRING)\"; \\");
      P("\techo '============================================================================'; \\");
      P("\techo \"# TOTAL: $$((pass+fail))\"; echo \"# PASS:  $$pass\"; echo '# SKIP:  0'; echo '# XFAIL: 0'; echo \"# FAIL:  $$fail\"; echo '# XPASS: 0'; echo '# ERROR: 0'; \\");
      P("\techo '============================================================================'; \\");
      P("\ttest $$fail -eq 0");
    }
    if (subdirs.length) P("\t@for subdir in " + subdirs.filter((s) => s !== ".").join(" ") + "; do (cd $$subdir && $(MAKE) $(AM_MAKEFLAGS) check) || exit 1; done");
    // clean
    P("");
    P("clean:");
    P("\t-rm -f " + allTargets.concat(checkProgs).join(" ") + " *.o *.lo" + (tests.length ? " *.log" : ""));
    if (libs.some((l) => l.lt)) P("\t-rm -rf .libs");
    if (subdirs.length) P("\t@for subdir in " + subdirs.filter((s) => s !== ".").join(" ") + "; do (cd $$subdir && $(MAKE) $(AM_MAKEFLAGS) clean) || exit 1; done");
    P("");
    P("distclean: clean");
    P("\t-rm -rf $(DEPDIR) Makefile" + (dir === "." ? " config.status config.log " + headers.join(" ") + " stamp-h1" + (info.libtool ? " libtool" : "") : ""));
    if (subdirs.length) P("\t@for subdir in " + subdirs.filter((s) => s !== ".").join(" ") + "; do (cd $$subdir && $(MAKE) $(AM_MAKEFLAGS) distclean) || exit 1; done");
    if (dir === ".") {
      const distFiles = ["Makefile.am", "Makefile.in", "configure", "configure.ac", "aclocal.m4"].concat(headers.map((h) => h + ".in"), ["compile", "depcomp", "install-sh", "missing"], info.libtool ? ["ltmain.sh"] : [], (get("EXTRA_DIST") + " " + docs.join(" ") + " " + get("include_HEADERS") + " " + get("noinst_HEADERS") + " " + mans.join(" ")).split(/\s+/).filter(Boolean), allObjs.map((o) => o.src), ["AUTHORS", "COPYING", "ChangeLog", "INSTALL", "NEWS", "README"].filter((f) => !info.amOpts.includes("foreign")));
      P("");
      P("dist: all");
      P("\t@rm -rf $(distdir)");
      P("\t@$(MKDIR_P) $(distdir)");
      P("\t@for f in " + [...new Set(distFiles)].join(" ") + "; do test -f $$f && cp -p $$f $(distdir)/; done; true");
      for (const sd of subdirs.filter((s) => s !== ".")) P("\t@$(MKDIR_P) $(distdir)/" + sd + " && cp -p " + sd + "/Makefile.am " + sd + "/Makefile.in " + sd + "/*.c " + sd + "/*.h $(distdir)/" + sd + "/ 2>/dev/null; true");
      P("\ttar -czf $(distdir).tar.gz $(distdir)");
      P("\t@rm -rf $(distdir)");
      P("");
      P("distcheck: dist");
      P("\t@echo '==========================================='");
      P("\t@echo \"$(distdir) archives ready for distribution: \"");
      P("\t@echo '$(distdir).tar.gz'");
      P("\t@echo '==========================================='");
    }
    P("");
    P(".PHONY: all all-am install install-am uninstall check clean distclean" + (dir === "." ? " dist distcheck" : "") + (subdirs.length ? " all-recursive" : ""));
    if (am.extra.length) { P(""); P("# rules copied from Makefile.am"); for (const e of am.extra) P(e); }
    if (allObjs.length && !allObjs.every((o) => o.lt)) { P(""); for (const o of allObjs) if (!o.lt) P("@am__include@ @am__quote@./$(DEPDIR)/" + o.src.replace(/\.(c|cc|cpp)$/, "") + ".Po@am__quote@ # am--include-marker"); }
    return L.join("\n") + "\n";
  }
  const AUX_FILES = {
    "install-sh": "#!/bin/sh\n# install - install a program, script, or datafile\n\nscriptversion=2025-06-18.21; # UTC\n\n# This originates from X11R5 (mit/util/scripts/install.sh).\nexec install \"$@\"\n",
    missing: "#! /bin/sh\n# Common wrapper for a few potentially missing GNU and other programs.\n\nscriptversion=2025-06-18.21; # UTC\n\n# Copyright (C) 1996-2026 Free Software Foundation, Inc.\n\"$@\"\n",
    compile: "#! /bin/sh\n# Wrapper for compilers which do not understand '-c -o'.\n\nscriptversion=2025-06-18.21; # UTC\n\n# Copyright (C) 1999-2026 Free Software Foundation, Inc.\nexec \"$@\"\n",
    depcomp: "#! /bin/sh\n# depcomp - compile a program generating dependencies as side-effects\n\nscriptversion=2025-06-18.21; # UTC\n\n# Copyright (C) 1999-2026 Free Software Foundation, Inc.\nexec \"$@\"\n",
    "ltmain.sh": "#! /usr/bin/env sh\n## DO NOT EDIT - This file generated from ./build-aux/ltmain.in\n##               by inline-source v2019-02-19.15\n\n# libtool (GNU libtool) " + LT_VER + "\n# Provide generalized library-building support services.\n",
    "config.guess": "#! /bin/sh\n# Attempt to guess a canonical system name.\necho x86_64-pc-linux-gnu\n",
    "config.sub": "#! /bin/sh\n# Configuration validation subroutine script.\necho \"$1\"\n",
  };
  function automakeMain(ctx) {
    const r = ctx.getopt({ short: "acfvW:", long: { "add-missing": "a", copy: "c", force: "f", "force-missing": "f", verbose: "v", warnings: "W:", foreign: "foreign", gnu: "gnu", gnits: "gnits", "no-force": "no-force", "include-deps": "include-deps" } });
    if (r.error) return ctx.usage(r.error);
    const ac = readAc(ctx);
    if (!ac) { ctx.err("automake: error: 'configure.ac' is required\n"); return 1; }
    const info = acInfo(ac.text);
    if (!info.automake) { ctx.err("automake: error: no proper invocation of AM_INIT_AUTOMAKE was found.\nautomake: You should verify that " + ac.file + " invokes AM_INIT_AUTOMAKE,\nautomake: that aclocal.m4 is present in the top-level directory,\nautomake: and that aclocal.m4 was recently regenerated (using aclocal)\n"); return 1; }
    if (tryRead(ctx.fs, "aclocal.m4") == null) { ctx.err("automake: error: 'aclocal.m4' not found\n"); ctx.err("configure.ac: error: no proper invocation of AM_INIT_AUTOMAKE was found.\nconfigure.ac: You should verify that configure.ac invokes AM_INIT_AUTOMAKE,\nconfigure.ac: that aclocal.m4 is present in the top-level directory,\nconfigure.ac: and that aclocal.m4 was recently regenerated (using aclocal)\n"); return 1; }
    const foreign = info.amOpts.includes("foreign") || r.opts.foreign;
    const amLine = info.calls.find((c) => c.name === "AM_INIT_AUTOMAKE").line;
    const ccLine = (info.calls.find((c) => c.name === "AC_PROG_CC") || { line: amLine }).line;
    const errors = [];
    const aux = [["compile", ccLine, info.cc], ["install-sh", amLine, true], ["missing", amLine, true]];
    if (info.libtool) aux.unshift(["config.guess", (info.calls.find((c) => c.name === "LT_INIT") || { line: amLine }).line, true], ["config.sub", (info.calls.find((c) => c.name === "LT_INIT") || { line: amLine }).line, true]);
    const auxDir = info.auxDir;
    for (const [f, line, need] of aux) {
      if (!need) continue;
      const p = join(auxDir, f);
      if (tryRead(ctx.fs, p) != null) continue;
      if (r.opts.a) { ctx.err(ac.file + ":" + line + ": installing '" + (auxDir === "." ? "./" : auxDir + "/") + f + "'\n"); if (!ctx.fs.isDir(auxDir)) ctx.fs.mkdir(auxDir, { parents: true }); writeFile(ctx, p, AUX_FILES[f]); ctx.fs.chmod(p, 0o755); }
      else errors.push(ac.file + ":" + line + ": error: required file '" + (auxDir === "." ? "./" : auxDir + "/") + f + "' not found\n" + ac.file + ":" + line + ":   'automake --add-missing' can install '" + f + "'");
    }
    const mfs = info.files.map((f) => f.split(":")[0]).filter((f) => /Makefile$/.test(f));
    if (!foreign) {
      for (const f of ["NEWS", "README", "AUTHORS", "ChangeLog"]) if (tryRead(ctx.fs, f) == null) errors.push("Makefile.am: error: required file './" + f + "' not found");
      for (const f of ["INSTALL", "COPYING"]) if (tryRead(ctx.fs, f) == null) { if (r.opts.a) { ctx.err("Makefile.am: installing './" + f + "'" + (f === "COPYING" ? " using GNU General Public License v3 file" : "") + "\n" + (f === "COPYING" ? "Makefile.am:     Consider adding the COPYING file to the version control system\nMakefile.am:     for your code, to avoid questions about which license your project uses\n" : "")); writeFile(ctx, f, f === "COPYING" ? "                    GNU GENERAL PUBLIC LICENSE\n                       Version 3, 29 June 2007\n" : "Installation Instructions\n*************************\n"); } else errors.push("Makefile.am: error: required file './" + f + "' not found"); }
    }
    let anyC = false;
    for (const mf of mfs) {
      const amPath = mf + ".am";
      const t = tryRead(ctx.fs, amPath);
      if (t == null) { errors.push(ac.file + ": error: required file '" + amPath + "' not found"); continue; }
      const am = amParse(t);
      if ([...am.vars.keys()].some((k) => /_SOURCES$/.test(k)) || [...am.vars.keys()].some((k) => /_PROGRAMS$/.test(k))) anyC = true;
      if (!info.cc && [...am.vars.keys()].some((k) => /_PROGRAMS$/.test(k))) errors.push(amPath + ": error: C source seen but 'CC' is undefined\n" + amPath + ":   The usual way to define 'CC' is to add 'AC_PROG_CC'\n" + amPath + ":   to '" + ac.file + "' and run 'autoconf' again.");
      if ([...am.vars.keys()].some((k) => /_LIBRARIES$/.test(k) && !/LTLIB/.test(k)) && !info.ranlib && !info.ar) errors.push(amPath + ":1: error: library used but 'RANLIB' is undefined\n" + amPath + ":1:   The usual way to define 'RANLIB' is to add 'AC_PROG_RANLIB'\n" + amPath + ":1:   to '" + ac.file + "' and run 'autoconf' again.");
      if ([...am.vars.keys()].some((k) => /_LTLIBRARIES$/.test(k)) && !info.libtool) errors.push(amPath + ":1: error: Libtool library used but 'LIBTOOL' is undefined\n" + amPath + ":1:   The usual way to define 'LIBTOOL' is to add 'LT_INIT'\n" + amPath + ":1:   to '" + ac.file + "' and run 'aclocal' and 'autoconf' again.");
      if (!errors.length) writeFile(ctx, mf + ".in", genMakefileIn(am, info, dirOf(mf)));
    }
    if (anyC && info.cc && tryRead(ctx.fs, join(auxDir, "depcomp")) == null) {
      if (r.opts.a) { ctx.err("Makefile.am: installing '" + (auxDir === "." ? "./" : auxDir + "/") + "depcomp'\n"); writeFile(ctx, join(auxDir, "depcomp"), AUX_FILES.depcomp); ctx.fs.chmod(join(auxDir, "depcomp"), 0o755); }
      else errors.push("Makefile.am: error: required file '" + (auxDir === "." ? "./" : auxDir + "/") + "depcomp' not found\nMakefile.am:   'automake --add-missing' can install 'depcomp'");
    }
    if (errors.length) { ctx.err(errors.join("\n") + "\n"); return 1; }
    return 0;
  }
  function autoreconfMain(ctx) {
    const r = ctx.getopt({ short: "ivfsmI:B:W:", long: { install: "i", verbose: "v", force: "f", symlink: "s", make: "m", include: "I:", warnings: "W:", "no-recursive": "no-recursive" } });
    if (r.error) return ctx.usage(r.error);
    const ac = readAc(ctx);
    if (!ac) { ctx.err("autoreconf: error: 'configure.ac' is required\n"); return 1; }
    const info = acInfo(ac.text);
    const v = r.opts.v;
    const run = (line) => { if (v) ctx.err("autoreconf: running: " + line + "\n"); const res = ctx.sh.run(line); ctx.out(res.stdout); ctx.err(res.stderr); return res.status; };
    if (v) ctx.err("autoreconf: export WARNINGS=\nautoreconf: Entering directory '.'\nautoreconf: configure.ac: not using Gettext\n");
    if (info.libtool) { if (run("libtoolize" + (r.opts.i ? " --copy" : "") + (r.opts.f ? " --force" : ""))) return 1; }
    if (info.automake || info.libtool) { if (run("aclocal" + (r.lists.I || []).map((d) => " -I " + d).join("") + (info.macroDir ? " -I " + info.macroDir : ""))) return 1; }
    if (v) ctx.err("autoreconf: configure.ac: tracing\nautoreconf: configure.ac: " + (info.libtool ? "" : "not ") + "using Libtool\nautoreconf: configure.ac: not using Intltool\nautoreconf: configure.ac: not using Gtkdoc\n");
    if (run((v ? "/usr/bin/" : "") + "autoconf")) return 1;
    if (info.headers.length) { if (run((v ? "/usr/bin/" : "") + "autoheader")) return 1; }
    if (info.automake) { if (run("automake" + (r.opts.i ? " --add-missing --copy" : "") + (r.opts.f ? " --force-missing" : " --no-force"))) return 1; }
    if (v) ctx.err("autoreconf: Leaving directory '.'\n");
    if (r.opts.m && tryRead(ctx.fs, "config.status") != null) run("./config.status --recheck && ./config.status && make");
    return 0;
  }
  function libtoolizeMain(ctx) {
    const r = ctx.getopt({ short: "cfiqvn", long: { copy: "c", force: "f", install: "i", quiet: "q", verbose: "v", "dry-run": "n", ltdl: "ltdl::" } });
    if (r.error) return ctx.usage(r.error);
    const ac = readAc(ctx);
    const info = ac ? acInfo(ac.text) : null;
    const aux = info ? info.auxDir : ".";
    const say = (s) => { if (!r.opts.q) ctx.out("libtoolize: " + s + "\n"); };
    say("putting auxiliary files in '" + aux + "'.");
    const lt = join(aux, "ltmain.sh");
    if (tryRead(ctx.fs, lt) == null || r.opts.f) { say("copying file '" + (aux === "." ? "./" : aux + "/") + "ltmain.sh'"); if (!r.opts.n) { if (!ctx.fs.isDir(aux)) ctx.fs.mkdir(aux, { parents: true }); writeFile(ctx, lt, AUX_FILES["ltmain.sh"]); } }
    const md = info && info.macroDir;
    if (md) {
      say("putting macros in AC_CONFIG_MACRO_DIRS, '" + md + "'.");
      for (const f of ["libtool.m4", "ltoptions.m4", "ltsugar.m4", "ltversion.m4", "lt~obsolete.m4"]) { say("copying file '" + md + "/" + f + "'"); if (!r.opts.n) { if (!ctx.fs.isDir(md)) ctx.fs.mkdir(md, { parents: true }); writeFile(ctx, md + "/" + f, "# " + f + " -- Configure libtool for the host system. -*-Autoconf-*-\n#   Copyright (C) 1996-2001, 2003-2019, 2021-2026 Free Software\n#   Foundation, Inc.\n"); } }
    } else {
      say("Consider adding 'AC_CONFIG_MACRO_DIRS([m4])' to configure.ac,");
      say("and rerunning libtoolize and aclocal.");
      say("Consider adding '-I m4' to ACLOCAL_AMFLAGS in Makefile.am.");
    }
    return 0;
  }
  /* ---- libtool ---- */
  function libtoolMain(ctx) {
    const args = ctx.args.slice();
    let mode = null, quiet = false, dry = false;
    while (args.length && args[0][0] === "-") {
      const a = args.shift();
      if (a.startsWith("--mode=")) mode = a.slice(7);
      else if (a === "--mode") mode = args.shift();
      else if (a === "--quiet" || a === "--silent") quiet = true;
      else if (a === "-n" || a === "--dry-run") dry = true;
      else if (a === "--tag" || a.startsWith("--tag=")) { if (a === "--tag") args.shift(); }
      else if (a === "--version") { ctx.out("libtool (GNU libtool) " + LT_VER + "\nWritten by Gordon Matzigkeit, 1996\n\nCopyright (C) 2026 Free Software Foundation, Inc.\nThis is free software; see the source for copying conditions.  There is NO\nwarranty; not even for MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.\n"); return 0; }
      else if (a === "--help") { ctx.out("Usage: libtool [OPTION]... [MODE-ARG]...\n\nProvide generalized library-building support services.\n\n      --config             show all configuration variables\n      --debug              enable verbose shell tracing\n  -n, --dry-run            display commands without modifying any files\n      --features           display basic configuration information and exit\n      --mode=MODE          use operation mode MODE\n      --preserve-dup-deps  don't remove duplicate dependency libraries\n      --quiet, --silent    don't print informational messages\n      --tag=TAG            use configuration variables from tag TAG\n  -v, --verbose            print more informational messages than default\n      --version            print version information\n  -h, --help, --help-all   print short, long, or detailed help message\n\nMODE must be one of the following:\n\n        clean           remove files from the build directory\n        compile         compile a source file into a libtool object\n        execute         automatically set library path, then run a program\n        finish          complete the installation of libtool libraries\n        install         install libraries or executables\n        link            create a library or an executable\n        uninstall       remove libraries from an installed directory\n"); return 0; }
      else if (a === "--features") { ctx.out("host: x86_64-pc-linux-gnu\nenable shared libraries\nenable static libraries\n"); return 0; }
    }
    if (!mode && args.length) { const first = baseOf(args[0]); if (/^(gcc|cc|g\+\+)$/.test(first)) mode = args.includes("-c") ? "compile" : "link"; }
    if (!mode) { ctx.err("libtool: error: you must specify a MODE\nlibtool: Try 'libtool --help' for more information.\n"); return 1; }
    const say = (s) => { if (!quiet) ctx.out("libtool: " + s + "\n"); };
    const run = (cmd) => { if (dry) return 0; const r = ctx.sh.run(cmd); ctx.out(r.stdout); ctx.err(r.stderr); return r.status; };
    if (mode === "compile") {
      const k = args.indexOf("-o");
      let out = k >= 0 ? args[k + 1] : null;
      const src = args.find((a) => /\.(c|cc|cpp)$/.test(a));
      if (!src) { ctx.err("libtool: compile: cannot determine name of library object from ''\n"); return 1; }
      const base = stripExt(src);
      out = out || base + ".lo";
      const rest = k < 0 ? args.slice() : args.filter((a, i) => !(i === k || i === k + 1));
      const objBase = out.replace(/\.lo$/, "");
      if (!dry && !ctx.fs.isDir(".libs")) ctx.fs.mkdir(".libs");
      const c1 = rest.join(" ") + "  -fPIC -DPIC -o .libs/" + baseOf(objBase) + ".o";
      say("compile:  " + c1);
      if (run(c1)) return 1;
      const c2 = rest.join(" ") + " -o " + objBase + ".o >/dev/null 2>&1";
      say("compile:  " + c2);
      run(c2);
      if (!dry) writeFile(ctx, out, "# " + out + " - a libtool object file\n# Generated by libtool (GNU libtool) " + LT_VER + "\n#\n# Please DO NOT delete this file!\n# It is necessary for linking the library.\n\n# Name of the PIC object.\npic_object='.libs/" + baseOf(objBase) + ".o'\n\n# Name of the non-PIC object\nnon_pic_object='" + baseOf(objBase) + ".o'\n\n");
      return 0;
    }
    if (mode === "link") {
      const k = args.indexOf("-o");
      const out = k >= 0 ? args[k + 1] : "a.out";
      const ri = args.indexOf("-rpath");
      const rpath = ri >= 0 ? args[ri + 1] : null;
      const cc = args[0];
      const los = args.filter((a) => /\.lo$/.test(a));
      const las = args.filter((a) => /\.la$/.test(a) && a !== out);
      const others = [];
      for (let q = 1; q < args.length; q++) {
        const a = args[q];
        if (a === "-o" || a === "-rpath" || a === "-version-info" || a === "-release") { q++; continue; }
        if (/\.l[oa]$/.test(a)) continue;
        others.push(a);
      }
      if (/\.la$/.test(out)) {
        const name = baseOf(out).replace(/\.la$/, "");
        if (!dry && !ctx.fs.isDir(".libs")) ctx.fs.mkdir(".libs");
        const so = ".libs/" + name + ".so.0.0.0";
        const c1 = cc + " -shared  -fPIC -DPIC  " + los.map((l) => ".libs/" + baseOf(l).replace(/\.lo$/, ".o")).join(" ") + "    -O2   -Wl,-soname -Wl," + name + ".so.0 -o " + so;
        say("link: " + c1);
        if (run(c1)) return 1;
        say("link: (cd \".libs\" && rm -f \"" + name + ".so.0\" && ln -s \"" + name + ".so.0.0.0\" \"" + name + ".so.0\")");
        say("link: (cd \".libs\" && rm -f \"" + name + ".so\" && ln -s \"" + name + ".so.0.0.0\" \"" + name + ".so\")");
        if (!dry) { for (const l of [name + ".so.0", name + ".so"]) { try { ctx.fs.unlink(".libs/" + l); } catch (e) { if (!(e instanceof G.FsError)) throw e; } ctx.fs.symlink(name + ".so.0.0.0", ".libs/" + l); } }
        const c2 = "ar cr .libs/" + name + ".a  " + los.map((l) => baseOf(l).replace(/\.lo$/, ".o")).join(" ");
        say("link: " + c2); run(c2);
        say("link: ranlib .libs/" + name + ".a"); run("ranlib .libs/" + name + ".a");
        say("link: ( cd \".libs\" && rm -f \"" + name + ".la\" && ln -s \"../" + name + ".la\" \"" + name + ".la\" )");
        if (!dry) { try { ctx.fs.unlink(".libs/" + name + ".la"); } catch (e) { if (!(e instanceof G.FsError)) throw e; } ctx.fs.symlink("../" + name + ".la", ".libs/" + name + ".la"); }
        if (!dry) writeFile(ctx, out, "# " + baseOf(out) + " - a libtool library file\n# Generated by libtool (GNU libtool) " + LT_VER + "\n#\n# Please DO NOT delete this file!\n# It is necessary for linking the library.\n\n# The name that we can dlopen(3).\ndlname='" + name + ".so.0'\n\n# Names of this library.\nlibrary_names='" + name + ".so.0.0.0 " + name + ".so.0 " + name + ".so'\n\n# The name of the static archive.\nold_library='" + name + ".a'\n\n# Version information for " + name + ".\ncurrent=0\nage=0\nrevision=0\n\n# Is this an already installed library?\ninstalled=no\n\n# Directory that this library needs to be installed in:\nlibdir='" + (rpath || "") + "'\n");
        return 0;
      }
      const libArgs = las.map((l) => { const d = dirOf(l); const n = baseOf(l).replace(/^lib|\.la$/g, ""); return (d === "." ? "" : d + "/") + ".libs/lib" + n + ".so"; });
      const c = cc + " " + others.join(" ") + " -o " + out + " " + los.map((l) => l.replace(/\.lo$/, ".o")).join(" ") + " " + libArgs.join(" ") + (las.length ? " -Wl,-rpath -Wl," + ctx.fs.abs(".libs") : "");
      say("link: " + c.replace(/\s+/g, " "));
      return run(c);
    }
    if (mode === "install") {
      const cmd = args.join(" ");
      const la = args.find((a) => /\.la$/.test(a));
      const dest = args[args.length - 1];
      if (la) {
        const name = baseOf(la).replace(/\.la$/, "");
        say("install: " + args[0] + " .libs/" + name + ".so.0.0.0 " + dest + "/" + name + ".so.0.0.0");
        if (run(args[0] + " .libs/" + name + ".so.0.0.0 " + dest + "/" + name + ".so.0.0.0")) return 1;
        say("install: " + args[0] + " .libs/" + name + ".a " + dest + "/" + name + ".a");
        return run(args[0] + " .libs/" + name + ".a " + dest + "/" + name + ".a");
      }
      say("install: " + cmd);
      return run(cmd);
    }
    if (mode === "execute") return run(args.join(" "));
    if (mode === "clean" || mode === "uninstall") { const cmd = args.join(" "); say(mode === "clean" ? "rm -f " + args.slice(1).filter((a) => a[0] !== "-").join(" ") : cmd); return run(cmd); }
    if (mode === "finish") { ctx.out("libtool: finish: PATH=\"$PATH:/sbin\" ldconfig -n " + (args[0] || "/usr/local/lib") + "\n----------------------------------------------------------------------\nLibraries have been installed in:\n   " + (args[0] || "/usr/local/lib") + "\n----------------------------------------------------------------------\n"); return 0; }
    ctx.err("libtool: error: invalid operation mode '" + mode + "'\n");
    return 1;
  }

  /* ---------------------------------------------------------------- */
  /* hello, help2man, makeinfo/texi2any, install-info, indent, cflow    */
  /* ---------------------------------------------------------------- */
  function helloMain(ctx) {
    const r = ctx.getopt({ short: "g:thv", long: { greeting: "g:", traditional: "t", help: "h", version: "v" } });
    if (r.error) return ctx.usage(r.error);
    if (r.opts.h) {
      ctx.out("Usage: hello [OPTION]...\nPrint a friendly, customizable greeting.\n\n  -t, --traditional       use traditional greeting\n  -g, --greeting=TEXT     use TEXT as the greeting message\n\n      --help     display this help and exit\n      --version  output version information and exit\n\nReport bugs to: bug-hello@gnu.org\nGNU Hello home page: <https://www.gnu.org/software/hello/>\nGeneral help using GNU software: <https://www.gnu.org/gethelp/>\nReport GNU Hello translation bugs to <https://translationproject.org/team/>\n");
      return 0;
    }
    if (r.opts.v) { ctx.out("hello (GNU Hello) 2.12.3\nCopyright (C) 2026 Free Software Foundation, Inc.\nLicense GPLv3+: GNU GPL version 3 or later <https://gnu.org/licenses/gpl.html>.\nThis is free software: you are free to change and redistribute it.\nThere is NO WARRANTY, to the extent permitted by law.\n\nWritten by Karl Berry, Sami Kerola, Jim Meyering,\nand Reuben Thomas.\n"); return 0; }
    if (r.rest.length) { ctx.err("hello: extra operand: " + r.rest[0] + "\nTry 'hello --help' for more information.\n"); return 1; }
    let msg = r.opts.g != null ? r.opts.g : r.opts.t ? "hello, world" : null;
    if (msg == null) msg = moLookup(ctx, "hello", "Hello, world!");
    ctx.out(msg + "\n");
    return 0;
  }
  /* ---- help2man ---- */
  function help2manMain(ctx) {
    const r = ctx.getopt({ short: "n:s:m:S:i:I:o:p:NlLh:v:", long: { name: "n:", section: "s:", manual: "m:", source: "S:", include: "i:", "opt-include": "I:", output: "o:", "info-page": "p:", "no-info": "N", "libtool": "l", locale: "L:", "help-option": "h:", "version-option": "v:", "version-string": "version-string:", "no-discard-stderr": "no-discard-stderr" } });
    if (r.error) return ctx.usage(r.error);
    const o = r.opts;
    if (!r.rest.length) { ctx.err("help2man: no executable specified\nTry `help2man --help' for more information.\n"); return 1; }
    const prog = r.rest[0];
    const run = (opt) => ctx.sh.run(G.quotef(prog) + " " + opt);
    const h = run(o.h || "--help"), v = run(o.v || "--version");
    if (h.status === 127 || v.status === 127) { ctx.err("help2man: can't get `" + (o.h || "--help") + "' info from " + prog + "\nTry `--no-discard-stderr' if option outputs to stderr\n"); return 1; }
    const help = h.stdout, ver = o["version-string"] ? baseOf(prog) + " " + o["version-string"] : v.stdout;
    const vline = ver.split("\n")[0];
    const vm = /^(\S+)\s+\(([^)]+)\)\s+(\S+)/.exec(vline) || /^(\S+)\s+(\S+)$/.exec(vline);
    const name = baseOf(prog);
    const version = vm ? vm[vm.length - 1] : "";
    const pkg = vm && vm[2] && vm.length > 3 ? vm[2] : name;
    const d = new Date(ctx.now());
    const month = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][d.getUTCMonth()] + " " + d.getUTCFullYear();
    const esc = (s) => s.replace(/\\/g, "\\e").replace(/-/g, "\\-");
    const fmtOpt = (s) => esc(s).replace(/(^|[\s,])(\\-(?:\\-)?[A-Za-z0-9](?:[\w]|\\-)*)/g, "$1\\fB$2\\fR").replace(/=([A-Z][A-Z_]*)/g, "=\\fI\\,$1\\/\\fR");
    let man = ".\\\" DO NOT MODIFY THIS FILE!  It was generated by help2man 1.49.3.\n";
    man += ".TH " + name.toUpperCase() + " \"" + (o.s || "1") + "\" \"" + month + "\" \"" + (o.S || (pkg !== name ? pkg + " " + version : name + " " + version)) + "\" \"" + (o.m || "User Commands") + "\"\n";
    man += ".SH NAME\n" + name + " \\- " + (o.n ? esc(o.n) : "manual page for " + name + " " + version) + "\n";
    const lines = help.split("\n");
    const usage = lines.filter((l) => /^Usage:|^  or:/.test(l)).map((l) => l.replace(/^(Usage:|\s+or:)\s*/, ""));
    man += ".SH SYNOPSIS\n";
    for (const u of usage) { const [cmd, ...rest] = u.split(/\s+/); man += ".B " + baseOf(cmd) + "\n" + (rest.length ? rest.join(" ").replace(/\[([A-Z][A-Z_]*)\]/g, "[\\fI\\,$1\\/\\fR]") + "\n" : ""); if (usage.length > 1) man += ".br\n"; }
    man += ".SH DESCRIPTION\n";
    let i = lines.findIndex((l) => /^Usage:/.test(l)) + 1;
    while (i < lines.length && /^\s+or:/.test(lines[i])) i++;
    const tail = [];
    for (; i < lines.length; i++) {
      const l = lines[i];
      if (!l.trim()) continue;
      const om = /^\s+(-\S.*?)(?:\s{2,}(.*))?$/.exec(l);
      if (om) { man += ".TP\n" + fmtOpt(om[1]) + "\n"; if (om[2]) man += esc(om[2]) + "\n"; else if (lines[i + 1] && /^\s{10,}\S/.test(lines[i + 1])) { man += esc(lines[++i].trim()) + "\n"; } continue; }
      if (/^\s{10,}\S/.test(l)) { man += esc(l.trim()) + "\n"; continue; }
      if (/^(Report bugs|.*home page:|General help|Report .* translation bugs)/i.test(l)) { tail.push(l); continue; }
      man += esc(l.trim()) + "\n";
    }
    const vlines = ver.split("\n");
    const written = vlines.findIndex((l) => /^Written by/.test(l));
    if (written >= 0) man += ".SH AUTHOR\n" + vlines.slice(written).filter((l) => l.trim()).join("\n") + "\n";
    if (tail.length) man += ".SH \"REPORTING BUGS\"\n" + tail.map(esc).join("\n.br\n") + "\n";
    const copyIdx = vlines.findIndex((l) => /^Copyright/.test(l));
    if (copyIdx >= 0) { const cp = []; for (let k = copyIdx; k < vlines.length && vlines[k].trim() && !/^Written by/.test(vlines[k]); k++) cp.push(vlines[k].replace(/\(C\)/, "\\(co")); man += ".SH COPYRIGHT\n" + cp.map((l, k) => (k >= 2 ? ".br\n" : "") + l).join("\n").replace(/\n\.br\n(There is NO)/, "\n$1") + "\n"; }
    if (!o.N) man += ".SH \"SEE ALSO\"\nThe full documentation for\n.B " + name + "\nis maintained as a Texinfo manual.  If the\n.B info\nand\n.B " + name + "\nprograms are properly installed at your site, the command\n.IP\n.B info " + name + "\n.PP\nshould give you access to the complete manual.\n";
    if (o.o) writeFile(ctx, o.o, man); else ctx.out(man);
    return 0;
  }
  /* ---- Texinfo ---- */
  function texiParse(text) {
    // returns {file, title, nodes: [{name, next, prev, up, blocks: [...]}]}
    const lines = text.split("\n");
    const doc = { file: null, title: "", nodes: [], top: null };
    let node = null;
    let mode = null;  // itemize/enumerate/example/menu/table/quotation
    const stack = [];
    let para = [];
    const flushPara = () => { if (para.length && node) node.blocks.push({ k: "p", text: para.join(" "), ctx: stack.slice() }); para = []; };
    for (let i = 0; i < lines.length; i++) {
      let l = lines[i];
      if (/^\\input texinfo/.test(l) || /^@c(omment)?\b/.test(l) || /^@(setchapternewpage|paragraphindent|dircategory|documentencoding|documentlanguage|finalout|contents|shortcontents|summarycontents|printindex|syncodeindex|defindex|vskip|page|sp|need|headings|everyheading|everyfooting|oddheading|evenheading)\b/.test(l)) continue;
      let m;
      if ((m = /^@setfilename\s+(\S+)/.exec(l))) { doc.file = m[1]; continue; }
      if ((m = /^@settitle\s+(.*)$/.exec(l))) { doc.title = m[1]; continue; }
      if (/^@(titlepage|copying|ifnottex|iftex|ifhtml|ifinfo|direntry|ifplaintext|ignore|tex|html)\b/.test(l)) {
        const env = /^@(\w+)/.exec(l)[1];
        if (/^(titlepage|copying|iftex|direntry|ignore|tex|html|ifhtml)$/.test(env)) { while (i < lines.length && !new RegExp("^@end\\s+" + env).test(lines[i])) i++; }
        continue;
      }
      if (/^@end\s+(ifnottex|ifinfo|ifplaintext)/.test(l)) continue;
      if ((m = /^@node\s+(.*)$/.exec(l))) {
        flushPara();
        const parts = m[1].split(",").map((x) => x.trim());
        node = { name: parts[0], next: parts[1], prev: parts[2], up: parts[3], blocks: [] };
        doc.nodes.push(node);
        continue;
      }
      if ((m = /^@(top|chapter|section|subsection|subsubsection|unnumbered|appendix|unnumberedsec|appendixsec|heading|majorheading|chapheading)\s+(.*)$/.exec(l))) {
        flushPara();
        if (!node) { node = { name: "Top", blocks: [] }; doc.nodes.push(node); }
        node.blocks.push({ k: "h", level: m[1], text: m[2] });
        continue;
      }
      if ((m = /^@(itemize|enumerate|table|vtable|ftable|multitable)\b\s*(.*)$/.exec(l))) { flushPara(); stack.push({ k: m[1], arg: m[2], n: 0 }); node && node.blocks.push({ k: "begin", env: m[1], arg: m[2] }); continue; }
      if ((m = /^@(example|smallexample|display|smalldisplay|lisp|format|verbatim|quotation|cartouche|indentedblock)\b/.exec(l))) {
        flushPara();
        const env = m[1];
        if (/example|lisp|display|format|verbatim/.test(env)) {
          const body = [];
          i++;
          while (i < lines.length && !new RegExp("^@end\\s+" + env).test(lines[i])) body.push(lines[i++]);
          node && node.blocks.push({ k: "pre", lines: body, verbatim: env === "verbatim" });
          continue;
        }
        stack.push({ k: env }); node && node.blocks.push({ k: "begin", env });
        continue;
      }
      if (/^@menu\b/.test(l)) {
        flushPara();
        const items = [];
        i++;
        while (i < lines.length && !/^@end\s+menu/.test(lines[i])) items.push(lines[i++]);
        node && node.blocks.push({ k: "menu", items });
        continue;
      }
      if ((m = /^@end\s+(\w+)/.exec(l))) { flushPara(); stack.pop(); node && node.blocks.push({ k: "end", env: m[1] }); continue; }
      if ((m = /^@itemx?\s*(.*)$/.exec(l)) || (m = /^@tab\s*(.*)$/.exec(l))) { flushPara(); const top = stack[stack.length - 1]; if (top) top.n++; node && node.blocks.push({ k: "item", text: m[1], env: top ? top.k : "itemize", n: top ? top.n : 1, arg: top ? top.arg : "" }); continue; }
      if (/^@bye\b/.test(l)) break;
      if (!l.trim()) { flushPara(); continue; }
      if (!node) continue;
      para.push(l.trim());
    }
    flushPara();
    return doc;
  }
  function texiInline(s, mode) {
    // @code{x} @emph{x} @strong{x} @samp{x} @var{x} @file{x} @command{x} @option{x} @kbd{x} @key{x} @env{x} @url{x} @uref{x} @email{x} @xref{x} @pxref{x} @ref{x} @dots{} @@ @{ @}
    let prev;
    do {
      prev = s;
      s = s.replace(/@(code|samp|file|command|option|env|kbd|key|t|verb|dfn|cite|acronym|abbr|sc|r|i|b|var|emph|strong|url|uref|email|xref|pxref|ref|w|asis|math|indicateurl|footnote)\{([^{}]*)\}/g, (all, cmd, arg) => {
        if (mode === "html") {
          const t = { code: "code", samp: "samp", file: "samp", command: "code", option: "samp", env: "code", kbd: "kbd", key: "kbd", var: "var", emph: "em", strong: "strong", dfn: "dfn", cite: "cite", i: "i", b: "b", t: "code" }[cmd];
          if (t) return "<" + t + ">" + arg + "</" + t + ">";
          if (cmd === "url" || cmd === "uref") { const [u, txt] = arg.split(","); return '<a href="' + u.trim() + '">' + (txt || u).trim() + "</a>"; }
          if (cmd === "email") return '<a href="mailto:' + arg + '">' + arg + "</a>";
          if (/ref$/.test(cmd)) return (cmd === "xref" ? "See " : cmd === "pxref" ? "see " : "") + '<a href="#' + arg.split(",")[0].trim().replace(/\s+/g, "-") + '">' + arg.split(",")[0].trim() + "</a>";
          return arg;
        }
        switch (cmd) {
          case "code": case "samp": case "file": case "command": case "option": case "env": case "verb": case "t": case "kbd": return mode === "plain" || mode === "info" ? "\u2018" + arg + "\u2019" : arg;
          case "key": return "<" + arg + ">";
          case "var": return arg.toUpperCase();
          case "emph": case "i": case "dfn": case "cite": return "_" + arg + "_";
          case "strong": case "b": return "*" + arg + "*";
          case "sc": return arg.toUpperCase();
          case "url": case "uref": { const [u, txt] = arg.split(","); return txt ? txt.trim() + " (" + u.trim() + ")" : "<" + u.trim() + ">"; }
          case "email": return "<" + arg.split(",")[0] + ">";
          case "xref": return "*Note " + arg.split(",")[0].trim() + "::";
          case "pxref": return "*note " + arg.split(",")[0].trim() + "::";
          case "ref": return "*note " + arg.split(",")[0].trim() + "::";
          case "footnote": return " (" + arg + ")";
          default: return arg;
        }
      });
    } while (s !== prev);
    s = s.replace(/@dots\{\}/g, "...").replace(/@enddots\{\}/g, "....").replace(/@result\{\}/g, "\u21d2").replace(/@expansion\{\}/g, "\u2192").replace(/@error\{\}/g, "error\u2192").replace(/@bullet\{\}/g, "\u2022").replace(/@copyright\{\}/g, "\u00a9").replace(/@registeredsymbol\{\}/g, "\u00ae").replace(/@TeX\{\}/g, "TeX").replace(/@LaTeX\{\}/g, "LaTeX").replace(/@minus\{\}/g, "-").replace(/@equiv\{\}/g, "==").replace(/@today\{\}/g, "16 December 2026").replace(/@tie\{\}/g, " ").replace(/@\*/g, "\n").replace(/@([@{}])/g, "$1").replace(/@\./g, ".").replace(/@:/g, "").replace(/@ /g, " ").replace(/@-/g, "").replace(/@\//g, "");
    if (mode === "html") s = s.replace(/&(?![a-z]+;|#)/g, "&amp;");
    return s;
  }
  function wrapText(s, width, indent) {
    const words = s.split(/\s+/).filter(Boolean);
    const out = [];
    let cur = indent;
    for (const w of words) { if (cur.trim() && cur.length + 1 + w.length > width) { out.push(cur); cur = indent + w; } else cur = cur.trim() ? cur + " " + w : indent + w; }
    if (cur.trim()) out.push(cur);
    return out.join("\n");
  }
  function texiChapterNumbers(doc) {
    let ch = 0, sec = 0, sub = 0, app = 0;
    for (const n of doc.nodes) for (const b of n.blocks) {
      if (b.k !== "h") continue;
      if (b.level === "chapter") { ch++; sec = 0; b.num = ch + " "; }
      else if (b.level === "section") { sec++; sub = 0; b.num = ch + "." + sec + " "; }
      else if (b.level === "subsection") { sub++; b.num = ch + "." + sec + "." + sub + " "; }
      else if (b.level === "appendix") { b.num = "Appendix " + String.fromCharCode(65 + app++) + " "; }
      else b.num = "";
    }
  }
  function texiRenderText(doc, mode) {
    texiChapterNumbers(doc);
    const U = { top: "*", chapter: "*", unnumbered: "*", appendix: "*", majorheading: "*", chapheading: "*", section: "=", unnumberedsec: "=", appendixsec: "=", heading: "=", subsection: "-", subsubsection: ".", };
    const renderNode = (n) => {
      const out = [];
      const envs = [];
      for (const b of n.blocks) {
        const depth = envs.filter((e) => /itemize|enumerate|table|quotation|indentedblock/.test(e)).length;
        const ind = "   " + "     ".repeat(Math.max(0, depth - 1));
        if (b.k === "h") { const t = (b.num || "") + texiInline(b.text, mode); out.push(t + "\n" + (U[b.level] || "*").repeat(t.length) + "\n"); }
        else if (b.k === "p") out.push(wrapText(texiInline(b.text, mode), 72, depth ? ind + "  " : "") + "\n");
        else if (b.k === "pre") out.push(b.lines.map((l) => "     " + (b.verbatim ? l : texiInline(l, mode))).join("\n") + "\n");
        else if (b.k === "begin") envs.push(b.env);
        else if (b.k === "end") { const e = envs.pop(); if (/itemize|enumerate|table/.test(e || "")) out.push(""); }
        else if (b.k === "item") {
          const marker = b.env === "enumerate" ? b.n + ". " : b.env === "itemize" ? (b.arg && /@minus/.test(b.arg) ? "- " : "\u2022 ") : "";
          if (/table/.test(b.env)) out.push("'" + texiInline(b.text, mode).replace(/^[\u2018']|[\u2019']$/g, "") + "'");
          else if (b.text) out.push(ind + marker + texiInline(b.text, mode));
          else out.push("\u0000" + ind + marker);
        }
        else if (b.k === "menu" && mode !== "plain") out.push("* Menu:\n\n" + b.items.join("\n") + "\n");
      }
      // merge "marker" lines with the paragraph after them
      const merged = [];
      for (let i = 0; i < out.length; i++) {
        if (out[i][0] === "\u0000" && out[i + 1] != null) { merged.push(out[i].slice(1) + out[i + 1].trim().replace(/\n\s*/g, "\n" + " ".repeat(out[i].length - 1))); i++; continue; }
        merged.push(out[i]);
      }
      return merged.join("\n");
    };
    return doc.nodes.map(renderNode);
  }
  function makeinfoMain(ctx) {
    const r = ctx.getopt({ short: "o:I:E:hvVD:U:", long: { output: "o:", "plaintext": "plaintext", html: "html", docbook: "docbook", xml: "xml", info: "info", "no-split": "no-split", "no-headers": "no-headers", force: "force", "no-validate": "no-validate", "fill-column": "fill-column:", "error-limit": "error-limit:", verbose: "verbose", pdf: "pdf", dvi: "dvi", ps: "ps", epub3: "epub3", latex: "latex", "split": "split:" } });
    if (r.error) return ctx.usage(r.error);
    const o = r.opts;
    if (!r.rest.length) { ctx.err(ctx.name + ": missing file argument.\nTry '" + ctx.name + " --help' for more information.\n"); return 1; }
    if (o.pdf || o.dvi || o.ps || o.latex || o.epub3) { ctx.err(ctx.name + ": " + (o.pdf ? "PDF" : o.latex ? "LaTeX" : o.epub3 ? "EPUB" : "TeX") + " output needs TeX, which this sandbox does not include\n"); return 1; }
    let st = 0;
    for (const f of r.rest) {
      const t = tryRead(ctx.fs, f);
      if (t == null) { ctx.err(ctx.name + ": could not open " + f + ": No such file or directory\n"); st = 1; continue; }
      if (!/^\\input texinfo|@node|@setfilename|@settitle/.test(t)) { ctx.err(f + ":1: warning: document without nodes\n"); }
      const doc = texiParse(t);
      const base = (doc.file || stripExt(f) + ".info").replace(/\.info$/, "");
      if (o.plaintext || o["no-headers"] && !o.html) {
        const text = texiRenderText(doc, "plain").join("\n").replace(/\n{3,}/g, "\n\n");
        if (o.o && o.o !== "-") writeFile(ctx, o.o, text); else ctx.out(text);
        continue;
      }
      if (o.html) {
        texiChapterNumbers(doc);
        let h = "<!DOCTYPE html>\n<html>\n<!-- Created by texinfo 7.3, https://www.gnu.org/software/texinfo/ -->\n<head>\n<meta http-equiv=\"Content-Type\" content=\"text/html; charset=utf-8\">\n<title>" + texiInline(doc.title || "Untitled Document", "html") + "</title>\n<meta name=\"generator\" content=\"makeinfo\">\n</head>\n\n<body lang=\"en\">\n";
        for (const n of doc.nodes) {
          h += '<div class="' + (n.name === "Top" ? "top-level-extent" : "chapter-level-extent") + '" id="' + n.name.replace(/\s+/g, "-") + '">\n';
          let inList = [];
          for (const b of n.blocks) {
            if (b.k === "h") { const tag = /chapter|top|unnumbered|appendix/.test(b.level) ? "h2" : b.level === "section" ? "h3" : "h4"; if (b.level === "top") h += '<h1 class="top">' + texiInline(b.text, "html") + "</h1>\n"; else h += "<" + tag + ' class="' + b.level + '">' + (b.num || "") + texiInline(b.text, "html") + "</" + tag + ">\n"; }
            else if (b.k === "p") h += (inList.length ? "" : "<p>") + texiInline(b.text, "html") + (inList.length ? "\n" : "\n</p>") + "\n";
            else if (b.k === "pre") h += '<div class="example">\n<pre class="example-preformatted">' + b.lines.map((l) => texiInline(l, "html")).join("\n") + "\n</pre></div>\n";
            else if (b.k === "begin") { const tag = b.env === "enumerate" ? "ol" : /table/.test(b.env) ? "dl" : "ul"; inList.push(tag); h += "<" + tag + ">\n"; }
            else if (b.k === "end") { const tag = inList.pop(); if (tag) h += (tag === "dl" ? "</dd>\n" : "</li>\n") + "</" + tag + ">\n"; }
            else if (b.k === "item") { const tag = inList[inList.length - 1]; h += (b.n > 1 ? (tag === "dl" ? "</dd>\n" : "</li>\n") : "") + (tag === "dl" ? "<dt>" + texiInline(b.text, "html") + "</dt>\n<dd>" : "<li>" + texiInline(b.text, "html")); }
            else if (b.k === "menu") h += '<ul class="mini-toc">\n' + b.items.filter((x) => /^\*/.test(x)).map((x) => { const mm = /^\*\s*([^:]+)::\s*(.*)$/.exec(x); return mm ? '<li><a href="#' + mm[1].trim().replace(/\s+/g, "-") + '" accesskey="1">' + mm[1].trim() + "</a></li>\n" : ""; }).join("") + "</ul>\n";
          }
          h += "</div>\n";
        }
        h += "\n\n\n</body>\n</html>\n";
        if (o["no-split"] || o.o) { const out = o.o || base + ".html"; if (out === "-") ctx.out(h); else writeFile(ctx, out, h); }
        else { if (!ctx.fs.isDir(base + "_html")) ctx.fs.mkdir(base + "_html"); writeFile(ctx, base + "_html/index.html", h); }
        continue;
      }
      // Info output
      const bodies = texiRenderText(doc, "info");
      let s = "This is " + baseOf(o.o || base + ".info") + ", produced by makeinfo version 7.3 from " + baseOf(f) + ".\n\n";
      const tags = [];
      doc.nodes.forEach((n, k) => {
        const next = n.next || (doc.nodes[k + 1] && k === 0 ? doc.nodes[k + 1].name : (doc.nodes[k + 1] && doc.nodes[k + 1].up === n.up ? doc.nodes[k + 1].name : null));
        const prev = n.prev || (k > 0 ? doc.nodes[k - 1].name : null);
        const up = n.up || (k === 0 ? "(dir)" : "Top");
        s += "\x1f\n";
        tags.push([n.name, G.utf8ToBytes(s).length - 2]);
        s += "File: " + baseOf(o.o || base + ".info") + ",  Node: " + n.name + (k === 0 ? (next ? ",  Next: " + next : "") : (next && k + 1 < doc.nodes.length ? ",  Next: " + next : "") + (prev ? ",  Prev: " + prev : "")) + ",  Up: " + up + "\n\n" + bodies[k].replace(/\n+$/, "") + "\n\n";
      });
      s += "\x1f\nTag Table:\n" + tags.map(([n, p]) => "Node: " + n + "\x7f" + p + "\n").join("") + "\x1f\nEnd Tag Table\n\n\x1f\nLocal Variables:\ncoding: utf-8\nEnd:\n";
      const out = o.o || base + ".info";
      if (out === "-") ctx.out(s); else writeFile(ctx, out, s);
    }
    return st;
  }
  function installInfoMain(ctx) {
    const r = ctx.getopt({ short: "", long: { "info-dir": "info-dir:", "dir-file": "dir-file:", entry: "entry:", section: "section:", remove: "remove", delete: "remove", quiet: "quiet", silent: "quiet", "info-file": "info-file:", description: "description:", name: "name:" } });
    if (r.error) return ctx.usage(r.error);
    const o = r.opts;
    const infoFile = o["info-file"] || r.rest[0];
    const dirFile = o["dir-file"] || (o["info-dir"] ? join(o["info-dir"], "dir") : r.rest[1]);
    if (!infoFile) { ctx.err("install-info: No input file specified; try --help for more information.\n"); return 1; }
    if (!dirFile) { ctx.err("install-info: No dir file specified; try --help for more information.\n"); return 1; }
    const it = tryRead(ctx.fs, infoFile);
    if (it == null) { ctx.err("install-info: No such file or directory for " + infoFile + "\n"); return 1; }
    const name = baseOf(infoFile).replace(/\.info(\.gz)?$/, "");
    let dir = tryRead(ctx.fs, dirFile);
    if (dir == null) dir = "This is the file .../info/dir, which contains the\ntopmost node of the Info hierarchy, called (dir)Top.\nThe first time you invoke Info you start off looking at this node.\n\x1f\nFile: dir,\tNode: Top\tThis is the top of the INFO tree\n\n  This (the Directory node) gives a menu of major topics.\n  Typing \"q\" exits, \"H\" lists all Info commands, \"d\" returns here,\n  \"h\" gives a primer for first-timers,\n  \"mEmacs<Return>\" visits the Emacs manual, etc.\n\n  In Emacs, you can click mouse button 2 on a menu item or cross reference\n  to select it.\n\n* Menu:\n";
    const entry = o.entry || "* " + (o.name || name.charAt(0).toUpperCase() + name.slice(1)) + ": (" + name + ").".padEnd(Math.max(1, 23 - name.length - 4)) + (o.description || "The " + name + " manual.");
    const lineRe = new RegExp("^\\* [^\\n]*\\(" + name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\)[^\\n]*\\n", "m");
    if (o.remove) { if (!lineRe.test(dir)) { if (!o.quiet) ctx.err("install-info: warning: no entries found for `" + name + "'; nothing deleted\n"); return 0; } dir = dir.replace(lineRe, ""); writeFile(ctx, dirFile, dir); return 0; }
    if (lineRe.test(dir)) dir = dir.replace(lineRe, entry + "\n");
    else { const sec = o.section || "Miscellaneous"; if (dir.indexOf("\n" + sec + "\n") < 0) dir = dir.replace(/\n*$/, "\n\n" + sec + "\n"); dir = dir.replace("\n" + sec + "\n", "\n" + sec + "\n" + entry + "\n"); }
    writeFile(ctx, dirFile, dir);
    return 0;
  }
  /* ---- indent ---- */
  function cTokens(src) {
    // tokens with comments and preprocessor lines kept: {k, v, nl (newlines before)}
    const out = [];
    let i = 0, nl = 0;
    while (i < src.length) {
      const c = src[i];
      if (c === "\n") { nl++; i++; continue; }
      if (c === " " || c === "\t" || c === "\r") { i++; continue; }
      if (c === "#" && (out.length === 0 || nl > 0)) { let j = i; while (j < src.length && (src[j] !== "\n" || src[j - 1] === "\\")) j++; out.push({ k: "pp", v: src.slice(i, j), nl }); nl = 0; i = j; continue; }
      if (src.startsWith("/*", i)) { const j = src.indexOf("*/", i + 2); const e = j < 0 ? src.length : j + 2; out.push({ k: "cm", v: src.slice(i, e), nl }); nl = 0; i = e; continue; }
      if (src.startsWith("//", i)) { let j = src.indexOf("\n", i); if (j < 0) j = src.length; out.push({ k: "cm", v: src.slice(i, j), nl, line: true }); nl = 0; i = j; continue; }
      if (c === '"' || c === "'") { let j = i + 1; while (j < src.length && src[j] !== c) { if (src[j] === "\\") j++; j++; } out.push({ k: c === '"' ? "str" : "chr", v: src.slice(i, j + 1), nl }); nl = 0; i = j + 1; continue; }
      if (/[A-Za-z_]/.test(c)) { let j = i; while (j < src.length && /\w/.test(src[j])) j++; out.push({ k: "id", v: src.slice(i, j), nl }); nl = 0; i = j; continue; }
      if (/[0-9]/.test(c) || (c === "." && /[0-9]/.test(src[i + 1]))) { let j = i; while (j < src.length && /[\w.]/.test(src[j])) j++; out.push({ k: "num", v: src.slice(i, j), nl }); nl = 0; i = j; continue; }
      let p = null; for (const P of PUNCTS) if (src.startsWith(P, i)) { p = P; break; }
      p = p || c;
      out.push({ k: "p", v: p, nl }); nl = 0; i += p.length;
    }
    return out;
  }
  function indentC(src, style) {
    const S = style === "kr" ? { ind: 4, gnu: false, callSpace: false, fnNl: false }
      : style === "linux" ? { ind: 8, gnu: false, callSpace: false, fnNl: false }
      : style === "orig" ? { ind: 4, gnu: false, callSpace: false, fnNl: true }
      : { ind: 2, gnu: true, callSpace: true, fnNl: true };
    const toks = cTokens(src);
    let p = 0;
    const peek = (k) => toks[p + (k || 0)];
    const isV = (t, v) => t && t.v === v;
    // ---- parse into a small tree ----
    function untilSemi() { const out = []; let d = 0; while (p < toks.length) { const t = toks[p++]; out.push(t); if (t.v === "(" || t.v === "[" || t.v === "{") d++; else if (t.v === ")" || t.v === "]" || t.v === "}") d--; else if (t.v === ";" && d <= 0) break; } return out; }
    function parenGroup() { const out = []; let d = 0; while (p < toks.length) { const t = toks[p++]; out.push(t); if (t.v === "(") d++; else if (t.v === ")") { d--; if (!d) break; } } return out; }
    function block() { p++; const items = []; while (p < toks.length && !isV(peek(), "}")) items.push(stmt()); p++; return { k: "block", items }; }
    function stmt() {
      const t = peek();
      if (!t) return { k: "simple", toks: [] };
      if (t.k === "pp") { p++; return { k: "pp", v: t.v }; }
      if (t.k === "cm") { p++; return { k: "cm", v: t.v }; }
      if (t.v === "{") return block();
      if (t.v === "if") { p++; const cond = parenGroup(); const a = stmt(); let b = null; if (isV(peek(), "else")) { p++; b = stmt(); } return { k: "if", cond, a, b }; }
      if (t.v === "for" || t.v === "while" || t.v === "switch") { p++; const cond = parenGroup(); if (isV(peek(), ";")) { p++; return { k: t.v, cond, body: { k: "simple", toks: [{ v: ";", k: "p" }] }, empty: true }; } return { k: t.v, cond, body: stmt() }; }
      if (t.v === "do") { p++; const body = stmt(); p++; const cond = parenGroup(); if (isV(peek(), ";")) p++; return { k: "do", body, cond }; }
      if ((t.v === "case" || t.v === "default")) { const out = []; while (p < toks.length && !isV(peek(), ":")) out.push(toks[p++]); p++; return { k: "label", toks: out }; }
      if (t.k === "id" && isV(peek(1), ":") && !isV(peek(2), ":")) { p += 2; return { k: "label", toks: [t], goto: true }; }
      return { k: "simple", toks: untilSemi() };
    }
    const top = [];
    while (p < toks.length) {
      const t = peek();
      if (t.k === "pp" || t.k === "cm") { p++; top.push({ k: t.k, v: t.v, nl: t.nl }); continue; }
      // a function definition: tokens up to ")" followed by "{"
      const start = p;
      let d = 0, j = p, isFn = false;
      for (; j < toks.length; j++) { const v = toks[j].v; if (v === "(") d++; else if (v === ")") { d--; if (!d && toks[j + 1] && toks[j + 1].v === "{") { isFn = true; break; } } else if ((v === ";" || v === "{" || v === "=") && !d) break; }
      if (isFn) { const head = toks.slice(start, j + 1); p = j + 1; const body = block(); top.push({ k: "fn", head, body, nl: t.nl }); continue; }
      const decl = untilSemi();
      top.push({ k: "decl", toks: decl, nl: t.nl });
    }
    // ---- printing ----
    const lines = [];
    const tab = (n) => "\t".repeat(Math.floor(n / 8)) + " ".repeat(n % 8);
    const out = (n, s) => lines.push(tab(n) + s);
    const KW = /^(if|for|while|switch|return|sizeof|case|do|else)$/;
    const TYPES = /^(int|char|long|short|float|double|void|unsigned|signed|const|struct|union|enum|static|extern|size_t|FILE|bool|_Bool|register|volatile|inline)$/;
    function join(ts) {
      let s = "";
      let prev = null;
      let depth = 0;
      for (let i = 0; i < ts.length; i++) {
        const t = ts[i], v = t.v;
        let sp = true;
        const pv = prev ? prev.v : null;
        if (t.k === "p" && /^(\*|&|-|\+|!|~|\+\+|--)$/.test(v) && !(prev && (prev.k === "id" && !KW.test(pv) && !TYPES.test(pv) || prev.k === "num" || prev.k === "str" || prev.k === "chr" || pv === ")" && !prev.cast || pv === "]"))) t.unary = true;
        const prevIsValue = prev && (prev.k === "id" && !KW.test(pv) && !TYPES.test(pv) || prev.k === "num" || prev.k === "str" || prev.k === "chr" || pv === ")" || pv === "]");
        if (!prev) sp = false;
        else if (v === ")" || v === "]" || v === ";" || v === "," || v === "." || v === "->" || pv === "." || pv === "->") sp = false;
        else if (v === "[") sp = false;
        else if (v === "(") sp = prev.k === "id" && !KW.test(pv) && !TYPES.test(pv) ? S.callSpace : true;
        else if (pv === "(" || pv === "[") sp = false;
        else if ((v === "++" || v === "--") && prevIsValue) sp = false;
        else if ((pv === "++" || pv === "--") && prev.unary) sp = false;
        else if (prev.unary) sp = false;
        if (pv === ")" && prev.cast) sp = true;
        if (v === "(" && ts[i + 1] && ts[i + 1].k === "id" && TYPES.test(ts[i + 1].v)) { let k = i + 1; while (ts[k] && (ts[k].k === "id" || ts[k].v === "*")) k++; if (ts[k] && ts[k].v === ")" && (!prev || !(prev.k === "id" && !KW.test(pv)))) ts[k].cast = true; }
        if (t.unary && (v === "*" || v === "&") && prev && prev.k === "id" && TYPES.test(pv)) sp = true;
        if (v === "(") depth++; else if (v === ")") depth--;
        s += (sp ? " " : "") + v;
        prev = t;
      }
      return s;
    }
    function body(st, n, isElse) {
      // print a statement that is the body of if/for/while at indentation n (the keyword's column)
      if (st.k === "block") {
        if (S.gnu) { out(n + 2, "{"); printItems(st.items, n + 4); out(n + 2, "}"); }
        else { lines[lines.length - 1] += " {"; printItems(st.items, n + S.ind); out(n, "}"); }
        return;
      }
      void isElse;
      printStmt(st, n + S.ind);
    }
    function printItems(items, n) { for (const it of items) printStmt(it, n); }
    function printStmt(st, n) {
      switch (st.k) {
        case "pp": lines.push(st.v); return;
        case "cm": out(n, st.v); return;
        case "simple": out(n, join(st.toks)); return;
        case "label": out(st.goto ? 0 : n - (S.gnu ? 0 : 0), join(st.toks) + ":"); return;
        case "block": out(n, "{"); printItems(st.items, n + S.ind); out(n, "}"); return;
        case "if": {
          out(n, "if " + join(st.cond));
          body(st.a, n);
          if (st.b) {
            if (!S.gnu && st.a.k === "block") { lines[lines.length - 1] += " else"; }
            else out(n, "else");
            if (st.b.k === "if") { const save = lines.length; printStmt(st.b, n); const first = lines[save].trim(); lines.splice(save, 1); lines[lines.length - (lines.length - save)] = lines[save - 1] + " " + first; lines.splice(save - 1, 1); }
            else body(st.b, n);
          }
          return;
        }
        case "for": case "while": case "switch":
          out(n, st.k + " " + join(st.cond));
          if (st.empty) { lines[lines.length - 1] += S.gnu ? "" : ""; out(n + S.ind, ";"); return; }
          if (st.k === "switch" && st.body.k === "block") {
            if (S.gnu) { out(n + 2, "{"); for (const it of st.body.items) printStmt(it, it.k === "label" ? n + 2 : n + 4); out(n + 2, "}"); }
            else { lines[lines.length - 1] += " {"; for (const it of st.body.items) printStmt(it, it.k === "label" ? n : n + S.ind); out(n, "}"); }
            return;
          }
          body(st.body, n);
          return;
        case "do":
          out(n, "do");
          body(st.body, n);
          if (!S.gnu && st.body.k === "block") lines[lines.length - 1] += " while " + join(st.cond) + ";";
          else out(n, "while " + join(st.cond) + ";");
          return;
      }
    }
    top.forEach((it, k) => {
      if (k && it.nl > 1 && lines.length) lines.push("");
      if (it.k === "pp" || it.k === "cm") { lines.push(it.v); return; }
      if (it.k === "decl") { lines.push(join(it.toks)); return; }
      // function: split return type from name
      const h = it.head;
      let nameAt = h.findIndex((t, i) => t.k === "id" && h[i + 1] && h[i + 1].v === "(");
      const typePart = h.slice(0, nameAt), rest = h.slice(nameAt);
      let ty = join(typePart);
      let stars = "";
      while (/\*$/.test(ty)) { stars += "*"; ty = ty.slice(0, -1).replace(/\s+$/, ""); }
      if (S.fnNl) { lines.push(ty + (stars ? " " + stars : "")); lines.push(join(rest)); }
      else lines.push(ty + " " + stars + join(rest));
      lines.push("{");
      printItems(it.body.items, S.gnu ? 2 : S.ind);
      lines.push("}");
    });
    return lines.join("\n").replace(/\n{3,}/g, "\n\n") + "\n";
  }
  function indentMain(ctx) {
    const args = ctx.args.slice();
    let style = "gnu", st = false, out = null;
    const files = [];
    for (let i = 0; i < args.length; i++) {
      const a = args[i];
      if (a === "-kr" || a === "--k-and-r-style") style = "kr";
      else if (a === "-linux" || a === "--linux-style") style = "linux";
      else if (a === "-gnu" || a === "--gnu-style") style = "gnu";
      else if (a === "-orig" || a === "--original") style = "orig";
      else if (a === "-st" || a === "--standard-output") st = true;
      else if (a === "-o" || a === "--output-file") out = args[++i];
      else if (a === "--version" || a === "-version") { ctx.out("GNU indent 2.2.13\n"); return 0; }
      else if (a === "--help" || a === "-h") { ctx.out(G.helpText("indent")); return 0; }
      else if (/^-/.test(a)) { /* other formatting options are accepted and ignored */ }
      else files.push(a);
    }
    if (!files.length) { ctx.out(indentC(ctx.stdin, style)); return 0; }
    for (const f of files) {
      const t = tryRead(ctx.fs, f);
      if (t == null) { ctx.err("indent: can't open " + f + "\n"); return 1; }
      const res = indentC(t, style);
      if (st) ctx.out(res);
      else if (out) writeFile(ctx, out, res);
      else { writeFile(ctx, f + "~", t); writeFile(ctx, f, res); }
    }
    return 0;
  }
  /* ---- cflow ---- */
  function cflowMain(ctx) {
    const r = ctx.getopt({ short: "rxnd:o:Tbm:i:", long: { reverse: "r", xref: "x", number: "n", depth: "d:", output: "o:", tree: "T", brief: "b", main: "m:", "omit-arguments": "omit-arguments", "no-main": "no-main", "all": "A", "print-level": "l" } });
    if (r.error) return ctx.usage(r.error);
    const o = r.opts;
    if (!r.rest.length) { ctx.err("cflow: no input files\n"); return 1; }
    const defs = new Map(), order = [];
    for (const f of r.rest) {
      const t = tryRead(ctx.fs, f);
      if (t == null) { ctx.err("cflow: cannot open file `" + f + "'\n"); return 1; }
      const src = t.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (c) => c.replace(/[^\n]/g, " ")).replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/g, '""').replace(/^\s*#[^\n]*/gm, "");
      // find top-level function definitions: "type name(args) {"
      let depth = 0;
      const re = /([A-Za-z_][\w\s*]*?)\b([A-Za-z_]\w*)\s*\(([^()]*)\)\s*\{/g;
      let i = 0;
      while (i < src.length) {
        if (src[i] === "{") depth++;
        else if (src[i] === "}") depth--;
        if (depth === 0) {
          re.lastIndex = i;
          const m = re.exec(src);
          if (m && src.slice(i, m.index).trim() === "" || (m && m.index === i)) { /* matched at i */ }
          if (m && /^[\s;}]*$/.test(src.slice(i, m.index)) && !/\b(if|for|while|switch|return)\b/.test(m[2])) {
            const bodyStart = m.index + m[0].length - 1;
            let d = 0, j = bodyStart;
            for (; j < src.length; j++) { if (src[j] === "{") d++; else if (src[j] === "}") { d--; if (!d) break; } }
            const body = src.slice(bodyStart, j + 1);
            const line = src.slice(0, m.index + m[0].indexOf(m[2])).split("\n").length;
            const sig = (m[1].trim().replace(/\s+/g, " ") + " " + m[2] + " (" + m[3].trim().replace(/\s+/g, " ").replace(/\s*,\s*/g, ", ") + ")").replace(/\s+\*/g, " *").replace(/\*\s+/g, "*").replace(/(\w)\*/g, "$1 *").replace(/^\s+/, "");
            const calls = [];
            const cre = /\b([A-Za-z_]\w*)\s*\(/g; let cm;
            while ((cm = cre.exec(body))) if (!/^(if|for|while|switch|return|sizeof)$/.test(cm[1]) && !calls.includes(cm[1])) calls.push(cm[1]);
            const isStatic = /\bstatic\b/.test(m[1]);
            defs.set(m[2], { name: m[2], sig: sig.replace(/^static /, isStatic ? "static " : ""), file: f, line, calls, isStatic });
            order.push(m[2]);
            i = j + 1; continue;
          }
        }
        i++;
      }
    }
    let out = "";
    const maxDepth = o.d ? +o.d : Infinity;
    const label = (n) => { const d = defs.get(n); return n + "()" + (d && !o.b ? " <" + d.sig + " at " + d.file + ":" + d.line + ">" : ""); };
    let lineNo = 0;
    const printed = new Set();
    const walk = (n, depth, path) => {
      if (depth >= maxDepth) return;
      const d = defs.get(n);
      const rec = path.includes(n);
      lineNo++;
      const pre = o.n ? pad(lineNo, 4) + " " : "";
      const seen = printed.has(n) && d && d.calls.length;
      out += pre + "    ".repeat(depth) + label(n) + (rec ? " (recursive: see " + (path.indexOf(n) + 1) + ")" : "") + (seen && o.b ? ":" : "") + (d && d.calls.length && !rec && !(seen && o.b) ? ":" : "") + "\n";
      if (!d || rec || (seen && o.b)) return;
      printed.add(n);
      for (const c of d.calls) walk(c, depth + 1, path.concat([n]));
    };
    if (o.x) {
      const refs = new Map();
      for (const d of defs.values()) { (refs.get(d.name) || refs.set(d.name, []).get(d.name)).push(d.name + " * " + d.file + ":" + d.line + " " + d.sig); }
      const lines = [];
      for (const d of defs.values()) { lines.push(d.name + " * " + d.file + ":" + d.line + " " + d.sig); for (const c of d.calls) lines.push(c + " " + d.file + ":" + d.line); }
      ctx.out(lines.sort().join("\n") + "\n");
      return 0;
    }
    if (o.r) {
      const callers = new Map();
      for (const d of defs.values()) for (const c of d.calls) (callers.get(c) || callers.set(c, []).get(c)).push(d.name);
      const all = [...new Set([...defs.keys(), ...callers.keys()])].sort();
      for (const n of all) {
        out += label(n) + (callers.get(n) ? ":" : "") + "\n";
        for (const c of callers.get(n) || []) out += "    " + label(c) + "\n";
      }
    } else {
      const start = o.m || "main";
      if (defs.has(start) && !o["no-main"]) walk(start, 0, []);
      else for (const n of order) { const called = [...defs.values()].some((d) => d.calls.includes(n)); if (!called) walk(n, 0, []); }
    }
    if (o.o) writeFile(ctx, o.o, out); else ctx.out(out);
    return 0;
  }

  /* ---------------------------------------------------------------- */
  /* bison / yacc: a real LALR(1) parser generator (small)              */
  /* ---------------------------------------------------------------- */
  function bisonParse(text, file) {
    const errs = [];
    const g = { prologue: "", epilogue: "", tokens: [], prec: new Map(), rules: [], start: null, union: null, types: new Map(), expect: null };
    const lines = text.split("\n");
    let i = 0, section = 0;
    let level = 0;
    // declarations
    for (; i < lines.length; i++) {
      const l = lines[i];
      if (/^%%/.test(l)) { i++; break; }
      if (/^%\{/.test(l)) { const body = []; i++; while (i < lines.length && !/^%\}/.test(lines[i])) body.push(lines[i++]); g.prologue += "#line " + (i - body.length + 1) + ' "' + file + '"\n' + body.join("\n") + "\n"; g.prologueLine = i - body.length + 1; continue; }
      let m;
      if ((m = /^%(token|left|right|nonassoc|precedence)\b(?:\s*<\w+>)?\s*(.*)$/.exec(l))) {
        const names = m[2].replace(/\/\*.*?\*\//g, "").trim().split(/\s+/).filter(Boolean).filter((x) => !/^\d+$/.test(x) && !/^"/.test(x));
        if (m[1] !== "token") { level++; for (const n of names) g.prec.set(n, { level, assoc: m[1] }); }
        for (const n of names) if (!/^'/.test(n) && !g.tokens.includes(n)) g.tokens.push(n);
        continue;
      }
      if ((m = /^%start\s+(\w+)/.exec(l))) { g.start = m[1]; continue; }
      if ((m = /^%expect\s+(\d+)/.exec(l))) { g.expect = +m[1]; continue; }
      if ((m = /^%union\s*(.*)$/.exec(l))) { let body = m[1]; let d = (body.match(/\{/g) || []).length - (body.match(/\}/g) || []).length; while (d > 0 && ++i < lines.length) { body += "\n" + lines[i]; d += (lines[i].match(/\{/g) || []).length - (lines[i].match(/\}/g) || []).length; } g.union = body; continue; }
      if ((m = /^%(type|nterm)\s*<(\w+)>\s*(.*)$/.exec(l))) { for (const n of m[3].trim().split(/\s+/)) g.types.set(n, m[2]); continue; }
      if (/^%(define|code|require|locations|defines|debug|verbose|error-verbose|pure-parser|name-prefix|output|header|language|skeleton|initial-action|destructor|printer|param|parse-param|lex-param)\b/.test(l)) { if (/^%code\s*\w*\s*\{/.test(l)) { let d = 1; while (d > 0 && ++i < lines.length) d += (lines[i].match(/\{/g) || []).length - (lines[i].match(/\}/g) || []).length; } continue; }
      if (!l.trim() || /^\s*\/\*/.test(l) || /^\s*\/\//.test(l)) continue;
      if (/^%/.test(l)) { errs.push(file + ":" + (i + 1) + ".1-" + (l.split(/\s/)[0].length) + ": error: invalid directive: '" + l.split(/\s/)[0] + "'"); continue; }
    }
    // tokens may carry type names <x>: ignore
    // rules section: tokenize until %% or EOF
    const start = i;
    let rest = [];
    for (; i < lines.length; i++) { if (/^%%/.test(lines[i])) { g.epilogue = lines.slice(i + 1).join("\n"); g.epilogueLine = i + 2; break; } rest.push(lines[i]); }
    void section;
    const src = rest.join("\n");
    let p = 0, line = start + 1;
    const tok = () => {
      for (;;) {
        while (p < src.length && /\s/.test(src[p])) { if (src[p] === "\n") line++; p++; }
        if (src.startsWith("/*", p)) { const e = src.indexOf("*/", p + 2); for (let k = p; k < (e < 0 ? src.length : e); k++) if (src[k] === "\n") line++; p = e < 0 ? src.length : e + 2; continue; }
        if (src.startsWith("//", p)) { while (p < src.length && src[p] !== "\n") p++; continue; }
        break;
      }
      if (p >= src.length) return null;
      const c = src[p];
      const L = line;
      if (c === "{") {
        let d = 0, j = p;
        for (; j < src.length; j++) {
          const ch = src[j];
          if (ch === '"' || ch === "'") { j++; while (j < src.length && src[j] !== ch) { if (src[j] === "\\") j++; j++; } continue; }
          if (src.startsWith("/*", j)) { j = src.indexOf("*/", j + 2) + 1; continue; }
          if (ch === "\n") line++;
          if (ch === "{") d++; else if (ch === "}") { d--; if (!d) break; }
        }
        const v = src.slice(p, j + 1); p = j + 1;
        return { k: "action", v, line: L };
      }
      if (c === "'") { let j = p + 1; while (j < src.length && src[j] !== "'") { if (src[j] === "\\") j++; j++; } const v = src.slice(p, j + 1); p = j + 1; return { k: "char", v, line: L }; }
      if (c === '"') { let j = p + 1; while (j < src.length && src[j] !== '"') j++; const v = src.slice(p, j + 1); p = j + 1; return { k: "str", v, line: L }; }
      if (/[A-Za-z_.]/.test(c)) { let j = p; while (j < src.length && /[\w.]/.test(src[j])) j++; const v = src.slice(p, j); p = j; return { k: "id", v, line: L }; }
      if (c === "%") { let j = p + 1; while (j < src.length && /\w/.test(src[j])) j++; const v = src.slice(p, j); p = j; return { k: "dir", v, line: L }; }
      p++;
      return { k: "p", v: c, line: L };
    };
    let t = tok();
    while (t) {
      if (t.k !== "id") { errs.push(file + ":" + t.line + ".1: error: syntax error, unexpected " + (t.k === "p" ? t.v : t.k)); t = tok(); continue; }
      const lhs = t.v;
      const lhsLine = t.line;
      t = tok();
      if (!t || t.v !== ":") { errs.push(file + ":" + lhsLine + ": error: syntax error, unexpected identifier, expecting \":\""); break; }
      if (!g.start) g.start = lhs;
      let rhs = [], action = null, prec = null, rl = lhsLine;
      t = tok();
      for (;;) {
        if (!t || t.v === ";" || t.v === "|" || (t.k === "id" && (() => { const save = p, sl = line; const n2 = tok(); p = save; line = sl; return n2 && n2.v === ":"; })())) {
          g.rules.push({ lhs, rhs, action, prec, line: rl });
          if (!t) break;
          if (t.v === "|") { rhs = []; action = null; prec = null; rl = t.line; t = tok(); continue; }
          if (t.v === ";") t = tok();
          break;
        }
        if (t.k === "action") {
          if (action != null) { // mid-rule action: turn into an empty rule
            const nt = "$@" + (g.rules.length + 1);
            g.rules.push({ lhs: nt, rhs: [], action, line: t.line, mid: true });
            rhs.push(nt);
          }
          action = t.v; t = tok(); continue;
        }
        if (t.k === "dir" && t.v === "%prec") { const n = tok(); prec = n.v; t = tok(); continue; }
        if (t.k === "dir" && t.v === "%empty") { t = tok(); continue; }
        if (action != null) { const nt = "$@" + (g.rules.length + 1); g.rules.push({ lhs: nt, rhs: [], action, line: t.line, mid: true }); rhs.push(nt); action = null; }
        rhs.push(t.k === "char" ? t.v : t.v);
        t = tok();
      }
    }
    return { g, errs };
  }
  function lalr(g) {
    // symbols
    const nts = [...new Set(g.rules.map((r) => r.lhs))];
    const isNT = (s) => nts.includes(s);
    const terms = ["$end", "error", "$undefined"];
    for (const t of g.tokens) if (!terms.includes(t)) terms.push(t);
    for (const r of g.rules) for (const s of r.rhs) if (!isNT(s) && !terms.includes(s)) terms.push(s);
    const rules = [{ lhs: "$accept", rhs: [g.start, "$end"], idx: 0 }].concat(g.rules.map((r, k) => Object.assign({ idx: k + 1 }, r)));
    // FIRST and nullable
    const nullable = new Set();
    const first = new Map(nts.concat(["$accept"]).map((n) => [n, new Set()]));
    let changed = true;
    while (changed) {
      changed = false;
      for (const r of rules) {
        let allNull = true;
        for (const s of r.rhs) {
          if (isNT(s)) { for (const x of first.get(s)) if (!first.get(r.lhs).has(x)) { first.get(r.lhs).add(x); changed = true; } if (!nullable.has(s)) { allNull = false; break; } }
          else { if (!first.get(r.lhs).has(s)) { first.get(r.lhs).add(s); changed = true; } allNull = false; break; }
        }
        if (allNull && !nullable.has(r.lhs)) { nullable.add(r.lhs); changed = true; }
      }
    }
    const firstSeq = (seq, la) => {
      const out = new Set();
      for (const s of seq) { if (!isNT(s)) { out.add(s); return out; } for (const x of first.get(s)) out.add(x); if (!nullable.has(s)) return out; }
      for (const x of la) out.add(x);
      return out;
    };
    // canonical LR(1) items, merged by core (LALR)
    const key = (it) => it.r + "." + it.d;
    const closure = (items) => {
      const map = new Map();
      const work = [];
      for (const it of items) { const k = key(it); if (!map.has(k)) map.set(k, { r: it.r, d: it.d, la: new Set(it.la) }); else for (const x of it.la) map.get(k).la.add(x); work.push(map.get(k)); }
      while (work.length) {
        const it = work.pop();
        const r = rules[it.r];
        const s = r.rhs[it.d];
        if (!s || !isNT(s)) continue;
        const la = firstSeq(r.rhs.slice(it.d + 1), it.la);
        for (const r2 of rules) {
          if (r2.lhs !== s) continue;
          const k = r2.idx + ".0";
          let e = map.get(k);
          if (!e) { e = { r: r2.idx, d: 0, la: new Set() }; map.set(k, e); }
          let grew = false;
          for (const x of la) if (!e.la.has(x)) { e.la.add(x); grew = true; }
          if (grew || e.la.size === la.size && !work.includes(e)) work.push(e);
        }
      }
      return [...map.values()];
    };
    const coreKey = (items) => items.map(key).sort().join("|");
    const states = [];
    const byCore = new Map();
    const addState = (items) => {
      const c = closure(items);
      const ck = coreKey(c);
      if (byCore.has(ck)) {
        const st = byCore.get(ck);
        let grew = false;
        for (const it of c) { const e = st.items.find((x) => x.r === it.r && x.d === it.d); for (const x of it.la) if (!e.la.has(x)) { e.la.add(x); grew = true; } }
        if (grew) st.dirty = true;
        return st;
      }
      const st = { id: states.length, items: c, trans: new Map(), dirty: true };
      states.push(st); byCore.set(ck, st);
      return st;
    };
    addState([{ r: 0, d: 0, la: new Set() }]);
    let guard = 0;
    while (states.some((s) => s.dirty) && guard++ < 5000) {
      for (const st of states.slice()) {
        if (!st.dirty) continue;
        st.dirty = false;
        const groups = new Map();
        for (const it of closure(st.items)) {
          const s = rules[it.r].rhs[it.d];
          if (!s) continue;
          if (!groups.has(s)) groups.set(s, []);
          groups.get(s).push({ r: it.r, d: it.d + 1, la: it.la });
        }
        for (const [s, items] of groups) { const t2 = addState(items); st.trans.set(s, t2.id); }
        st.items = closure(st.items);
      }
    }
    // action table
    let sr = 0, rr = 0;
    const conflicts = [];
    const precOf = (sym) => g.prec.get(sym);
    const rulePrec = (r) => { if (r.prec) return g.prec.get(r.prec); for (let k = r.rhs.length - 1; k >= 0; k--) if (!isNT(r.rhs[k])) return g.prec.get(r.rhs[k]); return null; };
    const action = states.map(() => new Map());
    for (const st of states) {
      const A = action[st.id];
      for (const [s, to] of st.trans) if (!isNT(s)) A.set(s, { k: "s", to });
      for (const it of st.items) {
        const r = rules[it.r];
        if (it.d !== r.rhs.length) continue;
        if (it.r === 0) continue;
        for (const la of it.la) {
          const ex = A.get(la);
          if (!ex) { A.set(la, { k: "r", rule: it.r }); continue; }
          if (ex.k === "s") {
            const rp = rulePrec(r), tp = precOf(la);
            if (rp && tp) {
              if (rp.level > tp.level || (rp.level === tp.level && rp.assoc === "left")) A.set(la, { k: "r", rule: it.r });
              else if (rp.level === tp.level && rp.assoc === "nonassoc") A.set(la, { k: "e" });
              continue;
            }
            sr++; conflicts.push({ k: "sr", state: st.id, tok: la, rule: it.r });
            continue;
          }
          if (ex.k === "r") { rr++; conflicts.push({ k: "rr", state: st.id, tok: la }); if (it.r < ex.rule) A.set(la, { k: "r", rule: it.r }); }
        }
      }
      if (st.items.some((it) => it.r === 0 && it.d === 1)) A.set("$end", { k: "acc" });
    }
    // useless nonterminals / rules
    return { states, rules, terms, nts, action, sr, rr, conflicts, isNT };
  }
  function bisonAction(code, rule, g) {
    // translate $$ $1 @$ into C
    const n = rule.rhs.length;
    const ty = (k) => { const sym = k === 0 ? rule.lhs : rule.rhs[k - 1]; const t = g.types.get(sym) || (g.tokTypes && g.tokTypes.get(sym)); return t && g.union ? "." + t : ""; };
    return code.replace(/\$(<\w+>)?\$/g, (a, t) => "(yyval" + (t ? "." + t.slice(1, -1) : ty(0)) + ")").replace(/\$(<\w+>)?(-?\d+)/g, (a, t, k) => "(yyvsp[" + (+k - n) + "]" + (t ? "." + t.slice(1, -1) : +k > 0 ? ty(+k) : "") + ")");
  }
  const BISON_HEAD = (ver) => "/* A Bison parser, made by GNU Bison " + ver + ".  */\n\n/* Bison implementation for Yacc-like parsers in C\n\n   Copyright (C) 1984, 1989-1990, 2000-2015, 2018-2021 Free Software Foundation,\n   Inc.\n\n   This program is free software: you can redistribute it and/or modify\n   it under the terms of the GNU General Public License as published by\n   the Free Software Foundation, either version 3 of the License, or\n   (at your option) any later version.\n\n   This program is distributed in the hope that it will be useful,\n   but WITHOUT ANY WARRANTY; without even the implied warranty of\n   MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the\n   GNU General Public License for more details.\n\n   You should have received a copy of the GNU General Public License\n   along with this program.  If not, see <https://www.gnu.org/licenses/>.  */\n\n/* As a special exception, you may create a larger work that contains\n   part or all of the Bison parser skeleton and distribute that work\n   under terms of your choice, so long as that work isn't itself a\n   parser generator using the skeleton or a modified version thereof\n   as a parser skeleton.  Alternatively, if you modify or redistribute\n   the parser skeleton itself, you may (at your option) remove this\n   special exception, which will cause the skeleton and the resulting\n   Bison output files to be licensed under the GNU General Public\n   License without this special exception.\n\n   This special exception was added by the Free Software Foundation in\n   version 2.2 of Bison.  */\n\n";
  function bisonMain(ctx) {
    const yacc = ctx.name === "yacc";
    const r = ctx.getopt({ short: "dyvo:b:p:tlW::kgx::H::", long: { defines: "H::", header: "H::", yacc: "y", verbose: "v", output: "o:", "file-prefix": "b:", "name-prefix": "p:", debug: "t", "no-lines": "l", warnings: "W::", report: "report:", graph: "g", html: "html::", xml: "x::", "token-table": "k", color: "color::", "fixed-output-files": "y" } });
    if (r.error) return ctx.usage(r.error);
    const o = r.opts;
    const y = yacc || o.y;
    if (!r.rest.length) { ctx.err(ctx.name + ": missing operand\nTry '" + ctx.name + " --help' for more information.\n"); return 1; }
    const f = r.rest[0];
    const text = tryRead(ctx.fs, f);
    if (text == null) { ctx.err(ctx.name + ": cannot open file '" + f + "': No such file or directory\n"); return 1; }
    const { g, errs } = bisonParse(text, f);
    if (!g.rules.length && !errs.length) errs.push(f + ": error: no rules in the input grammar");
    // undefined symbols
    const nts = new Set(g.rules.map((x) => x.lhs));
    for (const rl of g.rules) for (const s of rl.rhs) if (!/^'/.test(s) && !nts.has(s) && !g.tokens.includes(s) && s !== "error") errs.push(f + ":" + rl.line + ": error: symbol " + s + " is used, but is not defined as a token and has no rules");
    if (g.start && !nts.has(g.start)) errs.push(f + ": error: start symbol " + g.start + " does not derive any sentence");
    if (errs.length) { ctx.err(errs.join("\n") + "\n"); return 1; }
    const T = lalr(g);
    // conflicts
    if ((T.sr || T.rr) && g.expect !== T.sr) {
      if (T.sr) ctx.err(f + ": warning: " + T.sr + " shift/reduce conflict" + (T.sr > 1 ? "s" : "") + " [-Wconflicts-sr]\n");
      if (T.rr) ctx.err(f + ": warning: " + T.rr + " reduce/reduce conflict" + (T.rr > 1 ? "s" : "") + " [-Wconflicts-rr]\n");
      if (/counterexamples|cex/.test(o.W || "")) for (const c of T.conflicts) ctx.err(f + ": warning: " + (c.k === "sr" ? "shift/reduce" : "reduce/reduce") + " conflict on token " + c.tok + " [-Wcounterexamples]\n");
      else ctx.err(f + ": note: rerun with option '-Wcounterexamples' to generate conflict counterexamples\n");
    }
    // unused rules / tokens
    const reachable = new Set([g.start]);
    let grew = true;
    while (grew) { grew = false; for (const rl of g.rules) if (reachable.has(rl.lhs)) for (const s of rl.rhs) if (nts.has(s) && !reachable.has(s)) { reachable.add(s); grew = true; } }
    const useless = [...nts].filter((n) => !reachable.has(n));
    if (useless.length) { ctx.err(f + ": warning: " + useless.length + " nonterminal" + (useless.length > 1 ? "s" : "") + " useless in grammar [-Wother]\n"); for (const n of useless) { const rl = g.rules.find((x) => x.lhs === n); ctx.err(f + ":" + rl.line + ": warning: nonterminal useless in grammar: " + n + " [-Wother]\n"); } }
    // token numbers
    const tokNum = new Map([["$end", 0], ["error", 256], ["$undefined", 257]]);
    let tn = 258;
    for (const t of g.tokens) tokNum.set(t, tn++);
    for (const t of T.terms) if (/^'/.test(t)) tokNum.set(t, charValue(t));
    const base = o.b ? o.b : stripExt(baseOf(f));
    const outC = o.o || (y ? "y.tab.c" : base + ".tab.c");
    const outH = typeof o.H === "string" && o.H ? o.H : o.o ? o.o.replace(/\.c$/, ".h") : y ? "y.tab.h" : base + ".tab.h";
    const wantH = o.d || o.H != null;
    // symbol indexes for the table
    const syms = T.terms.concat(T.nts);
    const symIdx = new Map(syms.map((s, k) => [s, k]));
    const NS = syms.length, NT = T.terms.length;
    const ver = "3.8.2";
    const tokenEnum = g.tokens.map((t) => "    " + t + " = " + tokNum.get(t) + ",").join("\n");
    const yystype = g.union ? "union YYSTYPE\n" + g.union.replace(/^\s*/, "") + ";\ntypedef union YYSTYPE YYSTYPE;" : "typedef int YYSTYPE;";
    let hdr = "/* Token kinds.  */\n#ifndef YYTOKENTYPE\n# define YYTOKENTYPE\n  enum yytokentype\n  {\n    YYEMPTY = -2,\n    YYEOF = 0,                     /* \"end of file\"  */\n    YYerror = 256,                 /* error  */\n    YYUNDEF = 257,                 /* \"invalid token\"  */\n" + tokenEnum + "\n  };\n  typedef enum yytokentype yytoken_kind_t;\n#endif\n";
    if (y) hdr += "/* Token kinds.  */\n#define YYEMPTY -2\n#define YYEOF 0\n#define YYerror 256\n#define YYUNDEF 257\n" + g.tokens.map((t) => "#define " + t + " " + tokNum.get(t) + "\n").join("");
    hdr += "\n/* Value type.  */\n#if ! defined YYSTYPE && ! defined YYSTYPE_IS_DECLARED\n" + yystype + "\n# define YYSTYPE_IS_TRIVIAL 1\n# define YYSTYPE_IS_DECLARED 1\n#endif\n\n\nextern YYSTYPE yylval;\n\n\nint yyparse (void);\n\n";
    // tables
    const table = [];
    for (const st of T.states) {
      for (let k = 0; k < NS; k++) {
        const s = syms[k];
        if (k < NT) { const a = T.action[st.id].get(s); table.push(!a ? 0 : a.k === "s" ? a.to + 1 : a.k === "r" ? -a.rule : a.k === "acc" ? 32000 : 0); }
        else table.push(st.trans.has(s) ? st.trans.get(s) + 1 : 0);
      }
    }
    // default reductions: a state whose only action is one reduction reduces on any token
    const defRed = T.states.map((st) => { const acts = [...T.action[st.id].values()]; const reds = [...new Set(acts.filter((a) => a.k === "r").map((a) => a.rule))]; return reds.length === 1 && !acts.some((a) => a.k === "s" || a.k === "acc") ? reds[0] : 0; });
    const maxTok = Math.max(258, ...[...tokNum.values()]) + 1;
    const translate = new Array(maxTok).fill(symIdx.get("$undefined"));
    for (const [t, n] of tokNum) if (symIdx.has(t)) translate[n] = symIdx.get(t);
    const actions = T.rules.slice(1).map((rl) => (rl.action ? "  case " + rl.idx + ": /* " + rl.lhs + ": " + (rl.rhs.join(" ") || "%empty") + "  */\n#line " + rl.line + ' "' + f + '"\n' + "                " + bisonAction(rl.action, rl, g) + "\n    break;\n\n" : "")).join("");
    const arr = (name, type, a, per) => "static const " + type + " " + name + "[" + a.length + "] =\n{\n" + chunk(a, per || 10).map((c) => "  " + c.map((x) => pad(x, 5)).join(",")).join(",\n") + "\n};\n";
    let c = BISON_HEAD(ver);
    c += "/* C LALR(1) parser skeleton written by Richard Stallman, by\n   simplifying the original so-called \"semantic\" parser.  */\n\n/* DO NOT RELY ON FEATURES THAT ARE NOT DOCUMENTED in the manual,\n   especially those whose name start with YY_ or yy_.  They are\n   private implementation details that can be changed or removed.  */\n\n";
    c += "/* Identify Bison output, and Bison version.  */\n#define YYBISON 30802\n\n/* Bison version string.  */\n#define YYBISON_VERSION \"" + ver + "\"\n\n/* Skeleton name.  */\n#define YYSKELETON_NAME \"yacc.c\"\n\n/* Pure parsers.  */\n#define YYPURE 0\n\n";
    c += "/* First part of user prologue.  */\n" + g.prologue + "\n";
    c += "#line " + (c.split("\n").length + 1) + ' "' + outC + '"\n\n';
    c += hdr;
    c += "/* (Carino Learn sandbox: a compact table-driven LALR(1) parser.  The tables\n   below were computed by bison from " + f + ".)  */\n\n";
    c += "#define YYNSTATES " + T.states.length + "\n#define YYNSYMS " + NS + "\n#define YYNTOKENS " + NT + "\n#define YYMAXUTOK " + (maxTok - 1) + "\n#define YYACCEPT_ACTION 32000\n\n";
    c += arr("yytranslate", "short", translate, 16) + "\n";
    c += arr("yytable", "short", table, NS) + "\n";
    c += arr("yyr1", "short", T.rules.map((x) => (x.idx === 0 ? 0 : symIdx.get(x.lhs))), 12) + "\n";
    c += arr("yyr2", "short", T.rules.map((x) => x.rhs.length), 12) + "\n";
    c += arr("yydefact", "short", defRed, 12) + "\n";
    c += "YYSTYPE yylval;\nint yychar;\nint yynerrs;\n\n";
    c += "#ifndef YYINITDEPTH\n# define YYINITDEPTH 200\n#endif\n\n";
    c += "int\nyyparse (void)\n{\n  int yystate = 0;\n  int yyss[YYINITDEPTH];\n  YYSTYPE yyvs[YYINITDEPTH];\n  int *yyssp = yyss;\n  YYSTYPE *yyvsp = yyvs;\n  int yytoken;\n  int yyn;\n  int yylen;\n  YYSTYPE yyval;\n\n  *yyssp = 0;\n  yychar = YYEMPTY;\n  yynerrs = 0;\n\n yybackup:\n  yyn = yydefact[yystate];\n  if (yyn > 0)\n    goto yyreduce;\n  if (yychar == YYEMPTY)\n    yychar = yylex ();\n  if (yychar <= YYEOF)\n    yytoken = 0;\n  else if (yychar >= 0 && yychar <= YYMAXUTOK)\n    yytoken = yytranslate[yychar];\n  else\n    yytoken = 2;\n  yyn = yytable[yystate * YYNSYMS + yytoken];\n  if (yyn == YYACCEPT_ACTION)\n    return 0;\n  if (yyn == 0)\n    {\n      ++yynerrs;\n      yyerror (\"syntax error\");\n      return 1;\n    }\n  if (yyn > 0)\n    {\n      yystate = yyn - 1;\n      *++yyssp = yystate;\n      *++yyvsp = yylval;\n      yychar = YYEMPTY;\n      if (yyssp >= yyss + YYINITDEPTH - 1)\n        {\n          yyerror (\"memory exhausted\");\n          return 2;\n        }\n      goto yybackup;\n    }\n  yyn = -yyn;\n\n yyreduce:\n  yylen = yyr2[yyn];\n  if (yylen > 0)\n    yyval = yyvsp[1 - yylen];\n  switch (yyn)\n    {\n" + actions + "      default: break;\n    }\n  yyssp -= yylen;\n  yyvsp -= yylen;\n  yystate = yytable[*yyssp * YYNSYMS + yyr1[yyn]] - 1;\n  *++yyssp = yystate;\n  *++yyvsp = yyval;\n  goto yybackup;\n}\n\n";
    if (g.epilogue) c += "#line " + g.epilogueLine + ' "' + f + '"\n' + g.epilogue + "\n";
    writeFile(ctx, outC, c);
    if (wantH) writeFile(ctx, outH, "/* A Bison parser, made by GNU Bison " + ver + ".  */\n\n/* Bison interface for Yacc-like parsers in C\n\n   Copyright (C) 1984, 1989-1990, 2000-2015, 2018-2021 Free Software Foundation,\n   Inc.\n*/\n\n#ifndef YY_YY_" + cname(baseOf(outH)) + "_INCLUDED\n# define YY_YY_" + cname(baseOf(outH)) + "_INCLUDED\n/* Debug traces.  */\n#ifndef YYDEBUG\n# define YYDEBUG 0\n#endif\n#if YYDEBUG\nextern int yydebug;\n#endif\n\n" + hdr + "\n#endif /* !YY_YY_" + cname(baseOf(outH)) + "_INCLUDED  */\n");
    if (o.v || o.report) {
      let s = "";
      if (T.sr || T.rr) s += T.states.filter((st) => T.conflicts.some((cf) => cf.state === st.id)).map((st) => "State " + st.id + " conflicts: " + T.conflicts.filter((cf) => cf.state === st.id && cf.k === "sr").length + " shift/reduce").join("\n") + "\n\n\n";
      s += "Grammar\n\n" + T.rules.map((x) => pad(x.idx, 4) + " " + x.lhs + ": " + (x.rhs.join(" ") || "%empty")).join("\n") + "\n\n\n";
      s += "Terminals, with rules where they appear\n\n" + T.terms.map((t) => "    " + t + " (" + tokNum.get(t) + ")").join("\n") + "\n\n\n";
      for (const st of T.states) {
        s += "State " + st.id + "\n\n";
        for (const it of st.items.filter((x) => x.d > 0 || x.r === 0)) { const x = T.rules[it.r]; s += pad(it.r, 4) + " " + x.lhs + ": " + x.rhs.slice(0, it.d).concat(["\u2022"], x.rhs.slice(it.d)).join(" ") + "\n"; }
        s += "\n";
        for (const [sym, a] of T.action[st.id]) s += "    " + rpad(sym, 10) + " " + (a.k === "s" ? "shift, and go to state " + a.to : a.k === "r" ? "reduce using rule " + a.rule + " (" + T.rules[a.rule].lhs + ")" : a.k === "acc" ? "accept" : "error (nonassociative)") + "\n";
        for (const [sym, to] of st.trans) if (T.isNT(sym)) s += "    " + rpad(sym, 10) + " go to state " + to + "\n";
        s += "\n\n";
      }
      writeFile(ctx, (y ? "y" : base) + ".output", s);
    }
    return 0;
  }
  function chunk(a, n) { const out = []; for (let i = 0; i < a.length; i += n) out.push(a.slice(i, i + n)); return out; }

  /* ---------------------------------------------------------------- */
  /* flex: a real (small) scanner generator                             */
  /* ---------------------------------------------------------------- */
  class FlexErr { constructor(msg, kind) { this.message = msg; this.kind = kind; } }
  function flexRegex(src, defs, depth) {
    // parse a flex regular expression into an NFA fragment builder AST
    let p = 0;
    const peek = () => src[p];
    const classOf = (body) => {
      const set = new Set();
      let neg = false, i = 0;
      if (body[0] === "^") { neg = true; i = 1; }
      const take = () => { let c = body[i++]; if (c === "\\") { const e = body[i++]; c = ({ n: "\n", t: "\t", r: "\r", f: "\f", v: "\v", "0": "\0" })[e] != null ? ({ n: "\n", t: "\t", r: "\r", f: "\f", v: "\v", "0": "\0" })[e] : e; } return c.charCodeAt(0); };
      while (i < body.length) {
        if (body.startsWith("[:", i) && body.indexOf(":]", i) > i) { const e = body.indexOf(":]", i); const nm = body.slice(i + 2, e); i = e + 2; if (!/^(alpha|digit|alnum|space|upper|lower|punct|xdigit|blank|cntrl|graph|print)$/.test(nm)) throw new FlexErr("bad character class expression: [:" + nm + ":]"); if (nm === "blank") { set.add(32); set.add(9); continue; } if (nm === "cntrl" || nm === "graph" || nm === "print") { for (let c = 0; c < 128; c++) if ((nm === "cntrl") === (c < 32 || c === 127) && (nm !== "graph" || c > 32) && (nm === "cntrl" || c >= 32 && c < 127)) set.add(c); continue; } for (let c = 0; c < 256; c++) { const ch = String.fromCharCode(c); if ((nm === "alpha" && /[A-Za-z]/.test(ch)) || (nm === "digit" && /\d/.test(ch)) || (nm === "alnum" && /[A-Za-z0-9]/.test(ch)) || (nm === "space" && /[ \t\n\r\f\v]/.test(ch)) || (nm === "upper" && /[A-Z]/.test(ch)) || (nm === "lower" && /[a-z]/.test(ch)) || (nm === "punct" && /[!-\/:-@\[-`{-~]/.test(ch)) || (nm === "xdigit" && /[0-9A-Fa-f]/.test(ch))) set.add(c); } continue; }
        const a = take();
        if (body[i] === "-" && i + 1 < body.length) { i++; const b = take(); if (b < a) throw new FlexErr("negative range in character class"); for (let c = a; c <= b; c++) set.add(c); }
        else set.add(a);
      }
      if (neg) { const s2 = new Set(); for (let c = 0; c < 256; c++) if (!set.has(c) && c !== 10) s2.add(c); return s2; }
      return set;
    };
    function atom() {
      const c = src[p];
      if (c === "(") { p++; const e = alt(); if (src[p] !== ")") throw new FlexErr("unrecognized rule"); p++; return e; }
      if (c === "[") {
        let j = p + 1; if (src[j] === "^") j++; if (src[j] === "]") j++;
        while (j < src.length && src[j] !== "]") { if (src[j] === "\\") j++; else if (src.startsWith("[:", j) && src.indexOf(":]", j) > j) { j = src.indexOf(":]", j) + 1; } j++; }
        if (j >= src.length) throw new FlexErr("bad character class", true);
        const body = src.slice(p + 1, j); p = j + 1; return { k: "set", set: classOf(body) };
      }
      if (c === '"') { let j = p + 1, s = ""; while (j < src.length && src[j] !== '"') { if (src[j] === "\\") { j++; s += ({ n: "\n", t: "\t" })[src[j]] || src[j]; } else s += src[j]; j++; } if (j >= src.length) throw new FlexErr("missing quote", "next"); p = j + 1; return { k: "seq", items: [...s].map((ch) => ({ k: "set", set: new Set([ch.charCodeAt(0)]) })) }; }
      if (c === "{" && /^[A-Za-z_]/.test(src[p + 1] || "")) {
        const e = src.indexOf("}", p);
        if (e < 0) throw new FlexErr("unrecognized rule");
        const nm = src.slice(p + 1, e); p = e + 1;
        if (!defs.has(nm)) throw new FlexErr("undefined definition {" + nm + "}");
        if ((depth || 0) > 20) throw new FlexErr("unrecognized rule");   // a definition that uses itself
        return flexRegex(defs.get(nm), defs, (depth || 0) + 1);
      }
      if (c === ".") { p++; const s = new Set(); for (let k = 0; k < 256; k++) if (k !== 10) s.add(k); return { k: "set", set: s }; }
      if (c === "\\") { p++; const e = src[p++]; const map = { n: 10, t: 9, r: 13, f: 12, v: 11, "0": 0, a: 7, b: 8 }; return { k: "set", set: new Set([map[e] != null ? map[e] : e.charCodeAt(0)]) }; }
      p++;
      return { k: "set", set: new Set([c.charCodeAt(0)]) };
    }
    function post() {
      let a = atom();
      for (;;) {
        const c = src[p];
        if (c === "*") { p++; a = { k: "star", a }; }
        else if (c === "+") { p++; a = { k: "seq", items: [a, { k: "star", a }] }; }
        else if (c === "?") { p++; a = { k: "alt", items: [a, { k: "seq", items: [] }] }; }
        else if (c === "{" && /^\{\d/.test(src.slice(p))) {
          const e = src.indexOf("}", p);
          if (e < 0) throw new FlexErr("unrecognized rule");
          const [mn, mx] = src.slice(p + 1, e).split(",").map((x) => (x === "" ? null : +x)); p = e + 1;
          if (!(mn >= 0) || (mx != null && mx < mn) || mn > 1000 || mx > 1000) throw new FlexErr("bad iteration values");
          const items = []; for (let k = 0; k < mn; k++) items.push(a);
          if (mx === undefined) { /* exactly mn */ } else if (mx === null) items.push({ k: "star", a }); else for (let k = mn; k < mx; k++) items.push({ k: "alt", items: [a, { k: "seq", items: [] }] });
          a = { k: "seq", items };
        } else break;
      }
      return a;
    }
    function seq() { const items = []; while (p < src.length && src[p] !== "|" && src[p] !== ")") items.push(post()); return { k: "seq", items }; }
    function alt() { const items = [seq()]; while (src[p] === "|") { p++; items.push(seq()); } return items.length === 1 ? items[0] : { k: "alt", items }; }
    if (src[0] === "^") p = 1;
    let r = alt();
    if (p < src.length && src[p] === ")") throw new FlexErr("unbalanced parenthesis");
    if (src[src.length - 1] === "$" && src[src.length - 2] !== "\\") r = r; // trailing context ignored
    return r;
  }
  function flexDFA(rules) {
    // Thompson NFA
    const nfa = [];   // {eps: [], on: Map(byte->[]), accept}
    const ns = () => { nfa.push({ eps: [], on: [] }); return nfa.length - 1; };
    const build = (n) => {
      if (n.k === "set") { const s = ns(), e = ns(); nfa[s].on.push({ set: n.set, to: e }); return [s, e]; }
      if (n.k === "seq") { if (!n.items.length) { const s = ns(); return [s, s]; } let [s, e] = build(n.items[0]); for (const it of n.items.slice(1)) { const [s2, e2] = build(it); nfa[e].eps.push(s2); e = e2; } return [s, e]; }
      if (n.k === "alt") { const s = ns(), e = ns(); for (const it of n.items) { const [s2, e2] = build(it); nfa[s].eps.push(s2); nfa[e2].eps.push(e); } return [s, e]; }
      if (n.k === "star") { const s = ns(), e = ns(); const [s2, e2] = build(n.a); nfa[s].eps.push(s2, e); nfa[e2].eps.push(s2, e); return [s, e]; }
      return [ns(), ns()];
    };
    const start = ns();
    rules.forEach((r, k) => { const [s, e] = build(r.re); nfa[start].eps.push(s); nfa[e].accept = k + 1; });
    const closure = (set) => { const st = [...set], out = new Set(set); while (st.length) { const x = st.pop(); for (const y of nfa[x].eps) if (!out.has(y)) { out.add(y); st.push(y); } } return out; };
    const key = (s) => [...s].sort((a, b) => a - b).join(",");
    const dstates = [], dmap = new Map();
    const add = (set) => { const k = key(set); if (dmap.has(k)) return dmap.get(k); const id = dstates.length; let acc = 0; for (const x of set) if (nfa[x].accept && (!acc || nfa[x].accept < acc)) acc = nfa[x].accept; dstates.push({ set, acc, next: new Array(256).fill(-1) }); dmap.set(k, id); return id; };
    add(closure(new Set([start])));
    for (let i = 0; i < dstates.length && i < 3000; i++) {
      const d = dstates[i];
      const byte = new Map();
      for (const x of d.set) for (const tr of nfa[x].on) for (const c of tr.set) { if (!byte.has(c)) byte.set(c, new Set()); byte.get(c).add(tr.to); }
      for (const [c, tos] of byte) d.next[c] = add(closure(tos));
    }
    // equivalence classes
    const sig = new Map(); const ec = new Array(256);
    for (let c = 0; c < 256; c++) { const s = dstates.map((d) => d.next[c]).join(","); if (!sig.has(s)) sig.set(s, sig.size + 1); ec[c] = sig.get(s); }
    const nec = sig.size + 1;
    const nxt = [];
    for (const d of dstates) { const row = new Array(nec).fill(0); for (let c = 0; c < 256; c++) row[ec[c]] = d.next[c] + 1; nxt.push(...row); }
    return { ec, nec, nxt, acc: dstates.map((d) => d.acc), n: dstates.length };
  }
  const FLEX_OPTIONS = new Set(("7bit 8bit align always-interactive ansi-definitions ansi-prototypes array backup batch bison-bridge bison-locations c++ caseful " +
    "case-sensitive case-insensitive caseless debug default ecs extra-type fast full header-file header input interactive lex-compat line main meta-ecs " +
    "never-interactive outfile perf-report pointer posix-compat prefix read reentrant reject stack stdinit stdout tables-file tables-verify unput " +
    "verbose warn yyclass yylineno yymore yywrap yyalloc yyfree yyrealloc yy_push_state yy_pop_state yy_top_state yy_scan_buffer yy_scan_bytes " +
    "yy_scan_string yyget_extra yyset_extra yyget_leng yyget_text yyget_lineno yyset_lineno yyget_in yyset_in yyget_out yyset_out yyget_lval " +
    "yyset_lval yyget_lloc yyset_lloc yyget_debug yyset_debug yyget_column yyset_column").split(" "));
  function flexMain(ctx) {
    const r = ctx.getopt({ short: "o:tidIBLvsVhPn78", long: { outfile: "o:", stdout: "t", "case-insensitive": "i", debug: "d", interactive: "I", batch: "B", noline: "L", verbose: "v", nodefault: "s", "prefix": "P:", "header-file": "header-file:", "yylineno": "yylineno" } });
    if (r.error) return ctx.usage(r.error);
    const o = r.opts;
    const f = r.rest[0];
    const text = f ? tryRead(ctx.fs, f) : ctx.stdin;
    if (text == null) { ctx.err("flex: can't open " + f + "\n"); return 1; }
    const name = f || "<stdin>";
    const lines = text.split("\n");
    let i = 0;
    let prologue = "", userCode = "";
    const defs = new Map();
    const options = new Set();
    for (; i < lines.length; i++) {
      const l = lines[i];
      if (/^%%/.test(l)) { i++; break; }
      if (/^%\{/.test(l)) { i++; const b = []; while (i < lines.length && !/^%\}/.test(lines[i])) b.push(lines[i++]); prologue += "#line " + (i - b.length + 1) + ' "' + name + '"\n' + b.join("\n") + "\n"; continue; }
      let m;
      if ((m = /^%option\s+(.*)$/.exec(l))) {
        for (const x of m[1].split(/\s+/).filter(Boolean)) {
          const base = x.replace(/=.*$/, "").replace(/^no/, "");
          if (!FLEX_OPTIONS.has(base) && !FLEX_OPTIONS.has(x.replace(/=.*$/, ""))) { ctx.err(name + ":" + (i + 1) + ": unrecognized %option: " + base + "\n"); return 1; }
          options.add(x);
        }
        continue;
      }
      if (/^%[sx]\s/.test(l) || /^%(pointer|array)/.test(l)) continue;
      if ((m = /^([A-Za-z_][\w-]*)\s+(\S.*)$/.exec(l))) { defs.set(m[1], m[2].trim()); continue; }
      if (/^\s/.test(l) && l.trim()) { prologue += l + "\n"; continue; }
    }
    const rules = [];
    const errs = [];
    let ruleCode = "";
    for (; i < lines.length; i++) {
      const l = lines[i];
      if (/^%%/.test(l)) { userCode = "#line " + (i + 2) + ' "' + name + '"\n' + lines.slice(i + 1).join("\n"); break; }
      if (!l.trim()) continue;
      if (/^\s/.test(l)) { ruleCode += l + "\n"; continue; }
      if (/^%\{/.test(l)) { i++; while (i < lines.length && !/^%\}/.test(lines[i])) ruleCode += lines[i++] + "\n"; continue; }
      // pattern: up to first unquoted, unbracketed whitespace
      let j = 0, inQ = false, inB = false;
      for (; j < l.length; j++) {
        const c = l[j];
        if (c === "\\") { j++; continue; }
        if (inQ) { if (c === '"') inQ = false; continue; }
        if (inB) { if (c === "]") inB = false; continue; }
        if (c === '"') inQ = true; else if (c === "[") inB = true; else if (/\s/.test(c)) break;
      }
      let pat = l.slice(0, j);
      let act = l.slice(j).trim();
      if (/^<[\w,*]+>/.test(pat)) pat = pat.replace(/^<[\w,*]+>/, "");
      if (act.startsWith("{")) {
        let d = (act.match(/\{/g) || []).length - (act.match(/\}/g) || []).length;
        while (d > 0 && i + 1 < lines.length) { i++; act += "\n" + lines[i]; d += (lines[i].match(/\{/g) || []).length - (lines[i].match(/\}/g) || []).length; }
        if (d > 0) { errs.push(name + ":" + lines.length + ": EOF encountered inside an action"); break; }
      }
      let re;
      try { re = flexRegex(pat, defs); } catch (e) {
        if (!(e instanceof FlexErr)) throw e;
        // flex then gives up on the rule; an unterminated class or string also ends the parse
        errs.push(name + ":" + (i + 1) + ": " + e.message);
        if (e.kind === true) { errs.push(name + ":" + (i + 1) + ": unrecognized rule", name + ":" + (i + 1) + ": fatal parse error"); break; }
        if (e.kind === "next") { errs.push(name + ":" + (i + 2) + ": unrecognized rule", name + ":" + (i + 2) + ": fatal parse error"); break; }
        continue;
      }
      rules.push({ pat, re, act: act || ";", line: i + 1 });
    }
    if (errs.length) { ctx.err(errs.join("\n") + "\n"); return 1; }
    if (o.i || options.has("case-insensitive")) for (const rl of rules) { const up = (n) => { if (n.k === "set") { const s = new Set(n.set); for (const c of n.set) { const ch = String.fromCharCode(c); s.add(ch.toLowerCase().charCodeAt(0)); s.add(ch.toUpperCase().charCodeAt(0)); } n.set = s; } (n.items || []).forEach(up); if (n.a) up(n.a); }; up(rl.re); }
    const D = flexDFA(rules);
    // actions with "|" share the next rule's action
    for (let k = rules.length - 1; k >= 0; k--) if (rules[k].act === "|" && rules[k + 1]) rules[k].act = rules[k + 1].act;
    const noyywrap = options.has("noyywrap");
    const yylineno = options.has("yylineno") || o.yylineno;
    const out = o.t ? "-" : o.o || "lex.yy.c";
    const arr = (nm, a, per) => "static const short int " + nm + "[" + a.length + "] =\n    {   " + chunk(a, per).map((c) => c.map((x) => pad(x, 5)).join(",")).join(",\n        ") + "\n    } ;\n";
    let c = "#line 1 \"" + (out === "-" ? "<stdout>" : out) + "\"\n\n#line 3 \"" + (out === "-" ? "<stdout>" : out) + "\"\n\n#define  YY_INT_ALIGNED short int\n\n/* A lexical scanner generated by flex */\n\n#define FLEX_SCANNER\n#define YY_FLEX_MAJOR_VERSION 2\n#define YY_FLEX_MINOR_VERSION 6\n#define YY_FLEX_SUBMINOR_VERSION 4\n\n";
    c += "/* (Carino Learn sandbox: a compact table-driven scanner.  The DFA below was\n   computed by flex from the " + rules.length + " rules in " + name + ": " + D.n + " states, " + D.nec + " character classes.)  */\n\n";
    c += "#include <stdio.h>\n#include <string.h>\n#include <stdlib.h>\n\n#define ECHO fputs (yytext, yyout)\n#define BEGIN(s) (yy_start = (s))\n#define INITIAL 0\n#define YY_BUF_SIZE 16384\n#define yyterminate() return 0\n#define unput(c) yy_unput (c)\n\n";
    c += "FILE *yyin;\nFILE *yyout;\nchar yytext[YY_BUF_SIZE];\nint yyleng;\nint yylineno = 1;\nint yy_start = 0;\nstatic char yy_la[YY_BUF_SIZE];\nstatic int yy_la_n = 0;\n" + (noyywrap ? "#define yywrap() (/*CONSTCOND*/1)\n" : "int yywrap (void);\n") + "\n";
    c += prologue + "\n";
    c += arr("yy_ec", D.ec, 10) + "\n" + arr("yy_accept", D.acc, 10) + "\n" + arr("yy_nxt", D.nxt, D.nec) + "\n";
    c += "#define YY_NUM_CLASSES " + D.nec + "\n\n";
    c += "static int yy_getc (void)\n{\n  if (yy_la_n > 0)\n    return (unsigned char) yy_la[--yy_la_n];\n  return getc (yyin);\n}\n\nstatic void yy_unput (int c)\n{\n  yy_la[yy_la_n++] = (char) c;\n}\n\n";
    c += "int yylex (void)\n{\n" + ruleCode.split("\n").filter(Boolean).map((x) => "  " + x.trim()).join("\n") + (ruleCode.trim() ? "\n" : "") + "  if (! yyin)\n    yyin = stdin;\n  if (! yyout)\n    yyout = stdout;\n  for (;;)\n    {\n      int yy_state = 0, yy_last_rule = 0, yy_last_len = 0, yy_c, yy_n = 0;\n      for (;;)\n        {\n          yy_c = yy_getc ();\n          if (yy_c == EOF)\n            break;\n          yytext[yy_n++] = (char) yy_c;\n          yy_state = yy_nxt[yy_state * YY_NUM_CLASSES + yy_ec[yy_c]] - 1;\n          if (yy_state < 0)\n            break;\n          if (yy_accept[yy_state])\n            {\n              yy_last_rule = yy_accept[yy_state];\n              yy_last_len = yy_n;\n            }\n        }\n      if (yy_n == 0 && yy_c == EOF)\n        {\n          if (yywrap ())\n            return 0;\n          continue;\n        }\n      /* push back what the longest match did not use */\n      while (yy_n > (yy_last_rule ? yy_last_len : 1))\n        {\n          if (yytext[yy_n - 1] != EOF)\n            yy_unput (yytext[yy_n - 1]);\n          yy_n--;\n        }\n      if (yy_c == EOF && yy_n > (yy_last_rule ? yy_last_len : 1))\n        yy_n = yy_last_len;\n      yytext[yy_n] = '\\0';\n      yyleng = yy_n;\n" + (yylineno ? "      for (int yy_i = 0; yy_i < yyleng; yy_i++)\n        if (yytext[yy_i] == '\\n')\n          yylineno++;\n" : "") + "      switch (yy_last_rule)\n        {\n";
    rules.forEach((rl, k) => { c += "        case " + (k + 1) + ":\n#line " + rl.line + ' "' + name + '"\n          ' + (rl.act === ";" ? ";" : rl.act.replace(/\bECHO\b/g, "ECHO")) + "\n          break;\n"; });
    c += "        default:\n          ECHO;\n          break;\n        }\n    }\n}\n\n";
    if (userCode) c += userCode + "\n";
    if (out === "-") ctx.out(c); else writeFile(ctx, out, c);
    if (o.v) ctx.err("flex version 2.6.4 usage statistics:\n  scanner options: -" + (o.v ? "v" : "") + "8 -Cem\n  " + D.n + "/2000 NFA states\n  " + D.n + "/1000 DFA states (" + D.nxt.length + " words)\n  " + rules.length + " rules\n");
    return 0;
  }

  /* ---------------------------------------------------------------- */
  /* gperf: a perfect hash function generator                           */
  /* ---------------------------------------------------------------- */
  function gperfMain(ctx) {
    const r = ctx.getopt({ short: "tLCGNH:o:k:lacDS:", long: { struct: "t", language: "L:", "readonly-tables": "C", "global-table": "G", "lookup-function-name": "N:", "hash-function-name": "H:", "output-file": "output-file:", "key-positions": "k:", "compare-lengths": "l", "ignore-case": "ignore-case" } });
    if (r.error) return ctx.usage(r.error);
    const o = r.opts;
    const f = r.rest[0];
    const text = f ? tryRead(ctx.fs, f) : ctx.stdin;
    if (text == null) { ctx.err("gperf: Unable to open input file '" + f + "'\n"); return 1; }
    const lines = text.split("\n");
    let i = 0, pro = "", epi = "", inKeys = false;
    const words = [];
    for (; i < lines.length; i++) {
      const l = lines[i];
      if (/^%\{/.test(l)) { i++; const b = []; while (i < lines.length && !/^%\}/.test(lines[i])) b.push(lines[i++]); pro += '#line ' + (i - b.length + 1) + ' "' + (f || "<stdin>") + '"\n' + b.join("\n") + "\n"; continue; }
      if (/^%%/.test(l)) { if (inKeys) { epi = lines.slice(i + 1).join("\n"); break; } inKeys = true; continue; }
      if (inKeys && l.trim() && !/^#/.test(l)) words.push(l.split(",")[0].trim());
    }
    if (!words.length) { ctx.err("gperf: Empty input keyword is not allowed.\n"); return 1; }
    if (new Set(words).size !== words.length) { const d = words.find((w, k) => words.indexOf(w) !== k); ctx.err("Key link: \"" + d + "\" = \"" + d + "\", with key set \"\".\n1 input keys have identical hash values,\nuse option -D.\n"); return 1; }
    // search for asso_values that make hash(len + asso[first] + asso[last]) collision free
    const minL = Math.min(...words.map((w) => w.length)), maxL = Math.max(...words.map((w) => w.length));
    const positions = words.length > 1 && new Set(words.map((w) => w.length)).size === words.length ? [] : [0, -1];
    let rng = 7;
    const rnd = () => { rng = (rng * 1103515245 + 12345) & 0x7fffffff; return rng; };
    let asso = new Array(256).fill(0), best = null;
    const hv = (w, a) => w.length + positions.reduce((s, p) => s + a[w.charCodeAt(p < 0 ? w.length - 1 : p)], 0);
    for (let tries = 0; tries < 20000; tries++) {
      const a = new Array(256).fill(words.length * 2 + 1);
      for (const w of words) for (const p of positions) { const ch = w.charCodeAt(p < 0 ? w.length - 1 : p); a[ch] = rnd() % (words.length * 2 + 2); }
      const hs = words.map((w) => hv(w, a));
      if (new Set(hs).size === words.length) { const max = Math.max(...hs); if (!best || max < best.max) { best = { a, max, hs }; if (max < words.length * 2) break; } }
      if (!positions.length) break;
    }
    if (!best) { const hs = words.map((w) => hv(w, asso)); best = { a: asso, max: Math.max(...hs), hs }; }
    asso = best.a;
    const minH = Math.min(...best.hs), maxH = best.max;
    const table = new Array(maxH + 1).fill("");
    words.forEach((w, k) => { table[best.hs[k]] = w; });
    const N = o.N || "in_word_set", Hn = o.H || "hash";
    let c = "/* ANSI-C code produced by gperf version 3.2.1 */\n/* Command-line: gperf " + ctx.args.join(" ") + "  */\n/* Computed positions: -k'" + positions.map((p) => (p < 0 ? "$" : p + 1)).join(",") + "' */\n\n";
    c += pro + "\n#define TOTAL_KEYWORDS " + words.length + "\n#define MIN_WORD_LENGTH " + minL + "\n#define MAX_WORD_LENGTH " + maxL + "\n#define MIN_HASH_VALUE " + minH + "\n#define MAX_HASH_VALUE " + maxH + "\n/* maximum key range = " + (maxH - minH + 1) + ", duplicates = 0 */\n\n";
    c += "static unsigned int\n" + Hn + " (register const char *str, register size_t len)\n{\n  static const unsigned char asso_values[] =\n    {\n" + chunk(asso, 10).map((x) => "      " + x.map((v) => pad(v, 3)).join(", ")).join(",\n") + "\n    };\n  return len" + positions.map((p) => " + asso_values[(unsigned char)str[" + (p < 0 ? "len - 1" : p) + "]]").join("") + ";\n}\n\n";
    c += "const char *\n" + N + " (register const char *str, register size_t len)\n{\n  static const char * wordlist[] =\n    {\n" + chunk(table.map((w) => '"' + w + '"'), 5).map((x) => "      " + x.join(", ")).join(",\n") + "\n    };\n\n  if (len <= MAX_WORD_LENGTH && len >= MIN_WORD_LENGTH)\n    {\n      register unsigned int key = " + Hn + " (str, len);\n\n      if (key <= MAX_HASH_VALUE)\n        {\n          register const char *s = wordlist[key];\n\n          if (*str == *s && !strcmp (str + 1, s + 1))\n            return s;\n        }\n    }\n  return 0;\n}\n";
    if (epi) c += "#line " + (lines.length - epi.split("\n").length + 1) + ' "' + (f || "<stdin>") + '"\n' + epi + "\n";
    if (o["output-file"]) writeFile(ctx, o["output-file"], c); else ctx.out(c);
    return 0;
  }
  /* ---- registration: Autotools and gettext ---- */
  const REG = (name, pkg, version, summary, usage, flags, fn, extra) => G.register(name, Object.assign({ pkg, version, sim: true, summary, usage, flags, fn }, extra || {}));
  const acVersion = (n) => n + " (GNU Autoconf) " + AC_VER + "\nCopyright (C) 2026 Free Software Foundation, Inc.\nLicense GPLv3+/Autoconf: GNU GPL version 3 or later\n<https://gnu.org/licenses/gpl.html>, <https://gnu.org/licenses/exceptions.html>\nThis is free software: you are free to change and redistribute it.\nThere is NO WARRANTY, to the extent permitted by law.\n\nWritten by David J. MacKenzie and Akim Demaille.\n";
  const amVersion = (n) => n + " (GNU automake) " + AM_VER + "\nCopyright (C) 2026 Free Software Foundation, Inc.\nLicense GPLv2+: GNU GPL version 2 or later <https://gnu.org/licenses/gpl-2.0.html>\nThis is free software: you are free to change and redistribute it.\nThere is NO WARRANTY, to the extent permitted by law.\n\nWritten by Tom Tromey <tromey@redhat.com>\n       and Alexandre Duret-Lutz <adl@gnu.org>.\n";
  REG("autoconf", "autoconf", AC_VER, "generate configuration scripts", "autoconf [OPTION]... [TEMPLATE-FILE]", { "-o, --output=FILE": "save output in FILE (stdout is the default)", "-f, --force": "consider all files obsolete", "-v, --verbose": "verbosely report processing", "-I, --include=DIR": "append directory DIR to search path", "-W, --warnings=CATEGORY": "report the warnings falling in CATEGORY" }, autoconfMain,
    { versionText: acVersion("autoconf"), description: ["Turn configure.ac (a list of Autoconf macros such as AC_INIT, AC_PROG_CC and AC_CONFIG_FILES) into configure, a portable shell script that checks the system and writes the Makefiles. In this sandbox the generated configure is a shortened script that does the same job."], examples: [["autoconf", "write ./configure from configure.ac"]], seeAlso: ["autoreconf", "automake", "autoheader", "m4"] });
  REG("autoheader", "autoconf", AC_VER, "create a template header for configure", "autoheader [OPTION]... [TEMPLATE-FILE]", { "-f, --force": "consider all files obsolete", "-v, --verbose": "verbosely report processing", "-I, --include=DIR": "append directory DIR to search path" }, autoheaderMain,
    { versionText: acVersion("autoheader"), description: ["Write config.h.in, the template that configure turns into config.h, listing every symbol configure.ac may define (PACKAGE_NAME, HAVE_STDIO_H and so on)."] });
  REG("autoreconf", "autoconf", AC_VER, "update generated configuration files", "autoreconf [OPTION]... [DIRECTORY]...", { "-i, --install": "copy missing auxiliary files", "-v, --verbose": "verbosely report processing", "-f, --force": "consider all generated and standard files obsolete", "-s, --symlink": "with -i, install symbolic links instead of copies", "-m, --make": "when applicable, re-run ./configure && make", "-I, --include=DIR": "append directory DIR to search path" }, autoreconfMain,
    { versionText: acVersion("autoreconf"), description: ["Run aclocal, autoconf, autoheader, automake and libtoolize as needed, in the right order. `autoreconf --install` is the usual first step after checking out a project that uses the GNU build system."], examples: [["autoreconf --install", "generate configure and Makefile.in, adding missing helper files"], ["autoreconf -vi", "the same, showing each step"]], seeAlso: ["autoconf", "automake", "aclocal"] });
  REG("aclocal", "automake", AM_VER, "generate aclocal.m4 by scanning configure.ac", "aclocal [OPTION]...", { "-I DIR": "add directory to search list for .m4 files", "--install": "copy third-party files to the first -I directory", "--output=FILE": "put output in FILE (default aclocal.m4)", "--print-ac-dir": "print name of directory holding system-wide third-party m4 files, then exit", "--verbose": "don't be silent", "-W, --warnings=CATEGORY": "report the warnings falling in CATEGORY" }, aclocalMain,
    { versionText: amVersion("aclocal"), description: ["Collect the definitions of the Automake and third-party macros that configure.ac uses (AM_INIT_AUTOMAKE...) into aclocal.m4, so autoconf can expand them."] });
  REG("automake", "automake", AM_VER, "generate Makefile.in files for configure from Makefile.am", "automake [OPTION]... [Makefile]...", { "-a, --add-missing": "add missing standard files to package", "-c, --copy": "with -a, copy missing files (default is symlink)", "-f, --force-missing": "force update of standard files", "--foreign": "set strictness to foreign", "--gnu": "set strictness to gnu", "-v, --verbose": "verbosely list files processed", "-W, --warnings=CATEGORY": "report the warnings falling in CATEGORY" }, automakeMain,
    { versionText: amVersion("automake"), description: ["Turn each Makefile.am (bin_PROGRAMS = hello, hello_SOURCES = hello.c ...) into a Makefile.in with the standard targets: all, install, uninstall, clean, distclean, check and dist. configure then turns Makefile.in into Makefile."], examples: [["automake --add-missing", "write Makefile.in and install missing helper scripts"]], seeAlso: ["autoconf", "aclocal", "autoreconf", "make"] });
  REG("libtoolize", "libtool", LT_VER, "prepare a package to use libtool", "libtoolize [OPTION]...", { "-c, --copy": "copy files rather than symlinking them", "-f, --force": "replace existing files", "-i, --install": "copy missing auxiliary files", "-n, --dry-run": "print commands rather than running them", "-q, --quiet": "work silently", "-v, --verbose": "verbosely report processing" }, libtoolizeMain,
    { versionText: "libtoolize (GNU libtool) " + LT_VER + "\nWritten by Gary V. Vaughan <gary@gnu.org>, 2003\n\nCopyright (C) 2026 Free Software Foundation, Inc.\nThis is free software; see the source for copying conditions.  There is NO\nwarranty; not even for MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.\n" });
  REG("libtool", "libtool", LT_VER, "provide generalized library-building support services", "libtool [OPTION]... --mode=MODE COMMAND...", { "--mode=MODE": "use operation mode MODE: compile, link, install, execute, clean, uninstall, finish", "--quiet, --silent": "don't print informational messages", "-n, --dry-run": "display commands without modifying any files", "--tag=TAG": "use configuration variables from tag TAG", "--features": "display basic configuration information and exit" }, libtoolMain,
    { ownHelp: true, description: ["Hide the differences between systems when building shared and static libraries. `libtool --mode=compile gcc -c foo.c` makes foo.lo; `libtool --mode=link gcc -o libfoo.la foo.lo -rpath /usr/local/lib` makes the shared library (in .libs/) and the static one."] });
  const gtVersion = (n, pk) => n + " (GNU gettext-" + pk + ") " + GETTEXT_VER + "\nCopyright (C) 1995-2026 Free Software Foundation, Inc.\nLicense GPLv3+: GNU GPL version 3 or later <https://gnu.org/licenses/gpl.html>\nThis is free software: you are free to change and redistribute it.\nThere is NO WARRANTY, to the extent permitted by law.\nWritten by Ulrich Drepper.\n";
  REG("xgettext", "gettext", GETTEXT_VER, "extract gettext strings from source", "xgettext [OPTION] [INPUTFILE]...", { "-o, --output=FILE": "write output to specified file", "-d, --default-domain=NAME": "use NAME.po for output (instead of messages.po)", "-p, --output-dir=DIR": "output files will be placed in directory DIR", "-k, --keyword=WORD": "look for WORD as an additional keyword (-k alone: no default keywords)", "-L, --language=NAME": "recognise the specified language (C, Shell, Python...)", "-j, --join-existing": "join messages with existing file", "-c, --add-comments[=TAG]": "place comment blocks starting with TAG preceding keyword lines in output file", "-s, --sort-output": "generate sorted output", "--no-location": "do not write '#: filename:line' lines", "--from-code=NAME": "encoding of input files", "--package-name=PACKAGE": "set package name in output", "--package-version=VERSION": "set package version in output", "--msgid-bugs-address=EMAIL": "set report address for msgid bugs", "--copyright-holder=STRING": "set copyright holder in output", "--force-po": "write PO file even if empty", "-f, --files-from=FILE": "get list of input files from FILE" }, xgettextMain,
    { versionText: gtVersion("xgettext", "tools"), description: ["Find the translatable strings in source files: the arguments of _(\"...\"), gettext(\"...\") and ngettext(\"...\", \"...\", n). The result is a .pot template that translators copy into a .po file for their language."], examples: [["xgettext -k_ -o hello.pot hello.c", "extract the strings marked with _() into hello.pot"]], seeAlso: ["msginit", "msgmerge", "msgfmt", "gettext"] });
  REG("msginit", "gettext", GETTEXT_VER, "initialize a message catalog", "msginit [OPTION]", { "-i, --input=INPUTFILE": "input POT file", "-o, --output-file=FILE": "write output to specified PO file", "-l, --locale=LL_CC[.ENCODING]": "set target locale", "--no-translator": "assume the PO file is automatically generated" }, msginitMain,
    { versionText: gtVersion("msginit", "tools"), description: ["Start a new translation: copy a .pot template into LL.po for one language, filling in the header (language, plural forms, character set)."], examples: [["msginit -i hello.pot -l fr_FR.UTF-8 -o fr.po --no-translator", "create a French catalog"]] });
  REG("msgmerge", "gettext", GETTEXT_VER, "merge message catalog and template", "msgmerge [OPTION] def.po ref.pot", { "-o, --output-file=FILE": "write output to specified file", "-U, --update": "update def.po, do nothing if def.po already up to date", "-q, --quiet, --silent": "suppress progress indicators", "-N, --no-fuzzy-matching": "do not use fuzzy matching", "--previous": "keep previous msgids of translated messages", "--backup=CONTROL": "make a backup of def.po", "--suffix=SUFFIX": "override the usual backup suffix" }, msgmergeMain,
    { versionText: gtVersion("msgmerge", "tools"), description: ["Bring an existing translation up to date with a new template: keep the translations whose strings are unchanged, mark similar ones as fuzzy for review, and keep removed ones as obsolete (#~) comments."] });
  REG("msgfmt", "gettext", GETTEXT_VER, "compile message catalog to binary format", "msgfmt [OPTION] filename.po ...", { "-o, --output-file=FILE": "write output to specified file (default messages.mo)", "-c, --check": "perform all the checks implied by --check-format, --check-header, --check-domain", "--check-format": "check language dependent format strings", "-f, --use-fuzzy": "use fuzzy entries in output", "--statistics": "print statistics about translations", "-v, --verbose": "increase verbosity level", "-D, --directory=DIRECTORY": "add DIRECTORY to list for input files search" }, msgfmtMain,
    { versionText: gtVersion("msgfmt", "tools"), description: ["Compile a .po translation into the binary .mo format that programs load at run time (with gettext). Install it as LOCALEDIR/LL/LC_MESSAGES/DOMAIN.mo."], examples: [["msgfmt --statistics -o fr.mo fr.po", "compile fr.po and report how many messages are translated"]] });
  REG("gettext", "gettext", GETTEXT_VER, "translate message", "gettext [OPTION] [[TEXTDOMAIN] MSGID]", { "-d, --domain=TEXTDOMAIN": "retrieve translated messages from TEXTDOMAIN", "-c, --context=CONTEXT": "specify context for MSGID", "-e": "enable expansion of some escape sequences", "-E": "(ignored for compatibility)", "-n": "suppress trailing newline (with -s)", "-s": "behave like the 'echo' command" }, (ctx) => gettextMain(ctx, false),
    { versionText: gtVersion("gettext", "runtime"), description: ["Print the translation of MSGID for the current language (LANGUAGE, LC_ALL, LC_MESSAGES, LANG), looked up in TEXTDOMAINDIR/LL/LC_MESSAGES/TEXTDOMAIN.mo. When there is no translation, print MSGID itself. Used in shell scripts."], examples: [["TEXTDOMAIN=hello TEXTDOMAINDIR=./locale LANGUAGE=fr LANG=fr_FR.UTF-8 gettext 'Hello, world!'", "print the French translation"]] });
  REG("ngettext", "gettext", GETTEXT_VER, "translate message and choose plural form", "ngettext [OPTION] [TEXTDOMAIN] MSGID MSGID-PLURAL COUNT", { "-d, --domain=TEXTDOMAIN": "retrieve translated message from TEXTDOMAIN", "-c, --context=CONTEXT": "specify context for MSGID", "-e": "enable expansion of some escape sequences", "-E": "(ignored for compatibility)" }, (ctx) => gettextMain(ctx, true),
    { versionText: gtVersion("ngettext", "runtime"), description: ["Like gettext, but choose the singular or the right plural form for COUNT, using the language's Plural-Forms rule."] });

  /* ---------------------------------------------------------------- */
  /* Registration: binutils and cpp                                     */
  /* ---------------------------------------------------------------- */
  const BIN = (name, summary, usage, flags, fn, extra) => G.register(name, Object.assign({
    pkg: "binutils", version: BINUTILS_VER, sim: true, summary, usage, flags, fn,
    versionText: "GNU " + name + " version " + BINUTILS_VER + "\nCopyright (C) 2026 Free Software Foundation, Inc.\nThis program is free software; you may redistribute it under the terms of\nthe GNU General Public License version 3 or (at your option) any later version.\nThis program has absolutely no warranty.\n",
  }, extra || {}));
  BIN("nm", "list symbols from object files", "nm [OPTION]... [FILE]...", {
    "-A, --print-file-name": "print the name of the input file before every symbol", "-g, --extern-only": "display only external symbols",
    "-u, --undefined-only": "display only undefined symbols", "--defined-only": "display only defined symbols", "-n, --numeric-sort": "sort symbols numerically by address",
    "-p, --no-sort": "do not sort the symbols", "-r, --reverse-sort": "reverse the sense of the sort", "-S, --print-size": "print the size of defined symbols",
    "--size-sort": "sort symbols by size", "-C, --demangle": "decode C++ symbol names", "-D, --dynamic": "display dynamic symbols instead of normal symbols",
    "-P, --portability": "use the POSIX.2 output format", "-t, --radix=RADIX": "use RADIX (d, o or x) for printing symbol values",
  }, nmMain, { description: ["List the symbols (functions and variables) in object files, executables and libraries. Each line shows the symbol's address, a letter for its kind and its name: T is code (text), D initialised data, B uninitialised data (bss), R read-only data, and U a symbol that is used but defined somewhere else. Lowercase letters are local (static) symbols."], examples: [["nm hello.o", "list the symbols in hello.o"], ["nm -u hello.o", "only the symbols hello.o needs from elsewhere"]], seeAlso: ["objdump", "readelf", "ar"] });
  BIN("objdump", "display information from object files", "objdump <option(s)> <file(s)>", {
    "-d, --disassemble": "display assembler contents of executable sections", "-D, --disassemble-all": "display assembler contents of all sections",
    "-S, --source": "intermix source code with disassembly (needs gcc -g)", "-h, --section-headers": "display the contents of the section headers",
    "-t, --syms": "display the contents of the symbol table(s)", "-f, --file-headers": "display the contents of the overall file header",
    "-x, --all-headers": "display the contents of all headers", "-M, --disassembler-options=OPT": "pass OPT on to the disassembler (intel for Intel syntax)",
    "-j, --section=NAME": "only display information for section NAME", "--no-show-raw-insn": "do not show the instruction bytes",
  }, objdumpMain, { description: ["Show what is inside object files and executables. With -d it disassembles the machine code back into assembly language, one instruction per line, with its address and bytes."], examples: [["objdump -d hello.o", "disassemble the code in hello.o"], ["objdump -d -M intel a.out", "the same, in Intel syntax"]], seeAlso: ["nm", "readelf", "gcc"] });
  BIN("readelf", "display information about ELF files", "readelf <option(s)> elf-file(s)", {
    "-a, --all": "equivalent to: -h -l -S -s -r -d", "-h, --file-header": "display the ELF file header", "-l, --program-headers": "display the program headers",
    "-S, --section-headers": "display the sections' header", "-e, --headers": "equivalent to: -h -l -S", "-s, --syms": "display the symbol table",
    "-d, --dynamic": "display the dynamic section (if present)", "-W, --wide": "allow output width to exceed 80 characters",
  }, readelfMain, { description: ["Show the structure of ELF files, the format of object files, executables and shared libraries on GNU/Linux: the header, the sections, the segments and the symbol table."], examples: [["readelf -h a.out", "show the ELF header"], ["readelf -S hello.o", "list the sections"]], seeAlso: ["objdump", "nm"] });
  BIN("size", "list section sizes and total size of binary files", "size [OPTION]... [FILE]...", {
    "-A, --format=sysv": "use System V style output", "-B, --format=berkeley": "use Berkeley style output (the default)", "-d": "display numbers in decimal",
    "-o": "display numbers in octal", "-x": "display numbers in hex", "-t, --totals": "display the total sizes (Berkeley only)",
  }, sizeMain, { description: ["Print the size of the text (code and constants), data (initialised variables) and bss (zeroed variables) parts of each object file or executable, and their total in decimal and hex."], seeAlso: ["objdump", "nm"] });
  BIN("strings", "print the sequences of printable characters in files", "strings [OPTION]... [FILE]...", {
    "-a, --all": "scan the entire file (the default)", "-n, --bytes=MIN": "print sequences of at least MIN characters (default 4)", "-MIN": "same as -n MIN",
    "-t, --radix=RADIX": "print the location of the string in base 8, 10 or 16 (o, d, x)", "-o": "same as -t o", "-f, --print-file-name": "print the name of the file before each string",
    "-w, --include-all-whitespace": "include all whitespace as valid string characters",
  }, stringsMain, { description: ["Print every run of at least four printable characters found in a file. Useful for peeking at text inside binary files such as programs."], examples: [["strings a.out", "show the readable text inside a.out"]] });
  BIN("strip", "discard symbols and other data from object files", "strip [OPTION]... FILE...", {
    "-s, --strip-all": "remove all symbols (the default)", "-g, -S, -d, --strip-debug": "remove debugging symbols only", "-o FILE": "write the stripped copy to FILE",
    "-v, --verbose": "list all object files modified",
  }, stripMain, { description: ["Remove the symbol table and debugging information from executables and object files, making them smaller. nm then has nothing to show, and gdb can no longer name functions and lines."] });
  BIN("ar", "create, modify, and extract from archives", "ar [-]{dmpqrstx}[cuvsS] ARCHIVE [MEMBER]...", {
    "r": "insert files into the archive, replacing members of the same name", "q": "quick append files to the archive", "t": "display the contents of the archive",
    "x": "extract members from the archive", "d": "delete members from the archive", "p": "print members to standard output",
    "c": "do not warn when the archive has to be created", "s": "write an index (like ranlib)", "u": "only replace members older than the files", "v": "be verbose",
  }, arMain, { description: ["Maintain archives: single files that hold a collection of other files. Static libraries (libNAME.a) are archives of object files: `ar rcs libutil.a util.o` creates one, and `gcc main.c -L. -lutil` links with it."], examples: [["ar rcs libutil.a util.o", "create a static library holding util.o"], ["ar t libutil.a", "list the members"]], seeAlso: ["ranlib", "nm", "ld"] });
  BIN("ranlib", "generate an index to an archive", "ranlib [OPTION]... ARCHIVE...", { "-D": "use zero for timestamps and uids/gids", "-t": "update the archive's symbol map timestamp" }, ranlibMain,
    { description: ["Add or update the symbol index of an ar archive so the linker can find which member defines each symbol. `ar s` does the same."] });
  BIN("addr2line", "convert addresses into file names and line numbers", "addr2line [OPTION]... [ADDRESS]...", {
    "-e, --exe=FILE": "set the input file name (default is a.out)", "-f, --functions": "show function names", "-s, --basenames": "strip directory names",
    "-a, --addresses": "show addresses", "-p, --pretty-print": "make the output easier to read for humans", "-C, --demangle": "demangle function names", "-i, --inlines": "unwind inlined functions",
  }, addr2lineMain, { description: ["Translate program addresses into source file names and line numbers, using the debugging information that gcc -g adds."] });
  BIN("as", "the portable GNU assembler", "as [OPTION]... [ASMFILE]...", { "-o OBJFILE": "name the object-file output OBJFILE (default a.out)", "-g, --gen-debug": "generate debugging information", "--64": "generate 64-bit code (the default)", "-v": "print the assembler version" }, asMain,
    { description: ["Turn assembly language (.s files, such as those gcc -S writes) into an object file. gcc runs it for you as the third stage of compiling."], examples: [["as hello.s -o hello.o", "assemble hello.s"]] });
  BIN("ld", "the GNU linker", "ld [OPTION]... FILE...", { "-o FILE": "set the output file name (default a.out)", "-l LIBNAME": "search for library LIBNAME", "-L DIR": "add DIR to the library search path", "-shared": "create a shared library", "-e ADDRESS": "set the start address" }, ldMain,
    { description: ["Combine object files and libraries into an executable or shared library. On its own ld knows nothing about the C library or the start-up code, which is why programs are normally linked with gcc, which calls ld with the right extra files."] });
  G.register("cpp", {
    pkg: "gcc", version: GCC_VER, sim: true, ownHelp: true, summary: "the C preprocessor", usage: "cpp [OPTION]... [INFILE [OUTFILE]]",
    flags: { "-D NAME[=VALUE]": "define a macro", "-U NAME": "undefine a macro", "-I DIR": "add DIR to the include search path", "-P": "do not generate linemarkers", "-dM": "list the macros defined at the end, instead of the output", "-o FILE": "write the output to FILE", "-M, -MM": "output a make rule for the dependencies" },
    description: ["Run the C preprocessor: follow #include, expand #define macros, keep or drop #if sections, and write the result. It is the first stage of gcc (gcc -E does the same)."],
    fn: cppMain,
  });

  /* ---------------------------------------------------------------- */
  /* Registration: compilers                                            */
  /* ---------------------------------------------------------------- */
  const SIM = { sim: true };
  for (const [n, cxx] of [["gcc", false], ["cc", false], ["g++", true], ["c++", true]]) {
    G.register(n, Object.assign({
      pkg: "gcc", version: GCC_VER, ownHelp: true,
      summary: cxx ? "GNU project C++ compiler" : "GNU project C compiler",
      usage: n + " [OPTION]... FILE...",
      flags: GCC_FLAGS,
      description: ["Compile C" + (cxx ? "++" : "") + " source files into programs. gcc runs four stages in turn: the preprocessor (cpp) expands #include and #define, the compiler turns C into assembly language, the assembler (as) turns assembly into an object file (.o), and the linker (ld) joins object files and libraries into an executable (a.out unless -o names it).",
        "-E, -S and -c stop after the first, second and third stage. In this sandbox gcc is a teaching simulation: it checks a useful subset of C and prints GCC's messages, and the programs it builds run in a small C interpreter."],
      examples: [["gcc hello.c", "compile and link hello.c into ./a.out"], ["gcc -Wall -o hello hello.c", "build ./hello with the most useful warnings turned on"], ["gcc -c util.c", "compile util.c into util.o without linking"], ["gcc -S hello.c", "write the assembly language for hello.c to hello.s"], ["gcc -E hello.c", "show the preprocessed source"]],
      seeAlso: ["cpp", "as", "ld", "gdb", "make", "nm", "objdump"],
      fn: (ctx) => gccMain(ctx, cxx),
    }, SIM));
  }
  G.register("gdb", {
    pkg: "gdb", version: "18.1", sim: true, ownHelp: true, summary: "the GNU Project debugger", usage: "gdb [OPTION]... [PROGRAM]",
    flags: { "-batch": "run the commands given with -ex or -x, then exit", "-ex COMMAND": "execute one gdb command", "-x FILE": "execute gdb commands from FILE",
      "-q, -quiet": "do not print the introduction and copyright messages", "--args PROG ARGS...": "pass ARGS to PROG when it runs", "--version": "print version information and exit", "--help": "list the command-line options" },
    description: ["Run a program under control: stop it at breakpoints, step through it line by line, and look at its variables and call stack. Compile with gcc -g so gdb knows the source lines and variable names.",
      "Common commands: break (b) FUNCTION or LINE, run (r), next (n), step (s), continue (c), finish, print (p) EXPR, display EXPR, watch VAR, backtrace (bt), info locals, list, quit (q). In this sandbox gdb reads its commands from -ex options, a -x file or a pipe, because it cannot wait for you to type."],
    examples: [["gcc -g -o prog prog.c", "build with debugging information"], ["gdb -batch -ex 'break main' -ex run -ex next -ex 'info locals' ./prog", "stop in main, step one line and show the local variables"], ["printf 'break 10\\nrun\\nbt\\n' | gdb -q ./prog", "the same idea with commands from a pipe"]],
    seeAlso: ["gcc", "objdump", "addr2line"],
    fn: gdbMain,
  });
  G.register("m4", {
    pkg: "m4", version: "1.4.21", sim: true, versionText: "m4 (GNU M4) 1.4.21\nCopyright (C) 2026 Free Software Foundation, Inc.\nLicense GPLv3+: GNU GPL version 3 or later <https://gnu.org/licenses/gpl.html>.\nThis is free software: you are free to change and redistribute it.\nThere is NO WARRANTY, to the extent permitted by law.\n\nWritten by Rene' Seindal.\n", summary: "macro processor", usage: "m4 [OPTION]... [FILE]...",
    flags: { "-D, --define=NAME[=VALUE]": "define NAME as having VALUE, or empty", "-U, --undefine=NAME": "undefine NAME", "-I, --include=DIRECTORY": "append DIRECTORY to include path",
      "-P, --prefix-builtins": "force a `m4_' prefix to all builtins", "-G, --traditional": "suppress all GNU extensions", "-Q, --quiet, --silent": "suppress some warnings for builtins", "-E, --fatal-warnings": "once: warnings become errors" },
    description: ["Copy the input to the output, expanding macros as it goes. define(`NAME', `TEXT') creates a macro; later uses of NAME are replaced by TEXT, with $1, $2... standing for arguments. Quotes (` and ') stop expansion, dnl deletes to the end of the line, and builtins such as ifelse, incr, eval, len, substr, translit, include and divert do the rest.",
      "Autoconf is written in m4: configure.ac is an m4 program that expands into the configure shell script."],
    examples: [["echo 'define(`NAME', `World')Hello, NAME!' | m4", "prints Hello, World!"], ["m4 -DVERSION=1.2 template.m4", "define VERSION on the command line"]],
    seeAlso: ["autoconf", "cpp"],
    fn: m4Main,
  });
  G.register("make", {
    pkg: "make", version: MAKE_VERSION, sim: true, ownHelp: true, summary: "maintain program dependencies", usage: "make [OPTION]... [TARGET]...",
    flags: { "-B, --always-make": "unconditionally make all targets", "-C, --directory=DIR": "change to DIR before doing anything", "-f, --file=FILE": "read FILE as a makefile",
      "-i, --ignore-errors": "ignore errors from recipes", "-j, --jobs[=N]": "allow N jobs at once (one after another in this sandbox)", "-k, --keep-going": "keep going when some targets can't be made",
      "-n, --just-print": "don't actually run any recipe; just print them", "--dry-run": "same as -n", "-q, --question": "run no recipe; exit status says if up to date", "-r, --no-builtin-rules": "disable the built-in implicit rules",
      "-s, --silent, --quiet": "don't echo recipes", "-t, --touch": "touch targets instead of remaking them", "-w, --print-directory": "print the current directory", "--no-print-directory": "turn off -w", "-e, --environment-overrides": "environment variables override makefiles", "VAR=VALUE": "set a variable, overriding the makefile" },
    description: ["Read a Makefile of rules (target: prerequisites, then recipe lines that start with a TAB) and rebuild only the targets whose prerequisites changed, comparing file modification times. Without a target, make builds the first one in the file.",
      "Variables (CC = gcc), automatic variables ($@ the target, $< the first prerequisite, $^ all of them), pattern rules (%.o: %.c), built-in rules and the usual functions ($(wildcard), $(patsubst)...) work as in GNU make."],
    examples: [["make", "build the first target in ./Makefile"], ["make -n", "show what would run without running it"], ["make clean", "run the clean target"], ["make -C src", "run make in the src directory"], ["make CFLAGS=-g", "build with a different CFLAGS"]],
    seeAlso: ["gcc", "automake", "autoconf"],
    fn: makeMain,
  });
  /* ---- registration: generators, docs, formatting, hello ---- */
  REG("bison", "bison", "3.8.2", "GNU Project parser generator (yacc replacement)", "bison [OPTION]... FILE", { "-d, --defines, --header[=FILE]": "also produce a header file", "-o, --output=FILE": "leave output to FILE", "-y, --yacc": "emulate POSIX Yacc (output y.tab.c)", "-b, --file-prefix=PREFIX": "specify a PREFIX for output files", "-v, --verbose": "same as '--report=state' (writes FILE.output)", "-W, --warnings[=CATEGORY]": "report the warnings falling in CATEGORY (counterexamples...)", "-t, --debug": "instrument the parser for tracing", "-l, --no-lines": "don't generate '#line' directives" }, bisonMain,
    { versionText: "bison (GNU Bison) 3.8.2\nWritten by Robert Corbett and Richard Stallman.\n\nCopyright (C) 2021 Free Software Foundation, Inc.\nThis is free software; see the source for copying conditions.  There is NO\nwarranty; not even for MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.\n", description: ["Turn a grammar (a .y file with %token declarations, rules such as expr: expr '+' expr { $$ = $1 + $3; } and C code) into a C parser, FILE.tab.c, whose yyparse() function reads tokens from yylex(). This sandbox builds real LALR(1) tables, reports shift/reduce conflicts, and the generated parser compiles and runs here."], examples: [["bison -d calc.y", "write calc.tab.c and calc.tab.h"], ["bison -d calc.y && flex calc.l && gcc calc.tab.c lex.yy.c -o calc", "build a calculator from a grammar and a scanner"]], seeAlso: ["flex", "yacc", "gcc"] });
  REG("yacc", "bison", "3.8.2", "GNU Project parser generator (yacc replacement)", "yacc [OPTION]... FILE", { "-d": "also produce y.tab.h", "-v": "write y.output", "-o FILE": "leave output to FILE", "-b PREFIX": "specify a PREFIX for output files" }, bisonMain,
    { versionText: "bison (GNU Bison) 3.8.2\nWritten by Robert Corbett and Richard Stallman.\n", description: ["The POSIX name for bison: runs bison -y, which writes y.tab.c (and y.tab.h with -d)."] });
  REG("flex", "flex", "2.6.4", "the fast lexical analyser generator", "flex [OPTIONS] [FILE]...", { "-o, --outfile=FILE": "specify output filename (default lex.yy.c)", "-t, --stdout": "write scanner on stdout instead of lex.yy.c", "-i, --case-insensitive": "ignore case in patterns", "-v, --verbose": "write summary of scanner statistics to stdout", "-d, --debug": "enable debug mode in scanner", "-L, --noline": "suppress #line directives in scanner" }, flexMain,
    { versionText: "flex 2.6.4\n", description: ["Turn a list of patterns (regular expressions) and C actions into a scanner, lex.yy.c, whose yylex() function reads input and runs the action of the longest match. This sandbox builds a real DFA, and the scanner compiles and runs here; start conditions are not supported."], examples: [["flex scan.l && gcc lex.yy.c -o scan && echo 'abc 123' | ./scan", "build and run a scanner"]], seeAlso: ["bison", "gcc"] });
  REG("gperf", "gperf", "3.2.1", "generate a perfect hash function from a key set", "gperf [OPTION]... [INPUT-FILE]", { "-t, --struct-type": "allow the use of structures (accepted)", "-L, --language=LANGUAGE-NAME": "generate code in the language (ANSI-C)", "-N, --lookup-function-name=NAME": "specify name of generated lookup function (default in_word_set)", "-H, --hash-function-name=NAME": "specify name of generated hash function (default hash)", "--output-file=FILE": "write output to FILE instead of standard output", "-k, --key-positions=KEYS": "select the key positions used in the hash function" }, gperfMain,
    { versionText: "GNU gperf 3.2.1\nCopyright (C) 1989-2026 Free Software Foundation, Inc.\nLicense GPLv3+: GNU GPL version 3 or later <https://gnu.org/licenses/gpl.html>\nThis is free software: you are free to change and redistribute it.\nThere is NO WARRANTY, to the extent permitted by law.\nWritten by Douglas C. Schmidt and Bruno Haible.\n", description: ["Read a list of keywords and write C code for a hash function with no collisions for exactly those words, plus in_word_set(str, len) to test whether a string is one of them in a single lookup."] });
  REG("makeinfo", "texinfo", "7.3", "translate Texinfo documents", "makeinfo [OPTION]... TEXINFO-FILE...", { "-o, --output=DEST": "output to DEST", "--plaintext": "output plain text rather than Info", "--html": "output HTML rather than Info", "--no-split": "suppress any splitting of the output", "--no-headers": "suppress node separators and Node: lines", "--force": "preserve output even if errors" }, makeinfoMain,
    { ownHelp: false, versionText: "texi2any (GNU texinfo) 7.3\n\nCopyright (C) 2026 Free Software Foundation, Inc.\nLicense GPLv3+: GNU GPL version 3 or later <https://gnu.org/licenses/gpl.html>\nThis is free software: you are free to change and redistribute it.\nThere is NO WARRANTY, to the extent permitted by law.\n", description: ["Turn a Texinfo manual (.texi, with @node, @chapter, @code{...} and so on) into an Info file for the info reader, plain text (--plaintext) or HTML (--html). GNU manuals are written this way."], examples: [["makeinfo doc.texi", "write doc.info"], ["makeinfo --plaintext doc.texi", "print the manual as plain text"], ["makeinfo --html --no-split doc.texi", "write doc.html"]], seeAlso: ["texi2any", "install-info", "info"] });
  REG("texi2any", "texinfo", "7.3", "translate Texinfo documents", "texi2any [OPTION]... TEXINFO-FILE...", { "-o, --output=DEST": "output to DEST", "--plaintext": "output plain text rather than Info", "--html": "output HTML rather than Info", "--no-split": "suppress any splitting of the output" }, makeinfoMain,
    { versionText: "texi2any (GNU texinfo) 7.3\n", description: ["The Texinfo converter; makeinfo is another name for it."] });
  REG("install-info", "texinfo", "7.3", "update info/dir entries", "install-info [OPTION]... [INFO-FILE [DIR-FILE]]", { "--info-dir=DIR": "same as --dir-file=DIR/dir", "--dir-file=NAME": "specify file name of Info directory file", "--entry=TEXT": "insert TEXT as an Info directory entry", "--section=SEC": "put entry in section SEC of the directory", "--remove, --delete": "delete existing entries for INFO-FILE from DIR-FILE", "--description=TEXT": "the description of the entry is TEXT", "--quiet, --silent": "suppress warnings" }, installInfoMain,
    { versionText: "install-info (GNU texinfo) 7.3\n", description: ["Add (or with --remove, delete) the menu entry for an Info manual in the directory file 'dir' that the info reader shows first."] });
  REG("help2man", "help2man", "1.49.3", "generate a simple manual page", "help2man [OPTION]... EXECUTABLE", { "-n, --name=STRING": "description for the NAME paragraph", "-s, --section=SECTION": "section number for manual page (1, 6, 8)", "-m, --manual=TEXT": "name of manual (User Commands, ...)", "-S, --source=TEXT": "source of program (FSF, Debian, ...)", "-o, --output=FILE": "send output to FILE", "-N, --no-info": "suppress pointer to Texinfo manual", "-h, --help-option=STRING": "help option string", "-v, --version-option=STRING": "version option string", "--version-string=STRING": "version string" }, help2manMain,
    { versionText: "GNU help2man 1.49.3\n\nCopyright (C) 1997, 1998, 1999, 2000, 2001, 2002, 2003, 2004, 2005, 2009, 2010,\n2011, 2012, 2013, 2014, 2015, 2016, 2017, 2020, 2021, 2022 Free Software\nFoundation, Inc.\nThis is free software; see the source for copying conditions.  There is NO\nwarranty; not even for MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.\n\nWritten by Brendan O'Dea <bod@debian.org>\n", description: ["Run a program with --help and --version and turn what it prints into a man page in roff format (.TH, .SH, .TP ...). GNU packages use it to keep man pages in step with the programs."], examples: [["help2man -N hello > hello.1", "make a man page for hello"]] });
  REG("indent", "indent", "2.2.13", "change the appearance of a C program by inserting or deleting whitespace", "indent [OPTION]... [INPUT-FILE]...", { "-gnu, --gnu-style": "use GNU coding style (the default)", "-kr, --k-and-r-style": "use Kernighan & Ritchie coding style", "-linux, --linux-style": "use Linux coding style", "-orig, --original": "use original Berkeley coding style", "-st, --standard-output": "write to standard output", "-o, --output-file FILE": "write the result to FILE" }, indentMain,
    { ownHelp: true, versionText: "GNU indent 2.2.13\n", description: ["Reformat C source code: indentation, brace placement and spacing, in GNU style by default or K&R (-kr) or Linux kernel (-linux) style. Without -st or -o it rewrites the file and keeps a backup as FILE~."], examples: [["indent -st hello.c", "print hello.c in GNU style"], ["indent -kr hello.c", "rewrite hello.c in K&R style"]] });
  REG("cflow", "cflow", "1.8", "analyze control flow in C source files", "cflow [OPTION]... [FILE]...", { "-r, --reverse": "print reverse call tree (who calls each function)", "-x, --xref": "produce cross-reference listing only", "-n, --number": "print line numbers", "-d, --depth=NUMBER": "set the depth at which the flowgraph is cut off", "-b, --brief": "brief output", "-m, --main=NAME": "assume main function to be called NAME", "-o, --output=FILE": "set output file name" }, cflowMain,
    { versionText: "cflow (GNU cflow) 1.8\nCopyright (C) 2005-2026 Sergey Poznyakoff\nLicense GPLv3+: GNU GPL version 3 or later <http://gnu.org/licenses/gpl.html>\nThis is free software: you are free to change and redistribute it.\nThere is NO WARRANTY, to the extent permitted by law.\n\nWritten by Sergey Poznyakoff.\n", description: ["Print a call graph of C programs: starting from main, each function followed by the functions it calls, indented, with the file and line of each definition. -r prints the reverse graph (callers)."], examples: [["cflow hello.c util.c", "show which functions main calls"]] });
  REG("hello", "hello", "2.12.3", "print a friendly, customizable greeting", "hello [OPTION]...", { "-t, --traditional": "use traditional greeting", "-g, --greeting=TEXT": "use TEXT as the greeting message" }, helloMain,
    { ownHelp: true, description: ["GNU Hello prints a greeting. It exists as an example of a GNU package: it follows the GNU coding standards, uses Autoconf, Automake and gettext, and is translated into many languages."], examples: [["hello", "Hello, world!"], ["hello -t", "hello, world (the traditional greeting)"], ["hello -g 'Hi there'", "Hi there"]] });
  // GNU programs from these packages that this sandbox deliberately leaves out
  for (const n of ["gfortran", "gnat", "gnatmake", "gccgo", "gdc", "gm2", "gdbserver", "gprof", "gcov", "c++filt", "objcopy", "elfedit", "dwp", "gold", "ld.gold", "ld.bfd",
    "autoscan", "autom4te", "autoupdate", "ifnames", "gettextize", "autopoint", "msgcat", "msgconv", "msggrep", "msgunfmt", "msgattrib", "msgcomm", "msgen", "msgexec", "msgfilter", "msguniq", "recode-sr-latin",
    "envsubst", "texi2dvi", "texi2pdf", "pdftexi2dvi", "pod2texi", "texindex", "lex", "flex++", "libtool-ltdl"]) if (!G.commands[n]) G.knownButMissing.add(n);
})();
