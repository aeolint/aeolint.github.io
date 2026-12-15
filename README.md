# aeolint.github.io

The AEOLint landing page. Static files, published by GitHub Pages from the
`main` branch root. Live at **https://aeolint.github.io**.

The page's job is to catch the search traffic — *"seo linter"*, *"aeo
checker"*, *"llms.txt checker"*, *"ai crawler checker"*, *"check my website
seo"* — explain what the CLI does, and send people to the web app at
<https://www.x-cmd.com/aeolint/>.

## Layout

```
index.html                    English landing page
zh/index.html                 Chinese landing page
404.html                      Not-found page
robots.txt                    Crawl policy — explicitly allows the AI crawlers
sitemap.xml                   Sitemap, with hreflang alternates
llms.txt                      Machine-readable map of the site
.nojekyll                     Serve files as-is (no Jekyll processing)
rules.json                    The rule catalog — GENERATED, committed
assets/og.svg                 Social card image
assets/favicon.svg            Favicon
samples/                      Captured real CLI output shown on the page
scripts/gen-rules.mjs         Generate rules.json from the engine
scripts/check-rules.mjs       Fail if rules.json has drifted from the engine
scripts/build.mjs             Render index.html + zh/index.html
.github/workflows/            CI: fails on rule drift
```

## The rule catalog is generated, not written

The rule ids, families, severities and descriptions live in the **engine**,
not here. `scripts/gen-rules.mjs` reads `RULES` out of `@aeolint/core` and
projects it into `rules.json`:

```bash
node scripts/gen-rules.mjs      # write rules.json
node scripts/check-rules.mjs    # exit non-zero if rules.json is stale
```

The script looks for the SDK at `../sdk` (the sibling checkout) or in
`node_modules/@aeolint/core`. The only thing it adds by hand is the Chinese
translation of each description and the per-rule grouping — those are
editorial content for this page, so they live in the script's `EXTRAS` table.

`scripts/check-rules.mjs` re-runs the generator in memory and compares bytes.
CI runs it on every push, so the page can never advertise a rule the CLI
does not actually check.

## Rendering the pages

`index.html` and `zh/index.html` are committed — GitHub Pages serves them
as-is, with no build step. But the rule tables on them are long and
mechanical, so they are rendered from `rules.json`:

```bash
node scripts/build.mjs
```

Run it whenever `rules.json` changes. The page shell (copy, CSS, layout)
lives in `scripts/build.mjs`; the rule tables come from the generated JSON.

## The sample output is a real run

The output shown on the page is captured from an actual CLI run, not
written by hand:

```bash
cd ../cli
node dist/aeolint.mjs check https://example.com \
  > ../aeolint.github.io/samples/aeolint-check-example.com.txt
node dist/aeolint.mjs check https://example.com --json \
  > ../aeolint.github.io/samples/aeolint-check-example.com.json
```

The page renders those files verbatim, so a reader can diff the page against
their own terminal.

## No external dependencies

One file per page, CSS inlined, no framework, no CDN, no web font. The
only external URLs on the page are outbound links (the web app, GitHub,
crates.io, npm) and the `schema.org` JSON-LD context. There is no
JavaScript at all — the page works with scripting disabled.

## Related

- CLI (Rust): <https://github.com/aeolint/aeolint>
- CLI (Node): <https://github.com/aeolint/cli>
- Engine SDK: <https://github.com/aeolint/sdk>
- Web app: <https://www.x-cmd.com/aeolint/>
- Docs: <https://aeolint.dev>
