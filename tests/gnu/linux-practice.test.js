/* Carino Learn — tests for js/courses/linux-practice.js (the Linux course mini-labs).
   For every lab, in a sandbox built with the lab's own files:
     - each quest's solution, run after the solutions of the quests before it, passes its check;
     - the quest is not already passed by the previous step's result (no auto-solve);
     - a few plausible wrong attempts do NOT pass it;
     - checks never throw on an empty result.
   Also: the labs register at the stages the sandbox can practice and mount through
   window.LearnTerminal.mount with the right options.
   Run:  podman run --rm --security-opt label=disable -v "$PWD":/w:ro -w /w \
           docker.io/library/node:22-alpine node tests/gnu/linux-practice.test.js */
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const K = require("./load.js");
const { GNUSH, test, eq, ok, done, root } = K;

// js/app.js's LearnTerminal, minus the lazy loading: straight to GNUSH.mountTerminal
globalThis.LearnTerminal = { mount: (host, opts) => GNUSH.mountTerminal(host, opts) };
vm.runInThisContext(fs.readFileSync(path.join(root, "js/courses/linux-practice.js"), "utf8"), { filename: "js/courses/linux-practice.js" });
const LABS = (globalThis.COURSE_MINILABS || {}).linux || [];

// Wrong attempts: "stage/questId" -> command lines that must NOT pass that quest
// (run in the state reached just before that quest's solution).
const WRONG = {
  "0/osrel": ["cat /etc/os-release", "grep NAME /etc/os-release"],
  "0/kernel": ["uname", "uname -m"],
  "0/etc": ["ls /etc", "ls /var/log | wc -l"],
  "0/homes": ["ls -l /home", "ls /home/*"],
  "0/file": ["file /usr/bin/bash", "ls -l /usr/bin/bash /etc/os-release"],
  "0/df": ["df -h", "df /"],
  "1/man": ["ls --help", "man cp"],
  "1/grephelp": ["ls --help", "ls --help | grep time"],
  "1/which": ["type tar", "which ls"],
  "1/type": ["which cd", "type ls"],
  "1/find": ["find /etc -name hosts", "ls /etc"],
  "2/id": ["whoami", "groups"],
  "2/passwd": ["cat /etc/passwd", "grep learner /etc/group"],
  "2/640": ["chmod 644 report.txt", "chmod 604 report.txt", "chmod 460 report.txt"],
  "2/team": ["mkdir team && chmod 770 team", "mkdir team && chmod 2770 team", "mkdir team && chgrp wheel team && chmod 1770 team"],
  "2/chown": ["chown learner report.txt", "cat /etc/shadow"],
  "2/umask": ["touch secret.txt", "umask 077", "umask 022 && touch secret.txt"],
  "3/repos": ["cat samples/fedora.repo", "grep enabled samples/fedora.repo"],
  "3/enabled": ["grep enabled samples/fedora.repo", "grep -c enabled samples/fedora.repo"],
  "3/count": ["wc -l samples/rpm-qa-web02.txt", "wc -w samples/fedora.repo"],
  "3/kernels": ["grep -c kernel samples/rpm-qa-web01.txt", "grep '^kernel-core' samples/rpm-qa-web01.txt"],
  "3/comm": ["diff samples/rpm-qa-web01.txt samples/rpm-qa-web02.txt", "comm -13 samples/rpm-qa-web01.txt samples/rpm-qa-web02.txt",
    "comm -12 samples/rpm-qa-web01.txt samples/rpm-qa-web02.txt"],
  "3/history": ["grep install samples/dnf-history.txt", "head -n 3 samples/dnf-history.txt"],
  "4/pid1": ["ps aux", "ps -p 2 -o comm="],
  "4/exec": ["cat samples/sshd.service", "grep Exec samples/sshd.service"],
  "4/wanted": ["grep WantedBy samples/sshd.service", "grep After samples/sshd.service | cut -d= -f2"],
  "4/failed": ["grep -v running samples/list-units.txt", "grep inactive samples/list-units.txt"],
  "4/running": ["grep running samples/list-units.txt", "grep -c active samples/list-units.txt", "wc -l samples/list-units.txt"],
  "4/override": ["printf '[Service]\\nRestart=always\\n' > override.conf",
    "mkdir -p sshd.service.d && printf '[Unit]\\nRestart=always\\n' > sshd.service.d/override.conf"],
  "5/end": ["tail -n 3 samples/journal.txt", "head -n 5 samples/journal.txt"],
  "5/unit": ["grep httpd samples/journal.txt", "grep 'sshd.service' samples/journal.txt"],
  "5/errors": ["grep error samples/journal.txt", "grep -i fail samples/journal.txt", "grep -E 'error|fail' samples/journal.txt"],
  "5/since": ["grep 08: samples/journal.txt", "tail -n 6 samples/journal.txt | head -n 5"],
  "5/fails": ["grep 'Failed password' /var/log/auth.log", "grep -c Failed samples/journal.txt"],
  "5/who": ["grep 'Failed password' /var/log/auth.log | awk '{print $(NF-3)}'",
    "grep sshd /var/log/auth.log | awk '{print $(NF-3)}' | sort | uniq -c"],
  "6/aux": ["ps", "ps -u learner"],
  "6/mem": ["ps aux | head -n 4", "ps aux --sort=-%mem", "ps aux --sort=%mem | head -n 4"],
  "6/grep": ["grep sshd /etc/passwd", "ps aux | grep httpd"],
  "6/load": ["uptime", "nproc", "uptime; echo 99"],
  "6/free": ["free", "cat /proc/meminfo"],
  "6/signals": ["kill -l 9", "echo '9) SIGKILL'"],
  "7/hostname": ["cat /etc/hosts", "uname -m"],
  "7/dns": ["cat /etc/resolv.conf", "grep nameserver /etc/hosts"],
  "7/hosts": ["cp /etc/hosts hosts.new && diff /etc/hosts hosts.new", "echo '192.168.1.50 web01' > hosts.new && diff /etc/hosts hosts.new"],
  "7/inet": ["grep inet samples/ip-addr.txt", "grep inet6 samples/ip-addr.txt"],
  "7/port22": ["grep 22 samples/ss-tulpn.txt", "grep sshd samples/ss-tulpn.txt | head -n 1"],
  "7/method": ["grep ipv4 samples/ens18.nmconnection", "cat samples/ens18.nmconnection"],
  "9/mode": ["grep SELINUX samples/selinux-config", "grep SELINUXTYPE samples/selinux-config"],
  "9/denials": ["grep AVC samples/audit.log", "grep -i avc samples/audit.log"],
  "9/count": ["grep -c AVC samples/audit.log", "wc -l samples/audit.log"],
  "9/comm": ["grep -o 'comm=\"[^\"]*\"' samples/audit.log | sort | uniq -c",
    "grep denied samples/audit.log | grep -o 'comm=\"[^\"]*\"' | sort -u"],
  "9/tcontext": ["grep denied samples/audit.log | grep -o 'tcontext=[^ ]*'", "grep -o 'scontext=[^ ]*' samples/audit.log | sort -u"],
  "10/dfh": ["df -h", "df /"],
  "10/dfi": ["df -h /", "df -i"],
  "10/du": ["du -sh ~/*", "du -sh ~/* | sort", "du -sh ~/* | sort -rh"],
  "10/fstab": ["cat /etc/fstab", "awk '{print $1, $2, $3}' /etc/fstab", "grep -v '^#' /etc/fstab | awk '{print $1, $2}'"],
  "10/newline": ["echo 'UUID=1b2c3d4e /mnt/data xfs defaults 0 0' > fstab.new",
    "cp /etc/fstab fstab.new && echo 'UUID=1b2c3d4e /mnt/data ext4 defaults 0 0' >> fstab.new"],
  "10/diff": ["cat fstab.new", "diff fstab.new fstab.new"],
  "11/script": ["mkdir -p ~/bin && echo 'date' > ~/bin/stamp.sh", "touch ~/bin/stamp.sh"],
  "11/run": ["chmod +x ~/bin/stamp.sh", "sh ~/bin/stamp.sh"],
  "11/again": ["wc -l ~/stamp.log", "cat ~/stamp.log"],
  "11/cron": ["echo '2 30 * * * /home/learner/bin/stamp.sh' > mycron.txt", "echo '30 2 * * 1 /home/learner/bin/stamp.sh' > mycron.txt"],
  "11/service": ["printf '[Unit]\\nExecStart=/home/learner/bin/stamp.sh\\n' > stamp.service",
    "printf '[Service]\\nType=oneshot\\n' > stamp.service"],
  "11/timer": ["printf '[Timer]\\nOnCalendar=*-*-* 02:30:00\\n' > stamp.timer",
    "printf '[Timer]\\nOnCalendar=*-*-* 03:30:00\\n[Install]\\nWantedBy=timers.target\\n' > stamp.timer"],
};

