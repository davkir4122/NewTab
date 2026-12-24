import os
import asyncio, sys, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
SHOTS = os.environ.get('SHOTS', '/tmp/rt-shots')
async def main():
    async with async_playwright() as p:
        for ext in ['/tmp/rt-pro', '/tmp/rt-free']:
            ctx, sw, eid = await launch(p, ext, '/tmp/pw-hid')
            pg = await ctx.new_page()
            await pg.goto(f'chrome-extension://{eid}/newtab.html'); await pg.wait_for_timeout(1500)
            await pg.click('#settingsBtn'); await pg.click('#showAdvanced'); await pg.wait_for_timeout(300)
            out = {}
            for sec in ['focus', 'data']:
                await pg.click(f'.s-section[data-id="{sec}"] .s-head'); await pg.wait_for_timeout(300)
                out[sec] = await pg.locator(f'.s-section[data-id="{sec}"] .pro-unlock').evaluate_all('els=>els.filter(e=>e.offsetParent).length')
            await pg.screenshot(path=f'{SHOTS}/24-{ext.split("-")[-1]}-settings-advanced.png')
            print(ext, out)
            await ctx.close()
asyncio.run(main())
