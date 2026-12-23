<p align="center">
  <img src="docs/images/nstdata-banner.png" width="960" alt="Nstdata · Power AI Agent with Internet Data">
</p>

<h1 align="center">Nstdata Crawl for Make</h1>

<p align="center">Turn a URL into Markdown, crawl a site page by page, or track changes in product prices.</p>

<p align="center">
  <b>English</b> · <a href="README.zh-CN.md">简体中文</a> · <a href="docs/install.en.md">Quick start</a> · <a href="examples/workflows/README.md">9 blueprints</a> · <a href="docs/amazon.en.md">Price monitoring</a>
</p>

> **Availability** · The Make app is in private testing. This repository contains the source and examples. You need access to a Make organization with the custom app installed, or you can [build a private copy](docs/development.en.md). A blueprint imports a scenario and does not install the app.

## Get Markdown from a page

1. In a new Make scenario, click **+**, search for **Nstdata Crawl** in the module picker and choose **Scrape a page**.
2. Create a connection with a Crawl-enabled key from the [Nstdata dashboard](https://app.nstdata.io/). To sign in through Nstdata, choose **Scrape a page (OAuth)** instead.
3. Set **Page URL** to `https://example.org/`, **Return** to **Wait for the page** and **Output formats** to **Markdown**. Click **Run once**.
4. Open the result bubble above the module. Check **Output → Bundle 1** for `status = completed`, the expected title and `markdown`. If you see only a content reference, [read the stored text](USAGE.md#read-stored-content).

[Walk through the setup](docs/install.en.md) · [Download the source ZIP](https://github.com/nstdata-ai/make-nstdata-crawl/archive/refs/heads/main.zip) · [See sample output](examples/results/page.json)

## Pick a workflow

| Goal | Start with | What to inspect |
| --- | --- | --- |
| Read an article | [Page to Markdown](examples/workflows/page-markdown.blueprint.json) | One bundle with the page content |
| Process a slow page | [Async page with OAuth](examples/workflows/page-oauth.blueprint.json) | A task ID you can check again |
| Index a help center | [Website to bundles](examples/workflows/website-pages.blueprint.json) or [OAuth batches](examples/workflows/website-oauth.blueprint.json) | Individual pages or an array with a continuation cursor |
| Check a product | [Product snapshot](examples/workflows/amazon-snapshot.blueprint.json) | Returned product ID, title and displayed price text |
| Monitor competitors | [Sheets and Gmail tutorial](docs/amazon.en.md) | Price history, comparable offers and a preview before delivery |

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

A new scrape or crawl can consume Nstdata credits. Keep the task ID and check the original job when a run times out. Review the page title and body before saving a result. A completed request can return a verification page. The [monitor example](docs/amazon.en.md) starts in preview mode.

## Project

[Build and test](docs/development.en.md) · [Data handling](PRIVACY.md) · [REST API](https://docs.nstdata.io/docs/crawl/workflow) · [Remote MCP](https://docs.nstdata.io/docs/mcp-server/remote) · [Support](mailto:developer@nstdata.io)

The project retains its `UNLICENSED` designation. [Third-party notices](NOTICE.md) apply to the bundled tooling.
