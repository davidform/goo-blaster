#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""🫧 立體感（陰影＋蹦跳＋軟糖質感）—— v0.9.84 新增（第 48 支）。

為什麼要有這支測試：
  v0.9.84 讓敵人一蹦一蹦、主角移動時小跳，但這是**純視覺**——
  碰撞判定必須仍在 (x,y)。「畫出來的位置」跟「判定的位置」一旦被某一版
  順手綁在一起（例如有人把 lift 直接加進 e.y），難度會無聲地改變，
  而且玩家只會說「好像變難了」，沒有人分得出是哪一版、哪一行。

  A. 不該變的東西沒變（這一版最重要的承諾）
     1. 連續 draw() 40 次、跨越各種蹦跳相位，敵人與玩家的遊戲狀態逐欄位不變
     2. draw() 前後 canvas 的變換矩陣相同（drawBlob 的 save/restore 有配對；
        漏一個 restore 會讓之後每一隻敵人都往上飄，越畫越歪）

  B. 這一版的效果真的畫得出來（讀真實畫素，不是讀原始碼）
     3. 敵人貼地時，影子讓地面變暗 ≥ 35（v0.9.83 只有約 15）
     4. 敵人跳到最高點時，同一點的影子變淡（≤ 貼地時的 75%）——高度感的來源
     5. 跳到最高點時身體頂端往上移 ≥ 0.2R
     6. 主角站著不動 → 不同時間點畫出來完全一樣（不跳）；移動中 → 會不同（在跳）

  C. 邊角（第二輪）：每一種都要「不丟錯、矩陣平衡、遊戲狀態不變」
     7. 章節 Boss／超級 Boss（不跳）、凍結／緩速／受擊白閃中的敵人、有等級圈的敵人
     8. 140 隻敵人（detail 關閉的省效能路徑）＋ 300 顆寶石
     9. 主角無敵（彩虹）、衝刺、受擊白閃、搖桿推到 0 與 >1 的值

  D. 主角的臉不能被質感蓋到（第一版踩過的坑）
    10. 主角快取貼圖裡「接近純白」的畫素必須是 0（跟 v0.9.83 一樣）——
        反光點與下緣反光只給圓形敵人。第一版也畫給主角，放大到戰報拍立得上
        反光點直接蓋住左眼；整套測試沒有一支抓到，是截圖看出來的。
    11. 敵人貼圖確實有反光點（≥ 40 個接近純白的畫素；v0.9.83 是 0）
    12. 敵人貼圖的深色外框還在（半徑 47~49.5 的深色畫素 ≥ 400；v0.9.83 是 480）。
        ⚠ 第一版的反光點換掉了 canvas 的「目前路徑」，最後的 stroke() 描到反光點上，
        所有敵人的外框消失（只剩 32）。對照截圖看了兩次都沒發現，放大的 Boss 才露餡。

⚠ 手法：G.hitstop 設成極大值凍結遊戲迴圈（loop 仍會呼叫 draw，但 update 不跑），
   每個量測都在同一次 evaluate 裡「設狀態 → draw() → 讀畫素」，中間沒有 rAF 插隊；
   亂數固定、不生怪、不爆擊（AGENTS.md 第 3 節第 1、9 條）。

