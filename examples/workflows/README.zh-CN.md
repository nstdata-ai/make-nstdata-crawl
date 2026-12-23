# 导入 Make 工作流

[English](README.md) · [快速开始](../../docs/install.zh-CN.md) · [亚马逊竞品监控](../../docs/amazon.zh-CN.md)

1. 确认当前 Make 组织能使用自定义 App 的第 1 版。仅初始化表格无需安装 App。需要自建时，请先看[私有 App 配置](../../docs/development.zh-CN.md)。
2. 点击下表中的文件，在 GitHub 上选择 **Download raw file**。下载整个仓库时，请先解压。
3. 新建**空白场景**，打开 **… → Import blueprint**，选择一个 `.blueprint.json` 文件并保存。导入现有场景可能覆盖未保存的修改。[Make 导入说明](https://help.make.com/blueprints)
4. 逐个选择外部模块的连接，检查目标网址、抓取页数、表格 ID 和提醒配置。保持定时运行关闭，先点 **Run once**。新建抓取任务可能消耗额度。

| 工作流 | 需要的连接或模块 | 运行结果 |
| --- | --- | --- |
| [page-markdown](page-markdown.blueprint.json) | API key | 单页直接返回 Markdown |
| [page-oauth](page-oauth.blueprint.json) | OAuth 2.0 | 提交异步单页任务，按原任务编号取结果 |
| [website-pages](website-pages.blueprint.json) | API key | 最多抓取三页，按页输出结果包 |
| [website-oauth](website-oauth.blueprint.json) | OAuth 2.0 | 最多抓取三页，首批最多返回两页 |
| [amazon-snapshot](amazon-snapshot.blueprint.json) | API key | 快速查看单个商品与价格文本 |
| [amazon-batch](amazon-batch.blueprint.json) | API key + Make Code | 批量检查两个商品，模拟降价，不写入历史表 |
| [amazon-create-sheet](amazon-create-sheet.blueprint.json) | Google Sheets | 每次运行都会新建一份独立表格 |
| [amazon-monitor-preview](amazon-monitor-preview.blueprint.json) | API key + Make Code + Google Sheets | 追加历史记录，预览降价提醒，无 Gmail 模块 |
| [amazon-monitor-gmail](amazon-monitor-gmail.blueprint.json) | API key + Make Code + Google Sheets + Gmail | 追加历史记录，带可选 Gmail 投递，默认关闭 |

### 导入后找不到模块

示例默认使用技术标识 `nstdata-crawl`。如果私有 App 的标识不同，在源码根目录使用 Node.js 24 或更高版本运行以下命令，把 `my-crawl-v1` 换成实际 App ID，不带 `app#` 前缀或版本路径。

```sh
npm run examples -- --app-id my-crawl-v1
```

导入 `local-blueprints/` 下生成的副本。命令只改写本地文件的模块引用，模块名称与版本应和源码一致。示例不含已保存的连接 ID。涉及表格的场景请先阅读[监控配置教程](../../docs/amazon.zh-CN.md)。
