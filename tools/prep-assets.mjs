#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT = '/Users/carlosarroyo/Documents/barraErrante';
const DOWNLOADS = '/Users/carlosarroyo/Downloads';
const ASSETS = path.join(ROOT, 'prototypes', 'assets');
await fs.mkdir(ASSETS, { recursive: true });

// ---------- shared helpers ----------

// Proper SVG path parser: walks the command stream, tracks pen position, and
// returns a bbox computed from on-path endpoints only (control points are
// excluded — they inflate the bbox significantly for letter outlines).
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
      case 'M': for (let k=0; k<a.length; k+=2) { cx = a[k]; cy = a[k+1]; if (k===0) { sx=cx; sy=cy; } tally(cx, cy); } break;
      case 'm': for (let k=0; k<a.length; k+=2) { cx += a[k]; cy += a[k+1]; if (k===0) { sx=cx; sy=cy; } tally(cx, cy); } break;
      case 'L': for (let k=0; k<a.length; k+=2) { cx = a[k]; cy = a[k+1]; tally(cx, cy); } break;
      case 'l': for (let k=0; k<a.length; k+=2) { cx += a[k]; cy += a[k+1]; tally(cx, cy); } break;
      case 'H': for (const x of a) { cx = x; tally(cx, cy); } break;
      case 'h': for (const x of a) { cx += x; tally(cx, cy); } break;
      case 'V': for (const y of a) { cy = y; tally(cx, cy); } break;
      case 'v': for (const y of a) { cy += y; tally(cx, cy); } break;
      case 'C': for (let k=0; k<a.length; k+=6) { cx = a[k+4]; cy = a[k+5]; tally(cx, cy); } break;
      case 'c': for (let k=0; k<a.length; k+=6) { cx += a[k+4]; cy += a[k+5]; tally(cx, cy); } break;
      case 'S': case 'Q': for (let k=0; k<a.length; k+=4) { cx = a[k+2]; cy = a[k+3]; tally(cx, cy); } break;
      case 's': case 'q': for (let k=0; k<a.length; k+=4) { cx += a[k+2]; cy += a[k+3]; tally(cx, cy); } break;
      case 'T': for (let k=0; k<a.length; k+=2) { cx = a[k]; cy = a[k+1]; tally(cx, cy); } break;
      case 't': for (let k=0; k<a.length; k+=2) { cx += a[k]; cy += a[k+1]; tally(cx, cy); } break;
      case 'A': for (let k=0; k<a.length; k+=7) { cx = a[k+5]; cy = a[k+6]; tally(cx, cy); } break;
      case 'a': for (let k=0; k<a.length; k+=7) { cx += a[k+5]; cy += a[k+6]; tally(cx, cy); } break;
      case 'Z': case 'z': cx = sx; cy = sy; break;
    }
  }
  const w = maxX - minX, h = maxY - minY;
  return { minX, minY, maxX, maxY, w, h, area: w * h, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 };
}

