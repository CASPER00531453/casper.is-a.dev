import * as THREE from "three";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { createSmoke } from "./smoke.js";
import { createLab } from "./lab.js";
import { createAscii } from "./ascii.js";
import { initCursor } from "./cursor.js";
import { initTerminal } from "./terminal.js";
import { initSensors } from "./sensors.js";
import { createCorridor } from "./corridor.js";
import { L, lang, manifesto, collect, apply, setLang, onLang } from "./i18n.js";

/* =========================================================
   AYARLAR — kendi bilgilerini buraya yaz
   ========================================================= */
const CONFIG = {
  github: "https://github.com/CASPER00531453",
  instagram: "https://www.instagram.com/casper_bey8",
  githubUser: "CASPER00531453", // Sensörler'deki dil grafiği bu hesaptan çekilir
};

gsap.registerPlugin(ScrollTrigger);
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const isTouch = matchMedia("(hover: none)").matches;
const mobile = innerWidth < 700;

$$("[data-gh]").forEach((a) => { a.href = CONFIG.github; a.target = "_blank"; a.rel = "noopener"; });
$$("[data-ig]").forEach((a) => { a.href = CONFIG.instagram; a.target = "_blank"; a.rel = "noopener"; });
$("[data-term-body]")?.setAttribute("data-lenis-prevent", "");

/* ---------- Smooth scroll ---------- */
const lenis = new Lenis({ lerp: reduced ? 1 : 0.075, smoothWheel: !reduced });
lenis.on("scroll", ScrollTrigger.update);
gsap.ticker.add((t) => lenis.raf(t * 1000));
gsap.ticker.lagSmoothing(0);
lenis.stop();
window.__lenis = lenis; // tarayıcı konsolundan test için
const scrollTo = (target) => lenis.scrollTo(target, { duration: 1.8, easing: (x) => 1 - Math.pow(1 - x, 4) });
$$('a[href^="#"]').forEach((a) => a.addEventListener("click", (e) => {
  const id = a.getAttribute("href");
  e.preventDefault();
  scrollTo(id === "#top" ? 0 : id);
}));
$$("[data-top]").forEach((b) => b.addEventListener("click", () => scrollTo(0)));

initCursor();

/* =========================================================
   WebGL: tek bağlam, üç kullanıcı (duman, laboratuvar, ASCII)
   ========================================================= */
const canvas = $("#gl");
let renderer = null, smoke = null, lab = null, ascii = null, corridor = null;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.setClearColor(0x000000, 1);
  smoke = createSmoke(renderer, { mobile });
  lab = createLab(renderer);
  ascii = createAscii(renderer, $("[data-ascii]"));
  // final sahnesi: Atatürk'ün imzası parçacıklara işlenir
  smoke.buildSign();
} catch (err) {
  console.warn("WebGL başlatılamadı:", err);
  canvas.remove();
}

const sensors = initSensors({ githubUser: CONFIG.githubUser });

initTerminal({
  config: CONFIG,
  scrollTo,
  summon: () => smoke?.pulse(),
});

