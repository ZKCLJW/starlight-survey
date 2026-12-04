// Starlight Survey — synthesised sound.
//
// One job: every sound the game makes, built from oscillators and
// filtered noise at run time. No audio files, no samples: a quiet
// ambient pad underneath, and short effects for thrust, scanning,
// charting, harvesting, pickups, impacts and the survey complete.
// The audio graph is created on the first player gesture and every
// method is a no-op until then, so headless runs stay silent and safe.

export function createSound() {
  let ctx = null;
  let master = null;
  let padGain = null;
  let thrustGain = null;
  let thrustSource = null;
  let muted = false;
  let lastHarvestTick = 0;

  function ensure() {
    if (ctx !== null) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.9;
      master.connect(ctx.destination);
      startPad();
      startThrustLoop();
      return true;
    } catch {
      ctx = null;
      return false;
    }
  }

  /** The ambient pad: two low detuned sines breathing through a filter. */
  function startPad() {
    padGain = ctx.createGain();
    padGain.gain.value = 0.05;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;
    filter.connect(padGain);
    padGain.connect(master);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.025;
    lfo.connect(lfoGain);
    lfoGain.connect(padGain.gain);
    lfo.start();
    for (const freq of [55, 82.4, 110.3]) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      osc.detune.value = freq === 82.4 ? 4 : -3;
      const voice = ctx.createGain();
      voice.gain.value = 0.33;
      osc.connect(voice);
      voice.connect(filter);
      osc.start();
    }
  }

  /** A looped noise bed whose gain follows the throttle. */
  function startThrustLoop() {
    const length = ctx.sampleRate;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    thrustSource = ctx.createBufferSource();
    thrustSource.buffer = buffer;
    thrustSource.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    thrustGain = ctx.createGain();
    thrustGain.gain.value = 0;
    thrustSource.connect(filter);
    filter.connect(thrustGain);
    thrustGain.connect(master);
    thrustSource.start();
  }

  /** A short tone with a pitch slide and a decay. */
  function tone(freqFrom, freqTo, seconds, type, volume, when = 0) {
    if (ctx === null) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freqFrom), t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqTo), t0 + seconds);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.05);
  }

  /** A short burst of filtered noise. */
  function noiseBurst(seconds, filterFreq, volume) {
    if (ctx === null) return;
    const t0 = ctx.currentTime;
    const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = ctx.createGain();
    gain.gain.value = volume;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(t0);
  }

  return {
    /** Create the graph; call from any player gesture. */
    unlock() {
      if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    setMuted(value) {
      muted = value;
      if (master !== null) master.gain.value = value ? 0 : 0.9;
    },
    isMuted() {
      return muted;
    },
    /** Thrust noise follows the throttle, fading in and out. */
    setThrust(on) {
      if (ctx === null || thrustGain === null) return;
      const target = on ? 0.16 : 0;
      thrustGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
    },
    /** A soft rising tick while the scan beam is sweeping. */
    scanTick(progress) {
      if (ctx === null) return;
      tone(520 + progress * 420, 640 + progress * 420, 0.09, 'sine', 0.05);
    },
    /** A two-note chime when a world is charted. */
    charted() {
      tone(660, 660, 0.22, 'triangle', 0.16);
      tone(990, 990, 0.34, 'triangle', 0.14, 0.09);
    },
    /** A quiet tick as each unit of cargo comes aboard. */
    harvestTick() {
      if (ctx === null) return;
      const now = performance.now();
      if (now - lastHarvestTick < 140) return;
      lastHarvestTick = now;
      tone(1180, 940, 0.06, 'sine', 0.05);
    },
    /** A bright blip when a fuel cache is picked up. */
    pickup() {
      tone(520, 880, 0.16, 'sine', 0.14);
      tone(1040, 1320, 0.14, 'sine', 0.08, 0.06);
    },
    /** A low thud when rock meets hull. */
    hit() {
      noiseBurst(0.22, 240, 0.5);
      tone(120, 48, 0.28, 'sawtooth', 0.2);
    },
    /** A click for starting a run. */
    click() {
      tone(440, 560, 0.07, 'square', 0.06);
    },
    /** A small ascending fanfare for the completed survey. */
    complete() {
      [523, 659, 784, 1046].forEach((freq, i) => tone(freq, freq, 0.4, 'triangle', 0.13, i * 0.13));
    },
    /** A falling tone for a lost ship. */
    gameOver() {
      tone(392, 392, 0.3, 'triangle', 0.14);
      tone(311, 233, 0.6, 'triangle', 0.14, 0.22);
    },
  };
}
