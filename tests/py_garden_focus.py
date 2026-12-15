"""v0.9.99: keyboard focus survives garden rebuilds (renderGarden replaces the map spots and the popover's buttons).

v0.9.98 measured, focus fell to <body>:
  - map: Enter on a ripe field spot harvests it, every spot is rebuilt
  - map: a spot is focused and another field ripens (quest step rebuild)
  - popover open on a growing field that ripens, Enter on Harvest: the row becomes a planting row
  - house popover, Enter on Upgrade with petals for one upgrade: the button becomes disabled
  - a save planting the selected empty field while a crop choice is focused (timer rebuild, v0.9.98 fix)
Rule: focus the same control after the rebuild (same spot / crop choice / Plant / Harvest / Upgrade) if it still
exists and is enabled; inside the popover otherwise Cancel (where focus starts when it opens), so a second Enter
cannot spend seeds or petals.

Real keyboard/mouse input; waits poll the game's own timer or state, never fixed sleeps.
"""
import json,os
from pathlib import Path
from playwright.sync_api import sync_playwright
from ui_pages import reveal
from test_paths import GAME_ROOT,ARTIFACTS,BROWSER_CHANNEL

FOCUS='''()=>{const a=document.activeElement,pop=document.getElementById('gardenContext'),row=a.closest?.('.gardenPlot');
 return {id:a.id,tag:a.tagName,kind:a.dataset?.kind??null,index:a.dataset?.index??null,crop:a.dataset?.crop??null,
  harvest:!!row&&a.matches('button.btn')&&!!row.querySelector('progress'),plant:a.classList.contains('gardenPlantSubmit'),
  inPopover:pop.contains(a),open:pop.matches(':popover-open'),visible:a.matches(':focus-visible')};}'''
IS_HARVEST="(a=>!!a.closest('.gardenPlot')&&a.matches('button.btn')&&!!a.closest('.gardenPlot').querySelector('progress'))(document.activeElement)"
OPEN='document.getElementById("gardenContext").matches(":popover-open")'
GROWING={'crop':0,'growth':0}
RIPE={'crop':0,'growth':1,'readyAt':0}

def ticks(p,n):
    s=p.evaluate('GARDEN_TIMER_SECOND');p.wait_for_function('([s,n])=>GARDEN_TIMER_SECOND>=s+n',arg=[s,n],timeout=30000)

def fresh(b,garden):
    c=b.new_context(viewport={'width':390,'height':844});c.set_offline(True)
    p=c.new_page();err=[];p.on('pageerror',lambda e:err.append(str(e)))
    c.new_cdp_session(p).send('Emulation.setCPUThrottlingRate',{'rate':int(os.getenv('GOO_UI_CPU','1'))})
    p.goto((Path(GAME_ROOT)/'index.html').as_uri());p.wait_for_function('typeof GARDEN_TIMER_SECOND==="number"')
    p.evaluate('g=>{GARDEN=cleanGarden(g);GARDEN_TAB="farm";setHubPage("garden")}',garden);ticks(p,1)
    return c,p,err

def spot(p,kind,i):
    return reveal(p,p.locator(f'.gardenSpot[data-kind="{kind}"][data-index="{i}"]'))

def tab_to(p,predicate,limit=8):
    for _ in range(limit):
        if p.evaluate(predicate):return True
        p.keyboard.press('Tab')
    return p.evaluate(predicate)

def open_by_keyboard(p,kind,i):
    spot(p,kind,i).focus();p.keyboard.press('Enter');p.wait_for_function(OPEN)
    assert p.evaluate('document.activeElement.id')=='gardenContextClose','popover must open with focus on Cancel'

def ripen(p,i):
    """Field i ripens while the page is open: the timer sees the quest step change and rebuilds."""
    p.evaluate('i=>{GARDEN.plots[i].readyAt=Date.now()-1}',i)
    p.wait_for_function('document.getElementById("gardenQuest").dataset.step==="harvest"',timeout=30000)

