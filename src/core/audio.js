const PENTATONIC = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];
const BELL_FUNDAMENTALS = [108.0, 122.0, 130.81];
const CROSSFADE_TC = 0.4; // ~1.2s exponential smooth transition (3 * TC)

/**
 * Global Web Audio soundscape engine with smooth ~1.2s crossfade across all three realms:
 * - lethe (忘): subtle brook / shore water flow
 * - oak   (栖): forest breeze + pentatonic guqin harmonics + optional drizzle & distant bell
 * - dazun (游): open river wave ambience + gourd shatter & splash interactive foley
 */
export class GlobalSoundscapeEngine {
  constructor(initialVolumes = {}) {
    this.ctx = null;
    this.enabled = false;
    this.activeRealm = 'oak';
    this.volumes = {
      wind: initialVolumes.wind ?? 0.65,
      guqin: initialVolumes.guqin ?? 0.7,
      rain: initialVolumes.rain ?? 0.0,
      bell: initialVolumes.bell ?? 0.0
    };

    // Realm bus GainNodes for smooth crossfading
    this.letheBus = null;
    this.oakBus = null;
    this.dazunBus = null;

    // Oak sub-track nodes
    this.windGain = null;
    this.windFilter = null;
    this.rainGain = null;
    this.whiteBuffer = null;

    this.currentWindStrength = 0.45;
    this.rainDropTimer = null;
    this.bellTimer = null;
    this.guqinTimer = null;
  }

