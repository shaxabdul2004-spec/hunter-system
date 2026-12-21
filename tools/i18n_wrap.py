"""Wrap Russian string literals in JS code with $t(...) so they can be translated.

Usage: python tools/i18n_wrap.py FILE START_LINE END_LINE [--skip REGEX]... [--skip-values LIST.txt] [--dry]

Only lines START..END (1-based, inclusive) are touched. Comments and regex literals are skipped,
and so is any literal that looks like data rather than text:
  * an object key ('Текст': ...), a case label, a comparison (=== 'Текст'), a property access (x['Текст']),
  * an argument of indexOf / includes / startsWith / endsWith / split / replace / test / RegExp,
  * a literal already inside $t( ... ) or T( ... ),
  * a literal whose surrounding source text matches one of the --skip regexes.
Skipped literals are listed so they can be checked by hand.
"""
import io
import re
import sys

CY = re.compile('[А-Яа-яЁё]')
REGEX_PREV = set('(,=:[!&|?{};+-*%<>~^')
REGEX_KEYWORDS = {'return', 'typeof', 'case', 'do', 'else', 'in', 'of', 'new', 'delete', 'void', 'throw', 'yield', 'await'}


def tokens(src, a, b):
    """Yield (kind, start, end) for string literals in src[a:b]; skips comments, regex and template text."""
    i, n = a, b
    prev = ''          # last significant char
    prev_word = ''     # last identifier/keyword
    while i < n:
        c = src[i]
        if c in ' \t\r\n':
            i += 1
            continue
        if c == '/' and i + 1 < n and src[i + 1] == '/':
            j = src.find('\n', i)
            i = n if j < 0 else j
            continue
        if c == '/' and i + 1 < n and src[i + 1] == '*':
            j = src.find('*/', i + 2)
            i = n if j < 0 else j + 2
            continue
        if c in '\'"':
            j = i + 1
            while j < n and src[j] != c:
                if src[j] == '\\':
                    j += 1
                elif src[j] == '\n':
                    break
                j += 1
            yield ('str', i, j + 1)
            i = j + 1
            prev, prev_word = c, ''
            continue
        if c == '`':
            j = i + 1
            while j < n and src[j] != '`':
                if src[j] == '\\':
                    j += 1
                j += 1
            yield ('tpl', i, j + 1)
            i = j + 1
            prev, prev_word = '`', ''
            continue
        if c == '/' and (prev == '' or prev in REGEX_PREV or prev_word in REGEX_KEYWORDS):
            j, cls = i + 1, False
            while j < n:
                d = src[j]
                if d == '\\':
                    j += 2
                    continue
                if d == '[':
                    cls = True
                elif d == ']':
                    cls = False
                elif d == '/' and not cls:
                    break
                elif d == '\n':
                    break
                j += 1
            j += 1
            while j < n and src[j].isalpha():
                j += 1
            i = j
            prev, prev_word = ')', ''   # a regex acts like a value
            continue
        if c.isalnum() or c in '_$':
            j = i
            while j < n and (src[j].isalnum() or src[j] in '_$'):
                j += 1
            prev_word = src[i:j]
            prev = 'a'
            i = j
            continue
        prev, prev_word = c, ''
        i += 1


def classify(src, s, e, skips, skip_values=()):
    before = src[max(0, s - 40):s]
    after = src[e:e + 20]
    if src[s + 1:e - 1] in skip_values:
        return 'skip-value'
    if re.search(r'(\$t|\bT|HS\.T)\(\s*$', before):
        return 'wrapped'
    if re.search(r'(===|!==|==|!=)\s*$', before) or re.match(r'\s*(===|!==|==|!=)', after):
        return 'compare'
    if re.search(r'\bcase\s*$', before):
        return 'case'
    if re.search(r'(indexOf|includes|startsWith|endsWith|split|replace|replaceAll|test|match|RegExp|has|getItem|setItem|removeItem)\(\s*$', before):
        return 'call-arg'
    if re.search(r'[\w$\])]\s*\[\s*$', before) and re.match(r'\s*\]', after):
        return 'prop'
    if re.match(r'\s*:', after) and re.search(r'[{,]\s*$', before):
        return 'key'
    ctx = src[max(0, s - 60):e + 60]
    for rx in skips:
        if re.search(rx, ctx):
            return 'skip-rule'
    return 'wrap'


def main():
    args = sys.argv[1:]
    dry = '--dry' in args
    skips = []
    skip_values = set()
    rest = []
    k = 0
    while k < len(args):
        if args[k] == '--skip':
            skips.append(args[k + 1])
            k += 2
        elif args[k] == '--skip-values':   # a UTF-8 file, one literal value per line (data ids that must stay as they are)
            skip_values |= {x for x in io.open(args[k + 1], encoding='utf-8').read().split('\n') if x}
            k += 2
        elif args[k] == '--dry':
            k += 1
        else:
            rest.append(args[k])
            k += 1
    path, a_line, b_line = rest[0], int(rest[1]), int(rest[2])
    src = io.open(path, encoding='utf-8').read()
    starts = [0]
    for m in re.finditer('\n', src):
        starts.append(m.end())
    a = starts[a_line - 1]
    b = starts[b_line] if b_line < len(starts) else len(src)
    edits, report = [], {}
    for kind, s, e in tokens(src, a, b):
        lit = src[s:e]
        if kind == 'tpl':
            if CY.search(lit):
                report.setdefault('template', []).append((s, lit))
            continue
        if not CY.search(lit):
            continue
        why = classify(src, s, e, skips, skip_values)
        if why == 'wrap':
            edits.append((s, e))
        elif why != 'wrapped':
            report.setdefault(why, []).append((s, lit))
    out = src
    for s, e in reversed(edits):
        out = out[:s] + '$t(' + out[s:e] + ')' + out[e:]
    line_of = lambda pos: src.count('\n', 0, pos) + 1
    print(f'wrapped {len(edits)}')
    for why, items in report.items():
        print(f'--- {why}: {len(items)}')
        for s, lit in items:
            print(f'  {line_of(s)}: {lit[:90]}')
    if not dry:
        io.open(path, 'w', encoding='utf-8', newline='\n').write(out)


if __name__ == '__main__':
    main()
