# barra errante — intro animation prototypes

Five standalone HTML prototypes exploring intro-animation directions for the site. No build step — each file is self-contained and loads GSAP from CDN.

## View

Open `prototypes/index.html` in a browser to see the gallery, or open any direction file directly:

- `01-sketched.html` — Sketched into existence (SVG stroke-on draw)
- `02-walker.html` — The wanderer walks in (figure translates into cartouche)
- `03-ink-bleed.html` — Ink bleed (radial mask reveal with blur sharpen)
- `04-typographic.html` — Typographic theater (huge wordmark, bold-cluster beats, Flip handoff)
- `05-curtain.html` — Curtain (full-screen tagline wipes off, marquee resolves)

Quick local serve (optional, only needed if a browser blocks file:// for some reason):

```
cd prototypes && python3 -m http.server 5173
# then open http://localhost:5173
```

## What's a placeholder vs final

- **Wanderer mark** in every prototype is an inline SVG **placeholder line drawing**, not the actual hand-drawn logo. The motion patterns will work identically once the real logo is swapped in as inline SVG.
- **Wordmark** is set in Archivo (weights 300 / 900) to approximate the mixed-weight character of the real lettering. The final site should use the actual hand-lettered wordmark as SVG so its inky personality is preserved.

## Swapping in the real logo

For each prototype:
1. Inline the real logo SVG inside the existing `<svg class="mark">` block, keeping the `class="mark"` (and per-path `class="p"` where stroke animations rely on individual paths).
2. For stroke-on (`01-sketched.html`), each animated path needs `pathLength="1"` and the `p` class.
3. The wordmark `<div class="wordmark">…</div>` can stay as HTML or be replaced with an SVG wordmark; the animation hooks are by class (`.l`, `.l.bold`), so keep those.
