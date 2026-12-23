# Monitor Amazon prices in Google Sheets

[简体中文](amazon.zh-CN.md) · [Blueprint import](../examples/workflows/README.md) · [Data handling](../PRIVACY.md)

Use the API key modules, Make Code and Google Sheets. The preview scenario has no Gmail module. Only use pages you may access and follow the site's terms. Start with two products and keep scheduling off while you check the results.

```mermaid
flowchart LR
  A[Watchlist and History] --> B[Validate and deduplicate]
  B --> C[One request per product]
  C --> D[Check product, seller and price]
  D --> E[Append to History]
  E -->|Verified price drop| F[Preview in Alerts]
```

## 1. Pick a starting point

- [Snapshot](../examples/workflows/amazon-snapshot.blueprint.json) reads Markdown and extracts display text. Check the page manually before relying on a displayed price.
- [Batch check](../examples/workflows/amazon-batch.blueprint.json) reads two product pages with real requests. The `simulation` field uses a made-up previous price for a preview when extraction succeeds. This scenario has no storage or email.
- For comparisons across runs, follow the next steps. The workbook initializer and the monitor are **separate scenarios**.

## 2. Create a test workbook

Import [Create sheet](../examples/workflows/amazon-create-sheet.blueprint.json), connect Google Sheets and click **Run once**. Each run creates a new spreadsheet. Save the returned `spreadsheetId` or copy the part between `/d/` and `/edit` in the Sheets URL.

Open **Watchlist** and edit the sample rows. Keep the original tabs, IDs, header row and column order. **History** holds observations. **Alerts** filters History for `price_drop` and includes previews.

| Enabled | Label | Product URL | Drop threshold |
| --- | --- | --- | --- |
| TRUE | Sample 1 | https://www.amazon.co.jp/-/en/dp/B00MNV8E0C | 10% |
| TRUE | Sample 2 | https://www.amazon.co.jp/-/en/dp/B00O869KJE | 10% |

Use the full product URL with a ten-character ASIN. Enter `10%` or `0.10`. A blank threshold defaults to 10%. A bare numeric value of `10` is invalid. The first enabled valid row for each market and ASIN wins. See module 2's `skipped` array for duplicate rows, bad URLs or invalid thresholds. Disable unwanted rows before testing.

## 3. Capture a baseline

1. Import [Monitor in preview](../examples/workflows/amazon-monitor-preview.blueprint.json) into another empty scenario. If you use a different app ID, [generate matching files](../examples/workflows/README.md) first.
2. In **8 · Sheet ID** replace `YOUR_SPREADSHEET_ID` with the ID alone. Leave `emailMode` at `PREVIEW`. Use the same Google connection in **1** and **6**, and the same Crawl API key connection in **13** and **4**. Numbers refer to module IDs in these JSON files.
3. Click **Run once**. Check `activeCount` in **2**, inspect the returned product and price in **5**, then check **History**. The first valid offer normally has `Status = ok`, `Decision = baseline` and an empty Previous cell. An empty Alerts tab is expected.
4. Run again when you want a new observation. The monitor compares the latest valid quote by timestamp for the **same marketplace, ASIN, currency, requested country and seller ID**. It excludes failed observations and conflicting latest quotes. A different seller without comparable history starts a new offer.

## 4. Check the drop calculation

This [synthetic result](../examples/results/price-drop.json) uses invented prices. A previous price of ¥720 and a current price of ¥648 produce a drop of `(720 − 648) / 720 = 10%`. At a 10% threshold, History shows `Change = −10%`, `Decision = price_drop` and `Delivery mode = PREVIEW`. A change from ¥720 to ¥649 falls short. A repeat observation at ¥648 after ¥648 produces no alert.

To reproduce the boundary case offline, run `node --test tests/examples.test.mjs` from the repository root with Node.js 24+. This executes the exported preview logic against a local HTML fixture without contacting Amazon, Google or Make.

| Status or decision | How to interpret it |
| --- | --- |
| `recorded` | A comparable quote was recorded without a qualifying drop. |
| `new_offer` | Other prices exist, but this offer has no matching reference. |
| `blocked`, `task_incomplete`, `incomplete_html` | Check the task and page response. Do not treat missing data as a zero price. |
| `asin_changed`, `variant_changed`, `unverified_offer` | Verify the product variant and active seller. |
| `conflicting_prices`, `currency_mismatch` | Inspect the price evidence and storefront. The row is excluded from future comparisons. |

The monitor checks the displayed product price. Shipping, taxes, coupons, account-specific discounts and the final checkout total can differ. Storefront layouts can change. Check **Price source**, **Quoted price**, **Seller ID**, **Price check** and **Compared UTC** before scheduling.

## 5. Optional Gmail delivery

Import the [Gmail variant](../examples/workflows/amazon-monitor-gmail.blueprint.json) separately and reuse the sheet ID and connections. Connect Gmail in **7**. The default recipient is `alerts@example.invalid`. Check the preview in **History** or **Alerts** first. Email text is in Chinese.

Only when you intend to send real messages, set an authorized recipient and change **8 → emailMode** to `LIVE`. Gmail requires `LIVE`, `dispatch = SEND` and `decision = price_drop` together. A History row is appended before the Gmail step. `SEND` records routing intent. Check the Gmail step's execution to confirm delivery to Gmail. Keep only one monitor scheduled against a workbook to avoid duplicate observations.
