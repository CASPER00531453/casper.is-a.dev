import { L, lang, manifesto } from "./i18n.js";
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
  const go = (label, id) => { print(L(`Heading to ${label[0]}…`, `${label[1]} gidiliyor…`), "t-dim"); setTimeout(() => scrollTo(id), 350); };

  // [İngilizce ad, "… gidiliyor" öncesi Türkçe hali], hedef
  const PLACES = {
    lab: [["the lab", "Laboratuvara"], "#lab"], text: [["the text ghost", "Yazıdan hayalete"], "#ascii"], studio: [["Casper Technology", "Casper Technology'ye"], "#studio"],
    sensors: [["the sensors", "Sensörlere"], "#sensors"], corridor: [["the corridor", "Koridora"], "#corridor"], end: [["the end", "Sona"], "#final"],
  };
  const PLACE_TR = { lab: "laboratuvar", text: "yazı", studio: "stüdyo", sensors: "sensörler", corridor: "koridor", end: "son" };
  const FILES = {
    "manifesto.txt": () => type(manifesto(), "t-out", 10),
    "orionduck.glb": () => print(L("binary file: the OrionDuck model. See it in the lab.", "ikili dosya: OrionDuck modeli. Laboratuvarda görebilirsin.")),
  };
  const placeKey = (w) => (Object.hasOwn(PLACES, w) ? w : Object.keys(PLACE_TR).find((k) => PLACE_TR[k] === w));
  const listed = () => Object.keys(COMMANDS).filter((k) => COMMANDS[k].d);
  const shown = (k) => L(k, COMMANDS[k].tr || k);

  // d: [İngilizce açıklama, Türkçe açıklama] · tr: Türkçe komut adı (iki ad da her dilde çalışır)
  const COMMANDS = {
    help: {
      tr: "yardım", d: ["Show this list", "Bu listeyi gösterir"],
      run: () => print(L("Commands:\n", "Komutlar:\n") + listed().map((k) => `  ${shown(k).padEnd(12)} ${L(...COMMANDS[k].d)}`).join("\n")),
    },
    whoami: { tr: "kimim", d: ["Who I am", "Ben kimim"], run: () => print(L("Burak. Online I go by Casper. I spend my time on code, interfaces and robots.", "Burak. İnternette adım Casper. Kod, arayüz ve robotlarla uğraşıyorum.")) },
    about: {
      tr: "hakkımda", d: ["The longer version", "Biraz daha uzunu"],
      run: () => print(L(
        "I'm Burak. I spend my time on web interfaces, and I work on Casper Technology: Orion, OrionDuck, OrionGlasses, Casper AI and UMAY. Almost everything you see here is drawn live in your browser.",
        "Ben Burak. Web arayüzleriyle uğraşıyorum, Casper Technology üzerinde çalışıyorum: Orion, OrionDuck, OrionGlasses, Casper AI ve UMAY. Burada gördüklerinin neredeyse hepsi tarayıcında canlı çiziliyor.")),
    },
    projects: {
      tr: "projeler", d: ["What I work on", "Üzerinde çalıştıklarım"],
      run: () => print([
        ["Orion", "Turkish voice assistant", "Türkçe sesli asistan"], ["OrionDuck", "walking robot duck", "yürüyen robot ördek"],
        ["OrionGlasses", "smart glasses", "akıllı gözlük"], ["UMAY", "earthquake search and rescue", "deprem arama kurtarma"],
        ["Casper AI", "desktop AI assistant", "masaüstü yapay zeka asistanı"], ["Casper Software", "web and software projects", "web ve yazılım projeleri"],
        ["Kai", "Windows companion for Claude Code", "Claude Code için Windows yardımcısı"], ["Kai for Android", "Kai's remote control on the phone", "Kai'nin telefondaki kumandası"],
        ["Caspers", "Windows terminal for coding agents", "kodlama ajanları için Windows terminali"], ["Casper xCloud", "Windows app for Xbox Cloud Gaming", "Xbox Cloud Gaming için Windows uygulaması"],
      ].map(([n, en, tr]) => `  ${n.padEnd(16)} ${L(en, tr)}`).join("\n")),
    },
    manifesto: { d: ["What drives me", "Beni ne sürüklüyor"], run: () => type(manifesto(), "t-out", 10) },
    lab: { tr: "laboratuvar", d: ["Go to the live 3D lab", "Canlı 3D laboratuvara git"], run: () => go(...PLACES.lab) },
    text: { tr: "yazı", d: ["Go to the ghost made of text", "Yazıdan yapılmış hayalete git"], run: () => go(...PLACES.text) },
    studio: { tr: "stüdyo", d: ["Go to Casper Technology", "Casper Technology'ye git"], run: () => go(...PLACES.studio) },
    sensors: { tr: "sensörler", d: ["Go to the live graphs", "Canlı grafiklere git"], run: () => go(...PLACES.sensors) },
    corridor: { tr: "koridor", d: ["Walk the corridor", "Koridorda yürü"], run: () => go(...PLACES.corridor) },
    summon: { tr: "çağır", d: ["Scatter the ghost and pull it back", "Hayaleti dağıtıp geri toplar"], run: () => { summon(); print(L("The ghost scattered. It'll be back in a moment.", "Hayalet dağıldı. Birazdan geri gelir."), "t-dim"); } },
    date: { tr: "tarih", d: ["Your local date and time", "Yerel tarih ve saat"], run: () => print(new Date().toLocaleString(L("en-GB", "tr-TR"), { dateStyle: "full", timeStyle: "medium" })) },
    github: { d: ["My GitHub", "GitHub'ım"], run: () => printLink("github.com/CASPER00531453", config.github) },
    instagram: { d: ["My Instagram", "Instagram'ım"], run: () => printLink("@casper_bey8", config.instagram) },
    "atatürk": {
      d: ["Founder of the Republic of Türkiye", "Ulu Önder"],
      run: async () => {
        await type("Hayatta en hakiki mürşit ilimdir.", "t-out", 28);
        if (lang === "en") await type("The truest guide in life is science.", "t-dim", 14);
        await type("— Mustafa Kemal Atatürk", "t-out", 22);
      },
    },
    ls: { d: ["List files and places", "Dosyaları ve yerleri listeler"], run: () => print([...Object.keys(PLACES).map((k) => L(k, PLACE_TR[k]) + "/"), ...Object.keys(FILES)].join("   ")) },
    cat: {
      d: ["Read a file, e.g. cat manifesto.txt", "Dosya okur, örn. cat manifesto.txt"],
      run: (arg) => (Object.hasOwn(FILES, arg) ? FILES[arg]() : print(arg ? L(`cat: ${arg}: no such file`, `cat: ${arg}: böyle bir dosya yok`) : L("cat: which file?", "cat: hangi dosya?"), "t-err")),
    },
    cd: {
      d: ["Go to a place, e.g. cd lab", "Bir yere gider, örn. cd laboratuvar"],
      run: (arg) => {
        const raw = arg.replace(/\/$/, "");
        const key = placeKey(raw.toLowerCase()) || placeKey(raw.toLocaleLowerCase("tr-TR"));
        if (key) go(...PLACES[key]);
        else if (!raw || raw === "~" || raw === "..") go(["the top", "Başa"], 0);
        else print(L(`cd: ${arg}: no such place`, `cd: ${arg}: böyle bir yer yok`), "t-err");
      },
    },
    clear: { tr: "temizle", d: ["Clear the screen", "Ekranı temizler"], run: () => body.replaceChildren() },
    // listede görünmeyenler
    echo: { run: (arg) => print(arg) },
    sudo: { run: () => print(L("Only ghosts have root here.", "Burada kök yetkisi sadece hayaletlerde."), "t-err") },
  };
  const ALIASES = { ataturk: "atatürk", ascii: "text", yardim: "help", yazi: "text", cagir: "summon", hakkimda: "about", studyo: "studio", sensorler: "sensors" };
  for (const k in COMMANDS) if (COMMANDS[k].tr) ALIASES[COMMANDS[k].tr] = k;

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
    if (!cmd) return print(L(`command not found: ${word}. Type 'help' for the list.`, `komut bulunamadı: ${word}. Liste için 'yardım' yaz.`), "t-err");
    busy = true;
    try { await cmd.run(rest.join(" ")); }
    catch (err) { console.error(err); print(L("something went wrong", "bir şeyler ters gitti"), "t-err"); }
    finally { busy = false; }
  };

  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !busy) { run(input.value); input.value = ""; }
    else if (e.key === "ArrowUp") { e.preventDefault(); if (hIndex > 0) input.value = history[--hIndex] || ""; }
    else if (e.key === "ArrowDown") { e.preventDefault(); hIndex = Math.min(history.length, hIndex + 1); input.value = history[hIndex] || ""; }
    else if (e.key === "Tab" && !e.shiftKey && input.value.trim()) { // boşken Tab sayfada gezinmeye devam eder
      const hit = [...listed().map(shown), ...listed(), ...Object.keys(ALIASES)].find((c) => c.startsWith(input.value.trim().toLocaleLowerCase(L("en", "tr-TR"))));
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
    await type(L("Connection established.", "Bağlantı kuruldu."), "t-dim", 22);
    await type(L("Welcome. This is my console, type whatever you like.", "Hoş geldin. Burası benim konsolum, istediğini yaz."), "t-out", 18);
    await type(L("Start with 'help'. Tab completes commands.", "'yardım' yazarak başla. Sekme tuşu komutu tamamlar."), "t-dim", 14);
    busy = false;
  }, { threshold: 0.45 });
  io.observe(term);
}
