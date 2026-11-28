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

  const PLACES = {
    lab: ["the lab", "#lab"], text: ["the text ghost", "#ascii"], studio: ["Casper Technology", "#studio"],
    sensors: ["the sensors", "#sensors"], corridor: ["the corridor", "#corridor"], end: ["the end", "#final"],
  };
  const FILES = {
    "manifesto.txt": () => type(MANIFESTO, "t-out", 10),
    "orionduck.glb": () => print("binary file: the OrionDuck model. See it in the lab."),
  };
  const commandNames = () => Object.keys(COMMANDS).filter((k) => COMMANDS[k].desc);

  const COMMANDS = {
    help: {
      desc: "Show this list",
      run: () => print("Commands:\n" + commandNames().map((k) => `  ${k.padEnd(11)} ${COMMANDS[k].desc}`).join("\n")),
    },
    whoami: { desc: "Who I am", run: () => print("Burak. Online I go by Casper. I write code, design interfaces and build robots.") },
    about: {
      desc: "The longer version",
      run: () => print("I'm Burak. I build interfaces and interactions for the web, and I work on Casper Technology: Orion, OrionDuck, OrionGlasses, Casper AI and UMAY. Almost everything you see here is drawn live in your browser."),
    },
    projects: {
      desc: "What I work on",
      run: () => print([
        "  Orion            Turkish voice assistant",
        "  OrionDuck        walking robot duck",
        "  OrionGlasses     smart glasses",
        "  UMAY             earthquake search and rescue",
        "  Casper AI        desktop AI assistant",
        "  Casper Software  web and software projects",
      ].join("\n")),
    },
    manifesto: { desc: "Why I build", run: () => type(MANIFESTO, "t-out", 10) },
    lab: { desc: "Go to the live 3D lab", run: () => go(...PLACES.lab) },
    text: { desc: "Go to the ghost made of text", run: () => go(...PLACES.text) },
    studio: { desc: "Go to Casper Technology", run: () => go(...PLACES.studio) },
    sensors: { desc: "Go to the live graphs", run: () => go(...PLACES.sensors) },
    corridor: { desc: "Walk the corridor", run: () => go(...PLACES.corridor) },
    summon: { desc: "Scatter the ghost and pull it back", run: () => { summon(); print("The ghost scattered. It'll be back in a moment.", "t-dim"); } },
    date: { desc: "Your local date and time", run: () => print(new Date().toLocaleString("en-GB", { dateStyle: "full", timeStyle: "medium" })) },
    github: { desc: "My GitHub", run: () => printLink("github.com/CASPER00531453", config.github) },
    instagram: { desc: "My Instagram", run: () => printLink("@casper_bey8", config.instagram) },
    "atatürk": {
      desc: "Founder of the Republic of Türkiye",
      run: async () => {
        await type("Hayatta en hakiki mürşit ilimdir.", "t-out", 28);
        await type("The truest guide in life is science.", "t-dim", 14);
        await type("— Mustafa Kemal Atatürk", "t-out", 22);
      },
    },
    ls: { desc: "List files and places", run: () => print([...Object.keys(PLACES).map((k) => k + "/"), ...Object.keys(FILES)].join("   ")) },
    cat: {
      desc: "Read a file, e.g. cat manifesto.txt",
      run: (arg) => (Object.hasOwn(FILES, arg) ? FILES[arg]() : print(`cat: ${arg || "which file?"}${arg ? ": no such file" : ""}`, "t-err")),
    },
    cd: {
      desc: "Go to a place, e.g. cd lab",
      run: (arg) => {
        const key = arg.replace(/\/$/, "").toLowerCase();
        if (Object.hasOwn(PLACES, key)) go(...PLACES[key]);
        else if (!key || key === "~" || key === "..") go("the top", 0);
        else print(`cd: ${arg}: no such place`, "t-err");
      },
    },
    clear: { desc: "Clear the screen", run: () => body.replaceChildren() },
    // listede görünmeyenler
    echo: { run: (arg) => print(arg) },
    sudo: { run: () => print("Only ghosts have root here.", "t-err") },
  };
  const ALIASES = { ataturk: "atatürk", ascii: "text", yardım: "help", yardim: "help" };

  // Türkçe ve İngilizce küçük harf kuralları farklı (I/ı), ikisini de dener
  const find = (word) => {
    for (const w of [word.toLowerCase(), word.toLocaleLowerCase("tr-TR")]) {
      const key = Object.hasOwn(ALIASES, w) ? ALIASES[w] : w;
      if (Object.hasOwn(COMMANDS, key)) return COMMANDS[key];
    }
    return null;
  };

  const run = async (raw) => {
    const line = raw.trim();
    if (!line) return;
    print(line, "t-cmd");
    history.push(line); hIndex = history.length;
    const [word, ...rest] = line.split(/\s+/);
    const cmd = find(word);
    if (!cmd) return print(`command not found: ${word}. Type 'help' for the list.`, "t-err");
    busy = true;
    try { await cmd.run(rest.join(" ")); }
    catch (err) { console.error(err); print("something went wrong", "t-err"); }
    finally { busy = false; }
  };

  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !busy) { run(input.value); input.value = ""; }
    else if (e.key === "ArrowUp") { e.preventDefault(); if (hIndex > 0) input.value = history[--hIndex] || ""; }
    else if (e.key === "ArrowDown") { e.preventDefault(); hIndex = Math.min(history.length, hIndex + 1); input.value = history[hIndex] || ""; }
    else if (e.key === "Tab" && !e.shiftKey && input.value.trim()) { // boşken Tab sayfada gezinmeye devam eder
      const hit = [...commandNames(), ...Object.keys(ALIASES)].find((c) => c.startsWith(input.value.trim().toLowerCase()));
      if (hit) { e.preventDefault(); input.value = hit; }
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
