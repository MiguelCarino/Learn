/* Unit tests for js/gnu/cmd-work.js: bc dc units datamash recutils stow ed
   cal gcal sharutils groff enscript ghostscript aspell diction style less
   more nano emacs parallel screen wget gpg (suite) parted fdisk ddrescue
   xorriso mtools. Expected outputs were checked against the real programs
   on Fedora (C.UTF-8, TZ=UTC).
   Run: scratchpad/jsnode /w/tests/gnu/work.test.js */
"use strict";
const { GNUSH, shell, test, eq, ok, has, done } = require("./load.js");

const R = (line, opts) => shell(Object.assign({ interactive: false, env: { TZ: "UTC", LC_ALL: "C.UTF-8" } }, opts || {})).run(line);
const out = (line, opts) => R(line, opts).stdout;
const err = (line, opts) => R(line, opts).stderr;
const st = (line, opts) => R(line, opts).status;

const GROUP = ("gpg gpg2 gpgv gpg-agent gpgsm gpgconf gpg-connect-agent dirmngr pinentry wget aspell enscript gs ghostscript ps2pdf gv groff nroff troff " +
  "less more screen parallel parted fdisk ddrescue xorriso xorrisofs mtools mformat mdir mcopy mtype mdel stow bc dc units datamash recsel recinf recins " +
  "gcal cal ed nano emacs diction style shar unshar uuencode uudecode").split(" ");

test("every command is registered with pkg, summary, usage, flags and a man page", () => {
  for (const n of GROUP) {
    const d = GNUSH.programs[n];
    ok(d, n + " is registered");
    ok(d.pkg && d.summary && d.usage && d.flags && Object.keys(d.flags).length, n + " has pkg/summary/usage/flags");
    ok(GNUSH.manPage(n).indexOf("NAME") >= 0, n + " has a man page");
  }
});
test("every command answers --help and --version cleanly", () => {
  for (const n of GROUP) {
    for (const f of ["--help", "--version"]) {
      const r = R(n + " " + f + " </dev/null");
      ok(!/sandbox error/.test(r.stderr), n + " " + f + ": " + r.stderr);
      eq(r.status, 0, n + " " + f + " status");
      ok(r.stdout.trim().length > 3, n + " " + f + " prints something");
    }
  }
});
test("simulations are marked, left-out programs are known", () => {
  for (const n of ["gpg", "wget", "parted", "screen", "nano", "xorriso", "ddrescue"]) ok(GNUSH.programs[n].sim, n + " is sim");
  for (const n of ["bc", "dc", "units", "datamash", "recsel", "stow", "ed", "cal"]) ok(!GNUSH.programs[n].sim, n + " is faithful");
  ok(GNUSH.knownButMissing.has("recdel") && GNUSH.knownButMissing.has("sfdisk"), "recdel/sfdisk known but missing");
  ok(!GNUSH.knownButMissing.has("ed"), "ed is not missing");
  has(err("sfdisk -l"), "sandbox does not include it");
});
test("explain and completion use the flag dictionaries", () => {
  ok(GNUSH.explain("bc -l").some((t) => t.kind === "flag" && /math library/.test(t.note || "")), "bc -l explained");
  ok(GNUSH.explain("datamash -t , sum 1").some((t) => t.kind === "flag"), "datamash -t explained");
});

/* ---- bc ---- */
test("bc: arbitrary precision, scale, bases, math library", () => {
  eq(out("echo '2^200' | bc"), "1606938044258990275541962092341162602522202993782792835301376\n");
  eq(out("echo 'scale=20; 4*a(1)' | bc -l"), "3.14159265358979323844\n");
  eq(out("echo 'e(1); l(10); s(1); c(1); j(1,2)' | bc -l"), "2.71828182845904523536\n2.30258509299404568401\n.84147098480789650665\n.54030230586813971740\n.57672480775687338720\n");
  eq(out("echo 'scale=50; sqrt(10)' | bc"), "3.16227766016837933199889354443271853371955513932521\n");
  eq(out("echo 'obase=16; 255; obase=2; 10; -0.5; .5*1; 3.7%2; scale=3; 3.7%2; sqrt(2); length(123.45); scale(1.230)' | bc"),
    "FF\n1010\n-.1000\n.1000\n1.1011\n0\n1.0110100111\n101\n11\n");
  eq(out("echo 'obase=20; 12345678' | bc"), " 03 17 03 04 03 18\n");
  eq(out("echo 'scale=2; 1/3; -1/3; 0.000' | bc"), ".33\n-.33\n0\n");
  eq(out("echo 'a[3]=5; a[3]+1; ibase=16; FF; A; ibase=A; 10' | bc"), "6\n255\n10\n10\n");
  eq(out("echo 'define f(x){ if(x<2) return 1; return x*f(x-1)}; f(30)' | bc"), "265252859812191058636308480000000\n");
  eq(out("printf 'x=0\\nwhile (x < 3) { x; x += 1 }\\nfor (i=0; i<2; i++) print i, \"\\\\n\"\\n' | bc"), "0\n1\n2\n0\n1\n");
});
test("bc: long numbers wrap at 70 columns, errors are GNU-style", () => {
  const r = out("echo '2^300' | bc");
  eq(r.split("\n")[0].length, 69, "68 digits and a backslash, like bc 1.08");
  ok(/\\$/.test(r.split("\n")[0]), "backslash continuation");
  eq(err("echo '1/0' | bc"), "Runtime error (func=(main), adr=3): Divide by zero\n");
  eq(err("echo 'x=' | bc"), "(standard_in) 2: syntax error\n");
  eq(err("echo 'foo(1)' | bc"), "Runtime error (func=(main), adr=3): Function foo not defined.\n");
  eq(out("echo 'print \"hi\\n\"; quit; 5' | bc"), "", "quit acts when it is read, like GNU bc");
  eq(out("printf 'print \"hi\\\\n\"\\nquit\\n5\\n' | bc"), "hi\n");
});

/* ---- dc ---- */
test("dc: RPN, registers, macros, bases, errors", () => {
  eq(out("echo '2 3 + p' | dc"), "5\n");
  eq(out("echo '1 3 / p 10k 1 3 / p _5 p' | dc"), "0\n.3333333333\n-5\n");
  eq(out("echo '[d 1 - d 0 <a] sa 5 la x f' | dc"), "0\n1\n2\n3\n4\n5\n");
  eq(out("echo '16 o 255 p 2 o 5 p' | dc"), "FF\n101\n");
  eq(out("echo '7 3 ~ f'|dc"), "1\n2\n");
  eq(out("echo '3 4 3 | p' | dc"), "0\n");
  eq(out("echo '[hello]p [x]P 65 P 10 P' | dc"), "hello\nxA\n");
  eq(out("echo '1 2 3 4 5 R f' | dc"), "1\n4\n3\n2\n");
  eq(out("dc -e '2 1000 ^ p'").split("\n").length, 6);
  eq(err("echo 'p' | dc"), "dc: stack empty\n");
  const r = R("echo '1 0 / p' | dc");
  eq(r.stderr, "dc: divide by zero\n"); eq(r.stdout, "0\n");
  eq(err("echo 'y' | dc"), "dc: 'y' (0171) unimplemented\n");
});

