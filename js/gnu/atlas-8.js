/* Carino Learn — GNU Atlas data, part 8 (spacechart … zile). See js/gnu/atlas.js. */
(function () {
  const A = (window.GNU_ATLAS = window.GNU_ATLAS || []);
  A.push(
    {
      id: "spacechart", name: "GNU SpaceChart", cat: "sci", tags: ["astronomy", "stars", "3d"],
      summary: "A program for viewing how the stars are spread out in three-dimensional space.",
      about: "SpaceChart shows the stars as points in 3D space, so you can measure the distance between two stars and look at the sky from any point of view. You can filter what you see by spectral class and luminosity. It is a small program that has seen little work in many years.",
      cmds: [], try: null, example: null, lang: [], since: null, status: "inactive",
      fedora: null, brew: null, related: [], stage: null,
      url: "https://www.gnu.org/software/spacechart/"
    },
    {
      id: "spell", name: "GNU Spell", cat: "text", tags: ["spelling", "spell check", "unix"],
      summary: "A command-line spell checker that prints each misspelled word of its input on a line of its own.",
      about: "Spell is a clone of the classic Unix `spell` command. It reads text and lists the words it does not recognize, one per line, which makes it easy to use in pipes and scripts. It does not hold a dictionary itself: it is a wrapper that calls GNU Aspell or Ispell to do the checking.",
      cmds: ["spell"], try: "spell report.txt", example: null, lang: ["C"], since: null, status: "inactive",
      fedora: null, brew: null, related: ["aspell"], stage: null,
      url: "https://www.gnu.org/software/spell/"
    },
    {
      id: "sqltutor", name: "GNU Sqltutor", cat: "edu", tags: ["sql", "database", "tutorial"],
      summary: "A web-based, interactive tutorial for learning SQL (Structured Query Language).",
      about: "Sqltutor runs on a web server and asks the learner a series of SQL questions in a dialog. At the end it shows an evaluation, with the correct answers for the questions the learner got wrong. Its tutorials are available in more than one language.",
      cmds: [], try: null, example: null, lang: [], since: null, status: "inactive",
      fedora: null, brew: null, related: [], stage: null,
      url: "https://www.gnu.org/software/sqltutor/"
    },
    {
      id: "src-highlite", name: "GNU Source-highlight", cat: "doc", tags: ["syntax highlighting", "html", "latex", "terminal"],
      summary: "Turns source code into a document where keywords, strings and comments are shown in different colors.",
      about: "Source-highlight reads a source file and writes a highlighted copy. It knows over 150 languages and writes several output formats, including HTML, LaTeX, ODF (OpenDocument Format) and ANSI color escapes for the terminal. A common use is the `src-hilite-lesspipe.sh` script, which makes `less` show colored code.",
      cmds: ["source-highlight", "source-highlight-settings", "check-regexp"],
      try: "source-highlight -i hello.c -o hello.html",
      example: "source-highlight --out-format=esc -i script.sh | less -R",
      lang: ["C++"], since: null, status: "inactive",
      fedora: "source-highlight", brew: "source-highlight", related: ["less", "enscript"], stage: null,
      url: "https://www.gnu.org/software/src-highlite/"
    },
    {
      id: "ssw", name: "GNU Spread Sheet Widget", cat: "lib", tags: ["gtk", "spreadsheet", "widget", "gui"],
      summary: "A GTK widget that shows tabular data in a grid you can view and edit, like a spreadsheet.",
      about: "The Spread Sheet Widget gives GTK programs a two-dimensional grid of cells, with cut and paste and drag and drop. It follows the model-view-controller design and is built to stay fast on very large data sets. It is a library for programmers, not a spreadsheet program on its own.",
      cmds: [], try: null, example: null, lang: ["C"], since: null, status: "active",
      fedora: null, brew: null, related: ["pspp"], stage: null,
      url: "https://www.gnu.org/software/ssw/"
    },
    {
      id: "stalkerfs", name: "GNU stalkerfs", cat: "text", tags: ["desktop search", "fuse", "virtual filesystem", "tags"],
      summary: "A desktop search system whose interface is a virtual filesystem: searches are files, results are symlinks.",
      about: "With stalkerfs you search by creating a file that holds filter rules, then reading a directory of symbolic links to the matching files. It indexes basic file metadata (name, size, owner) and guesses each file's MIME type to gather more details. Its Savannah page also describes planned tagging, with each tag shown as a directory. It never got past an early stage.",
      cmds: [], try: null, example: null, lang: ["Python"], since: null, status: "inactive",
      fedora: null, brew: null, related: ["findutils"], stage: null,
      url: "https://www.gnu.org/software/stalkerfs/"
    },
    {
      id: "stow", name: "GNU Stow", cat: "admin", tags: ["symlinks", "dotfiles", "packages", "/usr/local"],
      summary: "A symlink manager that makes separate directories of files appear merged into one, such as /usr/local.",
      about: "Stow lets you install each program built from source into its own directory, then links its files into a shared tree like /usr/local. Removing a program is just unstowing it, which deletes its links. Many people also use Stow to manage their dotfiles from one folder kept in version control.",
      cmds: ["stow", "chkstow"],
      try: "cd ~/dotfiles && stow -t ~ bash",
      example: "cd /usr/local/stow\nstow hello-2.12      # link it into /usr/local\nstow -D hello-2.12   # remove the links again",
      lang: ["Perl"], since: null, status: "active",
      fedora: "stow", brew: "stow", related: ["hello", "coreutils"], stage: 23,
      url: "https://www.gnu.org/software/stow/"
    },
    {
      id: "stump", name: "GNU STUMP", cat: "net", tags: ["usenet", "moderation", "mailing lists", "robomoderator"],
      summary: "A robomoderator for moderated Usenet newsgroups and mailing lists, with moderation through the web.",
      about: "STUMP lets a team of human moderators share the work of approving posts to a newsgroup or list, through a web interface (WebSTUMP). It can also reject posts that break the group's rules without a person looking at them. It dates from the era when Usenet was a main discussion forum.",
      cmds: [], try: null, example: null, lang: ["Perl"], since: null, status: "inactive",
      fedora: null, brew: null, related: ["webstump"], stage: null,
      url: "https://www.gnu.org/software/stump/"
    },
    {
      id: "superopt", name: "GNU Superopt", cat: "dev", tags: ["superoptimizer", "assembly", "compiler research"],
      summary: "A superoptimizer: it searches exhaustively for the shortest machine instruction sequence for a function.",
      about: "Superopt generates every candidate instruction sequence, shortest first, and tests each one against the target function until one matches. This brute-force search finds clever tricks that compiler writers can then teach a compiler. It is a research tool for a handful of processor types, and gnu.org says it is looking for a maintainer.",
      cmds: [], try: null, example: null, lang: ["C"], since: null, status: "inactive",
      fedora: null, brew: null, related: ["gcc"], stage: null,
      url: "https://www.gnu.org/software/superopt/"
    },
    {
      id: "swbis", name: "GNU swbis", cat: "build", tags: ["posix", "packaging", "software administration"],
      summary: "An implementation of the POSIX software administration standard for packaging and installing software.",
      about: "Swbis provides the `sw` commands described by POSIX (IEEE 1387.2) for creating, installing, listing and verifying software packages, with network-transparent copying between hosts. It also has careful methods for making tarballs and checking their integrity. Few Linux distributions use this format today.",
      cmds: ["swpackage", "swinstall", "swlist", "swverify", "swremove", "swcopy"],
      try: null, example: null, lang: ["C"], since: null, status: "inactive",
      fedora: null, brew: null, related: ["tar"], stage: null,
      url: "https://www.gnu.org/software/swbis/"
    },
    {
      id: "sysutils", name: "GNU Sysutils", cat: "admin", tags: ["system administration", "utilities"],
      summary: "An early-stage collection of system administration utilities meant to complement Coreutils.",
      about: "Sysutils was meant to hold tools that are mainly useful to system administrators, or that need extra privileges to work. Its Savannah page lists it as pre-alpha, and its last release announced there is from 2006.",
      cmds: [], try: null, example: null, lang: [], since: null, status: "inactive",
      fedora: null, brew: null, related: ["coreutils"], stage: null,
      url: "https://www.gnu.org/software/sysutils/"
    },
    {
      id: "taler", name: "GNU Taler", cat: "office", tags: ["payments", "privacy", "digital cash", "e-commerce"],
      summary: "A payment system for fast, privacy-friendly online payments, where buyers stay anonymous but sellers' income is visible.",
      about: "With Taler, customers pay from a digital wallet holding coins issued by an exchange, which is run by a bank or payment provider. Blind signatures keep the customer's purchases private, while merchants' income stays visible to tax authorities. It is made of several parts: the exchange, a merchant backend, wallets and a bank interface.",
      cmds: [], try: null, example: null, lang: ["C", "Python", "TypeScript"], since: null, status: "active",
      fedora: null, brew: null, related: ["libgcrypt", "libmicrohttpd", "gnunet"], stage: null,
      url: "https://www.gnu.org/software/taler/"
    },
    {
      id: "talkfilters", name: "GNU Talk Filters", cat: "games", tags: ["fun", "filters", "dialects", "pipes"],
      summary: "Joke filters that rewrite English text into stereotyped or humorous dialects, such as pirate speak.",
      about: "Each talk filter is a small program that reads text on standard input and writes the converted text on standard output, so it fits in any pipeline. The filters are also provided as a C library that other programs can call. They make a light way to practice pipes.",
      cmds: ["pirate", "chef", "jive", "fudd", "valspeak", "b1ff"],
      try: "echo \"Hello, my friend\" | pirate",
      example: null, lang: ["C"], since: null, status: "inactive",
      fedora: null, brew: null, related: [], stage: null,
      url: "https://www.gnu.org/software/talkfilters/"
    },
    {
      id: "tar", name: "GNU Tar", cat: "disk", tags: ["archive", "backup", "tarball", "compression"],
      summary: "Creates tar archives and extracts, updates or lists the files in them, keeping directories and permissions.",
      about: "Tar (from \"tape archive\") bundles many files into one while keeping the directory structure, permissions and timestamps. Together with gzip or xz it makes the `.tar.gz` and `.tar.xz` tarballs used to ship most free software source code. GNU tar adds many extensions over the POSIX tar, such as incremental backups and built-in compression options like `-z` and `-J`.",
      cmds: ["tar"],
      try: "tar -czvf notes.tar.gz notes/",
      example: "tar -tzf notes.tar.gz        # list what is inside\ntar -xzf notes.tar.gz -C /tmp # extract into /tmp",
      lang: ["C"], since: null, status: "active",
      fedora: "tar", brew: "gnu-tar", related: ["gzip", "cpio", "coreutils"], stage: 11,
      url: "https://www.gnu.org/software/tar/"
    },
    {
      id: "termcap", name: "GNU Termcap", cat: "lib", tags: ["terminal", "database", "library", "legacy"],
      summary: "A library and database for driving different display terminals in a terminal-independent way.",
      about: "The termcap database describes what each kind of terminal can do, and the library translates a program's general requests (such as clear the screen or move the cursor) into the right codes. Programs written against it work on many terminals unchanged. Modern systems use the terminfo database from ncurses instead, which also offers a termcap-compatible interface.",
      cmds: [], try: null, example: null, lang: ["C"], since: null, status: "inactive",
      fedora: null, brew: null, related: ["ncurses", "termutils"], stage: null,
      url: "https://www.gnu.org/software/termcap/"
    },
    {
      id: "termutils", name: "GNU Termutils", cat: "core", tags: ["terminal", "tput", "tabs", "shell scripts"],
      summary: "Two terminal programs: `tput`, which controls the terminal from shell scripts, and `tabs`, which sets tab stops.",
      about: "`tput` lets a shell script clear the screen, move the cursor, or turn on underlining without hard-coding escape codes. `tabs` sets the hardware tab stops on terminals that support them. Today the `tput` and `tabs` commands found on Linux and macOS usually come from ncurses rather than from this old package.",
      cmds: ["tput", "tabs"], try: null, example: null, lang: ["C"], since: null, status: "inactive",
      fedora: null, brew: null, related: ["ncurses", "termcap"], stage: null,
      url: "https://www.gnu.org/software/termutils/"
    },
    {
      id: "teseq", name: "GNU Teseq", cat: "text", tags: ["escape sequences", "terminal", "debugging", "ansi"],
      summary: "Shows the control and escape sequences in a file or stream as a readable description of what each one does.",
      about: "Terminal output is full of invisible codes for colors and cursor moves. Teseq prints each one on its own line with a plain description, which helps when you debug a program's output or a recorded terminal session. Its companion `reseq` turns that description back into the original bytes.",
      cmds: ["teseq", "reseq"],
      try: "printf '\\033[1mbold\\033[0m\\n' | teseq",
      example: null, lang: ["C"], since: null, status: "inactive",
      fedora: null, brew: null, related: ["screen", "coreutils"], stage: null,
      url: "https://www.gnu.org/software/teseq/"
    },
    {
      id: "teximpatient", name: "TeX for the Impatient", cat: "doc", tags: ["tex", "book", "typesetting", "eplain"],
      summary: "A free book of about 350 pages on TeX, plain TeX and Eplain.",
      about: "Written by Paul Abrahams, Kathryn Hargreaves and Karl Berry, the book first came out from a commercial publisher and was later released as free documentation through GNU. It works as both a tutorial and a reference for TeX commands. Its source is in TeX, so you can build it yourself.",
      cmds: [], try: null, example: null, lang: ["TeX"], since: null, status: "inactive",
      fedora: null, brew: null, related: ["texinfo"], stage: null,
      url: "https://www.gnu.org/software/teximpatient/"
    },
    {
      id: "texinfo", name: "GNU Texinfo", cat: "doc", tags: ["documentation", "info", "manuals", "makeinfo"],
      summary: "The official documentation format of the GNU project: one source file, many outputs like Info, HTML and PDF.",
      about: "A Texinfo file uses commands that describe meaning (a command name, a variable, a chapter) rather than looks. `makeinfo` (also called `texi2any`) turns it into Info, HTML, plain text and more, and `texi2pdf` makes a PDF through TeX. The package also includes `info`, the terminal reader used for the full manuals of most GNU programs.",
      cmds: ["makeinfo", "texi2any", "info", "install-info", "texi2dvi", "texi2pdf"],
      try: "info coreutils",
      example: "@node Overview\n@chapter Overview\nRun @command{hello} to print a @emph{friendly} greeting.",
      lang: ["C", "Perl"], since: null, status: "active",
      fedora: "texinfo", brew: "texinfo", related: ["help2man", "gnustandards", "emacs"], stage: 18,
      url: "https://www.gnu.org/software/texinfo/"
    },
    {
      id: "texmacs", name: "GNU TeXmacs", cat: "doc", tags: ["wysiwyg", "math", "scientific writing", "guile"],
      summary: "A structured text editing platform for scientists, with strong support for mathematical formulas.",
      about: "TeXmacs lets you write documents with formulas, tables and plots in a what-you-see-is-what-you-get window, while keeping the document structured. It can open sessions for outside math programs such as R, Octave and Maxima and show their results inside the document. It does not run on TeX, despite its name, and it can be extended with Guile Scheme.",
      cmds: ["texmacs"], try: null, example: null, lang: ["C++", "Scheme"], since: null, status: "active",
      fedora: "TeXmacs", brew: null, related: ["guile", "octave", "r"], stage: 24,
      url: "https://www.gnu.org/software/texmacs/"
    },
    {
      id: "time", name: "GNU Time", cat: "admin", tags: ["timing", "resources", "memory", "benchmark"],
      summary: "Runs a command and reports the time and other resources, like memory, that it used.",
      about: "Most shells have a built-in `time` keyword, so to get GNU Time you usually type its full path, `/usr/bin/time`. With `-v` it reports elapsed, user and system time plus maximum memory use and page faults. The `-f` option sets a custom output format and `-o` writes the report to a file.",
      cmds: ["time"],
      try: "/usr/bin/time -v sort big.txt > /dev/null",
      example: "/usr/bin/time -f '%e seconds, %M KB max' gzip -k big.log",
      lang: ["C"], since: null, status: "inactive",
      fedora: "time", brew: "gnu-time", related: ["coreutils", "bash"], stage: 23,
      url: "https://www.gnu.org/software/time/"
    },
    {
      id: "tramp", name: "TRAMP", cat: "editor", tags: ["emacs", "remote files", "ssh", "sudo"],
      summary: "An Emacs package for opening and editing files on other machines as if they were local.",
      about: "TRAMP (Transparent Remote Access, Multiple Protocols) lets Emacs open a remote file with a special file name, then edit it, run version control on it, or browse its directory with Dired. It connects through ssh and similar methods, and it can also reach files as root through `sudo`. It ships as part of GNU Emacs.",
      cmds: [], try: null,
      example: ";; In Emacs: C-x C-f, then type a remote file name\n(find-file \"/ssh:me@example.org:/etc/hosts\")\n(find-file \"/sudo::/etc/fstab\")",
      lang: ["Emacs Lisp"], since: null, status: "active",
      fedora: null, brew: null, related: ["emacs"], stage: null,
      url: "https://www.gnu.org/software/tramp/"
    },
    {
      id: "trans-coord", name: "GNU Web Translators", cat: "meta", tags: ["translation", "gnu.org", "website"],
      summary: "The coordination project for translating the gnu.org website; its page now points to GNUnited Nations (gnun).",
      about: "Translation teams for the www.gnu.org pages organize their work through this project. The tooling that keeps translations in sync with the English pages is GNUnited Nations (gnun), which the gnu.org entry refers to.",
      cmds: [], try: null, example: null, lang: [], since: null, status: "decommissioned",
      fedora: null, brew: null, related: ["gnun"], stage: null,
      url: "https://www.gnu.org/software/trans-coord/"
    },
    {
      id: "trueprint", name: "GNU Trueprint", cat: "doc", tags: ["printing", "postscript", "source code"],
      summary: "Prints C source code as PostScript, with extras such as diff marks and function indexes.",
      about: "Trueprint formats program source for printing on paper. Besides the code itself it can mark lines changed since another version, count indentation, and add indexes of functions and files. It comes from the time when reviewing printed listings was common.",
      cmds: ["trueprint"], try: null, example: null, lang: ["C"], since: null, status: "inactive",
      fedora: null, brew: null, related: ["a2ps", "enscript"], stage: null,
      url: "https://www.gnu.org/software/trueprint/"
    },
    {
      id: "unifont", name: "GNU Unifont", cat: "doc", tags: ["font", "bitmap", "unicode", "glyphs"],
      summary: "A bitmap font covering essentially all of Unicode's Basic Multilingual Plane, plus tools for editing glyphs.",
      about: "Unifont draws characters on a 16-pixel-high grid, 8 or 16 pixels wide, and covers almost every character in the first 65,536 Unicode code points. Because it is so complete, it is often used as a fallback font, for example by the GRUB boot loader. The package includes tools that convert glyphs between its text-based `.hex` format and images.",
      cmds: ["unihex2png", "unipng2hex", "unibdf2hex", "unifontpic"],
      try: null, example: null, lang: ["C", "Perl"], since: null, status: "active",
      fedora: "unifont", brew: null, related: ["freefont", "grub"], stage: null,
      url: "https://www.gnu.org/software/unifont/"
    },
    {
      id: "units", name: "GNU Units", cat: "sci", tags: ["unit conversion", "calculator", "physics"],
      summary: "Converts quantities between units of measure, and works as a scientific calculator that tracks units.",
      about: "Units knows thousands of units and the standard prefixes like micro- and kilo-. It also handles nonlinear conversions such as Fahrenheit to Celsius, written as functions like `tempF(98.6)`. Run with no arguments it asks \"You have:\" and \"You want:\" interactively.",
      cmds: ["units"],
      try: "units '10 miles' km",
      example: "units -t 'tempF(98.6)' tempC\nunits '60 mph' 'm/s'",
      lang: ["C"], since: null, status: "active",
      fedora: "units", brew: "gnu-units", related: ["bc", "dc"], stage: 23,
      url: "https://www.gnu.org/software/units/"
    },
    {
      id: "unrtf", name: "GNU UnRTF", cat: "text", tags: ["rtf", "html", "conversion", "latex"],
      summary: "Converts RTF (Rich Text Format) documents to HTML, LaTeX, troff or plain text.",
      about: "UnRTF reads an RTF file, the format many word processors can save, and writes it in another format. It keeps font changes, underline and strikethrough, superscripts and subscripts, and more. It is handy for getting text out of old documents in scripts.",
      cmds: ["unrtf"],
      try: "unrtf --html letter.rtf > letter.html",
      example: null, lang: ["C"], since: null, status: "inactive",
      fedora: "unrtf", brew: "unrtf", related: ["groff"], stage: null,
      url: "https://www.gnu.org/software/unrtf/"
    },
    {
      id: "userv", name: "GNU userv", cat: "sec", tags: ["privilege separation", "users", "security"],
      summary: "Lets one program call a service run as another user, even when the two only partly trust each other.",
      about: "With userv, a user or program can ask a service that runs under a different account to do a specific task, without full access to that account. The target user's configuration decides what is allowed. It is a safer alternative to setuid programs for some jobs.",
      cmds: ["userv"], try: null, example: null, lang: ["C"], since: null, status: "inactive",
      fedora: null, brew: null, related: [], stage: null,
      url: "https://www.gnu.org/software/userv/"
    },
    {
      id: "uucp", name: "GNU UUCP (Taylor UUCP)", cat: "net", tags: ["uucp", "file transfer", "email", "modems"],
      summary: "Taylor UUCP, GNU's version of UUCP (Unix-to-Unix Copy) for moving files, email and news between computers.",
      about: "UUCP was the way Unix machines exchanged email and Usenet news over phone lines before the Internet was everywhere. Taylor UUCP, written by Ian Lance Taylor, provides the `uucp`, `uux` and `cu` commands and the `uucico` daemon that does the transfers. It is mostly of historical interest today.",
      cmds: ["uucp", "uux", "uucico", "uustat", "uuname", "cu"],
      try: null, example: null, lang: ["C"], since: null, status: "inactive",
      fedora: "uucp", brew: null, related: ["lrzsz", "inetutils"], stage: null,
      url: "https://www.gnu.org/software/uucp/"
    },
    {
      id: "vc-changelog", name: "GNU vc-changelog", cat: "build", tags: ["git", "changelog", "merge driver"],
      summary: "Tools for GNU-style ChangeLog files under version control, including the git-merge-changelog merge driver.",
      about: "Many GNU projects keep a ChangeLog file where every change adds an entry at the top, so merges in Git often conflict there. `git-merge-changelog` is a Git merge driver that combines the new entries instead of leaving conflict markers, during `git pull`, `git rebase`, `git am -3` and similar commands.",
      cmds: ["git-merge-changelog"], try: null, example: null, lang: ["C"], since: null, status: "active",
      fedora: null, brew: null, related: ["vc-dwim", "gnulib", "gnustandards"], stage: null,
      url: "https://www.gnu.org/software/vc-changelog/"
    },
    {
      id: "vc-dwim", name: "GNU vc-dwim", cat: "build", tags: ["changelog", "version control", "commits"],
      summary: "Two helpers that keep a ChangeLog file and version control commits in step: vc-dwim and vc-chlog.",
      about: "`vc-dwim` (\"do what I mean\") commits the files described in your latest ChangeLog entry and warns about mistakes, such as a file named in the ChangeLog that was never added. `vc-chlog` looks at your changes and drafts ChangeLog entries in the GNU style. They work with several version control systems, including Git.",
      cmds: ["vc-dwim", "vc-chlog"], try: null, example: null, lang: ["Perl"], since: null, status: "inactive",
      fedora: null, brew: null, related: ["vc-changelog", "gnustandards"], stage: null,
      url: "https://www.gnu.org/software/vc-dwim/"
    },
    {
      id: "vcdimager", name: "GNU VCDImager", cat: "media", tags: ["video cd", "svcd", "mpeg", "disc authoring"],
      summary: "Programs for making, taking apart and analyzing Video CDs (VCD) and Super Video CDs (SVCD).",
      about: "VCDImager builds disc images from MPEG video files, with playback control menus and still-image segments. It can also rip an existing Video CD back into files and show what is on it. Video CDs were a popular way to sell movies in parts of Asia before DVDs.",
      cmds: ["vcdimager", "vcdxbuild", "vcdxgen", "vcdxrip", "vcd-info"],
      try: null, example: null, lang: ["C"], since: null, status: "inactive",
      fedora: "vcdimager", brew: "vcdimager", related: ["libcdio", "xorriso"], stage: null,
      url: "https://www.gnu.org/software/vcdimager/"
    },
    {
      id: "vera", name: "V.E.R.A.", cat: "doc", tags: ["acronyms", "glossary", "info"],
      summary: "V.E.R.A. (Virtual Entity of Relevant Acronyms): a list of computing acronyms, shipped as an Info document.",
      about: "VERA is a long glossary of abbreviations used in computing, from hardware to networking. Because it is an Info document, you can read and search it in the `info` reader or in Emacs. It is a quick way to find out what an unfamiliar acronym stands for.",
      cmds: [], try: null, example: null, lang: ["Texinfo"], since: null, status: "inactive",
      fedora: null, brew: null, related: ["texinfo", "emacs"], stage: null,
      url: "https://www.gnu.org/software/vera/"
    },
    {
      id: "vmgen", name: "Vmgen", cat: "dev", tags: ["virtual machine", "interpreter", "code generator", "forth"],
      summary: "A generator of fast virtual machine interpreters; it is now part of Gforth.",
      about: "Vmgen reads a description of virtual machine instructions and writes C code for the interpreter, plus tools such as a disassembler and profiler. It came from the Gforth project, which uses it for its own engine, and gnu.org now sends readers to Gforth. Fedora's gforth package installs the `vmgen` command.",
      cmds: ["vmgen"], try: null, example: null, lang: ["Forth", "C"], since: null, status: "decommissioned",
      fedora: "gforth", brew: null, related: ["gforth"], stage: null,
      url: "https://www.gnu.org/software/vmgen/"
    },
    {
      id: "wb", name: "GNU WB", cat: "lib", tags: ["database", "b-tree", "key-value", "scheme"],
      summary: "A disk-based, sorted key-value database library for C, Scheme, Java and C#, built on B-trees.",
      about: "WB stores keys and values on disk in sorted order. It uses B-trees rather than hashing, which keeps the number of disk operations low and makes range scans in key order possible. Its GNU maintainer is Aubrey Jaffer, also known for the SCM Scheme implementation.",
      cmds: [], try: null, example: null, lang: ["C", "Scheme", "Java", "C#"], since: null, status: "inactive",
      fedora: null, brew: null, related: ["gdbm"], stage: null,
      url: "https://www.gnu.org/software/wb/"
    },
    {
      id: "wdiff", name: "GNU Wdiff", cat: "text", tags: ["diff", "words", "prose", "comparison"],
      summary: "Compares two files word by word instead of line by line, using diff from Diffutils underneath.",
      about: "For prose, a one-word edit can make `diff` report a whole changed paragraph. Wdiff shows only the words that changed, marking deletions as `[-like this-]` and insertions as `{+like this+}`. A word is anything between whitespace.",
      cmds: ["wdiff"],
      try: "wdiff draft1.txt draft2.txt",
      example: "wdiff -3 old.txt new.txt   # show only the changed words",
      lang: ["C"], since: null, status: "inactive",
      fedora: "wdiff", brew: "wdiff", related: ["diffutils", "patch"], stage: 19,
      url: "https://www.gnu.org/software/wdiff/"
    },
    {
      id: "websocket4j", name: "GNU WebSocket4J", cat: "web", tags: ["websocket", "java", "library"],
      summary: "A Java library implementing the WebSocket protocol, for both server and client side.",
      about: "WebSocket4J lets a Java program talk to web pages over WebSocket connections, which stay open for two-way messages. It includes both a server and a client side. It has seen little development in many years.",
      cmds: [], try: null, example: null, lang: ["Java"], since: null, status: "inactive",
      fedora: null, brew: null, related: ["libmicrohttpd"], stage: null,
      url: "https://www.gnu.org/software/websocket4j/"
    },
    {
      id: "webstump", name: "WebSTUMP", cat: "net", tags: ["usenet", "moderation", "web interface"],
      summary: "The web interface for moderating newsgroups with STUMP; gnu.org now points to the STUMP package.",
      about: "WebSTUMP let a team of moderators approve or reject submissions to a moderated newsgroup from a web browser. It is now covered by the GNU STUMP entry.",
      cmds: [], try: null, example: null, lang: ["Perl"], since: null, status: "decommissioned",
      fedora: null, brew: null, related: ["stump"], stage: null,
      url: "https://www.gnu.org/software/webstump/"
    },
    {
      id: "wget", name: "GNU Wget", cat: "net", tags: ["download", "http", "ftp", "mirror"],
      summary: "A non-interactive downloader for HTTP, HTTPS and FTP that can resume downloads and mirror websites.",
      about: "Wget fetches files without needing you at the keyboard, so it works well in scripts and over slow links. It can resume an interrupted download with `-c`, follow links to copy a whole site with `-m`, and rewrite links so the copy works offline. Fedora's default `wget` command now comes from Wget2, its successor; the original is in the `wget1-wget` package.",
      cmds: ["wget"],
      try: "wget -c https://ftp.gnu.org/gnu/hello/hello-2.12.tar.gz",
      example: "wget -m -k -p https://example.org/docs/   # offline copy of a site",
      lang: ["C"], since: 1996, status: "active",
      fedora: "wget1-wget", brew: "wget", related: ["inetutils", "gnutls", "lrzsz"], stage: 21,
      url: "https://www.gnu.org/software/wget/"
    },
    {
      id: "which", name: "GNU Which", cat: "core", tags: ["path", "executables", "shell"],
      summary: "Shows the full path of the program a command name would run, by searching the directories in PATH.",
      about: "Type `which ls` to see which file runs when you type `ls`. With `-a` it lists every match in PATH, not just the first, which helps when two versions are installed. Shells also have a built-in `type` command, which knows about the shell's own aliases and functions; GNU which can only see those if the shell passes them in with `--read-alias` or `--read-functions`.",
      cmds: ["which"],
      try: "which -a python3",
      example: null, lang: ["C"], since: null, status: "active",
      fedora: "which", brew: "gnu-which", related: ["coreutils", "bash"], stage: 23,
      url: "https://www.gnu.org/software/which/"
    },
    {
      id: "womb", name: "GNU womb", cat: "meta", tags: ["repository", "incubator"],
      summary: "A shared repository for small pieces of code not yet ready to be their own GNU package.",
      about: "Womb collects code that may later become a separate GNU project or be merged into an existing one. It is a place to store and share such work, not a program to install.",
      cmds: [], try: null, example: null, lang: [], since: null, status: "inactive",
      fedora: null, brew: null, related: [], stage: null,
      url: "https://www.gnu.org/software/womb/"
    },
    {
      id: "xaos", name: "GNU XaoS", cat: "media", tags: ["fractals", "mandelbrot", "zoom", "math"],
      summary: "An interactive fractal viewer that lets you zoom smoothly and endlessly into the Mandelbrot set and others.",
      about: "XaoS draws fractals in real time, so you can zoom in and out with the mouse in a fluid motion. It supports many fractal types and coloring methods. Built-in tutorials explain how fractals are made, which makes it useful in math classes.",
      cmds: ["xaos"], try: null, example: null, lang: ["C", "C++"], since: null, status: "active",
      fedora: "xaos", brew: null, related: [], stage: null,
      url: "https://www.gnu.org/software/xaos/"
    },
    {
      id: "xboard", name: "GNU XBoard", cat: "games", tags: ["chess", "xiangqi", "shogi", "pgn"],
      summary: "A graphical board for chess and its variants, including xiangqi, shogi and Makruk.",
      about: "XBoard draws the board and pieces and talks to a chess engine, such as GNU Chess, that does the thinking. It can also connect to Internet chess servers, and it loads and saves games in PGN (Portable Game Notation). Many engines support its communication protocol.",
      cmds: ["xboard"], try: null, example: null, lang: ["C"], since: null, status: "inactive",
      fedora: "xboard", brew: "xboard", related: ["chess"], stage: null,
      url: "https://www.gnu.org/software/xboard/"
    },
    {
      id: "xlogmaster", name: "GNU Xlogmaster", cat: "admin", tags: ["logs", "monitoring", "gui"],
      summary: "A graphical program for watching system logs, with filters to highlight or hide lines.",
      about: "Xlogmaster shows log files in a window and updates them as they grow. Filters can highlight lines of interest or hide noise, and it can run actions when a user-defined event shows up in a log. It is old and no longer developed.",
      cmds: ["xlogmaster"], try: null, example: null, lang: ["C"], since: null, status: "inactive",
      fedora: null, brew: null, related: [], stage: null,
      url: "https://www.gnu.org/software/xlogmaster/"
    },
    {
      id: "xmlat", name: "GNU Xml Applicable Tools (Xmlat)", cat: "text", tags: ["xml", "markup", "guile"],
      summary: "Planned XML tools for the GNU system, derived from GNU SXML, which replaces user-defined tags with their definitions.",
      about: "Xmlat grew out of GNU SXML, a Perl tool where a document defines its own tags and a new document is produced by expanding them. Xmlat planned to rewrite it in Guile and C and add conversion between XML and formats like JSON and YAML. Savannah lists it as pre-alpha.",
      cmds: [], try: null, example: null, lang: [], since: null, status: "inactive",
      fedora: null, brew: null, related: ["guile"], stage: null,
      url: "https://www.gnu.org/software/xmlat/"
    },
    {
      id: "xnee", name: "GNU Xnee", cat: "admin", tags: ["x11", "macro", "record", "testing"],
      summary: "Records, replays and distributes user actions (mouse and keyboard) in the X11 window system.",
      about: "Xnee captures what a user does in an X11 session so it can be played back later, which helps with automated GUI testing and demonstrations. It has a command-line program, `cnee`, and a graphical front end, `gnee`. It works with X11, not Wayland.",
      cmds: ["cnee", "gnee"], try: null, example: null, lang: ["C"], since: null, status: "inactive",
      fedora: null, brew: null, related: [], stage: null,
      url: "https://www.gnu.org/software/xnee/"
    },
    {
      id: "xorriso", name: "GNU xorriso", cat: "disk", tags: ["iso 9660", "cd", "dvd", "blu-ray", "burning"],
      summary: "Creates, edits and burns ISO 9660 filesystem images, and copies files into and out of them.",
      about: "xorriso works on ISO 9660 images with Rock Ridge extensions, the format of CDs, DVDs, Blu-ray discs and many installer images. It can make a new image, add sessions to an existing one, and burn to optical discs. Its `-as mkisofs` mode accepts the options of the older mkisofs tool, which many scripts use to build bootable Linux ISOs.",
      cmds: ["xorriso", "xorrisofs", "osirrox", "xorrecord"],
      try: "xorriso -as mkisofs -R -J -o backup.iso ~/Documents",
      example: "xorriso -indev backup.iso -ls /",
      lang: ["C"], since: null, status: "active",
      fedora: "xorriso", brew: "xorriso", related: ["tar", "grub", "mtools"], stage: 20,
      url: "https://www.gnu.org/software/xorriso/"
    },
    {
      id: "zile", name: "GNU Zile", cat: "editor", tags: ["emacs", "lightweight", "terminal"],
      summary: "A small, lightweight Emacs clone for the terminal.",
      about: "Zile (Zile Is Lossy Emacs) uses the same default key bindings as Emacs, such as `C-x C-s` to save, but has a much smaller feature set and no Emacs Lisp. It starts fast and suits small systems and quick edits. If you know Emacs, you already know how to use it.",
      cmds: ["zile"],
      try: "zile notes.txt",
      example: null, lang: ["Vala", "C"], since: null, status: "active",
      fedora: "zile", brew: "zile", related: ["emacs", "nano"], stage: null,
      url: "https://www.gnu.org/software/zile/"
    }
  );
})();
