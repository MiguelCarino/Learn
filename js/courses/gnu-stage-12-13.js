/* =====================================================================
   Carino Learn — course: GNU system, stages 0 and 1
   12  The rest of the text tools  (tac nl fmt pr fold split csplit expand
       unexpand shuf comm ptx tsort paste join numfmt seq)
   13  Bytes, encodings & checksums  (od base32 base64 basenc sum cksum
       md5sum b2sum sha*sum dd shred)
   Plus their labs: "bytes under the microscope" (od grid, base64 bit by
   bit, checksums) and one GNU-terminal quest lab per stage.
   Loads after js/courses/gnu.js, js/labs.js and the terminal UI.
   Styles: css/gnu-stage-12-13.css (every class is g12-*).
   ===================================================================== */

(function () {
  "use strict";

  const C = window.COURSES && window.COURSES["gnu-system"];
  if (!C) return;

  /* ================================================================ 12 */
  const stage12 = {
    n: 0,
    title: "The rest of the text tools",
    tag: "every coreutil, part 1",
    time: "2–3 hrs",
    payoff:
      "GNU text tools, stages 7 to 9, gave you the big reshaping tools. Coreutils has a dozen more small ones, " +
      "each doing one job to lines of text: turn a file upside down, number it, rewrap it, cut it " +
      "into pieces, lay it out in columns, glue two files side by side, find the lines two lists " +
      "share, or count in steps. None of them is hard. The skill is knowing they exist, so you " +
      "reach for one command instead of writing a script.",
    concepts: ["tac", "nl", "seq", "shuf", "numfmt", "fmt", "fold", "pr", "expand / unexpand",
      "split", "csplit", "paste", "join", "comm", "tsort", "ptx"],
    code:
`# Practice files: run these first, in an empty folder
seq 5 > n.txt                            # the numbers 1 to 5, one per line
printf 'ana\\nben\\ncruz\\n' > names.txt
printf '31\\n25\\n40\\n'     > ages.txt
printf 'ana Lima\\nben Oslo\\ndan Rome\\n' > cities.txt
printf 'GNU tools treat text as lines: read a line, change it, write it, move on.\\n' > para.txt

# Order, numbers and sequences
tac n.txt                                # the file bottom-up: 5 4 3 2 1
nl n.txt                                 # number the lines
seq -s, 1 2 9                            # 1,3,5,7,9   (FIRST STEP LAST)
seq -w 8 10                              # 08 09 10    (pad to equal width)
shuf -n 2 n.txt                          # 2 lines picked at random
numfmt --to=iec 1536000                  # 1.5M  (powers of 1024)
numfmt --from=iec 4K                     # 4096

# Layout: wrap, fold, columns, tabs
fmt -w 30 para.txt                       # rewrap at spaces, at most 30 columns
fold -w 30 para.txt                      # cut every 30 columns, even mid-word
pr -3 -t n.txt                           # 3 columns side by side, no page header
printf 'a\\tb\\n' | expand -t 4 | cat -A        # a   b$   the tab became spaces
printf 'a       b\\n' | unexpand -a | cat -A   # a^Ib$    the spaces became a tab

# Cut a file into pieces
split -l 2 n.txt part_                   # part_aa (1 2) part_ab (3 4) part_ac (5)
csplit n.txt /3/                         # xx00 (1 2) and xx01 (3 4 5); prints 4 and 6

# Glue files side by side, compare, join
paste names.txt ages.txt > name-age.txt  # ana<TAB>31 ... line by line
paste -sd+ ages.txt                      # 31+25+40   (all lines into one)
join name-age.txt cities.txt             # ana 31 Lima / ben 25 Oslo
cut -d' ' -f1 cities.txt > visited.txt   # ana ben dan
comm names.txt visited.txt               # 3 columns: only left, only right, both
comm -12 names.txt visited.txt           # just the lines in both: ana ben

# Order by dependencies, and index every word
printf 'libc app\\nlibm app\\nlibc libm\\n' | tsort   # libc libm app
printf 'free software\\n' | ptx                    # each word as a keyword`,
    lang: "bash",
    walkthrough: [
      "**The practice files** — `seq 5` prints 1 to 5, one per line. The `printf` lines make three tiny lists and one long line of prose. Every later command works on these, so you can compare its output with the input.",
      "**`tac n.txt`** — `cat` spelled backwards, and it does the opposite: prints the **last line first**. Handy for logs, where the newest entry is at the bottom.",
      "**`nl n.txt`** — **n**umber **l**ines. It right-aligns the number in 6 columns and puts a tab before the text. By default it skips blank lines; `nl -ba` numbers every line, like `cat -n`.",
      "**`seq -s, 1 2 9`** — `seq` counts. With three numbers they mean **first, step, last**, so this is 1, 3, 5, 7, 9. **`-s,`** joins them with commas instead of newlines. **`seq -w 8 10`** pads with zeros to equal **w**idth: `08 09 10`, useful for file names that must sort correctly.",
      "**`shuf -n 2`** — shuffles lines into a random order and **`-n 2`** keeps only two: a quick way to pick random samples, winners or test data. Your output will differ from anyone else's.",
      "**`numfmt`** — converts numbers to and from human units. **`--to=iec`** uses powers of 1024 (K, M, G as `ls -lh` shows them), so 1536000 becomes `1.5M`; **`--to=si`** uses powers of 1000. **`--from=iec 4K`** goes the other way: `4096`.",
      "**`fmt -w 30`** — rewraps paragraphs so no line is longer than 30 columns, breaking only at spaces, and joins short lines back together. Good for tidying text you'll email or put in a commit message.",
      "**`fold -w 30`** — cuts lines at **exactly** 30 columns, even in the middle of a word. Add **`-s`** to break at the last space instead. Use `fold` when a device or format has a hard line-length limit.",
      "**`pr -3 -t`** — `pr` formats text for printing: page headers, page numbers, columns. **`-3`** lays the lines out in 3 columns (down, then across), and **`-t`** drops the header and trailer so only the columns remain.",
      "**`expand -t 4`** turns each tab into spaces, with tab stops every 4 columns; **`unexpand -a`** does the reverse, turning runs of spaces that reach a tab stop into tabs (without `-a` it only converts leading spaces). **`cat -A`** makes the difference visible: a tab shows as `^I` and each line end as `$`.",
      "**`split -l 2 n.txt part_`** — cuts a file into pieces of 2 lines named `part_aa`, `part_ab`, `part_ac`. **`-b 10M`** splits by size instead, for example to fit a big file on small media; `cat part_* > whole` puts it back together, because the names sort in order.",
      "**`csplit n.txt /3/`** — **c**ontext split: cuts where a line matches the regex `3`. `xx00` gets the lines before the match and `xx01` the rest. It prints the byte size of each piece (4 and 6); **`-s`** keeps it quiet.",
      "**`paste names.txt ages.txt`** — glues files **side by side**: line 1 of each, joined by a tab, then line 2, and so on. **`paste -sd+`** (**s**erial) instead joins all lines of **one** file into a single line with `+` between them; pipe that to `bc` and you have a sum.",
      "**`join name-age.txt cities.txt`** — like a database join: for every first field that appears in **both** files, print it once followed by the rest of both lines. `cruz` (no city) and `dan` (no age) drop out. Both files **must be sorted** on that field.",
      "**`comm names.txt visited.txt`** — compares two **sorted** lists and prints three columns: lines only in the first file, lines only in the second (one tab in), lines in both (two tabs in). **`-12`** hides columns 1 and 2, leaving only the shared lines; **`-23`** would leave only what the first file has that the second lacks.",
      "**`tsort`** — **t**opological **sort**. Each input pair `A B` means 'A must come before B'. It prints an order that respects every pair: the order you'd build libraries in, or run tasks that depend on each other. If the pairs form a loop, it says so.",
      "**`ptx`** — makes a **p**ermu**t**ed inde**x**: every word of the input becomes a keyword, shown in a middle column with its context to the left and right. It was built for printed book indexes; today it's mostly a curiosity, but it is still part of coreutils.",
    ],
    exercise:
      "In an empty folder, make the practice files from the code above, then:\n" +
      "  1. Print `n.txt` bottom-up, then number its lines with `nl`.\n" +
      "  2. Use `seq -w 1 12` to print 01 to 12, and `pr -4 -t` to lay them out in 4 columns.\n" +
      "  3. Split `n.txt` into 2-line pieces, then rebuild it with `cat part_* > back.txt` and\n" +
      "     prove it matches with `cmp n.txt back.txt` (no output means identical).\n" +
      "  4. Build `name-age.txt` with `paste`, then `join` it with `cities.txt`.\n" +
      "  5. With `comm`, print the names that are in `names.txt` but not in `visited.txt`.",
    drills: [
      "Add up the numbers 1 to 100 with `seq 100 | paste -sd+ | bc` (the answer is 5050).",
      "Run `ls -l /usr/bin | awk 'NR > 1 {print $5}' | numfmt --to=iec | tail -n 5` and read the sizes in human units. (`NR > 1` skips the `total` line: without it, `numfmt` stops at once with `invalid number: ''`.)",
      "Explain why `comm` and `join` give wrong results on unsorted input, then fix it with `sort -o names.txt names.txt`.",
      "Run `fold -s -w 20 names.txt` and `fmt -w 20 names.txt` and spot the difference in how they treat the existing line breaks: `fold` keeps every one, `fmt` joins the short lines into one paragraph. Then try both on `para.txt`: `fold -s` leaves a space at the end of each line it breaks, `fmt` doesn't.",
      "Pick 3 random words from `/usr/share/dict/words` with `shuf -n 3`. Run it twice.",
      "Write three `A B` pairs for getting dressed (socks shoes, shirt jacket, ...) and let `tsort` find an order.",
    ],
    note:
      "`comm` and `join` read their inputs in one pass and assume both are sorted the same way. " +
      "Feed them unsorted files and they still print something, just wrong or incomplete. GNU's " +
      "versions add a warning such as `comm: file 1 is not in sorted order` and exit with status 1 " +
      "when they notice, but the bad lines are printed anyway, so check the status in scripts. " +
      "Sort with the same locale the tool will use: if your shell has `LC_ALL=C` in one place and a " +
      "UTF-8 locale in another, `sort` and `comm` can disagree about the order. When in doubt, run " +
      "both under the same setting, for example `LC_ALL=C sort` and `LC_ALL=C comm`.",
  };

  /* ================================================================ 13 */
  const stage13 = {
    n: 1,
    title: "Bytes, encodings & checksums",
    tag: "every coreutil, part 2",
    time: "2–3 hrs",
    payoff:
      "Under every text file is a row of bytes, numbers from 0 to 255. This stage gives you the " +
      "tools that work at that level: `od` shows the bytes themselves, `base64` and friends turn " +
      "any bytes into plain letters that survive email and web forms, checksums give a file a " +
      "short fingerprint so you can tell whether it changed, and `dd` copies raw bytes in blocks. " +
      "It ends with `shred`, and why overwriting a file is not the same as erasing it.",
    concepts: ["od -c / -t x1", "UTF-8 bytes", "base64", "base32", "basenc", "cksum", "sum",
      "md5sum", "sha1sum", "sha224sum", "sha256sum", "sha384sum", "sha512sum", "b2sum",
      "sha256sum -c", "dd", "shred"],
    code:
`printf 'Hi!\\n' > hi.txt                  # 4 bytes: H, i, !, newline

# Look at the bytes
od -c hi.txt                             # as characters:  H   i   !  \\n
od -A d -t x1 hi.txt                     # decimal offsets, hex bytes: 48 69 21 0a
od -A n -t u1 hi.txt                     # no offsets, decimal bytes: 72 105 33 10
printf 'é' | od -A n -t x1               # c3 a9: one character, two UTF-8 bytes

# Encode bytes as plain text (NOT encryption: anyone can decode it)
base64 hi.txt                            # SGkhCg==
echo SGkhCg== | base64 -d                # Hi!
base32 hi.txt                            # JBUSCCQ=
basenc --base16 hi.txt                   # 4869210A
printf '\\xfb\\xff' | basenc --base64url   # -_8=   (plain base64 gives +/8=)

# Checksums: a short fingerprint of the bytes
cksum hi.txt                             # 2782050392 4 hi.txt  (CRC, size, name)
sum hi.txt                               # 49213 1 hi.txt  (old 16-bit sum, 1K blocks)
md5sum hi.txt                            # 128 bits: broken for security
sha1sum hi.txt                           # 160 bits: broken for security
sha256sum hi.txt                         # 256 bits: the usual choice today
sha224sum hi.txt; sha384sum hi.txt; sha512sum hi.txt; b2sum hi.txt
sha256sum hi.txt > hi.sha256             # save the fingerprint...
sha256sum -c hi.sha256                   # ...check it later: hi.txt: OK
printf 'Ho!\\n' > hi.txt                  # change one character
sha256sum -c hi.sha256                   # hi.txt: FAILED  (exit status 1)
cksum -a sha256 hi.txt                   # coreutils 9: cksum does every algorithm

# dd: copy bytes in blocks
dd if=/dev/zero of=zeros.bin bs=1K count=4        # 4096 zero bytes, with a report
dd if=hi.txt bs=1 skip=1 count=2 status=none      # skip 1 byte, copy 2: o!
dd if=/dev/urandom of=key.bin bs=16 count=1 status=none
od -A n -t x1 key.bin                    # 16 random bytes, in hex
#   sudo dd if=image.iso of=/dev/sdX bs=4M status=progress conv=fsync
#   (writes an image over a WHOLE USB stick: check the name with lsblk first)

# shred: overwrite a file's bytes before deleting it
shred -v -n 1 -u zeros.bin               # 1 pass of random data, then remove it`,
    lang: "bash",
    walkthrough: [
      "**`printf 'Hi!\\n' > hi.txt`** — makes a 4-byte file. The `\\n` at the end is a real byte (number 10), the newline. `echo` adds one too, which is why `echo Hi! | wc -c` says 4, not 3.",
      "**`od -c hi.txt`** — **o**ctal **d**ump, despite the name, can show bytes many ways. **`-c`** shows each byte as a character, with escapes like `\\n` for the invisible ones. The left column is the **offset** (position) in octal; the last line, `0000004`, is the total length.",
      "**`od -A d -t x1`** — **`-A d`** prints offsets in decimal, **`-t x1`** prints each byte (1 byte at a time) as two hex digits: `48 69 21 0a`. **`-t u1`** gives plain decimal numbers and **`-A n`** hides the offsets. Hex is the usual way to talk about bytes: two digits per byte, always.",
      "**`printf 'é' | od -A n -t x1`** — shows that a character is not always a byte. In UTF-8, the encoding nearly every Linux system uses, `é` is the two bytes `c3 a9`. That's why `wc -c` (bytes) and `wc -m` (characters) can disagree.",
      "**`base64 hi.txt`** — rewrites any bytes using only 64 safe characters (A-Z, a-z, 0-9, `+`, `/`), so binary data can travel inside email, JSON or a web form. It takes **3 bytes (24 bits) at a time and outputs 4 characters** of 6 bits each, so the output is a third larger. `=` signs pad the end when the length isn't a multiple of 3. The lab below shows the bits.",
      "**`base64 -d`** — decodes. Since anyone can do this, base64 hides nothing: it's an **encoding**, not encryption. Treat a base64 password in a config file as a plain password.",
      "**`base32`** uses 32 characters (A-Z and 2-7), safe where case is lost; **`basenc`** is the general tool: **`--base16`** (hex), **`--base64url`** (uses `-` and `_` instead of `+` and `/`, safe in URLs and file names), `--base32hex`, `--z85` and more.",
      "**`cksum`** — prints a **CRC** (cyclic redundancy check, a 32-bit error-detecting code), the byte count and the name. **`sum`** is an even older 16-bit checksum. Both catch accidental damage, like a bad copy, but are trivial to forge on purpose.",
      "**`md5sum`, `sha1sum`** — cryptographic hashes: any change, even one bit, gives a completely different result, and you can't work backwards from the hash to the file. But both are **broken for security**: researchers can now make two different files with the same MD5 or SHA-1 hash (SHA-1's first public collision was in 2017). They're still fine for spotting **accidental** corruption, where nobody is trying to fool you.",
      "**`sha256sum`** — SHA-256, part of the SHA-2 family, is what most downloads publish today. **`sha224sum`, `sha384sum`, `sha512sum`** are the other SHA-2 sizes, and **`b2sum`** is BLAKE2b, a fast modern hash. All of these are still considered safe today. A longer one is not 'more correct', it's just a different (and longer) fingerprint, so always check with the same algorithm the publisher used.",
      "**`sha256sum hi.txt > hi.sha256`** then **`sha256sum -c hi.sha256`** — save fingerprints in a list, then **`-c`** (check) re-hashes each file named in the list and prints `OK` or `FAILED`. This is exactly how you verify a downloaded `SHA256SUMS` file: `sha256sum -c SHA256SUMS`.",
      "**After changing one character**, `-c` prints `FAILED`, adds a `WARNING: 1 computed checksum did NOT match` line and exits with status 1, so a script can stop on it. A checksum only proves anything if you got it from somewhere the attacker can't reach, such as a signed file or the project's own site over HTTPS.",
      "**`cksum -a sha256`** — since coreutils 9.0, `cksum` can compute every algorithm above with **`-a`** (`md5`, `sha1`, `sha256`, `blake2b`, ...). It prints a tagged line like `SHA256 (hi.txt) = ...`, which says which algorithm made it.",
      "**`dd if=/dev/zero of=zeros.bin bs=1K count=4`** — `dd` copies from **`if=`** (input file) to **`of=`** (output file) in blocks of **`bs=`** bytes, **`count=`** blocks. `/dev/zero` is an endless supply of zero bytes, so this makes a 4096-byte file. dd reports `4+0 records in` / `4+0 records out` on stderr: whole blocks + partial blocks.",
      "**`dd ... bs=1 skip=1 count=2`** — with 1-byte blocks, **`skip=`** jumps over input and **`count=`** limits how much is copied, so this reads bytes 1 and 2. **`status=none`** hides the report. **`/dev/urandom`** gives random bytes: 16 of them make a random key.",
      "**`dd of=/dev/sdX`** (shown commented out) — writing to a **device** instead of a file replaces the whole disk's contents, with no confirmation. It's how you write an installer image to a USB stick. **`status=progress`** shows progress and **`conv=fsync`** makes dd wait until the data is really on the stick. Check the device name with `lsblk` first, every time.",
      "**`shred -v -n 1 -u`** — overwrites the file's bytes **`-n 1`** time with random data, then (**`-u`**) renames and deletes it; **`-v`** shows each step. This only helps if the new bytes land where the old ones were. On SSDs and USB sticks the drive writes to fresh flash cells and keeps the old ones until it erases them later. On copy-on-write file systems such as Btrfs (the default on Fedora Workstation), in journaling modes that also journal file data, and in snapshots and backups, the old bytes also survive elsewhere. See the note below.",
    ],
    exercise:
      "In an empty folder:\n" +
      "  1. Make hi.txt as in the code and look at it with `od -c` and `od -t x1`.\n" +
      "     Which hex number is the newline?\n" +
      "  2. Encode it with `base64`, decode the result with `base64 -d`, and compare\n" +
      "     with `cmp`.\n" +
      "  3. Run `sha256sum hi.txt > hi.sha256`, change one letter in hi.txt, and run\n" +
      "     `sha256sum -c hi.sha256; echo $?`. Note the status.\n" +
      "  4. Make a 1 MiB file of random bytes with\n" +
      "     `dd if=/dev/urandom of=rand.bin bs=1M count=1`, check its size with\n" +
      "     `ls -l`, and its first 16 bytes with `od -A d -t x1 -N 16 rand.bin`.\n" +
      "  5. Compare the sha256sum and md5sum of rand.bin: how many hex digits each?",
    drills: [
      "Print the bytes of a UTF-8 emoji with `printf '😀' | od -A n -t x1` and count them.",
      "Run `printf 'abc' | base64` and `printf 'abcd' | base64`: why does one end in `=` and the other in `==`?",
      "Decode `bWVldCBhdCBub29uCg==` with `base64 -d`. What does this tell you about base64 as a way to hide secrets?",
      "Hash an empty file with `sha256sum /dev/null`. The result is the same on every computer: why?",
      "Explain in two sentences why MD5 is fine for checking a copied backup but not for checking a download from a mirror you don't trust.",
      "Use `dd if=/dev/zero bs=1M count=100 | sha256sum` and read dd's speed report on stderr.",
    ],
    note:
      "Don't trust `shred` to destroy data on modern storage. Its own manual warns that it " +
      "can't work where the file system doesn't overwrite data in place: log-structured and " +
      "journaling file systems (ext3 and ext4 in `data=journal` mode, for example), RAID, " +
      "snapshots, network file systems that cache data (such as NFS) and compressed file systems. " +
      "Copy-on-write file systems like Btrfs, the default on Fedora Workstation, belong in the same " +
      "group, and backups keep their own copies anyway. SSDs and " +
      "flash drives add their own layer: wear leveling sends every write to fresh cells and keeps " +
      "the old ones until it gets around to erasing them, out of the operating system's reach. " +
      "What works instead: encrypt the disk from the start (Fedora's installer offers this), so " +
      "deleted data is unreadable without the key; and to wipe a whole drive before giving it " +
      "away, use the drive's own secure-erase or sanitize command (on Linux, through tools such " +
      "as `blkdiscard --secure`, `hdparm` or `nvme-cli`) rather than overwriting it file by file.",
  };

  C.stages.push(stage12, stage13);

  /* =================================================================
     Labs
     ================================================================= */
  const LABS = (window.COURSE_MINILABS = window.COURSE_MINILABS || {});
  const L = (LABS["gnu-system"] = LABS["gnu-system"] || []);

  const esc = (s) =>
    String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  const fmt = (s) => esc(s)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>");
  let uid = 0;
  const nextId = (p) => `g12-${p}-${++uid}`;

  // The lab styles live in their own file; link it once if the page hasn't.
  function ensureCss() {
    try {
      if (typeof document === "undefined") return;
      if (document.querySelector('link[href*="gnu-stage-12-13.css"]')) return;
      const l = document.createElement("link");
      l.rel = "stylesheet";
      l.href = "css/gnu-stage-12-13.css";
      document.head.appendChild(l);
    } catch (e) { /* styling is optional */ }
  }

  /* ---------------------------------------------------------------
     Byte helpers and in-page hashes (used when the GNU engine or its
     checksum commands are not loaded, so the lab always works).
     --------------------------------------------------------------- */
  function utf8Bytes(s) {
    const out = [];
    for (const ch of s) {
      let c = ch.codePointAt(0);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
      else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
      else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    return out;
  }
  const hex2 = (b) => (b < 16 ? "0" : "") + b.toString(16);

  function sha256(bytes) {
    const K = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
    const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    const m = bytes.slice();
    const bitLen = bytes.length * 8;
    m.push(0x80);
    while (m.length % 64 !== 56) m.push(0);
    for (let i = 7; i >= 0; i--) m.push(i >= 4 ? Math.floor(bitLen / 2 ** (8 * i)) & 255 : (bitLen >>> (8 * i)) & 255);
    const W = new Array(64);
    const rotr = (x, n) => (x >>> n) | (x << (32 - n));
    for (let off = 0; off < m.length; off += 64) {
      for (let i = 0; i < 16; i++) W[i] = (m[off + 4 * i] << 24) | (m[off + 4 * i + 1] << 16) | (m[off + 4 * i + 2] << 8) | m[off + 4 * i + 3];
      for (let i = 16; i < 64; i++) {
        const s0 = rotr(W[i - 15], 7) ^ rotr(W[i - 15], 18) ^ (W[i - 15] >>> 3);
        const s1 = rotr(W[i - 2], 17) ^ rotr(W[i - 2], 19) ^ (W[i - 2] >>> 10);
        W[i] = (W[i - 16] + s0 + W[i - 7] + s1) | 0;
      }
      let [a, b, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) {
        const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const ch = (e & f) ^ (~e & g);
        const t1 = (h + S1 + ch + K[i] + W[i]) | 0;
        const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const mj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + mj) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
      H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }
    return H.map((x) => (x >>> 0).toString(16).padStart(8, "0")).join("");
  }

  function md5(bytes) {
    const S = [7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
      5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
      4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
      6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21];
    const K = [];
    for (let i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) | 0;
    const m = bytes.slice();
    const bitLen = bytes.length * 8;
    m.push(0x80);
    while (m.length % 64 !== 56) m.push(0);
    for (let i = 0; i < 8; i++) m.push(i < 4 ? (bitLen >>> (8 * i)) & 255 : Math.floor(bitLen / 2 ** (8 * i)) & 255);
    let a0 = 0x67452301, b0 = 0xefcdab89 | 0, c0 = 0x98badcfe | 0, d0 = 0x10325476;
    const M = new Array(16);
    for (let off = 0; off < m.length; off += 64) {
      for (let i = 0; i < 16; i++) M[i] = m[off + 4 * i] | (m[off + 4 * i + 1] << 8) | (m[off + 4 * i + 2] << 16) | (m[off + 4 * i + 3] << 24);
      let A = a0, B = b0, Cc = c0, D = d0;
      for (let i = 0; i < 64; i++) {
        let F, g;
        if (i < 16) { F = (B & Cc) | (~B & D); g = i; }
        else if (i < 32) { F = (D & B) | (~D & Cc); g = (5 * i + 1) % 16; }
        else if (i < 48) { F = B ^ Cc ^ D; g = (3 * i + 5) % 16; }
        else { F = Cc ^ (B | ~D); g = (7 * i) % 16; }
        F = (F + A + K[i] + M[g]) | 0;
        A = D; D = Cc; Cc = B;
        B = (B + ((F << S[i]) | (F >>> (32 - S[i])))) | 0;
      }
      a0 = (a0 + A) | 0; b0 = (b0 + B) | 0; c0 = (c0 + Cc) | 0; d0 = (d0 + D) | 0;
    }
    return [a0, b0, c0, d0].map((x) => [0, 8, 16, 24].map((s) => hex2((x >>> s) & 255)).join("")).join("");
  }

  // POSIX cksum: CRC-32 (polynomial 0x04C11DB7, MSB first) over the data,
  // then over the length in as few bytes as needed, then inverted.
  const CRC_T = (() => {
    const t = new Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i << 24;
      for (let k = 0; k < 8; k++) c = c & 0x80000000 ? (c << 1) ^ 0x04c11db7 : c << 1;
      t[i] = c >>> 0;
    }
    return t;
  })();
  function cksum(bytes) {
    let crc = 0;
    const step = (b) => { crc = ((crc << 8) ^ CRC_T[((crc >>> 24) ^ b) & 255]) >>> 0; };
    bytes.forEach(step);
    for (let n = bytes.length; n > 0; n = Math.floor(n / 256)) step(n & 255);
    return String((~crc) >>> 0) + " " + bytes.length;
  }

  const LOCAL = { sha256sum: sha256, md5sum: md5, cksum: cksum };

  /* ---------------------------------------------------------------
     od rendering, the way GNU od prints it (16 bytes a line, "*" for
     repeated lines, total length on the last line).
     --------------------------------------------------------------- */
  const OD_ESC = { 0: "\\0", 7: "\\a", 8: "\\b", 9: "\\t", 10: "\\n", 11: "\\v", 12: "\\f", 13: "\\r" };
  const OD_FMT = {
    c: { flag: "-c", label: "characters", w: 4,
      f: (b) => OD_ESC[b] || (b >= 32 && b < 127 ? String.fromCharCode(b) : b.toString(8).padStart(3, "0")) },
    x1: { flag: "-t x1", label: "hex", w: 3, f: (b) => hex2(b) },
    u1: { flag: "-t u1", label: "decimal", w: 4, f: (b) => String(b) },
    o1: { flag: "-t o1", label: "octal", w: 4, f: (b) => b.toString(8).padStart(3, "0") },
  };
  function odText(bytes, key) {
    const F = OD_FMT[key];
    const off = (n) => String(n).padStart(7, "0");
    const lines = [];
    let prev = null, starred = false;
    for (let i = 0; i < bytes.length; i += 16) {
      const row = bytes.slice(i, i + 16);
      const sig = row.join(",");
      if (sig === prev && row.length === 16) {
        if (!starred) { lines.push("*"); starred = true; }
        continue;
      }
      prev = sig; starred = false;
      lines.push(off(i) + row.map((b) => F.f(b).padStart(F.w)).join(""));
    }
    lines.push(off(bytes.length));
    return lines.join("\n");
  }

  const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  function base64(bytes) {
    let s = "";
    for (let i = 0; i < bytes.length; i += 3) {
      const n = Math.min(3, bytes.length - i);
      const v = (bytes[i] << 16) | ((bytes[i + 1] || 0) << 8) | (bytes[i + 2] || 0);
      for (let k = 0; k < 4; k++) s += k * 6 < n * 8 ? B64[(v >> (18 - 6 * k)) & 63] : "=";
    }
    return s;
  }

  // A shell-safe way to show the typed text as a printf command line.
  function printfLine(text, nl) {
    const body = text.replace(/\\/g, "\\\\").replace(/%/g, "%%").replace(/\n/g, "\\n").replace(/\t/g, "\\t");
    return "printf " + (text[0] === "-" ? "-- " : "") + "'" + (body + (nl ? "\\n" : "")).replace(/'/g, "'\\''") + "'";
  }

  /* ---------------------------------------------------------------
     A GNU terminal with quests, or a polite message when the engine or
     the terminal UI failed to load.
     --------------------------------------------------------------- */
  function mountTerm(host, opts) {
    ensureCss();
    const G = window.GNUSH;
    const fail = (why) => {
      host.innerHTML =
        `<div class="g12-fail" role="status"><b>The GNU terminal failed to load</b>, so this lab ` +
        `can't run right now${why ? ` (${esc(why)})` : ""}. Reload the page to try again; every ` +
        `command in the stage above also works in any GNU/Linux terminal.</div>`;
      return null;
    };
    if (!G || typeof G.mountTerminal !== "function") return fail("");
    try { return G.mountTerminal(host, opts); }
    catch (e) { return fail(e && e.message ? e.message : String(e)); }
  }
  const outOf = (r) => (r && typeof r.stdout === "string" ? r.stdout : "");
  const readF = (sh, p) => { try { return sh.fs.read(p); } catch (e) { return null; } };
  const existsF = (sh, p) => { try { return !!sh.fs.exists(p); } catch (e) { return false; } };
  const lines = (s) => String(s).replace(/\s+$/, "").split("\n").map((x) => x.replace(/\s+$/, ""));
  const sameLines = (got, want) => lines(got).join("\n") === lines(want).join("\n");
  const ran = (r, name) => !!(r && Array.isArray(r.trace) &&
    r.trace.some((t) => t && t.cmd === name && t.status === 0));

  /* ---- lab: GNU terminal, stage 0 ------------------------------ */
  const T12 = "/home/learner/text/";
  L.push({
    at: 0,
    title: "Try it in the GNU terminal: the rest of the text tools",
    blurb:
      "A real shell running in your browser, with practice files in `~/text`. Each quest is " +
      "checked against what your command actually printed or left on disk, so any command that " +
      "gets the right answer counts. Type `ls` to start, and `cat` a file before you change it.",
    mount(host) {
      mountTerm(host, {
        compact: true,
        rows: 14,
        storageKey: "gnu-12",
        cwd: "/home/learner/text",
        intro:
          "Practice files for stage 0 are here in ~/text: todo.txt, staff.txt, oncall.txt,\n" +
          "phones.txt, roles.txt, hours.txt, sizes.txt and steps.txt. Try: ls, then cat todo.txt\n",
        files: {
          [T12 + "todo.txt"]: "buy milk\ncall mom\nfix bike\nwater plants\n",
          [T12 + "staff.txt"]: "ana\nben\ncruz\ndan\n",
          [T12 + "oncall.txt"]: "ben\ndan\nelena\n",
          [T12 + "phones.txt"]: "ana 555-0101\nben 555-0102\ndan 555-0104\nelena 555-0105\n",
          [T12 + "roles.txt"]: "ben driver\ndan cook\nelena medic\n",
          [T12 + "hours.txt"]: "6\n8\n7\n4\n",
          [T12 + "sizes.txt"]: "1024\n1536000\n5368709120\n",
          [T12 + "steps.txt"]: "configure make\ndownload configure\nmake install\n",
        },
        quests: [
          {
            id: "tac",
            title: "Upside down",
            goal: "Print `todo.txt` with its last line first.",
            hint: "`cat` backwards is a command too.",
            solution: "tac todo.txt",
            check: (r) => sameLines(outOf(r), "water plants\nfix bike\ncall mom\nbuy milk"),
          },
          {
            id: "paste",
            title: "One line of hours",
            goal: "Join the lines of `hours.txt` into a single line with `+` between them: `6+8+7+4`.",
            hint: "`paste` with `-s` (serial) and `-d` (delimiter).",
            solution: "paste -sd+ hours.txt",
            check: (r) => outOf(r).trim() === "6+8+7+4",
          },
          {
            id: "comm",
            title: "On staff and on call",
            goal: "Print only the names that are in **both** `staff.txt` and `oncall.txt` (both files are already sorted).",
            hint: "`comm` prints three columns; hide the first two.",
            solution: "comm -12 staff.txt oncall.txt",
            check: (r) => sameLines(outOf(r), "ben\ndan"),
          },
          {
            id: "join",
            title: "Phone book with roles",
            goal: "Join `phones.txt` and `roles.txt` on their first field, so each line reads `name phone role`.",
            hint: "`join FILE1 FILE2` matches the first field of each line.",
            solution: "join phones.txt roles.txt",
            check: (r) => sameLines(outOf(r), "ben 555-0102 driver\ndan 555-0104 cook\nelena 555-0105 medic"),
          },
          {
            id: "split",
            title: "Two lines per piece",
            goal: "Split `todo.txt` into 2-line files named `part_aa` and `part_ab`.",
            hint: "`split -l` takes the number of lines, then the file, then the name prefix.",
            solution: "split -l 2 todo.txt part_",
            check: (r, sh) => readF(sh, T12 + "part_aa") === "buy milk\ncall mom\n" &&
              readF(sh, T12 + "part_ab") === "fix bike\nwater plants\n",
          },
          {
            id: "numfmt",
            title: "Sizes for humans",
            goal: "Turn the byte counts in `sizes.txt` into powers-of-1024 units: `1.0K`, `1.5M`, `5.0G`.",
            hint: "`numfmt --to=...` reads numbers from standard input or its arguments.",
            solution: "numfmt --to=iec < sizes.txt",
            check: (r) => sameLines(outOf(r), "1.0K\n1.5M\n5.0G"),
          },
          {
            id: "tsort",
            title: "Build order",
            goal: "Each line of `steps.txt` says `A B`: A must happen before B. Print all four steps in a valid order.",
            hint: "A topological sort.",
            solution: "tsort steps.txt",
            check: (r) => sameLines(outOf(r), "download\nconfigure\nmake\ninstall"),
          },
        ],
      });
    },
  });

  /* ---- lab: bytes under the microscope (stage 1) ---------------- */
  L.push({
    at: 1,
    title: "Bytes under the microscope",
    blurb:
      "Type anything. See it as the bytes `od` would show, watch `base64` regroup those bytes " +
      "from 8-bit into 6-bit pieces and look each one up in its 64-letter alphabet, then change " +
      "one character and see every checksum change completely.",
    mount(host) {
      ensureCss();
      const idIn = nextId("in"), idNl = nextId("nl"), idB = nextId("b");
      const state = { text: "Hi!", nl: true, view: "c", b: null, bEdited: false, flipAt: 0 };
      host.innerHTML = `
        <div class="viz g12-mic">
          <div class="g12-inrow">
            <div class="g12-field">
              <label class="gnu-slot-name" for="${idIn}">your text</label>
              <input id="${idIn}" class="g12-in" type="text" maxlength="60" spellcheck="false"
                autocomplete="off" autocapitalize="off" value="${esc(state.text)}">
            </div>
            <label class="g12-chk" for="${idNl}">
              <input id="${idNl}" type="checkbox" checked>
              <span>end with a newline, like <code>echo</code> does</span>
            </label>
          </div>

          <section class="g12-sec" aria-labelledby="${idIn}-h1">
            <h4 class="g12-h" id="${idIn}-h1"><span class="g12-k">1</span> The bytes, as <code>od</code> sees them</h4>
            <div class="g12-seg" role="group" aria-label="How od prints each byte">
              ${Object.keys(OD_FMT).map((k) => `<button type="button" class="viz-btn mono" data-v="${k}"
                aria-pressed="${k === state.view}">${esc(OD_FMT[k].flag)} <span class="g12-seg-l">${esc(OD_FMT[k].label)}</span></button>`).join("")}
            </div>
            <div class="gnu-cmdline"><span class="prompt">$</span> <code data-r="odcmd"></code></div>
            <div class="g12-bytes" data-r="bytes" role="list" aria-label="Bytes of your text"></div>
            <pre class="g12-od" data-r="od" aria-label="od output"></pre>
            <p class="g12-say" data-r="sayBytes" aria-live="polite"></p>
          </section>

          <section class="g12-sec" aria-labelledby="${idIn}-h2">
            <h4 class="g12-h" id="${idIn}-h2"><span class="g12-k">2</span> <code>base64</code>, bit by bit</h4>
            <p class="g12-lead">Every 3 bytes are 24 bits. base64 reads them as four 6-bit numbers (0 to 63) and writes the letter at that position in its alphabet.</p>
            <div class="g12-groups" data-r="groups"></div>
            <div class="g12-alpha" data-r="alpha" aria-hidden="true"></div>
            <div class="gnu-cmdline g12-result"><span class="prompt">$</span> <code data-r="b64cmd"></code></div>
            <p class="g12-say" data-r="sayB64" aria-live="polite"></p>
          </section>

          <section class="g12-sec" aria-labelledby="${idIn}-h3">
            <h4 class="g12-h" id="${idIn}-h3"><span class="g12-k">3</span> One character changed, every checksum changed</h4>
            <div class="g12-inrow">
              <div class="g12-field">
                <label class="gnu-slot-name" for="${idB}">a copy with a change</label>
                <input id="${idB}" class="g12-in" type="text" maxlength="60" spellcheck="false"
                  autocomplete="off" autocapitalize="off">
              </div>
              <button type="button" class="viz-btn" data-a="flip">Change one character</button>
              <button type="button" class="viz-btn" data-a="same">Make them identical</button>
            </div>
            <div class="g12-hashes" data-r="hashes"></div>
            <p class="g12-src" data-r="src"></p>
            <p class="g12-say" data-r="sayHash" aria-live="polite"></p>
          </section>
        </div>`;

      const $ = (sel) => host.querySelector(sel);
      const inA = $("#" + idIn), inNl = $("#" + idNl), inB = $("#" + idB);

      // One sandbox shell for the real checksum commands, made on first use.
      let shell = null, shellTried = false;
      function runReal(cmd, text) {
        const G = window.GNUSH;
        if (!G || !G.commands || !G.commands[cmd] || typeof G.createShell !== "function") return null;
        if (!shellTried) {
          shellTried = true;
          try { shell = G.createShell({}); } catch (e) { shell = null; }
        }
        if (!shell) return null;
        try {
          // the engine's stdin is a byte string: one char per UTF-8 byte
          const r = shell.run(cmd, { stdin: String.fromCharCode.apply(null, utf8Bytes(text)) });
          if (!r || r.status !== 0) return null;
          const out = String(r.stdout || "").trim();
          if (cmd === "cksum") {
            const m = /^(\d+)\s+(\d+)/.exec(out);
            return m ? m[1] + " " + m[2] : null;
          }
          const m = /^([0-9a-f]{32,128})\b/.exec(out);
          return m ? m[1] : null;
        } catch (e) { return null; }
      }

      function flipChar(t, i) {
        const chars = [...t];
        if (!chars.length) return "x";
        const k = i % chars.length;
        const c = chars[k];
        let n;
        if (/[a-z]/.test(c)) n = c.toUpperCase();
        else if (/[A-Z]/.test(c)) n = c.toLowerCase();
        else if (/[0-9]/.test(c)) n = String((+c + 1) % 10);
        else if (c === "?") n = "!";
        else n = "?";
        chars[k] = n;
        return chars.join("");
      }

      function full(t) { return t + (state.nl ? "\n" : ""); }

      function paintBytes() {
        const t = full(state.text);
        const bytes = utf8Bytes(t);
        const F = OD_FMT[state.view];
        host.querySelectorAll("[data-v]").forEach((b) =>
          b.setAttribute("aria-pressed", String(b.dataset.v === state.view)));
        $('[data-r="odcmd"]').textContent = `${printfLine(state.text, state.nl)} | od -A d ${F.flag}`;
        // one group per character, holding that character's bytes
        let off = 0;
        const cells = [];
        for (const ch of t) {
          const bs = utf8Bytes(ch);
          const shown = ch === "\n" ? "newline" : ch === "\t" ? "tab" : ch === " " ? "space" : ch;
          const label = `${shown}: ${bs.length} byte${bs.length > 1 ? "s" : ""}, ` +
            bs.map((b) => hex2(b)).join(" ") + " in hex";
          cells.push(`<div class="g12-ch${bs.length > 1 ? " g12-multi" : ""}" role="listitem" aria-label="${esc(label)}">
            <div class="g12-ch-row">${bs.map((b, j) => `
              <div class="g12-byte"><span class="g12-off">${off + j}</span><span class="g12-val">${esc(F.f(b))}</span></div>`).join("")}
            </div>
            <div class="g12-glyph">${esc(shown)}${bs.length > 1 ? ` <span class="g12-nb">${bs.length} bytes</span>` : ""}</div>
          </div>`);
          off += bs.length;
        }
        $('[data-r="bytes"]').innerHTML = cells.join("") ||
          '<p class="g12-empty">No bytes at all: an empty file. <code>od</code> prints just the offset 0000000.</p>';
        $('[data-r="od"]').textContent = odText(bytes, state.view);
        const nChars = [...t].length;
        const multi = [...t].filter((c) => c.codePointAt(0) > 127).length;
        $('[data-r="sayBytes"]').innerHTML = fmt(
          `${bytes.length} byte${bytes.length === 1 ? "" : "s"} for ${nChars} character${nChars === 1 ? "" : "s"}` +
          (state.nl ? ", counting the newline (byte 10, `0a` in hex)" : "") + ". " +
          (multi ? `${multi} character${multi === 1 ? " is" : "s are"} outside ASCII, so UTF-8 spends 2 to 4 bytes on ${multi === 1 ? "it" : "each"}: \`wc -c\` and \`wc -m\` will disagree.`
            : "Every character here is ASCII, so each one is exactly one byte."));
      }

      function paintB64() {
        const bytes = utf8Bytes(full(state.text));
        const enc = base64(bytes);
        const MAXG = 6;
        const groups = [];
        for (let i = 0, g = 0; i < bytes.length && g < MAXG; i += 3, g++) {
          const n = Math.min(3, bytes.length - i);
          const bits = [];
          for (let j = 0; j < 3; j++) {
            for (let k = 7; k >= 0; k--) {
              if (j < n) bits.push({ v: (bytes[i + j] >> k) & 1, cls: "g12-b" + j });
              else bits.push({ v: 0, cls: "g12-pad" });
            }
          }
          const byteHead = [0, 1, 2].map((j) => j < n
            ? `<div class="g12-bh g12-b${j}" style="grid-column: span 8">${esc(OD_FMT.c.f(bytes[i + j]))} <span>${hex2(bytes[i + j])}</span></div>`
            : `<div class="g12-bh g12-pad" style="grid-column: span 8">no byte</div>`).join("");
          const bitRow = bits.map((b, idx) => {
            const real = Math.floor(idx / 6) * 6 < n * 8;   // part of an emitted sextet?
            const cls = b.cls === "g12-pad" ? (real ? "g12-fill" : "g12-pad") : b.cls;
            return `<span class="g12-bit ${cls}${idx % 6 === 0 ? " g12-s0" : ""}">${b.cls === "g12-pad" && !real ? "·" : b.v}</span>`;
          }).join("");
          const sext = [0, 1, 2, 3].map((k) => {
            if (k * 6 >= n * 8) return `<div class="g12-sx g12-eq" style="grid-column: span 6"><b>=</b><span>padding</span></div>`;
            let v = 0;
            for (let q = 0; q < 6; q++) v = v * 2 + bits[k * 6 + q].v;
            return `<div class="g12-sx" style="grid-column: span 6" data-c="${v}"><b>${esc(B64[v])}</b><span>${v}</span></div>`;
          }).join("");
          groups.push(`<div class="g12-grp" role="group" aria-label="${esc(`bytes ${i} to ${i + n - 1} become ${enc.slice(g * 4, g * 4 + 4)}`)}">
            <div class="g12-grid">${byteHead}</div>
            <div class="g12-grid g12-bits">${bitRow}</div>
            <div class="g12-grid">${sext}</div>
          </div>`);
        }
        const totalGroups = Math.ceil(bytes.length / 3);
        $('[data-r="groups"]').innerHTML = groups.join("") +
          (totalGroups > MAXG ? `<p class="g12-more">…and ${totalGroups - MAXG} more group${totalGroups - MAXG === 1 ? "" : "s"} of 3 bytes, done the same way.</p>` : "") ||
          '<p class="g12-empty">Nothing to encode: base64 of zero bytes is an empty line.</p>';
        const used = new Set(enc.replace(/=/g, ""));
        $('[data-r="alpha"]').innerHTML = [...B64].map((c, i) =>
          `<span class="g12-a${used.has(c) ? " on" : ""}" data-c="${i}"><b>${esc(c)}</b><i>${i}</i></span>`).join("");
        $('[data-r="b64cmd"]').innerHTML = `${esc(printfLine(state.text, state.nl))} | base64 <span class="g12-arrow">→</span> <b class="g12-out">${esc(enc) || "(empty)"}</b>`;
        const r = bytes.length % 3;
        $('[data-r="sayB64"]').innerHTML = fmt(
          `${bytes.length} byte${bytes.length === 1 ? "" : "s"} = ${bytes.length * 8} bits → ${enc.length} characters. ` +
          (r === 0 ? "The length is a multiple of 3, so no padding is needed."
            : r === 1 ? "The last group has only 1 byte: its 8 bits fill one 6-bit letter and 2 bits of the next (topped up with zero bits), and `==` pads the group to 4 characters."
              : "The last group has only 2 bytes: 16 bits make two full letters and 4 bits of a third (topped up with zero bits), and one `=` pads the group to 4 characters."));
      }

      const ALGOS = [
        { cmd: "sha256sum", bits: 256, note: "SHA-256 · the usual choice today" },
        { cmd: "md5sum", bits: 128, note: "MD5 · broken for security, fine for spotting accidental damage" },
        { cmd: "cksum", bits: 32, note: "CRC + byte count · catches accidents, trivial to forge" },
      ];
      const hexBits = (h) => h.split("").map((c) => parseInt(c, 16).toString(2).padStart(4, "0")).join("");
      const crcBits = (s) => (+s.split(" ")[0] >>> 0).toString(2).padStart(32, "0");

      let hashTimer = null;
      function paintHashes() {
        const a = full(state.text), b = full(state.b);
        let real = 0;
        const rows = ALGOS.map((A) => {
          let ha = runReal(A.cmd, a), hb = ha === null ? null : runReal(A.cmd, b);
          if (ha === null || hb === null) { ha = LOCAL[A.cmd](utf8Bytes(a)); hb = LOCAL[A.cmd](utf8Bytes(b)); }
          else real++;
          const ba = A.cmd === "cksum" ? crcBits(ha) : hexBits(ha);
          const bb = A.cmd === "cksum" ? crcBits(hb) : hexBits(hb);
          let diff = 0;
          for (let i = 0; i < ba.length; i++) if (ba[i] !== bb[i]) diff++;
          const mark = (h, o) => h.split("").map((c, i) =>
            c !== o[i] ? `<span class="g12-d">${esc(c)}</span>` : esc(c)).join("");
          return { A, ha, hb, diff, html: `
            <div class="g12-hash">
              <div class="g12-hash-h"><code>${A.cmd}</code><span class="g12-hn">${esc(A.note)}</span>
                <span class="g12-hd${diff ? "" : " same"}">${diff ? `${diff} of ${A.bits} bits differ` : "identical"}</span></div>
              <div class="g12-hv"><span class="g12-tag">A</span><code>${mark(ha, hb)}</code></div>
              <div class="g12-hv"><span class="g12-tag">B</span><code>${mark(hb, ha)}</code></div>
              <div class="g12-meter" aria-hidden="true"><span style="width:${(100 * diff / A.bits).toFixed(1)}%"></span></div>
            </div>` };
        });
        $('[data-r="hashes"]').innerHTML = rows.map((r) => r.html).join("");
        $('[data-r="src"]').innerHTML = real === ALGOS.length
          ? "Computed by the sandbox's own <code>sha256sum</code>, <code>md5sum</code> and <code>cksum</code>, the same programs the GNU terminal runs."
          : real ? "Computed by the sandbox's checksum programs where they are loaded, and by this page for the rest."
            : "Computed by this page (the sandbox's checksum commands are not loaded), with the same algorithms as GNU's tools.";
        const same = a === b;
        const s = rows[0];
        $('[data-r="sayHash"]').innerHTML = fmt(same
          ? "The two texts are identical, so every checksum is identical too. That's what `sha256sum -c` relies on."
          : `A and B differ, and ${s.diff} of SHA-256's 256 bits flipped (about half, as a good hash should). ` +
            "Nothing about the hash tells you where the texts differ, or by how much.");
      }
      function scheduleHashes() {
        clearTimeout(hashTimer);
        hashTimer = setTimeout(paintHashes, 120);
      }

      function setB(v, edited) {
        state.b = v; state.bEdited = edited;
        if (inB.value !== v) inB.value = v;
      }

      function paintAll() {
        if (!state.bEdited) setB(flipChar(state.text, state.flipAt), false);
        paintBytes();
        paintB64();
        paintHashes();
      }

      inA.addEventListener("input", () => {
        state.text = inA.value;
        if (!state.bEdited) setB(flipChar(state.text, state.flipAt), false);
        paintBytes(); paintB64(); scheduleHashes();
      });
      inNl.addEventListener("change", () => { state.nl = inNl.checked; paintAll(); });
      inB.addEventListener("input", () => { setB(inB.value, true); scheduleHashes(); });
      host.addEventListener("click", (e) => {
        const v = e.target.closest("[data-v]");
        if (v) { state.view = v.dataset.v; paintBytes(); return; }
        const a = e.target.closest("[data-a]");
        if (!a) return;
        if (a.dataset.a === "flip") {
          state.flipAt = (state.flipAt + 1) % Math.max(1, [...state.text].length);
          setB(flipChar(state.text, state.flipAt), false);
        } else {
          setB(state.text, true);
        }
        paintHashes();
      });
      // hovering a 6-bit group lights up its letter in the alphabet strip
      const hot = (c, on) => {
        const el = host.querySelector(`.g12-a[data-c="${c}"]`);
        if (el) el.classList.toggle("hot", on);
      };
      host.addEventListener("mouseover", (e) => {
        const sx = e.target.closest(".g12-sx[data-c]");
        if (sx) hot(sx.dataset.c, true);
      });
      host.addEventListener("mouseout", (e) => {
        const sx = e.target.closest(".g12-sx[data-c]");
        if (sx) hot(sx.dataset.c, false);
      });

      paintAll();
    },
  });

  /* ---- lab: GNU terminal, stage 1 ------------------------------ */
  const T13 = "/home/learner/bytes/";
  const SUMS =
    "53c0495104423a2e7010940dfcb928c7e8243efb655aa148782f251f416bd1b6  app-1.0.txt\n" +
    "c04b00934d51ea0290997bb1e7fc4cbf29cd520ec9a2643b57472f90193cea34  app-1.1.txt\n";
  L.push({
    at: 1,
    title: "Try it in the GNU terminal: bytes and checksums",
    blurb:
      "Practice files are in `~/bytes`: a tiny message, a base64 secret, two downloads with a " +
      "`SHA256SUMS` list, and an old key file to shred. Quests check the real output and the " +
      "files you leave behind.",
    mount(host) {
      mountTerm(host, {
        compact: true,
        rows: 14,
        storageKey: "gnu-13",
        cwd: "/home/learner/bytes",
        intro:
          "Practice files for stage 1 are here in ~/bytes: msg.txt, secret.b64, app-1.0.txt,\n" +
          "app-1.1.txt, SHA256SUMS and old-key.txt. Try: ls -l, then od -c msg.txt\n",
        files: {
          [T13 + "msg.txt"]: "Hi!\n",
          [T13 + "secret.b64"]: "bWVldCBhdCBub29uCg==\n",
          [T13 + "app-1.0.txt"]: "version 1.0\n",
          [T13 + "app-1.1.txt"]: "version 1.1\n",
          [T13 + "SHA256SUMS"]: SUMS,
          [T13 + "old-key.txt"]: "correct horse battery staple\n",
        },
        quests: [
          {
            id: "od",
            title: "See every byte",
            goal: "Show the bytes of `msg.txt` with `od`, as characters (`-c`) or as hex (`-t x1`). Find the newline.",
            hint: "`od -c FILE` shows `\\n` for the newline; `od -t x1 FILE` shows it as `0a`.",
            solution: "od -c msg.txt",
            check: (r) => {
              const o = outOf(r);
              return /H\s+i\s+!\s+\\n/.test(o) || /\b48 69 21 0a\b/.test(o);
            },
          },
          {
            id: "b64d",
            title: "Not a secret",
            goal: "Decode `secret.b64` and read the message.",
            hint: "`base64` has a `-d` (decode) option.",
            solution: "base64 -d secret.b64",
            check: (r) => outOf(r).includes("meet at noon"),
          },
          {
            id: "b64e",
            title: "Encode a file",
            goal: "Save the base64 encoding of `msg.txt` in a new file `msg.b64`.",
            hint: "Redirect the output of `base64` with `>`.",
            solution: "base64 msg.txt > msg.b64",
            check: (r, sh) => (readF(sh, T13 + "msg.b64") || "").trim() === "SGkhCg==",
          },
          {
            id: "sha",
            title: "A fingerprint",
            goal: "Print the SHA-256 checksum of `msg.txt`.",
            hint: "The command is the algorithm's name plus `sum`.",
            solution: "sha256sum msg.txt",
            check: (r) => outOf(r).includes("8b9040011c6f08e749933e75c4bfa98fa4af76cdea22b53f1108d023e55cfa89"),
          },
          {
            id: "verify",
            title: "Verify the downloads",
            goal: "Check both apps against the list in `SHA256SUMS`. One of them is damaged: which?",
            hint: "`sha256sum -c LIST` re-hashes every file named in LIST.",
            solution: "sha256sum -c SHA256SUMS",
            check: (r) => /app-1\.1\.txt: FAILED/.test(outOf(r)) && /app-1\.0\.txt: OK/.test(outOf(r)),
          },
          {
            id: "dd",
            title: "1 KiB of nothing",
            goal: "Use `dd` to make `zeros.bin`: exactly 1024 zero bytes, copied from `/dev/zero`.",
            hint: "`if=` input, `of=` output, `bs=` block size, `count=` how many blocks. 2 × 512 or 1 × 1K both work.",
            solution: "dd if=/dev/zero of=zeros.bin bs=512 count=2",
            check: (r, sh) => {
              const d = readF(sh, T13 + "zeros.bin");
              return typeof d === "string" && d.length === 1024 && /^\0*$/.test(d);
            },
          },
          {
            id: "shred",
            title: "Shred the old key",
            goal: "Overwrite `old-key.txt` with `shred` and remove it in the same command.",
            hint: "`shred -u` removes the file after overwriting it; `-v` shows each step.",
            solution: "shred -u old-key.txt",
            check: (r, sh) => !existsF(sh, T13 + "old-key.txt") && ran(r, "shred"),
          },
        ],
      });
    },
  });
})();
