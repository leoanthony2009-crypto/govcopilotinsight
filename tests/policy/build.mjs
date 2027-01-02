// Builds the weekly policy briefing pages of GovernorBrief from tests/policy/content/. No dependencies.
//   node tests/policy/build.mjs              the live pages: approved issues only -> /policy/
//   node tests/policy/build.mjs --preview    a private look, drafts included      -> tests/policy/out/policy/
//   --freeze  give earlier issues their own copy of their actions (run before changing the register)
// The header and footer are taken from services.html, so they always match the rest of the site.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..', '..');
const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf(n); return i < 0 ? d : argv[i + 1]; };
const PREVIEW = argv.includes('--preview');
const PUBLIC = !PREVIEW;
const content = opt('--content', path.join(here, 'content'));
const siteRoot = opt('--root', root);
const work = opt('--work', path.join(here, 'out'));
const outRoot = PREVIEW ? work : siteRoot;
const SITE = 'https://governorbrief.co.uk';

/* ---------- read and check ---------- */
const STATUS = { requirement: 'Confirmed requirement', condition: 'Condition of grant', guidance: 'Guidance', proposal: 'Proposal', announced: 'Announced, not yet in force' };
const SHORT = { requirement: 'Required', condition: 'Grant condition', guidance: 'Guidance', proposal: 'Proposal', announced: 'Announced' };
const RESULT = { read: 'Read', partial: 'Titles only', unread: 'Could not open' };
const STALE = 7; // days before the issue date after which a copy counts as old
const OFFICIAL = ['gov.uk', 'birminghamdiocese.org.uk', 'bdes.org.uk'];
const errors = [];
const bad = (f, m) => errors.push(`${f}: ${m}`);
const isDate = d => /^\d{4}-\d\d-\d\d$/.test(d || '') && !isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d);
const official = u => { try { const x = new URL(u); return x.protocol === 'https:' && OFFICIAL.some(h => x.hostname === h || x.hostname.endsWith('.' + h)); } catch { return false; } };
const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

const regFile = PUBLIC && fs.existsSync(path.join(content, 'register.approved.json')) ? 'register.approved.json' : 'register.json';
const register = JSON.parse(fs.readFileSync(path.join(content, regFile), 'utf8'));
const required = fs.existsSync(path.join(content, 'sources.json')) ? JSON.parse(fs.readFileSync(path.join(content, 'sources.json'), 'utf8')) : ['birmingham.gov.uk', 'birminghamdiocese.org.uk'];
let issues = fs.readdirSync(path.join(content, 'issues')).filter(f => f.endsWith('.json')).sort().reverse()
  .map(f => ({ file: f, ...JSON.parse(fs.readFileSync(path.join(content, 'issues', f), 'utf8')) }));

// --freeze: give every issue but the newest its own copy of its actions, so later register changes cannot alter it.
if (argv.includes('--freeze')) {
  for (const s of issues.slice(1)) if (s.actions.some(a => typeof a === 'string')) {
    const { file, ...rest } = s; rest.actions = s.actions.map(a => typeof a === 'string' ? register.find(r => r.id === a) : a);
    fs.writeFileSync(path.join(content, 'issues', file), JSON.stringify(rest, null, 1)); s.actions = rest.actions; console.log('Froze ' + file);
  }
}
const ids = new Set();
for (const a of register) {
  const f = `register ${a.id}`;
  if (ids.has(a.id)) bad(f, 'id used twice'); ids.add(a.id);
  for (const k of ['id', 'action', 'owner', 'note']) if (!a[k]) bad(f, `missing ${k}`);
  if (!['P1', 'P2', 'P3'].includes(a.priority)) bad(f, 'priority must be P1, P2 or P3');
  if (!['Open', 'In progress', 'Monitor', 'Closed'].includes(a.status)) bad(f, 'unknown status');
  if (a.deadline !== null && !isDate(a.deadline)) bad(f, 'bad deadline');
  if (!isDate(a.raised)) bad(f, 'bad raised date');
}
for (const s of issues) {
  const f = s.file;
  if (!isDate(s.date) || new Date(s.date).getUTCDay() !== 1) bad(f, 'issue date must be a Monday');
  if (f !== `${s.date}.json`) bad(f, 'file name and issue date differ');
  if (!['draft', 'approved'].includes(s.status)) bad(f, 'status must be draft or approved');
  if (s.status === 'approved' && (!s.approvedBy || !isDate(s.approvedOn))) bad(f, 'approved issue needs approvedBy and approvedOn');
  if (!isDate(s.window?.from) || !isDate(s.window?.to) || s.window.from > s.window.to || s.window.to > s.date) bad(f, 'bad reporting window');
  for (const k of ['headlineTitle', 'headline']) if (!s[k]) bad(f, `missing ${k}`);
  if (!(s.inBrief?.length >= 2 && s.inBrief.length <= 5 && s.inBrief.every(x => x.topic && x.text && x.text.length <= 170))) bad(f, 'inBrief needs 2 to 5 points, each with a topic and a text of 170 characters or fewer');
  for (const k of ['requirements', 'guidance', 'proposals', 'decisions']) if (!Array.isArray(s.glance?.[k])) bad(f, `missing glance.${k}`);
  for (const k of ['decide', 'plan', 'watch']) if (!Array.isArray(s.desk?.[k])) bad(f, `missing desk.${k}`);
  for (const i of s.items) {
    const g = `${f}, ${i.topic}`;
    if (!STATUS[i.status]) bad(g, 'unknown status');
    for (const k of ['topic', 'summary', 'affected', 'effectiveText']) if (!i[k]) bad(g, `missing ${k}`);
    if (!isDate(i.published)) bad(g, 'missing published date');
    if (['requirement', 'condition'].includes(i.status) && !isDate(i.effective)) bad(g, 'a confirmed requirement needs an effective date');
    if (['requirement', 'condition'].includes(i.status) && !(i.evidence?.length && i.evidence.every(q => q && q.length <= 125))) bad(g, 'a requirement needs evidence: the source’s own words, 125 characters or fewer each');
    if (!i.leaders?.length || !i.governors?.length) bad(g, 'needs leader actions and governor questions');
    if (!i.sources?.length) bad(g, 'no source');
    for (const x of i.sources || []) if (!official(x.url)) bad(g, `not an official source: ${x.url}`);
  }
  for (const r of s.radar) { if (!isDate(r.date)) bad(f, `radar date: ${r.label}`); if (!STATUS[r.kind]) bad(f, `radar kind: ${r.label}`); }
  for (const l of s.local) { if (!official(l.url)) bad(f, `not an official source: ${l.url}`); if (!RESULT[l.state]) bad(f, `local state: ${l.name}`); }
  for (const c of required) if (!s.assurance.some(a => a.url.includes(c))) bad(f, `assurance must report on ${c}, even when it could not be opened`);
  for (const a of s.assurance) { if (!official(a.url)) bad(f, `not an official source: ${a.url}`); if (!RESULT[a.result]) bad(f, `assurance result: ${a.source}`); if (!isDate(a.checked)) bad(f, `assurance checked date: ${a.source}`); }
  for (const a of s.actions) { const id = typeof a === 'string' ? a : a.id; if (!ids.has(id)) bad(f, `action ${id} is not in the register`); }
  if (s !== issues[0] && s.actions.some(a => typeof a === 'string')) bad(f, 'an archived issue must keep its own copy of its actions: run node build.mjs --freeze');
}
if (errors.length) { console.error('Not built.\n- ' + errors.join('\n- ')); process.exit(1); }
if (PUBLIC) issues = issues.filter(s => s.status === 'approved');