res={}
with sync_playwright() as pw:
    b=pw.chromium.launch(channel=BROWSER_CHANNEL)

    # 1. Map, keyboard: Enter on a ripe field harvests it from the map; focus stays on that field's spot.
    c,p,err=fresh(b,{'house':2,'seeds':3,'plots':[RIPE,GROWING,None]})
    spot(p,'plot',0).focus();p.keyboard.press('Enter');p.wait_for_function('GARDEN.plots[0]===null')
    r=p.evaluate(FOCUS);res['1_map_enter_harvest']=r
    assert (r['kind'],r['index'])==('plot','0') and not r['open'],r
    # 2. Map: house spot focused, another field ripens (quest step rebuild) -> still on the house spot.
    spot(p,'house',0).focus();ripen(p,1)
    r=p.evaluate(FOCUS);res['2_map_step_rebuild']=r
    assert (r['kind'],r['index'])==('house','0'),r
    assert not err,err;c.close()

    # 3. Popover, keyboard: open on a growing field, it ripens, Tab to Harvest, Enter.
    #    Harvested, popover stays open, focus on Cancel with a visible ring; a second Enter only closes it (no seed spent).
    c,p,err=fresh(b,{'house':2,'seeds':3,'plots':[GROWING,None,None]})
    open_by_keyboard(p,'plot',0);ripen(p,0)
    assert tab_to(p,IS_HARVEST),'Harvest not reachable by Tab'
    p.keyboard.press('Enter');p.wait_for_function('GARDEN.plots[0]===null')
    r=p.evaluate(FOCUS);r['seeds']=p.evaluate('GARDEN.seeds');res['3_popover_enter_harvest']=r
    assert r['open'] and r['id']=='gardenContextClose' and r['visible'],r
    p.keyboard.press('Enter');p.wait_for_function('!'+OPEN)
    r2={'seeds':p.evaluate('GARDEN.seeds'),'plot0':p.evaluate('GARDEN.plots[0]'),'focus':p.evaluate(FOCUS)};res['3_second_enter']=r2
    assert r2['seeds']==r['seeds'] and r2['plot0'] is None,r2
    assert not err,err;c.close()

    # 4. Popover, mouse: same flow with clicks. Focus also lands on Cancel, without a focus ring.
    c,p,err=fresh(b,{'house':2,'seeds':3,'plots':[GROWING,None,None]})
    spot(p,'plot',0).click();p.wait_for_function(OPEN);ripen(p,0)
    p.locator('#gardenPlots .gardenPlot').nth(0).locator('button.btn').click();p.wait_for_function('GARDEN.plots[0]===null')
    r=p.evaluate(FOCUS);res['4_popover_click_harvest']=r
    assert r['open'] and r['id']=='gardenContextClose' and not r['visible'],r
    assert not err,err;c.close()

    # 5. House popover: petals for exactly one upgrade -> Upgrade becomes disabled -> Cancel.
    c,p,err=fresh(b,{'house':0,'seeds':3,'petals':12,'plots':[None,None,None]})
    open_by_keyboard(p,'house',0)
    assert tab_to(p,'document.activeElement.id==="gardenUpgrade"'),'Upgrade not reachable by Tab'
    p.keyboard.press('Enter');p.wait_for_function('GARDEN.house===1')
    r=p.evaluate(FOCUS);r['upgrade_disabled']=p.evaluate('document.getElementById("gardenUpgrade").disabled');res['5_upgrade_last']=r
    assert r['open'] and r['id']=='gardenContextClose' and r['upgrade_disabled'],r
    assert not err,err;c.close()

    # 6. Petals for two upgrades: Upgrade stays enabled, focus stays on it, a second Enter upgrades again.
    c,p,err=fresh(b,{'house':0,'seeds':3,'petals':57,'plots':[None,None,None]})
    open_by_keyboard(p,'house',0)
    assert tab_to(p,'document.activeElement.id==="gardenUpgrade"')
    p.keyboard.press('Enter');p.wait_for_function('GARDEN.house===1')
    r=p.evaluate(FOCUS);res['6_upgrade_first']=r
    assert r['id']=='gardenUpgrade',r
    p.keyboard.press('Enter');p.wait_for_function('GARDEN.house===2')
    assert not err,err;c.close()

    # 7. A save plants the selected empty field while a crop choice is focused (timer rebuild) -> Cancel.
    c,p,err=fresh(b,{'house':2,'seeds':3,'plots':[None,{'crop':2,'growth':3},None]})
    open_by_keyboard(p,'plot',0)
    assert tab_to(p,'document.activeElement.dataset.crop==="1"')
    p.evaluate('applySaveObject({v:2,progress:9,coins:0,meta:{},garden:{seeds:2,house:2,plots:[{crop:1,growth:0},{crop:2,growth:3},null]}})')
    ticks(p,2)
    r=p.evaluate(FOCUS);res['7_save_plants_selected']=r
    assert r['open'] and r['id']=='gardenContextClose',r
    assert not err,err;c.close()

    # 8. Kept controls keep focus on the new element: Harvest (direct rebuild), crop choice (step rebuild).
    c,p,err=fresh(b,{'house':2,'seeds':3,'plots':[GROWING,None,None]})
    open_by_keyboard(p,'plot',0);ripen(p,0)
    assert tab_to(p,IS_HARVEST)
    p.evaluate('window.__old=document.activeElement;renderGarden()')
    r=p.evaluate(FOCUS);r['new_element']=p.evaluate('document.activeElement!==window.__old');res['8_harvest_kept']=r
    assert r['harvest'] and r['new_element'],r
    assert not err,err;c.close()
    c,p,err=fresh(b,{'house':2,'seeds':3,'plots':[None,GROWING,None]})
    open_by_keyboard(p,'plot',0)
    assert tab_to(p,'document.activeElement.dataset.crop==="2"')
    p.evaluate('window.__r=0;const r=renderGarden;window.renderGarden=function(){window.__r++;return r.apply(this,arguments)}')
    ripen(p,1)
    r=p.evaluate(FOCUS);r['renders']=p.evaluate('__r');res['8_crop_kept_on_step_change']=r
    assert r['renders']>=1 and r['crop']=='2' and r['open'],r
    # 9. Enter on Plant: the popover closes and focus returns to the field's spot (unchanged from v0.9.98).
    assert tab_to(p,'document.activeElement.classList.contains("gardenPlantSubmit")')
    p.keyboard.press('Enter');p.wait_for_function('!'+OPEN+'&&!!GARDEN.plots[0]')
    p.wait_for_function('document.activeElement!==document.body',timeout=5000)
    r=p.evaluate(FOCUS);res['9_enter_plant']=r
    assert (r['kind'],r['index'])==('plot','0') and not r['open'],r
    assert not err,err;c.close()

    # 10. Quest card button (rebuilt every time): focus returns to the new #gardenQuestAction.
    c,p,err=fresh(b,{'house':2,'seeds':3,'plots':[RIPE,None,None]})
    reveal(p,p.locator('#gardenQuestAction')).focus()
    p.evaluate('window.__old=document.activeElement;renderGarden()')
    r=p.evaluate(FOCUS);r['new_element']=p.evaluate('document.activeElement!==window.__old');res['10_quest_action_kept']=r
    assert r['id']=='gardenQuestAction' and r['new_element'],r
    # 11. Focus outside the garden (bottom nav): a rebuild must not move it, and never into the closed popover.
    p.locator('#navGarden').focus()
    p.evaluate('window.__old=document.activeElement;renderGarden()')
    r=p.evaluate(FOCUS);r['same']=p.evaluate('document.activeElement===window.__old');res['11_outside_garden']=r
    assert r['same'] and r['id']=='navGarden' and not r['open'],r
    assert not err,err;c.close()

    # 12. Kitchen, keyboard: Enter on a recipe rebuilds the kitchen; focus stays on that recipe's button,
    #     so a second Enter cooks the same dish again (as a button updated in place would).
    c,p,err=fresh(b,{'house':2,'seeds':3,'pantry':[2,0,0,0,0,0],'plots':[None,None,None]})
    reveal(p,p.locator('#gardenKitchen')).click()
    reveal(p,p.locator('[data-craft="0"]')).focus();p.keyboard.press('Enter');p.wait_for_function('GARDEN.pantry[3]===1')
    r=p.evaluate(FOCUS);r['craft']=p.evaluate('document.activeElement.dataset.craft??null');res['12_craft_first']=r
    assert r['craft']=='0',r
    p.keyboard.press('Enter');p.wait_for_function('GARDEN.pantry[3]===2')
    # Out of mint: the button is disabled. Outside the popover there is no fallback (recorded, not asserted).
    res['12_craft_disabled_after']=p.evaluate(FOCUS)
    assert not err,err;c.close()

    (ARTIFACTS/'garden_focus.json').write_text(json.dumps(res,ensure_ascii=False,indent=1),encoding='utf-8')
    b.close()
print('PASS garden focus survives rebuilds: map spots, popover (Harvest/Upgrade/save -> Cancel), quest card, kitchen; outside focus untouched')
