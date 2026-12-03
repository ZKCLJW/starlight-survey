// All sound is synthesised with WebAudio: no audio files, no network. The context is
// created on the first user gesture; every call is safe before that (a no-op), and the
// screenshot scenes never touch it at all.

export function createAudio() {
  let ctx = null;
  let master = null;
  let thrustGain = null;
  let thrustSrc = null;
  let muted = false;
  let padOn = false;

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
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ctx.destination);
      startPad();
      return true;
    } catch {
      return false;
    }
  }

  /** A slow two-oscillator pad under everything, so the dark has a hum. */
  function startPad() {
    if (padOn || !ctx) return;
    padOn = true;
    const padGain = ctx.createGain();
    padGain.gain.value = 0.045;
    padGain.connect(master);
    for (const freq of [55, 82.4, 110.3]) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      osc.detune.value = (Math.random() - 0.5) * 8;
      osc.connect(padGain);
      osc.start();
    }
  }

  /** A short tone with an exponential decay. */
  function tone(freq, dur, type, vol, slideTo) {
    if (!ctx || muted) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), ctx.currentTime + dur);
      gain.gain.setValueAtTime(vol, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
      osc.connect(gain);
      gain.connect(master);
      osc.start();
      osc.stop(ctx.currentTime + dur + 0.02);
    } catch {
      // Sound is garnish: a failure here must never break the game.
    }
  }

  /** Looping filtered noise while the engine burns; call every frame with the thrust level. */
  function thrust(level) {
    if (!ctx || muted) {
      stopThrust();
      return;
    }
    try {
      if (!thrustSrc) {
        const len = ctx.sampleRate;
        const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
        thrustSrc = ctx.createBufferSource();
        thrustSrc.buffer = buffer;
        thrustSrc.loop = true;
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 420;
        thrustGain = ctx.createGain();
        thrustGain.gain.value = 0;
        thrustSrc.connect(filter);
        filter.connect(thrustGain);
        thrustGain.connect(master);
        thrustSrc.start();
      }
      thrustGain.gain.setTargetAtTime(level * 0.12, ctx.currentTime, 0.08);
    } catch {
      // See tone(): sound never breaks the game.
    }
  }

  function stopThrust() {
    if (thrustGain && ctx) {
      try {
        thrustGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
      } catch {
        // Ignore.
      }
    }
  }

  return {
    /** Call from a user gesture (launch, first key) so the context may start. */
    unlock: ensure,
    thrust,
    scanPing() { tone(880, 0.5, 'sine', 0.16, 1760); },
    scanTick() { tone(1320, 0.08, 'sine', 0.07); },
    discover() {
      // A rising three-note chime: a discovery landing.
      tone(523.25, 0.35, 'triangle', 0.18);
      setTimeout(() => tone(659.25, 0.35, 'triangle', 0.18), 90);
      setTimeout(() => tone(783.99, 0.6, 'triangle', 0.2), 180);
    },
    harvestTick() { tone(1900 + Math.random() * 500, 0.05, 'square', 0.035); },
    cache() { tone(660, 0.18, 'sine', 0.15, 990); },
    damage() { tone(110, 0.25, 'sawtooth', 0.22, 55); },
    refuel() { tone(440, 0.12, 'sine', 0.06, 660); },
    complete() {
      // A small fanfare for a finished survey.
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, i) => setTimeout(() => tone(freq, 0.7, 'triangle', 0.2), i * 130));
    },
    gameOver() {
      tone(220, 0.9, 'sawtooth', 0.16, 55);
      setTimeout(() => tone(165, 1.1, 'sawtooth', 0.14, 41), 200);
    },
    toggleMute() {
      muted = !muted;
      if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : 0.5, ctx.currentTime, 0.05);
      return muted;
    },
  };
}
