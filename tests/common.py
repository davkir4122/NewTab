import asyncio, json, shutil
from playwright.async_api import async_playwright

import os
from urllib.parse import urlparse
def _proxy():
    u = os.environ.get('HTTPS_PROXY') or os.environ.get('https_proxy')
    if not u: return None
    q = urlparse(u)
    from urllib.parse import unquote
    return {'server': f'{q.scheme}://{q.hostname}:{q.port}', 'username': unquote(q.username or ''), 'password': unquote(q.password or ''), 'bypass': '127.0.0.1,localhost'}

async def launch(p, ext, prof, keep=False):
    if not keep: shutil.rmtree(prof, ignore_errors=True)
    ctx = await p.chromium.launch_persistent_context(prof, channel='chromium', headless=True, proxy=_proxy(), ignore_https_errors=True,
        viewport={'width': 1440, 'height': 900}, timezone_id='Africa/Nairobi', locale='en-GB',
        args=[f'--disable-extensions-except={ext}', f'--load-extension={ext}', '--autoplay-policy=no-user-gesture-required'])
    sw = ctx.service_workers[0] if ctx.service_workers else await ctx.wait_for_event('serviceworker', timeout=20000)
    eid = sw.url.split('/')[2]
    return ctx, sw, eid

def watch(pg, bucket):
    pg.on('console', lambda m: bucket.append(f'{m.type}: {m.text}') if m.type in ('error', 'warning') else None)
    pg.on('pageerror', lambda e: bucket.append(f'pageerror: {e}'))

async def ext_info(ctx, eid):
    pg = await ctx.new_page()
    await pg.goto('chrome://extensions/')
    await pg.wait_for_timeout(800)
    info = await pg.evaluate(f"new Promise(r=>chrome.developerPrivate.getExtensionInfo('{eid}', i=>r(JSON.stringify({{warnings:i.installWarnings, manifestErrors:(i.manifestErrors||[]).map(e=>e.message), runtimeErrors:(i.runtimeErrors||[]).map(e=>e.message+' @'+e.source), perms:i.permissions}}))))")
    await pg.close()
    return json.loads(info)
