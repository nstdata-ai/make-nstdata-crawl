# Monitor Amazon prices in Google Sheets

[简体中文](amazon.zh-CN.md) · [Blueprint import](../examples/workflows/README.md) · [Data handling](../PRIVACY.md)

**[Download the full workflow](../examples/workflows/amazon-monitor-gmail.blueprint.json)** · [Spreadsheet request body](google-sheets-request.json)

Use one Make scenario for batch checks, price history, alert previews and optional Gmail delivery. It requires the Nstdata Crawl API key modules, Make Code, Google Sheets and Gmail. Keep scheduling off while testing. Only access pages you are authorized to process and follow the site's terms.

```mermaid
flowchart LR
  A[Watchlist and History] --> B[Validate and deduplicate]
  B --> C[Fetch each listing]
  C --> D[Verify the offer and compare prices]
  D --> E[Append to History]
  E -->|Qualifying drop| F[Alerts in Sheets]
  E -->|Qualifying drop and LIVE| G[Gmail]
```

## 1. Prepare the spreadsheet once

If you already have a workbook created with this layout, use its ID and skip to step 2. The monitor checks the numeric tab IDs and header names. Renaming three blank tabs alone will fail these checks.

1. In an empty Make scenario, add a temporary **Google Sheets → Make an API Call** module and select a Google connection with spreadsheet creation access.
2. Set **Method** to `POST`, **URL** to `/spreadsheets` and a header named `Content-Type` to `application/json`. Open [google-sheets-request.json](google-sheets-request.json), copy its full raw contents into **Body** and save the module. This file is a [Google Sheets API request](https://developers.google.com/workspace/sheets/api/reference/rest/v4/spreadsheets/create).
3. Right-click the module and choose **Run this module only** once. Every execution creates a new spreadsheet. Save `spreadsheetId` from the response body or copy the part between `/d/` and `/edit` in the Sheets URL.
4. Remove the temporary module before importing the workflow into the empty canvas. You only need to keep the monitoring scenario.

## 2. Edit the watchlist

Open **Watchlist** and edit the sample rows. Preserve the tab IDs, names, header row and column order. **History** holds observations. **Alerts** filters History for `price_drop` and includes previews.

| Enabled | Label | Product URL | Drop threshold |
| --- | --- | --- | --- |
| TRUE | Sample 1 | https://www.amazon.co.jp/-/en/dp/B00MNV8E0C | 10% |
| TRUE | Sample 2 | https://www.amazon.co.jp/-/en/dp/B00O869KJE | 10% |

Use the full product URL with a ten-character ASIN. Enter `10%` or `0.10`. A blank threshold defaults to 10%. A bare numeric value of `10` is invalid. The first enabled valid row for each market and ASIN wins. See module 2's `skipped` array for duplicate rows, bad URLs or invalid thresholds. Disable unwanted rows before testing.

## 3. Import the monitor and capture a baseline

1. Download [amazon-monitor-gmail.blueprint.json](../examples/workflows/amazon-monitor-gmail.blueprint.json) with **Download raw file** and select **… → Import blueprint** on the empty canvas. If your app ID differs from `nstdata-crawl`, [generate a matching copy](../examples/workflows/README.md) first.
2. Configure the modules below. Numbers are the module IDs in the blueprint.

| Module | Setting |
| --- | --- |
| 8 · Settings | Replace `YOUR_SPREADSHEET_ID` with the ID alone. Keep `emailMode = PREVIEW` and `recipient = alerts@example.invalid`. |
| 1 and 6 · Google Sheets | Use the same Google connection with read and write access to the workbook. |
| 13 and 4 · Nstdata Crawl | Select the same API key connection for submission and result retrieval. |
| 7 · Gmail | Select your Gmail connection. Leave the filter in place. |

3. Save, click **Run once** and check `activeCount` in **2**. Inspect the product and price in **5**, then open **History**. The first valid offer normally has `Status = ok`, `Decision = baseline` and an empty Previous cell. An empty Alerts tab is expected.
4. Run again for another observation. The monitor compares the latest valid quote by time for the **same marketplace, ASIN, currency, requested country and seller ID**. It excludes failed observations and conflicting latest quotes. A seller without comparable history starts a new offer.

## 4. Check the drop calculation

This [synthetic result](../examples/results/price-drop.json) uses invented prices. A previous price of ¥720 and a current price of ¥648 produce a drop of `(720 − 648) / 720 = 10%`. At a 10% threshold, History shows `Change = −10%`, `Decision = price_drop` and `Delivery mode = PREVIEW`. A change from ¥720 to ¥649 falls short. A repeat observation at ¥648 after ¥648 produces no alert.

To reproduce the boundary case offline, run `node --test tests/examples.test.mjs` from the repository root with Node.js 24+. This executes the exported monitor in preview mode against a local HTML fixture without contacting Amazon, Google or Make.

| Status or decision | How to interpret it |
| --- | --- |
| `recorded` | A comparable quote was recorded without a qualifying drop. |
| `new_offer` | Other prices exist, but this offer has no matching reference. |
| `blocked`, `task_incomplete`, `incomplete_html` | Check the task and page response. Do not treat missing data as a zero price. |
| `asin_changed`, `variant_changed`, `unverified_offer` | Verify the product variant and active seller. |
| `conflicting_prices`, `currency_mismatch` | Inspect the price evidence and storefront. The row is excluded from future comparisons. |

The monitor checks the displayed product price. Shipping, taxes, coupons, account-specific discounts and the final checkout total can differ. Storefront layouts can change. Check **Price source**, **Quoted price**, **Seller ID**, **Price check** and **Compared UTC** before scheduling.

## 5. Enable Gmail only when ready

Keep the same scenario in `PREVIEW` to inspect Chinese email text in **History** or **Alerts** without sending. To enable actual delivery, set **8 → recipient** to an authorized address and switch **8 → emailMode** to `LIVE`.

Gmail requires `LIVE`, `dispatch = SEND` and `decision = price_drop` together. History is written first. A `SEND` entry records the routing decision. Check module **7** for the actual Gmail result. Return to `PREVIEW` to stop delivery while continuing to record prices.