/* ---------- helpers ---------- */
const e = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const M = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const uk = d => { if (!d) return 'No date'; const [y, m, n] = d.split('-').map(Number); return `${n} ${M[m - 1]} ${y}`; };
const ukShort = d => { const [, m, n] = d.split('-').map(Number); return `${n} ${M[m - 1].slice(0, 3)}`; };
const nextMonday = d => new Date(Date.parse(d) + 7 * 864e5).toISOString().slice(0, 10);
const ul = a => `<ul>${a.map(x => `<li>${e(x)}</li>`).join('')}</ul>`;
const old = (s, a) => a.result === 'read' && days(a.checked, s.date) > STALE;
const th = (...a) => a.map(x => `<th scope="col">${x}</th>`).join('');
const pdfName = s => `GovernorBrief-Policy-Briefing-${s.date}${s.status === 'draft' ? '-DRAFT' : ''}.pdf`;
const tag = s => `<span class="ptag ${s}">${SHORT[s]}</span>`;
const latest = issues[0];
const rank = a => a.priority + (a.deadline || '9999');
const rowsOf = s => s.actions.map(a => typeof a === 'string' ? register.find(r => r.id === a) : a);
const issueUrl = s => `/policy/${s.date}`;
const pdfUrl = s => `/policy/${pdfName(s)}`;

/* ---------- parts ---------- */
const logo = fs.readFileSync(path.join(root, 'logo-header-white.svg'), 'utf8').replace(/<title>[^<]*<\/title>/, '').replace(' role="img" aria-label="GovernorBrief"', ' role="img" aria-label="GovernorBrief" class="plogo"');

const draftNote = s => s.status === 'draft' ? `<div class="callout warn pdraft" role="note"><p><b>Draft.</b> This issue has not been approved and should not be shared yet.</p></div>` : '';
const glance = s => `<div class="pglance">${[['New confirmed requirements', 'requirements', ''], ['Important guidance changes', 'guidance', ''], ['Open consultations and proposals', 'proposals', ''], ['Urgent leader decisions', 'decisions', 'dec']].map(([t, k, c]) => `<section class="${c}"><h3>${t}</h3>${s.glance[k].length ? ul(s.glance[k]) : '<p>None this week.</p>'}</section>`).join('')}</div>`;
const actionTable = (rows, asAt) => `<div class="ptable"><table><thead><tr>${th('Priority', 'Action', 'Owner', 'Deadline', 'Status', 'Notes')}</tr></thead><tbody>${
  [...rows].sort((a, b) => rank(a) < rank(b) ? -1 : 1).map(a => { const late = a.deadline && a.deadline < asAt && a.status !== 'Closed';
    return `<tr><td data-l="Priority"><span class="ppri ${a.priority}">${a.priority}</span></td><td data-l="Action"><b>${e(a.action)}</b></td><td data-l="Owner">${e(a.owner)}</td><td data-l="Deadline">${a.deadline ? uk(a.deadline) : 'No date set'}${late ? ' <span class="plate">Past deadline</span>' : ''}</td><td data-l="Status">${e(a.status)}</td><td data-l="Notes">${e(a.note)}</td></tr>`; }).join('')}</tbody></table></div>`;
