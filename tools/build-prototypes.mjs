#!/usr/bin/env node
// Generates the 5 intro-animation prototype HTML files in `prototypes/`.
// The mark is a single inlined `<path>` (potrace output, full subpath set)
// so its line-art rendering is preserved. Per-region "separation" effects
// use SVG masks/clipPaths that operate on the rendered output instead of
// surgically splitting path data. See feedback-potrace-compound-paths memory.

import fs from 'node:fs/promises';
import path from 'node:path';
import { proximamenteSVG } from './proximamente-letters.mjs';

const PROXIMAMENTE_SVG = proximamenteSVG();

const ROOT = '/Users/carlosarroyo/Documents/barraErrante';
const ASSETS = path.join(ROOT, 'prototypes/assets');
const OUT = path.join(ROOT, 'prototypes');

const markSvg = await fs.readFile(path.join(ASSETS, 'mark.svg'), 'utf8');
const wmSvg = await fs.readFile(path.join(ASSETS, 'wordmark.svg'), 'utf8');

function inner(svg) {
  return svg.match(/<svg[^>]*>([\s\S]*)<\/svg>/)[1].trim();
}
function viewBox(svg) { return svg.match(/viewBox="([^"]+)"/)[1]; }
function attr(svg, name) { return svg.match(new RegExp(name + '="([^"]+)"'))?.[1]; }

const MARK_INNER = inner(markSvg);
const MARK_VB = viewBox(markSvg);
const WM_INNER = inner(wmSvg);
const WM_VB = viewBox(wmSvg);

// Extract the two wordmark line groups separately so direction 04 variants
// can compose them with the logo between/around them.
const WM_BARRA_G = WM_INNER.match(/<g id="line-barra">[\s\S]*?<\/g>/)[0];
const WM_ERRANTE_G = WM_INNER.match(/<g id="line-errante">[\s\S]*?<\/g>/)[0];

function barraEl(opts = {}) {
  // BARRA letters live around y=5..71 in the wordmark viewBox (0 0 586 175).
  const width = opts.width ?? '100%';
  return `<svg class="wordmark line-barra ${opts.className ?? ''}" viewBox="0 0 586 80" width="${width}" preserveAspectRatio="xMidYMid meet" fill="currentColor" fill-rule="evenodd" aria-hidden="true">${WM_BARRA_G}</svg>`;
}
function erranteEl(opts = {}) {
  // ERRANTE letters live around y=82..172.
  const width = opts.width ?? '100%';
  return `<svg class="wordmark line-errante ${opts.className ?? ''}" viewBox="0 80 586 95" width="${width}" preserveAspectRatio="xMidYMid meet" fill="currentColor" fill-rule="evenodd" aria-hidden="true">${WM_ERRANTE_G}</svg>`;
}

// Parse the cartouche-bbox metadata embedded in mark.svg (in path-local coords,
// before the outer transform). Convert to user-space (the viewBox coord system).
// Transform path-local (x, y) → user-space:
//   x_us = 0.1 * x,    y_us = 1790 - 0.1 * y   (Y flips)
const cartoucheBboxPL = attr(markSvg, 'data-cartouche-bbox').split(/\s+/).map(Number);
const [cbMinX, cbMinY, cbMaxX, cbMaxY] = cartoucheBboxPL;
const cartoucheUS = {
  minX: 0.1 * cbMinX, maxX: 0.1 * cbMaxX,
  minY: 1790 - 0.1 * cbMaxY, maxY: 1790 - 0.1 * cbMinY,
};
cartoucheUS.w = cartoucheUS.maxX - cartoucheUS.minX;
cartoucheUS.h = cartoucheUS.maxY - cartoucheUS.minY;
cartoucheUS.cx = (cartoucheUS.minX + cartoucheUS.maxX) / 2;
cartoucheUS.cy = (cartoucheUS.minY + cartoucheUS.maxY) / 2;

