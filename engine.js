const PIECE_VALUES = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 20000 };

class ChessEngine {
  constructor() {
    this.reset();
  }

  reset() {
    const back = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
    this.board = Array.from({ length: 8 }, () => Array(8).fill(null));
    for (let c = 0; c < 8; c++) {
      this.board[0][c] = { c: 'b', t: back[c] };
      this.board[1][c] = { c: 'b', t: 'p' };
      this.board[6][c] = { c: 'w', t: 'p' };
      this.board[7][c] = { c: 'w', t: back[c] };
    }
    this.turn = 'w';
    this.castling = { wK: true, wQ: true, bK: true, bQ: true };
    this.history = [];
    this.pgn = [];
  }

  loadFEN(fen) {
    const [rows, turn] = fen.split(' ');
    this.board = Array.from({ length: 8 }, () => Array(8).fill(null));
    rows.split('/').forEach((rowStr, r) => {
      let c = 0;
      for (const ch of rowStr) {
        if (/\d/.test(ch)) {
          c += parseInt(ch, 10);
        } else {
          const color = ch === ch.toUpperCase() ? 'w' : 'b';
          this.board[r][c++] = { c: color, t: ch.toLowerCase() };
        }
      }
    });
    this.turn = turn || 'w';
    this.castling = { wK: false, wQ: false, bK: false, bQ: false };
    this.history = [];
    this.pgn = [];
  }

  inBounds(r, c) {
    return r >= 0 && r < 8 && c >= 0 && c < 8;
  }

  cloneBoard(b) {
    return b.map(row => row.map(p => (p ? { ...p } : null)));
  }

