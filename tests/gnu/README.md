# Tests for the GNU course

The GNU course runs a sandboxed GNU/Linux terminal in the browser: the shell
engine (`js/gnu/sh.js`), the commands (`js/gnu/cmd-*.js`), the terminal UI
(`js/gnu/term.js`), the Atlas (`js/gnu/atlas*.js`), the headline lab
(`js/gnu/headline.js`) and the stage files (`js/courses/gnu-*.js`). The tests
here check them in two ways:

- **Unit and page tests** (`*.test.js`) run in Node.js and check the sandbox,
  the UI and the whole page.
- **The difftest** (`difftest.sh`) runs the same command lines in the sandbox
  and in real GNU tools on Fedora, and reports every difference in output,
  error messages or exit status.

Nothing is installed on your computer: both run in containers with podman.

## What you need

- podman (Fedora: `sudo dnf install podman`; Mac: `brew install podman`, then
  `podman machine init && podman machine start`).
- The images `docker.io/library/node:22-alpine` and
  `registry.fedoraproject.org/fedora:latest` (podman pulls them the first time).
- jsdom, for the tests that load a page (`atlas`, `term`, `practice`, `page`).
  Install it once in a folder outside the repo, for example:

  ```bash
  mkdir -p ~/.cache/learn-jsdom
  podman run --rm -v ~/.cache/learn-jsdom:/nm:Z -w /nm docker.io/library/node:22-alpine npm install jsdom
  ```

  and tell the tests where it is with `JSDOM=/nm/node_modules/jsdom` (see below).
  Without `JSDOM`, they try `require("jsdom")`.

## Run the tests

From the repo root, one file:

```bash
podman run --rm -v "$PWD":/w:ro,Z -v ~/.cache/learn-jsdom:/nm:ro,Z -e JSDOM=/nm/node_modules/jsdom \
  -w /tmp docker.io/library/node:22-alpine node /w/tests/gnu/engine.test.js
```

All of them:

```bash
podman run --rm -v "$PWD":/w:ro,Z -v ~/.cache/learn-jsdom:/nm:ro,Z -e JSDOM=/nm/node_modules/jsdom \
  -w /tmp docker.io/library/node:22-alpine \
  sh -c 'st=0; for f in /w/tests/gnu/*.test.js; do echo "== $f"; node "$f" || st=1; done; exit $st'
```

Mount the repo read-only (`:ro`) and run from `/tmp`, as above: a test that
fails halfway must not leave files in the repo. With Node.js 22 and jsdom
installed on the computer itself, `node tests/gnu/<name>.test.js` works too.

Each file prints one line per failing test and a summary such as
`engine: 49 passed, 0 failed`; the exit status is 1 when a test failed.

| File | What it checks |
| --- | --- |
| `engine.test.js` | The shell: parsing, expansions, redirections, here-documents, control flow, the virtual file system, `getopt`, globs, the trace, explain, tab completion |
| `files.test.js`, `files-adv.test.js` | `js/gnu/cmd-files.js`: `ls`, `cp`, `mv`, `rm`, `dd`, `stat`, `chmod`, `file`... |
| `text-a.test.js`, `text-a-adv.test.js` | `js/gnu/cmd-text-a.js`: `cat`, `head`, `tail`, `od`, `split`, `wc`, checksums... |
| `text-b.test.js` | `js/gnu/cmd-text-b.js`: `sort`, `uniq`, `cut`, `paste`, `join`, `tr`, `seq`... |
| `grep-sed.test.js` | `js/gnu/cmd-grep-sed.js`: the regular expression translator, `grep`, `sed` |
| `awk.test.js` | `js/gnu/cmd-awk.js`: `gawk` |
| `find-diff-arch.test.js` | `js/gnu/cmd-find-diff-arch.js`: `find`, `xargs`, `diff`, `patch`, `tar`, `gzip`, `cpio`... |
| `sys.test.js` | `js/gnu/cmd-sys.js`: `date`, `expr`, `test`, `env`, `id`, `timeout`... |
| `toolchain.test.js`, `toolchain-qa.test.js` | `js/gnu/cmd-toolchain.js`: `gcc`, binutils, `gdb`, `make`, `m4`, Autotools, `gettext`, Texinfo... |
| `work.test.js`, `work-qa.test.js` | `js/gnu/cmd-work.js`: `bc`, `units`, `datamash`, `ed`, `stow`, `gpg`, `parted`, `groff`... |
| `term.test.js` | The terminal UI and the headline lab, in jsdom |
| `atlas.test.js` | The Atlas UI, with sample entries and then the real data |
| `practice.test.js` | The stage 0 to 11 practice labs: each quest's solution passes its check, in order |
| `page.test.js` | The whole `index.html` in jsdom: no console errors, 28 stages in 8 tracks, the headline lab's tabs, every mini-lab mounts, the Atlas's 385 packages, every Coverage command registered, every quest on the page solved by its solution, deep links such as `#gnu/stage-27`, and other courses still render |

`load.js` is the small test kit the unit tests share: it loads `sh.js` and
every `cmd-*.js` into Node.js the way `index.html` loads them into the page.

## Run the difftest

```bash
tests/gnu/difftest.sh tests/gnu/cases/engine.txt        # one cases file
tests/gnu/difftest.sh tests/gnu/cases/*.txt             # all of them
```

For each cases file it:

1. runs every case in a fresh sandbox (Node.js 22 in podman) and writes a
   script that rebuilds the sandbox's starting files (`/home/learner`,
   `/etc/passwd`, `/usr/share/dict/words`... with the same modes and times);
2. runs every case with real bash and GNU tools in a Fedora container with that
   same tree, as the user `learner` (uid 1000), host name `gnu`, `TZ=UTC`,
   `LC_ALL=C.UTF-8`, `COLUMNS=80`;
3. prints every case whose stdout, stderr or exit status differ, and a summary
   such as `difftest awk: 548 cases, 548 identical, 0 different, 0 run-only`.

The exit status is 1 when any case differs. The first run builds a Fedora image
with the extra tools (`localhost/gnu-difftest`); remove it with
`podman rmi localhost/gnu-difftest` to rebuild it with newer packages. Results
go to `$DIFFTEST_OUT` (by default a `gnu-difftest` folder in `$TMPDIR` or `/tmp`):
for case 12 of `sys.txt`, `sys.sandbox.json` holds the sandbox's result and
`sys.real/0012.out`, `.err` and `.st` the real one.

### Cases files

`cases/*.txt` hold one command line per line. Blank lines and lines starting
with `#` are ignored. A line starting with `> ` continues the case before it on
a new line, for here-documents and multi-line scripts. A case ending in
`  # skip-diff` only has to run in the sandbox without an internal error; its
output is not compared ("run-only" in the summary). Use it for output that
cannot match: random data, the real system's processes, or programs the
Fedora image does not have.
