#!/usr/bin/env python3
"""Permanent regression guard (owner rule, 15 Dec 2026).

Locks two fixes that kept resetting:
1. Lesson table contrast: explorer-table rows readable in light and
   dark mode (never near-white text on white), Meaning column wide
   (15/73/12), never squeezed vertical.
2. Bounded lesson player: the visual never goes beyond its
   designated area and never runs two pages long. Fixed-height
   stage, content scrolls inside it, only current-beat rows show.

Both assets/pf-theme.css and assets/studio.css must carry the locked
rules byte-identical, at the END of each file, with nothing after
them overriding the locked properties. Run before every deploy;
CI runs it on every push (.github/workflows/site-regression-guard.yml).
Exit 1 on any drift. Do not weaken this guard to make a build pass:
fix the CSS instead.
"""
import os
import re
import sys

ROOT = os.environ.get(
    "PTH_ROOT",
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
)

# Exact locked declarations. Changing any of these is a deliberate
# design change: update here in the same commit, with owner approval.
LOCKED = [
    # --- table contrast, light ---
    "html body :is(#pa-help-panel,.studio-canvas) table.explorer-table{background:#fff!important;color:#111827!important}",
    "html body :is(#pa-help-panel,.studio-canvas) table.explorer-table td{background:#fff!important;color:#111827!important;opacity:1!important}",
    "html body :is(#pa-help-panel,.studio-canvas) table.explorer-table td :is(code,span,b,strong,p,li,a,small,em,div){color:#111827!important}",
    "html body :is(#pa-help-panel,.studio-canvas) table.explorer-table tr.beat-off td,html body :is(#pa-help-panel,.studio-canvas) table.explorer-table tr.beat-past td{background:#F8FAFC!important;color:#1F2937!important}",
    "html body :is(#pa-help-panel,.studio-canvas) table.explorer-table tr.field-active td,html body :is(#pa-help-panel,.studio-canvas) table.explorer-table tr.beat-current td{background:#FEF3C7!important;color:#111827!important}",
    # --- table contrast, dark ---
    "html.pf-dark body :is(#pa-help-panel,.studio-canvas) table.explorer-table{background:#111827!important;color:#E5E7EB!important}",
    "html.pf-dark body :is(#pa-help-panel,.studio-canvas) table.explorer-table td{background:#111827!important;color:#E5E7EB!important}",
    "html.pf-dark body :is(#pa-help-panel,.studio-canvas) table.explorer-table td :is(code,span,b,strong,p,li,a,small,em,div){color:#E5E7EB!important}",
    "html.pf-dark body :is(#pa-help-panel,.studio-canvas) table.explorer-table tr.field-active td,html.pf-dark body :is(#pa-help-panel,.studio-canvas) table.explorer-table tr.beat-current td{background:#FEF3C7!important;color:#111827!important}",
    "html.pf-dark body :is(#pa-help-panel,.studio-canvas) table.explorer-table tr.field-active td :is(code,span,b,strong,p,li,a,small,em,div),html.pf-dark body :is(#pa-help-panel,.studio-canvas) table.explorer-table tr.beat-current td :is(code,span,b,strong,p,li,a,small,em,div){color:#111827!important}",
    # --- column widths: Meaning wide, never vertical ---
    "body .lesson-main .studio-canvas table.explorer-table:has(>thead>tr>th:nth-child(3)) th:nth-child(1),body .lesson-main .studio-canvas table.explorer-table:has(>thead>tr>th:nth-child(3)) td:nth-child(1){width:15%!important}",
    "body .lesson-main .studio-canvas table.explorer-table:has(>thead>tr>th:nth-child(3)) th:nth-child(2),body .lesson-main .studio-canvas table.explorer-table:has(>thead>tr>th:nth-child(3)) td:nth-child(2){width:73%!important}",
    "body .lesson-main .studio-canvas table.explorer-table:has(>thead>tr>th:nth-child(3)) th:nth-child(3),body .lesson-main .studio-canvas table.explorer-table:has(>thead>tr>th:nth-child(3)) td:nth-child(3){width:12%!important}",
    "@media(max-width:760px){body .lesson-main .studio-canvas table.explorer-table{display:table!important;width:100%!important}body .lesson-main .studio-canvas table.explorer-table th,body .lesson-main .studio-canvas table.explorer-table td{min-width:0!important}}",
    # --- bounded player ---
    "body .lesson-main .studio{max-width:100%;overflow:hidden}",
    "body .lesson-main .studio .player{max-width:100%;overflow:hidden}",
    "body .lesson-main .studio .player{position:relative!important;width:100%!important;aspect-ratio:16/9!important;overflow:hidden!important;background:#0B1F3D!important}",
    "body .lesson-main .studio-canvas{position:absolute!important;inset:0!important;width:100%!important;height:100%!important;aspect-ratio:16/9!important;min-height:0!important;max-height:none!important;overflow:hidden!important;padding:0!important;box-sizing:border-box!important;align-items:flex-start!important}",
    "body .lesson-main .studio-canvas .studio-scene-vis.active{height:100%!important;max-height:100%!important;overflow-y:auto!important;overflow-x:hidden!important;padding:12px 12px 84px!important;box-sizing:border-box!important;scrollbar-width:thin}",
    "body .lesson-main .studio-canvas .playerbar{position:absolute!important;left:0!important;right:0!important;bottom:0!important;top:auto!important;z-index:20!important;opacity:1!important;pointer-events:auto!important;padding:6px 10px 4px!important;background:linear-gradient(to top,rgba(3,10,20,.95),rgba(3,10,20,.88))!important}",
    "body .lesson-main .studio-canvas .ctrl-row{flex-wrap:nowrap!important;gap:2px!important;overflow:hidden!important}",
    "body .lesson-main .studio-canvas .ctrl-btn{width:40px!important;height:40px!important;flex:0 0 auto!important}",
    "body .lesson-main .studio-canvas .ctrl-step,body .lesson-main .studio-canvas .player-stage{display:none!important}",
    "body .lesson-main .studio .player{border-radius:12px!important}",
    "body .lesson-main .studio.pa-studio-rest .studio-canvas{display:block!important}",
    "body .lesson-main .studio.pa-studio-rest .studio-play-overlay{display:flex!important;top:50%!important}",
    "body .lesson-main .studio-caption{margin-top:10px!important}",
    "body .lesson-main .studio-canvas .studio-scene-vis{max-height:100%;min-width:0}",
    "body .lesson-main .studio-canvas svg{max-width:100%!important;max-height:430px!important;height:auto}",
    # cumulative pointers (owner 16 Dec 2026): past+current stay, future hidden
    "body .lesson-main .studio-canvas:has(tr.beat-current) table.explorer-table tbody tr[data-beat].beat-off:not(.field-active){display:none!important}",
    "body .lesson-main .studio-canvas table.explorer-table tbody tr[data-beat].beat-past,body .lesson-main .studio-canvas table.explorer-table tbody tr[data-beat].beat-current{display:table-row!important}",
    "body .lesson-main .studio-canvas table.explorer-table thead th{position:sticky;top:0;z-index:2}",
    "@media(max-width:760px){body .lesson-main .studio-canvas .studio-scene-vis.active{padding:8px 8px 80px!important}body .lesson-main .studio-canvas .ctrl-btn{width:36px!important;height:40px!important}body .lesson-main .studio-canvas .ctrl-time{font-size:11px!important}body .lesson-main .studio-canvas .ctrl-speed,body .lesson-main .studio-canvas .ctrl-settings-wrap{display:none!important}}",
    # --- caption contrast: cream card never white text ---
    "html body :is(#pa-help-panel,.studio-canvas) .studio-caption,html body .lesson-main .studio .studio-caption{background:#FFF7E0!important;color:#111827!important;border-color:#D9A400!important}",
    "html body :is(#pa-help-panel,.studio-canvas) .studio-caption :is(b,strong,span,p,li,a,small,em,div),html body .lesson-main .studio .studio-caption :is(b,strong,span,p,li,a,small,em,div){color:#111827!important}",
    "html body :is(#pa-help-panel,.studio-canvas) .studio-caption b,html body .lesson-main .studio .studio-caption b{color:#92400E!important}",
    "html.pf-dark body :is(#pa-help-panel,.studio-canvas) .studio-caption,html.pf-dark body .lesson-main .studio .studio-caption{background:#292524!important;color:#FEF3C7!important;border-color:#F59E0B!important}",
    "html.pf-dark body :is(#pa-help-panel,.studio-canvas) .studio-caption :is(b,strong,span,p,li,a,small,em,div),html.pf-dark body .lesson-main .studio .studio-caption :is(b,strong,span,p,li,a,small,em,div){color:#FEF3C7!important}",
    "html body :is(#pa-help-panel,.studio-canvas) .studio-audio-actions,html body :is(#pa-help-panel,.studio-canvas) .studio-audio-actions a{color:#F5C542!important}",
    # --- no In this module panel (owner rule 15 Dec 2026) ---
    "body .course-rail{display:none!important}",
    "@media(min-width:961px){body .lesson-shell{grid-template-columns:minmax(0,1fr) auto!important;gap:18px!important}body .lesson-shell>.lesson-main{grid-column:1!important}body .lesson-shell>.tool-rail{grid-column:2!important}}",
    # PLAYER UNIVERSAL MOBILE LOCK v2 (owner 16 Dec 2026)
    'body .lesson-main .studio .player{position:relative!important;width:100%!important;max-width:100%!important;height:auto!important;aspect-ratio:16/9!important;max-height:56.25vw!important;min-height:0!important;overflow:hidden!important;border-radius:12px!important;background:#0B1F3D!important;contain:layout paint!important}',
    'body .lesson-main .studio-canvas{position:absolute!important;inset:0!important;width:100%!important;height:100%!important;max-height:100%!important;min-height:0!important;overflow:hidden!important}',
    'body .lesson-main .studio-canvas .studio-scene-vis.active{position:absolute!important;inset:0!important;height:auto!important;max-height:none!important;overflow-y:auto!important;overflow-x:hidden!important;padding-bottom:84px!important;box-sizing:border-box!important}',
    'body .lesson-main .studio-canvas .playerbar{position:absolute!important;left:0!important;right:0!important;bottom:0!important;top:auto!important;z-index:30!important}',
    'body .lesson-main .studio-canvas .ctrl-step,body .lesson-main .studio-canvas .player-stage{display:none!important}',
    '@media(max-width:760px){body .lesson-main .studio .player{width:100%!important;aspect-ratio:16/9!important;max-height:56.25vw!important}body .lesson-main .studio-canvas .ctrl-speed,body .lesson-main .studio-canvas .ctrl-settings-wrap{display:none!important}}',
    # PLAYER NO-SCROLL SYNC LOCK v3 (owner 16 Dec 2026 ch6s3)
    "body .lesson-main .studio-canvas .studio-scene-vis.active{overflow:hidden!important;overflow-y:hidden!important;overflow-x:hidden!important;scrollbar-width:none!important;overscroll-behavior:none!important;touch-action:pan-y!important;padding:8px 10px 84px!important}",
    "body .lesson-main .studio-canvas .pf-sync-card{position:absolute!important;left:10px!important;right:10px!important;top:8px!important;z-index:25!important;background:rgba(3,10,20,.92)!important;border:1px solid rgba(245,197,66,.55)!important;border-radius:10px!important;padding:8px 12px!important;pointer-events:none!important;box-sizing:border-box!important}",
    "body .lesson-main .studio-canvas .pf-sync-text{color:#FFFFFF!important;font-size:14px!important;line-height:1.35!important;margin:0!important;display:-webkit-box!important;-webkit-line-clamp:3!important;-webkit-box-orient:vertical!important;overflow:hidden!important}",
    'body .lesson-main .studio-canvas .studio-scene-vis.active::-webkit-scrollbar{display:none!important}',
    'body .lesson-main .studio-canvas{overflow:hidden!important;touch-action:pan-y!important}',
    'body .lesson-main .studio-canvas .pf-sync-title{color:#F5C542!important;font-size:11px!important;font-weight:700!important;letter-spacing:.08em!important;text-transform:uppercase!important;margin:0 0 3px!important}',
    'body .lesson-main .studio-canvas .studio-scene-vis.active{padding-top:92px!important}',
    'body .lesson-main .studio-canvas table.explorer-table td{padding:4px 8px!important;font-size:12px!important;line-height:1.3!important}',
    'body .lesson-main .studio-canvas table.explorer-table tr.beat-past td:nth-child(2){display:none!important}',
    '@media(max-width:760px){body .lesson-main .studio-canvas .pf-sync-text{font-size:12.5px!important;-webkit-line-clamp:2!important}body .lesson-main .studio-canvas .studio-scene-vis.active{padding-top:76px!important}}',
    'body .lesson-main .studio-canvas .studio-scene-vis.active table.explorer-table{display:none!important}',
    'body .lesson-main .studio-canvas .studio-scene-vis.active>:not(svg):not(.beat-frame){display:none!important}',
    'body .lesson-main .studio-canvas .pf-sync-card{bottom:84px!important;display:flex!important;flex-direction:column!important;justify-content:center!important}',
    # PLAYER FULLSCREEN LOCK v4 (owner 16 Dec 2026: full screen must fill screen, incl iPhone fallback)
    'body .lesson-main .studio .player:fullscreen,body .lesson-main .studio .player:-webkit-full-screen{box-sizing:border-box!important;width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;aspect-ratio:auto!important;border-radius:0!important;contain:none!important;background:#0B1F3D!important}',
    'body .lesson-main .studio .player.pf-pseudo-fullscreen{box-sizing:border-box!important;position:fixed!important;inset:0!important;width:100dvw!important;height:100dvh!important;max-width:none!important;max-height:none!important;aspect-ratio:auto!important;border-radius:0!important;contain:none!important;z-index:2147483000!important;background:#0B1F3D!important}',
    'html.pf-player-fullscreen,html.pf-player-fullscreen body{overflow:hidden!important}',
    # PLAYER FONT-SCALE LOCK v5 (owner 16 Dec 2026: fonts scale with player+device, no inner scroll)
    'body .lesson-main .studio .player{container-type:inline-size!important}',
    'body .lesson-main .studio-canvas .studio-scene-vis.active{overflow:hidden!important;padding:2cqw 2.5cqw max(84px,15cqw)!important;padding-top:20cqw!important}',
    'body .lesson-main .studio-canvas .pf-sync-card{left:2.5cqw!important;right:2.5cqw!important;top:2cqw!important;bottom:max(84px,15cqw)!important;padding:2cqw 3cqw!important;border-radius:2.5cqw!important}',
    'body .lesson-main .studio-canvas .pf-sync-title{font-size:clamp(9px,2.4cqw,15px)!important}',
    'body .lesson-main .studio-canvas .pf-sync-text{font-size:clamp(11px,3.4cqw,22px)!important;line-height:1.3!important}',
    'body .lesson-main .studio-canvas .studio-scene-vis :is(h1,h2,h3,h4){font-size:clamp(12px,3.8cqw,24px)!important;line-height:1.2!important;margin:.5cqw 0!important}',
    'body .lesson-main .studio-canvas .studio-scene-vis :is(p,li,td,th){font-size:clamp(10px,2.7cqw,17px)!important;line-height:1.3!important}',
    'body .lesson-main .studio-canvas .studio-scene-vis svg{width:100%!important;height:100%!important;max-height:100%!important;object-fit:contain!important}',
    'body .lesson-main .studio-canvas .ctrl-time{font-size:clamp(10px,2.6cqw,14px)!important}',
    'body .lesson-main .studio .player:fullscreen .studio-canvas .pf-sync-text,body .lesson-main .studio .player.pf-pseudo-fullscreen .studio-canvas .pf-sync-text{font-size:clamp(14px,3.4cqw,30px)!important;-webkit-line-clamp:4!important}',
    # PLAYER TRUE 16:9 LOCK v6 (owner 16 Dec 2026: tall 9:16 content never in player, no inner scroll)
    'body .lesson-main .studio:not([data-pa-gate-hidden]) .player .studio-canvas .studio-scene-vis,body .lesson-main .studio:not([data-pa-gate-hidden]) .player .studio-canvas .studio-scene-vis.active{display:none!important}',
    'body .lesson-main .studio-canvas{background:radial-gradient(120% 140% at 20% 0%,#14335F 0%,#0B1F3D 55%,#061426 100%)!important;overflow:hidden!important;touch-action:pan-y!important}',
    'body .lesson-main .studio-canvas .pf-sync-card{position:absolute!important;inset:0!important;left:0!important;right:0!important;top:0!important;bottom:0!important;z-index:10!important;display:flex!important;flex-direction:column!important;justify-content:flex-start!important;gap:1.6cqw!important;background:transparent!important;border:0!important;border-radius:0!important;padding:3.2cqw 4cqw max(76px,14cqw)!important;pointer-events:none!important;box-sizing:border-box!important;overflow:hidden!important}',
    'body .lesson-main .studio-canvas .pf-sync-title{color:#F5C542!important;font-size:clamp(10px,2.6cqw,17px)!important;font-weight:700!important;letter-spacing:.08em!important;text-transform:uppercase!important;margin:0!important;line-height:1.2!important;display:-webkit-box!important;-webkit-line-clamp:1!important;-webkit-box-orient:vertical!important;overflow:hidden!important}',
    'body .lesson-main .studio-canvas .pf-sync-text{color:#FFFFFF!important;font-size:clamp(12px,3.6cqw,24px)!important;font-weight:600!important;line-height:1.3!important;margin:0!important;display:-webkit-box!important;-webkit-line-clamp:3!important;-webkit-box-orient:vertical!important;overflow:hidden!important}',
    'body .lesson-main .studio-canvas .pf-sync-points{display:flex!important;flex-wrap:wrap!important;gap:1.2cqw!important;margin:0!important;padding:0!important;list-style:none!important;overflow:hidden!important;max-height:16cqw!important}',
    'body .lesson-main .studio-canvas .pf-sync-points li{color:#DCE8F7!important;background:rgba(255,255,255,.10)!important;border:1px solid rgba(255,255,255,.28)!important;border-radius:999px!important;padding:.7cqw 1.8cqw!important;font-size:clamp(9px,2.3cqw,15px)!important;line-height:1.25!important;white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important;max-width:46%!important;box-sizing:border-box!important}',
    'body .lesson-main .studio-canvas .pf-sync-points li.pf-point-current{color:#0B1F3D!important;background:#F5C542!important;border-color:#F5C542!important;font-weight:700!important}',
    'body .lesson-main .studio-canvas .playerbar{position:absolute!important;left:0!important;right:0!important;bottom:0!important;top:auto!important;z-index:40!important;pointer-events:auto!important;touch-action:auto!important}',
    'body .lesson-main .studio-canvas .playerbar :is(button,input){pointer-events:auto!important;touch-action:auto!important}',
    'body .lesson-main .studio .player:fullscreen .studio-canvas .pf-sync-card,body .lesson-main .studio .player.pf-pseudo-fullscreen .studio-canvas .pf-sync-card{justify-content:center!important;padding:4cqw 6cqw max(84px,10cqw)!important}',
    'body .lesson-main .studio .player:fullscreen .studio-canvas .pf-sync-text,body .lesson-main .studio .player.pf-pseudo-fullscreen .studio-canvas .pf-sync-text{font-size:clamp(16px,3.6cqw,34px)!important;-webkit-line-clamp:4!important}',
    # PLAYER SEEK LOCK v7 (owner 16 Dec 2026: scrubbing seconds must work mobile+desktop)
    'body .lesson-main .studio-canvas .playerbar{z-index:50!important;pointer-events:auto!important}',
    'body .lesson-main .studio-canvas .studio-progress{position:relative!important;height:28px!important;z-index:51!important;pointer-events:auto!important;touch-action:none!important}',
    'body .lesson-main .studio-canvas .studio-progress input[type=range]{width:100%!important;height:28px!important;margin:0!important;padding:0!important;border:0!important;background:transparent!important;pointer-events:auto!important;touch-action:none!important;cursor:pointer!important;-webkit-appearance:auto!important;appearance:auto!important}',
    'body .lesson-main .studio-canvas .studio-markers{pointer-events:none!important}',
    # PLAYER TOUCH LOCK v8 (owner 16 Dec 2026: non-touchable, not playable/pausable; no lookbehind JS)
    'body .lesson-main .studio-canvas .playerbar{position:absolute!important;left:0!important;right:0!important;bottom:0!important;top:auto!important;z-index:60!important;opacity:1!important;pointer-events:auto!important;touch-action:manipulation!important}',
    'body .lesson-main .studio-canvas .playerbar :is(button,input,a,select){pointer-events:auto!important;touch-action:manipulation!important;-webkit-tap-highlight-color:transparent!important}',
    'body .lesson-main .studio-canvas .playerbar input[type=range]{touch-action:none!important;height:28px!important;min-height:28px!important;cursor:pointer!important}',
    'body .lesson-main .studio-canvas .playerbar .ctrl-btn{min-width:44px!important;min-height:44px!important;cursor:pointer!important}',
    'body .lesson-main .studio-canvas .studio-play-overlay{z-index:55!important;pointer-events:auto!important;touch-action:manipulation!important;cursor:pointer!important}',
    'body .lesson-main .studio-canvas .pf-sync-card{pointer-events:none!important;z-index:10!important}',
    # PLAYER COMPACT CONTROLS LOCK v9 (owner 16 Dec 2026)
    '@media(max-width:760px){body .lesson-main .studio-canvas .ctrl-settings-wrap,body .lesson-main .studio-canvas button[aria-label="Player settings"],body .lesson-main .studio-canvas button[aria-label^="Captions"],body .lesson-main .studio-canvas button[aria-label="Replay scene"]{display:none!important}body .lesson-main .studio-canvas .playerbar .ctrl-btn{min-width:38px!important;min-height:40px!important;width:38px!important;height:40px!important}body .lesson-main .studio-canvas .ctrl-row{gap:1px!important}}',
    # PLAYER UDEMY LOCK v10 (owner 16 Dec 2026: Udemy/Coursera player, three-dot overlay menu)
    'body .lesson-main .studio .player{position:relative!important;width:100%!important;max-width:100%!important;height:auto!important;aspect-ratio:16/9!important;max-height:none!important;min-height:0!important;overflow:hidden!important;border-radius:12px!important;background:#0B1F3D!important;container-type:inline-size!important;contain:layout paint!important}',
    'body .lesson-main .studio .player:fullscreen,body .lesson-main .studio .player.pf-pseudo-fullscreen{width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;aspect-ratio:auto!important;border-radius:0!important;contain:none!important}',
    'body .lesson-main .studio .player.pf-pseudo-fullscreen{position:fixed!important;inset:0!important;width:100dvw!important;height:100dvh!important;z-index:2147483000!important}',
    'body .lesson-main .studio-canvas{position:absolute!important;inset:0!important;width:100%!important;height:100%!important;overflow:hidden!important;background:radial-gradient(120% 140% at 20% 0%,#14335F 0%,#0B1F3D 55%,#061426 100%)!important;touch-action:pan-y!important}',
    'body .lesson-main .studio .player .studio-canvas .studio-scene-vis{display:none!important}',
    'body .lesson-main .studio-canvas .pf-sync-card{position:absolute!important;inset:0!important;z-index:10!important;display:flex!important;flex-direction:column!important;justify-content:center!important;gap:1.6cqw!important;background:transparent!important;border:0!important;border-radius:0!important;padding:12cqw 5cqw max(78px,15cqw)!important;pointer-events:none!important;box-sizing:border-box!important;overflow:hidden!important}',
    'body .lesson-main .studio-canvas .pf-sync-title{color:#F5C542!important;font-size:clamp(10px,2.6cqw,17px)!important;font-weight:700!important;letter-spacing:.08em!important;text-transform:uppercase!important;margin:0!important;line-height:1.2!important;display:-webkit-box!important;-webkit-line-clamp:1!important;-webkit-box-orient:vertical!important;overflow:hidden!important}',
    'body .lesson-main .studio-canvas .pf-sync-text{color:#FFFFFF!important;font-size:clamp(13px,3.8cqw,26px)!important;font-weight:600!important;line-height:1.3!important;margin:0!important;display:-webkit-box!important;-webkit-line-clamp:3!important;-webkit-box-orient:vertical!important;overflow:hidden!important}',
    'body .lesson-main .studio-canvas .pf-sync-points{display:flex!important;flex-wrap:wrap!important;gap:1.2cqw!important;margin:0!important;padding:0!important;list-style:none!important;overflow:hidden!important;max-height:15cqw!important}',
    'body .lesson-main .studio-canvas .pf-sync-points li{color:#DCE8F7!important;background:rgba(255,255,255,.10)!important;border:1px solid rgba(255,255,255,.28)!important;border-radius:999px!important;padding:.7cqw 1.8cqw!important;font-size:clamp(9px,2.3cqw,15px)!important;line-height:1.25!important;white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important;max-width:46%!important;box-sizing:border-box!important}',
    'body .lesson-main .studio-canvas .pf-sync-points li.pf-point-current{color:#0B1F3D!important;background:#F5C542!important;border-color:#F5C542!important;font-weight:700!important}',
    'body .lesson-main .studio-canvas .pf-udemy-top{position:absolute!important;top:0!important;left:0!important;right:0!important;z-index:65!important;display:flex!important;align-items:center!important;gap:10px!important;padding:8px 10px 18px!important;background:linear-gradient(to bottom,rgba(3,10,20,.92),rgba(3,10,20,0))!important;box-sizing:border-box!important;pointer-events:none!important}',
    'body .lesson-main .studio-canvas .pf-udemy-title{flex:1 1 auto!important;min-width:0!important;color:#FFFFFF!important;font-size:clamp(12px,2.8cqw,18px)!important;font-weight:700!important;line-height:1.25!important;white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important}',
    'body .lesson-main .studio-canvas .pf-udemy-dots{pointer-events:auto!important;flex:0 0 auto!important;width:44px!important;height:44px!important;min-width:44px!important;min-height:44px!important;border:1px solid rgba(255,255,255,.45)!important;border-radius:10px!important;background:rgba(6,18,36,.72)!important;color:#FFFFFF!important;cursor:pointer!important;display:flex!important;align-items:center!important;justify-content:center!important;padding:0!important;touch-action:manipulation!important}',
    'body .lesson-main .studio-canvas .pf-udemy-menu{position:absolute!important;top:0!important;right:0!important;bottom:0!important;z-index:80!important;width:min(340px,88%)!important;background:rgba(6,18,36,.93)!important;-webkit-backdrop-filter:blur(10px)!important;backdrop-filter:blur(10px)!important;border-left:1px solid rgba(255,255,255,.22)!important;box-sizing:border-box!important;overflow-y:auto!important;overflow-x:hidden!important;padding:12px!important;color:#FFFFFF!important;transform:translateX(105%)!important;transition:transform .22s ease!important;pointer-events:none!important}',
    'body .lesson-main .studio-canvas .pf-udemy-menu.pf-open{transform:translateX(0)!important;pointer-events:auto!important}',
    'body .lesson-main .studio-canvas .pf-udemy-menu-head{display:flex!important;align-items:center!important;justify-content:space-between!important;gap:10px!important;margin:0 0 10px!important}',
    'body .lesson-main .studio-canvas .pf-udemy-menu-head b{font-size:16px!important;color:#FFFFFF!important}',
    'body .lesson-main .studio-canvas .pf-udemy-close{width:40px!important;height:40px!important;min-width:40px!important;border:1px solid rgba(255,255,255,.45)!important;border-radius:10px!important;background:transparent!important;color:#FFFFFF!important;font-size:20px!important;cursor:pointer!important;padding:0!important}',
    'body .lesson-main .studio-canvas .pf-udemy-beat{display:flex!important;width:100%!important;align-items:flex-start!important;gap:10px!important;text-align:left!important;background:transparent!important;border:0!important;border-bottom:1px solid rgba(255,255,255,.14)!important;color:#E5EDF7!important;padding:11px 8px!important;font-size:14px!important;line-height:1.35!important;cursor:pointer!important;box-sizing:border-box!important}',
    'body .lesson-main .studio-canvas .pf-udemy-beat:hover,body .lesson-main .studio-canvas .pf-udemy-beat:focus-visible{background:rgba(255,255,255,.10)!important;outline:2px solid #F5C542!important;outline-offset:-2px!important}',
    'body .lesson-main .studio-canvas .pf-udemy-beat.pf-active{background:rgba(245,197,66,.18)!important;color:#FFFFFF!important;font-weight:700!important}',
    'body .lesson-main .studio-canvas .pf-udemy-beat-time{flex:0 0 auto!important;color:#F5C542!important;font-size:12px!important;font-weight:700!important;padding-top:2px!important}',
    'body .lesson-main .studio-canvas .pf-udemy-actions{display:grid!important;grid-template-columns:1fr 1fr!important;gap:8px!important;margin:14px 0 4px!important}',
    'body .lesson-main .studio-canvas .pf-udemy-action{min-height:44px!important;border:1px solid rgba(255,255,255,.4)!important;border-radius:10px!important;background:rgba(255,255,255,.08)!important;color:#FFFFFF!important;font-size:14px!important;font-weight:600!important;cursor:pointer!important;padding:8px!important}',
    'body .lesson-main .studio-canvas .playerbar{position:absolute!important;left:0!important;right:0!important;bottom:0!important;top:auto!important;z-index:60!important;opacity:1!important;pointer-events:auto!important;padding:2px 10px 6px!important;background:linear-gradient(to top,rgba(3,10,20,.96),rgba(3,10,20,.82))!important;box-sizing:border-box!important}',
    'body .lesson-main .studio-canvas .studio-progress{position:relative!important;height:28px!important;z-index:61!important;pointer-events:auto!important;touch-action:none!important}',
    'body .lesson-main .studio-canvas .studio-progress input[type=range]{width:100%!important;height:28px!important;margin:0!important;pointer-events:auto!important;touch-action:none!important;cursor:pointer!important}',
    'body .lesson-main .studio-canvas .ctrl-row{display:flex!important;align-items:center!important;flex-wrap:nowrap!important;gap:2px!important;overflow:hidden!important}',
    'body .lesson-main .studio-canvas .playerbar .ctrl-btn{width:40px!important;height:40px!important;min-width:40px!important;min-height:40px!important;flex:0 0 auto!important;pointer-events:auto!important;touch-action:manipulation!important;cursor:pointer!important;color:#FFFFFF!important}',
    'body .lesson-main .studio-canvas .ctrl-step,body .lesson-main .studio-canvas .player-stage{display:none!important}',
    'body .lesson-main .studio-canvas .ctrl-time{color:#FFFFFF!important;font-size:clamp(11px,2.6cqw,14px)!important;white-space:nowrap!important}',
    'body .lesson-main .studio-canvas .studio-play-overlay{z-index:55!important;pointer-events:auto!important;touch-action:manipulation!important;cursor:pointer!important}',
    '@media(max-width:760px){body .lesson-main .studio-canvas .ctrl-speed,body .lesson-main .studio-canvas .ctrl-settings-wrap{display:none!important}body .lesson-main .studio-canvas .playerbar .ctrl-btn{width:38px!important;min-width:38px!important}body .lesson-main .studio-canvas .pf-sync-card{padding-top:58px!important}}',
]

