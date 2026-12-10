(() => {
  const AVATARS = ['♟️', '👑', '⚡', '🔥', '🛡️', '🎯', '🐉', '🧠', '🏆', '🦉'];
  const DEF_PROF = {
    name: 'Player',
    av: '♟️',
    streak: 1,
    xp: 30,
    puzzle: 800,
    bot: 400,
    rapid: 600,
    p2p: 800,
    games: []
  };

  let prof = Object.assign({}, DEF_PROF, JSON.parse(localStorage.getItem('chess_prof_v2') || '{}'));
  if (!Array.isArray(prof.games)) prof.games = [];

  let state = null;
  let mode = 'bot';
  let diff = 1;
  let flipped = false;
  let sel = null;
  let lastMove = null;
  let gameEnd = null;
  let historySnaps = [];
  let moveNotations = [];
  let revIdx = -1;
  let puzIdx = 0;
  let pendingPromoMove = null;
  let clocks = { w: 600, b: 600 };
  let timerId = null;

  const $ = (id) => document.getElementById(id);

  function saveProf() {
    localStorage.setItem('chess_prof_v2', JSON.stringify(prof));
    syncHome();
  }

  function levelFromXp() {
    return Math.floor(prof.xp / 100) + 1;
  }

  function openReviewGame(gameObj) {
    if (!gameObj || !Array.isArray(gameObj.snaps) || gameObj.snaps.length === 0) return;
    historySnaps = gameObj.snaps;
    moveNotations = Array.isArray(gameObj.sans) ? gameObj.sans.slice() : [];
    lastMove = null;
    sel = null;
    gameEnd = null;
    revIdx = 0;
    $('top-name').textContent = gameObj.topName || 'Opponent';
    $('bot-name').textContent = gameObj.botName || prof.name;
    showView('view-game');
    renderBoard();
  }

  function syncHome() {
    $('u-av').textContent = prof.av;
    $('u-name').textContent = prof.name;
    $('u-streak').textContent = '🔥' + prof.streak;
    $('u-lvl').textContent = 'Lvl ' + levelFromXp();
    $('p-rat').textContent = prof.puzzle;
    $('xp-fill').style.width = (prof.xp % 100) + '%';
    $('r-bot').textContent = prof.bot;
    $('r-rap').textContent = prof.rapid;
    $('r-2p').textContent = prof.p2p;

    const renderList = (el, items) => {
      if (!items.length) {
        el.innerHTML = '<div class="item"><span>No games yet</span><span>—</span></div>';
        return;
      }
      el.innerHTML = items
        .map((g, i) => `<div class="item" data-idx="${i}"><span>${g.title}</span><b>${g.res}</b></div>`)
        .join('');
      el.querySelectorAll('.item[data-idx]').forEach((row) => {
        row.onclick = () => {
          const g = items[Number(row.dataset.idx)];
          openReviewGame(g);
        };
      });
    };

    renderList($('recent-games'), prof.games.slice(0, 2));
    renderList($('all-games'), prof.games);
  }

  function showView(id) {
    document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
    $(id).classList.add('active');
    if (id !== 'view-game' && timerId) {
      clearInterval(timerId);
      timerId = null;
    }
  }

  function fmtClk(s) {
    return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  }

  function syncTurnRows() {
    const turn = state ? state.turn : 'w';
    const topIsBlack = !flipped;
    const topActive = (topIsBlack && turn === 'b') || (!topIsBlack && turn === 'w');
    $('top-row').classList.toggle('active-turn', Boolean(state && !gameEnd && revIdx < 0 && topActive));
    $('bot-row').classList.toggle('active-turn', Boolean(state && !gameEnd && revIdx < 0 && !topActive));
    $('top-clk').textContent = fmtClk(flipped ? clocks.w : clocks.b);
    $('bot-clk').textContent = fmtClk(flipped ? clocks.b : clocks.w);
  }

  function startClocks() {
    if (timerId) clearInterval(timerId);
    timerId = setInterval(() => {
      if (!state || gameEnd || revIdx >= 0) return;
      clocks[state.turn] = Math.max(0, clocks[state.turn] - 1);
      if (clocks[state.turn] === 0) {
        finishGame(state.turn === 'w' ? 'b' : 'w', 'Timeout');
        return;
      }
      syncTurnRows();
    }, 1000);
  }

  function capSummary(viewSt) {
    const startC = { p: 8, n: 2, b: 2, r: 2, q: 1 };
    const curW = { p: 0, n: 0, b: 0, r: 0, q: 0 };
    const curB = { p: 0, n: 0, b: 0, r: 0, q: 0 };
    let wPts = 0;
    let bPts = 0;

    for (const p of viewSt.board) {
      if (!p || p.toLowerCase() === 'k') continue;
      const t = p.toLowerCase();
      const v = window.PIECES.PIECE_VAL[t] || 0;
      if (p === p.toUpperCase()) {
        curW[t] += 1;
        wPts += v;
      } else {
        curB[t] += 1;
        bPts += v;
      }
    }

    const lostByW = [];
    const lostByB = [];
    for (const t of ['q', 'r', 'b', 'n', 'p']) {
      for (let i = 0; i < startC[t] - curW[t]; i += 1) lostByW.push(window.PIECES.PIECE_SYM[t.toUpperCase()]);
      for (let i = 0; i < startC[t] - curB[t]; i += 1) lostByB.push(window.PIECES.PIECE_SYM[t]);
    }

    const adv = wPts - bPts;
    $('top-cap').textContent =
      (flipped ? lostByW.join('') : lostByB.join('')) +
      (!flipped && adv > 0 ? ' +' + adv : '');
    $('bot-cap').textContent =
      (flipped ? lostByB.join('') : lostByW.join('')) +
      (flipped && adv < 0 ? ' +' + Math.abs(adv) : '');
  }

  function renderBoard() {
    const viewSt = revIdx >= 0 ? historySnaps[revIdx] : state;
    if (!viewSt) return;

    const leg = sel !== null && revIdx < 0 && !gameEnd
      ? ChessEngine.legalMoves(viewSt).filter((m) => m.from === sel)
      : [];

    const wChk = ChessEngine.inCheck(viewSt, true);
    const bChk = ChessEngine.inCheck(viewSt, false);
    const wKingSq = ChessEngine.findKing(viewSt.board, true);
    const bKingSq = ChessEngine.findKing(viewSt.board, false);

    const bEl = $('board');
    bEl.innerHTML = '';

    for (let vr = 0; vr < 8; vr += 1) {
      for (let vc = 0; vc < 8; vc += 1) {
        const r = flipped ? 7 - vr : vr;
        const c = flipped ? 7 - vc : vc;
        const sq = r * 8 + c;

        const sqEl = document.createElement('div');
        sqEl.className = 'sq ' + ((r + c) % 2 === 0 ? 'l' : 'd');
        if (lastMove && (lastMove.from === sq || lastMove.to === sq)) sqEl.classList.add('hi');
        if (sel === sq) sqEl.classList.add('sel');
        if ((wChk && sq === wKingSq) || (bChk && sq === bKingSq)) sqEl.classList.add('chk');

        if (vc === 0) sqEl.innerHTML += `<span class="coord-r">${8 - r}</span>`;
        if (vr === 7) sqEl.innerHTML += `<span class="coord-f">${'abcdefgh'[c]}</span>`;

        const p = viewSt.board[sq];
        if (p) sqEl.innerHTML += window.PIECES.svg(p);

        const hit = leg.find((m) => m.to === sq);
        if (hit) {
          sqEl.innerHTML += hit.cap ? '<div class="ring"></div>' : '<div class="dot"></div>';
        }

        if (gameEnd && gameEnd.type === 'mate') {
          if (sq === gameEnd.winKing) sqEl.innerHTML += '<span class="badge win">👑</span>';
          if (sq === gameEnd.loseKing) sqEl.innerHTML += '<span class="badge lose">#</span>';
        }

        sqEl.onclick = () => onSquareTap(sq);
        bEl.appendChild(sqEl);
      }
    }

    const cp = Math.max(-600, Math.min(600, ChessEngine.evalBoard(viewSt)));
    $('eval-fill').style.height = (50 + cp / 12) + '%';

    if (revIdx >= 0) {
      $('moves-strip').textContent = `Review ${revIdx + 1}/${historySnaps.length} • ` + (moveNotations.join(' ') || 'Start');
    } else {
      $('moves-strip').textContent = moveNotations.join(' ') || 'Tap a piece to make your first move';
    }

    capSummary(viewSt);
    syncTurnRows();
  }

  function finishGame(winnerSide, reason) {
    SoundFX.mate();
    const isMate = reason === 'Checkmate';
    const winKing = winnerSide ? ChessEngine.findKing(state.board, winnerSide === 'w') : -1;
    const loseKing = winnerSide ? ChessEngine.findKing(state.board, winnerSide !== 'w') : -1;

    gameEnd = {
      type: isMate ? 'mate' : 'other',
      winKing,
      loseKing
    };
    renderBoard();

    let title = 'Game Drawn by Stalemate';
    if (winnerSide === 'w') title = `White Won by ${reason}`;
    else if (winnerSide === 'b') title = `Black Won by ${reason}`;

    prof.xp += winnerSide ? 25 : 10;
    if (mode === 'bot' && winnerSide === 'w') prof.bot += 12;
    else if (mode === '2p' && winnerSide) prof.p2p += 10;

    prof.games.unshift({
      title,
      res: winnerSide ? '+25 XP' : '+10 XP',
      snaps: historySnaps.slice(),
      sans: moveNotations.slice(),
      topName: $('top-name').textContent,
      botName: $('bot-name').textContent
    });
    saveProf();

    $('end-title').textContent = title;
    $('end-sub').textContent = 'Rating, XP & Game Review saved';
    $('modal-end').classList.add('open');
  }

  function commitMove(m, promoOverride) {
    const afterSt = ChessEngine.applyMove(state, m, promoOverride);
    const san = ChessEngine.formatSan(state, m, afterSt);
    const nextLeg = ChessEngine.legalMoves(afterSt);
    const checked = ChessEngine.inCheck(afterSt, afterSt.turn === 'w');

    let suffix = '';
    if (nextLeg.length === 0 && checked) suffix = '#';
    else if (checked) suffix = '+';

    moveNotations.push(san + suffix);
    state = afterSt;
    historySnaps.push(Object.assign({}, state, { board: state.board.slice() }));
    lastMove = m;
    sel = null;

    if (nextLeg.length === 0) {
      if (checked) finishGame(state.turn === 'w' ? 'b' : 'w', 'Checkmate');
      else finishGame(null, 'Stalemate');
      return;
    }

    if (m.cap) SoundFX.capture();
    else SoundFX.move();
    if (checked) SoundFX.check();

    renderBoard();

    if (mode === 'bot' && state.turn === 'b' && !gameEnd) {
      setTimeout(() => {
        const bm = ChessEngine.pickBotMove(state, diff);
        if (bm) commitMove(bm);
      }, 240);
    }
  }

  function openPromotionPicker(matchingMoves) {
    pendingPromoMove = matchingMoves;
    const white = state.turn === 'w';
    const options = ['q', 'r', 'b', 'n'];
    $('promo-choices').innerHTML = options
      .map((t) => {
        const code = white ? t.toUpperCase() : t;
        return `<button class="promo-btn" type="button" data-p="${code}">${window.PIECES.PIECE_SYM[code]}</button>`;
      })
      .join('');

    $('promo-choices').querySelectorAll('.promo-btn').forEach((btn) => {
      btn.onclick = () => {
        const chosen = btn.dataset.p;
        const m = pendingPromoMove.find((x) => x.promo === chosen) || pendingPromoMove[0];
        pendingPromoMove = null;
        $('modal-promo').classList.remove('open');
        commitMove(m, chosen);
      };
    });

    $('modal-promo').classList.add('open');
  }

  function onSquareTap(sq) {
    if (gameEnd || revIdx >= 0 || !state) return;
    if (mode === 'bot' && state.turn === 'b') return;

    const leg = ChessEngine.legalMoves(state);
    if (sel !== null) {
      const matches = leg.filter((x) => x.from === sel && x.to === sq);
      if (matches.length > 0) {
        if (mode === 'puzzle') {
          const puz = ChessEngine.PUZZLES[puzIdx % ChessEngine.PUZZLES.length];
          const uci = ChessEngine.toAlg(matches[0].from) + ChessEngine.toAlg(matches[0].to);
          if (uci === puz.sol) {
            SoundFX.mate();
            prof.puzzle += 20;
            prof.xp += 15;
            puzIdx += 1;
            saveProf();
            startGame('puzzle', 0);
            return;
          }
        }
        if (matches.some((x) => x.promo)) {
          openPromotionPicker(matches);
          return;
        }
        commitMove(matches[0]);
        return;
      }
    }

    const p = state.board[sq];
    sel = (p && (p === p.toUpperCase()) === (state.turn === 'w')) ? sq : null;
    renderBoard();
  }

  function startGame(newMode, newDiff) {
    mode = newMode;
    diff = newDiff;
    gameEnd = null;
    sel = null;
    lastMove = null;
    revIdx = -1;
    pendingPromoMove = null;
    moveNotations = [];
    clocks = { w: 600, b: 600 };

    if (mode === 'puzzle') {
      const puz = ChessEngine.PUZZLES[puzIdx % ChessEngine.PUZZLES.length];
      state = ChessEngine.parseFen(puz.fen);
      $('top-name').textContent = `Puzzle (${puz.rating})`;
      $('bot-name').textContent = prof.name;
    } else {
      state = ChessEngine.parseFen(ChessEngine.START_FEN);
      const botElo = diff === 1 ? 400 : diff === 2 ? 1000 : 1600;
      $('top-name').textContent = mode === 'bot' ? `Bot (${botElo})` : 'Player 2';
      $('bot-name').textContent = prof.name;
    }

    historySnaps = [Object.assign({}, state, { board: state.board.slice() })];

    $('game-ctrls').innerHTML =
      '<button id="c-flip" type="button">Flip</button>' +
      '<button id="c-back" type="button">Prev</button>' +
      '<button id="c-fwd" type="button">Next</button>' +
      '<button id="c-hint" type="button">Hint</button>';

    $('c-flip').onclick = () => {
      flipped = !flipped;
      renderBoard();
    };
    $('c-back').onclick = () => {
      if (revIdx < 0) revIdx = historySnaps.length - 1;
      revIdx = Math.max(0, revIdx - 1);
      renderBoard();
    };
    $('c-fwd').onclick = () => {
      if (revIdx >= 0) {
        revIdx = Math.min(historySnaps.length - 1, revIdx + 1);
        if (revIdx === historySnaps.length - 1) revIdx = -1;
        renderBoard();
      }
    };
    $('c-hint').onclick = () => {
      if (revIdx >= 0 || !state || gameEnd) return;
      const m = ChessEngine.legalMoves(state)[0];
      if (m) {
        lastMove = m;
        renderBoard();
      }
    };

    showView('view-game');
    startClocks();
    renderBoard();
  }

  $('btn-play').onclick = () => $('modal-play').classList.add('open');
  $('close-play').onclick = () => $('modal-play').classList.remove('open');

  document.querySelectorAll('.opt').forEach((b) => {
    b.onclick = () => {
      $('modal-play').classList.remove('open');
      startGame(b.dataset.mode, Number(b.dataset.diff));
    };
  });

  $('btn-solve').onclick = () => startGame('puzzle', 0);
  $('btn-hist').onclick = () => showView('view-hist');
  $('btn-back-home').onclick = () => showView('view-home');

  $('btn-prof').onclick = () => {
    $('in-name').value = prof.name;
    $('prof-stats').textContent = `Level ${levelFromXp()} • XP ${prof.xp} • Streak ${prof.streak}d`;
    $('av-picker').innerHTML = AVATARS
      .map((a) => `<button class="av-btn${a === prof.av ? ' sel' : ''}" type="button">${a}</button>`)
      .join('');
    $('av-picker').querySelectorAll('.av-btn').forEach((btn) => {
      btn.onclick = () => {
        $('av-picker').querySelectorAll('.av-btn').forEach((x) => x.classList.remove('sel'));
        btn.classList.add('sel');
      };
    });
    $('modal-prof').classList.add('open');
  };

  $('close-prof').onclick = () => $('modal-prof').classList.remove('open');

  $('save-prof').onclick = () => {
    const selAv = $('av-picker').querySelector('.av-btn.sel');
    if (selAv) prof.av = selAv.textContent;
    prof.name = ($('in-name').value || 'Player').trim().slice(0, 14);
    $('modal-prof').classList.remove('open');
    saveProf();
  };

  $('end-home').onclick = () => {
    $('modal-end').classList.remove('open');
    showView('view-home');
  };

  $('end-rem').onclick = () => {
    $('modal-end').classList.remove('open');
    startGame(mode, diff);
  };

  $('end-rev').onclick = () => {
    $('modal-end').classList.remove('open');
    gameEnd = null;
    revIdx = 0;
    showView('view-game');
    renderBoard();
  };

  document.querySelectorAll('.nav-btn').forEach((b) => {
    b.onclick = () => {
      document.querySelectorAll('.nav-btn').forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      const t = b.dataset.tab;
      if (t === 'home') showView('view-home');
      else if (t === 'puzzle') startGame('puzzle', 0);
      else if (t === '2p') startGame('2p', 0);
      else if (t === 'hist') showView('view-hist');
      else if (t === 'prof') $('btn-prof').click();
    };
  });

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js');
  }

  syncHome();

  let pct = 0;
  const iv = setInterval(() => {
    pct += 25;
    $('bar-fill').style.width = pct + '%';
    if (pct >= 100) {
      clearInterval(iv);
      $('splash').style.opacity = '0';
      setTimeout(() => $('splash').remove(), 420);
    }
  }, 140);
})();
