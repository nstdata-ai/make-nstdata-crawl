# Nstdata Crawl

Turn a public web page into Markdown, HTML or links. Crawl a website with a page budget and pass individual results to later modules.

## Choose a connection

- **API key**. Use a key with Crawl access from the [Nstdata dashboard](https://app.nstdata.io/). Select modules without the OAuth suffix. These use the REST API.
- **OAuth 2.0**. Choose a module ending in **(OAuth)**, sign in to Nstdata and approve Crawl access for your workspace. Make refreshes this connection automatically. These modules use the hosted Crawl MCP service.

Keep each task in the same workspace. Enter credentials only in the connection dialog. Each new scrape or crawl may use credits.

## Scrape one page

1. Add **Scrape a page** or **Scrape a page (OAuth)**. Enter an HTTPS URL, choose Markdown and run once.
2. For a slow page, choose **Return a task ID**. Map the ID into **Get a scrape result** with the same authentication method. If the task is still processing, check the same ID later.
3. Once completed, check the page title and content. Verify that the result is the page you requested before storing it.

## Proxy country and custom cookies

In advanced settings on **Scrape a page** or **Start a crawl**, including both OAuth versions, you can set either option independently.

- **Proxy country** requests a preferred exit country. Choose an entry or map a two-letter code such as `us`, `jp` or `gb`. Leave it blank for automatic routing. Availability varies.
- **Custom cookies** accepts up to 100 items. Enter **Name** and **Value** separately, for example `layout` and `compact`. Optional fields are **Domain**, **Path**, **Secure** and **HTTP only**. Use a hostname for Domain and start Path with `/`.

Set these options on the original submission. To change them, start a new task. Use cookies only for sites you have permission to access. Values are plain text. Use a trusted runtime mapping for sensitive values, limit history access and remove private data before sharing a blueprint.

## Crawl a website

1. Use **Start a crawl** with a small page budget and depth. Choose the OAuth variant if applicable.
2. Map its crawl ID to **Get crawl status**. Wait for completion and check the failed page count.
3. With an API key, **List crawled pages** automatically follows cursors up to the total Limit. Each page becomes a separate bundle. Check success before processing a page.
4. With OAuth, **Get a batch of pages (OAuth)** returns one bundle with a Pages array. Use an Iterator for individual pages. After processing a full batch, pass Next cursor into After cursor. Stop when there is no next cursor.

## Read stored content

- **Read referenced content** retrieves the Markdown or HTML for an API key result. Automatic reading is available for single pages.
- **Read stored content (OAuth)** reads one chunk at a time. Start at offset 0, then use the returned Next offset until it is absent. Join chunks in order. Each chunk can contain up to 16,000 characters.

Treat content references as private. If a reference expires, query the original task for a current reference.

## Other REST requests

**Make an API call** accepts an API key connection and a relative path. To check a crawl, select GET and enter `/api/v1/crawl/{crawlId}`, replacing the placeholder with the ID. Make adds authentication automatically.

## Troubleshooting

- **401 or 403**. Check the key or reconnect OAuth and verify workspace access.
- **404 or missing results**. Check the task ID, workspace and retention period.
- **429**. Wait before looking up the same task again.
- **Timeout or uncertain submission**. Check the dashboard before creating another task to avoid duplicate charges.

[REST API](https://docs.nstdata.io/docs/crawl/workflow) · [Remote MCP](https://docs.nstdata.io/docs/mcp-server/remote) · [Nstdata Crawl](https://www.nstdata.io/scraping)
