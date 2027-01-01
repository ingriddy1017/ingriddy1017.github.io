/* Theme-song player: four tracks on a loop, volume, mute, and a small live amplitude spectrum.
   Browsers block sound until a visitor interacts, so if autoplay is refused the music starts on the first click or key press. */
(() => {
  const root = document.querySelector(".player");
  if (!root) return;
  const TRACKS = [1, 2, 3, 4].map((n) => `assets/audio/Beat%20%23${n}.mp3`);      // files are named "Beat #1.mp3" and so on
  const $ = (name) => root.querySelector(`[data-${name}]`);
  const playBtn = $("play"), nextBtn = $("next"), muteBtn = $("mute"), slider = $("volume"), trackNo = $("track"), cvs = $("spectrum");
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");

  // remembered between visits; storage can be unavailable in private windows
  const load = (k, d) => { try { return localStorage.getItem(`player-${k}`) ?? d; } catch (e) { return d; } };
  const save = (k, v) => { try { localStorage.setItem(`player-${k}`, v); } catch (e) { /* not essential */ } };

  const audio = new Audio();
  audio.preload = "none";
  let index = 0, failures = 0;
  let volume = Math.min(100, Math.max(0, Number(load("volume", 35)) || 0));
  let muted = load("muted", "0") === "1";
  let ctx = null, analyser = null, gain = null, bins = null;

  const level = () => (muted ? 0 : (volume / 100) ** 2);        // squared, so the slider sounds even to the ear
  function applyVolume() {
    if (gain) gain.gain.setTargetAtTime(level(), ctx.currentTime, 0.02);
    else audio.volume = level();
    slider.value = volume;
    slider.style.setProperty("--fill", `${volume}%`);
    slider.setAttribute("aria-valuetext", `${volume}%${muted ? ", muted" : ""}`);
    muteBtn.textContent = muted ? "Unmute" : "Mute";
  }

  // the analyser sits before the gain, so the bars show the music itself whatever the volume
  function connect() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (ctx || !AC || location.protocol === "file:") return;    // browsers silence file:// audio routed this way
    ctx = new AC();
    analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.8;
    bins = new Uint8Array(analyser.frequencyBinCount);
    gain = ctx.createGain();
    gain.gain.value = level();
    audio.volume = 1;
    ctx.createMediaElementSource(audio).connect(analyser).connect(gain).connect(ctx.destination);
  }

  function setTrack(i) {
    index = i % TRACKS.length;
    audio.src = TRACKS[index];
    trackNo.textContent = `${index + 1}/${TRACKS.length}`;
  }
  async function start() {
    await audio.play();                                         // rejects when the browser blocks autoplay
    connect();
    if (ctx && ctx.state !== "running") ctx.resume();
  }

  // ── start on arrival, or on the first interaction ──
  const GESTURES = ["click", "keydown"];
  const disarm = () => GESTURES.forEach((g) => document.removeEventListener(g, onGesture, true));
  function onGesture(e) {
    if (root.contains(e.target)) return;                        // the player's own controls speak for themselves
    start().then(disarm, () => {});
  }
  const arm = () => GESTURES.forEach((g) => document.addEventListener(g, onGesture, true));

  playBtn.addEventListener("click", () => {
    disarm();
    if (audio.paused) { save("paused", "0"); start().catch(() => {}); }
    else { save("paused", "1"); audio.pause(); }
  });
  nextBtn.addEventListener("click", () => { disarm(); save("paused", "0"); setTrack(index + 1); start().catch(() => {}); });
  muteBtn.addEventListener("click", () => {
    muted = !muted;
    if (!muted && volume === 0) volume = 35;
    save("muted", muted ? "1" : "0"); save("volume", volume); applyVolume();
  });
  slider.addEventListener("input", () => {
    volume = Number(slider.value); muted = false;
    save("muted", "0"); save("volume", volume); applyVolume();
  });

  audio.addEventListener("ended", () => { setTrack(index + 1); start().catch(() => {}); });      // 1, 2, 3, 4, 1 …
  audio.addEventListener("error", () => { if (++failures < TRACKS.length) { setTrack(index + 1); start().catch(() => {}); } });
  audio.addEventListener("playing", () => { failures = 0; playBtn.textContent = "Pause"; animate(); });
  audio.addEventListener("pause", () => { playBtn.textContent = "Play"; });

  // ── amplitude spectrum: low notes left, high notes right, in the site's iridescent colours ──
  const g2d = cvs.getContext("2d");
  const BARS = 32, heights = new Float32Array(BARS);
  const STOPS = [[0, "#c9dcf2"], [.35, "#b9a9ee"], [.7, "#eeb4c4"], [1, "#f2caa0"]];
  let raf = 0;
  function draw() {
    const w = cvs.clientWidth, h = cvs.clientHeight, dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (!w) return;
    if (cvs.width !== Math.round(w * dpr)) { cvs.width = Math.round(w * dpr); cvs.height = Math.round(h * dpr); }
    g2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    g2d.clearRect(0, 0, w, h);
    const fill = g2d.createLinearGradient(0, 0, w, 0);
    STOPS.forEach(([at, c]) => fill.addColorStop(at, c));
    g2d.fillStyle = fill;
    const step = w / BARS;
    for (let i = 0; i < BARS; i++) {
      const bar = Math.max(2, heights[i] * h);
      g2d.fillRect(i * step, h - bar, step - 2, bar);
    }
  }
  function measure() {
    const live = analyser && !audio.paused;
    if (live) analyser.getByteFrequencyData(bins);
    const hz = live ? ctx.sampleRate / analyser.fftSize : 1;
    let moving = false;
    for (let i = 0; i < BARS; i++) {
      let peak = 0;
      if (live) {                                               // log-spaced bands from 40 Hz to 14 kHz
        const from = Math.floor((40 * 350 ** (i / BARS)) / hz), to = Math.max(from + 1, Math.ceil((40 * 350 ** ((i + 1) / BARS)) / hz));
        for (let b = from; b < to && b < bins.length; b++) peak = Math.max(peak, bins[b]);
      }
      const target = (peak / 255) ** 1.6;
      heights[i] = Math.max(target, heights[i] * 0.88);         // fall back gently
      if (heights[i] > 0.01) moving = true;
    }
    return moving;
  }
  function animate() {
    if (raf || reduced.matches) return;
    const tick = () => {
      const moving = measure();
      draw();
      raf = !audio.paused || moving ? requestAnimationFrame(tick) : 0;
    };
    raf = requestAnimationFrame(tick);
  }
  window.addEventListener("resize", draw);

  root.hidden = false;
  setTrack(0);
  applyVolume();
  draw();
  if (load("paused", "0") !== "1") start().catch(arm);
})();
