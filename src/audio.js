/**
 * Retro procedural Web Audio API sound effects.
 */
export function createAudio() {
  let ctx = null;
  let muted = false;

  function ensureContext() {
    if (muted) return null;
    try {
      if (!ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        ctx = new AudioCtx();
      }
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      return ctx;
    } catch {
      return null;
    }
  }

  function tone(freqStart, freqEnd, duration, type = 'square', gainPeak = 0.14, delay = 0) {
    const audioCtx = ensureContext();
    if (!audioCtx) return;
    try {
      const now = audioCtx.currentTime + delay;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(gainPeak, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {
      // Ignore audio failures when browser blocks playback.
    }
  }

  return {
    setMuted(value) {
      muted = Boolean(value);
    },
    isMuted() {
      return muted;
    },
    playSwordSwing() {
      tone(380, 140, 0.11, 'triangle', 0.12);
    },
    playHit() {
      tone(190, 65, 0.14, 'sawtooth', 0.18);
    },
    playDoor() {
      tone(110, 165, 0.18, 'triangle', 0.12);
    },
    playAlert() {
      tone(520, 740, 0.12, 'square', 0.11);
      tone(680, 880, 0.12, 'square', 0.1, 0.09);
    },
    playPlayerHurt() {
      tone(150, 60, 0.2, 'sawtooth', 0.2);
    },
    playTreasure() {
      tone(523, 523, 0.1, 'triangle', 0.15, 0);
      tone(659, 659, 0.1, 'triangle', 0.15, 0.09);
      tone(784, 1046, 0.24, 'triangle', 0.17, 0.18);
    },
    playPotion() {
      tone(340, 680, 0.2, 'sine', 0.14);
    },
    playVictory() {
      tone(440, 440, 0.12, 'triangle', 0.14, 0);
      tone(554, 554, 0.12, 'triangle', 0.14, 0.12);
      tone(659, 659, 0.12, 'triangle', 0.14, 0.24);
      tone(880, 880, 0.3, 'triangle', 0.16, 0.36);
    },
    playGameOver() {
      tone(280, 210, 0.18, 'sawtooth', 0.13, 0);
      tone(210, 140, 0.22, 'sawtooth', 0.13, 0.18);
      tone(140, 75, 0.35, 'sawtooth', 0.14, 0.38);
    },
  };
}

