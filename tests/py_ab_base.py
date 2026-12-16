#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""數值基準對照：目前版本 vs v0.9.83 基準（3afcb4e）。

⚠ 2026-12-15 重設基準：原本比的是 v0.9.20（50b166b），但 v0.9.21～v0.9.83 之間有大量**刻意**的
   平衡改動（第 7 關 ring 縮放、軟糖再生上限、TIER_SPD 移除…），那些改動在負責人電腦上的原始 repo
   開發，這裡沒有逐版紀錄，跟 v0.9.20 比只會永遠紅、守不住任何東西。
   v0.9.84 起的每一版都宣稱「純視覺、一個數值都沒動」——這支現在守的就是這句話：
   全部 50 關的參數、ETYPE、tier 倍率表、START_WEP、開局狀態、永久強化價格、升級卡池
   都必須與 v0.9.83 byte-identical。真的要改數值的那一版，要在這裡記一筆刻意差異並把基準往前推。

以下是 v0.9.20 時代的原始說明（保留作為脈絡）：

⚠ v0.9.23 之後**關卡表刻意不同了**（100 關 → 50 關），所以這支不再比對整張
   LEVELS。它現在守的是「沒有被意外改動」的那些東西：
     - 手調的第 1~10 關（除了第 5 關刻意升格為章節 Boss 關的兩個欄位）
     - ETYPE 的 13 個數值欄位、tier 倍率表、START_WEP
     - 永久強化的價格表、升級卡池
   關卡曲線本身的驗收改由 tests/py_ab_curve.py 負責（同批次 A/B）。

為什麼要這支：
  v0.9.21 只改了顯示字串與移除一個死欄位，理論上完全不該影響難度。
  但第 1 關笨 bot 抽樣出現 1/4 零失誤（參考區間 50-55%），
  照方法論第 8 條——「懷疑迴歸時，先找有沒有影響機制，再看統計」——
  與其再燒 40 分鐘跑樣本，不如直接證明「兩版的數值輸入完全相同」。
  若相同，bot 的差異就必然是雜訊（同樣的輸入不可能產生不同的難度）。