/* ---------- Bölüm başına sahne durumu ---------- */
const KEYS = { // m: 0 hayalet · 1 DNA · 2 küre · 3 halka · 4 Atatürk yazısı
  hero:      { m: 0, d: 0,    x: 0,     y: 0.26, s: 0.95, op: 1,   tun: 0 },
  manifesto: { m: 1, d: 0.04, x: 0.56,  y: 0,    s: 0.62, op: 1,   tun: 0 },
  terminal:  { m: 2, d: 0.12, x: -0.55, y: 0,    s: 0.7,  op: 0.9, tun: 0 },
  lab:       { m: 2, d: 0.9,  x: 0,     y: 0,    s: 1,    op: 0,   tun: 0 },
  ascii:     { m: 2, d: 0.9,  x: 0,     y: 0,    s: 1,    op: 0,   tun: 0 },
  studio:    { m: 2, d: 0.06, x: 0.8,   y: 0.05, s: 0.55, op: 0.8, tun: 0 },
  sensors:   { m: 3, d: 0.9,  x: 0,     y: 0,    s: 1,    op: 0,   tun: 0 },
  tunnel:    { m: 4, d: 1.3,  x: 0,     y: 0.36, s: 0.85, op: 0,   tun: 0 }, // koridor: toz imza şeklinde ama savrulmuş, görünmez
  final:     { m: 4, d: 0.02, x: 0,     y: 0.36, s: 0.85, op: 1,   tun: 0 },
};
if (mobile) {
  Object.assign(KEYS.manifesto, { x: 0, op: 0.35 });
  Object.assign(KEYS.terminal, { x: 0, op: 0.35 });
  Object.assign(KEYS.studio, { x: 0, op: 0.25 });
}
const keyed = $$("[data-key]");
const target = { ...KEYS.hero };
let tunnelP = 0;
const readTarget = () => {
  const mid = innerHeight / 2;
  const offs = keyed.map((el) => { const r = el.getBoundingClientRect(); return r.top + Math.min(r.height, innerHeight) / 2 - mid; });
  let a = 0, b = 0, s = 0;
  if (offs[0] > 0) a = b = 0;
  else if (offs[offs.length - 1] <= 0) a = b = keyed.length - 1;
  else for (let i = 0; i < offs.length - 1; i++) {
    // bölüm boyunca şekil sabit; geçiş sadece sıradaki bölüm ekrana girerken
    if (offs[i] <= 0 && offs[i + 1] > 0) { a = i; b = i + 1; s = THREE.MathUtils.smoothstep(1 - offs[b] / innerHeight, 0.05, 0.95); break; }
  }
  if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) { a = b = keyed.length - 1; }
  // imza koridorun içinde, kapı açılırken toplanmaya başlar
  if (keyed[a].dataset.key === "tunnel" && b !== a) s = THREE.MathUtils.smoothstep(tunnelP, 0.82, 0.9);
  const A = KEYS[keyed[a].dataset.key], B = KEYS[keyed[b].dataset.key];
  for (const k in target) target[k] = A[k] + (B[k] - A[k]) * s;
};

/* ---------- Girdi ---------- */
const input = { mx: 0, my: 0, tmx: 0, tmy: 0, mouseStr: 0, last: 0, scrollVel: 0, intro: reduced ? 0 : 1.3, tunnelTravel: 0 };
addEventListener("pointermove", (e) => {
  input.tmx = (e.clientX / innerWidth) * 2 - 1;
  input.tmy = -(e.clientY / innerHeight) * 2 + 1;
  input.last = performance.now();
}, { passive: true });

/* ---------- Görünürlük takibi ---------- */
const seen = { ascii: false };
new IntersectionObserver(([en]) => (seen.ascii = en.isIntersecting)).observe($(".ascii"));
const tunnelEl = $(".tunnel"), depthEl = $("[data-depth]");

/* ---------- Otomatik kalite: kare süresi uzarsa çözünürlüğü ve nokta sayısını düşürür ---------- */
const BASE_PR = renderer ? renderer.getPixelRatio() : 1;
const LEVELS = [1, 0.8, 0.65, 0.5];
let level = 0, slow = 0, seenFrames = 0;
const governor = (ms) => {
  if (!renderer || document.hidden || ms > 250 || ++seenFrames < 90) return; // ilk saniyeler sayılmaz
  slow += (ms - slow) * 0.04;
  if (slow > 21 && level < LEVELS.length - 1) {
    level++; slow = 14; seenFrames = 30;
    renderer.setPixelRatio(BASE_PR * LEVELS[level]);
    renderer.setSize(innerWidth, innerHeight, false);
    smoke.setQuality(LEVELS[level]);
  }
};

/* ---------- Ana döngü ---------- */
let last = performance.now();
gsap.ticker.add(() => {
  const now = performance.now();
  governor(now - last);
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  const t = now / 1000;

  input.mx += (input.tmx - input.mx) * 0.08;
  input.my += (input.tmy - input.my) * 0.08;
  const active = !isTouch && now - input.last < 1500;
  input.mouseStr += ((active ? 1 : 0) - input.mouseStr) * 0.04;
  const velPx = (lenis.velocity || 0) * 60;
  input.scrollVel += (Math.min(Math.abs(lenis.velocity || 0) / 60, 1) - input.scrollVel) * 0.06;

  // koridor: bölüm içindeki ilerleme ve görünürlük (girişte ve çıkışta yumuşak geçiş)
  const tr = tunnelEl.getBoundingClientRect();
  const tp = THREE.MathUtils.clamp(-tr.top / Math.max(1, tr.height - innerHeight), 0, 1);
  tunnelP = tp;
  const inView = tr.top < innerHeight && tr.bottom > 0;
  const cf = inView ? THREE.MathUtils.smootherstep(1 - tr.top / innerHeight, 0, 1) * (1 - THREE.MathUtils.smoothstep(tp, 0.88, 0.99)) : 0;

  if (renderer) {
    readTarget();
    smoke.setCorridor(corridor, cf);
    smoke.update(t, dt, target, input);
    if (seen.ascii) ascii.render(t, input.mx, input.my);
    if (corridor && cf > 0.01) {
      const room = corridor.update(tp, cf, t, input.mx, input.my);
      depthEl.textContent = String(room).padStart(2, "0");
    }
    if (smoke.active()) smoke.render();
    else { renderer.setRenderTarget(null); renderer.clear(); }
    lab.render(t, dt);
  }
  sensors.update(t, dt, velPx);
});

