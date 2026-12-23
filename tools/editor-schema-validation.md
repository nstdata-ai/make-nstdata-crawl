# Local editor checks

Run `npm run schema` from the repository root after installing dependencies. It checks the JSON in `app/` and `oauth/` with the bundled [Make editor schemas](editor-schemas/README.md). See [third-party notices](../NOTICE.md).

To inspect one directory, run `node tools/editor-schemas/validate.mjs app --json`. Check warnings against the corresponding Make editor section. Files without an editor schema, including component metadata, are reported separately. The deployment plan also checks module names, types, connection bindings and OAuth configuration.

After changing the generator, run `npm run build`, `npm run examples` and `npm test`. The editor checks do not execute requests or validate the live organization.
