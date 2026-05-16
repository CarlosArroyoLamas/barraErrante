// Composes "PRÓXIMAMENTE…" by REUSING the hand-lettered glyphs from the
// barra errante wordmark for the letters that exist there (R, A, E, N, T),
// and hand-tracing only the missing glyphs (P, O, X, I, M) in matching style.
//
// The reused glyphs are extracted as path d-strings from `wordmark.svg`, with
// the original coordinates preserved and a translate(-minX, -minY) applied so
// each glyph lives in a (0, 0)-based local space. They render IDENTICALLY to
// how they appear in the wordmark.
//
// The hand-traced glyphs (P, O, X, I, M, accent, ellipsis) are sized to match
// the cap height (~84) and stroke weight of the wordmark's bold letters.

import fs from 'node:fs/promises';
import path from 'node:path';

const WORDMARK_PATH = '/Users/carlosarroyo/Documents/barraErrante/prototypes/assets/wordmark.svg';

// ----- shared parsing (lightweight copy of the prep-assets parser) -----

function parsePathCommands(d) {
  const cmds = [];
  const numRe = /^-?\d*\.?\d+(?:[eE][-+]?\d+)?/;
  let i = 0;
  while (i < d.length) {
    while (i < d.length && /[\s,]/.test(d[i])) i++;
    if (i >= d.length) break;
    const c = d[i];
    if (!/[A-Za-z]/.test(c)) { i++; continue; }
    i++;
    const args = [];
    while (i < d.length) {
      while (i < d.length && /[\s,]/.test(d[i])) i++;
      if (i >= d.length || /[A-Za-z]/.test(d[i])) break;
      const m = d.substring(i).match(numRe);
      if (!m) break;
      args.push(+m[0]);
      i += m[0].length;
    }
    cmds.push({ c, args });
  }
  return cmds;
}

function bboxOf(d) {
  const cmds = parsePathCommands(d);
  let cx = 0, cy = 0, sx = 0, sy = 0;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const tally = (x, y) => {
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
  };
  for (const { c, args: a } of cmds) {
    switch (c) {
      case 'M': for (let k=0; k<a.length; k+=2) { cx=a[k]; cy=a[k+1]; if (k===0) { sx=cx; sy=cy; } tally(cx,cy); } break;
      case 'L': for (let k=0; k<a.length; k+=2) { cx=a[k]; cy=a[k+1]; tally(cx,cy); } break;
      case 'H': for (const x of a) { cx=x; tally(cx,cy); } break;
      case 'V': for (const y of a) { cy=y; tally(cx,cy); } break;
      case 'C': for (let k=0; k<a.length; k+=6) { cx=a[k+4]; cy=a[k+5]; tally(cx,cy); } break;
      case 'S': case 'Q': for (let k=0; k<a.length; k+=4) { cx=a[k+2]; cy=a[k+3]; tally(cx,cy); } break;
      case 'T': for (let k=0; k<a.length; k+=2) { cx=a[k]; cy=a[k+1]; tally(cx,cy); } break;
      case 'A': for (let k=0; k<a.length; k+=7) { cx=a[k+5]; cy=a[k+6]; tally(cx,cy); } break;
      case 'Z': case 'z': cx=sx; cy=sy; break;
    }
  }
  return { minX, minY, maxX, maxY, w: maxX-minX, h: maxY-minY };
}

// ----- load the wordmark and pick out the reusable glyphs -----

const wmSrc = await fs.readFile(WORDMARK_PATH, 'utf8');

