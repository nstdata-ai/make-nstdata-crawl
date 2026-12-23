# 亚马逊竞品价格监控

[English](README.md) · [详细配置教程](../../docs/amazon.zh-CN.md) · [项目首页](../../README.zh-CN.md)

**[获取完整版 Make 工作流](amazon-monitor-gmail.blueprint.json)**

工作流读取 Google Sheets 商品清单，批量抓取亚马逊商品，与上次可比报价进行比较，写入历史记录。提醒预览和 Gmail 实际发信共用同一个场景。

1. 确认当前组织能使用 Nstdata Crawl v1、Make Code、Google Sheets 和 Gmail。监控使用 **API Key** 连接。如果找不到 App，请先看[私有 App 配置](../../docs/development.zh-CN.md)。
2. 没有兼容表格时，按[首次建表说明](../../docs/amazon.zh-CN.md)准备 Google Sheets。Make 的导入框只选择以 `.blueprint.json` 结尾的文件。
3. 打开上方工作流文件，点击 **Download raw file**。在空白 Make 场景中选择 **… → Import blueprint**，选中下载的文件，保存并保持定时运行关闭。[Make 导入说明](https://help.make.com/blueprints)
4. 在模块 **8** 填写表格 ID，逐个选择自己的连接。保持 `emailMode = PREVIEW`，点击 **Run once**，先到 Google Sheets 的 **History** 和 **Alerts** 核对结果。抓取可能消耗额度。

## 私有 App 的标识不同时

工作流默认使用技术标识 `nstdata-crawl`。如果实际标识不同，在源码根目录使用 Node.js 24 运行以下命令，把 `my-crawl-v1` 换成实际 App ID，不带 `app#` 前缀或版本路径。

```sh
npm run examples -- --app-id my-crawl-v1
```

导入 `local-blueprints/amazon-monitor-gmail.blueprint.json`。该命令仅生成同一个场景的本地副本并更新模块引用。模块名称和版本需与 App 源码一致。
