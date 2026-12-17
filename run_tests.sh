#!/bin/bash
# GOO BLASTER 一鍵測試。改完 index.html 就跑這支，全綠才算完成。
#
# 用法：
#   bash run_tests.sh            # 平行跑（同時上限見 GOO_JOBS），效能測試最後單獨跑
#   bash run_tests.sh quick      # 只跑最關鍵的 5 支
#   GOO_JOBS=24 bash run_tests.sh  # 改同時執行上限（預設＝CPU 核心數×3；0＝不設限，全部同時開）
#
# 需要：python3 + playwright + chromium、node + playwright

set -u
REPO="$(cd "$(dirname "$0")" && pwd)"
GAME_DIR="${GOO_GAME_DIR:-/home/claude/goo/game}"   # 測試用的 HTTP server 根目錄
LOG="${TMPDIR:-/tmp}/goo-tests"
# 同時執行上限（2026-12-15）：補回舊分支 44 支後全套 101 支。4 核容器上 100 個 Chromium 同時開，
# 不加任何負載也有 59 支紅——35 支連瀏覽器都啟動不了（180 秒逾時）、11 支瀏覽器當掉，量到的是機器不是遊戲。
# 預設核心數×3（4 核＝12 支）仍遠超核心數，「平行＋滿載」的壓力還在。
JOBS="${GOO_JOBS:-$(( $(nproc 2>/dev/null || echo 4) * 3 ))}"
[ "$JOBS" -gt 0 ] 2>/dev/null || JOBS=100000

mkdir -p "$GAME_DIR" "$LOG"
rm -rf "${LOG:?}"/*
cp "$REPO/index.html" "$GAME_DIR/index.html" || { echo "找不到 index.html"; exit 1; }

echo "版本：$(grep -o "BUILD='[^']*'" "$REPO/index.html" | head -1)"
echo "測試根目錄：$GAME_DIR"
echo "同時執行上限：$JOBS"

# 語法先過，不然後面 33 支都會用同一個原因失敗
if ! node "$REPO/tests/syntax_check.js"; then echo "❌ 語法檢查沒過"; exit 1; fi
# 平行跑的測試若共用同一個 HTTP 埠，後開的會 Address already in use（看起來像負載造成的偶發紅字）
if ! python3 "$REPO/tests/port_check.py"; then echo "❌ 測試埠重複"; exit 1; fi

if [ "${1:-}" = "quick" ]; then
  PY="py_test9 py_ab_base py_bullet_density py_i18n py_cjk_scan py_v0927 py_native_store py_save_code py_v0930"
  JS=""
else
  PY="py_50levels py_ab_base py_audit_fixes py_balance py_boss_skin py_boss_time \
      py_btn_conflict py_bullet_density py_card_pool py_cards_fix py_cjk_scan \
      py_i18n py_i18n_new py_lang_attr py_laser_boss py_layout_fit py_level_audit \
      py_meta py_range_music py_spawn py_touch_real py_ui_edge py_ui_fixes \
      py_v0926_edge py_v0927 py_native_store py_save_code py_lv5_stress py_test9 py_v0930 \
      py_polaroid py_regen_cap py_boot_sel py_card_hp_weight py_revive_fx py_nuke_calm \
      py_shell py_lifeline py_depth_fx py_stage_view py_candy_buttons py_hit_jiggle py_hit_spark py_kill_splat py_kill_stop py_coin_count py_nav_labels py_audio_unlock py_perf_hud py_results_hud \
      py_soft_ui py_audio_quality py_l10n_context py_revive_collision py_dash_protection py_visible_target \
      py_range_reach py_range_ui py_report_export py_field_ui py_enemy_weight py_shop_pacing py_world_story \
      py_upgrade_queue py_fire_trail py_chapter_health py_ordinary_shot_pace py_nuke_cinematic py_readability \
      py_clay_depth py_nuke_icon py_boss_solid py_dash_cadence py_build_slots py_garden py_garden_design \
      py_garden_context py_garden_tabs py_selection_feedback py_bottom_nav py_viewport_layout py_no_scroll \
      py_screen_states py_privacy_entry py_garden_world py_garden_quest py_garden_timer py_garden_stale_rows py_garden_focus py_garden_village \
      py_garden_festival py_garden_feedback py_garden_level_timer py_music_scenes py_victory_audio py_town_home py_home_jelly py_adventure_jelly py_upgrades_jelly py_garden_jelly py_settings_jelly"
  # ↑ 第二行起的 44 支：v0.9.41～83 在原始 repo 寫的預設套件測試，2026-12-15 自 codex/soft-world-ui 補回。
  JS="test5 test6 test8 test9 test10 test11 testaudio testlead"
  # ⚠ 效能測試不能跟其他 36 支搶 CPU：平行時整台機器只剩個位數 FPS，
  #   連「有同伴 vs 沒同伴」的相對比較都失去解析度（2.6 fps vs 1.6 fps
  #   在 8 秒裡只差兩幀）。所以它排在平行批次「之後」單獨跑。
  SOLO="py_v0927_perf"
  # 診斷型測試（跑很久、要嚴格的同批次對照）不進預設套件，需要時單獨跑：
  #   py_v0927_ab_lv1（第1關 A/B）／py_lv5_diag／py_lv5_growth／py_card_pool
  #   py_art_perf（同批 FPS 對照，--baseline <commit>）／diagnose_progression（零強化 vs 滿強化進程）
  #   render_audio_samples（輸出 WAV 給人耳聽）／check_runner_checkpoint（Windows 報告檔鎖定，其他平台 SKIP）
fi

cd "$REPO"
throttle(){ while [ "$(jobs -rp | wc -l)" -ge "$JOBS" ]; do wait -n 2>/dev/null || true; done; }
for t in $PY; do
  throttle
  ( timeout 900 python3 "tests/$t.py" > "$LOG/$t.log" 2>&1; echo "$? $t" >> "$LOG/RESULT" ) &
done
for t in $JS; do
  throttle
  ( timeout 900 node "tests/$t.js" > "$LOG/$t.log" 2>&1; echo "$? $t" >> "$LOG/RESULT" ) &
done
wait

for t in ${SOLO:-}; do
  echo "（單獨跑效能測試 $t，避免被其他測試搶 CPU）"
  timeout 900 python3 "tests/$t.py" > "$LOG/$t.log" 2>&1; echo "$? $t" >> "$LOG/RESULT"
done

echo
echo "========== 結果 =========="
sort -k2 "$LOG/RESULT"
echo "=========================="
FAILED=$(grep -cv '^0 ' "$LOG/RESULT" || true)
if [ "$FAILED" -gt 0 ]; then
  echo "❌ 失敗 $FAILED 支："
  grep -v '^0 ' "$LOG/RESULT"
  echo "詳細記錄在 $LOG/"
  echo
  echo "⚠ 先確認不是「平行負載造成的偶發逾時」——"
  echo "  單獨重跑一次那一支；若單獨跑會過，代表測試本身寫了固定 sleep，"
  echo "  請照 AGENTS.md 第 3 節把它改成輪詢，而不是放寬逾時了事。"
  exit 1
fi
echo "✅ 全部通過（$(wc -l < "$LOG/RESULT") 支）"