/* ---- units ---- */
test("units: conversions, terse, verbose, definitions, errors", () => {
  eq(out("units '10 miles' km"), "\t* 16.09344\n\t/ 0.062137119\n");
  eq(out("units -t 'tempF(98.6)' tempC"), "37\n");
  eq(out("units '60 mph' 'm/s'"), "\t* 26.8224\n\t/ 0.037282272\n");
  eq(out("units -t '1 inch' cm"), "2.54\n");
  eq(out("units '2 hours'"), "        Definition: 7200 s\n");
  eq(out("units watt"), "        Definition: J/s = 1 kg m^2 / s^3\n");
  eq(out("units mile"), "        Definition: 5280 ft = 1609.344 m\n");
  eq(out("units '1 ohm'"), "        Definition: 1 kg m^2 / A^2 s^3\n");
  eq(out("units -v '1 mile' km"), "\t1 mile = 1.609344 km\n\t1 mile = (1 / 0.62137119) km\n");
  eq(out("units 'tempC(100)' tempF"), "\t212\n");
  eq(out("units '1 GiB' bytes"), "\t* 1.0737418e+09\n\t/ 9.3132257e-10\n");
  eq(out("units '1|3 cup' ml"), "\t* 78.862746\n\t/ 0.012680259\n");
  eq(out("units -t '1 parsec' lightyear"), "3.2615638\n");
  eq(out("units '1 m' s"), "conformability error\n\t1 m\n\t1 s\n");
  eq(st("units '1 m' s"), 1);
  eq(out("units foo bar"), "Unknown unit 'foo'\n");
  eq(out("printf '10 miles\\nkm\\n' | units -q"), "\t* 16.09344\n\t/ 0.062137119\n");
  has(out("printf 'foot\\nm\\n' | units"), "You have: You want: \t* 0.3048");
});

/* ---- datamash ---- */
test("datamash: statistics, groups, headers, transpose, errors", () => {
  eq(out("printf '1\\n2\\n3\\n4\\n5\\n6\\n7\\n8\\n9\\n10\\n' | datamash sum 1 mean 1"), "55\t5.5\n");
  eq(out("datamash -t, --header-in -s -g dept count 1 mean 2 < people.csv"), "Engineering,5,34.4\nMarketing,3,28\nSales,4,39.75\nSupport,3,37.666666666667\n");
  eq(out("datamash -t, --header-in median 2 q1 2 q3 2 pstdev 2 sstdev 2 mode 2 min 2 max 2 range 2 < people.csv"), "34,28.5,40,8.1991869515621,8.4869647948234,23,23,52,29\n");
  eq(out("datamash -t, -H -s -g city unique 4 < people.csv").split("\n").slice(0, 2).join("\n"), "GroupBy(city),unique(dept)\nAustin,Engineering,Marketing,Sales");
  eq(out("printf '1 2\\n3 4\\n' | datamash -W transpose"), "1\t3\n2\t4\n");
  eq(out("printf 'a\\t1\\nb\\t2\\n' | datamash collapse 1 countunique 2 first 1 last 2"), "a,b\t2\ta\t2\n");
  eq(out("printf '1\\n2\\n3\\n4\\n' | datamash perc 1 perc:90 1"), "3.85\t3.7\n");
  eq(out("datamash -t, -H sum age < people.csv"), "sum(age)\n528\n");
  eq(err("datamash -t, sum 2 < people.csv"), "datamash: invalid numeric value in line 1 field 2: 'age'\n");
  eq(err("echo 1 | datamash foo 1"), "datamash: invalid operation \u2018foo\u2019\n");
  eq(err("echo 1 | datamash sum 2"), "datamash: invalid input: field 2 requested, line 1 has only 1 fields\n");
});

/* ---- recutils ---- */
const BOOKS = "# Books I own\n%rec: Book\n%key: Title\n%type: Year int\n\nTitle: GNU Emacs Manual\nAuthor: Richard M. Stallman\nYear: 1985\nLocation: home\n\n" +
  "Title: The Colour of Magic\nAuthor: Terry Pratchett\nYear: 1983\nLocation: loaned\n\nTitle: Programming in Lisp\nAuthor: Someone Else\nAuthor: Another One\nYear: 1999\nLocation: home\n";
test("recsel / recinf / recins", () => {
  const f = { files: { "books.rec": BOOKS } };
  eq(out("recsel -e 'Year < 1990' -p Title books.rec", f), "Title: GNU Emacs Manual\n\nTitle: The Colour of Magic\n");
  eq(out("recsel -P Title books.rec", f), "GNU Emacs Manual\n\nThe Colour of Magic\n\nProgramming in Lisp\n");
  eq(out("recsel -c books.rec", f), "3\n");
  eq(out("recsel -C -p Title -n 0,2 books.rec", f), "Title: GNU Emacs Manual\nTitle: Programming in Lisp\n");
  eq(out("recsel -e '#Author > 1' -P Title books.rec", f), "Programming in Lisp\n");
  eq(out("recsel -e 'Title ~ \"Lisp\"' -p Author books.rec", f), "Author: Someone Else\nAuthor: Another One\n");
  eq(out("recsel -i -q magic -P Author books.rec", f), "Terry Pratchett\n");
  eq(out("recsel -p Author:Who -n 0 books.rec", f), "Who: Richard M. Stallman\n");
  eq(out("recinf books.rec", f), "3 Book\n");
  eq(out("recinf -d books.rec", f), "%rec: Book\n%key: Title\n%type: Year int\n");
  eq(err("recsel -e 'Year >' books.rec", f), "recsel: error: invalid selection expression\n");
  eq(err("recsel nofile.rec"), "recsel: error: cannot read file nofile.rec\n");
  const sh = shell({ files: f.files, interactive: false });
  eq(sh.run("recins -t Book -f Title -v 'New Book' -f Year -v 2020 books.rec").status, 0);
  eq(sh.run("recsel -c books.rec").stdout, "4\n");
  ok(/Location: home\n\nTitle: New Book\nYear: 2020\n$/.test(sh.fs.read("books.rec")), "record appended at the end of the set");
  const r = sh.run("recins -t Book -f Year -v 2001 books.rec");
  eq(r.status, 1);
  eq(r.stderr, "recins: error: operation aborted due to integrity failures.\nrecins: error: use --verbose to get a detailed report.\nrecins: error: use --force to skip the integrity check.\n");
});

/* ---- stow ---- */
test("stow: links, folding, unfolding, conflicts, delete, simulate", () => {
  const files = { "dotfiles/bash/.bashrc": "x\n", "dotfiles/bash/.bash_aliases": "y\n", "dotfiles/vim/.vim/colors/a.vim": "c\n", "dotfiles/vim/.vimrc": "v\n", "dotfiles/other/.vim/z": "z\n" };
  const sh = shell({ files, interactive: false });
  const r1 = sh.run("cd dotfiles && stow -v bash");
  eq(r1.status, 1);
  eq(r1.stderr, "LINK: .bash_aliases => dotfiles/bash/.bash_aliases\nWARNING! stowing bash would cause conflicts:\n" +
    "  * cannot stow dotfiles/bash/.bashrc over existing target .bashrc since neither a link nor a directory and --adopt not specified\nAll operations aborted.\n");
  ok(!sh.fs.lexists("/home/learner/.bash_aliases"), "nothing changed after a conflict");
  const r2 = sh.run("cd ~/dotfiles && stow -v vim");
  eq(r2.stderr, "LINK: .vim => dotfiles/vim/.vim\nLINK: .vimrc => dotfiles/vim/.vimrc\n");
  eq(sh.fs.readlink("/home/learner/.vim"), "dotfiles/vim/.vim");
  const r3 = sh.run("cd ~/dotfiles && stow -v other");
  eq(r3.stderr, "UNLINK: .vim\nMKDIR: .vim\nLINK: .vim/colors => ../dotfiles/vim/.vim/colors\nLINK: .vim/z => ../dotfiles/other/.vim/z\n");
  eq(sh.fs.readlink("/home/learner/.vim/z"), "../dotfiles/other/.vim/z");
  eq(sh.fs.read("/home/learner/.vim/colors/a.vim"), "c\n");
  const r4 = sh.run("cd ~/dotfiles && stow -nv -D other");
  // stow 2.4 refolds .vim into a link once only vim's entries are left
  eq(r4.stderr, "UNLINK: .vim/z\nUNLINK: .vim/colors\nRMDIR .vim\nLINK: .vim => dotfiles/vim/.vim\nWARNING: in simulation mode so not modifying filesystem.\n");
  ok(sh.fs.lexists("/home/learner/.vim/z"), "-n changes nothing");
  sh.run("cd ~/dotfiles && stow -D other vim");
  ok(!sh.fs.lexists("/home/learner/.vimrc"), "unstowed");
  const r5 = sh.run("cd ~/dotfiles && stow nope");
  eq(r5.status, 2);
  eq(r5.stderr, "stow: ERROR: The stow directory dotfiles does not contain package nope\n");
  const before = sh.fs.read("/home/learner/.bashrc");
  eq(sh.run("cd ~/dotfiles && stow --adopt bash").status, 0);
  eq(sh.fs.read("/home/learner/dotfiles/bash/.bashrc"), before, "--adopt moved the existing file into the package");
  ok(sh.fs.lstat("/home/learner/.bashrc").type === "symlink", "--adopt moved the file in and linked it");
});

