#!/usr/bin/env node
// Quick preview generator — writes a standalone HTML showing PRÓXIMAMENTE…
// rendered with the hand-traced glyphs, alongside the wordmark for comparison.

import fs from 'node:fs/promises';
import { proximamenteSVG } from './proximamente-letters.mjs';

const svg = proximamenteSVG();
const wmRaw = await fs.readFile('/Users/carlosarroyo/Documents/barraErrante/prototypes/assets/wordmark.svg', 'utf8');

const html = `<!doctype html>
<html><head><meta charset="utf-8"><title>próximamente preview</title>
<style>
:root { --paper: #f4ede0; --ink: #0a0a0a; }
body { background: var(--paper); color: var(--ink); padding: 56px 48px; font-family: system-ui; }
h2 { font-weight: 800; letter-spacing: 0.04em; text-transform: uppercase; font-size: 13px; margin: 0 0 12px; }
.box { margin-bottom: 56px; }
.box svg { display: block; }
.wm { max-width: 720px; }
.pmx { max-width: 720px; }
</style>
</head>
<body>
<div class="box">
<h2>Wordmark (hand-lettered original, for reference)</h2>
<div class="wm">${wmRaw}</div>
</div>
<div class="box">
<h2>PRÓXIMAMENTE… (hand-traced glyphs)</h2>
<div class="pmx">${svg}</div>
</div>
</body></html>
`;

await fs.writeFile('/tmp/proximamente-preview.html', html);
await fs.writeFile('/Users/carlosarroyo/Documents/barraErrante/prototypes/assets/proximamente.svg', svg);
console.log('Wrote /tmp/proximamente-preview.html and prototypes/assets/proximamente.svg');
