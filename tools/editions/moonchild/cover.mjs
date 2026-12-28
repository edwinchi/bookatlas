import { chromium } from 'file:///C:/projects/bookatlas/node_modules/.pnpm/playwright@1.64.1/node_modules/playwright/index.mjs';
import { pathToFileURL } from 'node:url';
const [html, out] = process.argv.slice(2);
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1200, height: 1800 } });
await p.goto(pathToFileURL(html).href);
await p.screenshot({ path: out, type: 'jpeg', quality: 90 });
await b.close();
