"""v0.9.97: the garden page's plot rows must follow GARDEN when a save replaces it while the page is open.

v0.9.96 bug: gardenRefreshTimers() (runs once a second while the garden page is visible) only rebuilt the
page when the quest step changed. Replacing GARDEN with a save whose quest step is the same but whose plots
differ left rows built for the old plots: an empty-plot row has no <progress>, so a newly planted plot
there threw "Cannot set properties of null (setting 'value')" every second, and a crop swapped in place kept
the old crop's progress maximum. py_garden_timer hit this under CPU load (applySaveObject with the page open).

Checks (all on the real once-a-second timer, waiting for ticks by polling, never by fixed sleeps):
 1. empty -> planted under an open page: no page errors, rows match GARDEN, exactly one rebuild
 2. crop swapped in the same plot: the row takes the new crop's maximum
 3. planted -> empty: the stale harvest row becomes a planting row
 4. page hidden: no ticking and no rebuild; opening the page shows the new plots
 5. nothing structural changed: ticks never rebuild, so a focused control keeps focus
"""
import json,os
from pathlib import Path
from playwright.sync_api import sync_playwright
from test_paths import GAME_ROOT,ARTIFACTS,BROWSER_CHANNEL

# Each row must fit its plot: planted -> <progress> with that crop's max and no plant button;
# empty -> a plant button and no <progress>.
MATCH='''()=>{const rows=[...document.querySelectorAll('#gardenPlots .gardenPlot')];
 return rows.length===GARDEN.plots.length&&GARDEN.plots.every((p,i)=>{const m=rows[i].querySelector('progress'),plant=rows[i].querySelector('.gardenPlantSubmit');
  return p?!!m&&m.max===GARDEN_CROPS[p.crop].days&&!plant:!m&&!!plant;});}'''

def ticks(page,n):
    """Wait until the garden timer has run n more times (it stamps each run's second)."""
    start=page.evaluate('GARDEN_TIMER_SECOND')
    page.wait_for_function('([s,n])=>GARDEN_TIMER_SECOND>=s+n',arg=[start,n],timeout=30000)

def save(plots,house=2):
    return {'v':2,'progress':9,'coins':456,'meta':{'dmg':2},'garden':{'seeds':2,'petals':7,'house':house,'plots':plots}}

with sync_playwright() as pw:
    b=pw.chromium.launch(channel=BROWSER_CHANNEL)
    c=b.new_context(viewport={'width':390,'height':844},has_touch=True);c.set_offline(True)
    p=c.new_page();errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
    c.new_cdp_session(p).send('Emulation.setCPUThrottlingRate',{'rate':int(os.getenv('GOO_UI_CPU','1'))})
    p.goto((Path(GAME_ROOT)/'index.html').as_uri())
    p.wait_for_function('typeof renderGarden==="function"&&typeof GARDEN_TIMER_SECOND==="number"')
    # Count every rebuild, whoever asks for it (function declarations live on window).
    p.evaluate('window.__renders=0;const r=renderGarden;window.renderGarden=function(){window.__renders++;return r.apply(this,arguments);}')
    p.evaluate('GARDEN=cleanGarden({house:2,plots:[{crop:2,growth:3}]});setHubPage("garden")')
    ticks(p,1)
    assert p.evaluate(MATCH),'setup rows do not match GARDEN'
    step=p.evaluate('document.getElementById("gardenQuest").dataset.step')
    res={'setup_step':step}

    # 1. Plot 2 goes empty -> planted, plot 1 ready crop 2 -> growing crop 1. Quest step stays "harvest".
    p.evaluate('window.__renders=0')
    p.evaluate('s=>applySaveObject(s)',save([{'crop':1,'growth':1},{'crop':2,'growth':3},None]))
    assert p.evaluate('gardenQuestState().kind')==step,'fixture must keep the quest step, or the old step check hides the bug'
    ticks(p,3)
    r1={'errors':list(errors),'match':p.evaluate(MATCH),'renders':p.evaluate('__renders')}
    res['planted_into_empty_row']=r1
    assert not r1['errors'],r1
    assert r1['match'],r1
    assert r1['renders']==1,r1   # one rebuild on the change, none on the following ticks

    # 2. Same plots planted, crop 1 -> crop 0 in plot 1 (max 2 -> 1). Nothing throws here, the row is just wrong.
    p.evaluate('window.__renders=0')
    p.evaluate('s=>applySaveObject(s)',save([{'crop':0,'growth':0},{'crop':2,'growth':3},None]))
    ticks(p,2)
    r2={'match':p.evaluate(MATCH),'renders':p.evaluate('__renders'),'max':p.evaluate('document.querySelector("#gardenPlots .gardenPlot progress").max')}
    res['crop_swapped_in_place']=r2
    assert r2['match'] and r2['max']==1 and r2['renders']==1,r2

    # 3. Plot 2 planted -> empty. The old row kept a harvest button for a plot that no longer exists.
    p.evaluate('window.__renders=0')
    p.evaluate('s=>applySaveObject(s)',save([{'crop':0,'growth':0},None,{'crop':2,'growth':3}]))
    ticks(p,2)
    r3={'match':p.evaluate(MATCH),'renders':p.evaluate('__renders')}
    res['planted_to_empty']=r3
    assert r3['match'] and r3['renders']==1,r3

    # 4. Page hidden: the timer must not tick or rebuild; showing the page renders the new plots.
    p.evaluate('setHubPage("adventure");window.__renders=0')
    hidden_second=p.evaluate('GARDEN_TIMER_SECOND')
    p.evaluate('s=>applySaveObject(s)',save([None,{'crop':1,'growth':0},None]))
    # Wait for real time to pass two seconds (Date.now is untouched here).
    t0=p.evaluate('Date.now()');p.wait_for_function('t=>Date.now()>t+2100',arg=t0,timeout=30000)
    r4={'timer_while_hidden':p.evaluate('GARDEN_TIMER_SECOND')==hidden_second,'renders_while_hidden':p.evaluate('__renders')}
    p.evaluate('setHubPage("garden")');ticks(p,1)
    r4['match_after_show']=p.evaluate(MATCH)
    res['hidden_page']=r4
    assert r4['timer_while_hidden'] and r4['renders_while_hidden']==0 and r4['match_after_show'],r4

    # 5. Steady state: open plot 3 (empty), focus a crop choice; ticks must not rebuild under the focus.
    p.evaluate('gardenSelect("plot",2)')
    p.wait_for_function('document.getElementById("gardenContext").matches(":popover-open")')
    p.evaluate('window.__renders=0;const b=document.querySelectorAll("#gardenPlots .gardenPlot")[2].querySelector(".gardenCropChoice");b.focus();window.__focused=b')
    ticks(p,3)
    r5={'same_focus':p.evaluate('document.activeElement===window.__focused&&window.__focused.isConnected'),'renders':p.evaluate('__renders')}
    res['steady_focus']=r5
    assert r5['same_focus'] and r5['renders']==0,r5

    assert not errors,errors
    res['errors']=errors
    (ARTIFACTS/'garden_stale_rows.json').write_text(json.dumps(res,ensure_ascii=False,indent=1),encoding='utf-8')
    b.close()
print('PASS garden rows follow a replaced save: no timer errors, one rebuild per change, none while hidden or steady')
