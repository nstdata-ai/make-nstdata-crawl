# From a URL to a Make bundle

[简体中文](install.zh-CN.md) · [Overview](../README.md) · [Amazon workflow](../examples/workflows/README.md)

<img src="../assets/nstdata.png" alt="Nstdata" width="86" align="right">

**You need** a Make organization with access to the private app and an Nstdata workspace with Crawl access. Start with an empty scenario and keep scheduling off. If the app is missing from the module picker, check the organization or follow the [private build guide](development.en.md). The GitHub ZIP includes the source code and the Amazon monitoring workflow.

## 1. Connect once

In the scenario builder, click **+** and type **Nstdata Crawl** in the app picker. Choose one route.

| Route | How to connect | What saving does |
| --- | --- | --- |
| API key | Select **Scrape a page → Connection → Add** and enter a key from the [dashboard](https://app.nstdata.io/). | Checks the account using a read-only request. |
| OAuth 2.0 | Select **Scrape a page (OAuth) → Connection → Add**. Sign in to Nstdata, check the workspace and approve access. | Verifies access to the hosted Crawl tools. Make handles renewal. |

Connection checks do not submit a scrape. A Make API token is only relevant to the optional developer script. Do not paste it into a module.

## 2. Run a page

Add **Scrape a page** to the canvas and enter the settings below. You can follow this tutorial entirely in the module picker.

| Field | Value |
| --- | --- |
| Page URL | `https://example.org/` |
| Return | Wait for the page |
| Output formats | Markdown |
| Only main content | Yes |
| Read referenced content | Yes, on the API key module |

Choose **Run once**, open the bubble above the module and inspect **Output → Bundle 1**. Look for `completed`, the expected title and readable text. [Illustrative result](../examples/results/page.json). In the next module, click a text field and select the **Markdown** output from the previous step.

### Proxy country and custom cookies

Open **Advanced settings** on the module that creates the task. Use **Scrape a page** or **Start a crawl** with an API key, or the corresponding **(OAuth)** module. Settings apply when the task starts. A later status check or content read keeps the original task.

1. Set **Proxy country** to **Japan (JP)** or turn on mapping and enter a two-letter code such as `jp`. Use `gb` for the United Kingdom. Other codes can be mapped even when absent from the menu. A code requests a country. Availability, browser language, shipping postcode and final currency can differ.
2. Under **Custom cookies**, add an item. Set **Name** to `layout` and **Value** to `compact`. Add a second item for `language` and `en`. The module accepts up to 100 individual rows. Do not paste a full Cookie header into one field.
3. Use an authorized site that displays the selected preferences. For a crawl, start with **Maximum pages** set to 2. Check the returned URLs and compare each page with the same request without cookies. The site must recognize the names you use.

| Optional field | Example | Effect |
| --- | --- | --- |
| Domain | `shop.example.org` | Hostname without scheme, port or path. Use the narrowest suitable domain. |
| Path | `/products/` | Restrict the cookie to matching paths. Use `/` for the whole site. |
| Secure | Yes | Send over HTTPS only. |
| HTTP only | Yes | Keep the cookie inaccessible to page scripts. |

To map the entire array, use a list of objects with these exact property names. This example uses synthetic preferences. Replace the hostname with your authorized target.

```json
[
  {"name": "layout", "value": "compact", "domain": "shop.example.org", "path": "/", "secure": true, "httpOnly": true},
  {"name": "language", "value": "en"}
]
```

Cookie values are plain text in module inputs. Use runtime mapping for sensitive values, restrict access to run history and inspect the blueprint before sharing. Never send login cookies to public testing services. [Data handling](../PRIVACY.md)

If a preference is missing, verify the hostname after redirects, path, HTTPS and whether the page reads it from JavaScript. If the request fails, check the country code and remove incomplete cookie rows. Blank settings are omitted.

### Slow or dynamic pages

For a page that needs JavaScript, open advanced settings and set **JavaScript rendering → Wait (milliseconds)** to `3000` as a starting point. Confirm the expected content appeared. A verification page or a cookie notice can also produce HTTP 200.

For a long task choose **Return a task ID**. Map **Task ID** into **Get a scrape result** with the same authentication method. **Wait briefly for completion** adds at most five repeat checks, three seconds apart. If still processing, store the ID and query it again later. Re-running the initial step creates another request.

If `markdownRef` is present but Markdown is empty, map that reference into **Read referenced content** or **Read stored content (OAuth)**. For OAuth, keep the same reference and pass `nextOffset` into `offset` until there is no continuation. [Reading large outputs](../USAGE.md#read-stored-content)

## 3. Collect more than one page

```mermaid
flowchart LR
    A[Start a crawl] -->|crawlId| B[Get crawl status]
    B -->|completed| C[Retrieve pages]
    B -->|still running| D[Keep the crawl ID]
    D -->|check later| B
    C --> E[Check each page]
```

1. Set **Start URL** to `https://docs.nstdata.io/docs/crawl/overview`, **Maximum pages** to 3 and **Maximum depth** to 1. Leave **Only main content** off to keep navigation links. A budget is an upper bound.
2. Pass **Crawl ID** to **Get crawl status**. Continue on `completed`. Add a filter on the route to the page retrieval module. If the job is still running, keep its ID and check again later.
3. With API key, set **List crawled pages → Limit** to 3. This cap controls returned bundles. With OAuth, set **Get a batch of pages (OAuth) → Page limit** to 2. For a third page, map **Next cursor** to **After cursor** in a second call with the original crawl ID. Stop when the cursor is empty.
4. Check `success` and the returned URL on every page. A completed crawl can contain failed pages. Process the entire batch before saving its cursor.

## 4. Import or share a scenario

To import the Amazon competitor monitor, follow the [blueprint instructions](../examples/workflows/README.md). Exported scenarios can contain URLs, mapped fields and other business data. Remove private values before sharing and reconnect credentials in the destination organization.

[Make blueprint help](https://help.make.com/blueprints) · [REST workflow](https://docs.nstdata.io/docs/crawl/workflow) · [Remote MCP](https://docs.nstdata.io/docs/mcp-server/remote)