const item = i => `<article class="pitem" id="${slug(i)}">
<div class="pihead"><h3>${e(i.topic)}</h3><p><span class="ptag ${i.status}">${STATUS[i.status]}</span></p></div>
<p>${e(i.summary)}</p>
<div class="pdo"><h4>What leaders should do now</h4>${ul(i.leaders)}</div>
${i.evidence?.length ? `<p class="psrc">The source says: ${i.evidence.map(q => `“${e(q)}”`).join(' and ')}</p>` : ''}<p class="psrc">Source: ${i.sources.map(x => `<a href="${e(x.url)}">${e(x.publisher)}, ${e(x.title)}</a>`).join('; ')}</p></article>`;
// The reading path: six numbered steps, drawn as arrows, each a link to its section.
const PATH = [['brief', 'In one minute'], ['glance', 'At a glance'], ['governors', 'Questions'], ['changed', 'What changed'], ['desk', 'Decide and act'], ['radar', 'Dates ahead']];
const pn = n => `<span class="pn">${n}</span>`;
const readPath = () => `<nav class="ppath" aria-label="How to read this briefing"><ol>${PATH.map(([id, t], i) => `<li><a href="#${id}"><b>${i + 1}</b>${t}</a></li>`).join('')}</ol><p class="noprint">Then <a href="#local">Birmingham and Catholic education</a> and <a href="#sources">the sources</a>.</p></nav>`;
const slug = i => 'item-' + i.topic.toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '');
const changedTable = s => `<div class="ptable pchanged"><table><thead><tr>${th('What', 'Status', 'Takes effect', 'Who it applies to', 'Published')}</tr></thead><tbody>${s.items.map(i => `<tr><td data-l="What"><a href="#${slug(i)}"><b>${e(i.topic)}</b></a></td><td data-l="Status"><span class="ptag ${i.status}">${STATUS[i.status]}</span></td><td data-l="Takes effect">${e(i.effectiveText)}</td><td data-l="Applies to">${e(i.affected)}</td><td data-l="Published">${uk(i.published)}</td></tr>`).join('')}</tbody></table></div>`;
// Dates ahead as a chart: one bar per date in the next 12 weeks, as long as the time left.
const bars = s => { const near = s.radar.filter(r => days(s.date, r.date) >= 0 && days(s.date, r.date) <= 84); if (near.length < 2) return '';
  const max = Math.max(...near.map(r => days(s.date, r.date)), 1);
  return `<figure class="pbars"><figcaption>Time left from Monday ${uk(s.date)}</figcaption><ol>${near.map(r => { const n = days(s.date, r.date);
    return `<li><span class="bl"><b>${ukShort(r.date)}</b> ${e(r.label)}</span><span class="bt"><i class="${r.kind}" style="width:${Math.max(3, n / max * 100).toFixed(1)}%"></i></span><span class="bn">${n} day${n === 1 ? '' : 's'}</span></li>`; }).join('')}</ol><p class="pkey" aria-hidden="true"><i class="requirement"></i>Required <i class="proposal"></i>Consultation or proposal</p></figure>`; };
const radar = s => `<div class="ptable"><table><thead><tr>${th('Date', 'What happens', 'Who', 'Status')}</tr></thead><tbody>${s.radar.map(r => `<tr><td data-l="Date"><b>${uk(r.date)}</b></td><td data-l="What">${e(r.label)}</td><td data-l="Who">${e(r.who)}</td><td data-l="Status">${tag(r.kind)}</td></tr>`).join('')}</tbody></table></div>`;
const local = s => `<div class="grid2">${s.local.map(l => `<section class="item"><h3>${e(l.name)}</h3><p class="psrc">${e(l.kind)}. <b>${RESULT[l.state]}</b></p><p>${e(l.text)}</p><p><a href="${e(l.url)}">${e(l.linkText)}</a></p></section>`).join('')}</div>`;
const archiveList = list => `<ol class="brieflist parch">${list.map(s => `<li><span class="num">${ukShort(s.date)}</span><a class="ttl" href="${issueUrl(s)}">${e(s.headlineTitle)}</a><span class="when">Monday ${uk(s.date)}${s.status === 'draft' ? ', draft' : ''}</span>${s === latest ? '<span class="pill live">This week</span>' : ''}</li>`).join('')}</ol>`;

const subject = s => `GovernorBrief weekly policy briefing | ${uk(s.date)}`;
const email = s => `Dear colleague,

I am sharing this week's GovernorBrief policy briefing, which I edit. The two-page summary is attached.

This week: ${s.headlineTitle}.

It covers, checked against official sources:
${s.items.map(i => `- ${i.topic} (${STATUS[i.status].toLowerCase()})`).join('\n')}

It separates confirmed requirements from proposals, and gives the questions a governing board might ask.

${s.assurance.some(a => a.result !== 'read') ? 'Not fully read this week: ' + s.assurance.filter(a => a.result !== 'read').map(a => `${a.source} (${RESULT[a.result].toLowerCase()})`).join('; ') + '.\n\n' : ''}Full briefing: ${SITE}${issueUrl(s)}

I would value your view on whether this is useful. If it is not, tell me and I will not send it again.

Best wishes,
[Your name]`;