# After the locked block starts, no later rule may touch these
# selector/property pairs (that is how the fixes kept resetting).
FORBIDDEN_AFTER = [
    (r"\.studio-canvas[^{]*\{[^}]*\b(height|min-height|max-height|overflow)", "bounded player height/overflow"),
    (r"explorer-table[^{]*\btd\b[^{]*\{[^}]*\b(color|background|opacity)", "table cell contrast"),
    (r"explorer-table[^{]*\{[^}]*\b(color|background)\s*:", "table contrast"),
    (r"studio-caption[^{]*\{[^}]*\b(color|background)", "caption contrast"),
    (r"course-rail[^{]*\{[^}]*\bdisplay\s*:\s*(?!none)", "module panel reappears"),
    (r"lesson-shell[^{]*\{[^}]*grid-template-columns\s*:\s*4", "module panel column returns"),
]


def check_css(path, fails):
    css = open(os.path.join(ROOT, path), errors="ignore").read()
    starts = []
    for rule in LOCKED:
        i = css.rfind(rule)
        if i < 0:
            fails.append(f"{path}: LOCKED rule missing: {rule[:90]}...")
        else:
            starts.append(i)
    if not starts:
        return
    lock_start = min(starts)
    # Locked block must be the tail: only locked rules, comments and
    # whitespace may follow the first locked rule.
    tail = css[lock_start:]
    for rule in LOCKED:
        tail = tail.replace(rule, "")
    tail = re.sub(r"/\*.*?\*/", "", tail, flags=re.S).strip()
    if tail:
        fails.append(f"{path}: non-locked CSS after locked block: {tail[:160]!r}")
        for pat, label in FORBIDDEN_AFTER:
            if re.search(pat, tail):
                fails.append(f"{path}: override after lock ({label})")
    return css


