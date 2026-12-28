/* Page interactions: decoding name, reveal-on-scroll, card light and tilt, cursor read-out, data portrait.
   Everything here is decoration layered on content that already works without JavaScript. */
(() => {
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const still = () => motion.matches;
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  // ── name decodes like a signal locking in ──
  const GLYPHS = "01<>/\\[]{}=+*#%$&@";
  document.querySelectorAll("[data-scramble]").forEach((el) => {
    const final = el.textContent;
    let timer = 0;
    const play = () => {
      if (still()) return;
      clearInterval(timer);
      let frame = 0;
      const total = 22;
      timer = setInterval(() => {
        el.textContent = [...final].map((ch, i) => {
          if (ch === " ") return " ";
          return frame / total > i / final.length + Math.random() * 0.15 ? ch
                 : GLYPHS[(Math.random() * GLYPHS.length) | 0];
        }).join("");
        if (++frame > total + 6) { el.textContent = final; clearInterval(timer); }
      }, 38);
    };
    play();
    el.closest("[data-scramble-host]")?.addEventListener("pointerenter", play);
  });

  // ── sections drift in as they enter the screen ──
  const items = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window && !still()) {
    const io = new IntersectionObserver((entries) => entries.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
    }), { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    items.forEach((el) => io.observe(el));
  } else {
    items.forEach((el) => el.classList.add("in"));
  }

  // ── project cards: light follows the cursor, slight tilt ──
  document.querySelectorAll(".card").forEach((card) => {
    card.addEventListener("pointermove", (e) => {
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      card.style.setProperty("--mx", `${x * 100}%`);
      card.style.setProperty("--my", `${y * 100}%`);
      if (finePointer && !still()) {
        card.style.setProperty("--rx", `${(0.5 - y) * 5}deg`);
        card.style.setProperty("--ry", `${(x - 0.5) * 6}deg`);
      }
    });
    card.addEventListener("pointerleave", () => {
      card.style.setProperty("--rx", "0deg"); card.style.setProperty("--ry", "0deg");
    });
  });

  // ── hero read-out: live cursor coordinates ──
  const readout = document.querySelector("[data-readout]");
  if (readout) {
    let pending = false, cx = 0.5, cy = 0.5;
    window.addEventListener("pointermove", (e) => {
      cx = e.clientX / window.innerWidth; cy = e.clientY / window.innerHeight;
      if (pending) return;
      pending = true;
      requestAnimationFrame(() => {
        readout.textContent = `X ${cx.toFixed(3)}  Y ${cy.toFixed(3)}`;
        pending = false;
      });
    }, { passive: true });
  }

  // ── data portrait: the photo drawn as coloured characters; hover or focus reveals the photo ──
  const box = document.querySelector(".portrait");
  const img = box && box.querySelector("img");
  const cvs = box && box.querySelector("canvas");
  function drawPortrait() {
    const size = box.clientWidth;
    if (!size || !img.naturalWidth) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cvs.width = size * dpr; cvs.height = size * dpr;
    const ctx = cvs.getContext("2d");
    const cell = Math.max(6, Math.round(size / 46));
    const cols = Math.ceil(size / cell), rows = Math.ceil(size / cell);
    const off = document.createElement("canvas"); off.width = cols; off.height = rows;
    const o = off.getContext("2d");
    const s = Math.min(img.naturalWidth, img.naturalHeight);           // centre-crop to a square
    o.drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, cols, rows);
    let px;
    try { px = o.getImageData(0, 0, cols, rows).data; } catch (e) { box.classList.add("plain"); return; }
    const ramp = " .:-=+*#%@01";
    const render = (jitter) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = "#07070b"; ctx.fillRect(0, 0, size, size);
      ctx.font = `600 ${cell * 1.05}px "JetBrains Mono", monospace`;
      ctx.textBaseline = "top";
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
        const i = (y * cols + x) * 4, r = px[i], g = px[i + 1], b = px[i + 2];
        const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
        let k = Math.min(ramp.length - 1, Math.floor(lum * ramp.length));
        if (jitter && Math.random() < 0.025) k = (k + 1 + ((Math.random() * 3) | 0)) % ramp.length;
        const boost = 1.35;                                             // a little more colour than the photo
        ctx.fillStyle = `rgb(${Math.min(255, r * boost)},${Math.min(255, g * boost * 0.92)},${Math.min(255, b * boost * 1.15)})`;
        ctx.fillText(ramp[k], x * cell, y * cell);
      }
    };
    render(false);
    portraitRender = render;
    if (!still() && !ticking) {
      ticking = true;
      let last = 0;
      const tick = (t) => {
        if (t - last > 140 && !box.matches(":hover, :focus-within") && isOnScreen(box)) { portraitRender(true); last = t; }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }
  }
  let ticking = false, portraitRender = null;
  function isOnScreen(el) {
    const r = el.getBoundingClientRect();
    return r.bottom > 0 && r.top < window.innerHeight;
  }
  if (box && img && cvs) {
    const go = () => (document.fonts ? document.fonts.ready : Promise.resolve()).then(drawPortrait);
    if (img.complete) go(); else img.addEventListener("load", go);
    let rt = 0;
    window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(drawPortrait, 200); });
  }

  // ── footer year ──
  document.querySelectorAll("[data-year]").forEach((el) => { el.textContent = new Date().getFullYear(); });
})();
