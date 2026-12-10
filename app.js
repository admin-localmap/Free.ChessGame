const engine = new ChessEngine(), boardEl = document.getElementById('board');
const statusEl = document.getElementById('status'), moveListEl = document.getElementById('move-list');

let mode = 'play', selected = null, validTargets = new Array(), lastMove = null;
let flipped = false, botDepth = 2, puzzleIdx = 0, timeW = 600, timeB = 600, timerId = null;
let reviewMoves = new Array(), reviewStep = 0, gameRecorded = false;

function goTab(tab) {
  document.querySelectorAll('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  if (tab === 'home') { document.getElementById('view-home').classList.remove('hidden'); document.getElementById('view-game').classList.add('hidden'); refreshDashboard(); }
  else if (tab === 'puzzles') startMatch('puzzle', 2);
  else if (tab === 'pass') startMatch('pass', 2);
}

function startMatch(newMode, depth = 2) {
  mode = newMode; botDepth = depth; flipped = false;
  document.getElementById('view-home').classList.add('hidden'); document.getElementById('view-game').classList.remove('hidden');
  document.getElementById('game-footer').classList.toggle('hidden', newMode === 'puzzle');
  document.getElementById('puzzle-footer').classList.toggle('hidden', newMode !== 'puzzle');
  document.getElementById('difficulty').classList.toggle('hidden', newMode !== 'play');
  if (newMode === 'puzzle') { document.getElementById('game-mode-title').textContent = '🧩 Tactical Puzzles'; loadNextPuzzle(true); }
  else if (newMode === 'pass') { document.getElementById('game-mode-title').textContent = '👥 Play in Person'; document.getElementById('top-name').textContent = 'Opponent'; resetGame(); }
  else { document.getElementById('game-mode-title').textContent = '🤖 Play vs Bot'; document.getElementById('difficulty').value = String(depth); changeDifficulty(); resetGame(); }
}

function startTimer() {
  clearInterval(timerId);
  timerId = setInterval(() => {
    if ((mode !== 'play' && mode !== 'pass') || !engine.legalMoves().length) return;
    if (engine.turn === 'w') timeW = Math.max(0, timeW - 1); else timeB = Math.max(0, timeB - 1);
    updateClocks();
  }, 1000);
}

function updateClocks() {
  const fmt = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  document.getElementById('clock-w').textContent = fmt(timeW); document.getElementById('clock-b').textContent = fmt(timeB);
  document.getElementById('clock-w').classList.toggle('active-clock', engine.turn === 'w');
  document.getElementById('clock-b').classList.toggle('active-clock', engine.turn === 'b');
}

function updateMaterialAndEval() {
  const vals = { p: 1, n: 3, b: 3, r: 5, q: 9 }, start = { p: 8, n: 2, b: 2, r: 2, q: 1 };
  const sym = { w: { p: '♙', n: '♘', b: '♗', r: '♖', q: '♕' }, b: { p: '♟', n: '♞', b: '♝', r: '♜', q: '♛' } };
  const cur = { w: { p: 0, n: 0, b: 0, r: 0, q: 0 }, b: { p: 0, n: 0, b: 0, r: 0, q: 0 } };
  let matW = 0, matB = 0;
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    const p = engine.board.at(r).at(c);
    if (p && p.t !== 'k') { cur[p.c][p.t]++; if (p.c === 'w') matW += vals[p.t]; else matB += vals[p.t]; }
  }
  let capByW = '', capByB = '';
  for (const t of new Array('q', 'r', 'b', 'n', 'p')) {
    capByW += sym.b[t].repeat(Math.max(0, start[t] - cur.b[t]));
    capByB += sym.w[t].repeat(Math.max(0, start[t] - cur.w[t]));
  }
  const diff = matW - matB;
  document.getElementById('captured-bottom').textContent = `${capByW} ${diff > 0 ? '+' + diff : ''}`;
  document.getElementById('captured-top').textContent = `${capByB} ${diff < 0 ? '+' + Math.abs(diff) : ''}`;
  const score = engine.evaluate() / 100;
  document.getElementById('eval-fill').style.height = `${50 + (Math.max(-10, Math.min(10, score)) / 10) * 45}%`;
  document.getElementById('eval-text').textContent = (score > 0 ? '+' : '') + score.toFixed(1);
}

