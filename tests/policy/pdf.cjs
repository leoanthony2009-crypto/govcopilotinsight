// Turns tests/policy/out/pdf-src/*.html into tagged two-page PDFs beside the pages that build.mjs last wrote.
// Run after build.mjs:  node tests/policy/pdf.cjs
const fs = require('fs'), path = require('path');
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node-tools/node_modules/playwright'); }
const out = path.join(__dirname, 'out'), src = path.join(out, 'pdf-src'), target = fs.readFileSync(path.join(out, 'pdf-target.txt'), 'utf8');
(async () => {
  const b = await pw.chromium.launch(); let fail = 0;
  for (const f of fs.readdirSync(src).filter(f => f.endsWith('.html'))) {
    const p = await b.newPage(); await p.goto('file://' + path.join(src, f)); await p.evaluate(() => document.fonts.ready);
    const draft = f.includes('DRAFT'), file = path.join(target, f.replace('.html', '.pdf'));
    let pages, scale;
    for (scale of [1, 0.96, 0.92, 0.88]) {
      await p.pdf({ path: file, format: 'A4', printBackground: true, tagged: true, outline: true, margin: { top: '10mm', bottom: '14mm', left: '13mm', right: '13mm' }, scale, displayHeaderFooter: true, headerTemplate: '<span></span>',
        footerTemplate: `<div style="font:7pt Arial;color:#4B5B6E;width:100%;padding:0 13mm;display:flex;justify-content:space-between"><span>${draft ? 'DRAFT, not approved. ' : ''}General information, not legal advice. Not endorsed by Ofsted, DfE, Birmingham City Council or the Archdiocese of Birmingham.</span><span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span></div>` });
      pages = (fs.readFileSync(file, 'latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
      if (pages <= 2) break;
    }
    console.log(`${path.basename(file)}: ${pages} page(s)${scale < 1 ? `, shrunk to ${scale * 100}% to fit` : ''}`);
    if (pages > 2) { console.error('Too long for two pages: shorten the issue.'); fail = 1; }
    await p.close();
  }
  await b.close(); process.exit(fail);
})();
