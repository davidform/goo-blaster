"""🌱 庭院頁開著時換掉存檔 —— v0.9.98 新增。

為什麼有這支：
  gardenRefreshTimers() 每秒更新每塊田那一列（進度條、收成鈕），它假設第 i 列是依
  「目前的 GARDEN.plots[i]」畫的。只有任務步驟（gardenQuestState().kind）變了才會重畫。
  GARDEN 在庭院頁開著時被整份換掉、任務步驟又剛好沒變時，舊列可能根本沒有 <progress>
  → 每秒丟一次 `Cannot set properties of null (setting 'value')`，那塊田停在舊狀態。
  沒丟錯的情況更隱蔽：同一列換了作物時 <progress max> 還是舊作物的天數，比例是錯的。
  py_garden_timer 在全平行滿載時偶發抓到（它在庭院頁開著時呼叫 applySaveObject）。

驗什麼（全部都要求「畫面上的每一列跟目前地塊狀態一致」，不是只要求不丟錯）：
  L1 真實遊戲迴圈：2026-12-15 的確定性重現步驟，外加「那塊田的小視窗正開著」。
  L2 穩定狀態每秒只更新數值、不重建列（不能搶走焦點）；進度值跟著時間正確前進。
  D1~D5 同一個 JS 工作內「換存檔＋跑一次計時器」，結果不受幀率影響：
     D1 重現步驟本身、D2 有作物→空地、D3 同一格換作物、D4 列不見了、D5 沒變就不重建。
  N  玩家真實路徑：App 開機時原生存檔晚到（假 Capacitor，放行前先進庭院頁）。
     ⚠ hydrateFromNative() 會呼叫 applyLanguage()，而它會 renderGarden()——
       所以這條路徑在 v0.9.96 就是綠的。留著它是要釘住「這條路徑一直都會重畫」。
"""
import json, os, sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright
from test_paths import GAME_ROOT, ARTIFACTS, BROWSER_CHANNEL

URL = (Path(GAME_ROOT) / 'index.html').as_uri()
CLOCK = 'window.__offset=0;window.__realNow=Date.now.bind(Date);Date.now=()=>window.__realNow()+window.__offset'

# 2026-12-15 的重現步驟（逐字）：第 1 塊熟了的作物 2；換成「作物 1 長一半、作物 2 熟了、空地」。
# 兩邊的任務步驟都是 harvest → 舊版不會因為任務步驟改變而重畫。
STATE_A = '{house:2,plots:[{crop:2,growth:3}]}'
SAVE_B = '{v:2,progress:9,coins:456,meta:{dmg:2},garden:{seeds:2,petals:7,house:2,plots:[{crop:1,growth:1},{crop:2,growth:3},null]}}'

# 每一列都要跟 GARDEN.plots[i] 對得上。數值容許 5 秒的成長量（滿載時 rAF 可能慢幾秒才 tick）。
CHECK = r'''()=>{const rows=[...document.querySelectorAll('#garden .gardenPlot')],bad=[];
 if(rows.length!==GARDEN.plots.length)bad.push('row count '+rows.length+' != '+GARDEN.plots.length);
 GARDEN.plots.forEach((p,i)=>{const r=rows[i];if(!r)return;const m=r.querySelector('progress');
  if(!p){if(m)bad.push(i+': empty plot still shows a growth meter');
   if(!r.querySelector('.gardenPlantSubmit'))bad.push(i+': empty plot has no plant button');return;}
  if(!m){bad.push(i+': planted plot (crop '+p.crop+') has no growth meter');return;}
  const days=GARDEN_CROPS[p.crop].days,tol=5/gardenDuration(p)*days+1e-6;
  if(+m.max!==days)bad.push(i+': meter max '+m.max+' but crop '+p.crop+' takes '+days);
  if(Math.abs(m.value-gardenGrowth(p))>tol)bad.push(i+': meter value '+(+m.value).toFixed(3)+' but growth is '+gardenGrowth(p).toFixed(3));
  const btn=r.querySelector('.gardenPlotBody > button.btn');
  if(!btn||btn.classList.contains('gardenPlantSubmit'))bad.push(i+': planted plot has no harvest button');
  else if(btn.disabled!==!gardenReady(p))bad.push(i+': harvest button disabled='+btn.disabled+' but ready='+gardenReady(p));
  if(!r.querySelector('p').textContent.startsWith(T('gardenCrop'+p.crop)))bad.push(i+': label is not for crop '+p.crop);
 });
 return bad;}'''

