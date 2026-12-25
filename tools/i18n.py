"""Translations for Hunter System.

Russian is the source language. Code asks for text with $t('Русский текст') / T('...'); the dictionaries in
docs/core/lang/<code>.js map hash(Russian) -> translation (hash = FNV-1a 32-bit in base 36, as in core/i18n.js).

  python tools/i18n.py extract          collect every Russian phrase into tools/i18n/source.tsv
  python tools/i18n.py todo en [N]      print up to N phrases that still need an English translation
  python tools/i18n.py build            check tools/i18n/<code>.txt files and write docs/core/lang/<code>.js
  python tools/i18n.py stats            how much is translated per language

A translation file has one phrase per line: <hash>|<translation> (source.tsv uses a TAB). A newline is written as \\n.
The build refuses a translation whose HTML tags, {0} placeholders or edge punctuation differ from the Russian.
"""
import html
import io
import json
import pathlib
import re
import sys
import unicodedata

ROOT = pathlib.Path(__file__).resolve().parent.parent
DOCS = ROOT / 'docs'
DIR = ROOT / 'tools' / 'i18n'
LANGS = ['en', 'es', 'zh', 'hi', 'uz']
CY = re.compile('[А-Яа-яЁё]')
sys.path.insert(0, str(ROOT / 'tools'))
from i18n_wrap import tokens  # noqa: E402  (same tokenizer: skips comments and regex literals)


def h(s):
    """Same as hash() in core/i18n.js (JS charCodeAt works on UTF-16 code units)."""
    x, data = 0x811c9dc5, s.encode('utf-16-le')
    for i in range(0, len(data), 2):
        x ^= data[i] | data[i + 1] << 8
        x = (x * 0x01000193) & 0xFFFFFFFF
    out, digits = '', '0123456789abcdefghijklmnopqrstuvwxyz'
    if x == 0:
        return '0'
    while x:
        x, r = divmod(x, 36)
        out = digits[r] + out
    return out


def js_unescape(body):
    """Value of a JS string literal body (without the quotes)."""
    out, i = [], 0
    while i < len(body):
        c = body[i]
        if c != '\\':
            out.append(c)
            i += 1
            continue
        n = body[i + 1] if i + 1 < len(body) else ''
        if n == 'n':
            out.append('\n'); i += 2
        elif n == 't':
            out.append('\t'); i += 2
        elif n == 'u' and body[i + 2:i + 3] == '{':
            j = body.index('}', i)
            out.append(chr(int(body[i + 3:j], 16))); i = j + 1
        elif n == 'u':
            out.append(chr(int(body[i + 2:i + 6], 16))); i += 6
        elif n == 'x':
            out.append(chr(int(body[i + 2:i + 4], 16))); i += 4
        elif n == '\n':
            i += 2
        else:
            out.append(n); i += 2
    return ''.join(out)


def script_ranges(text):
    """(start, end) of inline <script> bodies in an HTML file."""
    return [(m.start(1), m.end(1)) for m in re.finditer(r'<script(?![^>]*\bsrc=)[^>]*>(.*?)</script>', text, re.S)]


CALL = re.compile(r'(?:\$t|\bT|HS\.T)\(\s*$')


def literals_in(text, a, b, every=False):
    """Russian string literals inside text[a:b]: the ones passed to $t / T, or all of them when every=True
    (the core files: there every Russian literal is interface text, plural forms included)."""
    found = []
    for kind, s, e in tokens(text, a, b):
        if kind != 'str':
            continue
        body = text[s + 1:e - 1]
        if CY.search(body) and (every or CALL.search(text[max(0, s - 30):s])):
            found.append(js_unescape(body))
    return found


