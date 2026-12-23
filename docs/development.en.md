# Build and verify a private Make app

[简体中文](development.zh-CN.md) · [User guide](install.en.md) · [Repository](../README.md)

This guide is for authorized app maintainers. If your organization already has the app, start with the [user guide](install.en.md). The repository contains one version 1 app with two connections and 13 modules. The package version is independent of the Make app version.

## Build locally

Use Node.js 24 LTS and npm. Run from a clean checkout.

```sh
git clone https://github.com/nstdata-ai/make-nstdata-crawl.git
cd make-nstdata-crawl
npm ci --ignore-scripts
npm run build
npm run examples
npm test
npm run upload
```

With no flags, `npm run upload` only checks a local plan. No Make account or Nstdata credentials are needed for these checks. The test suite uses fixtures and a local loopback server. It checks the generated JSON, applicable editor schemas, TypeScript, connection behavior, module mappings and the Amazon workflow. A private scenario run is still needed to check the target organization.

- Edit [src](../src) and regenerate [app](../app) and [oauth](../oauth) with `npm run build`. Editing generated JSON alone will fail the consistency check.
- Edit [monitor](../monitor) or the [blueprint generator](../scripts/blueprints.mjs) and run `npm run examples` to regenerate the monitor and its [Google Sheets request body](google-sheets-request.json). Use `npm run examples -- --app-id my-crawl-v1` for a local copy with your technical app ID.
- [USAGE.md](../USAGE.md) supplies the English in-app help. The [original icon](../assets/nstdata.png) is shared with the Dify integration. The [512 px PNG](../assets/make-icon.png) is sized for [Make's logo requirements](https://developers.make.com/custom-apps-documentation/create-your-first-app/app-logo).

## Prepare OAuth

Register a dedicated **public client** with the Nstdata Crawl authorization service for your environment. Contact [Nstdata](mailto:developer@nstdata.io) if you need an ID. The client must support authorization code with PKCE (S256), refresh tokens and the [Make callback](https://developers.make.com/custom-apps-documentation/app-components/connections/oauth2) `https://www.make.com/oauth/cb/app` used by `{{oauth.makeRedirectUri}}`. The resource is `https://mcp.nstdata.io/crawl` and scopes are `crawl:use offline_access`.

The public client ID identifies the integration. Never put a client secret, access token or refresh token in the template. Individual users sign in through Make. The API key modules continue to use the REST connection independently.

## Option A · Use the Make editor

1. In **Custom apps**, create a private app. Record its technical ID. Use [metadata](../app/metadata.json) for the label, theme and description. Copy [base.json](../app/base.json) to Base, add the 512 px PNG and use the English in-app guide as the Readme.
2. Create a Basic connection from [nstdata](../app/connections/nstdata) and an OAuth 2.0 connection from [crawlOAuth](../oauth/connections/crawlOAuth). Use each folder's metadata, parameters and communication (`api.json`). For OAuth, set available scopes from `scopes.json` and defaults from `scope.json`. In the **editor copy** of OAuth communication, replace all three `REPLACE_WITH_PUBLIC_CLIENT_ID` entries for authorization, exchange and refresh with the same registered ID.
3. Create the seven [REST modules](../app/modules) and six [OAuth modules](../oauth/modules). Assign the matching connection to each. Preserve each technical name from `metadata.json`. Choose Action (4), Search (9) or Universal (12) according to `typeId`.

| File in each module | Editor content |
| --- | --- |
| `parameters.json` | Static parameters |
| `expect.json` | Mappable parameters |
| `api.json` | Communication |
| `interface.json` | Output interface |
| `samples.json` | Sample output |

4. Save the app, install it in the intended organization with [private visibility](https://developers.make.com/custom-apps-documentation/create-your-first-app/app-visibility) and check that the modules appear in the scenario builder. An API key–only trial can use just the REST connection and modules. The scripted verifier expects both sets.

## Option B · Provision once with the SDK

The [script](../scripts/upload.ts) targets a **new** private app with the exact technical ID `nstdata-crawl` in a US zone. Use the editor if Make assigns a different ID or if the app already exists. Supply these variables through your secure environment. The script reads the process environment directly.

| Variable | Value |
| --- | --- |
| `MAKE_ZONE` | Actual host from the Make workspace URL, for example `us2.make.com` |
| `MAKE_ACCOUNT_EMAIL` | Expected email of the Make API token owner |
| `MAKE_API_KEY` | Make API token authorized to access the profile and manage custom apps |
| `NSTDATA_MAKE_CLIENT_ID` | Registered public OAuth client ID for this installation |

Only run `npm run upload -- --create` to create remote resources. The script checks the profile, refuses a matching name or label, then writes and reads back the private configuration. It stops on mismatches and does not roll back a partial creation. Inspect the remote app before any retry. Use `npm run verify` for a read-only comparison of a matching private app. Neither command submits an app for review.

## Check the installation

Test both connections by adding the [page and site modules](install.en.md) directly to the canvas. Reuse the original task IDs, test stored content, and check a later OAuth request after token expiry without reconnecting. Keep schedules off during testing. For the [monitor](amazon.en.md), use a fresh sheet and keep the same scenario in `PREVIEW` mode. Avoid recording credentials or private response bodies in test reports.
