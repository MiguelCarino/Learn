/* =====================================================================
   Carino Learn — course: GNU system, stages 10 and 11
     22  GnuPG: signatures & encryption   (keys, fingerprints, signing,
                                           verifying a GNU download,
                                           encryption, trust, the agent)
     23  Your working day                 (screen, parallel, stow, time,
                                           which, less, bc/dc, units,
                                           datamash, recutils, gcal,
                                           mcron, aspell)
   Pushes the two stages onto window.COURSES["gnu-system"].stages and their labs onto
   window.COURSE_MINILABS["gnu-system"]. Loads after js/courses/gnu.js, js/labs.js and
   the GNU terminal (js/gnu/term.js). Styles: css/gnu-stage-22-23.css (g22-).
   ===================================================================== */

(function () {
  "use strict";

  const C = window.COURSES && window.COURSES["gnu-system"];
  if (!C) return;

  /* -------------------------------------------------------------- 22 */
  const stage22 = {
    n: 10,
    title: "GnuPG: signatures & encryption",
    tag: "keys, signatures, trust",
    time: "half a day",
    payoff:
      "How do you know the `hello-2.12.3.tar.gz` you downloaded is the file GNU released, and not " +
      "one that a mirror or an attacker swapped? And how do you send a file that only one person " +
      "can open? **GnuPG** (the GNU Privacy Guard, the `gpg` command) answers both with " +
      "**public-key cryptography**: a pair of keys, one you share with everyone and one that never " +
      "leaves your computer. In this stage you make a keypair, sign and verify files, check a real " +
      "GNU release, encrypt for a person or with a passphrase, and meet the helper programs GnuPG " +
      "runs behind the scenes.",
    concepts: [
      "public & private keys", "gpg --full-gen-key", "keyrings", "fingerprints",
      "--sign · --clearsign · --detach-sign", "--verify", "--encrypt · --decrypt", "--symmetric",
      "web of trust vs TOFU", "gpg-agent · pinentry", "gpgsm (S/MIME)", "dirmngr", "gpgconf",
      "libgcrypt · Libassuan", "Nettle · GnuTLS",
    ],
    code:
`# 0. Which GnuPG is this, and what is it made of?
gpg --version                         # the version, its libgcrypt, the algorithms
gpgconf --list-components             # gpg, gpgsm, keyboxd, gpg-agent, dirmngr, pinentry...
gpgconf --list-dirs homedir           # where your keys live: ~/.gnupg

# 1. Make your keypair (it asks: key type, expiry, name, email, passphrase)
gpg --full-generate-key               # short form: --full-gen-key
gpg --list-keys                       # your public keyring (short: -k)
gpg --list-secret-keys --keyid-format=long   # secret keys you hold (-K)
gpg --fingerprint you@example.org     # the 40-digit fingerprint people compare

# 2. Share your public key, collect other people's
gpg --armor --export you@example.org > you.asc   # send this file to anyone
gpg --show-keys bob.asc               # look at a key file without importing it
gpg --import bob.asc                  # add Bob's public key to your keyring
gpg --locate-keys carol@example.org   # fetch a key from Carol's own domain (WKD)

# 3. Sign: four shapes of the same idea
gpg --clearsign notes.txt             # notes.txt.asc: readable text + signature
gpg --detach-sign notes.txt           # notes.txt.sig: only the signature (binary)
gpg --armor --detach-sign notes.txt   # notes.txt.asc: only the signature (text)
gpg --sign notes.txt                  # notes.txt.gpg: compressed text + signature

# 4. Verify
gpg --verify notes.txt.asc            # a clearsigned file
gpg --verify notes.txt.sig notes.txt  # detached: the signature first, then the data

# 5. Verify a real GNU download
wget https://ftp.gnu.org/gnu/hello/hello-2.12.3.tar.gz
wget https://ftp.gnu.org/gnu/hello/hello-2.12.3.tar.gz.sig
wget https://ftp.gnu.org/gnu/gnu-keyring.gpg
gpgv --keyring ./gnu-keyring.gpg hello-2.12.3.tar.gz.sig hello-2.12.3.tar.gz
# or: gpg --import gnu-keyring.gpg, then gpg --verify hello-2.12.3.tar.gz.sig hello-2.12.3.tar.gz

# 6. Encrypt
gpg --encrypt -r bob@example.org -r you@example.org report.pdf   # report.pdf.gpg
gpg --output copy.pdf --decrypt report.pdf.gpg   # needs a matching secret key
gpg --symmetric --cipher-algo AES256 backup.tar  # backup.tar.gpg, passphrase only

# 7. Trust
gpg --sign-key bob@example.org        # certify: "I checked that this is Bob's key"
gpg --edit-key bob@example.org        # interactive: fpr, sign, trust, quit
gpg --trust-model tofu+pgp --verify notes.txt.asc   # trust on first use

# 8. The helpers behind gpg
gpg-connect-agent reloadagent /bye    # make gpg-agent re-read gpg-agent.conf
gpgconf --kill gpg-agent              # stop it; the next gpg starts it again
gpgsm --list-keys                     # S/MIME: X.509 certificates, not OpenPGP keys`,
    lang: "bash",
    walkthrough: [
      "**Public-key cryptography in one paragraph**: you have a **keypair**. The **public key** can be given to anyone; the **private key** (GnuPG says *secret key*) stays on your computer, protected by a passphrase. What the private key **signs**, anyone with the public key can **check**. What anyone **encrypts** with your public key, only your private key can **decrypt**. Signing proves *who* made a file and that it has not changed by one bit; encryption decides *who can read* it. They are separate, and you can use either one alone.",
      "**`gpg --version`** — on Fedora `gpg` is GnuPG 2 (the package is `gnupg2`, and `gpg2` is another name for the same program). The output names the **libgcrypt** version: that library does the actual mathematics. The `Supported algorithms` list shows what this build can do.",
      "**`gpgconf --list-components`** — GnuPG is not one program but a team: **`gpg`** (OpenPGP), **`gpgsm`** (S/MIME), **`keyboxd`** (keeps the public keys in recent versions), **`gpg-agent`** (holds your secret keys and caches passphrases), **`dirmngr`** (all network access: keyservers, Web Key Directory, certificate revocation lists), **`pinentry`** (the small dialog that asks for your passphrase) and **`scdaemon`** (smartcards and USB security keys). They talk to each other over local sockets with the **Assuan** protocol, implemented by the **Libassuan** library.",
      "**`gpgconf --list-dirs homedir`** — prints `~/.gnupg`, the folder that holds your **keyrings**: public keys in `pubring.kbx` (or, in a folder first created by a recent GnuPG 2.4, in `public-keys.d/`, managed by **keyboxd**; `gpg --list-keys` then prints `[keyboxd]` at the top), secret keys in `private-keys-v1.d/`, which only gpg-agent reads, the trust database `trustdb.gpg` and the config files `gpg.conf` and `gpg-agent.conf`. Back this folder up; if you lose the secret key, nobody can recreate it.",
      "**`gpg --full-generate-key`** — asks a few questions. Current GnuPG 2.4 offers **ECC** (elliptic-curve cryptography) with Curve 25519 by default, which makes an **Ed25519** key for signing and a **Cv25519** subkey for encryption; RSA with 3072 or 4096 bits is also fine. Give it an **expiry date** (you can extend it later) and a strong passphrase. **`gpg --quick-generate-key 'Your Name <you@example.org>'`** does the same with the defaults and no questions.",
      "**`gpg --list-keys`** — each key prints as `pub` (the main key, `[SC]` = sign and certify), its fingerprint, the `uid` (name and email) with its validity in brackets, and `sub` subkeys (`[E]` = encrypt). **`--list-secret-keys`** shows `sec`/`ssb` for the keys you can actually use; **`--keyid-format=long`** adds the 16-hex-digit key ID.",
      "**`gpg --fingerprint you@example.org`** — the **fingerprint** is a hash of the public key, printed as 40 hexadecimal digits in groups of four. A name and an email are just text anyone can type; the fingerprint is what identifies a key. Before you trust a key, compare its fingerprint with one you got another way: in person, on the phone, from a website over HTTPS.",
      "**`gpg --armor --export you@example.org > you.asc`** — exports your **public** key. **`--armor`** (`-a`) writes text that starts with `-----BEGIN PGP PUBLIC KEY BLOCK-----`, safe to paste into an email or a web page; without it the output is binary. (`--export-secret-keys` exists for backups: keep that file offline.)",
      "**`gpg --show-keys bob.asc`** prints the keys inside a file, with fingerprints, without adding them to your keyring. **`gpg --import bob.asc`** adds them. Importing does not mean trusting: it only puts the key where gpg can find it.",
      "**`gpg --locate-keys carol@example.org`** — asks **dirmngr** to find the key for that address, by default through the **WKD** (Web Key Directory): a file published at a fixed address on Carol's own domain, so you get the key from whoever controls `example.org`. dirmngr can also talk to keyservers (`--recv-keys FINGERPRINT`); it is the only GnuPG part that goes on the network.",
      "**`gpg --clearsign notes.txt`** — writes **`notes.txt.asc`**: the original text, readable, between `-----BEGIN PGP SIGNED MESSAGE-----` and the signature block. Good for email and announcements. A signature is made by hashing the text and signing that hash with your private key; the `Hash:` line names the hash function (SHA512 for an Ed25519 key on GnuPG 2.4).",
      "**`gpg --detach-sign notes.txt`** — writes **`notes.txt.sig`**, the signature alone, and leaves the file untouched. This is how GNU and most projects sign release tarballs. Add **`--armor`** for a text `.asc` file instead. Use **`-u you@example.org`** (`--local-user`) to choose which of your keys signs.",
      "**`gpg --sign notes.txt`** — writes **`notes.txt.gpg`**, a binary package with the compressed text and the signature together; you need `gpg` to read it back (`gpg --decrypt notes.txt.gpg` prints the text and checks the signature). It is the least common of the four.",
      "**`gpg --verify notes.txt.asc`** — checks the signature and prints `Good signature from \"Alice Example <alice@example.org>\"` and exit status 0, or `BAD signature` and exit status 1 if even one character changed. For a **detached** signature give both files, **signature first**: `gpg --verify notes.txt.sig notes.txt`.",
      "**Verifying a GNU download**: fetch the tarball, its **`.sig`**, and **`gnu-keyring.gpg`**, the public keys of GNU maintainers that the GNU project publishes. **`gpgv`** is the verify-only member of GnuPG: **`--keyring ./gnu-keyring.gpg`** tells it which keys to check against (the `./` matters: a bare name means a file inside `~/.gnupg`). For `hello-2.12.3` it prints `Good signature from \"Collin Funk <collin.funk1@gmail.com>\"` and exits with status 0. You may see guides that give `--keyring` to `gpg` itself: when keyboxd is in use (the default for new key folders on Fedora today), gpg answers `Specified keyrings are ignored` and fails with `No public key`. The alternative is `gpg --import gnu-keyring.gpg` followed by `gpg --verify`; then gpg also prints `WARNING: This key is not certified with a trusted signature!`, which means **you** have not certified that key, not that the file is bad. Either way, check the printed fingerprint against the maintainer's release announcement.",
      "**`gpg --encrypt -r bob@example.org -r you@example.org report.pdf`** — encrypts for each **recipient** (`-r`) and writes `report.pdf.gpg`. Add yourself as a recipient, or you cannot open your own file later. Under the hood gpg picks a random **session key**, encrypts the file with it (AES), and encrypts that session key once with each recipient's public key: this is called **hybrid encryption**.",
      "**`gpg --output copy.pdf --decrypt report.pdf.gpg`** — `-d` decrypts; without `--output` (`-o`) the plain text goes to standard output. gpg-agent finds the right secret key, and **pinentry** asks for its passphrase. With no matching secret key the result is `decryption failed: No secret key`.",
      "**`gpg --symmetric --cipher-algo AES256 backup.tar`** — `-c` encrypts with a **passphrase** only, no keys at all: handy for a backup on a USB stick. Decrypt it with `gpg -d backup.tar.gpg` and the same passphrase. The file is only as strong as that passphrase.",
      "**`gpg --sign-key bob@example.org`** — **certifies** Bob's key: you sign it with your key to say \"I checked this fingerprint belongs to Bob\". `--lsign-key` makes a local certification that is never exported. **`gpg --edit-key`** opens a small prompt with commands such as `fpr`, `sign`, `trust` (how much you trust Bob to check *other* people's keys) and `quit`.",
      "**Web of trust vs TOFU**: in the classic **web of trust** (the default `pgp` trust model) a key is valid if you certified it, or if enough people you trust did. It is strong but needs work. **TOFU** (trust on first use, `--trust-model tofu+pgp`, or `trust-model tofu+pgp` in `gpg.conf`) remembers which key it first saw for each email address and warns you if a different key shows up later, the same idea SSH (Secure Shell) uses for host keys.",
      "**`gpg-connect-agent reloadagent /bye`** sends one Assuan command to **gpg-agent**, which is started automatically and caches your passphrase for a while (`default-cache-ttl` in `~/.gnupg/gpg-agent.conf`, in seconds). The **pinentry** program it uses is set there too, for example `pinentry-program /usr/bin/pinentry-curses` for a text-only server. **`gpgconf --kill gpg-agent`** stops it (and forgets cached passphrases); the next `gpg` command starts a fresh one. **`gpgconf --list-options gpg`** lists every option a component accepts.",
      "**`gpgsm --list-keys`** — **gpgsm** does S/MIME, the email signing and encryption built on **X.509 certificates** issued by certificate authorities, the same certificate format web servers use. It shares gpg-agent and dirmngr with `gpg` and uses the **libksba** library to read X.509. On Fedora it is in a separate package, `gnupg2-smime`: `sudo dnf install gnupg2-smime`.",
      "**The libraries**: **libgcrypt** is GnuPG's cryptography library (ciphers, hashes, public-key math), **libgpg-error** gives every part the same error codes, **Libassuan** is the inter-process protocol and **libksba** handles X.509. Two GNU siblings live outside GnuPG: **Nettle**, a small low-level cryptography library, and **GnuTLS**, a TLS (Transport Layer Security, the S in HTTPS) library built on Nettle that many programs use for secure connections; `gnutls-cli example.org` opens a TLS connection by hand.",
    ],
    exercise:
      "In a scratch folder:\n" +
      "  1. Make a keypair with `gpg --quick-generate-key 'Your Name <you@example.org>'` and print its fingerprint.\n" +
      "  2. Write a one-line `memo.txt`, `--clearsign` it, and `--verify` the `.asc`: note the exit status with `echo $?`.\n" +
      "  3. Change one word inside the signed text with `sed -i`, verify again, and read the message and the exit status.\n" +
      "  4. Encrypt `memo.txt` to yourself with `--encrypt -r`, delete the original, and get it back with `--decrypt -o`.\n" +
      "  5. Download `hello-2.12.3.tar.gz`, its `.sig` and `gnu-keyring.gpg` from ftp.gnu.org and verify the tarball with `gpgv --keyring ./gnu-keyring.gpg`. Write down the key fingerprint it prints.",
    drills: [
      "Run `gpg --list-packets notes.txt.sig` and find the hash algorithm and the issuer key ID inside the signature.",
      "Make two detached signatures of the same file a few seconds apart (`-o a.sig` and `-o b.sig`) and compare them with `cmp`: they differ, because each signature records the time it was made.",
      "Encrypt a file with `--symmetric`, decrypt it twice in a row and notice that the second time no passphrase is asked: gpg-agent cached it. Run `gpgconf --kill gpg-agent` and decrypt again.",
      "Run `gpgconf --list-dirs` and find `agent-socket`: that socket is where `gpg` talks to `gpg-agent` using the Assuan protocol.",
      "Export your public key with `--armor` and look at it with `gpg --show-keys`: the fingerprint must match the one `gpg --fingerprint` prints.",
      "Detach-sign a file, then append one byte to the data with `printf x >> file` and verify again. Which file changed, and which one does gpg blame?",
    ],
    note:
      "`Good signature` only means the file matches **some key in your keyring**. If the key came " +
      "from the same place as the file, an attacker who swapped the file could have swapped the key " +
      "too. Always compare the fingerprint with one from a **second source** (the project's website " +
      "over HTTPS, a signed announcement, the person). And for a clearsigned `.asc`, trust only the " +
      "text that gpg itself gives back (`gpg --output memo.txt --decrypt memo.txt.asc`): lines " +
      "outside the `BEGIN`/`END` markers are not covered by the signature.",
  };

  /* -------------------------------------------------------------- 23 */
  const stage23 = {
    n: 11,
    title: "Your working day",
    tag: "small tools, big savings",
    time: "half a day",
    payoff:
      "The last stages built software and protected it. This one is about the hours in between: a " +
      "terminal session that survives a dropped SSH (Secure Shell) connection, every CPU core working " +
      "on a batch job, all your configuration files kept in one folder, timing a command, reading a " +
      "huge log, quick sums and unit conversions, statistics from a CSV (comma-separated values) file, " +
      "a tiny plain-text database, a calendar, scheduled jobs and a spell checker. Each is a small GNU " +
      "program that saves a few minutes, many times a day.",
    concepts: [
      "screen", "parallel ::: and ::::", "parallel -j · {} · {.}", "stow", "time", "which",
      "less (search, follow)", "bc · dc", "units", "datamash", "recutils: recsel · recins · recinf",
      "gcal", "mcron", "aspell",
    ],
    code:
`# --- screen: a terminal that keeps running when you disconnect ---
screen -S work                 # start a session named "work"
#   inside: Ctrl-a c new window · Ctrl-a n next · Ctrl-a " list · Ctrl-a d detach
screen -ls                     # list sessions, e.g. 12345.work (Detached)
screen -r work                 # reattach to it
screen -d -r work              # detach it from wherever it is attached, reattach here

# --- GNU parallel: run jobs side by side ---
parallel gzip ::: data/*.log                  # one gzip per file, several at once
parallel -j 2 'wc -l {}' :::: list.txt        # arguments read from a file; 2 at a time
parallel -k echo {1}-{2} ::: a b ::: 1 2      # every combination, in input order
find src -name '*.c' | parallel --dry-run gcc -c {} -o {.}.o   # print, don't run

# --- stow: a farm of symbolic links ---
cd ~/dotfiles                  # one folder per package: vim/.vimrc, git/.gitconfig
stow -n -v vim                 # dry run: say what it would link, change nothing
stow vim git                   # ~/.vimrc -> dotfiles/vim/.vimrc, and so on
stow -D git                    # remove the git package's links
./configure --prefix=/usr/local/stow/hello-2.12.3 && make && sudo make install
cd /usr/local/stow && sudo stow hello-2.12.3   # link it into /usr/local/bin, ...

# --- measuring and locating ---
time make                      # real (wall clock), user and sys (CPU) time
/usr/bin/time -v gzip -k big.log   # GNU time: also maximum memory and more
which gcc                      # /usr/bin/gcc: the first match in $PATH
type -a ls                     # bash's answer: aliases, functions, files

# --- less: reading big files ---
less +F app.log                # follow a growing log like tail -f; Ctrl-C stops, F resumes
#   in less: /error search · n N next/previous · &error only matching lines · G end · g top · q quit
less -S -N access.log          # chop long lines instead of wrapping; number lines

# --- calculators ---
echo 'scale=4; 22/7' | bc      # 3.1428
echo '2^64' | bc               # 18446744073709551616: no overflow
bc -l <<< 's(1)'               # -l loads the math library: sine of 1 radian
dc -e '2 3 + p'                # 5, in reverse Polish notation
units '3 feet' cm              # * 91.44
units -t '100 km/hour' mph     # 62.137119

# --- tables and records ---
datamash -t, -s --header-in groupby 4 count 1 mean 2 < people.csv
seq 10 | datamash sum 1 mean 1 median 1          # 55  5.5  5.5
recsel -e 'Year > 1980' -p Title books.rec       # query a recfile
recins -t Book -f Title -v 'Dune' -f Year -v 1965 books.rec
recinf books.rec                                 # records per type, e.g. 4 Book

# --- calendar, schedule, spelling ---
gcal -K 1 2027                 # January 2027 with ISO week numbers
gcal --starting-day=1 .        # last, this and next month, weeks start on Monday
mkdir -p ~/.config/cron
cat > ~/.config/cron/backup.guile <<'EOF'
(job '(next-hour '(3)) "tar -czf $HOME/notes.tgz $HOME/notes")
EOF
mcron --schedule=3             # print the next 3 run times; runs nothing
aspell check report.txt        # interactive: fix each misspelling
aspell list < report.txt       # just print the misspelled words`,
    lang: "bash",
    walkthrough: [
      "**`screen -S work`** — **GNU Screen** runs your shell inside a session that does not belong to your terminal window. Close the window or lose the SSH connection and the programs inside keep running. **`-S`** gives the session a name. Everything inside is driven by the prefix key **Ctrl-a** followed by one letter: **`c`** creates a window, **`n`**/**`p`** go to the next/previous one, **`\"`** lists them, **`d`** **detaches** (leaves it running and gives you your normal terminal back). Because Ctrl-a is taken, bash's \"go to start of line\" becomes **Ctrl-a a**.",
      "**`screen -ls`** lists your sessions as `PID.name` with `(Attached)` or `(Detached)`; when there are none it says `No Sockets found`. **`screen -r work`** reattaches. **`screen -d -r work`** first detaches the session from wherever it is still attached (for example a laptop that went to sleep), then attaches it here. **`screen -dmS job long-command`** starts a session already detached, running a command.",
      "**`parallel gzip ::: data/*.log`** — **GNU parallel** builds one command per argument and runs several at the same time. Everything after **`:::`** is an argument list; by default it runs as many jobs at once as your computer has CPU threads (the number `nproc` prints). Four files and four threads: up to four times faster than a `for` loop. The first time you run it in a terminal it prints a request to cite GNU parallel in academic papers; `parallel --citation` explains it and lets you turn the notice off.",
      "**`parallel -j 2 'wc -l {}' :::: list.txt`** — **`::::`** (four colons) reads the arguments from a file, one per line; with no `:::` or `::::` at all, parallel reads them from standard input, like `xargs`. **`{}`** marks where the argument goes. **`-j 2`** limits it to 2 jobs at a time; `-j 0` means as many as possible and `-j 50%` means half the CPU threads.",
      "**`parallel -k echo {1}-{2} ::: a b ::: 1 2`** — two `:::` lists give **every combination** (`a-1 a-2 b-1 b-2`), with `{1}` and `{2}` for each list. Jobs finish in whatever order they finish; **`-k`** (`--keep-order`) prints their output in input order.",
      "**`find ... | parallel --dry-run gcc -c {} -o {.}.o`** — **`{.}`** is the argument without its extension (`src/hello.c` becomes `src/hello`), **`{/}`** is the name without its folder. **`--dry-run`** prints the commands instead of running them: always try it first. Other replacement strings: **`{#}`** the job number, **`{%}`** the job slot it runs in. The lab below draws those slots.",
      "**`cd ~/dotfiles`** then **`stow vim git`** — **GNU Stow** keeps each \"package\" in its own folder and creates **symbolic links** to its files in the **target** folder, which by default is the parent of where you run it. With `~/dotfiles/vim/.vimrc`, `stow vim` creates `~/.vimrc -> dotfiles/vim/.vimrc`. Your configuration lives in one folder you can put in Git, and the links put it where programs look for it.",
      "**`stow -n -v vim`** — **`-n`** (no changes) with **`-v`** (verbose) prints `LINK: .vimrc => dotfiles/vim/.vimrc` and changes nothing. **`stow -D git`** deletes a package's links (never the files in `~/dotfiles`); **`stow -R`** removes and recreates them after you add files. **`-t DIR`** picks another target.",
      "**`./configure --prefix=/usr/local/stow/hello-2.12.3 ...`** then **`sudo stow hello-2.12.3`** in `/usr/local/stow` — the original use of Stow: install each program you build from source into its own folder, then link its `bin/`, `share/` and so on into `/usr/local`. To uninstall, `stow -D` it and delete the folder; to upgrade, stow the new version. Nothing is left scattered around `/usr/local`.",
      "**`time make`** — `time` is a bash keyword that runs the command and prints, on standard error, **`real`** (wall-clock time), **`user`** (CPU time in the program) and **`sys`** (CPU time in the kernel for it). `user` larger than `real` means several cores were busy at once. **`/usr/bin/time -v`** is the separate **GNU time** program (package `time` on Fedora): it adds maximum memory use, page faults and more, and **`-f '%e s %M KB'`** prints just what you ask for.",
      "**`which gcc`** — **GNU which** searches the folders in `$PATH`, in order, and prints the first program with that name: the one the shell would run. **`which -a`** prints every match. It only knows about files; bash's own **`type -a ls`** also tells you about aliases, functions and builtins, which is why it is often the better question.",
      "**`less +F app.log`** — `+` runs a `less` command at start; **`F`** follows the end of the file like `tail -f`. **Ctrl-C** stops following so you can scroll and search, and **`F`** starts again. Inside less: **`/error`** searches forward, **`?error`** backward, **`n`**/**`N`** next/previous match, **`&error`** shows only matching lines (`&` then Enter shows all again), **`G`**/**`g`** end/start, **`q`** quits.",
      "**`less -S -N access.log`** — **`-S`** chops long lines instead of wrapping them (scroll sideways with the arrow keys), **`-N`** numbers lines. You can also type `-S` while less is open to switch it on and off.",
      "**`echo 'scale=4; 22/7' | bc`** — **bc** is an arbitrary-precision calculator. Without `scale` it does whole-number division (`22/7` is `3`); **`scale=4`** keeps 4 decimal places. **`2^64`** prints all 20 digits, because bc numbers have no fixed size. **`bc -l`** loads the math library and sets `scale=20`: `s()` sine, `c()` cosine, `a()` arctangent, `l()` natural log, `e()` exponential. `obase=2` prints in binary.",
      "**`dc -e '2 3 + p'`** — **dc** is the older desk calculator, in **reverse Polish notation**: push numbers on a stack, then an operator takes the top two. **`p`** prints the top of the stack. `4 5 * 2 + p` prints 22. bc was originally written as a front end that translated into dc.",
      "**`units '3 feet' cm`** — **GNU units** converts between thousands of units. It prints `* 91.44` (multiply to convert) and `/ 0.010936133` (the inverse). **`-t`** (terse) prints only the number. It understands compound units (`km/hour`), and temperatures as functions: `units -t 'tempF(98.6)' tempC` prints 37.",
      "**`datamash -t, -s --header-in groupby 4 count 1 mean 2 < people.csv`** — **GNU datamash** does statistics on columns of text. **`-t,`** says fields are separated by commas, **`-s`** sorts first (grouping needs equal keys next to each other), **`--header-in`** skips the header line, and **`groupby 4 count 1 mean 2`** prints, for each value of column 4 (the department), how many rows it has and the mean of column 2 (the age). Other operations include `sum`, `min`, `max`, `median`, `sstdev`, `unique` and `countunique`.",
      "**`seq 10 | datamash sum 1 mean 1 median 1`** — without `-t`, fields are separated by a tab, and the output is too: `55`, `5.5` and `5.5`.",
      "**`recsel -e 'Year > 1980' -p Title books.rec`** — **GNU recutils** keeps a small database in a plain-text **recfile**: records separated by blank lines, each line `Field: value`, and a `%rec: Book` line naming the record type. **`recsel`** selects records: **`-e`** gives a condition, **`-p`** picks which fields to print, **`-q`** searches for text, **`-c`** counts.",
      "**`recins -t Book -f Title -v 'Dune' -f Year -v 1965 books.rec`** adds a record (each `-f` field gets the next `-v` value), **`recdel`** deletes, **`recset`** changes fields, and **`recinf books.rec`** prints how many records of each type the file holds (`4 Book` after adding Dune to three books). Because it is plain text, `grep`, `diff` and Git all work on it too.",
      "**`gcal -K 1 2027`** — **GNU gcal** is an extended `cal`: today is highlighted (shown as `<16>` when the output is plain text), **`-K`** adds a column of ISO week numbers (`CW`), and **`.`** shows the previous, current and next month side by side. **`--starting-day=1`** starts weeks on Monday. It can also list holidays for many countries and print your own dated reminders from a resource file.",
      "**`~/.config/cron/backup.guile`** and **`mcron --schedule=3`** — **GNU mcron** is a cron replacement whose jobs are written in Guile Scheme (or classic crontab lines in a `.vixie` file). `(job '(next-hour '(3)) \"...\")` runs the command every day at 3 o'clock; `(job \"15 */2 * * *\" \"...\")` uses crontab syntax. **`--schedule=3`** prints the next 3 run times without running anything; **`mcron -d`** runs it as a background daemon. It is the cron of the GNU Guix System; Fedora does not package it and uses cron or systemd timers instead.",
      "**`aspell check report.txt`** — **GNU Aspell** opens the file and stops at each word it does not know, offering numbered suggestions; it can **i**gnore, **r**eplace, **a**dd to your personal dictionary (`~/.aspell.en.pws`) or e**x**it, and it saves a `.bak` copy. **`aspell list < report.txt`** prints only the misspelled words, which is handy in a script; **`-l en_US`** picks the dictionary (`aspell dump dicts` lists them), and **`--mode=tex`** or **`--mode=html`** skips markup.",
    ],
    exercise:
      "Plan a small batch job, the working-day way:\n" +
      "  1. Start `screen -S batch`, and inside it make five copies of a big text file with a `for` loop.\n" +
      "  2. Compress them with `time parallel gzip ::: copy*`, then gunzip and compress again with `time parallel -j 1 gzip ::: copy*`. Compare `real` for the two.\n" +
      "  3. Detach with Ctrl-a d, run `screen -ls`, and reattach with `screen -r batch`.\n" +
      "  4. Print the total size of the `.gz` files with `ls -l copy*.gz | datamash -W sum 5` (`-W`: fields are separated by runs of spaces; column 5 is the size), and use `units` to say it in mebibytes: `units -t 'N bytes' MiB`.\n" +
      "  5. Put your `.bashrc` in `~/dotfiles/bash/`, remove the original, and `stow bash` it back into place. Check with `ls -l ~/.bashrc`.",
    drills: [
      "Compare `echo '10/3' | bc` with `echo '10/3' | bc -l`, then set `scale=50` and divide 1 by 7.",
      "Run `parallel --dry-run echo {/} {.} {#} ::: /tmp/a.txt /tmp/b.tar.gz` and explain each replacement string in the output.",
      "Use `datamash -t, -s --header-in groupby 3 count 1 < people.csv` to count people per city, then `sort -t, -k2 -nr` the result.",
      "Write a `todo.rec` with three tasks (`Title`, `Done: yes/no`) and print only the unfinished ones with `recsel -e \"Done = 'no'\"`.",
      "Convert your height and a speed limit with `units -t`, then try `units` with no arguments and answer its `You have:` / `You want:` prompts.",
      "Open a large log with `less -N`, search for a word with `/`, jump through the matches with `n`, then type `&` and the word to see only the matching lines.",
      "Run `which -a python3` and `type -a python3`, and explain any difference.",
    ],
    note:
      "Stow will not replace a real file: if `~/.vimrc` already exists, `stow vim` stops with " +
      "`cannot stow ... over existing target .vimrc since neither a link nor a directory and --adopt " +
      "not specified` and changes nothing. Move your existing file into the package first and stow " +
      "again. `--adopt` does that move for you, but it keeps the file that was in your home folder, " +
      "replacing the one in `~/dotfiles`; if that folder is a Git repository, run `git diff` " +
      "afterwards to see what changed.",
  };

  C.stages.push(stage22, stage23);

  /* =================================================================
     Labs
     ================================================================= */
  const LABS = (window.COURSE_MINILABS = window.COURSE_MINILABS || {});
  const L = (LABS["gnu-system"] = LABS["gnu-system"] || []);

  const esc = (s) =>
    String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  let uid = 0;
  const reducedMotion = () => {
    try { return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); }
    catch (e) { return false; }
  };

  /* ---- SHA-256 (FIPS 180-4), synchronous, for the lab and the quests ---- */
  const SHA_K = [], SHA_H = [];
  (function () {
    const frac = (x) => ((x - Math.floor(x)) * 4294967296) >>> 0;
    let n = 2, found = 0;
    while (found < 64) {
      let prime = true;
      for (let f = 2; f * f <= n; f++) if (n % f === 0) { prime = false; break; }
      if (prime) {
        if (found < 8) SHA_H.push(frac(Math.pow(n, 1 / 2)));
        SHA_K.push(frac(Math.pow(n, 1 / 3)));
        found++;
      }
      n++;
    }
  })();
  function utf8(s) {
    if (typeof TextEncoder === "function") return new TextEncoder().encode(s);
    const u = unescape(encodeURIComponent(s));
    const b = new Uint8Array(u.length);
    for (let i = 0; i < u.length; i++) b[i] = u.charCodeAt(i);
    return b;
  }
  function sha256(bytes) {
    if (typeof bytes === "string") bytes = utf8(bytes);
    const l = bytes.length;
    const nb = ((l + 9 + 63) >> 6) << 6;
    const m = new Uint8Array(nb);
    m.set(bytes); m[l] = 0x80;
    const dv = new DataView(m.buffer);
    dv.setUint32(nb - 8, Math.floor(l / 0x20000000));
    dv.setUint32(nb - 4, (l << 3) >>> 0);
    const H = SHA_H.slice();
    const w = new Uint32Array(64);
    const rotr = (x, r) => (x >>> r) | (x << (32 - r));
    for (let i = 0; i < nb; i += 64) {
      for (let t = 0; t < 16; t++) w[t] = dv.getUint32(i + 4 * t);
      for (let t = 16; t < 64; t++) {
        const a = w[t - 15], b = w[t - 2];
        const s0 = rotr(a, 7) ^ rotr(a, 18) ^ (a >>> 3);
        const s1 = rotr(b, 17) ^ rotr(b, 19) ^ (b >>> 10);
        w[t] = (w[t - 16] + s0 + w[t - 7] + s1) >>> 0;
      }
      let [a, b, c, d, e, f, g, h] = H;
      for (let t = 0; t < 64; t++) {
        const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const ch = (e & f) ^ (~e & g);
        const t1 = (h + S1 + ch + SHA_K[t] + w[t]) >>> 0;
        const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
      H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
    }
    return H.map((x) => x.toString(16).padStart(8, "0")).join("");
  }
  function sha256Bytes(bytes) {
    const hex = sha256(bytes), out = new Uint8Array(32);
    for (let i = 0; i < 32; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
    return out;
  }

  /* ---- toy RSA with small numbers (shown openly as a toy) ---- */
  function modPow(b, e, m) {
    let r = 1; b %= m;
    while (e > 0) {
      if (e & 1) r = (r * b) % m;
      b = (b * b) % m;
      e = Math.floor(e / 2);
    }
    return r;
  }
  function modInv(a, m) {
    let [r0, r1, s0, s1] = [m, a % m, 0, 1];
    while (r1 !== 0) {
      const q = Math.floor(r0 / r1);
      [r0, r1] = [r1, r0 - q * r1];
      [s0, s1] = [s1, s0 - q * s1];
    }
    return ((s0 % m) + m) % m;
  }
  function makeKey(name, p, q, e) {
    const n = p * q, phi = (p - 1) * (q - 1);
    return { name, p, q, n, e, d: modInv(e, phi) };
  }

  /* ---- a GNU terminal with quests, or a clear message ---- */
  function terminalLab(host, opts) {
    const G = window.GNUSH;
    const fail = () => {
      host.innerHTML =
        '<div class="g22-fallback" role="status"><b>The terminal failed to load.</b> ' +
        "Reload the page to try again; the commands in the stage above work the same in any GNU/Linux terminal.</div>";
    };
    if (!G || typeof G.mountTerminal !== "function") { fail(); return; }
    try { G.mountTerminal(host, opts); }
    catch (e) {
      if (window.console) console.error("gnu-22/23 terminal", e);
      fail();
    }
  }
  const lst = (sh, p) => { try { return sh.fs.lstat(p); } catch (e) { return null; } };
  const rd = (sh, p) => { try { return sh.fs.read(p); } catch (e) { return null; } };
  const rp = (sh, p) => { try { return sh.fs.realpath(p); } catch (e) { return null; } };
  const traces = (r) => (r && r.trace) || [];
  const traced = (r, names, pred) => traces(r).some((t) => names.indexOf(t.cmd) >= 0 && (!pred || pred(t)));
  const hasArg = (t, list) => (t.argv || []).some((a) => list.indexOf(a) >= 0 ||
    (/^-[A-Za-z]+$/.test(a) && list.some((f) => /^-[A-Za-z]$/.test(f) && a.indexOf(f[1]) > 0)));
  const outOf = (t) => String(t.stdout || "") + String(t.stderr || "");

  /* ================================================================
     at 22: sign, tamper, verify; encrypt for Bob
     ================================================================ */
  L.push({
    at: 10,
    title: "Sign, tamper, verify",
    blurb:
      "Alice signs a message, you change it on the way, Bob checks it. The hash is real **SHA-256**; " +
      "the keys are **toy RSA** with numbers small enough to read, so every step can be checked by " +
      "hand. Then encrypt the message for Bob and see that only Bob's private key opens it.",
    mount(host) {
      const id = "g22s" + (++uid);
      const A = makeKey("Alice", 61, 53, 17);
      const B = makeKey("Bob", 67, 71, 17);
      const KEYS = { alice: A, bob: B };
      const DEFAULT = "Meet me at the library at 10:00. Alice";
      const S = { signed: null, sig: null, digest: null, rand: 7, wrapped: null, cipher: null, key: null, flips: 0 };

      const digestNum = (hex, n) => parseInt(hex.slice(0, 8), 16) % n;
      function keystream(k, len) {
        const out = new Uint8Array(len);
        for (let i = 0, blk = 0; i < len; blk++) {
          const h = sha256Bytes(utf8("session-key " + k + " block " + blk));
          for (let j = 0; j < 32 && i < len; j++, i++) out[i] = h[j];
        }
        return out;
      }
      const hex = (bytes) => Array.prototype.map.call(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
      function asText(bytes) {
        try {
          if (typeof TextDecoder === "function") return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
        } catch (e) { /* not valid UTF-8: fall through */ }
        return Array.prototype.map.call(bytes, (b) => (b >= 32 && b < 127 ? String.fromCharCode(b) : "·")).join("");
      }
      const keyCard = (k, who) => `
        <div class="g22-key g22-key-${who}">
          <div class="g22-key-h"><span class="g22-dot" aria-hidden="true"></span>${esc(k.name)}'s keypair</div>
          <dl class="g22-dl">
            <dt>public</dt><dd><code>n = ${k.n}</code> <code>e = ${k.e}</code></dd>
            <dt>private</dt><dd><code>d = ${k.d}</code> <span class="g22-muted">(only ${esc(k.name)} has it; n = ${k.p} × ${k.q})</span></dd>
          </dl>
        </div>`;

      host.innerHTML = `
        <div class="viz g22-lab">
          <p class="g22-toy" role="note"><b>A toy, honestly labeled:</b> real keys use Curve 25519 or
            3072-bit RSA, and real signatures cover the whole hash. Here the RSA numbers have 4 digits and the
            signature covers only the first 32 bits of the hash, reduced modulo <code>n</code>, so you can follow
            the arithmetic.</p>
          <div class="g22-keys">${keyCard(A, "alice")}${keyCard(B, "bob")}</div>

          <section class="g22-step" aria-labelledby="${id}-h1">
            <h4 class="g22-h" id="${id}-h1"><span class="g22-n">1</span>Alice signs</h4>
            <label class="g22-field"><span>message</span>
              <textarea data-r="msg" rows="2" spellcheck="false">${esc(DEFAULT)}</textarea></label>
            <div class="g22-row">
              <button type="button" class="viz-btn primary" data-r="sign">Sign with Alice's private key</button>
            </div>
            <div class="g22-math" data-r="signmath" aria-live="polite"></div>
          </section>

          <section class="g22-step" aria-labelledby="${id}-h2">
            <h4 class="g22-h" id="${id}-h2"><span class="g22-n">2</span>On the way to Bob</h4>
            <label class="g22-field"><span>message as Bob receives it (you can edit it)</span>
              <textarea data-r="recv" rows="2" spellcheck="false" disabled></textarea></label>
            <div class="g22-diff mono" data-r="diff" aria-hidden="true"></div>
            <div class="g22-row">
              <button type="button" class="viz-btn" data-r="flip" disabled>Flip one character</button>
              <button type="button" class="viz-btn" data-r="restore" disabled>Restore</button>
            </div>
          </section>

          <section class="g22-step" aria-labelledby="${id}-h3">
            <h4 class="g22-h" id="${id}-h3"><span class="g22-n">3</span>Bob verifies</h4>
            <fieldset class="g22-radios">
              <legend>check the signature with</legend>
              <label><input type="radio" name="${id}-vk" value="alice" checked> Alice's public key</label>
              <label><input type="radio" name="${id}-vk" value="bob"> Bob's public key (the wrong key)</label>
            </fieldset>
            <div class="g22-math" data-r="verifymath"></div>
            <p class="g22-verdict" data-r="verdict" aria-live="polite"></p>
          </section>

          <section class="g22-step" aria-labelledby="${id}-h4">
            <h4 class="g22-h" id="${id}-h4"><span class="g22-n">4</span>Encrypt for Bob</h4>
            <p class="g22-muted">Like <code>gpg --encrypt -r bob</code>: a random session key scrambles the message, and
              only that small key is encrypted with Bob's public key (hybrid encryption).</p>
            <div class="g22-row">
              <button type="button" class="viz-btn primary" data-r="enc">Encrypt the message for Bob</button>
            </div>
            <div class="g22-math" data-r="encmath"></div>
            <div class="g22-row">
              <button type="button" class="viz-btn" data-r="decbob" disabled>Decrypt with Bob's private key</button>
              <button type="button" class="viz-btn" data-r="decalice" disabled>Decrypt with Alice's private key</button>
            </div>
            <div class="g22-math" data-r="decmath"></div>
            <p class="g22-verdict" data-r="decverdict" aria-live="polite"></p>
          </section>
        </div>`;

      const $ = (s) => host.querySelector(s);
      const msg = $('[data-r="msg"]'), recv = $('[data-r="recv"]');

      function vkey() {
        const r = host.querySelector(`input[name="${id}-vk"]:checked`);
        return KEYS[r ? r.value : "alice"];
      }

      function sign() {
        const text = msg.value;
        const h = sha256(text);
        const m = digestNum(h, A.n);
        S.signed = text; S.digest = h; S.sig = modPow(m, A.d, A.n); S.flips = 0;
        $('[data-r="signmath"]').innerHTML = `
          <div><span class="g22-k">SHA-256(message)</span> <code class="g22-hash">${h}</code></div>
          <div><span class="g22-k">first 32 bits mod n</span> <code>0x${h.slice(0, 8)} mod ${A.n} = <b>${m}</b></code></div>
          <div><span class="g22-k">signature s = m<sup>d</sup> mod n</span> <code>${m}<sup>${A.d}</sup> mod ${A.n} = <b class="g22-gold">${S.sig}</b></code></div>`;
        recv.value = text;
        recv.disabled = false;
        $('[data-r="flip"]').disabled = false;
        $('[data-r="restore"]').disabled = false;
        verify();
      }

      function paintDiff() {
        const a = S.signed || "", b = recv.value;
        let html = "";
        const len = Math.max(a.length, b.length);
        let changed = 0;
        for (let i = 0; i < b.length; i++) {
          const same = i < a.length && a[i] === b[i];
          if (!same) changed++;
          html += same ? esc(b[i]) : `<mark>${esc(b[i] === " " ? "␣" : b[i])}</mark>`;
        }
        if (a.length > b.length) changed += a.length - b.length;
        $('[data-r="diff"]').innerHTML = len && changed ? html : "";
      }

      function verify() {
        paintDiff();
        const box = $('[data-r="verifymath"]'), out = $('[data-r="verdict"]');
        if (S.sig == null) {
          box.innerHTML = "";
          out.className = "g22-verdict";
          out.textContent = "Sign the message first.";
          return;
        }
        const K = vkey();
        const text = recv.value;
        const h = sha256(text);
        const want = digestNum(h, K.n);
        const got = modPow(S.sig, K.e, K.n);
        const ok = want === got;
        box.innerHTML = `
          <div><span class="g22-k">SHA-256(received)</span> <code class="g22-hash">${h}</code></div>
          <div><span class="g22-k">expected</span> <code>0x${h.slice(0, 8)} mod ${K.n} = <b>${want}</b></code></div>
          <div><span class="g22-k">s<sup>e</sup> mod n</span> <code>${S.sig}<sup>${K.e}</sup> mod ${K.n} = <b>${got}</b></code></div>`;
        out.className = "g22-verdict " + (ok ? "g22-ok" : "g22-bad");
        if (ok && text === S.signed && K === A) {
          out.textContent = `Good signature from Alice: ${want} = ${got}. gpg would exit with status 0.`;
        } else if (ok) {
          out.textContent = `The numbers match (${want}) by luck: a collision in this toy, where only ${K.n} values ` +
            "are possible. Real signatures cover the whole hash, so a match like this cannot be found in practice.";
        } else if (K === B) {
          out.textContent = `BAD signature: ${want} ≠ ${got}. Bob's public key cannot undo Alice's private key, ` +
            "so a signature only checks out against the key that made it.";
        } else {
          out.textContent = `BAD signature: ${want} ≠ ${got}. Changing the text changed its whole SHA-256 hash, ` +
            "so the old signature no longer fits. gpg would exit with status 1.";
        }
      }

      function flip() {
        const t = recv.value;
        if (!t) return;
        const idx = [];
        for (let i = 0; i < t.length; i++) if (/[A-Za-z0-9]/.test(t[i])) idx.push(i);
        if (!idx.length) { recv.value = t + "."; verify(); return; }
        const i = idx[(S.flips * 7 + 3) % idx.length];
        S.flips++;
        const c = t[i];
        let n;
        if (c >= "0" && c <= "8") n = String.fromCharCode(c.charCodeAt(0) + 1);
        else if (c === "9") n = "0";
        else if (c === "z") n = "a";
        else if (c === "Z") n = "A";
        else n = String.fromCharCode(c.charCodeAt(0) + 1);
        recv.value = t.slice(0, i) + n + t.slice(i + 1);
        verify();
      }

      function encrypt() {
        const bytes = utf8(msg.value);
        // a fresh session key each time (2 .. n-1); a toy stand-in for gpg's random AES key
        S.rand = (S.rand * 1103 + 4271) % 9973;
        const k = 2 + ((S.rand + Math.floor(Math.random() * 9973)) % (B.n - 3));
        const ks = keystream(k, bytes.length);
        const c = new Uint8Array(bytes.length);
        for (let i = 0; i < bytes.length; i++) c[i] = bytes[i] ^ ks[i];
        S.key = k; S.cipher = c; S.wrapped = modPow(k, B.e, B.n);
        const hx = hex(c);
        $('[data-r="encmath"]').innerHTML = `
          <div><span class="g22-k">random session key k</span> <code>${k}</code> <span class="g22-muted">(thrown away after use)</span></div>
          <div><span class="g22-k">wrapped for Bob: k<sup>e</sup> mod n</span> <code>${k}<sup>${B.e}</sup> mod ${B.n} = <b class="g22-gold">${S.wrapped}</b></code></div>
          <div><span class="g22-k">ciphertext (${c.length} bytes)</span> <code class="g22-hash">${hx.length > 96 ? hx.slice(0, 96) + "…" : hx}</code></div>
          <div class="g22-muted">The message travels as the wrapped key plus the ciphertext. Each byte was XORed with a
            keystream made by hashing the session key with SHA-256.</div>`;
        $('[data-r="decmath"]').innerHTML = "";
        const v = $('[data-r="decverdict"]');
        v.className = "g22-verdict";
        v.textContent = "Encrypted. Now try to open it with each private key.";
        $('[data-r="decbob"]').disabled = false;
        $('[data-r="decalice"]').disabled = false;
      }

      function decrypt(K) {
        if (!S.cipher) return;
        const k = modPow(S.wrapped, K.d, K.n);
        const ks = keystream(k, S.cipher.length);
        const p = new Uint8Array(S.cipher.length);
        for (let i = 0; i < p.length; i++) p[i] = S.cipher[i] ^ ks[i];
        const ok = k === S.key;
        const shown = ok ? asText(p) : Array.prototype.map.call(p, (b) => (b >= 32 && b < 127 ? String.fromCharCode(b) : "·")).join("");
        $('[data-r="decmath"]').innerHTML = `
          <div><span class="g22-k">unwrap: c<sup>d</sup> mod n</span> <code>${S.wrapped}<sup>${K.d}</sup> mod ${K.n} = <b>${k}</b></code></div>
          <div><span class="g22-k">result</span> <code class="g22-plain${ok ? "" : " g22-garbage"}">${esc(shown)}</code></div>`;
        const v = $('[data-r="decverdict"]');
        v.className = "g22-verdict " + (ok ? "g22-ok" : "g22-bad");
        v.textContent = ok
          ? `Bob's private key recovers the session key ${k}, and the session key recovers the message.`
          : `Alice's private key turns the wrapped key into ${k}, not ${S.key}, so the "message" is noise. ` +
            "Real gpg would not even try: the encrypted packet names Bob's key, and it reports " +
            "\"decryption failed: No secret key\".";
      }

      $('[data-r="sign"]').addEventListener("click", sign);
      $('[data-r="flip"]').addEventListener("click", flip);
      $('[data-r="restore"]').addEventListener("click", () => { recv.value = S.signed || ""; verify(); });
      recv.addEventListener("input", verify);
      msg.addEventListener("input", () => {
        if (S.sig != null) {
          const v = $('[data-r="verdict"]');
          v.className = "g22-verdict";
          v.textContent = "The message changed after signing: press Sign again to sign the new text.";
        }
      });
      host.querySelectorAll(`input[name="${id}-vk"]`).forEach((r) => r.addEventListener("change", verify));
      $('[data-r="enc"]').addEventListener("click", encrypt);
      $('[data-r="decbob"]').addEventListener("click", () => decrypt(B));
      $('[data-r="decalice"]').addEventListener("click", () => decrypt(A));
      verify();
    },
  });

  /* ================================================================
     at 22: the GNU terminal
     ================================================================ */
  const HOME = "/home/learner/";
  const LETTER = "Hi team,\nThe server move is on Friday at 18:00.\nBring the spare disks.\n";
  L.push({
    at: 10,
    title: "Try it in the GNU terminal",
    blurb:
      "A sandbox GnuPG in your browser (a teaching simulation: no real secrets). Hash a file, make a " +
      "key, clearsign `letter.txt`, catch a tampered copy, and encrypt and decrypt it.",
    mount(host) {
      terminalLab(host, {
        compact: true,
        rows: 14,
        storageKey: "gnu-22",
        files: { [HOME + "letter.txt"]: LETTER },
        intro:
          "Your home folder has letter.txt. The gpg here is a simulation for practice;\n" +
          "use a real terminal for keys you care about. Start with `cat letter.txt`.",
        quests: [
          {
            id: "hash",
            title: "A fingerprint for a file",
            goal: "Print the SHA-256 hash of `letter.txt`. Signatures are made over a hash like this one.",
            hint: "The coreutil is named after the algorithm.",
            solution: "sha256sum letter.txt",
            check: (r, sh) => {
              const data = rd(sh, HOME + "letter.txt");
              if (data == null) return false;
              const h = sha256(data);
              return traced(r, ["sha256sum"], (t) => t.status === 0 && String(t.stdout).indexOf(h) >= 0);
            },
          },
          {
            id: "genkey",
            title: "Make a keypair",
            goal: "Generate a key for `Learner <learner@example.org>` without the questions.",
            hint: "`gpg --quick-generate-key 'NAME <EMAIL>'` uses the defaults.",
            solution: "gpg --quick-generate-key 'Learner <learner@example.org>'",
            check: (r) => traced(r, ["gpg", "gpg2"], (t) => t.status === 0 &&
              hasArg(t, ["--quick-generate-key", "--quick-gen-key", "--full-generate-key", "--full-gen-key",
                "--generate-key", "--gen-key"])),
          },
          {
            id: "fpr",
            title: "Read your fingerprint",
            goal: "Print the fingerprint of your new key: 40 hexadecimal digits in groups of four.",
            hint: "There is a gpg option with that exact name.",
            solution: "gpg --fingerprint learner@example.org",
            check: (r) => traced(r, ["gpg", "gpg2"], (t) => t.status === 0 &&
              /([0-9A-F]{4}\s+){9}[0-9A-F]{4}/.test(outOf(t))),
          },
          {
            id: "clearsign",
            title: "Clearsign the letter",
            goal: "Make `letter.txt.asc`: the letter, still readable, with your signature attached.",
            hint: "`gpg --clearsign FILE`.",
            solution: "gpg --clearsign letter.txt",
            check: (r, sh) => {
              const a = rd(sh, HOME + "letter.txt.asc");
              return !!a && /BEGIN PGP SIGNED MESSAGE/.test(a) && /BEGIN PGP SIGNATURE/.test(a) &&
                a.indexOf("The server move") >= 0 &&
                traced(r, ["gpg", "gpg2"], (t) => t.status === 0 && hasArg(t, ["--clearsign", "--clear-sign"]));
            },
          },
          {
            id: "verify",
            title: "Verify it",
            goal: "Check the signature in `letter.txt.asc`. Look for `Good signature`.",
            hint: "`gpg --verify FILE.asc`.",
            solution: "gpg --verify letter.txt.asc",
            check: (r) => traced(r, ["gpg", "gpg2"], (t) => hasArg(t, ["--verify"]) && t.status === 0),
          },
          {
            id: "tamper",
            title: "Catch a forgery",
            goal: "Change `Friday` to `Monday` inside `letter.txt.asc` with `sed -i`, then verify again: it must fail.",
            hint: "`sed -i 's/Friday/Monday/' letter.txt.asc`, then `gpg --verify letter.txt.asc`. A bad signature exits with status 1.",
            solution: "sed -i 's/Friday/Monday/' letter.txt.asc; gpg --verify letter.txt.asc",
            check: (r, sh) => {
              const a = rd(sh, HOME + "letter.txt.asc");
              return !!a && /BEGIN PGP SIGNATURE/.test(a) && a.indexOf("Friday") < 0 &&
                traced(r, ["gpg", "gpg2"], (t) => hasArg(t, ["--verify"]) && t.status !== 0 &&
                  /BAD signature/.test(String(t.stderr)));
            },
          },
          {
            id: "crypt",
            title: "Encrypt, then decrypt",
            goal: "Encrypt `letter.txt` into `letter.txt.gpg` (to your key with `-e -r`, or with a passphrase with `-c`), then decrypt it to the screen.",
            hint: "`gpg -e -r learner@example.org letter.txt`, then `gpg -d letter.txt.gpg`. This sandbox has no passphrase dialog, so for `-c` give the passphrase on the command line: `gpg --batch --passphrase WORD -c letter.txt` (never do that with a real secret: it lands in your shell history).",
            solution: "gpg -e -r learner@example.org letter.txt; gpg -d letter.txt.gpg",
            check: (r, sh) => {
              const g = rd(sh, HOME + "letter.txt.gpg");
              // encrypted, not just signed: `gpg --sign` also makes a .gpg, but with the text inside
              if (g == null || g.indexOf("The server move") >= 0) return false;
              return traced(r, ["gpg", "gpg2"], (t) => t.status === 0 &&
                hasArg(t, ["-d", "--decrypt"]) && String(t.stdout).indexOf("The server move is on Friday") >= 0);
            },
          },
        ],
      });
    },
  });

  /* ================================================================
     at 23: GNU parallel job slots, drawn as a Gantt chart
     ================================================================ */
  L.push({
    at: 11,
    title: "GNU parallel: job slots on a timeline",
    blurb:
      "`parallel -j N` keeps N **job slots** busy: when a job ends, the next one in the input starts in " +
      "that slot. Change `-j`, the job set and the input order, and see how long the whole batch takes " +
      "by the wall clock.",
    mount(host) {
      const id = "g22p" + (++uid);
      const SETS = {
        mixed: { label: "12 mixed log files", dur: [4, 2, 7, 1, 3, 5, 2, 6, 1, 3, 2, 4] },
        equal: { label: "8 equal files", dur: [5, 5, 5, 5, 5, 5, 5, 5] },
        late: { label: "a huge file last", dur: [2, 1, 3, 2, 1, 2, 3, 1, 2, 16] },
      };
      let set = "mixed", j = 4, bigFirst = false, raf = 0, playT = null;
      const PLAY = '<span aria-hidden="true">▶</span> Play';

      function jobs() {
        const d = SETS[set].dur;
        let list = d.map((s, i) => ({ name: "log-" + String(i + 1).padStart(2, "0") + ".log", dur: s }));
        if (bigFirst) list = list.slice().sort((a, b) => b.dur - a.dur || (a.name < b.name ? -1 : 1));
        return list.map((x, i) => Object.assign({ seq: i + 1 }, x));
      }
      function schedule(list, slots) {
        const free = new Array(slots).fill(0);
        return list.map((x) => {
          let s = 0;
          for (let k = 1; k < slots; k++) if (free[k] < free[s]) s = k;
          const start = free[s];
          free[s] = start + x.dur;
          return Object.assign({ slot: s + 1, start, end: start + x.dur }, x);
        });
      }

      host.innerHTML = `
        <div class="viz g22-lab g22-par">
          <div class="g22-ctrls">
            <label class="g22-field g22-range"><span>job slots: <b data-r="jv">-j 4</b></span>
              <input type="range" min="1" max="8" step="1" value="4" data-r="j" aria-describedby="${id}-st"></label>
            <label class="g22-field"><span>jobs</span>
              <select data-r="set">${Object.keys(SETS).map((k) => `<option value="${k}">${esc(SETS[k].label)}</option>`).join("")}</select></label>
            <label class="g22-check"><input type="checkbox" data-r="big"> biggest first (<code>ls -S</code> order)</label>
            <button type="button" class="viz-btn" data-r="play"><span aria-hidden="true">▶</span> Play</button>
          </div>
          <div class="gnu-cmdline"><span class="prompt">$</span> <code data-r="cmd"></code></div>
          <div class="g22-figure"><div class="g22-scroll" data-r="fig" tabindex="0" role="group" aria-label="Timeline of the jobs in each slot (scrolls sideways on small screens)"></div></div>
          <div class="g22-stats" data-r="stats"></div>
          <p class="g22-verdict" id="${id}-st" data-r="status" aria-live="polite"></p>
        </div>`;
      const $ = (s) => host.querySelector(s);

      function render(t) {
        const list = schedule(jobs(), j);
        const serial = list.reduce((a, x) => a + x.dur, 0);
        const wall = Math.max(...list.map((x) => x.end));
        const longest = Math.max(...list.map((x) => x.dur));
        const W = 640, LX = 62, CW = W - LX - 14, RH = 30, TOP = 26;
        const H = TOP + j * RH + 30;
        const sx = (s) => LX + (s / serial) * CW;
        const now = t == null ? Infinity : t;
        let g = `<svg class="g22-svg" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="${id}-t" aria-describedby="${id}-d" xmlns="http://www.w3.org/2000/svg">
          <title id="${id}-t">${esc(`${list.length} jobs on ${j} job slot${j === 1 ? "" : "s"}: ${wall} seconds of wall-clock time`)}</title>
          <desc id="${id}-d">${esc(Array.from({ length: j }, (_, k) => "slot " + (k + 1) + ": " +
            (list.filter((x) => x.slot === k + 1).map((x) => "job " + x.seq + " " + x.start + "–" + x.end + " s").join(", ") || "idle")).join("; "))}</desc>`;
        // grid and axis
        const step = serial > 30 ? 5 : serial > 12 ? 2 : 1;
        for (let s = 0; s <= serial; s += step) {
          const x = sx(s);
          g += `<line class="g22-grid" x1="${x}" y1="${TOP - 6}" x2="${x}" y2="${TOP + j * RH}"/>` +
            `<text class="g22-tick" x="${x}" y="${TOP + j * RH + 16}" text-anchor="middle">${s}s</text>`;
        }
        for (let k = 0; k < j; k++) {
          g += `<text class="g22-slot" x="8" y="${TOP + k * RH + 19}">{%}=${k + 1}</text>`;
        }
        list.forEach((x) => {
          const y = TOP + (x.slot - 1) * RH + 4;
          const x0 = sx(x.start), w = Math.max(1, sx(x.end) - x0 - 1.5);
          const frac = now >= x.end ? 1 : now <= x.start ? 0 : (now - x.start) / x.dur;
          const cls = "g22-bar" + (x.dur === longest ? " g22-long" : "") + (frac >= 1 ? " g22-done" : frac > 0 ? " g22-run" : "");
          g += `<g class="${cls}"><title>${esc(`job {#}=${x.seq}: ${x.name}, ${x.dur} s, slot ${x.slot}, ${x.start}–${x.end} s`)}</title>
            <rect class="g22-bar-bg" x="${x0}" y="${y}" width="${w}" height="${RH - 8}" rx="4"/>
            <rect class="g22-bar-fill" x="${x0}" y="${y}" width="${(w * frac).toFixed(2)}" height="${RH - 8}" rx="4"/>
            ${w >= 16 ? `<text class="g22-bar-t" x="${x0 + w / 2}" y="${y + 15}" text-anchor="middle">${x.seq}</text>` : ""}</g>`;
        });
        // wall-clock end and serial end
        g += `<line class="g22-wall" x1="${sx(wall)}" y1="${TOP - 10}" x2="${sx(wall)}" y2="${TOP + j * RH + 2}"/>` +
          `<text class="g22-wall-t" x="${Math.min(sx(wall) + 4, W - 70)}" y="${TOP - 12}">wall ${wall}s</text>`;
        if (t != null && isFinite(t)) {
          const px = sx(Math.min(t, wall));
          g += `<line class="g22-head" x1="${px}" y1="${TOP - 6}" x2="${px}" y2="${TOP + j * RH}"/>`;
        }
        g += "</svg>";
        $('[data-r="fig"]').innerHTML = g;
        return { list, serial, wall, longest };
      }

      function paint() {
        stop();
        const R = render(null);
        $('[data-r="jv"]').textContent = "-j " + j;
        const cmd = bigFirst ? `ls -S *.log | parallel -j ${j} gzip` : `parallel -j ${j} gzip ::: *.log`;
        $('[data-r="cmd"]').textContent = cmd;
        const speed = R.serial / R.wall;
        const ideal = Math.max(Math.ceil(R.serial / j), R.longest);
        $('[data-r="stats"]').innerHTML = `
          <div class="g22-stat"><span>one at a time</span><b>${R.serial} s</b></div>
          <div class="g22-stat"><span>with -j ${j}</span><b class="g22-gold">${R.wall} s</b></div>
          <div class="g22-stat"><span>speed-up</span><b>${speed.toFixed(1)}×</b></div>
          <div class="g22-stat"><span>lower bound</span><b>${ideal} s</b></div>`;
        let why;
        if (j === 1) why = "With one slot, parallel behaves like a for loop: each job waits for the one before it.";
        else if (R.wall === R.longest && j > 1) why = `The batch cannot finish before its longest job (${R.longest} s). More slots will not help now.`;
        else if (set === "late" && !bigFirst) why = "The huge job is last in the input, so it starts late and runs alone at the end. Tick 'biggest first'.";
        else if (R.wall > ideal) why = `${R.wall - ideal} s above the lower bound (total time ÷ slots, or the longest job, whichever is larger): slots sit idle while one job finishes. Feeding big jobs first often helps, though the bound cannot always be reached.`;
        else why = "Every slot stays busy until the end: this is as fast as these jobs can go.";
        $('[data-r="status"]').textContent = (j === 1
          ? `-j 1: ${R.list.length} jobs take ${R.wall} s, one after another. `
          : `-j ${j}: ${R.list.length} jobs finish in ${R.wall} s of wall-clock time instead of ${R.serial} s (${speed.toFixed(1)}× faster). `) + why;
        return R;
      }

      function stop() {
        if (raf && window.cancelAnimationFrame) window.cancelAnimationFrame(raf);
        raf = 0; playT = null;
        const b = $('[data-r="play"]');
        if (b) b.innerHTML = PLAY;
      }
      function play() {
        if (raf) { stop(); render(null); return; }
        const R = paint();
        if (reducedMotion() || typeof window.requestAnimationFrame !== "function") return;
        const ms = Math.min(6000, Math.max(1800, R.wall * 260));
        const t0 = (window.performance && performance.now()) || Date.now();
        $('[data-r="play"]').innerHTML = '<span aria-hidden="true">■</span> Stop';
        const tick = (ts) => {
          const el = ((ts || Date.now()) - t0) / ms;
          playT = Math.min(1, el) * R.wall;
          render(playT);
          if (el < 1) raf = window.requestAnimationFrame(tick);
          else { raf = 0; playT = null; render(null); $('[data-r="play"]').innerHTML = PLAY; }
        };
        raf = window.requestAnimationFrame(tick);
      }

      $('[data-r="j"]').addEventListener("input", (e) => { j = +e.target.value; paint(); });
      $('[data-r="set"]').addEventListener("change", (e) => { set = e.target.value; paint(); });
      $('[data-r="big"]').addEventListener("change", (e) => { bigFirst = e.target.checked; paint(); });
      $('[data-r="play"]').addEventListener("click", play);
      paint();
    },
  });

  /* ================================================================
     at 23: the GNU terminal
     ================================================================ */
  const BOOKS =
    "%rec: Book\n\n" +
    "Title: GNU Emacs Manual\nAuthor: Richard Stallman\nYear: 1985\n\n" +
    "Title: The C Programming Language\nAuthor: Brian Kernighan\nYear: 1978\n\n" +
    "Title: Free Software, Free Society\nAuthor: Richard Stallman\nYear: 2002\n\n" +
    "Title: The Art of Unix Programming\nAuthor: Eric S. Raymond\nYear: 2003\n\n" +
    "Title: Programming Pearls\nAuthor: Jon Bentley\nYear: 1986\n";
  const BOOK_LIST = [
    ["GNU Emacs Manual", 1985], ["The C Programming Language", 1978], ["Free Software, Free Society", 2002],
    ["The Art of Unix Programming", 2003], ["Programming Pearls", 1986],
  ];
  const JOB_FILES = {};
  ["mon", "tue", "wed", "thu", "fri"].forEach((d, i) => {
    let s = "";
    for (let k = 0; k < 12 + i * 3; k++) s += `2026-12-${String(7 + i).padStart(2, "0")} 0${k % 10}:00 job ${d}-${k} ok\n`;
    JOB_FILES[HOME + "jobs/" + d + ".log"] = s;
  });
  L.push({
    at: 11,
    title: "Try it in the GNU terminal",
    blurb:
      "Calculators, unit conversion, statistics on `people.csv`, a recfile of books, a batch job " +
      "with `parallel` and your dotfiles with `stow`, in the sandbox terminal.",
    mount(host) {
      terminalLab(host, {
        compact: true,
        rows: 14,
        storageKey: "gnu-23",
        files: Object.assign({
          [HOME + "books.rec"]: BOOKS,
          [HOME + "dotfiles/vim/.vimrc"]: "set number\nsyntax on\n",
          [HOME + "dotfiles/git/.gitconfig"]: "[user]\n\tname = Learner\n\temail = learner@example.org\n",
        }, JOB_FILES),
        intro:
          "In your home folder: people.csv, books.rec, jobs/ (five logs) and dotfiles/ (vim and git).\n" +
          "Start with a sum: `echo '2+2' | bc`.",
        quests: [
          {
            id: "bc",
            title: "A number too big for most calculators",
            goal: "Use `bc` to print 2 to the power of 64, every digit.",
            hint: "bc writes powers with `^`: `echo '2^64' | bc`.",
            solution: "echo '2^64' | bc",
            check: (r) => traced(r, ["bc"], (t) => t.status === 0 &&
              String(t.stdin || "").indexOf("18446744073709551616") < 0 &&
              String(t.stdout).replace(/\\\n/g, "").trim() === "18446744073709551616"),
          },
          {
            id: "dc",
            title: "Reverse Polish",
            goal: "Use `dc` to multiply 6 by 7 and print the result.",
            hint: "Numbers first, then the operator, then `p`: `dc -e '6 7 * p'`.",
            solution: "dc -e '6 7 * p'",
            check: (r) => traced(r, ["dc"], (t) => t.status === 0 && String(t.stdout).trim() === "42" &&
              /\*/.test((t.argv || []).join(" ") + String(t.stdin || ""))),
          },
          {
            id: "units",
            title: "How far is a marathon?",
            goal: "Convert 26.2 miles to kilometers with `units`.",
            hint: "`units '26.2 mile' km` (add `-t` for just the number).",
            solution: "units -t '26.2 mile' km",
            check: (r) => traced(r, ["units"], (t) => t.status === 0 && /42\.16/.test(String(t.stdout))),
          },
          {
            id: "datamash",
            title: "People per city",
            goal: "With `datamash`, print each city in `people.csv` (column 3) and how many people live there.",
            hint: "`datamash -t, -s --header-in groupby 3 count 1 < people.csv`. `-s` sorts so that equal cities sit together.",
            solution: "datamash -t, -s --header-in groupby 3 count 1 < people.csv",
            check: (r, sh) => {
              const csv = rd(sh, HOME + "people.csv");
              if (!csv) return false;
              const rows = csv.split("\n").filter(Boolean).slice(1).map((l) => l.split(","));
              const want = {};
              rows.forEach((f) => { if (f.length > 2) want[f[2]] = (want[f[2]] || 0) + 1; });
              return traced(r, ["datamash"], (t) => {
                if (t.status !== 0) return false;
                const got = {};
                String(t.stdout).split("\n").forEach((l) => {
                  const m = l.split(/[,\t]/);
                  if (m.length >= 2 && Object.prototype.hasOwnProperty.call(want, m[0])) {
                    if (got[m[0]] != null) got[m[0]] = -1;   // a city listed twice: not grouped
                    else got[m[0]] = +m[1];
                  }
                });
                return Object.keys(want).length > 0 && Object.keys(want).every((c) => got[c] === want[c]);
              });
            },
          },
          {
            id: "recsel",
            title: "Query the recfile",
            goal: "Print the titles of the books in `books.rec` published before 1990, and no others.",
            hint: "`recsel -e 'Year < 1990' -p Title books.rec`.",
            solution: "recsel -e 'Year < 1990' -p Title books.rec",
            check: (r) => traced(r, ["recsel"], (t) => {
              const o = String(t.stdout);
              return t.status === 0 && BOOK_LIST.every(([title, y]) => (y < 1990) === (o.indexOf(title) >= 0));
            }),
          },
          {
            id: "parallel",
            title: "Compress the logs in parallel",
            goal: "Compress every `.log` file in `jobs/` with `gzip`, using GNU `parallel`.",
            hint: "`parallel gzip ::: jobs/*.log`. Try `--dry-run` first to see the commands.",
            solution: "parallel gzip ::: jobs/*.log",
            check: (r, sh) => {
              const names = Object.keys(JOB_FILES);
              return traced(r, ["parallel"], (t) => t.status === 0 && (t.argv || []).indexOf("gzip") > 0) &&
                names.every((p) => !lst(sh, p) && !!lst(sh, p + ".gz"));
            },
          },
          {
            id: "stow",
            title: "Stow your vim settings",
            goal: "Use `stow` so that `~/.vimrc` becomes a symbolic link to `~/dotfiles/vim/.vimrc`.",
            hint: "Stow links into the parent of the folder you run it in: `cd ~/dotfiles && stow vim`.",
            solution: "cd ~/dotfiles && stow vim",
            check: (r, sh) => {
              const l = lst(sh, HOME + ".vimrc");
              return traced(r, ["stow"], (t) => t.status === 0) &&
                !!l && l.type === "symlink" && rp(sh, HOME + ".vimrc") === HOME + "dotfiles/vim/.vimrc";
            },
          },
        ],
      });
    },
  });
})();