const missingSeen = new Set();
// the same options js/gnu/term.js uses for its sandbox
function newShell(lab) { return GNUSH.createShell({ files: Object.keys(lab.files).map((p) => ({ path: p, data: lab.files[p] })), interactive: true }); }
function runLine(sh, line) {
  const r = sh.run(line);
  r.line = line;
  for (const t of r.trace || []) if (t.status === 127 || /command not found|does not include/.test(t.stderr || "")) missingSeen.add(t.cmd);
  return r;
}
function describe(r) {
  return "status " + r.status + "\n     stdout " + JSON.stringify(String(r.stdout).slice(0, 400)) +
    "\n     stderr " + JSON.stringify(String(r.stderr).slice(0, 300));
}
function passes(q, r, sh) {
  try { return !!q.check(r, sh); } catch (e) { return "threw: " + (e && e.stack || e); }
}

test("labs: one per practicable stage (no firewalld lab), each with 4-6 well-formed quests", () => {
  eq(LABS.map((l) => l.at), [0, 1, 2, 3, 4, 5, 6, 7, 9, 10, 11]);
  for (const lab of LABS) {
    eq(lab.title, "Try it in the GNU terminal", "title of " + lab.at);
    ok(typeof lab.blurb === "string" && lab.blurb.length > 20, "blurb of " + lab.at);
    ok(typeof lab.intro === "string" && lab.intro.length > 20, "intro of " + lab.at);
    ok(typeof lab.mount === "function", "mount of " + lab.at);
    ok(lab.quests.length >= 4 && lab.quests.length <= 6, "stage " + lab.at + " has " + lab.quests.length + " quests");
    const ids = new Set();
    for (const q of lab.quests) {
      ok(q.id && !ids.has(q.id), "unique id " + q.id + " in stage " + lab.at);
      ids.add(q.id);
      for (const k of ["title", "goal", "hint", "solution"]) ok(typeof q[k] === "string" && q[k], lab.at + "/" + q.id + " " + k);
      ok(typeof q.check === "function", lab.at + "/" + q.id + " check");
      ok(WRONG[lab.at + "/" + q.id], "wrong attempts listed for " + lab.at + "/" + q.id);
    }
  }
});

