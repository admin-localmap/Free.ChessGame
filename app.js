const engine = new ChessEngine();
const boardEl = document.getElementById('board');
const statusEl = document.getElementById('status');
const moveListEl = document.getElementById('move-list');

const ICONS = {
  w: { k: '♔', q: '♕', r: '♖', b: '♗', n: '♘', p: '♙' },
  b: { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' }
};

const PUZZLES = [
  { fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', sol: '7,3,0,3', desc: 'White to move — Mate in 1!' },
  { fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 0 1', sol: '3,7,1,5', desc: 'Scholar’s Mate — Capture on f7!' },
  { fen: '4r1k1/5ppp/8/8/8/2B5/5PPP/4R1K1 w - - 0 1', sol: '7,4,0,4', desc: 'Back-Rank Tactics — Capture the Rook!' }
];

let mode = 'play', selected = null, validTargets = [], lastMove = null;
let flipped = false, botDepth = 2, puzzleIdx = 0;
let timeW = 600, timeB = 600, timerId = null;

function startTimer() {
  clearInterval(timerId);
  timerId = setInterval(() => {
    if (mode === 'puzzle' || !engine.legalMoves().length) return;
    if (engine.turn === 'w') timeW = Math.max(0, timeW - 1);
    else timeB = Math.max(0, timeB - 1);
    updateClocks();
  }, 1000);
}

function updateClocks() {
  const fmt = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  document.getElementById('clock-w').textContent = fmt(timeW);
  document.getElementById('clock-b').textContent = fmt(timeB);
  document.getElementById('clock-w').classList.toggle('active-clock', engine.turn === 'w');
  document.getElementById('clock-b').classList.toggle('active-clock', engine.turn === 'b');
}

function updateEvalBar() {
  const score = engine.evaluate() / 100;
  const pct = 50 + (Math.max(-10, Math.min(10, score)) / 10) * 45;
  document.getElementById('eval-fill').style.height = `${pct}%`;
  document.getElementById('eval-text').textContent = (score > 0 ? '+' : '') + score.toFixed(1);
}

function render() {
  boardEl.innerHTML = '';
  const kingPos = engine.isInCheck(engine.board, engine.turn) ? engine.findKing(engine.board, engine.turn) : null;

  for (let i = 0; i < 64; i++) {
    const r = flipped ? 7 - Math.floor(i / 8) : Math.floor(i / 8);
    const c = flipped ? 7 - (i % 8) : i % 8;
    const sq = document.createElement('div');
    sq.className = 'sq ' + ((r + c) % 2 === 0 ? 'light' : 'dark');
    if (selected?.r === r && selected?.c === c) sq.classList.add('selected');
    if (lastMove && ((lastMove.fr === r && lastMove.fc === c) || (lastMove.tr === r && lastMove.tc === c))) sq.classList.add('last-move');
    if (kingPos?.r === r && kingPos?.c === c) sq.classList.add('in-check');
    if (validTargets.some(m => m.tr === r && m.tc === c)) sq.classList.add('hint');

    const p = engine.board[r][c];
    if (p) {
      const span = document.createElement('span');
      span.className = p.c === 'w' ? 'piece-w' : 'piece-b';
      span.textContent = ICONS[p.c][p.t];
      sq.appendChild(span);
    }
    sq.onclick = () => handleSquareClick(r, c);
    boardEl.appendChild(sq);
  }
  updateEvalBar();
  updateClocks();
  let pgnText = '';
  for (let i = 0; i < engine.pgn.length; i += 2) pgnText += `${i / 2 + 1}. ${engine.pgn[i]} ${engine.pgn[i + 1] || ''}  `;
  moveListEl.textContent = pgnText || 'Moves will appear here...';
  if (mode !== 'puzzle') {
    const moves = engine.legalMoves();
    const check = engine.isInCheck(engine.board, engine.turn);
    statusEl.textContent = !moves.length
      ? (check ? `Checkmate! ${engine.turn === 'w' ? 'Black' : 'White'} wins!` : 'Draw by Stalemate!')
      : `${engine.turn === 'w' ? 'White' : 'Black'} to move${check ? ' — Check!' : ''}`;
  }
}

function handleSquareClick(r, c) {
  if (mode === 'play' && engine.turn === 'b') return;
  const move = validTargets.find(m => m.tr === r && m.tc === c);
  if (move) {
    if (mode === 'puzzle') {
      const [fr, fc, tr, tc] = PUZZLES[puzzleIdx].sol.split(',').map(Number);
      if (move.fr === fr && move.fc === fc && move.tr === tr && move.tc === tc) {
        engine.makeMove(move);
        triggerMoveFeedback(move, engine);
        lastMove = move; selected = null; validTargets = [];
        render();
        statusEl.textContent = '✅ Brilliant! Puzzle Solved!';
      } else {
        playSound('check');
        statusEl.textContent = '❌ Not the best move — Try again!';
        selected = null; validTargets = [];
        render();
      }
      return;
    }
    engine.makeMove(move);
    triggerMoveFeedback(move, engine);
    lastMove = move; selected = null; validTargets = [];
    render();
    if (mode === 'play' && engine.legalMoves().length) {
      setTimeout(() => {
        const botMove = engine.getBestMove(botDepth);
        if (botMove) {
          engine.makeMove(botMove);
          triggerMoveFeedback(botMove, engine);
          lastMove = botMove;
          render();
        }
      }, 240);
    }
    return;
  }
  const piece = engine.board[r][c];
  selected = piece && piece.c === engine.turn ? { r, c } : null;
  validTargets = selected ? engine.legalMoves().filter(m => m.fr === r && m.fc === c) : [];
  render();
}

function switchMode(newMode) {
  mode = newMode;
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.mode === newMode));
  document.getElementById('play-controls').classList.toggle('hidden', newMode === 'puzzle');
  document.getElementById('puzzle-controls').classList.toggle('hidden', newMode !== 'puzzle');
  if (newMode === 'puzzle') loadNextPuzzle(true);
  else {
    document.getElementById('top-name').textContent = newMode === 'play' ? 'StockBot' : 'Player 2 (Black)';
    resetGame();
  }
}

function changeDifficulty() {
  botDepth = parseInt(document.getElementById('difficulty').value, 10);
  document.getElementById('top-name').textContent = document.getElementById('difficulty').selectedOptions[0].text;
}

function resetGame() {
  engine.reset();
  selected = null; validTargets = []; lastMove = null; timeW = 600; timeB = 600;
  render(); startTimer();
}

function undoMove() {
  engine.undo();
  if (mode === 'play') engine.undo();
  selected = null; validTargets = []; lastMove = null;
  render();
}

function flipBoard() { flipped = !flipped; render(); }

function loadNextPuzzle(keep = false) {
  if (!keep) puzzleIdx = (puzzleIdx + 1) % PUZZLES.length;
  const p = PUZZLES[puzzleIdx];
  engine.loadFEN(p.fen);
  selected = null; validTargets = []; lastMove = null; flipped = false;
  document.getElementById('top-name').textContent = `Puzzle #${puzzleIdx + 1}`;
  render();
  statusEl.textContent = p.desc;
}

function showPuzzleHint() {
  const [fr, fc] = PUZZLES[puzzleIdx].sol.split(',').map(Number);
  selected = { r: fr, c: fc };
  validTargets = engine.legalMoves().filter(m => m.fr === fr && m.fc === fc);
  render();
  statusEl.textContent = '💡 Hint: Move the highlighted piece!';
}

if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
resetGame();
