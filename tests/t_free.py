# Free (locked) build: free features work, every Pro feature is locked with an unlock button.
import os
import asyncio, sys, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
SHOTS = os.environ.get('SHOTS', '/tmp/rt-shots')
R = {}
async def main():
    async with async_playwright() as p:
        ctx, sw, eid = await launch(p, '/tmp/rt-free', '/tmp/pw-free')
        errs = []
        pg = await ctx.new_page(); watch(pg, errs)
        url = f'chrome-extension://{eid}/newtab.html'
        await pg.goto(url); await pg.wait_for_timeout(2500)
        await pg.screenshot(path=f'{SHOTS}/01-free-home.png')
        R['clock'] = await pg.text_content('#clock')
        # search works (free)
        await pg.click('#search input') if await pg.query_selector('#search input') else None
        # settings: Pro section locked
        await pg.click('#settingsBtn'); await pg.wait_for_timeout(500)
        await pg.click('.s-section[data-id="pro"] .s-head'); await pg.wait_for_timeout(400)
        R['pro_summary'] = await pg.text_content('.s-section[data-id="pro"] .s-head-sum')
        R['unlock_href'] = await pg.get_attribute('#proBox .pro-unlock', 'href')
        R['features_listed'] = await pg.locator('#proBox .pro-features li').count()
        await pg.screenshot(path=f'{SHOTS}/02-free-settings-pro.png')
        # bad licence key -> Gumroad's answer
        await pg.fill('#proBox .pro-key', 'NOT-A-REAL-KEY')
        await pg.click('#proBox .pro-row button'); await pg.wait_for_timeout(4000)
        R['bad_key_msg'] = await pg.text_content('#proBox .pro-msg')
        await pg.click('.s-section[data-id="pro"] .s-head')
        # wallpaper: Pro packs locked
        await pg.click('.s-section[data-id="wallpaper"] .s-head'); await pg.wait_for_timeout(600)
        R['locked_walls'] = await pg.locator('#wallGrid .wall-item.wi-locked').count()
        R['engine_state'] = await pg.text_content('#engineState')
        R['daynight_locked'] = await pg.locator('#dayNight .pro-unlock').count()
        await pg.screenshot(path=f'{SHOTS}/03-free-wallpapers-locked.png')
        await pg.click('#wallGrid .wall-item[title*="Glen"]'); await pg.wait_for_timeout(500)
        R['glen_dialog'] = await pg.text_content('dialog.ui-pop[open] h3') if await pg.query_selector('dialog.ui-pop[open]') else None
        R['glen_dialog_btn'] = await pg.text_content('dialog.ui-pop[open] .ui-ok') if await pg.query_selector('dialog.ui-pop[open]') else None
        await pg.screenshot(path=f'{SHOTS}/04-free-unlock-dialog.png')
        await pg.click('dialog.ui-pop[open] .ui-cancel'); await pg.wait_for_timeout(300)
        R['wallpaper_after_cancel'] = await pg.evaluate("chrome.storage.local.get('state').then(s=>s.state.profiles.map(p=>p.wallpaper))")
        # focus + backup sections locked
        await pg.click('.s-section[data-id="focus"] .s-head'); await pg.wait_for_timeout(300)
        R['focus_locked'] = await pg.locator('.s-section[data-id="focus"] .pro-unlock').count()
        await pg.click('#settingsClose'); await pg.wait_for_timeout(500)
        # widgets: PRO badges, locked click shows dialog
        await pg.click('#addBtn'); await pg.wait_for_timeout(400)
        await pg.click('#addTabs [data-tab="widgets"]'); await pg.wait_for_timeout(300)
        R['pro_badges'] = await pg.locator('#widgetCards .wc-pro').count()
        await pg.screenshot(path=f'{SHOTS}/05-free-widgets-pro-badges.png')
        await pg.click('#widgetCards .widget-card:has(.wc-name:text-is("Focus"))'); await pg.wait_for_timeout(400)
        R['focus_card_dialog'] = bool(await pg.query_selector('dialog.ui-pop[open]'))
        await pg.click('dialog.ui-pop[open] .ui-cancel'); await pg.wait_for_timeout(200)
        await pg.keyboard.press('Escape')
        # free widget still adds (To-do)
        await pg.click('#addBtn'); await pg.wait_for_timeout(300)
        await pg.click('#addTabs [data-tab="widgets"]'); await pg.wait_for_timeout(200)
        await pg.click('#widgetCards .widget-card:has(.wc-name:text-is("To-do"))'); await pg.wait_for_timeout(800)
        R['todo_added'] = await pg.locator('.widget.type-todo').count()
        # a Pro widget in saved data (e.g. after the key was removed) shows a locked card
        await pg.evaluate("""chrome.storage.local.get('state').then(s=>{const st=s.state; const p=st.profiles.find(x=>x.id===st.activeProfile); p.widgets.push({id:'w_lock1',type:'focus',dock:'free',sz:2,size:'2x2',gx:0,gy:0,data:{}}); return chrome.storage.local.set({state:st});})""")
        await pg.reload(); await pg.wait_for_timeout(2500)
        R['locked_widget_cards'] = await pg.locator('.widget.w-locked .pro-unlock').count()
        await pg.screenshot(path=f'{SHOTS}/06-free-locked-widget.png')
        # engine page refuses without Pro
        e2 = await ctx.new_page(); watch(e2, [])
        await e2.goto(f'chrome-extension://{eid}/engine.html'); await e2.wait_for_timeout(1500)
        R['engine_page_locked'] = 'comes with Pro' in (await e2.text_content('body'))
        await e2.close()
        # DNR: no blocking rules in the free build
        R['dnr_rules'] = await sw.evaluate("chrome.declarativeNetRequest.getDynamicRules().then(r=>r.length)")
        R['console_errors'] = [e for e in errs if 'CORS policy' not in e and 'Failed to load resource' not in e]
        R['cors_errors_icon_lookup'] = len([e for e in errs if 'CORS policy' in e])
        R['ext'] = await ext_info(ctx, eid)
        print(json.dumps(R, indent=1))
        await ctx.close()
asyncio.run(main())