/* ---------- pages ---------- */
const DESC = 'A weekly reading of Ofsted and Department for Education changes for governing boards and school leaders in England, with Birmingham and Catholic education notices.';
const method = `<section class="blk" id="method" aria-labelledby="mh"><div class="wrap">
<h2 id="mh">How each issue is checked</h2>
<div class="grid2"><div>
<ol class="pnum"><li>Official pages are read and compared with the last issue.</li><li>An AI assistant drafts the issue in a fixed format.</li><li>An automatic check rejects any item without an official link, a date or a clear status. A requirement must quote its source.</li><li>A person reads the draft against its sources and approves it before it appears here.</li></ol>
<p>Council and diocesan notices are read only from their public web pages. They are summarised and linked, not copied. If a source cannot be opened, the issue says so. We do not assume that silence means no change.</p>
<p>If you find an error, email <a href="mailto:enquiry@governorbrief.co.uk">enquiry@governorbrief.co.uk</a>. A corrected issue is marked with the date it was changed.</p>
</div><div>
<h3>What each status means</h3>
<dl class="pdefs"><div><dt>${tag('requirement')}</dt><dd>A duty in law or statutory guidance, with a date.</dd></div><div><dt>${tag('condition')}</dt><dd>Something a school must do to keep a grant. It binds schools that receive the grant.</dd></div><div><dt>${tag('guidance')}</dt><dd>Official advice. It may not be a legal duty.</dd></div><div><dt>${tag('announced')}</dt><dd>Officially promised, but not yet in force.</dd></div><div><dt>${tag('proposal')}</dt><dd>Open for consultation or still a draft. It may change.</dd></div></dl>
</div></div>
<div class="callout" style="margin-top:28px"><p>This is general information, not legal advice. It does not predict inspection outcomes. Check the linked source before you act. It is not endorsed by Ofsted, the Department for Education, Birmingham City Council or the Archdiocese of Birmingham and its Diocesan Education Service. It contains public sector information licensed under the Open Government Licence v3.0.</p></div>
</div></section>`;

const home = () => latest ? `
<section class="band small"><div class="wrap">
  <p class="eyebrow">EVERY MONDAY</p>
  <h1>Weekly policy briefing</h1>
  <p class="lead">What changed for schools in England this week, what it means for the board, and what to ask. Checked against official sources.</p>
  <p class="btns"><a class="btn brass" href="${issueUrl(latest)}">Read this week’s briefing</a><a class="btn ghost" href="${pdfUrl(latest)}">Two-page PDF summary</a></p>
</div></section>
<section class="blk" aria-labelledby="wk"><div class="wrap">${draftNote(latest)}
  <p class="eyebrow dark">MONDAY ${uk(latest.date).toUpperCase()}</p>
  <h2 id="wk">${e(latest.headlineTitle)}</h2>
  <p class="intro">${e(latest.headline)}</p>
  <div class="pbrief wide"><h3>In one minute</h3><ul>${latest.inBrief.map(x => `<li><b>${e(x.topic)}.</b> ${e(x.text)}</li>`).join('')}</ul></div>
  <p class="btns" style="margin-top:28px"><a class="btn primary" href="${issueUrl(latest)}">Read the full briefing</a><a class="more" href="${issueUrl(latest)}#governors">Questions for governors</a></p>
</div></section>
<section class="blk tint" aria-labelledby="ar"><div class="wrap">
  <h2 id="ar">Every issue</h2>
  ${archiveList(issues)}
  <p style="margin-top:14px">The next issue is due on Monday ${uk(nextMonday(latest.date))}.</p>
</div></section>${method}` : `
<section class="band small"><div class="wrap">
  <p class="eyebrow">EVERY MONDAY</p>
  <h1>Weekly policy briefing</h1>
  <p class="lead">What changed for schools in England this week, what it means for the board, and what to ask. Checked against official sources.</p>
</div></section>
<section class="blk"><div class="wrap"><div class="narrow"><h2>The first issue is being checked</h2><p>The first issue is dated Monday 4 January 2027. It will appear here once it has been read against its sources and approved.</p></div></div></section>${method}`;

const minutes = s => Math.max(2, Math.round([s.headline, ...s.items.flatMap(i => [i.summary, i.affected, i.effectiveText, ...i.leaders, ...i.governors]), ...Object.values(s.desk).flat(), ...s.risks, ...s.local.map(l => l.text), ...rowsOf(s).flatMap(a => [a.action, a.note]), ...s.radar.flatMap(r => [r.label, r.who])].join(' ').split(/\s+/).length / 220));
const shareLinks = s => { const u = SITE + issueUrl(s), t = `GovernorBrief weekly policy briefing, ${uk(s.date)}`;
  return `<div class="pshare noprint" aria-label="Save or share this briefing"><a class="btn primary" href="${pdfUrl(s)}">Two-page PDF</a><button class="btn" type="button" data-print hidden>Print this page</button><a class="btn" href="mailto:?subject=${encodeURIComponent(t)}&amp;body=${encodeURIComponent(`${s.headlineTitle}\n\n${u}\n\nTwo-page PDF: ${SITE}${pdfUrl(s)}`)}">Email it</a><button class="btn" type="button" data-copy="${u}" hidden>Copy the link</button><span class="pcopied" role="status"></span></div>`; };
