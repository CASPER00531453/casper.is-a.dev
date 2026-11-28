import { L, onLang } from "./i18n.js";
/* Sensör paneli: ziyaretçinin kendi verisiyle çalışan canlı grafikler.
   Hiçbir veri bir yere gönderilmiyor; hepsi bellekte. */
export function initSensors({ getSpectrum, githubUser }) {
  const section = document.querySelector("#sensors");
  const cv = (name) => document.querySelector(`[data-inst="${name}"]`);
  const val = (name) => document.querySelector(`[data-v="${name}"]`);
  const FG = "rgba(237,237,237,", GRID = "rgba(237,237,237,0.07)";

  const ctxs = {};
  const fit = () => {
    for (const name of ["heat", "scope", "fps", "radar", "spec", "clock", "gh"]) {
      const c = cv(name);
      if (!c) continue;
      const r = c.getBoundingClientRect();
      const dpr = Math.min(devicePixelRatio, 2);
      c.width = Math.max(1, r.width * dpr);
      c.height = Math.max(1, r.height * dpr);
      const ctx = c.getContext("2d");
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctxs[name] = { ctx, w: r.width, h: r.height };
    }
  };
  fit();
  addEventListener("resize", fit);

  const grid = ({ ctx, w, h }, step = 24) => {
    ctx.strokeStyle = GRID; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0.5; x < w; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
    for (let y = 0.5; y < h; y += step) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
    ctx.stroke();
  };

  /* ---- veri toplama ---- */
  const HX = 96, HY = 44;
  const heat = new Float32Array(HX * HY);
  let heatCount = 0;
  const clicks = [];
  addEventListener("pointermove", (e) => {
    const cx = Math.floor((e.clientX / innerWidth) * HX), cy = Math.floor((e.clientY / innerHeight) * HY);
    for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) {
      const X = cx + x, Y = cy + y;
      if (X < 0 || Y < 0 || X >= HX || Y >= HY) continue;
      heat[Y * HX + X] += Math.exp(-(x * x + y * y) / 2.2) * 0.06;
    }
    heatCount++;
  }, { passive: true });
  addEventListener("pointerdown", (e) => { clicks.push({ x: e.clientX / innerWidth, y: e.clientY / innerHeight, t: performance.now() }); if (clicks.length > 24) clicks.shift(); });

  const scope = new Float32Array(240);
  const fpsBuf = new Float32Array(160).fill(60);
  let fpsEma = 60;
  const start = performance.now();
  let visible = false;
  new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) fit(); }, { rootMargin: "100px" }).observe(section);

  /* ---- GitHub dilleri (isteğe bağlı) ---- */
  let langs = null, repoCount = 0;
  if (githubUser) {
    document.querySelector("[data-gh-panel]").hidden = false;
    fetch(`https://api.github.com/users/${encodeURIComponent(githubUser)}/repos?per_page=100`)
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((repos) => {
        const m = {};
        repoCount = repos.length;
        repos.forEach((r) => { if (r.language) m[r.language] = (m[r.language] || 0) + 1; });
        langs = Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 7);
        val("gh").textContent = `${repos.length} repo${L("s", "")}`;
        requestAnimationFrame(fit);
      })
      .catch(() => { val("gh").textContent = L("unavailable", "ulaşılamadı"); });
  }

  onLang(() => { // çizim sırasında yenilenmeyen etiketler
    if (langs) val("gh").textContent = `${repoCount} repo${L("s", "")}`;
    else if (githubUser) val("gh").textContent = L("loading", "yükleniyor");
  });
  let frame = 0;
  return {
    // her karede main.js'ten çağrılır
    update(t, dt, scrollVelPx) {
      // kayıtlar sürekli tutulur, çizim sadece görünürken
      scope.copyWithin(0, 1); scope[scope.length - 1] = scrollVelPx;
      const inst = dt > 0 ? Math.min(144, 1 / dt) : 60;
      fpsEma += (inst - fpsEma) * 0.08;
      fpsBuf.copyWithin(0, 1); fpsBuf[fpsBuf.length - 1] = fpsEma;
      for (let i = 0; i < heat.length; i++) heat[i] *= 0.9995;
      if (!visible) return;
      frame++;
      if (frame % 2) return; // çizim yarı hızda

      /* ısı haritası */
      if (ctxs.heat) {
        const { ctx, w, h } = ctxs.heat;
        ctx.clearRect(0, 0, w, h);
        const cw = w / HX, ch = h / HY;
        let max = 0.0001;
        for (let i = 0; i < heat.length; i++) if (heat[i] > max) max = heat[i];
        for (let y = 0; y < HY; y++) for (let x = 0; x < HX; x++) {
          const v = Math.min(1, heat[y * HX + x] / max);
          if (v < 0.02) { ctx.fillStyle = "rgba(237,237,237,0.04)"; ctx.fillRect(x * cw + cw / 2 - 0.5, y * ch + ch / 2 - 0.5, 1, 1); continue; }
          const s = Math.max(1, Math.min(cw, ch) * (0.25 + v * 0.75));
          ctx.fillStyle = FG + (0.15 + v * 0.85) + ")";
          ctx.fillRect(x * cw + (cw - s) / 2, y * ch + (ch - s) / 2, s, s);
        }
        val("heat").textContent = `${heatCount.toLocaleString(L("en-US", "tr-TR"))} ${L("points", "nokta")}`;
      }

      /* scroll osiloskobu */
      if (ctxs.scope) {
        const { ctx, w, h } = ctxs.scope;
        ctx.clearRect(0, 0, w, h); grid(ctxs.scope, 20);
        ctx.strokeStyle = FG + "0.25)"; ctx.beginPath(); ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2); ctx.stroke();
        ctx.strokeStyle = FG + "1)"; ctx.lineWidth = 1.5; ctx.shadowColor = "rgba(255,255,255,.6)"; ctx.shadowBlur = 8;
        ctx.beginPath();
        for (let i = 0; i < scope.length; i++) {
          const x = (i / (scope.length - 1)) * w;
          const v = Math.tanh(scope[i] / 1500);
          const y = h / 2 - v * (h / 2 - 8) + Math.sin(i * 0.9 + t * 20) * 0.6;
          i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.stroke(); ctx.shadowBlur = 0;
        val("scope").textContent = `${Math.round(Math.abs(scrollVelPx))} px/s`;
      }

      /* kare hızı */
      if (ctxs.fps) {
        const { ctx, w, h } = ctxs.fps;
        ctx.clearRect(0, 0, w, h); grid(ctxs.fps, 20);
        const yOf = (f) => h - 6 - (f / 144) * (h - 12);
        ctx.setLineDash([3, 4]); ctx.strokeStyle = FG + "0.3)";
        ctx.beginPath(); ctx.moveTo(0, yOf(60)); ctx.lineTo(w, yOf(60)); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = FG + "0.4)"; ctx.font = "10px 'Geist Mono'"; ctx.fillText("60", 4, yOf(60) - 4);
        const grad = ctx.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, FG + "0.35)"); grad.addColorStop(1, FG + "0)");
        ctx.beginPath(); ctx.moveTo(0, h);
        let avg = 0;
        for (let i = 0; i < fpsBuf.length; i++) { const x = (i / (fpsBuf.length - 1)) * w; ctx.lineTo(x, yOf(fpsBuf[i])); avg += fpsBuf[i]; }
        ctx.lineTo(w, h); ctx.closePath(); ctx.fillStyle = grad; ctx.fill();
        ctx.strokeStyle = FG + "1)"; ctx.lineWidth = 1.2; ctx.beginPath();
        for (let i = 0; i < fpsBuf.length; i++) { const x = (i / (fpsBuf.length - 1)) * w; i ? ctx.lineTo(x, yOf(fpsBuf[i])) : ctx.moveTo(x, yOf(fpsBuf[i])); }
        ctx.stroke();
        if (frame % 10 === 0) val("fps").textContent = `${Math.round(avg / fpsBuf.length)} fps`;
      }

      /* radar */
      if (ctxs.radar) {
        const { ctx, w, h } = ctxs.radar;
        ctx.clearRect(0, 0, w, h);
        const cx = w / 2, cy = h / 2, R = Math.min(w, h) / 2 - 8;
        ctx.strokeStyle = FG + "0.15)"; ctx.lineWidth = 1;
        for (let k = 1; k <= 4; k++) { ctx.beginPath(); ctx.arc(cx, cy, (R * k) / 4, 0, Math.PI * 2); ctx.stroke(); }
        ctx.beginPath(); ctx.moveTo(cx - R, cy); ctx.lineTo(cx + R, cy); ctx.moveTo(cx, cy - R); ctx.lineTo(cx, cy + R); ctx.stroke();
        const a = (t * 1.4) % (Math.PI * 2);
        const sweep = ctx.createConicGradient ? ctx.createConicGradient(a - 1.2, cx, cy) : null;
        if (sweep) {
          sweep.addColorStop(0, "rgba(237,237,237,0)"); sweep.addColorStop(1.2 / (Math.PI * 2), "rgba(237,237,237,0.28)"); sweep.addColorStop(1.2 / (Math.PI * 2) + 0.001, "rgba(237,237,237,0)");
          ctx.fillStyle = sweep; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
        }
        ctx.strokeStyle = FG + "0.9)"; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); ctx.stroke();
        const now = performance.now();
        clicks.forEach((c) => {
          const px = cx + (c.x * 2 - 1) * R * 0.92, py = cy + (c.y * 2 - 1) * R * 0.92;
          const age = (now - c.t) / 1000;
          const ang = Math.atan2(py - cy, px - cx);
          const since = ((a - ang) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
          const glow = Math.max(0.15, 1 - since / 2.5) * Math.max(0.2, 1 - age / 60);
          ctx.fillStyle = FG + glow + ")"; ctx.beginPath(); ctx.arc(px, py, 2.5 + glow * 2, 0, Math.PI * 2); ctx.fill();
        });
        val("radar").textContent = clicks.length ? `${clicks.length} ${L("clicks", "tıklama")}` : L("scanning", "tarıyor");
      }

      /* ses spektrumu */
      if (ctxs.spec) {
        const { ctx, w, h } = ctxs.spec;
        ctx.clearRect(0, 0, w, h); grid(ctxs.spec, 20);
        const data = getSpectrum();
        const N = 40, bw = w / N;
        for (let i = 0; i < N; i++) {
          const v = data ? data[Math.floor((i / N) * 90)] / 255 : 0.02 + Math.abs(Math.sin(i * 0.5 + t)) * 0.02;
          const bh = Math.max(1, v * (h - 6));
          ctx.fillStyle = FG + (0.35 + v * 0.65) + ")";
          ctx.fillRect(i * bw + 1, h - bh, bw - 2, bh);
        }
        val("spec").textContent = data ? "listening" : "silent";
      }

      /* oturum saati */
      if (ctxs.clock) {
        const { ctx, w, h } = ctxs.clock;
        ctx.clearRect(0, 0, w, h);
        const cx = w / 2, cy = h / 2, R = Math.min(w, h) / 2 - 10;
        const sec = (performance.now() - start) / 1000;
        for (let i = 0; i < 60; i++) {
          const a = (i / 60) * Math.PI * 2 - Math.PI / 2, long = i % 5 === 0;
          ctx.strokeStyle = FG + (i <= sec % 60 ? "0.9)" : "0.18)"); ctx.lineWidth = long ? 1.6 : 1;
          ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * (R - (long ? 9 : 5)), cy + Math.sin(a) * (R - (long ? 9 : 5))); ctx.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); ctx.stroke();
        }
        const now = new Date();
        ctx.fillStyle = FG + "1)"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.font = `500 ${Math.round(R * 0.36)}px 'Geist Mono'`;
        ctx.fillText(now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }), cx, cy - 4);
        ctx.font = "10px 'Geist Mono'"; ctx.fillStyle = FG + "0.5)";
        ctx.fillText(L("local time", "yerel saat"), cx, cy + R * 0.3);
        const mm = String(Math.floor(sec / 60)).padStart(2, "0"), ss = String(Math.floor(sec % 60)).padStart(2, "0");
        val("clock").textContent = `${mm}:${ss}`;
      }

      /* GitHub dilleri */
      if (ctxs.gh && langs) {
        const { ctx, w, h } = ctxs.gh;
        ctx.clearRect(0, 0, w, h);
        const total = langs.reduce((s, l) => s + l[1], 0);
        const rowH = Math.min(24, (h - 8) / langs.length);
        ctx.font = "12px 'Geist Mono'"; ctx.textBaseline = "middle";
        langs.forEach(([name, n], i) => {
          const y = 4 + i * rowH + rowH / 2;
          const bw = ((w - 170) * n) / langs[0][1];
          ctx.fillStyle = FG + "0.8)"; ctx.textAlign = "left"; ctx.fillText(name, 0, y);
          ctx.fillStyle = FG + (0.25 + 0.6 * (n / langs[0][1])) + ")"; ctx.fillRect(120, y - rowH * 0.3, Math.max(2, bw), rowH * 0.6);
          ctx.fillStyle = FG + "0.6)"; ctx.textAlign = "right"; ctx.fillText(`%${Math.round((n / total) * 100)}`, w, y);
        });
      }
    },
  };
}
