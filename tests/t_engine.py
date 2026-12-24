# 3D wallpaper: download the depth model, turn a photo into a cut-out wallpaper, use it on the new tab.
import os
import asyncio, sys, json, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
SHOTS = os.environ.get('SHOTS', '/tmp/rt-shots')
STEP = sys.argv[1]
async def poll(pg, expr, timeout):
    t = time.time()
    while time.time() - t < timeout / 1000:
        try:
            if await pg.evaluate(expr): return True
        except Exception: pass
        await asyncio.sleep(0.5)
    raise TimeoutError(expr)
async def main():
    async with async_playwright() as p:
        ctx, sw, eid = await launch(p, '/tmp/rt-pro', '/tmp/pw-engine', keep=(STEP != 'download'))
        errs = []
        pg = await ctx.new_page(); watch(pg, errs)
        if STEP == 'download':
            await pg.goto(f'chrome-extension://{eid}/newtab.html'); await pg.wait_for_timeout(1500)
            await pg.click('#settingsBtn'); await pg.wait_for_timeout(300)
            await pg.click('.s-section[data-id="wallpaper"] .s-head'); await pg.wait_for_timeout(500)
            await pg.click('.engine-dd summary'); await pg.wait_for_timeout(300)
            t0 = time.time()
            await pg.click('#engineActions button:text-is("Download")')
            await poll(pg, "document.querySelector('#engineState')?.textContent==='Installed'", 100000)
            print('model installed in', round(time.time() - t0), 's')
            await pg.screenshot(path=f'{SHOTS}/30-pro-engine-installed.png')
        else:
            await pg.goto(f'chrome-extension://{eid}/engine.html'); await pg.wait_for_timeout(1500)
            await pg.set_input_files('#fileInput', '/tmp/rt-pro/assets/wallpaper-glen.jpg')
            t0 = time.time()
            await poll(pg, "!document.querySelector('#editPanel')?.hidden && document.querySelector('#busy')?.hidden !== false", 105000)
            print('depth done in', round(time.time() - t0), 's')
            await pg.wait_for_timeout(800)
            await pg.screenshot(path=f'{SHOTS}/31-pro-engine-cutout.png')
            await pg.fill('#wpName', 'Glen 3D test')
            await pg.click('#saveBtn'); await pg.wait_for_timeout(2500)
            print('saved msg:', await pg.text_content('#savedMsg'))
            n = await pg.evaluate("new Promise(r=>{const q=indexedDB.open('bettertab');q.onsuccess=()=>{const t=q.result.transaction('wallpapers').objectStore('wallpapers').getAll();t.onsuccess=()=>r(t.result.map(w=>({name:w.name,fg:!!w.fg,kind:w.kind})))}})")
            print('wallpapers in store:', n)
            nt = await ctx.new_page(); watch(nt, errs)
            await nt.goto(f'chrome-extension://{eid}/newtab.html'); await nt.wait_for_timeout(2500)
            st = await nt.evaluate("chrome.storage.local.get('state').then(s=>s.state.profiles.map(p=>p.wallpaper))")
            fg = await nt.evaluate("(()=>{const f=document.querySelector('#wallFg');return {src:(f.src||'').slice(0,5), none:f.classList.contains('none')}})()")
            print('mode wallpapers:', st, 'foreground layer:', fg)
            await nt.screenshot(path=f'{SHOTS}/32-pro-3d-wallpaper-home.png')
        print('errors:', [e for e in errs if 'CORS policy' not in e and 'Failed to load resource' not in e][:8])
        await ctx.close()
asyncio.run(main())