// Normalize a path's d-string to all-absolute commands AND split into subpaths.
// Returns an array of d-strings, each starting with an absolute M and using only
// uppercase commands. This is required for split paths to render correctly when
// the original used relative moves between subpaths (as potrace output does).
function splitSubpaths(dStr) {
  const cmds = parsePathCommands(dStr);
  let cx = 0, cy = 0, sx = 0, sy = 0;
  let lastCtrl = null; // tracks the last cubic/quadratic control point for S/T reflection
  const subs = [];
  let cur = [];
  const flush = () => { if (cur.length) { subs.push(cur.join('')); cur = []; } };

  for (const { c, args: a } of cmds) {
    switch (c) {
      case 'M':
        flush();
        cx = a[0]; cy = a[1]; sx = cx; sy = cy;
        cur.push(`M${cx} ${cy}`);
        for (let k = 2; k < a.length; k += 2) {
          cx = a[k]; cy = a[k+1];
          cur.push(`L${cx} ${cy}`);
        }
        lastCtrl = null;
        break;
      case 'm':
        flush();
        cx += a[0]; cy += a[1]; sx = cx; sy = cy;
        cur.push(`M${cx} ${cy}`);
        for (let k = 2; k < a.length; k += 2) {
          cx += a[k]; cy += a[k+1];
          cur.push(`L${cx} ${cy}`);
        }
        lastCtrl = null;
        break;
      case 'L': for (let k = 0; k < a.length; k += 2) { cx = a[k]; cy = a[k+1]; cur.push(`L${cx} ${cy}`); } lastCtrl = null; break;
      case 'l': for (let k = 0; k < a.length; k += 2) { cx += a[k]; cy += a[k+1]; cur.push(`L${cx} ${cy}`); } lastCtrl = null; break;
      case 'H': for (const x of a) { cx = x; cur.push(`L${cx} ${cy}`); } lastCtrl = null; break;
      case 'h': for (const x of a) { cx += x; cur.push(`L${cx} ${cy}`); } lastCtrl = null; break;
      case 'V': for (const y of a) { cy = y; cur.push(`L${cx} ${cy}`); } lastCtrl = null; break;
      case 'v': for (const y of a) { cy += y; cur.push(`L${cx} ${cy}`); } lastCtrl = null; break;
      case 'C':
        for (let k = 0; k < a.length; k += 6) {
          const x1=a[k], y1=a[k+1], x2=a[k+2], y2=a[k+3], x=a[k+4], y=a[k+5];
          cur.push(`C${x1} ${y1} ${x2} ${y2} ${x} ${y}`);
          lastCtrl = { x: x2, y: y2 };
          cx = x; cy = y;
        }
        break;
      case 'c':
        for (let k = 0; k < a.length; k += 6) {
          const x1=cx+a[k], y1=cy+a[k+1], x2=cx+a[k+2], y2=cy+a[k+3], x=cx+a[k+4], y=cy+a[k+5];
          cur.push(`C${x1} ${y1} ${x2} ${y2} ${x} ${y}`);
          lastCtrl = { x: x2, y: y2 };
          cx = x; cy = y;
        }
        break;
      case 'S':
        for (let k = 0; k < a.length; k += 4) {
          const x1 = lastCtrl ? 2*cx - lastCtrl.x : cx;
          const y1 = lastCtrl ? 2*cy - lastCtrl.y : cy;
          const x2=a[k], y2=a[k+1], x=a[k+2], y=a[k+3];
          cur.push(`C${x1} ${y1} ${x2} ${y2} ${x} ${y}`);
          lastCtrl = { x: x2, y: y2 };
          cx = x; cy = y;
        }
        break;
      case 's':
        for (let k = 0; k < a.length; k += 4) {
          const x1 = lastCtrl ? 2*cx - lastCtrl.x : cx;
          const y1 = lastCtrl ? 2*cy - lastCtrl.y : cy;
          const x2=cx+a[k], y2=cy+a[k+1], x=cx+a[k+2], y=cy+a[k+3];
          cur.push(`C${x1} ${y1} ${x2} ${y2} ${x} ${y}`);
          lastCtrl = { x: x2, y: y2 };
          cx = x; cy = y;
        }
        break;
      case 'Q':
        for (let k = 0; k < a.length; k += 4) {
          const x1=a[k], y1=a[k+1], x=a[k+2], y=a[k+3];
          cur.push(`Q${x1} ${y1} ${x} ${y}`);
          lastCtrl = { x: x1, y: y1 };
          cx = x; cy = y;
        }
        break;
      case 'q':
        for (let k = 0; k < a.length; k += 4) {
          const x1=cx+a[k], y1=cy+a[k+1], x=cx+a[k+2], y=cy+a[k+3];
          cur.push(`Q${x1} ${y1} ${x} ${y}`);
          lastCtrl = { x: x1, y: y1 };
          cx = x; cy = y;
        }
        break;
      case 'T':
        for (let k = 0; k < a.length; k += 2) {
          const x1 = lastCtrl ? 2*cx - lastCtrl.x : cx;
          const y1 = lastCtrl ? 2*cy - lastCtrl.y : cy;
          const x=a[k], y=a[k+1];
          cur.push(`Q${x1} ${y1} ${x} ${y}`);
          lastCtrl = { x: x1, y: y1 };
          cx = x; cy = y;
        }
        break;
      case 't':
        for (let k = 0; k < a.length; k += 2) {
          const x1 = lastCtrl ? 2*cx - lastCtrl.x : cx;
          const y1 = lastCtrl ? 2*cy - lastCtrl.y : cy;
          const x=cx+a[k], y=cy+a[k+1];
          cur.push(`Q${x1} ${y1} ${x} ${y}`);
          lastCtrl = { x: x1, y: y1 };
          cx = x; cy = y;
        }
        break;
      case 'A':
        for (let k = 0; k < a.length; k += 7) {
          const rx=a[k], ry=a[k+1], rot=a[k+2], la=a[k+3], sw=a[k+4], x=a[k+5], y=a[k+6];
          cur.push(`A${rx} ${ry} ${rot} ${la} ${sw} ${x} ${y}`);
          cx = x; cy = y;
        }
        lastCtrl = null;
        break;
      case 'a':
        for (let k = 0; k < a.length; k += 7) {
          const rx=a[k], ry=a[k+1], rot=a[k+2], la=a[k+3], sw=a[k+4], x=cx+a[k+5], y=cy+a[k+6];
          cur.push(`A${rx} ${ry} ${rot} ${la} ${sw} ${x} ${y}`);
          cx = x; cy = y;
        }
        lastCtrl = null;
        break;
      case 'Z': case 'z':
        cur.push('Z');
        cx = sx; cy = sy;
        lastCtrl = null;
        break;
    }
  }
  flush();
  return subs;
}

