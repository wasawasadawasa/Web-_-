// src/audio.js：Geometry Dash 風 Web Audio API シーケンサー＆ビート同期＋高品位SEエンジン

const STAGE_TRACKS = [
  // Stage 1: NEON DISTRICT (128 BPM / Am - F - C - G)
  {
    bpm: 128,
    bass: [110, 110, 110, 110, 87.31, 87.31, 87.31, 87.31, 130.81, 130.81, 130.81, 130.81, 98.0, 98.0, 98.0, 98.0],
    arp: [
      440, 523.25, 659.25, 523.25, 440, 659.25, 783.99, 659.25,
      349.23, 440, 523.25, 440, 349.23, 523.25, 659.25, 523.25,
      523.25, 659.25, 783.99, 659.25, 523.25, 783.99, 1046.5, 783.99,
      392.0, 493.88, 587.33, 493.88, 392.0, 587.33, 783.99, 587.33
    ],
    wave: "sawtooth",
    cutoff: 1500
  },
  // Stage 2: VERTICAL SPIRE (138 BPM / Fm - Db - Ab - Eb)
  {
    bpm: 138,
    bass: [87.31, 87.31, 87.31, 87.31, 69.3, 69.3, 69.3, 69.3, 103.83, 103.83, 103.83, 103.83, 77.78, 77.78, 77.78, 77.78],
    arp: [
      349.23, 415.3, 523.25, 698.46, 523.25, 415.3, 622.25, 523.25,
      277.18, 349.23, 415.3, 554.37, 415.3, 349.23, 523.25, 415.3,
      415.3, 523.25, 622.25, 830.61, 622.25, 523.25, 698.46, 622.25,
      311.13, 392.0, 466.16, 622.25, 466.16, 392.0, 587.33, 466.16
    ],
    wave: "square",
    cutoff: 1750
  },
  // Stage 3: CORE APPROACH (145 BPM / Em - C - D - Bm)
  {
    bpm: 145,
    bass: [82.41, 82.41, 82.41, 82.41, 130.81, 130.81, 130.81, 130.81, 146.83, 146.83, 146.83, 146.83, 123.47, 123.47, 123.47, 123.47],
    arp: [
      329.63, 392.0, 493.88, 659.25, 783.99, 659.25, 493.88, 392.0,
      261.63, 329.63, 392.0, 523.25, 659.25, 523.25, 392.0, 329.63,
      293.66, 369.99, 440.0, 587.33, 739.99, 587.33, 440.0, 369.99,
      246.94, 293.66, 369.99, 493.88, 587.33, 493.88, 369.99, 293.66
    ],
    wave: "sawtooth",
    cutoff: 2000
  },
  // Stage 4: BOSS MAINFRAME CORE-0 (152 BPM / Dm - Bb - Gm - A7)
  {
    bpm: 152,
    bass: [73.42, 73.42, 146.83, 73.42, 116.54, 116.54, 116.54, 116.54, 98.0, 98.0, 196.0, 98.0, 110.0, 110.0, 138.59, 110.0],
    arp: [
      293.66, 349.23, 440.0, 587.33, 698.46, 587.33, 440.0, 587.33,
      233.08, 293.66, 349.23, 466.16, 587.33, 466.16, 349.23, 466.16,
      196.0, 233.08, 293.66, 392.0, 466.16, 392.0, 293.66, 392.0,
      220.0, 277.18, 329.63, 440.0, 554.37, 659.25, 554.37, 440.0
    ],
    wave: "sawtooth",
    cutoff: 2300
  }
];

class SynthAudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.bgmGain = null;
    this.sfxGain = null;
    this.compressor = null;
    this.noiseBuffer = null;

    this.muted = false;
    this.volume = 0.7;

    // シーケンサー状態
    this.trackIndex = 0;
    this.bpm = 128;
    this.playing = false;
    this.schedulerId = null;
    this.nextStepTime = 0;
    this.currentStep = 0;
    this.songStartPerf = performance.now() / 1000;
    this.songStartAudio = 0;
    this.intensity = 1.0; // ボス後半などで変化
  }

  initContext() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();

      // クリッピング完全防止用コンプレッサー
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.setValueAtTime(-14, this.ctx.currentTime);
      this.compressor.knee.setValueAtTime(18, this.ctx.currentTime);
      this.compressor.ratio.setValueAtTime(8, this.ctx.currentTime);
      this.compressor.attack.setValueAtTime(0.003, this.ctx.currentTime);
      this.compressor.release.setValueAtTime(0.14, this.ctx.currentTime);

      this.masterGain = this.ctx.createGain();
      this.bgmGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();

      this.bgmGain.gain.value = 0.36;
      this.sfxGain.gain.value = 0.72;

      this.bgmGain.connect(this.compressor);
      this.sfxGain.connect(this.compressor);
      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.applyVolume();
      this.buildNoiseBuffer();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  buildNoiseBuffer() {
    if (!this.ctx) return;
    const len = Math.floor(this.ctx.sampleRate * 0.4);
    this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  }

  applyVolume() {
    if (!this.masterGain || !this.ctx) return;
    const target = this.muted ? 0.0001 : this.volume;
    this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.015);
  }

  unlock() {
    this.initContext();
  }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.volume > 0 && this.muted) this.muted = false;
    this.applyVolume();
  }

  getVolume() {
    return this.volume;
  }

  toggleMute() {
    this.muted = !this.muted;
    this.applyVolume();
    return this.muted;
  }

  isMuted() {
    return this.muted;
  }

  setIntensity(val) {
    this.intensity = Math.max(0.6, Math.min(1.4, val));
  }

  // ポーズ中はBGM音量を滑らかに絞るダッキング演出
  setPauseDucking(paused) {
    if (!this.bgmGain || !this.ctx) return;
    this.bgmGain.gain.setTargetAtTime(paused ? 0.1 : 0.36, this.ctx.currentTime, 0.05);
  }

  // ステージ音楽開始（既存タイマーを確実にクリアして多重再生を防止）
  startMusic(trackIndex = 0) {
    this.stopMusic();
    this.trackIndex = Math.max(0, Math.min(STAGE_TRACKS.length - 1, trackIndex));
    const track = STAGE_TRACKS[this.trackIndex];
    this.bpm = track.bpm;
    this.currentStep = 0;
    this.playing = true;
    this.songStartPerf = performance.now() / 1000;

    const ac = this.initContext();
    if (ac) {
      this.nextStepTime = ac.currentTime + 0.05;
      this.songStartAudio = this.nextStepTime;
    }

    this.schedulerId = window.setInterval(() => this.scheduleAhead(), 25);
  }

  stopMusic() {
    this.playing = false;
    if (this.schedulerId !== null) {
      window.clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
  }

  scheduleAhead() {
    if (!this.playing || !this.ctx || this.ctx.state !== "running") return;
    const lookAhead = 0.11;
    const stepDur = 60 / this.bpm / 4; // 16分音符

    // タブ復帰などで時間が飛びすぎた場合は現在時刻に追いつかせる
    if (this.nextStepTime < this.ctx.currentTime - 0.25) {
      this.nextStepTime = this.ctx.currentTime + 0.03;
    }

    while (this.nextStepTime < this.ctx.currentTime + lookAhead) {
      this.scheduleStep(this.currentStep, this.nextStepTime, stepDur);
      this.nextStepTime += stepDur;
      this.currentStep = (this.currentStep + 1) % 32;
    }
  }

  scheduleStep(step, time, stepDur) {
    const track = STAGE_TRACKS[this.trackIndex];
    const beatInBar = Math.floor((step % 16) / 4);
    const sub = step % 4;

    // 1. 四つ打ちキック（毎拍頭）
    if (sub === 0) {
      this.synthKick(time);
    }

    // 2. スネア（2拍目・4拍目）
    if (sub === 0 && (beatInBar === 1 || beatInBar === 3)) {
      this.synthSnare(time);
    }

    // 3. 裏打ちハイハット
    if (sub === 2 || (this.intensity > 1.1 && sub === 3)) {
      this.synthHat(time, sub === 2 ? 0.065 : 0.035);
    }

    // 4. ポンピング・ベース（8分音符）
    if (step % 2 === 0) {
      const bassFreq = track.bass[Math.floor(step / 2) % track.bass.length];
      this.synthBass(time, bassFreq, stepDur * 1.85);
    }

    // 5. アルペジオシンセ（16分音符）
    const arpFreq = track.arp[step % track.arp.length];
    this.synthArp(time, arpFreq, stepDur * 0.85, track.wave, track.cutoff * this.intensity);
  }

  synthKick(time) {
    const ac = this.ctx;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(145, time);
    osc.frequency.exponentialRampToValueAtTime(38, time + 0.11);
    gain.gain.setValueAtTime(0.45, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.14);
    osc.connect(gain);
    gain.connect(this.bgmGain);
    osc.start(time);
    osc.stop(time + 0.15);
  }

  synthSnare(time) {
    if (!this.noiseBuffer) return;
    const ac = this.ctx;
    const src = ac.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ac.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.setValueAtTime(1100, time);
    const gain = ac.createGain();
    gain.gain.setValueAtTime(0.18, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.11);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.bgmGain);
    src.start(time);
    src.stop(time + 0.12);
  }

  synthHat(time, vol) {
    if (!this.noiseBuffer) return;
    const ac = this.ctx;
    const src = ac.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ac.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.setValueAtTime(6500, time);
    const gain = ac.createGain();
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.045);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.bgmGain);
    src.start(time);
    src.stop(time + 0.05);
  }

  synthBass(time, freq, dur) {
    const ac = this.ctx;
    const osc = ac.createOscillator();
    const filter = ac.createBiquadFilter();
    const gain = ac.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(freq, time);
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(520, time);
    filter.frequency.exponentialRampToValueAtTime(180, time + dur);
    gain.gain.setValueAtTime(0.22, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.bgmGain);
    osc.start(time);
    osc.stop(time + dur + 0.01);
  }

  synthArp(time, freq, dur, wave, cutoff) {
    const ac = this.ctx;
    const osc = ac.createOscillator();
    const filter = ac.createBiquadFilter();
    const gain = ac.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, time);
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(Math.min(4000, cutoff), time);
    gain.gain.setValueAtTime(0.11, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.bgmGain);
    osc.start(time);
    osc.stop(time + dur + 0.01);
  }

  // 全ビジュアル・パルスレーザー同期用のビート状態を取得（ミュート・ロック前でも滑らかに刻む）
  getBeatState() {
    const beatDur = 60 / this.bpm;
    let elapsed;
    if (this.ctx && this.ctx.state === "running" && this.playing) {
      elapsed = Math.max(0, this.ctx.currentTime - this.songStartAudio);
    } else {
      elapsed = Math.max(0, performance.now() / 1000 - this.songStartPerf);
    }
    const totalBeats = elapsed / beatDur;
    const beatPhase = totalBeats % 1;
    const barBeat = Math.floor(totalBeats) % 4;
    // 拍の頭で 1.0 → 急速に減衰するキレのあるパルス
    const beatPulse = Math.pow(Math.max(0, 1 - beatPhase * 2.2), 2.2);
    return { beatPhase, beatPulse, barBeat, totalBeats, bpm: this.bpm };
  }

  // ===== SFX 群 =====
  tone({ type = "triangle", f1 = 440, f2 = 440, dur = 0.1, vol = 0.16, delay = 0 }) {
    const ac = this.initContext();
    if (!ac || this.muted) return;
    const now = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f1, now);
    if (f2 !== f1) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(25, f2), now + dur);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  noise(dur = 0.1, freq = 900, vol = 0.12, delay = 0) {
    const ac = this.initContext();
    if (!ac || !this.noiseBuffer || this.muted) return;
    const now = ac.currentTime + delay;
    const src = ac.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ac.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(freq, now);
    filter.Q.setValueAtTime(1.5, now);
    const gain = ac.createGain();
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(now);
    src.stop(now + dur + 0.02);
  }

  jump(isDouble = false) {
    this.tone({ type: "triangle", f1: isDouble ? 480 : 320, f2: isDouble ? 960 : 620, dur: 0.1, vol: 0.17 });
  }
  dash() {
    this.noise(0.14, 1500, 0.2);
    this.tone({ type: "sawtooth", f1: 680, f2: 240, dur: 0.12, vol: 0.14 });
  }
  wireAttach() {
    this.tone({ type: "square", f1: 720, f2: 1480, dur: 0.065, vol: 0.14 });
    this.tone({ type: "triangle", f1: 380, f2: 880, dur: 0.07, vol: 0.1, delay: 0.015 });
  }
  wireRelease() {
    this.noise(0.11, 880, 0.11);
    this.tone({ type: "sine", f1: 300, f2: 560, dur: 0.09, vol: 0.09 });
  }
  shootNormal() {
    this.tone({ type: "sine", f1: 940, f2: 460, dur: 0.06, vol: 0.13 });
  }
  shootPower() {
    this.tone({ type: "sawtooth", f1: 380, f2: 1180, dur: 0.13, vol: 0.16 });
    this.tone({ type: "triangle", f1: 760, f2: 1520, dur: 0.11, vol: 0.13, delay: 0.025 });
  }
  shieldBounce() {
    this.tone({ type: "square", f1: 1100, f2: 1650, dur: 0.06, vol: 0.13 });
  }
  hit() {
    this.tone({ type: "square", f1: 320, f2: 160, dur: 0.065, vol: 0.13 });
  }
  cancelBullet() {
    this.tone({ type: "sine", f1: 820, f2: 1260, dur: 0.055, vol: 0.12 });
  }
  defeat(isChain = false) {
    const f = isChain ? 620 : 440;
    this.tone({ type: "triangle", f1: f, f2: f * 2.0, dur: 0.13, vol: 0.18 });
    this.noise(0.08, 1400, 0.14);
  }
  damage() {
    this.tone({ type: "sawtooth", f1: 360, f2: 95, dur: 0.22, vol: 0.2 });
    this.noise(0.14, 420, 0.16, 0.01);
  }
  jumpPad() {
    this.tone({ type: "sine", f1: 280, f2: 1180, dur: 0.18, vol: 0.18 });
    this.tone({ type: "triangle", f1: 420, f2: 1480, dur: 0.15, vol: 0.12, delay: 0.03 });
  }
  boostRing() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this.tone({ type: "triangle", f1: f, f2: f * 1.04, dur: 0.14, vol: 0.15, delay: i * 0.035 });
    });
  }
  checkpoint() {
    this.tone({ type: "triangle", f1: 587.33, f2: 880, dur: 0.12, vol: 0.16 });
    this.tone({ type: "triangle", f1: 880, f2: 1174.66, dur: 0.16, vol: 0.16, delay: 0.08 });
  }
  tutorialDone() {
    this.tone({ type: "sine", f1: 659.25, f2: 987.77, dur: 0.11, vol: 0.14 });
    this.tone({ type: "sine", f1: 987.77, f2: 1318.51, dur: 0.14, vol: 0.14, delay: 0.07 });
  }
  bossPhase() {
    this.tone({ type: "sawtooth", f1: 160, f2: 520, dur: 0.32, vol: 0.18 });
    this.noise(0.25, 650, 0.18, 0.04);
  }
  bossExplode() {
    for (let i = 0; i < 4; i++) {
      this.noise(0.2, 500 + i * 250, 0.22, i * 0.14);
      this.tone({ type: "sawtooth", f1: 240 - i * 35, f2: 45, dur: 0.24, vol: 0.18, delay: i * 0.14 });
    }
  }
  clear() {
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
      this.tone({ type: "triangle", f1: f, f2: f * 1.02, dur: 0.18, vol: 0.18, delay: i * 0.085 });
    });
  }
  gameover() {
    [392, 369.99, 349.23, 293.66].forEach((f, i) => {
      this.tone({ type: "sawtooth", f1: f, f2: f * 0.94, dur: 0.2, vol: 0.14, delay: i * 0.13 });
    });
  }
}

export const audio = new SynthAudioEngine();