// Direction 02's walker uses two ellipses with an animated clip:
// - maskEllipse: how much of the cartouche interior gets hidden in the static
//   layer (covers peripheral figure details so they're not visible before the
//   wanderer arrives).
// - clipEllipse FINAL: matches the mask so the final composition is complete.
// - clipEllipse START: tighter so the figure walks in with clean edges (no
//   cartouche fragments dragging along).
// During the animation, GSAP grows the clipPath's <ellipse> rx/ry from START
// values to FINAL values as the figure lands, "filling in" peripheral details.
const maskEllipse = {
  cx: cartoucheUS.cx, cy: cartoucheUS.cy,
  rx: (cartoucheUS.w / 2) * 0.92,
  ry: (cartoucheUS.h / 2) * 0.92,
};
const clipStart = {
  rx: (cartoucheUS.w / 2) * 0.78,
  ry: (cartoucheUS.h / 2) * 0.78,
};
const clipFinal = {
  rx: maskEllipse.rx,
  ry: maskEllipse.ry,
};

// ---------- shared scaffolding ----------

const HEAD = `<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Cormorant:ital,wght@0,400;1,400;1,500&family=Archivo:wght@300;500;800&display=swap" rel="stylesheet" />`;

const BASE_CSS = `
:root { --paper: #f4ede0; --ink: #0a0a0a; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; height: 100%; background: var(--paper); color: var(--ink); font-family: 'Archivo', sans-serif; overflow: hidden; }
.stage { position: fixed; inset: 0; display: grid; place-items: center; padding: 24px; }
.mark, .wordmark { color: var(--ink); display: block; }
.label { position: fixed; top: 28px; left: 32px; font-size: 11px; letter-spacing: 0.22em; text-transform: uppercase; opacity: 0.7; z-index: 9; }
.label em { font-family: 'Cormorant', serif; font-style: italic; font-size: 14px; letter-spacing: 0.02em; text-transform: none; }
.controls { position: fixed; bottom: 24px; right: 28px; display: flex; gap: 14px; z-index: 9; }
.controls button, .controls a { font: inherit; font-size: 12px; letter-spacing: 0.18em; text-transform: uppercase; background: transparent; color: var(--ink); border: 1px solid var(--ink); padding: 10px 16px; cursor: pointer; text-decoration: none; transition: background 160ms ease, color 160ms ease; }
.controls button:hover, .controls a:hover { background: var(--ink); color: var(--paper); }
.nav { position: fixed; bottom: 24px; left: 32px; font-family: 'Cormorant', serif; font-style: italic; font-size: 14px; opacity: 0.7; z-index: 9; }
.nav a { color: inherit; text-decoration: none; border-bottom: 1px solid currentColor; }
`;

function markEl({ width, className = 'mark', extraDefs = '', maskRef = '' } = {}) {
  // Inline the entire mark.svg contents as a child SVG, optionally adding
  // <defs> for masks/clipPaths and a `mask=` attribute on the inner <g>.
  // We splice the maskRef onto the inner <g id="mark">.
  let content = MARK_INNER;
  if (maskRef) {
    content = content.replace('<g id="mark"', `<g id="mark" mask="${maskRef}"`);
  }
  return `<svg class="${className}" viewBox="${MARK_VB}" width="${width}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${extraDefs}${content}</svg>`;
}

function wmEl({ width, className = 'wordmark' } = {}) {
  return `<svg class="${className}" viewBox="${WM_VB}" width="${width}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${WM_INNER}</svg>`;
}

function shell({ title, labelText, extraCss = '', body, script, nextHref }) {
  return `<!doctype html>
<html lang="es">
<head>
${HEAD}
<title>${title} — barra errante</title>
<style>${BASE_CSS}${extraCss}</style>
</head>
<body>
<div class="label">${labelText}</div>
${body}
<div class="nav"><a href="index.html">&larr; all directions</a></div>
<div class="controls">
  <button id="replay">Replay</button>
  <a href="${nextHref}">${nextHref === 'index.html' ? 'Done &rarr;' : 'Next &rarr;'}</a>
</div>
<script src="https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/gsap.min.js"></script>
<script>
${script}
document.getElementById('replay').addEventListener('click', play);
play();
</script>
</body>
</html>
`;
}