用法：python3 tests/py_depth_fx.py
"""
import http.server, socketserver, threading, functools, sys
from test_paths import BROWSER_CHANNEL, GAME_ROOT
from playwright.sync_api import sync_playwright

ROOT = GAME_ROOT
PORT = 8960


class _Server(socketserver.TCPServer):
    allow_reuse_address = True
    daemon_threads = True


def serve():
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)
    last = None
    for port in range(PORT, PORT + 30):
        try:
            httpd = _Server(("127.0.0.1", port), handler)
        except OSError as e:
            last = e
            continue
        threading.Thread(target=httpd.serve_forever, daemon=True).start()
        return httpd, port
    raise last


SETUP = """
() => {
  META = {}; LV_IDX = 0; start();
  G.paused = false; G.hasMoved = true; DIAG.touch = 3;
  G.P.crit = 0;
  for (const w of G.waves) w.rate = 0;
  G.L.maxE = 0; G.bosses = []; G.bossDone = [];
  G.E.length = 0; G.EB.length = 0; G.B.length = 0; G.PT.length = 0;
  G.GEM.length = 0; G.CHEST.length = 0; G.TXT.length = 0; G.SHOCK.length = 0;
  if (G.GOO) G.GOO.length = 0;
  G.hitstop = 1e9;                         // 凍結 update，只剩 draw
  G.cam.shake = 0; G.cam.x = G.P.x; G.cam.y = G.P.y;
  G.P.iframe = 0; G.P.flash = 0; G.P.moving = 0; G.P.mvx = 1; G.P.mvy = 0; G.P.dashT = 0;
  spawnEnemy('slime', 1);
  const e = G.E[G.E.length - 1];
  e.x = G.P.x + 110; e.y = G.P.y; e.tier = 0; e.flash = 0; e.frozen = 0; e.slowT = 0;
  e.hp = e.maxhp; e.kb = 0;
  window.__e = e;
  return { r: e.r, dpr: cv.width / W };
}
"""

# 以「有敵人」與「沒有敵人」兩張畫面相減，量影子對地面的加深程度與身體頂端位置。
MEASURE = """
(wob) => {
  const e = window.__e, P = G.P, dpr = cv.width / W;
  const sx = (wx) => Math.round((W / 2 + wx - G.cam.x) * dpr);
  const sy = (wy) => Math.round((H / 2 + wy - G.cam.y) * dpr);
  const lum = (d, i) => (d[i] + d[i + 1] + d[i + 2]) / 3;
  e.wob = wob;
  const R = e.r * (1 + Math.sin(e.wob) * .07);
  // 影子取樣點：身體右下方、身體外面、影子核心裡面
  const px = sx(e.x + R * .71), py = sy(e.y + R * .86);
  // 身體頂端掃描欄：敵人中心那一直行，從 2R 以上掃到中心
  const cx = sx(e.x), y0 = sy(e.y - R * 2), y1 = sy(e.y);
  const grab = () => {
    draw();
    const pt = ctx.getImageData(px - 1, py - 1, 3, 3).data;
    const col = ctx.getImageData(cx, y0, 1, y1 - y0).data;
    let l = 0; for (let i = 0; i < pt.length; i += 4) l += lum(pt, i);
    return { l: l / 9, col: Array.from(col) };
  };
  const withE = grab();
  const keep = G.E.slice(); G.E.length = 0;
  const empty = grab();
  G.E.push(...keep);
  let top = -1;
  for (let i = 0; i < withE.col.length; i += 4) {
    const d = Math.abs(withE.col[i] - empty.col[i]) + Math.abs(withE.col[i + 1] - empty.col[i + 1])
            + Math.abs(withE.col[i + 2] - empty.col[i + 2]);
    if (d > 30) { top = i / 4; break; }
  }
  return { dark: empty.l - withE.l, topPx: top < 0 ? null : y0 + top, R, dpr };
}
"""

STATE = """
() => JSON.stringify({
  E: G.E.map(e => [e.x, e.y, e.r, e.hp, e.wob, e.kb]),
  P: [G.P.x, G.P.y, G.P.r, G.P.hearts, G.P.iframe, G.P.moving]
})
"""

INVARIANT = """
() => {
  const before = ctx.getTransform().toString();
  const t0 = G.t, w0 = window.__e.wob;   // 測試自己動的兩個輸入，量完要還原
  for (let i = 0; i < 40; i++) {
    window.__e.wob = i * 0.37; G.t = t0 + i * 0.043; G.P.moving = (i % 3) / 2;
    draw();
  }
  G.t = t0; G.P.moving = 0; window.__e.wob = w0;
  return { before, after: ctx.getTransform().toString() };
}
"""

PLAYER = """
(moving) => {
  const P = G.P, dpr = cv.width / W;
  const x = Math.round((W / 2 + P.x - G.cam.x - P.r * 2) * dpr);
  const y = Math.round((H / 2 + P.y - G.cam.y - P.r * 2) * dpr);
  const s = Math.round(P.r * 4 * dpr);
  P.moving = moving;
  const shots = [];
  for (const t of [1.000, 1.087, 1.171]) {   // G.t*9 的相位分別落在跳躍的不同高度
    G.t = t; draw(); shots.push(ctx.getImageData(x, y, s, s).data);
  }
  P.moving = 0;
  let diff = 0;
  for (let k = 1; k < shots.length; k++)
    for (let i = 0; i < shots[0].length; i++) diff += Math.abs(shots[k][i] - shots[0][i]);
  return diff;
}
"""


EDGE = r"""
(kind) => {
  const P = G.P, keepE = G.E.slice();
  G.E.length = 0;
  if (kind === 'boss') {
    spawnBoss({ ...BOSS_POOL[0], chIdx: 0 });
    G.E[0].x = P.x + 60; G.E[0].y = P.y - 60;
  }
  if (kind === 'super') {
    spawnBoss({ ...BOSS_CHAPTER[9], superBoss: true, chIdx: 9, skin: ['armor'] });
    G.E[0].x = P.x; G.E[0].y = P.y - 90;
  }
  if (kind === 'states') {
    for (let i = 0; i < 4; i++) { spawnEnemy('bunny', 1); const e = G.E[i]; e.x = P.x - 60 + i * 40; e.y = P.y + 70; }
    G.E[0].frozen = 2; G.E[1].slowT = 2; G.E[2].flash = .1; G.E[3].tier = 3; G.E[3].hp = 1;
  }
  if (kind === 'crowd') {
    for (let i = 0; i < 140; i++) {
      spawnEnemy(['slime', 'bunny', 'drone', 'bomber'][i % 4], 1);
      const e = G.E[i]; e.x = P.x + (i % 14 - 7) * 26; e.y = P.y + (Math.floor(i / 14) - 5) * 26;
    }
    for (let i = 0; i < 300; i++)
      G.GEM.push({ x: P.x + (i % 20 - 10) * 15, y: P.y + (Math.floor(i / 20) - 7) * 15, xp: 1, hue: 45, r: 5, wob: i });
  }
  if (kind === 'player') { keepE.forEach(e => G.E.push(e)); }
  const snap = () => JSON.stringify([G.E.map(e => [e.x, e.y, e.r, e.hp, e.frozen, e.slowT, e.tier]),
                                     G.GEM.length, P.x, P.y, P.hearts]);
  const tm = ctx.getTransform().toString(), s0 = snap(), t0 = G.t;
  // [iframe, dashT, flash, moving]
  const player = [[0, 0, 0, 0], [1.2, 0, 0, 1], [0, .2, 0, .6], [0, 0, .1, 3]];
  for (let i = 0; i < 24; i++) {
    const [inv, dash, fl, mv] = kind === 'player' ? player[i % 4] : [0, 0, 0, 0];
    P.iframe = inv; P.dashT = dash; P.flash = fl; P.moving = mv;
    for (const e of G.E) e.wob = i * .41;
    G.t = t0 + i * .037; draw();
  }
  P.iframe = 0; P.dashT = 0; P.flash = 0; P.moving = 0; G.t = t0;
  const r = { tm: ctx.getTransform().toString() === tm, same: snap() === s0, n: G.E.length };
  G.E.length = 0; keepE.forEach(e => { e.wob = 0; G.E.push(e); });
  G.GEM.length = 0; G.boss = null;
  return r;
}
"""

def main():
    httpd, port = serve()
    fails = []

    def check(ok, msg):
        print(("  ✅ " if ok else "  ❌ ") + msg)
        if not ok:
            fails.append(msg)

    with sync_playwright() as pw:
        b = pw.chromium.launch(channel=BROWSER_CHANNEL)
        c = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                          is_mobile=True, has_touch=True, locale="en-US")
        c.add_init_script("let seed=4242; Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);")
        pg = c.new_page()
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(f"http://127.0.0.1:{port}/index.html")
        pg.wait_for_function("typeof start==='function' && typeof G!=='undefined'", timeout=60000)
        info = pg.evaluate(SETUP)
        build = pg.evaluate("BUILD")
        print(f"版本 {build}｜敵人半徑 {info['r']}｜DPR {info['dpr']}")

        print("A. 不該變的東西沒變")
        s0 = pg.evaluate(STATE)
        inv = pg.evaluate(INVARIANT)
        s1 = pg.evaluate(STATE)
        check(s0 == s1, "draw() 40 次（各種蹦跳相位）之後，敵人/玩家遊戲狀態逐欄位不變")
        check(inv["before"] == inv["after"], f"draw() 前後變換矩陣相同（save/restore 有配對）：{inv['after']}")

        print("B. 效果真的畫得出來")
        import math
        ground = pg.evaluate(MEASURE, 0.0)          # sin(0)=0 → 貼地
        high = pg.evaluate(MEASURE, math.pi)        # sin(π/2)=1 → 最高點
        print(f"  影子加深：貼地 {ground['dark']:.1f}／最高點 {high['dark']:.1f}")
        check(ground["dark"] >= 35, f"貼地時影子讓地面變暗 ≥ 35（實測 {ground['dark']:.1f}）")
        check(high["dark"] <= ground["dark"] * 0.75,
              f"最高點的影子變淡到 ≤ 貼地的 75%（{high['dark']:.1f} vs {ground['dark']:.1f}）")
        if ground["topPx"] is None or high["topPx"] is None:
            check(False, "找得到身體頂端")
        else:
            rise = (ground["topPx"] - high["topPx"]) / ground["dpr"]
            check(rise >= 0.2 * ground["R"],
                  f"最高點時身體頂端往上移 ≥ 0.2R（實測 {rise:.1f}px，R={ground['R']:.1f}）")
        still = pg.evaluate(PLAYER, 0)
        moving = pg.evaluate(PLAYER, 1)
        check(still == 0, f"主角站著不動時不跳（三個時間點畫素差 {still}）")
        check(moving > 0, f"主角移動時會跳（三個時間點畫素差 {moving}）")
        print("C. 邊角")
        for kind in ["boss", "super", "states", "crowd", "player"]:
            r = pg.evaluate(EDGE, kind)
            check(r["tm"] and r["same"], f"{kind}：矩陣平衡＝{r['tm']}、遊戲狀態不變＝{r['same']}（敵 {r['n']}）")
        print("D. 主角的臉不能被質感蓋到")
        w = pg.evaluate("""() => {
          const cnt = (c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0;
            for (let i = 0; i < d.length; i += 4) if (d[i+3] > 200 && d[i] >= 240 && d[i+1] >= 240 && d[i+2] >= 235) n++;
            return n; };
          const ring = (c) => { const d = c.getContext('2d').getImageData(0, 0, 144, 144).data; let n = 0;
            for (let y = 0; y < 144; y++) for (let x = 0; x < 144; x++) {
              const r = Math.hypot(x + .5 - 72, y + .5 - 72); if (r < 47 || r > 49.5) continue;
              const i = (y * 144 + x) * 4; if (d[i+3] > 120 && (d[i] + d[i+1] + d[i+2]) / 3 < 110) n++; }
            return n; };
          const e = clayBody('hsl(282,27%,53%)', false);
          return { hero: cnt(clayBody('#9dc5b1', true)), enemy: cnt(e), ring: ring(e) };
        }""")
        check(w["hero"] == 0, f"主角貼圖沒有新增的亮白點（{w['hero']} 個，應為 0）")
        check(w["enemy"] >= 40, f"敵人貼圖有反光點（{w['enemy']} 個 ≥ 40）")
        check(w["ring"] >= 400, f"敵人貼圖的深色外框還在（{w['ring']} 個 ≥ 400；v0.9.83 為 480）")
        check(not errs, f"沒有 pageerror（{errs[:2]}）")
        b.close()
    httpd.shutdown()

    if fails:
        print(f"\n❌ 失敗 {len(fails)} 項")
        sys.exit(1)
    print("\n✅ 全部通過")


if __name__ == "__main__":
    main()
