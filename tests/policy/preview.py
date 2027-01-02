# Puts the draft pages from tests/policy/out/policy/ into one folder that opens anywhere (for a private preview).
#   python3 tests/policy/preview.py /home/claude/gb-preview
# Run after: node tests/policy/build.mjs --preview && node tests/policy/pdf.cjs
import re, shutil, os, glob, sys
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); O = sys.argv[1]; S = R + '/tests/policy/out/policy'
shutil.rmtree(O, ignore_errors=True); os.makedirs(O + '/fonts')
assets = ['site.css', 'bloom-tokens.css', 'bloom-ecosystem.css', 'menu.js', 'site.js', 'logo-header-white.svg', 'logo-lockup-white.svg', 'favicon.svg']
for a in assets: shutil.copy(R + '/' + a, O + '/' + a)
for f in glob.glob(R + '/fonts/*.woff2'): shutil.copy(f, O + '/fonts/')
c = open(O + '/site.css').read().replace('url(/fonts/', 'url(fonts/'); open(O + '/site.css', 'w').write(c)
shutil.copy(S + '/policy.css', O + '/policy.css'); shutil.copy(S + '/policy.js', O + '/policy.js')
for f in glob.glob(S + '/*.pdf'): shutil.copy(f, O + '/')
def fix(h):
    def r(m):
        a, u = m.group(1), m.group(2)
        if u.startswith('/policy/'):
            t = u[8:]
            if t == '': return f'{a}="index.html"'
            if t.startswith('#'): return f'{a}="index.html{t}"'
            if t.endswith(('.pdf', '.css', '.js')): return f'{a}="{t}"'
            p = t.split('#'); return f'{a}="{p[0]}.html' + ('#' + p[1] if len(p) > 1 else '') + '"'
        n = u[1:].split('?')[0]
        if n in assets: return f'{a}="{n}"'
        if re.match(r'/(favicon|apple-touch|site\.webmanifest)', u): return f'{a}="favicon.svg"'
        return f'{a}="https://governorbrief.co.uk{u}"'
    h = re.sub(r'(href|src|srcset)="(/[^"]*)"', r, h)
    h = re.sub(r'<meta http-equiv="Content-Security-Policy"[^>]*>', '', h)
    return h.replace('<meta name="referrer"', '<meta name="claude:search" content="Private draft of the GovernorBrief weekly policy briefing: front page, each issue and its two-page PDF."><meta name="referrer"', 1)
for f in glob.glob(S + '/*.html'): open(O + '/' + os.path.basename(f), 'w').write(fix(open(f).read()))
print(sorted(os.listdir(O)))