// ---------- 1. SKETCHED INTO EXISTENCE ----------
// Whole composition reveals via top-to-bottom clip-path wipe — feels like ink
// seeping down a page. Wordmark animates per-letter with bold-cluster beats.

const proto01 = shell({
  title: 'i. sketched into existence',
  labelText: 'direction i &mdash; <em>sketched into existence</em>',
  extraCss: `
.composition { display: flex; align-items: center; gap: 64px; }
.mark { width: 260px; height: auto; will-change: clip-path; }
.wordmark { width: 520px; height: auto; }
.wordmark .l { opacity: 0; }
`,
  body: `
<div class="stage">
  <div class="composition">
    ${markEl({ width: 260 })}
    ${wmEl({ width: 520 })}
  </div>
</div>`,
  nextHref: '02-walker.html',
  script: `
function play() {
  gsap.set('.mark', { clipPath: 'inset(100% 0% 0% 0%)' });
  gsap.set('.wordmark .l', { opacity: 0, y: 8 });

  const tl = gsap.timeline({ defaults: { ease: 'power2.inOut' } });

  // mark reveals top-to-bottom, like ink seeping into paper
  tl.to('.mark', { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.8 });

  // wordmark: bold clusters first (RR, RAN), then regulars
  tl.to('.wordmark .l.bold', {
    opacity: 1, y: 0,
    duration: 0.55,
    ease: 'power3.out',
    stagger: { each: 0.06 }
  }, '-=0.8');

  tl.to('.wordmark .l:not(.bold)', {
    opacity: 1, y: 0,
    duration: 0.6,
    ease: 'power2.out',
    stagger: { each: 0.05 }
  }, '-=0.4');
}
`,
});

// ---------- 2. THE WANDERER WALKS IN ----------
// Two layers: a static "cartouche-only" copy (mask hides the figure region)
// and an "incoming-figure" copy (clipped to figure region, translated from
// off-canvas, walks in with a vertical bob). When both are at final position,
// they recombine into the full composition without disturbing the original
// path's rendering.

