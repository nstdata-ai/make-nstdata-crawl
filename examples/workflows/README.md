# Import a Make blueprint

[简体中文](README.zh-CN.md) · [Quick start](../../docs/install.en.md) · [Amazon monitor](../../docs/amazon.en.md)

1. Confirm that your Make organization can use version 1 of the custom app. The spreadsheet initializer works independently. See the [private setup guide](../../docs/development.en.md) if needed.
2. Choose a file below and use **Download raw file** on GitHub. If you downloaded the source archive, extract it first.
3. Create an **empty scenario**. Open **… → Import blueprint**, choose one `.blueprint.json` file and save. Importing into an existing scenario can replace unsaved work. [Make import guide](https://help.make.com/blueprints)
4. Select your own connections on every external module. Check URLs, task budgets, spreadsheet ID and delivery settings. Keep scheduling off and use **Run once**. A new request can consume credits.

| Blueprint | Requires | Result |
| --- | --- | --- |
| [page-markdown](page-markdown.blueprint.json) | API key | Fetch Markdown in one step |
| [page-oauth](page-oauth.blueprint.json) | OAuth 2.0 | Start a page task and check the same ID |
| [website-pages](website-pages.blueprint.json) | API key | Crawl up to three pages and list individual bundles |
| [website-oauth](website-oauth.blueprint.json) | OAuth 2.0 | Crawl up to three pages and return the first batch of up to two |
| [amazon-snapshot](amazon-snapshot.blueprint.json) | API key | Inspect a single listing and its displayed price text |
| [amazon-batch](amazon-batch.blueprint.json) | API key + Make Code | Check two listings and simulate a drop without writing history |
| [amazon-create-sheet](amazon-create-sheet.blueprint.json) | Google Sheets | Create a new workbook on every run |
| [amazon-monitor-preview](amazon-monitor-preview.blueprint.json) | API key + Make Code + Google Sheets | Append price observations and preview alerts without Gmail |
| [amazon-monitor-gmail](amazon-monitor-gmail.blueprint.json) | API key + Make Code + Google Sheets + Gmail | Append observations with optional delivery, initially disabled |

### If the modules are unavailable

The examples use the technical app ID `nstdata-crawl`. When your private installation uses a different ID, run this from the source root with Node.js 24+, replacing `my-crawl-v1` with that ID. Omit the `app#` prefix and the version path.

```sh
npm run examples -- --app-id my-crawl-v1
```

Import the copy from `local-blueprints/`. This command only changes module references in local files. Keep the module names and version identical to the source. The examples contain no saved connection IDs. Use the [monitor walkthrough](../../docs/amazon.en.md) before running a Sheets scenario.
