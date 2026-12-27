# 糖果王國 NPC 互動試作

這是獨立試作，不會併入正式遊戲。用來驗證：NPC 能不能靠作息、關係、記憶和傳聞自己產生故事。

## 怎麼開

直接用瀏覽器打開：

`prototypes/npc-life/dist/npc-life.html`

這個檔案已內嵌圖片與音樂，按兩下就能離線執行。

若要改程式後重編：

```bash
node prototypes/npc-life/build.mjs
```

開發時也可以用本機伺服器打開 `prototypes/npc-life/index.html`（需要讀取專案裡第 4 節列出的素材）。

## 怎麼玩

- 電腦：方向鍵或 WASD 移動，靠近 NPC、店舖、H4 或南門後按 E／Enter，或點畫面。
- 手機：左下觸控圓盤移動，按「互動」。畫面寬 390 px 仍可使用。
- 時間：暫停、1 倍、3 倍、跳到下一時段。一天約現實 4 分鐘。
- H4 是玩家的家，靠近後互動可睡到隔天早晨。
- 麵包店可買麵包，也可偷拿。被看見會變成記憶與傳聞。
- 對話可選：閒聊、打聽八卦、送禮、解釋、邀請遠征。
- 南門出發遠征，最多帶 2 人。可提早撤退。
- 有人死後，可找白瓷走教堂，或找紫苑玩招魂。兩人都不在時，教堂改用自助捐獻箱。
- 糖果日報每天早晨更新，不標示傳聞真假。
- 人物頁只顯示玩家已經知道的事。
- 觀察模式可看完整好感、記憶、傳聞來源，並展開「為什麼」。
- 音樂預設關閉，按「音樂：關」才會播放。
- 系統選單可存檔、讀檔、重新開始。存檔鍵名以 `candy-npc-proto.` 開頭。

## 測試

```bash
node prototypes/npc-life/tests/01-determinism.mjs
node prototypes/npc-life/tests/02-twenty-seeds.mjs
node prototypes/npc-life/tests/03-resurrect-each.mjs
node prototypes/npc-life/tests/04-both-healers-dead.mjs
node prototypes/npc-life/tests/05-rumor-isolation.mjs
node prototypes/npc-life/tests/06-save-load.mjs
```

## 已知問題

- NPC 沿手動路點移動，不是完整尋路。若卡住超過約 18 秒，會被放到目的地。
- 遠征戰鬥是最小版本，只用來產生倒地、救援與死亡後果。
- 瀏覽器操作測試有使用除錯接口加速，細節見 `REPORT.md`。
- 觀察模式資訊很多，小螢幕需要捲動。
- 鎮民換色是改諾亞底圖調色盤的近似做法，臉與描邊有保留，但不是重畫。