const proto02 = (() => {
  const { cx: mcx, cy: mcy, rx: mrx, ry: mry } = maskEllipse;
  // ClipPath ellipse starts at clipStart (tight, no cartouche fragments).
  // It will be animated to clipFinal (matching mask) as the figure lands.
  const ccx = mcx, ccy = mcy;

  // Strip the outer <g id="mark"> wrapper from MARK_INNER and capture its
  // transform so we can re-wrap inside each layer without duplicating IDs.
  const markGMatch = MARK_INNER.match(/<g id="mark"([^>]*)>([\s\S]*)<\/g>/);
  const markGAttrs = markGMatch[1];        // includes transform="..." etc.
  const markGChildren = markGMatch[2];      // the <path .../>

  const oneLayer = (klass, ref) => `<g class="${klass}" ${ref}>
    <g${markGAttrs}>
      ${markGChildren}
    </g>
  </g>`;

  return shell({
    title: 'ii. the wanderer walks in',
    labelText: 'direction ii &mdash; <em>the wanderer walks in</em>',
    extraCss: `
.composition { position: relative; display: flex; flex-direction: column; align-items: center; gap: 32px; }
.frame { position: relative; width: 320px; height: 410px; overflow: hidden; }
.frame > svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.static-cartouche { will-change: opacity, transform; }
.incoming-figure { will-change: transform; transform-box: fill-box; transform-origin: center; }
.wordmark { width: 440px; height: auto; opacity: 0; }
`,
    body: `
<div class="stage">
  <div class="composition">
    <div class="frame">
      <svg viewBox="${MARK_VB}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
        <defs>
          <mask id="cartouche-only" maskUnits="userSpaceOnUse" x="0" y="0" width="1424" height="1790">
            <rect x="0" y="0" width="1424" height="1790" fill="white"/>
            <ellipse cx="${mcx}" cy="${mcy}" rx="${mrx}" ry="${mry}" fill="black"/>
          </mask>
          <clipPath id="figure-only" clipPathUnits="userSpaceOnUse">
            <ellipse id="clip-ellipse" cx="${ccx}" cy="${ccy}" rx="${clipStart.rx}" ry="${clipStart.ry}"/>
          </clipPath>
        </defs>
        ${oneLayer('static-cartouche', 'mask="url(#cartouche-only)"')}
        ${oneLayer('incoming-figure', 'clip-path="url(#figure-only)"')}
      </svg>
    </div>
    ${wmEl({ width: 440 })}
  </div>
</div>`,
    nextHref: '03-ink-bleed.html',
    script: `
function play() {
  const clipEl = document.getElementById('clip-ellipse');

  gsap.set('.static-cartouche', { opacity: 0, scale: 0.94, transformOrigin: '50% 50%' });
  gsap.set('.incoming-figure', { x: -360, y: 0, opacity: 1 });
  gsap.set('.wordmark', { opacity: 0, y: 24 });
  // start clip at the tight radii so walking figure has clean edges
  gsap.set(clipEl, { attr: { rx: ${clipStart.rx}, ry: ${clipStart.ry} } });

  const tl = gsap.timeline();

  // 1) cartouche stamps onto the page (figure region masked out — empty oval)
  tl.to('.static-cartouche', { opacity: 1, scale: 1, duration: 1.0, ease: 'power3.out' });

  // 2) the figure walks into the cartouche from off-canvas left, with a bob
  tl.to('.incoming-figure', { x: 0, duration: 1.7, ease: 'power1.inOut' }, '-=0.2');
  tl.to('.incoming-figure', { y: -10, duration: 0.26, repeat: 5, yoyo: true, ease: 'sine.inOut' }, '-=1.7');
  tl.to('.incoming-figure', { y: 0, duration: 0.35 });

  // 3) as figure settles, grow the clip ellipse so peripheral details fill in
  tl.to(clipEl, {
    attr: { rx: ${clipFinal.rx}, ry: ${clipFinal.ry} },
    duration: 0.7,
    ease: 'power2.out'
  }, '-=0.5');

  // 4) wordmark caption rises
  tl.to('.wordmark', { opacity: 1, y: 0, duration: 0.8, ease: 'power3.out' }, '-=0.4');
}
`,
  });
})();

// ---------- 3. INK BLEED ----------

const proto03 = shell({
  title: 'iii. ink bleed',
  labelText: 'direction iii &mdash; <em>ink bleed</em>',
  extraCss: `
body {
  background-image:
    radial-gradient(ellipse at 18% 12%, rgba(0,0,0,0.05), transparent 60%),
    radial-gradient(ellipse at 82% 88%, rgba(0,0,0,0.06), transparent 55%),
    url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='200' height='200'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.07 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>");
}
.composition { display: flex; align-items: center; gap: 64px; opacity: 0; filter: blur(8px); }
.mark { width: 260px; height: auto; }
.wordmark { width: 520px; height: auto; }
.drop { position: fixed; width: 16px; height: 16px; background: var(--ink); border-radius: 50%; top: 50%; left: 50%; transform: translate(-50%, -50%) scale(0); pointer-events: none; z-index: 2; }
`,
  body: `
<div class="drop" id="drop"></div>
<div class="stage">
  <div class="composition" id="composition">
    ${markEl({ width: 260 })}
    ${wmEl({ width: 520 })}
  </div>
</div>`,
  nextHref: '04-typographic.html',
  script: `
function play() {
  const comp = document.getElementById('composition');
  const drop = document.getElementById('drop');
  const setMask = r => {
    const g = 'radial-gradient(circle at 50% 50%, black 0%, black ' + r + '%, transparent ' + (r + 6) + '%)';
    comp.style.webkitMaskImage = g;
    comp.style.maskImage = g;
  };

  gsap.set(drop, { scale: 0, opacity: 1 });
  gsap.set(comp, { opacity: 0, filter: 'blur(8px)' });
  setMask(0);

  const tl = gsap.timeline();
  tl.to(drop, { scale: 1, duration: 0.32, ease: 'power3.in' });
  tl.to(drop, { scale: 26, opacity: 0, duration: 0.7, ease: 'power2.out' }, '+=0.05');

  const proxy = { r: 0 };
  tl.to(proxy, { r: 85, duration: 1.3, ease: 'power2.out', onUpdate: () => setMask(proxy.r) }, '-=0.75');
  tl.to(comp, { opacity: 1, duration: 0.9, ease: 'power2.out' }, '-=1.2');
  tl.to(comp, { filter: 'blur(0px)', duration: 1.0, ease: 'power2.out' }, '-=1.0');
}
`,
});

