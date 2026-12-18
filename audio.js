// audio.js：Web Audio API による外部ファイル不要のレトロ・ミーム効果音エンジン

const AudioFX = (() => {
  let ctx = null;
  let muted = false;

  function ensureContext() {
    if (muted) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function playTone(opts) {
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime + (opts.delay || 0);
    const dur = opts.dur || 0.12;
    const osc = ac.createOscillator();
    const gain = ac.createGain();

    osc.type = opts.type || "triangle";
    osc.frequency.setValueAtTime(opts.f1 || 440, now);
    if (opts.f2 && opts.f2 !== opts.f1) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.f2), now + dur);
    }

    const vol = opts.vol !== undefined ? opts.vol : 0.14;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  function playNoise(dur, freq, vol, delay) {
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime + (delay || 0);
    const bufferSize = Math.max(1, Math.floor(ac.sampleRate * dur));
    const buffer = ac.createBuffer(1, bufferSize, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const src = ac.createBufferSource();
    src.buffer = buffer;

    const filter = ac.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(freq || 900, now);
    filter.Q.setValueAtTime(1.5, now);

    const gain = ac.createGain();
    gain.gain.setValueAtTime(vol || 0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ac.destination);
    src.start(now);
  }

  return {
    unlock() {
      ensureContext();
    },
    isMuted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    wireShoot() {
      playTone({ type: "square", f1: 520, f2: 1180, dur: 0.09, vol: 0.1 });
      playTone({ type: "triangle", f1: 260, f2: 640, dur: 0.08, vol: 0.08, delay: 0.02 });
    },
    swingWhoosh() {
      playNoise(0.14, 720, 0.08, 0);
      playTone({ type: "sine", f1: 240, f2: 420, dur: 0.12, vol: 0.05 });
    },
    jump(isDouble) {
      if (isDouble) {
        playTone({ type: "triangle", f1: 420, f2: 880, dur: 0.12, vol: 0.13 });
      } else {
        playTone({ type: "triangle", f1: 280, f2: 560, dur: 0.11, vol: 0.12 });
      }
    },
    tearShoot() {
      playTone({ type: "sine", f1: 860, f2: 420, dur: 0.07, vol: 0.1 });
    },
    bananaShoot() {
      playTone({ type: "sawtooth", f1: 320, f2: 960, dur: 0.14, vol: 0.11 });
      playTone({ type: "triangle", f1: 640, f2: 1240, dur: 0.12, vol: 0.09, delay: 0.04 });
    },
    bananaSlipHit() {
      // コミカルな滑り音＋ヒット
      playTone({ type: "sine", f1: 350, f2: 1300, dur: 0.11, vol: 0.15 });
      playTone({ type: "sine", f1: 1200, f2: 480, dur: 0.11, vol: 0.12, delay: 0.09 });
      playNoise(0.08, 1200, 0.1, 0);
    },
    enemyHit() {
      playTone({ type: "square", f1: 300, f2: 180, dur: 0.07, vol: 0.09 });
    },
    cancelBullet() {
      playTone({ type: "sine", f1: 720, f2: 1080, dur: 0.06, vol: 0.08 });
    },
    damage() {
      playTone({ type: "sawtooth", f1: 420, f2: 120, dur: 0.24, vol: 0.15 });
      playNoise(0.14, 420, 0.12, 0.02);
    },
    happyCat() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, idx) => {
        playTone({ type: "triangle", f1: n, f2: n * 1.04, dur: 0.11, vol: 0.12, delay: idx * 0.065 });
      });
    },
    clearFanfare() {
      const melody = [
        [523.25, 0], [659.25, 0.09], [783.99, 0.18],
        [1046.5, 0.28], [783.99, 0.40], [1046.5, 0.50]
      ];
      melody.forEach(([f, d]) => {
        playTone({ type: "triangle", f1: f, f2: f, dur: 0.18, vol: 0.14, delay: d });
      });
    },
    gameOver() {
      const melody = [
        [392, 0], [369.99, 0.14], [349.23, 0.28], [293.66, 0.44]
      ];
      melody.forEach(([f, d]) => {
        playTone({ type: "sawtooth", f1: f, f2: f * 0.92, dur: 0.2, vol: 0.11, delay: d });
      });
    }
  };
})();