addEventListener("resize", () => {
  if (!renderer) return;
  renderer.setSize(innerWidth, innerHeight, false);
  smoke.resize();
  ascii.resize();
  corridor?.resize();
});

/* =========================================================
   Scroll anları
   ========================================================= */
// İlerleme çubuğu
gsap.to(".progress i", { scaleX: 1, ease: "none", scrollTrigger: { start: 0, end: "max", scrub: true } });

// Manifesto: kelimeler tek tek belirginleşiyor (dil değişince yeniden kurulur)
const split = $("[data-split]");
let manifestoTween = null;
const buildManifesto = () => {
  manifestoTween?.scrollTrigger?.kill();
  manifestoTween?.kill();
  split.innerHTML = manifesto().split(/\s+/).map((w) => `<span class="w">${w}</span>`).join(" ");
  if (reduced) return;
  manifestoTween = gsap.to($$(".w", split), {
    opacity: 1, y: 0, stagger: 0.1, ease: "none",
    scrollTrigger: { trigger: ".manifesto", start: "top top", end: "bottom bottom", scrub: 0.8 },
  });
};
buildManifesto();

// Laboratuvar: dikey scroll → yatay kayma (masaüstü)
const mm = gsap.matchMedia();
mm.add("(min-width: 701px)", () => {
  const track = $("[data-lab-track]");
  const dist = () => track.scrollWidth - innerWidth;
  gsap.to(track, {
    x: () => -dist(),
    ease: "none",
    scrollTrigger: { trigger: ".lab", start: "top top", end: () => "+=" + dist(), pin: true, scrub: 0.6, invalidateOnRefresh: true },
  });
});

// Bölüm başlıkları: satır maskesinden yukarı kayarak geliyor
$$(".sec-title").forEach((el) => {
  el.innerHTML = `<span style="display:block;overflow:hidden;padding-bottom:.04em"><span style="display:block">${el.innerHTML}</span></span>`;
  gsap.from(el.firstChild.firstChild, { yPercent: 105, duration: 1.2, ease: "expo.out", scrollTrigger: { trigger: el, start: "top 85%" } });
});

// Menüde aktif bölüm
["terminal", "lab", "ascii", "studio", "sensors"].forEach((id) => {
  const link = $(`.nav__links a[href="#${id}"]`);
  ScrollTrigger.create({ trigger: `#${id}`, start: "top 55%", end: "bottom 45%", onToggle: (st) => link?.classList.toggle("is-active", st.isActive) });
});

/* ---------- Dil ---------- */
collect();
const langBtn = $("[data-lang]");
onLang(() => {
  $$("[data-l]", langBtn).forEach((x) => x.classList.toggle("is-on", x.dataset.l === lang));
  langBtn.setAttribute("aria-label", L("Türkçeye geç", "Switch to English"));
  langBtn.lang = L("tr", "en");
  buildManifesto();
});
apply();

// Yazı uzunluğu değişince sayfa kayar; ekrandaki bölümün yeri korunur
const swapLang = () => {
  const sec = keyed.find((el) => { const r = el.getBoundingClientRect(); return r.top <= innerHeight / 2 && r.bottom > innerHeight / 2; });
  const before = sec?.getBoundingClientRect().top;
  setLang(lang === "tr" ? "en" : "tr");
  ScrollTrigger.refresh();
  lenis.resize();
  if (sec) lenis.scrollTo(scrollY + sec.getBoundingClientRect().top - before, { immediate: true, force: true });
};
let glitching = false;
langBtn.addEventListener("click", async () => {
  if (glitching) return;
  if (reduced) return swapLang();
  glitching = true;
  const root = document.documentElement;
  root.classList.add("is-glitching");
  try {
    if (document.startViewTransition) {
      const vt = document.startViewTransition(swapLang);
      vt.ready.catch(() => {}); // efekt iptal edilse de dil değişir
      await Promise.race([vt.finished, new Promise((r) => setTimeout(r, 1500))]);
    }
    else { swapLang(); await new Promise((r) => setTimeout(r, 620)); }
  } catch (err) { console.warn(err); }
  root.classList.remove("is-glitching");
  glitching = false;
});