// ---------- 4. TYPOGRAPHIC THEATER — 4 variants of logo placement ----------

// Shared letter animation: regular letters first, then bold clusters land with
// elastic punch. Targets ANY ".wordmark .l" selector on the page.
const LETTER_ANIM = `
  gsap.set('.wordmark .l', { yPercent: 120, scale: 1, opacity: 1 });
  const tl = gsap.timeline({ defaults: { ease: 'power4.out' } });
  tl.to('.wordmark .l:not(.bold)', {
    yPercent: 0, duration: 1.0,
    stagger: { each: 0.07, from: 'start' }
  });
  tl.to('.wordmark .l.bold', {
    yPercent: 0, duration: 1.1, ease: 'expo.out',
    stagger: { each: 0.08 }
  }, '-=0.7');
  tl.fromTo('.wordmark .l.bold', { scale: 1.12 }, {
    scale: 1, duration: 0.7, ease: 'elastic.out(1, 0.55)', stagger: 0.06
  }, '-=0.6');
`;

// ----- 4A. Watermark backdrop — logo faded behind the letters -----

const proto04a = shell({
  title: 'iv·a. watermark backdrop',
  labelText: 'direction iv·a &mdash; <em>watermark backdrop</em>',
  extraCss: `
.stage { overflow: hidden; }
.watermark { position: absolute; inset: 0; display: grid; place-items: center; pointer-events: none; z-index: 0; opacity: 0; }
.watermark .mark { width: min(78vh, 64vw); height: auto; max-height: 90vh; }
#wordmarkWrap { position: relative; z-index: 1; display: flex; align-items: center; justify-content: center; }
.wordmark { width: min(86vw, 1500px); height: auto; }
.wordmark .l { transform-box: fill-box; transform-origin: center bottom; }
.proximamente {
  position: fixed; left: 50%; bottom: 9vh; transform: translateX(-50%);
  width: min(36vw, 480px); opacity: 0; z-index: 2; color: var(--ink);
}
.proximamente svg { display: block; width: 100%; height: auto; }
`,
  body: `
<div class="watermark" id="watermark">${markEl({ width: '100%' })}</div>
<div class="stage">
  <div id="wordmarkWrap">
    ${wmEl({ width: '100%' })}
  </div>
</div>
<div class="proximamente" id="proximamente">${PROXIMAMENTE_SVG}</div>`,
  nextHref: '04c-stamp.html',
  script: `
function play() {
  gsap.set('#watermark', { opacity: 0, scale: 1.08, transformOrigin: '50% 50%' });
  gsap.set('#proximamente', { opacity: 0, y: 8 });
  ${LETTER_ANIM}
  // watermark blooms in BEHIND the letters
  tl.to('#watermark', { opacity: 0.13, scale: 1, duration: 1.6, ease: 'power2.out' }, 0);
  // tagline arrives after the main composition has landed
  tl.to('#proximamente', { opacity: 0.85, y: 0, duration: 0.7, ease: 'power2.out' }, '+=0.15');
}
`,
});

// ----- 4C. Stamp finale — letters first, then a logo stamp lands -----

