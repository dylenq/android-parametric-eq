// The equalizer on the home page. Peak and shelf formulas are the ones Paraband uses
// (core/src/dsp/biquad.rs, RBJ cookbook). The loop is synthesized here; nothing is downloaded.
(() => {
  const root = document.querySelector('.eq');
  if (!root) return;
  const graph = root.querySelector('.graph'), svg = graph.querySelector('svg'), canvas = graph.querySelector('canvas');
  const read = root.querySelector('.read'), widthInput = root.querySelector('.width input');
  const playBtn = root.querySelector('.play'), powerBtn = root.querySelector('.power button');
  const FS = 48000, F0 = 20, DECADES = Math.log(1000), RANGE = 15, MAX = 12, SHELF_Q = Math.SQRT1_2;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const NAMES = { lowshelf: 'Low shelf', peaking: 'Peak', highshelf: 'High shelf' };
  const PRESETS = {
    flat: [[90, 0], [250, 0], [1000, 0], [3150, 0], [9000, 0]],
    bass: [[110, 7], [250, -2], [1000, 0], [3150, 0], [9000, 0]],
    vocal: [[90, -3], [250, -2.5], [1000, 2], [3150, 4.5], [9000, 0]],
    treble: [[90, 0], [250, 0], [1000, 0], [3150, 1.5], [6500, 6]],
  };
  const bands = [
    { type: 'lowshelf', f: 90, g: 5, q: SHELF_Q }, { type: 'peaking', f: 250, g: -5, q: 1.4 },
    { type: 'peaking', f: 1000, g: 1.5, q: 1 }, { type: 'peaking', f: 3150, g: 6, q: 1.2 },
    { type: 'highshelf', f: 9000, g: -4, q: SHELF_Q },
  ];
  let W = 0, H = 0, on = true, selected = 3, amount = still ? 1 : 0;

  const x = f => W * Math.log(f / F0) / DECADES;
  const y = g => H * (0.5 - g / (2 * RANGE));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const signed = g => (Math.abs(g) < 0.05 ? '0.0' : (g > 0 ? '+' : '−') + Math.abs(g).toFixed(1)) + ' dB';
  const hertz = f => f < 1000 ? Math.round(f) + ' Hz' : (f / 1000).toFixed(2).replace(/\.?0+$/, '') + ' kHz';

  function coeffs({ type, f, g, q }) {
    const a = 10 ** (g / 40), w = 2 * Math.PI * f / FS, c = Math.cos(w), al = Math.sin(w) / (2 * q);
    if (type === 'peaking') return [1 + al * a, -2 * c, 1 - al * a, 1 + al / a, -2 * c, 1 - al / a];
    const s = 2 * Math.sqrt(a) * al, k = type === 'lowshelf' ? 1 : -1;
    return [
      a * (a + 1 - k * (a - 1) * c + s), k * 2 * a * (a - 1 - k * (a + 1) * c), a * (a + 1 - k * (a - 1) * c - s),
      a + 1 + k * (a - 1) * c + s, -k * 2 * (a - 1 + k * (a + 1) * c), a + 1 + k * (a - 1) * c - s,
    ];
  }
  function gainAt(cs, f) {
    const w = 2 * Math.PI * f / FS, c1 = Math.cos(w), s1 = Math.sin(w), c2 = Math.cos(2 * w), s2 = Math.sin(2 * w);
    let db = 0;
    for (const [b0, b1, b2, a0, a1, a2] of cs) {
      const n = (b0 + b1 * c1 + b2 * c2) ** 2 + (b1 * s1 + b2 * s2) ** 2;
      const d = (a0 + a1 * c1 + a2 * c2) ** 2 + (a1 * s1 + a2 * s2) ** 2;
      db += 10 * Math.log10(n / d);
    }
    return db;
  }

  // Drawing
  const NS = 'http://www.w3.org/2000/svg';
  const add = (tag, cls) => { const e = document.createElementNS(NS, tag); e.setAttribute('class', cls); svg.append(e); return e; };
  const grid = add('path', 'grid-line'), zero = add('path', 'zero'), area = add('path', 'area'), curve = add('path', 'curve');
  const TICKS = [[50], [100], [200, 1], [500], [1000], [2000, 1], [5000], [10000]];
  const DBS = [12, 6, 0, -6, -12];
  const tickEls = TICKS.map(([f, minor]) => {
    const e = document.createElement('span');
    e.className = 'tick' + (minor ? ' min' : ''); e.textContent = f < 1000 ? f : f / 1000 + 'k'; e.ariaHidden = 'true';
    graph.append(e); return [e, f];
  });
  const dbEls = [12, 0, -12].map(g => {
    const e = document.createElement('span');
    e.className = 'db' + (g < 0 ? ' low' : ''); e.textContent = g > 0 ? '+' + g + ' dB' : g < 0 ? '−' + -g : '0'; e.ariaHidden = 'true';
    graph.append(e); return [e, g];
  });
  const nodes = bands.map((b, i) => {
    const e = document.createElement('div');
    e.className = 'node'; e.tabIndex = 0; e.setAttribute('role', 'slider');
    e.setAttribute('aria-label', `Band ${i + 1}, ${NAMES[b.type].toLowerCase()}. Up and down change gain, left and right change frequency`);
    e.setAttribute('aria-orientation', 'vertical');
    e.setAttribute('aria-valuemin', -MAX); e.setAttribute('aria-valuemax', MAX);
    graph.append(e); return e;
  });

  let preamp = 0;
  function draw() {
    if (!W) return;
    const cs = bands.map(b => coeffs({ ...b, g: b.g * amount }));
    let d = '', peak = 0;
    for (let px = 0; px <= W + 3; px += 3) {
      const db = gainAt(cs, F0 * Math.exp(px / W * DECADES));
      peak = Math.max(peak, db);
      d += (px ? 'L' : 'M') + px + ' ' + y(clamp(db, -RANGE - 3, RANGE + 3)).toFixed(1);
    }
    curve.setAttribute('d', d);
    area.setAttribute('d', d + `L${W + 3} ${y(0)}L0 ${y(0)}Z`);
    bands.forEach((b, i) => {
      nodes[i].style.transform = `translate(${x(b.f).toFixed(1)}px, ${y(b.g * amount).toFixed(1)}px)`;
      nodes[i].setAttribute('aria-valuenow', b.g.toFixed(1));
      nodes[i].setAttribute('aria-valuetext', `${hertz(b.f)}, ${signed(b.g)}`);
      nodes[i].toggleAttribute('data-on', i === selected);
    });
    const b = bands[selected];
    read.innerHTML = `${NAMES[b.type]} <b>${hertz(b.f)}</b>, <b>${signed(b.g)}</b>` + (b.type === 'peaking' ? `, Q <b>${b.q.toFixed(1)}</b>` : '');
    widthInput.disabled = b.type !== 'peaking';
    if (b.type === 'peaking') {
      widthInput.value = -Math.log2(b.q);
      widthInput.setAttribute('aria-valuetext', 'Q ' + b.q.toFixed(1));
    }
    preamp = -Math.ceil(Math.max(0, peak - 0.005) * 10) / 10;
    tune(peak);
  }
  function layout() {
    W = graph.clientWidth; H = graph.clientHeight;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    grid.setAttribute('d', TICKS.map(([f]) => `M${x(f)} 0V${H}`).join('') + DBS.map(g => `M0 ${y(g)}H${W}`).join(''));
    zero.setAttribute('d', `M0 ${y(0)}H${W}`);
    tickEls.forEach(([e, f]) => { e.style.left = x(f) + 'px'; });
    dbEls.forEach(([e, g]) => { e.style.top = y(g) + 'px'; });
    const r = Math.min(2, devicePixelRatio || 1);
    canvas.width = W * r; canvas.height = H * r;
    draw();
  }
  new ResizeObserver(layout).observe(graph);

  // Moving the points
  const presetBtns = [...root.querySelectorAll('[data-preset]')];
  const markPreset = name => presetBtns.forEach(b => b.setAttribute('aria-pressed', b.dataset.preset === name));
  function move(i, f, g) {
    settle();
    const edge = Math.exp(24 / W * DECADES); // keeps a whole point on screen
    bands[i].f = clamp(f, Math.max(25, F0 * edge), Math.min(17000, 20000 / edge)); bands[i].g = clamp(g, -MAX, MAX);
    selected = i; amount = 1; markPreset(null); draw();
  }
  nodes.forEach((e, i) => {
    let grab = null;
    e.addEventListener('pointerdown', ev => {
      if (ev.button) return;
      settle();
      e.setPointerCapture(ev.pointerId); selected = i; amount = 1;
      const r = graph.getBoundingClientRect();
      grab = { dx: ev.clientX - r.left - x(bands[i].f), dy: ev.clientY - r.top - y(bands[i].g) };
      draw();
    });
    e.addEventListener('pointermove', ev => {
      if (!grab) return;
      const r = graph.getBoundingClientRect();
      const px = clamp(ev.clientX - r.left - grab.dx, 0, W), py = ev.clientY - r.top - grab.dy;
      move(i, F0 * Math.exp(px / W * DECADES), (0.5 - py / H) * 2 * RANGE);
    });
    const drop = () => { grab = null; };
    e.addEventListener('pointerup', drop); e.addEventListener('pointercancel', drop);
    e.addEventListener('dblclick', () => move(i, bands[i].f, 0));
    e.addEventListener('focus', () => { selected = i; draw(); });
    e.addEventListener('keydown', ev => {
      if (ev.altKey || ev.ctrlKey || ev.metaKey) return;
      settle();
      const { f, g } = bands[i], step = ev.shiftKey ? 2 : 0.5, ratio = 2 ** (ev.shiftKey ? 1 / 3 : 1 / 12);
      const to = {
        ArrowUp: [f, g + step], ArrowDown: [f, g - step], ArrowRight: [f * ratio, g], ArrowLeft: [f / ratio, g],
        Home: [f, -MAX], End: [f, MAX], Delete: [f, 0], Backspace: [f, 0],
      }[ev.key];
      if (to) { ev.preventDefault(); move(i, ...to); }
    });
  });
  widthInput.addEventListener('input', () => { settle(); bands[selected].q = 2 ** -widthInput.value; markPreset(null); draw(); });

  // A glide in progress jumps to its end before anything else changes the points.
  let frame = 0, finish = null;
  function settle() { if (finish) { const f = finish; finish = null; cancelAnimationFrame(frame); f(); } }
  function glide(step, ms) {
    settle();
    if (still) { step(1); return; }
    finish = () => step(1);
    const t0 = performance.now();
    const run = t => { const p = clamp((t - t0) / ms, 0, 1); step(1 - (1 - p) ** 4); if (p < 1) frame = requestAnimationFrame(run); else finish = null; };
    frame = requestAnimationFrame(run);
  }
  presetBtns.forEach(btn => btn.addEventListener('click', () => {
    settle();
    const from = bands.map(b => [b.f, b.g]), to = PRESETS[btn.dataset.preset];
    amount = 1; markPreset(btn.dataset.preset);
    glide(p => {
      bands.forEach((b, i) => { b.f = from[i][0] * (to[i][0] / from[i][0]) ** p; b.g = from[i][1] + (to[i][1] - from[i][1]) * p; });
      draw();
    }, 400);
  }));
  powerBtn.addEventListener('click', () => {
    on = !on; root.classList.toggle('off', !on);
    powerBtn.textContent = on ? 'EQ on' : 'EQ off'; draw();
  });

  // Sharing: the points travel in the address, after the #, so they are never sent to a server.
  const num = v => +v.toFixed(2);
  const link = () => location.href.split('#')[0] + '#eq=' + bands.map(b => [Math.round(b.f), num(b.g), num(b.q)].join('_')).join(',');
  function fromLink() {
    if (!location.hash.startsWith('#eq=')) return false;
    const rows = location.hash.slice(4).split(',').map(r => r.split('_').map(Number));
    if (rows.length !== bands.length || rows.some(r => r.length !== 3 || !r.every(Number.isFinite))) return false;
    settle();
    rows.forEach(([f, g, q], i) => {
      bands[i].f = clamp(f, 25, 17000); bands[i].g = clamp(g, -MAX, MAX);
      if (bands[i].type === 'peaking') bands[i].q = clamp(q, 0.4, 6);
    });
    markPreset(null); draw(); return true;
  }
  addEventListener('hashchange', fromLink);
  const say = (btn, text) => {
    const span = btn.querySelector('span'), old = btn.dataset.label ||= span.textContent;
    span.textContent = text; clearTimeout(btn.timer); btn.timer = setTimeout(() => { span.textContent = old; }, 2000);
  };
  root.querySelector('.share').addEventListener('click', async ev => {
    const btn = ev.currentTarget, url = link();
    settle();
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      try { await navigator.share({ title: 'My equalizer curve', url }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    try { await navigator.clipboard.writeText(url); say(btn, 'Link copied'); }
    catch { location.hash = url.split('#')[1]; say(btn, 'Copy the address'); }
  });
  root.querySelector('.save').addEventListener('click', ev => {
    settle();
    const kinds = { lowshelf: 'LSC', peaking: 'PK', highshelf: 'HSC' };
    const text = `Preamp: ${preamp.toFixed(1)} dB\n` + bands.map((b, i) =>
      `Filter ${i + 1}: ON ${kinds[b.type]} Fc ${Math.round(b.f)} Hz Gain ${b.g.toFixed(1)} dB Q ${b.q.toFixed(2)}\n`).join('');
    const a = document.createElement('a'), url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    a.href = url; a.download = 'My web curve ParametricEQ.txt'; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000); say(ev.currentTarget, 'Saved');
  });

  // Sound
  let ctx, filters, pre, analyser, voice, playing = false, drawing = 0;
  function tune(peak) {
    if (!ctx) return;
    const t = ctx.currentTime;
    bands.forEach((b, i) => {
      filters[i].frequency.setTargetAtTime(b.f, t, 0.02);
      filters[i].Q.setTargetAtTime(b.q, t, 0.02);
      filters[i].gain.setTargetAtTime(on ? b.g * amount : 0, t, 0.02);
    });
    // The preamp stays while the EQ is off, so the comparison is about tone and not loudness.
    pre.gain.setTargetAtTime(10 ** (-Math.max(0, peak) / 20), t, 0.02);
  }
  async function renderLoop(rate) {
    const beat = 60 / 86, len = beat * 16, off = new OfflineAudioContext(2, Math.ceil(rate * len * 2), rate);
    const bus = off.createGain(); bus.connect(off.destination);
    let seed = 7;
    const noise = off.createBuffer(1, rate, rate), nd = noise.getChannelData(0);
    for (let i = 0; i < nd.length; i++) { seed = (seed * 16807) % 2147483647; nd[i] = seed / 1073741823.5 - 1; }
    const env = (t, a, peak, dec, pan = 0) => {
      const g = off.createGain(), p = off.createStereoPanner(); p.pan.value = pan;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
      g.connect(p).connect(bus); return g;
    };
    const tone = (type, f, t, dur, to) => { const o = off.createOscillator(); o.type = type; o.frequency.value = f; o.connect(to); o.start(t); o.stop(t + dur); return o; };
    const hiss = (t, dur, type, f, q, to) => {
      const s = off.createBufferSource(), b = off.createBiquadFilter(); s.buffer = noise; b.type = type; b.frequency.value = f; b.Q.value = q;
      s.connect(b).connect(to); s.start(t, (t * 0.37) % 0.4); s.stop(t + dur);
    };
    const midi = n => 440 * 2 ** ((n - 69) / 12);
    const chords = [[41, 57, 60, 64, 67], [40, 55, 59, 62, 66], [38, 53, 57, 60, 64], [43, 53, 57, 59, 64]];
    const tune = [76, 0, 72, 74, 0, 71, 67, 0, 69, 0, 72, 76, 0, 74, 71, 0];
    for (let r = 0; r < 2; r++) for (let bar = 0; bar < 4; bar++) {
      const t0 = r * len + bar * beat * 4, [root, ...notes] = chords[bar];
      for (const b of [0, 1.5, 2.5]) {
        const t = t0 + b * beat, o = tone('sine', 130, t, 0.45, env(t, 0.002, 0.8, 0.38));
        o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.09);
      }
      for (const b of [1, 3]) {
        const t = t0 + b * beat;
        hiss(t, 0.25, 'bandpass', 2200, 0.6, env(t, 0.001, 0.42, 0.18)); tone('triangle', 190, t, 0.15, env(t, 0.001, 0.3, 0.1));
      }
      for (let e = 0; e < 8; e++) {
        const t = t0 + (e + (e % 2 ? 0.08 : 0)) * beat / 2;
        hiss(t, 0.15, 'highpass', 7500, 0.7, env(t, 0.001, e % 2 ? 0.16 : 0.1, e === 7 ? 0.14 : 0.05, 0.25));
      }
      for (const [b, n, l] of [[0, 0, 1.3], [1.5, 0, 0.8], [2.5, 7, 0.6], [3.25, 12, 0.5]]) {
        const t = t0 + b * beat, g = env(t, 0.008, 0.42, l * beat);
        tone('triangle', midi(root + n), t, l * beat + 0.1, g); tone('sine', midi(root + n), t, l * beat + 0.1, g);
      }
      for (const b of [0, 1.75]) notes.forEach((n, i) => {
        const t = t0 + b * beat + i * 0.012, f = off.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2600;
        f.connect(env(t, 0.01, 0.07, 2 * beat, (i - 1.5) * 0.35));
        tone('sawtooth', midi(n), t, 2.1 * beat, f); tone('triangle', midi(n) * 1.004, t, 2.1 * beat, f);
      });
      for (let e = 0; e < 4; e++) {
        const n = tune[bar * 4 + e], t = t0 + (e + 0.5) * beat;
        if (n) { tone('sine', midi(n + 12), t, 0.7, env(t, 0.003, 0.12, 0.6, -0.3)); tone('triangle', midi(n), t, 0.7, env(t, 0.003, 0.1, 0.5, -0.3)); }
      }
    }
    // Keep the second pass, so tails from the end of the loop are already in its start.
    const full = await off.startRendering(), n = Math.floor(rate * len), loop = new AudioBuffer({ length: n, numberOfChannels: 2, sampleRate: rate });
    let top = 0;
    for (let c = 0; c < 2; c++) for (const v of full.getChannelData(c).subarray(n, 2 * n)) top = Math.max(top, Math.abs(v));
    for (let c = 0; c < 2; c++) loop.copyToChannel(full.getChannelData(c).slice(n, 2 * n).map(v => v * 0.7 / top), c);
    return loop;
  }
  const PLAY = 'M3 2v12l11-6z', PAUSE = 'M3 2h4v12H3zM9 2h4v12H9z';
  function face(p) {
    playBtn.querySelector('path').setAttribute('d', p ? PAUSE : PLAY);
    playBtn.querySelector('span').textContent = p ? 'Pause' : 'Play a loop';
  }
  let loop, busy = false;
  function stop() {
    playing = false; face(false);
    voice.fade.gain.setTargetAtTime(0, ctx.currentTime, 0.02); voice.source.stop(ctx.currentTime + 0.15);
  }
  playBtn.addEventListener('click', async () => {
    if (busy) return;
    if (playing) {
      stop(); return;
    }
    busy = true; playBtn.setAttribute('aria-busy', 'true');
    if (!loop) playBtn.querySelector('span').textContent = 'Loading';
    try {
      if (!ctx) {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        filters = bands.map(b => { const f = ctx.createBiquadFilter(); f.type = b.type; return f; });
        pre = ctx.createGain(); analyser = ctx.createAnalyser();
        analyser.fftSize = 8192; analyser.smoothingTimeConstant = 0.82;
        [pre, ...filters, analyser, ctx.destination].reduce((a, b) => (a.connect(b), b));
        // A phone call or another app can take the sound away.
        ctx.onstatechange = () => { if (playing && ctx.state !== 'running') stop(); };
        draw();
      }
      await ctx.resume();
      loop ||= await renderLoop(ctx.sampleRate);
      const source = ctx.createBufferSource(), fade = ctx.createGain(), t = ctx.currentTime;
      source.buffer = loop; source.loop = true; fade.gain.setValueAtTime(0, t); fade.gain.linearRampToValueAtTime(1, t + 0.05);
      source.connect(fade).connect(pre); source.start(); voice = { source, fade };
      playing = true; face(true);
      if (!still) { cancelAnimationFrame(drawing); drawing = requestAnimationFrame(spectrum); }
    } catch (e) {
      playBtn.querySelector('span').textContent = 'No sound here'; console.warn(e);
    } finally { busy = false; playBtn.removeAttribute('aria-busy'); }
  });
  const c2d = canvas.getContext('2d');
  let quietFrames = 0;
  function spectrum() {
    const w = canvas.width, h = canvas.height, data = new Float32Array(analyser.frequencyBinCount);
    analyser.getFloatFrequencyData(data);
    c2d.clearRect(0, 0, w, h);
    quietFrames = playing ? 0 : quietFrames + 1;
    if (quietFrames > 40) return;
    const hz = ctx.sampleRate / analyser.fftSize, step = 4;
    c2d.fillStyle = getComputedStyle(root).getPropertyValue('--spectrum'); c2d.beginPath(); c2d.moveTo(0, h);
    for (let px = 0; px <= w + step; px += step) {
      const lo = F0 * Math.exp((px - step) / w * DECADES) / hz, hi = F0 * Math.exp((px + step) / w * DECADES) / hz;
      let v = -140;
      if (hi - lo < 2) { const m = (lo + hi) / 2, k = Math.floor(m); v = data[k] + (data[k + 1] - data[k]) * (m - k); }
      else for (let k = Math.floor(lo); k <= hi && k < data.length; k++) v = Math.max(v, data[k]);
      v += 3 * Math.log2(Math.max(20, lo * hz) / 200);
      c2d.lineTo(px, h - clamp((v + 92) / 72, 0, 1) * h * 0.92);
    }
    c2d.lineTo(w + step, h); c2d.fill();
    drawing = requestAnimationFrame(spectrum);
  }

  layout();
  if (fromLink()) { amount = 1; draw(); }
  else if (!still) glide(p => { amount = p; draw(); }, 1100);
})();