const issue = s => `
<div class="pbanner printonly">${logo}<p class="t">Weekly policy briefing</p><p class="d"><b>Monday ${uk(s.date)}</b><br>Covers ${uk(s.window.from)} to ${uk(s.window.to)}<br>governorbrief.co.uk${issueUrl(s)}</p></div>
<section class="band small"><div class="wrap">
  <p class="eyebrow">WEEKLY POLICY BRIEFING</p>
  <h1>${e(s.headlineTitle)}</h1>
  <p class="lead pmeta">Monday ${uk(s.date)}. Covers ${uk(s.window.from)} to ${uk(s.window.to)}. One minute for the summary, about ${minutes(s)} for the whole briefing.</p>
</div></section>
<section class="blk pfirst" aria-labelledby="brief"><div class="wrap">${draftNote(s)}
  ${readPath()}
  <div class="ptop"><div>
    <p class="pstand">${e(s.headline)}</p>
    ${shareLinks(s)}
  </div>
  <div class="pbrief"><h2 id="brief" tabindex="-1">${pn(1)}In one minute</h2><ul>${s.inBrief.map(x => `<li><b>${e(x.topic)}.</b> ${e(x.text)}</li>`).join('')}</ul></div></div>
  <p class="pflow" aria-hidden="true"><span>Then the week at a glance</span></p>
  <h2 id="glance" tabindex="-1">${pn(2)}At a glance</h2>
  ${glance(s)}
</div></section>
<section class="blk tint" aria-labelledby="governors"><div class="wrap">
  <h2 id="governors" tabindex="-1">${pn(3)}Questions for governors and trustees</h2>
  <p class="intro">Take these to your next meeting. Each one asks for evidence, not reassurance.</p>
  <div class="pqs">${s.items.map(i => `<div><h3>${e(i.topic)}</h3>${ul(i.governors)}</div>`).join('')}</div>
</div></section>
<section class="blk" aria-labelledby="changed"><div class="wrap">
  <h2 id="changed" tabindex="-1">${pn(4)}What changed</h2>
  <p class="intro">Check the linked source before you act. Dates and duties can change after an issue is written.</p>
  ${changedTable(s)}
  <h3 class="pdetail">The detail</h3>
  ${s.items.map(item).join('')}
</div></section>
<section class="blk tint" aria-labelledby="desk"><div class="wrap">
  <h2 id="desk" tabindex="-1">${pn(5)}Leadership decision desk</h2>
  <div class="pdesk"><div class="dec"><h3>Decide now</h3>${ul(s.desk.decide)}</div><div><h3>Plan this term</h3>${ul(s.desk.plan)}</div><div><h3>Watch closely</h3>${ul(s.desk.watch)}</div></div>
  <h2 id="actions" tabindex="-1" class="pgap">Priority actions</h2>
  <p class="intro">A general list for any school. P1 is urgent, P2 is for this term, P3 is to monitor.</p>
  ${actionTable(rowsOf(s), s.date)}
</div></section>
<section class="blk" aria-labelledby="radar"><div class="wrap">
  <h2 id="radar" tabindex="-1">${pn(6)}Dates ahead</h2>
  ${bars(s)}
  ${radar(s)}
  <h3>Leadership risks</h3>${ul(s.risks)}
</div></section>
<section class="blk tint" aria-labelledby="local"><div class="wrap">
  <h2 id="local" tabindex="-1">Birmingham and Catholic education</h2>
  <p class="intro">These are local and diocesan expectations. They are not statutory duties unless a notice says so.</p>
  ${local(s)}
</div></section>
<section class="blk" aria-labelledby="sources"><div class="wrap">
  <h2 id="sources" tabindex="-1">Source assurance</h2>
  <p class="intro">Official sources only: ${s.assurance.filter(a => a.result === 'read').length} read${s.assurance.some(a => a.result !== 'read') ? `, ${s.assurance.filter(a => a.result !== 'read').length} not fully read` : ''}. “Checked” is the date of the copy we read, so a page may have changed since.</p>
  ${s.assurance.some(a => a.result !== 'read') ? `<div class="callout warn"><p><b>Not fully read this week:</b> ${s.assurance.filter(a => a.result !== 'read').map(a => `${e(a.source)} (${RESULT[a.result].toLowerCase()})`).join('; ')}.</p></div>` : ''}
  <details class="psources"><summary>Show all ${s.assurance.length} sources and the dates they were read</summary>
  <div class="ptable"><table><thead><tr>${th('Source', 'Published or updated', 'Checked', 'Result')}</tr></thead><tbody>${s.assurance.map(a => `<tr><td data-l="Source"><a href="${e(a.url)}">${e(a.source)}</a></td><td data-l="Published">${a.published ? uk(a.published) : 'Not known'}</td><td data-l="Checked">${uk(a.checked)}</td><td data-l="Result">${old(s, a) ? 'Read, older copy' : RESULT[a.result]}</td></tr>`).join('')}</tbody></table></div></details>
  <p class="printonly pmore">This print shows the key items. The detail of each change and the full source list are at governorbrief.co.uk${issueUrl(s)}</p>
  <p class="psrc pend">Drafted with AI assistance.${s.status === 'approved' ? ` Checked against its sources and approved by ${e(s.approvedBy)} on ${uk(s.approvedOn)}.` : ' Not yet approved.'} General information, not legal advice. Not endorsed by Ofsted, the Department for Education, Birmingham City Council or the Archdiocese of Birmingham. <a href="/policy/#method">How each issue is checked</a>.</p>
  ${shareLinks(s)}
  <p class="btns noprint"><a class="more" href="/policy/">Every issue</a></p>
</div></section>`;