const proto04c = shell({
  title: 'iv·c. stamp finale',
  labelText: 'direction iv·c &mdash; <em>stamp finale</em>',
  extraCss: `
.stage { overflow: hidden; }
#wordmarkWrap { display: flex; align-items: center; justify-content: center; will-change: transform; }
.wordmark { width: min(86vw, 1500px); height: auto; }
.wordmark .l { transform-box: fill-box; transform-origin: center bottom; }
.stamp { position: fixed; inset: 0; display: grid; place-items: center; pointer-events: none; opacity: 0; }
.stamp .mark { width: min(34vh, 320px); height: auto; }
.proximamente {
  position: fixed; left: 50%; bottom: 7vh; transform: translateX(-50%);
  width: min(34vw, 440px); opacity: 0; z-index: 3; color: var(--ink);
}
.proximamente svg { display: block; width: 100%; height: auto; }
`,
  body: `
<div class="stage">
  <div id="wordmarkWrap">
    ${wmEl({ width: '100%' })}
  </div>
</div>
<div class="stamp" id="stamp">${markEl({ width: '100%' })}</div>
<div class="proximamente" id="proximamente">${PROXIMAMENTE_SVG}</div>`,
  nextHref: '05-curtain.html',
  script: `
function play() {
  gsap.set('#stamp', { opacity: 0, scale: 1.18, rotation: -4, transformOrigin: '50% 50%' });
  gsap.set('#wordmarkWrap', { scale: 1, y: 0 });
  gsap.set('#proximamente', { opacity: 0, y: 8 });
  ${LETTER_ANIM}
  // letters retreat further up to leave clear space for the stamp below
  tl.to('#wordmarkWrap', {
    scale: 0.38,
    y: () => -window.innerHeight * 0.42,
    duration: 1.0, ease: 'power3.inOut'
  }, '+=0.55');
  // then the logo stamps in below the letters
  tl.to('#stamp', { opacity: 1, scale: 1, rotation: 0, duration: 0.7, ease: 'back.out(1.3)' }, '-=0.25');
  // and the tagline resolves below
  tl.to('#proximamente', { opacity: 0.85, y: 0, duration: 0.7, ease: 'power2.out' }, '-=0.1');
}
`,
});

// ----- 4 (index page) — picker for the 2 surviving variants -----

const proto04 = `<!doctype html>
<html lang="es">
<head>
${HEAD}
<title>iv. typographic theater — variants</title>
<style>
${BASE_CSS}
header { display: flex; align-items: baseline; justify-content: space-between; border-bottom: 1px solid var(--ink); padding: 20px 32px 16px; margin: 0; }
header h1 { margin: 0; font-weight: 800; letter-spacing: -0.02em; font-size: 18px; text-transform: uppercase; }
header .meta { font-family: 'Cormorant', serif; font-style: italic; font-size: 14px; opacity: 0.7; }
html, body { overflow: auto; }
.variants { padding: 48px 32px 96px; display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 20px; }
.v { display: block; border: 1px solid var(--ink); padding: 24px 22px; text-decoration: none; color: inherit; background: var(--paper); transition: transform 220ms ease, box-shadow 220ms ease; }
.v:hover { transform: translate(-3px,-3px); box-shadow: 6px 6px 0 var(--ink); }
.v .num { font-family: 'Cormorant', serif; font-style: italic; font-size: 13px; opacity: 0.6; margin-bottom: 4px; }
.v h2 { margin: 0 0 10px; font-weight: 800; font-size: 18px; line-height: 1.1; letter-spacing: -0.01em; text-transform: uppercase; }
.v p { margin: 0; font-size: 13px; line-height: 1.45; opacity: 0.78; }
</style>
</head>
<body>
<header><h1>direction iv / typographic theater — 2 logo treatments</h1><span class="meta"><a href="index.html" style="color:inherit">&larr; all directions</a></span></header>
<div class="variants">
<a class="v" href="04a-watermark.html"><div class="num">iv·a.</div><h2>Watermark backdrop</h2><p>Logo faded BEHIND the letters as they animate. Subtle, editorial.</p></a>
<a class="v" href="04c-stamp.html"><div class="num">iv·c.</div><h2>Stamp finale</h2><p>Letters animate big, then retreat upward — the logo stamps in below them as the final hero moment.</p></a>
</div>
</body>
</html>
`;

// ---------- 5. CURTAIN ----------

