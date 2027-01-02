// Plain checks of the rules in tests/policy/build.mjs: node tests/policy/check.mjs. Uses invented content in a temporary folder.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.dirname(fileURLToPath(import.meta.url)), repo = path.join(root, '..', '..');
const t = fs.mkdtempSync(path.join(os.tmpdir(), 'gbp-'));
const src = JSON.parse(fs.readFileSync(path.join(root, 'content/issues/2027-01-04.json'))), reg = JSON.parse(fs.readFileSync(path.join(root, 'content/register.json')));
Object.assign(src, { status: 'draft', approvedBy: '', approvedOn: '' }); // the tests start from a draft, whatever the real issue's state
const J = x => JSON.parse(JSON.stringify(x)); let n = 0, fail = 0;
const run = (name, issues, r, pub, want) => {
  const d = path.join(t, String(n++)); fs.mkdirSync(path.join(d, 'c/issues'), { recursive: true });
  for (const i of issues) fs.writeFileSync(path.join(d, 'c/issues', i.date + '.json'), JSON.stringify(i));
  fs.writeFileSync(path.join(d, 'c/register.json'), JSON.stringify(r)); fs.copyFileSync(path.join(root, 'content/sources.json'), path.join(d, 'c/sources.json'));
  fs.mkdirSync(d + '/o'); fs.copyFileSync(path.join(repo, 'sitemap.xml'), d + '/o/sitemap.xml');
  let out, ok = true; try { out = execFileSync('node', [path.join(root, 'build.mjs'), '--content', d + '/c', '--root', d + '/o', '--work', d + '/w', ...(pub ? [] : ['--preview'])], { encoding: 'utf8', stdio: 'pipe' }); } catch (e) { ok = false; out = e.stderr; }
  const pass = want(ok, out, d + '/o'); if (!pass) fail++; console.log((pass ? 'ok    ' : 'FAIL  ') + name + (pass ? '' : '\n' + out));
};
const mod = f => { const i = J(src); f(i); return [i]; }, refuses = w => (ok, o) => !ok && o.includes(w);
run('refuses a news site as a source', mod(i => i.items[0].sources[0].url = 'https://schoolsweek.co.uk/x'), reg, 0, refuses('not an official source'));
run('refuses a lookalike address', mod(i => i.items[0].sources[0].url = 'https://fakegov.uk/x'), reg, 0, refuses('not an official source'));
run('refuses a requirement with no date', mod(i => i.items[0].effective = null), reg, 0, refuses('needs an effective date'));
run('refuses an unknown status', mod(i => i.items[1].status = 'maybe'), reg, 0, refuses('unknown status'));
run('refuses an issue that leaves out the council source', mod(i => i.assurance = i.assurance.filter(a => !a.url.includes('birmingham.gov.uk'))), reg, 0, refuses('assurance must report'));
run('refuses a requirement with no words from the source', mod(i => delete i.items[0].evidence), reg, 0, refuses('needs evidence'));
run('refuses an issue that skips a listed source', mod(i => i.assurance = i.assurance.filter(a => !a.url.includes('keeping-children-safe'))), reg, 0, refuses('assurance must report'));
run('refuses an archived issue that was not frozen', [J(src), { ...J(src), date: '2027-01-11' }], reg, 0, refuses('--freeze'));
run('refuses an issue not dated a Monday', mod(i => i.date = '2027-01-05'), reg, 0, refuses('must be a Monday'));
run('refuses an action missing from the register', mod(i => i.actions.push('A99')), reg, 0, refuses('not in the register'));
run('refuses approval with no name', mod(i => i.status = 'approved'), reg, 0, refuses('approvedBy'));
const P = d => d + '/policy/', R = (d, f) => fs.readFileSync(P(d) + f, 'utf8');
run('live build leaves a draft out: no issue page, and the front page says the first issue is being checked', [J(src)], reg, 1, (ok, o, d) => ok && !fs.existsSync(P(d) + '2027-01-04.html') && /first issue is being checked/.test(R(d, 'index.html')) && !R(d, 'index.html').includes(src.headlineTitle) && !fs.readFileSync(d + '/sitemap.xml', 'utf8').includes('2027-01-04'));
run('preview build shows a draft, marked as a draft and kept out of search engines', [J(src)], reg, 0, (ok, o, d) => ok && /<b>Draft\.<\/b>/.test(fs.readFileSync(d.replace(/o$/, 'w') + '/policy/2027-01-04.html', 'utf8')) && /noindex/.test(fs.readFileSync(d.replace(/o$/, 'w') + '/policy/2027-01-04.html', 'utf8')) && !fs.existsSync(P(d)));
const a = J(src); Object.assign(a, { status: 'approved', approvedBy: 'Test', approvedOn: '2027-01-04', actions: reg.map(r => ({ ...r, note: 'FROZEN COPY' })) });
const b = J(src); Object.assign(b, { date: '2027-01-11', status: 'approved', approvedBy: 'Test', approvedOn: '2027-01-11', headlineTitle: 'Invented <b>second</b> issue' });
run('second week: the old issue keeps its own page and frozen actions, text is escaped, the sitemap lists both', [a, b], reg, 1, (ok, o, d) => ok && /FROZEN COPY/.test(R(d, '2027-01-04.html')) && !/FROZEN COPY/.test(R(d, '2027-01-11.html')) && /policy\/2027-01-04"/.test(R(d, 'index.html')) && R(d, 'index.html').includes('Invented &lt;b&gt;second') && !/noindex/.test(R(d, 'index.html')) && ['policy/', 'policy/2027-01-04', 'policy/2027-01-11'].every(u => fs.readFileSync(d + '/sitemap.xml', 'utf8').includes(`<loc>https://governorbrief.co.uk/${u}</loc>`)));
b.status = 'draft';
run('live build keeps the last approved issue while a draft waits', [a, b], reg, 1, (ok, o, d) => ok && !R(d, 'index.html').includes('Invented') && !fs.existsSync(P(d) + '2027-01-11.html'));
run('the header and footer are the site’s own, and the page forbids forms and outside connections', [a], reg, 1, (ok, o, d) => { const s = fs.readFileSync(path.join(repo, 'services.html'), 'utf8'), h = R(d, '2027-01-04.html'); return ok && h.includes(s.slice(s.indexOf('<footer'))) && h.includes(s.slice(s.indexOf('<header'), s.indexOf('</header>')).replace(' aria-current="page"', '')) && /form-action 'none'/.test(h) && /connect-src 'none'/.test(h) && (h.match(/<h1[ >]/g) || []).length === 1 && h.includes('<link rel="canonical" href="https://governorbrief.co.uk/policy/2027-01-04"'); });
fs.rmSync(t, { recursive: true }); console.log(`${n - fail} of ${n} passed`); process.exit(fail ? 1 : 0);
