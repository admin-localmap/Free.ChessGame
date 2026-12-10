const PIECE_VAL = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0
};

const PIECE_SYM = {
  P: '♙',
  R: '♖',
  N: '♘',
  B: '♗',
  Q: '♕',
  K: '♔',
  p: '♟',
  r: '♜',
  n: '♞',
  b: '♝',
  q: '♛',
  k: '♚'
};

function makePieceSvg(code) {
  const isW = code === code.toUpperCase();
  const t = code.toLowerCase();
  const fill = isW ? '#ffffff' : '#353330';
  const stroke = isW ? '#2b2926' : '#f4f3ef';
  const accent = isW ? '#d8dcb8' : '#57544f';

  const glyphs = {
    p: `<circle cx="32" cy="20" r="9" fill="${fill}" stroke="${stroke}" stroke-width="3"/>
        <path d="M20 50c2-10 8-16 12-16s10 6 12 16H20z" fill="${fill}" stroke="${stroke}" stroke-width="3"/>`,
    r: `<rect x="18" y="14" width="28" height="9" rx="2" fill="${fill}" stroke="${stroke}" stroke-width="3"/>
        <rect x="22" y="23" width="20" height="21" fill="${fill}" stroke="${stroke}" stroke-width="3"/>
        <rect x="16" y="44" width="32" height="7" rx="2" fill="${fill}" stroke="${stroke}" stroke-width="3"/>`,
    n: `<path d="M22 49c0-11 4-23 16-31l5-5 3 8 6 4-4 8c-4 3-7 7-7 13v8H22z" fill="${fill}" stroke="${stroke}" stroke-width="3"/>
        <circle cx="36" cy="20" r="2.3" fill="${stroke}"/>`,
    b: `<path d="M32 10c7 7 11 15 11 23 0 6-4 10-7 12h-8c-3-2-7-6-7-12 0-8 4-16 11-23z" fill="${fill}" stroke="${stroke}" stroke-width="3"/>
        <path d="M26 26h12M32 20v12" stroke="${accent}" stroke-width="2.5"/>
        <rect x="18" y="46" width="28" height="6" rx="2" fill="${fill}" stroke="${stroke}" stroke-width="3"/>`,
    q: `<circle cx="16" cy="20" r="3.5" fill="${fill}" stroke="${stroke}" stroke-width="2.5"/>
        <circle cx="26" cy="15" r="3.5" fill="${fill}" stroke="${stroke}" stroke-width="2.5"/>
        <circle cx="38" cy="15" r="3.5" fill="${fill}" stroke="${stroke}" stroke-width="2.5"/>
        <circle cx="48" cy="20" r="3.5" fill="${fill}" stroke="${stroke}" stroke-width="2.5"/>
        <path d="M16 23l6 23h20l6-23-10 9-6-12-6 12-10-9z" fill="${fill}" stroke="${stroke}" stroke-width="3"/>`,
    k: `<path d="M32 9v10M27 14h10" stroke="${stroke}" stroke-width="3.5" stroke-linecap="round"/>
        <path d="M20 47l-3-16 9 6 6-14 6 14 9-6-3 16H20z" fill="${fill}" stroke="${stroke}" stroke-width="3"/>
        <rect x="17" y="47" width="30" height="6" rx="2" fill="${fill}" stroke="${stroke}" stroke-width="3"/>`
  };

  return `<svg viewBox="0 0 64 64">${glyphs[t]}</svg>`;
}

window.PIECES = {
  PIECE_VAL,
  PIECE_SYM,
  svg(code) {
    return makePieceSvg(code);
  }
};
