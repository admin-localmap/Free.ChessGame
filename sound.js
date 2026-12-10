const SoundFX = (() => {
  let ctx = null;

  function ac() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') {
      ctx.resume();
    }
    return ctx;
  }

  function woodTap(freq, dur, delay, vol) {
    const c = ac();
    const t = c.currentTime + (delay || 0);
    const osc = c.createOscillator();
    const flt = c.createBiquadFilter();
    const gain = c.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq * 0.45), t + dur);

    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(780, t);

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(vol || 0.25, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0008, t + dur);

    osc.connect(flt);
    flt.connect(gain);
    gain.connect(c.destination);

    osc.start(t);
    osc.stop(t + dur + 0.015);
  }

  return {
    move() {
      woodTap(230, 0.075, 0, 0.28);
    },
    capture() {
      woodTap(260, 0.06, 0, 0.26);
      woodTap(340, 0.07, 0.055, 0.26);
    },
    check() {
      woodTap(523.25, 0.16, 0, 0.14);
      woodTap(659.25, 0.22, 0.11, 0.14);
      if (navigator.vibrate) {
        navigator.vibrate(120);
      }
    },
    mate() {
      [523.25, 659.25, 783.99, 1046.5].forEach((n, idx) => {
        woodTap(n, 0.36, idx * 0.07, 0.14);
      });
      if (navigator.vibrate) {
        navigator.vibrate([70, 50, 140]);
      }
    }
  };
})();
