# 从一个 URL 到 Make 工作流输出

[English](install.en.md) · [项目首页](../README.zh-CN.md) · [亚马逊工作流](../examples/workflows/README.zh-CN.md)

<img src="../assets/nstdata.png" alt="Nstdata" width="86" align="right">

**准备条件**　当前 Make 组织已安装 Nstdata Crawl，Nstdata 工作区有 Crawl 权限。新建一个空白场景并保持调度关闭。如果在模块选择器里搜不到，请确认组织，或按[开发指南](development.zh-CN.md)部署私有副本。GitHub 下载包包含源码和亚马逊竞品监控工作流。

## 1. 创建连接

在场景画布中点 **+**，在应用选择器里搜索 **Nstdata Crawl**，按需要选择连接。

| 方式 | 操作 | 保存时的检查 |
| --- | --- | --- |
| API Key | 选择 **Scrape a page → Connection → Add**，填写 [Nstdata 控制台](https://app.nstdata.io/)生成的密钥 | 只读查询账号信息 |
| OAuth 2.0 | 选择 **Scrape a page (OAuth) → Connection → Add**，登录 Nstdata，选定工作区并授权 | 检查托管 Crawl 工具的访问权限，由 Make 自动续期 |

保存连接不会发起抓取。Make API Token 只用于可选的开发部署脚本，不要填进抓取模块。

## 2. 抓取单页

在画布添加 **Scrape a page**，按下表填写。单页和整站抓取均可直接添加模块完成，无需导入模板。

| 画布字段 | 示例设置 |
| --- | --- |
| Page URL | `https://example.org/` |
| Return | Wait for the page，等待正文 |
| Output formats | Markdown |
| Only main content | Yes |
| Read referenced content | API Key 模块选 Yes |

点击 **Run once**，打开模块上方的气泡，查看 **Output → Bundle 1**。核对状态是否为 `completed`，标题和正文是否符合预期。[查看示意输出](../examples/results/page.json)。在下游模块中点击文本输入框，选择上个模块输出的 **Markdown** 即可传递正文。

### 指定代理国家和自定义 Cookie

打开新建任务模块的 **Advanced settings**。API Key 使用 **Scrape a page** 或 **Start a crawl**，OAuth 选择同名的 **(OAuth)** 模块。参数在提交时生效。查询进度和读取正文时沿用原任务。

1. **Proxy country** 选择 **Japan (JP)**，或打开映射，传入 `jp` 等两位国家代码。英国使用 `gb`。菜单未列出的国家也可以映射代码。实际出口取决于服务可用性，网页语言、配送邮编和显示币种仍可能不同。
2. 在 **Custom cookies** 下添加一项，**Name** 填 `layout`，**Value** 填 `compact`。再添加一项，分别填 `language` 和 `en`。最多添加 100 条。请逐条填写，避免把整段 Cookie 请求头粘进一个字段。
3. 选择有权访问、能展示偏好设置的站点。整站测试时先将 **Maximum pages** 设为 2。检查实际返回的网址，将各页面与不传 Cookie 的结果对照。测试时请使用目标站点能识别的名称。

| 可选字段 | 示例 | 作用 |
| --- | --- | --- |
| Domain | `shop.example.org` | 填写主机名，省略协议、端口和路径。尽量缩小适用域名范围。 |
| Path | `/products/` | 仅对匹配的路径生效。整个站点使用 `/`。 |
| Secure | Yes | 仅通过 HTTPS 发送。 |
| HTTP only | Yes | 限制页面脚本读取该 Cookie。 |

映射整个数组时，请按下面的字段名传入对象列表。这里使用模拟偏好值，域名需替换为实际获授权的目标。

```json
[
  {"name": "layout", "value": "compact", "domain": "shop.example.org", "path": "/", "secure": true, "httpOnly": true},
  {"name": "language", "value": "en"}
]
```

Cookie 值在模块中是普通文本。敏感值应在运行时映射，限制运行历史的访问权限，分享蓝图前检查导出内容。请勿向公共测试服务提交登录 Cookie。[数据处理说明](../PRIVACY.zh-CN.md)

偏好没有生效时，检查重定向后的域名、路径、HTTPS 和站点是否依靠 JavaScript 读取 Cookie。请求失败时，核对国家代码并删除未填完整的 Cookie 行。两项留空时，不会发送对应参数。

### 动态页面或处理时间较长

需要 JavaScript 的页面可以在高级设置中找到 **JavaScript rendering → Wait (milliseconds)**，先设为 `3000`，再核对目标字段是否出现。验证页或 Cookie 通知也可能返回 HTTP 200。

耗时较长时，选择 **Return a task ID**，把 **Task ID** 映射到同一认证方式的 **Get a scrape result**。打开 **Wait briefly for completion** 后，最多额外查询 5 次，每次间隔 3 秒。若仍在处理，保存任务编号，稍后只查询原任务。重新运行提交模块会发起新请求。

有 `markdownRef` 但没有正文时，按连接类型把引用传给 **Read referenced content** 或 **Read stored content (OAuth)**。OAuth 续读要保持引用一致，把 `nextOffset` 传给下次的 `offset`，直到没有下一段。[读取大段正文](../USAGE.zh-CN.md#读取存储的正文)

## 3. 抓取网站并读取多页

```mermaid
flowchart LR
    A[发起整站抓取] -->|crawlId| B[查询进度]
    B -->|已完成| C[读取页面列表]
    B -->|处理中| D[保留原任务编号]
    D -->|稍后续查| B
    C --> E[逐页核验]
```

1. **Start URL** 填 `https://docs.nstdata.io/docs/crawl/overview`，**Maximum pages** 填 3，**Maximum depth** 填 1。关闭 **Only main content** 以保留导航链接。3 是上限，实际可能少于 3 页。
2. 将 **Crawl ID** 传给 **Get crawl status**。仅在状态为 `completed` 时继续。在读取页面之前添加过滤器。如果任务尚未完成，保留原任务编号，稍后续查。
3. API Key 版把 **List crawled pages → Limit** 设为 3，限制本次输出的结果包总数。OAuth 版把 **Get a batch of pages (OAuth) → Page limit** 设为 2。若还有第 3 页，用同一任务编号，把 **Next cursor** 传给下次的 **After cursor**，无游标时结束。
4. 检查每页的 `success` 与实际网址。整站任务完成时，个别页面仍可能失败。处理完本批全部数据后再保存游标。

## 4. 导入与分享场景

使用亚马逊竞品监控时，请按[蓝图导入说明](../examples/workflows/README.zh-CN.md)操作。导出文件可能包含网址、映射值和业务数据。分享前移除私有信息，并在目标组织重新选择连接。

[Make 蓝图帮助](https://help.make.com/blueprints) · [REST 工作流](https://docs.nstdata.io/docs/crawl/workflow) · [远程 MCP](https://docs.nstdata.io/docs/mcp-server/remote)
