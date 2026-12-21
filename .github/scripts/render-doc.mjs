// Turns a Markdown document (PRIVACY.md, TERMS.md) into a page of the site. The Pages workflow runs it:
//
//   node .github/scripts/render-doc.mjs PRIVACY.md _site/privacy.html
//
// GitHub's Markdown API does the converting, so the site still has nothing to install. Set
// GITHUB_TOKEN to avoid the low rate limit for anonymous calls; the workflow passes its own token.
// The page's title is the document's first "# " heading.
import { readFile, writeFile } from 'node:fs/promises';

const [src, out] = process.argv.slice(2);
if (!src || !out) {
  console.error('Usage: node render-doc.mjs <document.md> <page.html>');
  process.exit(2);
}

const md = await readFile(src, 'utf8');
const title = md.match(/^#\s+(.+)$/m)?.[1].trim() ?? 'Draw log';

const res = await fetch('https://api.github.com/markdown', {
  method: 'POST',
  headers: {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}),
  },
  body: JSON.stringify({ text: md, mode: 'markdown' }),
});
if (!res.ok) {
  console.error(`GitHub's Markdown API answered ${res.status}: ${await res.text()}`);
  process.exit(1);
}
const body = await res.text();

const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

await writeFile(out, `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · Draw log</title>
<style>
  :root { --bg: #e8ecf0; --surface: #f6f8fa; --ink: #18202a; --muted: #66717d; --rule: #cdd5dd; --link: #067a72; color-scheme: light dark; }
  @media (prefers-color-scheme: dark) {
    :root { --bg: #171b22; --surface: #1f242d; --ink: #e6ebf1; --muted: #8e99a6; --rule: #2f3641; --link: #40e0d0; }
  }
  body { margin: 0; background: var(--bg); color: var(--ink); font: 15px/1.6 "Instrument Sans", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  main { max-width: 44rem; margin: 24px auto; padding: 8px 24px 24px; background: var(--surface); border-radius: 16px; }
  .back { display: inline-block; margin-top: 16px; }
  h1 { font-size: 26px; line-height: 1.25; margin: 20px 0 8px; }
  h2 { font-size: 18px; margin: 28px 0 6px; padding-top: 16px; border-top: 1px solid var(--rule); }
  p, ul { margin: 8px 0; }
  li { margin: 4px 0; }
  a { color: var(--link); }
  code { font: 0.92em "DM Mono", ui-monospace, Consolas, monospace; }
  .anchor { display: none; } /* GitHub's heading link icons */
  @media (max-width: 600px) { main { margin: 0; border-radius: 0; padding: 4px 18px 24px; } }
</style>
</head>
<body>
<main>
<a class="back" href="./">← Back to Draw log</a>
${body}
</main>
</body>
</html>
`);