const proto05 = shell({
  title: 'v. curtain',
  labelText: 'direction v &mdash; <em>curtain</em>',
  extraCss: `
.composition { display: flex; align-items: center; gap: 64px; opacity: 0; }
.mark { width: 260px; height: auto; }
.wordmark { width: 520px; height: auto; }
.curtain { position: fixed; inset: 0; background: var(--ink); color: var(--paper); display: grid; place-items: center; z-index: 5; }
.curtain .line-1 { font-family: 'Cormorant', serif; font-style: italic; font-size: clamp(28px, 4.2vw, 60px); letter-spacing: 0.02em; max-width: 80vw; text-align: center; opacity: 0; }
.curtain .line-2 { position: absolute; bottom: 48px; left: 50%; transform: translateX(-50%); font-size: 11px; letter-spacing: 0.4em; text-transform: uppercase; opacity: 0; }
.marquee-rule { position: fixed; left: 48px; right: 48px; bottom: 48px; height: 1px; background: var(--ink); opacity: 0; z-index: 1; }
.marquee-label { position: fixed; left: 48px; bottom: 60px; font-size: 11px; letter-spacing: 0.3em; text-transform: uppercase; opacity: 0; z-index: 1; }
.marquee-date { position: fixed; right: 48px; bottom: 60px; font-family: 'Cormorant', serif; font-style: italic; font-size: 14px; opacity: 0; z-index: 1; }
.label { mix-blend-mode: difference; color: #fff; }
`,
  body: `
<div class="stage">
  <div class="composition" id="composition">
    ${markEl({ width: 260 })}
    ${wmEl({ width: 520 })}
  </div>
</div>
<div class="marquee-rule"></div>
<span class="marquee-label">próxima parada</span>
<span class="marquee-date">viernes / madrid</span>
<div class="curtain" id="curtain">
  <span class="line-1">una barra que va donde tú vayas.</span>
  <span class="line-2">barra errante</span>
</div>`,
  nextHref: 'index.html',
  script: `
function play() {
  gsap.set('#curtain', { xPercent: 0 });
  gsap.set('.curtain .line-1', { opacity: 0, y: 14 });
  gsap.set('.curtain .line-2', { opacity: 0 });
  gsap.set('#composition', { opacity: 0 });
  gsap.set('.marquee-rule, .marquee-label, .marquee-date', { opacity: 0 });

  const tl = gsap.timeline();
  tl.to('.curtain .line-1', { opacity: 1, y: 0, duration: 0.9, ease: 'power3.out' })
    .to('.curtain .line-2', { opacity: 0.7, duration: 0.5 }, '-=0.3')
    .to({}, { duration: 1.0 });

  tl.to('#composition', { opacity: 1, duration: 0.001 });
  tl.to('#curtain', { xPercent: -100, duration: 1.0, ease: 'expo.inOut' });

  tl.to('.marquee-rule', { opacity: 1, duration: 0.6 }, '-=0.3');
  tl.to('.marquee-label', { opacity: 0.75, duration: 0.5 }, '-=0.5');
  tl.to('.marquee-date', { opacity: 0.85, duration: 0.5 }, '-=0.4');
}
`,
});

// ---------- gallery index ----------

