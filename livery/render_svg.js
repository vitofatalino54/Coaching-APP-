const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const svg = fs.readFileSync(process.argv[2], 'utf8');
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1552, height: 688 }, deviceScaleFactor: 3 });
  await p.setContent(`<html><body style="margin:0">${svg}</body></html>`);
  await p.locator('svg').screenshot({ path: process.argv[3] });
  await b.close();
})();
