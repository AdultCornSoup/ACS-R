# 糖果王國設定集

糖果王國目前已在遊戲中的原創角色、道具、關卡與小遊戲。內容整理自 PR #1～#42、#57、#60、#61、#76 和現有程式，只收已經做出來的東西。

- 新增或修改糖果王國內容時，請在同一個 PR 更新這份文件。
- 沒列在這裡的內容，不代表可以刪除或替換，請先確認。
- 數值以程式為準，這裡只記重點。

## 總覽

| 類型 | 內容 |
|---|---|
| 可玩角色 | 諾亞 → 兔行者 → 超新星諾亞 |
| NPC | 兔二弟、力力、[廣場居民](#廣場居民) 14 位（另有 5 位已備好圖，尚未登場） |
| 只在設定中出現 | The☆Crystal兔 |
| 寵物 | 兔二弟 |
| 敵人（中秋限定） | 月餅怪、流沙月餅怪、中毒特殊月餅、月餅大王 |
| 武器與外觀 | 二弟的閻魔刀、無形 |
| 道具 | 力力的祝福、力力的禮物、兔二弟寵物蛋 |
| 稱號 | 二弟認可的BRO |
| 小遊戲 | 猜拳、神秘挑戰「一百層月餅塔」、朕的糖果罐、聖誕三消 |
| 只在小遊戲中出現 | 刁民糖（朕的糖果罐）、Iris 和 Rem（聖誕三消） |
| 挑戰與關卡 | 二弟的試煉、地獄試煉、消滅月餅怪大作戰 |
| 地圖 | 主城廣場（`prontera_plaza`）、月糖森林（`mooncake_grove`） |

## 畫風（重要）

所有糖果王國的新素材都以**月糖森林**和**諾亞**為標準。畫新東西前，先打開這兩份素材對照。

- 月糖森林：[mooncake_scene.webp](assets-src/mooncake/mooncake_scene.webp)
- 街道與城鎮：[六個時段的街道參照](#街道與城鎮的畫風)
- 諾亞：[body_noah_bag_m.png](ro-survivors-frontend-2026-12-02/assets/parts/body_noah_bag_m.png)（要搭配同名的 `.pal.png` 調色盤看）、[職業圖示](ro-survivors-frontend-2026-12-02/assets/icons/job_noah.png)

**製作方法**：改畫風、套用到整份圖集、給繪圖 AI 的指令範本，都在[絨毛畫風教學](docs/plush-art-style.md)。

**場景與建築**：審美觀念、格局規則、用色和檢查表，都在[場景美術教學](docs/candy-scene-style.md)。

從這兩份素材整理出的重點：

- **質感**：細緻像素畫。圓潤、柔軟、蓬鬆，像絨毛玩偶。
- **輪廓**：用角色主色的深色版描邊，避免純黑和尖銳的線條。粉紅角色用深玫瑰色（約 `#a54d68`），力力用深靛藍（`#2b2963`），月餅怪用焦糖棕（`#8a5522`）。
- **角色與道具**：粉紅（約 `#f8b1bb`）配奶油白（約 `#fae2d7`），金色只當點綴。
- **場景**：藍紫色草地（約 `#5c7ea1`、`#9394bc`）配粉紫樹叢，像夜晚的童話森林。粉紅主角站在上面會很顯眼。
- **常用元素**：愛心、櫻花、蝴蝶結、蕾絲、棒棒糖、蘑菇、星星、微光。
- **表情**：可愛但淡定，例如諾亞和兔二弟的瞇眼。

### 街道與城鎮的畫風

甜蜜之地的街道以下面六張圖為準，主城、建築和城鎮小物件都照這個風格畫。[主城廣場](#主城廣場)是第一個照這個風格做的地圖。

六張圖是同一條街、同一個角度，只有天空、光線和燈光不同。色碼是從圖上取樣的中位數，對色調用，不必逐點照抄。

| 時段 | 天空上方 | 天空下方 | 石板路 | 紫屋頂 | 粉屋頂 | 石牆 | 草木 | 木門 |
|---|---|---|---|---|---|---|---|---|
| [黎明前](assets-src/candy-street/pre-dawn.webp) | `#4a6ac9` | `#f2a9e2` | `#bda7e7` | `#b69ef1` | `#e2a6dc` | `#ecd0de` | `#809197` | `#cb99a1` |
| [早晨](assets-src/candy-street/morning.webp) | `#f58fbd` | `#fdbbd4` | `#e1bedb` | `#c9a7f1` | `#f2add6` | `#fadfd8` | `#8e9c84` | `#d9a194` |
| [上午](assets-src/candy-street/late-morning.webp) | `#be93e6` | `#fcbad8` | `#ddbcdd` | `#c6a7f2` | `#f0acd8` | `#f9ded9` | `#8b9a86` | `#daa094` |
| [正午](assets-src/candy-street/noon.webp) | `#ccaefa` | `#e5c8fc` | `#d1b9f0` | `#ceb1fb` | `#f8b9e7` | `#fbe4e5` | `#93a58d` | `#daa89f` |
| [下午](assets-src/candy-street/afternoon.webp) | `#6797f0` | `#cfb5f9` | `#c4aad9` | `#bca2f2` | `#eca7d3` | `#f8dad3` | `#859680` | `#dda08d` |
| [夜晚](assets-src/candy-street/night.webp) | `#2c3ea8` | `#5d74de` | `#ae9ee8` | `#ab98f3` | `#daa0de` | `#e6cbe5` | `#798999` | `#c394a4` |

- **整體色調**：粉、紫、奶油白為主，藍色和綠色是配角，木頭與燈光用暖色。
- **建築**：圓潤厚實的瓦片屋頂、奶油色石牆、拱形木門和拱窗。每棟用不同的屋頂顏色區分，例如粉、紫、藍、綠。
- **植物**：櫻花、紫藤、玫瑰、繡球花，開得茂密，成團成簇。
- **裝飾**：蝴蝶結、愛心、兔子標誌、蕾絲、格紋。
- **甜點藏在小地方**：例如餅乾踏石、茶點桌，不要整棟房子都變成糖果。
- **天體**：太陽是黃寶石配水晶花瓣，月亮是粉彩水晶，星星是彩色糖果般的五角星。
- **描邊**：用物件主色的深色版，和角色一樣避免純黑。

做成遊戲素材時：

- 這六張是街景透視圖，不能直接當地圖。主城要照這個風格另外做 3D 模型和貼圖，平面地圖則畫成和月糖森林相同視角的俯視圖。
- 貼圖和底圖以**正午**的均勻光線為準，窗戶和路燈先畫成熄燈。長影子、月光和燈光不要畫死在底圖上，時段色調和發光另外疊上去。
- 石板路要比參照圖暗一些，諾亞和其他淺色角色站上去才看得清楚。

## 角色

### 諾亞

粉紅色的兔子，全能型可玩職業。花 30,000 水晶解鎖，整個帳號永久有效。

| 階段 | 名稱 | 外觀特色 |
|---|---|---|
| 一轉 | 諾亞 | 粉紅兔子 |
| 二轉 | 兔行者 | 腳下有平鋪的粉金愛心蕾絲魔法陣 |
| 進階 | 超新星諾亞 | 保留兔行者光圈，背後再加糖果星雲光環 |

- **四種形態**：依武器自動切換。空手時沒有道具，近戰提粉色公事包，遠程運粉紅蕾絲愛心籃球，普攻也會丟出籃球。裝備二弟的閻魔刀時，改為親手持刀，平時刀自然垂下、斜指前下方，手臂斜伸到護手，刀柄順著刀身穿過手心、手指在下面包住，攻擊時舉過頭往前劈。
- **體質**：全素質 +10，可裝備所有武器，武器限定的被動也都能觸發。
- **專屬放逐**：「諾亞不喜歡這個」，局內升級時可不限次數移除不要的技能卡。
- **倒地動作**：先做 `><` 表情轉圈，再倒下。
- **兔行者光圈**：腳下的愛心蕾絲魔法陣平鋪在地面上慢慢轉動，外圈是蕾絲和愛心，內圈是奶油金色圓盤。粉金光帶和金色愛心前後環繞諾亞：前半圈在身前，後半圈被身體擋住。兩側有星光。[參照圖](assets-src/noah-aura/rabbit-walker.webp)
- **超新星光圈**：背後的蕾絲邊金環，環裡是棒棒糖漩渦星雲，頂端掛著水晶月亮，五顆糖果星星沿著金環移動。環掛在諾亞背上，會跟著他轉身：正面時在身後，側面時變窄並靠向背側，背面時在鏡頭這一側，星雲變淡以免擋住諾亞。
- **光圈素材**：和諾亞同樣大小的像素，由 [build-noah-aura.py](scripts/build-noah-aura.py) 產生。
- **光圈開關**：兔行者光圈和超新星光圈可以分別關閉。

原創技能（以下都是被動）：

| 階段 | 分支 | 技能 |
|---|---|---|
| 一轉 | 全能被動 | 兔兔全能之力、星光迅捷、精準直覺、超新星體質、次元擴張 |
| 一轉 | 全能被動 | 哈亞酷（冷卻縮減）→ 摸頭哈亞酷（所有冷卻再縮短，滿級減半） |
| 二轉 | 兔行武神 | 連環兔踢、武神兔盾 |
| 二轉 | 兔行大賢 | 星兔共鳴、月兔靈契 |
| 二轉 | 兔行影射手 | 兔影穿心、毒兔潛襲 |

來源：PR #16、#17、#18、#21、#22、#23、#29、#31、#40、#42　程式：[standalone-noah.js](ro-survivors-frontend-2026-12-02/standalone-noah.js)

### 兔二弟

躺在噴泉廣場的粉紅兔，自稱「朕」，把認可的人叫「BRO」。圍著白色毛領，胸前有一顆愛心。

- **口頭禪**：「總有刁民想害朕！」
- **廣場功能**：主持二弟的試煉和地獄試煉，也能從他的對話選「🎮 小遊戲」，進入「朕的糖果罐」和「聖誕三消」。鏡頭轉到後方時會看到他的背面。
- **招式**：胡蘿蔔流星雨、兔兔震地波、蘿蔔飛彈連射、雷霆追擊、十字斬擊。

**寵物兔二弟**　首次通過二弟的試煉後取得，設定上是「二弟分出的一道分身」。

- 受到致命傷時保留 1 HP 並短暫無敵，每場還能滿血復活。
- 主動技能「總有刁民想害朕！」（R 鍵或觸控按鈕）：震退並暈眩周圍敵人，自己短暫減傷。親密度達到忠誠時擴大為全螢幕。
- 忠誠時全素質 +20、最大 HP +20%，結算經驗值和掉寶率都變成 2 倍。

來源：PR #3、#6、#7、#9、#10、#20　程式：[standalone-erdi.js](ro-survivors-frontend-2026-12-02/standalone-erdi.js)、[standalone-erdi-skill.js](ro-survivors-frontend-2026-12-02/standalone-erdi-skill.js)

### 力力

噴泉廣場的藍眼哈士奇，愛玩也愛決鬥，討厭吃月餅。

- **外觀**：靛藍色毛配奶油粉臉和肚子，不穿衣服。[核准的四方向圖](assets-src/lili/standing.png)

- **台詞**
  - 開始猜拳：「決鬥!!」
  - 猜拳輸給玩家：「你贏了!而我!輸了!!!」
  - 猜拳贏過玩家：「你很遜A」
  - 本週次數用完：「下禮拜再回來吧 我要準備去找二弟論道了 啾咪~」
  - 請玩家打月餅：「我不喜歡吃月餅，因為他們超派！！幫我解決他們！！！」
- **廣場功能**：猜拳、神秘挑戰、消滅月餅怪大作戰、打開力力的禮物。

來源：PR #2、#24、#36、#37、#60　程式：[standalone-lili.js](ro-survivors-frontend-2026-12-02/standalone-lili.js)

### 廣場居民

噴泉廣場和南門的服務 NPC，2026 年 12 月起換成糖果王國的毛絨玩偶。名稱、位置和功能沿用原本的 NPC，只換外觀。每位都有八個方向和輕微的呼吸動作。

![廣場居民與預備角色](docs/images/candy-npc.png)

| 職務 | 玩偶 | 特徵 | 圖集 |
|---|---|---|---|
| 遠征隊長 | 狼 | 右眼有疤，破損紅披風用薄荷糖別針固定，背著劍 | `npc_knight` |
| 礦石商人 | 海獺 | 抱著虹彩貝殼 | `npc_vendor` |
| 武器商人 | 白熊 | 雪花藍圍巾 | `npc_weapons` |
| 鐵匠 | 鯨魚 | 皮圍裙、鐵鎚、臉上有煤灰，表情很兇 | `npc_smith` |
| 珠寶商 | 喜鵲 | 金色眼睛，胸前別著星星 | `npc_jeweler` |
| 事蹟記錄者 | 烏龜 | 頭上長嫩芽，拿鉛筆和記事本 | `npc_minister` |
| 寵物管理員 | 狗 | 藍色領巾和金鈴鐺 | `npc_petkeeper` |
| 節慶主持人 | 兔子 | 一耳垂下，戴花、抱著花束 | `npc_lantern_girl` |
| 預設組合卡普拉 | 貓 | 粉紅女僕裝 | `npc_kafra` |
| 造型師 | 狐狸 | 綠眼睛、白毛領 | `npc_stylist` |
| 圖書館員 | 貓頭鷹 | 金框單片眼鏡、紅皮書。技能測試場共用這份圖 | `npc_librarian` |
| 郵差 | 烏鴉 | 斜背郵差包，裝著愛心信 | `npc_postman` |
| 特殊副本負責人 | 大象 | 粉紅大蝴蝶結 | `npc_dungeon` |
| 塔之守護者 | 布丁熊 | 頭頂焦糖布丁、鮮奶油和櫻桃，黃色領子，瞇瞇眼。會在崗位附近跑來跑去 | `npc_tower` |

![布丁熊的站姿與跑步](docs/images/candy-npc-tower.png)

**已備好圖，尚未登場**：招魂師（白鴿）、修女（羊）、神父（鹿）、酒館老闆（袋鼠）、園丁鳥居民。等教會、酒館等區域做出來再放。

**還是 RO 外觀**：聖誕老人。

- 原圖在 [assets-src/candy-npc](assets-src/candy-npc)，由 [build.py](scripts/candy-npc/build.py) 產生圖集，對應關係寫在 [npcs.json](scripts/candy-npc/npcs.json)。
- **遠征隊長的全套動作**已備好，尚未在遊戲裡使用：站立、走路、備戰、攻擊、受傷、坐下、倒下，圖集是 `expedition_captain`。攻擊是空手短拳，畫四個方向給八個方向共用，倒下只有正面。疤眼在自己的右側，不可左右翻轉。核准的影格在 [assets-src/expedition-captain](assets-src/expedition-captain)，由 [build-captain.py](scripts/candy-npc/build-captain.py) 組成圖集。廣場上的隊長仍用 `npc_knight`。
- **布丁熊**由 [build-pudding.py](scripts/candy-npc/build-pudding.py) 組成圖集：站姿來自 `assets-src/candy-npc/pudding.webp`，八方向跑步（每方向 8 格、每格 95 毫秒）來自已核准的 [assets-src/pudding-bear](assets-src/pudding-bear)，像素原樣複製。跑步圖另存成 `tower_bear_run`，進廣場才下載，不佔開場下載量。
- **布丁熊亂跑**的規則在 [standalone-roaming-npc.js](ro-survivors-frontend-2026-12-02/standalone-roaming-npc.js) 開頭的 `TOWER_BEAR`：以原本的位置 (-652, 408) 為中心、半徑 150，連跑 1 到 3 段後休息。玩家靠近或要交談時會停下來看著玩家，選單開著時不動。只在自己的畫面上跑，不經過伺服器，所以每位玩家看到的位置不同。他是目前唯一會隨鏡頭轉換方向圖的廣場居民。
- 序章婚禮的大臣改用 `npc_minister_guest`，保留原本的人類外觀，免得烏龜出現在 RO 劇情裡。

### The☆Crystal兔

尚未登場。目前只知道二弟的閻魔刀是從他那裡偷來的。

### 角色關係

- 力力會去找二弟論道，兩人也是神秘挑戰的兩位可選主角。
- 二弟從 The☆Crystal兔 那裡偷了閻魔刀，再借給他認可的 BRO。

## 小遊戲

### 猜拳

找力力玩剪刀、石頭、布。每贏一次，隨機一項素質永久 +10。每個角色每週最多贏 10 次，週一重置。輸和平手不扣次數。

來源：PR #2　程式：[standalone-lili.js](ro-survivors-frontend-2026-12-02/standalone-lili.js)

### 神秘挑戰：一百層月餅塔

單人的下樓梯遊戲，從力力的選單進入。選二弟或力力，從第 1 層一路下到第 100 層。

- **操作**：左右移動，走出邊緣就落到下一層。可以跳躍閃避，按「下」能穿過腳下的樓梯。支援鍵盤和觸控。
- **愛心**：開始有 3 顆，最多 5 顆。撞到敵人、尖刺或掉落失誤會少 1 顆。
- **安全層**：每 10 層一個。愛心用完後，可以從最近的安全層繼續。
- **加分**：踩月餅怪的頭、撿星星、紅蘿蔔和骨頭。二弟撿紅蘿蔔、力力撿骨頭時分數較高。越快通關，獎勵分越多。
- **終點**：第 100 層踩扁大月餅，「月光大門」就會打開。
- **積分榜**：前 10 名，只存在玩家自己的瀏覽器。
- **獎勵**：單局達 5,000 分可獲得 1 個力力的祝福，不限次數，同一局只給一次。

八個章節：

| 樓層 | 章節 | 特色 |
|---|---|---|
| 1–12 | 糖霜玄關 | 入門 |
| 13–25 | 粉紅兔梯 | 出現紅蘿蔔 |
| 26–40 | 藍莓狗道 | 出現骨頭 |
| 41–55 | 蛋黃彈簧 | 彈簧平台 |
| 56–70 | 芝麻夜路 | 會碎裂的平台 |
| 71–85 | 蓮蓉滑階 | 會左右滑動的平台 |
| 86–95 | 五仁暴風 | 尖刺和碎裂平台 |
| 96–100 | 月光大門 | 最終章與大月餅 |

來源：PR #24、#36　程式：[介面](ro-survivors-frontend-2026-12-02/standalone-mystery-challenge.js)、[關卡與規則](ro-survivors-frontend-2026-12-02/standalone-mystery-challenge-sim.js)、[積分榜](ro-survivors-frontend-2026-12-02/standalone-mystery-challenge-board.js)　素材：[minigames/mystery-challenge](ro-survivors-frontend-2026-12-02/minigames/mystery-challenge)

### 朕的糖果罐

單人的糖果合成遊戲，從兔二弟的對話選「🎮 小遊戲」→「🍬 朕的糖果罐」進入。諾亞坐在棉花糖雲上丟糖，兩顆一樣的糖碰在一起就合成下一級，一路合到戴皇冠的兔二弟。糖滿出罐口就結束。

- **操作**：左右滑動瞄準、放開丟下。鍵盤用方向鍵、空白鍵、C（閻魔刀）、X（不要這顆）。
- **合成順序**：星星糖 → 草莓軟糖 → 薄荷糖 → 蜜柑軟糖 → 汽水果凍 → 巧克力餅乾 → 愛心籃球 → 彩虹棒棒糖 → 諾亞 → 力力 → 兔二弟。兩隻兔二弟相碰會變成超新星。
- **連鎖**：連續合成會提高倍率，8 連鎖進入「糖分爆發」，分數加倍。
- **技能卡**：升級時三選一，共 20 張，名稱多取自諾亞、力力和兔二弟的原創技能。
- **閻魔刀**：合成會充能，滿了可以劃一刀，斬掉沿路的糖。
- **刁民糖**：混進罐子佔位置的搗蛋鬼，在牠旁邊合成就能趕走。
- **局外成長**：糖晶、皇家糖果舖、任務、稱號和每日一罐，都只在這個小遊戲裡使用，不影響主遊戲數值，也不發主遊戲獎勵。
- **排行榜**：前 10 名，上榜時可以自由登記名字（最多 12 個字）。只存在玩家自己的瀏覽器。

#### 使用的素材

取自現有的糖果王國素材：

| 用在 | 原始素材 |
|---|---|
| 夜晚背景 | 月糖森林 [mooncake_scene.webp](assets-src/mooncake/mooncake_scene.webp) 的樹叢、蘑菇、棒棒糖、路燈、水晶和草地，重新拼成橫幅夜景 |
| 諾亞（丟糖、各種動作） | [body_noah_m.png](ro-survivors-frontend-2026-12-02/assets/parts/body_noah_m.png) |
| 兔二弟（躺著、起身、招式） | [npc_erdi.png](ro-survivors-frontend-2026-12-02/assets/sprites/npc_erdi.png)、[erdi.png](ro-survivors-frontend-2026-12-02/assets/sprites/erdi.png) |
| 力力 | [npc_lili.png](ro-survivors-frontend-2026-12-02/assets/sprites/npc_lili.png) |
| 閻魔刀 | [katana_art.png](assets-src/enma/katana_art.png)、[katana_icon.png](assets-src/enma/katana_icon.png) |
| 技能卡上的諾亞 | [job_noah.png](ro-survivors-frontend-2026-12-02/assets/icons/job_noah.png) |
| 超新星的碎裂音效 | [enma_shatter.wav](ro-survivors-frontend-2026-12-02/assets/sounds/enma_shatter.wav)（二弟的閻魔刀，轉成 MP3） |

為這個小遊戲新做的素材：

| 素材 | 內容 |
|---|---|
| 糖果 | 8 種有表情的糖果，以及諾亞、力力、兔二弟的圓滾滾版本（平靜、開心、驚訝、擠壓表情，附耳朵與皇冠） |
| 特別的糖 | 彩虹糖、包盜賊頭巾的甘草糖「刁民糖」（得意與驚慌表情） |
| 場景道具 | 蕾絲糖果罐、蕾絲墊、緞帶、棉花糖雲 |
| 圖示 | 20 張技能卡圖、糖晶、禮物、胡蘿蔔、閃電、愛心、星星、花瓣等特效小圖 |
| 標題字 | 糖霜質感的「朕的糖果罐」，直式與橫式各一：[logo1.png](assets-src/candy-jar/logo1.png)、[logo2.png](assets-src/candy-jar/logo2.png) |
| 音樂與音效 | 由程式即時合成，沒有音檔（碎裂音效除外） |
| 字型 | Chiron GoRound TC 的子集，SIL OFL 1.1 授權：[授權全文](ro-survivors-frontend-2026-12-02/minigames/candy-jar/FONT-LICENSE.txt) |

所有圖片收在 [atlas.webp](ro-survivors-frontend-2026-12-02/minigames/candy-jar/atlas.webp) 和 [scene.webp](ro-survivors-frontend-2026-12-02/minigames/candy-jar/scene.webp)，用 [build-candy-jar.py](scripts/build-candy-jar.py) 可以重新產生。

來源：PR #57　程式：[入口](ro-survivors-frontend-2026-12-02/standalone-candy-jar.js)、[規則](ro-survivors-frontend-2026-12-02/standalone-candy-jar-sim.js)、[畫面](ro-survivors-frontend-2026-12-02/standalone-candy-jar-view.js)、[介面](ro-survivors-frontend-2026-12-02/standalone-candy-jar-main.js)、[排行榜](ro-survivors-frontend-2026-12-02/standalone-candy-jar-board.js)　素材：[minigames/candy-jar](ro-survivors-frontend-2026-12-02/minigames/candy-jar)

### 聖誕三消

單人三消遊戲，全名「糖果王國 聖誕三消」，從兔二弟的對話選「🎮 小遊戲」→「🎄 聖誕三消」進入。在 8x8 的棋盤上拖曳糖果，三顆一樣連成一線就會消除。

- **關卡**：18 關，在步數內完成目標就過關。目標有收集糖果、融冰、解開縫線、拆禮物。另有不限步數的療癒模式。
- **三消糖果**：草莓愛心、蜂蜜星星、草莓蛋糕、薄荷糖果、紫藤花朵、薑餅月亮、巧克力餅乾。
- **特殊球**：橫的四顆變橫線糖，直的四顆變直線糖，2x2 變紙飛機，L 或 T 型變炸彈，五顆一線變月光夢境糖。兩顆特殊球互換會有更大的效果。
- **Iris**：白兔，紅色蝴蝶結、紅眼睛，抱著星星。能量集滿後送出一顆月光夢境糖。
- **Rem**：巧克力色的兔兔，金色眼睛，抱著禮物。能量集滿後送出一顆炸彈。
- **道具**：糖果槌、洗牌、加 5 步、提示、魔法棒、餵兔兔（馬卡龍）。
- **獎勵**：過關得到鑽石和道具，都只在這個小遊戲裡使用，不影響主遊戲，也不發主遊戲獎勵。進度存在玩家自己的瀏覽器。
- **連消的字**：「Q彈！」「好甜！」「超療癒！」「果凍大爆發！」「聖誕奇蹟！」，做成包奶油糖霜邊的果凍字，會像布丁一樣晃。

#### 使用的素材

| 素材 | 內容 |
|---|---|
| [candies.png](assets-src/candy-match3/art/candies.png) | 七種糖果、月光夢境糖、Iris、Rem、愛心禮物 |
| [special.png](assets-src/candy-match3/art/special.png) | 特殊球和道具 |
| [effects.png](assets-src/candy-match3/art/effects.png)、[gem.webp](assets-src/candy-match3/art/gem.webp) | 特效小圖、鑽石 |
| [cover-tall.webp](ro-survivors-frontend-2026-12-02/minigames/candy-match3/img/cover-tall.webp)、[cover-wide.webp](ro-survivors-frontend-2026-12-02/minigames/candy-match3/img/cover-wide.webp) | 封面：聖誕雪地、薑餅屋、糖果城堡，以及 Iris 和 Rem |
| [room-tall.webp](ro-survivors-frontend-2026-12-02/minigames/candy-match3/img/room-tall.webp)、[room-wide.webp](ro-survivors-frontend-2026-12-02/minigames/candy-match3/img/room-wide.webp)、[room-play.webp](ro-survivors-frontend-2026-12-02/minigames/candy-match3/img/room-play.webp) | 選關和關卡背景：坐在蛋糕捲上的 Iris 和 Rem |
| [audio](ro-survivors-frontend-2026-12-02/minigames/candy-match3/audio) | 聖誕 8-bit 配樂，以及消除、落地、特殊球、過關等音效。音效為專案原創 |
| 字型 | Fusion Pixel 12px（介面）和 Chiron GoRound TC（連消的字），都是 SIL OFL 1.1 授權，[授權全文](assets-src/candy-match3/fonts) |

來源：PR #76　原始碼：[關卡與數值](assets-src/candy-match3/src/data.js)、[規則與介面](assets-src/candy-match3/src/main.js)、[連消的字](assets-src/candy-match3/src/pops.js)、[封面](assets-src/candy-match3/src/cover.js)、[聲音](assets-src/candy-match3/src/audio.js)　改完執行 [build-candy-match3.py](scripts/build-candy-match3.py) 重新產生頁面　入口：[standalone-candy-match3.js](ro-survivors-frontend-2026-12-02/standalone-candy-match3.js)

## 主城廣場

整座城市的格局、分區和製作順序在[城市規劃](docs/candy-city-plan.md)。這一節只講已經完成的廣場。

玩家進入遊戲後的噴泉廣場，地圖代號沿用 `prontera_plaza`。地形、建築、貼圖、碰撞和小地圖全部重做，不含 RO 場景素材。NPC 的外觀和位置沒有改。

| 方位 | 內容 |
|---|---|
| 道路系統 | 淺色小石板鋪設的南北大道（`|x|≤13`）、東西大道（`|z|≤12`）與噴泉環道（半徑 `31～57`），兩側帶連續路緣石、交會處相通，道路全段淨空不放擺設，和紫色廣場鋪面清楚區隔 |
| 中央 | 三層噴泉，頂端是戴皇冠的粉紅兔玩偶；外圈環道淨空，北側對稱設 2 座半徑 15 的圓形櫻花樹島（矮石圈配繡球花）與背靠樹島、面向噴泉的 2 張長椅 |
| 北 | 大台階前對稱 1 對路燈，通往城堡前庭（兩側各 1 張面向中央的長椅與 1 棵柏樹），南北大道直抵愛心大門（目前不能進入） |
| 西 | 東西大道經 1 對路燈、小河拱橋與跨路玫瑰拱門通往對岸；河岸內側有 1 張面向河流的長椅，對岸兩棟小屋以餅乾踏石小徑連到西側道路 |
| 東 | 東西大道經 1 對路燈通往東側跨路玫瑰拱門；藍色茶館前方偏北處有 1 組半徑 14 以內的陽傘茶座，不伸進東西大道 |
| 南 | 南半部保留給 NPC 活動與留白；南北大道上設可踩踏的愛心地磚，兩側分設 2 對對稱路燈，盡頭為跨路玫瑰拱門 |
| 四周 | 八棟瓦頂小屋（都不能進入），每棟門口都有寬約 6 的餅乾踏石與石板小徑直連廣場鋪面或西側道路；籬笆只圍院子、遇門前小徑開口，繡球花沿籬笆內側、屋牆兩側與河岸成排種植 |

- 畫風依照[街道與城鎮的畫風](#街道與城鎮的畫風)。門、窗、花台、旗幟和蝴蝶結直接取自正午參照圖。
- **BGM**：目前播放〈Candy Kingdom Plaza (Morning Version)〉（[candy_plaza_morning.mp3](ro-survivors-frontend-2026-12-02/assets/bgm/candy_plaza_morning.mp3)），專案擁有者重製的版本，2 分 22 秒，循環播放。只在主城廣場播放，劇情和城堡關卡仍用 `prontera`。
- **保留的舊 BGM**：〈甜蜜之地的午後〉（[candy_plaza.mp3](ro-survivors-frontend-2026-12-02/assets/bgm/candy_plaza.mp3)），原創三拍子圓舞曲，2 分 21 秒。主題開頭往上跳六度，代表兔子一跳再慵懶滑下來。樂器取樣來自 CC0 授權的 VSCO 2 CE，音樂盒由程式合成。[樂譜與編曲](scripts/candy-plaza/music/theme.py)。要換回來，把 `assets/manifest.json` 的 `bgm.candy_plaza` 改成 `bgm/candy_plaza.mp3`，再更新 `startup-packs.json` 的 `manifestHash`。
- 外觀重點：櫻花樹由亮、中、暗三層花簇組成；道路用暖奶油色小石塊，廣場用薰衣草、長春花藍、玫瑰紫三種圓石；噴泉環道有玫瑰與淡紫色環紋、蕾絲石圈；南側兩塊空地各有一朵可踩踏的櫻花地磚；屋頂有老虎窗；台階鋪玫瑰色地毯。
- 影子帶淡紫色，由 `shadow.png` 變暗、`light.png` 補色，避免灰黑。
- 貼圖是正午均勻光、熄燈狀態。晝夜變化和燈光尚未製作。
- 遊戲把玩家限制在八角形範圍內（`main` 裡的 `inPlaza`），格局與自動檢查（[candy-plaza.test.mjs](tests/candy-plaza.test.mjs)）配合這個範圍設計：道路碰撞格全可走、出生點可達全部 17 位 NPC 與四方地標、10 盞路燈成對對稱且同側間距 ≥ 40、道具外緣距 NPC ≥ 10、總面數低於 85,000。
- 修改格局：編輯 [build.py](scripts/candy-plaza/build.py) 的 `layout()`、`paint_ground()` 與 `walk_mask()`，再依序執行 `python3 scripts/candy-plaza/build.py` 和 `python3 scripts/candy-plaza/pack.py`。需要 numpy、scipy、opencv 和 Pillow。貼圖畫法在 [textures.py](scripts/candy-plaza/textures.py)。

## 挑戰與關卡

### 二弟的試煉

單人挑戰，撐過 30 秒就過關，被技能打中 6 次就失敗。二弟在試煉中是無敵的。

獎勵：稱號「二弟認可的BRO」，每個角色首次通關另得兔二弟寵物蛋。

### 地獄試煉

通過二弟的試煉後開放。同樣要撐 30 秒，但技能一開始就是最強形態，碰到二弟或任何攻擊一次就失敗。

獎勵：每個角色首次通關獲得二弟的閻魔刀。

來源：PR #3、#7　程式：[standalone-erdi.js](ro-survivors-frontend-2026-12-02/standalone-erdi.js)

### 消滅月餅怪大作戰

力力委託的 10 分鐘戰鬥關卡，主要用來練 JOB 等級。

月餅怪一族設定為**中秋限定**敵人，不是糖果王國的常駐敵人。目前程式沒有日期限制，關卡全年都能進入。

- **入場**：JOB 40 以上。每個角色目前有 1 次免費，之後每次 100,000 水晶。
- **地圖**：月糖森林。藍紫色草地，有粉紫小徑、紫色樹叢、蘑菇、溪流和棒棒糖。
- **經驗**：BASE 0.1 倍，JOB 10 倍。
- **流程**：第 1～9 分鐘，每分鐘來一波月餅怪物潮，另有 10% 機率出現中毒特殊月餅。第 10 分鐘月餅大王登場，打倒他就通關。
- **掉落**：裝備固定為遊戲目前的最高 Tier，之後新增更高 Tier 時會自動跟上。

| 敵人 | 特色 | 必掉或特殊獎勵 |
|---|---|---|
| 月餅怪 | 近戰小怪 | 無 |
| 流沙月餅怪 | 遠程，噴流沙蛋黃 | 無 |
| 中毒特殊月餅 | 紫色身體加綠色光環，體型較大 | 1 件傳說或聖物裝備 |
| 月餅大王 | 最終頭目 | 1 件傳說或聖物裝備、1 個力力的禮物，另有 3% 機率掉隨機卡片 |

外觀：奶油金的圓月餅，花邊餅皮、短手短腳、珊瑚粉腮紅，背面有「菜」字。四種敵人共用同一份圖集。[核准的八方向圖](assets-src/mooncake/standing.png)

月餅大王的招式：月牙掌、圓月滾滾、滿月印（會在地上蓋出「菜」字）、流沙蛋黃砲、分你一塊（召喚月餅怪）。

來源：PR #37、#38、#39、#61　程式：[關卡](ro-survivors-frontend-2026-12-02/standalone-mooncake-stage.js)、[月餅大王](ro-survivors-frontend-2026-12-02/extensions/mooncake/king.js)

## 武器與道具

### 二弟的閻魔刀

「二弟從The☆Crystal兔那裏偷來的武器，具有斬裂次元之能」

通過地獄試煉後由二弟借給玩家。全職業都能裝備。

造型：細長的櫻花粉武士刀，粉紅刀柄縫著小花，金邊櫻花護手中央有一顆珍珠，刀身帶著花瓣紋。各職業手上的刀直接取自[道具大圖](assets-src/enma/katana_art.png)。

- **次元斬**：普攻變成前方 180° 的扇形斬擊，以俐落的一刀橫掃前方，隨後飄落櫻花瓣；被斬中的敵人會被櫻粉與淺藍的環狀斬痕包覆。
- **次元斬絕**：每攻擊 100 次觸發全螢幕斬擊，畫面伴隨空間破碎聲沿刀痕碎裂、露出次元縫隙後崩落，連續秒殺畫面上的非 BOSS 敵人。BOSS 改為緩速、減傷害並持續流血。
- **萬用**：視為符合所有武器類型，五色寶石都能鑲嵌。
- **外觀**：可當成武器外觀使用，不必實際裝備。
- **無形**：裝備閻魔刀時可選的外觀。隱藏刀身，只留櫻花花瓣在身邊飄落。

來源：PR #7～#11、#23、#25～#27、#32、#33　程式：[standalone-enma.js](ro-survivors-frontend-2026-12-02/standalone-enma.js)、[standalone-enma-formless.js](ro-survivors-frontend-2026-12-02/standalone-enma-formless.js)

### 力力的祝福

- **取得**：神秘挑戰單局達 5,000 分。
- **用途**：在鐵匠精煉 +4 至 +9 的二弟的閻魔刀時使用，每次消耗 1 個，保證成功。

來源：PR #36　程式：[standalone-lili-blessing.js](ro-survivors-frontend-2026-12-02/standalone-lili-blessing.js)

### 力力的禮物

- **取得**：打倒月餅大王得 1 個，通關後力力再送 1 個。
- **開箱**：在力力的選單開啟。1% 機率得到隨機卡片，99% 得到一件最高 Tier 的裝備。

來源：PR #37、#39　程式：[standalone-mooncake-stage.js](ro-survivors-frontend-2026-12-02/standalone-mooncake-stage.js)

## 介面名稱對照表（階段 7，暫定）

為了方便日後調整暫定名稱，以下列出遊戲名、主城與相關地點、貨幣的五語對照與本次改動檔案。所有程式內部代號（`prontera`、`prontera_plaza`、`prontera_field`、`kafra`、`ro-survivors.*`）與西班牙文翻譯查詢鍵皆維持原樣，僅變更畫面顯示文字。

### 遊戲名稱

| 繁中（zh-TW） | 英文（en） | 日文（ja） | 西文（es） | 葡文（pt-BR） |
|---|---|---|---|---|
| 糖果王國倖存者 | Candy Kingdom Survivors | キャンディ王国サバイバーズ | Candy Kingdom Survivors | Candy Kingdom Survivors |

### 主城與相關地點

進入主城載入畫面採「小字副標＋大字主標」兩行顯示；按鈕、提示、對話與地圖名一律使用短名。**噴泉廣場**不改。

| 項目 | 繁中（zh-TW） | 英文（en） | 日文（ja） | 西文（es） | 葡文（pt-BR） |
|---|---|---|---|---|---|
| 主城載入小字 | 甜蜜之地西部首都 | Western Capital of the Sweet Land | 甘美の地・西の都 | Capital occidental de la Tierra Dulce | Capital ocidental da Terra Doce |
| 主城短名 | 糖果王國 | Candy Kingdom | キャンディ王国 | Reino de los Dulces | Reino dos Doces |
| 南門 | 糖果王國南門 | Candy Kingdom South Gate | キャンディ王国南門 | Puerta Sur del Reino de los Dulces | Portão Sul do Reino dos Doces |
| 廣場 | 糖果王國廣場 | Candy Kingdom Plaza | キャンディ王国広場 | Plaza del Reino de los Dulces | Praça do Reino dos Doces |
| 原野 | 糖果王國原野 | Candy Kingdom Fields | キャンディ王国原野 | Campos del Reino de los Dulces | Campos do Reino dos Doces |
| 城堡 | 糖果王國城堡 | Candy Kingdom Castle | キャンディ王国城 | Castillo del Reino de los Dulces | Castelo do Reino dos Doces |
| 王座廳 | 糖果王國王座廳 | Candy Kingdom Throne Room | キャンディ王国玉座の間 | Sala del Trono del Reino de los Dulces | Salão do Trono do Reino dos Doces |
| 地下水道 | 糖果王國地下水道 | Candy Kingdom Culverts | キャンディ王国地下水路 | Alcantarillas del Reino de los Dulces | Esgotos do Reino dos Doces |
| 公會戰 | 糖果王國公會戰 | Candy Kingdom Siege | キャンディ王国攻城戦 | Asedio del Reino de los Dulces | Cerco do Reino dos Doces |
| 城主 | 糖果王國城主 | Candy Kingdom castle owner | キャンディ王国城主 | Dueño del Reino de los Dulces | Dono do Reino dos Doces |

### 貨幣

程式欄位仍為 `kafra`，畫面統一改名並於餘額旁加上固定水晶圖示（`.candy-crystal-icon`）。人物與公司（預設組合卡普拉、卡普拉職員、卡普拉公司）及其他系統名詞（水晶生命／強化／回復、黃水晶、水晶碎片、糖晶）皆不改。

| 繁中（zh-TW） | 英文（en） | 日文（ja） | 西文（es） | 葡文（pt-BR） |
|---|---|---|---|---|
| 水晶 | Crystals | クリスタル | Cristales | Cristais |

### 階段 7 修改檔案清單

- 核心翻譯與主程式：`ro-survivors-frontend-2026-12-02/build/soul_linker-JI7_ZzFw.js`、`ro-survivors-frontend-2026-12-02/build/main-B5fPZH1M.js`、`ro-survivors-frontend-2026-12-02/build/talents-C3qgea03.js`、`ro-survivors-frontend-2026-12-02/candy-ui.css`
- 獨立模組與多語表：`standalone-ui-en.js`、`standalone-ui-es.js`、`standalone-ui-ja.js`、`standalone-ui-pt-br.js`、`standalone-town.js`、`standalone-town-banners.js`、`standalone-town-war-news.js`、`standalone-guilds.js`、`standalone-guild-war.js`、`standalone-friends.js`、`standalone-mystery-challenge.js`、`standalone-party-ui.js`、`standalone-content.js`、`standalone-mooncake-stage.js`、`standalone-battle-controls.js`、`standalone-support-mail.js`、`standalone-wiki-library.js`
- 登入、轉移與網頁：`cloud-save.js`、`save-transfer.js`、`official-inbox.js`、`official-login.js`、`official-auth.js`、`official-challenge.html`、`authorize.html`、`talents.html`
- 補丁與測試同步：`scripts/custom-bundle-patches.json`、`tests/standalone-mooncake-stage.test.mjs`、`tests/standalone-content.test.mjs`、`tests/standalone-revive-perk.test.mjs`、`tests/revive-perk-browser.mjs`、`tests/guild-war.test.mjs`、`tests/guild-war-browser-steps.mjs`、`tests/game-friends-browser.mjs`、`tests/guild-browser-steps.mjs`、`tests/standalone-wiki-browser.mjs`、`tests/official-login-browser.mjs`

## 介面改版（介面去 RO 化，階段 0～8）

介面改版的第一階段「介面去 RO 化」已完成：階段 0 建立截圖對照，階段 1 主題基礎，階段 2 第一印象，階段 3 選單和視窗，階段 4 戰鬥介面，階段 5 手機版，階段 6 其他系統與獨立網頁，階段 7 五語名稱，階段 8 收尾。

- 介面樣式集中在 [candy-ui.css](ro-survivors-frontend-2026-12-02/candy-ui.css)，色票、元件、手機規則和踩過的坑整理在[介面規範](docs/candy-ui-style.md)。
- 截圖工具：[scripts/candy-ui/preview.mjs](scripts/candy-ui/preview.mjs)。
- 這次只換介面外觀和品牌。怪物、職業、技能圖示、道具圖、關卡圖和玩法都沒有動，下面列出還留著的 RO 內容。

### 下一階段待處理的剩餘 RO 內容清單

以下是階段 8 實際檢查 repo 後整理的清單。路徑以 `ro-survivors-frontend-2026-12-02/` 為準，另外註明的除外。

#### 怪物、Boss、MVP 與地圖／關卡美術

- 怪物、MVP 與寵物精靈圖：`assets/sprites/`（約 270 張 PNG，例如 `poring`、`drops`、`eddga`、`baphomet`、`angeling`）。
- 地圖：`assets/maps/` 裡除了已重做的主城廣場 `prontera_plaza` 和月糖森林 `mooncake_grove`，其餘仍是原有場景，例如 `prontera`、`prontera_field`、`prt_sewer`、`prt_throne`、`gl_chyard`、`gl_knt01`、`gl_prison1`。
- 遠征選單的關卡封面：`assets/stages/*.jpg`（例如 `prontera.jpg`、`sewer.jpg`、`glast_heim.jpg`）。
- BGM：`assets/bgm/` 共 24 首，只有主城廣場的 `candy_plaza.mp3` 是原創；劇情和城堡關卡仍用 `prontera.mp3`。原曲名「普隆德拉進行曲」（`Marcha de Prontera`）在 `build/soul_linker-JI7_ZzFw.js`。

#### 職業、技能圖示、道具與卡片圖示及名稱

- RO 職業體系與角色圖：`assets/parts/`（`body_swordsman`、`body_mage`、`body_knight`、`body_lord` 等），選角和建立角色畫面仍顯示這些職業。
- 技能圖示：`assets/icons/`（約 1,560 個）。道具圖：`assets/items/`（約 820 個）。卡片圖：`assets/cards/`（約 190 個）。
- 名稱裡有舊地名的道具：「普隆德拉卷軸」（原文 `Prontera Patrol Badge`）與劇情中的「普隆德拉巡邏隊徽章」，都在 `build/soul_linker-JI7_ZzFw.js`。

#### NPC 與人物／公司名稱

- 廣場 NPC 的外觀和位置沒有改（見「主城廣場」），多數仍是 RO 角色圖：`assets/sprites/npc_*.png`（例如 `npc_kafra`、`npc_smith`、`npc_guard`、`npc_knight`、`npc_princess`）。已換成糖果王國角色的只有兔二弟（`npc_erdi`）和力力（`npc_lili`）。
- 卡普拉人物與公司：「預設組合卡普拉」（`index.html`、`standalone-wiki-library.js`）、「卡普拉職員」「卡普拉公司」（`build/soul_linker-JI7_ZzFw.js`）。

#### 劇情對白與劇情稱呼

- `build/soul_linker-JI7_ZzFw.js` 譯表與 `build/main-B5fPZH1M.js` 的呼叫點：普隆德拉公主、普隆德拉菁英、向普隆德拉報告、普隆德拉巡邏隊徽章等劇情對白。
- `standalone-glast-heim-story.js`（第 339～341 行，普隆德拉王冠）與 `standalone-biolab-story.js`（第 1 行註解提到在 Prontera 見公主）。
- `standalone-ui-es.js`（第 1659 行）、`standalone-ui-ja.js`（第 1689 行）：同一句王冠劇情的西文、日文譯文。
- 這些是 RO 的故事，之後整段重寫。

#### 伺服器端 AI 圖書館員問答資料

- `server/guide-corpus.json`：約 247 行含舊名稱（普隆德拉、Prontera、卡普拉、RO Survivors 等）。
- `server/guide-model.mjs`（第 42、55、62、69、135 行）：提示詞裡的「RO Survivors」。
- `server/guide-rag.mjs`（第 6、234、248 行）：拒答訊息與「卡普拉點數」。
- `server/guide-lists.mjs`（第 223、302、324 行）：「卡普拉」「卡普拉點數」。

#### 法律聲明、製作名單與歷史更新公告

- `legal.html`、`credits.html`、標題頁下方的 Gravity 免責聲明（`index.html`）與「原作者為R大」。**只要遊戲仍含 RO 素材就必須保留**，而且要看得清楚。
- 已發布的舊更新公告：`build/main-B5fPZH1M.js` 內嵌的歷史更新紀錄、`release.json`、`release-translations.json`。

#### 程式內部代號與存檔／連線相容層

- `ro-survivors.*`、`ro-survivors:` 開頭的儲存鍵、事件名稱、房間名稱與通訊協定。
- 地圖代號 `prontera`、`prontera_plaza`、`prontera_field`，以及貨幣欄位 `kafra`。
- 這些不是畫面文字。若未來要遷移，必須另外設計存檔遷移與相容計畫，不可直接改名。

## 十字刺客技能美術

- **心靈震波**：四個波利高的糖璃月牙在目標身上命中，莓紫刃面透冰藍白；兩道較弱的斷弧和七片細晶隨後消退。波利有獨立淡紫殘影；未另外繪製的其他敵人只播放共用刀光與震波。不是投射技。
- **黑暗瞬間**：揮刀時五道葡萄紫糖霧月牙由身側同時射開，蜜桃粉切邊與一處奶油白主光，沿刀路化成黑紫霧。視覺約兩倍覆蓋，實際半徑仍為 155。刺客不位移。
- 兩招的 24×24 圖示由分站 `custom-assets/icons/` 覆蓋。透明 WebP 圖集在取得技能時預載，遊戲依既有命中事件取幀；不即時產圖、不改傷害、冷卻、命中或暈眩判定。
