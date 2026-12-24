/* =====================================================================
   Carino Learn — course: GNU system, stages 6 and 7
     18  Grammars, translations & manuals  (bison, flex, gperf, gettext,
         texinfo, help2man, indent, cflow, GNU Global, idutils)
     19  Compare & patch  (diff, diff3, sdiff, cmp, patch, wdiff, locate)
   Plus their inline labs:
     - "diff & patch, live": a real Myers diff rendered as normal, unified,
       context or side-by-side output; GNU-style patch application with
       offsets, fuzz and rejects; and a diff3 -m three-way merge.
     - one "Try it in the GNU terminal" lab per stage (GNUSH.mountTerminal).
   Loads after js/courses/gnu.js, js/labs.js and the terminal UI.
   Styles: css/gnu-stage-18-19.css (every class starts with g18-).
   ===================================================================== */

(function () {
  "use strict";

  const C = window.COURSES && window.COURSES["gnu-system"];
  if (!C) return;

  /* ===================================================================
     STAGE 6 — Grammars, translations & manuals
     =================================================================== */
  const stage18 = {
    n: 6,
    title: "Grammars, translations & manuals",
    tag: "the tools that write the code and the docs",
    time: "2 days",
    payoff:
      "Some GNU tools write C for you. `bison` turns a grammar into a parser and `flex` turns " +
      "regular expressions into a scanner, which is how calculators, configuration readers " +
      "and compilers get built. `gperf` builds a perfect hash table for a fixed list of words. " +
      "`gettext` lets one program speak many languages without touching its logic. Texinfo " +
      "writes a manual once and publishes it as Info, HTML or plain text, and `help2man` makes " +
      "a man page from `--help`. Then `indent`, `cflow` and GNU Global help you read and tidy " +
      "C code that someone else wrote.",
    concepts: [
      "bison (yacc)", "flex (lex)", "tokens & grammar rules", "gperf", "xgettext", "msginit",
      "msgmerge", "msgfmt", "_() and .po/.mo files", "LANG & LANGUAGE", "texinfo & makeinfo",
      "info", "help2man", "indent", "cflow", "GNU Global (gtags, global)", "idutils (mkid, lid)",
    ],
    code:
`# Fedora: sudo dnf install bison flex gperf gettext texinfo info help2man indent cflow global gcc glibc-langpack-es
mkdir -p ~/calc && cd ~/calc

# --- 1. bison: the grammar (which token sequences are valid) --------
cat > calc.y <<'EOF'
%{
#include <stdio.h>
int yylex(void);
void yyerror(const char *s) { fprintf(stderr, "error: %s\\n", s); }
%}
%token NUM
%left '+' '-'
%left '*' '/'
%%
input: %empty | input line ;
line:  '\\n' | expr '\\n'      { printf("= %d\\n", $1); } ;
expr:  NUM
    |  expr '+' expr         { $$ = $1 + $3; }
    |  expr '-' expr         { $$ = $1 - $3; }
    |  expr '*' expr         { $$ = $1 * $3; }
    |  expr '/' expr         { $$ = $1 / $3; }
    |  '(' expr ')'          { $$ = $2; }
    ;
%%
int main(void) { return yyparse(); }
EOF

# --- 2. flex: the scanner (which characters make a token) -----------
cat > calc.l <<'EOF'
%{
#include "calc.tab.h"
%}
%option noyywrap
%%
[0-9]+      { yylval = atoi(yytext); return NUM; }
[ \\t]+      ;
.|\\n        { return yytext[0]; }
%%
EOF

bison -d calc.y                    # writes calc.tab.c (parser) and calc.tab.h (token numbers)
flex calc.l                        # writes lex.yy.c (scanner)
gcc -o calc calc.tab.c lex.yy.c
echo '2 + 3 * (4 - 1)' | ./calc    # = 11

# --- 3. gperf: a perfect hash for a fixed set of keywords -----------
printf '%%%%\\nif\\nelse\\nwhile\\nreturn\\n%%%%\\n' > keywords.gperf
gperf keywords.gperf > keywords.c  # in_word_set("while", 5) checks a word with one lookup

# --- 4. gettext: the same program in another language ---------------
cat > hello.c <<'EOF'
#include <stdio.h>
#include <locale.h>
#include <libintl.h>
#define _(s) gettext(s)

int main(void)
{
  setlocale(LC_ALL, "");
  bindtextdomain("hello", "./locale");
  textdomain("hello");
  printf(_("Hello, world!\\n"));
  return 0;
}
EOF
xgettext -k_ -o hello.pot hello.c                 # collect every _("...") into a template
msginit -i hello.pot -l es_MX.UTF-8 -o es.po --no-translator
sed -i '/^msgid "Hello, world!\\\\n"/{n;s/.*/msgstr "¡Hola, mundo!\\\\n"/}' es.po
mkdir -p locale/es/LC_MESSAGES
msgfmt -o locale/es/LC_MESSAGES/hello.mo es.po    # compile the text .po into a binary .mo
gcc -o hello hello.c
./hello                                           # Hello, world!
LANG=es_MX.UTF-8 ./hello                          # ¡Hola, mundo!
msgmerge -U es.po hello.pot                       # later: merge new strings into es.po

# --- 5. Texinfo and help2man: manuals ---------------------------------
cat > calc.texi <<'EOF'
\\input texinfo
@setfilename calc.info
@settitle Calc Manual

@node Top
@top Calc

Calc reads arithmetic from standard input and prints each result.

@menu
* Invoking::    Running calc.
@end menu

@node Invoking
@chapter Invoking calc

Type an expression such as @code{2 + 3} and press @key{RET}.

@bye
EOF
makeinfo calc.texi                  # writes calc.info (the name comes from @setfilename)
info -f ./calc.info                 # read it: n next node, p previous, q quits
makeinfo --html --no-split calc.texi   # writes calc.html, one web page
help2man -N -o tac.1 tac            # a man page built from 'tac --help' and 'tac --version'
man ./tac.1

# --- 6. Reading and tidying C -----------------------------------------
printf 'int main(){int x=1;if(x){return 0;}}\\n' > messy.c
indent -kr messy.c -o tidy.c        # K&R style; plain 'indent' uses the GNU style
cflow hello.c                       # who calls whom, as an indented tree
gtags                               # GNU Global: index this directory (GTAGS, GRTAGS, GPATH)
global -x yyparse                   # where is yyparse defined?
global -rx yyparse                  # where is it called?`,
    lang: "bash",
    walkthrough: [
      "**`sudo dnf install ...`**: on Fedora each tool is its own package. `info` (the reader) is separate from `texinfo` (the writer, `makeinfo`), and `glibc-langpack-es` installs the Spanish locale so `LANG=es_MX.UTF-8` works later.",
      "**`calc.y`** is a **grammar** for `bison`. The part between `%{` and `%}` is copied into the C output as it is. **`%token NUM`** declares a kind of word the scanner will hand over. **`%left '+' '-'`** then **`%left '*' '/'`** set **precedence**: the later line binds tighter, so `2 + 3 * 4` is `2 + (3 * 4)`. `%left` means `8 - 2 - 1` groups from the left.",
      "**The rules** after `%%` say what a valid input looks like: `input` is zero or more `line`s (`%empty` means 'nothing'), a `line` is a newline on its own (an empty line) or an `expr` followed by a newline, and an `expr` is a number, two expressions joined by an operator, or an expression in parentheses. The C code in braces runs when a rule matches: **`$$`** is the rule's value and **`$1`**, **`$3`** are the values of its parts.",
      "**`calc.l`** is a **scanner** for `flex`: each line is a regular expression and the C code to run when it matches. **`[0-9]+`** is a number, so it stores the value in `yylval` and returns `NUM`. Spaces and tabs are skipped. **`.|\\n`** (any other character, or a newline) is returned as itself, so `'+'` and `'\\n'` reach the grammar. **`%option noyywrap`** says there is only one input file.",
      "**`bison -d calc.y`** writes **`calc.tab.c`**, a C function `yyparse()` that follows your grammar, and with **`-d`** also **`calc.tab.h`**, which defines the token numbers the scanner needs. `yacc` is the older program bison replaces, and **`bison -y`** imitates it for old makefiles. (On Fedora the `yacc` command itself comes from a different package, `byacc`, the Berkeley version.)",
      "**`flex calc.l`** writes **`lex.yy.c`**, a C function `yylex()`. Every time the parser needs the next word it calls `yylex()`. `lex` is the older program flex replaces.",
      "**`gcc -o calc calc.tab.c lex.yy.c`** compiles both generated files into one program, and **`echo '2 + 3 * (4 - 1)' | ./calc`** prints `= 11`. Type `1 +` and it prints `error: syntax error`: the grammar knows that line is incomplete.",
      "**`gperf keywords.gperf > keywords.c`**: the file lists words between two `%%` lines. gperf writes C with a function **`in_word_set(str, len)`** that answers 'is this one of my words?' with a single table lookup and no collisions. Compilers use it for their keyword lists.",
      "**`hello.c`** is ready for translation: every message is wrapped in **`_()`**, a short name for `gettext()`. **`setlocale(LC_ALL, \"\")`** reads the user's language settings, **`bindtextdomain`** says where the translations live, and **`textdomain`** picks this program's catalog.",
      "**`xgettext -k_ -o hello.pot hello.c`** scans the source for calls to `_` (**`-k_`** names the keyword) and writes **`hello.pot`**, a template: every `msgid` (original text) with an empty `msgstr`, plus the file and line it came from.",
      "**`msginit -i hello.pot -l es_MX.UTF-8 -o es.po --no-translator`** starts a Spanish translation file from the template. It fills in the header (`Language: es_MX`, `charset=UTF-8`, plural rules). **`--no-translator`** skips asking for your email address.",
      "**The `sed -i` line** fills the empty `msgstr` under our `msgid`, the job a translator does in a text editor or a tool such as Poedit. **`n`** moves to the next line (the `msgstr`) and **`s/.*/.../`** replaces it.",
      "**`msgfmt -o locale/es/LC_MESSAGES/hello.mo es.po`** compiles the text `.po` into a binary **`.mo`** catalog. The path matters: `<dir from bindtextdomain>/<language>/LC_MESSAGES/<domain>.mo`.",
      "**`LANG=es_MX.UTF-8 ./hello`** sets the locale for one command, and the program prints `¡Hola, mundo!`. **`LANGUAGE=es:fr`** can list fallback languages in order, but gettext reads it only when the locale is not `C`.",
      "**`msgmerge -U es.po hello.pot`**: when the source changes, run `xgettext` again, then `msgmerge` updates `es.po` in place (`-U`). A translation whose original text changed a little is kept but marked **`#, fuzzy`** for a translator to check, and when anything changed the old file is saved as `es.po~`.",
      "**`calc.texi`** is a Texinfo source. Every line starting with `@` is a command: **`@node`** starts a node (a page you can jump to), **`@chapter`** a numbered chapter, **`@menu`** links to child nodes, **`@code{}`** and **`@key{}`** mark up text. GNU writes its own manuals in Texinfo.",
      "**`makeinfo calc.texi`** builds **`calc.info`** and **`info -f ./calc.info`** opens it in the Info reader (`n`/`p` next and previous node, `u` up, Enter follows a menu link, `q` quits). **`makeinfo --html --no-split`** builds one HTML page instead; `--plaintext` gives plain text, and `texi2pdf` (Fedora package `texinfo-tex`, which pulls in TeX) gives a PDF, all from the same source. `texi2any` is makeinfo's other name.",
      "**`help2man -N -o tac.1 tac`** runs `tac --help` and `tac --version` and turns their output into a man page. **`-N`** leaves out the 'see the full Info manual' paragraph. **`man ./tac.1`** shows it: with a `/` in the name, `man` reads that file instead of searching.",
      "**`indent -kr messy.c -o tidy.c`** reformats C code. **`-kr`** is Kernighan & Ritchie style (4-space indents, braces on the same line); with no style option `indent` uses the GNU style (2-space indents, braces on their own line). **`-o`** writes a new file; without it indent rewrites the input and keeps a backup ending in `~`.",
      "**`cflow hello.c`** prints a call tree: `main()` and, indented under it, `setlocale()`, `bindtextdomain()`, `textdomain()` and `printf()`. On a big program it shows you the shape before you read a line.",
      "**`gtags`** indexes every source file under the current directory into three small databases. **`global -x yyparse`** prints where `yyparse` is defined (name, line, file, the line itself) and **`global -rx yyparse`** where it is used. Editors such as Emacs and Vim can jump through the same index.",
      "**GNU idutils** does a similar job for any text: **`mkid`** builds an `ID` file and **`lid yyparse`** lists the files that contain the word. Fedora's repositories don't include it, so you build it from the GNU source if you want it.",
    ],
    exercise:
      "Extend the calculator in `~/calc`:\n" +
      "  1. Add a `%` (remainder) operator: put it on the `%left '*' '/'` line and add a rule\n" +
      "     `expr '%' expr { $$ = $1 % $3; }`. Rebuild with bison, flex and gcc, then\n" +
      "     check `echo '17 % 5' | ./calc` prints `= 2`.\n" +
      "  2. Add a second message to `hello.c`, run `xgettext` and `msgmerge -U es.po hello.pot`,\n" +
      "     translate the new `msgstr`, then `msgfmt` again and run `LANG=es_MX.UTF-8 ./hello`.\n" +
      "  3. Add an `@node Examples` chapter to `calc.texi` (and a line for it in the `@menu`),\n" +
      "     rebuild with `makeinfo`, and move between the nodes in `info -f ./calc.info`.\n" +
      "  4. Run `cflow calc.tab.c lex.yy.c | head -n 20` and find `yylex` in the tree.",
    drills: [
      "Swap the two `%left` lines in `calc.y`, rebuild, and run `echo '2 + 3 * 4' | ./calc`. Explain the new answer.",
      "Run `bison -d -Wcounterexamples calc.y` after deleting both `%left` lines and read the conflict warnings: precedence is what removed them.",
      "Open `hello.pot` in `less` and find the `#: hello.c:11` comment. What does it tell a translator?",
      "Change one word of the message in `hello.c`, run `xgettext` and `msgmerge -U` again, then `msgfmt --statistics -o /dev/null es.po`. Why does it now say `1 fuzzy translation`?",
      "Run `makeinfo --plaintext calc.texi` and compare it with `calc.info`: same text, no navigation.",
      "Format `messy.c` with `indent` (GNU style) and with `indent -kr`, then compare the two with `diff`.",
      "Run `help2man -N ls | head -n 20` and match each `.SH` section with a part of `ls --help`.",
    ],
    note:
      "When a translation doesn't show up, check three things in order. First, the locale must " +
      "exist: `locale -a` lists what's installed, and if `es_MX.utf8` is missing, " +
      "`setlocale()` falls back to `C` and gettext stops translating (on Fedora, install " +
      "`glibc-langpack-es`). Second, `LANGUAGE` is ignored while the locale is `C` or `C.UTF-8` (common in " +
      "containers), so there `LANGUAGE=es ./hello` alone prints English; with a real locale such as " +
      "`LANG=en_US.UTF-8` it prints Spanish. Third, `msgfmt` leaves `#, fuzzy` entries " +
      "out of the `.mo` file, so after a `msgmerge` the changed strings stay in English until " +
      "someone checks them and removes the `fuzzy` mark.",
  };

  /* ===================================================================
     STAGE 7 — Compare & patch
     =================================================================== */
  const stage19 = {
    n: 7,
    title: "Compare & patch",
    tag: "what changed, and how to send it",
    time: "1–2 days",
    payoff:
      "`diff` tells you exactly which lines changed between two files or two whole directory " +
      "trees, and `patch` replays those changes somewhere else, even on a copy that has " +
      "drifted a little. Before Git, free software was shared this way, and it still is: " +
      "mailing lists, distribution packages and `git format-patch` all use the same unified " +
      "diff format. `diff3` merges two people's edits, `cmp` compares bytes, `wdiff` compares " +
      "words, and `locate` finds a file by name in a fraction of a second.",
    concepts: [
      "diff (normal)", "diff -u (unified)", "diff -c (context)", "diff -y / sdiff",
      "diff -r directories", "-w / -i / -b", "exit status 0/1/2", "cmp", "wdiff",
      "patch -p levels", "--dry-run", "patch -R", "offsets & fuzz", ".rej files",
      "diff3 -m", "locate & updatedb",
    ],
    code:
`# Fedora: sudo dnf install diffutils patch wdiff plocate
printf 'apple\\nbanana\\ncherry\\ndate\\n' > old.txt
printf 'apple\\nblueberry\\ncherry\\ndate\\nelderberry\\n' > new.txt

diff old.txt new.txt               # normal format: 2c2 (change), 4a5 (add)
diff -u old.txt new.txt            # unified format, the one patches use
diff -c old.txt new.txt            # context format, the older patch style
diff -y -W 40 old.txt new.txt      # side by side, 40 columns wide
sdiff -w 40 old.txt new.txt        # the same view; sdiff -o out.txt merges interactively
diff -q old.txt new.txt; echo $?   # only "Files old.txt and new.txt differ", status 1
cmp old.txt new.txt                # old.txt new.txt differ: char 8, line 2
wdiff old.txt new.txt              # word by word: [-banana-] {+blueberry+}

# Make a patch, rehearse it, apply it, undo it
diff -u old.txt new.txt > fruit.patch
cp old.txt work.txt
patch --dry-run work.txt < fruit.patch   # "checking file work.txt": nothing is written
patch work.txt < fruit.patch             # "patching file work.txt"
patch -R work.txt < fruit.patch          # reverse: work.txt is the old version again

# Whole trees: -r recurse into directories, -N treat missing files as empty
mkdir -p v1/src v2/src
printf 'version 1\\n' > v1/README;  printf 'version 2\\n' > v2/README
printf 'int x;\\n' > v1/src/a.c;    printf 'int x;\\nint y;\\n' > v2/src/a.c
printf 'see README\\n' > v2/NEWS
diff -ruN v1 v2 > release.patch
(cd v1 && patch -p1 < ../release.patch)  # -p1 drops the first path part (v1/, v2/)
diff -r v1 v2 && echo identical

# Three-way merge: two people edited copies of the same file
printf 'one\\ntwo\\nthree\\nfour\\nfive\\n' > base.txt
printf 'one\\nTWO\\nthree\\nfour\\nfive (mine)\\n' > mine.txt
printf 'one\\ntwo\\nthree\\nfour\\nfive (theirs)\\n' > theirs.txt
diff3 -m mine.txt base.txt theirs.txt > merged.txt; echo $?   # 1: one conflict left
cat merged.txt

# Find files by name, from a prebuilt database
sudo updatedb                      # usually run for you once a day
locate -i readme | head -n 5`,
    lang: "bash",
    walkthrough: [
      "**`sudo dnf install diffutils patch wdiff plocate`**: `diff`, `diff3`, `sdiff` and `cmp` are all in **diffutils**; `patch` and `wdiff` are separate GNU packages. Fedora's `locate` comes from **plocate**, a faster locate that is not part of GNU; its basic commands are the same as GNU findutils' `locate`.",
      "**The two `printf` lines** make two small files. Line 2 changes (`banana` becomes `blueberry`) and a line is added at the end.",
      "**`diff old.txt new.txt`** prints the **normal** format: `2c2` means 'line 2 of the first file **c**hanges into line 2 of the second', then `< banana`, `---`, `> blueberry`. `4a5` means 'after line 4, **a**dd line 5'. A `d` would mean delete. It's an exact recipe, but with no surrounding lines it only works on an identical file.",
      "**`diff -u`** prints the **unified** format. `---`/`+++` name the files, and **`@@ -1,4 +1,5 @@`** starts a **hunk**: 4 lines from line 1 of the old file become 5 lines from line 1 of the new one. A space starts an unchanged **context** line, `-` a removed line and `+` an added one. Up to 3 lines of context (`-U N` changes it) let `patch` find the right place even if the target file has moved around.",
      "**`diff -c`** is the older **context** format: the old lines under `*** 1,4 ****`, the new ones under `--- 1,5 ----`, with `!` for changed lines, `-` removed and `+` added. `patch` reads it too; you'll still see it in old projects.",
      "**`diff -y -W 40`** shows the files side by side, 40 columns wide: `|` marks a changed line, `<` a line only on the left, `>` a line only on the right. **`sdiff`** prints the same view, but careful: its width option is **`-w`**, because in sdiff `-W` means 'ignore all white space'. `sdiff -o out.txt a b` stops at each difference and asks which side to keep.",
      "**`diff -q`** only says whether the files differ. **Exit status**: `0` same, `1` different, `2` trouble (a file is missing). Scripts test it: `if diff -q a b >/dev/null; then ...`. Other useful switches: **`-w`** ignores all white space, **`-b`** ignores changes in the amount of white space, **`-i`** ignores case.",
      "**`cmp old.txt new.txt`** compares **bytes**, not lines, and stops at the first difference: `differ: char 8, line 2`. It's the tool for binary files such as images; `cmp -l` lists every differing byte: its position, then the two values in octal.",
      "**`wdiff old.txt new.txt`** compares **words**: deleted words appear as `[-banana-]` and inserted ones as `{+blueberry+}`. It's best for prose, where one changed word would otherwise mark a whole long line as changed.",
      "**`diff -u old.txt new.txt > fruit.patch`** saves the unified diff as a **patch file** you can email, attach to a bug report or keep with a package.",
      "**`patch --dry-run work.txt < fruit.patch`** reads the patch from standard input and reports what it **would** do (`checking file work.txt`) without changing anything. Rehearse every patch that you didn't write yourself.",
      "**`patch work.txt < fruit.patch`** applies it. If the lines have moved, patch searches nearby and says `Hunk #1 succeeded at 9 (offset 2 lines).` If some context lines no longer match, it may ignore up to 2 of them at each end of the hunk: `with fuzz 2` (check those hunks yourself). If a hunk can't be placed, patch saves it in **`work.txt.rej`** and you apply it by hand. Applying the same patch twice gets `Reversed (or previously applied) patch detected!`",
      "**`patch -R`** applies the patch **in reverse**, turning every `+` into `-` and the other way round. It's the undo button for a patch.",
      "**The `mkdir` and `printf` lines** build two versions of a tiny project tree: a README that changed, a C file that gained a line, and a new `NEWS` file.",
      "**`diff -ruN v1 v2 > release.patch`**: **`-r`** recurses into subdirectories, **`-N`** treats a file missing on one side as empty (so the patch can create `NEWS`), and **`-u`** is the unified format. This is how a release or a fix for a source tree is published.",
      "**`(cd v1 && patch -p1 < ../release.patch)`**: inside the patch the paths are `v1/README` and `v2/README`. **`-p1`** strips one leading directory from them, leaving `README` and `src/a.c`, which exist in the current directory. With `-p0` patch would look for `v1/README` or `v2/README` inside `v1` and find neither. Patches made by Git use `a/` and `b/` prefixes, which is why `patch -p1` is the usual command. The parentheses run the `cd` in a subshell, so you're back where you started afterwards.",
      "**`diff -r v1 v2 && echo identical`**: no output and exit status 0, so the trees now match.",
      "**`diff3 -m mine.txt base.txt theirs.txt`** merges two sets of edits made to the same **base**. Note the order: your file, the common ancestor, their file. The `TWO` edit and the `five` edits are compared separately: `TWO` (only you changed it) merges cleanly, but both of you changed line 5, so that becomes a **conflict** between `<<<<<<< mine.txt`, `||||||| base.txt`, `=======` and `>>>>>>> theirs.txt` lines. Exit status 1 means conflicts remain; you edit `merged.txt` by hand and delete the markers. Git's conflict markers come from this format.",
      "**`sudo updatedb`** walks the whole filesystem once and stores every path in a database; a systemd timer usually runs it daily. **`locate -i readme`** then searches that database, not the disk, so it answers instantly, but it can't see files created since the last update. GNU findutils' own `updatedb` can index a single folder into your own database (`updatedb --localpaths=$HOME --output=$HOME/my.db`, then `locate -d $HOME/my.db name`); plocate's `updatedb` uses `-U DIR -o FILE` for the same thing.",
    ],
    exercise:
      "Practice the full patch workflow on a small tree:\n" +
      "  1. Copy a directory: `cp -r ~/calc calc-orig` (or any folder with a few text files).\n" +
      "  2. Edit two files inside `calc/` and delete one line from a third.\n" +
      "  3. Make a patch: `diff -ruN calc-orig calc > my.patch` and read it with `less`.\n" +
      "  4. Make a fresh copy `cp -r calc-orig test`, then `cd test && patch -p1 --dry-run < ../my.patch`.\n" +
      "     When the rehearsal is clean, run it for real and check with `diff -r ../calc .`.\n" +
      "  5. Undo it with `patch -p1 -R < ../my.patch` and confirm `diff -r ../calc-orig .` prints nothing.\n" +
      "  6. Insert two lines at the top of one file in `test/` and apply again: read the offset message.",
    drills: [
      "Read `diff old.txt new.txt` aloud as instructions: what do `2c2` and `4a5` tell you to do?",
      "Run `diff -u -U 1 old.txt new.txt` and `diff -u -U 0 old.txt new.txt`. What happens to the `@@` lines?",
      "Run `diff old.txt old.txt; echo $?` and then `diff old.txt nope.txt; echo $?`. Name the three exit statuses.",
      "Apply `fruit.patch` to `work.txt` twice in a row. Read the message, then check `work.txt.rej`.",
      "Copy `old.txt` to `work.txt`, change `cherry` to `CHERRY`, and apply `fruit.patch`. Why does the hunk FAIL instead of applying with fuzz? (Fuzz only ignores context lines at the ends of a hunk, and `cherry` sits between two changes.)",
      "Create `a.txt` with two spaces between words and `b.txt` with one, then compare `diff a.txt b.txt` with `diff -b a.txt b.txt` and `diff -w a.txt b.txt`.",
      "Fix `merged.txt` by hand: keep one version of line 5, delete the four marker lines, and confirm with `grep -c '^<<<<<<<' merged.txt`.",
      "Run `locate -c bin/ls` (count matches), then create a new file and check that `locate` can't find it until `updatedb` runs again.",
    ],
    note:
      "Two things catch people out. First, `diff` returns **1** when files differ, and scripts " +
      "running with `set -e` treat that as a failure and stop: write `diff a b || true`, or " +
      "test the status yourself. Second, the `-p` number depends on where you run `patch`: " +
      "look at a `+++` line in the patch (for example `+++ b/src/main.c`), count how many " +
      "leading directories must go for the path to exist from where you are, and use that " +
      "number. Always try `--dry-run` first, because a half-applied patch with rejects " +
      "leaves you to sort out `.rej` and `.orig` files by hand.",
  };

  C.stages.push(stage18, stage19);

  /* ===================================================================
     Helpers shared by the labs
     =================================================================== */
  const esc = (s) => String(s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const fmt = (s) => esc(s)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>");
  let uid = 0;
  const nextId = (p) => "g18-" + p + "-" + (++uid);

  function splitLines(t) {
    if (t === "") return [];
    const a = String(t).replace(/\r\n?/g, "\n").split("\n");
    if (a[a.length - 1] === "") a.pop();
    return a;
  }

  /* ---- Myers O(ND) diff: returns the matched [i, j] pairs ------------- */
  function myersPairs(a, b) {
    const n = a.length, m = b.length;
    if (!n || !m) return [];
    const max = n + m, off = max;
    const v = new Int32Array(2 * max + 2);
    const trace = [];
    outer:
    for (let d = 0; d <= max; d++) {
      trace.push(v.slice());
      for (let k = -d; k <= d; k += 2) {
        let x = (k === -d || (k !== d && v[off + k - 1] < v[off + k + 1]))
          ? v[off + k + 1] : v[off + k - 1] + 1;
        let y = x - k;
        while (x < n && y < m && a[x] === b[y]) { x++; y++; }
        v[off + k] = x;
        if (x >= n && y >= m) break outer;
      }
    }
    const pairs = [];
    let x = n, y = m;
    for (let d = trace.length - 1; d >= 0 && (x > 0 || y > 0); d--) {
      const vv = trace[d], k = x - y;
      const prevK = (k === -d || (k !== d && vv[off + k - 1] < vv[off + k + 1])) ? k + 1 : k - 1;
      const prevX = vv[off + prevK], prevY = prevX - prevK;
      while (x > prevX && y > prevY) { x--; y--; pairs.push([x, y]); }
      x = prevX; y = prevY;
    }
    return pairs.reverse();
  }

  /* GNU diff's shift_boundaries() (analyze.c): slide each run of changed
     lines so that runs merge where they can and line up with changes in the
     other file. This makes most ties come out the way GNU diff prints them (GNU's own
     search is not plain Myers, so a rare tie can still differ: both are minimal).
     ch[] arrays carry a zero sentinel at each end (index 0 and n + 1). */
  function shiftBoundaries(eqs, chs, lens) {
    for (let f = 0; f < 2; f++) {
      const ch = chs[f], oc = chs[1 - f], eq = eqs[f], iEnd = lens[f];
      const C_ = (k) => ch[k + 1], O_ = (k) => oc[k + 1];
      const set = (k, v) => { ch[k + 1] = v; };
      let i = 0, j = 0;
      for (;;) {
        while (i < iEnd && !C_(i)) { while (O_(j++)) { /* skip */ } i++; }
        if (i === iEnd) break;
        let start = i, runlength, corresponding;
        while (C_(++i)) { /* end of run */ }
        while (O_(j)) j++;
        do {
          runlength = i - start;
          while (start && eq[start - 1] === eq[i - 1]) {
            set(--start, 1); set(--i, 0);
            while (C_(start - 1)) start--;
            while (O_(--j)) { /* back */ }
          }
          corresponding = O_(j - 1) ? i : iEnd;
          while (i !== iEnd && eq[start] === eq[i]) {
            set(start++, 0); set(i++, 1);
            while (C_(i)) i++;
            while (O_(++j)) corresponding = i;
          }
        } while (runlength !== i - start);
        while (corresponding < i) {
          set(--start, 1); set(--i, 0);
          while (O_(--j)) { /* back */ }
        }
      }
    }
  }

  /* change blocks {a0,a1,b0,b1} (half-open, 0-based) between line arrays */
  /* horizon: how many lines of the identical prefix and suffix stay in the
     comparison (GNU diff keeps as many as the context: 0 for the normal and
     side-by-side formats, 3 for -u and -c; diff3 asks for 100). */
  function diffBlocks(A, B, key, horizon) {
    const k = key || ((s) => s);
    const hor = horizon || 0;
    const a = A.map(k), b = B.map(k);
    const n = a.length, m = b.length;
    let pre = 0;
    while (pre < n && pre < m && A[pre] === B[pre]) pre++;
    pre = Math.max(0, pre - hor);
    let suf = 0;
    while (suf < n - pre && suf < m - pre && A[n - 1 - suf] === B[m - 1 - suf]) suf++;
    suf = Math.max(0, suf - hor);
    const pairs = myersPairs(a.slice(pre, n - suf), b.slice(pre, m - suf));
    const ca = new Uint8Array(n + 2), cb = new Uint8Array(m + 2);
    for (let x = pre; x < n - suf; x++) ca[x + 1] = 1;
    for (let y = pre; y < m - suf; y++) cb[y + 1] = 1;
    pairs.forEach(([x, y]) => { ca[x + pre + 1] = 0; cb[y + pre + 1] = 0; });
    shiftBoundaries([a, b], [ca, cb], [n - suf, m - suf]);   // the trimmed suffix is not buffered
    const blocks = [];
    let x = 0, y = 0;
    while (x < n || y < m) {
      if (x < n && y < m && !ca[x + 1] && !cb[y + 1]) { x++; y++; continue; }
      const a0 = x, b0 = y;
      while (x < n && ca[x + 1]) x++;
      while (y < m && cb[y + 1]) y++;
      if (x === a0 && y === b0) { x++; y++; continue; }   // safety: never loop forever
      blocks.push({ a0, a1: x, b0, b1: y });
    }
    return blocks;
  }

  function keyFor(o) {
    return (s) => {
      let k = s;
      if (o.i) k = k.toLowerCase();
      if (o.w) k = k.replace(/\s+/g, "");
      else if (o.b) k = k.replace(/[ \t]+/g, " ").replace(/ $/, "");
      return k;
    };
  }

  const TS_U = "2026-12-16 09:00:00.000000000 +0000";
  const TS_C = "Wed Dec 16 09:00:00 2026";
  const CTX = 3;

  function groupBlocks(blocks, ctx) {
    const groups = [];
    blocks.forEach((bk) => {
      const g = groups[groups.length - 1];
      if (g && bk.a0 - g[g.length - 1].a1 <= 2 * ctx) g.push(bk);
      else groups.push([bk]);
    });
    return groups;
  }

  /* hunks for unified/context output and for patching */
  function makeHunks(A, B, blocks, ctx) {
    return groupBlocks(blocks, ctx).map((g) => {
      const first = g[0], last = g[g.length - 1];
      const o0 = Math.max(0, first.a0 - ctx), o1 = Math.min(A.length, last.a1 + ctx);
      const n0 = first.b0 - (first.a0 - o0), n1 = last.b1 + (o1 - last.a1);
      const lines = [];
      let i = o0;
      g.forEach((bk) => {
        while (i < bk.a0) lines.push({ t: " ", s: A[i++] });
        for (let x = bk.a0; x < bk.a1; x++) lines.push({ t: "-", s: A[x] });
        for (let y = bk.b0; y < bk.b1; y++) lines.push({ t: "+", s: B[y] });
        i = bk.a1;
      });
      while (i < o1) lines.push({ t: " ", s: A[i++] });
      return { o0, ol: o1 - o0, n0, nl: n1 - n0, lines, blocks: g };
    });
  }

  const rngU = (s0, len) => (len === 1 ? String(s0 + 1) : (len === 0 ? s0 : s0 + 1) + "," + len);
  const rngC = (s0, len) => (len === 0 ? String(s0) : len === 1 ? String(s0 + 1) : (s0 + 1) + "," + (s0 + len));
  const rngN = (s, e) => (e - s === 1 ? String(s + 1) : (s + 1) + "," + e);
  const hunkHeader = (h) => "@@ -" + rngU(h.o0, h.ol) + " +" + rngU(h.n0, h.nl) + " @@";

  /* output: [{t, s}] where t is hdr | hunk | ctx | del | add | chg | sep */
  function renderNormal(A, B, blocks) {
    const out = [];
    blocks.forEach((bk) => {
      let head;
      if (bk.a0 === bk.a1) head = bk.a0 + "a" + rngN(bk.b0, bk.b1);
      else if (bk.b0 === bk.b1) head = rngN(bk.a0, bk.a1) + "d" + bk.b0;
      else head = rngN(bk.a0, bk.a1) + "c" + rngN(bk.b0, bk.b1);
      out.push({ t: "hunk", s: head });
      for (let x = bk.a0; x < bk.a1; x++) out.push({ t: "del", s: "< " + A[x] });
      if (bk.a1 > bk.a0 && bk.b1 > bk.b0) out.push({ t: "sep", s: "---" });
      for (let y = bk.b0; y < bk.b1; y++) out.push({ t: "add", s: "> " + B[y] });
    });
    return out;
  }

  function renderUnified(hunks, names) {
    if (!hunks.length) return [];
    const out = [
      { t: "hdr", s: "--- " + names[0] + "\t" + TS_U },
      { t: "hdr", s: "+++ " + names[1] + "\t" + TS_U },
    ];
    hunks.forEach((h) => {
      out.push({ t: "hunk", s: hunkHeader(h) });
      h.lines.forEach((l) => out.push({ t: l.t === " " ? "ctx" : l.t === "-" ? "del" : "add", s: l.t + l.s }));
    });
    return out;
  }

  function renderContext(A, B, hunks, names) {
    if (!hunks.length) return [];
    const out = [
      { t: "hdr", s: "*** " + names[0] + "\t" + TS_C },
      { t: "hdr", s: "--- " + names[1] + "\t" + TS_C },
    ];
    hunks.forEach((h) => {
      out.push({ t: "sep", s: "***************" });
      const oldMark = new Map(), newMark = new Map();
      h.blocks.forEach((bk) => {
        const both = bk.a1 > bk.a0 && bk.b1 > bk.b0;
        for (let x = bk.a0; x < bk.a1; x++) oldMark.set(x, both ? "!" : "-");
        for (let y = bk.b0; y < bk.b1; y++) newMark.set(y, both ? "!" : "+");
      });
      out.push({ t: "hunk", s: "*** " + rngC(h.o0, h.ol) + " ****" });
      if (oldMark.size) for (let x = h.o0; x < h.o0 + h.ol; x++) {
        const m = oldMark.get(x) || " ";
        out.push({ t: m === " " ? "ctx" : m === "!" ? "chg" : "del", s: m + " " + A[x] });
      }
      out.push({ t: "hunk", s: "--- " + rngC(h.n0, h.nl) + " ----" });
      if (newMark.size) for (let y = h.n0; y < h.n0 + h.nl; y++) {
        const m = newMark.get(y) || " ";
        out.push({ t: m === " " ? "ctx" : m === "!" ? "chg" : "add", s: m + " " + B[y] });
      }
    });
    return out;
  }

  /* side by side rows: {l, r, m} with m one of " ", "|", "<", ">" */
  function sideRows(A, B, blocks) {
    const rows = [];
    let x = 0, y = 0;
    const common = (toX) => { while (x < toX) rows.push({ l: A[x++], r: B[y++], m: " " }); };
    blocks.forEach((bk) => {
      common(bk.a0);
      const d = bk.a1 - bk.a0, ins = bk.b1 - bk.b0, pair = Math.min(d, ins);
      for (let i = 0; i < pair; i++) rows.push({ l: A[bk.a0 + i], r: B[bk.b0 + i], m: "|" });
      for (let i = pair; i < d; i++) rows.push({ l: A[bk.a0 + i], r: "", m: "<" });
      for (let i = pair; i < ins; i++) rows.push({ l: "", r: B[bk.b0 + i], m: ">" });
      x = bk.a1; y = bk.b1;
    });
    common(A.length);
    return rows;
  }

  /* ---- GNU patch, applied to an array of lines --------------------------
     A port of patch 2.8's locate_hunk(): try the expected spot, then step
     outward (+1, -1, +2, -2 ...); hunks with less context at one end are
     anchored to the start or end of the file; fuzz drops context lines from
     both ends, up to -F (default 2). The first hunk is also tried reversed,
     which is how patch notices a patch that is already applied. */
  function plural(n, w) { return n + " " + w + (n === 1 ? "" : "s"); }

  function prepHunk(h, rev) {
    const lines = rev
      ? h.lines.map((l) => ({ t: l.t === "-" ? "+" : l.t === "+" ? "-" : " ", s: l.s }))
      : h.lines;
    const oldL = lines.filter((l) => l.t !== "+").map((l) => l.s);
    const newL = lines.filter((l) => l.t !== "-").map((l) => l.s);
    let pre = 0; while (pre < lines.length && lines[pre].t === " ") pre++;
    let suf = 0; while (suf < lines.length - pre && lines[lines.length - 1 - suf].t === " ") suf++;
    const o0 = rev ? h.n0 : h.o0, ol = rev ? h.nl : h.ol;
    const n0 = rev ? h.o0 : h.n0, nl = rev ? h.ol : h.nl;
    return { lines, oldL, newL, pre, suf, o0, ol, n0, nl, first: o0 + 1 };
  }

  function applyPatch(input, hunks, opt) {
    const maxFuzz = opt.fuzz == null ? 2 : opt.fuzz;
    const file = opt.file || "work.txt";
    const reverse = !!opt.reverse;
    const msgs = [(opt.dry ? "checking file " : "patching file ") + file];
    const nIn = input.length;
    let inOffset = 0, outOffset = 0, lastFrozen = 0, failed = 0, skipRest = false;
    const out = [], marks = [], rejects = [];

    const match = (p, base, offset, pf, sf) => {
      const patLines = p.oldL.length - Math.max(0, sf);
      for (let pl = 1 + pf; pl <= patLines; pl++) {
        const ln = pl - 1 + base + offset;           // 1-based input line
        if (ln < 1 || ln > nIn || input[ln - 1] !== p.oldL[pl - 1]) return false;
      }
      return true;
    };
    const locate = (p, fuzz) => {
      const firstGuess = p.first + inOffset;
      const patLines = p.oldL.length;
      const context = Math.max(p.pre, p.suf);
      let pf = fuzz + p.pre - context;
      const sf = fuzz + p.suf - context;
      const maxWhere = nIn - (patLines - sf) + 1;
      const minWhere = lastFrozen + 1;
      const maxPos = maxWhere - firstGuess;
      let maxNeg = firstGuess - minWhere;
      const maxOff = Math.max(maxPos, maxNeg);
      if (firstGuess <= maxNeg) maxNeg = firstGuess - 1;
      if (pf < 0 && p.first <= 1) {                  // can only match the start of the file
        if (sf < 0 && (patLines !== nIn || p.pre < lastFrozen)) return { where: 0 };
        const off = 1 - firstGuess;
        if (lastFrozen <= p.pre && off <= maxPos && match(p, firstGuess, off, 0, sf)) {
          return { where: firstGuess + off, pf: 0, sf: Math.max(0, sf) };
        }
        return { where: 0 };
      } else if (pf < 0) pf = 0;
      if (sf < 0) {                                  // can only match the end of the file
        const off = firstGuess - (nIn - patLines + 1);
        if (off <= maxNeg && match(p, firstGuess, -off, pf, 0)) return { where: firstGuess - off, pf, sf: 0 };
        return { where: 0 };
      }
      const minOff = maxPos < 0 ? firstGuess - maxWhere : maxNeg < 0 ? firstGuess - minWhere : 0;
      for (let off = minOff; off <= maxOff; off++) {
        if (off <= maxPos && match(p, firstGuess, off, pf, sf)) return { where: firstGuess + off, pf, sf };
        if (off <= maxNeg && match(p, firstGuess, -off, pf, sf)) return { where: firstGuess - off, pf, sf };
      }
      return { where: 0 };
    };

    // a patch that deletes a whole file, applied to a file that is already empty
    if (!nIn && hunks.length === 1) {
      const p = prepHunk(hunks[0], reverse);
      if (p.n0 === 0 && p.nl === 0 && p.ol > 0) {
        return { msgs: ["The next patch would empty out the file " + file + ",",
                        "which is already empty!  Assume -R? [n] ", "Apply anyway? [n] ", "Skipping patch.",
                        "1 out of 1 hunk ignored"],
                 result: [], marks: [], rejects: [], failed: 1, status: 1, reversed: true };
      }
    }

    hunks.forEach((h, idx) => {
      const p = prepHunk(h, reverse);
      const hunkNo = idx + 1;
      const myMax = Math.min(maxFuzz, Math.max(p.pre, p.suf));
      let loc = { where: 0 }, fuzz = 0;
      if (!skipRest) {
        let incr;
        do {
          incr = 1;
          loc = locate(p, fuzz);
          if (idx === 0 && !loc.where) {
            const back = locate(prepHunk(h, !reverse), fuzz);
            if (back.where) {
              // what patch prints when it cannot ask (input is the patch itself)
              msgs.push(reverse ? "Unreversed patch detected!  Ignore -R? [n] "
                                : "Reversed (or previously applied) patch detected!  Assume -R? [n] ");
              msgs.push("Apply anyway? [n] ");
              msgs.push("Skipping patch.");
              skipRest = true; incr = 0;
            }
          }
        } while (!skipRest && !loc.where && (fuzz += incr) <= myMax);
      }
      if (skipRest || !loc.where) {
        failed++;
        rejects.push({ p, net: outOffset });
        if (!skipRest) msgs.push("Hunk #" + hunkNo + " FAILED at " + (p.first + outOffset) + ".");
        return;
      }
      const where = loc.where;
      const offset = where - p.first;
      inOffset = offset;
      if (fuzz || offset) {
        msgs.push("Hunk #" + hunkNo + " succeeded at " + (where + outOffset) +
          (fuzz ? " with fuzz " + fuzz : "") +
          (offset ? " (offset " + offset + " line" + (offset === 1 ? "" : "s") + ")" : "") + ".");
      }
      // copy untouched lines, then walk the hunk: context comes from the input
      while (lastFrozen < where - 1) { out.push(input[lastFrozen]); marks.push(false); lastFrozen++; }
      let ln = where - 1;
      p.lines.forEach((l) => {
        if (l.t === "+") { out.push(l.s); marks.push(true); return; }
        if (l.t === " " && ln < nIn) { out.push(input[ln]); marks.push(false); }
        ln++;
      });
      lastFrozen = Math.min(nIn, where - 1 + p.oldL.length);
      outOffset += p.newL.length - p.oldL.length;
    });
    while (lastFrozen < nIn) { out.push(input[lastFrozen]); marks.push(false); lastFrozen++; }
    if (failed) {
      msgs.push(failed + " out of " + plural(hunks.length, "hunk") + " " + (skipRest ? "ignored" : "FAILED") +
        (opt.dry ? "" : " -- saving rejects to file " + file + ".rej"));
    }
    return { msgs, result: skipRest ? input.slice() : out, marks: skipRest ? input.map(() => false) : marks,
             rejects, failed, status: failed ? 1 : 0, reversed: skipRest };
  }

  /* ---- diff3 -m ----------------------------------------------------- */
  function merge3(base, mine, theirs, names) {
    const side = (other, who) => diffBlocks(base, other, null, 100).map((b) => ({
      s: b.a0, e: b.a1, lines: other.slice(b.b0, b.b1), who }));
    const all = side(mine, "m").concat(side(theirs, "t")).sort((p, q) => p.s - q.s || p.e - q.e);
    const groups = [];
    all.forEach((h) => {
      const g = groups[groups.length - 1];
      if (g && h.s <= g.e) { g.hs.push(h); g.e = Math.max(g.e, h.e); }
      else groups.push({ s: h.s, e: h.e, hs: [h] });
    });
    const version = (S, E, hs) => {
      const out = [];
      let i = S;
      hs.forEach((h) => { while (i < h.s) out.push(base[i++]); h.lines.forEach((l) => out.push(l)); i = h.e; });
      while (i < E) out.push(base[i++]);
      return out;
    };
    const parts = [];  // {kind: "same"|"mine"|"theirs"|"conflict", lines | m,b,t}
    let i = 0;
    groups.forEach((g) => {
      if (i < g.s) parts.push({ kind: "same", lines: base.slice(i, g.s) });
      const hm = g.hs.filter((h) => h.who === "m"), ht = g.hs.filter((h) => h.who === "t");
      const b = base.slice(g.s, g.e);
      if (!ht.length) parts.push({ kind: "mine", lines: version(g.s, g.e, hm) });
      else if (!hm.length) parts.push({ kind: "theirs", lines: version(g.s, g.e, ht) });
      else {
        const m = version(g.s, g.e, hm), t = version(g.s, g.e, ht);
        parts.push({ kind: "conflict", m, b, t, same: m.join("\n") === t.join("\n") && m.length === t.length,
                     at: g.s + 1 });
      }
      i = g.e;
    });
    if (i < base.length) parts.push({ kind: "same", lines: base.slice(i) });
    return parts;
  }

  /* ===================================================================
     LAB 1 — diff & patch, live
     =================================================================== */
  const OLD_CONF = [
    "# demo service settings",
    "# read once at startup",
    "name     = demo",
    "host     = 127.0.0.1",
    "port     = 8080",
    "debug    = false",
    "",
    "# logging",
    "log_file = /var/log/demo.log",
    "log_level = info",
    "",
    "# workers",
    "workers  = 2",
    "timeout  = 30",
    "retries  = 3",
  ].join("\n");
  const NEW_CONF = OLD_CONF
    .replace("port     = 8080", "port     = 8081")
    .replace("workers  = 2", "workers  = 4")
    .replace("retries  = 3", "retries  = 3\nqueue    = 64");
  const MINE_CONF = OLD_CONF
    .replace("port     = 8080", "port     = 8081")
    .replace("log_level = info", "log_level = debug");
  const THEIRS_CONF = OLD_CONF
    .replace("port     = 8080", "port     = 9090")
    .replace("timeout  = 30", "timeout  = 60");

  const TARGETS = [
    { id: "same", label: "Same as old.txt",
      make: (o) => o },
    { id: "shift", label: "Lines added at the top",
      make: (o) => "# copied from the wiki\n# edit with care\n" + o },
    { id: "fuzz", label: "A context line edited",
      make: (o) => o.replace("# read once at startup", "# read at startup") },
    { id: "reject", label: "A changed line edited too",
      make: (o) => o.replace("workers  = 2", "workers  = 3") },
    { id: "applied", label: "Already patched",
      make: (o, n) => n },
  ];

  const diffLab = {
    at: 7,
    title: "diff & patch, live",
    blurb:
      "Edit either file and the diff updates as you type. Switch between the **normal**, " +
      "**unified** (`-u`), **context** (`-c`) and **side-by-side** (`-y`) formats, and ignore " +
      "white space (`-w`) or case (`-i`). Then apply the patch to `work.txt` after it has " +
      "drifted, and watch patch report offsets, fuzz and rejects. The **three-way merge** tab " +
      "runs `diff3 -m` on two people's edits.",
    mount(host) {
      const ids = { old: nextId("old"), neu: nextId("new"), work: nextId("work"),
                    base: nextId("base"), mine: nextId("mine"), theirs: nextId("theirs"),
                    tab1: nextId("tab"), tab2: nextId("tab"), p1: nextId("panel"), p2: nextId("panel"),
                    preset: nextId("preset"), fuzz: nextId("fuzz") };
      host.innerHTML = `
        <div class="viz g18-lab">
          <div class="g18-tabs" role="tablist" aria-label="Lab mode">
            <button type="button" class="g18-tab" role="tab" id="${ids.tab1}" aria-controls="${ids.p1}" aria-selected="true" data-mode="two">diff &amp; patch</button>
            <button type="button" class="g18-tab" role="tab" id="${ids.tab2}" aria-controls="${ids.p2}" aria-selected="false" tabindex="-1" data-mode="three">Three-way merge</button>
          </div>

          <div class="g18-panel" role="tabpanel" id="${ids.p1}" aria-labelledby="${ids.tab1}">
            <div class="g18-bar">
              <div class="g18-seg" role="group" aria-label="Output format">
                <button type="button" class="g18-opt" data-fmt="normal" aria-pressed="false">normal</button>
                <button type="button" class="g18-opt" data-fmt="u" aria-pressed="true">-u</button>
                <button type="button" class="g18-opt" data-fmt="c" aria-pressed="false">-c</button>
                <button type="button" class="g18-opt" data-fmt="y" aria-pressed="false">-y</button>
              </div>
              <div class="g18-seg" role="group" aria-label="Ignore options">
                <button type="button" class="g18-opt" data-flag="w" aria-pressed="false" title="ignore all white space">-w</button>
                <button type="button" class="g18-opt" data-flag="i" aria-pressed="false" title="ignore case">-i</button>
              </div>
              <button type="button" class="g18-btn g18-ghost" data-act="reset-files">Reset files</button>
            </div>

            <div class="g18-two">
              <div class="g18-file">
                <label class="g18-file-h" for="${ids.old}"><code>old.txt</code><span>the original</span></label>
                <textarea id="${ids.old}" class="g18-ta" rows="14" spellcheck="false" autocomplete="off" data-r="old"></textarea>
              </div>
              <div class="g18-file">
                <label class="g18-file-h" for="${ids.neu}"><code>new.txt</code><span>your edited copy</span></label>
                <textarea id="${ids.neu}" class="g18-ta" rows="14" spellcheck="false" autocomplete="off" data-r="new"></textarea>
              </div>
            </div>

            <div class="g18-cmd"><span class="g18-prompt" aria-hidden="true">$</span> <code data-r="cmd"></code><span class="g18-exit" data-r="exit"></span></div>
            <div class="g18-out" data-r="out" role="region" aria-label="diff output" tabindex="0"></div>
            <p class="g18-status" data-r="status" role="status" aria-live="polite"></p>

            <div class="g18-sec-h">Apply the patch to <code>work.txt</code><span>the <code>diff -u old.txt new.txt</code> output, saved as <code>new.patch</code></span></div>
            <div class="g18-bar">
              <label class="g18-sel">
                <span>work.txt is</span>
                <select id="${ids.preset}" data-r="preset">
                  ${TARGETS.map((t, i) => `<option value="${i}"${i === 1 ? " selected" : ""}>${esc(t.label)}</option>`).join("")}
                </select>
              </label>
              <label class="g18-sel">
                <span>max fuzz</span>
                <select id="${ids.fuzz}" data-r="fuzz">
                  <option value="0">-F 0</option><option value="1">-F 1</option><option value="2" selected>-F 2 (default)</option>
                </select>
              </label>
              <button type="button" class="g18-opt" data-r="rev" aria-pressed="false" title="apply in reverse">-R</button>
            </div>
            <div class="g18-two">
              <div class="g18-file">
                <label class="g18-file-h" for="${ids.work}"><code>work.txt</code><span>the file you patch (editable)</span></label>
                <textarea id="${ids.work}" class="g18-ta" rows="14" spellcheck="false" autocomplete="off" data-r="work"></textarea>
                <div class="g18-actions">
                  <button type="button" class="g18-btn" data-act="dry">patch --dry-run</button>
                  <button type="button" class="g18-btn g18-primary" data-act="apply">patch</button>
                </div>
              </div>
              <div class="g18-file">
                <div class="g18-file-h"><code data-r="res-name">after patch</code><span data-r="res-note">preview</span></div>
                <div class="g18-out g18-res" data-r="result" role="region" aria-label="work.txt after patching" tabindex="0"></div>
              </div>
            </div>
            <div class="g18-term" data-r="pterm" role="log" aria-live="polite" aria-label="patch messages"></div>
            <div data-r="rej"></div>
          </div>

          <div class="g18-panel" role="tabpanel" id="${ids.p2}" aria-labelledby="${ids.tab2}" hidden>
            <div class="g18-three">
              <div class="g18-file">
                <label class="g18-file-h" for="${ids.mine}"><code>mine.txt</code><span>your edits</span></label>
                <textarea id="${ids.mine}" class="g18-ta" rows="14" spellcheck="false" autocomplete="off" data-r="mine"></textarea>
              </div>
              <div class="g18-file">
                <label class="g18-file-h" for="${ids.base}"><code>base.txt</code><span>common ancestor</span></label>
                <textarea id="${ids.base}" class="g18-ta" rows="14" spellcheck="false" autocomplete="off" data-r="base"></textarea>
              </div>
              <div class="g18-file">
                <label class="g18-file-h" for="${ids.theirs}"><code>theirs.txt</code><span>their edits</span></label>
                <textarea id="${ids.theirs}" class="g18-ta" rows="14" spellcheck="false" autocomplete="off" data-r="theirs"></textarea>
              </div>
            </div>
            <div class="g18-bar">
              <button type="button" class="g18-btn g18-ghost" data-act="reset-three">Reset files</button>
            </div>
            <div class="g18-cmd"><span class="g18-prompt" aria-hidden="true">$</span> <code>diff3 -m mine.txt base.txt theirs.txt</code><span class="g18-exit" data-r="exit3"></span></div>
            <div class="g18-out" data-r="out3" role="region" aria-label="merged output" tabindex="0"></div>
            <p class="g18-status" data-r="status3" role="status" aria-live="polite"></p>
            <div class="g18-resolve" data-r="resolve"></div>
          </div>
        </div>`;

      const $ = (s) => host.querySelector(s);
      const R = (n) => $('[data-r="' + n + '"]');
      const st = { fmt: "u", w: false, i: false, rev: false, mode: "two", picks: {} };
      R("old").value = OLD_CONF;
      R("new").value = NEW_CONF;
      R("work").value = TARGETS[1].make(OLD_CONF, NEW_CONF);
      R("base").value = OLD_CONF;
      R("mine").value = MINE_CONF;
      R("theirs").value = THEIRS_CONF;

      const LINE_CLASS = { hdr: "g18-l-hdr", hunk: "g18-l-hunk", ctx: "g18-l-ctx", del: "g18-l-del",
                           add: "g18-l-add", chg: "g18-l-chg", sep: "g18-l-sep" };
      const linesHtml = (rows) => rows.map((r) =>
        `<span class="g18-l ${LINE_CLASS[r.t] || ""}">${esc(r.s) || " "}</span>`).join("");

      let cur = null; // last computed diff (for patching)

      function compute() {
        const A = splitLines(R("old").value), B = splitLines(R("new").value);
        const big = A.length + B.length > 4000;
        const key = keyFor({ w: st.w, i: st.i });
        const ctxFmt = st.fmt === "u" || st.fmt === "c";
        // GNU diff keeps CTX lines of the common ends in play only when it prints context
        const blocks = big ? [] : diffBlocks(A, B, key, ctxFmt ? CTX : 0);
        const hunks = ctxFmt ? makeHunks(A, B, blocks, CTX) : [];
        // the patch is always plain `diff -u old.txt new.txt > new.patch`
        const pBlocks = big ? [] : diffBlocks(A, B, null, CTX);
        cur = { A, B, blocks, hunks: makeHunks(A, B, pBlocks, CTX) };
        const flags = [st.fmt === "normal" ? "" : "-" + st.fmt, st.w ? "-w" : "", st.i ? "-i" : ""]
          .filter(Boolean).join(" ");
        R("cmd").textContent = "diff " + (flags ? flags + " " : "") + "old.txt new.txt";
        const status = blocks.length ? 1 : 0;
        R("exit").textContent = "exit " + status;
        R("exit").className = "g18-exit " + (status ? "g18-x1" : "g18-x0");
        const out = R("out");
        if (big) {
          out.innerHTML = `<p class="g18-empty">These files are too long for the in-page diff (over 4000 lines together).</p>`;
          R("status").textContent = "Too long to compare here.";
          return;
        }
        if (!blocks.length) {
          out.innerHTML = `<p class="g18-empty">No output: the files are the same${st.w || st.i ? " once white space or case is ignored" : ""}. diff exits with status 0.</p>`;
        } else if (st.fmt === "y") {
          const rows = sideRows(A, B, blocks);
          out.innerHTML = `<div class="g18-sbs" role="table" aria-label="side-by-side diff">` +
            rows.map((r) => {
              const cls = r.m === "|" ? "g18-sbs-chg" : r.m === "<" ? "g18-sbs-del" : r.m === ">" ? "g18-sbs-add" : "";
              return `<div class="g18-sbs-row ${cls}" role="row"><span role="cell" class="g18-sbs-l">${esc(r.l) || " "}</span>` +
                `<span role="cell" class="g18-sbs-m">${r.m === " " ? " " : esc(r.m)}</span>` +
                `<span role="cell" class="g18-sbs-r">${esc(r.r) || " "}</span></div>`;
            }).join("") + `</div>`;
        } else {
          const rows = st.fmt === "normal" ? renderNormal(A, B, blocks)
            : st.fmt === "c" ? renderContext(A, B, hunks, ["old.txt", "new.txt"])
            : renderUnified(hunks, ["old.txt", "new.txt"]);
          out.innerHTML = `<pre class="g18-pre">${linesHtml(rows)}</pre>`;
        }
        let del = 0, add = 0;
        blocks.forEach((b) => { del += b.a1 - b.a0; add += b.b1 - b.b0; });
        R("status").innerHTML = blocks.length
          ? `${plural(blocks.length, "change block")}${ctxFmt ? ` in ${plural(hunks.length, "hunk")} (3 lines of context; nearby changes share a hunk)` : ""}: ` +
            `<b class="g18-del-t">${del} removed</b>, <b class="g18-add-t">${add} added</b>. Exit status 1 means "different", not "error".`
          : `Identical. Exit status 0.`;
        previewPatch();
      }

      function runPatch(dry) {
        const target = splitLines(R("work").value);
        return applyPatch(target, cur.hunks, { reverse: st.rev, fuzz: +R("fuzz").value, dry, file: "work.txt" });
      }

      function showPatch(res, dry, ran) {
        const res2 = R("result");
        if (!cur.hunks.length) {
          res2.innerHTML = `<p class="g18-empty">The patch is empty: old.txt and new.txt are the same, so there is nothing to apply.</p>`;
          R("pterm").innerHTML = "";
          R("rej").innerHTML = "";
          return;
        }
        res2.innerHTML = `<pre class="g18-pre">` + res.result.map((s, i) =>
          `<span class="g18-l ${res.marks[i] ? "g18-l-add" : ""}">${esc(s) || " "}</span>`).join("") + `</pre>`;
        R("res-note").textContent = ran ? (dry ? "unchanged (dry run)" : "written") : "preview of what patch would write";
        const cmd = "patch " + (dry ? "--dry-run " : "") + (st.rev ? "-R " : "") +
          (+R("fuzz").value !== 2 ? "-F " + R("fuzz").value + " " : "") + "work.txt &lt; new.patch";
        const lineCls = (m) => /FAILED|ignored|detected|Skipping|\[n\]/.test(m) ? "g18-t-err"
          : /fuzz/.test(m) ? "g18-t-warn" : /offset/.test(m) ? "g18-t-info" : "";
        R("pterm").innerHTML =
          `<div class="g18-t-cmd"><span class="g18-prompt" aria-hidden="true">$</span> ${cmd}</div>` +
          res.msgs.map((m) => `<div class="${lineCls(m)}">${esc(m)}</div>`).join("") +
          `<div class="g18-t-exit">exit ${res.status}</div>` +
          (res.reversed ? `<div class="g18-t-note">In a real terminal patch asks these questions and waits for your answer. ` +
            `Here, as when it cannot ask, it takes the default answer, n.</div>` : "") +
          (!ran ? `<div class="g18-t-note">Live preview. Press <b>patch --dry-run</b> or <b>patch</b> to run it.</div>` : "");
        if (res.rejects.length && !dry) {
          const rejText = ["--- old.txt\t" + TS_U, "+++ new.txt\t" + TS_U];
          const rows = [{ t: "hdr", s: rejText[0] }, { t: "hdr", s: rejText[1] }];
          res.rejects.forEach((r) => {
            const p = r.p;
            rows.push({ t: "hunk", s: "@@ -" + rngU(p.o0 + r.net, p.ol) + " +" + rngU(p.n0 + r.net, p.nl) + " @@" });
            p.lines.forEach((l) => rows.push({ t: l.t === " " ? "ctx" : l.t === "-" ? "del" : "add", s: l.t + l.s }));
          });
          R("rej").innerHTML = `<div class="g18-sec-h">work.txt.rej <span>the hunks patch could not place: apply these by hand</span></div>` +
            `<div class="g18-out"><pre class="g18-pre">${linesHtml(rows)}</pre></div>`;
        } else R("rej").innerHTML = "";
      }

      function previewPatch() {
        if (!cur) return;
        showPatch(runPatch(true), false, false);
      }

      function setTab(mode) {
        st.mode = mode;
        host.querySelectorAll(".g18-tab").forEach((b) => {
          const on = b.dataset.mode === mode;
          b.setAttribute("aria-selected", on ? "true" : "false");
          b.tabIndex = on ? 0 : -1;
        });
        $("#" + ids.p1).hidden = mode !== "two";
        $("#" + ids.p2).hidden = mode !== "three";
        if (mode === "three") merge();
      }

      /* ---- three-way --------------------------------------------------- */
      function merge() {
        const parts = merge3(splitLines(R("base").value), splitLines(R("mine").value),
          splitLines(R("theirs").value));
        const rows = [];
        let conflicts = 0, open = 0, auto = 0;
        const confs = [];
        parts.forEach((p) => {
          if (p.kind === "same") p.lines.forEach((s) => rows.push({ c: "", s }));
          else if (p.kind === "mine" || p.kind === "theirs") {
            auto++;
            p.lines.forEach((s) => rows.push({ c: p.kind === "mine" ? "g18-m-mine" : "g18-m-theirs", s, tag: p.kind }));
          } else {
            conflicts++;
            const n = conflicts;
            confs.push({ n, p });
            const pick = st.picks[n];
            if (pick) {
              const lines = pick === "mine" ? p.m : pick === "theirs" ? p.t : p.m.concat(p.t);
              lines.forEach((s) => rows.push({ c: "g18-m-res", s, tag: "resolved" }));
              return;
            }
            open++;
            if (p.same) {
              rows.push({ c: "g18-m-mark", s: "<<<<<<< base.txt" });
              p.b.forEach((s) => rows.push({ c: "g18-m-base", s }));
              rows.push({ c: "g18-m-mark", s: "=======" });
              p.t.forEach((s) => rows.push({ c: "g18-m-theirs", s }));
              rows.push({ c: "g18-m-mark", s: ">>>>>>> theirs.txt" });
            } else {
              rows.push({ c: "g18-m-mark", s: "<<<<<<< mine.txt" });
              p.m.forEach((s) => rows.push({ c: "g18-m-mine", s }));
              rows.push({ c: "g18-m-mark", s: "||||||| base.txt" });
              p.b.forEach((s) => rows.push({ c: "g18-m-base", s }));
              rows.push({ c: "g18-m-mark", s: "=======" });
              p.t.forEach((s) => rows.push({ c: "g18-m-theirs", s }));
              rows.push({ c: "g18-m-mark", s: ">>>>>>> theirs.txt" });
            }
          }
        });
        const exit = conflicts ? 1 : 0;
        R("exit3").textContent = "exit " + exit;
        R("exit3").className = "g18-exit " + (exit ? "g18-x1" : "g18-x0");
        R("out3").innerHTML = rows.length
          ? `<pre class="g18-pre">` + rows.map((r) => `<span class="g18-l ${r.c}">${esc(r.s) || " "}</span>`).join("") + `</pre>`
          : `<p class="g18-empty">All three files are empty.</p>`;
        R("status3").innerHTML =
          (auto ? `${plural(auto, "change")} merged automatically (<b class="g18-mine-t">mine</b> / <b class="g18-theirs-t">theirs</b>). ` : "") +
          (conflicts
            ? `${plural(conflicts, "conflict")}: both sides changed the same or neighboring lines. diff3 exits with 1` +
              (open ? `; ${open} still marked.` : `; you resolved them all, so this text is ready to save.`)
            : `Clean merge: no conflicts, exit status 0.`);
        R("resolve").innerHTML = confs.map(({ n, p }) => `
          <div class="g18-rrow" role="group" aria-label="Conflict ${n}">
            <span class="g18-rlab">Conflict ${n} <small>base line ${p.at}${p.same ? ", same edit on both sides" : ""}</small></span>
            ${["mine", "theirs", "both"].map((k) => `<button type="button" class="g18-opt" data-pick="${k}" data-n="${n}" aria-pressed="${st.picks[n] === k}">keep ${k}</button>`).join("")}
            ${st.picks[n] ? `<button type="button" class="g18-btn g18-ghost" data-pick="" data-n="${n}">show markers</button>` : ""}
          </div>`).join("") +
          (confs.length && confs.some((c) => c.p.same) ? `<p class="g18-hint">When both sides made the same edit, plain <code>diff3 -m</code> still brackets it (base against theirs). <code>diff3 -m -E</code> merges such edits quietly.</p>` : "");
      }

      /* ---- events ------------------------------------------------------ */
      let tmr = 0;
      const soon = (fn) => { clearTimeout(tmr); tmr = setTimeout(fn, 120); };
      host.addEventListener("input", (e) => {
        const r = e.target.dataset && e.target.dataset.r;
        if (r === "old" || r === "new") soon(compute);
        else if (r === "work") soon(previewPatch);
        else if (r === "base" || r === "mine" || r === "theirs") { st.picks = {}; soon(merge); }
      });
      host.addEventListener("change", (e) => {
        const r = e.target.dataset && e.target.dataset.r;
        if (r === "preset") {
          R("work").value = TARGETS[+e.target.value].make(R("old").value, R("new").value);
          previewPatch();
        } else if (r === "fuzz") previewPatch();
      });
      host.addEventListener("click", (e) => {
        const b = e.target.closest("button");
        if (!b || !host.contains(b)) return;
        if (b.dataset.mode) { setTab(b.dataset.mode); return; }
        if (b.dataset.fmt) {
          st.fmt = b.dataset.fmt;
          host.querySelectorAll("[data-fmt]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
          compute(); return;
        }
        if (b.dataset.flag) {
          st[b.dataset.flag] = !st[b.dataset.flag];
          b.setAttribute("aria-pressed", String(st[b.dataset.flag]));
          compute(); return;
        }
        if (b.dataset.r === "rev") {
          st.rev = !st.rev; b.setAttribute("aria-pressed", String(st.rev)); previewPatch(); return;
        }
        if (b.dataset.pick !== undefined) {
          const n = +b.dataset.n;
          if (b.dataset.pick) st.picks[n] = b.dataset.pick; else delete st.picks[n];
          merge();
          const again = host.querySelector(`[data-n="${n}"][data-pick="${b.dataset.pick || "mine"}"]`);
          if (again) again.focus();
          return;
        }
        const act = b.dataset.act;
        if (act === "reset-files") {
          R("old").value = OLD_CONF; R("new").value = NEW_CONF;
          R("work").value = TARGETS[+R("preset").value].make(OLD_CONF, NEW_CONF);
          compute();
        } else if (act === "reset-three") {
          R("base").value = OLD_CONF; R("mine").value = MINE_CONF; R("theirs").value = THEIRS_CONF;
          st.picks = {}; merge();
        } else if (act === "dry" || act === "apply") {
          if (!cur) compute();
          const dry = act === "dry";
          const res = runPatch(dry);
          showPatch(res, dry, true);
          if (!dry && cur.hunks.length && !res.reversed) {
            R("work").value = res.result.join("\n") + (res.result.length ? "\n" : "");
            R("res-name").textContent = "work.txt";
          }
        }
      });
      host.querySelector(".g18-tabs").addEventListener("keydown", (e) => {
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight" && e.key !== "Home" && e.key !== "End") return;
        e.preventDefault();
        const next = (e.key === "ArrowLeft" || e.key === "Home") ? "two" : "three";
        setTab(next);
        const t = host.querySelector(`.g18-tab[data-mode="${next}"]`);
        if (t) t.focus();
      });

      compute();
    },
  };

  /* ===================================================================
     LABS 2 & 3 — the GNU terminal, one per stage
     =================================================================== */
  const HOME = "/home/learner";
  const fsRead = (sh, p) => { try { return sh.fs.read(p); } catch (e) { return null; } };
  const fsHas = (sh, p) => { try { return !!sh.fs.exists(p); } catch (e) { return false; } };
  function walk(sh, dir, out, depth) {
    out = out || []; depth = depth || 0;
    if (depth > 6 || out.length > 3000) return out;
    let names;
    try { names = sh.fs.readdir(dir); } catch (e) { return out; }
    names.forEach((n) => {
      const p = dir.replace(/\/$/, "") + "/" + n;
      let stt;
      try { stt = sh.fs.lstat(p); } catch (e) { return; }
      if (stt && stt.type === "dir") walk(sh, p, out, depth + 1);
      else out.push(p);
    });
    return out;
  }
  const ran = (r, name) => ((r && r.trace) || []).filter((t) => t && t.cmd === name);
  const out = (r) => (r && r.stdout) || "";
  const isDry = (t) => (t.argv || []).some((a) => /^--dry/.test(a));
  // a patch that really wrote files (not a rehearsal) and succeeded
  const patched = (r, extra) => ran(r, "patch").some((t) => t.status === 0 && !isDry(t) && (!extra || extra(t)));
  // was a rehearsal run earlier in this terminal? (history is the typed lines)
  const rehearsed = (sh) => !sh || !Array.isArray(sh.history) ||
    sh.history.some((l) => /\bpatch\b/.test(l) && /--dry/.test(l));

  function mountTerm(host, cfg) {
    const G = window.GNUSH;
    const fail = () => {
      host.innerHTML = `<div class="g18-fallback" role="status"><b>The GNU terminal failed to load.</b> ` +
        `Reload the page to try again; the commands in the stage above work the same in any GNU/Linux terminal.</div>`;
    };
    if (!G || typeof G.mountTerminal !== "function") { fail(); return; }
    try { G.mountTerminal(host, cfg); }
    catch (err) { fail(); if (window.console) console.error("gnu-18-19 terminal", err); }
  }

  /* ---- files for stage 6 ---------------------------------------------- */
  const F18 = {};
  F18[HOME + "/calc.y"] = [
    "%{",
    "#include <stdio.h>",
    "int yylex(void);",
    'void yyerror(const char *s) { fprintf(stderr, "error: %s\\n", s); }',
    "%}",
    "%token NUM",
    "%left '+' '-'",
    "%left '*' '/'",
    "%%",
    "input: %empty | input line ;",
    "line:  '\\n' | expr '\\n'      { printf(\"= %d\\n\", $1); } ;",
    "expr:  NUM",
    "    |  expr '+' expr         { $$ = $1 + $3; }",
    "    |  expr '-' expr         { $$ = $1 - $3; }",
    "    |  expr '*' expr         { $$ = $1 * $3; }",
    "    |  expr '/' expr         { $$ = $1 / $3; }",
    "    |  '(' expr ')'          { $$ = $2; }",
    "    ;",
    "%%",
    "int main(void) { return yyparse(); }",
    "",
  ].join("\n");
  F18[HOME + "/calc.l"] = [
    "%{",
    '#include "calc.tab.h"',
    "%}",
    "%option noyywrap",
    "%%",
    "[0-9]+      { yylval = atoi(yytext); return NUM; }",
    "[ \\t]+      ;",
    ".|\\n        { return yytext[0]; }",
    "%%",
    "",
  ].join("\n");
  F18[HOME + "/hello.c"] = [
    "#include <stdio.h>",
    "#include <locale.h>",
    "#include <libintl.h>",
    "#define _(s) gettext(s)",
    "",
    "int main(void)",
    "{",
    '  setlocale(LC_ALL, "");',
    '  bindtextdomain("hello", "./locale");',
    '  textdomain("hello");',
    '  printf(_("Hello, world!\\n"));',
    "  return 0;",
    "}",
    "",
  ].join("\n");
  F18[HOME + "/es.po"] = [
    "# Spanish translations for hello.",
    'msgid ""',
    'msgstr ""',
    '"Project-Id-Version: hello 1.0\\n"',
    '"Language: es_MX\\n"',
    '"MIME-Version: 1.0\\n"',
    '"Content-Type: text/plain; charset=UTF-8\\n"',
    '"Content-Transfer-Encoding: 8bit\\n"',
    '"Plural-Forms: nplurals=2; plural=(n != 1);\\n"',
    "",
    "#: hello.c:11",
    "#, c-format",
    'msgid "Hello, world!\\n"',
    'msgstr "¡Hola, mundo!\\n"',
    "",
  ].join("\n");
  F18[HOME + "/calc.texi"] = [
    "\\input texinfo",
    "@setfilename calc.info",
    "@settitle Calc Manual",
    "",
    "@node Top",
    "@top Calc",
    "",
    "Calc reads arithmetic from standard input and prints each result.",
    "",
    "@menu",
    "* Invoking::    Running calc.",
    "@end menu",
    "",
    "@node Invoking",
    "@chapter Invoking calc",
    "",
    "Type an expression such as @code{2 + 3} and press @key{RET}.",
    "",
    "@bye",
    "",
  ].join("\n");
  F18[HOME + "/messy.c"] = "int main(){int x=1;if(x){return 0;}}\n";
  F18[HOME + "/keywords.gperf"] = "%%\nif\nelse\nwhile\nreturn\n%%\n";

  const homeFiles = (sh, re) => walk(sh, HOME).filter((p) => re.test(p));

  const term18 = {
    at: 6,
    title: "Try it in the GNU terminal: grammars, translations & manuals",
    blurb:
      "Your home folder already has `calc.y`, `calc.l`, `hello.c`, a translated `es.po`, " +
      "`calc.texi`, `messy.c` and `keywords.gperf`. Generate the parser and scanner, extract " +
      "and compile translations, build the manual and tidy the C. The tools here are " +
      "simulations that write realistic files, so check what they produced with `ls` and `cat`.",
    mount(host) {
      mountTerm(host, {
        compact: true,
        rows: 14,
        storageKey: "gnu-18",
        files: F18,
        intro:
          "Stage 6 practice. Run ls to see the files. Each quest below names a tool;\n" +
          "--help and man work for all of them.",
        quests: [
          {
            id: "bison", title: "Generate the parser",
            goal: "Run `bison` on `calc.y` so that it writes both the parser `calc.tab.c` and the header `calc.tab.h`.",
            hint: "Without an option bison writes only the `.c` file. `-d` adds the header with the token numbers.",
            solution: "bison -d calc.y",
            check: (r, sh) => /yyparse/.test(fsRead(sh, HOME + "/calc.tab.c") || "") &&
              /NUM/.test(fsRead(sh, HOME + "/calc.tab.h") || ""),
          },
          {
            id: "flex", title: "Generate the scanner",
            goal: "Turn `calc.l` into C with `flex`. The result is `lex.yy.c`.",
            hint: "flex needs only the file name.",
            solution: "flex calc.l",
            check: (r, sh) => /yylex/.test(fsRead(sh, HOME + "/lex.yy.c") || ""),
          },
          {
            id: "pot", title: "Collect the translatable strings",
            goal: "Use `xgettext` to pull every `_(\"...\")` string out of `hello.c` into a template `hello.pot`.",
            hint: "`-k_` tells xgettext that `_` marks a string, and `-o` names the output file.",
            solution: "xgettext -k_ -o hello.pot hello.c",
            check: (r, sh) => homeFiles(sh, /\.pot$/).some((p) => /^msgid "Hello, world!/m.test(fsRead(sh, p) || "")),
          },
          {
            id: "mo", title: "Compile the Spanish catalog",
            goal: "`es.po` is already translated. Compile it into a binary `.mo` file with `msgfmt`.",
            hint: "`msgfmt -o NAME.mo es.po`. A real program would look for it in `locale/es/LC_MESSAGES/hello.mo`.",
            solution: "mkdir -p locale/es/LC_MESSAGES && msgfmt -o locale/es/LC_MESSAGES/hello.mo es.po",
            // a compiled catalog starts with the magic number 0x950412de (either byte order)
            check: (r, sh) => homeFiles(sh, /\.mo$/).some((p) => /^(\xde\x12\x04\x95|\x95\x04\x12\xde)/.test(fsRead(sh, p) || "")),
          },
          {
            id: "info", title: "Build the manual",
            goal: "Build the Info manual from `calc.texi` with `makeinfo`.",
            hint: "The output name comes from the `@setfilename` line, so look for `calc.info`.",
            solution: "makeinfo calc.texi",
            check: (r, sh) => homeFiles(sh, /\.info$/).some((p) => /Node: Top/.test(fsRead(sh, p) || "")),
          },
          {
            id: "indent", title: "Tidy messy C",
            goal: "`messy.c` is one long line. Reformat it with `indent` (any style) into `tidy.c` or in place.",
            hint: "`indent -kr messy.c -o tidy.c` uses the K&R style; plain `indent messy.c` rewrites it in GNU style.",
            solution: "indent -kr messy.c -o tidy.c",
            check: (r, sh) => homeFiles(sh, /\.c$/).some((p) => {
              const t = fsRead(sh, p) || "";
              return /int\s+x\s*=\s*1\s*;/.test(t) && t.split("\n").filter(Boolean).length > 2;
            }),
          },
          {
            id: "cflow", title: "Draw the call graph",
            goal: "Show which functions `main()` calls in `hello.c` with `cflow`.",
            hint: "Give cflow the source file; it prints a tree.",
            solution: "cflow hello.c",
            check: (r) => ran(r, "cflow").some((t) => t.status === 0) && /main\s*\(\)/.test(out(r)) &&
              /bindtextdomain|setlocale|printf/.test(out(r)),
          },
        ],
      });
    },
  };

  /* ---- files for stage 7 ---------------------------------------------- */
  const F19 = {};
  const OLD19 = "apple\nbanana\ncherry\ndate\n";
  const NEW19 = "apple\nblueberry\ncherry\ndate\nelderberry\n";
  F19[HOME + "/old.txt"] = OLD19;
  F19[HOME + "/new.txt"] = NEW19;
  F19[HOME + "/work.txt"] = OLD19;
  F19[HOME + "/base.txt"] = "one\ntwo\nthree\nfour\nfive\n";
  F19[HOME + "/mine.txt"] = "one\nTWO\nthree\nfour\nfive (mine)\n";
  F19[HOME + "/theirs.txt"] = "one\ntwo\nthree\nfour\nfive (theirs)\n";
  F19[HOME + "/v1/README"] = "hello 1.0\n";
  F19[HOME + "/v1/src/main.c"] = "int main(void)\n{\n  return 0;\n}\n";
  F19[HOME + "/v2/README"] = "hello 1.1\n";
  F19[HOME + "/v2/src/main.c"] = "#include <stdio.h>\n\nint main(void)\n{\n  puts(\"hello\");\n  return 0;\n}\n";
  F19[HOME + "/v2/NEWS"] = "1.1: says hello\n";

  const term19 = {
    at: 7,
    title: "Try it in the GNU terminal: compare & patch",
    blurb:
      "`old.txt`, `new.txt` and a copy called `work.txt`, three versions of a file for " +
      "`diff3`, and two releases of a small project in `v1/` and `v2/`. Make a patch, rehearse " +
      "it, apply it, undo it, merge, and patch a whole tree.",
    mount(host) {
      mountTerm(host, {
        compact: true,
        rows: 14,
        storageKey: "gnu-19",
        files: F19,
        intro:
          "Stage 7 practice. Start with: cat old.txt new.txt\n" +
          "Remember: diff exits with 1 when the files differ; that is not an error.",
        quests: [
          {
            id: "diffu", title: "See what changed",
            goal: "Compare `old.txt` with `new.txt` in the **unified** format.",
            hint: "`-u` gives the `@@` hunks with `-` and `+` lines.",
            solution: "diff -u old.txt new.txt",
            check: (r) => ran(r, "diff").some((t) => t.status === 1) &&
              /^@@ -\d/m.test(out(r)) && /^\+blueberry$/m.test(out(r)),
          },
          {
            id: "save", title: "Save it as a patch",
            goal: "Save the unified diff of the two files in `fruit.patch`.",
            hint: "Redirect the output: `> fruit.patch`.",
            solution: "diff -u old.txt new.txt > fruit.patch",
            check: (r, sh) => {
              const t = fsRead(sh, HOME + "/fruit.patch") || "";
              return ran(r, "diff").length > 0 && /^\+\+\+ /m.test(t) && /^-banana$/m.test(t) && /^\+blueberry$/m.test(t);
            },
          },
          {
            id: "apply", title: "Rehearse, then apply",
            goal: "Try `fruit.patch` on `work.txt` with `--dry-run`, then apply it for real so `work.txt` matches `new.txt`.",
            hint: "patch reads the patch from standard input. Rehearse with `patch --dry-run work.txt < fruit.patch`, then run the same command without `--dry-run`.",
            solution: "patch --dry-run work.txt < fruit.patch && patch work.txt < fruit.patch",
            check: (r, sh) => {
              const w = fsRead(sh, HOME + "/work.txt"), n = fsRead(sh, HOME + "/new.txt");
              return patched(r) && rehearsed(sh) && w != null && w === n;
            },
          },
          {
            id: "undo", title: "Undo the patch",
            goal: "Apply `fruit.patch` in reverse so `work.txt` is the old version again.",
            hint: "`-R` swaps every `+` and `-`.",
            solution: "patch -R work.txt < fruit.patch",
            check: (r, sh) => patched(r, (t) =>
                (t.argv || []).some((a) => a === "-R" || /^--rev/.test(a) || /^-[a-zA-Z]*R/.test(a))) &&
              fsRead(sh, HOME + "/work.txt") === fsRead(sh, HOME + "/old.txt"),
          },
          {
            id: "cmp", title: "Compare bytes",
            goal: "Use `cmp` to find the first byte where `old.txt` and `new.txt` differ.",
            hint: "cmp prints the byte (char) number and line number of the first difference.",
            solution: "cmp old.txt new.txt",
            check: (r) => ran(r, "cmp").length > 0 && /differ: (byte|char) \d+, line \d+/.test(out(r)),
          },
          {
            id: "merge", title: "Merge two people's edits",
            goal: "Merge `mine.txt` and `theirs.txt` (both edited from `base.txt`) with `diff3 -m` and save the result in `merged.txt`.",
            hint: "The order is mine, base, theirs: `diff3 -m mine.txt base.txt theirs.txt > merged.txt`.",
            solution: "diff3 -m mine.txt base.txt theirs.txt > merged.txt",
            check: (r, sh) => {
              const t = fsRead(sh, HOME + "/merged.txt") || "";
              return /^<<<<<<< /m.test(t) && /^>>>>>>> /m.test(t) && /^TWO$/m.test(t);
            },
          },
          {
            id: "tree", title: "Patch a whole tree",
            goal: "Make a patch from `v1` to `v2` with `diff -ruN`, then apply it inside `v1` so the two trees match (including the new `NEWS` file).",
            hint: "`diff -ruN v1 v2 > release.patch`, then `cd v1` and `patch -p1 < ../release.patch`. `-p1` strips the `v1/` and `v2/` prefixes.",
            solution: "diff -ruN v1 v2 > release.patch; (cd v1 && patch -p1 < ../release.patch)",
            check: (r, sh) => {
              const f = ["README", "NEWS", "src/main.c"];
              return patched(r) && f.every((p) => {
                const a = fsRead(sh, HOME + "/v1/" + p), b = fsRead(sh, HOME + "/v2/" + p);
                return a != null && a === b;
              });
            },
          },
        ],
      });
    },
  };

  /* ---- register the labs ----------------------------------------------- */
  const LABS = (window.COURSE_MINILABS = window.COURSE_MINILABS || {});
  const L = (LABS["gnu-system"] = LABS["gnu-system"] || []);
  L.push(term18, diffLab, term19);

  // exposed for tests
  window.GNU_STAGE_18_19 = { diffBlocks, shiftBoundaries, makeHunks, renderNormal, renderUnified, renderContext,
                             sideRows, applyPatch, merge3, splitLines, keyFor };
})();