/* ---- ed ---- */
test("ed: addresses, print forms, substitute, global, write, errors", () => {
  eq(out("printf '1p\\nq\\n' | ed -s notes.txt"), "Shopping: milk, eggs, bread\n");
  eq(out("printf '1p\\nq\\n' | ed notes.txt"), "180\nShopping: milk, eggs, bread\n");
  eq(out("printf ',n\\n2,3l\\n$=\\n/TODO/\\ns/TODO/DONE/p\\ng/TODO/p\\nv/e/n\\nq\\nQ\\n' | ed notes.txt"),
    "180\n1\tShopping: milk, eggs, bread\n2\tCall the dentist on Tuesday\n3\tTODO: back up the photos folder\n4\tThe meeting moved to 3 pm\n5\tTODO: renew the library books\n6\tRemember: the spare key is with Ana\n" +
    "Call the dentist on Tuesday$\nTODO: back up the photos folder$\n6\nTODO: renew the library books\nDONE: renew the library books\nTODO: back up the photos folder\n?\n");
  const r = R("printf 'x\\nH\\n1,200p\\nq\\n' | ed fruit.txt");
  eq(r.stdout, "77\n?\nNothing to put\n?\nInvalid address\n"); eq(r.status, 1);
  eq(out("printf '2,4m0\\n1,3t$\\n,p\\nu\\n1s/\\\\(a\\\\)\\\\(p\\\\)/\\\\2\\\\1/\\n.p\\nj\\n1,2j\\np\\n1c\\nNEW\\n.\\n1,3p\\n' | ed -s fruit.txt"),
    "banana\ncherry\napple\napple\ndate\nbanana\nelderberry\nfig\napple\ngrape\ncherry\nkiwi\nbanana\ncherry\napple\n?\napple\nbananacherry\nNEW\nappleapple\ndate\n?\n");
  eq(out("printf 'g/a/s/a/A/g\\n1,3p\\nQ\\n' | ed -s fruit.txt"), "Apple\nbAnAnA\ncherry\n");
  const sh = shell({ interactive: false });
  eq(sh.run("printf 'a\\nhello\\nworld\\n.\\nw new.txt\\nq\\n' | ed").stdout, "12\n");
  eq(sh.fs.read("new.txt"), "hello\nworld\n");
  eq(sh.run("printf ',s/l/L/g\\nw\\nq\\n' | ed -s new.txt; cat new.txt").stdout, "heLLo\nworLd\n");
  eq(err("ed nope.txt </dev/null"), "nope.txt: No such file or directory\n");
  eq(out("printf 'e numbers.txt\\nf\\n=\\nr fruit.txt\\n$=\\nQ\\n' | ed -p '*'"), "*28\n*numbers.txt\n*10\n*77\n*22\n*");
});

/* ---- cal and gcal ---- */
test("cal: month, three months, year, julian, monday, weeks, 1752", () => {
  eq(out("cal 12 2026"), "    December 2026   \nSu Mo Tu We Th Fr Sa\n       1  2  3  4  5\n 6  7  8  9 10 11 12\n13 14 15 16 17 18 19\n20 21 22 23 24 25 26\n27 28 29 30 31      \n                    \n");
  eq(out("cal -3 12 2026").split("\n")[0], "    November 2026         December 2026         January 2027    ");
  eq(out("cal -j 2 2026").split("\n").slice(0, 3).join("|"), "       February 2026       |Sun Mon Tue Wed Thu Fri Sat| 32  33  34  35  36  37  38");
  eq(out("cal -m 9 1752").split("\n").slice(0, 3).join("|"), "   September 1752   |Mo Tu We Th Fr Sa Su|    1  2 14 15 16 17");
  eq(out("cal 2027").split("\n").slice(0, 4).join("|"), "                               2027                               ||       January               February                 March       |Su Mo Tu We Th Fr Sa   Su Mo Tu We Th Fr Sa   Su Mo Tu We Th Fr Sa");
  eq(out("cal -w 1 2027").split("\n")[2], " 1                 1  2");
  eq(out("cal -w -m 1 2027").split("\n")[2], "53              1  2  3");
  eq(err("cal 13 2026"), "cal: illegal month value: use 1-12\n");
  eq(st("cal 13 2026"), 1);
  eq(out("cal").split("\n")[0], "    December 2026   ");
});
test("gcal: vertical months with <today>, years, Monday start", () => {
  eq(out("gcal"), "\nDecember 2026\n\nSunday          6 13 20 27   \nMonday          7 14 21 28   \nTuesday      1  8 15 22 29   \nWednesday    2  9<16>23 30   \n" +
    "Thursday     3 10 17 24 31   \nFriday       4 11 18 25      \nSaturday     5 12 19 26      \n");
  eq(out("gcal 1 2027").split("\n")[3], "Sunday          3 10 17 24 31");
  const y = out("gcal 2027").split("\n");
  eq(y[2], " ".repeat(36) + "2027");
  eq(y[5], "     January           February          March             April");
  eq(y[7], "Su       3 10 17 24 31     7 14 21 28        7 14 21 28        4 11 18 25   ");
  eq(out("gcal -s1").split("\n")[3], "Monday          7 14 21 28   ");
});

/* ---- sharutils ---- */
test("uuencode / uudecode", () => {
  eq(out("uuencode fruit.txt fruit.txt"), "begin 644 fruit.txt\nM87!P;&4*8F%N86YA\"F-H97)R>0IA<'!L90ID871E\"F)A;F%N80IE;&1E<F)E\n@<G)Y\"F9I9PIA<'!L90IG<F%P90IC:&5R<GD*:VEW:0H`\n`\nend\n");
  eq(out("uuencode -m fruit.txt f2.txt"), "begin-base64 644 f2.txt\nYXBwbGUKYmFuYW5hCmNoZXJyeQphcHBsZQpkYXRlCmJhbmFuYQplbGRlcmJl\ncnJ5CmZpZwphcHBsZQpncmFwZQpjaGVycnkKa2l3aQo=\n====\n");
  eq(out("printf hi | uuencode x"), "begin 644 x\n\":&D`\n`\nend\n");
  eq(out("uuencode fruit.txt f.txt > f.uu; uudecode f.uu; cmp f.txt fruit.txt && echo same; uudecode -o - f.uu | head -2"), "same\napple\nbanana\n");
  eq(out("uuencode -m photos/cat.jpg c.jpg | uudecode -o - | cmp - photos/cat.jpg && echo binary-ok"), "binary-ok\n");
  const r = R("uudecode nope");
  eq(r.stderr, "uudecode: nope: No such file or directory\n"); eq(r.status, 4);
  eq(err("uudecode fruit.txt"), "uudecode fatal error:\nfruit.txt: Invalid or missing 'begin' line\n");
});
test("shar / unshar", () => {
  const sh = shell({ interactive: false });
  const r = sh.run("shar notes.txt fruit.txt > b.shar");
  eq(r.stderr, "shar: Saving notes.txt (text)\nshar: Saving fruit.txt (text)\n");
  const a = sh.fs.read("b.shar");
  ok(a.startsWith("#!/bin/sh\n# This is a shell archive (produced by GNU sharutils 4.15.2).\n"), "header");
  has(a, "#    180 -rw-r--r-- notes.txt\n#     77 -rw-r--r-- fruit.txt\n");
  has(a, "  sed 's/^X//' << 'SHAR_EOF' > 'notes.txt' &&\nShopping: milk, eggs, bread\n");
  has(a, "071649ef2bd783d5df44a74b99cd2a41  notes.txt\n");
  has(a, "4270f30ef42823dce92ba0eb07ebb533  fruit.txt\n");
  has(a, "  (set 20 26 12 14 12 00 00 'notes.txt'\n");
  // unshar names the archive first (on a terminal; through a pipe the name comes out last, like real stdio buffering)
  eq(sh.run("mkdir t && cd t && unshar ../b.shar").stdout, "../b.shar:\nx - created lock directory _sh01234.\nx - extracting notes.txt (text)\nx - extracting fruit.txt (text)\nx - removed lock directory _sh01234.\n".replace(/_sh01234/g, /lock_dir=(\S+)/.exec(a)[1]));
  eq(sh.fs.read("/home/learner/t/fruit.txt"), sh.fs.read("/home/learner/fruit.txt"));
  has(sh.run("cd ~/t && unshar ~/b.shar").stdout, "x - SKIPPING notes.txt (file already exists)");
});