def markup_texts(text):
    """Text nodes and label attributes of the HTML outside scripts and styles (translated by HS.tStatic / HS.observe)."""
    rest = re.sub(r'<script[^>]*>.*?</script>', '', text, flags=re.S)
    rest = re.sub(r'<style[^>]*>.*?</style>', '', rest, flags=re.S)
    out = []
    for t in re.findall(r'>([^<]+)<', rest):
        t = html.unescape(t).strip()
        if CY.search(t):
            out.append(t)
    for t in re.findall(r'\b(?:placeholder|aria-label|title|alt)="([^"]*)"', rest):
        t = html.unescape(t).strip()
        if CY.search(t):
            out.append(t)
    for t in re.findall(r'<title>([^<]*)</title>', text):
        if CY.search(t):
            out.append(html.unescape(t).strip())
    return out


def collect():
    """Every Russian phrase the pages show, in source order: [(where, hash, text)]. Writes nothing."""
    phrases = {}

    def add(s, where):
        if s and CY.search(s):
            phrases.setdefault(s, where)

    for name in ['core/shell.js', 'core/social.js', 'core/plan.js', 'core/auth.js', 'core/theme.js']:
        t = (DOCS / name).read_text(encoding='utf-8')
        for s in literals_in(t, 0, len(t), every=True):
            add(s, name)
    for name in ['index.html', 'study/index.html', 'workout/index.html']:
        t = (DOCS / name).read_text(encoding='utf-8')
        for s in markup_texts(t):
            add(s, name + ' (markup)')
        for a, b in script_ranges(t):
            for s in literals_in(t, a, b):
                add(s, name)
    # names that stay Russian inside the Workouts save and are translated where they are shown
    for s in (ROOT / 'tools' / 'workout-ids.txt').read_text(encoding='utf-8').split('\n'):
        add(s.strip(), 'workout ids')
    for s in EXTRA:
        add(s, 'extra')
    seen, lines = {}, []
    for s, where in phrases.items():
        k = h(s)
        if k in seen and seen[k] != s:
            raise SystemExit(f'hash collision: {seen[k]!r} / {s!r}')
        seen[k] = s
        lines.append((where, k, s))
    lines.sort(key=lambda x: (ORDER.get(x[0].split(' ')[0], 9), x[0]))
    return lines


def extract():
    lines = collect()
    DIR.mkdir(parents=True, exist_ok=True)
    with io.open(DIR / 'source.tsv', 'w', encoding='utf-8', newline='\n') as f:
        for where, k, s in lines:
            f.write(f'{k}\t{enc(s)}\n')
    print(f'{len(lines)} phrases, {sum(len(s) for _, _, s in lines)} characters')


ORDER = {'core/shell.js': 0, 'core/social.js': 0.5, 'core/plan.js': 1, 'core/auth.js': 2, 'core/theme.js': 2.5, 'index.html': 3, 'study/index.html': 4, 'workout': 5, 'workout/index.html': 6, 'extra': 7}
# phrases built at run time that no literal shows whole
EXTRA = ['отдых|медитац']


def enc(s):
    return s.replace('\\', '\\\\').replace('\n', '\\n').replace('\t', '\\t')


def dec(s):
    return re.sub(r'\\(.)', lambda m: {'n': '\n', 't': '\t', '\\': '\\'}.get(m.group(1), '\\' + m.group(1)), s)


def source():
    out = {}
    for line in io.open(DIR / 'source.tsv', encoding='utf-8').read().split('\n'):
        if line:
            k, s = line.split('\t', 1)
            out[k] = dec(s)
    return out


def load(code):
    p = DIR / f'{code}.txt'
    out = {}
    if not p.exists():
        return out
    for n, line in enumerate(io.open(p, encoding='utf-8').read().split('\n'), 1):
        if not line.strip() or line.startswith('#'):
            continue
        if '|' not in line:
            raise SystemExit(f'{p.name}:{n}: no | after the hash')
        k, t = line.split('|', 1)
        if k.strip() in out:
            raise SystemExit(f'{p.name}:{n}: {k} twice')
        out[k.strip()] = dec(t)
    return out


TAG = re.compile(r'<[^>]+>')
PH = re.compile(r'\{\d\}')


