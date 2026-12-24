/* =====================================================================
   Carino Learn — course: GNU system  (the rest of coreutils, the toolchain,
   GnuPG, archives and disks, documents, and the GNU system itself)
   The second of the two GNU courses; the first is GNU text tools
   (js/courses/gnu.js). This file holds the course's header, tracks and
   cheat-sheet. Its 16 stages are in js/courses/gnu-stage-*.js (named after
   the numbers they had as stages 12-27 of the single GNU course; they are
   stages 0-15 here), loaded with the terminal and the GNU Atlas only when
   the course is opened (app.js, loadLazy).
   ===================================================================== */

window.COURSES = window.COURSES || {};
window.COURSES["gnu-system"] = {
  id: "gnu-system",
  title: "GNU system",
  tag: "toolchain · GnuPG · the GNU system",
  icon: "layers",
  blurb: "Every other GNU tool, from checksums to the compiler, GnuPG and GRUB, with an atlas of all 385 GNU packages.",
  intro:
    "GNU is the free operating system whose tools run on almost every Linux machine. After the " +
    "text tools, this course covers the rest: every remaining coreutil, bytes and checksums, " +
    "`diff` and `patch`, building software with `gcc` and `make`, GnuPG signatures, archives " +
    "and disks, documents and printing, and the GNU system itself: its licenses, its kernel " +
    "projects, its languages and libraries. It ends by downloading, verifying, building and " +
    "installing a real GNU package. Practice in the GNU terminal below, a simulation that runs " +
    "in your browser, and browse the atlas of all 385 GNU packages. It assumes the first course, " +
    "GNU text tools, or the same comfort with pipes.",
  meta: [["Packages", "385 in the atlas"], ["Host", "GNU/Linux"], ["Ends with", "a GNU build"]],

  /* the terminal, the atlas and the stages: about 4 MB, shared with GNU text tools */
  stageCount: 16,
  lazy: {
    css: [
      "css/gnu-atlas.css",
      "css/gnu-stage-12-13.css",
      "css/gnu-stage-14-15.css",
      "css/gnu-stage-16-17.css",
      "css/gnu-stage-18-19.css",
      "css/gnu-stage-20-21.css",
      "css/gnu-stage-22-23.css",
      "css/gnu-stage-24-25.css",
      "css/gnu-stage-26-27.css",
      "css/gnu-term.css",
    ],
    js: [
      "js/gnu/sh.js",
      "js/gnu/cmd-awk.js",
      "js/gnu/cmd-files.js",
      "js/gnu/cmd-find-diff-arch.js",
      "js/gnu/cmd-grep-sed.js",
      "js/gnu/cmd-sys.js",
      "js/gnu/cmd-text-a.js",
      "js/gnu/cmd-text-b.js",
      "js/gnu/cmd-toolchain.js",
      "js/gnu/cmd-work.js",
      "js/gnu/atlas-1.js",
      "js/gnu/atlas-2.js",
      "js/gnu/atlas-3.js",
      "js/gnu/atlas-4.js",
      "js/gnu/atlas-5.js",
      "js/gnu/atlas-6.js",
      "js/gnu/atlas-7.js",
      "js/gnu/atlas-8.js",
      "js/gnu/atlas.js",
      "js/gnu/term.js",
      "js/courses/gnu-stage-12-13.js",
      "js/courses/gnu-stage-14-15.js",
      "js/courses/gnu-stage-16-17.js",
      "js/courses/gnu-stage-18-19.js",
      "js/courses/gnu-stage-20-21.js",
      "js/courses/gnu-stage-22-23.js",
      "js/courses/gnu-stage-24-25.js",
      "js/courses/gnu-stage-26-27.js",
      "js/gnu/headline.js",
    ],
  },

  tracks: [
    { id: "core",   label: "Every coreutil",                stages: [0, 1, 2, 3] },
    { id: "build",  label: "Building software the GNU way", stages: [4, 5, 6] },
    { id: "work",   label: "GNU at work",                   stages: [7, 8, 9, 10, 11, 12] },
    { id: "system", label: "The GNU system",                stages: [13, 14, 15] },
  ],

  reference: [
    {
      kind: "cmds",
      title: "From a GNU tarball to an installed program",
      rows: [
        ["Download a release and its signature", "wget https://ftp.gnu.org/gnu/hello/hello-2.12.3.tar.gz{,.sig}"],
        ["Get the GNU maintainers' keys",        "wget https://ftp.gnu.org/gnu/gnu-keyring.gpg"],
        ["Check the signature",                  "gpg --keyring ./gnu-keyring.gpg --verify hello-2.12.3.tar.gz.sig"],
        ["Unpack",                               "tar -xzf hello-2.12.3.tar.gz && cd hello-2.12.3"],
        ["Configure for your home directory",    "./configure --prefix=$HOME/.local"],
        ["Build, test, install",                 "make && make check && make install"],
      ],
    },
    {
      kind: "table",
      title: "Which tool for which job",
      head: ["job", "GNU tool"],
      rows: [
        ["check a download is intact",        "sha256sum -c, cksum"],
        ["see the bytes in a file",           "od -c, od -t x1"],
        ["compare two files or trees",        "diff -u, diff -r, cmp"],
        ["apply someone's change",            "patch -p1 < fix.patch"],
        ["compile C",                         "gcc -Wall -O2 -o prog prog.c"],
        ["rebuild only what changed",         "make"],
        ["prove who made a file",             "gpg --verify file.sig file"],
        ["copy a failing disk",               "ddrescue /dev/sdX disk.img disk.map"],
        ["run jobs in parallel",              "parallel gzip ::: *.log"],
        ["keep a shell alive after logout",   "screen -S work, Ctrl-a d, screen -r"],
      ],
      foot: "Every tool answers `--help`, and `man` or `info` has the full manual.",
    },
    {
      kind: "table",
      title: "GnuPG essentials",
      head: ["command", "what it does"],
      rows: [
        ["gpg --full-generate-key",            "make your keypair"],
        ["gpg -k / gpg -K",                    "list public / secret keys"],
        ["gpg --armor --export you@ex.org",    "print your public key to share"],
        ["gpg --import key.asc",               "add someone's public key"],
        ["gpg --detach-sign file",             "write file.sig next to the file"],
        ["gpg --verify file.sig file",         "check a signature"],
        ["gpg -e -r bob@ex.org file",          "encrypt for Bob"],
        ["gpg -d file.gpg",                    "decrypt with your secret key"],
      ],
      foot: "Compare a key's full fingerprint over a channel you trust before you rely on it.",
    },
  ],

  stages: [],
};
