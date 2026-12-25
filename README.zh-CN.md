<p align="center">
  <img src="docs/images/nstdata-make.png" width="380" alt="Nstdata × Make">
</p>

<h1 align="center">Nstdata Crawl for Make</h1>

<p align="center">
  <a href="package.json"><img src="https://img.shields.io/badge/version-v0.4.0-2854D7" alt="版本 v0.4.0"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-14785D" alt="MIT 许可证"></a>
  <a href="docs/install.zh-CN.md"><img src="https://img.shields.io/badge/Make-integration-8200FA" alt="Make 集成"></a>
  <a href="USAGE.zh-CN.md"><img src="https://img.shields.io/badge/modules-13-2854D7" alt="13 个模块"></a>
  <a href="docs/install.zh-CN.md#1-创建连接"><img src="https://img.shields.io/badge/auth-OAuth%202.0-6242BD" alt="OAuth 2.0"></a>
  <a href="docs/install.zh-CN.md#1-创建连接"><img src="https://img.shields.io/badge/auth-API%20Key-14785D" alt="API Key"></a>
</p>

<p align="center">在 Make 中把网页转成 Markdown，按页读取网站内容，或用 Google Sheets 跟踪竞品价格。</p>

<p align="center">
  <a href="README.md">English</a> · <b>简体中文</b> · <a href="docs/install.zh-CN.md">快速开始</a> · <a href="examples/workflows/README.zh-CN.md">亚马逊工作流</a> · <a href="docs/amazon.zh-CN.md">竞品监控教程</a>
</p>

> **上架进度** · Nstdata Crawl 已提交 Make 审核，尚未在官方集成市场上架。现阶段可在已安装该应用的 Make 组织中使用，或按[开发指南](docs/development.zh-CN.md)部署私有副本。导入工作流蓝图只会创建场景，应用需要单独安装。

## 用一个网址获取 Markdown

1. 在 Make 新建场景，点击 **+**，在模块选择器里搜索 **Nstdata Crawl**，选择 **Scrape a page**。
2. 从 [Nstdata 控制台](https://app.nstdata.io/) 获取有 Crawl 权限的 API Key 并创建连接。希望通过账号授权时，选择 **Scrape a page (OAuth)**。
3. 将 **Page URL** 设为 `https://example.org/`，**Return** 选择 **Wait for the page**，**Output formats** 选择 **Markdown**，点击 **Run once**。
4. 打开模块上方的运行气泡，在 **Output → Bundle 1** 核对 `status = completed`、页面标题和 `markdown`。如果只返回了正文引用，按[正文读取说明](USAGE.zh-CN.md#读取存储的正文)取回内容。

[分步配置教程](docs/install.zh-CN.md) · [下载仓库 ZIP](https://github.com/nstdata-ai/make-nstdata-crawl/archive/refs/heads/main.zip) · [查看输出示例](examples/results/page.json)

## 指定代理国家和自定义 Cookie

打开 **Scrape a page** 或 **Start a crawl** 的高级设置，两种认证方式都可用。**Proxy country** 支持下拉选择或映射两位国家代码，例如 `jp`。在 **Custom cookies** 中逐条添加 Cookie。两项均可留空，原有场景无需修改。

建议用 `layout=compact` 等无敏感信息的偏好值测试。固定填写的内容可能出现在导出的场景中。[配置示例](docs/install.zh-CN.md#指定代理国家和自定义-cookie) · [数据处理说明](PRIVACY.zh-CN.md)

## 亚马逊竞品价格监控

[下载完整版 Make 工作流](examples/workflows/amazon-monitor-gmail.blueprint.json) · [配置 Google Sheets 和 Gmail](docs/amazon.zh-CN.md)

在 **Watchlist** 填入商品链接。工作流用 API Key 模块批量抓取已启用的商品，核对卖家和报价后写入 **History**。只有站点、ASIN、卖家、币种和请求国家都一致才会比较价格。达到降价阈值时，可在 **Alerts** 查看提醒。

第一笔有效报价用于建立基准。默认降价阈值为 10%，例如从 ¥720 降至 ¥648 就会触发提醒。邮件默认使用 `PREVIEW` 模式，在同一场景中配置收件人并启用 `LIVE` 后才会发送。[配置教程](docs/amazon.zh-CN.md)包含首次建表步骤。

## 两种连接怎么选

| 任务 | API Key · REST | OAuth 2.0 · 托管 Crawl MCP |
| --- | --- | --- |
| 抓取一个网址 | Scrape a page | Scrape a page (OAuth) |
| 查询单页结果 | Get a scrape result | Get a scrape result (OAuth) |
| 发起网站抓取 | Start a crawl | Start a crawl (OAuth) |
| 查询整站进度 | Get crawl status | Get crawl status (OAuth) |
| 读取多页结果 | List crawled pages | Get a batch of pages (OAuth) |
| 读取存储的正文 | Read referenced content | Read stored content (OAuth) |
| 调用其他 REST 接口 | Make an API call | — |

REST 列表模块会逐页输出结果包。OAuth 批量模块一次输出一个结果包，包含 `pages[]` 和 `nextCursor`。若要逐页处理，可用 Make 的 Iterator 拆分数组。[查看模块使用手册](USAGE.zh-CN.md)

## 启用定时运行前

每次新建抓取任务都可能消耗 Nstdata 额度。遇到超时，先用原任务编号查进度。保存前核对标题与正文，避免把验证页面当作有效数据。[亚马逊竞品监控](docs/amazon.zh-CN.md)默认只预览邮件。

## 项目信息

[构建与测试](docs/development.zh-CN.md) · [数据处理说明](PRIVACY.zh-CN.md) · [REST 文档](https://docs.nstdata.io/docs/crawl/workflow) · [远程 MCP](https://docs.nstdata.io/docs/mcp-server/remote) · [技术支持](mailto:developer@nstdata.io)

[MIT 许可证](LICENSE) · [第三方许可说明](NOTICE.md)

<p align="center">
  <img src="docs/images/nstdata-banner.png" width="960" alt="Nstdata · Power AI Agent with Internet Data">
</p>