FREE_LEAD = set('«»“”"\'(（「『¡¿/')
FREE_TRAIL = set('«»“”"\')!?.…:;,—–-。！？：；，、）」』।/')
WIDE = str.maketrans('，。：；！？（）।', ',.:;!?().')   # Chinese punctuation counts as the same mark


def edges(s):
    """Markup-like characters at the start and end (e.g. '">') that a translation must keep.
    Letters and marks of any script count as text, a {0} placeholder too (word order may change);
    quotes and sentence punctuation may change with the language (Chinese 。！？, Hindi ।)."""
    s = PH.sub('x', s).translate(WIDE)
    text = lambda c: unicodedata.category(c)[0] in 'LMN'
    i = 0
    while i < len(s) and not text(s[i]) and s[i] not in FREE_LEAD:
        i += 1
    j = len(s)
    while j > i and not text(s[j - 1]) and s[j - 1] not in FREE_TRAIL:
        j -= 1
    return s[:i].strip(), s[j:].strip()


LABEL = re.compile(r'\b(aria-label|title|placeholder|alt|data-t)="[^"]*"')  # data-t: visible copy of a title (glitch effect)


def tags(s):
    """HTML tags of a phrase; the text of label attributes inside them is translated, so it is left out."""
    return sorted(LABEL.sub(r'\1=""', t) for t in TAG.findall(s))


def check(ru, tr):
    problems = []
    if tags(ru) != tags(tr):
        problems.append('tags differ')
    if sorted(PH.findall(ru)) != sorted(PH.findall(tr)):
        problems.append('placeholders differ')
    lr, tr_ = edges(ru), edges(tr)
    if lr[0] != tr_[0]:
        problems.append(f'start differs ({lr[0]!r} / {tr_[0]!r})')
    if lr[1] != tr_[1]:
        problems.append(f'end differs ({lr[1]!r} / {tr_[1]!r})')
    if ru[:1] == ' ' and tr[:1] != ' ' or ru[-1:] == ' ' and tr[-1:] != ' ':
        if not (ru.strip() and tr.strip() and ru.strip()[0] in '«' ):
            problems.append('outer spaces differ')
    if CY.search(tr):
        problems.append('Cyrillic left in translation')
    return problems


def build():
    src = source()
    out_dir = DOCS / 'core' / 'lang'
    out_dir.mkdir(parents=True, exist_ok=True)
    bad = 0
    for code in LANGS:
        tr = load(code)
        good = {}
        for k, t in tr.items():
            if k not in src:
                continue          # stale: the Russian text changed or was removed
            p = check(src[k], t)
            if code == 'zh':   # Chinese does not put spaces between words
                p = [x for x in p if x != 'outer spaces differ']
            if p:
                bad += 1
                print(f'{code} {k}: {", ".join(p)}\n   ru: {src[k][:120]!r}\n   tr: {t[:120]!r}')
                continue
            good[k] = t
        body = json.dumps(good, ensure_ascii=False, separators=(',', ':'), sort_keys=True)
        (out_dir / f'{code}.js').write_text(
            f'/* Hunter System: {code} dictionary, made by tools/i18n.py build from tools/i18n/{code}.txt. Do not edit by hand. */\n'
            f'HS.dict({body});\n', encoding='utf-8', newline='\n')
        print(f'{code}: {len(good)}/{len(src)}')
    if bad:
        raise SystemExit(f'{bad} translations refused')


def todo(code, n=100000, offset=0):
    src, tr = source(), load(code)
    rows = [(k, s) for k, s in src.items() if k not in tr]
    for k, s in rows[offset:offset + n]:
        print(f'{k}\t{enc(s)}')
    print(f'# {len(rows)} left', file=sys.stderr)


def stats():
    src = source()
    for code in LANGS:
        tr = load(code)
        print(code, sum(1 for k in src if k in tr), '/', len(src))


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else ''
    if cmd == 'extract':
        extract()
    elif cmd == 'build':
        build()
    elif cmd == 'todo':
        todo(sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 100000, int(sys.argv[4]) if len(sys.argv) > 4 else 0)
    elif cmd == 'stats':
        stats()
    else:
        print(__doc__)