/* ---------- Saat ---------- */
const clock = $("[data-clock]");
const tickClock = () => (clock.textContent = new Date().toLocaleTimeString(L("en-GB", "tr-TR")));
tickClock();
setInterval(tickClock, 1000);

/* =========================================================
   CASPER yazısı: harfler fareye göre esniyor
   ========================================================= */
const letters = $$(".wordmark span");
const lt = letters.map(() => ({ wd: 70, wg: 800 }));
let wmx = -9999, wmy = -9999;
addEventListener("pointermove", (e) => { wmx = e.clientX; wmy = e.clientY; }, { passive: true });
if (!reduced && !isTouch) {
  gsap.ticker.add(() => {
    const wm = letters[0].parentElement.getBoundingClientRect();
    if (wm.bottom < 0) return;
    const near = wmy > wm.top - 200 && wmy < wm.bottom + 120;
    const raw = letters.map((el) => {
      if (!near) return 1;
      const r = el.getBoundingClientRect();
      const d = Math.abs(wmx - (r.left + r.width / 2)) / (wm.width / 3);
      return 1 + 1.8 * Math.max(0, 1 - d) ** 2;
    });
    const mean = raw.reduce((x, y) => x + y, 0) / raw.length;
    letters.forEach((el, i) => {
      const k = raw[i] / mean;
      const tw = gsap.utils.clamp(50, 150, 70 * k), tg = gsap.utils.clamp(300, 900, 520 + 300 * (k - 0.6));
      if (Math.abs(tw - lt[i].wd) < 0.1 && Math.abs(tg - lt[i].wg) < 0.6) return; // değişmeyen harfe dokunma
      lt[i].wd += (gsap.utils.clamp(50, 150, 70 * k) - lt[i].wd) * 0.1;
      lt[i].wg += (gsap.utils.clamp(300, 900, 520 + 300 * (k - 0.6)) - lt[i].wg) * 0.1;
      el.style.fontVariationSettings = `"wdth" ${lt[i].wd.toFixed(1)}, "wght" ${lt[i].wg.toFixed(0)}`;
    });
  });
}

/* ---------- CASPER harfleri: arada bir rastgele bir harf başka bir yazı biçimine geçiyor ---------- */
const GLYPHS = {
  C: ["c", "𝐂", "𝗖", "ℂ", "Ⓒ", "𝓒", "𝒞", "ᴄ", "𝕮", "𝙲"],
  A: ["a", "𝐀", "𝗔", "𝔸", "Ⓐ", "𝓐", "𝒜", "ᴀ", "𝕬", "𝙰"],
  S: ["s", "𝐒", "𝗦", "𝕊", "Ⓢ", "𝓢", "𝒮", "ꜱ", "𝕾", "𝚂"],
  P: ["p", "𝐏", "𝗣", "ℙ", "Ⓟ", "𝓟", "𝒫", "ᴘ", "𝕻", "𝙿"],
  E: ["e", "𝐄", "𝗘", "𝔼", "Ⓔ", "𝓔", "ℰ", "ᴇ", "𝕰", "𝙴"],
  R: ["r", "𝐑", "𝗥", "ℝ", "Ⓡ", "𝓡", "ℛ", "ʀ", "𝕽", "𝚁"],
};
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const ALT_FONT = `"Cambria Math", "Segoe UI Symbol", "Noto Sans Math", "STIX Two Math", "Apple Symbols", serif`;
const mctx = document.createElement("canvas").getContext("2d");

