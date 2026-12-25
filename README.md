<p align="center">
  <img src="docs/images/nstdata-make.png" width="620" alt="Nstdata × Make">
</p>

<h1 align="center">Nstdata Crawl for Make</h1>

<p align="center">
  <a href="package.json"><img src="https://img.shields.io/badge/version-v0.4.0-2854D7" alt="Version v0.4.0"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-14785D" alt="MIT license"></a>
  <a href="docs/install.en.md"><img src="https://img.shields.io/badge/Make-integration-8200FA" alt="Make integration"></a>
  <a href="USAGE.md"><img src="https://img.shields.io/badge/modules-13-2854D7" alt="13 modules"></a>
  <a href="docs/install.en.md#1-connect-once"><img src="https://img.shields.io/badge/auth-OAuth%202.0-6242BD" alt="OAuth 2.0"></a>
  <a href="docs/install.en.md#1-connect-once"><img src="https://img.shields.io/badge/auth-API%20Key-14785D" alt="API Key"></a>
</p>

<p align="center">Turn a URL into Markdown, crawl a site page by page, or track changes in product prices.</p>

<p align="center">
  <b>English</b> · <a href="README.zh-CN.md">简体中文</a> · <a href="docs/install.en.md">Quick start</a> · <a href="examples/workflows/README.md">Amazon workflow</a> · <a href="docs/amazon.en.md">Price monitoring</a>
</p>

> **Availability** · Nstdata Crawl has been submitted for review and is not yet listed in the Make app directory. You can use the app in a Make organization that already has it installed or [build a private copy](docs/development.en.md). Importing a blueprint creates a scenario. You still need to install the app separately.

## Get Markdown from a page

1. In a new Make scenario, click **+**, search for **Nstdata Crawl** in the module picker and choose **Scrape a page**.
2. Create a connection with a Crawl-enabled key from the [Nstdata dashboard](https://app.nstdata.io/). To sign in through Nstdata, choose **Scrape a page (OAuth)** instead.
3. Set **Page URL** to `https://example.org/`, **Return** to **Wait for the page** and **Output formats** to **Markdown**. Click **Run once**.
4. Open the result bubble above the module. Check **Output → Bundle 1** for `status = completed`, the expected title and `markdown`. If you see only a content reference, [read the stored text](USAGE.md#read-stored-content).

[Walk through the setup](docs/install.en.md) · [Download the source ZIP](https://github.com/nstdata-ai/make-nstdata-crawl/archive/refs/heads/main.zip) · [See sample output](examples/results/page.json)

## Choose a proxy country and send cookies

In **Scrape a page** or **Start a crawl**, open advanced settings. The same fields are available in the **(OAuth)** modules. Choose **Proxy country** or map a two-letter code such as `jp`. In **Custom cookies**, add one item per cookie. Leave both fields blank to keep the existing behavior.

Use a non-sensitive preference such as `layout=compact` for tests. Saved module fields are visible in exported scenarios. [Setup and examples](docs/install.en.md#proxy-country-and-custom-cookies) · [Data handling](PRIVACY.md)

## Amazon competitor price monitor

[Download the Make blueprint](examples/workflows/amazon-monitor-gmail.blueprint.json) · [Set up Google Sheets and Gmail](docs/amazon.en.md)

Add Amazon product URLs to **Watchlist**. The monitor fetches each enabled product with the API key modules, checks the seller and price, then appends observations to **History**. It compares offers for the same marketplace, ASIN, seller, currency and requested country. **Alerts** shows qualifying drops.

The default threshold is 10%. A verified change from ¥720 to ¥648 qualifies. The first valid price sets a baseline. Gmail stays in `PREVIEW` until you configure a recipient and enable `LIVE` in the same scenario. The [setup guide](docs/amazon.en.md) includes the one-time spreadsheet request.

## Choose your connection

| Task | API key · REST | OAuth 2.0 · hosted Crawl MCP |
| --- | --- | --- |
| Scrape one URL | Scrape a page | Scrape a page (OAuth) |
| Check a page task | Get a scrape result | Get a scrape result (OAuth) |
| Start a website crawl | Start a crawl | Start a crawl (OAuth) |
| Check progress | Get crawl status | Get crawl status (OAuth) |
| Retrieve pages | List crawled pages | Get a batch of pages (OAuth) |
| Read stored text | Read referenced content | Read stored content (OAuth) |
| Call another REST endpoint | Make an API call | — |

The REST Search module emits one bundle per page. The OAuth batch action returns one bundle containing `pages[]` and `nextCursor`. Add a Make Iterator when you want one operation per page. [Module guide](USAGE.md)

## Before configuring a schedule

A new scrape or crawl can consume Nstdata credits. Keep the task ID and check the original job when a run times out. Review the page title and body before saving a result. A completed request can return a verification page. The [Amazon monitor](docs/amazon.en.md) starts in preview mode.

## Project

[Build and test](docs/development.en.md) · [Data handling](PRIVACY.md) · [REST API](https://docs.nstdata.io/docs/crawl/workflow) · [Remote MCP](https://docs.nstdata.io/docs/mcp-server/remote) · [Support](mailto:developer@nstdata.io)

[MIT license](LICENSE) · [Third-party notices](NOTICE.md)

<p align="center">
  <img src="docs/images/nstdata-banner.png" width="960" alt="Nstdata · Power AI Agent with Internet Data">
</p>