function render() {
  boardEl.innerHTML = '';
  const moves = engine.legalMoves(), inCheck = engine.isInCheck(engine.board, engine.turn);
  const isMate = moves.length === 0 && inCheck, kingPos = inCheck ? engine.findKing(engine.board, engine.turn) : null;
  for (let i = 0; i < 64; i++) {
    const r = flipped ? 7 - Math.floor(i / 8) : Math.floor(i / 8), c = flipped ? 7 - (i % 8) : i % 8;
    const sq = document.createElement('div');
    sq.className = 'sq ' + ((r + c) % 2 === 0 ? 'light' : 'dark');
    if (selected?.r === r && selected?.c === c) sq.classList.add('selected');
    if (lastMove && ((lastMove.fr === r && lastMove.fc === c) || (lastMove.tr === r && lastMove.tc === c))) sq.classList.add('last-move');
    if (kingPos?.r === r && kingPos?.c === c) sq.classList.add('in-check');
    if (validTargets.some(m => m.tr === r && m.tc === c)) sq.classList.add('hint');
    if (i % 8 === 0) sq.insertAdjacentHTML('beforeend', `<span class="coord-rank">${8 - r}</span>`);
    if (Math.floor(i / 8) === 7) sq.insertAdjacentHTML('beforeend', `<span class="coord-file">${String.fromCharCode(97 + c)}</span>`);
    const p = engine.board.at(r).at(c);
    if (p) {
      sq.insertAdjacentHTML('beforeend', getPieceSVG(p.c, p.t));
      if (isMate && p.t === 'k') sq.insertAdjacentHTML('beforeend', p.c === engine.turn ? '<span class="mate-badge mate-lose">#</span>' : '<span class="mate-badge mate-win">👑</span>');
    }
    sq.onclick = () => handleSquareClick(r, c);
    boardEl.appendChild(sq);
  }
  updateMaterialAndEval(); updateClocks();
  let pgnText = '';
  for (let i = 0; i < engine.pgn.length; i += 2) pgnText += `${i / 2 + 1}. ${engine.pgn.at(i)} ${engine.pgn.at(i + 1) || ''}  `;
  moveListEl.textContent = pgnText || 'Tap a piece to begin...';
  if (mode === 'play' || mode === 'pass') {
    if (!moves.length) {
      const winner = engine.turn === 'w' ? 'Black' : 'White', res = inCheck ? (engine.turn === 'w' ? 'Loss' : 'Win') : 'Draw';
      statusEl.textContent = inCheck ? `${winner} Won by Checkmate!` : 'Draw by Stalemate!';
      recordCompletedGame(res, inCheck ? `${winner} Won` : 'Draw', inCheck ? 'by Checkmate' : 'by Stalemate');
    } else statusEl.textContent = `${engine.turn === 'w' ? 'White' : 'Black'} to move${inCheck ? ' — Check!' : ''}`;
  }
}

function recordCompletedGame(result, title, sub) {
  if (gameRecorded || !engine.pgn.length) return;
  gameRecorded = true;
  profile.ratings.rapid = Math.max(100, profile.ratings.rapid + (result === 'Win' ? 14 : result === 'Loss' ? -10 : 2));
  const boards = engine.history.map(h => h.board); boards.push(engine.cloneBoard(engine.board));
  profile.games.unshift({ result, opponent: document.getElementById('top-name').textContent, moves: engine.pgn.slice(), historyMoves: boards, date: new Date().toLocaleDateString() });
  addXP(result === 'Win' ? 40 : 15);
  document.getElementById('go-title').textContent = title; document.getElementById('go-sub').textContent = sub;
  setTimeout(() => document.getElementById('gameover-modal').classList.remove('hidden'), 650);
}

function handleSquareClick(r, c) {
  if (mode === 'review' || (mode === 'play' && engine.turn === 'b')) return;
  const move = validTargets.find(m => m.tr === r && m.tc === c);
  if (move) {
    if (mode === 'puzzle') {
      const parts = PUZZLES.at(puzzleIdx).sol.split(',').map(Number);
      if (move.fr === parts.at(0) && move.fc === parts.at(1) && move.tr === parts.at(2) && move.tc === parts.at(3)) {
        engine.makeMove(move); triggerMoveFeedback(move, engine); lastMove = move; selected = null; validTargets = new Array();
        profile.ratings.puzzle += 12; addXP(25); render(); statusEl.textContent = '✅ Brilliant! +12 Puzzle Rating';
      } else { playSound('check'); statusEl.textContent = '❌ Not the best move — Try again!'; selected = null; validTargets = new Array(); render(); }
      return;
    }
    engine.makeMove(move); triggerMoveFeedback(move, engine); lastMove = move; selected = null; validTargets = new Array(); render();
    if (mode === 'play' && engine.legalMoves().length) {
      setTimeout(() => { const bm = engine.getBestMove(botDepth); if (bm) { engine.makeMove(bm); triggerMoveFeedback(bm, engine); lastMove = bm; render(); } }, 240);
    }
    return;
  }
  const piece = engine.board.at(r).at(c);
  selected = piece && piece.c === engine.turn ? { r, c } : null;
  validTargets = selected ? engine.legalMoves().filter(m => m.fr === r && m.fc === c) : new Array();
  render();
}

function changeDifficulty() { botDepth = parseInt(document.getElementById('difficulty').value, 10); document.getElementById('top-name').textContent = { 1: 'Jimmy (400)', 2: 'Nelson (1000)', 3: 'Antonio (1600)' }[botDepth]; }
function resetGame() { engine.reset(); gameRecorded = false; selected = null; validTargets = new Array(); lastMove = null; timeW = 600; timeB = 600; render(); startTimer(); }
function flipBoard() { flipped = !flipped; render(); }

window.addEventListener('load', () => { refreshDashboard(); setTimeout(() => document.getElementById('splash').classList.add('fade-out'), 1100); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