"""
import http.server, socketserver, threading, functools, sys, json, shutil, os
from playwright.sync_api import sync_playwright

from test_paths import BROWSER_CHANNEL, REPO, ARTIFACTS, GAME_ROOT
import subprocess
OLD = str(ARTIFACTS / 'index.v0983.bak')
BASE_COMMIT, BASE_BUILD = '3afcb4e', 'v0.9.83'
# Pinned historical baseline, never substitute the current build.
with open(OLD, 'wb') as baseline:
    baseline.write(subprocess.check_output(['git', 'show', BASE_COMMIT + ':index.html'], cwd=REPO))
NEW = os.path.join(GAME_ROOT, 'index.html')
ROOT = str(ARTIFACTS / 'ab_root'); PORT=8798
os.makedirs(ROOT+"/old",exist_ok=True); os.makedirs(ROOT+"/new",exist_ok=True)
shutil.copy(OLD, ROOT+"/old/index.html")
shutil.copy(NEW, ROOT+"/new/index.html")

socketserver.TCPServer.allow_reuse_address=True
srv=socketserver.TCPServer(("127.0.0.1",PORT),
    functools.partial(http.server.SimpleHTTPRequestHandler,directory=ROOT))
threading.Thread(target=srv.serve_forever,daemon=True).start()

PROBE = """()=>{
  const out={};
  out.build=BUILD;
  // 1) 每一關的完整難度參數（CUR() 用的那組）
  out.levels = LEVELS.map((L,i)=>({
    i, dur:L.dur, hearts:L.hearts, rate:L.rate, hp:L.hp, espd:L.espd,
    bspd:L.bspd, bossHp:L.bossHp, nboss:L.nboss, chest:L.chest, tier:L.tier
  }));
  // 2) 敵人原型（ETYPE）—— v0.9.21 移除了 name 欄位，其他必須完全相同
  out.etype = Object.keys(ETYPE).map(k=>{
    const e=ETYPE[k];
    return [k, e.r, e.hp, e.spd, e.dmg, e.hue, e.xp, !!e.ranged, e.rangedFromTier,
            !!e.kite, e.cdMin, e.cdMax, e.shootRange, !!e.boom];
  });
  // 3) tier 倍率表
  out.tiers=['TIER_HP','TIER_CD','TIER_SPD'].map(n=>{try{const a=eval(n);return a?Array.from(a):null}catch(e){return null}});
  // 4) 起始武器表
  out.startWep = (typeof START_WEP!=='undefined') ? START_WEP : null;
  // 5) 抽樣關卡的實際開局狀態（含永久強化買滿 / 完全沒買 兩種）
  out.starts=[];
  for(const meta of [{}, {hearts:2,dmg:5,aspd:5,range:3,xp:4,pickup:3,dash:3,wep:3,revive:2,coin:4}]){
    for(const lv of [0,4,9]){
      META=JSON.parse(JSON.stringify(meta)); LV_IDX=lv; start();
      const P=G.P;
      out.starts.push([Object.keys(meta).length?'full':'none', lv,
        P.hearts, P.maxHearts, P.spd, P.dmg||null, P.atkRange, P.xpNext,
        P.wep.bubble|0, P.wep.graffiti|0, P.wep.yoyo|0,
        Math.round(CUR().rate*1000), Math.round(CUR().hp*1000),
        Math.round(CUR().espd*1000), Math.round(CUR().atkSlow*1000),
        CUR().maxE]);   // dur 不列入：第5關刻意改過，已在上面單獨驗證
    }
  }
  META={};
  // 6) 永久強化的價格與效果
  out.meta_upg = META_UPGRADES.map(u=>[u.id, u.max,
      Array.from({length:u.max},(_,n)=>u.cost(n))]);
  // 7) 升級卡池的 id 與上限（名稱會因語言不同，不比對）
  out.upgrades = UPGRADES.map(u=>[u.id, u.max||1, u.w||'']);
  return out;
}"""

def probe(pg_ctx, path):
    pg=pg_ctx.new_page(); errs=[]
    pg.on("pageerror",lambda e:errs.append(str(e)))
    pg.goto(f"http://127.0.0.1:{PORT}/{path}/index.html"); pg.wait_for_function("typeof start==='function' && typeof LEVELS!=='undefined'", timeout=60000)
    r=pg.evaluate(PROBE); pg.close()
    assert not errs, (path, errs[:2])
    return r

with sync_playwright() as pw:
    b=pw.chromium.launch(channel=BROWSER_CHANNEL)
    c=b.new_context(viewport={"width":390,"height":844},device_scale_factor=2,
                    is_mobile=True,has_touch=True,locale="en-US")
    old=probe(c,"old"); new=probe(c,"new")
    b.close()
srv.shutdown()

print(f"舊版 {old['build']}  vs  新版 {new['build']}")
assert old['build']==BASE_BUILD, old['build']
# v0.9.100：版本號要按數字比，不能比字串（'v0.9.100' < 'v0.9.83'，因為逐字比時 '1' < '8'）
_ver=lambda b: tuple(int(x) for x in b.lstrip('v').split('.'))
assert _ver(new['build'])>=_ver(BASE_BUILD), new['build']

fails=[]
# ── 刻意差異紀錄 ──
# v0.9.95：關卡時長縮短（真機回饋「第 10 關要玩三分多鐘太累」）。只動 dur，其他欄位仍須與 v0.9.83 相同。
#   第 1~10 關：70,85,95,110,140,140,150,170,190,215 → 60,70,80,90,100,105,115,125,135,150
#   第 11~50 關：round(200+(n-10)) → round(160+(n-10))，即 201→240 秒 變 161→200 秒
OLD_DUR=[70,85,95,110,140,140,150,170,190,215]+[200+(n-10) for n in range(11,51)]
NEW_DUR=[60,70,80,90,100,105,115,125,135,150]+[160+(n-10) for n in range(11,51)]
od=[x['dur'] for x in old['levels']]; nd=[x['dur'] for x in new['levels']]
ok_od = od==OLD_DUR; ok_nd = nd==NEW_DUR
print(("  PASS  " if ok_od else "  FAIL  ")+"基準版 dur 符合 v0.9.83 紀錄")
print(("  PASS  " if ok_nd else "  FAIL  ")+"新版 dur 正是 v0.9.95 刻意的新時長（一關都不多不少）")
if not ok_od: fails.append('old_dur'); print('        ',od)
if not ok_nd: fails.append('new_dur'); print('        ',nd)
for L in old['levels']+new['levels']: L.pop('dur')
for k in ['levels','tiers','startWep','starts','meta_upg','upgrades']:
    same = json.dumps(old[k],sort_keys=True)==json.dumps(new[k],sort_keys=True)
    print(("  PASS  " if same else "  FAIL  ")+f"{k} 兩版完全相同")
    if not same:
        fails.append(k)
        a=json.dumps(old[k],ensure_ascii=False); bb=json.dumps(new[k],ensure_ascii=False)
        for i,(x,y) in enumerate(zip(a,bb)):
            if x!=y:
                print(f"        首個差異在第 {i} 字元:\n          舊 …{a[max(0,i-70):i+70]}…\n          新 …{bb[max(0,i-70):i+70]}…")
                break

# ETYPE：新版少了 name 欄位，其餘 13 個數值欄位必須一模一樣
same_et = json.dumps(old['etype'])==json.dumps(new['etype'])
print(("  PASS  " if same_et else "  FAIL  ")+"ETYPE 的 13 個數值欄位兩版完全相同")
if not same_et:
    fails.append('etype')
    for a,bb in zip(old['etype'],new['etype']):
        if a!=bb: print("        ",a,"\n         ",bb)

print()
if fails:
    print("❌ 兩版數值有差異："+", ".join(fails)); sys.exit(1)
print(f"=== 結論：{new['build']} 與 {old['build']} 除刻意的 dur 之外，所有難度輸入 byte-identical ===")
print("    → 笨 bot 的成績差異必定是隨機雜訊，不存在造成迴歸的機制。")