# 在同一個 JS 工作內換存檔並跑一次計時器：遊戲迴圈插不進來，每次結果都一樣（AGENTS 第 3 節第 9 條）。
SWAP = r'''([a,b,mutate])=>{
 GARDEN=cleanGarden(a);GV.selected=null;setHubPage('garden');renderGarden();
 const before=gardenQuestState().kind;
 document.querySelectorAll('#garden .gardenPlot').forEach(r=>r.dataset.keep='1');
 if(b)GARDEN=cleanGarden(b);
 if(mutate)new Function(mutate)();
 const after=gardenQuestState().kind;
 GARDEN_TIMER_SECOND=-1;let thrown=null;
 try{gardenRefreshTimers();}catch(e){thrown=e.message;}
 const rows=[...document.querySelectorAll('#garden .gardenPlot')];
 return {before,after,thrown,kept:rows.filter(r=>r.dataset.keep==='1').length,rows:rows.length};}'''

fails = []
def expect(cond, msg):
    print(('  ok   ' if cond else '  FAIL ') + msg)
    if not cond:
        fails.append(msg)

def settle(p, errors, timeout=30):
    """輪詢到畫面一致為止；舊版每秒丟錯，滿 2 個就不用再等。"""
    end = time.monotonic() + timeout
    while time.monotonic() < end:
        if len(errors) >= 2:
            break
        if not p.evaluate(CHECK):
            return True
        p.wait_for_timeout(100)
    return not p.evaluate(CHECK)

def new_page(b, init=''):
    c = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True)
    c.set_offline(True)
    c.add_init_script(CLOCK + ';' + init)
    p = c.new_page(); errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    c.new_cdp_session(p).send('Emulation.setCPUThrottlingRate', {'rate': int(os.getenv('GOO_UI_CPU', '1'))})
    p.goto(URL)
    return c, p, errors

