/* =====================================================================
   Carino Learn — course: GNU system, stages 2 and 3
     14  Files, links & paths       (inodes, hard vs symbolic links, every
                                     coreutil that makes, moves, names or
                                     removes a file)
     15  Who, where, when           (the system and process coreutils)
   Pushes the two stages onto window.COURSES["gnu-system"].stages and their labs onto
   window.COURSE_MINILABS["gnu-system"]. Loads after js/courses/gnu.js, js/labs.js and
   the GNU terminal (js/gnu/term.js). Styles: css/gnu-stage-14-15.css (g14-).
   ===================================================================== */

(function () {
  "use strict";

  const C = window.COURSES && window.COURSES["gnu-system"];
  if (!C) return;

  /* -------------------------------------------------------------- 14 */
  const stage14 = {
    n: 2,
    title: "Files, links & paths",
    tag: "names, inodes & links",
    time: "half a day",
    payoff:
      "A file name is not the file. On a GNU/Linux system the data and its details live in an " +
      "**inode**, and a directory is only a list that maps names to inode numbers. Once you see " +
      "that, hard links, symbolic links, why `mv` is instant while `cp` is not, why deleting a " +
      "file sometimes frees no space, and why a shortcut can suddenly point at nothing all stop " +
      "being mysteries. This stage covers every coreutil that makes, names, moves or removes a file.",
    concepts: [
      "inodes", "ln vs ln -s", "link · unlink", "cp · mv · rm · install",
      "mkdir · rmdir · mkfifo · mknod", "touch", "basename · dirname", "readlink · realpath · pwd",
      "pathchk · mktemp", "chown · chgrp", "dir · vdir · dircolors",
    ],
    code:
`mkdir -p ~/linklab && cd ~/linklab   # a scratch folder; -p: no error if it exists
printf 'hello\\n' > original.txt
ls -li original.txt                  # -i puts the INODE NUMBER first

ln original.txt hard.txt             # HARD link: a second name for the same inode
ln -s original.txt soft.txt          # SYMBOLIC link: a tiny file that holds a path
ls -li                               # hard.txt shares the inode; link count is now 2
stat -c '%i %h %n' original.txt hard.txt   # inode, hard-link count, name
readlink soft.txt                    # the path stored inside the symlink
realpath soft.txt                    # the full absolute path, links resolved

rm original.txt                      # removes one NAME; the data lives on
cat hard.txt                         # still prints: hello
cat soft.txt                         # fails: the symlink now points at nothing
find . -xtype l                      # list broken ("dangling") symlinks

cp hard.txt copy.txt                 # a NEW inode with its own copy of the data
mv copy.txt renamed.txt              # same inode, new name
link hard.txt again.txt              # the bare system call behind ln
unlink again.txt                     # the bare system call behind rm
install -D -m 755 hard.txt bin/tool  # copy + make parent dirs + set the mode
mkdir -p a/b/c && rmdir -p a/b/c     # make a chain of folders, remove the empty chain
mkfifo pipe                          # a named pipe; ls -l shows it with a leading p
touch -d '2026-01-01 12:00' old.txt  # create an empty file, or set its time

basename /usr/share/dict/words       # words
basename -s .txt ~/linklab/hard.txt  # hard
dirname /usr/share/dict/words        # /usr/share/dict
mktemp -d                            # a new, unique, empty temporary directory
pathchk -p 'my file?.txt'            # warns about the space, the first non-portable character
chgrp wheel renamed.txt              # change only the group (one you belong to)
vdir                                 # the same as ls -l (and dir is ls -C)`,
    lang: "bash",
    walkthrough: [
      "**`mkdir -p ~/linklab && cd ~/linklab`** — `mkdir` makes a directory; **`-p`** ('parents') creates any missing folders on the way and stays quiet if the folder already exists. **`mkdir -m 700 private`** sets the permissions at creation time. `&&` runs `cd` only if `mkdir` worked.",
      "**What an inode is**: every file has one **inode** (index node), a small record that holds the file's type, permissions, owner, group, size, timestamps, **link count** and where its data blocks are on disk. It does **not** hold the name. A directory is just a table of `name → inode number` pairs.",
      "**`ls -li original.txt`** — **`-i`** prints the inode number in front of each line. The number after the permissions is the **link count**: how many names point at that inode. A fresh file has 1. `df -i` shows how many inodes each filesystem has left; a disk can run out of inodes before it runs out of space.",
      "**`ln original.txt hard.txt`** — a **hard link** adds a second directory entry pointing at the **same inode**. No data is copied: both names are equally 'the real file', and `ls -li` shows the same inode number and a link count of 2. Hard links cannot cross filesystems, and you cannot hard-link a directory (`ln: d: hard link not allowed for directory`).",
      "**`ln -s original.txt soft.txt`** — a **symbolic link** (symlink, soft link) is a separate small file, with its own inode, whose content is a **path**. Programs that open it are sent on to that path. It can point at a directory or across filesystems, and `ls -l` shows it as `soft.txt -> original.txt`. **`ln -sf`** replaces an existing link; **`ln -sr`** writes the path relative to the link's folder.",
      "**`stat -c '%i %h %n'`** — `stat` with a format: **`%i`** inode number, **`%h`** hard-link count, **`%n`** name. Both names print the same inode, which proves they are one file.",
      "**`readlink soft.txt`** prints the raw path stored in the link (`original.txt`). **`realpath`** (and **`readlink -f`**) follow every link and `..` to an absolute path like `/home/you/linklab/original.txt`; **`realpath --relative-to=DIR FILE`** prints the path from `DIR` instead. **`pwd`** prints your current directory; **`pwd -P`** prints it with symlinks resolved.",
      "**`rm original.txt`** — `rm` does not erase data: it removes a **name** and lowers the link count. The data is freed only when the count reaches 0 and no program has the file open. `hard.txt` still names the inode, so the data stays. Useful options: **`-i`** asks first, **`-r`** removes folders and their contents, **`-d`** removes empty folders.",
      "**`cat hard.txt` / `cat soft.txt`** — the hard link still works. The symlink stored only the *name* `original.txt`, and that name is gone, so it is now **dangling**: `cat: soft.txt: No such file or directory`. **`find . -xtype l`** lists every dangling symlink under a folder.",
      "**`cp hard.txt copy.txt`** — a **copy** gets a **new inode** and its own data, so editing one no longer changes the other. **`cp -a`** (archive) also keeps permissions, owner and times and copies folders whole; **`cp -i`** asks before overwriting; **`cp -l`** makes hard links instead of copies.",
      "**`mv copy.txt renamed.txt`** — within one filesystem, `mv` only edits directory entries: same inode, same data, so even a huge file moves instantly. Across filesystems (for example to a USB stick) it has to copy and then delete. **`mv -i`** asks before replacing; **`mv -n`** never replaces.",
      "**`link` / `unlink`** — the minimal versions: `link A B` makes exactly one hard link and `unlink NAME` removes exactly one name, with no options. They are thin wrappers around the system calls that `ln` and `rm` use.",
      "**`install -D -m 755 hard.txt bin/tool`** — `install` is copy plus setup: **`-D`** creates missing parent folders, **`-m`** sets the mode, **`-o`/`-g`** set owner and group (as root). `make install` uses it to put programs in place; **`install -d DIR`** just creates folders.",
      "**`mkdir -p a/b/c && rmdir -p a/b/c`** — **`rmdir`** removes only **empty** folders, which makes it a safe tool; **`-p`** also removes each parent that becomes empty. For a folder with files in it you need `rm -r`.",
      "**`mkfifo pipe`** — a **named pipe** (FIFO, first in first out): one program writes into it and another reads, like `|` but with a name on disk. **`mknod`** makes special files: `mknod NAME p` makes a FIFO too, and `sudo mknod mydev c 1 3` makes a character device (major 1, minor 3 is `/dev/null`); device nodes need root.",
      "**`touch -d '2026-01-01 12:00' old.txt`** — `touch` creates an empty file if the name is new, otherwise it sets the file's times to now. **`-d`** picks the time, **`-r REF`** copies another file's time, **`-c`** never creates a file.",
      "**`basename` / `dirname`** split a path: `basename` keeps the last part (**`-s .txt`** also strips a suffix), `dirname` keeps everything before it. They only work on the text of the path and never look at the disk.",
      "**`mktemp -d`** creates a new directory with an unpredictable name such as `/tmp/tmp.bspI2oXd4u` and prints it. Scripts use `tmp=$(mktemp -d)` instead of a fixed name like `/tmp/myjob` that another program could guess or collide with. Without `-d` it creates a file.",
      "**`pathchk -p 'my file?.txt'`** — checks whether a name is valid and **portable** to other POSIX systems; with **`-p`** only letters, digits, `.`, `_` and `-` pass. It reports the first character that fails (here the space: `pathchk: non-portable character ' ' in file name 'my file?.txt'`) and exits with status 1.",
      "**`chgrp wheel renamed.txt`** — changes only the group. As a normal user you must own the file and be a member of the group (run `groups` to see yours). **`chown`** changes the owner, or both with `chown user:group FILE`; giving a file to someone else needs root, and **`-R`** works through a whole folder.",
      "**`vdir`** is `ls -l` under another name and **`dir`** is `ls -C` (columns), both with unusual characters shown as escapes. **`dircolors`** prints the shell commands that set `LS_COLORS`, the variable that decides which colors `ls --color` uses: `eval \"$(dircolors -b)\"` loads it, and `dircolors -p > ~/.dircolors` gives you a file to edit.",
    ],
    exercise:
      "In a scratch folder:\n" +
      "  1. Create `data.txt`, then make a hard link `backup.txt` and a symlink `latest.txt` to it.\n" +
      "  2. Run `ls -li` and write down which names share an inode and each link count.\n" +
      "  3. Append a line with `echo more >> backup.txt`, then `cat data.txt`: explain why it changed.\n" +
      "  4. `rm data.txt`. Predict what `cat backup.txt` and `cat latest.txt` print, then check.\n" +
      "  5. Use `find . -xtype l` to find the broken link, and fix it with `ln -sf backup.txt latest.txt`.",
    drills: [
      "Run `ls -ld ~ ~/linklab` and read the link counts. On ext4 a folder starts at 2 (its own name plus its `.` entry), and each subfolder adds 1 for its `..`.",
      "Make a 1 MB file with `head -c 1000000 /dev/zero > big`, run `df .`, hard-link it, delete the original, and run `df .` again: nothing is freed while one name remains.",
      "Print the folder part and the file part of `/var/log/dnf.log` with `dirname` and `basename`, and strip `.log` with `basename -s .log`.",
      "Run `tmp=$(mktemp -d)`, then `echo \"$tmp\"`, create a file inside it, and remove it all with `rm -r \"$tmp\"`.",
      "Use `find . -samefile hard.txt` to list every name that points at the same inode as `hard.txt`.",
      "Make `pwd` and `pwd -P` disagree: `ln -s /usr/share share`, `cd share`, then run both.",
    ],
    note:
      "A symlink stores a path, so a **relative** target is resolved from the folder the link sits " +
      "in, not from where you were when you made it. `ln -s notes.txt ~/Desktop/n` makes a link " +
      "that looks for `~/Desktop/notes.txt` and is broken from the start. Use an absolute target, " +
      "or `ln -sr` to have GNU `ln` work out the right relative path for you; then check with " +
      "`readlink -f`.",
  };

  /* -------------------------------------------------------------- 15 */
  const stage15 = {
    n: 3,
    title: "Who, where, when",
    tag: "system & process coreutils",
    time: "2–3 hrs",
    payoff:
      "Scripts constantly need to ask simple questions: who is running me, on which machine, with " +
      "how many processors, at what time, and did that last step succeed? Coreutils answers each " +
      "one with a small program, and adds a set of **wrappers** that run another command in a " +
      "changed way: with a time limit, at lower priority, with a clean environment, or after you " +
      "log out. Together they are the glue of every shell script you will write.",
    concepts: [
      "whoami · id · groups · logname", "who · users · pinky", "tty · stty", "printenv · env",
      "uname · arch · nproc", "hostname · hostid · uptime", "date", "test · expr · true · false",
      "tee", "nice · nohup · timeout · stdbuf", "chcon · runcon · chroot", "factor · sleep · yes",
    ],
    code:
`# WHO is running this?
whoami                      # your user name: learner
id                          # numeric user ID, group ID and every group, with names
id -un; id -Gn              # just the user name; just the group names
groups                      # the group list, the short way
logname                     # the name you logged in with (needs a login terminal)
who                         # who is logged in, on which terminal, since when
users                       # the same logins, names only, on one line
pinky                       # a short table: login, real name, idle time

# WHERE is it running?
tty                         # the terminal device, e.g. /dev/pts/0
stty size                   # rows and columns of that terminal
uname -a                    # kernel name, host, release, version, machine
arch                        # the machine type alone (same as uname -m)
nproc                       # how many processors you may use
hostname                    # this machine's name
hostid                      # a numeric host identifier, in hex
uptime                      # time since boot, users, load averages
printenv HOME SHELL         # the values of environment variables

# WHEN?
date                        # now, in local time
date -u +%F                 # the UTC date in ISO form: 2026-12-16
date -d 'next friday' +%A   # Friday: date understands plain English
date -d @0 -u               # Unix time 0: Thu Jan  1 00:00:00 UTC 1970

# Small tools that scripts are built from
test -d /etc && echo "a directory"   # exit status 0 means true
[ 3 -lt 10 ]; echo $?                # [ is the same program as test: 0
expr 7 \\* 6                          # 42 (escape the * from the shell)
echo hello | tee copy.txt            # print AND save to a file
factor 84                            # 84: 2 2 3 7
yes | head -n 3                      # y, y, y: yes repeats until the pipe closes
true; echo $?; false; echo $?        # 0, then 1
sleep 1.5                            # pause; also 2m, 1h

# Run a command differently
env -i PATH=/usr/bin printenv        # a clean environment plus PATH
nice -n 10 sort -o sorted.txt words.txt   # lower CPU priority
nohup sleep 30 &                     # keep running after you log out
timeout 2 sleep 10; echo $?          # killed after 2 s: status 124
stdbuf -oL cut -d, -f1 people.csv | tee names.txt   # line-buffered output`,
    lang: "bash",
    walkthrough: [
      "**`whoami`** prints the name of the user the command runs as. **`id`** prints the numbers behind it: `uid=1000(learner) gid=1000(learner) groups=1000(learner),10(wheel)`. **`id -u`** gives the bare number, **`-n`** turns numbers into names, **`-G`** lists all groups. Scripts use `[ \"$(id -u)\" -eq 0 ]` to check for root.",
      "**`groups`** is a shorter way to list your groups. Group membership decides which shared files you may use; after someone adds you to a group, log out and back in before it shows up here.",
      "**`logname`** prints the name you logged in with, which can differ from `whoami` after `su` or `sudo`. It reads the system's login records, so where there is no real login session (a cron job, or a container) it may fail with `logname: no login name` or print a name you did not expect.",
      "**`who`** lists logged-in sessions with their terminal and login time; **`who -b`** prints the last boot time. **`users`** prints only the names on one line, and **`pinky`** prints a small table with real names and idle times (a lightweight version of the old `finger` program).",
      "**`tty`** prints the file name of the terminal connected to standard input, like `/dev/pts/0`, or `not a tty` (exit status 1) when the input is a file or pipe. **`stty size`** prints the terminal's rows and columns; **`stty -a`** shows every setting; **`stty -echo`** hides typing (for passwords) and **`stty sane`** repairs a terminal left in a strange state.",
      "**`uname -a`** prints everything `uname` knows: kernel name (`-s`), host name (`-n`), kernel release (`-r`), kernel version (`-v`), machine (`-m`) and operating system (`-o`, which says `GNU/Linux`). **`arch`** is `uname -m` by another name: `x86_64` or `aarch64`.",
      "**`nproc`** prints how many processing units this process may use, which can be fewer than the machine has. Scripts use it for parallel builds: `make -j\"$(nproc)\"`. **`nproc --all`** counts every installed processor.",
      "**`hostname`** prints the machine's name and **`hostid`** prints a numeric identifier in hexadecimal, such as `a8c00b00`. **`uptime`** prints how long the system has been running, how many users are logged in and the **load averages** (how many processes wanted the CPU over the last 1, 5 and 15 minutes).",
      "**`printenv HOME SHELL`** prints the values of exported variables, one per line; with no names it prints them all. Unlike `echo $HOME`, it exits with status 1 when a variable is not set, so scripts can test for it.",
      "**`date`** prints the current time; a **`+FORMAT`** argument picks the layout: **`%F`** is `YYYY-MM-DD`, **`%T`** `HH:MM:SS`, **`%A`** the weekday, **`%s`** seconds since 1970 (Unix time). **`-u`** uses UTC (Coordinated Universal Time) and **`-d`** describes another moment: `'next friday'`, `'2 days ago'`, `'@0'` (Unix time 0). `TZ=Asia/Tokyo date` shows another time zone.",
      "**`test -d /etc`** checks a condition and reports only through its **exit status**: 0 for true, 1 for false. **`[`** is the same command and needs a closing `]`. Common tests: `-e` exists, `-f` regular file, `-d` directory, `-z` empty string, `=` same strings, `-lt` / `-gt` / `-eq` for numbers.",
      "**`expr 7 \\* 6`** — `expr` evaluates arithmetic, comparisons and string operations (`expr length hello`, `expr substr coreutils 1 4`). Each operator must be a separate argument, and `*` needs a backslash so the shell does not expand it. Careful: `expr` exits with status 1 when the result is `0`, which stops a script that uses `set -e`. In bash, `$(( 7 * 6 ))` is usually simpler.",
      "**`echo hello | tee copy.txt`** — **`tee`** copies its input to the screen **and** to one or more files, like a T-shaped pipe fitting. **`tee -a`** appends instead of overwriting. Common use: `sort data | tee sorted.txt | head` saves the full result and still shows the top.",
      "**`factor 84`** prints the prime factors (`84: 2 2 3 7`). **`yes`** prints `y` (or the text you give it) forever; it stops when the reader closes the pipe, which is how `yes | head -n 3` ends. **`true`** and **`false`** do nothing except exit with 0 and 1; `while true; do ...; done` is an endless loop. **`sleep 1.5`** pauses; GNU `sleep` accepts fractions and the suffixes `s`, `m`, `h`, `d`.",
      "**`env -i PATH=/usr/bin printenv`** — **`env`** runs a command with a changed environment: **`-i`** starts from nothing, `NAME=value` adds a variable, **`-u NAME`** removes one. With no command it prints the environment. Scripts start with `#!/usr/bin/env bash` so the system finds `bash` wherever it is installed.",
      "**`nice -n 10 sort ...`** runs a command at a lower CPU priority (niceness 10; the range is -20, most favored, to 19, least). Plain `nice` prints your current niceness. A normal user can only raise a niceness; lowering it (giving a command more priority) needs root.",
      "**`nohup sleep 30 &`** — **`nohup`** makes the command ignore the hang-up signal (SIGHUP) sent when you close the terminal, so it keeps running. If its output would go to the terminal, nohup writes it to `nohup.out` instead. The `&` runs it in the background.",
      "**`timeout 2 sleep 10`** stops the command after 2 seconds and exits with status **124** so your script can tell a timeout from a failure. **`-s KILL`** sends a signal the program cannot ignore, and **`-k 5`** sends KILL 5 seconds after the first signal if the program is still running.",
      "**`stdbuf -oL cut ... | tee names.txt`** — when output goes into a pipe, most programs collect it in large blocks, so with a slow source like `tail -f` nothing appears for a long time. **`stdbuf -oL`** asks for **line** buffering (`-o0` for none). It has no effect on programs that set their own buffering, `tee` among them.",
      "**`chcon`, `runcon`, `chroot`** are not in the code above because they need SELinux, root or a prepared system. On Fedora, **SELinux** (Security-Enhanced Linux) labels every file and process; `ls -Z` and `id -Z` show the labels. **`chcon -t httpd_sys_content_t index.html`** changes the label of a file you own (`restorecon`, from the SELinux tools rather than coreutils, resets it to the default), and **`runcon`** runs a command under a different label, which the SELinux policy must allow. **`sudo chroot /srv/jail /bin/bash`** (root only) runs a shell that sees `/srv/jail` as its `/`; it is used, for example, to repair an installed system from a rescue disk. The folder must contain its own `/bin/bash` and the libraries it needs.",
    ],
    exercise:
      "Write a short script `report.sh` that prints a one-screen system summary:\n" +
      "  1. A header with `date '+%F %T'` and `hostname`.\n" +
      "  2. The user from `whoami` and the groups from `id -Gn`.\n" +
      "  3. The kernel release (`uname -r`), the machine type (`arch`) and `nproc`.\n" +
      "  4. Use `test` to print a warning if `$HOME/linklab` does not exist.\n" +
      "  5. Run it as `./report.sh | tee report.txt` and then with `timeout 5 ./report.sh`.",
    drills: [
      "Compare `whoami`, `id -un` and `logname`. Then run `sudo whoami` and explain why the answer changes.",
      "Run `echo $?` after `test -f /etc/passwd`, after `test -d /etc/passwd` and after `[ 5 -gt 3 ]`, and predict each status first.",
      "Use `date -d` to find the weekday of your next birthday, and `date -d @1000000000 -u` to see when Unix time passed one billion.",
      "Run `timeout 1 yes > /dev/null; echo $?` and explain the 124.",
      "Run `tty` in your terminal, then `echo | tty`. Why does the second say `not a tty`?",
      "Run `env -i bash -c 'printenv'` and count how few variables a clean environment has.",
    ],
    note:
      "Several of these names are also **bash builtins**: `test`, `[`, `true`, `false`, `echo`, " +
      "`printf` and `pwd`. Typing the name runs the builtin, so `man test` can describe " +
      "options your shell's version lacks. `type -a test` lists both, and `env test ...` or " +
      "`/usr/bin/test ...` runs the coreutils program. On Fedora, `hostname` comes from its own " +
      "`hostname` package and `uptime` from `procps-ng`, not from coreutils, so a minimal container " +
      "may not have them at all.",
  };

  C.stages.push(stage14, stage15);

  /* =================================================================
     Labs
     ================================================================= */
  const LABS = (window.COURSE_MINILABS = window.COURSE_MINILABS || {});
  const L = (LABS["gnu-system"] = LABS["gnu-system"] || []);

  const esc = (s) =>
    String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  let uid = 0;

  /* ---- a GNU terminal with quests, or a clear message ------------- */
  function terminalLab(host, opts) {
    const G = window.GNUSH;
    const fail = () => {
      host.innerHTML =
        '<div class="g14-fallback" role="status"><b>The terminal failed to load.</b> ' +
        "Reload the page to try again; the commands in the stage above work the same in any GNU/Linux terminal.</div>";
    };
    if (!G || typeof G.mountTerminal !== "function") { fail(); return; }
    try { G.mountTerminal(host, opts); }
    catch (e) {
      if (window.console) console.error("gnu-14/15 terminal", e);
      fail();
    }
  }
  const lst = (sh, p) => { try { return sh.fs.lstat(p); } catch (e) { return null; } };
  const st = (sh, p) => { try { return sh.fs.stat(p); } catch (e) { return null; } };
  const rd = (sh, p) => { try { return sh.fs.read(p); } catch (e) { return null; } };
  const traced = (r, names, pred) =>
    !!(r && r.trace || []).some((t) => names.indexOf(t.cmd) >= 0 && (!pred || pred(t)));

  /* ---- at 14: inodes & links visualiser --------------------------- */
  L.push({
    at: 2,
    title: "Names, inodes and data blocks",
    blurb:
      "A directory maps **names** to **inodes**; an inode points at the **data**. Run `ln`, " +
      "`ln -s`, `cp`, `mv`, `rm` and `cat` and watch the link counts change, a hard link keep " +
      "the data alive, and a symlink dangle when its target name disappears.",
    mount(host) {
      const id = "g14v" + (++uid);
      const TOUR = [
        "ln original.txt hard.txt",
        "ln -s original.txt soft.txt",
        "echo bye >> hard.txt",
        "cat original.txt",
        "rm original.txt",
        "cat hard.txt",
        "cat soft.txt",
        "cp hard.txt copy.txt",
        "mv copy.txt moved.txt",
        "echo back >> soft.txt",
      ];
      let S, step, hot, ghosts;
      function reset() {
        S = { next: 1202, entries: [{ name: "original.txt", ino: 1201 }],
          inodes: { 1201: { ino: 1201, type: "file", nlink: 1, data: "hello\n" } } };
        step = 0; hot = new Set(["e:original.txt", "i:1201"]); ghosts = [];
      }
      const find = (n) => S.entries.find((e) => e.name === n) || null;
      function resolve(n, depth) {
        const e = find(n);
        if (!e) return null;
        const node = S.inodes[e.ino];
        if (node.type !== "symlink") return node;
        if ((depth || 0) > 8) return null;
        return resolve(node.data, (depth || 0) + 1);
      }
      function newInode(type, data) {
        const node = { ino: S.next++, type, nlink: 1, data };
        S.inodes[node.ino] = node;
        return node;
      }
      function dropName(n) {
        const e = find(n);
        S.entries = S.entries.filter((x) => x !== e);
        const node = S.inodes[e.ino];
        node.nlink--;
        if (node.nlink <= 0) { delete S.inodes[node.ino]; ghosts.push(node); return node; }
        hot.add("i:" + node.ino);
        return null;
      }
      const okName = (n) => /^[A-Za-z0-9._-]{1,16}$/.test(n) && n !== "." && n !== "..";

      // run one command; returns { out, err, why }
      function exec(cmd, a, b) {
        hot = new Set(); ghosts = [];
        const R = { out: "", err: "", why: "" };
        if ((cmd === "ln" || cmd === "ln -s" || cmd === "cp" || cmd === "mv") && !okName(b)) {
          R.why = "Pick a simple new name: up to 16 letters, digits, dots, dashes or underscores.";
          R.bad = true; return R;
        }
        if (cmd === "ln") {
          const src = find(a);
          if (!src) { R.err = `ln: failed to access '${a}': No such file or directory`; R.why = "There is no name to link to."; return R; }
          if (find(b)) { R.err = `ln: failed to create hard link '${b}': File exists`; R.why = `ln will not replace an existing name (unless you add -f).`; return R; }
          const node = S.inodes[src.ino];
          const before = node.nlink;
          S.entries.push({ name: b, ino: src.ino }); node.nlink++;
          hot.add("e:" + b); hot.add("i:" + node.ino);
          R.why = `${b} is a second name for inode ${node.ino}. No data was copied; its link count went from ${before} to ${node.nlink}.` +
            (node.type === "symlink" ? " (GNU ln hard-links the symlink itself, not its target.)" : "");
        } else if (cmd === "ln -s") {
          if (find(b)) { R.err = `ln: failed to create symbolic link '${b}': File exists`; R.why = "ln -s will not replace an existing name (unless you add -f)."; return R; }
          const node = newInode("symlink", a);
          S.entries.push({ name: b, ino: node.ino });
          hot.add("e:" + b); hot.add("i:" + node.ino);
          R.why = `${b} got its own inode (${node.ino}). Its only data is the ${a.length}-character path "${a}".`;
        } else if (cmd === "cp") {
          const se = find(a), src = resolve(a);
          if (!se || !src) { R.err = `cp: cannot stat '${a}': No such file or directory`; R.why = se ? `${a} is a dangling symlink: there is nothing to copy.` : `There is no ${a}.`; return R; }
          const de = find(b);
          if (de) {
            const dn = S.inodes[de.ino];
            const target = dn.type === "symlink" ? resolve(b) : dn;
            if (!target) { R.err = `cp: not writing through dangling symlink '${b}'`; R.why = "cp refuses to create a file through a broken link."; return R; }
            if (target === src) { R.err = `cp: '${a}' and '${b}' are the same file`; R.why = "Both names lead to the same inode, so there is nothing to copy."; return R; }
            target.data = src.data;
            hot.add("i:" + target.ino);
            R.why = `${b} already existed, so cp wrote the data into its existing inode ${target.ino}. The inode number did not change.`;
          } else {
            const node = newInode("file", src.data);
            S.entries.push({ name: b, ino: node.ino });
            hot.add("e:" + b); hot.add("i:" + node.ino);
            R.why = `A copy is a new inode (${node.ino}) with its own data block. Changing one file no longer changes the other.`;
          }
        } else if (cmd === "mv") {
          const se = find(a);
          if (!se) { R.err = `mv: cannot stat '${a}': No such file or directory`; R.why = `There is no ${a}.`; return R; }
          if (a === b) { R.err = `mv: '${a}' and '${b}' are the same file`; R.why = "Source and destination are the same name."; return R; }
          const de = find(b);
          if (de && de.ino === se.ino) { R.why = `${a} and ${b} are already names for the same inode. Pick a new name to see a plain rename.`; R.bad = true; return R; }
          let extra = "";
          if (de) {
            const freed = dropName(b);
            extra = freed ? ` The old ${b} was replaced; it was the last name of inode ${freed.ino}, so that inode was freed.` : ` The old ${b} was replaced.`;
          }
          se.name = b;
          hot.add("e:" + b);
          R.why = `Only the directory entry changed: ${b} is still inode ${se.ino} and no data moved.` + extra;
        } else if (cmd === "rm") {
          const e = find(a);
          if (!e) { R.err = `rm: cannot remove '${a}': No such file or directory`; R.why = `There is no ${a}.`; return R; }
          const node = S.inodes[e.ino];
          const freed = dropName(a);
          const pointing = S.entries.filter((x) => S.inodes[x.ino].type === "symlink" && S.inodes[x.ino].data === a).map((x) => x.name);
          if (freed) {
            R.why = `${a} was the last name of inode ${node.ino}: the link count reached 0, so the inode and its data block were freed.`;
          } else {
            R.why = `rm removed one name. Inode ${node.ino} still has ${node.nlink} name${node.nlink === 1 ? "" : "s"}, so its data stays.`;
          }
          if (node.type === "symlink") R.why = `rm removed the symlink only; the file it pointed at is untouched.`;
          if (pointing.length) R.why += ` ${pointing.join(", ")} still point${pointing.length === 1 ? "s" : ""} at the name ${a}, which is gone: ${pointing.length === 1 ? "it is" : "they are"} now dangling.`;
          pointing.forEach((n) => hot.add("e:" + n));
        } else if (cmd === "cat") {
          const e = find(a), node = resolve(a);
          if (!node) {
            R.err = `cat: ${a}: No such file or directory`;
            const tgt = e ? S.inodes[e.ino].data : "";
            R.why = !e ? `There is no ${a}.`
              : find(tgt) ? `${a} is a symlink to "${tgt}", which is itself a broken link: the chain dangles.`
              : `${a} is a symlink to "${tgt}", and no such name exists any more: the link dangles.`;
            if (e) hot.add("e:" + a);
            return R;
          }
          R.out = node.data;
          hot.add("i:" + node.ino);
          R.why = e && S.inodes[e.ino].type === "symlink"
            ? `cat followed ${a} → ${S.inodes[e.ino].data} → inode ${node.ino}.`
            : `${a} is a name for inode ${node.ino}; cat read its data block.`;
        } else if (cmd === "echo") {
          // echo WORD >> NAME
          const e = find(b);
          let node = resolve(b);
          if (!node) {
            let name = b;
            // dangling symlink (or chain of them): bash creates the final missing name
            for (let k = 0; k < 9 && find(name); k++) name = S.inodes[find(name).ino].data;
            if (find(name)) { R.err = `bash: ${b}: Too many levels of symbolic links`; return R; }
            if (!okName(name)) { R.err = `bash: ${b}: No such file or directory`; return R; }
            node = newInode("file", "");
            S.entries.push({ name, ino: node.ino });
            hot.add("e:" + name);
            R.why = e
              ? `${b} pointed at the missing name ${name}, so bash created ${name} as a brand-new file (inode ${node.ino}), not the old one. The link works again, but it leads to different data.`
              : `${b} did not exist, so >> created it (inode ${node.ino}).`;
          } else {
            R.why = `The text was appended to inode ${node.ino}. Every name for that inode sees the new line.`;
          }
          node.data += a + "\n";
          hot.add("i:" + node.ino);
        }
        return R;
      }

      // parse a tour line into exec() arguments
      function runLine(line) {
        const w = line.split(" ");
        if (w[0] === "ln" && w[1] === "-s") return exec("ln -s", w[2], w[3]);
        if (w[0] === "echo") return exec("echo", w[1], w[3]);
        return exec(w[0], w[1], w[2]);
      }

      /* ---------- rendering ---------- */
      const MODE = { file: "-rw-r--r--", symlink: "lrwxrwxrwx" };
      function lsli() {
        const rows = S.entries.slice().sort((x, y) => (x.name < y.name ? -1 : 1)).map((e) => {
          const n = S.inodes[e.ino];
          return { ino: String(n.ino), mode: MODE[n.type], nl: String(n.nlink), size: String(n.data.length),
            name: e.name + (n.type === "symlink" ? " -> " + n.data : ""), blocks: n.type === "symlink" ? 0 : 4 };
        });
        const w = (k) => Math.max(1, ...rows.map((r) => r[k].length));
        const total = rows.reduce((t, r) => t + r.blocks, 0);
        return ["total " + total].concat(rows.map((r) =>
          `${r.ino.padStart(w("ino"))} ${r.mode} ${r.nl.padStart(w("nl"))} learner learner ${r.size.padStart(w("size"))} Dec 16 09:00 ${r.name}`)).join("\n");
      }
      const show = (s) => {
        const t = s.replace(/\n/g, "↵");
        return t.length > 20 ? t.slice(0, 19) + "…" : t;
      };
      function svg() {
        const entries = S.entries.slice().sort((x, y) => (x.name < y.name ? -1 : 1));
        const nodes = Object.values(S.inodes).concat(ghosts).sort((x, y) => x.ino - y.ino);
        const RH = 62, TOP = 46;
        const rows = Math.max(entries.length, nodes.length, 1);
        const H = TOP + rows * RH + 6;
        const ey = (i) => TOP + i * RH;
        const ny = {};
        nodes.forEach((n, i) => { ny[n.ino] = TOP + i * RH; });
        let g = `<svg class="g14-svg" viewBox="0 0 720 ${H}" role="img" aria-labelledby="${id}-t" xmlns="http://www.w3.org/2000/svg">
          <title id="${id}-t">${esc(entries.length + " names pointing at " + Object.keys(S.inodes).length + " inodes")}</title>
          <text class="g14-col" x="10" y="22">directory ~/lab: names</text>
          <text class="g14-col" x="262" y="22">inodes</text>
          <text class="g14-col" x="522" y="22">data blocks</text>`;
        // arrows first, under the boxes
        entries.forEach((e, i) => {
          const y1 = ey(i) + 21, y2 = ny[e.ino] + 24;
          g += `<path class="g14-arrow${hot.has("e:" + e.name) ? " g14-hot-line" : ""}" d="M172 ${y1} C 215 ${y1}, 215 ${y2}, 256 ${y2}" marker-end="url(#${id}-ah)"/>`;
        });
        nodes.forEach((n) => {
          const y = ny[n.ino] + 24;
          const gh = ghosts.indexOf(n) >= 0;
          g += `<path class="g14-arrow${gh ? " g14-ghost-line" : ""}" d="M458 ${y} L 516 ${y}" marker-end="url(#${id}-ah)"/>`;
        });
        g += `<defs><marker id="${id}-ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="g14-ahead" d="M0 0 L10 5 L0 10 z"/></marker></defs>`;
        entries.forEach((e, i) => {
          const n = S.inodes[e.ino];
          const y = ey(i);
          const dangling = n.type === "symlink" && !resolve(e.name);
          const cls = "g14-name" + (n.type === "symlink" ? " g14-sym" : "") + (dangling ? " g14-dangling" : "") + (hot.has("e:" + e.name) ? " g14-hot" : "");
          g += `<g class="${cls}"><rect x="10" y="${y}" width="162" height="42" rx="7"/>
            <text class="g14-t" x="20" y="${y + (n.type === "symlink" ? 18 : 26)}">${esc(e.name)}</text>
            ${n.type === "symlink" ? `<text class="g14-sub" x="20" y="${y + 34}">${dangling ? "✕ dangling → " : "→ "}${esc(n.data)}</text>` : ""}</g>`;
        });
        nodes.forEach((n) => {
          const y = ny[n.ino];
          const gh = ghosts.indexOf(n) >= 0;
          const cls = "g14-inode" + (n.type === "symlink" ? " g14-sym" : "") + (gh ? " g14-ghost" : "") + (hot.has("i:" + n.ino) ? " g14-hot" : "");
          g += `<g class="${cls}"><rect x="258" y="${y}" width="200" height="48" rx="7"/>
            <text class="g14-t" x="270" y="${y + 20}">inode ${n.ino}${gh ? " · freed" : ""}</text>
            <text class="g14-sub" x="270" y="${y + 38}">${n.type} · links ${gh ? 0 : n.nlink} · ${n.data.length} B</text></g>`;
          const by = y;
          g += `<g class="g14-block${gh ? " g14-ghost" : ""}${n.type === "symlink" ? " g14-sym" : ""}"><rect x="518" y="${by}" width="192" height="48" rx="7"/>
            <text class="g14-sub" x="530" y="${by + 18}">${n.type === "symlink" ? "path stored in the link" : "block " + (52000 + (n.ino - 1200) * 8)}</text>
            <text class="g14-t g14-data" x="530" y="${by + 37}">${esc(show(n.data))}</text></g>`;
        });
        if (!entries.length && !nodes.length) g += `<text class="g14-sub" x="10" y="${TOP + 24}">The directory is empty. Press Reset to start again.</text>`;
        return g + "</svg>";
      }

      host.innerHTML = `
        <div class="viz g14-lab">
          <div class="g14-tour" role="group" aria-label="Guided steps">
            <span class="g14-label">guided steps</span>
            <div class="g14-tour-row" data-r="tour"></div>
          </div>
          <form class="g14-free" data-r="free">
            <span class="g14-label">or build your own</span>
            <div class="g14-free-row">
              <label class="g14-field"><span>command</span>
                <select data-r="cmd">
                  <option value="ln">ln</option><option value="ln -s">ln -s</option><option value="cp">cp</option>
                  <option value="mv">mv</option><option value="rm">rm</option><option value="cat">cat</option>
                </select></label>
              <label class="g14-field"><span>existing name</span><select data-r="src"></select></label>
              <label class="g14-field" data-r="dstwrap"><span>new name</span>
                <input data-r="dst" type="text" maxlength="16" spellcheck="false" autocomplete="off" autocapitalize="off" value="link.txt"></label>
              <button type="submit" class="viz-btn primary">Run</button>
              <button type="button" class="viz-btn" data-r="reset">Reset</button>
            </div>
          </form>
          <div class="g14-figure" data-r="fig"></div>
          <p class="g14-status" data-r="status" aria-live="polite"></p>
          <div class="g14-term" role="region" aria-label="Terminal output">
            <pre class="g14-pre" data-r="term" tabindex="0"></pre>
          </div>
        </div>`;
      const $ = (s) => host.querySelector(s);
      const cmdSel = $('[data-r="cmd"]'), srcSel = $('[data-r="src"]'), dst = $('[data-r="dst"]');
      const SUGGEST = { "ln": "link.txt", "ln -s": "shortcut.txt", "cp": "copy2.txt", "mv": "new-name.txt" };
      let lastBlock = "";

      function paintTour() {
        $('[data-r="tour"]').innerHTML = TOUR.map((t, i) =>
          `<button type="button" class="viz-btn mono g14-step${i === step ? " on" : ""}${i < step ? " g14-done" : ""}" data-step="${i}"${i === step ? ' aria-current="step"' : ""}>` +
          `<span class="g14-n">${i + 1}</span>${esc(t)}</button>`).join("");
      }
      function paintSources() {
        const keep = srcSel.value;
        const names = S.entries.map((e) => e.name).sort();
        srcSel.innerHTML = names.map((n) => `<option value="${esc(n)}"${n === keep ? " selected" : ""}>${esc(n)}</option>`).join("") ||
          '<option value="">(no files)</option>';
        const needsDst = ["ln", "ln -s", "cp", "mv"].indexOf(cmdSel.value) >= 0;
        $('[data-r="dstwrap"]').hidden = !needsDst;
        dst.disabled = !needsDst;
      }
      function paint(line, R) {
        $('[data-r="fig"]').innerHTML = `<div class="g14-scroll" tabindex="0" role="region" aria-label="Diagram of names, inodes and data blocks">${svg()}</div>`;
        if (line) {
          const res = [R.out.replace(/\n$/, ""), R.err].filter(Boolean).join("\n");
          lastBlock = `<span class="g14-ps">$</span> ${esc(line)}\n${res ? `<span class="${R.err ? "g14-err" : ""}">${esc(res)}</span>\n` : ""}`;
        }
        $('[data-r="term"]').innerHTML = lastBlock + `<span class="g14-ps">$</span> ls -li\n${esc(lsli())}`;
        const s = $('[data-r="status"]');
        s.textContent = R ? R.why : "One name, original.txt, points at inode 1201. Start with step 1, or build your own command.";
        s.classList.toggle("g14-bad", !!(R && (R.err || R.bad)));
        paintTour();
        paintSources();
      }

      host.addEventListener("click", (ev) => {
        const b = ev.target.closest("[data-step]");
        if (b) {
          const i = +b.dataset.step;
          const line = TOUR[i];
          const R = runLine(line);
          step = Math.max(step, i + 1);
          paint(line, R);
          return;
        }
        if (ev.target.closest('[data-r="reset"]')) {
          reset(); lastBlock = ""; paint(null, null);
          srcSel.focus();
        }
      });
      cmdSel.addEventListener("change", () => {
        if (SUGGEST[cmdSel.value]) dst.value = SUGGEST[cmdSel.value];
        paintSources();
      });
      $('[data-r="free"]').addEventListener("submit", (ev) => {
        ev.preventDefault();
        const c = cmdSel.value, a = srcSel.value, b = dst.value.trim();
        if (!a) { paint(null, { out: "", err: "", why: "There are no files left. Press Reset.", bad: true }); return; }
        const line = ["ln", "ln -s", "cp", "mv"].indexOf(c) >= 0 ? `${c} ${a} ${b}` : `${c} ${a}`;
        const R = exec(c, a, b);
        if (R.bad && !R.err && !R.out) { paint(null, R); return; }
        paint(line, R);
      });
      reset();
      paint(null, null);
    },
  });

  /* ---- at 14: the GNU terminal ------------------------------------- */
  const LAB = "/home/learner/linklab/";
  L.push({
    at: 2,
    title: "Try it in the GNU terminal",
    blurb:
      "A real GNU shell in your browser with a practice folder, `~/linklab`. Make hard and " +
      "symbolic links, delete the original, and see what survives.",
    mount(host) {
      terminalLab(host, {
        compact: true,
        rows: 14,
        storageKey: "gnu-14",
        cwd: "/home/learner/linklab",
        prompt: "learner@gnu:~/linklab$ ",
        files: {
          [LAB + "original.txt"]: "hello\n",
          [LAB + "tool.sh"]: "#!/bin/sh\necho 'tool ran'\n",
          [LAB + "report.txt"]: "Quarterly report\nSales went up.\n",
        },
        intro:
          "You are in ~/linklab with original.txt, tool.sh and report.txt.\n" +
          "Run `ls -li` to see their inode numbers.",
        quests: [
          {
            id: "hard",
            title: "Make a hard link",
            goal: "Give `original.txt` a second name, `hard.txt`, with `ln`.",
            hint: "`ln TARGET NEWNAME`, with no options, makes a hard link.",
            solution: "ln original.txt hard.txt",
            check: (r, sh) => {
              const h = lst(sh, LAB + "hard.txt"), o = lst(sh, LAB + "original.txt");
              return !!(h && o && h.type === "file" && h.ino === o.ino && h.nlink >= 2);
            },
          },
          {
            id: "soft",
            title: "Make a symbolic link",
            goal: "Make `soft.txt`, a symbolic link that points at `original.txt`.",
            hint: "Add `-s` to `ln`.",
            solution: "ln -s original.txt soft.txt",
            check: (r, sh) => {
              const s = lst(sh, LAB + "soft.txt");
              if (!s || s.type !== "symlink") return false;
              const t = String(s.target || "");
              return t === "original.txt" || t === "./original.txt" || t === LAB + "original.txt";
            },
          },
          {
            id: "inodes",
            title: "Read the inode numbers",
            goal: "List the folder with inode numbers and find the two names that share one.",
            hint: "`ls` has an option that prints each file's inode number first.",
            solution: "ls -li",
            check: (r, sh) => {
              const h = lst(sh, LAB + "hard.txt");
              if (!h) return false;
              const ino = new RegExp("(^|\\D)" + h.ino + "(\\D|$)", "m");
              return traced(r, ["ls", "dir", "vdir", "stat"], (t) =>
                t.status === 0 && ino.test(t.stdout) && t.stdout.indexOf("hard.txt") >= 0);
            },
          },
          {
            id: "rm",
            title: "Delete the original",
            goal: "Remove `original.txt`. Then `cat hard.txt` and `cat soft.txt`: which one still works?",
            hint: "`rm` removes one name. The data stays while another hard link names it.",
            solution: "rm original.txt",
            check: (r, sh) => {
              const h = lst(sh, LAB + "hard.txt"), s = lst(sh, LAB + "soft.txt");
              return !lst(sh, LAB + "original.txt") && !!h && h.type === "file" &&
                /hello/.test(rd(sh, LAB + "hard.txt") || "") && !!s && s.type === "symlink";
            },
          },
          {
            id: "realpath",
            title: "Where does the link point?",
            goal: "Print the full absolute path that `soft.txt` leads to, even though it now dangles.",
            hint: "Try `readlink -f` or `realpath` on the link.",
            solution: "readlink -f soft.txt",
            check: (r) => traced(r, ["readlink", "realpath"], (t) =>
              t.status === 0 && t.stdout.trim() === LAB + "original.txt"),
          },
          {
            id: "install",
            title: "Install a program",
            goal: "Copy `tool.sh` to `bin/tool` with mode 755, creating `bin/` on the way, in one `install` command. Then run `./bin/tool`.",
            hint: "`install -D` creates the parent folders and `-m` sets the mode.",
            solution: "install -D -m 755 tool.sh bin/tool",
            check: (r, sh) => {
              const t = st(sh, LAB + "bin/tool");
              return !!(t && t.type === "file" && (t.mode & 0o777) === 0o755 && rd(sh, LAB + "bin/tool") === rd(sh, LAB + "tool.sh"));
            },
          },
          {
            id: "fifo",
            title: "A named pipe",
            goal: "Make a named pipe called `queue`, then look at it with `ls -l queue`: its type letter is `p`.",
            hint: "There is a coreutil whose whole job is to make FIFOs (`mknod queue p` works too).",
            solution: "mkfifo queue",
            check: (r, sh) => { const q = lst(sh, LAB + "queue"); return !!(q && q.type === "fifo"); },
          },
        ],
      });
    },
  });

  /* ---- at 15: the GNU terminal ------------------------------------- */
  const LOG = "2026-12-16T08:01:12Z INFO  service started\n" +
    "2026-12-16T08:03:40Z WARN  cache is 80% full\n" +
    "2026-12-16T08:15:02Z ERROR disk /dev/sda2 is 91% full\n" +
    "2026-12-16T08:20:33Z INFO  backup finished\n" +
    "2026-12-16T08:41:07Z ERROR login failed for user admin\n" +
    "2026-12-16T08:55:31Z INFO  service reloaded\n";
  L.push({
    at: 3,
    title: "Try it in the GNU terminal",
    blurb:
      "Ask the sandbox who you are, what machine you are on and what day it is, then use `tee`, " +
      "`expr` and `timeout` the way scripts do.",
    mount(host) {
      terminalLab(host, {
        compact: true,
        rows: 14,
        storageKey: "gnu-15",
        files: { "/home/learner/server.log": LOG },
        intro:
          "This sandbox's clock reads 2026-12-16 09:00 UTC. There is a server.log in your home folder.\n" +
          "Start with `whoami`.",
        quests: [
          {
            id: "id",
            title: "Who are you, in numbers?",
            goal: "Print your user ID, group ID and groups, with their names.",
            hint: "A two-letter coreutil prints `uid=…(name) gid=…(name) groups=…`.",
            solution: "id",
            check: (r) => traced(r, ["id"], (t) => t.status === 0 && /uid=1000\(learner\)/.test(t.stdout)),
          },
          {
            id: "groups",
            title: "Your groups",
            goal: "List the names of the groups you belong to. One of them lets you use `sudo` on Fedora.",
            hint: "`groups`, or `id -Gn`.",
            solution: "groups",
            check: (r) => traced(r, ["groups", "id"], (t) => t.status === 0 && /\bwheel\b/.test(t.stdout) && !/uid=/.test(t.stdout)),
          },
          {
            id: "nproc",
            title: "How many processors?",
            goal: "Print the number of processing units this shell may use.",
            hint: "Its name is short for 'number of processors'.",
            solution: "nproc",
            check: (r) => traced(r, ["nproc"], (t) => t.status === 0 && /^\d+\s*$/.test(t.stdout)),
          },
          {
            id: "date",
            title: "A day of the week",
            goal: "Print the weekday name (only the name) of 1 January 2027.",
            hint: "`date -d` takes the date and `+%A` prints the full weekday name.",
            solution: "date -d 2027-01-01 +%A",
            check: (r) => traced(r, ["date"], (t) => t.status === 0 && t.stdout.trim() === "Friday"),
          },
          {
            id: "tee",
            title: "See it and save it",
            goal: "Show the ERROR lines of `server.log` on the screen and save them to `errors.txt` in the same pipeline.",
            hint: "Pipe `grep ERROR server.log` into `tee errors.txt`.",
            solution: "grep ERROR server.log | tee errors.txt",
            check: (r, sh) => {
              const want = LOG.split("\n").filter((l) => /ERROR/.test(l)).join("\n") + "\n";
              return rd(sh, "/home/learner/errors.txt") === want && traced(r, ["tee"], (t) => t.stdout === want);
            },
          },
          {
            id: "expr",
            title: "Arithmetic with expr",
            goal: "Use `expr` to multiply 6 by 7.",
            hint: "The shell expands a bare `*`, so write it as `\\*`.",
            solution: "expr 6 \\* 7",
            check: (r) => traced(r, ["expr"], (t) => t.status === 0 && t.stdout.trim() === "42"),
          },
          {
            id: "timeout",
            title: "A time limit",
            goal: "Run `sleep 5` with a limit of 1 second, then print the exit status with `echo $?`.",
            hint: "`timeout DURATION COMMAND`. A command that ran out of time exits with 124.",
            solution: "timeout 1 sleep 5; echo $?",
            check: (r) => traced(r, ["timeout"], (t) => t.status === 124),
          },
        ],
      });
    },
  });
})();
