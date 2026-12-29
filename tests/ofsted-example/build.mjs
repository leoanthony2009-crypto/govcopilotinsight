/* Turns the compact copy of Ofsted's fictional example into a page with the IDSR's own markup, for the tests.
   `edit` lets a test change the text first (a renamed column, a new year label). */
import { readFileSync } from 'node:fs';
const RELEASE = '13 November 2026';
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
export function ofstedExample(edit = t => t) {
  const text = edit(readFileSync(new URL('./2026-11-13.txt', import.meta.url), 'utf8'));
  let out = '', cols = [], ths = [], open = null;
  const close = () => { if (!open) return; out += `<h3>${esc(open.h)}</h3><details class="govuk-details"><summary>Table</summary><table class="govuk-table"><thead><tr>${(ths.length ? ths : cols).map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${open.rows.map(r => `<tr>${r.map((c, i) => `<td headers="${open.cols[i] || ''}">${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></details>\n`; open = null; ths = []; };
  for (const line of text.split('\n')) {
    if (!line || line.startsWith('# ')) continue;
    if (line.startsWith('## ')) { close(); out += `<h2>${esc(line.slice(3))}</h2>\n`; }
    else if (line.startsWith('### ')) { close(); out += `<h3>${esc(line.slice(4))}</h3>\n`; }
    else if (line.startsWith('P ')) { close(); out += `<p>${esc(line.slice(2))}</p>\n`; }
    else if (line.startsWith('L ')) { close(); out += `<li>${esc(line.slice(2))}</li>\n`; }
    else if (line.startsWith('@ ')) { close(); open = { h: line.slice(2), rows: [], cols }; }
    else if (line.startsWith('^ ')) { if (open && open.rows.length) close(); ths = line.slice(2).split('|'); }
    else if (line.startsWith('! ')) { if (open && open.rows.length) close(); cols = line.slice(2).split('|'); if (open) open.cols = cols; }
    else open.rows.push(line.split('|'));
  }
  close();
  return `<!DOCTYPE html><html lang="en"><head><title>Ofsted | Inspection Data Summary Report</title></head><body><header class="govuk-header">GOV.UK</header><p>Inspection Data Summary Report</p><h1>Example primary IDSR</h1>\n<p>Release date: ${RELEASE} IDSR news page IDSR guidance</p>\n<h3>School details</h3>\n<p>URN: 888888 LAESTAB: 8888888</p>\n<p>Local authority: NA</p>\n<p>Phase of education: NA Type of education: NA</p>\n<p>Ofsted: find an inspection report</p>\n${out}</body></html>`;
}
