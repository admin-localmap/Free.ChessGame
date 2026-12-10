const AudioCtx = window.AudioContext || window.webkitAudioContext;
let audioCtx = null;

function playSound(type) {
  try {
    if (!audioCtx) audioCtx = new AudioCtx();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const now = audioCtx.currentTime;
    const playTone = (f1, f2, dur, wave, vol = 0.4, delay = 0) => {
      const osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(f1, now + delay);
      if (f2) osc.frequency.exponentialRampToValueAtTime(f2, now + delay + dur);
      gain.gain.setValueAtTime(vol, now + delay);
      gain.gain.exponentialRampToValueAtTime(0.001, now + delay + dur);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(now + delay);
      osc.stop(now + delay + dur + 0.01);
    };
    if (type === 'move') { playTone(150, 48, 0.065, 'sine', 0.55); playTone(320, 90, 0.03, 'triangle', 0.25); }
    else if (type === 'capture') { playTone(220, 50, 0.09, 'triangle', 0.6); playTone(480, 110, 0.06, 'sawtooth', 0.3, 0.015); }
    else if (type === 'check') {
      if (navigator.vibrate) navigator.vibrate(180);
      playTone(587.33, 587.33, 0.09, 'sine', 0.4); playTone(440, 440, 0.14, 'sine', 0.4, 0.08);
    } else if (type === 'checkmate') {
      if (navigator.vibrate) navigator.vibrate(400);
      new Array(523.25, 659.25, 783.99, 1046.5).forEach((f, i) => playTone(f, f, 0.28, 'triangle', 0.4, i * 0.09));
    }
  } catch (e) {}
}

function triggerMoveFeedback(move, engine) {
  const nextMoves = engine.legalMoves(), inCheck = engine.isInCheck(engine.board, engine.turn);
  if (nextMoves.length === 0 && inCheck) playSound('checkmate');
  else if (inCheck) playSound('check');
  else if (move.captured) playSound('capture');
  else playSound('move');
}

function getPieceSVG(color, type) {
  const fill = color === 'w' ? '#ffffff' : '#3a3835', stroke = color === 'w' ? '#262421' : '#111111', hi = color === 'w' ? '#e5e5e5' : '#575450';
  const shapes = {
    p: `<circle cx="22.5" cy="14" r="5.5"/><path d="M14 36h17l-2-9c0-3-2.5-5-6.5-5s-6.5 2-6.5 5l-2 9z"/><rect x="11" y="36" width="23" height="4" rx="1.5"/>`,
    r: `<path d="M12 11h4v4h4v-4h5v4h4v-4h4v7l-3 3v13l3 3v3H12v-3l3-3V21l-3-3v-7z"/><rect x="10" y="37" width="25" height="4" rx="1.5"/>`,
    n: `<path d="M14 37h19v-4l-3-3c1-6 3-11 1-16-2-4-6-5-9-5l-2-3-2 4c-4 1-7 5-7 9 0 3 2 5 5 5l3-1c-1 4-5 6-5 10v4z"/><circle cx="17" cy="16" r="1.3" fill="${stroke}"/><rect x="11" y="37" width="23" height="4" rx="1.5"/>`,
    b: `<circle cx="22.5" cy="9" r="2.5"/><path d="M22.5 12c-5 4-7 9-5 15l-3 8h16l-3-8c2-6 0-11-5-15z"/><path d="M19 20h7M22.5 16.5v7" stroke="${hi}" stroke-width="2"/><rect x="11" y="36" width="23" height="4" rx="1.5"/>`,
    q: `<circle cx="9" cy="14" r="2"/><circle cx="16" cy="10" r="2"/><circle cx="22.5" cy="8" r="2"/><circle cx="29" cy="10" r="2"/><circle cx="36" cy="14" r="2"/><path d="M10 16l4 18h17l4-18-6 8-6.5-12-6.5 12-6-8z"/><rect x="11" y="35" width="23" height="4.5" rx="1.5"/>`,
    k: `<path d="M22.5 6v6M19.5 9h6" stroke-width="2.6"/><path d="M14 35h17l3-14c0-4-4-7-11.5-7S11 17 11 21l3 14z"/><rect x="11" y="36" width="23" height="4.5" rx="1.5"/>`
  };
  return `<svg class="piece-svg" viewBox="0 0 45 45" fill="${fill}" stroke="${stroke}" stroke-width="2.2" stroke-linejoin="round">${shapes[type]}</svg>`;
}

