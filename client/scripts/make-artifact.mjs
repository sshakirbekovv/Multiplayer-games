// Wraps the artifact build (dist-artifact/game.js + game.css) into the page
// fragment a claude.ai artifact expects (no doctype/html/head/body: the host
// adds that skeleton). Usage: node scripts/make-artifact.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const dist = path.resolve(here, '../dist-artifact');
const css = fs.readFileSync(path.join(dist, 'game.css'), 'utf8');

const page = `<title>Пиксель-Арена</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Golos+Text:wght@400;500;600&family=Press+Start+2P&display=swap" rel="stylesheet">
<style>
${css}
</style>
<div id="root"></div>
<script src="game.js"></script>
`;

fs.writeFileSync(path.join(dist, 'index.html'), page);
console.log(`artifact page written: ${path.join(dist, 'index.html')} (${page.length} chars), game.js ${fs.statSync(path.join(dist, 'game.js')).size} bytes`);
