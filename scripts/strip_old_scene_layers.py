#!/usr/bin/env python3
"""Delete old embedded scene/table/caption layers from lesson HTML
where a replacement current MP4 exists (owner order 20 Dec 2026).
Lessons without an MP4 keep their scene. Idempotent."""
import glob, os, re, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# Lessons with no MP4 on paymentforge-videos.pages.dev (HEAD audit
# 20 Dec 2026: 856 present, 69 missing of 925).
NO_MP4 = set("""ch1s1 ch1s7 ch2s1 ch3s1 ch3s5 ch4s1 ch4s3 ch4s6 ch8s10
ch21s5 ch22s3 ch26s3 ch28s4 ch34s7 ch50s7 ch72s2 ch72s4 ch72s5
ch73s3 ch79s2 ch80s4 ch81s7 ch84s5 ch89s5 ch93s3 ch101s1 ch101s2
ch101s3 ch101s4 ch101s5 ch101s6 ch101s7 ch101s8 ch102s1 ch102s2
ch102s3 ch102s4 ch102s5 ch102s6 ch102s7 ch102s8 ch102s9 ch102s10
ch102s11 ch102s12 ch103s1 ch103s2 ch103s3 ch103s4 ch103s5 ch103s6
ch103s7 ch103s8 ch103s9 ch103s10 ch103s11 ch103s12 ch104s1 ch104s2
ch104s3 ch104s4 ch104s5 ch104s6 ch104s7 ch104s8 ch104s9 ch104s10
ch104s11 ch104s12""".split())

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
        if lid in NO_MP4:
            continue
        html = open(path, encoding='utf-8').read()
        orig = html
        html, n1 = strip_balanced(
            html, r'<div class="ch-sec studio-scene-vis[^"]*"[^>]*>', 'div')
        html, n2 = strip_balanced(
            html, r'<p class="studio-caption"[^>]*>', 'p')
        html, _ = strip_balanced(html, r'<aside class="flow-embed">', 'aside')
        html, _ = strip_balanced(
            html, r'<p class="studio-audio-actions">', 'p')
        # Mark: current MP4 is the only visual layer for this lesson.
        html = re.sub(
            r'<div class="studio" id="studio-studio-%s"' % lid,
            '<div class="studio pth-current-video" id="studio-studio-%s"' % lid,
            html, count=1)
        if html != orig:
            open(path, 'w', encoding='utf-8').write(html)
            changed += 1; scenes += n1; captions += n2
    print('lessons changed %d, scene layers deleted %d, caption layers deleted %d'
          % (changed, scenes, captions))

if __name__ == '__main__':
    main()
