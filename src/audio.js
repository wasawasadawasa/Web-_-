// src/audio.js：Web Audio API による外部素材ゼロの効果音エンジン

class AudioEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  unlock() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  isMuted() {
    return this.muted;
  }

  tone({ type = "triangle", f1 = 440, f2 = 440, dur = 0.1, vol = 0.12, delay = 0 }) {
    const ac = this.unlock();
    if (!ac) return;
    const now = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const gain = ac.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(f1, now);
    if (f2 !== f1) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(25, f2), now + dur);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  noise(dur = 0.1, freq = 900, vol = 0.08, delay = 0) {
    const ac = this.unlock();
    if (!ac) return;
    const now = ac.currentTime + delay;
    const size = Math.max(1, Math.floor(ac.sampleRate * dur));
    const buf = ac.createBuffer(1, size, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < size; i++) data[i] = Math.random() * 2 - 1;

    const src = ac.createBufferSource();
    src.buffer = buf;

    const filter = ac.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(freq, now);
    filter.Q.setValueAtTime(1.4, now);

    const gain = ac.createGain();
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ac.destination);
    src.start(now);
  }

  jump(isDouble = false) {
    this.tone({
      type: "triangle",
      f1: isDouble ? 440 : 300,
      f2: isDouble ? 880 : 600,
      dur: 0.11,
      vol: 0.12
    });
  }

  wireAttach() {
    this.tone({ type: "square", f1: 540, f2: 1120, dur: 0.08, vol: 0.09 });
    this.tone({ type: "triangle", f1: 320, f2: 680, dur: 0.07, vol: 0.07, delay: 0.015 });
  }

  wireRelease() {
    this.noise(0.12, 760, 0.07);
    this.tone({ type: "sine", f1: 280, f2: 490, dur: 0.1, vol: 0.06 });
  }

  shootNormal() {
    this.tone({ type: "sine", f1: 860, f2: 440, dur: 0.065, vol: 0.09 });
  }

  shootPower() {
    this.tone({ type: "sawtooth", f1: 340, f2: 1020, dur: 0.13, vol: 0.11 });
    this.tone({ type: "triangle", f1: 680, f2: 1320, dur: 0.11, vol: 0.08, delay: 0.03 });
  }

  hit() {
    this.tone({ type: "square", f1: 300, f2: 170, dur: 0.065, vol: 0.09 });
  }

  cancelBullet() {
    this.tone({ type: "sine", f1: 780, f2: 1160, dur: 0.055, vol: 0.08 });
  }

  defeat(isChain = false) {
    const base = isChain ? 580 : 420;
    this.tone({ type: "triangle", f1: base, f2: base * 1.9, dur: 0.13, vol: 0.13 });
    this.noise(0.08, 1250, 0.09);
  }

  damage() {
    this.tone({ type: "sawtooth", f1: 380, f2: 110, dur: 0.22, vol: 0.14 });
    this.noise(0.14, 420, 0.11, 0.02);
  }

  clear() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((f, i) => {
      this.tone({ type: "triangle", f1: f, f2: f * 1.02, dur: 0.17, vol: 0.13, delay: i * 0.085 });
    });
  }

  gameover() {
    const notes = [392, 369.99, 349.23, 293.66];
    notes.forEach((f, i) => {
      this.tone({ type: "sawtooth", f1: f, f2: f * 0.94, dur: 0.19, vol: 0.1, delay: i * 0.13 });
    });
  }
}

export const audio = new AudioEngine();