/* ---------- shell: header and footer come from services.html ---------- */
const tpl = fs.readFileSync(path.join(root, 'services.html'), 'utf8');
const headEnd = tpl.indexOf('<main id="main">'), footStart = tpl.indexOf('</main>');
if (headEnd < 0 || footStart < 0) { console.error('Not built.\n- services.html no longer has the expected <main> element.'); process.exit(1); }
const shell = (title, desc, addr, body, draft) => {
  let top = tpl.slice(0, headEnd)
    .replace(/<title>[^<]*<\/title>/, `<title>${e(title)} | GovernorBrief</title>`)
    .replace(/(<link rel="canonical" href=")[^"]*/, `$1${SITE}${addr}`)
    .replace(/(<meta name="description" content=")[^"]*/, `$1${e(desc)}`)
    .replace(/(<meta property="og:title" content=")[^"]*/, `$1${e(title)} | GovernorBrief`)
    .replace(/(<meta property="og:description" content=")[^"]*/, `$1${e(desc)}`)
    .replace(/(<meta property="og:url" content=")[^"]*/, `$1${SITE}${addr}`)
    .replace(' aria-current="page"', '')
    .replace('<link rel="stylesheet" href="/site.css">', '<link rel="stylesheet" href="/site.css"><link rel="stylesheet" href="/policy/policy.css"><script src="/policy/policy.js" defer></script>');
  if (draft) top = top.replace('<meta name="referrer"', '<meta name="robots" content="noindex"><meta name="referrer"');
  return top + '<main id="main">\n' + body + '\n' + tpl.slice(footStart);
};

/* ---------- two-page PDF summary (turned into a PDF by tests/policy/pdf.cjs) ---------- */
const F = n => 'file://' + path.join(root, 'fonts', n);
const pdfBars = s => { const near = s.radar.filter(r => days(s.date, r.date) >= 0 && days(s.date, r.date) <= 84), later = s.radar.filter(r => days(s.date, r.date) > 84);
  const max = Math.max(...near.map(r => days(s.date, r.date)), 1);
  return `<div class="bars"><ol>${near.map(r => { const n = days(s.date, r.date); return `<li><span><b>${ukShort(r.date)}</b> ${e(r.label)}</span><span class="bt"><i class="${r.kind}" style="width:${Math.max(3, n / max * 100).toFixed(1)}%"></i></span><span class="bn">${n} day${n === 1 ? '' : 's'}</span></li>`; }).join('')}</ol></div>${later.length ? `<p class="later"><b>Later:</b> ${later.map(r => `${uk(r.date)}, ${e(r.label).toLowerCase()}`).join('; ')}.</p>` : ''}<p class="later" style="color:#4B5B6E">Solid bars are required dates. Outlined bars are consultations or proposals.</p>`; };
