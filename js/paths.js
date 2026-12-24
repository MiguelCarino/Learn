/* =====================================================================
   Carino Learn — learning paths.
   The courses grouped into paths, each in the order to take them. app.js
   orders the course menu by these lists, shows the paths on the overview,
   and puts a path bar (previous and next course) on every course page.
   A course in no path goes at the end of the menu. Titles and blurbs are
   translated through i18n.js like the rest of the site's chrome.
   ===================================================================== */

window.LEARN_PATHS = [
  {
    id: "machine",
    title: "The machine",
    blurb: "How a computer works, from the silicon to the instructions it runs.",
    courses: ["pcarch", "assembly"],
  },
  {
    id: "cli",
    title: "The command line",
    blurb: "From your first command to scripts, the GNU tools, Linux administration and Git.",
    courses: ["bash", "gnu", "regex", "gnu-system", "linux", "git"],
  },
  {
    id: "net",
    title: "Networks and the web",
    blurb: "How machines talk: the wire, Linux network configuration and the browser.",
    courses: ["networking", "netplan", "browser"],
  },
  {
    id: "security",
    title: "Security",
    blurb: "Keeping secrets and proving trust, from ciphers to running an ISMS.",
    courses: ["crypto", "quantum", "iso27001"],
  },
  {
    id: "health",
    title: "Healthcare IT",
    blurb: "How hospital systems exchange orders, images and results.",
    courses: ["dicom"],
  },
];