// Asıl harfin span içindeki taban çizgisi ve mürekkep yüksekliği
const glyphBox = (el) => {
  const cs = getComputedStyle(el);
  const fs = parseFloat(cs.fontSize);
  const lh = parseFloat(cs.lineHeight) || fs * 0.78;
  mctx.font = `800 ${fs}px Anybody`;
  const m = mctx.measureText(el.dataset.base);
  const baseline = (lh - (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent)) / 2 + m.fontBoundingBoxAscent;
  return { fs, baseline, inkH: m.actualBoundingBoxAscent + m.actualBoundingBoxDescent };
};

// Yeni glifi kendi mürekkep kutusuna kırpıp asıl harfle aynı boya ölçekler, taban çizgisine oturtur
const drawGlyph = (cv, g, box, spanW) => {
  const S = Math.round(box.fs * 1.3 * Math.min(devicePixelRatio, 2));
  mctx.font = `${S}px ${ALT_FONT}`;
  const m = mctx.measureText(g);
  const pad = 2;
  const w = Math.ceil(m.actualBoundingBoxLeft + m.actualBoundingBoxRight) + pad * 2;
  const h = Math.ceil(m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) + pad * 2;
  cv.width = w; cv.height = h;
  const c = cv.getContext("2d");
  c.font = mctx.font;
  c.fillStyle = "#ededed";
  c.fillText(g, m.actualBoundingBoxLeft + pad, m.actualBoundingBoxAscent + pad);
  let scale = box.inkH / (h - pad * 2);
  if (w * scale > spanW * 1.35) scale = (spanW * 1.35) / w;
  cv.style.width = w * scale + "px";
  cv.style.height = h * scale + "px";
  cv.style.top = box.baseline - (h - pad) * scale + "px";
};

const morphLetter = (el) => {
  const base = el.dataset.base;
  const box = glyphBox(el);
  const cv = document.createElement("canvas");
  cv.className = "alt-glyph";
  cv.setAttribute("aria-hidden", "true");
  el.appendChild(cv);
  el.classList.add("is-alt");
  let n = 0;
  const steps = 3 + Math.floor(Math.random() * 4);
  const iv = setInterval(() => {
    drawGlyph(cv, pick(GLYPHS[base]), box, el.getBoundingClientRect().width);
    if (++n < steps) return;
    clearInterval(iv);
    setTimeout(() => { cv.remove(); el.classList.remove("is-alt"); }, 1400 + Math.random() * 2200);
  }, 70);
};
letters.forEach((el) => (el.dataset.base = el.textContent));
if (!reduced) {
  const schedule = () => setTimeout(() => {
    const free = letters.filter((el) => !el.classList.contains("is-alt"));
    if (free.length && letters[0].getBoundingClientRect().bottom > 0) morphLetter(pick(free));
    schedule();
  }, 900 + Math.random() * 1600);
  setTimeout(schedule, 4000);
}

/* =========================================================
   Açılış
   ========================================================= */
const counter = { v: 0 };
const countEl = $("[data-count]"), barEl = $(".loader__bar i");
const boot = gsap.timeline();
boot.to(counter, {
  v: 100, duration: reduced ? 0.2 : 2.4, ease: "power2.inOut",
  onUpdate: () => { countEl.textContent = String(Math.round(counter.v)).padStart(3, "0"); barEl.style.width = counter.v + "%"; },
});
await Promise.all([document.fonts.ready, new Promise((r) => boot.eventCallback("onComplete", r))]);
// koridor ekranlarındaki yazılar fontla çizildiği için fontlar hazır olunca kurulur
if (renderer) corridor = createCorridor();

document.body.classList.remove("is-loading");
lenis.start();
ScrollTrigger.refresh();
lenis.resize(); // yatay bölüm sayfayı uzattı, kaydırma sınırı güncellensin

const intro = gsap.timeline();
intro
  .to(".loader__count, .loader__note, .loader__bar", { yPercent: -40, opacity: 0, duration: 0.6, ease: "power2.in" })
  .to(".loader", { clipPath: "inset(0 0 100% 0)", duration: 1.1, ease: "expo.inOut" }, "-=0.1")
  .set(".loader", { display: "none" });
if (!reduced) {
  intro
    .to(input, { intro: 0, duration: 3.8, ease: "power2.out" }, 0.6)
    .from(letters, { yPercent: 90, opacity: 0, duration: 1.6, ease: "expo.out", stagger: 0.07 }, 1.2)
    .from(".hero__meta > *, .hero__corner, .nav", { opacity: 0, y: 12, duration: 1.2, ease: "power3.out", stagger: 0.08 }, 1.7);
}
