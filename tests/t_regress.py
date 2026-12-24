# Free features + widget menus + separate tabs + Gmail access prompt.
import os
import asyncio, sys, json, threading, functools, http.server
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
SHOTS = os.environ.get('SHOTS', '/tmp/rt-shots')
R = {}
async def add_widget(pg, name):
    await pg.click('#addBtn'); await pg.wait_for_timeout(350)
    await pg.click('#addTabs [data-tab="widgets"]'); await pg.wait_for_timeout(250)
    await pg.click(f'#widgetCards .widget-card:has(.wc-name:text-is("{name}"))'); await pg.wait_for_timeout(900)
async def main():
    os.makedirs('/tmp/wsx', exist_ok=True)
    for n in 'abc': open(f'/tmp/wsx/{n}.html', 'w').write(f'<title>Study page {n}</title><h1>{n}</h1>')
    h = functools.partial(http.server.SimpleHTTPRequestHandler, directory='/tmp/wsx')
    http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8766), h); threading.Thread(target=srv.serve_forever, daemon=True).start()
    async with async_playwright() as p:
        ctx, sw, eid = await launch(p, '/tmp/rt-pro', '/tmp/pw-reg')
        errs = []
        pg = await ctx.new_page(); watch(pg, errs)
        await pg.goto(f'chrome-extension://{eid}/newtab.html'); await pg.wait_for_timeout(2000)
        # weather (free): city search
        await pg.click('#settingsBtn'); await pg.wait_for_timeout(300)
        await pg.click('.s-section[data-id="weather"] .s-head'); await pg.wait_for_timeout(300)
        await pg.locator('.s-section[data-id="weather"] .s-row:has-text("Show weather") input.toggle').check()
        await pg.fill('#citySearch', 'Nakuru'); await pg.click('#citySearchBtn'); await pg.wait_for_timeout(4000)
        await pg.locator('#cityResults button').first.click(); await pg.wait_for_timeout(5000)
        R['weather_shown'] = await pg.evaluate("!document.querySelector('#weather').hidden && document.querySelector('#wxTemp').textContent")
        await pg.click('#settingsClose'); await pg.wait_for_timeout(400)
        # search (free): typing shows results/hints
        await pg.click('#search'); await pg.keyboard.type('spot'); await pg.wait_for_timeout(600)
        R['search_app_hit'] = await pg.evaluate("document.querySelector('#search').textContent.includes('Spotify')")
        await pg.keyboard.press('Escape')
        # notes (free)
        await pg.evaluate("location.hash='#notes'"); await pg.wait_for_timeout(1000)
        R['notes_open'] = await pg.evaluate("!!document.querySelector('.notes-overlay:not([hidden]), .notes:not([hidden]), [class*=notes][open]')")
        await pg.screenshot(path=f'{SHOTS}/40-free-notes.png')
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(500)
        await pg.goto(f'chrome-extension://{eid}/newtab.html'); await pg.wait_for_timeout(1500)
        # Gmail accounts: asks for access instead of failing
        await add_widget(pg, 'Gmail accounts')
        R['gmail_allow_button'] = await pg.locator('.widget.type-gaccounts .gm-allow:not([hidden])').count()
        # Pro widget settings menus open
        menus = {}
        for name, t in [('Focus', 'focus'), ('Daily goals', 'goals'), ('Tab workspaces', 'workspaces'), ('Study sounds', 'sounds')]:
            await add_widget(pg, name)
            await pg.click(f'.widget.type-{t}', button='right'); await pg.wait_for_timeout(300)
            await pg.click('.menu:not([hidden]) button[data-act="edit"]:visible'); await pg.wait_for_timeout(500)
            menus[t] = await pg.locator('.w-menu:not([hidden]) .s-row, .w-menu:not([hidden]) .w-menu-note').count()
            if t == 'focus':
                await pg.screenshot(path=f'{SHOTS}/41-pro-focus-widget-settings.png')
                await pg.locator('.w-menu:not([hidden]) .w-stepper button[aria-label="More"]').first.click(); await pg.wait_for_timeout(500)
                R['stepper_saved_workMin'] = await pg.evaluate("chrome.storage.local.get('focus:prefs').then(s=>s['focus:prefs']?.workMin)")
            await pg.keyboard.press('Escape'); await pg.wait_for_timeout(300)
        R['widget_menu_rows'] = menus
        await pg.screenshot(path=f'{SHOTS}/42-pro-all-widgets.png')
        # Separate tabs: switch to Work puts Chill's tabs away and back
        await pg.evaluate("chrome.storage.local.get('state').then(s=>{s.state.settings.separateTabs=true;return chrome.storage.local.set({state:s.state})})")
        await pg.reload(); await pg.wait_for_timeout(1500)
        for n in 'ab':
            t = await ctx.new_page(); await t.goto(f'http://127.0.0.1:8766/{n}.html')
        await pg.bring_to_front()
        await pg.click('#profiles button[data-mode="work"]'); await pg.wait_for_timeout(2500)
        R['tabs_in_work'] = await sw.evaluate("chrome.tabs.query({}).then(t=>t.map(x=>x.url).filter(u=>u.startsWith('http')))")
        await pg.click('#profiles button[data-mode="chill"]'); await pg.wait_for_timeout(2500)
        R['tabs_back_in_chill'] = await sw.evaluate("chrome.tabs.query({}).then(t=>t.map(x=>x.url).filter(u=>u.startsWith('http')))")
        R['console_errors'] = [e for e in errs if 'CORS policy' not in e and 'Failed to load resource' not in e]
        R['ext_runtime_errors'] = (await ext_info(ctx, eid))['runtimeErrors']
        print(json.dumps(R, indent=1))
        await ctx.close()
    srv.shutdown()
asyncio.run(main())
