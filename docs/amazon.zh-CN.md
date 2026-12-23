# 用 Google Sheets 监控亚马逊竞品价格

[English](amazon.en.md) · [工作流导入方法](../examples/workflows/README.zh-CN.md) · [数据处理说明](../PRIVACY.zh-CN.md)

**[下载完整版工作流](../examples/workflows/amazon-monitor-gmail.blueprint.json)** · [获取建表请求正文](google-sheets-request.json)

一个 Make 场景即可完成批量抓取、历史价格对比、提醒预览和可选的 Gmail 投递。准备 Nstdata Crawl 的 API Key 连接、Make Code、Google Sheets 和 Gmail。测试期间保持定时运行关闭。请只抓取有权访问的页面并遵守站点条款。

```mermaid
flowchart LR
  A[读取监控清单和历史] --> B[校验并去重]
  B --> C[逐个抓取商品]
  C --> D[核对报价并比较价格]
  D --> E[追加历史记录]
  E -->|降价达标| F[在 Alerts 查看预览]
  E -->|降价达标且启用 LIVE| G[Gmail 发信]
```

## 1. 首次准备 Google 表格

已有按此结构创建的表格，可以沿用表格 ID，直接进入第 2 步。工作流会校验工作表的数字 ID 和表头，仅给空白标签页改名无法通过校验。

1. 在 Make 空白场景里临时添加一个 **Google Sheets → Make an API Call** 模块，选择有权创建表格的 Google 连接。
2. **Method** 选 `POST`，**URL** 填 `/spreadsheets`。添加请求头 `Content-Type`，值为 `application/json`。打开 [google-sheets-request.json](google-sheets-request.json)，将原始文件的完整内容复制到 **Body** 并保存模块。这份文件用作 [Google Sheets 建表请求](https://developers.google.com/workspace/sheets/api/reference/rest/v4/spreadsheets/create)的正文。
3. 右键点击模块，选择 **Run this module only**，只执行一次。每次执行都会新建一份表格。从响应正文保存 `spreadsheetId`，或复制表格网址中 `/d/` 与 `/edit` 之间的部分。
4. 移除临时模块，稍后在空白画布上导入监控工作流。日常运行只需保留监控场景。

## 2. 填写监控清单

打开 **Watchlist**，修改两行示例商品。保留各工作表的 ID、名称、表头和列顺序。**History** 存放每次观测结果，**Alerts** 自动筛选 History 中 `price_drop` 的记录并显示提醒预览。

| Enabled | Label | Product URL | Drop threshold |
| --- | --- | --- | --- |
| TRUE | Sample 1 | https://www.amazon.co.jp/-/en/dp/B00MNV8E0C | 10% |
| TRUE | Sample 2 | https://www.amazon.co.jp/-/en/dp/B00O869KJE | 10% |

输入带有十位 ASIN 的完整商品网址。阈值填 `10%` 或 `0.10`，留空默认 10%。数值 `10` 超出有效范围。同站点、同 ASIN 只处理第一条启用的有效记录。模块 2 的 `skipped` 会列出重复项、错误网址或无效阈值的行号。测试前可取消不需要监控的行。

## 3. 导入监控工作流并写入第一笔报价

1. 打开 [amazon-monitor-gmail.blueprint.json](../examples/workflows/amazon-monitor-gmail.blueprint.json)，点击 **Download raw file**。在空白画布选择 **… → Import blueprint**，导入该文件。若私有 App ID 与 `nstdata-crawl` 不同，请先[生成匹配的副本](../examples/workflows/README.zh-CN.md)。
2. 按下表配置连接和参数。数字对应蓝图中的模块 ID。

| 模块 | 设置 |
| --- | --- |
| 8 · 设置 | 将 `YOUR_SPREADSHEET_ID` 换成实际表格 ID，只填 ID。保留 `emailMode = PREVIEW` 和 `recipient = alerts@example.invalid`。 |
| 1 和 6 · Google Sheets | 选择同一个能读写目标表格的 Google 连接。 |
| 13 和 4 · Nstdata Crawl | 提交请求和读取结果使用同一个 API Key 连接。 |
| 7 · Gmail | 选择自己的 Gmail 连接，保留前面的过滤条件。 |

3. 保存并点 **Run once**。先在模块 **2** 看 `activeCount`，再到 **5** 核对商品和价格，最后打开 **History**。第一笔有效报价通常显示 `Status = ok`、`Decision = baseline`，Previous 为空。这时 Alerts 没有降价记录是正常的。
4. 再次运行时，工作流按时间找出**同站点、同 ASIN、同币种、同请求国家、同卖家 ID** 的上次有效报价。失败记录和最新时间相同但相互冲突的报价不参与比较。切换卖家后，如果该卖家没有可比记录，就建立新的基准。

## 4. 验证降价判断

这份[模拟输出](../examples/results/price-drop.json)使用虚构的价格。上次 ¥720，本次 ¥648，降幅为 `(720 − 648) / 720 = 10%`。阈值为 10% 时，History 会显示 `Change = −10%`、`Decision = price_drop`、`Delivery mode = PREVIEW`。如果从 ¥720 降到 ¥649，降幅未达标。如果上一笔已是 ¥648，本次仍为 ¥648，也不会重复提醒。

想在本地复现这个临界值，可在仓库根目录用 Node.js 24 或更高版本运行 `node --test tests/examples.test.mjs`。测试按默认预览设置执行完整版中的代码，输入为本地模拟 HTML，不会请求亚马逊、Google 或 Make。

| 状态或判断 | 如何处理 |
| --- | --- |
| `recorded` | 已记录可比报价，降幅未达标。 |
| `new_offer` | 已有其他报价，当前报价还没有匹配的历史记录。 |
| `blocked`、`task_incomplete`、`incomplete_html` | 查看任务状态和页面内容，缺失价格不能按零元处理。 |
| `asin_changed`、`variant_changed`、`unverified_offer` | 核对是否跳转到其他规格，以及当前卖家是否可确认。 |
| `conflicting_prices`、`currency_mismatch` | 检查价格来源和站点币种，这类记录会排除在后续比较之外。 |

监控读取页面展示的商品价格。运费、税费、优惠券、个人折扣和结算金额可能不同，页面结构也可能变化。定时运行前请抽查 **Price source**、**Quoted price**、**Seller ID**、**Price check** 和 **Compared UTC**。

## 5. 按需启用 Gmail 提醒

在当前场景保持 `PREVIEW`，即可在 **History** 或 **Alerts** 中查看中文邮件预览，不会发信。确定需要实际投递时，在 **8 → recipient** 填入获准接收邮件的地址，并将 **8 → emailMode** 改为 `LIVE`。

必须同时满足 `LIVE`、`dispatch = SEND` 和 `decision = price_drop` 才会进入 Gmail。工作流先写表，再执行 Gmail。表中的 `SEND` 代表计划投递，实际结果请检查模块 **7**。改回 `PREVIEW` 即可暂停发信，同时继续记录价格。