function bboxContains(outer, inner, tol = 0) {
  return inner.minX >= outer.minX - tol &&
         inner.maxX <= outer.maxX + tol &&
         inner.minY >= outer.minY - tol &&
         inner.maxY <= outer.maxY + tol;
}

// A "hole" must be (a) geometrically inside the parent's bbox, (b) significantly smaller,
// and (c) its centroid must be comfortably inside the parent (not near an edge).
// Bezier control points inflate bboxes, so plain containment is not enough.
function isLikelyHole(outerBbox, innerBbox, areaRatioMax = 0.45) {
  if (!bboxContains(outerBbox, innerBbox)) return false;
  if (innerBbox.area > outerBbox.area * areaRatioMax) return false;
  const margin = Math.min(outerBbox.w, outerBbox.h) * 0.05;
  return innerBbox.cx > outerBbox.minX + margin &&
         innerBbox.cx < outerBbox.maxX - margin &&
         innerBbox.cy > outerBbox.minY + margin &&
         innerBbox.cy < outerBbox.maxY - margin;
}

// Group inner "holes" with their outer parent (largest-first pass).
// Each grouped entry: { d, bbox, holes: [d, ...] }.
function groupHoles(subpaths) {
  const sorted = [...subpaths].sort((a, b) => b.bbox.area - a.bbox.area);
  const grouped = [];
  for (const s of sorted) {
    let parent = null;
    for (const p of grouped) {
      if (isLikelyHole(p.bbox, s.bbox)) { parent = p; break; }
    }
    if (parent) parent.holes.push(s.d);
    else grouped.push({ d: s.d, bbox: s.bbox, holes: [] });
  }
  return grouped;
}

// ---------- 1. MARK (potrace SVG: cartouche + figure, all merged) ----------

const potraceSrc = await fs.readFile(
  path.join(DOWNLOADS, '375a0588-85e3-4999-b972-db451dd636db.svg'),
  'utf8'
);

const viewBox = potraceSrc.match(/viewBox="([^"]+)"/)[1];
const gMatch = potraceSrc.match(/<g\s+transform="([^"]+)"/);
const transform = gMatch ? gMatch[1] : 'translate(0,1790) scale(0.1,-0.1)';

const pathMatch = potraceSrc.match(/<path[^>]*\sd="([\s\S]+?)"/);
if (!pathMatch) throw new Error('No path found in potrace SVG');
const markD = pathMatch[1];

// IMPORTANT: this potrace output relies on cumulative winding across ALL its
// 274 subpaths inside a single `<path>` element to produce the line-art look
// (paper showing through). Splitting the subpaths into separate `<path>`s
// breaks the rendering — verified empirically. We must keep the mark as a
// single `<path>` and use SVG `<mask>`/`<clipPath>` for any region-level
// animation effects.
//
// We still detect the cartouche outer + inner subpaths' bboxes so the build
// script can position mask shapes (e.g. "reveal the figure region") accurately.
const markRawOrdered = splitSubpaths(markD).map((d, i) => ({ d, bbox: bboxOf(d), order: i }));
const markRawByArea = [...markRawOrdered].sort((a, b) => b.bbox.area - a.bbox.area);

