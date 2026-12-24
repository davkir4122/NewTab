# Pro build (test bypass): Tab workspaces, wallpaper packs + day/night, own photo, sync, export/import, separate tabs.
import asyncio, sys, json, threading, functools, http.server, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
SHOTS = os.environ.get('SHOTS', '/tmp/rt-shots')
R = {}
def serve():
    h = functools.partial(http.server.SimpleHTTPRequestHandler, directory='/tmp/wsx')
    http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8765), h)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv
async def add_widget(pg, name):
    await pg.click('#addBtn'); await pg.wait_for_timeout(350)
    await pg.click('#addTabs [data-tab="widgets"]'); await pg.wait_for_timeout(250)
    await pg.click(f'#widgetCards .widget-card:has(.wc-name:text-is("{name}"))'); await pg.wait_for_timeout(900)
STATE = "chrome.storage.local.get('state').then(s=>s.state)"
async def main():
    os.makedirs('/tmp/wsx', exist_ok=True)
    for n in 'abc': open(f'/tmp/wsx/{n}.html', 'w').write(f'<title>Study page {n}</title><h1>{n}</h1>')
    srv = serve()
    async with async_playwright() as p:
        ctx, sw, eid = await launch(p, '/tmp/rt-pro', '/tmp/pw-pro2')
        errs = []
        pg = await ctx.new_page(); watch(pg, errs)
        NT = f'chrome-extension://{eid}/newtab.html'
        await pg.goto(NT); await pg.wait_for_timeout(2000)
        # ---- Tab workspaces ----
        tabs = []
        for n in 'abc':
            t = await ctx.new_page(); await t.goto(f'http://127.0.0.1:8765/{n}.html'); tabs.append(t)
        await pg.bring_to_front()
        await add_widget(pg, 'Tab workspaces')
        await pg.fill('.widget.type-workspaces .wsx-save input', 'Pharmacology')
        await pg.click('.widget.type-workspaces .wsx-save button'); await pg.wait_for_timeout(1200)
        ws = await pg.evaluate("chrome.storage.local.get('ws:list').then(s=>s['ws:list'])")
        R['ws_saved'] = [(w['name'], [t['url'] for t in w['tabs']]) for w in ws]
        R['ws_msg'] = await pg.text_content('.widget.type-workspaces .wsx-msg')
        await pg.screenshot(path=f'{SHOTS}/20-pro-workspaces.png')
        for t in tabs: await t.close()
        before = await sw.evaluate("chrome.windows.getAll().then(w=>w.length)")
        await pg.click('.widget.type-workspaces .wsx-open'); await pg.wait_for_timeout(2500)
        R['windows_before_after'] = [before, await sw.evaluate("chrome.windows.getAll().then(w=>w.length)")]
        R['reopened_urls'] = await sw.evaluate("chrome.tabs.query({}).then(t=>t.map(x=>x.url).filter(u=>u.startsWith('http://127')))")
        await pg.bring_to_front()
        R['ws_delete_dialog'] = None
        await pg.hover('.widget.type-workspaces .wsx-item'); await pg.click('.widget.type-workspaces .wsx-del'); await pg.wait_for_timeout(300)
        await pg.click('dialog.ui-pop[open] .ui-ok'); await pg.wait_for_timeout(500)
        R['ws_after_delete'] = await pg.evaluate("chrome.storage.local.get('ws:list').then(s=>s['ws:list'].length)")
        # ---- Wallpaper packs (unlocked) ----
        await pg.click('#settingsBtn'); await pg.wait_for_timeout(400)
        await pg.click('.s-section[data-id="wallpaper"] .s-head'); await pg.wait_for_timeout(500)
        R['locked_walls_pro'] = await pg.locator('#wallGrid .wall-item.wi-locked').count()
        await pg.click('#wallGrid .wall-item[title="Glen"]'); await pg.wait_for_timeout(1800)
        R['wall_after_glen'] = (await pg.evaluate(STATE))['profiles'][0]['wallpaper']
        # own photo (flat wallpaper)
        async with pg.expect_file_chooser() as fc:
            await pg.click('#wallGrid .wall-add')
        chooser = await fc.value
        await chooser.set_files('/tmp/rt-pro/assets/wallpaper-mist.jpg'); await pg.wait_for_timeout(2500)
        st = await pg.evaluate(STATE)
        R['own_photo_wallpaper'] = st['profiles'][0]['wallpaper']
        R['own_photo_in_grid'] = await pg.locator('#wallGrid .wall-item .wi-x').count()
        await pg.screenshot(path=f'{SHOTS}/21-pro-wallpapers-own-photo.png')
        # day/night
        hour = await pg.evaluate("new Date().getHours()")
        await pg.check('#dayNight .dn-on'); await pg.wait_for_timeout(300)
        await pg.select_option('#dayNight .dn-day', 'glen'); await pg.select_option('#dayNight .dn-night', 'mist')
        await pg.select_option('#dayNight .dn-ds', str((hour - 1) % 24)); await pg.select_option('#dayNight .dn-ns', str((hour + 2) % 24)); await pg.wait_for_timeout(1800)
        R['daynight_day'] = (await pg.evaluate(STATE))['profiles'][0]['wallpaper']
        await pg.select_option('#dayNight .dn-ns', str(hour)); await pg.wait_for_timeout(1800)
        R['daynight_night'] = (await pg.evaluate(STATE))['profiles'][0]['wallpaper']
        await pg.screenshot(path=f'{SHOTS}/22-pro-daynight.png')
        await pg.uncheck('#dayNight .dn-on'); await pg.wait_for_timeout(300)
        await pg.click('.s-section[data-id="wallpaper"] .s-head'); await pg.wait_for_timeout(300)
        # ---- Separate tabs (needs tabs permission; granted up front in the test copy) ----
        await pg.click('.s-section[data-id="modes"] .s-head'); await pg.wait_for_timeout(400)
        sep = pg.locator('.s-section[data-id="modes"] .s-row:has-text("Separate tabs") input.toggle')
        await sep.check(); await pg.wait_for_timeout(500)
        R['separate_tabs_on'] = (await pg.evaluate(STATE))['settings']['separateTabs']
        await pg.click('.s-section[data-id="modes"] .s-head')
        # ---- Sync + backup ----
        await pg.click('.s-section[data-id="data"] .s-head') if await pg.locator('.s-section[data-id="data"]').is_visible() else None
        if not await pg.locator('.s-section[data-id="data"]').is_visible():
            await pg.click('#showAdvanced'); await pg.wait_for_timeout(300); await pg.click('.s-section[data-id="data"] .s-head')
        await pg.wait_for_timeout(400)
        await pg.locator('.s-section[data-id="data"] .s-row:has-text("Sync settings") input.toggle').check(); await pg.wait_for_timeout(2500)
        meta = await sw.evaluate("chrome.storage.sync.get(null).then(s=>({meta:s['rt:sync:meta'], keys:Object.keys(s), bytes: JSON.stringify(s).length}))")
        R['sync_pushed'] = {'parts': meta['meta'] and meta['meta']['parts'], 'keys': meta['keys'], 'bytes': meta['bytes']}
        R['sync_hint'] = await pg.text_content('.s-section[data-id="data"] .s-head-sum')
        await pg.screenshot(path=f'{SHOTS}/23-pro-sync-backup.png')
        # another computer changes a setting -> this one picks it up
        await sw.evaluate("""(async()=>{const s=await chrome.storage.sync.get(null);const n=s['rt:sync:meta'].parts;let j='';for(let i=0;i<n;i++)j+=s['rt:sync:p'+i];const d=JSON.parse(j);d.settings.clock24=true;d.profiles[0].apps.push({id:'syncapp1',name:'Khan Academy',url:'https://www.khanacademy.org/'});const out=JSON.stringify(d);let h=2166136261;for(let i=0;i<out.length;i++){h^=out.charCodeAt(i);h=Math.imul(h,16777619);}const parts=Math.ceil(out.length/6000);const items={'rt:sync:meta':{at:Date.now(),device:'other-computer',parts,hash:(h>>>0).toString(36),level:0}};for(let i=0;i<parts;i++)items['rt:sync:p'+i]=out.slice(i*6000,(i+1)*6000);await chrome.storage.sync.set(items);})()""")
        await pg.wait_for_timeout(2500)
        st = await pg.evaluate(STATE)
        R['sync_pulled_clock24'] = st['settings']['clock24']
        R['sync_pulled_app'] = any(a['name'] == 'Khan Academy' for a in st['profiles'][0]['apps'])
        R['clock_now'] = await pg.text_content('#clock')
        # export -> import
        if not await pg.locator('.s-section[data-id="data"] .s-btnrow:has-text("Backup file")').is_visible():
            await pg.click('#settingsBtn'); await pg.wait_for_timeout(300)
            await pg.click('.s-section[data-id="data"] .s-head'); await pg.wait_for_timeout(300)
        async with pg.expect_download() as dl:
            await pg.click('.s-section[data-id="data"] button:text-is("Export")')
        d = await dl.value
        path = '/tmp/rt-backup.json'; await d.save_as(path)
        data = json.load(open(path))
        R['export_keys'] = sorted(k for k in data if not k.startswith('icon:'))
        R['export_has_licence'] = any(k.startswith('pro:') for k in data)
        await pg.evaluate("chrome.storage.local.set({'ws:list':[]})")
        async with pg.expect_file_chooser() as fc:
            await pg.click('.s-section[data-id="data"] label:has-text("Import")')
        ch = await fc.value
        await ch.set_files(path); await pg.wait_for_timeout(2500)
        R['import_restored_state'] = bool((await pg.evaluate(STATE))['profiles'])
        R['console_errors'] = [e for e in errs if 'CORS policy' not in e and 'Failed to load resource' not in e]
        R['ext_runtime_errors'] = (await ext_info(ctx, eid))['runtimeErrors']
        print(json.dumps(R, indent=1))
        await ctx.close()
    srv.shutdown()
asyncio.run(main())
