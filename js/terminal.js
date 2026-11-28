/* Haunted terminal: a small console you can actually type into. */
export function initTerminal({ config, scrollTo, summon }) {
  const body = document.querySelector("[data-term-body]");
  const input = document.querySelector("[data-term-input]");
  const term = document.querySelector(".term");
  if (!body || !input) return;

  const history = [];
  let hIndex = 0, busy = false;

  const print = (text, cls = "t-out") => {
    const p = document.createElement("p");
    p.className = cls;
    p.textContent = text;
    body.appendChild(p);
    body.scrollTop = body.scrollHeight;
    return p;
  };
  const printLink = (label, href) => {
    const p = document.createElement("p");
    p.className = "t-out";
    const a = document.createElement("a");
    a.href = href; a.target = "_blank"; a.rel = "noopener"; a.textContent = label;
    p.append("→ ", a);
    body.appendChild(p);
    body.scrollTop = body.scrollHeight;
  };
  const type = (text, cls = "t-out", speed = 16) => new Promise((res) => {
    const p = print("", cls);
    let i = 0;
    const step = () => {
      p.textContent = text.slice(0, ++i);
      body.scrollTop = body.scrollHeight;
      if (i < text.length) setTimeout(step, speed + Math.random() * speed);
      else res();
    };
    step();
  });
  const go = (label, id) => { print(`Heading to ${label}…`, "t-dim"); setTimeout(() => scrollTo(id), 350); };

  const MANIFESTO = "From code to circuits to printed plastic, I build things end to end. Most of the work is invisible. That's how I like it.";

  const COMMANDS = {
    help: {
      desc: "List available commands",
      run: () => {
        const rows = Object.entries(COMMANDS).filter(([, c]) => c.desc).map(([k, c]) => `  ${k.padEnd(12)} ${c.desc}`);
        print("Available commands:\n" + rows.join("\n"));
      },
    },
    whoami: { desc: "Who I am", run: () => print("Burak. Online I go by Casper. I write code, design interfaces and build robots.") },
    about: {
      desc: "The longer version",
      run: () => print("I'm Burak. I build interfaces and interactions for the web, and I run Casper Technology, where we make the Orion family: a Turkish voice assistant, a walking robot duck and smart glasses. Almost everything on this site is generated live in your browser. The one exception is OrionDuck, which is its real CAD model."),
    },
    studio: { desc: "Jump to Casper Technology", run: () => go("Casper Technology", "#studio") },
    ls: { desc: "List files", run: () => print("lab/   ascii/   sensors/   orionduck.glb   manifesto.txt") },
    cat: {
      run: (arg) => {
        if (arg === "manifesto.txt") return type(MANIFESTO, "t-out", 10);
        print(`cat: ${arg || "?"}: no such file`, "t-err");
      },
    },
    cd: {
      run: (arg) => {
        const map = { lab: "#lab", ascii: "#ascii", sensors: "#sensors" };
        const key = (arg || "").replace(/\/$/, "");
        if (map[key]) go(key, map[key]);
        else print(`cd: ${arg || "?"}: no such directory`, "t-err");
      },
    },
    lab: { desc: "Jump to the live 3D experiments", run: () => go("the lab", "#lab") },
    ascii: { desc: "Jump to the ASCII ghost", run: () => go("ASCII", "#ascii") },
    sensors: { desc: "Jump to the live graphs", run: () => go("the sensors", "#sensors") },
    summon: { desc: "Scatter the ghost and pull it back", run: () => { summon(); print("The ghost scattered. It'll be back in a moment.", "t-dim"); } },
    date: { desc: "Local date and time", run: () => print(new Date().toLocaleString("en-GB", { dateStyle: "full", timeStyle: "medium" })) },
    github: { desc: "My GitHub", run: () => printLink(config.github, config.github) },
    instagram: { desc: "My Instagram", run: () => printLink(config.instagram, config.instagram) },
    "atatürk": {
      desc: "Ulu Önder",
      run: async () => {
        await type("Hayatta en hakiki mürşit ilimdir.", "t-out", 28);
        await type("The truest guide in life is science.", "t-dim", 14);
        await type("— Mustafa Kemal Atatürk", "t-out", 22);
      },
    },
    echo: { run: (arg) => print(arg || "") },
    sudo: { run: () => print("Only ghosts have root here.", "t-err") },
    clear: { desc: "Clear the screen", run: () => { body.innerHTML = ""; } },
  };

  COMMANDS.ataturk = { run: COMMANDS["atatürk"].run }; // Türkçe karaktersiz yazılış

  const run = async (raw) => {
    const line = raw.trim();
    if (!line) return;
    print(line, "t-cmd");
    history.push(line); hIndex = history.length;
    const [cmdRaw, ...rest] = line.split(/\s+/);
    const cmd = COMMANDS[cmdRaw.toLocaleLowerCase("tr-TR")] || COMMANDS[cmdRaw.toLowerCase()];
    if (!cmd) return print(`command not found: ${cmdRaw}. Type 'help' to get started.`, "t-err");
    busy = true;
    await cmd.run(rest.join(" "));
    busy = false;
  };

  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !busy) { run(input.value); input.value = ""; }
    else if (e.key === "ArrowUp") { e.preventDefault(); if (hIndex > 0) input.value = history[--hIndex] || ""; }
    else if (e.key === "ArrowDown") { e.preventDefault(); hIndex = Math.min(history.length, hIndex + 1); input.value = history[hIndex] || ""; }
    else if (e.key === "Tab") {
      e.preventDefault();
      const hit = Object.keys(COMMANDS).find((c) => c.startsWith(input.value.toLowerCase()));
      if (hit) input.value = hit;
    }
  });
  term.addEventListener("click", (e) => { if (!e.target.closest("a")) input.focus({ preventScroll: true }); });

  // Types its own intro the first time it comes into view
  let introduced = false;
  const io = new IntersectionObserver(async ([en]) => {
    if (!en.isIntersecting || introduced) return;
    introduced = true;
    busy = true;
    await type("Connection established.", "t-dim", 22);
    await type("Welcome. This is my console, type whatever you like.", "t-out", 18);
    await type("Start with 'help'. Tab completes commands.", "t-dim", 14);
    busy = false;
  }, { threshold: 0.45 });
  io.observe(term);
}