const summary = s => `<!DOCTYPE html><html lang="en-GB"><head><meta charset="utf-8"><title>GovernorBrief weekly policy briefing, ${uk(s.date)}</title><style>
@font-face{font-family:Serif4;src:url(${F('source-serif-4-600.woff2')});font-weight:600}@font-face{font-family:Sans3;src:url(${F('source-sans-3-400.woff2')})}@font-face{font-family:Sans3;src:url(${F('source-sans-3-600.woff2')});font-weight:600}
*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}body{margin:0;font:9.4pt/1.4 Sans3,Arial,sans-serif;color:#22313D}
h1,h2,h3{font-family:Serif4,Georgia,serif;font-weight:600;color:#163047;margin:0}b,th{font-weight:600}a{color:#163047}p{margin:0 0 5pt}ul{margin:0;padding-left:11pt}li{margin-bottom:2pt}li::marker{color:#163047}
.hero{background:#163047;color:#DCE6ED;border-radius:8pt;border-bottom:2.4pt solid #C4AE7A;padding:0 14pt 9pt}.hero h2.big{color:#fff;margin:0 0 4pt;padding:8pt 0 0;background:none;border-radius:0;border-left:0;border-top:.7pt solid #4A6178}.hero .lead{color:#fff;margin-bottom:3pt}.hero .note{color:#C9D6E0;margin:0;font-size:8.8pt}
.head{padding:10pt 0 9pt;display:flex;align-items:center;gap:14pt}.head svg{width:132pt;height:27pt;flex:none}.head h1{color:#fff;font-size:14.5pt;line-height:1.15;white-space:nowrap}.head .d{margin-left:auto;text-align:right;font-size:9pt;white-space:nowrap}.head p{margin:0}
.draft{background:#FBF4E1;border:1pt solid #C4AE7A;border-radius:5pt;padding:4pt 8pt;margin:7pt 0 0;color:#163047}
h2.big{font-size:17pt;line-height:1.15;margin:10pt 0 4pt}.lead{font-size:10.4pt}
h2{font-size:11.5pt;margin:6pt 0 3pt;padding:2.5pt 8pt;background:#DCE7F2;border-left:3pt solid #163047;border-radius:0 4pt 4pt 0;break-after:avoid}
.g{display:grid;grid-template-columns:repeat(4,1fr);border:.7pt solid #D3DAE3;border-radius:6pt;overflow:hidden}.g{background:#EEF3F9}.g div{padding:6pt 8pt;border-left:.7pt solid #D3DAE3}.g div:first-child{border:0}.g h3{font-size:9.6pt;margin-bottom:3pt}.g .dec{background:#F6EFDC;box-shadow:inset 0 3pt 0 #C4AE7A}
table{width:100%;border-collapse:collapse}th{background:#163047;color:#fff;text-align:left;padding:4pt 6pt;font-size:8.8pt}td{padding:2.5pt 6pt;border-bottom:.7pt solid #D3DAE3;vertical-align:top}tr{break-inside:avoid}
.tag{display:inline-block;white-space:nowrap;border-radius:3pt;padding:0 4pt;font-size:8pt;font-weight:600;background:#E6EDF5;margin-top:2pt}.tag.requirement,.tag.condition{background:#163047;color:#fff}.tag.proposal,.tag.announced{border:.8pt solid #163047;background:#fff}
.pri{display:inline-block;border-radius:3pt;padding:0 4pt;font-weight:600;background:#E6EDF5}.pri.P1{background:#C4AE7A}.pri.P2{border:.8pt solid #8F7A45;background:#fff}.late{color:#8A2A1B;font-weight:600}
.three{display:grid;grid-template-columns:repeat(3,1fr);gap:7pt;break-inside:avoid}.three div{background:#EEF3F9;border-radius:6pt;padding:4pt 8pt}.three h3{font-size:10pt;margin-bottom:3pt}.three .dec{background:#F6EFDC;box-shadow:inset 0 3pt 0 #C4AE7A}
.path{list-style:none;margin:7pt 0 0;padding:0;display:grid;grid-template-columns:repeat(5,1fr);gap:0 2pt}.path li{margin:0;padding:3.5pt 10pt 3.5pt 15pt;font-weight:600;font-size:8.8pt;white-space:nowrap;background:#DCE7F2;color:#163047;clip-path:polygon(0 0,calc(100% - 7pt) 0,100% 50%,calc(100% - 7pt) 100%,0 100%,7pt 50%)}
.path li:first-child{padding-left:9pt;background:#163047;color:#fff;clip-path:polygon(0 0,calc(100% - 7pt) 0,100% 50%,calc(100% - 7pt) 100%,0 100%)}.path b{font:600 10.5pt/1 Serif4,Georgia,serif;margin-right:4pt}
.n{display:inline-grid;place-items:center;width:13pt;height:13pt;margin-right:5pt;border-radius:50%;background:#163047;color:#fff;font:600 8.5pt/1 Sans3,Arial,sans-serif;vertical-align:1pt}
.min{margin-top:6pt;background:#EEF3F9;border-top:2pt solid #C4AE7A;border-radius:0 0 6pt 6pt;padding:5pt 10pt 6pt}.min h2{background:none;border:0;padding:0;margin:0 0 3pt}.min ul{columns:2;column-gap:18pt}.min li{break-inside:avoid;margin-bottom:3pt}
.flow{margin:3pt 0 -2pt;text-align:center;font-size:8pt;font-weight:600;color:#4B5B6E;line-height:1}.flow i{display:block;width:6pt;height:6pt;margin:1pt auto 0;border-right:1.4pt solid #8F7A45;border-bottom:1.4pt solid #8F7A45;transform:rotate(45deg)}
.bars{margin:0;background:#EEF3F9;border-radius:6pt;padding:4pt 8pt}.bars ol{list-style:none;margin:0;padding:0}.bars li{display:grid;grid-template-columns:1fr 34% 3.6em;gap:6pt;align-items:center;margin:0;padding:2pt 0;border-top:.7pt solid #D3DAE3;font-size:8.8pt}.bars li:first-child{border:0}
.bars .bt{height:6pt;border-radius:3pt;background:#fff}.bars .bt i{display:block;height:100%;border-radius:3pt;background:#163047}.bars .bt i.proposal,.bars .bt i.announced,.bars .bt i.guidance{background:#fff;box-shadow:inset 0 0 0 1.2pt #55677A}.bars .bn{text-align:right;font-weight:600;white-space:nowrap}.later{margin:3pt 0 0;font-size:8.6pt}
tbody tr:nth-child(even) td{background:#F4F7FB}
.two{display:grid;grid-template-columns:1.2fr 1fr;gap:12pt}.nb{white-space:nowrap}.src{font-size:8.8pt}.end{margin:0;font-size:8.6pt;color:#4B5B6E}
</style></head><body>
<div class="hero"><div class="head">${logo}<div><h1>Weekly policy briefing</h1></div><div class="d"><p><b>Monday ${uk(s.date)}</b></p><p>Covers ${uk(s.window.from)} to ${uk(s.window.to)}</p><p>For governing boards and school leaders</p></div></div>
${s.status === 'draft' ? '<p class="draft"><b>Draft.</b> This issue has not been approved and should not be shared yet.</p>' : ''}
<h2 class="big">${e(s.headlineTitle)}</h2><p class="lead">${e(s.headline)}</p><p class="note">Check the linked source before you act. Drafted with AI assistance, then checked by a person.</p></div>
<ol class="path" aria-label="How to read this briefing">${['In one minute', 'At a glance', 'What changed', 'Decide and act', 'Dates ahead'].map((t, i) => `<li><b>${i + 1}</b>${t}</li>`).join('')}</ol>
<div class="min"><h2><span class="n">1</span>In one minute</h2><ul>${s.inBrief.map(x => `<li><b>${e(x.topic)}.</b> ${e(x.text)}</li>`).join('')}</ul></div>
<p class="flow" aria-hidden="true">Then the week at a glance<i></i></p>
<h2><span class="n">2</span>At a glance</h2>
<div class="g">${[['New confirmed requirements', 'requirements', ''], ['Important guidance changes', 'guidance', ''], ['Open consultations and proposals', 'proposals', ''], ['Urgent leader decisions', 'decisions', 'dec']].map(([t, k, c]) => `<div class="${c}"><h3>${t}</h3>${s.glance[k].length ? ul(s.glance[k]) : 'None this week.'}</div>`).join('')}</div>
<h2><span class="n">3</span>What changed</h2><table><thead><tr>${th('Topic and status', 'Effective from', 'What governors should ask', 'What leaders should do now')}</tr></thead><tbody>${s.items.map(i => `<tr><td style="width:19%"><b>${e(i.topic)}</b><br><span class="tag ${i.status}">${STATUS[i.status]}</span></td><td style="width:19%">${e(i.effectiveText)}</td><td style="width:27%">${ul(i.governors.slice(0, 1))}</td><td>${ul(i.leaders.slice(0, 2))}</td></tr>`).join('')}</tbody></table>
<h2><span class="n">4</span>Decide and act</h2><div class="three"><div class="dec"><h3>Decide now</h3>${ul(s.desk.decide)}</div><div><h3>Plan this term</h3>${ul(s.desk.plan)}</div><div><h3>Watch closely</h3>${ul(s.desk.watch)}</div></div>
<h2>Priority actions</h2><table><thead><tr>${th('Priority', 'Action', 'Owner', 'Deadline', 'Status')}</tr></thead><tbody>${[...rowsOf(s)].sort((a, b) => rank(a) < rank(b) ? -1 : 1).map(a => `<tr><td><span class="pri ${a.priority}">${a.priority}</span></td><td><b>${e(a.action)}</b></td><td>${e(a.owner)}</td><td class="nb">${a.deadline ? uk(a.deadline) : 'No date set'}${a.deadline && a.deadline < s.date && a.status !== 'Closed' ? ' <span class="late">Past deadline</span>' : ''}</td><td>${e(a.status)}</td></tr>`).join('')}</tbody></table>
<div class="two"><div><h2><span class="n">5</span>Dates ahead</h2>${pdfBars(s)}</div>
<div><h2>Birmingham and Catholic education</h2>${s.local.map(l => `<p><b>${e(l.name)}</b> (${RESULT[l.state].toLowerCase()}). ${e(l.text)} <a href="${e(l.url)}">${e(l.linkText)}</a></p>`).join('')}<p style="color:#4B5B6E">Local and diocesan expectations are not statutory duties unless a notice says so.</p></div></div>
<h2>Source assurance</h2><p>Official sources only, each read between ${uk(s.assurance.map(a => a.checked).sort()[0])} and ${uk(s.assurance.map(a => a.checked).sort().pop())}.</p><p class="src">${s.assurance.map(a => `<a href="${e(a.url)}">${e(a.source)}</a>${old(s, a) ? ' (copy of ' + ukShort(a.checked) + ')' : a.result === 'read' ? '' : ' (' + RESULT[a.result].toLowerCase() + ')'}`).join('; ')}.</p>
<p class="end"><b>GovernorBrief weekly policy briefing.</b>${s.status === 'approved' ? ` Checked and approved by ${e(s.approvedBy)} on ${uk(s.approvedOn)}.` : ''} Full briefing: <a href="${SITE}${issueUrl(s)}">governorbrief.co.uk${issueUrl(s)}</a>. Corrections: enquiry@governorbrief.co.uk. © 2027 The BLOOM Foundation.</p></body></html>`;