const PUZZLES = new Array(
  { fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', sol: '7,3,0,3', desc: 'White to move — Mate in 1!' },
  { fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 0 1', sol: '3,7,1,5', desc: 'Scholar’s Mate — Capture on f7!' },
  { fen: '4r1k1/5ppp/8/8/8/2B5/5PPP/4R1K1 w - - 0 1', sol: '7,4,0,4', desc: 'Back-Rank Tactics — Capture the Rook!' }
);

let profile = JSON.parse(localStorage.getItem('chess_profile')) || {
  name: 'BLUND3R_PRO', avatar: '😎', xp: 40, level: 1, streak: 1,
  ratings: { daily: 750, rapid: 800, blitz: 650, puzzle: 600 }, games: new Array()
};

function saveProfile() { localStorage.setItem('chess_profile', JSON.stringify(profile)); refreshDashboard(); }
function addXP(pts) { profile.xp += pts; while (profile.xp >= 100) { profile.xp -= 100; profile.level += 1; } saveProfile(); }

function refreshDashboard() {
  document.getElementById('hdr-username').textContent = profile.name;
  document.getElementById('hdr-avatar').textContent = profile.avatar;
  document.getElementById('hdr-streak').textContent = profile.streak;
  document.getElementById('hdr-level').textContent = profile.level;
  document.getElementById('xp-fill').style.width = `${profile.xp}%`;
  document.getElementById('puzzle-rating').textContent = profile.ratings.puzzle;
  document.getElementById('rate-daily').textContent = profile.ratings.daily;
  document.getElementById('rate-rapid').textContent = profile.ratings.rapid;
  document.getElementById('rate-blitz').textContent = profile.ratings.blitz;
  document.getElementById('bottom-name').textContent = profile.name;
  document.getElementById('bottom-avatar').textContent = profile.avatar;
  document.getElementById('games-count').textContent = profile.games.length;
  if (profile.games.length) {
    const g = profile.games.at(0);
    document.getElementById('last-game-title').textContent = `${g.result} vs ${g.opponent}`;
    document.getElementById('last-game-sub').textContent = `${g.moves.length} moves • ${g.date}`;
  }
}

function openProfile() {
  document.getElementById('modal-title').textContent = 'Your Profile & Progress';
  document.getElementById('modal-body').innerHTML = `<label class="muted">Username</label><input id="edit-name" class="input-box" value="${profile.name}" /><div class="hist-item"><span>Level ${profile.level} (${profile.xp}/100 XP)</span><span>🔥 ${profile.streak} Day Streak</span></div><div class="hist-item"><span>Rapid Rating</span><span class="bold">${profile.ratings.rapid}</span></div><div class="hist-item"><span>Puzzle Rating</span><span class="bold">${profile.ratings.puzzle}</span></div><button class="btn-play-big" onclick="saveName()">Save Profile</button>`;
  document.getElementById('modal-overlay').classList.remove('hidden');
}

function saveName() { const val = document.getElementById('edit-name').value.trim(); if (val) profile.name = val; saveProfile(); closeModal(); }

function openHistory() {
  document.getElementById('modal-title').textContent = 'Game History & Review';
  document.getElementById('modal-body').innerHTML = !profile.games.length
    ? 'Finish a game against a bot or friend to unlock Game Review!'
    : profile.games.map((g, i) => `<div class="hist-item" onclick="startReview(${i})"><div><div class="bold">${g.result} vs ${g.opponent}</div><div class="muted">${g.moves.join(' ')}</div></div><span class="review-tag">Analyze ›</span></div>`).join('');
  document.getElementById('modal-overlay').classList.remove('hidden');
}

function closeModal(e) { if (!e || e.target.id === 'modal-overlay') document.getElementById('modal-overlay').classList.add('hidden'); }
function closeGameOver(e) { if (!e || e.target.id === 'gameover-modal') document.getElementById('gameover-modal').classList.add('hidden'); }
function reviewLastGame() { closeGameOver(); if (profile.games.length) startReview(0); }

function loadNextPuzzle(keep = false) {
  if (!keep) puzzleIdx = (puzzleIdx + 1) % PUZZLES.length;
  const p = PUZZLES.at(puzzleIdx); engine.loadFEN(p.fen);
  selected = null; validTargets = new Array(); lastMove = null; flipped = false;
  document.getElementById('top-name').textContent = `Puzzle #${puzzleIdx + 1}`; render(); statusEl.textContent = p.desc;
}

function showPuzzleHint() {
  const parts = PUZZLES.at(puzzleIdx).sol.split(',').map(Number);
  selected = { r: parts.at(0), c: parts.at(1) };
  validTargets = engine.legalMoves().filter(m => m.fr === selected.r && m.fc === selected.c);
  render(); statusEl.textContent = '💡 Hint: Move the highlighted piece!';
}

function stepHistory(dir) {
  if (mode === 'review') {
    reviewStep = Math.max(0, Math.min(reviewMoves.length - 1, reviewStep + dir));
    engine.board = engine.cloneBoard(reviewMoves.at(reviewStep));
    const ev = (engine.evaluate() / 100).toFixed(1);
    statusEl.textContent = `Move ${reviewStep}/${reviewMoves.length - 1} • Eval: ${ev > 0 ? '+' + ev : ev}`;
    render(); return;
  }
  if (dir === -1) { engine.undo(); if (mode === 'play') engine.undo(); selected = null; validTargets = new Array(); lastMove = null; render(); }
}

function startReview(idx) {
  closeModal(); const g = profile.games.at(idx); if (!g?.historyMoves?.length) return;
  mode = 'review'; reviewMoves = g.historyMoves; reviewStep = 0;
  document.getElementById('view-home').classList.add('hidden'); document.getElementById('view-game').classList.remove('hidden');
  document.getElementById('game-mode-title').textContent = '🔍 Game Review';
  document.getElementById('game-footer').classList.remove('hidden'); document.getElementById('puzzle-footer').classList.add('hidden');
  engine.board = engine.cloneBoard(reviewMoves.at(0)); render(); statusEl.textContent = 'Tap Back / Forward below to analyze moves';
}
