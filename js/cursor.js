/* Özel imleç: nokta fareyle aynı karede, halka hafif gecikmeyle takip eder.
   Tween yok: her şey tek bir rAF içinde, doğrudan transform ile. */
export function initCursor({ onHover } = {}) {
  if (matchMedia("(hover: none)").matches) return;
  const root = document.querySelector(".cursor");
  const dot = root.querySelector(".cursor__dot");
  const ring = root.querySelector(".cursor__ring");
  const label = root.querySelector(".cursor__label");

  let x = -100, y = -100, rx = -100, ry = -100, moved = false;
  addEventListener("pointermove", (e) => {
    x = e.clientX; y = e.clientY;
    // nokta beklemeden hemen yerine gider
    dot.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    if (!moved) { rx = x; ry = y; moved = true; }
  }, { passive: true });

  // kare hızından bağımsız takip: 30 fps'te de 144 fps'te de aynı hızda yetişir
  let last = performance.now();
  const loop = (now) => {
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    const k = 1 - Math.exp(-dt * 42);
    rx += (x - rx) * k;
    ry += (y - ry) * k;
    ring.style.transform = `translate3d(${rx}px, ${ry}px, 0)`;
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);

  addEventListener("pointerdown", () => root.classList.add("is-down"));
  addEventListener("pointerup", () => root.classList.remove("is-down"));
  document.addEventListener("mouseleave", () => (root.style.opacity = "0"));
  document.addEventListener("mouseenter", () => (root.style.opacity = "1"));

  let current = null;
  document.addEventListener("pointerover", (e) => {
    const el = e.target.closest("a, button, [data-cursor]");
    if (el === current) return;
    current = el;
    root.classList.toggle("is-quiet", Boolean(el?.matches("[data-lang]")));
    if (el) {
      label.textContent = el.dataset.cursor || "";
      root.classList.add("is-hover");
      onHover?.();
    } else {
      root.classList.remove("is-hover");
    }
  });
}
