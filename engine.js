const ChessEngine = (() => {
  const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

  const PUZZLES = [
    { fen: '6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1', sol: 'e1e8', rating: 820 },
    { fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4', sol: 'h5f7', rating: 860 },
    { fen: '6k1/5p2/5N2/8/8/8/6PP/6K1 w - - 0 1', sol: 'g2g3', rating: 910 },
    { fen: 'r4rk1/ppp2ppp/8/4N3/8/8/PPP2PPP/R3K2R w KQ - 0 1', sol: 'e1g1', rating: 940 }
  ];

  const isW = (p) => Boolean(p && p === p.toUpperCase());
  const sameSide = (a, b) => Boolean(a && b && isW(a) === isW(b));
  const inBounds = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;
  const toAlg = (sq) => 'abcdefgh'[sq % 8] + (8 - Math.floor(sq / 8));

  function algToSq(str) {
    if (!str || str.length < 2) return -1;
    const c = 'abcdefgh'.indexOf(str[0]);
    const r = 8 - Number(str[1]);
    return inBounds(r, c) ? r * 8 + c : -1;
  }

  function parseFen(fen) {
    const parts = fen.trim().split(/\s+/);
    const board = new Array(64).fill(null);
    let idx = 0;

    for (const ch of parts[0]) {
      if (ch === '/') continue;
      if (ch >= '1' && ch <= '8') {
        idx += Number(ch);
      } else {
        board[idx] = ch;
        idx += 1;
      }
    }

    return {
      board,
      turn: parts[1] === 'b' ? 'b' : 'w',
      castling: parts[2] || '-',
      ep: parts[3] && parts[3] !== '-' ? algToSq(parts[3]) : -1,
      halfmove: Number(parts[4] || 0),
      fullmove: Number(parts[5] || 1)
    };
  }

  function cloneState(st) {
    return {
      board: st.board.slice(),
      turn: st.turn,
      castling: st.castling,
      ep: st.ep,
      halfmove: st.halfmove,
      fullmove: st.fullmove
    };
  }

  function findKing(board, white) {
    return board.indexOf(white ? 'K' : 'k');
  }

  function rawAttacks(st, r, c) {
    const p = st.board[r * 8 + c];
    const out = [];
    if (!p) return out;
    const white = isW(p);
    const t = p.toLowerCase();

    const pushRay = (dr, dc) => {
      let nr = r + dr;
      let nc = c + dc;
      while (inBounds(nr, nc)) {
        const target = st.board[nr * 8 + nc];
        if (sameSide(p, target)) break;
        out.push({ from: r * 8 + c, to: nr * 8 + nc, cap: Boolean(target) });
        if (target) break;
        nr += dr;
        nc += dc;
      }
    };

    if (t === 'p') {
      const dir = white ? -1 : 1;
      for (const dc of [-1, 1]) {
        const nr = r + dir;
        const nc = c + dc;
        if (inBounds(nr, nc)) {
          const to = nr * 8 + nc;
          const tgt = st.board[to];
          if (tgt && isW(tgt) !== white) {
            out.push({ from: r * 8 + c, to, cap: true, ep: false });
          } else if (to === st.ep) {
            out.push({ from: r * 8 + c, to, cap: true, ep: true });
          }
        }
      }
    } else if (t === 'n') {
      for (const [dr, dc] of [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]]) {
        const nr = r + dr;
        const nc = c + dc;
        if (inBounds(nr, nc) && !sameSide(p, st.board[nr * 8 + nc])) {
          out.push({ from: r * 8 + c, to: nr * 8 + nc, cap: Boolean(st.board[nr * 8 + nc]) });
        }
      }
    } else if (t === 'b') {
      for (const [dr, dc] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) pushRay(dr, dc);
    } else if (t === 'r') {
      for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) pushRay(dr, dc);
    } else if (t === 'q') {
      for (const [dr, dc] of [[-1, -1], [-1, 1], [1, -1], [1, 1], [-1, 0], [1, 0], [0, -1], [0, 1]]) pushRay(dr, dc);
    } else if (t === 'k') {
      for (const [dr, dc] of [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]]) {
        const nr = r + dr;
        const nc = c + dc;
        if (inBounds(nr, nc) && !sameSide(p, st.board[nr * 8 + nc])) {
          out.push({ from: r * 8 + c, to: nr * 8 + nc, cap: Boolean(st.board[nr * 8 + nc]) });
        }
      }
    }

    return out;
  }

  function isAttacked(st, sq, byWhite) {
    for (let i = 0; i < 64; i += 1) {
      const p = st.board[i];
      if (!p || isW(p) !== byWhite) continue;
      if (rawAttacks(st, Math.floor(i / 8), i % 8).some((m) => m.to === sq)) {
        return true;
      }
    }
    return false;
  }

  function inCheck(st, white) {
    const kSq = findKing(st.board, white);
    return kSq >= 0 && isAttacked(st, kSq, !white);
  }

  function pseudoMoves(st) {
    const white = st.turn === 'w';
    const out = [];

    for (let i = 0; i < 64; i += 1) {
      const p = st.board[i];
      if (!p || isW(p) !== white) continue;
      const r = Math.floor(i / 8);
      const c = i % 8;
      const t = p.toLowerCase();

      if (t === 'p') {
        const dir = white ? -1 : 1;
        const startR = white ? 6 : 1;
        const promoR = white ? 0 : 7;
        const r1 = r + dir;

        if (inBounds(r1, c) && !st.board[r1 * 8 + c]) {
          const to1 = r1 * 8 + c;
          if (r1 === promoR) {
            for (const pr of ['q', 'r', 'b', 'n']) {
              out.push({ from: i, to: to1, cap: false, promo: white ? pr.toUpperCase() : pr });
            }
          } else {
            out.push({ from: i, to: to1, cap: false });
            const r2 = r + dir * 2;
            if (r === startR && !st.board[r2 * 8 + c]) {
              out.push({ from: i, to: r2 * 8 + c, cap: false, doubleStep: true });
            }
          }
        }

        for (const m of rawAttacks(st, r, c)) {
          const tr = Math.floor(m.to / 8);
          if (tr === promoR) {
            for (const pr of ['q', 'r', 'b', 'n']) {
              out.push({ from: i, to: m.to, cap: true, promo: white ? pr.toUpperCase() : pr });
            }
          } else {
            out.push(m);
          }
        }
      } else {
        for (const m of rawAttacks(st, r, c)) {
          out.push(m);
        }
      }

      if (t === 'k' && !inCheck(st, white)) {
        const homeR = white ? 7 : 0;
        const kSide = white ? 'K' : 'k';
        const qSide = white ? 'Q' : 'q';
        if (r === homeR && c === 4) {
          if (
            st.castling.includes(kSide) &&
            !st.board[homeR * 8 + 5] &&
            !st.board[homeR * 8 + 6] &&
            st.board[homeR * 8 + 7] === (white ? 'R' : 'r') &&
            !isAttacked(st, homeR * 8 + 5, !white) &&
            !isAttacked(st, homeR * 8 + 6, !white)
          ) {
            out.push({ from: i, to: homeR * 8 + 6, cap: false, castle: 'K' });
          }
          if (
            st.castling.includes(qSide) &&
            !st.board[homeR * 8 + 3] &&
            !st.board[homeR * 8 + 2] &&
            !st.board[homeR * 8 + 1] &&
            st.board[homeR * 8 + 0] === (white ? 'R' : 'r') &&
            !isAttacked(st, homeR * 8 + 3, !white) &&
            !isAttacked(st, homeR * 8 + 2, !white)
          ) {
            out.push({ from: i, to: homeR * 8 + 2, cap: false, castle: 'Q' });
          }
        }
      }
    }

    return out;
  }

  function applyMove(st, m, promoOverride) {
    const next = cloneState(st);
    const piece = next.board[m.from];
    const white = isW(piece);
    const t = piece ? piece.toLowerCase() : '';

    next.board[m.to] = promoOverride || m.promo || piece;
    next.board[m.from] = null;

    if (m.ep) {
      const capSq = (white ? Math.floor(m.to / 8) + 1 : Math.floor(m.to / 8) - 1) * 8 + (m.to % 8);
      next.board[capSq] = null;
    }

    if (m.castle) {
      const homeR = white ? 7 : 0;
      if (m.castle === 'K') {
        next.board[homeR * 8 + 5] = next.board[homeR * 8 + 7];
        next.board[homeR * 8 + 7] = null;
      } else {
        next.board[homeR * 8 + 3] = next.board[homeR * 8 + 0];
        next.board[homeR * 8 + 0] = null;
      }
    }

    let rights = next.castling.replace('-', '');
    const removeRights = (chars) => {
      for (const ch of chars) rights = rights.replace(ch, '');
    };
    if (piece === 'K') removeRights('KQ');
    if (piece === 'k') removeRights('kq');
    if (m.from === 63 || m.to === 63) removeRights('K');
    if (m.from === 56 || m.to === 56) removeRights('Q');
    if (m.from === 7 || m.to === 7) removeRights('k');
    if (m.from === 0 || m.to === 0) removeRights('q');
    next.castling = rights || '-';

    if (t === 'p' && m.doubleStep) {
      const midR = white ? Math.floor(m.from / 8) - 1 : Math.floor(m.from / 8) + 1;
      next.ep = midR * 8 + (m.from % 8);
    } else {
      next.ep = -1;
    }

    next.halfmove = (t === 'p' || m.cap) ? 0 : next.halfmove + 1;
    if (st.turn === 'b') next.fullmove += 1;
    next.turn = st.turn === 'w' ? 'b' : 'w';
    return next;
  }

  function legalMoves(st) {
    const white = st.turn === 'w';
    const res = [];
    for (const m of pseudoMoves(st)) {
      const after = applyMove(st, m);
      if (!inCheck(after, white)) {
        res.push(m);
      }
    }
    return res;
  }

  function formatSan(st, m, afterSt) {
    if (m.castle === 'K') return 'O-O';
    if (m.castle === 'Q') return 'O-O-O';
    const p = st.board[m.from];
    const t = p.toLowerCase();
    const dest = toAlg(m.to);
    const promoChar = (m.promo || '').toUpperCase();
    const promoPart = promoChar ? '=' + promoChar : '';

    if (t === 'p') {
      const base = m.cap ? `${'abcdefgh'[m.from % 8]}x${dest}` : dest;
      return base + promoPart;
    }

    const prefix = t.toUpperCase();
    const capMark = m.cap ? 'x' : '';
    return `${prefix}${capMark}${dest}${promoPart}`;
  }

  function evalBoard(st) {
    const wMap = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
    let score = 0;
    for (let i = 0; i < 64; i += 1) {
      const p = st.board[i];
      if (!p) continue;
      const white = isW(p);
      const v = wMap[p.toLowerCase()] || 0;
      const r = Math.floor(i / 8);
      const c = i % 8;
      const centerBonus = ((3.5 - Math.abs(3.5 - r)) + (3.5 - Math.abs(3.5 - c))) * 3;
      score += white ? (v + centerBonus) : -(v + centerBonus);
    }
    return Math.round(score);
  }

  function minimax(st, depth, alpha, beta, isMax) {
    const ms = legalMoves(st);
    if (ms.length === 0) {
      if (inCheck(st, st.turn === 'w')) {
        return st.turn === 'w' ? -99999 - depth : 99999 + depth;
      }
      return 0;
    }
    if (depth === 0) {
      return evalBoard(st);
    }

    if (isMax) {
      let best = -Infinity;
      for (const m of ms) {
        const val = minimax(applyMove(st, m), depth - 1, alpha, beta, false);
        best = Math.max(best, val);
        alpha = Math.max(alpha, best);
        if (beta <= alpha) break;
      }
      return best;
    }

    let best = Infinity;
    for (const m of ms) {
      const val = minimax(applyMove(st, m), depth - 1, alpha, beta, true);
      best = Math.min(best, val);
      beta = Math.min(beta, best);
      if (beta <= alpha) break;
    }
    return best;
  }

  function pickBotMove(st, diff) {
    const ms = legalMoves(st);
    if (ms.length === 0) return null;

    if (diff === 1) {
      const caps = ms.filter((m) => m.cap);
      if (caps.length > 0 && Math.random() < 0.45) {
        return caps[Math.floor(Math.random() * caps.length)];
      }
      return ms[Math.floor(Math.random() * ms.length)];
    }

    const depth = diff === 2 ? 2 : 3;
    const isMax = st.turn === 'w';
    let bestMove = ms[0];
    let bestVal = isMax ? -Infinity : Infinity;

    for (const m of ms) {
      const v = minimax(applyMove(st, m), depth - 1, -Infinity, Infinity, !isMax);
      if (isMax ? v > bestVal : v < bestVal) {
        bestVal = v;
        bestMove = m;
      }
    }
    return bestMove;
  }

  return {
    START_FEN,
    PUZZLES,
    parseFen,
    applyMove,
    legalMoves,
    inCheck,
    findKing,
    evalBoard,
    pickBotMove,
    formatSan,
    toAlg
  };
})();