/* ---- groff ---- */
const MANPAGE = ".TH HELLO 1 \"December 2026\" \"hello 2.12\" \"User Commands\"\n.SH NAME\nhello \\- print a greeting\n.SH SYNOPSIS\n.B hello\n[\\fIOPTION\\fR]...\n.SH DESCRIPTION\n.B hello\n" +
  "prints a friendly greeting. It is a small example program that shows how a GNU package is laid out, with a long sentence here to check how the filling works across lines.\n.PP\n" +
  "Second paragraph with \\fBbold\\fP and \\fIitalic\\fP words.\n.SH OPTIONS\n.TP\n.BR \\-t \", \" \\-\\-traditional\nuse the traditional greeting\n.TP\n.B \\-g TEXT\nuse TEXT as the greeting\n" +
  ".IP \\(bu 4\na bullet item\n.SS Subsection\nText in a subsection.\n.nf\nno   fill\n  here\n.fi\n.RS\nindented text\n.RE\n.SH \"SEE ALSO\"\n.BR printf (1)\n";
test("groff -man -Tutf8 lays out a manual page like groff 1.24", () => {
  eq(out("groff -man -Tutf8 hello.1", { files: { "hello.1": MANPAGE } }),
    "HELLO(1)                          User Commands                         HELLO(1)\n\nNAME\n     hello - print a greeting\n\nSYNOPSIS\n     hello [OPTION]...\n\nDESCRIPTION\n" +
    "     hello  prints a friendly greeting. It is a small example program that shows\n     how a GNU package is laid out, with a long sentence here to check  how  the\n     filling works across lines.\n\n" +
    "     Second paragraph with bold and italic words.\n\nOPTIONS\n     -t, --traditional\n            use the traditional greeting\n\n     -g TEXT\n            use TEXT as the greeting\n\n" +
    "     \u2022   a bullet item\n\n   Subsection\n     Text in a subsection.\n     no   fill\n       here\n            indented text\n\nSEE ALSO\n     printf(1)\n\n" +
    "hello 2.12                        December 2026                         HELLO(1)\n");
  eq(out("nroff -man hello.1", { files: { "hello.1": MANPAGE } }).split("\n")[0], "HELLO(1)                          User Commands                         HELLO(1)");
});
test("groff -ms pages, PostScript and PDF output", () => {
  const ms = ".TL\nMy Notes\n.AU\nAna Learner\n.AI\nCarino Learn\n.NH\nIntroduction\n.PP\nThis is a paragraph of text in the ms macros, long enough to wrap over more than one line of output so we can see the fill width.\n" +
    ".SH\nUnnumbered heading\n.LP\nLeft paragraph.\n.NH 2\nSub section\n.IP 1.\nFirst item\n.IP 2.\nSecond item\n.QP\nQuoted paragraph here.\n";
  const t = out("groff -ms -Tutf8 notes.ms", { files: { "notes.ms": ms } }).split("\n");
  eq(t.length, 67);
  eq(t[9], "                            My Notes");
  eq(t[18], "     This is a paragraph of text in the ms macros, long enough to");
  eq(t[19], "wrap  over  more  than  one line of output so we can see the fill");
  eq(t[26], "1.1.  Sub section");
  const ps = out("groff -ms -Tps notes.ms", { files: { "notes.ms": ms } });
  ok(ps.startsWith("%!PS-Adobe-3.0\n") && /%%Creator: groff version 1.24.1/.test(ps) && /\(My Notes\) s/.test(ps) && /%%EOF\n$/.test(ps), "PostScript");
  const sh = shell({ files: { "notes.ms": ms }, interactive: false });
  sh.run("groff -ms -Tpdf notes.ms > notes.pdf");
  const pdf = sh.fs.read("notes.pdf");
  ok(pdf.startsWith("%PDF-1.4") && /%%EOF\n$/.test(pdf), "PDF");
  const xref = +/startxref\n(\d+)/.exec(pdf)[1];
  eq(pdf.slice(xref, xref + 4), "xref", "startxref points at the xref table");
  const off = +/\n(\d{10}) 00000 n /.exec(pdf)[1];
  eq(pdf.slice(off, off + 7), "1 0 obj", "xref offsets are right");
});

/* ---- enscript, gs, ps2pdf, gv ---- */
test("enscript writes PostScript; gs and ps2pdf turn it into PDF", () => {
  const sh = shell({ interactive: false });
  const r = sh.run("enscript -p notes.ps notes.txt");
  eq(r.stderr, "[ 1 page * 1 copy ] left in notes.ps\n");
  const ps = sh.fs.read("notes.ps");
  ok(ps.startsWith("%!PS-Adobe-3.0\n%%BoundingBox: 38 24 574 768\n%%Title: Enscript Output\n") && /\(Shopping: milk, eggs, bread\) s/.test(ps), "enscript PostScript");
  eq(sh.run("enscript -q -B -p - fruit.txt | head -1").stdout, "%!PS-Adobe-3.0\n");
  has(sh.run("enscript -2 -r -p y.ps poem.txt access.log").stderr, "lines were wrapped");
  const g = sh.run("gs -sDEVICE=pdfwrite -o notes.pdf notes.ps");
  eq(g.status, 0);
  ok(g.stdout.startsWith("GPL Ghostscript 10.07.1 (2026-05-19)\n"), "banner");
  ok(sh.fs.read("notes.pdf").startsWith("%PDF-"), "pdf written");
  eq(sh.run("gs -q -sDEVICE=txtwrite -o - notes.pdf").stdout.split("\n")[1], "Shopping: milk, eggs, bread");
  eq(sh.run("ps2pdf notes.ps && ls notes.pdf").stdout, "notes.pdf\n");
  eq(sh.run("gs --version").stdout, "10.07.1\n");
  eq(sh.run("gs -sDEVICE=png16m -o x.png notes.ps").status, 1);
  eq(sh.run("gv notes.pdf").status, 1);
  eq(err("enscript nope.txt -p x.ps"), "enscript: couldn't open input file \"nope.txt\": No such file or directory\nno output generated\n");
});

