# Free build: a licence saved (as activate() does after Gumroad says yes) unlocks Pro live, and "Remove key" locks it again.
import os
import asyncio, sys, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
R = {}
async def main():
    async with async_playwright() as p:
        ctx, sw, eid = await launch(p, '/tmp/rt-free', '/tmp/pw-unlock')
        errs = []
        pg = await ctx.new_page(); watch(pg, errs)
        await pg.goto(f'chrome-extension://{eid}/newtab.html'); await pg.wait_for_timeout(1500)
        await pg.evaluate("""chrome.storage.local.get('state').then(s=>{const st=s.state; st.profiles[0].widgets=[{id:'w_g',type:'goals',dock:'free',sz:2,size:'2x4',gx:0,gy:0,data:{title:'Today',items:[{id:'a',text:'kept task',done:false}],goal:3,log:{}}}]; return chrome.storage.local.set({state:st});})""")
        await pg.reload(); await pg.wait_for_timeout(1500)
        R['locked_before'] = await pg.locator('.widget.w-locked').count()
        await pg.click('#settingsBtn'); await pg.wait_for_timeout(300)
        await pg.click('.s-section[data-id="wallpaper"] .s-head'); await pg.wait_for_timeout(400)
        R['locked_walls_before'] = await pg.locator('#wallGrid .wi-locked').count()
        await sw.evaluate("chrome.storage.local.set({'pro:licence':{key:'TEST-KEY',ok:true,email:'dave@example.com',at:Date.now()}})")
        await pg.wait_for_timeout(1500)
        R['locked_walls_after'] = await pg.locator('#wallGrid .wi-locked').count()
        R['pro_summary_after'] = await pg.text_content('.s-section[data-id="pro"] .s-head-sum')
        R['widget_unlocked_with_data'] = await pg.locator('.widget.type-goals .gl-t').all_text_contents()
        await pg.click('.s-section[data-id="pro"] .s-head'); await pg.wait_for_timeout(300)
        await pg.click('#proBox button:text-is("Remove key from this computer")'); await pg.wait_for_timeout(300)
        await pg.click('dialog.ui-pop[open] .ui-ok'); await pg.wait_for_timeout(1200)
        R['relocked_widget'] = await pg.locator('.widget.w-locked').count()
        R['licence_removed'] = await pg.evaluate("chrome.storage.local.get('pro:licence').then(s=>!s['pro:licence'])")
        R['data_kept'] = await pg.evaluate("chrome.storage.local.get('state').then(s=>s.state.profiles[0].widgets[0].data.items.length)")
        R['console_errors'] = [e for e in errs if 'CORS policy' not in e and 'Failed to load resource' not in e]
        print(json.dumps(R, indent=1))
        await ctx.close()
asyncio.run(main())
