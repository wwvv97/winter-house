/* Snow, confetti and music. Exposes window.Effects. */
(function () {
  "use strict";

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const DPR = Math.min(window.devicePixelRatio || 1, 2);

  function fitCanvas(canvas) {
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = Math.round(w * DPR);
    canvas.height = Math.round(h * DPR);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    return { ctx, w, h };
  }

  /* ---------- falling snow ---------- */

  function startSnow(canvas) {
    let { ctx, w, h } = fitCanvas(canvas);
    const count = reducedMotion ? 0 : Math.min(110, Math.round((w * h) / 9000));
    const flakes = Array.from({ length: count }, () => newFlake(true));

    function newFlake(anywhere) {
      return {
        x: Math.random() * w,
        y: anywhere ? Math.random() * h : -10,
        r: 0.8 + Math.random() * 2.6,
        speed: 0.3 + Math.random() * 0.9,
        drift: Math.random() * Math.PI * 2,
        alpha: 0.35 + Math.random() * 0.6,
      };
    }

    window.addEventListener("resize", () => ({ ctx, w, h } = fitCanvas(canvas)));

    function tick() {
      if (!document.hidden) {
        ctx.clearRect(0, 0, w, h);
        for (const f of flakes) {
          f.drift += 0.01;
          f.y += f.speed;
          f.x += Math.sin(f.drift) * 0.4;
          if (f.y > h + 5) Object.assign(f, newFlake(false));
          ctx.globalAlpha = f.alpha;
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
          ctx.fillStyle = "#fff";
          ctx.fill();
        }
      }
      requestAnimationFrame(tick);
    }
    if (count) requestAnimationFrame(tick);
  }

  /* ---------- confetti ---------- */

  const confettiCanvas = document.getElementById("confetti");
  let confettiCtx = null;
  let size = { w: 0, h: 0 };
  let pieces = [];
  let running = false;
  const COLORS = ["#b3202a", "#1f6b3a", "#f0c75e", "#ffffff", "#e36b7a"];

  function heart(ctx, s) {
    ctx.beginPath();
    ctx.moveTo(0, s * 0.3);
    ctx.bezierCurveTo(-s, -s * 0.4, -s * 0.4, -s, 0, -s * 0.45);
    ctx.bezierCurveTo(s * 0.4, -s, s, -s * 0.4, 0, s * 0.3);
    ctx.fill();
  }

  /** Burst of confetti from (x, y) in viewport pixels. opts.hearts adds hearts. */
  function confetti(x, y, opts = {}) {
    if (reducedMotion) return;
    if (!confettiCtx) {
      ({ ctx: confettiCtx, ...size } = fitCanvas(confettiCanvas));
    }
    const n = opts.count || 90;
    for (let i = 0; i < n; i++) {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.2;
      const speed = 5 + Math.random() * 9;
      pieces.push({
        x: x ?? size.w / 2,
        y: y ?? size.h / 2,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.3,
        size: 5 + Math.random() * 6,
        color: COLORS[i % COLORS.length],
        shape: opts.hearts && i % 3 === 0 ? "heart" : i % 2 ? "rect" : "circle",
        life: 0,
      });
    }
    if (!running) {
      running = true;
      requestAnimationFrame(drawConfetti);
    }
  }

  function drawConfetti() {
    const ctx = confettiCtx;
    ctx.clearRect(0, 0, size.w, size.h);
    pieces = pieces.filter((p) => p.life < 160 && p.y < size.h + 20);
    for (const p of pieces) {
      p.life++;
      p.vy += 0.25;
      p.vx *= 0.985;
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vr;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - p.life / 160);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      if (p.shape === "rect") ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      else if (p.shape === "circle") { ctx.beginPath(); ctx.arc(0, 0, p.size / 2.4, 0, Math.PI * 2); ctx.fill(); }
      else { ctx.fillStyle = "#e0344a"; heart(ctx, p.size * 1.2); }
      ctx.restore();
    }
    if (pieces.length) requestAnimationFrame(drawConfetti);
    else { running = false; ctx.clearRect(0, 0, size.w, size.h); }
  }

  window.addEventListener("resize", () => {
    if (confettiCtx) ({ ctx: confettiCtx, ...size } = fitCanvas(confettiCanvas));
  });

  /* ---------- music ---------- */

  // "Jingle Bells" chorus (public domain): [note, beats]; null = rest.
  const NOTES = { C: 523.25, D: 587.33, E: 659.25, F: 698.46, G: 783.99 };
  const TUNE = [
    ["E", 1], ["E", 1], ["E", 2], ["E", 1], ["E", 1], ["E", 2],
    ["E", 1], ["G", 1], ["C", 1.5], ["D", 0.5], ["E", 4],
    ["F", 1], ["F", 1], ["F", 1.5], ["F", 0.5], ["F", 1], ["E", 1], ["E", 1], ["E", 0.5], ["E", 0.5],
    ["E", 1], ["D", 1], ["D", 1], ["E", 1], ["D", 2], ["G", 2],
    ["E", 1], ["E", 1], ["E", 2], ["E", 1], ["E", 1], ["E", 2],
    ["E", 1], ["G", 1], ["C", 1.5], ["D", 0.5], ["E", 4],
    ["F", 1], ["F", 1], ["F", 1], ["F", 1], ["F", 1], ["E", 1], ["E", 1], ["E", 0.5], ["E", 0.5],
    ["G", 1], ["G", 1], ["F", 1], ["D", 1], ["C", 4], [null, 4],
  ];
  const BEAT = 0.38;

  // iOS 17+: mark the page's sound as music, so the silent switch doesn't mute it.
  function useMusicSession() {
    try {
      if (navigator.audioSession) navigator.audioSession.type = "playback";
    } catch (e) { /* older browsers: nothing to do */ }
  }

  /** Soft synthesized bells, so the MVP needs no audio file. */
  function createJingle() {
    let ctx = null;
    let master = null;
    let timer = null;
    let step = 0;
    let nextTime = 0;

    function bell(freq, when, dur) {
      for (const [mult, vol] of [[1, 0.5], [2, 0.18], [3.01, 0.08]]) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = freq * mult;
        gain.gain.setValueAtTime(0.0001, when);
        gain.gain.exponentialRampToValueAtTime(vol, when + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, when + Math.max(0.5, dur * 1.6));
        osc.connect(gain).connect(master);
        osc.start(when);
        osc.stop(when + Math.max(0.6, dur * 1.7));
      }
    }

    function schedule() {
      while (nextTime < ctx.currentTime + 0.3) {
        const [note, beats] = TUNE[step];
        if (note) bell(NOTES[note], nextTime, beats * BEAT);
        nextTime += beats * BEAT;
        step = (step + 1) % TUNE.length;
      }
    }

    return {
      play() {
        // Must run inside a tap handler: iOS only allows audio started by the user.
        if (timer) return;
        useMusicSession();
        if (!ctx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          ctx = new AC();
          master = ctx.createGain();
          master.gain.value = 0.4;
          master.connect(ctx.destination);
        }
        ctx.resume();
        nextTime = ctx.currentTime + 0.05;
        timer = setInterval(schedule, 100);
        schedule();
      },
      pause() {
        clearInterval(timer);
        timer = null;
        if (ctx) ctx.suspend();
      },
    };
  }

  function createTrack(src) {
    const audio = new Audio(src);
    audio.loop = true;
    audio.preload = "none";
    audio.volume = 0.6;
    return {
      play() { useMusicSession(); return audio.play(); },
      pause() { audio.pause(); },
    };
  }

  function setupMusic(button, src) {
    const player = src ? createTrack(src) : createJingle();
    let playing = false;
    const icon = button.querySelector(".music-icon");
    function render() {
      button.setAttribute("aria-pressed", String(playing));
      button.setAttribute("aria-label", playing ? "Pause music" : "Play music");
      icon.textContent = playing ? "🎵" : "🔇";
    }
    button.addEventListener("click", () => {
      playing = !playing;
      if (playing) {
        const result = player.play();
        if (result && result.catch) result.catch(() => { playing = false; render(); });
      } else {
        player.pause();
      }
      render();
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden && playing) player.pause();
      else if (!document.hidden && playing) player.play();
    });
    render();
  }

  window.Effects = { startSnow, confetti, setupMusic, reducedMotion };
})();