/* ---- aspell, diction, style ---- */
test("aspell list, pipe mode and check", () => {
  const f = { files: { "letter.txt": "Thiss is a tset of teh speling\n\nhello wrld\n" } };
  eq(out("aspell list < letter.txt", f), "Thiss\ntset\nteh\nspeling\nwrld\n");
  const a = out("aspell -a < letter.txt", f).split("\n");
  eq(a[0], "@(#) International Ispell Version 3.1.20 (but really Aspell 0.60.8.1)");
  ok(/^& Thiss \d+ 0: This/.test(a[1]), a[1]);
  eq(a[2], "*");
  ok(/^& tset \d+ 11: test/.test(a[4]), a[4]);
  ok(/^& teh \d+ 19: the,/.test(a[6]), a[6]);
  eq(a[8], "");
  eq(a[9], "*");
  ok(/^& wrld \d+ 6: world/.test(a[10]), a[10]);
  eq(out("echo 'the cat sat' | aspell list"), "");
  const c = R("aspell check letter.txt </dev/null", f);
  eq(c.stderr, "Error: Stdin not a terminal.\n"); eq(c.status, 255);
});
const DTXT = "In order to make it work, we will utilize a number of tools. This is a very good idea in my opinion.\nIt is not. The plan was approved by the board and it will be implemented at this point in time.\n";
test("diction finds wordy phrases with positions", () => {
  const f = { files: { "d.txt": DTXT } };
  eq(out("diction d.txt", f), "d.txt:1.1-1.60: [In order to] make it work, we will [utilize] [a number of] tools.\n\nd.txt:1.62-1.100: This is a [very] good idea in my opinion.\n\n" +
    "d.txt:2.12-2.95: The plan was approved by the board and it will be implemented [at this point in time].\n\n5 phrases in 4 sentences found.\n");
  has(out("diction -s d.txt", f), "[a number of -> many, several]");
  eq(out("diction src/README"), "No phrases in " + out("diction src/README").match(/in (\d+) sentence/)[1] + " sentences found.\n");
  eq(out("diction /dev/null"), "No sentences found.\n");
});
test("style prints readability grades in GNU style's format", () => {
  const s = out("style poem.txt");
  has(s, "readability grades:\n        Kincaid: 11.7\n        ARI: 14.2\n        Coleman-Liau: 6.0\n        Flesch Index: 73.4/100\n        Fog Index: 14.6\n        Lix: 45.0 = school year 8\n        SMOG-Grading: 6.9\n");
  has(s, "        270 characters\n        70 words, average length 3.86 characters = 1.16 syllables\n        2 sentences, average length 35.0 words\n");
  has(s, "        longest sent 47 wds at sent 1; shortest sent 23 wds at sent 2\n");
  has(out("style d.txt", { files: { "d.txt": DTXT } }), "        4 sentences, average length 10.5 words\n        25% (1) short sentences (at most 6 words)\n        0% (0) long sentences (at least 21 words)\n");
});

/* ---- pagers and editors ---- */
test("less and more behave like cat when not on a terminal", () => {
  eq(out("less fruit.txt"), out("cat fruit.txt"));
  ok(err("less nope").startsWith("nope: No such file or directory\n"), "less error");
  eq(st("less nope"), 1);
  eq(out("more fruit.txt notes.txt").split("\n").slice(0, 4).join("|"), "::::::::::::::|fruit.txt|::::::::::::::|apple");
  ok(err("more nope").startsWith("more: cannot open nope: No such file or directory\n"), "more error");
  eq(err("more nope | cat"), "more: cannot open nope: No such file or directory\n");
  eq(out("echo hi | less"), "hi\n");
  const t = shell({ interactive: true }).run("less -N fruit.txt");
  if (t.stdout.indexOf("      1 apple") === 0) has(t.stderr, "q quits");
});
test("nano and emacs show a picture of the screen", () => {
  const n = R("nano notes.txt");
  has(n.stdout, "GNU nano 9.2");
  has(n.stdout, " 1 Shopping: milk, eggs, bread");
  has(n.stdout, "[ Read 6 lines ]");
  has(n.stdout, "^X Exit");
  has(n.stderr, "cannot run full-screen editors");
  has(out("nano newfile.txt"), "[ New File ]");
  has(out("emacs -nw notes.txt"), "-UUU:----F1  notes.txt");
  eq(out("emacs --batch --eval '(princ \"hi\\n\")'"), "hi\n");
  eq(err("emacs --batch --eval '(message \"x=%d\" 3)'"), "x=3\n");
});

/* ---- parallel ---- */
test("parallel: :::, ::::, stdin, replacement strings, dry-run, exit status", () => {
  eq(out("parallel echo ::: a b c"), "a\nb\nc\n");
  eq(out("parallel -k echo {1}-{2} ::: a b ::: 1 2"), "a-1\na-2\nb-1\nb-2\n");
  eq(out("parallel --dry-run gzip --keep ::: 'my file.txt' x.txt"), "gzip --keep 'my file.txt'\ngzip --keep x.txt\n");
  eq(out("parallel -k echo {} {.} {/} {//} {/.} {#} ::: dir/a.tar.gz b.txt"), "dir/a.tar.gz dir/a.tar a.tar.gz dir a.tar 1\nb.txt b b.txt . b 2\n");
  eq(out("printf '1\\n2\\n3\\n' | parallel -k echo n{}"), "n1\nn2\nn3\n");
  eq(out("printf 'x\\ny\\n' > l.txt; parallel -k echo ::: 1 2 :::: l.txt"), "1 x\n1 y\n2 x\n2 y\n");
  eq(out("parallel -j2 -k 'echo {} | wc -c' ::: aa bbb"), "3\n4\n");
  eq(st("parallel false ::: 1 2"), 2);
  eq(out("parallel --tag echo hi ::: x y"), "x\thi x\ny\thi y\n");
  eq(out("parallel -n 2 echo ::: 1 2 3 4 5"), "1 2\n3 4\n5\n");
  eq(out("parallel --link echo ::: a b ::: 1 2"), "a 1\nb 2\n");
  eq(out("printf 'a,1\\nb,2\\n' | parallel --colsep , echo {2}{1}"), "1a\n2b\n");
  eq(out("printf 'echo one\\necho two\\n' | parallel"), "one\ntwo\n");
  has(out("parallel --version"), "GNU parallel 20261022");
});
test("parallel shows the citation notice on a terminal after 5 runs, until cited", () => {
  const sh = shell({ interactive: true });
  for (let k = 1; k <= 4; k++) eq(sh.run("parallel echo ::: x").stderr, "", "run " + k);
  has(sh.run("parallel echo ::: x").stderr, "To silence this citation notice: run 'parallel --citation' once.");
  eq(sh.run("parallel --will-cite echo ::: x").stderr, "");
  const c = sh.run("echo 'will cite' | parallel --citation");
  has(c.stderr, "THANK YOU SO MUCH");
  ok(sh.fs.exists("/home/learner/.parallel/will-cite"), "will-cite file");
  eq(sh.run("parallel echo ::: x").stderr, "");
});

/* ---- screen ---- */
test("screen: detached sessions, listing, reattach, quit", () => {
  const sh = shell({ interactive: true });
  const r0 = sh.run("screen -ls");
  eq(r0.stdout, "No Sockets found in /run/screen/S-learner.\n\n"); eq(r0.status, 1);
  sh.run("screen -dmS work sleep 100");
  sh.run("screen -dmS job echo done");
  const l = sh.run("screen -ls").stdout;
  ok(/^There are screens on:\n\t\d+\.work\t\(Detached\)\n\t\d+\.job\t\(Detached\)\n2 Sockets in \/run\/screen\/S-learner\.\n$/.test(l), l);
  eq(sh.run("screen -r job").stdout, "done\n\n[screen is terminating]\n");
  eq(sh.run("screen -r nope").stdout, "There is no screen to be resumed matching nope.\n");
  sh.run("screen -X -S work quit");
  eq(sh.run("screen -ls").status, 1);
  eq(R("screen -r work").stdout, "There is no screen to be resumed matching work.\n");
  eq(shell({ interactive: false }).run("screen -dmS a sleep 9; screen -r a | cat").stdout, "Must be connected to a terminal.\n");
});

