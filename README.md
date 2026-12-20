# Carino Learn

**[Start learning →](https://learn.carino.systems/)** — free, runs in your browser, no account.

![Carino Learn](screenshot.webp)

Practical, **beginner-friendly** roadmaps for the low-level Linux stack, the web, hospital
IT, security, the frontier and survival languages. Fifteen hands-on courses, one site. Every stage opens with why it
matters, ships a runnable snippet with a **line-by-line walkthrough**, and gives you small
**drills** plus a real exercise. Every course also carries **interactive labs**: a headline
visualizer at the top plus smaller widgets embedded right after the stages that teach them
(a live CPU stepper, an fd-wiring diagram, a pipeline forge, a subnet splitter, an HL7
dissector, a risk matrix… all pure DOM/SVG, no libraries).

Pick a course from the **slice-menu** chooser on the landing page (numbered as in the table below); it collapses into a tab
bar once you're inside one. Progress is saved per-course in your browser.

## Courses

| # | Course | What it covers |
| - | --- | --- |
| 01 | **Assembly** (x86-64 · NASM · Linux) | From your first `syscall` to boot sectors, interrupts, paging and context switching — assembly as a flashlight for understanding operating systems. 13 stages. |
| 02 | **PC Architecture** (silicon, buses & boot) | The physical machine under everything: CPU & caches, DRAM, PCIe/chipset, storage (HDD→NVMe, SMART), GPUs, power & cooling, UEFI firmware, the boot chain, spec-ing sane builds, diagnostics and performance literacy — driven by `lscpu`/`lspci`/`smartctl`/`sensors` on a real Linux box. Labs: memory-hierarchy-at-human-scale, cache hit/miss simulator, boot-chain stepper, bottleneck finder. 12 stages. |
| 03 | **Bash** | Living in the shell, then writing robust scripts: quoting, expansion, pipes, conditionals, loops, functions, arrays, `set -euo pipefail`, traps. 12 stages. |
| 04 | **GNU** (the tools, the toolchain, the system) | The whole GNU toolkit in a simulated GNU terminal that runs in your browser: first the classic text tools (`ls`/`cat`/`grep`/`find`/`sort`/`cut`/`tr`/`sed`/`awk`/`xargs`/`tar`) composed into pipelines, then every remaining coreutil, bytes and checksums, links and inodes, `gcc`/binutils/`gdb`, `make` and the Autotools, `bison`/`flex`/`gettext`/Texinfo, `diff`/`patch`, archives and disks (`tar`, `parted`, `ddrescue`, `xorriso`), `wget`, GnuPG, everyday tools (`screen`, `parallel`, `stow`, `bc`, `datamash`, recutils), documents and printing (`groff`, Ghostscript), the GNU system and its licenses, GNU languages and libraries, and a from-tarball-to-installed capstone. Labs: the GNU terminal with a quest tour and command coverage, an atlas of all 385 GNU packages, and inline labs after the stages. 28 stages. |
| 05 | **Linux** (Fedora · CentOS · RHEL) | Administering the Red Hat family: FHS, users & permissions, `dnf`/`rpm`, systemd, journald, networking (`nmcli`), firewalld, SELinux, LVM, timers. 12 stages. |
| 06 | **Git & Version Control** (history as a graph) | Snapshots not diffs, the three areas, commits/branches as pointers, merge vs rebase, conflicts, undo-anything (reset triad + reflog), remotes & GitHub flow, repo hygiene, history archaeology (`bisect`, pickaxe), hooks & automation — angled at the solo multi-repo maintainer. Labs: a live commit-graph playground (SVG DAG), three-areas visualizer, reset comparator, sync-states simulator. 13 stages. |
| 07 | **Networking** (from the wire up) | The practical basis of all networking: layers, network hardware (NIC/switch/router/AP), addressing & subnets, ports/sockets, routing & NAT, a DNS deep-dive + "is it DNS?" playbook, `tcpdump`, network mapping (`nmap`/`ip neigh`), TLS, firewalls, and a layered troubleshooting method. Links the [topo.carino.systems](https://topo.carino.systems) toolkit. 13 stages. |
| 08 | **Netplan** (declarative Linux networking) | Describe the network you want in YAML and let netplan render it via systemd-networkd or NetworkManager: the declarative model & `/etc/netplan` merge order, just-enough YAML, the two renderers, DHCP, static addressing & DNS, the `try`/`apply`/`generate` workflow (never get locked out of a remote box), matching & renaming NICs, headless Wi-Fi, VLANs, bonds, bridges, routes & policy routing, and a troubleshooting ladder + bond→VLAN→bridge capstone. Labs: a YAML→network pipeline playground, an indentation puzzle, a `netplan try` countdown simulator. 13 stages. |
| 09 | **Web Browsers** (how the web runs) | What a browser really is (engines, site isolation), HTML/CSS/DOM, JS & the console, page loading, HTTP & headers, cookies/storage, origins/CORS/security, caching, **permissions** (geolocation/camera/mic/notifications), privacy/tracking/extensions, and troubleshooting broken pages & cert/DNS errors — all via DevTools. Acronyms spelled out + a glossary card. 13 stages. |
| 10 | **Regex** (pattern matching) | Regular expressions from scratch: literals, metacharacters & escaping, character classes, anchors, quantifiers, greedy vs lazy, groups & alternation, backreferences, lookaround, flavors (POSIX BRE/ERE · PCRE · JS), and using them in `grep`/`sed`/`awk`/JS/Python — with a catastrophic-backtracking capstone. 13 stages. |
| 11 | **Cryptography** (secrets, signatures & trust) | From breaking Caesar in Python to the modern toolkit: randomness & key sizes, AES & modes (the ECB penguin), hashes, HMAC, Diffie-Hellman, RSA/ECC, signatures, PKI & TLS, password storage (KDFs), how crypto fails in practice, and post-quantum (Kyber/Dilithium/hash-based). openssl-driven. Labs: live DH mixer, ECB penguin, avalanche visualizer, crack-speed calculator. 13 stages. |
| 12 | **Quantum Computing** (qubits, gates & the RSA countdown) | Real amplitude math, no hand-waving: qubits, interference as the engine, entanglement, gates & circuits, Deutsch-Jozsa, Grover (with honest overshoot), Shor & what it means for RSA, 2026 hardware reality, and the post-quantum bridge. Qiskit snippets throughout. Labs: a working single-qubit simulator, Bell-pair correlator, geometric Grover, RSA-countdown calculator. 13 stages. |
| 13 | **DICOM & HL7** (healthcare interoperability) | How hospital systems talk: the HIS/RIS/PACS/EMR map, the patient journey message-by-message, identifiers (MRN · accession · UIDs), the RIS order lifecycle, HL7 v2 anatomy, ADT/ORM/ORU, ACKs & MLLP, the DICOM data model (tags/VRs/part-10), the patient→study→series→instance hierarchy, DIMSE services (C-ECHO/STORE/FIND), retrieval (C-MOVE vs C-GET vs DICOMweb), Modality Worklist, N-services (film printers, MPPS, storage commitment), FHIR, and PHI de-identification. Labs: a clickable HL7 dissector, a RIS order stepper, a header anonymizer, a PACS association stepper, a C-MOVE/C-GET comparator, a film-printer job. 16 stages. |
| 14 | **ISO 27001** (information security management) | Build, run and audit an ISMS: scope, leadership, objectives, risk assessment & treatment, the full Annex A control library (93 tickable controls), procedures, records and audit — with ready-to-copy document templates per stage. 12 stages. |
| 15 | **Survival Languages** (24 · 48 · 72 hours) | A plan for someone who needs Spanish, Japanese, Russian or Portuguese in one, two or three days: what to learn first, what to skip and how to make it stick. About a hundred phrases, seven sentence frames, the numbers, survival signs and emergency lines, in three 24-hour tracks. Pick the language and the clock at the top; every stage, deck and cheat-sheet follows. Phrase decks with a hide-and-recall self-test and, where the device has a voice for the language, on-device playback. The one module whose content is translated: the guide reads in en, es, pt-BR, ja or ru, with notes on what the reader's own language already gives them. 10 stages. |

Each course is split into **tracks** (foundations → applied → advanced; 3–4 for most courses, 8 for
GNU) and ends with a capstone that ties the pieces together. **206 stages across 15 courses, 100 interactive labs.** The acronym-dense
Networking and Web Browsers courses expand every acronym on first use and include an
"acronyms & jargon" glossary reference card.

## Dependencies per platform

Use: any current browser on Linux, macOS or Windows, nothing to install.

Serving a copy locally needs Python 3: Fedora and Debian/Ubuntu have it, `brew install python` on a Mac, `winget install --id Python.Python.3.13` on Windows (where the command is `py -m http.server 8000`).

## Run it

Static site, no build step:

```bash
python3 -m http.server 8000
# then open http://localhost:8000
```

Deep links work: `#assembly`, `#bash/stage-5`, `#linux/reference`, etc.

## Structure

```
index.html              # shell: Carino navbar + slice-menu chooser
css/styles.css          # gold-on-black design system + slice menu + course view
css/gnu-*.css           # GNU stage, terminal and atlas styles (loaded with the GNU course)
i18n.js                 # translations of the site chrome (es, pt-BR, ja, ru)
jslicense.html          # every script's licence and source, for GNU LibreJS
js/app.js               # platform: slice routing, rendering, progress, highlighter
js/viz.js               # headline interactive lab for each course (window.COURSE_VIZ)
js/labs.js              # inline mini-labs placed inside the roadmap (window.COURSE_MINILABS)
js/courses/
  assembly.js           # each course registers itself into window.COURSES
  bash.js
  gnu.js                # GNU course: stages 0-11, the tracks, and course.lazy, the list
                        #   of its other files, which app.js loads when it is opened
  gnu-stage-NN-MM.js    #   stages 12-27, two per file (+ css/gnu-stage-NN-MM.css)
  gnu-practice.js       #   practice quests for the GNU terminal
  linux.js
  networking.js
  browser.js
  regex.js
  dicom.js
  pcarch.js             # newer courses are fully self-contained: course content
  git.js                #   + headline lab + mini-labs in one file (the registries
  crypto.js             #   in viz.js / labs.js are merge-safe)
  quantum.js
  iso27001.js (+ iso27001-data.js)
  survival.js           # Survival Languages: built from getters, it changes with the
                        #   language learned and the reader's language
  survival-data.js      #   the phrase table (es, ja, ru, pt + English), decks, scenes
  survival-<locale>.js  #   the guide text, one pack per reader language (en is the source)
js/gnu/                 # the GNU course's in-browser terminal and atlas:
  sh.js                 #   the shell engine and in-memory file system (window.GNUSH)
  cmd-*.js              #   the commands it runs (coreutils, grep, sed, gawk, toolchain...)
  term.js, headline.js  #   the terminal UI and the course's headline lab
  atlas*.js             #   the GNU Atlas: one entry per GNU package (window.GNU_ATLAS)
tests/gnu/              # node tests for the GNU terminal (see tests/gnu/README.md)
logo.svg
```

Adding a course is just another file in `js/courses/` that pushes onto `window.COURSES`
(same object shape as `assembly.js`) and a matching `<script>` tag in `index.html`.
Its headline lab goes in `js/viz.js` (`COURSE_VIZ[id]`); optional inline mini-labs go in
`js/labs.js` as `COURSE_MINILABS[id] = [{at: stageNumber, title, blurb, mount}]` and are
rendered right after the stage they belong to. A large course can list its other files in
`course.lazy = {css: [...], js: [...]}`, with `course.stageCount` set to its full number of
stages: `app.js` loads them the first time the course is opened (see `gnu.js`), so the
other courses don't pay for them.

## Licensing

**Mine — GNU Affero General Public License v3.0 or later.** Everything in this
repository *except* the paths listed below. Copyright © 2026 Miguel Carino.
Full terms in [LICENSE](LICENSE).

**Not mine.** The files below are third-party works redistributed here. This
project's licence does not cover them and could not: they are not mine to
relicense. Each keeps its own terms, and each carries its own notice.

| Path | What it is | Licence | Notice |
| --- | --- | --- | --- |
| [`fonts/`](fonts/) | IBM Plex Mono, IBM Plex Sans, Red Hat Display | SIL OFL 1.1 | [`fonts/OFL.txt`](fonts/OFL.txt) |

Those files travel with any fork, mirror or repackaging of this repository, and
their notices must travel with them.

Part of the [carino.systems](https://carino.systems/) fleet.
