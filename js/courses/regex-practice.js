/* =====================================================================
   Carino Learn — Regex course: hands-on practice, one lab per stage.
   Each "Try it in the GNU terminal" lab mounts under its stage (js/app.js,
   window.COURSE_MINILABS.regex) through window.LearnTerminal, which fetches
   the terminal (js/gnu/*) only when a lab comes near the screen.
   The terminal runs GNU grep (-E, -P, -o, -w, -i, -c...), sed and gawk with
   GNU regex rules. It does not run JavaScript or Python: their patterns are
   practiced with grep -P where the rules are the same.
   Every check() looks at the real output of the command line, never at the
   typed text, so any correct pattern passes.
   Verified by tests/gnu/regex-practice.test.js.
   ===================================================================== */
(function () {
  "use strict";
  const LABS = (window.COURSE_MINILABS = window.COURSE_MINILABS || {});
  const L = (LABS.regex = LABS.regex || []);
  const H = "/home/learner/";

  /* ---------- helpers for the checks ---------- */
  const out = (r) => (r && typeof r.stdout === "string" ? r.stdout : "");
  const err = (r) => (r && typeof r.stderr === "string" ? r.stderr : "");
  const trace = (r) => (r && Array.isArray(r.trace) ? r.trace : []);
  // a real command produced the output (not echo or printf typing the answer)
  const real = (r) => trace(r).length > 0 && !trace(r).some((t) => t && /^(echo|printf)$/.test(t.cmd));
  // the output is exactly these lines (any of the given lists)
  const got = (r, ...wants) => real(r) && wants.some((w) => out(r) === w.join("\n") + "\n");

  function add(at, blurb, intro, files, quests) {
    const f = {};
    for (const k in files) f[H + k] = files[k];
    L.push({
      at,
      title: "Try it in the GNU terminal",
      blurb,
      mount(host) {
        return window.LearnTerminal.mount(host, {
          compact: true, rows: 14, storageKey: "regex-" + at, files: f, intro, quests,
        });
      },
    });
  }
  const q = (id, title, goal, hint, solution, check) => ({ id, title, goal, hint, solution, check });

  /* =============================================================== 0 */
  add(0,
    "A GNU terminal in your browser with real `grep`. `pets.txt` holds a few short lines. " +
    "Search it for a plain word, then ignore case, count, number and invert the matches.",
    "pets.txt is ready. Try: cat pets.txt",
    { "pets.txt": "the cat sat\na dog barked\ncategory five\nThe Cat came back\nscatter the seeds\na CAT nap\ndog days\n" },
    [
      q("lit", "A literal search",
        "Print every line of `pets.txt` that contains `cat` (lowercase). Notice it also finds `category` and `scatter`.",
        "`grep 'cat' pets.txt`",
        "grep 'cat' pets.txt",
        (r) => got(r, ["the cat sat", "category five", "scatter the seeds"])),
      q("icase", "Ignore case",
        "Now find `cat` in any capitalization: `cat`, `Cat` and `CAT`.",
        "The `-i` option makes grep ignore case.",
        "grep -i 'cat' pets.txt",
        (r) => got(r, ["the cat sat", "category five", "The Cat came back", "scatter the seeds", "a CAT nap"])),
      q("count", "Count the matches",
        "How many lines contain `dog`? Ask grep for the number only.",
        "`-c` counts matching lines.",
        "grep -c 'dog' pets.txt",
        (r) => real(r) && out(r).trim() === "2"),
      q("num", "Where are they?",
        "Print the lines that contain `dog`, each with its line number in front.",
        "`-n` adds line numbers.",
        "grep -n 'dog' pets.txt",
        (r) => got(r, ["2:a dog barked", "7:dog days"])),
      q("invert", "Everything else",
        "Print the lines that do NOT contain `cat` in any capitalization.",
        "`-v` inverts the match; combine it with `-i`.",
        "grep -vi 'cat' pets.txt",
        (r) => got(r, ["a dog barked", "dog days"])),
    ]);

  /* =============================================================== 1 */
  add(1,
    "The dot is a wildcard and the backslash switches magic off. `nums.txt`, `urls.txt` and `faq.txt` " +
    "are built to catch an unescaped `.`: compare what matches with and without the backslash.",
    "nums.txt, urls.txt and faq.txt are ready. Look at them with cat first.",
    {
      "nums.txt": "3.14\n3x14\n3-14\n314\n31.4\n",
      "urls.txt": "example.com\nexampleXcom\nwww.example.com/home\nexample-com.net\n",
      "faq.txt": "Is it free?\nYes it is.\nCan I copy it?\nSure!\nWhat about C:\\Users\\ana?\n",
    },
    [
      q("dot", "The dot is a wildcard",
        "Search `nums.txt` with the pattern `3.14`, dot unescaped. Which three lines match, and why?",
        "`grep -E '3.14' nums.txt`. The dot matches any one character: `.`, `x` or `-`.",
        "grep -E '3.14' nums.txt",
        (r) => got(r, ["3.14", "3x14", "3-14"])),
      q("escape", "A real dot",
        "Now match only the line with a real dot: `3.14`.",
        "Escape the dot: `3\\.14`.",
        "grep -E '3\\.14' nums.txt",
        (r) => got(r, ["3.14"])),
      q("domain", "A domain name",
        "In `urls.txt`, find `example.com` with a literal dot, so `exampleXcom` and `example-com.net` do not match.",
        "`grep -E 'example\\.com' urls.txt`",
        "grep -E 'example\\.com' urls.txt",
        (r) => got(r, ["example.com", "www.example.com/home"], ["example.com", "example.com"])),
      q("question", "A real question mark",
        "In `faq.txt`, print the lines that contain a question mark. In `grep -E`, `?` is a quantifier, so escape it.",
        "`grep -E '\\?' faq.txt`",
        "grep -E '\\?' faq.txt",
        (r) => got(r, ["Is it free?", "Can I copy it?", "What about C:\\Users\\ana?"])),
      q("backslash", "A real backslash",
        "Print only the text `C:\\Users` from `faq.txt` (use `-o`). A backslash is itself magic, so it needs a backslash.",
        "`grep -o 'C:\\\\Users' faq.txt`: `\\\\` is one literal backslash.",
        "grep -o 'C:\\\\Users' faq.txt",
        (r) => got(r, ["C:\\Users"])),
    ]);

  /* =============================================================== 2 */
  const MIXED = "Room B12, floor 3: open 9-5 (Mon-Fri)!\n";
  add(2,
    "One slot, many choices. `colors.txt` has five spellings of gray, and `mixed.txt` one busy line. " +
    "Use `grep -o` to print each matched character on its own line and see exactly what a class takes.",
    "colors.txt and mixed.txt are ready.",
    { "colors.txt": "gray\ngrey\ngroy\ngr8y\ngrAy\n", "mixed.txt": MIXED },
    [
      q("set", "Gray or grey",
        "In `colors.txt`, print only the lines spelled `gray` or `grey`.",
        "A class fills one position: `gr[ae]y`.",
        "grep -E 'gr[ae]y' colors.txt",
        (r) => got(r, ["gray", "grey"])),
      q("more", "Add a letter",
        "Also allow `groy`, but still reject `gr8y` and `grAy`.",
        "Put `o` in the class too.",
        "grep -E 'gr[aeo]y' colors.txt",
        (r) => got(r, ["gray", "grey", "groy"])),
      q("digit", "Every digit",
        "Print every digit in `mixed.txt`, one per line.",
        "`grep -o '[0-9]' mixed.txt`: `-o` prints each match on its own line.",
        "grep -o '[0-9]' mixed.txt",
        (r) => got(r, ["1", "2", "3", "9", "5"])),
      q("negate", "Not a letter, digit or space",
        "Print every character of `mixed.txt` that is NOT a letter, a digit or a space, one per line.",
        "A `^` right after `[` negates the class: `[^a-zA-Z0-9 ]`.",
        "grep -o '[^a-zA-Z0-9 ]' mixed.txt",
        (r) => got(r, [",", ":", "-", "(", "-", ")", "!"])),
      q("posix", "A POSIX class",
        "Print every capital letter in `mixed.txt`, using a POSIX named class.",
        "`[[:upper:]]` (note the double brackets).",
        "grep -o '[[:upper:]]' mixed.txt",
        (r) => got(r, ["R", "B", "M", "F"])),
    ]);

  /* =============================================================== 3 */
  add(3,
    "`\\d`, `\\w` and `\\s` come from Perl, so use `grep -P` here (it follows the same rules as JavaScript " +
    "and Python for these). `grep -o` prints every match on its own line.",
    "order.txt, times.txt, words.txt, code.txt and spaced.txt are ready. Use grep -oP.",
    {
      "order.txt": "Order 42 shipped on 2024-08-01\n",
      "times.txt": "Meeting at 09:30, lunch at 12:15, call at 9:45\n",
      "words.txt": "user_name: foo-bar 2x\n",
      "code.txt": "a1b2c3\n",
      "spaced.txt": "  spaced   out\ttext  \n",
    },
    [
      q("digits", "Every number",
        "Print every number in `order.txt`, one per line: `42`, `2024`, `08`, `01`.",
        "`\\d+` is one or more digits: `grep -oP '\\d+' order.txt`.",
        "grep -oP '\\d+' order.txt",
        (r) => got(r, ["42", "2024", "08", "01"])),
      q("time", "A time of day",
        "Print the times in `times.txt` written with two digits, a colon and two digits (`9:45` has only one digit before the colon).",
        "`\\d\\d:\\d\\d`",
        "grep -oP '\\d\\d:\\d\\d' times.txt",
        (r) => got(r, ["09:30", "12:15"])),
      q("word", "Word characters",
        "Print every run of word characters in `words.txt`. Watch which side of the `_` and the `-` you land on.",
        "`\\w+`. The underscore counts as a word character; the dash does not.",
        "grep -oP '\\w+' words.txt",
        (r) => got(r, ["user_name", "foo", "bar", "2x"])),
      q("notdigit", "Capital means NOT",
        "Print each run of non-digits in `code.txt` (`a1b2c3`).",
        "`\\D` is anything that is not a digit.",
        "grep -oP '\\D+' code.txt",
        (r) => got(r, ["a", "b", "c"])),
      q("nonspace", "Split on whitespace",
        "`spaced.txt` has extra spaces and a tab. Print each word on its own line.",
        "`\\S+`: one or more characters that are not whitespace.",
        "grep -oP '\\S+' spaced.txt",
        (r) => got(r, ["spaced", "out", "text"])),
    ]);

  /* =============================================================== 4 */
  add(4,
    "Pin a pattern to a position. `log.txt` has a few traps (a line with `Error` in the middle, " +
    "two blank lines), and `pets.txt` hides `cat` inside longer words.",
    "log.txt, answers.txt and pets.txt are ready.",
    {
      "log.txt": "Error: disk full\nBackup done\nNo Error here\n\nError: network down\ndone? not yet\nUpload failed\n\nRetry done\n",
      "answers.txt": "ok\nokay\nnot ok\nok!\nOK\n",
      "pets.txt": "cat\ncategory five\nscatter\nthe cat sat\nmuscatel wine\nbobcat\nmy cat.\n",
    },
    [
      q("start", "Starts with",
        "Print the lines of `log.txt` that START with `Error` (not `No Error here`).",
        "`^` anchors to the start of the line: `^Error`.",
        "grep '^Error' log.txt",
        (r) => got(r, ["Error: disk full", "Error: network down"])),
      q("end", "Ends with",
        "Print the lines of `log.txt` that END with `done`.",
        "`$` anchors to the end: `done$`.",
        "grep 'done$' log.txt",
        (r) => got(r, ["Backup done", "Retry done"])),
      q("blank", "Blank lines",
        "Print the line numbers of the empty lines in `log.txt`.",
        "`^$` is a line where the start is the end. Add `-n` for numbers.",
        "grep -n '^$' log.txt",
        (r) => got(r, ["4:", "8:"])),
      q("exact", "The whole line",
        "In `answers.txt`, print only the line that is exactly `ok`.",
        "Anchor both ends: `^ok$`.",
        "grep '^ok$' answers.txt",
        (r) => got(r, ["ok"])),
      q("word", "The word cat",
        "In `pets.txt`, print the lines with the standalone word `cat`, not `category`, `scatter` or `bobcat`.",
        "`\\b` is a word boundary: `grep -P '\\bcat\\b' pets.txt`.",
        "grep -P '\\bcat\\b' pets.txt",
        (r) => got(r, ["cat", "the cat sat", "my cat."])),
      q("inside", "Buried in a word",
        "Now the opposite: lines where `cat` sits in the MIDDLE of a word, with letters on both sides.",
        "`\\B` is a non-boundary. Put one on each side.",
        "grep -P '\\Bcat\\B' pets.txt",
        (r) => got(r, ["scatter", "muscatel wine"])),
    ]);

  /* =============================================================== 5 */
  add(5,
    "Say how many. Each file here is a list of near-misses, so a pattern that is too loose shows up at once.",
    "spell.txt, google.txt, phones.txt and years.txt are ready. Use grep -E.",
    {
      "spell.txt": "color\ncolour\ncolouur\ncolr\n",
      "google.txt": "ggle\ngogle\ngoogle\ngooogle\ngoooogle\n",
      "phones.txt": "555-1234\n55-1234\n555-12345\n5551234\ncall 555-0199\n",
      "years.txt": "Born 1987, moved in 2004, zip 12345, room 42.\n",
    },
    [
      q("optional", "An optional letter",
        "In `spell.txt`, match `color` and `colour`, but not `colouur` or `colr`.",
        "`?` makes the item before it optional: `colou?r`.",
        "grep -E 'colou?r' spell.txt",
        (r) => got(r, ["color", "colour"])),
      q("plus", "One or more",
        "In `google.txt`, match every spelling with at least one `o` (not `ggle`).",
        "`+` means one or more: `go+gle`.",
        "grep -E 'go+gle' google.txt",
        (r) => got(r, ["gogle", "google", "gooogle", "goooogle"])),
      q("range", "Between two and three",
        "Now only the spellings with two or three `o`s.",
        "Braces give a count: `o{2,3}`.",
        "grep -E 'go{2,3}gle' google.txt",
        (r) => got(r, ["google", "gooogle"])),
      q("phone", "A phone number line",
        "In `phones.txt`, print only the lines that are exactly a phone number: three digits, a dash, four digits.",
        "`[0-9]{3}-[0-9]{4}`, anchored with `^` and `$`.",
        "grep -E '^[0-9]{3}-[0-9]{4}$' phones.txt",
        (r) => got(r, ["555-1234"])),
      q("year", "Four-digit years",
        "From `years.txt`, print only the four-digit numbers: `1987` and `2004`, not a piece of `12345`.",
        "`[0-9]{4}` with a word boundary `\\b` on each side (or `grep -w`).",
        "grep -oE '\\b[0-9]{4}\\b' years.txt",
        (r) => got(r, ["1987", "2004"])),
    ]);

  /* =============================================================== 6 */
  add(6,
    "Greedy grabs the most, lazy the least. `grep -o` shows exactly what matched, so the difference is plain to see. " +
    "Lazy `*?` needs `grep -P`; a negated class works everywhere.",
    "tags.html, quotes.txt and blocks.txt are ready.",
    {
      "tags.html": "Note: <b>hi</b> <i>yo</i> end\n",
      "quotes.txt": "say \"hi\" and \"bye\"\n",
      "blocks.txt": "start A end, start B end\n",
    },
    [
      q("greedy", "See greedy",
        "Run `<.*>` with `grep -oE` on `tags.html`. It grabs everything from the first `<` to the LAST `>`.",
        "`grep -oE '<.*>' tags.html`",
        "grep -oE '<.*>' tags.html",
        (r) => got(r, ["<b>hi</b> <i>yo</i>"])),
      q("lazy", "Make it lazy",
        "Now print each tag on its own line: `<b>`, `</b>`, `<i>`, `</i>`.",
        "Add `?` after `*`: `grep -oP '<.*?>' tags.html`.",
        "grep -oP '<.*?>' tags.html",
        (r) => got(r, ["<b>", "</b>", "<i>", "</i>"])),
      q("quotes", "Quoted strings",
        "Print each quoted string in `quotes.txt` on its own line, quotes included.",
        "A negated class stops at the next quote: `\"[^\"]*\"`.",
        "grep -oE '\"[^\"]*\"' quotes.txt",
        (r) => got(r, ['"hi"', '"bye"'])),
      q("words", "Lazy up to a word",
        "In `blocks.txt`, print each block from `start` to its own `end`: two lines.",
        "No single stop character here, so lazy is the tool: `start.*?end` with `grep -oP`.",
        "grep -oP 'start.*?end' blocks.txt",
        (r) => got(r, ["start A end", "start B end"])),
      q("strip", "Strip the tags",
        "Use `sed` to delete every tag from `tags.html`, leaving `Note: hi yo end`. (sed has no lazy `*?`.)",
        "`sed -E 's/<[^>]*>//g' tags.html`",
        "sed -E 's/<[^>]*>//g' tags.html",
        (r) => got(r, ["Note: hi yo end"])),
    ]);

  /* =============================================================== 7 */
  add(7,
    "Bundle with `( )`, choose with `|`. The files include lines like `dogcat` and `f_png` that only a " +
    "correctly grouped pattern gets right.",
    "animals.txt, laughs.txt, urls.txt and files.txt are ready. Use grep -E.",
    {
      "animals.txt": "cat\ndog\ndogcat\nbird\ncatfish\n",
      "laughs.txt": "ha\nhaha\nhahaha\nhhaa\nhah\n",
      "urls.txt": "http://a.com\nhttps://b.org\nftp://c.net\nmailto:d@e.com\nfile:///tmp/x\n",
      "files.txt": "a.png\nb.txt\nc.gif\nd.jpg.bak\ne.jpg\nf_png\n",
    },
    [
      q("or", "This or that",
        "Print the lines of `animals.txt` that contain `cat` or `dog`.",
        "`cat|dog`",
        "grep -E 'cat|dog' animals.txt",
        (r) => got(r, ["cat", "dog", "dogcat", "catfish"])),
      q("exact", "Exactly cat or dog",
        "Now only the lines that are exactly `cat` or exactly `dog`. Mind the precedence of `|`.",
        "Group the choice, then anchor: `^(cat|dog)$`.",
        "grep -E '^(cat|dog)$' animals.txt",
        (r) => got(r, ["cat", "dog"])),
      q("repeat", "Repeat a group",
        "In `laughs.txt`, print the lines made only of `ha` repeated: `ha`, `haha`, `hahaha`.",
        "`(ha)+` repeats the pair; anchor it to the whole line.",
        "grep -E '^(ha)+$' laughs.txt",
        (r) => got(r, ["ha", "haha", "hahaha"])),
      q("scheme", "URL schemes",
        "From `urls.txt`, print the schemes `http://`, `https://` and `ftp://` with `-o`.",
        "`(https?|ftp)://`",
        "grep -oE '(https?|ftp)://' urls.txt",
        (r) => got(r, ["http://", "https://", "ftp://"])),
      q("ext", "Image files",
        "In `files.txt`, print the names that end in `.jpg`, `.png` or `.gif`.",
        "Escape the dot, group the choice, anchor the end: `\\.(jpg|png|gif)$`.",
        "grep -E '\\.(jpg|png|gif)$' files.txt",
        (r) => got(r, ["a.png", "c.gif", "e.jpg"])),
    ]);

  /* =============================================================== 8 */
  add(8,
    "Capture, then reuse. `sed -E` rewrites with `\\1` `\\2`, and `\\1` inside a grep pattern means " +
    "\"the same text again\". (JavaScript writes `$1` in replacements; the terminal runs sed, not JavaScript.)",
    "names.txt, dates.txt, words.txt and dup.txt are ready.",
    {
      "names.txt": "John Smith\nJane Doe\nAda Lovelace\n",
      "dates.txt": "2024-08-01\n1999-12-31\n",
      "words.txt": "pass\ntree\nbookkeeper\ncat\naaah\nbrrr\nok\n",
      "dup.txt": "this is is a test\nhis isle\nthe the end\nno repeats here\n",
    },
    [
      q("swap", "Swap the names",
        "Print `names.txt` with first and last names swapped: `Smith John`, and so on.",
        "`sed -E 's/(\\w+) (\\w+)/\\2 \\1/' names.txt`",
        "sed -E 's/(\\w+) (\\w+)/\\2 \\1/' names.txt",
        (r) => got(r, ["Smith John", "Doe Jane", "Lovelace Ada"])),
      q("date", "Reformat dates",
        "Print `dates.txt` as day/month/year: `01/08/2024` and `31/12/1999`.",
        "Capture year, month and day; use `|` as the delimiter so `/` needs no escape: `s|([0-9]{4})-([0-9]{2})-([0-9]{2})|\\3/\\2/\\1|`.",
        "sed -E 's|([0-9]{4})-([0-9]{2})-([0-9]{2})|\\3/\\2/\\1|' dates.txt",
        (r) => got(r, ["01/08/2024", "31/12/1999"])),
      q("double", "Doubled letters",
        "Print the words in `words.txt` that have the same letter twice in a row.",
        "`(.)\\1`: any character, then that same character again.",
        "grep -E '(.)\\1' words.txt",
        (r) => got(r, ["pass", "tree", "bookkeeper", "aaah", "brrr"])),
      q("repeat", "Repeated words",
        "Print the lines of `dup.txt` with a whole word typed twice, like `is is`. `his isle` must not match.",
        "Word boundaries keep it to whole words: `\\b(\\w+) \\1\\b`.",
        "grep -E '\\b(\\w+) \\1\\b' dup.txt",
        (r) => got(r, ["this is is a test", "the the end"])),
      q("dedupe", "Fix them",
        "Print `dup.txt` with each doubled word written once: `this is a test`, `the end`, other lines unchanged.",
        "`sed -E 's/\\b(\\w+) \\1\\b/\\1/g' dup.txt`",
        "sed -E 's/\\b(\\w+) \\1\\b/\\1/g' dup.txt",
        (r) => got(r, ["this is a test", "his isle", "the end", "no repeats here"])),
    ]);

  /* =============================================================== 9 */
  add(9,
    "Lookaround needs `grep -P` (sed, awk and `grep -E` don't have it). Use `-o` and see that a lookaround " +
    "checks its neighbors without adding them to the match.",
    "css.txt, foo.txt, prices.txt, tags.txt and passwords.txt are ready. Use grep -P.",
    {
      "css.txt": "10px 20em 30px 4px\n",
      "foo.txt": "foobar\nfoobaz\nfood\nbarfoo\n",
      "prices.txt": "$42 and 42 dollars\nfee $7, tip 3\n",
      "tags.txt": "word #word sword word.\n",
      "passwords.txt": "abcdefgh\nabcdefg1\nabc1\npassword99\nSecret12\n",
    },
    [
      q("ahead", "Followed by px",
        "From `css.txt`, print the numbers followed by `px`, without the `px`.",
        "Lookahead: `\\d+(?=px)`.",
        "grep -oP '\\d+(?=px)' css.txt",
        (r) => got(r, ["10", "30", "4"])),
      q("notahead", "Not followed by bar",
        "Print the lines of `foo.txt` that have a `foo` NOT followed by `bar`.",
        "Negative lookahead: `foo(?!bar)`.",
        "grep -P 'foo(?!bar)' foo.txt",
        (r) => got(r, ["foobaz", "food", "barfoo"])),
      q("behind", "After a dollar sign",
        "From `prices.txt`, print only the amounts that come right after a `$`, without the `$`.",
        "Lookbehind: `(?<=\\$)\\d+`.",
        "grep -oP '(?<=\\$)\\d+' prices.txt",
        (r) => got(r, ["42", "7"])),
      q("notbehind", "Not a hashtag",
        "In `tags.txt`, match the whole word `word` with `-o`, but not when a `#` comes right before it.",
        "Negative lookbehind plus word boundaries: `(?<!#)\\bword\\b`.",
        "grep -oP '(?<!#)\\bword\\b' tags.txt",
        (r) => got(r, ["word", "word"])),
      q("password", "A password rule",
        "Print the lines of `passwords.txt` that are at least 8 characters long AND contain a digit.",
        "`^(?=.*[0-9]).{8,}$`: the lookahead looks for a digit, then `.{8,}` checks the length.",
        "grep -P '^(?=.*[0-9]).{8,}$' passwords.txt",
        (r) => got(r, ["abcdefg1", "password99", "Secret12"])),
    ]);

  /* =============================================================== 10 */
  add(10,
    "Same idea, three dialects: plain `grep` (BRE), `grep -E` (ERE) and `grep -P` (PCRE, the family JavaScript " +
    "and Python follow). This terminal has no JavaScript or Python, but the flavor differences between greps are real GNU behavior.",
    "aa.txt, nums.txt and hello.txt are ready.",
    {
      "aa.txt": "a\naa\naaa\na{2,3}\naaaa\n",
      "nums.txt": "4\n42\n428\n4285\n",
      "hello.txt": "HELLO\nHello\nhello\nhelp\nhell\n",
    },
    [
      q("brelit", "BRE braces are literal",
        "Run plain `grep 'a{2,3}' aa.txt`. In BRE, unescaped braces are ordinary characters: which line matches?",
        "`grep 'a{2,3}' aa.txt`, no `-E`.",
        "grep 'a{2,3}' aa.txt",
        (r) => got(r, ["a{2,3}"])),
      q("brecount", "BRE counts need backslashes",
        "With plain `grep`, print the lines that have at least two `a`s in a row.",
        "In BRE a count is written `\\{2,\\}`: `grep 'a\\{2,\\}' aa.txt`. (`grep -E 'a{2,}'` is the ERE spelling.)",
        "grep 'a\\{2,\\}' aa.txt",
        (r) => got(r, ["aa", "aaa", "aaaa"])),
      q("stray", "\\d is not POSIX",
        "Run `grep -E '\\d' nums.txt` and read the warning: POSIX `grep -E` has no `\\d`.",
        "`grep -E '\\d' nums.txt`: GNU grep warns `stray \\ before d` and looks for a plain `d`.",
        "grep -E '\\d' nums.txt",
        (r) => real(r) && /stray \\ before d/.test(err(r))),
      q("pcre", "\\d in PCRE",
        "Switch to `grep -P`: print the lines of `nums.txt` that are exactly two or three digits.",
        "`grep -P '^\\d{2,3}$' nums.txt` (`-x` also forces a whole-line match).",
        "grep -P '^\\d{2,3}$' nums.txt",
        (r) => got(r, ["42", "428"])),
      q("icase", "The i flag",
        "Match `hello` in `hello.txt` ignoring case: `HELLO`, `Hello` and `hello`.",
        "In grep the i flag is `-i`. In `grep -P` you can also start the pattern with `(?i)`.",
        "grep -i 'hello' hello.txt",
        (r) => got(r, ["HELLO", "Hello", "hello"])),
    ]);

  /* =============================================================== 11 */
  const LOG11 =
    "192.168.0.1 - - [16/Dec/2026:09:00:01 +0000] \"GET /home HTTP/1.1\" 200 512\n" +
    "10.0.0.7 - - [16/Dec/2026:09:00:05 +0000] \"POST /login HTTP/1.1\" 302 0\n" +
    "192.168.0.1 - - [16/Dec/2026:09:01:12 +0000] \"GET /about HTTP/1.1\" 200 1024\n" +
    "172.16.4.20 - - [16/Dec/2026:09:02:40 +0000] \"GET /admin HTTP/1.1\" 500 87\n" +
    "10.0.0.7 - - [16/Dec/2026:09:03:02 +0000] \"GET /missing HTTP/1.1\" 404 120\n";
  add(11,
    "Real tasks with the three classic tools: grep finds, sed rewrites, awk works in columns. " +
    "(Try the JavaScript and Python examples in your browser console or a Python shell; this terminal runs only GNU tools.)",
    "web.log, notes.txt and emails.txt are ready.",
    {
      "web.log": LOG11,
      "notes.txt": "Kickoff on 2026-12-01, review 2026-12-15.\nShip by 2027-01-10 (not 2027-1-10).\n",
      "emails.txt": "ana@carino.systems\nbo@example.com\ncy@mail.example.org\n",
    },
    [
      q("ip", "Pull the IPs",
        "Print the IP address of every line of `web.log`, one per line, in order.",
        "`grep -oE '[0-9]{1,3}(\\.[0-9]{1,3}){3}' web.log`",
        "grep -oE '[0-9]{1,3}(\\.[0-9]{1,3}){3}' web.log",
        (r) => got(r, ["192.168.0.1", "10.0.0.7", "192.168.0.1", "172.16.4.20", "10.0.0.7"])),
      q("dates", "ISO dates",
        "Print every date in `notes.txt` written as YYYY-MM-DD (skip `2027-1-10`).",
        "`[0-9]{4}-[0-9]{2}-[0-9]{2}` with `grep -oE`.",
        "grep -oE '[0-9]{4}-[0-9]{2}-[0-9]{2}' notes.txt",
        (r) => got(r, ["2026-12-01", "2026-12-15", "2027-01-10"])),
      q("domain", "Domains with sed",
        "Use `sed` to print just the domain of each address in `emails.txt`.",
        "Delete everything up to and including the `@`: `sed -E 's/.*@//' emails.txt`.",
        "sed -E 's/.*@//' emails.txt",
        (r) => got(r, ["carino.systems", "example.com", "mail.example.org"])),
      q("get", "awk: the GET paths",
        "Use `awk` to print the path (the 7th field) of every `GET` request in `web.log`.",
        "`awk '/GET/ {print $7}' web.log`",
        "awk '/GET/ {print $7}' web.log",
        (r) => got(r, ["/home", "/about", "/admin", "/missing"])),
      q("errors", "awk: match one field",
        "Print the IP and status of every error (status 4xx or 5xx), like `172.16.4.20 500`. The status is field 9.",
        "`~` matches a field against a regex: `awk '$9 ~ /^[45]/ {print $1, $9}' web.log`.",
        "awk '$9 ~ /^[45]/ {print $1, $9}' web.log",
        (r) => got(r, ["172.16.4.20 500", "10.0.0.7 404"])),
    ]);

  /* =============================================================== 12 */
  const LOG12 =
    "192.168.1.5 - - [x] \"GET /index.html\" 200 2326\n" +
    "10.0.0.7 - - [x] \"POST /login\" 302 0\n" +
    "192.168.1.5 - - [x] \"GET /about.html\" 200 1450\n" +
    "10.0.0.7 - - [x] \"GET /admin\" 403 199\n" +
    "10.0.0.7 - - [x] \"GET /index.html\" 200 2326\n";
  add(12,
    "Put it together on a log and a list of addresses. Build each pattern a piece at a time. " +
    "(Don't try `(a+)+$` on long input here: catastrophic backtracking can freeze this tab, just like a real server.)",
    "access.log and addresses.txt are ready.",
    {
      "access.log": LOG12,
      "addresses.txt": "me@x.com\nnot an email\na@b\nana.lopez+news@carino.systems\n@b.com\na b@c.com\nbo@mail.example.org\n",
    },
    [
      q("extract", "IP | path | status",
        "Rewrite every line of `access.log` as `IP | path | status`, like `192.168.1.5 | /index.html | 200`.",
        "`sed -E 's/^([0-9.]+).*\"[A-Z]+ ([^\"]+)\".* ([0-9]{3}) .*/\\1 | \\2 | \\3/' access.log`",
        "sed -E 's/^([0-9.]+).*\"[A-Z]+ ([^\"]+)\".* ([0-9]{3}) .*/\\1 | \\2 | \\3/' access.log",
        (r) => got(r, ["192.168.1.5 | /index.html | 200", "10.0.0.7 | /login | 302", "192.168.1.5 | /about.html | 200",
          "10.0.0.7 | /admin | 403", "10.0.0.7 | /index.html | 200"])),
      q("bytes", "Add the byte count",
        "Same again, with the byte count (the last number) as a fourth field: `192.168.1.5 | /index.html | 200 | 2326`.",
        "Capture the last number too: `... ([0-9]{3}) ([0-9]+)$/\\1 | \\2 | \\3 | \\4/`.",
        "sed -E 's/^([0-9.]+).*\"[A-Z]+ ([^\"]+)\".* ([0-9]{3}) ([0-9]+)$/\\1 | \\2 | \\3 | \\4/' access.log",
        (r) => got(r, ["192.168.1.5 | /index.html | 200 | 2326", "10.0.0.7 | /login | 302 | 0", "192.168.1.5 | /about.html | 200 | 1450",
          "10.0.0.7 | /admin | 403 | 199", "10.0.0.7 | /index.html | 200 | 2326"])),
      q("valid", "Plausible emails",
        "Print the lines of `addresses.txt` shaped like an email, anchored so the WHOLE line must fit.",
        "`grep -P '^[\\w.+-]+@[\\w-]+\\.[\\w.-]+$' addresses.txt`",
        "grep -P '^[\\w.+-]+@[\\w-]+\\.[\\w.-]+$' addresses.txt",
        (r) => got(r, ["me@x.com", "ana.lopez+news@carino.systems", "bo@mail.example.org"])),
      q("invalid", "The rejects",
        "Now print the lines that do NOT pass that check.",
        "Same pattern with `-v`.",
        "grep -vP '^[\\w.+-]+@[\\w-]+\\.[\\w.-]+$' addresses.txt",
        (r) => got(r, ["not an email", "a@b", "@b.com", "a b@c.com"])),
      q("top", "The busiest IP",
        "Which IP made the most requests in `access.log`? Print one line: its count and the IP.",
        "`grep -oE '^[0-9.]+' access.log | sort | uniq -c | sort -rn | head -n 1`",
        "grep -oE '^[0-9.]+' access.log | sort | uniq -c | sort -rn | head -n 1",
        (r) => real(r) && /^\s*3\s+10\.0\.0\.7\s*$/.test(out(r))),
    ]);
})();