/* ---- wget and gpg: the capstone download-and-verify ---- */
test("wget downloads from the virtual web with wget's messages", () => {
  const sh = shell({ interactive: false });
  const r = sh.run("wget https://ftp.gnu.org/gnu/hello/hello-2.12.tar.gz");
  eq(r.status, 0);
  const e = r.stderr.split("\n");
  eq(e[0], "--2026-12-16 09:00:00--  https://ftp.gnu.org/gnu/hello/hello-2.12.tar.gz");
  eq(e[1], "Resolving ftp.gnu.org (ftp.gnu.org)... 209.51.188.20, 2001:470:142:3::b");
  eq(e[2], "Connecting to ftp.gnu.org (ftp.gnu.org)|209.51.188.20|:443... connected.");
  eq(e[3], "HTTP request sent, awaiting response... 200 OK");
  ok(/^Length: \d+ \(\d+K\) \[application\/x-gzip\]$/.test(e[4]), e[4]);
  eq(e[5], "Saving to: \u2018hello-2.12.tar.gz\u2019");
  has(r.stderr, "\u2018hello-2.12.tar.gz\u2019 saved [");
  const tgz = sh.fs.read("hello-2.12.tar.gz");
  ok(tgz.charCodeAt(0) === 0x1f && tgz.charCodeAt(1) === 0x8b, "gzip magic");
  ok(/hello-2\.12\.tar\.gz\.1/.test(sh.run("wget https://ftp.gnu.org/gnu/hello/hello-2.12.tar.gz").stderr), "second copy gets .1");
  has(sh.run("wget -c https://ftp.gnu.org/gnu/hello/hello-2.12.tar.gz").stderr, "The file is already fully retrieved; nothing to do.");
  eq(sh.run("wget -q -O - https://example.org/docs/notes.txt").stdout, "Notes for the example docs.\nThese files exist only in the sandbox's virtual web.\n");
  const d = sh.run("wget https://nohost.example/");
  eq(d.status, 4);
  has(d.stderr, "Resolving nohost.example (nohost.example)... failed: Name or service not known.\nwget: unable to resolve host address \u2018nohost.example\u2019\n");
  const n = sh.run("wget https://example.org/nope");
  eq(n.status, 8);
  has(n.stderr, "HTTP request sent, awaiting response... 404 Not Found\n2026-12-16 09:00:");
  has(n.stderr, " ERROR 404: Not Found.\n");
  has(sh.run("wget --spider https://example.org/docs/notes.txt").stderr, "Remote file exists.");
  const rec = sh.run("wget -r -np https://example.org/docs/");
  eq(rec.status, 0);
  ok(sh.fs.exists("example.org/docs/index.html") && sh.fs.exists("example.org/docs/usage.html") && sh.fs.exists("example.org/docs/notes.txt"), "recursive copy");
  has(rec.stderr, "FINISHED --");
  eq(sh.run("wget").stderr, "wget: missing URL\nUsage: wget [OPTION]... [URL]...\n\nTry `wget --help' for more options.\n");
});
test("capstone: download GNU Hello, verify its signature, detect tampering", () => {
  const sh = shell({ interactive: false });
  sh.run("wget -q https://ftp.gnu.org/gnu/hello/hello-2.12.tar.gz https://ftp.gnu.org/gnu/hello/hello-2.12.tar.gz.sig");
  const v = sh.run("gpg --verify hello-2.12.tar.gz.sig hello-2.12.tar.gz");
  eq(v.status, 0);
  has(v.stderr, "gpg: Good signature from \"GNU Hello Maintainer <bug-hello@gnu.org>\" [unknown]\n");
  has(v.stderr, "gpg: WARNING: This key is not certified with a trusted signature!\n");
  ok(/Primary key fingerprint: ([0-9A-F]{4} ){5} ([0-9A-F]{4} ){4}[0-9A-F]{4}\n/.test(v.stderr), "fingerprint line");
  has(sh.run("tar tzf hello-2.12.tar.gz").stdout, "hello-2.12/configure\n");
  sh.run("printf x >> hello-2.12.tar.gz");
  const b = sh.run("gpg --verify hello-2.12.tar.gz.sig");
  eq(b.status, 1);
  has(b.stderr, "gpg: assuming signed data in 'hello-2.12.tar.gz'\n");
  has(b.stderr, "gpg: BAD signature from \"GNU Hello Maintainer <bug-hello@gnu.org>\" [unknown]\n");
  // the GNU keyring can also be fetched and imported
  sh.run("wget -q https://ftp.gnu.org/gnu/gnu-keyring.gpg");
  has(sh.run("gpg --import gnu-keyring.gpg").stderr, "not changed");
});
test("gpg: keys, listing, armor export/import, clearsign, detach-sign", () => {
  const sh = shell({ interactive: false });
  const g = sh.run("gpg --batch --passphrase '' --quick-gen-key 'Ana Learner <ana@example.org>'");
  eq(g.status, 0);
  ok(g.stderr.startsWith("gpg: directory '/home/learner/.gnupg' created\n"), g.stderr);
  ok(/gpg: key [0-9A-F]{16} marked as ultimately trusted\n/.test(g.stderr), "ultimate");
  const k = sh.run("gpg -k ana").stdout;
  ok(/^pub   ed25519 2026-12-16 \[SC\] \[expires: 2029-12-15\]\n      [0-9A-F]{40}\nuid           \[ultimate\] Ana Learner <ana@example.org>\nsub   cv25519 2026-12-16 \[E\]\n\n$/.test(k), k);
  const fpr = /([0-9A-F]{40})/.exec(k)[1];
  const kk = sh.run("gpg -K --keyid-format long").stdout;
  has(kk, "sec   ed25519/" + fpr.slice(-16) + " 2026-12-16 [SC] [expires: 2029-12-15]\n");
  has(kk, "uid                 [ultimate] Ana Learner <ana@example.org>\n");
  has(sh.run("gpg --fingerprint ana").stdout, fpr.replace(/(.{4})/g, "$1 ").replace(/^((?:\S{4} ){5})/, "$1 ").trim());
  eq(sh.run("gpg -k nobody").stderr, "gpg: error reading key: No public key\n");
  eq(sh.run("gpg -k nobody").status, 2);
  ok(sh.fs.exists("/home/learner/.gnupg/openpgp-revocs.d/" + fpr + ".rev"), "revocation certificate");
  sh.run("echo hi > m.txt; gpg -u ana --clearsign m.txt");
  const cs = sh.fs.read("m.txt.asc");
  ok(/^-----BEGIN PGP SIGNED MESSAGE-----\nHash: SHA256\n\nhi\n-----BEGIN PGP SIGNATURE-----\n\n[A-Za-z0-9+/=\n]+\n=[A-Za-z0-9+/]{4}\n-----END PGP SIGNATURE-----\n$/.test(cs), cs);
  const v = sh.run("gpg --verify m.txt.asc");
  eq(v.status, 0);
  eq(v.stderr, "gpg: Signature made Wed Dec 16 09:00:00 2026 UTC\ngpg:                using EDDSA key " + fpr + "\ngpg: Good signature from \"Ana Learner <ana@example.org>\" [ultimate]\n" +
    "gpg: WARNING: not a detached signature; file 'm.txt' was NOT verified!\n");
  sh.run("sed -i s/hi/ho/ m.txt.asc");
  eq(sh.run("gpg --verify m.txt.asc").status, 1);
  sh.run("gpg -u ana --detach-sign m.txt");
  eq(sh.run("gpg --verify m.txt.sig").status, 0);
  sh.run("echo changed >> m.txt");
  eq(sh.run("gpg --verify m.txt.sig m.txt").status, 1);
  const ex = sh.run("gpg -a --export ana").stdout;
  ok(/^-----BEGIN PGP PUBLIC KEY BLOCK-----\n\n/.test(ex) && /-----END PGP PUBLIC KEY BLOCK-----\n$/.test(ex), "armored export");
  // another sandbox imports the key and gets the same fingerprint
  const other = shell({ files: { "ana.asc": ex }, interactive: false });
  const im = other.run("gpg --import ana.asc");
  has(im.stderr, "gpg: key " + fpr.slice(-16) + ": public key \"Ana Learner <ana@example.org>\" imported\ngpg: Total number processed: 1\ngpg:               imported: 1\n");
  has(other.run("gpg --import ana.asc").stderr, "gpg:              unchanged: 1\n");
});
test("gpg: encryption needs the secret key; symmetric needs the passphrase", () => {
  const sh = shell({ interactive: false });
  sh.run("gpg --batch --quick-gen-key 'Ana Learner <ana@example.org>'");
  sh.run("echo secret text > s.txt; gpg -e -r ana -a -o s.asc s.txt");
  ok(sh.fs.read("s.asc").startsWith("-----BEGIN PGP MESSAGE-----\n"), "armored message");
  ok(sh.fs.read("s.asc").indexOf("secret") < 0, "ciphertext hides the text");
  const d = sh.run("gpg -d s.asc");
  eq(d.stdout, "secret text\n");
  ok(/^gpg: encrypted with cv25519 key, ID [0-9A-F]{16}, created 2026-12-16\n      "Ana Learner <ana@example.org>"\n$/.test(d.stderr), d.stderr);
  // someone without the secret key cannot decrypt
  const other = shell({ files: { "s.asc": sh.fs.read("s.asc") }, interactive: false });
  const nd = other.run("gpg -d s.asc");
  eq(nd.status, 2); has(nd.stderr, "gpg: decryption failed: No secret key\n");
  // encrypting to the Hello key: we cannot read it back
  sh.run("gpg --batch -e -r bug-hello s.txt");
  has(sh.run("gpg -d s.txt.gpg").stderr, "decryption failed: No secret key");
  sh.run("echo pw-protected | gpg --batch -c --passphrase pw -o c.gpg");
  eq(sh.run("gpg --batch --passphrase pw -d c.gpg").stdout, "pw-protected\n");
  const bad = sh.run("gpg --batch --passphrase nope -d c.gpg");
  eq(bad.status, 2); has(bad.stderr, "gpg: decryption failed: Bad session key\n");
  has(sh.run("echo x | gpg -c").stderr, "gpg: problem with the agent: No pinentry\n");
  // sign + read back a signed message
  sh.run("gpg -u ana -s -o m.gpg s.txt");
  const sm = sh.run("gpg -d m.gpg");
  eq(sm.stdout, "secret text\n"); has(sm.stderr, "Good signature from \"Ana Learner <ana@example.org>\" [ultimate]");
});
test("gpg: the keyring starts with the learner's key pair and the Hello key", () => {
  const sh = shell({ interactive: false });
  const k = sh.run("gpg -K").stdout;
  has(k, "uid           [ultimate] Learner <learner@gnu>\n");
  eq(sh.run("gpg -k").stdout.match(/^pub /gm).length, 2);
  const r = sh.run("gpg --clearsign ~/notes.txt && gpg --verify ~/notes.txt.asc");
  eq(r.status, 0);
  has(r.stderr, "gpg: Good signature from \"Learner <learner@gnu>\" [ultimate]\n");
  ok(sh.fs.stat("/home/learner/.gnupg").mode % 512 === 0o700, ".gnupg is private");
});
test("gpg: --edit-key trust and lsign change validity; gen-key reads answers", () => {
  const sh = shell({ interactive: false });
  sh.run("gpg --batch --quick-gen-key 'Ana Learner <ana@example.org>'");
  eq(sh.run("gpg -k hello").stdout.split("\n")[2], "uid           [ unknown] GNU Hello Maintainer <bug-hello@gnu.org>");
  sh.run("gpg --batch --yes -u ana --lsign-key hello");
  eq(sh.run("gpg -k hello").stdout.split("\n")[2], "uid           [  full  ] GNU Hello Maintainer <bug-hello@gnu.org>");
  const t = sh.run("printf 'trust\\n5\\ny\\nquit\\n' | gpg --edit-key hello").stdout;
  has(t, "  5 = I trust ultimately\n  m = back to the main menu\n\nYour decision? 5\nDo you really want to set this key to ultimate trust? (y/N) y\n");
  eq(sh.run("gpg -k hello").stdout.split("\n")[2], "uid           [ultimate] GNU Hello Maintainer <bug-hello@gnu.org>");
  const gk = sh.run("printf 'Bob\\nbob@example.org\\nO\\n' | gpg --gen-key");
  has(gk.stdout, "Real name: Bob\nEmail address: bob@example.org\nYou selected this USER-ID:\n    \"Bob <bob@example.org>\"\n");
  has(gk.stdout, "public and secret key created and signed.\n");
  eq(sh.run("gpg --print-md SHA256 fruit.txt").stdout, "fruit.txt: 0AA7C7D3 9271AF4E BAAD9AE7 529F0E7A B08AD672 8D0C5AC0 6C18D7D8\n           DBD2C6ED\n");
  eq(sh.run("gpg --print-md md5 fruit.txt").stdout, "fruit.txt: 42 70 F3 0E F4 28 23 DC  E9 2B A0 EB 07 EB B5 33\n");
  has(sh.run("gpg --version").stdout, "gpg (GnuPG) 2.4.9\n");
  eq(sh.run("gpg-connect-agent 'getinfo version' /bye").stdout, "D 2.4.9\nOK\n");
  has(sh.run("gpgconf --list-dirs").stdout, "homedir:/home/learner/.gnupg\n");
  eq(sh.run("printf 'GETPIN\\nBYE\\n' | pinentry").stdout, "OK Pleased to meet you\nERR 83886179 Operation cancelled <Pinentry>\nOK closing connection\n");
});

