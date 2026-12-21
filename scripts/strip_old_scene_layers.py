#!/usr/bin/env python3
"""Delete old embedded scene/table/caption layers from lesson HTML
where a replacement current MP4 exists (owner order 20 Dec 2026).
Lessons without an MP4 keep their scene. Idempotent."""
import glob, os, re, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def strip_balanced(html, start_re, tag):
    out, pos, removed = [], 0, 0
    for m in re.finditer(start_re, html):
        if m.start() < pos:
            continue
        depth, i = 0, m.start()
        for t in re.finditer(r'</?%s\b[^>]*>' % tag, html[m.start():]):
            tok = t.group(0)
            if tok.startswith('</'):
                depth -= 1
                if depth == 0:
                    i = m.start() + t.end()
                    break
            elif not tok.endswith('/>'):
                depth += 1
        else:
            raise SystemExit('unbalanced %s at %d' % (tag, m.start()))
        out.append(html[pos:m.start()]); pos = i; removed += 1
    out.append(html[pos:])
    return ''.join(out), removed

def main():
    changed = scenes = captions = 0
    for path in sorted(glob.glob(os.path.join(ROOT, 'lessons', '*.html'))):
        lid = os.path.basename(path)[:-5]
        html = open(path, encoding='utf-8').read()
        if 'pth-current-video' not in html:
            continue  # pending replacement: keep only playable old layer
        orig = html
        html, n1 = strip_balanced(
            html, r'<div class="ch-sec studio-scene-vis[^"]*"[^>]*>', 'div')
        html, n2 = strip_balanced(
            html, r'<p class="studio-caption"[^>]*>', 'p')
        html, _ = strip_balanced(html, r'<aside class="flow-embed">', 'aside')
        html, _ = strip_balanced(
            html, r'<p class="studio-audio-actions">', 'p')
        html = re.sub(r'^\.flow-embed[^\n]*\n', '', html, flags=re.M)
        if html != orig:
            open(path, 'w', encoding='utf-8').write(html)
            changed += 1; scenes += n1; captions += n2
    print('lessons changed %d, scene layers deleted %d, caption layers deleted %d'
          % (changed, scenes, captions))

if __name__ == '__main__':
    main()