with sync_playwright() as pw:
    b = pw.chromium.launch(channel=BROWSER_CHANNEL)
    report = {}

    # ── L1：真實遊戲迴圈，重現步驟＋第 2 塊田的小視窗正開著 ──────────────
    print('L1 live loop: save applied while the garden page is open')
    c, p, errors = new_page(b)
    p.evaluate(f"GARDEN=cleanGarden({STATE_A});setHubPage('garden');renderGarden()")
    expect(p.evaluate("document.getElementById('gardenQuest').dataset.step") == 'harvest', 'fixture: quest step starts at harvest')
    expect(p.evaluate("[...document.querySelectorAll('#garden .gardenPlot')].map(r=>!!r.querySelector('progress'))") == [True, False, False],
           'fixture: plots 2 and 3 are drawn without a growth meter')
    p.evaluate("gardenSelect('plot',1)")   # 玩家正看著第 2 塊（空地）的小視窗
    p.screenshot(path=str(ARTIFACTS / 'garden98-before-swap.png'))
    # 換存檔與「當下畫面是舊的」要在同一個 JS 工作內量，不然新版可能已經先 tick 修好了。
    r = p.evaluate(f"()=>{{applySaveObject({SAVE_B});return {{step:gardenQuestState().kind,stale:({CHECK})()}};}}")
    stale = r['stale']
    expect(r['step'] == 'harvest', 'fixture: quest step is still harvest after the swap (no step-change redraw)')
    expect(len(stale) > 0, f'fixture: right after the swap the rows are stale ({len(stale)} mismatches)')
    ok = settle(p, errors)
    p.screenshot(path=str(ARTIFACTS / 'garden98-after-swap.png'))
    expect(not errors, f'no page errors from the live timer (got {len(errors)}: {errors[:1]})')
    expect(ok, 'every plot row matches GARDEN.plots: ' + '; '.join(p.evaluate(CHECK)))
    popup = p.evaluate('''()=>{const r=document.querySelectorAll('#garden .gardenPlot')[1],b=r?.querySelector('.gardenPlotBody > button.btn');
      return {open:document.getElementById('gardenContext').matches(':popover-open'),shown:r?.style.display,harvest:!!b&&!b.disabled&&b.textContent===T('gardenHarvest')};}''')
    expect(popup['open'] and popup['shown'] == 'flex' and popup['harvest'],
           f'the open plot-2 window now offers Harvest for the ripe crop {popup}')
    report['L1'] = {'stale_before': stale, 'errors': errors[:], 'popup': popup}

    # ── L2：穩定狀態只更新數值、不重建列；進度值跟著時間前進 ─────────────
    print('L2 steady ticking updates values in place')
    p.evaluate("document.querySelectorAll('#garden .gardenPlot').forEach(r=>r.dataset.keep='1')")
    v0 = p.evaluate("+document.querySelectorAll('#garden .gardenPlot')[0].querySelector('progress').value")
    p.evaluate('window.__offset+=30000')   # 作物 1 再長 30 秒（還沒熟，任務步驟不變）
    moved = False; end = time.monotonic() + 30
    while time.monotonic() < end and not moved:
        moved = p.evaluate(f"Math.abs(document.querySelectorAll('#garden .gardenPlot')[0].querySelector('progress').value-{v0})>0.1")
        if not moved:
            p.wait_for_timeout(100)
    v1 = p.evaluate("+document.querySelectorAll('#garden .gardenPlot')[0].querySelector('progress').value")
    expect(moved, f'plot 1 meter follows the clock: {v0:.3f} -> {v1:.3f}')
    expect(p.evaluate("gardenQuestState().kind") == 'harvest', 'quest step unchanged during L2')
    expect(p.evaluate("[...document.querySelectorAll('#garden .gardenPlot')].filter(r=>r.dataset.keep==='1').length") == 3,
           'no row was rebuilt while nothing but time changed')
    bad = p.evaluate(CHECK)
    expect(not bad, 'rows still match after ticking: ' + '; '.join(bad))
    expect(not errors, f'no page errors during L2 ({errors[:1]})')
    report['L2'] = {'v0': v0, 'v1': v1}
    c.close()

    # ── D1~D5：換存檔＋跑一次計時器在同一個 JS 工作內（確定性） ───────────
    print('D deterministic swap + one timer tick')
    c, p, errors = new_page(b)
    cases = [
        ('D1 repro: empty rows become planted', STATE_A, SAVE_B.split('garden:', 1)[1][:-1], None, 'rebuild'),
        ('D2 planted -> empty (step unchanged)', '{house:2,plots:[{crop:2,growth:3},{crop:1,growth:1},null]}',
         '{house:2,plots:[{crop:2,growth:3},null,null]}', None, 'rebuild'),
        ('D3 same slot, different crop', '{house:2,plots:[{crop:2,growth:3},{crop:0,growth:0},null]}',
         '{house:2,plots:[{crop:2,growth:3},{crop:1,growth:0},null]}', None, 'rebuild'),
        ('D4 rows missing from the page', '{house:2,plots:[{crop:2,growth:3},{crop:1,growth:1},null]}', None,
         "document.getElementById('gardenPlots').replaceChildren()", 'rebuild'),
        ('D5a nothing changed (planted)', '{house:2,plots:[{crop:2,growth:3},{crop:1,growth:1},null]}', None, None, 'keep'),
        ('D5b nothing changed (all empty)', '{house:2,seeds:0,plots:[]}', None, None, 'keep'),
        ('D5c same shape, only time moved', '{house:2,plots:[{crop:2,growth:3},{crop:1,growth:1},null]}', None,
         'window.__offset+=20000', 'keep'),
        ('D5d crop ripens in place', '{house:2,plots:[{crop:2,growth:3},{crop:1,growth:1},null]}', None,
         'window.__offset+=100000', 'keep'),   # 第 2 塊 90 秒後熟：同一個結構，收成鈕原地變可按
    ]
    report['D'] = {}
    for name, a, bsave, mutate, want in cases:
        r = p.evaluate(f"({SWAP})([{a},{bsave or 'null'},{json.dumps(mutate)}])")
        bad = p.evaluate(CHECK)
        expect(r['before'] == r['after'], f"{name}: fixture keeps quest step ({r['before']} -> {r['after']})")
        expect(r['thrown'] is None, f"{name}: timer tick does not throw ({r['thrown']})")
        expect(not bad, f"{name}: rows match GARDEN.plots" + ('' if not bad else ': ' + '; '.join(bad)))
        if want == 'keep':
            expect(r['kept'] == 3, f"{name}: rows were updated in place, not rebuilt (kept {r['kept']}/3)")
        else:
            expect(r['kept'] == 0 and r['rows'] == 3, f"{name}: rows were redrawn (kept {r['kept']}, rows {r['rows']})")
        report['D'][name] = {**r, 'mismatches': bad}
        p.evaluate('window.__offset=0')
    expect(not errors, f'no page errors during D ({errors[:1]})')
    c.close()

    # ── N：玩家真實路徑——App 開機時原生存檔晚到，玩家已經在庭院頁 ──────────
    print('N native save arrives late while the garden page is open')
    fake = r'''window.__nativeDB={};window.__nativeGate=new Promise(r=>window.__releaseNative=r);
window.Capacitor={Plugins:{Preferences:{
 get:async({key})=>{await window.__nativeGate;return {value:(key in window.__nativeDB)?window.__nativeDB[key]:null};},
 set:async({key,value})=>{window.__nativeDB[key]=value;},
 remove:async({key})=>{delete window.__nativeDB[key];}}}};'''
    c, p, errors = new_page(b, fake)
    expect(p.evaluate('NATIVE_READY') is False, 'fixture: native load is still pending')
    p.evaluate(f"GARDEN=cleanGarden({STATE_A});setHubPage('garden');renderGarden()")
    nat = {'v': 2, 'progress': 10, 'coins': 456, 'meta': {}, 'lang': 'en',
           'garden': {'rev': 1000, 'seeds': 2, 'petals': 7, 'house': 2,
                      'plots': [{'crop': 1, 'growth': 1}, {'crop': 2, 'growth': 3}, None]}}
    p.evaluate("s=>{window.__nativeDB[PROG_KEY]=s;window.__releaseNative();}", json.dumps(nat))
    p.wait_for_function('NATIVE_READY===true', timeout=30000)
    expect(p.evaluate('GARDEN.rev===1000&&GARDEN.plots[0]?.crop===1&&PROGRESS===10'), 'native save was merged in')
    expect(p.evaluate("gardenQuestState().kind") == 'harvest', 'fixture: quest step is still harvest')
    ok = settle(p, errors)
    expect(not errors, f'no page errors ({errors[:1]})')
    expect(ok, 'rows match after the late native load: ' + '; '.join(p.evaluate(CHECK)))
    report['N'] = {'errors': errors[:]}
    c.close()
    b.close()

(ARTIFACTS / 'garden98-stale-rows.json').write_text(json.dumps({'fails': fails, **report}, indent=1, ensure_ascii=False), encoding='utf-8')
if fails:
    print(f'FAIL {len(fails)} check(s):'); [print('  -', f) for f in fails]
    sys.exit(1)
print('PASS garden rows follow a swapped save: no timer errors, correct meters/buttons, in-place ticking, late native load')
