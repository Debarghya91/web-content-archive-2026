/* Payments Training Hub global lesson search.
   One search bar in the site header, searching every lesson by title,
   module and transcript/content. Results are shown Google-style:
   title, module context and a highlighted snippet. No filters.
   The search page (search.html) shows the full result list.
   Index: assets/lesson-search-index.json, built by
   scripts/build_lesson_search_index.py. Loaded lazily on first use. */
(function () {
  'use strict';
  var script = document.currentScript;
  var prefix = '';
  if (script) {
    var src = script.getAttribute('src') || '';
    prefix = src.replace(/assets\/site-search\.js.*$/, '');
  }

  /* No Search tab anywhere: the header bar replaces it. */
  var tabs = document.querySelectorAll('[data-tab="search"], [data-drawer="search"]');
  for (var t = 0; t < tabs.length; t++) tabs[t].remove();

  var style = document.createElement('style');
  style.textContent =
    '.pth-gsearch{position:relative;flex:1 1 320px;max-width:520px;min-width:0;margin:0 8px}' +
    '.pth-gsearch form{display:flex;align-items:center;gap:8px;background:#fff;border:1px solid #D7DEE9;border-radius:999px;padding:7px 14px;box-shadow:0 1px 4px rgba(11,27,48,.06)}' +
    '.pth-gsearch form:focus-within{border-color:#295CAE;box-shadow:0 2px 10px rgba(41,92,174,.18)}' +
    '.pth-gsearch svg{flex:0 0 auto;color:#5B6B85}' +
    '.pth-gsearch input{flex:1;min-width:0;border:0;outline:0;background:transparent;color:#0B1B30;font:inherit;font-size:14px}' +
    '.pth-gsearch input::placeholder{color:#5B6B85}' +
    '.pth-gsearch-drop{position:absolute;top:calc(100% + 8px);left:0;right:0;background:#fff;border:1px solid #E2E8F2;border-radius:16px;box-shadow:0 18px 44px rgba(11,27,48,.20);overflow:hidden;z-index:400;text-align:left}' +
    '.pth-gsearch-drop[hidden]{display:none}' +
    '.pth-gsearch-item{display:block;padding:11px 16px;text-decoration:none;border-bottom:1px solid #EEF2F8}' +
    '.pth-gsearch-item:last-child{border-bottom:0}' +
    '.pth-gsearch-item:hover,.pth-gsearch-item.is-active{background:#F2F6FC}' +
    '.pth-gsearch-ctx{display:block;font-size:12px;color:#5B6B85;margin-bottom:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '.pth-gsearch-title{display:block;font-size:15px;font-weight:600;color:#173F8C;line-height:1.35}' +
    '.pth-gsearch-snip{display:block;font-size:13px;color:#33415C;line-height:1.45;margin-top:2px}' +
    '.pth-gsearch-snip mark,.pth-gsearch-title mark{background:#FCE9A8;color:inherit;padding:0 1px;border-radius:2px}' +
    '.pth-gsearch-all{display:block;padding:11px 16px;font-size:14px;font-weight:600;color:#173F8C;text-decoration:none;background:#F7FAFD}' +
    '.pth-gsearch-none{padding:14px 16px;font-size:14px;color:#33415C;margin:0}' +
    '.pth-results{max-width:760px}' +
    '.pth-result{padding:18px 2px;border-bottom:1px solid #E8EDF5}' +
    '.pth-result a{text-decoration:none}' +
    '.pth-result .pth-gsearch-title{font-size:19px;font-weight:500}' +
    '.pth-result a:hover .pth-gsearch-title{text-decoration:underline}' +
    '.pth-result .pth-gsearch-snip{font-size:14px;margin-top:4px}' +
    '.pth-result .pth-gsearch-ctx{font-size:13px;color:#3F6212}' +
    'html.pf-dark .pth-gsearch form{background:#1F2937;border-color:#374151}' +
    'html.pf-dark .pth-gsearch input{color:#F9FAFB}' +
    'html.pf-dark .pth-gsearch input::placeholder{color:#9CA3AF}' +
    'html.pf-dark .pth-gsearch-drop{background:#111827;border-color:#1F2937}' +
    'html.pf-dark .pth-gsearch-item{border-color:#1F2937}' +
    'html.pf-dark .pth-gsearch-item:hover,html.pf-dark .pth-gsearch-item.is-active{background:#1F2937}' +
    'html.pf-dark .pth-gsearch-title{color:#93C5FD}' +
    'html.pf-dark .pth-gsearch-snip,html.pf-dark .pth-gsearch-none{color:#D1D5DB}' +
    'html.pf-dark .pth-gsearch-ctx{color:#9CA3AF}' +
    'html.pf-dark .pth-gsearch-all{background:#0B1220;color:#93C5FD}' +
    'html.pf-dark .pth-result{border-color:#1F2937}' +
    'html.pf-dark .pth-result .pth-gsearch-ctx{color:#A3C585}' +
    '@media(max-width:640px){.pth-gsearch{margin:0 2px}.pth-gsearch input{font-size:13px}}';
  document.head.appendChild(style);

  var entries = null, loading = false, waiters = [];
  function ensureIndex(cb) {
    if (entries) { cb(); return; }
    waiters.push(cb);
    if (loading) return;
    loading = true;
    fetch(prefix + 'assets/lesson-search-index.json')
      .then(function (r) { return r.json(); })
      .then(function (data) {
        entries = (data.entries || []).map(function (e) {
          e._title = (e.title || '').toLowerCase();
          e._module = (e.module || '').toLowerCase();
          e._text = (e.text || '').toLowerCase();
          return e;
        });
        loading = false;
        var pending = waiters; waiters = [];
        pending.forEach(function (fn) { fn(); });
      })
      .catch(function () { loading = false; waiters = []; entries = []; });
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function wordsOf(q) {
    return q.toLowerCase().split(/\s+/).filter(function (w) { return w; });
  }
  function search(q, cap) {
    var words = wordsOf(q), phrase = q.toLowerCase().trim(), out = [];
    if (!words.length || !entries) return out;
    for (var i = 0; i < entries.length; i++) {
      var e = entries[i], score = 0, ok = true;
      for (var j = 0; j < words.length; j++) {
        var w = words[j];
        if (e._title.indexOf(w) !== -1) score += 12;
        else if (e._module.indexOf(w) !== -1) score += 6;
        else if (e._text.indexOf(w) !== -1) score += 2;
        else if (e.id === w) score += 20;
        else { ok = false; break; }
      }
      if (!ok) continue;
      if (phrase.length > 2 && e._title.indexOf(phrase) !== -1) score += 40;
      if (phrase.length > 2 && e._text.indexOf(phrase) !== -1) score += 8;
      out.push({ e: e, score: score });
    }
    out.sort(function (a, b) { return b.score - a.score; });
    return cap ? out.slice(0, cap) : out;
  }
  function highlight(text, words) {
    var lower = text.toLowerCase(), html = '', pos = 0;
    while (pos < text.length) {
      var best = -1, bestLen = 0;
      words.forEach(function (w) {
        var idx = lower.indexOf(w, pos);
        if (idx !== -1 && (best === -1 || idx < best)) { best = idx; bestLen = w.length; }
      });
      if (best === -1) { html += esc(text.slice(pos)); break; }
      html += esc(text.slice(pos, best)) + '<mark>' + esc(text.slice(best, best + bestLen)) + '</mark>';
      pos = best + bestLen;
    }
    return html;
  }
  function snippet(e, words) {
    var text = e.text || '', lower = e._text, at = -1;
    words.forEach(function (w) {
      var idx = lower.indexOf(w);
      if (idx !== -1 && (at === -1 || idx < at)) at = idx;
    });
    if (at === -1) return highlight(text.slice(0, 170), words);
    var start = Math.max(0, at - 70);
    var slice = (start > 0 ? '... ' : '') + text.slice(start, start + 190) + ' ...';
    return highlight(slice, words);
  }
  function resultHtml(r, words, cls) {
    var e = r.e;
    return '<a class="' + cls + '" href="' + prefix + e.url + '">' +
      '<span class="pth-gsearch-ctx">' + esc(e.module || 'Payments Training Hub') + '</span>' +
      '<span class="pth-gsearch-title">' + highlight(e.title || e.id, words) + '</span>' +
      '<span class="pth-gsearch-snip">' + snippet(e, words) + '</span></a>';
  }

  /* ---------- header search bar ---------- */
  var pageInput = document.getElementById('pf-search');
  var isSearchPage = !!document.getElementById('pf-search-page');
  if (!isSearchPage) {
    var header = document.querySelector('.pf-topbar-app') || document.querySelector('.pf-topbar-card');
    if (header && !header.querySelector('.pth-gsearch')) {
      var wrap = document.createElement('div');
      wrap.className = 'pth-gsearch';
      wrap.innerHTML =
        '<form role="search" action="' + prefix + 'search" method="get">' +
        '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20.5 20.5-4.8-4.8"/></svg>' +
        '<input type="search" name="q" placeholder="Search all lessons" aria-label="Search all lessons" autocomplete="off" autocapitalize="off" spellcheck="false">' +
        '</form><div class="pth-gsearch-drop" hidden></div>';
      var anchor = header.querySelector('.pf-topbar-avatar') ||
        header.querySelector('.pf-btn-secondary') || null;
      header.insertBefore(wrap, anchor);
      wireDropdown(wrap);
    }
  }

  function wireDropdown(wrap) {
    var input = wrap.querySelector('input');
    var drop = wrap.querySelector('.pth-gsearch-drop');
    var timer = null, active = -1;
    function hide() { drop.hidden = true; drop.innerHTML = ''; active = -1; }
    function render() {
      var q = input.value.trim();
      if (q.length < 2) { hide(); return; }
      ensureIndex(function () {
        if (input.value.trim() !== q) return;
        var words = wordsOf(q), top = search(q, 8);
        if (!top.length) {
          drop.innerHTML = '<p class="pth-gsearch-none">No lessons found for &quot;' + esc(q) + '&quot;. Try fewer words.</p>';
        } else {
          drop.innerHTML = top.map(function (r) { return resultHtml(r, words, 'pth-gsearch-item'); }).join('') +
            '<a class="pth-gsearch-all" href="' + prefix + 'search?q=' + encodeURIComponent(q) + '">See all results for &quot;' + esc(q) + '&quot;</a>';
        }
        drop.hidden = false;
        active = -1;
      });
    }
    input.addEventListener('focus', function () { ensureIndex(function () {}); render(); });
    input.addEventListener('input', function () {
      clearTimeout(timer);
      timer = setTimeout(render, 140);
    });
    input.addEventListener('keydown', function (ev) {
      var items = drop.querySelectorAll('.pth-gsearch-item');
      if (ev.key === 'Escape') { hide(); input.blur(); }
      else if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
        if (!items.length) return;
        ev.preventDefault();
        active = ev.key === 'ArrowDown'
          ? Math.min(active + 1, items.length - 1)
          : Math.max(active - 1, -1);
        items.forEach(function (el, i) { el.classList.toggle('is-active', i === active); });
      } else if (ev.key === 'Enter' && active >= 0 && items[active]) {
        ev.preventDefault();
        window.location.href = items[active].getAttribute('href');
      }
    });
    document.addEventListener('click', function (ev) {
      if (!drop.hidden && !wrap.contains(ev.target)) hide();
    });
  }

  /* ---------- search results page ---------- */
  if (isSearchPage && pageInput) {
    var filters = document.getElementById('pf-search-filters');
    if (filters) filters.remove();
    var browse = document.getElementById('pf-search-browse');
    if (browse) browse.remove();
    var box = document.getElementById('pf-search-results');
    var countEl = document.getElementById('pf-search-count');
    var clearBtn = document.getElementById('pf-search-clear');
    var shown = 20, timer2 = null;
    if (box) box.className = 'pth-results';
    function renderPage() {
      var q = pageInput.value.trim();
      if (!box) return;
      if (q.length < 2) {
        box.hidden = true; box.innerHTML = '';
        if (countEl) countEl.textContent = 'Search every lesson by title, module or topic.';
        return;
      }
      ensureIndex(function () {
        if (pageInput.value.trim() !== q) return;
        var words = wordsOf(q), all = search(q, 0);
        if (countEl) {
          countEl.textContent = all.length
            ? all.length + (all.length === 1 ? ' lesson' : ' lessons') + ' found for "' + q + '"'
            : 'No lessons found for "' + q + '". Try fewer words.';
        }
        var html = all.slice(0, shown).map(function (r) {
          return '<div class="pth-result">' + resultHtml(r, words, '') + '</div>';
        }).join('');
        if (all.length > shown) {
          html += '<p><button type="button" class="pf-btn-secondary" id="pth-more">Show more results</button></p>';
        }
        box.innerHTML = html;
        box.hidden = false;
        var more = document.getElementById('pth-more');
        if (more) more.addEventListener('click', function () { shown += 20; renderPage(); });
        try {
          history.replaceState(null, '', 'search?q=' + encodeURIComponent(q));
        } catch (e) {}
      });
    }
    pageInput.addEventListener('input', function () {
      shown = 20;
      clearTimeout(timer2);
      timer2 = setTimeout(renderPage, 140);
    });
    pageInput.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter') { ev.preventDefault(); shown = 20; renderPage(); pageInput.blur(); }
      if (ev.key === 'Escape') { pageInput.value = ''; renderPage(); }
    });
    if (clearBtn) clearBtn.addEventListener('click', function () {
      pageInput.value = ''; shown = 20; renderPage(); pageInput.focus();
    });
    var initialQ = '';
    try {
      initialQ = (new URLSearchParams(window.location.search || '').get('q') || '').trim();
    } catch (e) {}
    if (initialQ) pageInput.value = initialQ.slice(0, 200);
    renderPage();
  }
})();