test("labs: sample files are labelled as samples in the intro", () => {
  for (const lab of LABS) {
    if (Object.keys(lab.files).some((p) => p.indexOf("/samples/") >= 0)) ok(/SAMPLE/.test(lab.intro), "intro of " + lab.at + " names its samples");
  }
});

for (const lab of LABS) {
  test("stage " + lab.at + ": nothing passes on an empty result in a fresh sandbox", () => {
    const sh = newShell(lab);
    const empty = { line: "", status: 0, stdout: "", stderr: "", trace: [] };
    for (const q of lab.quests) {
      const v = passes(q, empty, sh);
      ok(v === false, lab.at + "/" + q.id + " on empty result gave " + v);
      ok(passes(q, null, sh) === false, lab.at + "/" + q.id + " on null result");
    }
  });

  test("stage " + lab.at + ": every solution passes, in order, in ONE fresh shell", () => {
    const sh = newShell(lab);
    for (const q of lab.quests) {
      const r = runLine(sh, q.solution);
      const v = passes(q, r, sh);
      ok(v === true, q.id + ": solution did not pass (" + v + "): " + q.solution + "\n     " + describe(r));
    }
  });

  lab.quests.forEach((q, i) => {
    test("stage " + lab.at + " quest " + q.id + ": wrong attempts fail, no auto-solve", () => {
      // replay the earlier solutions to reach the state this quest starts from
      const replay = () => {
        const sh = newShell(lab);
        let last = { line: "", status: 0, stdout: "", stderr: "", trace: [] };
        for (let j = 0; j < i; j++) last = runLine(sh, lab.quests[j].solution);
        return { sh, last };
      };
      for (const w of WRONG[lab.at + "/" + q.id] || []) {
        const { sh } = replay();
        const r = runLine(sh, w);
        const v = passes(q, r, sh);
        ok(v === false, "wrong attempt passed (" + v + "): " + w + "\n     " + describe(r));
      }
      const { sh, last } = replay();
      ok(passes(q, last, sh) === false, "already solved by the previous step's result: " + JSON.stringify(last.line));
    });
  });
}

test("mount: goes through window.LearnTerminal with the lab's files, quests and options", () => {
  const saved = GNUSH.mountTerminal;
  const calls = [];
  GNUSH.mountTerminal = (host, opts) => { calls.push({ host, opts }); return { destroy() {} }; };
  try {
    for (const lab of LABS) {
      const host = { tag: "host" + lab.at };
      lab.mount(host);
      const c = calls[calls.length - 1];
      ok(c && c.host === host, "host passed for " + lab.at);
      eq(c.opts.storageKey, "linux-" + lab.at);
      eq(c.opts.compact, true);
      eq(c.opts.rows, 14);
      ok(c.opts.quests === lab.quests && c.opts.files === lab.files, "quests and files for " + lab.at);
      eq(c.opts.intro, lab.intro);
    }
  } finally {
    if (saved) GNUSH.mountTerminal = saved; else delete GNUSH.mountTerminal;
  }
});

if (missingSeen.size) console.log("commands not available in the sandbox: " + Array.from(missingSeen).sort().join(", "));
done("linux practice");
