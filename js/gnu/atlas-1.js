/* GNU package atlas, part 1 (3dldf … complexity). Data only: see the contract in js/gnu. */
(function () {
  const A = (window.GNU_ATLAS = window.GNU_ATLAS || []);
  A.push(
    {
      id: "3dldf", name: "GNU 3DLDF", cat: "doc", tags: ["3d", "drawing", "metapost", "tex"],
      summary: "A C++ program for three-dimensional drawing that writes MetaPost code, for 3D figures in TeX documents.",
      about: "3DLDF lets you describe points, paths and solids in three dimensions and projects them into MetaPost code, which MetaPost turns into PostScript drawings. It is meant for people who typeset with TeX and want 3D diagrams in their documents. It is written in C++ using CWEB, a literate programming system, and its latest release, 2.0.3, came out in 2013.",
      cmds: ["3dldf"], try: null, example: null, lang: ["C++"], since: null, status: "inactive",
      fedora: null, brew: null, related: ["texinfo", "groff"], stage: null, url: "https://www.gnu.org/software/3dldf/"
    },
    {
      id: "8sync", name: "GNU 8sync", cat: "lib", tags: ["guile", "async", "actors", "scheme"],
      summary: "An asynchronous programming library for GNU Guile that uses delimited continuations instead of callbacks.",
      about: "8sync (pronounced \"eight-sync\") lets Guile programs do non-blocking work, such as network I/O, while the code still reads top to bottom. It uses delimited continuations to suspend and resume work, so you avoid nested callbacks. Its Savannah page lists it as pre-alpha, and it has seen little activity in recent years.",
      cmds: [], try: null, example: null, lang: ["Scheme"], since: null, status: "inactive",
      fedora: null, brew: null, related: ["guile", "artanis"], stage: null, url: "https://www.gnu.org/software/8sync/"
    },
    {
      id: "a2ps", name: "GNU a2ps", cat: "doc", tags: ["postscript", "printing", "pretty-print"],
      summary: "Converts text files and many other formats into PostScript, ready for printing.",
      about: "a2ps (\"any to PostScript\") turns plain text, source code and other files into PostScript, by default printing two pages side by side on each sheet with headers. It pretty-prints source code with highlighting for many languages, and hands other formats to helper programs such as groff and gzip. It is handy for printing code listings and logs.",
      cmds: ["a2ps"], try: "a2ps -o listing.ps hello.c", example: null, lang: ["C"], since: null, status: "active",
      fedora: "a2ps", brew: "a2ps", related: ["enscript", "groff", "ghostscript"], stage: 24, url: "https://www.gnu.org/software/a2ps/"
    },
    {
      id: "acct", name: "GNU Accounting Utilities", cat: "admin", tags: ["accounting", "logins", "processes", "usage"],
      summary: "Tools that report who logged in, for how long, and which programs ran on a system.",
      about: "acct reads the kernel's process accounting records and the login records to show system usage patterns. `ac` totals login time per user, `lastcomm` lists recently run commands, `sa` summarizes resource use by program, and `accton` turns process accounting on or off. System administrators use it to audit and measure how a machine is used. On Fedora it is packaged as `psacct`.",
      cmds: ["ac", "accton", "lastcomm", "sa", "dump-acct", "dump-utmp"], try: "ac -p", example: null, lang: ["C"], since: null, status: "inactive",
      fedora: "psacct", brew: null, related: ["coreutils", "time"], stage: null, url: "https://www.gnu.org/software/acct/"
    },
    {
      id: "acm", name: "GNU ACM", cat: "games", tags: ["flight-simulator", "multiplayer", "x11"],
      summary: "A multiplayer flight simulator for air combat between players on different computers.",
      about: "ACM is an aerial combat simulator for the X Window System. Players on different computers fly jets modeled on aircraft such as the F-16C Falcon and the MiG-29 Fulcrum and fight each other over a network. It has had no new release in many years.",
      cmds: ["acm"], try: null, example: null, lang: ["C"], since: null, status: "inactive",
      fedora: null, brew: null, related: ["chess"], stage: null, url: "https://www.gnu.org/software/acm/"
    },
    {
      id: "adns", name: "GNU adns", cat: "lib", tags: ["dns", "resolver", "asynchronous", "c"],
      summary: "An asynchronous DNS (Domain Name System) resolver library for C, with command-line lookup tools.",
      about: "adns lets a C program start many DNS lookups at once and collect the answers as they arrive, instead of blocking on each one. It also ships small tools such as `adnshost` for lookups in scripts and `adnslogres`, which replaces IP addresses with host names in web server logs. It was written by Ian Jackson. On Fedora the command-line tools are in the separate `adns-progs` package.",
      cmds: ["adnshost", "adnsresfilter", "adnslogres"], try: "adnshost www.gnu.org",
      example: "adns_state ads;\nadns_init(&ads, adns_if_none, NULL);\n/* adns_submit(...) queries, then adns_check() or adns_wait() for answers */",
      lang: ["C"], since: null, status: "inactive",
      fedora: "adns", brew: "adns", related: ["inetutils", "libc"], stage: null, url: "https://www.gnu.org/software/adns/"
    },
    {
      id: "alive", name: "GNU Alive", cat: "net", tags: ["ping", "keepalive", "connection"],
      summary: "Sends periodic pings to a server to keep a network connection alive.",
      about: "Alive pings a host at a regular interval so an idle connection, such as a dial-up or a link that drops when quiet, stays open. Its current version is written in GNU Guile. It is a small, single-purpose tool; its latest release, 2.0.5, came out in 2022.",
      cmds: ["alive"], try: null, example: null, lang: ["Scheme"], since: null, status: "active",
      fedora: null, brew: null, related: ["inetutils", "guile"], stage: null, url: "https://www.gnu.org/software/alive/"
    },
    {
      id: "anastasis", name: "GNU Anastasis", cat: "sec", tags: ["key-backup", "recovery", "escrow", "privacy"],
      summary: "A protocol and service for backing up secrets with several escrow providers and recovering them later.",
      about: "Anastasis splits a core secret, such as the key to a wallet, among several independent providers, so you can recover it if you lose your copy. You prove who you are with answers to security questions, SMS or other methods, and no single provider learns the secret. It was built alongside GNU Taler, the GNU payment system.",
      cmds: ["anastasis-reducer", "anastasis-httpd"], try: null, example: null, lang: ["C"], since: null, status: "active",
      fedora: null, brew: null, related: ["gnunet", "libmicrohttpd", "libgcrypt"], stage: null, url: "https://www.gnu.org/software/anastasis/"
    },
    {
      id: "anubis", name: "GNU Anubis", cat: "net", tags: ["email", "smtp", "gpg", "mail-filter"],
      summary: "An outgoing mail processor that sits between your mail client and mail server to rewrite, sign or encrypt messages.",
      about: "Anubis runs between the Mail User Agent (MUA, your mail program) and the Mail Transfer Agent (MTA, the server that delivers mail). Every message you send passes through it first, so rules can change headers or the body, or encrypt and sign the message with GnuPG. It is configured with its own rule language. (It is unrelated to the newer web scraper filter of the same name.)",
      cmds: ["anubis"], try: null, example: null, lang: ["C"], since: null, status: "active",
      fedora: null, brew: null, related: ["gnupg", "mailutils", "gnutls"], stage: null, url: "https://www.gnu.org/software/anubis/"
    },
    {
      id: "apl", name: "GNU APL", cat: "lang", tags: ["apl", "array-language", "interpreter"],
      summary: "A free interpreter for the APL array programming language, following ISO standard 13751.",
      about: "APL is a language where one symbol can work on a whole array at once, so `+/⍳10` adds the numbers 1 to 10. GNU APL implements the ISO 13751 standard for extended APL and runs in a terminal. It is useful for learning array thinking, and APL influenced later array languages such as J.",
      cmds: ["apl"], try: "apl", example: "      +/⍳10\n55", lang: ["C++"], since: null, status: "active",
      fedora: null, brew: "gnu-apl", related: ["gawk", "octave"], stage: 26, url: "https://www.gnu.org/software/apl/"
    },
    {
      id: "archimedes", name: "GNU Archimedes", cat: "sci", tags: ["semiconductor", "simulation", "monte-carlo", "physics"],
      summary: "A simulator for submicron and mesoscopic semiconductor devices using the Ensemble Monte Carlo method.",
      about: "Archimedes helps engineers design and test semiconductor devices on a computer before building them. It uses the Ensemble Monte Carlo method to follow many charge carriers through a device, and the device and its materials are described in a simple input script. It has had no new release in many years.",
      cmds: ["archimedes"], try: null, example: null, lang: ["C"], since: null, status: "inactive",
      fedora: null, brew: null, related: ["octave", "gsl"], stage: null, url: "https://www.gnu.org/software/archimedes/"
    },
    {
      id: "aris", name: "GNU Aris", cat: "edu", tags: ["logic", "proofs", "natural-deduction"],
      summary: "A program for writing and checking logical proofs in propositional and predicate logic.",
      about: "Aris lets students build proofs step by step with natural deduction, and checks each step against its inference and equivalence rules. It supports propositional and predicate logic, Boolean algebra and arithmetic, and can cite earlier proofs. It uses standard logic symbols and is aimed at beginners in logic courses.",
      cmds: ["aris"], try: null, example: null, lang: ["C"], since: null, status: "inactive",
      fedora: null, brew: null, related: [], stage: null, url: "https://www.gnu.org/software/aris/"
    },
    {
      id: "artanis", name: "GNU Artanis", cat: "web", tags: ["web-framework", "guile", "scheme", "mvc"],
      summary: "A web application framework written in GNU Guile Scheme.",
      about: "Artanis gives Guile programmers the usual tools for building websites: URL routing (including RESTful routes), templates, sessions, database access and page caching. Its command-line tool `art` creates new projects and runs the server. It is one of the few full web frameworks for Scheme.",
      cmds: ["art"], try: "art create myapp",
      example: "(use-modules (artanis artanis))\n(init-server)\n(get \"/hello\" (lambda () \"hello world\"))\n(run #:port 8080)",
      lang: ["Scheme"], since: null, status: "active",
      fedora: null, brew: null, related: ["guile", "8sync"], stage: null, url: "https://www.gnu.org/software/artanis/"
    },
    {
      id: "aspell", name: "GNU Aspell", cat: "text", tags: ["spell-check", "dictionaries", "utf-8"],
      summary: "A spell checker that runs as a standalone program or as a library inside other programs.",
      about: "Aspell checks spelling interactively in a file, or lists misspelled words for scripts, and suggests corrections. It supports documents in UTF-8, many language dictionaries, and personal word lists. It was designed as a replacement for the older Ispell, and editors such as Emacs can use it.",
      cmds: ["aspell"], try: "aspell check letter.txt", example: null, lang: ["C++"], since: null, status: "active",
      fedora: "aspell", brew: "aspell", related: ["emacs"], stage: 23, url: "https://www.gnu.org/software/aspell/"
    },
    {
      id: "auctex", name: "AUCTeX", cat: "editor", tags: ["emacs", "tex", "latex"],
      summary: "An Emacs package for writing TeX and LaTeX documents.",
      about: "AUCTeX turns Emacs into an environment for TeX and LaTeX: it inserts common macros with a few keystrokes, runs the compiler and the viewer for you, and jumps to errors. It can also show inline previews of formulas and figures right in the buffer. It is distributed through GNU ELPA, the Emacs package archive.",
      cmds: [], try: null, example: "(setq TeX-auto-save t)\n(setq TeX-parse-self t)", lang: ["Emacs Lisp"], since: null, status: "active",
      fedora: "emacs-auctex", brew: null, related: ["emacs", "texinfo"], stage: null, url: "https://www.gnu.org/software/auctex/"
    },
    {
      id: "autoconf", name: "GNU Autoconf", cat: "build", tags: ["configure", "portability", "m4", "autotools"],
      summary: "Generates `configure` scripts that adapt a source package to the system it is being built on.",
      about: "You write `configure.ac` using M4 macros, and Autoconf expands it into a portable shell script, `configure`, that tests the system (compiler, headers, libraries) and writes the Makefiles. Users who build the software only need a shell, not Autoconf. The familiar `./configure && make && make install` comes from it.",
      cmds: ["autoconf", "autoheader", "autoreconf", "autoscan", "autoupdate", "ifnames", "autom4te"], try: "autoreconf --install",
      example: "AC_INIT([hello], [1.0])\nAM_INIT_AUTOMAKE\nAC_PROG_CC\nAC_CONFIG_FILES([Makefile])\nAC_OUTPUT",
      lang: ["M4", "Shell", "Perl"], since: null, status: "active",
      fedora: "autoconf", brew: "autoconf", related: ["automake", "libtool", "m4", "autoconf-archive", "gnulib"], stage: 17, url: "https://www.gnu.org/software/autoconf/"
    },
    {
      id: "autoconf-archive", name: "GNU Autoconf Archive", cat: "build", tags: ["autoconf", "m4", "macros"],
      summary: "A collection of over 450 community-contributed macros for Autoconf.",
      about: "The Autoconf Archive collects ready-made M4 macros for checks that Autoconf itself does not provide, such as finding a C++ standard version, Python, or a particular library. You copy a macro into your project's `m4/` folder or install the package and call it from `configure.ac`. Most macro names start with `AX_`.",
      cmds: [], try: null, example: "AX_CXX_COMPILE_STDCXX([17], [noext], [mandatory])", lang: ["M4"], since: null, status: "active",
      fedora: "autoconf-archive", brew: "autoconf-archive", related: ["autoconf", "automake", "m4"], stage: 17, url: "https://www.gnu.org/software/autoconf-archive/"
    },
    {
      id: "autogen", name: "GNU AutoGen", cat: "build", tags: ["code-generation", "templates", "options"],
      summary: "Generates repetitive program text, such as option parsing code, from templates and definitions.",
      about: "AutoGen fills templates with values from a definitions file, so text that must stay in sync across many places is written once. Its AutoOpts add-on generates command-line option parsing code, usage text and man pages from one description. Its latest release, 5.18.16, came out in 2018.",
      cmds: ["autogen", "columns", "getdefs", "xml2ag"], try: null, example: null, lang: ["C", "Scheme"], since: null, status: "inactive",
      fedora: "autogen", brew: "autogen", related: ["guile", "help2man"], stage: null, url: "https://www.gnu.org/software/autogen/"
    },
    {
      id: "automake", name: "GNU Automake", cat: "build", tags: ["makefile", "autotools", "gnu-standards"],
      summary: "Generates standards-compliant Makefiles from short `Makefile.am` descriptions.",
      about: "In `Makefile.am` you list what to build and from which sources, and Automake writes a `Makefile.in` that `configure` turns into a full Makefile. The result has the standard targets the GNU Coding Standards ask for, such as `install`, `clean`, `check` and `dist`. It works together with Autoconf and its `aclocal` tool gathers the needed macros.",
      cmds: ["automake", "aclocal"], try: "automake --add-missing",
      example: "bin_PROGRAMS = hello\nhello_SOURCES = hello.c",
      lang: ["Perl"], since: null, status: "active",
      fedora: "automake", brew: "automake", related: ["autoconf", "libtool", "make", "hello"], stage: 17, url: "https://www.gnu.org/software/automake/"
    },
    {
      id: "avl", name: "GNU libavl", cat: "lib", tags: ["data-structures", "binary-trees", "avl", "red-black"],
      summary: "A C library of binary search trees and balanced trees, written as a literate program.",
      about: "libavl implements AVL trees, red-black trees and other binary search tree variants, which keep search, insert and delete fast (O(log n)) as data grows. It is written as a literate program by Ben Pfaff, so the source doubles as a book that explains each algorithm. It is useful both as a library and as study material.",
      cmds: [], try: null, example: null, lang: ["C"], since: null, status: "inactive",
      fedora: null, brew: null, related: ["gsl"], stage: null, url: "https://www.gnu.org/software/avl/"
    },
    {
      id: "ballandpaddle", name: "GNU Ball and Paddle", cat: "games", tags: ["arcade", "breakout", "guile"],
      summary: "A brick-breaking arcade game whose objects can be scripted with GNU Guile.",
      about: "You move a paddle at the bottom of the screen to bounce a ball into bricks and clear them. Its twist is that events and properties of the bricks, ball and other objects can be scripted in Guile, so players can design new levels and behaviors. It has had no new release in many years.",
      cmds: ["ballandpaddle"], try: null, example: null, lang: ["C++", "Scheme"], since: null, status: "inactive",
      fedora: null, brew: null, related: ["guile"], stage: null, url: "https://www.gnu.org/software/ballandpaddle/"
    },
    {
      id: "barcode", name: "GNU Barcode", cat: "doc", tags: ["barcodes", "postscript", "printing"],
      summary: "Generates printable barcodes from text strings, as PostScript or Encapsulated PostScript.",
      about: "GNU Barcode encodes text in standard barcode formats such as EAN, UPC and Code 128, and writes the result as PostScript or EPS (Encapsulated PostScript) that you can print or place in a document. It can also lay out sheets of labels. It works both as a command and as a C library.",
      cmds: ["barcode"], try: "barcode -b HELLO -e code128 -o hello.ps", example: null, lang: ["C"], since: null, status: "inactive",
      fedora: "barcode", brew: "gnu-barcode", related: ["ghostscript", "groff"], stage: null, url: "https://www.gnu.org/software/barcode/"
    },
    {
      id: "bash", name: "GNU Bash", cat: "core", tags: ["shell", "scripting", "command-line"],
      summary: "The Bourne Again SHell: the GNU system's command-line interpreter and scripting language.",
      about: "Bash reads the commands you type, runs programs, connects them with pipes and runs shell scripts. It is compatible with the Bourne shell (`sh`) and adds features from the Korn and C shells: command-line editing, history, functions, aliases and job control. It was written by Brian Fox for the GNU Project and is the default shell on most GNU/Linux systems.",
      cmds: ["bash", "bashbug"], try: "bash --version",
      example: "for f in *.txt; do\n  echo \"$f: $(wc -l < \"$f\") lines\"\ndone",
      lang: ["C"], since: 1989, status: "active",
      fedora: "bash", brew: "bash", related: ["coreutils", "readline"], stage: null, url: "https://www.gnu.org/software/bash/"
    },
    {
      id: "bayonne", name: "GNU Bayonne", cat: "net", tags: ["telephony", "sip", "voip", "ivr"],
      summary: "The telephony application server of the GNU Telephony project, focused on SIP.",
      about: "Bayonne is a server for building telephone applications, such as voice menus and voicemail, on top of SIP (Session Initiation Protocol) for voice over IP. It is built on the GNU Telephony libraries such as Common C++ and ccScript. It has had no new release in many years.",
      cmds: [], try: null, example: null, lang: ["C++"], since: null, status: "inactive",
      fedora: null, brew: null, related: ["commoncpp", "ccscript", "ccaudio", "ccrtp"], stage: null, url: "https://www.gnu.org/software/bayonne/"
    },
    {
      id: "bazaar", name: "GNU Bazaar", cat: "build", tags: ["version-control", "vcs", "distributed"],
      summary: "A version control system that supports both distributed and centralized workflows.",
      about: "Bazaar (`bzr`) records changes to a project's files over time, like Git or Mercurial, and can work with or without a central server. It was used for Launchpad and Ubuntu development. Bazaar itself is no longer developed; its community fork, Breezy (`brz`), continues the code and can read Bazaar branches.",
      cmds: ["bzr"], try: "bzr init", example: null, lang: ["Python"], since: null, status: "inactive",
      fedora: null, brew: null, related: [], stage: null, url: "https://www.gnu.org/software/bazaar/"
    },
    {
      id: "bc", name: "GNU bc", cat: "sci", tags: ["calculator", "arbitrary-precision", "math"],
      summary: "An arbitrary-precision calculator language with C-like syntax; also includes `dc`.",
      about: "bc evaluates math expressions with as many digits as you ask for, either interactively or from a pipe. Its `-l` option loads a math library with sine, arctangent, logarithms and more, and `scale` sets the number of decimal places. The package also includes `dc`, a reverse-Polish (postfix) calculator.",
      cmds: ["bc", "dc"], try: "echo \"scale=20; 4*a(1)\" | bc -l", example: null, lang: ["C"], since: null, status: "active",
      fedora: "bc", brew: "bc", related: ["dc", "units", "gmp"], stage: 23, url: "https://www.gnu.org/software/bc/"
    },
    {
      id: "bfd", name: "GNU BFD", cat: "lib", tags: ["object-files", "elf", "binary-formats"],
      summary: "The Binary File Descriptor library for reading and writing object files in many formats; part of Binutils.",
      about: "BFD gives programs one interface to object files and executables in many formats, such as ELF, COFF and Mach-O. Tools in GNU Binutils such as `objdump`, `objcopy` and `ld`, and the debugger GDB, use it to work with binaries. It has no separate release: it ships inside Binutils.",
      cmds: [], try: null, example: null, lang: ["C"], since: null, status: "decommissioned",
      fedora: "binutils-devel", brew: null, related: ["binutils", "gdb"], stage: 16, url: "https://www.gnu.org/software/bfd/"
    },
    {
      id: "binutils", name: "GNU Binutils", cat: "dev", tags: ["assembler", "linker", "objdump", "elf"],
      summary: "Tools for creating and inspecting binary files, including the assembler `as` and the linker `ld`.",
      about: "Binutils is the other half of a GNU toolchain next to GCC: `as` turns assembly into object files and `ld` links them into programs. It also includes `objdump` and `readelf` to look inside binaries, `nm` to list symbols, `strings`, `strip`, `ar` for static libraries, and `gprof` for profiling. The BFD library underneath handles the many object file formats.",
      cmds: ["as", "ld", "objdump", "readelf", "nm", "strings", "strip", "ar", "ranlib", "objcopy", "size", "addr2line", "c++filt", "gprof"],
      try: "objdump -d /bin/true | head -n 20", example: null, lang: ["C"], since: null, status: "active",
      fedora: "binutils", brew: "binutils", related: ["gcc", "gdb", "bfd"], stage: 16, url: "https://www.gnu.org/software/binutils/"
    },
    {
      id: "bison", name: "GNU Bison", cat: "dev", tags: ["parser-generator", "yacc", "grammar", "lr"],
      summary: "A parser generator that turns a grammar description into a parser in C, C++ or Java.",
      about: "You describe a language's grammar with rules and actions, and Bison writes a parser for it: deterministic LR (LALR by default) or generalized LR (GLR). It is compatible with Yacc, the classic Unix parser generator (`bison -y` acts like `yacc`), and is often paired with a scanner from Flex. It is used to build parsers for configuration files, query languages and compilers.",
      cmds: ["bison"], try: "bison -d calc.y",
      example: "exp: exp '+' exp  { $$ = $1 + $3; }\n   | NUM\n   ;",
      lang: ["C"], since: null, status: "active",
      fedora: "bison", brew: "bison", related: ["m4", "gcc"], stage: 18, url: "https://www.gnu.org/software/bison/"
    },
    {
      id: "bool", name: "GNU Bool", cat: "text", tags: ["search", "boolean", "grep", "html"],
      summary: "Searches files with Boolean expressions such as `hello AND world`, including NEAR.",
      about: "Bool is like grep for word combinations: it finds files or passages that match expressions built with AND, OR, NOT and NEAR (words close to each other). It handles line breaks and paragraphs sensibly and understands HTML files. It has had no new release in many years.",
      cmds: ["bool"], try: "bool \"hello AND world\" notes.txt", example: null, lang: ["C"], since: null, status: "inactive",
      fedora: null, brew: null, related: ["grep"], stage: null, url: "https://www.gnu.org/software/bool/"
    },
    {
      id: "bpel2owfn", name: "GNU BPEL2oWFN", cat: "sci", tags: ["petri-nets", "bpel", "web-services", "verification"],
      summary: "Translates WS-BPEL web service processes into open Workflow Nets (a kind of Petri net) for analysis.",
      about: "BPEL2oWFN converts a business process written in WS-BPEL (Web Services Business Process Execution Language) into a Petri net model called an open Workflow Net. Model checkers can then look for problems such as deadlocks. It uses static analysis to keep the generated models small. It came from academic research and has had no release in many years.",
      cmds: ["bpel2owfn"], try: null, example: null, lang: ["C++"], since: null, status: "inactive",
      fedora: null, brew: null, related: [], stage: null, url: "https://www.gnu.org/software/bpel2owfn/"
    },
    {
      id: "c-graph", name: "GNU C-Graph", cat: "edu", tags: ["convolution", "signals", "teaching"],
      summary: "A teaching tool that shows how convolution of two signals works.",
      about: "C-Graph helps students of signals and systems see the convolution process step by step, without writing code. Interactive dialogs guide the user through choosing signals and viewing the results as graphs. It is a small, specialized educational program.",
      cmds: ["c-graph"], try: null, example: null, lang: ["Fortran"], since: null, status: "inactive",
      fedora: null, brew: null, related: ["octave"], stage: null, url: "https://www.gnu.org/software/c-graph/"
    },
    {
      id: "c-intro-and-ref", name: "GNU C Introduction and Reference Manual", cat: "doc", tags: ["c", "manual", "book"],
      summary: "A manual that teaches the C language as GNU C and also serves as a reference.",
      about: "This free manual teaches C step by step and also works as a reference for the language, including the GNU extensions that GCC supports. Richard Stallman is its lead author. It is written in Texinfo, so you can read it in Info, as HTML or as a PDF.",
      cmds: [], try: null, example: null, lang: [], since: null, status: "active",
      fedora: null, brew: null, related: ["gcc", "texinfo", "libc"], stage: 16, url: "https://www.gnu.org/software/c-intro-and-ref/"
    },
    {
      id: "ccaudio", name: "GNU ccAudio", cat: "lib", tags: ["audio", "c++", "telephony"],
      summary: "A portable C++ library for reading and writing audio files as sequences of samples.",
      about: "ccAudio2 treats audio as samples rather than raw bytes, and handles byte order and file metadata for you. It supports Sun audio, raw samples and RIFF (WAV) data, and includes codecs used in telephony. It is part of GNU Telephony, alongside Common C++ and Bayonne.",
      cmds: [], try: null, example: null, lang: ["C++"], since: null, status: "inactive",
      fedora: null, brew: null, related: ["commoncpp", "bayonne", "ccrtp"], stage: null, url: "https://www.gnu.org/software/ccaudio/"
    },
    {
      id: "ccd2cue", name: "GNU ccd2cue", cat: "disk", tags: ["cd", "cue-sheet", "disc-images"],
      summary: "Converts CloneCD's proprietary CCD files into CUE sheets that free CD burning software understands.",
      about: "Disc images are often shipped with a CCD file that describes how tracks are laid out, a format from the proprietary CloneCD program. ccd2cue converts it to the widely supported CUE format, so free tools such as cdrdao can burn the image. It is a small, single-purpose tool.",
      cmds: ["ccd2cue"], try: "ccd2cue -o image.cue image.ccd", example: null, lang: ["C"], since: null, status: "inactive",
      fedora: null, brew: null, related: ["xorriso"], stage: null, url: "https://www.gnu.org/software/ccd2cue/"
    },
    {
      id: "ccide", name: "GNU Ccide", cat: "dev", tags: ["decision-tables", "code-generator", "c"],
      summary: "Generates C code from decision tables, replacing long chains of nested if-else statements.",
      about: "With Ccide you write the conditions and actions of a piece of logic as a decision table, which is easier to read and check than nested if-else code. Ccide then expands the table into portable C.",
      cmds: ["ccide"], try: null, example: null, lang: [], since: null, status: "inactive",
      fedora: null, brew: null, related: ["gcc"], stage: null, url: "https://www.gnu.org/software/ccide/"
    },
    {
      id: "ccrtp", name: "GNU ccRTP", cat: "lib", tags: ["rtp", "voip", "streaming", "c++"],
      summary: "A C++ implementation of RTP, the IETF (Internet Engineering Task Force) Real-time Transport Protocol.",
      about: "RTP carries audio and video over IP networks, for example in voice over IP calls. ccRTP implements RTP and its control protocol RTCP as a C++ framework, suitable for both busy servers and simple clients. It is part of GNU Telephony and builds on Common C++.",
      cmds: [], try: null, example: null, lang: ["C++"], since: null, status: "inactive",
      fedora: "ccrtp", brew: null, related: ["commoncpp", "ccaudio", "bayonne"], stage: null, url: "https://www.gnu.org/software/ccrtp/"
    },
    {
      id: "ccscript", name: "GNU ccScript", cat: "lib", tags: ["scripting", "virtual-machine", "c++", "telephony"],
      summary: "A C++ library that adds a small scripting virtual machine to real-time, state-driven programs.",
      about: "ccScript3 embeds a simple interpreted language in a C++ application, built for systems that move between states in real time, such as telephony servers. GNU Bayonne used it to script call flows. It has had no new release in many years.",
      cmds: [], try: null, example: null, lang: ["C++"], since: null, status: "inactive",
      fedora: null, brew: null, related: ["bayonne", "commoncpp"], stage: null, url: "https://www.gnu.org/software/ccscript/"
    },
    {
      id: "cflow", name: "GNU cflow", cat: "dev", tags: ["call-graph", "c", "code-analysis"],
      summary: "Reads C source files and prints a call graph: which functions call which.",
      about: "cflow shows the structure of a C program as an indented tree, starting from `main` by default, or as a reverse graph of who calls each function. Output can be in the POSIX format or GNU's extended format. It also comes with an Emacs mode for browsing its output, and helps when exploring unfamiliar code.",
      cmds: ["cflow"], try: "cflow main.c", example: null, lang: ["C"], since: null, status: "active",
      fedora: "cflow", brew: "cflow", related: ["global", "idutils", "complexity", "gcc"], stage: 18, url: "https://www.gnu.org/software/cflow/"
    },
    {
      id: "cgicc", name: "GNU Cgicc", cat: "web", tags: ["cgi", "fastcgi", "c++", "forms"],
      summary: "A C++ library for writing CGI (Common Gateway Interface) web programs, with FastCGI support.",
      about: "Cgicc parses the form data a web server passes to a CGI program, from both GET and POST requests and including file uploads, and helps generate HTML. It lets C++ programs act as simple dynamic web pages. Its latest release, 3.2.20, came out in 2023.",
      cmds: [], try: null,
      example: "cgicc::Cgicc cgi;\ncgicc::form_iterator name = cgi.getElement(\"name\");",
      lang: ["C++"], since: null, status: "active",
      fedora: null, brew: null, related: ["libmicrohttpd"], stage: null, url: "https://www.gnu.org/software/cgicc/"
    },
    {
      id: "chess", name: "GNU Chess", cat: "games", tags: ["chess", "engine", "xboard"],
      summary: "A chess engine you can play against in the terminal or through a graphical board such as XBoard.",
      about: "GNU Chess plays chess against you in a text interface, or acts as the engine behind a graphical program such as GNU XBoard. It is one of the oldest GNU programs, and chess engines are a classic way to explore search algorithms. Its command is `gnuchess`.",
      cmds: ["gnuchess"], try: "gnuchess", example: null, lang: ["C++"], since: null, status: "active",
      fedora: "gnuchess", brew: "gnu-chess", related: ["xboard", "acm"], stage: null, url: "https://www.gnu.org/software/chess/"
    },
    {
      id: "cim", name: "GNU Cim", cat: "lang", tags: ["simula", "compiler", "oop"],
      summary: "A compiler for Simula, the first object-oriented programming language.",
      about: "Simula, created in Norway in the 1960s, introduced classes, objects and inheritance. Cim compiles Simula programs by translating them to C and passing that to a C compiler. It is mostly of historical and teaching interest and has had no new release in many years.",
      cmds: ["cim"], try: null, example: null, lang: ["C"], since: null, status: "inactive",
      fedora: null, brew: null, related: ["gcc", "smalltalk"], stage: null, url: "https://www.gnu.org/software/cim/"
    },
    {
      id: "classpath", name: "GNU Classpath", cat: "lib", tags: ["java", "class-library", "jvm"],
      summary: "A free implementation of the Java core class libraries, for free Java virtual machines and compilers.",
      about: "Before Java itself was released as free software, GNU Classpath supplied the standard library (`java.lang`, `java.util`, `java.io` and more) that free virtual machines and compilers needed. Projects such as GCJ, JamVM and Kaffe used it. After OpenJDK became free software, development slowed, and there has been no release in many years.",
      cmds: [], try: null, example: null, lang: ["Java", "C"], since: null, status: "inactive",
      fedora: null, brew: null, related: ["classpathx", "kawa", "gcc"], stage: null, url: "https://www.gnu.org/software/classpath/"
    },
    {
      id: "classpathx", name: "GNU Classpath Extensions", cat: "lib", tags: ["java", "javax", "servlet", "mail"],
      summary: "Free implementations of Java extension libraries (`javax.*`), such as mail, activation and servlets.",
      about: "The Classpath Extensions project wrote free versions of optional Java libraries, including GNU JavaMail, the Java Activation Framework and the Servlet API. Some of its work was moved into GNU Classpath itself when the libraries became part of standard Java. It has had no new release in many years.",
      cmds: [], try: null, example: null, lang: ["Java"], since: null, status: "inactive",
      fedora: null, brew: null, related: ["classpath"], stage: null, url: "https://www.gnu.org/software/classpathx/"
    },
    {
      id: "clisp", name: "GNU CLISP", cat: "lang", tags: ["common-lisp", "lisp", "interpreter", "compiler"],
      summary: "An implementation of ANSI Common Lisp with an interpreter, a bytecode compiler and a debugger.",
      about: "CLISP runs Common Lisp, a high-level, multi-paradigm language known for its macros and interactive development. It compiles to portable bytecode, so it runs on many systems, and includes an interactive prompt (REPL), a debugger and the CLOS object system. Bruno Haible and Michael Stoll started it.",
      cmds: ["clisp"], try: "clisp -x \"(+ 1 2)\"",
      example: "(defun square (x) (* x x))\n(square 12) ; => 144",
      lang: ["C", "Common Lisp"], since: null, status: "active",
      fedora: "clisp", brew: "clisp", related: ["guile", "mit-scheme", "emacs"], stage: 26, url: "https://www.gnu.org/software/clisp/"
    },
    {
      id: "combine", name: "GNU combine", cat: "text", tags: ["join", "merge", "keys", "data"],
      summary: "Merges records from several files by a common key, like a more powerful `join`.",
      about: "combine loads a reference file into a hash table by key and matches records from other files against it. Unlike the coreutils `join`, it does not need sorted input and can merge any number of files. It also parses dates and can walk directories. It has had no new release in many years.",
      cmds: ["combine"], try: null, example: null, lang: ["C"], since: null, status: "inactive",
      fedora: null, brew: null, related: ["coreutils", "gawk", "datamash"], stage: null, url: "https://www.gnu.org/software/combine/"
    },
    {
      id: "commoncpp", name: "GNU Common C++ / uCommon", cat: "lib", tags: ["c++", "threads", "sockets", "framework"],
      summary: "A portable C++ framework for threads, synchronization, sockets and data handling.",
      about: "GNU Common C++ gives C++ programs portable classes for threads, locks, sockets, serialization and XML parsing. Its current form, uCommon, is a smaller reimplementation that also provides the older Common C++ API. It is the base of the GNU Telephony libraries such as ccRTP.",
      cmds: [], try: null, example: null, lang: ["C++"], since: null, status: "inactive",
      fedora: "ucommon", brew: "ucommon", related: ["ccrtp", "ccaudio", "ccscript", "bayonne"], stage: null, url: "https://www.gnu.org/software/commoncpp/"
    },
    {
      id: "complexity", name: "GNU Complexity", cat: "dev", tags: ["code-analysis", "metrics", "c"],
      summary: "Measures C functions and points out ones that are too long or convoluted to understand easily.",
      about: "complexity scores each function in C source files by how deeply nested and long it is, and reports the ones above a threshold. This helps when reviewing unfamiliar code or deciding what to refactor. It is a small command-line tool.",
      cmds: ["complexity"], try: "complexity main.c", example: null, lang: ["C"], since: null, status: "inactive",
      fedora: null, brew: null, related: ["cflow", "indent", "gcc"], stage: null, url: "https://www.gnu.org/software/complexity/"
    }
  );
})();
