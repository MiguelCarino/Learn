/* =====================================================================
   Carino Learn — course: GNU system, stages 8 and 9
     20  Archives & disks      (tar, the gzip family, cpio, paxutils,
                                sharutils, parted, fdisk, ddrescue,
                                xorriso, mtools)
     21  Network & downloads   (wget, inetutils, jwhois, lrzsz, UUCP,
                                GnuTLS, libmicrohttpd, GNUnet, Jami,
                                Mailutils)
   Plus their inline labs: "DEFLATE in slow motion" (LZ77 arcs and the
   tar block layout) and one GNU terminal with quests per stage.
   Loads after js/courses/gnu.js, js/labs.js and js/gnu/term.js.
   Classes are g20-* (css/gnu-stage-20-21.css). Pure DOM/SVG.
   ===================================================================== */

(function () {
  "use strict";

  const C = window.COURSES && window.COURSES["gnu-system"];
  if (!C) return;

  /* ================================================================ */
  /* stage 8: archives & disks                                         */
  /* ================================================================ */
  const stage20 = {
    n: 8,
    title: "Archives & disks",
    tag: "bundle, shrink, rescue",
    time: "1 day",
    payoff:
      "GNU text tools, stage 11, gave you `tar -czf`. Here you learn the whole tool: listing, excluding, " +
      "extracting into a chosen directory, incremental backups, and how gzip actually " +
      "shrinks data. Then you go below the files to the disk itself: partition tables " +
      "(GPT and MBR) with `parted`, copying a dying disk with `ddrescue`, and building " +
      "ISO and FAT images with `xorriso` and `mtools`. Every disk command here works on an " +
      "image file, so you can practice without risking a real drive.",
    concepts: [
      "tar -c / -t / -x", "-z gzip · -j bzip2 · -J xz", "--exclude", "-C dir", "tar -d compare",
      "-g incremental", "gzip -k -9", "gunzip · zcat · zless", "zgrep · zdiff · zcmp",
      "cpio -o / -i", "paxutils & pax", "shar · unshar", "uuencode · uudecode",
      "parted · fdisk", "GPT vs MBR", "ddrescue + mapfile", "xorriso ISO 9660", "mtools (mdir, mcopy)",
    ],
    code:
`# A practice folder (safe to run anywhere)
mkdir -p project/src project/logs
printf 'int main(void) { return 0; }\\n' > project/src/main.c
printf 'build ok\\n' > project/logs/build.log
touch project/src/main.o

# ---- tar: c = create, t = list, x = extract, f = the archive file ----
tar -cvf project.tar project/              # v: print each name as it goes in
tar -tvf project.tar                       # list, with owner, size and date
tar -czf project.tar.gz  project/          # -z: gzip
tar -cjf project.tar.bz2 project/          # -j: bzip2
tar -cJf project.tar.xz  project/          # -J: xz (smallest, slowest)
tar -czf clean.tar.gz --exclude='*.o' --exclude='*.log' project/
mkdir -p restore && tar -xzf clean.tar.gz -C restore    # -C: unpack in there
tar -xzf clean.tar.gz project/src/main.c   # extract one member only
tar -df project.tar                        # d: compare the archive with the disk

# ---- incremental backups: the .snar file remembers what was saved ----
tar -czf monday.tar.gz  -g backup.snar project/   # level 0: everything
printf 'new\\n' > project/todo.txt
tar -czf tuesday.tar.gz -g backup.snar project/   # level 1: only the changes

# ---- the gzip family ----
seq 1 50000 > big.log
gzip -k -9 big.log                         # -k: keep big.log, -9: best compression
gzip -l big.log.gz                         # compressed and uncompressed sizes
zcat big.log.gz | tail -n 2                # read it without unpacking
zgrep -c '^4999' big.log.gz                # grep inside the .gz
zless big.log.gz                           # page through it (q quits)
cp big.log.gz copy.log.gz
zcmp big.log.gz copy.log.gz && zdiff big.log.gz copy.log.gz
gunzip -t big.log.gz                       # test the file, write nothing

# ---- cpio, shell archives, uuencode ----
find project -name '*.c' | cpio -o -H newc > sources.cpio
cpio -tv < sources.cpio
shar project/src/main.c > bundle.shar      # a script that recreates the file
uuencode project.tar.gz project.tar.gz > project.uu    # binary -> plain text
uudecode -o check.tar.gz project.uu                    # and back

# ---- disks, safely: a 64 MiB image file stands in for a drive ----
truncate -s 64M disk.img
parted -s disk.img mklabel gpt                         # new GPT table
parted -s -a optimal disk.img mkpart data ext4 1MiB 100%
parted disk.img unit MiB print
fdisk -l disk.img                                      # util-linux's view
ddrescue -n disk.img rescued.img rescue.map            # copy the easy parts first

# ---- images: ISO 9660 and FAT, no mounting, no root ----
xorriso -as mkisofs -R -J -V BACKUP -o backup.iso project/
xorriso -indev backup.iso -ls /
mformat -C -f 1440 -i floppy.img ::                    # a new 1.44 MB FAT image
mcopy -i floppy.img project/src/main.c ::/
mdir -i floppy.img ::`,
    lang: "bash",
    walkthrough: [
      "**`tar -cvf project.tar project/`** — the first letter is the verb: **`-c`** create. **`-v`** (verbose) prints each name as it is added, and **`-f project.tar`** names the archive. Keep `-f` last in a bundle, because the word after it is taken as the file name: `tar -cfv x.tar` makes an archive called `v`.",
      "**`tar -tvf project.tar`** — **`-t`** lists the members without extracting. With `-v` each line looks like `ls -l`: permissions, owner/group, size, date, name. Do this before unpacking anything someone sent you, to see where the files will land.",
      "**`-z`, `-j`, `-J`** — tar itself never compresses. These flags pipe the archive through **gzip** (`.tar.gz` or `.tgz`), **bzip2** (`.tar.bz2`) or **xz** (`.tar.xz`). When reading, GNU tar recognizes the compression by itself, so `tar -xf anything.tar.xz` works too. With **`-a`** (`--auto-compress`) it picks the compressor from the name you give with `-f`.",
      "**`--exclude='*.o'`** — skip members whose names match a shell pattern. Quote the pattern so the shell does not expand it first. Repeat the option for each pattern, or keep a list in a file and use **`-X list.txt`**.",
      "**`tar -xzf clean.tar.gz -C restore`** — **`-x`** extracts; **`-C DIR`** changes into `DIR` first, so the files land there instead of in the current directory. The directory must already exist, hence the `mkdir -p`. Naming a member after the archive (`project/src/main.c`) extracts only that one.",
      "**`tar -df project.tar`** — **`-d`** (`--diff`, also `--compare`) reads the archive and reports how the files on disk differ, for example `project/src/main.c: Mod time differs` or `Size differs`. A quiet way to check a backup still matches.",
      "**`-g backup.snar`** — short for **`--listed-incremental`**. The first run saves everything (a level-0 backup) and writes a snapshot file that records what was saved. Each later run with the same snapshot file saves only new and changed files. To restore, extract the full archive, then each increment in order, with `-g /dev/null`; tar then also deletes files that were deleted between backups.",
      "**`gzip -k -9 big.log`** — gzip replaces a file with `big.log.gz` and removes the original unless you add **`-k`** (keep). The level goes from **`-1`** (fastest) to **`-9`** (smallest); the default is **6**. **`gzip -l`** prints the compressed and uncompressed sizes and the ratio; **`gunzip`** (or `gzip -d`) reverses it, and **`gunzip -t`** tests a file without writing anything.",
      "**`zcat`, `zless`, `zgrep`** — read compressed files directly: `zcat` is `gunzip -c` (decompress to standard output), `zless` pages through one, and `zgrep` runs `grep` on the decompressed text with the usual grep options. Rotated logs in `/var/log` are often `.gz`, so these save you an unpack step.",
      "**`zcmp` and `zdiff`** — `cmp` and `diff` for compressed files: they decompress both sides on the fly and compare the contents, not the compressed bytes. No output and exit status 0 means identical.",
      "**`find ... | cpio -o -H newc > sources.cpio`** — cpio reads the **list of file names from standard input**, so it is almost always fed by `find`. **`-o`** is copy-out (create), **`-H newc`** picks the format the Linux kernel uses for its initramfs, and `-i` (copy-in) extracts: `cpio -idv < sources.cpio`, where `-d` makes directories as needed. **`-t`** lists. RPM packages also carry their files as a cpio archive.",
      "**paxutils** — GNU's umbrella project for its archivers: it holds code that GNU tar and GNU cpio share (such as `rmt`, the remote tape server) and work towards **`pax`**, the archiver POSIX defines to replace both, which reads and writes tar and cpio formats (`pax -w -f out.tar dir/`). tar and cpio are released on their own. GNU has not released a `pax` of its own; on Fedora `dnf install pax` installs one from another project.",
      "**`shar` and `uuencode`** (GNU sharutils) — a shell archive is a script that recreates files when you run it with `sh`; `unshar` strips mail headers first and then runs it. Read one before running it, since it can do anything a script can. **`uuencode FILE NAME`** turns binary data into plain text lines that survive old 7-bit email; **`uudecode`** reverses it (`-o` picks the output file). MIME attachments and base64 replaced both, but you still meet them in old archives.",
      "**GPT vs MBR** — a partition table says where each partition starts and ends. **MBR** (Master Boot Record, called `msdos` in parted) dates from 1983: 4 primary partitions, and with 512-byte sectors it cannot address more than 2 TiB. **GPT** (GUID Partition Table) is part of the UEFI standard: 128 partition entries by default, 64-bit sizes, and a backup copy of the table at the end of the disk. New disks get GPT.",
      "**`parted -s disk.img mklabel gpt`** — writes a new, empty GPT. This **destroys** any existing table, and parted writes changes immediately; **`-s`** (script mode) also skips the question it would otherwise ask. **`mkpart data ext4 1MiB 100%`** makes one partition named `data` from 1 MiB to the end; `-a optimal` aligns it, and `ext4` only sets the partition's type: it does not format anything (that is a separate `mkfs` step). On a real disk you would run it as root on `/dev/sdX`. **`fdisk -l`** shows the same table: on Fedora `fdisk` comes from util-linux; GNU had its own fdisk built on parted's library, no longer developed.",
      "**`ddrescue -n disk.img rescued.img rescue.map`** — GNU ddrescue copies a failing disk to an image. It grabs the readable areas first and skips the bad ones; the **mapfile** records which byte ranges are done, so you can stop, resume, and run later passes that retry only what is missing, for example `sudo ddrescue -d -r3 /dev/sdb rescued.img rescue.map` (`-d` direct disk access, `-r3` three retry passes). `-n` skips the slow scraping phase on the first pass.",
      "**`xorriso -as mkisofs -R -J -V BACKUP -o backup.iso project/`** — builds an ISO 9660 image (the CD, DVD and installer format). In `-as mkisofs` mode it takes the options of the old `mkisofs`: **`-R`** Rock Ridge (Unix names and permissions), **`-J`** Joliet (names Windows reads), **`-V`** the volume label. **`-indev backup.iso -ls /`** lists an existing image; `-osirrox on -extract / out/` copies files back out.",
      "**mtools** — `mformat`, `mcopy`, `mdir`, `mdel` and friends read and write FAT file systems (USB sticks, EFI system partitions, floppy images) without mounting them and without root. With **`-i IMAGE`** the drive is called **`::`**. `mformat -C -f 1440` creates a 1.44 MB floppy image.",
    ],
    exercise:
      "Make a dated, compressed backup and prove you can restore it:\n" +
      "  1. Create `backup-$(date +%F).tar.xz` from a folder of your own, excluding `*.tmp` and any `.git` directory.\n" +
      "  2. List it with `tar -tvf`, and confirm with `grep` that no excluded name is inside.\n" +
      "  3. Extract it into a new directory with `-C`, then run `diff -r` between the original and the copy: no output means they match.\n" +
      "  4. Change one file, run `tar -df` on the backup (tar reads the compressed archive directly) and read what it reports.\n" +
      "  5. Bonus: make a 64 MiB `disk.img`, give it a GPT with two partitions in `parted`, and check the result with `fdisk -l disk.img`.",
    drills: [
      "Compress the same file with `gzip -1`, `gzip -9`, `bzip2 -k` and `xz -k`, then compare the sizes with `ls -l`.",
      "Run `gzip -c notes.txt > a.gz`, then `touch notes.txt` and `gzip -c notes.txt > b.gz`. Are the two files identical (`cmp a.gz b.gz`)? Look at the header with `od -A d -t x1 a.gz | head -1`: bytes 4 to 7 hold the file's modification time, and the file name follows. Repeat with `gzip -n`, which leaves both out.",
      "Use `zgrep -c` to count how many lines in a rotated `.gz` log contain `error`, without creating any uncompressed file.",
      "Feed `find . -name '*.txt'` into `cpio -o -H newc`, then list the archive with `cpio -t`. Which order are the files in, and why?",
      "Create a GPT on an image with `parted`, then repeat with `mklabel msdos`. Compare what `fdisk -l` reports as the `Disklabel type`.",
      "Make an ISO with `xorriso`, list it with `-indev ... -ls /`, then extract it with `-osirrox on -extract`.",
    ],
    note:
      "tar strips a leading `/` from member names (and prints a warning that it did), " +
      "so `tar -xf` always unpacks relative to where you are, or to `-C`. That protects you from overwriting " +
      "`/etc` by accident, but an archive whose members do not share one top folder (a \"tarbomb\") " +
      "will scatter files into the current directory: list it with `-t` first, or extract into an empty " +
      "directory. With ddrescue, the order is **source, then destination, then mapfile**. Swapping the first " +
      "two writes over the disk you are trying to save.",
  };

  /* ================================================================ */
  /* stage 9: network & downloads                                      */
  /* ================================================================ */
  const stage21 = {
    n: 9,
    title: "Network & downloads",
    tag: "fetch, verify, talk",
    time: "1 day",
    payoff:
      "Most of what you install arrives over the network, and a download you cannot resume or " +
      "check is a download you cannot trust. GNU Wget fetches files without you at the keyboard, " +
      "survives bad connections, and can copy a whole site for offline reading. Around it sit the " +
      "classic network clients (some still daily tools, some replaced for good reasons), GnuTLS " +
      "for inspecting certificates, and GNU's peer-to-peer and mail projects.",
    concepts: [
      "wget -O", "wget -c resume", "wget --spider", "wget -m mirror", "wget -r -l -np -A",
      "wget -i list", "inetutils", "ping · traceroute", "whois · jwhois", "hostname · ifconfig",
      "telnet · ftp (plaintext)", "lrzsz (sz/rz)", "UUCP history", "gnutls-cli", "certtool",
      "libmicrohttpd", "GNUnet", "Jami", "Mailutils",
    ],
    code:
`# ---- GNU Wget: downloads that survive bad networks ----
wget https://ftp.gnu.org/gnu/hello/hello-2.12.3.tar.gz       # saved under its remote name
wget https://ftp.gnu.org/gnu/hello/hello-2.12.3.tar.gz.sig   # the signature beside it
gpg --verify hello-2.12.3.tar.gz.sig hello-2.12.3.tar.gz      # needs the signer's public key
wget -O hello.tgz https://ftp.gnu.org/gnu/hello/hello-2.12.3.tar.gz   # -O: choose the name
wget -c https://ftp.gnu.org/gnu/hello/hello-2.12.3.tar.gz    # -c: continue a partial file
wget --spider https://ftp.gnu.org/gnu/hello/                  # check it exists, save nothing
wget -q -O - https://ftp.gnu.org/gnu/hello/ | grep -c 'tar.gz"'   # -O -: into a pipe
printf '%s\\n' https://ftp.gnu.org/gnu/hello/hello-2.12.3.tar.gz.sig > urls.txt
wget -i urls.txt                                              # one URL per line
wget -r -l 1 -np -A '*.sig' --wait=1 https://ftp.gnu.org/gnu/hello/
wget -m -k -p -np https://www.gnu.org/software/hello/manual/   # offline copy

# ---- GnuTLS: look at a server's certificate ----
gnutls-cli --print-cert ftp.gnu.org < /dev/null > ftp.pem
certtool -i --infile ftp.pem | grep -E 'Subject:|Issuer:|Not After'

# ---- the classic clients (GNU inetutils has them all) ----
ping -c 3 gnu.org             # 3 echo requests, then a summary
traceroute gnu.org            # every router on the way (dnf install traceroute)
whois gnu.org | head -n 20    # who registered the domain (dnf install whois)
hostname                      # this computer's name
ip address                    # today's replacement for ifconfig
# telnet, ftp, rsh and rlogin send passwords in clear text: use ssh and sftp

# ---- GNU Mailutils (brew install mailutils; not packaged in Fedora) ----
# frm                         # one line per message: sender and subject
# mail -s 'backup done' learner < report.txt`,
    lang: "bash",
    walkthrough: [
      "**`wget URL`** — downloads one file and saves it under the last part of the URL. Wget is non-interactive: it needs no window and no answers, so it runs fine in scripts, cron jobs and over SSH. On Fedora the `wget` command is now **Wget2**, its successor; the options in this stage work in both, and the original is the `wget1-wget` package.",
      "**`.sig` and `gpg --verify`** — GNU releases come with a detached signature. Downloading both and verifying proves the file is the one the maintainer signed, not a corrupted or swapped copy. Without the maintainer's public key in your keyring, gpg says it cannot check the signature; it does not say the file is good.",
      "**`-O hello.tgz`** — sets the output file name. **`-O -`** writes to standard output instead, so the download goes straight into a pipe; add **`-q`** (quiet) so the progress messages do not mix in.",
      "**`-c`** (`--continue`) — if a large download stopped halfway, run the same command with `-c` and wget asks the server for only the missing bytes. This needs a server that supports range requests; most file servers do. Without `-c`, wget starts again and saves the new copy as `hello-2.12.3.tar.gz.1`.",
      "**`--spider`** — check that a URL answers, without saving anything. Handy in scripts and for finding broken links.",
      "**`-i urls.txt`** — read the URLs from a file, one per line. `printf '%s\\n'` writes one argument per line, so it is a quick way to build that list.",
      "**`-r -l 1 -np -A '*.sig'`** — recursive download: **`-r`** follows links, **`-l 1`** goes one level deep (the default depth is 5), **`-np`** (no parent) never climbs above the starting directory, and **`-A`** accepts only names matching the pattern. **`--wait=1`** pauses a second between requests, which is polite on a shared server.",
      "**`-m -k -p -np`** — **`-m`** (mirror) is recursion with infinite depth plus timestamping (`-N`, fetch only what changed). **`-k`** converts links in the saved pages so they work offline, and **`-p`** also fetches the images and style sheets each page needs. Recursive pitfalls: forgetting `-np` can pull in a whole site, infinite depth on a site with a calendar or search page never ends, wget obeys `robots.txt` during recursion, and it stays on the starting host unless you add `-H`.",
      "**`gnutls-cli --print-cert ftp.gnu.org < /dev/null`** — `gnutls-cli`, from GnuTLS (`dnf install gnutls-utils`), opens a TLS (Transport Layer Security) connection, checks the certificate against the system's trusted authorities, and prints the chain in PEM (base64 text) form. Feeding it `/dev/null` makes it close right after the handshake.",
      "**`certtool -i --infile ftp.pem`** — `-i` (`--certificate-info`) decodes a certificate: who it is for (`Subject`), who signed it (`Issuer`), and the validity dates (`Not Before`, `Not After`). `certtool` also makes keys (`--generate-privkey`) and self-signed certificates for testing.",
      "**`ping -c 3` and `traceroute`** — `ping` sends ICMP (Internet Control Message Protocol) echo requests and reports the round-trip time and loss; `-c 3` stops after three, where Linux would otherwise go on until Ctrl-C. `traceroute` lists each router (hop) on the path. GNU inetutils contains both; Fedora installs them from other projects (iputils, traceroute), with the same basic use.",
      "**`whois`, `hostname`, `ifconfig`** — `whois` asks a registry who holds a domain or address block. GNU had its own client, **jwhois**, which chose the right server from a config file; it is no longer developed, and most systems use the `whois` client instead (Fedora packages both). `hostname` prints the machine's name. `ifconfig` (in inetutils and net-tools) is superseded on Linux by `ip address` and `ip route` from iproute2.",
      "**telnet, ftp, rsh, rlogin** — these inetutils programs send everything, passwords included, as clear text. Use **ssh**, **sftp** and **scp** for remote work. `telnet HOST PORT` survives as a quick way to see whether a TCP port answers.",
      "**lrzsz and UUCP** — **lrzsz** (`sz` sends, `rz` receives) moves files with the ZMODEM protocol over a plain terminal connection, such as a serial console on a router or a single-board computer, where there is no network. **UUCP** (Unix-to-Unix Copy; GNU's version is Taylor UUCP) is how Unix machines passed email and Usenet news over phone lines before the Internet reached them: the `!` in old addresses like `host!host!user` was a UUCP route.",
      "**GnuTLS and libmicrohttpd** — GnuTLS is also a library that programs link to for encrypted connections. **libmicrohttpd** is a small C library for putting an HTTP server inside your own program: `MHD_start_daemon()` listens on a port and calls your function for each request. It can use GnuTLS for HTTPS and runs on embedded devices.",
      "**GNUnet and Jami** — **GNUnet** is a framework for decentralised, privacy-preserving networking, with anonymous file sharing and the GNU Name System (GNS); `gnunet-arm -s` starts its services. **Jami** does text chat, voice and video calls between devices directly, with end-to-end encryption and no central server; it is a desktop and phone app rather than a command.",
      "**GNU Mailutils** — mail tools that work the same on local mailboxes (mbox, maildir) and remote ones (IMAP, POP3): `frm` lists sender and subject, `mail` reads and sends (sending needs a mail server configured on the machine), plus `movemail`, a Sieve filter and IMAP and POP3 servers. Fedora does not package it; Homebrew does.",
    ],
    exercise:
      "Download a GNU release the careful way:\n" +
      "  1. Pick a small package on `https://ftp.gnu.org/gnu/` and fetch its `.tar.gz` and `.sig` with `wget`.\n" +
      "  2. Interrupt a larger download with Ctrl-C, then finish it with `wget -c` and check that `ls -l` shows the full size.\n" +
      "  3. Import the maintainer's key (the GNU keyring is at `https://ftp.gnu.org/gnu/gnu-keyring.gpg`) and run `gpg --verify`.\n" +
      "  4. Inspect the server's certificate with `gnutls-cli --print-cert` and `certtool -i`: when does it expire, and who issued it?\n" +
      "  5. Bonus: mirror one manual with `wget -m -k -p -np` and open the local `index.html` in a browser with the network off.",
    drills: [
      "Run `wget -O - https://ftp.gnu.org/gnu/hello/ | grep -o 'hello-[0-9.]*tar.gz' | sort -u` and explain what each stage does (add `-q` to quiet wget).",
      "Explain why `wget -r https://example.org/docs/` without `-np` may download far more than the docs, and two options that limit it.",
      "Use `--spider` in a loop over a file of URLs and print only the ones that fail (wget exits with a non-zero status for those).",
      "Ping a host 5 times with `ping -c 5` and read the summary: what do `packet loss` and `rtt min/avg/max/mdev` tell you?",
      "Find two inetutils programs that send passwords in clear text, and name the encrypted tool that replaced each one.",
      "Use `certtool -i` on a certificate and find its `Not After` date; then find the issuer's name in the same output.",
    ],
    note:
      "When a download fails, `wget` still leaves a partial file behind with the real name. A script that " +
      "only checks `[ -f hello.tar.gz ]` will happily continue with half a file. Check wget's exit status " +
      "(`wget ... || exit 1`), and better, compare a checksum (`sha256sum -c`) or a signature before you " +
      "unpack.",
  };

  C.stages.push(stage20, stage21);

  /* ================================================================ */
  /* labs                                                               */
  /* ================================================================ */
  const LABS = (window.COURSE_MINILABS = window.COURSE_MINILABS || {});
  const L = (LABS["gnu-system"] = LABS["gnu-system"] || []);

  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const fmt = (s) => esc(s)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>");
  const num = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const plural = (n, w) => num(n) + " " + w + (n === 1 ? "" : "s");
  let seq = 0;
  const reduceMotion = () => {
    try { return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); }
    catch (e) { return false; }
  };
  const SVGNS = "http://www.w3.org/2000/svg";

  /* ---------------- LZ77 as DEFLATE does it ------------------------ */
  // UTF-8 bytes of a JS string
  function utf8(s) {
    if (typeof TextEncoder !== "undefined") return Array.from(new TextEncoder().encode(s));
    const out = [];
    const e = unescape(encodeURIComponent(s));
    for (let i = 0; i < e.length; i++) out.push(e.charCodeAt(i));
    return out;
  }
  // Greedy LZ77 with DEFLATE's limits: matches of 3..258 bytes, up to
  // 32768 bytes back; longest match wins, the nearest one on a tie.
  function lz77(bytes) {
    const toks = [];
    let i = 0;
    const n = bytes.length;
    while (i < n) {
      let bestLen = 0, bestDist = 0;
      const lo = Math.max(0, i - 32768);
      for (let j = i - 1; j >= lo; j--) {
        if (bytes[j] !== bytes[i]) continue;
        let k = 0;
        while (k < 258 && i + k < n && bytes[j + k] === bytes[i + k]) k++;
        if (k > bestLen) { bestLen = k; bestDist = i - j; if (k === 258) break; }
      }
      if (bestLen >= 3) { toks.push({ t: "m", pos: i, len: bestLen, dist: bestDist }); i += bestLen; }
      else { toks.push({ t: "l", pos: i, len: 1, b: bytes[i] }); i += 1; }
    }
    return toks;
  }
  // bit costs in a DEFLATE block that uses the fixed Huffman code (RFC 1951, 3.2.6)
  const LEN_BASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
  const LEN_EXTRA = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
  const DIST_BASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
  const DIST_EXTRA = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
  function codeOf(base, v) { let c = 0; while (c + 1 < base.length && base[c + 1] <= v) c++; return c; }
  function tokenBits(t) {
    if (t.t === "l") return t.b <= 143 ? 8 : 9;
    const lc = codeOf(LEN_BASE, t.len);          // symbol 257 + lc
    const sym = 257 + lc;
    const dc = codeOf(DIST_BASE, t.dist);
    return (sym <= 279 ? 7 : 8) + LEN_EXTRA[lc] + 5 + DIST_EXTRA[dc];
  }
  function fixedBlockBytes(toks) {
    let bits = 3 + 7;                              // block header + end-of-block (256)
    toks.forEach((t) => { bits += tokenBits(t); });
    return Math.ceil(bits / 8);
  }
  // a sandbox DEFLATE, if a command file provides one (size only)
  function engineDeflateSize(bytes) {
    const G = window.GNUSH;
    if (!G || typeof G.deflate !== "function") return null;
    try {
      const bs = String.fromCharCode.apply(null, bytes);
      const r = G.deflate(bs);
      if (r == null) return null;
      if (typeof r === "string" || Array.isArray(r) || (typeof r.length === "number" && typeof r !== "function")) return r.length;
    } catch (e) { /* ignore: fall back to the local model */ }
    return null;
  }

  /* ---------------- tar header blocks ------------------------------- */
  const TAR_MTIME = Date.UTC(2026, 11, 15, 17, 30, 0) / 1000;   // 2026-12-15 17:30 UTC
  const oct = (v, width) => v.toString(8).padStart(width - 1, "0");
  // a GNU-format header block (what GNU tar writes by default), as 512 byte values
  function tarHeader(name, size) {
    const h = new Array(512).fill(0);
    const put = (off, str) => { for (let i = 0; i < str.length; i++) h[off + i] = str.charCodeAt(i) & 255; };
    const fields = [
      ["name", 0, 100, name],
      ["mode", 100, 8, oct(0o644, 8)],
      ["uid", 108, 8, oct(1000, 8)],
      ["gid", 116, 8, oct(1000, 8)],
      ["size", 124, 12, oct(size, 12)],
      ["mtime", 136, 12, oct(TAR_MTIME, 12)],
      ["chksum", 148, 8, "        "],
      ["typeflag", 156, 1, "0"],
      ["linkname", 157, 100, ""],
      ["magic", 257, 6, "ustar "],
      ["version", 263, 2, " "],
      ["uname", 265, 32, "learner"],
      ["gname", 297, 32, "learner"],
    ];
    fields.forEach((f) => put(f[1], f[3]));
    const sum = h.reduce((a, b) => a + b, 0);
    put(148, oct(sum, 7));
    h[154] = 0; h[155] = 32;
    return { bytes: h, sum, fields };
  }

  /* ================================================================ */
  /* lab: DEFLATE in slow motion                                        */
  /* ================================================================ */
  const PRESETS = [
    ["repeats", "to be or not to be, that is the question; to be is to do, to do is to be."],
    ["a log", "GET /index.html 200\nGET /about.html 200\nGET /index.html 304\nGET /missing.html 404\n"],
    ["one letter", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"],
    ["no repeats", "Qz7#mK2!vX9pL4&wR8"],
  ];

  function mountDeflate(host) {
    const id = "g20-" + (++seq);
    const files = [
      { name: "notes.txt", size: 612 },
      { name: "photo.jpg", size: 2100 },
      { name: "empty.log", size: 0 },
    ];
    let selFile = 0;
    host.innerHTML = `
      <div class="viz g20-viz">
        <section class="g20-sec" aria-labelledby="${id}-h1">
          <h4 class="g20-h" id="${id}-h1">1 · LZ77: repeats become (length, distance) pairs</h4>
          <p class="g20-p">gzip's DEFLATE first walks the text and, wherever the next bytes already appeared
            in the last 32 KiB, writes a back-reference instead: <b>copy <i>length</i> bytes from <i>distance</i>
            bytes back</b>. Everything else is a literal byte. Step through it.</p>
          <label class="g20-lbl" for="${id}-in">Text to compress (up to 600 bytes)</label>
          <textarea class="g20-in" id="${id}-in" rows="3" maxlength="600" spellcheck="false" autocomplete="off"></textarea>
          <div class="g20-row" role="group" aria-label="Example texts">
            <span class="g20-mini">examples</span>
            ${PRESETS.map((p, i) => `<button type="button" class="viz-btn mono" data-preset="${i}">${esc(p[0])}</button>`).join("")}
          </div>
          <div class="g20-row" role="group" aria-label="Step through the tokens">
            <button type="button" class="viz-btn" data-a="first" aria-label="Back to the start">⏮</button>
            <button type="button" class="viz-btn" data-a="prev" aria-label="Previous token">◀</button>
            <button type="button" class="viz-btn primary" data-a="play" aria-pressed="false">Play</button>
            <button type="button" class="viz-btn" data-a="next" aria-label="Next token">▶</button>
            <button type="button" class="viz-btn" data-a="last">Show all</button>
            <span class="g20-pos" data-r="pos"></span>
          </div>
          <div class="g20-stage" data-r="stage"></div>
          <p class="g20-say" data-r="say" aria-live="polite"></p>
          <div class="g20-toks" data-r="toks" tabindex="0" role="group"
               aria-label="Token stream. Use the left and right arrow keys to step."></div>
          <dl class="g20-stats" data-r="stats"></dl>
          <p class="g20-fine" data-r="fine"></p>
        </section>

        <section class="g20-sec" aria-labelledby="${id}-h2">
          <h4 class="g20-h" id="${id}-h2">2 · tar: everything in 512-byte blocks</h4>
          <p class="g20-p">A tar archive is a row of 512-byte blocks: one <b>header</b> per file, then its
            <b>data</b>, rounded up to whole blocks with zeros. Two zero blocks mark the end, and GNU tar pads the
            file to a full <b>record</b> of 20 blocks (10,240 bytes). gzip then compresses the whole row,
            which is why all those zeros cost almost nothing in a <code>.tar.gz</code>.</p>
          <div class="g20-files">
            ${files.map((f, i) => `
              <div class="g20-file">
                <label for="${id}-f${i}"><code>${esc(f.name)}</code> <span data-r="fsz${i}"></span></label>
                <input type="range" id="${id}-f${i}" min="0" max="4096" step="1" value="${f.size}" data-f="${i}">
              </div>`).join("")}
          </div>
          <div class="g20-blocks" data-r="blocks" role="group" aria-label="Blocks of the archive"></div>
          <ul class="g20-legend" aria-label="Legend">
            <li><span class="g20-sw g20-sw-h"></span>header</li>
            <li><span class="g20-sw g20-sw-d"></span>data</li>
            <li><span class="g20-sw g20-sw-p"></span>data + zero padding</li>
            <li><span class="g20-sw g20-sw-e"></span>end of archive (2 zero blocks)</li>
            <li><span class="g20-sw g20-sw-r"></span>record padding</li>
          </ul>
          <p class="g20-say" data-r="tsum" aria-live="polite"></p>
          <div class="g20-hdr" data-r="hdr"></div>
        </section>
      </div>`;

    const $ = (s) => host.querySelector(s);
    const ta = $("#" + id + "-in");
    ta.value = PRESETS[0][1];
    let bytes = [], toks = [], step = 0, timer = null;

    /* ---- the arc picture ---- */
    function layout() {
      const w = (host.clientWidth || 640) - 44;
      const cw = 13;
      const cols = Math.max(20, Math.min(56, Math.floor(w / cw)));
      return { cw, cols, rh: 50, pad: 10 };
    }
    const glyph = (b) => (b === 10 ? "⏎" : b === 32 ? "·" : b >= 33 && b <= 126 ? String.fromCharCode(b) : "•");
    function charXY(L, i) {
      const r = Math.floor(i / L.cols), c = i % L.cols;
      return { x: L.pad + c * L.cw + L.cw / 2, y: L.pad + r * L.rh + 36, top: L.pad + r * L.rh + 20 };
    }
    function drawStage() {
      const L = layout();
      const rows = Math.max(1, Math.ceil(bytes.length / L.cols));
      const W = L.pad * 2 + L.cols * L.cw, H = L.pad * 2 + rows * L.rh;
      const svg = document.createElementNS(SVGNS, "svg");
      svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
      svg.setAttribute("class", "g20-svg");
      svg.setAttribute("role", "img");
      const done = toks.slice(0, step);
      const cur = step > 0 ? toks[step - 1] : null;
      svg.setAttribute("aria-label", cur
        ? `Text of ${bytes.length} bytes; ${step} of ${toks.length} tokens decoded.`
        : `Text of ${bytes.length} bytes; no tokens decoded yet.`);
      const covered = done.length ? done[done.length - 1].pos + done[done.length - 1].len : 0;
      let html = "";
      // arcs of earlier matches (faint) and the current one (bright)
      done.forEach((t, k) => {
        if (t.t !== "m") return;
        const isCur = k === step - 1;
        const a = charXY(L, t.pos - t.dist), b = charXY(L, t.pos);
        const h = Math.min(18, 6 + Math.abs(b.x - a.x) / 10);
        const d = a.top === b.top
          ? `M${a.x},${a.top} Q${(a.x + b.x) / 2},${a.top - h * 1.6} ${b.x},${b.top}`
          : `M${a.x},${a.top} C${a.x},${a.top - 22} ${b.x},${b.top - 22} ${b.x},${b.top}`;
        html += `<path class="g20-arc${isCur ? " is-cur" : ""}" d="${d}"/>`;
      });
      // highlight boxes for the current token
      if (cur) {
        const box = (from, len, cls) => {
          for (let i = from; i < from + len; i++) {
            const p = charXY(L, i);
            html += `<rect class="${cls}" x="${p.x - L.cw / 2 + 0.5}" y="${p.top + 2}" width="${L.cw - 1}" height="22" rx="3"/>`;
          }
        };
        if (cur.t === "m") box(cur.pos - cur.dist, cur.len, "g20-src");
        box(cur.pos, cur.len, cur.t === "m" ? "g20-dst" : "g20-lit");
      }
      // the characters
      bytes.forEach((b, i) => {
        const p = charXY(L, i);
        let cls = "g20-ch";
        if (i >= covered) cls += " is-todo";
        else {
          const t = done.find((x) => i >= x.pos && i < x.pos + x.len);
          if (t && t.t === "m") cls += " is-copied";
        }
        html += `<text class="${cls}" x="${p.x}" y="${p.y}" text-anchor="middle">${esc(glyph(b))}</text>`;
      });
      svg.innerHTML = html;
      const st = $('[data-r="stage"]');
      st.textContent = "";
      st.appendChild(svg);
      if (cur && cur.t === "m" && !reduceMotion()) {
        const arc = svg.querySelector(".g20-arc.is-cur");
        if (arc) arc.classList.add("is-draw");
      }
    }

    function showToken(t) {
      if (!t) return "Press ▶ to read the first token. Bytes not yet read are dim.";
      if (t.t === "l") {
        const g = glyph(t.b);
        return `Literal: no earlier copy of the next 3 bytes, so the byte <code>${esc(g)}</code> is written as is` +
          ` (${tokenBits(t)} bits in the fixed code).`;
      }
      const piece = bytes.slice(t.pos, t.pos + t.len).map(glyph).join("");
      const short = piece.length > 40 ? piece.slice(0, 40) + "…" : piece;
      return `Match <b>(length ${t.len}, distance ${t.dist})</b>: copy ${t.len} bytes starting ${t.dist} back:` +
        ` <code>${esc(short)}</code>` +
        (t.dist < t.len ? ". The distance is shorter than the length, so the copy reads bytes it is writing: that is how a run of one letter becomes one token." : ".") +
        ` ${tokenBits(t)} bits instead of ${t.len * 8}.`;
    }

    function renderToks() {
      const box = $('[data-r="toks"]');
      box.innerHTML = toks.map((t, k) => {
        const cls = "g20-tok" + (t.t === "m" ? " is-m" : "") + (k === step - 1 ? " is-cur" : "") + (k >= step ? " is-todo" : "");
        const label = t.t === "m" ? `(${t.len},${t.dist})` : esc(glyph(t.b));
        return `<span class="${cls}" data-k="${k}">${label}</span>`;
      }).join("");
      const curEl = box.querySelector(".is-cur");
      if (curEl && typeof curEl.scrollIntoView === "function" && box.scrollHeight > box.clientHeight) {
        try { curEl.scrollIntoView({ block: "nearest", inline: "nearest", behavior: reduceMotion() ? "auto" : "smooth" }); } catch (e) { /* old browsers */ }
      }
    }

    function renderStats() {
      const lits = toks.filter((t) => t.t === "l").length;
      const ms = toks.filter((t) => t.t === "m");
      const copied = ms.reduce((a, t) => a + t.len, 0);
      const fixed = fixedBlockBytes(toks);
      const stored = bytes.length + 5;
      const best = Math.min(fixed, stored);
      const ratio = bytes.length ? (best / bytes.length) * 100 : 0;
      const eng = engineDeflateSize(bytes);
      $('[data-r="stats"]').innerHTML = `
        <div><dt>input</dt><dd>${plural(bytes.length, "byte")}</dd></div>
        <div><dt>literals</dt><dd>${num(lits)}</dd></div>
        <div><dt>matches</dt><dd>${num(ms.length)} <small>(${plural(copied, "byte")} copied)</small></dd></div>
        <div><dt>fixed-Huffman block</dt><dd>${plural(fixed, "byte")}</dd></div>
        <div><dt>stored block</dt><dd>${plural(stored, "byte")}</dd></div>
        <div class="g20-big"><dt>DEFLATE output</dt><dd>${plural(best, "byte")} <small>= ${ratio.toFixed(0)}% of the input</small></dd></div>`;
      $('[data-r="fine"]').innerHTML = fmt(
        "How the sizes are worked out: DEFLATE (RFC 1951) can store a block as is (`stored`: the bytes plus 5) or " +
        "encode the tokens with a fixed Huffman code (8 or 9 bits per literal, 7 to 8 bits plus extra bits per length, " +
        "5 bits plus extra bits per distance), and uses whichever is smaller. On bigger inputs gzip builds its own " +
        "Huffman tables for each block and also tries a lazier match search, so its choices can differ a little. " +
        "A `.gz` file adds 18 bytes of header and trailer, plus the file name when gzip stores it." +
        (eng != null ? ` The sandbox's own DEFLATE packs this text into ${plural(eng, "byte")}.` : ""));
    }

    function render() {
      $('[data-r="pos"]').textContent = `token ${step} / ${toks.length}`;
      $('[data-r="say"]').innerHTML = showToken(step > 0 ? toks[step - 1] : null);
      drawStage();
      renderToks();
    }

    function recompute() {
      bytes = utf8(ta.value).slice(0, 600);
      toks = lz77(bytes);
      step = Math.min(step, toks.length);
      renderStats();
      render();
    }

    function stop() {
      if (timer) { clearInterval(timer); timer = null; }
      const b = host.querySelector('[data-a="play"]');
      b.textContent = "Play"; b.setAttribute("aria-pressed", "false");
    }
    function go(n) { step = Math.max(0, Math.min(toks.length, n)); render(); }
    function play() {
      if (timer) { stop(); return; }
      if (step >= toks.length) step = 0;
      const b = host.querySelector('[data-a="play"]');
      b.textContent = "Pause"; b.setAttribute("aria-pressed", "true");
      timer = setInterval(() => {
        if (host.isConnected === false) { stop(); return; }
        if (step >= toks.length) { stop(); return; }
        go(step + 1);
      }, reduceMotion() ? 900 : 520);
    }

    host.addEventListener("click", (e) => {
      const pr = e.target.closest("[data-preset]");
      if (pr) { stop(); ta.value = PRESETS[+pr.dataset.preset][1]; step = 0; recompute(); return; }
      const a = e.target.closest("[data-a]");
      if (a) {
        const act = a.dataset.a;
        if (act === "play") { play(); return; }
        stop();
        if (act === "first") go(0);
        else if (act === "prev") go(step - 1);
        else if (act === "next") go(step + 1);
        else if (act === "last") go(toks.length);
        return;
      }
      const tk = e.target.closest("[data-k]");
      if (tk) { stop(); go(+tk.dataset.k + 1); return; }
      const hb = e.target.closest("[data-hfile]");
      if (hb) { selFile = +hb.dataset.hfile; renderTar(); }
    });
    $('[data-r="toks"]').addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight") { stop(); go(step + 1); e.preventDefault(); }
      else if (e.key === "ArrowLeft") { stop(); go(step - 1); e.preventDefault(); }
      else if (e.key === "Home") { stop(); go(0); e.preventDefault(); }
      else if (e.key === "End") { stop(); go(toks.length); e.preventDefault(); }
    });
    let deb = null;
    ta.addEventListener("input", () => {
      stop();
      clearTimeout(deb);
      deb = setTimeout(() => { step = 0; recompute(); }, 120);
    });

    /* ---- tar blocks ---- */
    function renderTar() {
      const blocks = [];
      files.forEach((f, i) => {
        blocks.push({ k: "h", f: i });
        const n = Math.ceil(f.size / 512);
        for (let j = 0; j < n; j++) {
          const used = Math.min(512, f.size - j * 512);
          blocks.push({ k: used < 512 ? "p" : "d", f: i, used });
        }
      });
      blocks.push({ k: "e" }, { k: "e" });
      const used = blocks.length;
      const total = Math.ceil(used / 20) * 20;
      for (let j = used; j < total; j++) blocks.push({ k: "r" });

      files.forEach((f, i) => { const s = $(`[data-r="fsz${i}"]`); if (s) s.textContent = plural(f.size, "byte"); });
      $('[data-r="blocks"]').innerHTML = blocks.map((b, j) => {
        const off = j * 512;
        if (b.k === "h") {
          const f = files[b.f];
          return `<button type="button" class="g20-blk g20-blk-h${b.f === selFile ? " is-sel" : ""}" data-hfile="${b.f}"
            aria-pressed="${b.f === selFile}" title="block ${j}, byte ${num(off)}: header of ${esc(f.name)}"
            aria-label="Block ${j}: header of ${esc(f.name)}. Show its fields."><span>H</span></button>`;
        }
        const t = b.k === "d" ? `block ${j}: data of ${files[b.f].name}`
          : b.k === "p" ? `block ${j}: last data block of ${files[b.f].name}, ${b.used} bytes used, ${512 - b.used} zero bytes`
          : b.k === "e" ? `block ${j}: end-of-archive zero block` : `block ${j}: record padding (zeros)`;
        const fill = b.k === "p" ? `<i style="width:${((b.used / 512) * 100).toFixed(1)}%"></i>` : "";
        return `<span class="g20-blk g20-blk-${b.k}" title="${esc(t)}" aria-hidden="true">${fill}</span>`;
      }).join("");

      const hdrs = files.length;
      const data = blocks.filter((b) => b.k === "d" || b.k === "p").length;
      const payload = files.reduce((a, f) => a + f.size, 0);
      $('[data-r="tsum"]').innerHTML =
        `${plural(hdrs, "header")} + ${plural(data, "data block")} + 2 end blocks = ${plural(used, "block")} (${num(used * 512)} bytes). ` +
        `Padded to ${total / 20 === 1 ? "one record" : (total / 20) + " records"}: <b>${num(total * 512)} bytes</b> on disk for ` +
        `${plural(payload, "byte")} of file contents.`;

      const f = files[selFile];
      const h = tarHeader(f.name, f.size);
      const show = (v) => esc(v.replace(/ /g, "␠")) || '<span class="g20-dim">(empty: zero bytes)</span>';
      const MEAN = {
        name: "the path, as given on the command line", mode: "permissions in octal (0644 = rw-r--r--)",
        uid: "owner's user ID in octal (1750 = 1000)", gid: "group ID in octal", size: `size in octal (${num(f.size)} bytes)`,
        mtime: "modified time: seconds since 1970, octal", chksum: `sum of all 512 header bytes, counting this field as spaces (${h.sum})`,
        typeflag: "0 = regular file (5 = directory, 2 = symlink)", linkname: "target, for links", magic: "\"ustar\" + space: GNU format",
        version: "space + NUL in GNU format", uname: "owner's name", gname: "group's name",
      };
      const val = (fd) => {
        const raw = h.bytes.slice(fd[1], fd[1] + fd[2]);
        let s = "";
        for (const c of raw) { if (c === 0) break; s += String.fromCharCode(c); }
        return s;
      };
      $('[data-r="hdr"]').innerHTML = `
        <p class="g20-mini">header block of <code>${esc(f.name)}</code> · numbers are octal text, ended by a NUL byte</p>
        <div class="g20-tblwrap"><table class="g20-tbl">
          <thead><tr><th scope="col">field</th><th scope="col">offset</th><th scope="col">bytes</th><th scope="col">value</th><th scope="col">meaning</th></tr></thead>
          <tbody>${h.fields.map((fd) => `<tr><th scope="row"><code>${fd[0]}</code></th><td>${fd[1]}</td><td>${fd[2]}</td>
            <td><code>${show(val(fd))}</code></td><td>${esc(MEAN[fd[0]] || "")}</td></tr>`).join("")}</tbody>
        </table></div>
        <p class="g20-fine">The rest of the 512 bytes are zeros. Check it on a real system:
          <code>tar --format=gnu -cf t.tar ${esc(f.name)} &amp;&amp; od -A d -c t.tar | head</code></p>`;
    }
    host.addEventListener("input", (e) => {
      const r = e.target.closest("[data-f]");
      if (!r) return;
      files[+r.dataset.f].size = Math.max(0, Math.min(4096, parseInt(r.value, 10) || 0));
      renderTar();
    });

    function onResize() { drawStage(); }
    if (typeof ResizeObserver !== "undefined") {
      let lastW = 0;
      const ro = new ResizeObserver(() => { const w = host.clientWidth; if (w && w !== lastW) { lastW = w; onResize(); } });
      ro.observe(host);
    }

    recompute();
    renderTar();
  }

  /* ================================================================ */
  /* terminals                                                          */
  /* ================================================================ */
  const base = (p) => String(p || "").split("/").pop();
  const ran = (r, names, pred) => {
    names = [].concat(names);
    return (r.trace || []).filter((t) => names.indexOf(base(t.cmd)) >= 0 && t.status === 0 && (!pred || pred(t.argv || [], t)));
  };
  const opt = (argv, letter, long) => argv.slice(1).some((a) => {
    if (a === "--") return false;
    if (long && (a === long || a.indexOf(long + "=") === 0)) return true;
    return letter && /^-[^-]/.test(a) && a.indexOf(letter) > 0;
  });
  const tarOpt = (argv, letter, long) => opt(argv, letter, long) ||
    (!!argv[1] && /^[A-Za-z]+$/.test(argv[1]) && argv[1].indexOf(letter) >= 0);
  // tar --exclude PATTERN / --exclude=PATTERN (or a prefix of it) whose pattern names .log files, or -X FILE
  const excludesLogs = (a) => a.some((x, i) =>
    (/^--excl(u(de?)?)?=/.test(x) && /log/.test(x)) ||
    (/^--excl(u(de?)?)?$/.test(x) && /log/.test(a[i + 1] || "")) ||
    x === "-X" || /^--exclude-from/.test(x));
  const has = (sh, p) => { try { return sh.fs.exists(p); } catch (e) { return false; } };
  const rd = (sh, p) => { try { return String(sh.fs.read(p)); } catch (e) { return null; } };
  const isFile = (sh, p) => { try { return sh.fs.stat(p).type === "file"; } catch (e) { return false; } };
  const lines = (s) => String(s || "").split("\n").map((l) => l.trim()).filter(Boolean);
  // every regular file under a directory (absolute paths)
  function walk(sh, dir) {
    const out = [];
    const rec = (d) => {
      let names = [];
      try { names = sh.fs.readdir(d); } catch (e) { return; }
      names.forEach((n) => {
        const p = d.replace(/\/$/, "") + "/" + n;
        let st = null;
        try { st = sh.fs.lstat(p); } catch (e) { return; }
        if (st.type === "dir") rec(p);
        else if (st.type === "file") out.push(p);
      });
    };
    rec(dir);
    return out;
  }

  function mountTerm(host, opts) {
    const G = window.GNUSH;
    if (!G || typeof G.mountTerminal !== "function") {
      host.innerHTML = `<div class="g20-fail" role="status">
        <b>The GNU terminal failed to load.</b> Reload the page to try again. Every command in the stage
        above also runs in a real terminal on any GNU/Linux system.</div>`;
      return null;
    }
    return G.mountTerminal(host, opts);
  }

  const H = "/home/learner";

  /* ---------------- stage 8 practice files ------------------------ */
  const MAIN_C =
    "#include <stdio.h>\n#include \"util.h\"\n\nint main(void)\n{\n  puts(greeting());\n  return 0;\n}\n";
  const UTIL_C = "#include \"util.h\"\n\nconst char *greeting(void)\n{\n  return \"Hello from the project\";\n}\n";
  const UTIL_H = "#ifndef UTIL_H\n#define UTIL_H\nconst char *greeting(void);\n#endif\n";
  const BIG_LOG = (() => {
    const msgs = ["request served", "cache refreshed", "user logged in", "backup started", "backup finished",
      "disk check passed", "session expired", "config reloaded"];
    const errs = ["database timeout", "disk /dev/sdb1 read error", "certificate expired", "connection refused"];
    const out = [];
    let e = 0;
    for (let i = 0; i < 240; i++) {
      const hh = String(8 + Math.floor(i / 30)).padStart(2, "0");
      const mm = String((i * 2) % 60).padStart(2, "0");
      let lvl = "INFO ", msg = msgs[(i * 7) % msgs.length];
      if (i % 19 === 7) { lvl = "ERROR"; msg = errs[e++ % errs.length]; }
      else if (i % 11 === 4) { lvl = "WARN "; msg = "slow response: " + (300 + (i * 37) % 700) + " ms"; }
      out.push(`2026-12-15 ${hh}:${mm}:${String((i * 13) % 60).padStart(2, "0")} ${lvl} ${msg}`);
    }
    return out.join("\n") + "\n";
  })();
  const BIG_ERRORS = BIG_LOG.split("\n").filter((l) => l.indexOf("ERROR") >= 0).length;

  const FILES20 = {};
  FILES20[H + "/project/README"] = "A tiny project for practising tar.\nBuild: gcc -o hello src/main.c src/util.c\n";
  FILES20[H + "/project/src/main.c"] = MAIN_C;
  FILES20[H + "/project/src/util.c"] = UTIL_C;
  FILES20[H + "/project/src/util.h"] = UTIL_H;
  FILES20[H + "/project/logs/build.log"] = "gcc -c src/main.c\ngcc -c src/util.c\nlink ok\n";
  FILES20[H + "/project/logs/test.log"] = "test greeting ... ok\n1 test passed\n";
  FILES20[H + "/big.log"] = BIG_LOG;

  const gz = (s) => s != null && s.length > 18 && s.charCodeAt(0) === 0x1f && s.charCodeAt(1) === 0x8b;
  const lastTarArgv = (r, pred) => ran(r, "tar", pred);

  const QUESTS20 = [
    { id: "g20-create", title: "Pack a folder",
      goal: "Bundle the `project` directory into one uncompressed archive, `project.tar`, and let tar print each name as it goes in.",
      hint: "Create (`-c`), verbose (`-v`), and `-f` followed by the archive name. Then the folder.",
      solution: "tar -cvf project.tar project/",
      check: (r, sh) => {
        const d = rd(sh, H + "/project.tar");
        return ran(r, "tar", (a) => tarOpt(a, "c", "--create") && tarOpt(a, "v", "--verbose")).length > 0 && d != null && d.length >= 1024 && d.substr(257, 5) === "ustar" && d.indexOf("project/src/main.c") >= 0;
      } },
    { id: "g20-list", title: "Look inside without unpacking",
      goal: "List what is in `project.tar`, with the long, `ls -l` style details.",
      hint: "`-t` lists. Add `-v` for permissions, owner, size and date.",
      solution: "tar -tvf project.tar",
      check: (r) => lastTarArgv(r).some((t) => /project\/src\/main\.c/.test(t.stdout) && /[-d]rw[-x]r/.test(t.stdout)) },
    { id: "g20-exclude", title: "Leave the logs out",
      goal: "Make a gzip-compressed archive `clean.tar.gz` of `project`, but **exclude** every `*.log` file.",
      hint: "`-z` for gzip, and `--exclude='*.log'` (quoted, so the shell leaves the star alone).",
      solution: "tar -czf clean.tar.gz --exclude='*.log' project/",
      check: (r, sh) => gz(rd(sh, H + "/clean.tar.gz")) &&
        lastTarArgv(r, (a) => tarOpt(a, "c", "--create") && excludesLogs(a)).length > 0 },
    { id: "g20-verify", title: "Prove the logs are gone",
      goal: "List the contents of `clean.tar.gz`. The `src` files should be there, and no `.log` file.",
      hint: "Same as before, with `-z` added: `-tzf`. (GNU tar would also detect gzip by itself.)",
      solution: "tar -tzf clean.tar.gz",
      check: (r) => lastTarArgv(r).some((t) => /src\/main\.c/.test(t.stdout) && !/\.log/.test(t.stdout)) },
    { id: "g20-restore", title: "Restore somewhere else",
      goal: "Make a directory `restore` and extract `clean.tar.gz` **into it**, without changing directory yourself.",
      hint: "`mkdir restore`, then `tar -xzf ARCHIVE -C restore`. Join the two with `&&`.",
      solution: "mkdir -p restore && tar -xzf clean.tar.gz -C restore",
      check: (r, sh) => lastTarArgv(r, (a) => a.some((x) => x === "-C" || /^-[^-]*C/.test(x) || /^--dir/.test(x))).length > 0 &&
        isFile(sh, H + "/restore/project/src/main.c") &&
        rd(sh, H + "/restore/project/src/main.c") === rd(sh, H + "/project/src/main.c") &&
        !has(sh, H + "/restore/project/logs/build.log") },
    { id: "g20-gzip", title: "Compress, but keep the original",
      goal: "Compress `big.log` with gzip at the **best** compression level, and **keep** `big.log` as well.",
      hint: "`-9` is the best level, `-k` keeps the input file.",
      solution: "gzip -k -9 big.log",
      check: (r, sh) => gz(rd(sh, H + "/big.log.gz")) && isFile(sh, H + "/big.log") &&
        ran(r, ["gzip"], (a) => opt(a, "9", "--best")).length > 0 },
    { id: "g20-zgrep", title: "Search the compressed file",
      goal: `Count the lines containing \`ERROR\` in \`big.log.gz\`, reading the compressed file directly (no \`gunzip\` to disk).`,
      hint: "`zgrep` takes grep's options: `-c` counts matching lines. (Or `zcat big.log.gz | grep -c ERROR`.)",
      solution: "zgrep -c ERROR big.log.gz",
      check: (r) => {
        // a z-tool that read big.log.gz itself (zgrep on the plain big.log would also count)
        const z = ran(r, ["zgrep", "zcat", "gunzip", "gzip", "zegrep"], (a) => a.some((x) => /big\.log\.gz$/.test(x)));
        if (!z.length) return false;
        const out = String(r.stdout || "").trim();
        const ls = lines(r.stdout);
        return out === String(BIG_ERRORS) || (ls.length === BIG_ERRORS && ls.every((l) => l.indexOf("ERROR") >= 0));
      } },
  ];

  /* ---------------- stage 9 practice files ------------------------ */
  const TOOL10 =
    "tool 1.0 release notes\n======================\n\n" +
    "- first public release\n- reads plain text and CSV\n- prints a summary table\n\n" +
    "Install: tar -xzf tool-1.0.tar.gz && cd tool-1.0 && ./configure && make\n";
  const TOOL11_FULL =
    "tool 1.1 release notes\n======================\n\n" +
    "- new: --json output\n- fixed: crash on empty input\n- faster CSV parsing\n- documentation updated\n\n" +
    "Install: tar -xzf tool-1.1.tar.gz && cd tool-1.1 && ./configure && make\n";
  const TOOL11_CUT = TOOL11_FULL.slice(0, 61);   // the download stopped part-way
  // sha256 of TOOL10 and TOOL11_FULL (checked in the tests)
  const SUM10 = "e6c62d210b28a41852c6f71e395084e6ab58009788f3bb75c8a34cd79c06cb98";
  const SUM11 = "3e069acb45d22ff70a01bab63fcfc3610d64b65d040b532ae2e65029a1ad731a";

  const SITE = "https://docs.example.org";
  const DL = "https://downloads.example.org/tool";
  const page = (title, body) =>
    `<!DOCTYPE html>\n<html lang="en">\n<head><meta charset="utf-8"><title>${title}</title>` +
    `<link rel="stylesheet" href="../style.css"></head>\n<body>\n<h1>${title}</h1>\n${body}\n</body>\n</html>\n`;
  const M = H + "/mirror/docs.example.org";
  const FILES21 = {};
  FILES21[H + "/downloads/tool-1.0.txt"] = TOOL10;
  FILES21[H + "/downloads/tool-1.1.txt"] = TOOL11_CUT;
  FILES21[H + "/downloads/SHA256SUMS"] = `${SUM10}  tool-1.0.txt\n${SUM11}  tool-1.1.txt\n`;
  FILES21[M + "/index.html"] = page("Tool documentation",
    `<ul>\n<li><a href="manual/index.html">Manual</a></li>\n<li><a href="releases/index.html">Releases</a></li>\n` +
    `<li><a href="${SITE}/news/">News</a></li>\n</ul>`);
  FILES21[M + "/style.css"] = "body { font-family: sans-serif; max-width: 40em; margin: auto; }\n";
  FILES21[M + "/manual/index.html"] = page("Manual",
    `<ol>\n<li><a href="install.html">Installing</a></li>\n<li><a href="usage.html">Usage</a></li>\n</ol>`);
  FILES21[M + "/manual/install.html"] = page("Installing",
    `<p>Download a release from the <a href="../releases/index.html">releases page</a>, then unpack it with tar.</p>`);
  FILES21[M + "/manual/usage.html"] = page("Usage",
    `<p>Run <code>tool FILE</code>. See also the <a href="${SITE}/manual/faq.html">FAQ</a>.</p>`);
  FILES21[M + "/releases/index.html"] = page("Releases",
    `<ul>\n<li><a href="${DL}/tool-1.0.tar.gz">tool-1.0.tar.gz</a> (<a href="${DL}/tool-1.0.tar.gz.sig">signature</a>)</li>\n` +
    `<li><a href="${DL}/tool-1.1.tar.gz">tool-1.1.tar.gz</a> (<a href="${DL}/tool-1.1.tar.gz.sig">signature</a>)</li>\n` +
    `<li><a href="${DL}/tool-1.2.tar.gz">tool-1.2.tar.gz</a> (<a href="${DL}/tool-1.2.tar.gz.sig">signature</a>)</li>\n</ul>`);
  const TARBALLS = ["1.0", "1.1", "1.2"].map((v) => `${DL}/tool-${v}.tar.gz`);
  const pemBody = (text) => {
    const b = typeof btoa === "function" ? btoa(text) : "";
    return (b.match(/.{1,64}/g) || []).join("\n");
  };
  FILES21[H + "/chain.pem"] =
    "-----BEGIN CERTIFICATE-----\n" +
    pemBody("Practice file for Carino Learn: this stands for the server certificate of docs.example.org. Not a real certificate.") +
    "\n-----END CERTIFICATE-----\n" +
    "-----BEGIN CERTIFICATE-----\n" +
    pemBody("Practice file for Carino Learn: this stands for the intermediate certificate that signed it. Not a real certificate.") +
    "\n-----END CERTIFICATE-----\n";

  const QUESTS21 = [
    { id: "g21-sums", title: "Did the downloads arrive whole?",
      goal: "In `downloads/` there are two files and a `SHA256SUMS` list from the publisher. Check both files against it.",
      hint: "`cd downloads`, then `sha256sum -c SHA256SUMS`. A failure exits with status 1: that is the answer, not a mistake.",
      solution: "cd downloads && sha256sum -c SHA256SUMS",
      check: (r) => (r.trace || []).some((t) => base(t.cmd) === "sha256sum" &&
        /tool-1\.0\.txt: OK/.test(t.stdout) && /tool-1\.1\.txt: FAILED/.test(t.stdout)) },
    { id: "g21-html", title: "Count the mirrored pages",
      goal: "`wget -m` saved a copy of a documentation site under `~/mirror`. How many `.html` pages are in it?",
      hint: "`find ~/mirror -name '*.html'` lists them; pipe that into `wc -l`.",
      solution: "find ~/mirror -name '*.html' | wc -l",
      check: (r, sh) => {
        const n = walk(sh, H + "/mirror").filter((p) => /\.html$/.test(p)).length;
        return ran(r, ["find", "ls"]).length > 0 && String(r.stdout || "").trim() === String(n);
      } },
    { id: "g21-live", title: "Links that still point online",
      goal: "Without `-k`, saved pages keep links to the live site. List the pages under `~/mirror` that still contain `https://docs.example.org`.",
      hint: "`grep -r` searches a whole tree, and `-l` prints only the names of files that match.",
      solution: "grep -rl 'https://docs.example.org' ~/mirror",
      check: (r, sh) => {
        const want = walk(sh, H + "/mirror").filter((p) => (rd(sh, p) || "").indexOf(SITE) >= 0).map(base).sort();
        const got = lines(r.stdout).map(base).sort();
        return ran(r, ["grep", "egrep", "fgrep"]).length > 0 && want.length > 0 && got.join(" ") === want.join(" ");
      } },
    { id: "g21-urls", title: "A download list for wget -i",
      goal: "Pull every release tarball URL (ending in `.tar.gz`) out of `~/mirror/docs.example.org/releases/index.html` into `~/urls.txt`, **each URL once**, one per line, ready for `wget -i urls.txt`.",
      hint: "`grep -o` prints only the matching part: `'https://[^\"]*\\.tar\\.gz'` stops before the closing quote. The `.sig` links start with the same text, so each URL turns up twice: `sort -u` keeps one. Redirect with `>`.",
      solution: "grep -o 'https://[^\"]*\\.tar\\.gz' ~/mirror/docs.example.org/releases/index.html | sort -u > ~/urls.txt",
      check: (r, sh) => {
        const got = lines(rd(sh, H + "/urls.txt"));
        return got.length === TARBALLS.length && got.slice().sort().join(" ") === TARBALLS.slice().sort().join(" ");
      } },
    { id: "g21-resume", title: "Find the resume option",
      goal: "`tool-1.1.txt` was cut off. Ask wget's own help which option **continues** a partial download.",
      hint: "`wget --help` prints every option; filter it with `grep -i continue`.",
      solution: "wget --help | grep -i continue",
      check: (r) => ran(r, ["wget", "man"], (a) => a.indexOf("--help") > 0 || a.indexOf("wget") > 0).length > 0 &&
        /continue/i.test(r.stdout || "") },
    { id: "g21-chain", title: "How long is the chain?",
      goal: "A server sends its certificate plus the ones that signed it. `chain.pem` holds such a chain (practice data). Count the certificates in it.",
      hint: "Each one starts with a `-----BEGIN CERTIFICATE-----` line, and `grep -c` counts matching lines. The file is in your home directory, `~/chain.pem`.",
      solution: "grep -c 'BEGIN CERTIFICATE' ~/chain.pem",
      check: (r) => ran(r, ["grep", "egrep", "fgrep", "wc", "gawk", "awk"]).length > 0 && String(r.stdout || "").trim() === "2" },
  ];

  /* ---------------- register ---------------------------------------- */
  L.push(
    {
      at: 8,
      title: "DEFLATE in slow motion",
      blurb:
        "Type any text and watch the first half of gzip's DEFLATE at work: every repeat becomes a " +
        "**(length, distance)** back-reference, drawn as an arc to where it was seen before. Below, see " +
        "how `tar` lays files out in 512-byte blocks, and why a tiny archive is still 10,240 bytes.",
      mount: mountDeflate,
    },
    {
      at: 8,
      title: "Try it in the GNU terminal: archives",
      blurb:
        "A real shell in your browser with a `project/` folder and a `big.log` to practice on. " +
        "Pack, list, exclude, restore and compress; each quest checks the files you actually made.",
      mount(host) {
        mountTerm(host, {
          compact: true,
          rows: 14,
          storageKey: "gnu-20",
          files: FILES20,
          intro: "Stage 8 practice: `project/` (C sources and logs) and `big.log` are in your home directory. Try `ls -R project` first.",
          quests: QUESTS20,
        });
      },
    },
    {
      at: 9,
      title: "Try it in the GNU terminal: after the download",
      blurb:
        "The network is not reachable from this sandbox, so these quests work on what downloads leave " +
        "behind: checksums to verify, a `wget -m` mirror to inspect, a URL list for `wget -i`, and a certificate chain.",
      mount(host) {
        mountTerm(host, {
          compact: true,
          rows: 14,
          storageKey: "gnu-21",
          files: FILES21,
          intro: "Stage 9 practice: `downloads/`, `mirror/` and `chain.pem` are in your home directory. This sandbox cannot reach the internet, so the quests work on files that downloads already left behind.",
          // the resume quest needs the sandbox's wget; leave it out if no command file registered one
          quests: QUESTS21.filter((q) => q.id !== "g21-resume" || !!(window.GNUSH && window.GNUSH.commands && window.GNUSH.commands.wget)),
        });
      },
    }
  );

  // for tests
  Object.defineProperty(C, "_g2021", { value: { lz77, fixedBlockBytes, tarHeader, TAR_MTIME, BIG_LOG, TOOL10, TOOL11_FULL, SUM10, SUM11, QUESTS20, QUESTS21, FILES20, FILES21 } });
})();
