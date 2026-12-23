# Amazon competitor price monitor

[简体中文](README.zh-CN.md) · [Setup tutorial](../../docs/amazon.en.md) · [App overview](../../README.md)

**[Get the full Make blueprint](amazon-monitor-gmail.blueprint.json)**

This scenario reads a Google Sheets watchlist, checks Amazon listings in batches, compares each valid offer with its last comparable price and records the result. The same scenario handles both alert previews and live Gmail delivery.

1. Check that your organization has version 1 of Nstdata Crawl, Make Code, Google Sheets and Gmail. The monitor uses the **API key** connection. See [private setup](../../docs/development.en.md) if the app is missing.
2. Follow the [one-time spreadsheet setup](../../docs/amazon.en.md) if you do not have a compatible workbook. Only the file ending in `.blueprint.json` goes into Make's importer.
3. Open the blueprint above and click **Download raw file**. In an empty Make scenario, choose **… → Import blueprint** and select the downloaded file. Save the scenario with scheduling off. [Make import guide](https://help.make.com/blueprints)
4. Fill in the spreadsheet ID at module **8** and select your own connections. Leave `emailMode = PREVIEW` and click **Run once**. Inspect **History** and **Alerts** in Sheets before enabling any live delivery. A run may consume credits.

## If your private app has a different ID

The blueprint targets `nstdata-crawl`. To change the technical ID, run the following command from the repository root with Node.js 24, replacing `my-crawl-v1` with your app ID. Omit the `app#` prefix and version path.

```sh
npm run examples -- --app-id my-crawl-v1
```

Import `local-blueprints/amazon-monitor-gmail.blueprint.json`. This creates a local copy of the same scenario with updated module references. The module names and version must match the app source.