def main():
    fails = []
    a = check_css("assets/pf-theme.css", fails)
    b = check_css("assets/studio.css", fails)
    # Both layers must carry identical locked rules (pf-theme loads
    # after studio.css; divergence is how contrast kept flipping).
    if a and b:
        for rule in LOCKED:
            if (rule in a) != (rule in b):
                fails.append(f"CSS layers diverge on: {rule[:90]}...")
    # Cache version uniform sitewide, so no page serves stale CSS.
    import glob
    vers = set()
    for f in glob.glob(os.path.join(ROOT, "**/*.html"), recursive=True):
        t = open(f, errors="ignore").read()
        vers.update(re.findall(r"pf-theme\.css\?v=([A-Za-z0-9_-]+)", t))
    if len(vers) != 1:
        fails.append(f"pf-theme.css cache versions not uniform: {sorted(vers)}")
    # Visual-audio alignment lock (15 Dec 2026): runtime must hide
    # never-mentioned field rows and highlight only the sentence
    # being spoken; beat highlights must stay transcript-derived.
    js = open(os.path.join(ROOT, "assets/studio.js"), errors="ignore").read()
    for needle in ("function studioAlignApply", "function studioAlignMention",
                   "studioAlignApply(sampleId, t)", "pfSyncCard(sampleId, t)", "pf-sync-points", "pf-point-current"):
        if needle not in js:
            fails.append(f"assets/studio.js: alignment lock missing: {needle}")
    if "scrollTop = Math.max" in js:
        fails.append("assets/studio.js: inner player auto-scroll returned")
    for _css in ("assets/pf-theme.css","assets/studio.css"):
        if "overflow-y:auto!important;overflow-x:hidden!important;padding-bottom:84px" in open(os.path.join(ROOT,_css)).read().split("NO-SCROLL SYNC LOCK v3")[-1]:
            fails.append(f"{_css}: inner scroll after v3 lock")
    import subprocess
    r = subprocess.run([sys.executable,
                        os.path.join(ROOT, "scripts/fix_visual_alignment.py"),
                        "--check"], capture_output=True, text=True)
    if r.returncode != 0:
        fails.append("beat highlights not transcript-derived: " +
                     (r.stdout + r.stderr).strip()[:200])
    # In this module panel removed from every page (owner rule).
    panel = []
    for f in glob.glob(os.path.join(ROOT, "**/*.html"), recursive=True):
        if 'class="course-rail' in open(f, errors="ignore").read():
            panel.append(os.path.relpath(f, ROOT))
    if panel:
        fails.append(f"In this module panel still in {len(panel)} pages e.g. {panel[:3]}")
    bundles = open(os.path.join(ROOT, "assets/bundles.js"), errors="ignore").read()
    # Sign-out lock (owner rule 15 Dec 2026): sign-out always
    # refreshes the current page and restores signed-out privileges
    # only. Session + entitlement caches cleared, unconditional
    # reload, bundles never trusts owned/admin cache signed out.
    auth = open(os.path.join(ROOT, "assets/auth.js"), errors="ignore").read()
    for needle in ("localStorage.removeItem('pa-owned-cache-v1')",
                   "localStorage.removeItem('pa-owned-learning paths-v1')",
                   "localStorage.removeItem('pa-owner-preview-v1')",
                   "sessionStorage.removeItem(skeys[n])"):
        if needle not in auth:
            fails.append(f"assets/auth.js: sign-out cache clear missing: {needle}")
    fin = re.search(r"function paAuthSignOut\(\)\{(.*?)\n\}", auth, re.S)
    if not fin or "window.location.reload();" not in fin.group(1):
        fails.append("assets/auth.js: sign-out must reload the current page")
    elif re.search(r"if\([^)]*\)\s*\{?\s*window\.location\.reload", fin.group(1)):
        fails.append("assets/auth.js: sign-out reload must be unconditional, every page")
    for needle in ("function paOwnedCache()",
                   "if(!paSignedInStored()) return null;",
                   "if(paSignedInStored()) paOwned().forEach"):
        if needle not in bundles:
            fails.append(f"assets/bundles.js: signed-out privilege lock missing: {needle}")
    if bundles.count("localStorage.getItem('pa-owned-cache-v1')") != 1:
        fails.append("assets/bundles.js: owned cache read outside paOwnedCache() signed-in check")
    if "Hide side panel while playing" in bundles:
        fails.append("assets/bundles.js: hide-side-panel option returned")
    # Pricing visibility lock (owner rule 16 Dec 2026): nothing
    # invisible in homepage pricing panels; one main Buy per panel
    # at the bottom; individual smaller-course Buy buttons stay.
    home = open(os.path.join(ROOT, "index.html"), errors="ignore").read()
    for needle in ("PRICING COURSERA STANDARD + VISIBILITY LOCK",
                   "#pth-home2 .pth-grid>.pth-card{box-sizing:border-box!important;display:flex!important;flex-direction:column!important;height:auto!important",
                   "background:#ffffff!important;border:1px solid #d9dee3!important",
                   "background:#0056d2!important;color:#ffffff!important",
                   ".pth-included-panels{clear:both!important;margin:18px 0 24px!important;position:relative!important;z-index:0!important}",
                   ".pth-included-panel{box-sizing:border-box!important;clear:both!important;margin-top:0!important;scroll-margin-top:96px!important;background:#ffffff!important;color:#1f1f1f!important",
                   ".pth-included-panel .pf-small-buy a{background:#ffffff!important;color:#0056d2!important;border:1px solid #0056d2!important",
                   "html.pa-buyer .pth-details-toggle,html.pa-buyer .pth-included-panels{display:none!important}",
                   "html.pf-dark #pth-home2 .pth-grid>.pth-card,html.pf-dark .pth-included-panel{background:#1c2733!important"):
        if needle not in home:
            fails.append(f"index.html: pricing visibility lock missing: {needle[:80]}")
    _pb = home[home.index("PRICING COURSERA STANDARD"):home.index("</style>", home.index("PRICING COURSERA STANDARD"))]
    for _neon in ("#f5c542", "#22d3ee", "#ffe08a", "#ffd970", "#fca5a5", "height:100%"):
        if _neon in _pb:
            fails.append(f"index.html: neon/overlap pricing style returned: {_neon}")
    for label in ("Buy Integrated Course", "Buy Career Vault", "Buy All-in-One"):
        if home.count(label) != 1:
            fails.append(f"index.html: exactly one main {label} required, found {home.count(label)}")
    if home.count(">Buy</a>") != 20:
        fails.append(f"index.html: 20 smaller-course Buy buttons required, found {home.count('>Buy</a>')}")
    # Certificate highlight lock (16 Dec 2026): certificates must
    # stay prominent in Integrated/All-in-One cards and panels
    # and in the course/test area, readable light and dark.
    for needle in ("CERTIFICATE HIGHLIGHT LOCK",
                   ".pf-cert-strip{display:flex!important",
                   "background:#e8f1fc!important;border:1px solid #b9d2f2!important;border-left:4px solid #0056d2!important",
                   "html.pf-dark .pf-cert-strip{background:#243a52!important",
                   "Verifiable certificate included",
                   "3 Certification Assessments",
                   "30 questions",
                   "60 minutes",
                   "pass 24",
                   "Certificates are included with this access",
                   "No separate certificate charge",
                   "Earn a verifiable certificate, included with Integrated and All-in-One"):
        if needle not in home:
            fails.append(f"index.html: certificate highlight lock missing: {needle[:80]}")
    if home.count('class="pf-cert-strip"') != 5:
        fails.append(f"index.html: 5 certificate strips required, found {home.count(chr(34)+'pf-cert-strip'+chr(34))}")
    # Learner corner contrast lock (16 Dec 2026): Resume/Path/
    # Progress labels dark navy on light box, never white-on-light.
    drawer = open(os.path.join(ROOT, "assets/pf-drawer.js"), errors="ignore").read()
    for needle in ("LEARNER CORNER CONTRAST LOCK",
                   "#pfDrawer .pf-learner-corner a span{color:#0B1B35!important",
                   "#pfDrawer .pf-learner-corner .pf-learner-count{font-size:11px;font-weight:600;color:#334155!important}",
                   "html.pf-dark #pfDrawer .pf-learner-corner a,html.pf-dark #pfDrawer .pf-learner-corner a span{color:#EEF3FB!important}"):
        if needle not in drawer:
            fails.append(f"assets/pf-drawer.js: learner corner contrast lock missing: {needle[:80]}")
    # Mobile readability final lock (16 Dec 2026): pf-theme.css is
    # the LAST layer; its ID-scoped lock beats blanket navy :is()
    # rules that made white card/panel text near-invisible. Rendered
    # proof: scripts/check_mobile_readability.cjs (mobile, light+dark).
    theme = open(os.path.join(ROOT, "assets/pf-theme.css"), errors="ignore").read()
    for needle in ("MOBILE READABILITY FINAL LOCK",
                   "html body #pth-home2 .pth-grid>.pth-card :is(h3,p,li,span,b,strong,small,div){color:#243a52!important",
                   "html body #pth-home2 .pth-included-panel :is(p,span,b,strong,small,div,li,a){color:#243a52!important",
                   "html body #pth-home2 .pf-cert-strip a[href]{color:#0056d2!important}",
                   "html.pf-dark body #pth-home2 .pth-included-panel :is(p,span,b,strong,small,div,li,a){color:#dbe7f5!important}"):
        if needle not in theme:
            fails.append(f"assets/pf-theme.css: mobile readability lock missing: {needle[:80]}")
    if theme.rfind("MOBILE READABILITY") < theme.rfind(".pth-home2,.pth-home2 p"):
        fails.append("assets/pf-theme.css: readability lock must stay after blanket navy rules")
    headers = open(os.path.join(ROOT, "_headers"), errors="ignore").read()
    if "/assets/pf-theme.css" not in headers or "must-revalidate" not in headers:
        fails.append("_headers: pf-theme.css must revalidate, stale CSS hid contrast fixes")
    if not os.path.exists(os.path.join(ROOT, "scripts/check_mobile_readability.cjs")):
        fails.append("scripts/check_mobile_readability.cjs missing: rendered mobile audit required")
    # SAMPLE CERTIFICATE LOCK (16 Dec 2026): sample certificate
    # with diagonal SAMPLE, master-tests prominent + homepage compact.
    master = open(os.path.join(ROOT, "master-tests.html"), errors="ignore").read()
    for needle in ("SAMPLE CERTIFICATE LOCK", "assets/sample-certificate.png",
                   "Sample Payments Training Hub Certificate of Achievement"):
        if needle not in master or needle not in home:
            fails.append(f"sample certificate lock missing: {needle[:60]}")
    if "accredited qualification" in master:
        fails.append("master-tests.html: accredited qualification question must stay removed")
    if not os.path.exists(os.path.join(ROOT, "assets/sample-certificate.png")):
        fails.append("assets/sample-certificate.png missing")
    # ALL-IN-ONE CERTIFICATE POPUP LOCK (16 Dec 2026)
    auth = open(os.path.join(ROOT, "assets/auth.js"), errors="ignore").read()
    for needle in ("CERTIFICATE INCLUDED", "Verifiable certificate included",
                   "money('800','10')", "money('2,500','30.00')",
                   "money('3,799','45.99')", "all-in-one-from-vault",
                   "Maybe later", "3*864e5", "pthAllInOnePopupAt:"):
        if needle not in auth:
            fails.append(f"assets/auth.js: AIO certificate popup lock missing: {needle}")
    # UX TIPS LOCK (16 Dec 2026)
    enhance = open(os.path.join(ROOT, "assets/pf-enhance.js"), errors="ignore").read()
    for needle in ("UX TIPS LOCK", "pf-pulse", "pf-expand", "pf-icon-swap",
                   "pf-dialog-open", "min-height:44px", "pf-skeleton",
                   "prefers-reduced-motion"):
        if needle not in theme:
            fails.append(f"assets/pf-theme.css: UX tips lock missing: {needle}")
    for needle in ("UX TIPS", "pf-pulse", "pf-icon-swap", "pf-dialog-open",
                   "Show more choices", "aria-busy"):
        if needle not in enhance:
            fails.append(f"assets/pf-enhance.js: UX tips lock missing: {needle}")
    # CUMULATIVE POINTERS LOCK (16 Dec 2026)
    studio_css = open(os.path.join(ROOT, "assets/studio.css"), errors="ignore").read()
    for name, css in (("assets/studio.css", studio_css), ("assets/pf-theme.css", theme)):
        if "CUMULATIVE POINTERS LOCK" not in css or "tr[data-beat].beat-past" not in css:
            fails.append(f"{name}: cumulative pointers lock missing")
        if "tr[data-beat]:not(.beat-current):not(.field-active){display:none" in css:
            fails.append(f"{name}: scene-replacement rule deleting previous pointers is back")
    for name, css in (("assets/studio.css", studio_css), ("assets/pf-theme.css", theme)):
        for needle in ("PLAYER UNIVERSAL MOBILE LOCK v2", "max-height:56.25vw!important",
                       "contain:layout paint!important", ".ctrl-step"):
            if needle not in css:
                fails.append(f"{name}: universal mobile player lock v2 missing {needle}")
    # PLAYER FULLSCREEN LOCK v4: JS fallback + headers + render test
    studio_js = open(os.path.join(ROOT, "assets/studio.js"), errors="ignore").read()
    for needle in ("PLAYER FULLSCREEN LOCK v4", "pf-pseudo-fullscreen",
                   "webkitRequestFullscreen", "pfPlayerPseudoFullscreen",
                   "orientation.lock"):
        if needle not in studio_js:
            fails.append(f"assets/studio.js: fullscreen lock v4 missing {needle}")
    headers = open(os.path.join(ROOT, "_headers"), errors="ignore").read()
    if "/assets/studio.js" not in headers:
        fails.append("_headers: studio.js must-revalidate missing")
    # PLAYER 16:9 LOCK render guard must exist and test overlap/aspect
    render_guard = os.path.join(ROOT, "scripts/check_player_render.cjs")
    if not os.path.exists(render_guard):
        fails.append("scripts/check_player_render.cjs missing")
    else:
        rg = open(render_guard, errors="ignore").read()
        for needle in ("16/9","playerbar","overlap","aspect","fullscreen","pf-pseudo-fullscreen","seek"):
            if needle not in rg:
                fails.append(f"check_player_render.cjs missing {needle}")
    # PLAYER SEEK LOCK v7: blob seek in JS + render test must scrub
    for needle in ("PLAYER SEEK LOCK v7", "seekSwapWanted", "studioStartBlobFetch"):
        if needle not in studio_js:
            fails.append(f"assets/studio.js: seek lock v7 missing {needle}")
    if "Blob fetch/swap disabled" in studio_js:
        fails.append("assets/studio.js: blob seek disabled again (seek resets to 0)")
    # PLAYER UDEMY LOCK v10: JS shell + overlay menu must exist
    for needle in ("PLAYER UDEMY LOCK v10","pf-udemy-dots","pf-udemy-menu","Course content","ensureSlide"):
        if needle not in studio_js:
            fails.append(f"assets/studio.js: udemy player lock v10 missing {needle}")
    # FREE COPY LOCK (16 Dec 2026): only v18 free lessons free.
    # No "Lesson 1 included/free", no first-lesson-free copy anywhere.
    _banned = ("Lesson 1 included", "Lesson 1 free",
               "first lesson of every module is free",
               "first lesson free")
    for _dp, _dn, _fn in os.walk(ROOT):
        _dn[:] = [d for d in _dn if d not in (".git", "audio-voice", "pyodide")]
        for _f in _fn:
            if not _f.endswith((".html", ".js")): continue
            if _f in ("situations-data.js", "learner-data.js"): continue
            _t = open(os.path.join(_dp, _f), errors="ignore").read()
            for _b in _banned:
                if _b.lower() in _t.lower() and "check_player_table_guard" not in _f:
                    # bundles.js historical gating comment is not user copy
                    if _f == "bundles.js" and _b.startswith("first lesson"): continue
                    fails.append(f"FREE COPY LOCK: '{_b}' in {os.path.relpath(os.path.join(_dp,_f), ROOT)}")
    if fails:
        print("FAIL player/table guard:")
        for f in fails:
            print(" -", f)
        return 1
    print(f"PASS player/table guard: {len(LOCKED)} locked rules in both CSS layers, "
          f"locked block is file tail, cache version {sorted(vers)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