  getPseudoMoves(b, r, c, cst, skipCastle = false) {
    const p = b[r][c];
    if (!p) return [];
    const moves = [];
    const enemy = p.c === 'w' ? 'b' : 'w';

    const push = (tr, tc, extra = {}) => {
      if (!this.inBounds(tr, tc)) return false;
      const target = b[tr][tc];
      if (!target) {
        moves.push({ fr: r, fc: c, tr, tc, ...extra });
        return true;
      }
      if (target.c === enemy) {
        moves.push({ fr: r, fc: c, tr, tc, captured: target.t, ...extra });
      }
      return false;
    };

    if (p.t === 'p') {
      const dir = p.c === 'w' ? -1 : 1;
      const start = p.c === 'w' ? 6 : 1;
      const prom = p.c === 'w' ? 0 : 7;
      if (this.inBounds(r + dir, c) && !b[r + dir][c]) {
        moves.push({ fr: r, fc: c, tr: r + dir, tc: c, prom: r + dir === prom });
        if (r === start && !b[r + 2 * dir][c]) {
          moves.push({ fr: r, fc: c, tr: r + 2 * dir, tc: c });
        }
      }
      for (const dc of [-1, 1]) {
        if (this.inBounds(r + dir, c + dc) && b[r + dir][c + dc]?.c === enemy) {
          moves.push({
            fr: r, fc: c, tr: r + dir, tc: c + dc,
            captured: b[r + dir][c + dc].t,
            prom: r + dir === prom
          });
        }
      }
    } else if (p.t === 'n') {
      for (const [dr, dc] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]) {
        push(r + dr, c + dc);
      }
    } else if (p.t === 'k') {
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr || dc) push(r + dr, c + dc);
        }
      }
      if (!skipCastle && !this.isInCheck(b, p.c)) {
        const row = p.c === 'w' ? 7 : 0;
        if (r === row && c === 4) {
          if (cst[p.c + 'K'] && !b[row][5] && !b[row][6] &&
              !this.isAttacked(b, row, 5, enemy) && !this.isAttacked(b, row, 6, enemy)) {
            moves.push({ fr: row, fc: 4, tr: row, tc: 6, castle: 'K' });
          }
          if (cst[p.c + 'Q'] && !b[row][3] && !b[row][2] && !b[row][1] &&
              !this.isAttacked(b, row, 3, enemy) && !this.isAttacked(b, row, 2, enemy)) {
            moves.push({ fr: row, fc: 4, tr: row, tc: 2, castle: 'Q' });
          }
        }
      }
    } else {
      const dirs = [];
      if (p.t === 'r' || p.t === 'q') dirs.push([-1,0],[1,0],[0,-1],[0,1]);
      if (p.t === 'b' || p.t === 'q') dirs.push([-1,-1],[-1,1],[1,-1],[1,1]);
      for (const [dr, dc] of dirs) {
        let tr = r + dr, tc = c + dc;
        while (push(tr, tc)) { tr += dr; tc += dc; }
      }
    }
    return moves;
  }

  isAttacked(b, r, c, byColor) {
    for (let i = 0; i < 8; i++) {
      for (let j = 0; j < 8; j++) {
        if (b[i][j]?.c === byColor) {
          if (this.getPseudoMoves(b, i, j, {}, true).some(m => m.tr === r && m.tc === c)) {
            return true;
          }
        }
      }
    }
    return false;
  }

  findKing(b, color) {
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        if (b[r][c]?.c === color && b[r][c]?.t === 'k') return { r, c };
      }
    }
    return null;
  }

  isInCheck(b, color) {
    const k = this.findKing(b, color);
    if (!k) return false;
    return this.isAttacked(b, k.r, k.c, color === 'w' ? 'b' : 'w');
  }

  simulateMove(b, cst, m) {
    const nb = this.cloneBoard(b);
    const ncst = { ...cst };
    const piece = nb[m.fr][m.fc];
    nb[m.tr][m.tc] = m.prom ? { c: piece.c, t: 'q' } : piece;
    nb[m.fr][m.fc] = null;

    if (m.castle === 'K') {
      nb[m.fr][5] = nb[m.fr][7];
      nb[m.fr][7] = null;
    } else if (m.castle === 'Q') {
      nb[m.fr][3] = nb[m.fr][0];
      nb[m.fr][0] = null;
    }

    if (piece.t === 'k') { ncst[piece.c + 'K'] = false; ncst[piece.c + 'Q'] = false; }
    if (m.fr === 7 && m.fc === 0) ncst.wQ = false;
    if (m.fr === 7 && m.fc === 7) ncst.wK = false;
    if (m.fr === 0 && m.fc === 0) ncst.bQ = false;
    if (m.fr === 0 && m.fc === 7) ncst.bK = false;
    return { b: nb, cst: ncst };
  }

  legalMoves(b = this.board, color = this.turn, cst = this.castling) {
    const list = [];
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        if (b[r][c]?.c === color) {
          for (const m of this.getPseudoMoves(b, r, c, cst)) {
            const sim = this.simulateMove(b, cst, m);
            if (!this.isInCheck(sim.b, color)) list.push(m);
          }
        }
      }
    }
    return list;
  }

  formatNotation(m, piece) {
    if (m.castle === 'K') return 'O-O';
    if (m.castle === 'Q') return 'O-O-O';
    const file = String.fromCharCode(97 + m.tc);
    const rank = 8 - m.tr;
    const pChar = piece.t === 'p' ? '' : piece.t.toUpperCase();
    const cap = m.captured ? 'x' : '';
    return `${pChar}${cap}${file}${rank}${m.prom ? '=Q' : ''}`;
  }

  makeMove(m) {
    const piece = this.board[m.fr][m.fc];
    this.history.push({
      board: this.cloneBoard(this.board),
      castling: { ...this.castling },
      turn: this.turn,
      pgn: [...this.pgn]
    });
    this.pgn.push(this.formatNotation(m, piece));
    const sim = this.simulateMove(this.board, this.castling, m);
    this.board = sim.b;
    this.castling = sim.cst;
    this.turn = this.turn === 'w' ? 'b' : 'w';
  }

  undo() {
    if (!this.history.length) return false;
    const prev = this.history.pop();
    this.board = prev.board;
    this.castling = prev.castling;
    this.turn = prev.turn;
    this.pgn = prev.pgn;
    return true;
  }

  evaluate(b = this.board) {
    let score = 0;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = b[r][c];
        if (!p) continue;
        const center = (3.5 - Math.abs(3.5 - c)) * 6 + (3.5 - Math.abs(3.5 - r)) * 4;
        const val = PIECE_VALUES[p.t] + (p.t !== 'k' ? center : 0);
        score += p.c === 'w' ? val : -val;
      }
    }
    return score;
  }

  minimax(b, cst, depth, alpha, beta, maximizing) {
    const color = maximizing ? 'w' : 'b';
    const moves = this.legalMoves(b, color, cst);
    if (depth === 0 || moves.length === 0) {
      if (moves.length === 0) {
        return this.isInCheck(b, color) ? (maximizing ? -99999 : 99999) : 0;
      }
      return this.evaluate(b);
    }

    if (maximizing) {
      let maxEval = -Infinity;
      for (const m of moves) {
        const sim = this.simulateMove(b, cst, m);
        const ev = this.minimax(sim.b, sim.cst, depth - 1, alpha, beta, false);
        maxEval = Math.max(maxEval, ev);
        alpha = Math.max(alpha, ev);
        if (beta <= alpha) break;
      }
      return maxEval;
    } else {
      let minEval = Infinity;
      for (const m of moves) {
        const sim = this.simulateMove(b, cst, m);
        const ev = this.minimax(sim.b, sim.cst, depth - 1, alpha, beta, true);
        minEval = Math.min(minEval, ev);
        beta = Math.min(beta, ev);
        if (beta <= alpha) break;
      }
      return minEval;
    }
  }

  getBestMove(depth = 2) {
    const moves = this.legalMoves(this.board, this.turn, this.castling);
    if (!moves.length) return null;
    const maximizing = this.turn === 'w';
    let bestMove = moves[0];
    let bestVal = maximizing ? -Infinity : Infinity;

    for (const m of moves) {
      const sim = this.simulateMove(this.board, this.castling, m);
      const val = this.minimax(sim.b, sim.cst, depth - 1, -Infinity, Infinity, !maximizing);
      const jitter = (Math.random() - 0.5) * 8;
      if (maximizing ? val + jitter > bestVal : val + jitter < bestVal) {
        bestVal = val + jitter;
        bestMove = m;
      }
    }
    return bestMove;
  }
}
