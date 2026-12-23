# 用 Google Sheets 监控亚马逊竞品价格

[English](amazon.en.md) · [工作流导入方法](../examples/workflows/README.zh-CN.md) · [数据处理说明](../PRIVACY.zh-CN.md)

准备 Nstdata 的 API Key 连接、Make Code 和 Google Sheets。预览版不含 Gmail 模块。请仅抓取有权访问的页面并遵守站点条款。建议从两个商品开始，核对结果前保持定时运行关闭。

```mermaid
flowchart LR
  A[读取监控清单和历史] --> B[校验并去重]
  B --> C[逐个提交抓取]
  C --> D[核对商品、卖家和报价]
  D --> E[追加历史记录]
  E -->|确认降价达标| F[在 Alerts 预览]
```

## 1. 选择起点

- [单品快照](../examples/workflows/amazon-snapshot.blueprint.json)从 Markdown 中提取页面展示的文字，适合快速查看商品信息。使用报价前请对照商品页。
- [批量检查](../examples/workflows/amazon-batch.blueprint.json)真实请求两个商品页。提取成功后，`simulation` 字段用模拟的上次报价演示降价效果。这个场景不写表，也不发邮件。
- 要比较不同时间的报价，请继续下面的步骤。**建表和日常监控是两个独立场景**。

## 2. 新建一份测试表

导入[初始化表格](../examples/workflows/amazon-create-sheet.blueprint.json)，连接 Google Sheets，点击一次 **Run once**。每运行一次就会新建一份表格。保存输出的 `spreadsheetId`，也可以从表格网址中复制 `/d/` 与 `/edit` 之间的部分。

打开 **Watchlist**，修改两行示例商品。保留原工作表、工作表 ID、表头和列顺序。**History** 存放每次观测结果，**Alerts** 自动筛选 History 中 `price_drop` 的记录，包含提醒预览。

| Enabled | Label | Product URL | Drop threshold |
| --- | --- | --- | --- |
| TRUE | Sample 1 | https://www.amazon.co.jp/-/en/dp/B00MNV8E0C | 10% |
| TRUE | Sample 2 | https://www.amazon.co.jp/-/en/dp/B00O869KJE | 10% |

输入带有十位 ASIN 的完整商品网址。阈值填 `10%` 或 `0.10`，留空默认 10%。数值 `10` 超出有效范围。同站点、同 ASIN 只处理第一条启用的有效记录。模块 2 的 `skipped` 会列出重复项、错误网址或无效阈值的行号。测试前可取消不需要监控的行。

## 3. 写入第一笔有效报价

1. 在另一个空白场景导入[监控预览版](../examples/workflows/amazon-monitor-preview.blueprint.json)。若私有 App ID 不同，先[生成匹配的文件](../examples/workflows/README.zh-CN.md)。
2. 在 **8 · Sheet ID** 中将 `YOUR_SPREADSHEET_ID` 换成上一步得到的 ID，只填 ID。保持 `emailMode = PREVIEW`。模块 **1** 和 **6** 选择同一 Google 连接，模块 **13** 和 **4** 选择同一 Nstdata API Key 连接。数字对应蓝图中的模块 ID。
3. 点 **Run once**。先在模块 **2** 看 `activeCount`，再到 **5** 核对商品和价格，最后打开 **History**。第一笔有效报价通常显示 `Status = ok`、`Decision = baseline`，Previous 为空。这时 Alerts 没有降价记录是正常的。
4. 再次运行时，工作流按时间找出**同站点、同 ASIN、同币种、同请求国家、同卖家 ID** 的上次有效报价。失败记录和最新时间相同但相互冲突的报价不参与比较。切换卖家后，如果该卖家没有可比记录，就建立新的基准。

## 4. 验证降价判断

这份[模拟输出](../examples/results/price-drop.json)使用虚构的价格。上次 ¥720，本次 ¥648，降幅为 `(720 − 648) / 720 = 10%`。阈值为 10% 时，History 会显示 `Change = −10%`、`Decision = price_drop`、`Delivery mode = PREVIEW`。如果从 ¥720 降到 ¥649，降幅未达标。如果上一笔已是 ¥648，本次仍为 ¥648，也不会重复提醒。

想在本地复现这个临界值，可在仓库根目录用 Node.js 24 或更高版本运行 `node --test tests/examples.test.mjs`。测试直接执行导出的预览版逻辑，输入为本地模拟 HTML，不会请求亚马逊、Google 或 Make。

| 状态或判断 | 如何处理 |
| --- | --- |
| `recorded` | 已记录可比报价，降幅未达标。 |
| `new_offer` | 已有其他报价，当前报价还没有匹配的历史记录。 |
| `blocked`、`task_incomplete`、`incomplete_html` | 查看任务状态和页面内容，缺失价格不能按零元处理。 |
| `asin_changed`、`variant_changed`、`unverified_offer` | 核对是否跳转到其他规格，以及当前卖家是否可确认。 |
| `conflicting_prices`、`currency_mismatch` | 检查价格来源和站点币种，这类记录会排除在后续比较之外。 |

监控读取页面展示的商品价格。运费、税费、优惠券、个人折扣和结算金额可能不同，页面结构也可能变化。定时运行前请抽查 **Price source**、**Quoted price**、**Seller ID**、**Price check** 和 **Compared UTC**。

## 5. 可选的 Gmail 邮件提醒

单独导入 [Gmail 版](../examples/workflows/amazon-monitor-gmail.blueprint.json)，沿用表格 ID 和连接，在 **7** 中连接 Gmail。默认收件人为 `alerts@example.invalid`。先在 **History** 或 **Alerts** 中核对中文邮件预览。

确定需要实际发信时，填写获准接收邮件的地址，将 **8 → emailMode** 改为 `LIVE`。必须同时满足 `LIVE`、`dispatch = SEND` 和 `decision = price_drop` 才会进入 Gmail。工作流先写表，再执行 Gmail。表中的 `SEND` 代表计划投递，实际执行结果请检查 Gmail 模块。同一份表只启用一个定时监控场景，避免重复写入。