  initContext() {
    if (this.ctx) return true;
    const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AudioCtx) return false;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    // Shared pinkish noise buffer (2s)
    const len = ctx.sampleRate * 2;
    const pinkBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const pink = pinkBuf.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      pink[i] = (b0 + b1 + b2 + white * 0.015) * 0.28;
    }

    // Shared white noise buffer (2s)
    const whiteBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const whiteData = whiteBuf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      whiteData[i] = Math.random() * 2 - 1;
    }
    this.whiteBuffer = whiteBuf;

    // --- 1. Realm LETHE (忘): gentle quiet stream ---
    this.letheBus = ctx.createGain();
    this.letheBus.gain.value = 0;
    this.letheBus.connect(ctx.destination);

    const streamSrc = ctx.createBufferSource();
    streamSrc.buffer = pinkBuf;
    streamSrc.loop = true;

    const streamFilter = ctx.createBiquadFilter();
    streamFilter.type = 'bandpass';
    streamFilter.frequency.value = 620;
    streamFilter.Q.value = 0.9;

    // Slow LFO modulating water shimmer
    const streamLfo = ctx.createOscillator();
    const streamLfoGain = ctx.createGain();
    streamLfo.frequency.value = 0.14;
    streamLfoGain.gain.value = 140;
    streamLfo.connect(streamLfoGain);
    streamLfoGain.connect(streamFilter.frequency);

    const streamGain = ctx.createGain();
    streamGain.gain.value = 0.065;

    streamSrc.connect(streamFilter);
    streamFilter.connect(streamGain);
    streamGain.connect(this.letheBus);
    streamSrc.start(0);
    streamLfo.start(0);

    // --- 2. Realm OAK (栖): breeze + optional drizzle ---
    this.oakBus = ctx.createGain();
    this.oakBus.gain.value = 0;
    this.oakBus.connect(ctx.destination);

    const windSrc = ctx.createBufferSource();
    windSrc.buffer = pinkBuf;
    windSrc.loop = true;

    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 380;
    this.windFilter.Q.value = 1.4;

    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0.08;

    windSrc.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.oakBus);
    windSrc.start(0);

    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = whiteBuf;
    rainSrc.loop = true;

    const rainHp = ctx.createBiquadFilter();
    rainHp.type = 'highpass';
    rainHp.frequency.value = 1800;
    const rainLp = ctx.createBiquadFilter();
    rainLp.type = 'lowpass';
    rainLp.frequency.value = 6200;

    this.rainGain = ctx.createGain();
    this.rainGain.gain.value = 0;

    rainSrc.connect(rainHp);
    rainHp.connect(rainLp);
    rainLp.connect(this.rainGain);
    this.rainGain.connect(this.oakBus);
    rainSrc.start(0);

    // --- 3. Realm DAZUN (游): wide open river waves ---
    this.dazunBus = ctx.createGain();
    this.dazunBus.gain.value = 0;
    this.dazunBus.connect(ctx.destination);

    const riverSrc = ctx.createBufferSource();
    riverSrc.buffer = pinkBuf;
    riverSrc.loop = true;

    const riverFilter = ctx.createBiquadFilter();
    riverFilter.type = 'lowpass';
    riverFilter.frequency.value = 440;
    riverFilter.Q.value = 0.7;

    const waveLfo = ctx.createOscillator();
    const waveLfoGain = ctx.createGain();
    waveLfo.frequency.value = 0.11;
    waveLfoGain.gain.value = 165;
    waveLfo.connect(waveLfoGain);
    waveLfoGain.connect(riverFilter.frequency);

    const riverGain = ctx.createGain();
    riverGain.gain.value = 0.095;

    riverSrc.connect(riverFilter);
    riverFilter.connect(riverGain);
    riverGain.connect(this.dazunBus);
    riverSrc.start(0);
    waveLfo.start(0);

    return true;
  }

  setRealm(realmId) {
    this.activeRealm = realmId;
    this.applyRealmCrossfade();
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    if (this.enabled) {
      if (!this.initContext()) return;
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      this.applyOakSubGains();
      this.applyRealmCrossfade();
      this.startSchedulers();
      if (this.activeRealm === 'oak' && this.volumes.guqin > 0.05) {
        this.playGuqinNote(0);
      }
    } else {
      this.stopSchedulers();
      this.applyRealmCrossfade();
    }
  }

  applyRealmCrossfade() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const targetLethe = this.enabled && this.activeRealm === 'lethe' ? 1.0 : 0.0;
    const targetOak = this.enabled && this.activeRealm === 'oak' ? 1.0 : 0.0;
    const targetDazun = this.enabled && this.activeRealm === 'dazun' ? 1.0 : 0.0;

    this.letheBus?.gain.setTargetAtTime(targetLethe, now, CROSSFADE_TC);
    this.oakBus?.gain.setTargetAtTime(targetOak, now, CROSSFADE_TC);
    this.dazunBus?.gain.setTargetAtTime(targetDazun, now, CROSSFADE_TC);
  }

  setTrackVolume(track, value) {
    const prev = this.volumes[track] ?? 0;
    const clamped = Math.max(0, Math.min(1, Number(value) || 0));
    this.volumes[track] = clamped;
    if (!this.enabled || !this.ctx) return;
    this.applyOakSubGains();
    if (track === 'bell' && prev <= 0.02 && clamped > 0.05 && this.activeRealm === 'oak') {
      this.playDistantBell();
    }
  }

  applyOakSubGains() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const boost = 0.75 + Math.min(2.4, this.currentWindStrength) * 0.35;
    this.windGain?.gain.setTargetAtTime(this.volumes.wind * 0.13 * boost, now, 0.5);
    this.rainGain?.gain.setTargetAtTime(this.volumes.rain * 0.048, now, 0.5);
  }

  updateWind(strength) {
    this.currentWindStrength = strength;
    if (!this.enabled || !this.ctx || !this.windFilter) return;
    const now = this.ctx.currentTime;
    this.windFilter.frequency.setTargetAtTime(Math.min(680, 320 + strength * 145), now, 0.4);
    this.applyOakSubGains();
  }

  playGuqinNote(indexOffset) {
    if (!this.enabled || !this.ctx || this.volumes.guqin <= 0.02) return;
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});

    const now = this.ctx.currentTime;
    const idx =
      typeof indexOffset === 'number'
        ? Math.abs(Math.floor(indexOffset)) % PENTATONIC.length
        : Math.floor(Math.random() * PENTATONIC.length);
    const freq = PENTATONIC[idx];

    const osc = this.ctx.createOscillator();
    const harmonic = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.004, now + 0.08);
    osc.frequency.exponentialRampToValueAtTime(freq, now + 0.5);

    harmonic.type = 'sine';
    harmonic.frequency.setValueAtTime(freq * 2, now);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1600, now);
    filter.frequency.exponentialRampToValueAtTime(320, now + 2.6);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.11 * this.volumes.guqin, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0006, now + 2.8);

    osc.connect(filter);
    harmonic.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    harmonic.start(now);
    osc.stop(now + 2.9);
    harmonic.stop(now + 2.9);
  }

  playRainDroplet() {
    if (!this.enabled || !this.ctx || !this.whiteBuffer || this.activeRealm !== 'oak' || this.volumes.rain <= 0.04) {
      return;
    }
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.whiteBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 2600 + Math.random() * 2500;
    filter.Q.value = 4.2;

    const gain = this.ctx.createGain();
    const dur = 0.022 + Math.random() * 0.024;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime((0.015 + Math.random() * 0.02) * this.volumes.rain, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.oakBus);
    src.start(now, Math.random() * 1.4, dur + 0.01);
  }

  playDistantBell() {
    if (!this.enabled || !this.ctx || this.volumes.bell <= 0.02) return;
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});

    const now = this.ctx.currentTime;
    const baseFreq = BELL_FUNDAMENTALS[Math.floor(Math.random() * BELL_FUNDAMENTALS.length)];
    const partials = [
      { ratio: 1.0, amp: 0.55, decay: 7.4 },
      { ratio: 2.02, amp: 0.28, decay: 5.2 },
      { ratio: 2.76, amp: 0.14, decay: 3.6 },
      { ratio: 4.07, amp: 0.08, decay: 2.3 }
    ];

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(900, now);
    filter.frequency.exponentialRampToValueAtTime(240, now + 6.5);

    const masterGain = this.ctx.createGain();
    masterGain.gain.value = 0.14 * this.volumes.bell;
    filter.connect(masterGain);
    masterGain.connect(this.ctx.destination);

    for (const p of partials) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq * p.ratio, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(p.amp, now + 0.045);
      g.gain.exponentialRampToValueAtTime(0.0004, now + p.decay);
      osc.connect(g);
      g.connect(filter);
      osc.start(now);
      osc.stop(now + p.decay + 0.15);
    }
  }

  /**
   * Subtle water sink tone when committing a note in Lethe (忘).
   */
  playWaterSink() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(165, now + 0.36);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.055, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0004, now + 0.42);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.45);
  }

  /**
   * Crisp gourd shell crack + splash sink sound for Dazun 「剖之为瓢」.
   */
  playGourdShatter() {
    if (!this.enabled || !this.ctx || !this.whiteBuffer) return;
    const now = this.ctx.currentTime;

    // 1. Dry hollow shell crack burst
    const crackSrc = this.ctx.createBufferSource();
    crackSrc.buffer = this.whiteBuffer;
    const crackFilter = this.ctx.createBiquadFilter();
    crackFilter.type = 'bandpass';
    crackFilter.frequency.setValueAtTime(1650, now);
    crackFilter.frequency.exponentialRampToValueAtTime(420, now + 0.18);
    crackFilter.Q.value = 2.6;

    const crackGain = this.ctx.createGain();
    crackGain.gain.setValueAtTime(0.0001, now);
    crackGain.gain.linearRampToValueAtTime(0.18, now + 0.006);
    crackGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.22);

    crackSrc.connect(crackFilter);
    crackFilter.connect(crackGain);
    crackGain.connect(this.ctx.destination);
    crackSrc.start(now, 0.1, 0.25);

    // 2. Hollow wood knock resonance
    const knock = this.ctx.createOscillator();
    const knockGain = this.ctx.createGain();
    knock.type = 'triangle';
    knock.frequency.setValueAtTime(290, now);
    knock.frequency.exponentialRampToValueAtTime(110, now + 0.16);
    knockGain.gain.setValueAtTime(0.12, now);
    knockGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.2);
    knock.connect(knockGain);
    knockGain.connect(this.ctx.destination);
    knock.start(now);
    knock.stop(now + 0.22);
  }

  /**
   * Serene water ripple bloom sound for Dazun 「系腰浮游」.
   */
  playGourdSplash() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = [293.66, 392.0, 523.25];
    notes.forEach((freq, i) => {
      const t = now + i * 0.11;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.992, t + 1.4);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.055, t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0005, t + 1.5);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 1.6);
    });
  }

  startSchedulers() {
    this.stopSchedulers();

    const tickRain = () => {
      if (!this.enabled) return;
      if (this.activeRealm === 'oak' && this.volumes.rain > 0.05) {
        this.playRainDroplet();
      }
      const nextMs = Math.max(95, 420 - this.volumes.rain * 280) + Math.random() * 240;
      this.rainDropTimer = setTimeout(tickRain, nextMs);
    };

    const tickBell = () => {
      if (!this.enabled) return;
      if (this.activeRealm === 'oak' && this.volumes.bell > 0.05) {
        this.playDistantBell();
      }
      this.bellTimer = setTimeout(tickBell, 32_000 + Math.random() * 26_000);
    };

    const tickGuqin = () => {
      if (!this.enabled) return;
      if (this.activeRealm === 'oak' && this.volumes.guqin > 0.08 && Math.random() < 0.72) {
        this.playGuqinNote();
      }
      this.guqinTimer = setTimeout(tickGuqin, 20_000 + Math.random() * 20_000);
    };

    this.rainDropTimer = setTimeout(tickRain, 450);
    this.bellTimer = setTimeout(tickBell, 16_000 + Math.random() * 14_000);
    this.guqinTimer = setTimeout(tickGuqin, 13_000 + Math.random() * 10_000);
  }

  stopSchedulers() {
    clearTimeout(this.rainDropTimer);
    clearTimeout(this.bellTimer);
    clearTimeout(this.guqinTimer);
    this.rainDropTimer = null;
    this.bellTimer = null;
    this.guqinTimer = null;
  }

  dispose() {
    this.stopSchedulers();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
