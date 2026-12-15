# 送給 GPT-6.3 Astra 的設計需求（原文）

另外附了 3 張截圖（目前主畫面英文、德文、冒險頁英文），以及目前的小鎮 SVG 程式碼與整份 CSS（這裡省略，可從 index.html 取得）。

```text
You are a senior mobile game UI designer. Produce THREE distinct visual-design mockups for the HOME screen of "GOO BLASTER".

ABOUT THE GAME
- A paid (one-time purchase) mobile action game: the player is a cute jelly slime that blasts candy-themed goo monsters. Played by children and adults. Ships as ONE offline HTML file (Canvas game + HTML/CSS menus), wrapped as an Android WebView app and on itch.io.
- The owner is unhappy with the current interface, buttons, layout and overall polish. They will pick ONE of your three directions; it will then be implemented step by step into the real game.
- Screenshots attached: (1) current Home, English; (2) current Home, German; (3) current Adventure (stage select) tab, English. The Home screen is the first thing a player sees.

WHAT THE HOME SCREEN MUST CONTAIN (same information and behaviour as now)
1. Title "GOO BLASTER" and a candy-coin wallet chip (🍬 + number, e.g. 1,240).
2. A town map with SIX tappable places, each with a building/landmark and a text label: Adventure gate (castle), Candy Garden (house + plots), Candy Shop, Picnic parade, Ripple pond, Starlight grove. The map fills most of the screen.
3. Two small resource chips on the map: 🌱 seeds and 🌸 petals (numbers).
4. A small story-goal strip is allowed (title + one sentence), but optional.
5. A small version label "v0.9.99".
6. A bottom navigation bar with 5 tabs, icon + label: Adventure, Upgrades, Home, Garden, Settings. Home is the current tab. Icons are line icons (current ones are simple 24x24 SVG paths; you may redraw them).

HARD CONSTRAINTS (a mockup that breaks any of these is unusable)
- Each mockup is ONE self-contained HTML document: inline CSS and inline SVG only. NO external requests of any kind: no CDN, no web fonts, no <img src> URLs, no @import, no external scripts. Use a system font stack. Emoji are allowed.
- Designed for a phone in portrait at 390x844 CSS px, but must not break at 320x568 or on a 1024x768 tablet (use flexible layout; no horizontal scroll).
- Every tappable element >= 44x44 CSS px. Text contrast >= WCAG AA (4.5:1 for body text, 3:1 for large text).
- 11 languages. Include a tiny inline script: read ?lang= from the URL (default en) and fill every nav label and place label from this table (use the strings EXACTLY; the \u00ad soft hyphens are intentional, so use textContent and CSS `hyphens: manual`). Labels must never overflow, overlap each other, or break in the middle of a word except at the soft hyphens. Mark label elements with data-k attributes so they can be tested.
  STRINGS = {"en": {"nav": ["Ad­ven­ture", "Up­grades", "Home", "Garden", "Set­tings"], "places": ["Ad­ven­ture", "Candy Garden", "Candy Shop", "Picnic parade", "Ripple pond", "Starlight grove"]}, "zh-Hant": {"nav": ["冒險", "強化", "主畫面", "庭院", "設定"], "places": ["冒險", "糖果庭院", "糖果屋", "野餐遊行", "漣漪池塘", "星光樹林"]}, "zh-Hans": {"nav": ["冒险", "强化", "主画面", "庭院", "设置"], "places": ["冒险", "糖果庭院", "糖果屋", "野餐游行", "涟漪池塘", "星光树林"]}, "ja": {"nav": ["冒険", "強化", "ホーム", "庭", "設定"], "places": ["冒険", "お菓子の庭", "キャンディショップ", "ピクニック行進", "さざ波の池", "星明かりの森"]}, "ko": {"nav": ["모험", "강화", "홈", "정원", "설정"], "places": ["모험", "사탕 정원", "캔디 상점", "소풍 행진", "물결 연못", "별빛 숲"]}, "de": {"nav": ["Aben­teu­er", "Ver­bes­sern", "Start", "Garten", "Op­tio­nen"], "places": ["Aben­teu­er", "Bonbongarten", "Bonbonladen", "Picknickparade", "Wellenweiher", "Sternenhain"]}, "fr": {"nav": ["Aven­ture", "Amé­lio­rer", "Accueil", "Jardin", "Ré­gla­ges"], "places": ["Aven­ture", "Jardin sucré", "Confiserie", "Parade pique-nique", "Étang des rides", "Bois étoilé"]}, "es": {"nav": ["Aven­tu­ra", "Mejoras", "Inicio", "Jardín", "Ajustes"], "places": ["Aven­tu­ra", "Jardín de caramelos", "Tienda de dulces", "Desfile de pícnic", "Estanque de ondas", "Arboleda estelar"]}, "it": {"nav": ["Av­ven­tu­ra", "Po­ten­zia­men­ti", "Home", "Giar­di­no", "Opzioni"], "places": ["Av­ven­tu­ra", "Giardino di caramelle", "Negozio di caramelle", "Parata picnic", "Stagno increspato", "Bosco stellato"]}, "pt-BR": {"nav": ["Aven­tu­ra", "Me­lho­ri­as", "Início", "Jardim", "Ajustes"], "places": ["Aven­tu­ra", "Jardim de doces", "Loja de doces", "Desfile de piquenique", "Lago das ondas", "Bosque estrelado"]}, "ru": {"nav": ["При­клю­че­ние", "Улуч­ше­ния", "Глав­ная", "Сад", "На­строй­ки"], "places": ["При­клю­че­ние", "Конфетный сад", "Магазин сладостей", "Парад пикников", "Пруд с рябью", "Звёздная роща"]}}
  ("places" order: gate, garden, shop, picnic, pond, stars.)
- Children play this: NO gacha, loot boxes, countdown timers, "limited time", purchase prompts, red notification badges, or any pressure-to-spend element.
- Keep it light: each HTML document under 45 KB.

DESIGN DIRECTIONS
Make the three clearly different from each other and clearly better than the current screen (the current one is flat sage-green/cream, small labels, generic buttons). Suggested axes: (A) a refined, premium evolution of the current calm style; (B) a bold, glossy "jelly candy" style (squishy buttons with depth, saturated but tasteful colours); (C) a storybook / illustrated style. You may choose different directions if you believe they are better for a paid kids' action game, but explain why. The town art can be redrawn in SVG. The current town SVG code and the full current CSS are given below for reference (design tokens, fonts, sizes).

OUTPUT
Return JSON matching the schema. For each mockup: a short English id (a, b, c), a name, a concept written in Traditional Chinese (2-4 sentences, for the non-technical owner: the feel, and what changes from today), the main palette as hex colours, and the complete HTML document.
```
