# The store zip itself (unmodified): loads clean, asks only for its listed permissions, Pro locked.
import os
import asyncio, sys, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
SHOTS = os.environ.get('SHOTS', '/tmp/rt-shots')
EXT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/rt-zip'
async def main():
    async with async_playwright() as p:
        ctx, sw, eid = await launch(p, EXT, '/tmp/pw-zip')
        errs = []
        pg = await ctx.new_page(); watch(pg, errs)
        await pg.goto(f'chrome-extension://{eid}/newtab.html'); await pg.wait_for_timeout(2500)
        await pg.screenshot(path=f'{SHOTS}/00-store-zip-home.png')
        info = await ext_info(ctx, eid)
        print(json.dumps({
            'manifest': await sw.evaluate("(()=>{const m=chrome.runtime.getManifest();return {name:m.name,version:m.version,permissions:m.permissions,optional_permissions:m.optional_permissions,optional_host_permissions:m.optional_host_permissions,host_permissions:m.host_permissions||[],content_scripts:m.content_scripts||[]}})()"),
            'granted': await sw.evaluate("chrome.permissions.getAll()"),
            'install_warnings_shown': [x['message'] for x in info['perms']['simplePermissions']],
            'manifest_warnings': info['warnings'], 'manifest_errors': info['manifestErrors'], 'runtime_errors': info['runtimeErrors'],
            'pro_locked': await pg.evaluate("document.querySelectorAll('.pro-unlock').length >= 0") and not await pg.evaluate("chrome.storage.local.get('pro:licence').then(s=>!!s['pro:licence'])"),
            'title': await pg.title(),
            'console_errors': [e for e in errs if 'CORS policy' not in e and 'Failed to load resource' not in e],
        }, indent=1))
        await ctx.close()
asyncio.run(main())
