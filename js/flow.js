/* Interactive "broken gradient" background.
   A domain-warped noise field is coloured with a palette that runs from deep navy through electric blue, violet,
   magenta and ember to yellow. Pointer and touch movement is written into a small, slowly fading velocity texture
   (a cheap fluid trail); the gradient is pushed along that velocity and heats up where it was stirred.
   Respects prefers-reduced-motion (a single still frame), pauses when the tab is hidden, and falls back to a CSS
   gradient when WebGL is unavailable. */
(() => {
  const canvas = document.getElementById("flow");
  if (!canvas) return;
  const root = document.documentElement;
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const gl = canvas.getContext("webgl", { antialias: false, alpha: false, depth: false, stencil: false,
                                          powerPreference: "high-performance" });
  if (!gl) { root.classList.add("no-webgl"); return; }

  const VERT = `
    attribute vec2 aPos; varying vec2 vUv;
    void main() { vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;

  // Trail: self-advecting velocity (rg, 0.5 = still) plus "heat" (b), fading every frame.
  const TRAIL = `
    precision highp float;
    varying vec2 vUv;
    uniform sampler2D uPrev;
    uniform vec2 uPoint, uDelta;
    uniform float uForce, uRadius, uAspect;
    void main() {
      vec2 vel = texture2D(uPrev, vUv).rg * 2.0 - 1.0;
      vec4 adv = texture2D(uPrev, vUv - vel * 0.010);
      vec2 v = adv.rg * 2.0 - 1.0;
      float heat = adv.b;
      v = v * 0.975 - sign(v) * min(abs(v), vec2(0.004));     // fade, and snap tiny values to rest
      heat = max(heat * 0.985 - 0.004, 0.0);
      vec2 d = vUv - uPoint; d.x *= uAspect;
      float g = exp(-dot(d, d) / uRadius) * uForce;
      v = clamp(v + uDelta * g, -1.0, 1.0);
      heat = min(heat + g * 0.55, 1.0);
      gl_FragColor = vec4(v * 0.5 + 0.5, heat, 1.0);
    }`;

  const MAIN = `
    precision highp float;
    varying vec2 vUv;
    uniform sampler2D uTrail;
    uniform float uTime, uScroll;
    uniform vec2 uRes;

    vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
    vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
    vec3 permute(vec3 x) { return mod289(((x * 34.0) + 1.0) * x); }
    float snoise(vec2 v) {                       // 2D simplex noise (Ashima Arts, MIT)
      const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
      vec2 i = floor(v + dot(v, C.yy));
      vec2 x0 = v - i + dot(i, C.xx);
      vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
      vec4 x12 = x0.xyxy + C.xxzz; x12.xy -= i1;
      i = mod289(i);
      vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
      vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
      m = m * m; m = m * m;
      vec3 x = 2.0 * fract(p * C.www) - 1.0;
      vec3 h = abs(x) - 0.5;
      vec3 ox = floor(x + 0.5);
      vec3 a0 = x - ox;
      m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
      vec3 g;
      g.x = a0.x * x0.x + h.x * x0.y;
      g.yz = a0.yz * x12.xz + h.yz * x12.yw;
      return 130.0 * dot(m, g);
    }
    float fbm(vec2 p) {
      float s = 0.0, a = 0.5;
      for (int i = 0; i < 3; i++) { s += a * snoise(p); p = p * 1.87 + vec2(1.7, 9.2); a *= 0.42; }
      return s;
    }
    vec3 palette(float t) {                      // ink, indigo, dusty cobalt, lavender, mauve, coral, peach, pale ice
      t = clamp(t, 0.0, 1.0);
      vec3 c = mix(vec3(0.03, 0.03, 0.05), vec3(0.11, 0.13, 0.25), smoothstep(0.00, 0.20, t));
      c = mix(c, vec3(0.24, 0.35, 0.62), smoothstep(0.18, 0.34, t));
      c = mix(c, vec3(0.56, 0.53, 0.81), smoothstep(0.32, 0.48, t));
      c = mix(c, vec3(0.69, 0.40, 0.60), smoothstep(0.46, 0.60, t));
      c = mix(c, vec3(0.87, 0.54, 0.50), smoothstep(0.58, 0.72, t));
      c = mix(c, vec3(0.94, 0.72, 0.57), smoothstep(0.70, 0.84, t));
      c = mix(c, vec3(0.91, 0.90, 0.95), smoothstep(0.82, 0.98, t));
      return c;
    }
    void main() {
      vec4 tr = texture2D(uTrail, vUv);
      vec2 vel = tr.rg * 2.0 - 1.0;
      float heat = tr.b;
      vec2 p = vUv; p.x *= uRes.x / uRes.y;
      p -= vel * 0.22;                           // the gradient is dragged along the stroke
      float t = uTime * 0.04;
      vec2 q = vec2(fbm(p * 0.55 + vec2(0.0, t)), fbm(p * 0.55 + vec2(5.2, 1.3) - t));
      vec2 r = vec2(fbm(p * 0.7 + 1.5 * q + vec2(1.7, 9.2) + 0.6 * t),
                    fbm(p * 0.7 + 1.5 * q + vec2(8.3, 2.8) - 0.5 * t));
      float n = fbm(p * 0.6 + 1.6 * r);
      float k = 0.34 + 0.75 * n + 0.18 * length(q) + heat * 0.38 + uScroll * 0.10;
      vec3 col = palette(k);
      col *= 0.45 + 0.55 * smoothstep(-0.5, 0.6, r.x + n);   // deep shadows between the flows
      col += palette(k + 0.3) * heat * 0.22;                 // stirred areas glow
      float vig = smoothstep(1.25, 0.25, length((vUv - 0.5) * vec2(1.1, 1.3)));
      col *= mix(0.45, 0.92, vig);
      gl_FragColor = vec4(col, 1.0);
    }`;

  function shader(type, src) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  function program(frag) {
    const p = gl.createProgram();
    gl.attachShader(p, shader(gl.VERTEX_SHADER, VERT)); gl.attachShader(p, shader(gl.FRAGMENT_SHADER, frag));
    gl.bindAttribLocation(p, 0, "aPos"); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(p, i).name; u[name] = gl.getUniformLocation(p, name); }
    return { p, u };
  }
  let trailProg, mainProg;
  try { trailProg = program(TRAIL); mainProg = program(MAIN); }
  catch (e) { root.classList.add("no-webgl"); return; }

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  function target(w, h) {
    const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const still = new Uint8Array(w * h * 4);
    for (let i = 0; i < still.length; i += 4) { still[i] = 128; still[i + 1] = 128; still[i + 3] = 255; }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, still);
    const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { tex, fb, w, h };
  }

  let W = 0, H = 0, trails = null, aspect = 1;
  function resize() {
    const scale = Math.min(window.devicePixelRatio || 1, 1.5) * 0.55;   // a soft field; no need for full resolution
    W = Math.max(2, Math.round(window.innerWidth * scale));
    H = Math.max(2, Math.round(window.innerHeight * scale));
    canvas.width = W; canvas.height = H; aspect = W / H;
    const tw = 200, th = Math.max(2, Math.round(200 / aspect));
    if (!trails || trails[0].h !== th) trails = [target(tw, th), target(tw, th)];
  }
  resize();

  // ── input ──
  const ptr = { x: 0.5, y: 0.5, px: 0.5, py: 0.5, moved: false, last: -1e9 };
  function move(cx, cy) {
    ptr.x = cx / window.innerWidth; ptr.y = 1 - cy / window.innerHeight;
    if (!ptr.moved) { ptr.px = ptr.x; ptr.py = ptr.y; }
    ptr.moved = true; ptr.last = performance.now();
  }
  window.addEventListener("pointermove", (e) => move(e.clientX, e.clientY), { passive: true });
  window.addEventListener("touchmove", (e) => { const t = e.touches[0]; if (t) move(t.clientX, t.clientY); },
                          { passive: true });
  window.addEventListener("pointerdown", (e) => { move(e.clientX, e.clientY); ptr.px = ptr.x; ptr.py = ptr.y; },
                          { passive: true });

  let scroll = 0;
  window.addEventListener("scroll", () => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    scroll = max > 0 ? window.scrollY / max : 0;
  }, { passive: true });

  // ── render ──
  let cur = 0, raf = 0, start = performance.now(), ghostT = Math.random() * 100;
  function step(now) {
    const time = (now - start) / 1000;
    let x = ptr.x, y = ptr.y, dx = 0, dy = 0, force = 0;
    if (ptr.moved && now - ptr.last < 120) {
      dx = (ptr.x - ptr.px) * 9; dy = (ptr.y - ptr.py) * 9;
      force = Math.min(1, Math.hypot(dx, dy) * 6);
    } else if (now - ptr.last > 3500) {          // idle: a slow invisible hand keeps the colour moving
      ghostT += 0.006;
      const gx = 0.5 + 0.34 * Math.sin(ghostT * 1.3), gy = 0.5 + 0.30 * Math.sin(ghostT * 0.9 + 1.4);
      dx = (gx - ptr.gx || 0) * 9; dy = (gy - ptr.gy || 0) * 9;
      x = gx; y = gy; ptr.gx = gx; ptr.gy = gy; force = 0.55;
    }
    ptr.px = ptr.x; ptr.py = ptr.y;
    dx = Math.max(-1, Math.min(1, dx)); dy = Math.max(-1, Math.min(1, dy));

    const a = trails[cur], b = trails[1 - cur];
    gl.useProgram(trailProg.p);
    gl.bindFramebuffer(gl.FRAMEBUFFER, b.fb); gl.viewport(0, 0, b.w, b.h);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, a.tex);
    gl.uniform1i(trailProg.u.uPrev, 0);
    gl.uniform2f(trailProg.u.uPoint, x, y); gl.uniform2f(trailProg.u.uDelta, dx, dy);
    gl.uniform1f(trailProg.u.uForce, force); gl.uniform1f(trailProg.u.uRadius, 0.0045);
    gl.uniform1f(trailProg.u.uAspect, aspect);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    cur = 1 - cur;

    gl.useProgram(mainProg.p);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H);
    gl.bindTexture(gl.TEXTURE_2D, trails[cur].tex);
    gl.uniform1i(mainProg.u.uTrail, 0);
    gl.uniform1f(mainProg.u.uTime, time); gl.uniform1f(mainProg.u.uScroll, scroll);
    gl.uniform2f(mainProg.u.uRes, W, H);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function loop(now) { step(now); raf = requestAnimationFrame(loop); }
  function still() { cancelAnimationFrame(raf); raf = 0; step(start + 12000); }
  function run() {
    cancelAnimationFrame(raf);
    if (motion.matches) still(); else raf = requestAnimationFrame(loop);
  }

  window.addEventListener("resize", () => { resize(); if (motion.matches) still(); });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else run();
  });
  motion.addEventListener("change", run);
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); cancelAnimationFrame(raf);
                                                      root.classList.add("no-webgl"); });
  root.classList.add("flow-on");
  run();
})();