/* ---------- write ---------- */
const dir = path.join(outRoot, 'policy');
fs.mkdirSync(dir, { recursive: true });
for (const f of fs.readdirSync(dir)) if (/^\d{4}-\d\d-\d\d\.html$/.test(f) || f === 'index.html' || (PREVIEW && f.endsWith('.pdf'))) fs.rmSync(path.join(dir, f));
fs.copyFileSync(path.join(here, 'policy.css'), path.join(dir, 'policy.css'));
fs.copyFileSync(path.join(here, 'policy.js'), path.join(dir, 'policy.js'));
fs.writeFileSync(path.join(dir, 'index.html'), shell('Weekly Policy Briefing for Governing Boards', DESC, '/policy/', home(), latest?.status === 'draft'));
for (const s of issues) fs.writeFileSync(path.join(dir, s.date + '.html'), shell(`${s.headlineTitle}: policy briefing, ${uk(s.date)}`, `${s.headline}`.slice(0, 155).replace(/\s\S*$/, '') + '.', issueUrl(s), issue(s), s.status === 'draft'));
fs.rmSync(path.join(work, 'pdf-src'), { recursive: true, force: true });
fs.mkdirSync(path.join(work, 'pdf-src'), { recursive: true });
for (const s of issues) fs.writeFileSync(path.join(work, 'pdf-src', pdfName(s).replace('.pdf', '.html')), summary(s));
fs.writeFileSync(path.join(work, 'pdf-target.txt'), dir);
if (latest) fs.writeFileSync(path.join(work, `email-${latest.date}.txt`), `Subject: ${subject(latest)}\n\n${email(latest)}\n`);
// keep the sitemap in step with the approved issues
if (PUBLIC) { const sm = path.join(siteRoot, 'sitemap.xml'); let x = fs.readFileSync(sm, 'utf8').replace(/ *<url><loc>https:\/\/governorbrief\.co\.uk\/policy\/[^<]*<\/loc><\/url>\n/g, '');
  x = x.replace('</urlset>', [`${SITE}/policy/`, ...issues.map(s => SITE + issueUrl(s))].map(u => `  <url><loc>${u}</loc></url>\n`).join('') + '</urlset>'); fs.writeFileSync(sm, x); }
console.log(`Built ${PUBLIC ? 'live pages' : 'preview'}: ${issues.length} issue(s)${latest ? `, latest ${latest.date} (${latest.status})` : ', none approved yet'} -> ${dir}`);
