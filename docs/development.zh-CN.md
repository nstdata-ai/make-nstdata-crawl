# 构建和验证私有 Make App

[English](development.en.md) · [用户教程](install.zh-CN.md) · [项目首页](../README.zh-CN.md)

本指南面向获授权的应用维护者。所在组织已安装 App 的用户可以直接看[用户教程](install.zh-CN.md)。本仓库对应一个 Make v1 应用，包含两个连接和 13 个模块。npm 包版本与 Make 应用版本分别管理。

## 本地构建

建议使用 Node.js 24 LTS 和 npm，在全新目录执行。

```sh
git clone https://github.com/nstdata-ai/make-nstdata-crawl.git
cd make-nstdata-crawl
npm ci --ignore-scripts
npm run build
npm run examples
npm test
npm run upload
```

不带参数的 `npm run upload` 只在本地检查部署计划。以上检查无需提供 Make 账号或 Nstdata 凭据。测试使用模拟数据和本地回环服务，检查生成文件、适用的编辑器规则、TypeScript、连接逻辑、模块映射和亚马逊竞品监控工作流。目标组织里的实际运行效果仍需通过私有场景验证。

- 修改 [src](../src) 后运行 `npm run build`，生成 [app](../app) 与 [oauth](../oauth)。只改生成的 JSON 会导致一致性检查失败。
- 修改 [monitor](../monitor) 或[工作流生成脚本](../scripts/blueprints.mjs)后执行 `npm run examples`，重新生成完整版蓝图和 [Google Sheets 建表请求正文](google-sheets-request.json)。若要匹配不同的技术标识，执行 `npm run examples -- --app-id my-crawl-v1`，把示例 ID 换成实际值。
- [USAGE.md](../USAGE.md) 用作应用内英文帮助。[原始图标](../assets/nstdata.png)沿用 Dify 集成的 PNG。[512 像素版](../assets/make-icon.png)按 [Make 图标要求](https://developers.make.com/custom-apps-documentation/create-your-first-app/app-logo)调整尺寸。

## 准备 OAuth

为当前环境在 Nstdata Crawl 授权服务登记一个独立的**公共客户端**。如果还没有客户端 ID，可[联系 Nstdata](mailto:developer@nstdata.io)。客户端需要支持授权码、PKCE（S256）和刷新令牌。[Make 回调](https://developers.make.com/custom-apps-documentation/app-components/connections/oauth2)使用 `{{oauth.makeRedirectUri}}`，对应 `https://www.make.com/oauth/cb/app`。资源为 `https://mcp.nstdata.io/crawl`，权限为 `crawl:use offline_access`。

客户端 ID 用于标识这项集成。不要把客户端密钥、访问令牌或刷新令牌写入模板。每位用户通过 Make 自行登录授权。API Key 模块独立使用 REST 连接。

## 方式一 · 在 Make 编辑器配置

1. 进入 **Custom apps**，新建私有 App，记下技术标识。按[应用元数据](../app/metadata.json)填写名称、主题色和简介，将 [base.json](../app/base.json) 复制到 Base，上传 512 像素图标，将英文应用内帮助填入 Readme。
2. 根据 [nstdata](../app/connections/nstdata) 创建 Basic 连接，根据 [crawlOAuth](../oauth/connections/crawlOAuth) 创建 OAuth 2.0 连接。按各目录的元数据、参数和通信配置（`api.json`）填写。OAuth 可选权限来自 `scopes.json`，默认权限来自 `scope.json`。在**编辑器的 OAuth 通信配置**中，将授权、换取令牌、刷新令牌三处 `REPLACE_WITH_PUBLIC_CLIENT_ID` 替换为同一个已登记的 ID。
3. 创建七个 [REST 模块](../app/modules)和六个 [OAuth 模块](../oauth/modules)，分别选择对应的连接。保留各 `metadata.json` 中的技术名称，按 `typeId` 选择 Action（4）、Search（9）或 Universal（12）。

| 模块目录中的文件 | 编辑器对应内容 |
| --- | --- |
| `parameters.json` | 静态参数 |
| `expect.json` | 可映射参数 |
| `api.json` | 通信配置 |
| `interface.json` | 输出结构 |
| `samples.json` | 示例输出 |

4. 保存后，保持[私有可见性](https://developers.make.com/custom-apps-documentation/create-your-first-app/app-visibility)，安装到目标组织，在场景画布中搜索模块。只体验 API Key 时可先配置 REST 连接和模块。部署脚本的完整校验需要两组模块都已配置。

## 方式二 · SDK 一次性创建

[脚本](../scripts/upload.ts)适用于在美国区域**新建**技术标识为 `nstdata-crawl` 的私有应用。若 Make 分配了不同的 ID 或应用已经存在，请使用编辑器操作。脚本直接读取进程环境变量，请通过安全的环境配置注入以下值。

| 环境变量 | 内容 |
| --- | --- |
| `MAKE_ZONE` | Make 工作区实际域名，例如 `us2.make.com` |
| `MAKE_ACCOUNT_EMAIL` | Make API Token 所属账号的预期邮箱 |
| `MAKE_API_KEY` | 能读取账号信息、管理自定义应用的 Make API Token |
| `NSTDATA_MAKE_CLIENT_ID` | 当前环境登记的公共 OAuth 客户端 ID |

只有确定要在远端新建时才运行 `npm run upload -- --create`。脚本先核对账号，遇到技术名或显示名重复会停止。创建过程中逐项写入并回读，发现不一致就停止，不自动回滚已创建的部分。重试前请先检查远端状态。使用 `npm run verify` 可以对匹配的私有应用进行只读核对。两个命令都不会提审。

## 验证安装效果

在画布中添加[单页和整站模块](install.zh-CN.md)，分别验证两种连接。复用原任务编号，检查正文读取，并在访问令牌过期后用原 OAuth 连接再次运行，检查是否自动续期。测试期间保持定时运行关闭。[竞品监控](amazon.zh-CN.md)先在当前场景中使用独立测试表，并保持 `PREVIEW` 模式。测试报告中不要记录凭据或私有响应正文。
