# Data handled by the integration

[简体中文](PRIVACY.zh-CN.md) · [Overview](README.md) · [Monitor settings](docs/amazon.en.md)

This note describes the example flows and the app code in this repository. Review the policies and retention controls of the services used by your organization.

| Step | Data and destination |
| --- | --- |
| Connect | Make uses your Crawl API key for REST requests to `api.nstdata.io`, or OAuth tokens for the hosted Crawl MCP service at `mcp.nstdata.io`. Add credentials in Make connections. |
| Request a page or site | Nstdata receives the submitted URL and settings. The target site receives a request. URLs can contain personal or confidential query parameters. |
| Process output | Make handles task IDs, content references, text, HTML, links and metadata. The fields available in run history depend on scenario settings. Treat references and signed links as private. |
| Monitor prices | The monitoring scenarios read a watchlist and price history. They append product, seller, source, price, timestamp, decision and preview fields to the selected Google spreadsheet. |
| Optional delivery | The Gmail scenario can send the title, product link, quote comparison and related details to a configured recipient when live delivery is enabled and a drop qualifies. Preview mode still writes previews to Sheets. |

Use URLs and data you are authorized to process. Limit access to scenarios, run histories and spreadsheets. Review any exported blueprint before sharing. Disable schedules and remove unused connections when finished. Revoke access at the provider where appropriate. Manage stored results separately in Make, Nstdata and Google.

For questions, contact [developer@nstdata.io](mailto:developer@nstdata.io). Exclude keys, tokens, private links, full HTML and sheet IDs from public reports.
