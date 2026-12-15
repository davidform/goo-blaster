#!/usr/bin/env python3
"""測試用 HTTP 埠不可重複 —— 2026-12-15 新增，run_tests.sh 開跑前先檢查。

為什麼：整套測試是平行跑的，每支測試各自開一個本機 HTTP server。兩支用同一個埠，
後開的那支會「Address already in use」直接掛掉——而且只在兩支剛好同時跑時才發生，
單獨重跑一定綠，看起來就像「負載造成的偶發失敗」。實際查到 5 組撞埠
（py_v0927/py_lifeline、py_candy_buttons/py_hit_spark、py_hit_jiggle/py_stage_view、
py_save_code/py_ab_lifeline、py_boss_skin/py_card_hp_weight）。
用 port 0（讓系統挑）的測試不受影響，不列入檢查。
"""
import re, sys, pathlib
from collections import defaultdict

seen = defaultdict(list)
for f in sorted(pathlib.Path(__file__).resolve().parent.glob('*.py')):
    for m in re.finditer(r'^\s*(?:ROOT\s*=.*;\s*)?PORT\s*=\s*(\d+)', f.read_text(encoding='utf-8'), re.M):
        seen[int(m.group(1))].append(f.name)
dup = {p: fs for p, fs in seen.items() if len(set(fs)) > 1}
if dup:
    for p, fs in sorted(dup.items()):
        print(f"❌ 埠 {p} 被多支測試共用：{', '.join(sorted(set(fs)))}")
    sys.exit(1)
print(f"埠檢查 OK（{len(seen)} 個固定埠，無重複）")
