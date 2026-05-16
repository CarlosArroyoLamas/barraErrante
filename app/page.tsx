import fs from "node:fs/promises";
import path from "node:path";
import Intro from "./Intro";

// Read the inlined SVG assets at build time (server component). For static
// export this happens once during `next build`; the resulting strings are
// embedded into the static HTML output.
async function loadAssets() {
  const dir = path.join(process.cwd(), "public", "intro");
  const [mark, wordmark, proximamente] = await Promise.all([
    fs.readFile(path.join(dir, "mark.svg"), "utf8"),
    fs.readFile(path.join(dir, "wordmark.svg"), "utf8"),
    fs.readFile(path.join(dir, "proximamente.svg"), "utf8"),
  ]);
  return { mark, wordmark, proximamente };
}

export default async function Home() {
  const { mark, wordmark, proximamente } = await loadAssets();
  return (
    <Intro
      markSvg={mark}
      wordmarkSvg={wordmark}
      proximamenteSvg={proximamente}
    />
  );
}