/* ---- parted, fdisk ---- */
function imgShell() {
  const sh = shell({ interactive: false });
  const n = sh.fs.write("/home/learner/d.img", "");
  n.size = 1073741824; // a sparse 1 GiB image, like truncate -s 1G
  return sh;
}
test("parted on an image file: labels, partitions, units, free space", () => {
  const sh = imgShell();
  const p0 = sh.run("parted d.img print");
  eq(p0.stderr, "Error: /home/learner/d.img: unrecognised disk label\n");
  has(p0.stdout, "Partition Table: unknown\n");
  sh.run("parted -s d.img mklabel gpt; parted -s d.img mkpart primary ext4 1MiB 300MiB; parted -s d.img mkpart data 300MiB 100%");
  eq(sh.run("parted d.img print").stdout, "Model:  (file)\nDisk /home/learner/d.img: 1074MB\nSector size (logical/physical): 512B/512B\nPartition Table: gpt\nDisk Flags: \n\n" +
    "Number  Start   End     Size   File system  Name     Flags\n 1      1049kB  315MB   314MB               primary\n 2      315MB   1073MB  758MB               data\n\n");
  has(sh.run("parted -s d.img unit MiB print").stdout, "Number  Start    End      Size    File system  Name     Flags\n 1      1.00MiB  300MiB   299MiB               primary\n 2      300MiB   1023MiB  723MiB               data\n");
  has(sh.run("parted -s d.img unit s print").stdout, " 1      2048s    614399s   612352s                primary\n 2      614400s  2095103s  1480704s               data\n");
  sh.run("parted -s d.img rm 2");
  has(sh.run("parted -s d.img print free").stdout, "        17.4kB  1049kB  1031kB  Free Space\n 1      1049kB  315MB   314MB                primary\n        315MB   1074MB  759MB   Free Space\n");
  sh.run("parted -s d.img mklabel msdos; parted -s d.img mkpart primary ext4 1MiB 50%");
  has(sh.run("parted -s d.img print").stdout, "Number  Start   End    Size   Type     File system  Flags\n 1      1049kB  537MB  536MB  primary\n");
  const e = sh.run("parted -s d.img mkpart primary 0 10");
  eq(e.status, 1);
  eq(e.stderr, "Error: You requested a partition from 0.00B to 10000kB (sectors 0..19531).\nThe closest location we can manage is 512B to 1048kB (sectors 1..2047).\n");
  eq(sh.run("parted -s /dev/sda print").stderr, "Error: Could not stat device /dev/sda - Permission denied.\n");
});
test("fdisk -l and the fdisk menu", () => {
  const sh = imgShell();
  const m = sh.run("printf 'g\\nn\\n\\n\\n+100M\\nn\\n\\n\\n\\np\\nw\\n' | fdisk d.img").stdout;
  has(m, "Welcome to fdisk (util-linux 2.42.4).\n");
  has(m, "Partition number (1-128, default 1): First sector (2048-2097118, default 2048): Last sector, +/-sectors or +/-size{K,M,G,T,P} (2048-2097118, default 2095103): \nCreated a new partition 1 of type 'Linux filesystem' and of size 100 MiB.\n");
  has(m, "Created a new partition 2 of type 'Linux filesystem' and of size 922 MiB.\n");
  has(m, "The partition table has been altered.\n");
  const l = sh.run("fdisk -l d.img").stdout;
  ok(l.startsWith("Disk d.img: 1 GiB, 1073741824 bytes, 2097152 sectors\nUnits: sectors of 1 * 512 = 512 bytes\nSector size (logical/physical): 512 bytes / 512 bytes\nI/O size (minimum/optimal): 512 bytes / 512 bytes\nDisklabel type: gpt\nDisk identifier: "), l);
  has(l, "\n\nDevice  Start     End Sectors Size Type\nd.img1   2048  206847  204800 100M Linux filesystem\nd.img2 206848 2095103 1888256 922M Linux filesystem\n");
  sh.run("parted -s d.img mklabel msdos mkpart primary fat32 1MiB 100%");
  has(sh.run("fdisk -l d.img").stdout, "Device Boot Start     End Sectors  Size Id Type\nd.img1       2048 2097151 2095104 1023M  c W95 FAT32 (LBA)\n");
  eq(sh.run("fdisk -l /dev/sda").stderr, "fdisk: cannot open /dev/sda: Permission denied\n");
});
test("root sees /dev/sda and /dev/sdb", () => {
  const sh = shell({ interactive: false });
  sh.fs.user = { name: "root", uid: 0, gid: 0, groups: [0] };
  const p = sh.run("parted -l").stdout;
  has(p, "Model: ATA QEMU HARDDISK (scsi)\nDisk /dev/sda: 68.7GB\n");
  has(p, " 1      1049kB  1075MB  1074MB  ext4\n");
  has(p, "Disk /dev/sdb: 15.4GB\n");
  has(sh.run("fdisk -l /dev/sda").stdout, "Disk /dev/sda: 64 GiB, 68719476736 bytes, 134217728 sectors\nDisk model: QEMU HARDDISK   \n");
});

