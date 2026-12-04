/* Kestrel — tiny synthesized sounds, made with the Web Audio API. No files. */
export function createAudio() {
  let context = null;
  let muted = false;

  function ensure() {
    if (!context) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
    }
    if (context.state === 'suspended') void context.resume();
    return context;
  }

  function blip(freq, seconds, type, gain) {
    if (muted) return;
    const ac = ensure();
    if (!ac) return;
    const osc = ac.createOscillator();
    const amp = ac.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    amp.gain.setValueAtTime(gain, ac.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + seconds);
    osc.connect(amp);
    amp.connect(ac.destination);
    osc.start();
    osc.stop(ac.currentTime + seconds);
  }

  return {
    get muted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    click() {
      blip(660, 0.08, 'sine', 0.08);
    },
    scanTick() {
      blip(880, 0.05, 'sine', 0.04);
    },
    scanned() {
      blip(523, 0.12, 'sine', 0.12);
      setTimeout(() => blip(784, 0.18, 'sine', 0.12), 110);
    },
    discovery() {
      blip(392, 0.14, 'triangle', 0.12);
      setTimeout(() => blip(587, 0.14, 'triangle', 0.12), 120);
      setTimeout(() => blip(880, 0.22, 'triangle', 0.12), 240);
    },
    hit() {
      blip(140, 0.2, 'sawtooth', 0.14);
    },
    flare() {
      blip(220, 0.3, 'sawtooth', 0.08);
    },
    complete() {
      [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => blip(f, 0.25, 'sine', 0.12), i * 140));
    },
  };
}
