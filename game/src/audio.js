// Synthesised sound: every effect is generated with WebAudio, no audio files.
// One job: whistle, kick, crowd cheer and UI blips, safe to call before any gesture.

export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.35;
      master.connect(ctx.destination);
    } catch (err) {
      ctx = null;
    }
    return ctx;
  }

  function tone(freq, seconds, type, gain, slideTo) {
    if (muted) return;
    const c = ensure();
    if (!c || c.state === 'suspended') return;
    try {
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, c.currentTime);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, c.currentTime + seconds);
      g.gain.setValueAtTime(gain || 0.2, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + seconds);
      osc.connect(g);
      g.connect(master);
      osc.start();
      osc.stop(c.currentTime + seconds + 0.02);
    } catch (err) { /* audio is decoration; never break the game */ }
  }

  function noise(seconds, gain, filterFreq) {
    if (muted) return;
    const c = ensure();
    if (!c || c.state === 'suspended') return;
    try {
      const len = Math.floor(c.sampleRate * seconds);
      const buffer = c.createBuffer(1, len, c.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = c.createBufferSource();
      src.buffer = buffer;
      const filter = c.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = filterFreq || 900;
      const g = c.createGain();
      g.gain.value = gain || 0.25;
      src.connect(filter);
      filter.connect(g);
      g.connect(master);
      src.start();
    } catch (err) { /* audio is decoration; never break the game */ }
  }

  return {
    unlock() { ensure(); },
    toggleMute() { muted = !muted; return muted; },
    isMuted() { return muted; },
    kick(power) {
      tone(150 + 60 * power, 0.09, 'sine', 0.5, 60);
      noise(0.06, 0.2 * power, 500);
    },
    pass() { tone(420, 0.06, 'triangle', 0.18, 300); },
    whistle(long) {
      tone(2350, 0.14, 'square', 0.12);
      setTimeout(() => tone(2350, long ? 0.5 : 0.14, 'square', 0.12), 170);
      if (long) setTimeout(() => tone(2350, 0.5, 'square', 0.12), 360);
    },
    goalCheer() {
      noise(1.6, 0.5, 700);
      tone(523, 0.4, 'triangle', 0.15, 784);
      setTimeout(() => tone(659, 0.4, 'triangle', 0.15, 988), 120);
    },
    click() { tone(880, 0.05, 'triangle', 0.12); },
    bounce() { tone(190, 0.05, 'sine', 0.1, 120); },
  };
}
