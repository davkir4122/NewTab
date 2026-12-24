# Focus: the background alarm ends a 1-minute focus block by itself (tab closed) and lifts the blocker.
import os
import asyncio, sys, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
async def main():
    async with async_playwright() as p:
        ctx, sw, eid = await launch(p, '/tmp/rt-pro', '/tmp/pw-alarm')
        pg = await ctx.new_page()
        await pg.goto(f'chrome-extension://{eid}/newtab.html'); await pg.wait_for_timeout(1500)
        await pg.evaluate("chrome.storage.local.set({'focus:prefs':{workMin:1,breakMin:5,block:true,sites:['example.com']}})")
        r = await pg.evaluate("chrome.runtime.sendMessage({type:'focus',cmd:'start'})")
        print('started', r['phase'], 'rules', await sw.evaluate("chrome.declarativeNetRequest.getDynamicRules().then(r=>r.length)"))
        await pg.close()  # no new tab open: the worker does it alone
        await asyncio.sleep(68)
        st = await sw.evaluate("chrome.storage.local.get('focus:state').then(s=>s['focus:state'])")
        print('after 68s phase', st['phase'], 'round', st.get('round'), 'rules', await sw.evaluate("chrome.declarativeNetRequest.getDynamicRules().then(r=>r.length)"))
        await ctx.close()
asyncio.run(main())
