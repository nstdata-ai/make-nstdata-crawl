# Nstdata Crawl 使用手册

[English](USAGE.md) · [首页](README.zh-CN.md) · [快速开始](docs/install.zh-CN.md)

将公开网页转为 Markdown、HTML 或链接。抓取网站时，先限制页数和深度，再将每页结果传到后续模块。

## 选择连接

- **API Key**。从 [Nstdata 控制台](https://app.nstdata.io/)获取具备 Crawl 权限的密钥。选择名称不带 OAuth 后缀的模块，通过 REST 接口调用。
- **OAuth 2.0**。选择名称以 **(OAuth)** 结尾的模块，登录 Nstdata，确认目标工作区并授予 Crawl 访问权限。Make 会自动续期，模块通过托管的 Crawl MCP 服务执行。

同一任务使用同一工作区。只在连接窗口填写凭据。新建单页或整站抓取任务可能消耗额度。

## 抓取单页

1. 添加 **Scrape a page** 或 **Scrape a page (OAuth)**，填写 HTTPS 网址并选择 Markdown，点击 **Run once**。
2. 对耗时较长的页面，选择 **Return a task ID**，将任务编号传给同一种认证方式的 **Get a scrape result**。如果还在处理中，稍后查询原编号。
3. 完成后检查标题和正文是否符合目标，再写入下游。

## 指定代理国家和自定义 Cookie

在 **Scrape a page** 或 **Start a crawl** 的高级设置中，两项可以分开使用。两个 OAuth 版本也提供相同的字段。

- **Proxy country** 指定期望的代理出口国家。可下拉选择，或映射 `us`、`jp`、`gb` 等两位代码。留空时由服务自动选择，实际出口取决于可用资源。
- **Custom cookies** 最多添加 100 条。每条分别填写 **Name** 和 **Value**，例如 `layout` 和 `compact`。可选字段为 **Domain**、**Path**、**Secure** 和 **HTTP only**。域名填写主机名，路径以 `/` 开头。

提交任务时设置以上参数，更改后需新建任务。仅向有权访问的站点发送 Cookie。输入框为普通文本，敏感值请在运行时从可信来源映射，限制运行历史访问权限，分享蓝图前清理私有数据。

## 抓取网站

1. 用 **Start a crawl** 设置起始网址、最大页数和深度。使用 OAuth 时选择同名 OAuth 模块。
2. 把返回的 `crawlId` 映射到 **Get crawl status**，等待完成并查看失败页数。
3. 使用 API Key 时，**List crawled pages** 按游标自动翻页，达到 **Limit** 即停止。每个结果包对应一页，处理前检查该页的 `success`。
4. 使用 OAuth 时，**Get a batch of pages (OAuth)** 返回一个带 `pages[]` 数组的结果包。需要逐页处理时添加 Iterator。每处理完一批，把 **Next cursor** 传给下一批的 **After cursor**。游标为空时结束。

## 读取存储的正文

- **Read referenced content** 用于 API Key 结果。将 Markdown 或 HTML 引用映射到 **Content reference**，选择对应的 **Content type**。单页模块也支持自动读取。
- **Read stored content (OAuth)** 每次读取一段。第一次使用偏移量 0，此后使用返回的 **Next offset**，直到该值缺失。按顺序拼接 `text`，单次最多 16,000 个字符。

正文引用应按敏感数据处理。如果引用过期，请先查询原任务以获取可用的新引用。

## 其他 REST 请求

**Make an API call** 使用 API Key 连接并接受相对路径。查询进度时选择 GET，填写 `/api/v1/crawl/{crawlId}` 并用实际编号替换占位符。模块会自动添加认证信息。

## 故障排查

| 现象 | 处理建议 |
| --- | --- |
| 401 或 403 | 核对密钥或重连 OAuth，确认所选工作区权限 |
| 404 或结果不存在 | 核对任务编号、工作区和历史结果的保留时间 |
| 429 | 等待后再查询同一任务 |
| 提交超时或结果不明 | 先查控制台已有任务，避免重复扣费 |

[REST 文档](https://docs.nstdata.io/docs/crawl/workflow) · [远程 MCP](https://docs.nstdata.io/docs/mcp-server/remote) · [产品主页](https://www.nstdata.io/scraping)
