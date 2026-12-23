<p align="center">
  <img src="docs/images/nstdata-banner.png" width="960" alt="Nstdata · Power AI Agent with Internet Data">
</p>

<h1 align="center">Nstdata Crawl for Make</h1>

<p align="center">在 Make 中把网页转成 Markdown，按页读取网站内容，或用 Google Sheets 跟踪竞品价格。</p>

<p align="center">
  <a href="README.md">English</a> · <b>简体中文</b> · <a href="docs/install.zh-CN.md">快速开始</a> · <a href="examples/workflows/README.zh-CN.md">9 个工作流</a> · <a href="docs/amazon.zh-CN.md">竞品监控教程</a>
</p>

> **当前可用范围** · Make App 处于私有测试阶段，尚未在 Make 集成市场上架。请在已安装该应用的组织中使用，或按[开发指南](docs/development.zh-CN.md)部署私有副本。导入工作流蓝图只会创建场景，应用需要单独安装。

## 用一个网址获取 Markdown

1. 在 Make 新建场景，点击 **+**，在模块选择器里搜索 **Nstdata Crawl**，选择 **Scrape a page**。
2. 从 [Nstdata 控制台](https://app.nstdata.io/) 获取有 Crawl 权限的 API Key 并创建连接。希望通过账号授权时，选择 **Scrape a page (OAuth)**。
3. 将 **Page URL** 设为 `https://example.org/`，**Return** 选择 **Wait for the page**，**Output formats** 选择 **Markdown**，点击 **Run once**。
4. 打开模块上方的运行气泡，在 **Output → Bundle 1** 核对 `status = completed`、页面标题和 `markdown`。如果只返回了正文引用，按[正文读取说明](USAGE.zh-CN.md#读取存储的正文)取回内容。

[分步配置教程](docs/install.zh-CN.md) · [下载仓库 ZIP](https://github.com/nstdata-ai/make-nstdata-crawl/archive/refs/heads/main.zip) · [查看输出示例](examples/results/page.json)

## 按任务选择工作流

| 目标 | 从哪里开始 | 重点检查 |
| --- | --- | --- |
| 提取文章正文 | [网页转 Markdown](examples/workflows/page-markdown.blueprint.json) | 一个结果包中的正文 |
| 处理耗时较长的页面 | [OAuth 异步单页](examples/workflows/page-oauth.blueprint.json) | 保留任务编号，后续查询同一任务 |
| 整理帮助中心 | [逐页输出](examples/workflows/website-pages.blueprint.json) 或 [OAuth 分批读取](examples/workflows/website-oauth.blueprint.json) | 每页一个结果包，或带游标的页面数组 |
| 查看单件商品 | [商品快照](examples/workflows/amazon-snapshot.blueprint.json) | 实际商品编号、标题、页面标价 |
| 监控竞品降价 | [Sheets 与 Gmail 教程](docs/amazon.zh-CN.md) | 历史价格、可比报价和邮件预览 |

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

每次新建抓取任务都可能消耗 Nstdata 额度。遇到超时，先用原任务编号查进度。保存前核对标题与正文，避免把验证页面当作有效数据。[竞品监控示例](docs/amazon.zh-CN.md)默认只预览邮件。

## 项目信息

[构建与测试](docs/development.zh-CN.md) · [数据处理说明](PRIVACY.zh-CN.md) · [REST 文档](https://docs.nstdata.io/docs/crawl/workflow) · [远程 MCP](https://docs.nstdata.io/docs/mcp-server/remote) · [技术支持](mailto:developer@nstdata.io)

项目保留原有 `UNLICENSED` 标记。随附的第三方工具适用各自的[许可说明](NOTICE.md)。
