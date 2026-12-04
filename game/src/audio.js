// All sound is synthesised with WebAudio: no audio files, no network. The context is
// created on the first user gesture; every call is safe before that (a no-op), and the
// screenshot scenes never touch it at all.
//
// Shape of the module: every sound is a Voice — an oscillator (or a looping noise
// buffer for the engine) through a gain envelope — built from the tables below, so
// adding or retuning a sound is one table row. Chimes and fanfares are note
// schedules played through the same voice builder.

const MASTER_VOLUME = 0.5;
const PAD_VOLUME = 0.045;
/** The slow pad's chord, in Hz. */
const PAD_FREQUENCIES = [55, 82.4, 110.3];
const THRUST_VOLUME = 0.12;
const THRUST_FILTER_HZ = 420;

/** One-shot tones: frequency, length, waveform, volume, optional slide target. */
const TONES = {
  scanPing: { freq: 880, dur: 0.5, type: 'sine', vol: 0.16, slideTo: 1760 },
  scanTick: { freq: 1320, dur: 0.08, type: 'sine', vol: 0.07 },
  harvestTick: { freq: 1900, dur: 0.05, type: 'square', vol: 0.035, jitter: 500 },
  cache: { freq: 660, dur: 0.18, type: 'sine', vol: 0.15, slideTo: 990 },
  damage: { freq: 110, dur: 0.25, type: 'sawtooth', vol: 0.22, slideTo: 55 },
  refuel: { freq: 440, dur: 0.12, type: 'sine', vol: 0.06, slideTo: 660 },
};

/**
 * Note schedules: each note is a frequency, a delay in ms from the sequence start,
 * a length, a volume and an optional slide target. The waveform comes from the
 * caller (triangle for chimes, sawtooth for the game-over descent).
 */
const SEQUENCES = {
  // A rising three-note chime: a discovery landing.
  discover: [
    { freq: 523.25, at: 0, dur: 0.35, vol: 0.18, slideTo: null },
    { freq: 659.25, at: 90, dur: 0.35, vol: 0.18, slideTo: null },
    { freq: 783.99, at: 180, dur: 0.6, vol: 0.2, slideTo: null },
  ],
  // A small fanfare for a finished survey.
  complete: [523.25, 659.25, 783.99, 1046.5].map((freq, i) => ({
    freq, at: i * 130, dur: 0.7, vol: 0.2, slideTo: null,
  })),
  gameOver: [
    { freq: 220, at: 0, dur: 0.9, vol: 0.16, slideTo: 55 },
    { freq: 165, at: 200, dur: 1.1, vol: 0.14, slideTo: 41 },
  ],
};

export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  let padStarted = false;
  /** The looping engine voice: { source, gain } once built, null before. */
  let engine = null;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : MASTER_VOLUME;
      master.connect(ctx.destination);
      startPad();
      return true;
    } catch {
      return false;
    }
  }

  /** One looping voice of the pad chord, slightly detuned so the hum breathes. */
  function startPadVoice(freq, padGain) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    osc.detune.value = (Math.random() - 0.5) * 8;
    osc.connect(padGain);
    osc.start();
  }

  /** A slow two-oscillator pad under everything, so the dark has a hum. */
  function startPad() {
    if (padStarted || !ctx) return;
    padStarted = true;
    const padGain = ctx.createGain();
    padGain.gain.value = PAD_VOLUME;
    padGain.connect(master);
    for (const freq of PAD_FREQUENCIES) startPadVoice(freq, padGain);
  }

  /** A short tone with an exponential decay — the one voice every sound is built from. */
  function playTone(spec) {
    if (!ctx || muted) return;
    try {
      const freq = spec.freq + (spec.jitter ? Math.random() * spec.jitter : 0);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = spec.type;
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      if (spec.slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, spec.slideTo), ctx.currentTime + spec.dur);
      gain.gain.setValueAtTime(spec.vol, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + spec.dur);
      osc.connect(gain);
      gain.connect(master);
      osc.start();
      osc.stop(ctx.currentTime + spec.dur + 0.02);
    } catch {
      // Sound is garnish: a failure here must never break the game.
    }
  }

  /** Play a named note schedule; each note fires after its delay. */
  function playSequence(name, type) {
    for (const note of SEQUENCES[name]) {
      setTimeout(() => playTone({ ...note, type }), note.at);
    }
  }

  /** One second of white noise, looped: the raw material of the engine voice. */
  function buildNoiseBuffer() {
    const len = ctx.sampleRate;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  /** Build the engine voice once: noise buffer, lowpass filter, gain, wired to master. */
  function buildEngine() {
    const source = ctx.createBufferSource();
    source.buffer = buildNoiseBuffer();
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = THRUST_FILTER_HZ;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start();
    return { source, gain };
  }

  /** Looping filtered noise while the engine burns; call every frame with the thrust level. */
  function thrust(level) {
    if (!ctx || muted) {
      stopThrust();
      return;
    }
    try {
      if (!engine) engine = buildEngine();
      engine.gain.gain.setTargetAtTime(level * THRUST_VOLUME, ctx.currentTime, 0.08);
    } catch {
      // See playTone(): sound never breaks the game.
    }
  }

  function stopThrust() {
    if (engine && ctx) {
      try {
        engine.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
      } catch {
        // Ignore.
      }
    }
  }

  return {
    /** Call from a user gesture (launch, first key) so the context may start. */
    unlock: ensure,
    thrust,
    scanPing() { playTone(TONES.scanPing); },
    scanTick() { playTone(TONES.scanTick); },
    discover() { playSequence('discover', 'triangle'); },
    harvestTick() { playTone(TONES.harvestTick); },
    cache() { playTone(TONES.cache); },
    damage() { playTone(TONES.damage); },
    refuel() { playTone(TONES.refuel); },
    complete() { playSequence('complete', 'triangle'); },
    gameOver() { playSequence('gameOver', 'sawtooth'); },
    toggleMute() {
      muted = !muted;
      if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : MASTER_VOLUME, ctx.currentTime, 0.05);
      return muted;
    },
  };
}