// Each path has class="l" or "l bold", data-letter="...", data-idx="...", d="...".
const PATH_RE = /<path\s+class="([^"]+)"\s+data-letter="([^"]+)"\s+data-idx="([^"]+)"\s+d="([^"]+)"\s*\/>/g;
const wmLetters = []; // { letter, weight, line, idx, d, bbox }
let currentLine = null;
{
  const lineRe = /<g id="line-(\w+)">|<\/g>/g;
  // walk both regexes in tandem to figure out which line each letter belongs to
  let i = 0;
  while (i < wmSrc.length) {
    lineRe.lastIndex = i;
    PATH_RE.lastIndex = i;
    const lm = lineRe.exec(wmSrc);
    const pm = PATH_RE.exec(wmSrc);
    if (!lm && !pm) break;
    if (pm && (!lm || pm.index < lm.index)) {
      const [, klass, letter, idx, d] = pm;
      wmLetters.push({
        letter, weight: klass.includes('bold') ? 'bold' : 'thin',
        line: currentLine, idx: +idx, d, bbox: bboxOf(d),
      });
      i = pm.index + pm[0].length;
    } else if (lm) {
      currentLine = lm[1] || null;  // 'barra' / 'errante' / null on closing </g>
      i = lm.index + lm[0].length;
    }
  }
}

// Pick canonical reusable glyphs. We prefer bold versions where they exist in
// the wordmark so PRÓXIMAMENTE reads with the same heavy character as the
// emphasis-cluster letters of BARRA ERRANTE.
function pick(letter, weight, line, idx) {
  return wmLetters.find(l => l.letter === letter && l.weight === weight &&
    (line == null || l.line === line) && (idx == null || l.idx === idx));
}

// From ERRANTE line: R (bold, idx 2), A (bold, idx 3), N (bold, idx 4)
const reused = {
  R: pick('R', 'bold', 'errante', 2),
  A: pick('A', 'bold', 'errante', 3),
  N: pick('N', 'bold', 'errante', 4),
  T: pick('T', 'thin', 'errante', 5),
  E: pick('E', 'thin', 'errante', 6),
};
for (const [k, v] of Object.entries(reused)) {
  if (!v) throw new Error(`Missing reusable glyph: ${k}`);
}

// ----- hand-traced glyphs for missing letters, sized to ERRANTE's cap line -----
//
// The ERRANTE bold letters span roughly y=88..172 in the wordmark viewBox,
// so cap height ≈ 84. Stems on the bold letters are ~13–16 units thick.
// To keep these new glyphs in the same coordinate space as the reused ones,
// we author them at the ERRANTE y-range (88..172) with origin x at 0; the
// composer will translate(-0, -88) at place-time to bring each glyph's
// top-left into local space.

const HAND = {
  // P — bowl + stem (like B's top half, no bottom bowl). Y-range 88..172.
  P: {
    width: 50,
    d: 'M 2 88 L 32 88 L 50 102 L 50 116 L 32 132 L 16 132 L 16 172 L 2 172 Z ' +
       'M 16 102 L 28 102 L 32 106 L 32 114 L 28 118 L 16 118 Z',
  },
  // O — heavy ring
  O: {
    width: 58,
    d: 'M 29 88 L 45 92 L 54 102 L 58 130 L 54 158 L 45 168 L 29 172 L 13 168 L 4 158 L 0 130 L 4 102 L 13 92 Z ' +
       'M 29 100 L 39 104 L 44 114 L 46 130 L 44 146 L 39 156 L 29 160 L 19 156 L 14 146 L 12 130 L 14 114 L 19 104 Z',
  },
  // X — two crossing thick strokes; 12-vertex outline of the union
  X: {
    width: 54,
    d: 'M 0 88 L 16 88 L 27 110 L 38 88 L 54 88 L 35 130 L 54 172 L 38 172 L 27 150 L 16 172 L 0 172 L 19 130 Z',
  },
  // I — narrow vertical stem (slightly trapezoidal so it reads as drawn)
  I: {
    width: 18,
    d: 'M 2 88 L 16 88 L 18 172 L 0 172 Z',
  },
  // M — two stems + V, leveraging N-like diagonals at both shoulders
  M: {
    width: 68,
    d: 'M 0 88 L 18 88 L 34 130 L 50 88 L 68 88 L 68 172 L 54 172 L 54 122 L 42 152 L 26 152 L 14 122 L 14 172 L 0 172 Z',
  },
};

// Acute accent: sits above the cap line of Ó. Authored with its bottom at
// y=84 (just above the cap at y=88) and the diacritic extending up to y=68.
export const ACCENT_D = 'M 8 68 L 22 68 L 16 84 L 2 84 Z';
const ACCENT_WIDTH = 22;

// Ellipsis — three filled squares along the baseline.
const ELLIPSIS = {
  width: 56,
  d: 'M 0 158 L 14 158 L 14 172 L 0 172 Z ' +
     'M 21 158 L 35 158 L 35 172 L 21 172 Z ' +
     'M 42 158 L 56 158 L 56 172 L 42 172 Z',
};

// ----- glyph lookup: prefer reused (wordmark) over hand-traced -----

const ALL_GLYPHS = {};
for (const [letter, glyph] of Object.entries(reused)) {
  // For reused glyphs, the bbox lets us compute the advance width and a
  // translate that places the glyph's left edge at x=0 (top stays at the
  // y-position the wordmark uses, since all glyphs share the same y range).
  ALL_GLYPHS[letter] = { width: glyph.bbox.w, d: glyph.d, shiftX: -glyph.bbox.minX };
}
for (const [letter, glyph] of Object.entries(HAND)) {
  ALL_GLYPHS[letter] = { width: glyph.width, d: glyph.d, shiftX: 0 };
}

// ----- compose -----

export function composeWord(text, opts = {}) {
  const letterGap = opts.letterGap ?? 6;
  const accentedIdx = new Set(opts.accented ?? []);
  let x = 0;
  const elements = [];
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '…') {
      elements.push(`<path transform="translate(${x} 0)" d="${ELLIPSIS.d}"/>`);
      x += ELLIPSIS.width + letterGap;
      continue;
    }
    const glyph = ALL_GLYPHS[ch.toUpperCase()];
    if (!glyph) throw new Error(`No glyph for "${ch}"`);
    const tx = x + glyph.shiftX;
    elements.push(`<path transform="translate(${tx} 0)" d="${glyph.d}"/>`);
    if (accentedIdx.has(i)) {
      const accentX = x + (glyph.width - ACCENT_WIDTH) / 2;
      elements.push(`<path transform="translate(${accentX} 0)" d="${ACCENT_D}"/>`);
    }
    x += glyph.width + letterGap;
  }
  return { elements, width: x - letterGap };
}

export function proximamenteSVG() {
  // PRÓXIMAMENTE…  index 2 carries the accent (Ó)
  const { elements, width } = composeWord('PROXIMAMENTE…', { accented: [2] });
  // ViewBox: matches the y-range of the wordmark's ERRANTE line (88..172)
  // with extra headroom for the accent above (down to y=68).
  const minY = 60, maxY = 180;
  const padding = 8;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-padding} ${minY} ${width + padding * 2} ${maxY - minY}" fill="currentColor" fill-rule="evenodd" aria-hidden="true">
    ${elements.join('\n    ')}
  </svg>`;
}
