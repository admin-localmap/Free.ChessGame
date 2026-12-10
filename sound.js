const AudioCtx = window.AudioContext || window.webkitAudioContext;
let audioCtx = null;

function playSound(type) {
  try {
    if (!audioCtx) audioCtx = new AudioCtx();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const now = audioCtx.currentTime;

    const tone = (freq1, freq2, dur, wave, delay = 0) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(freq1, now + delay);
      if (freq2) osc.frequency.exponentialRampToValueAtTime(freq2, now + delay + dur);
      gain.gain.setValueAtTime(0.35, now + delay);
      gain.gain.exponentialRampToValueAtTime(0.01, now + delay + dur);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(now + delay);
      osc.stop(now + delay + dur + 0.01);
    };

    if (type === 'move') tone(160, 65, 0.08, 'triangle');
    else if (type === 'capture') tone(240, 55, 0.12, 'sawtooth');
    else if (type === 'check') {
      if (navigator.vibrate) navigator.vibrate([120, 60, 120]);
      tone(520, null, 0.1, 'sine', 0);
      tone(390, null, 0.12, 'sine', 0.09);
    } else if (type === 'checkmate') {
      if (navigator.vibrate) navigator.vibrate([200, 80, 200, 80, 350]);
      [440, 554, 659, 880].forEach((f, i) => tone(f, null, 0.3, 'triangle', i * 0.1));
    }
  } catch (e) {}
}

function triggerMoveFeedback(move, engine) {
  const nextMoves = engine.legalMoves();
  const inCheck = engine.isInCheck(engine.board, engine.turn);
  if (nextMoves.length === 0 && inCheck) playSound('checkmate');
  else if (inCheck) playSound('check');
  else if (move.captured) playSound('capture');
  else playSound('move');
}
