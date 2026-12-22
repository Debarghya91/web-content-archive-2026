import pathlib, re
root=pathlib.Path.home()/"workspace/player-single-video"
ID="G-4TMC4JXV6R"
tag=f'<!-- Google tag (gtag.js) --><script async src="https://www.googletagmanager.com/gtag/js?id={ID}"></script><script>window.dataLayer=window.dataLayer||[];function gtag(){{dataLayer.push(arguments);}}gtag(\'js\',new Date());gtag(\'config\',\'{ID}\');</script>'
changed=0; skipped=0; total=0
for p in root.rglob("*.html"):
    if p.name.startswith("googlee55"): continue
    t=p.read_text(errors="ignore"); total+=1
    if ID in t: skipped+=1; continue
    if "<head>" in t:
        t=t.replace("<head>","<head>\n"+tag,1)
    elif re.search(r"<head[^>]*>",t):
        t=re.sub(r"(<head[^>]*>)",r"\1\n"+tag,t,count=1)
    else: continue
    p.write_text(t); changed+=1
# CSP
h=root/"_headers"; t=h.read_text()
t=t.replace("https://static.cloudflareinsights.com","https://static.cloudflareinsights.com https://www.googletagmanager.com")
t=t.replace("img-src 'self' data:","img-src 'self' data: https://www.google-analytics.com")
t=t.replace("connect-src 'self' https://cloudflareinsights.com","connect-src 'self' https://cloudflareinsights.com https://www.google-analytics.com https://analytics.google.com https://www.googletagmanager.com")
h.write_text(t)
print(f"total={total} changed={changed} already={skipped}")