const gallery = `<!doctype html>
<html lang="es">
<head>
${HEAD}
<title>barra errante — intro animation directions</title>
<style>
:root { --paper: #f4ede0; --ink: #0a0a0a; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; background: var(--paper); color: var(--ink); font-family: 'Archivo', sans-serif; }
body { min-height: 100vh; padding: 64px 48px 96px; }
header { display: flex; align-items: baseline; justify-content: space-between; border-bottom: 1px solid var(--ink); padding-bottom: 16px; margin-bottom: 56px; }
header h1 { margin: 0; font-weight: 800; letter-spacing: -0.02em; font-size: 22px; text-transform: uppercase; }
header .meta { font-family: 'Cormorant', serif; font-style: italic; font-size: 16px; opacity: 0.7; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 24px; }
.card { display: block; border: 1px solid var(--ink); padding: 28px 24px 24px; text-decoration: none; color: inherit; background: var(--paper); transition: transform 220ms ease, box-shadow 220ms ease; }
.card:hover { transform: translate(-3px, -3px); box-shadow: 6px 6px 0 var(--ink); }
.card .num { font-family: 'Cormorant', serif; font-style: italic; font-size: 14px; opacity: 0.6; margin-bottom: 4px; }
.card h2 { margin: 0 0 12px; font-weight: 800; font-size: 22px; line-height: 1.05; letter-spacing: -0.01em; text-transform: uppercase; }
.card p { margin: 0; font-size: 14px; line-height: 1.45; opacity: 0.78; }
.card .tag { display: inline-block; margin-top: 16px; font-size: 11px; letter-spacing: 0.18em; text-transform: uppercase; border-top: 1px solid var(--ink); padding-top: 10px; }
footer { margin-top: 80px; font-family: 'Cormorant', serif; font-style: italic; font-size: 15px; opacity: 0.7; max-width: 760px; }
</style>
</head>
<body>
<header>
<h1>barra errante / intro animation directions</h1>
<span class="meta">5 directions · real-asset prototypes</span>
</header>
<div class="grid">
<a class="card" href="01-sketched.html">
  <div class="num">i.</div>
  <h2>Sketched into existence</h2>
  <p>The composition reveals top-to-bottom like ink seeping into paper. Wordmark lands with bold-cluster beats.</p>
  <span class="tag">clip-path wipe · stagger</span>
</a>
<a class="card" href="02-walker.html">
  <div class="num">ii.</div>
  <h2>The wanderer walks in</h2>
  <p>The cartouche stamps onto the page first. Then the figure walks into the frame from off-canvas left, with a slight vertical bob, settles in. Wordmark caption rises.</p>
  <span class="tag">narrative · masked-region animation</span>
</a>
<a class="card" href="03-ink-bleed.html">
  <div class="num">iii.</div>
  <h2>Ink bleed</h2>
  <p>On textured paper, an ink drop blooms outward. The composition resolves through blur into focus as the bleed expands.</p>
  <span class="tag">mask reveal · texture</span>
</a>
<a class="card" href="04-typographic.html">
  <div class="num">iv.</div>
  <h2>Typographic theater &middot; 4 variants</h2>
  <p>Huge wordmark with bold-cluster beats. Four different treatments for the logo placement: watermark backdrop, centered between lines, stamp finale, or stacked brand layout.</p>
  <span class="tag">editorial · type-led · 4 variants</span>
</a>
<a class="card" href="05-curtain.html">
  <div class="num">v.</div>
  <h2>Curtain &rarr; marquee</h2>
  <p>A black curtain holds the manifesto line. It wipes off; the composition is already pinned behind it. Marquee chrome resolves.</p>
  <span class="tag">cinematic · wipe</span>
</a>
</div>
<footer>
Each prototype is standalone HTML with GSAP from CDN. The mark is inlined as a single &lt;path&gt; element (preserving potrace's compound-path rendering); per-region animation effects use SVG masks/clipPaths. The wordmark is split per letter for the typographic-theater bold-cluster beats. Re-run <code>node tools/build-prototypes.mjs</code> after editing the source assets or this generator.
</footer>
</body>
</html>
`;

await fs.writeFile(path.join(OUT, '01-sketched.html'), proto01);
await fs.writeFile(path.join(OUT, '02-walker.html'), proto02);
await fs.writeFile(path.join(OUT, '03-ink-bleed.html'), proto03);
await fs.writeFile(path.join(OUT, '04-typographic.html'), proto04);
await fs.writeFile(path.join(OUT, '04a-watermark.html'), proto04a);
await fs.writeFile(path.join(OUT, '04c-stamp.html'), proto04c);
await fs.writeFile(path.join(OUT, '05-curtain.html'), proto05);
await fs.writeFile(path.join(OUT, 'index.html'), gallery);

console.log('Wrote: 01-sketched.html, 02-walker.html, 03-ink-bleed.html, 04-typographic.html (+ 2 variants), 05-curtain.html, index.html');
console.log('Cartouche bbox (user-space):', cartoucheUS);
console.log('Mask ellipse:', maskEllipse);
console.log('Clip ellipse — start:', clipStart, ' / final:', clipFinal);
