# Pro build (test bypass): Focus + site blocker, Daily goals, Study sounds.
import os
import asyncio, sys, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
SHOTS = os.environ.get('SHOTS', '/tmp/rt-shots')
R = {}
async def add_widget(pg, name):
    await pg.click('#addBtn'); await pg.wait_for_timeout(350)
    await pg.click('#addTabs [data-tab="widgets"]'); await pg.wait_for_timeout(250)
    await pg.click(f'#widgetCards .widget-card:has(.wc-name:text-is("{name}"))'); await pg.wait_for_timeout(900)
async def try_nav(ctx, url):
    t = await ctx.new_page()
    try:
        await t.goto(url, timeout=20000); res = 'loaded: ' + (await t.title())
    except Exception as e:
        res = 'error: ' + str(e).split('\n')[0][:90]
    await t.close(); return res
async def main():
    async with async_playwright() as p:
        ctx, sw, eid = await launch(p, '/tmp/rt-pro', '/tmp/pw-pro1')
        errs = []
        pg = await ctx.new_page(); watch(pg, errs)
        await pg.goto(f'chrome-extension://{eid}/newtab.html'); await pg.wait_for_timeout(2000)
        R['pro_badges_on'] = None
        # ---- Focus ----
        await pg.evaluate("chrome.storage.local.set({'focus:prefs':{workMin:25,breakMin:5,block:true,sites:['example.com','youtube.com']}})")
        await add_widget(pg, 'Focus')
        R['focus_idle'] = await pg.text_content('.widget.type-focus .fx-time')
        R['example_before'] = await try_nav(ctx, 'https://example.com/')
        await pg.click('.widget.type-focus .fx-go'); await pg.wait_for_timeout(1500)
        R['focus_state'] = await pg.evaluate("chrome.storage.local.get('focus:state').then(s=>s['focus:state'].phase)")
        R['focus_phase_label'] = await pg.text_content('.widget.type-focus .fx-phase')
        R['dnr_during_focus'] = await sw.evaluate("chrome.declarativeNetRequest.getDynamicRules().then(r=>r.map(x=>x.condition.requestDomains))")
        R['alarm'] = await sw.evaluate("chrome.alarms.getAll().then(a=>a.map(x=>x.name))")
        R['example_during_focus'] = await try_nav(ctx, 'https://example.com/')
        R['sub_during_focus'] = await try_nav(ctx, 'https://www.example.com/')
        await pg.bring_to_front()
        await pg.screenshot(path=f'{SHOTS}/10-pro-focus-running.png')
        await pg.click('.widget.type-focus .fx-go'); await pg.wait_for_timeout(800)  # pause
        R['paused_label'] = await pg.text_content('.widget.type-focus .fx-phase')
        R['dnr_paused'] = await sw.evaluate("chrome.declarativeNetRequest.getDynamicRules().then(r=>r.length)")
        await pg.click('.widget.type-focus .fx-go'); await pg.wait_for_timeout(800)  # resume
        R['dnr_resumed'] = await sw.evaluate("chrome.declarativeNetRequest.getDynamicRules().then(r=>r.length)")
        await pg.click('.widget.type-focus .fx-skip'); await pg.wait_for_timeout(1000)  # -> break
        R['after_skip'] = await pg.text_content('.widget.type-focus .fx-phase')
        R['dnr_in_break'] = await sw.evaluate("chrome.declarativeNetRequest.getDynamicRules().then(r=>r.length)")
        R['example_in_break'] = await try_nav(ctx, 'https://example.com/')
        await pg.bring_to_front()
        await pg.screenshot(path=f'{SHOTS}/11-pro-focus-break.png')
        await pg.click('.widget.type-focus .fx-stop'); await pg.wait_for_timeout(800)
        R['after_stop'] = await pg.text_content('.widget.type-focus .fx-phase')
        R['dnr_after_stop'] = await sw.evaluate("chrome.declarativeNetRequest.getDynamicRules().then(r=>r.length)")
        # block list editing in Settings -> Focus
        await pg.click('#settingsBtn'); await pg.wait_for_timeout(400)
        await pg.click('.s-section[data-id="focus"] .s-head'); await pg.wait_for_timeout(400)
        await pg.fill('.s-section[data-id="focus"] .site-list', 'https://www.Reddit.com/r/all\nnews.ycombinator.com, example.com\nnot a site')
        await pg.click('.s-section[data-id="focus"] .site-save'); await pg.wait_for_timeout(600)
        R['saved_sites'] = await pg.evaluate("chrome.storage.local.get('focus:prefs').then(s=>s['focus:prefs'].sites)")
        R['focus_summary'] = await pg.text_content('.s-section[data-id="focus"] .s-head-sum')
        await pg.screenshot(path=f'{SHOTS}/12-pro-settings-focus.png')
        await pg.click('#settingsClose'); await pg.wait_for_timeout(400)
        # ---- Daily goals ----
        await add_widget(pg, 'Daily goals')
        for t in ['Read chapter 4', 'Revise pharmacology', 'Practice ECG']:
            await pg.fill('.widget.type-goals .gl-add input', t); await pg.press('.widget.type-goals .gl-add input', 'Enter'); await pg.wait_for_timeout(150)
        R['goal_items'] = await pg.locator('.widget.type-goals .gl-item').count()
        for i in range(3):
            await pg.locator('.widget.type-goals .gl-item:not(.done) .gl-check').first.click(); await pg.wait_for_timeout(200)
        R['goal_text'] = await pg.text_content('.widget.type-goals .gl-goal')
        R['streak_text'] = await pg.text_content('.widget.type-goals .gl-streak span')
        # yesterday also met -> 2-day streak after reload
        await pg.evaluate("""chrome.storage.local.get('state').then(s=>{const st=s.state;const p=st.profiles.find(x=>x.id===st.activeProfile);const w=p.widgets.find(x=>x.type==='goals');const d=new Date();d.setDate(d.getDate()-1);const k=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');w.data.log[k]=4;return chrome.storage.local.set({state:st});})""")
        await pg.reload(); await pg.wait_for_timeout(2000)
        R['streak_after_reload'] = await pg.text_content('.widget.type-goals .gl-streak span')
        await pg.locator('.widget.type-goals .gl-item.done .gl-check').first.click(); await pg.wait_for_timeout(300)
        R['after_untick'] = await pg.text_content('.widget.type-goals .gl-goal')
        R['streak_after_untick'] = await pg.text_content('.widget.type-goals .gl-streak span')
        await pg.locator('.widget.type-goals .gl-item:not(.done) .gl-check').first.click(); await pg.wait_for_timeout(300)
        # ---- Study sounds ----
        await add_widget(pg, 'Study sounds')
        await pg.locator('.widget.type-sounds .sd-play').nth(0).click(); await pg.wait_for_timeout(2500)
        R['offscreen_open'] = await sw.evaluate("chrome.offscreen.hasDocument()")
        R['offscreen_status'] = await sw.evaluate("chrome.runtime.sendMessage({target:'offscreen',type:'status'})")
        await pg.locator('.widget.type-sounds .sd-play').nth(2).click(); await pg.wait_for_timeout(2000)
        R['offscreen_status_2'] = await sw.evaluate("chrome.runtime.sendMessage({target:'offscreen',type:'status'})")
        await pg.screenshot(path=f'{SHOTS}/13-pro-goals-sounds.png')
        # leave the new tab: sound keeps going
        await pg.goto('about:blank'); await pg.wait_for_timeout(1500)
        R['still_playing_after_leaving'] = await sw.evaluate("chrome.runtime.sendMessage({target:'offscreen',type:'status'})")
        await pg.goto(f'chrome-extension://{eid}/newtab.html'); await pg.wait_for_timeout(1800)
        R['widget_shows_on'] = await pg.locator('.widget.type-sounds .sd-row.on').count()
        await pg.locator('.widget.type-sounds .sd-row.on .sd-play').first.click(); await pg.wait_for_timeout(500)
        await pg.locator('.widget.type-sounds .sd-row.on .sd-play').first.click(); await pg.wait_for_timeout(3500)
        R['offscreen_after_stop'] = await sw.evaluate("chrome.offscreen.hasDocument()")
        # focus start with sound -> chime path ok
        R['console_errors'] = [e for e in errs if 'CORS policy' not in e and 'Failed to load resource' not in e]
        R['ext'] = (await ext_info(ctx, eid))['runtimeErrors']
        print(json.dumps(R, indent=1))
        await ctx.close()
asyncio.run(main())