const cartoucheOuter = markRawByArea[0];
const cartoucheInner = markRawByArea[1] &&
  bboxContains(cartoucheOuter.bbox, markRawByArea[1].bbox) &&
  markRawByArea[1].bbox.area > cartoucheOuter.bbox.area * 0.25
    ? markRawByArea[1]
    : null;

// The "figure region" — the area inside the cartouche where the figure lives.
// Approximated by the cartouche inner subpath's bbox if available, otherwise
// shrink the outer bbox by ~10% as a fallback.
const figureRegion = cartoucheInner ? cartoucheInner.bbox : {
  minX: cartoucheOuter.bbox.minX + cartoucheOuter.bbox.w * 0.08,
  minY: cartoucheOuter.bbox.minY + cartoucheOuter.bbox.h * 0.08,
  maxX: cartoucheOuter.bbox.maxX - cartoucheOuter.bbox.w * 0.08,
  maxY: cartoucheOuter.bbox.maxY - cartoucheOuter.bbox.h * 0.08,
};

// Rebuild the d-string from ALL subpaths in their original order (preserves winding).
const fullMarkD = markRawOrdered.map(s => s.d).join(' ');

// Emit cartouche-region and figure-region metadata as data-attributes on <g>
// elements so the build script can read them for mask positioning.
const fr = figureRegion;
const co = cartoucheOuter.bbox;

const markOut = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">
  <g id="mark" transform="${transform}" fill="currentColor" stroke="none"
     data-cartouche-bbox="${co.minX} ${co.minY} ${co.maxX} ${co.maxY}"
     data-figure-region="${fr.minX} ${fr.minY} ${fr.maxX} ${fr.maxY}">
    <path class="ink" d="${fullMarkD}"/>
  </g>
</svg>
`;

await fs.writeFile(path.join(ASSETS, 'mark.svg'), markOut);
console.log(`mark.svg  →  single <path> with ${markRawOrdered.length} subpaths (cartouche-bbox + figure-region metadata embedded)`);

// ---------- 2. WORDMARK (real vector, 2 compound paths — one per line) ----------

const wmSrc = await fs.readFile(path.join(DOWNLOADS, 'barraErranteLetras.svg'), 'utf8');
const wmVB = wmSrc.match(/viewBox="([^"]+)"/)?.[1] || '0 0 586 175';
const wmPathsD = [...wmSrc.matchAll(/<path[^>]*\sd="([\s\S]+?)"/g)].map(m => m[1]);
if (wmPathsD.length < 2) throw new Error('Wordmark needs at least 2 lines');

const LINES = [
  { id: 'barra',   letters: ['B','A','R','R','A'],        bold: [2, 3] },
  { id: 'errante', letters: ['E','R','R','A','N','T','E'], bold: [2, 3, 4] },
];

let wmBody = '';
let wmReport = [];

for (let lineIdx = 0; lineIdx < 2; lineIdx++) {
  const spec = LINES[lineIdx];
  const raw = splitSubpaths(wmPathsD[lineIdx]).map(d => ({ d, bbox: bboxOf(d) }));
  const grouped = groupHoles(raw);
  // sort left-to-right
  grouped.sort((a, b) => a.bbox.minX - b.bbox.minX);

  wmBody += `  <g id="line-${spec.id}">\n`;
  grouped.forEach((item, i) => {
    const name = spec.letters[i] || '?';
    const isBold = spec.bold.includes(i);
    const cls = isBold ? 'l bold' : 'l';
    wmBody += `    <path class="${cls}" data-letter="${name}" data-idx="${i}" d="${[item.d, ...item.holes].join(' ')}"/>\n`;
  });
  wmBody += '  </g>\n';

  wmReport.push(`${spec.id.toUpperCase()}: ${grouped.length} letters (expected ${spec.letters.length})`);
}

const wmOut = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${wmVB}" fill="currentColor" fill-rule="evenodd">
${wmBody}</svg>
`;

await fs.writeFile(path.join(ASSETS, 'wordmark.svg'), wmOut);
console.log(`wordmark.svg →  ${wmReport.join(', ')}`);
