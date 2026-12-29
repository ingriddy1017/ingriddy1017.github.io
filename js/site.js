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
    const ramp = " .:-=+*#%@";                                         // denser glyph = brighter pixel
    const render = (jitter) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = "#121929"; ctx.fillRect(0, 0, size, size);
      ctx.font = `600 ${cell * 1.08}px "Archivo", Arial, sans-serif`;
      ctx.textBaseline = "top";
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
        const i = (y * cols + x) * 4, r = px[i], g = px[i + 1], b = px[i + 2];
        const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
        let k = Math.min(ramp.length - 1, Math.floor(lum * 1.1 * ramp.length));
        if (jitter && Math.random() < 0.025) k = Math.min(ramp.length - 1, k + 1 + ((Math.random() * 2) | 0));
        if (k <= 0) continue;
        // washed-out duotone: ice blue in cool areas, soft peach where the photo runs warm
        const warm = Math.max(0, Math.min(1, ((r - b) / 255) * 2.4));
        const cr = 150 + (232 - 150) * warm, cg = 184 + (176 - 184) * warm, cb = 228 + (146 - 228) * warm;
        ctx.fillStyle = `rgb(${cr | 0},${cg | 0},${cb | 0})`;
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

  // ── paper chapters: a warm heat-map glow follows the pointer ──
  if (!still()) document.querySelectorAll("[data-warm]").forEach((sec) => {
    let raf = 0, ex = 0, ey = 0;
    sec.addEventListener("pointermove", (e) => {
      ex = e.clientX; ey = e.clientY;
      if (raf) return;
      raf = requestAnimationFrame(() => {
        const r = sec.getBoundingClientRect();
        sec.style.setProperty("--px", `${ex}px`);              // the glow layer spans the full viewport width
        sec.style.setProperty("--py", `${ey - r.top}px`);
        sec.classList.add("warm"); raf = 0;
      });
    }, { passive: true });
    sec.addEventListener("pointerleave", () => sec.classList.remove("warm"));
  });

  // ── connect photo: tiles drift with the pointer; the tile under it (or a tapped tile) shows the original colours ──
  const mosaic = document.querySelector(".mosaic");
  if (mosaic) {
    const tiles = [...mosaic.querySelectorAll(".tile")];
    const MAX = 7;                                              // px of drift at most, so the picture stays intact
    const tag = mosaic.querySelector(".tag");
    if (tag) tag.textContent = finePointer ? "Hover to peek, click a tile to develop" : "Tap a tile to develop";   // touch screens cannot hover
    let raf = 0, mx = 0, my = 0, hold = -1;                     // hold: tile just clicked, kept un-inverted until the pointer leaves it
    const sync = () => mosaic.setAttribute("aria-pressed", String(tiles.every((t) => t.classList.contains("dev"))));
    const reset = () => { tiles.forEach((t) => t.classList.remove("dev")); sync(); };   // every visit starts in glitch mode
    const settle = () => { hold = -1; tiles.forEach((t) => { t.style.removeProperty("--dx"); t.style.removeProperty("--dy"); t.classList.remove("lit"); }); };
    const update = () => {
      raf = 0;
      const r = mosaic.getBoundingClientRect();
      const px = (mx - r.left) / r.width, py = (my - r.top) / r.height;          // 0..1 across the photo
      tiles.forEach((t, i) => {
        const c = i % 3, rw = Math.floor(i / 3);
        const dx = c - px * 3 + 0.5, dy = rw - py * 3 + 0.5;                      // tile centre minus pointer, in tiles
        const d = Math.hypot(dx, dy) || 1;
        const push = motion.matches ? 0 : MAX * Math.min(1, 1.2 / d) * 0.8;      // nearby tiles part a little more
        t.style.setProperty("--dx", `${(dx / d) * push}px`);
        t.style.setProperty("--dy", `${(dy / d) * push}px`);
        const over = Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5;
        if (!over && hold === i) hold = -1;
        t.classList.toggle("lit", over && hold !== i);
      });
    };
    mosaic.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse" && e.pointerType !== "pen") return;
      mx = e.clientX; my = e.clientY;
      if (!raf) raf = requestAnimationFrame(update);
    }, { passive: true });
    mosaic.addEventListener("pointerleave", settle);
    mosaic.addEventListener("click", (e) => {                   // click or tap a tile: switch that tile and keep it there
      const t = e.target.closest(".tile");
      if (!t) return;
      const i = tiles.indexOf(t);
      if (t.classList.contains("lit")) { hold = i; t.classList.remove("lit"); }
      t.classList.toggle("dev");
      sync();
    });
    mosaic.addEventListener("keydown", (e) => {                 // keyboard: switch the whole photo at once
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      const on = !tiles.every((t) => t.classList.contains("dev"));
      tiles.forEach((t) => t.classList.toggle("dev", on));
      sync();
    });
    reset();
    window.addEventListener("pageshow", (e) => { if (e.persisted) { settle(); reset(); } });
  }

  // ── footer year ──
  document.querySelectorAll("[data-year]").forEach((el) => { el.textContent = new Date().getFullYear(); });
})();