/* ---- ddrescue ---- */
test("ddrescue: status display, mapfile, failing /dev/sdb, resume", () => {
  const sh = shell({ interactive: false });
  const r = sh.run("ddrescue fruit.txt f2 f2.map");
  ok(r.stdout.startsWith("GNU ddrescue 1.30\nPress Ctrl-C to interrupt\n     ipos:"), r.stdout);
  has(r.stdout, "  rescued:       77 B,   bad areas:          0,       run time:");
  has(r.stdout, "pct rescued:  100.00%, read errors:          0, remaining time:         n/a\n");
  ok(/Finished\n$/.test(r.stdout), "Finished");
  eq(sh.fs.read("f2"), sh.fs.read("fruit.txt"));
  has(sh.fs.read("f2.map"), "# Mapfile. Created by GNU ddrescue version 1.30\n# Command line: ddrescue fruit.txt f2 f2.map\n");
  has(sh.fs.read("f2.map"), "#      pos        size  status\n0x00000000  0x0000004D  +\n");
  eq(sh.run("ddrescue nope x y").stderr, "ddrescue: nope: Can't open input file: No such file or directory\n");
  eq(sh.run("ddrescue /dev/sdb d.img d.map").stderr, "ddrescue: /dev/sdb: Can't open input file: Permission denied\n");
  sh.fs.user = { name: "root", uid: 0, gid: 0, groups: [0] };
  const a = sh.run("ddrescue -n /dev/sdb disk.img disk.map");
  has(a.stdout, "bad areas:          4,");
  ok(/non-scraped: +[1-9]\d* k?B,/.test(a.stdout), "non-scraped left after -n");
  eq(sh.fs.stat("disk.img").size, 15376318464);
  ok(/\/\n/.test(sh.fs.read("disk.map")), "mapfile has non-scraped blocks");
  const b = sh.run("ddrescue -r3 /dev/sdb disk.img disk.map");
  has(b.stdout, "Initial status (read from mapfile)\n");
  has(b.stdout, "non-scraped:        0 B,");
  has(b.stdout, "bad-sector:     4096 B,");
  has(b.stdout, "bad areas:          3,");
  has(b.stdout, "pct rescued:   99.99%");
});

/* ---- xorriso ---- */
test("xorriso builds a real ISO 9660 image and reads it back", () => {
  const sh = shell({ interactive: false });
  const r = sh.run("xorriso -as mkisofs -R -J -o backup.iso src");
  eq(r.status, 0);
  has(r.stderr, "Drive current: -outdev 'stdio:backup.iso'\nMedia current: stdio file, overwriteable\nMedia status : is blank\n");
  has(r.stderr, "Added to ISO image: directory '/'='/home/learner/src'\nxorriso : UPDATE :       5 files added in 1 seconds\n");
  ok(/ISO image produced: (\d+) sectors\nWritten to medium : \1 sectors at LBA 0\nWriting to 'stdio:backup.iso' completed successfully.\n\n$/.test(r.stderr), r.stderr);
  const iso = sh.fs.read("backup.iso");
  eq(iso.slice(0x8001, 0x8006), "CD001");
  eq(iso.length % 2048, 0);
  eq(sh.run("xorriso -indev backup.iso -ls /").stdout, "'Makefile'\n'README'\n'hello.c'\n'util.c'\n'util.h'\n");
  has(sh.run("xorriso -indev backup.iso -lsl / 2>/dev/null").stdout, "-rw-r--r--    1 1000     1000          235 Dec 12 09:00 'Makefile'\n");
  const x = sh.run("xorriso -indev backup.iso -osirrox on -extract /README R2");
  has(x.stderr, "Extracted from ISO image: file '/README'='/home/learner/R2'\n");
  eq(sh.fs.read("R2"), sh.fs.read("src/README"));
  const f = sh.run("xorriso -as mkisofs -o x.iso nope");
  eq(f.status, 5);
  has(f.stderr, "xorriso : FAILURE : Cannot determine attributes of source file '/home/learner/nope' : No such file or directory\nxorriso : aborting : -abort_on 'FAILURE' encountered 'FAILURE'\n");
});

/* ---- mtools ---- */
test("mtools on a real FAT12 floppy image", () => {
  const sh = shell({ interactive: false });
  eq(sh.run("mformat -C -f 1440 -i floppy.img ::").status, 0);
  eq(sh.fs.stat("floppy.img").size, 1474560);
  const e = sh.run("mdir -i floppy.img ::").stdout;
  ok(/^ Volume in drive : has no label\n Volume Serial Number is [0-9A-F]{4}-[0-9A-F]{4}\nDirectory for ::\/\n\nNo files\n                          1 457 664 bytes free\n\n$/.test(e), e);
  sh.run("mcopy -i floppy.img notes.txt fruit.txt ::; mcopy -i floppy.img poem.txt ::/POEM.TXT");
  const d = sh.run("mdir -i floppy.img ::").stdout.split("\n");
  eq(d.slice(4).join("\n"), "notes    txt       180 2026-12-16   9:00 \nfruit    txt        77 2026-12-16   9:00 \nPOEM     TXT       353 2026-12-16   9:00 \n        3 files                 610 bytes\n                          1 456 128 bytes free\n\n");
  eq(sh.run("mdir -i floppy.img -b ::").stdout, "::/notes.txt\n::/fruit.txt\n::/POEM.TXT\n");
  eq(sh.run("mdir -i floppy.img ::/nope").stderr, "mdir: File \"::/nope\" not found\n");
  eq(sh.run("mcopy -i floppy.img ::notes.txt - | head -1").stdout, "Shopping: milk, eggs, bread\n");
  eq(sh.run("mtype -i floppy.img ::fruit.txt").stdout, sh.fs.read("fruit.txt"));
  sh.run("mdel -i floppy.img ::fruit.txt");
  eq(sh.run("mdir -w -i floppy.img ::").stdout.split("\n")[4], "notes.txt       POEM.TXT        ");
  eq(sh.run("mcopy -i floppy.img notes.txt ::").status, 1);
  sh.run("mcopy -i floppy.img data/sales.csv '::a long name.csv'");
  has(sh.run("mdir -i floppy.img ::").stdout, "ALONGN~1 CSV       208 2026-12-16   9:00  a long name.csv\n");
  eq(sh.run("mtype -i floppy.img '::a long name.csv'").stdout, sh.fs.read("data/sales.csv"));
  eq(sh.run("mformat -i nope.img ::").stderr, "mformat: Can't open nope.img: No such file or directory\n");
});

done("work");
