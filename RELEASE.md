# Release checklist

Everything below runs from this directory. Nothing here publishes on its own;
the steps that upload are marked **publish**.

Companion plugin for Excel selection import: **`dsh-excel-limited-editor`**.
Its selection API is documented in `docs/SELECTION-IMPORT.md`.

## 0. One-time metadata

Fill the account-specific fields before the first publish (they are intentionally
absent from the manifest until you own the URLs):

```sh
npm pkg set author.name="Your Name"
npm pkg set repository.type=git \
  repository.url="git+https://github.com/yasaxiwind/dsh-data-console.git" \
  homepage="https://github.com/yasaxiwind/dsh-data-console#readme" \
  bugs.url="https://github.com/yasaxiwind/dsh-data-console/issues"
```

Then rebuild the marketplace index so it carries the repository and homepage:

```sh
npm run market:build
```

## 1. Checks

```sh
npm test                 # syntax + 21 sidecar tests
npm run verify:package   # manifest, locales, detail docs, icon, exports, files
npm run release:check    # both of the above
npm pack --dry-run       # exact file list that would be published
```

Requirements: Node.js 20+ and Python 3.10+ with `pandas` and `openpyxl`; Figure Studio tests additionally install `matplotlib` from `requirements-figures.txt`. matplotlib stays optional at runtime: without it the Figure tab reports the missing dependency and the rest of the console keeps working.
(the bundled DSH runtime works too). `test:routes` additionally needs a running
Host and a browser session cookie; it is not part of `release:check`.

Review the `npm pack --dry-run` list:

- included: `index.js`, `client.js`, `py/sidecar.py`, `py/figure_renderer.py`, `requirements-figures.txt`, `test` **not** included,
  `py/__pycache__` **not** included, `cordis.patch.yml`, `locale/*.json`,
  `docs/*`, `icon.svg`, `README.md`, `README.zh.md`, `LICENSE`, `CHANGELOG.md`;
- no `browser-screenshots/`, `scratch/` or `*.tgz`.

## 2. Version

The version lives in `package.json` and `CHANGELOG.md`. Bump both, then:

```sh
npm run market:build   # writes market/index.json with the new version
npm pack               # dsh-data-console-<version>.tgz
```

## 3. Publish to npm — **publish**

```sh
npm login
npm publish            # unscoped package: public by default
npm view dsh-data-console version dist.tarball
```

If the package is ever moved under a scope, use `npm publish --access public`
and add `publishConfig.access` (already set to `public`).

## 4. Install test from the registry

In a clean DSH profile (not the development link):

```sh
dsh plugin --profile <profile> add dsh-data-console@1.2.0
```

or **Settings → Plugins → + Add plugin** in the desktop app and enter the package
name. Restart if the Host asks for it, then open the console and load a CSV.
Uninstall the test copy afterwards.

## 5. GitHub — **publish**

```sh
git init
git add .
git commit -m "dsh-data-console 1.2.0"
git branch -M main
git remote add origin git@github.com:yasaxiwind/dsh-data-console.git
git push -u origin main
git tag v1.2.0 && git push origin v1.2.0
```

Create a GitHub Release for `v1.2.0` and attach `dsh-data-console-1.2.0.tgz`
from step 2. The tag also triggers `.github/workflows/release.yml`, which
publishes to npm when the `NPM_TOKEN` secret exists.

## 6. Marketplace listings

- **Self-hosted DSH index**: `market/index.json` is a format-1 plugin market
  index. Host it at any https URL (raw GitHub, jsDelivr, GitHub Pages) and add it
  under **Plugins → Discover → Index sources**. jsDelivr form:
  `https://cdn.jsdelivr.net/gh/yasaxiwind/dsh-data-console@v1.2.0/market/index.json`
- **awesome-dsh-plugin catalog**: open a PR to
  <https://github.com/awesome-dsh-plugin/awesome-dsh-plugin> that adds exactly
  one file, `data/plugins/yasaxiwind__dsh-data-console.yml`:

  ```yaml
  url: https://github.com/yasaxiwind/dsh-data-console
  name: yasaxiwind/dsh-data-console
  category: tools
  description:
    en: 'Local data console: open CSV/Excel/JSON, profile columns, sort and filter the table, run SQL with joins, draw 19 chart types, import Excel selections, and export CSV/XLSX/PNG, with five bounded agent tools.'
    zh: '本地数据工作台：打开 CSV/Excel/JSON，查看列画像、排序筛选、SQL 多表查询、19 种图表、Excel 选区导入与 CSV/XLSX/PNG 导出，并向 agent 提供五个有界工具。'
  ```

  The catalog requires the repository to be at least one day old and to carry the
  `dsh-plugin` topic; CI re-checks stale submissions, so a PR opened earlier can
  pass after the age requirement is met. Do not hand-edit the generated READMEs.
- **DSH Discover**: any user can add the index URL above; no central submission
  is required.

## 7. Mirrors and CDNs

- `registry.npmmirror.com` mirrors npm automatically; Chinese users can install
  through it without extra work.
- jsDelivr and unpkg serve the published files for docs and the market index:
  `https://cdn.jsdelivr.net/npm/dsh-data-console@1.2.0/`.
- A private/team registry (Verdaccio, GitHub Packages, GitLab Package Registry)
  uses the same tarball, e.g. `npm publish --registry https://npm.pkg.github.com`
  after setting the package scope.

## 8. After publishing

- Install once from npm in a fresh profile and repeat a short smoke test:
  open CSV, profile, table sort, SQL, chart, export, agent `data_query`.
- Check the detail page in **Plugins** (English and Chinese) and the icon.
- Add the release notes link to the GitHub Release.
