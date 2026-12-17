#!/usr/bin/env node
/**
 * Render `index.html` and `zh/index.html` from `rules.json`.
 *
 * The pages are static files that GitHub Pages serves directly. But the
 * rule catalog on them is long and mechanical — 31 rows, each with an id,
 * a severity badge, a family and a description. Writing those by hand is
 * how catalogs drift.
 *
 * So: the page *shell* lives in this script as a template, and the rule
 * tables are rendered from the committed `rules.json`, which is itself
 * generated from the engine registry by `scripts/gen-rules.mjs`.
 *
 * The generated HTML is committed, so Pages needs no build step. Running
 * this script is only necessary when `rules.json` changes.
 *
 * Usage:
 *   node scripts/build.mjs
 */

import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');

/* ------------------------------------------------------------------ */
/* Shared data                                                        */
/* ------------------------------------------------------------------ */

const SITE = {
  origin: 'https://aeolint.github.io',
  webapp: 'https://www.x-cmd.com/aeolint/',
  repo: 'https://github.com/aeolint/aeolint',
  cliRepo: 'https://github.com/aeolint/cli',
  sdkRepo: 'https://github.com/aeolint/sdk',
  crates: 'https://crates.io/crates/aeolint',
  npm: 'https://www.npmjs.com/package/aeolint',
  sdkNpm: 'https://www.npmjs.com/package/@aeolint/core',
  dev: 'https://aeolint.dev',
};

/**
 * The sample output shown on the page.
 *
 * These are **not** hand-written. They are the captured stdout / stdout of
 * a real run of `aeolint check https://example.com`, committed under
 * `samples/`. To refresh them:
 *
 *   cd ../cli && node dist/aeolint.mjs check https://example.com \
 *     > ../aeolint.github.io/samples/aeolint-check-example.com.txt
 *
 * The page renders them verbatim — no trimming, no reformatting — so a
 * reader can diff the page against their own terminal.
 */
const SAMPLE_FILES = {
  terminal: 'samples/aeolint-check-example.com.txt',
  json: 'samples/aeolint-check-example.com.json',
};

/* ------------------------------------------------------------------ */
/* HTML helpers                                                       */
/* ------------------------------------------------------------------ */

const esc = (s) =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** The severity label per language. */
function severityLabel(sev, lang) {
  if (lang === 'zh') {
    return { error: '错误', warning: '警告', info: '提示' }[sev] ?? sev;
  }
  return { error: 'Error', warning: 'Warning', info: 'Info' }[sev] ?? sev;
}

/**
 * Render the rule catalog.
 *
 * Each group becomes a table. The group heading names the concern (which
 * is what a searcher types: "canonical check", "llms.txt", "AI crawler
 * access"), and every row names the rule id, its severity and what it
 * checks.
 */
function renderRules(catalog, lang) {
  const byId = new Map(catalog.rules.map((r) => [r.id, r]));

  return catalog.groups
    .map((group) => {
      const name = lang === 'zh' ? group.nameZh : group.name;
      const rows = group.rules
        .map((id) => {
          const rule = byId.get(id);
          const desc = lang === 'zh' ? rule.checksZh : rule.checks;
          const sev = rule.severity;
          const also = rule.alsoSeverity;
          const sevText = also
            ? `${severityLabel(sev, lang)} / ${severityLabel(also, lang)}`
            : severityLabel(sev, lang);
          return `          <tr>
            <td><code class="rid">${esc(rule.id)}</code></td>
            <td><span class="sev sev-${esc(sev)}">${esc(sevText)}</span></td>
            <td>${esc(desc)}</td>
          </tr>`;
        })
        .join('\n');

      return `        <h3 class="rule-group">${esc(name)}</h3>
        <p class="section-lede">${esc(lang === 'zh' ? group.answerZh : group.answer)}</p>
        <div class="table-wrap">
          <table class="rules">
            <caption class="sr-only">${esc(name)}</caption>
            <thead>
              <tr>
                <th scope="col">${lang === 'zh' ? '规则 ID' : 'Rule ID'}</th>
                <th scope="col">${lang === 'zh' ? '级别' : 'Severity'}</th>
                <th scope="col">${lang === 'zh' ? '检查什么' : 'What it checks'}</th>
              </tr>
            </thead>
            <tbody>
${rows}
            </tbody>
          </table>
        </div>`;
    })
    .join('\n');
}

/* ------------------------------------------------------------------ */
/* Shared CSS                                                         */
/* ------------------------------------------------------------------ */

const CSS = `
:root {
  --bg: #0b1020;
  --bg-soft: #111834;
  --panel: #151d3d;
  --panel-2: #1b2450;
  --line: #2a3565;
  --text: #e8ecf8;
  --muted: #a9b4d4;
  --accent: #6ee7b7;
  --accent-2: #7dd3fc;
  --accent-ink: #04231a;
  --err: #fca5a5;
  --warn: #fcd34d;
  --info: #93c5fd;
  --maxw: 62rem;
}

* { box-sizing: border-box; }

html { -webkit-text-size-adjust: 100%; scroll-behavior: smooth; }

body {
  margin: 0;
  background: var(--bg);
  color: var(--text);
  font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto,
    "Helvetica Neue", Arial, "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif;
  font-size: 17px;
  line-height: 1.65;
}

code, pre, kbd { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace; }

a { color: var(--accent-2); text-underline-offset: 3px; }
a:hover { color: #bae6fd; }

.wrap { max-width: var(--maxw); margin: 0 auto; padding: 0 1.25rem; }

.skip {
  position: absolute; left: -9999px; top: 0; background: var(--accent);
  color: var(--accent-ink); padding: .6rem 1rem; z-index: 10;
}
.skip:focus { left: 0; }

/* ---- header ---- */
.site-header {
  border-bottom: 1px solid var(--line);
  background: rgba(11, 16, 32, .92);
  position: sticky; top: 0; z-index: 5;
}
.site-header .wrap {
  display: flex; align-items: center; justify-content: space-between;
  gap: 1rem; min-height: 3.5rem; flex-wrap: wrap;
}
.brand {
  font-weight: 700; font-size: 1.05rem; letter-spacing: -.01em;
  color: var(--text); text-decoration: none;
}
.brand span { color: var(--accent); }
.site-nav { display: flex; gap: 1rem; flex-wrap: wrap; font-size: .92rem; }
.site-nav a { color: var(--muted); text-decoration: none; }
.site-nav a:hover { color: var(--text); text-decoration: underline; }

/* ---- hero ---- */
.hero { padding: 3.5rem 0 2.5rem; }
.hero h1 {
  font-size: clamp(1.9rem, 5.2vw, 3rem);
  line-height: 1.15; letter-spacing: -.02em; margin: 0 0 .75rem;
}
.hero .tagline { font-size: clamp(1.02rem, 2.4vw, 1.2rem); color: var(--muted); margin: 0 0 1.25rem; max-width: 46rem; }
.hero .lede { color: var(--text); max-width: 46rem; }
.eyebrow {
  display: inline-block; font-size: .78rem; letter-spacing: .09em; text-transform: uppercase;
  color: var(--accent); background: rgba(110, 231, 183, .1);
  border: 1px solid rgba(110, 231, 183, .3);
  padding: .25rem .6rem; border-radius: 999px; margin-bottom: 1rem;
}

/* ---- buttons ---- */
.cta-row { display: flex; flex-wrap: wrap; gap: .75rem; margin: 1.75rem 0 1rem; }
.btn {
  display: inline-block; padding: .8rem 1.4rem; border-radius: .55rem;
  font-weight: 650; text-decoration: none; font-size: 1rem; border: 1px solid transparent;
}
.btn-primary { background: var(--accent); color: var(--accent-ink); }
.btn-primary:hover { background: #86f0c6; color: var(--accent-ink); }
.btn-secondary { background: var(--panel); color: var(--text); border-color: var(--line); }
.btn-secondary:hover { background: var(--panel-2); color: var(--text); }
.cta-note { color: var(--muted); font-size: .92rem; }

/* ---- sections ---- */
section { padding: 2.75rem 0; border-top: 1px solid var(--line); }
section:first-of-type { border-top: 0; }
h2 { font-size: clamp(1.4rem, 3.2vw, 1.85rem); letter-spacing: -.015em; margin: 0 0 .6rem; }
h3 { font-size: 1.12rem; margin: 2rem 0 .6rem; }
.section-lede { color: var(--muted); max-width: 46rem; margin: 0 0 1.25rem; }

/* ---- cards ---- */
.grid { display: grid; gap: 1rem; grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr)); }
.card {
  background: var(--panel); border: 1px solid var(--line);
  border-radius: .7rem; padding: 1.1rem 1.15rem;
}
.card h3 { margin: 0 0 .4rem; font-size: 1.02rem; }
.card p { margin: 0; color: var(--muted); font-size: .95rem; }
.card .tag {
  display: inline-block; font-size: .72rem; letter-spacing: .06em; text-transform: uppercase;
  color: var(--accent-2); border: 1px solid var(--line); border-radius: 999px;
  padding: .1rem .55rem; margin-bottom: .55rem;
}

/* ---- code ---- */
pre {
  background: #060a18; border: 1px solid var(--line); border-radius: .6rem;
  padding: 1rem 1.1rem; overflow-x: auto; font-size: .86rem; line-height: 1.55;
  color: #d6e2ff; margin: 0 0 1rem;
}
pre code { font-size: inherit; }
.code-label {
  font-size: .8rem; color: var(--muted); margin: 0 0 .4rem;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}
code:not(pre code) {
  background: var(--panel-2); border: 1px solid var(--line); border-radius: .3rem;
  padding: .08em .35em; font-size: .88em;
}
.tabs { display: flex; gap: .5rem; flex-wrap: wrap; margin-bottom: .75rem; }
.tab {
  font-size: .85rem; padding: .3rem .7rem; border-radius: 999px;
  border: 1px solid var(--line); background: var(--panel); color: var(--muted);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}
pre:target, .tab:target { }

/* ---- tables ---- */
.table-wrap { overflow-x: auto; margin-bottom: 1.25rem; border-radius: .6rem; border: 1px solid var(--line); }
table.rules { width: 100%; border-collapse: collapse; font-size: .9rem; }
table.rules th, table.rules td { text-align: left; padding: .55rem .8rem; vertical-align: top; }
table.rules thead th {
  background: var(--panel-2); font-size: .78rem; letter-spacing: .05em;
  text-transform: uppercase; color: var(--muted); white-space: nowrap;
}
table.rules tbody tr { border-top: 1px solid var(--line); }
table.rules tbody tr:nth-child(even) { background: rgba(255,255,255,.02); }
code.rid { white-space: nowrap; font-size: .84rem; background: none; border: 0; padding: 0; color: var(--accent-2); }
.sev {
  display: inline-block; font-size: .74rem; font-weight: 650; padding: .1rem .5rem;
  border-radius: .3rem; white-space: nowrap;
}
.sev-error { background: rgba(252,165,165,.15); color: var(--err); border: 1px solid rgba(252,165,165,.35); }
.sev-warning { background: rgba(252,211,77,.14); color: var(--warn); border: 1px solid rgba(252,211,77,.32); }
.sev-info { background: rgba(147,197,253,.14); color: var(--info); border: 1px solid rgba(147,197,253,.32); }
.rule-group { scroll-margin-top: 4.5rem; }

/* ---- misc lists ---- */
ul.plain { padding-left: 1.1rem; margin: 0 0 1rem; }
ul.plain li { margin-bottom: .3rem; }
dl.faq { margin: 0; }
dl.faq dt { font-weight: 650; margin-top: 1rem; }
dl.faq dd { margin: .3rem 0 0; color: var(--muted); }

.stat-row { display: flex; flex-wrap: wrap; gap: .6rem; margin: 0 0 1.5rem; }
.stat {
  background: var(--panel); border: 1px solid var(--line); border-radius: .6rem;
  padding: .6rem .95rem; font-size: .88rem; color: var(--muted);
}
.stat b { color: var(--text); font-size: 1.05rem; display: block; line-height: 1.3; }

.linkrow { display: flex; flex-wrap: wrap; gap: .6rem; }
.linkrow a {
  background: var(--panel); border: 1px solid var(--line); border-radius: .5rem;
  padding: .5rem .85rem; text-decoration: none; font-size: .92rem; color: var(--text);
}
.linkrow a:hover { background: var(--panel-2); }
.linkrow a span { color: var(--muted); font-size: .82rem; display: block; }

footer {
  border-top: 1px solid var(--line); padding: 2rem 0 2.5rem; color: var(--muted); font-size: .9rem;
}
footer a { color: var(--accent-2); }
.footer-grid { display: flex; flex-wrap: wrap; gap: 1.5rem 2.5rem; justify-content: space-between; }
.footer-links { display: flex; flex-wrap: wrap; gap: 1rem; }

.sr-only {
  position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
  overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; border: 0;
}

@media (max-width: 30rem) {
  body { font-size: 16px; }
  .site-nav { font-size: .85rem; gap: .75rem; }
  pre { font-size: .78rem; }
  table.rules { font-size: .85rem; }
}

@media (prefers-reduced-motion: reduce) {
  html { scroll-behavior: auto; }
}
`;

/* ------------------------------------------------------------------ */
/* JSON-LD                                                            */
/* ------------------------------------------------------------------ */

/**
 * The FAQ, as data — so the visible list and the FAQPage markup come from
 * one place and cannot drift apart.
 */
const FAQ = {
  en: [
    { q: "What is AEO?", a: "AEO is Answer Engine Optimization — the practice of making sure AI answer engines such as ChatGPT Search, Perplexity and Google AI Overviews can crawl, parse and quote your page. It shares most of its plumbing with SEO but adds requirements around crawler access, structured data and how directly your prose answers a question." },
    { q: "What is GEO, and how is it different from AEO?", a: "GEO is Generative Engine Optimization — the same content measured for how well a generative engine can extract and cite it. In AEOLint the two live in one rule family and are checked together; --preset geo is an alias of --preset aeo." },
    { q: "Does my site really need an llms.txt?", a: "It is helpful but not mandatory, and AEOLint treats it that way — a missing /llms.txt is an informational finding, never an error. Publish one if you want to give AI agents a curated map of your site; do not assume it is what gets you cited." },
    { q: "Does the AI crawler rule block me from using my content for training?", a: "No, and that is the point of the split. Blocking GPTBot, ClaudeBot, Google-Extended, CCBot or Bytespider — the training crawlers — is a warning, because that is a legitimate choice. Blocking OAI-SearchBot, Claude-SearchBot or PerplexityBot — the crawlers that fetch pages to cite them in answers — is an error, because it removes you from AI results entirely." },
    { q: "Do you check my meta keywords tag?", a: "No, and that is deliberate. Google stopped using the keywords meta tag in 2009 and its docs now say the tag has no effect on indexing or ranking at all — checking it would only give you false reassurance. AEOLint spends the budget where engines actually look: the title, image alt text, response headers, and whether an AI crawler is allowed in." },
    { q: "Is AEOLint free?", a: "Yes. AEOLint is free and open source, licensed MIT OR Apache-2.0. The web app and the CLI both cost $0 and there is no account, no key and no usage cap." },
    { q: "Does it check my site from the outside or from the inside?", a: "Both ways are supported. aeolint check https://example.com fetches the page and probes /robots.txt, /sitemap.xml, /llms.txt and /llms-full.txt at the same origin. aeolint check ./dist reads a local build directory — useful in CI, before you deploy." },
    { q: "What counts as a \"check my website SEO\" score?", a: "One number from 0 to 100 plus a letter grade, derived from every finding: errors cost 8 points each (capped at 60), warnings 3 each (capped at 25), infos 1 each (capped at 10)." },
  ],
  zh: [
    { q: "为什么你们不查 meta keywords？", a: "故意的。Google 2009 年就官方声明不用这个标签，现在的文档写的是「对索引与排名毫无影响」——查它只会给你一个假的安心感。AEOLint 把预算花在引擎真的看的地方：标题、图片 alt、响应头，以及 AI 爬虫放不放行。" },
    { q: "AEO 是什么？", a: "AEO 即 Answer Engine Optimization（答案引擎优化），指让 ChatGPT Search、 Perplexity、Google AI Overviews 这类答案引擎能够抓取、解析并引用你的页面。 它和 SEO 共享大部分底层要求，但额外考察爬虫准入、结构化数据，以及你的正文 是否能直接回答一个问题。" },
    { q: "GEO 和 AEO 有什么区别？", a: "GEO 即 Generative Engine Optimization（生成式引擎优化），是同一份内容被衡量 “生成式引擎能不能抽取与引用”的程度。在 AEOLint 里两者属于同一族规则，一起检查； --preset geo 就是 --preset aeo 的别名。" },
    { q: "我的网站真的需要 llms.txt 吗？", a: "有帮助，但不是必须，AEOLint 也是这么判定的 —— 缺 /llms.txt 只算提示级（Info），永远不是错误。想要就给 AI agent 一份精选站点地图； 但别以为有了它就会被引用。" },
    { q: "AI 爬虫那条规则会逼我开放内容给模型训练吗？", a: "不会，这正是区分两类的意义。屏蔽 GPTBot、ClaudeBot、 Google-Extended、CCBot、Bytespider 这些训练型爬虫只判 Warning，因为那是合理的选择。而屏蔽 OAI-SearchBot、Claude-SearchBot、PerplexityBot 这些负责抓取并引用的检索型爬虫会判 Error —— 那等于把自己踢出 AI 答案。" },
    { q: "AEOLint 收费吗？", a: "不收费。AEOLint 免费且开源，许可证是 MIT OR Apache-2.0。Web app 和 CLI 都是 0 元，无需账号、无需 API key、没有次数限制。" },
    { q: "它是外部体检还是读源码？", a: "两种都行。aeolint check https://example.com 会抓取页面，并在同一 域名下探测 /robots.txt、/sitemap.xml、llms.txt、 llms-full.txt。aeolint check ./dist 则读本地构建目录， 适合在 CI 里部署前跑。" },
    { q: "“检测我的网站 SEO”最后给出的分数是怎么算的？", a: "一个 0–100 的分数加一个字母等级，由全部命中推导：每条 Error 扣 8 分 （最多扣 60），每条 Warning 扣 3 分（最多扣 25），每条 Info 扣 1 分（最多扣 10）。" },
  ],
};

/**
 * Render the FAQ list.
 *
 * @param {string} lang
 * @returns {string}
 */
function renderFaq(lang) {
  const items = FAQ[lang] || FAQ.en;
  const dl = items
    .map((x) => `      <dt>${esc(x.q)}</dt>\n      <dd>${esc(x.a)}</dd>`)
    .join('\n');
  return `<dl class="faq">\n${dl}\n    </dl>`;
}

/** The SoftwareApplication + WebSite graph. */
function jsonLd(lang) {
  const graph = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': `${SITE.origin}/#website`,
        url: `${SITE.origin}/`,
        name: 'AEOLint',
        inLanguage: lang,
        description:
          'AEOLint is the all-in-one linter for SEO, AEO and GEO. Audit your website for Google, ChatGPT and Perplexity.',
        publisher: { '@id': `${SITE.origin}/#app` },
      },
      {
        '@type': 'SoftwareApplication',
        '@id': `${SITE.origin}/#app`,
        name: 'AEOLint',
        applicationCategory: 'DeveloperApplication',
        applicationSubCategory: 'SEO auditing',
        operatingSystem: 'macOS, Linux, Windows',
        url: `${SITE.origin}/`,
        downloadUrl: SITE.crates,
        softwareVersion: '0.1.0',
        license: 'https://opensource.org/licenses/MIT',
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'USD',
          availability: 'https://schema.org/InStock',
        },
        description:
          'AEOLint is a free and open source static linter that audits a website across SEO, AEO (Answer Engine Optimization) and GEO (Generative Engine Optimization). It checks 31 rules covering technical SEO, AI crawler access, llms.txt, JSON-LD structured data and answer-engine readiness.',
        featureList: [
          '31 rules: 16 technical SEO + 15 AEO/GEO',
          'Audits a live URL or a local static build directory',
          'recommended, seo and aeo/geo presets',
          'JSON output for CI pipelines and AI agents',
          'Free and open source (MIT or Apache-2.0)',
        ],
        softwareHelp: {
          '@type': 'WebPage',
          name: 'AEOLint documentation',
          url: SITE.dev,
        },
        screenshot: undefined,
      },
    ],
  };
  // The FAQ is on the page already; FAQPage markup is what lets an answer
  // engine lift it out as a real answer. Our own linter asks for it
  // (aeo/jsonld-type-suboptimal), and it is worth having.
  graph['@graph'].push({
    '@type': 'FAQPage',
    '@id': `${SITE.origin}/#faq`,
    inLanguage: lang,
    mainEntity: (FAQ[lang] || FAQ.en).map((x) => ({
      '@type': 'Question',
      name: x.q,
      acceptedAnswer: { '@type': 'Answer', text: x.a },
    })),
  });

  delete graph['@graph'][1].screenshot;
  return JSON.stringify(graph, null, 2);
}

/* ------------------------------------------------------------------ */
/* English page                                                       */
/* ------------------------------------------------------------------ */

function englishPage(catalog, sample) {
  const rules = renderRules(catalog, 'en');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>AEOLint — SEO, AEO &amp; GEO Linter | Audit Your Website</title>
<meta name="description" content="Free open source SEO linter and AEO checker. Audit your site for Google, ChatGPT and Perplexity: canonical, alt text, llms.txt, AI crawlers, JSON-LD." />
<meta name="keywords" content="seo linter, aeo checker, geo checker, llms.txt checker, ai crawler checker, check my website seo, seo audit tool, answer engine optimization, generative engine optimization, website seo checker" />
<link rel="canonical" href="${SITE.origin}/" />
<link rel="alternate" hreflang="en" href="${SITE.origin}/" />
<link rel="alternate" hreflang="zh-Hans" href="${SITE.origin}/zh/" />
<link rel="alternate" hreflang="x-default" href="${SITE.origin}/" />
<meta name="robots" content="index, follow, max-image-preview:large" />
<meta name="author" content="AEOLint" />

<meta property="og:type" content="website" />
<meta property="og:site_name" content="AEOLint" />
<meta property="og:locale" content="en_US" />
<meta property="og:locale:alternate" content="zh_CN" />
<meta property="og:url" content="${SITE.origin}/" />
<meta property="og:title" content="AEOLint — The all-in-one linter for SEO, AEO, and GEO" />
<meta property="og:description" content="Audit your website for Google, ChatGPT, and Perplexity. 31 rules covering technical SEO, AI crawler access, llms.txt and JSON-LD. Free and open source." />
<meta property="og:image" content="${SITE.origin}/assets/og.png" />
<meta property="og:image:alt" content="AEOLint — the all-in-one linter for SEO, AEO and GEO" />

<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="AEOLint — The all-in-one linter for SEO, AEO, and GEO" />
<meta name="twitter:description" content="Audit your website for Google, ChatGPT, and Perplexity. 31 rules. Free and open source." />
<meta name="twitter:image" content="${SITE.origin}/assets/og.png" />
<meta name="twitter:image:alt" content="AEOLint — the all-in-one linter for SEO, AEO and GEO" />

<link rel="icon" href="${SITE.origin}/assets/favicon.svg" type="image/svg+xml" />
<link rel="sitemap" type="application/xml" title="Sitemap" href="${SITE.origin}/sitemap.xml" />
<link rel="alternate" type="text/plain" title="llms.txt" href="${SITE.origin}/llms.txt" />

<script type="application/ld+json">
${jsonLd('en')}
</script>
<style>
${CSS}
</style>
</head>
<body>
<a class="skip" href="#main">Skip to main content</a>

<header class="site-header">
  <div class="wrap">
    <a class="brand" href="${SITE.origin}/">AEOLint<span>.</span></a>
    <nav class="site-nav" aria-label="Primary">
      <a href="#rules">Rules</a>
      <a href="#install">Install</a>
      <a href="#usage">Usage</a>
      <a href="#output">Output</a>
      <a href="#faq">FAQ</a>
      <a href="${SITE.origin}/zh/" lang="zh-Hans" hreflang="zh-Hans">中文</a>
      <a href="${SITE.webapp}">Web app</a>
    </nav>
  </div>
</header>

<main id="main">

<section class="hero">
  <div class="wrap">
    <span class="eyebrow">Free &amp; open source · MIT / Apache-2.0</span>
    <h1>AEOLint — the all-in-one linter for SEO, AEO, and GEO</h1>
    <div class="tagline">Audit your website for Google, ChatGPT, and Perplexity — SEO, AEO and GEO in one pass.</div>
    <p class="lede">
      What does it take to be ready for Google, ChatGPT and Perplexity? AEOLint is a
      one-stop static audit **tool** for the modern web. It reads a page once and grades it across
      three lenses at the same time: <strong>SEO</strong> (the technical
      foundation), <strong>AEO</strong> (Answer Engine Optimization — can ChatGPT and
      Perplexity crawl, parse and quote you?) and <strong>GEO</strong> (Generative Engine
      Optimization — the same content, measured for how well a generative engine can
      extract and cite it). 31 rules, one pass, one score — so you know whether your
      site is SEO-friendly and easy for AI to quote.
    </p>
    <p class="lede">
      The premise is simple: <strong>SEO is the foundation, AEO/GEO is the increment for
      the AI era.</strong> A page that is technically broken will never be quoted by an
      answer engine, no matter how well the prose is written. AEOLint checks the ground
      floor first, then layers the AI-era rules on top.
    </p>

    <div class="cta-row">
      <a class="btn btn-primary" href="${SITE.webapp}">Check your website now →</a>
      <a class="btn btn-secondary" href="#install">Install the CLI</a>
    </div>
    <p class="cta-note">
      Free, no account, no build step. Prefer your own terminal? The CLI does the same
      audit locally or in CI.
    </p>

    <div class="stat-row">
      <div class="stat"><b>31</b>rules in total</div>
      <div class="stat"><b>16</b>SEO rules</div>
      <div class="stat"><b>15</b>AEO / GEO rules</div>
      <div class="stat"><b>$0</b>free &amp; open source</div>
    </div>
  </div>
</section>

<section id="what">
  <div class="wrap">
    <h2>What AEOLint checks</h2>
    <p class="section-lede">
      One pass over a URL or a local build directory, so you never have to remember
      which of the fifteen free online checkers to open.
    </p>
    <div class="grid">
      <div class="card">
        <span class="tag">SEO</span>
        <h3>Technical SEO foundation</h3>
        <p>Title and meta description presence and length, one H1, heading order, canonical
        tags, robots.txt and sitemap.xml, HTTP status, <code>X-Robots-Tag</code>,
        <code>Link: rel=canonical</code> conflicts, image alt text and OpenGraph tags.</p>
      </div>
      <div class="card">
        <span class="tag">AEO</span>
        <h3>AI crawler access</h3>
        <p>Whether robots.txt blocks the AI crawlers that matter — and it distinguishes
        the <strong>search-citation</strong> bots (<code>OAI-SearchBot</code>,
        <code>Claude-SearchBot</code>, <code>PerplexityBot</code>) from the
        <strong>training</strong> bots (<code>GPTBot</code>, <code>ClaudeBot</code>,
        <code>Google-Extended</code>, <code>CCBot</code>, <code>Bytespider</code>).
        Blocking a citation bot is an error; blocking a training bot is a warning.</p>
      </div>
      <div class="card">
        <span class="tag">AEO</span>
        <h3>llms.txt checker</h3>
        <p>Whether <code>/llms.txt</code> exists, follows the llms.txt
        <strong>specification</strong>, is non-empty, has an H1 title, a
        blockquote summary, links to your key pages, and uses the
        <code>- [Title](url): description</code> link format.</p>
      </div>
      <div class="card">
        <span class="tag">AEO</span>
        <h3>Structured data &amp; answer readiness</h3>
        <p>JSON-LD presence, valid JSON (a schema <strong>validator</strong> stops at
        "does it parse"; we also check the type), and a type Google still documents
        (<code>Article</code>, <code>Organization</code>,
        <code>BreadcrumbList</code>, <code>Product</code>). Plus enough
        server-rendered text for a crawler to read, question-shaped headings, and a
        first paragraph that leads with the conclusion.</p>
      </div>
    </div>
  </div>
</section>

<section id="install">
  <div class="wrap">
    <h2>Install</h2>
    <p class="section-lede">
      Two distributions, one product. The rule ids, severities, messages and report
      layout are identical in both.
    </p>

    <div class="tabs" aria-hidden="true">
      <span class="tab">cargo install aeolint</span>
      <span class="tab">npx aeolint</span>
    </div>

    <p class="code-label"># Rust — crates.io</p>
    <pre><code>cargo install aeolint
aeolint --version</code></pre>

    <p class="code-label"># Node — npm, no install needed</p>
    <pre><code>npx aeolint check https://example.com</code></pre>

    <p class="code-label"># or install the npm package globally</p>
    <pre><code>npm install -g aeolint
aeolint check https://example.com</code></pre>

    <p class="cta-note">
      The Rust binary on crates.io and the Node package on npm ship the same rules,
      the same severities and the same report. Prefer Rust? <code>cargo install aeolint</code>
      and you are done — no Node required.
    </p>
  </div>
</section>

<section id="usage">
  <div class="wrap">
    <h2>Usage</h2>
    <p class="section-lede">
      Audit a live URL, audit a local static build, narrow the rule set with a preset,
      or emit JSON for CI.
    </p>

    <h3>Audit a live URL</h3>
    <p class="section-lede">
      One URL in, one report out — the page is fetched, parsed and checked against
      every rule in the set you selected.
    </p>
    <pre><code>aeolint check https://example.com</code></pre>

    <h3>Audit a local static build</h3>
    <p class="section-lede">
      Point it at a directory containing <code>index.html</code>. It also picks up
      <code>robots.txt</code>, <code>sitemap.xml</code>, <code>llms.txt</code> and
      <code>llms-full.txt</code> sitting next to it. Perfect as a pre-commit or
      post-build check.
    </p>
    <pre><code>aeolint check ./dist</code></pre>

    <h3>Presets</h3>
    <p class="section-lede">
      A preset is just a filter over the same rule set — pick the family you care
      about, or run all of it.
    </p>
    <div class="table-wrap">
      <table class="rules">
        <thead>
          <tr>
            <th scope="col">Preset</th>
            <th scope="col">Rules run</th>
            <th scope="col">Use when</th>
          </tr>
        </thead>
        <tbody>
          <tr><td><code>recommended</code> (default)</td><td>SEO + AEO/GEO</td><td>You want the full picture.</td></tr>
          <tr><td><code>seo</code></td><td>SEO only</td><td>You care about classic search rankings.</td></tr>
          <tr><td><code>aeo</code></td><td>AEO/GEO only</td><td>You are optimizing for AI answer engines.</td></tr>
          <tr><td><code>geo</code></td><td>Alias of <code>aeo</code></td><td>Same as <code>aeo</code>; provided for discoverability.</td></tr>
        </tbody>
      </table>
    </div>
    <pre><code>aeolint check https://example.com --preset aeo
aeolint check https://example.com --preset seo</code></pre>

    <h3>JSON output for CI and AI agents</h3>
    <p class="section-lede">
      <code>--json</code> emits a stable, structured report. Wire it into a pipeline
      with <code>--fail-under</code>, or hand it to an agent that knows how to read it.
    </p>
    <pre><code>aeolint check https://example.com --json
aeolint check ./dist --json --fail-under 80</code></pre>
    <p class="section-lede">
      Exit code <code>0</code> means no errors (and the score met <code>fail-under</code>);
      <code>1</code> means at least one error-level finding or a score below the
      threshold; <code>2</code> means the command could not run.
    </p>

    <h3>Other commands and options</h3>
    <p class="section-lede">
      Everything else the CLI accepts, in one place.
    </p>
    <div class="table-wrap">
      <table class="rules">
        <thead>
          <tr><th scope="col">Flag</th><th scope="col">Description</th></tr>
        </thead>
        <tbody>
          <tr><td><code>--preset &lt;recommended|seo|aeo|geo&gt;</code></td><td>Which rule set to run. Default: <code>recommended</code>.</td></tr>
          <tr><td><code>--json</code></td><td>Emit a machine-readable JSON report.</td></tr>
          <tr><td><code>--config &lt;path&gt;</code></td><td>Use a specific <code>aeolint.config.json</code>.</td></tr>
          <tr><td><code>--fail-under &lt;score&gt;</code></td><td>Exit with code 1 when the score drops below this value.</td></tr>
          <tr><td><code>aeolint init</code></td><td>Write a starter <code>aeolint.config.json</code>.</td></tr>
        </tbody>
      </table>
    </div>
  </div>
</section>

<section id="output">
  <div class="wrap">
    <h2>Sample output</h2>
    <p class="section-lede">
      A real run of <code>aeolint check https://example.com</code>. Every finding carries
      the rule id, what is wrong, a copy-pasteable fix, and where it is.
    </p>
    <pre><code>${esc(sample.terminal)}</code></pre>

    <h3>JSON for CI and agents</h3>
    <p class="section-lede">
      The same report as JSON, so a pipeline or an agent can read it without parsing
      the terminal output.
    </p>
    <pre><code>${esc(sample.json)}</code></pre>

    <h3>Scoring</h3>
    <p class="section-lede">
      Errors cost 8 points each (capped at 60), warnings 3 each (capped at 25), infos 1
      each (capped at 10). Grade A is 90–100, B 80–89, C 70–79, D 60–69, F below 60.
    </p>
  </div>
</section>

<section id="rules">
  <div class="wrap">
    <h2>The ${catalog.ruleCount} rules</h2>
    <p class="section-lede">
      ${catalog.seoCount} technical SEO rules and ${catalog.aeoCount} AEO/GEO rules, grouped
      by what they are for. This list is generated directly from the rule engine, so it
      cannot drift from what the CLI actually checks.
    </p>

    <h3 class="rule-group">SEO — the technical foundation</h3>
    <p class="section-lede">The technical floor: if these fail, nothing else about the page matters.</p>
    <div class="table-wrap">
      <table class="rules">
        <caption class="sr-only">SEO rules</caption>
        <thead>
          <tr><th scope="col">Rule ID</th><th scope="col">Severity</th><th scope="col">What it checks</th></tr>
        </thead>
        <tbody>
${catalog.groups
  .filter((g) => g.rules.some((id) => id.startsWith('seo/')))
  .flatMap((g) =>
    g.rules
      .filter((id) => id.startsWith('seo/'))
      .map((id) => {
        const rule = catalog.rules.find((r) => r.id === id);
        const sevText = rule.alsoSeverity
          ? `${severityLabel(rule.severity, 'en')} / ${severityLabel(rule.alsoSeverity, 'en')}`
          : severityLabel(rule.severity, 'en');
        return `          <tr>
            <td><code class="rid">${esc(rule.id)}</code></td>
            <td><span class="sev sev-${esc(rule.severity)}">${esc(sevText)}</span></td>
            <td>${esc(rule.checks)}</td>
          </tr>`;
      })
  )
  .join('\n')}
        </tbody>
      </table>
    </div>

    <h3 class="rule-group">AEO / GEO — the AI-era increment</h3>
    <p class="section-lede">The AI-era half: whether an answer engine can reach the page, read it and cite it.</p>
    <div class="table-wrap">
      <table class="rules">
        <caption class="sr-only">AEO and GEO rules</caption>
        <thead>
          <tr><th scope="col">Rule ID</th><th scope="col">Severity</th><th scope="col">What it checks</th></tr>
        </thead>
        <tbody>
${catalog.groups
  .filter((g) => g.rules.some((id) => id.startsWith('aeo/')))
  .flatMap((g) =>
    g.rules
      .filter((id) => id.startsWith('aeo/'))
      .map((id) => {
        const rule = catalog.rules.find((r) => r.id === id);
        const sevText = rule.alsoSeverity
          ? `${severityLabel(rule.severity, 'en')} / ${severityLabel(rule.alsoSeverity, 'en')}`
          : severityLabel(rule.severity, 'en');
        return `          <tr>
            <td><code class="rid">${esc(rule.id)}</code></td>
            <td><span class="sev sev-${esc(rule.severity)}">${esc(sevText)}</span></td>
            <td>${esc(rule.checks)}</td>
          </tr>`;
      })
  )
  .join('\n')}
        </tbody>
      </table>
    </div>

    <h3 class="rule-group">Grouped by concern</h3>
    <p class="section-lede">The same rules, sorted by what you would want to fix first.</p>
${rules}
  </div>
</section>

<section id="faq">
  <div class="wrap">
    <h2>FAQ</h2>
    <p class="section-lede">
      The questions people actually ask — what the rules mean, and when to reach for
      the CLI instead of the web app.
    </p>
    ${renderFaq('en')}
  </div>
</section>

<section id="links">
  <div class="wrap">
    <h2>Links</h2>
    <p class="section-lede">
      Everything is open source and reproducible — the rule engine is a separate,
      documented package you can read.
    </p>
    <div class="linkrow">
      <a href="${SITE.repo}">Rust CLI (GitHub)<span>aeolint/aeolint</span></a>
      <a href="${SITE.cliRepo}">Node CLI (GitHub)<span>aeolint/cli</span></a>
      <a href="${SITE.crates}">crates.io<span>aeolint</span></a>
      <a href="${SITE.npm}">npm<span>aeolint</span></a>
      <a href="${SITE.sdkRepo}">Engine SDK (GitHub)<span>aeolint/sdk</span></a>
      <a href="${SITE.sdkNpm}">npm<span>@aeolint/core</span></a>
      <a href="${SITE.webapp}">Web app<span>Enter a URL, get a score</span></a>
      <a href="${SITE.dev}">Docs<span>aeolint.dev</span></a>
    </div>

    <div class="cta-row">
      <a class="btn btn-primary" href="${SITE.webapp}">Check your website now →</a>
      <a class="btn btn-secondary" href="#install">Install the CLI instead</a>
    </div>
    <p class="cta-note">Free and open source · MIT OR Apache-2.0 · ${catalog.ruleCount} rules</p>
  </div>
</section>

</main>

<footer>
  <div class="wrap footer-grid">
    <div>
      <p><strong>AEOLint</strong> — the all-in-one linter for SEO, AEO, and GEO.<br />
      Audit your website for Google, ChatGPT, and Perplexity.</p>
      <p>Free and open source · MIT OR Apache-2.0</p>
    </div>
    <div class="footer-links">
      <a href="${SITE.origin}/">English</a>
      <a href="${SITE.origin}/zh/" lang="zh-Hans">中文</a>
      <a href="${SITE.repo}">GitHub</a>
      <a href="${SITE.crates}">crates.io</a>
      <a href="${SITE.npm}">npm</a>
      <a href="${SITE.sdkNpm}">SDK</a>
      <a href="${SITE.webapp}">Web app</a>
      <a href="${SITE.origin}/llms.txt">llms.txt</a>
    </div>
  </div>
</footer>

</body>
</html>
`;
}

/* ------------------------------------------------------------------ */
/* Chinese page                                                       */
/* ------------------------------------------------------------------ */

function chinesePage(catalog, sample) {
  const rules = renderRules(catalog, 'zh');

  return `<!DOCTYPE html>
<html lang="zh-Hans">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>AEOLint —— SEO / AEO / GEO 一体化检查器 | AI 搜索优化体检</title>
<meta name="description" content="AEOLint 是一款免费开源的 SEO 检查器与 AEO 检测工具。一次扫描你的网站，同时体检 SEO、AEO（答案引擎优化）与 GEO（生成式引擎优化）：canonical 标签、meta description、图片 alt、llms.txt、AI 爬虫准入、JSON-LD 结构化数据，共 31 条规则。" />
<meta name="keywords" content="seo检查器, AEO检测, GEO优化, llms.txt检查, AI爬虫检测, 网站seo体检, seo lint工具, 答案引擎优化, 生成式引擎优化, 网站seo检测工具, aeo checker" />
<link rel="canonical" href="${SITE.origin}/zh/" />
<link rel="alternate" hreflang="en" href="${SITE.origin}/" />
<link rel="alternate" hreflang="zh-Hans" href="${SITE.origin}/zh/" />
<link rel="alternate" hreflang="x-default" href="${SITE.origin}/" />
<meta name="robots" content="index, follow, max-image-preview:large" />
<meta name="author" content="AEOLint" />

<meta property="og:type" content="website" />
<meta property="og:site_name" content="AEOLint" />
<meta property="og:locale" content="zh_CN" />
<meta property="og:locale:alternate" content="en_US" />
<meta property="og:url" content="${SITE.origin}/zh/" />
<meta property="og:title" content="AEOLint —— SEO / AEO / GEO 一体化检查器" />
<meta property="og:description" content="一次体检你的网站：SEO 技术基础、AI 爬虫准入、llms.txt、JSON-LD 结构化数据与答案引擎就绪度。31 条规则，免费开源。" />
<meta property="og:image" content="${SITE.origin}/assets/og.png" />
<meta property="og:image:alt" content="AEOLint —— SEO、AEO 与 GEO 的一体化检查器" />

<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="AEOLint —— SEO / AEO / GEO 一体化检查器" />
<meta name="twitter:description" content="一次体检你的网站：SEO 技术基础、AI 爬虫准入、llms.txt、JSON-LD 与答案引擎就绪度。31 条规则，免费开源。" />
<meta name="twitter:image" content="${SITE.origin}/assets/og.png" />
<meta name="twitter:image:alt" content="AEOLint —— SEO、AEO 与 GEO 的一体化检查器" />

<link rel="icon" href="${SITE.origin}/assets/favicon.svg" type="image/svg+xml" />
<link rel="sitemap" type="application/xml" title="Sitemap" href="${SITE.origin}/sitemap.xml" />
<link rel="alternate" type="text/plain" title="llms.txt" href="${SITE.origin}/llms.txt" />

<script type="application/ld+json">
${jsonLd('zh-Hans')}
</script>
<style>
${CSS}
</style>
</head>
<body>
<a class="skip" href="#main">跳到正文</a>

<header class="site-header">
  <div class="wrap">
    <a class="brand" href="${SITE.origin}/zh/">AEOLint<span>.</span></a>
    <nav class="site-nav" aria-label="主导航">
      <a href="#rules">规则清单</a>
      <a href="#install">安装</a>
      <a href="#usage">用法</a>
      <a href="#output">输出</a>
      <a href="#faq">常见问题</a>
      <a href="${SITE.origin}/" hreflang="en">English</a>
      <a href="${SITE.webapp}">在线检测</a>
    </nav>
  </div>
</header>

<main id="main">

<section class="hero">
  <div class="wrap">
    <span class="eyebrow">免费开源 · MIT / Apache-2.0</span>
    <h1>AEOLint —— SEO、AEO 与 GEO 的一体化检查器</h1>
    <div class="tagline">体检你的网站，让它同时面对 Google、ChatGPT 与 Perplexity —— SEO、AEO 与 GEO 一次查清。</div>
    <p class="lede">
      你的站能被 Google、ChatGPT 与 Perplexity 读懂吗？AEOLint 是面向新一代互联网的
      一站式静态检查**工具**。一次读取页面，同时从三个维度打分：
      <strong>SEO</strong>（传统技术地基）、<strong>AEO</strong>（答案引擎优化 —— ChatGPT 与
      Perplexity 能不能抓取、解析并引用你）、<strong>GEO</strong>（生成式引擎优化 ——
      同一份内容，衡量生成式引擎能否抽取与引用）。31 条规则，一次扫描，一个分数 ——
      让��知道自己的站到底 SEO 友好不友好、AI 引用不引用得动。
    </p>
    <p class="lede">
      道理很简单：<strong>SEO 是地基，AEO/GEO 是 AI 时代的增量。</strong>
      技术层面就摇摇欲坠的页面，无论文案写得多好，也不会被答案引擎引用。AEOLint 先查地基，再叠上 AI 时代的规则。
    </p>

    <div class="cta-row">
      <a class="btn btn-primary" href="${SITE.webapp}">现在就检测你的网站 →</a>
      <a class="btn btn-secondary" href="#install">先装 CLI</a>
    </div>
    <p class="cta-note">
      免费，无需注册，无需构建。喜欢在终端里干活？CLI 能在本地或 CI 里跑同样的体检。
    </p>

    <div class="stat-row">
      <div class="stat"><b>31</b>条规则</div>
      <div class="stat"><b>16</b>条 SEO 规则</div>
      <div class="stat"><b>15</b>条 AEO / GEO 规则</div>
      <div class="stat"><b>￥0</b>免费开源</div>
    </div>
  </div>
</section>

<section id="what">
  <div class="wrap">
    <h2>AEOLint 到底查什么</h2>
    <p class="section-lede">
      输入一个网址或一个本地构建目录，一次扫描就完事 —— 不用再挨个去开那十几个免费的在线检测工具。
    </p>
    <div class="grid">
      <div class="card">
        <span class="tag">SEO</span>
        <h3>技术 SEO 地基</h3>
        <p>title 与 meta description 的有无和长度、是否只有一个 H1、标题层级是否跳级、
        canonical 标签、robots.txt 与 sitemap.xml、HTTP 状态码、<code>X-Robots-Tag</code>、
        <code>Link: rel=canonical</code> 冲突、图片 alt 文本、OpenGraph 标签。</p>
      </div>
      <div class="card">
        <span class="tag">AEO</span>
        <h3>AI 爬虫准入检测</h3>
        <p>robots.txt 到底挡没挡关键 AI 爬虫，而且区分两类：<strong>检索型</strong>
        （<code>OAI-SearchBot</code>、<code>Claude-SearchBot</code>、<code>PerplexityBot</code>）
        与<strong>训练型</strong>（<code>GPTBot</code>、<code>ClaudeBot</code>、
        <code>Google-Extended</code>、<code>CCBot</code>、<code>Bytespider</code>）。
        挡检索型判 Error，挡训练型只判 Warning。</p>
      </div>
      <div class="card">
        <span class="tag">AEO</span>
        <h3>llms.txt 检查</h3>
        <p><code>/llms.txt</code> 存不存在、有没有内容、有没有 H1 标题、有没有 blockquote 摘要、
        有没有链到关键页面，以及链接是否用
        <code>- [Title](url): description</code> 格式。</p>
      </div>
      <div class="card">
        <span class="tag">AEO</span>
        <h3>结构化数据与答案就绪度</h3>
        <p>JSON-LD 有没有、JSON 合不合法、类型是不是 Google 仍在支持的
        （<code>Article</code>、<code>Organization</code>、
        <code>BreadcrumbList</code>、<code>Product</code>）。再加上正文是否有足够的
        服务端渲染文本、标题是不是疑问句式、首段有没有先给结论。</p>
      </div>
    </div>
  </div>
</section>

<section id="install">
  <div class="wrap">
    <h2>安装</h2>
    <p class="section-lede">
      两种分发方式，同一个产品。规则 ID、严重级别、提示文案、报告排版完全一致。
    </p>

    <div class="tabs" aria-hidden="true">
      <span class="tab">cargo install aeolint</span>
      <span class="tab">npx aeolint</span>
    </div>

    <p class="code-label"># Rust —— crates.io</p>
    <pre><code>cargo install aeolint
aeolint --version</code></pre>

    <p class="code-label"># Node —— npm，不用装</p>
    <pre><code>npx aeolint check https://example.com</code></pre>

    <p class="code-label"># 或者全局安装 npm 包</p>
    <pre><code>npm install -g aeolint
aeolint check https://example.com</code></pre>

    <p class="cta-note">
      crates.io 上的 Rust 二进制包和 npm 上的 Node 包，规则、级别、报告格式完全一致。
      偏 Rust？<code>cargo install aeolint</code> 一步到位，不需要装 Node。
    </p>
  </div>
</section>

<section id="usage">
  <div class="wrap">
    <h2>用法</h2>
    <p class="section-lede">
      审计线上网址、审计本地静态构建目录、用 preset 收窄规则集，或者输出 JSON 交给 CI。
    </p>

    <h3>审计线上网址</h3>
    <pre><code>aeolint check https://example.com</code></pre>

    <h3>审计本地静态构建目录</h3>
    <p class="section-lede">
      指向一个含 <code>index.html</code> 的目录即可，同级的
      <code>robots.txt</code>、<code>sitemap.xml</code>、<code>llms.txt</code>、
      <code>llms-full.txt</code> 也会一并读取。适合放在 pre-commit 或构建后检查里。
    </p>
    <pre><code>aeolint check ./dist</code></pre>

    <h3>三种 preset</h3>
    <div class="table-wrap">
      <table class="rules">
        <thead>
          <tr>
            <th scope="col">Preset</th>
            <th scope="col">跑哪些规则</th>
            <th scope="col">什么时候用</th>
          </tr>
        </thead>
        <tbody>
          <tr><td><code>recommended</code>（默认）</td><td>SEO + AEO/GEO</td><td>你想看全貌。</td></tr>
          <tr><td><code>seo</code></td><td>只跑 SEO</td><td>你只关心传统搜索排名。</td></tr>
          <tr><td><code>aeo</code></td><td>只跑 AEO/GEO</td><td>你专门在优化 AI 答案引擎里的表现。</td></tr>
          <tr><td><code>geo</code></td><td><code>aeo</code> 的别名</td><td>和 <code>aeo</code> 一样，只是为了好搜。</td></tr>
        </tbody>
      </table>
    </div>
    <pre><code>aeolint check https://example.com --preset aeo
aeolint check https://example.com --preset seo</code></pre>

    <h3>JSON 输出，给 CI 和 AI agent 用</h3>
    <p class="section-lede">
      <code>--json</code> 输出结构稳定的报告。配合 <code>--fail-under</code> 接进流水线，
      或者直接喂给会读 JSON 的 agent。
    </p>
    <pre><code>aeolint check https://example.com --json
aeolint check ./dist --json --fail-under 80</code></pre>
    <p class="section-lede">
      退出码 <code>0</code> 表示没有 Error（且分数达到了 <code>fail-under</code>）；
      <code>1</code> 表示有 Error 级命中或分数低于阈值；<code>2</code> 表示命令本身跑不起来。
    </p>

    <h3>其他命令与选项</h3>
    <div class="table-wrap">
      <table class="rules">
        <thead>
          <tr><th scope="col">参数</th><th scope="col">说明</th></tr>
        </thead>
        <tbody>
          <tr><td><code>--preset &lt;recommended|seo|aeo|geo&gt;</code></td><td>选择规则集，默认 <code>recommended</code>。</td></tr>
          <tr><td><code>--json</code></td><td>输出机器可读的 JSON 报告。</td></tr>
          <tr><td><code>--config &lt;path&gt;</code></td><td>指定 <code>aeolint.config.json</code>。</td></tr>
          <tr><td><code>--fail-under &lt;score&gt;</code></td><td>分数低于该值时以退出码 1 结束。</td></tr>
          <tr><td><code>aeolint init</code></td><td>生成一份初始的 <code>aeolint.config.json</code>。</td></tr>
        </tbody>
      </table>
    </div>
  </div>
</section>

<section id="output">
  <div class="wrap">
    <h2>输出示例</h2>
    <p class="section-lede">
      这是真的跑了一次 <code>aeolint check https://example.com</code> 的结果。
      每条命中都带规则 ID、问题是什么、可以直接抄的修法，以及问题出在哪。
    </p>
    <pre><code>${esc(sample.terminal)}</code></pre>

    <h3>给 CI 和 agent 的 JSON</h3>
    <pre><code>${esc(sample.json)}</code></pre>

    <h3>评分算法</h3>
    <p class="section-lede">
      每条 Error 扣 8 分（累计最多扣 60），每条 Warning 扣 3 分（最多扣 25），
      每条 Info 扣 1 分（最多扣 10）。A 是 90–100 分，B 是 80–89，C 是 70–79，
      D 是 60–69，60 以下是 F。
    </p>
  </div>
</section>

<section id="rules">
  <div class="wrap">
    <h2>${catalog.ruleCount} 条规则全清单</h2>
    <p class="section-lede">
      ${catalog.seoCount} 条 SEO 技术规则，${catalog.aeoCount} 条 AEO/GEO 规则。这份清单直接由
      规则引擎生成，不会和 CLI 实际检查的内容对不上。
    </p>

    <h3 class="rule-group">SEO —— 技术地基</h3>
    <p class="section-lede">技术上的地板 —— 这些不过，页面别的都白说。</p>
    <div class="table-wrap">
      <table class="rules">
        <caption class="sr-only">SEO 规则</caption>
        <thead>
          <tr><th scope="col">规则 ID</th><th scope="col">级别</th><th scope="col">检查什么</th></tr>
        </thead>
        <tbody>
${catalog.groups
  .filter((g) => g.rules.some((id) => id.startsWith('seo/')))
  .flatMap((g) =>
    g.rules
      .filter((id) => id.startsWith('seo/'))
      .map((id) => {
        const rule = catalog.rules.find((r) => r.id === id);
        const sevText = rule.alsoSeverity
          ? `${severityLabel(rule.severity, 'zh')} / ${severityLabel(rule.alsoSeverity, 'zh')}`
          : severityLabel(rule.severity, 'zh');
        return `          <tr>
            <td><code class="rid">${esc(rule.id)}</code></td>
            <td><span class="sev sev-${esc(rule.severity)}">${esc(sevText)}</span></td>
            <td>${esc(rule.checksZh)}</td>
          </tr>`;
      })
  )
  .join('\n')}
        </tbody>
      </table>
    </div>

    <h3 class="rule-group">AEO / GEO —— AI 时代的增量</h3>
    <p class="section-lede">面向 AI 的那一半 —— 答案引擎能不能够到、读得懂、引用得走。</p>
    <div class="table-wrap">
      <table class="rules">
        <caption class="sr-only">AEO 与 GEO 规则</caption>
        <thead>
          <tr><th scope="col">规则 ID</th><th scope="col">级别</th><th scope="col">检查什么</th></tr>
        </thead>
        <tbody>
${catalog.groups
  .filter((g) => g.rules.some((id) => id.startsWith('aeo/')))
  .flatMap((g) =>
    g.rules
      .filter((id) => id.startsWith('aeo/'))
      .map((id) => {
        const rule = catalog.rules.find((r) => r.id === id);
        const sevText = rule.alsoSeverity
          ? `${severityLabel(rule.severity, 'zh')} / ${severityLabel(rule.alsoSeverity, 'zh')}`
          : severityLabel(rule.severity, 'zh');
        return `          <tr>
            <td><code class="rid">${esc(rule.id)}</code></td>
            <td><span class="sev sev-${esc(rule.severity)}">${esc(sevText)}</span></td>
            <td>${esc(rule.checksZh)}</td>
          </tr>`;
      })
  )
  .join('\n')}
        </tbody>
      </table>
    </div>

    <h3 class="rule-group">按关注点分组</h3>
    <p class="section-lede">同一批规则，换个排法 —— 按"先修哪个"排。</p>
${rules}
  </div>
</section>

<section id="faq">
  <div class="wrap">
    <h2>常见问题</h2>
    ${renderFaq('zh')}
  </div>
</section>

<section id="links">
  <div class="wrap">
    <h2>相关链接</h2>
    <p class="section-lede">
      全部开源可查 —— 规则引擎是一个独立、有文档的包，你可以直接读它的源码。
    </p>
    <div class="linkrow">
      <a href="${SITE.repo}">Rust CLI（GitHub）<span>aeolint/aeolint</span></a>
      <a href="${SITE.cliRepo}">Node CLI（GitHub）<span>aeolint/cli</span></a>
      <a href="${SITE.crates}">crates.io<span>aeolint</span></a>
      <a href="${SITE.npm}">npm<span>aeolint</span></a>
      <a href="${SITE.sdkRepo}">引擎 SDK（GitHub）<span>aeolint/sdk</span></a>
      <a href="${SITE.sdkNpm}">npm<span>@aeolint/core</span></a>
      <a href="${SITE.webapp}">在线检测<span>输入网址出分数</span></a>
      <a href="${SITE.dev}">文档<span>aeolint.dev</span></a>
    </div>

    <div class="cta-row">
      <a class="btn btn-primary" href="${SITE.webapp}">现在就检测你的网站 →</a>
      <a class="btn btn-secondary" href="#install">改用 CLI</a>
    </div>
    <p class="cta-note">免费开源 · MIT OR Apache-2.0 · ${catalog.ruleCount} 条规则</p>
  </div>
</section>

</main>

<footer>
  <div class="wrap footer-grid">
    <div>
      <p><strong>AEOLint</strong> —— SEO、AEO 与 GEO 的一体化检查器。<br />
      让你的网站同时面对 Google、ChatGPT 与 Perplexity。</p>
      <p>免费开源 · MIT OR Apache-2.0</p>
    </div>
    <div class="footer-links">
      <a href="${SITE.origin}/" hreflang="en">English</a>
      <a href="${SITE.origin}/zh/">中文</a>
      <a href="${SITE.repo}">GitHub</a>
      <a href="${SITE.crates}">crates.io</a>
      <a href="${SITE.npm}">npm</a>
      <a href="${SITE.sdkNpm}">SDK</a>
      <a href="${SITE.webapp}">在线检测</a>
      <a href="${SITE.origin}/llms.txt">llms.txt</a>
    </div>
  </div>
</footer>

</body>
</html>
`;
}

/* ------------------------------------------------------------------ */

async function main() {
  const catalog = JSON.parse(
    await readFile(path.join(ROOT, 'rules.json'), 'utf8')
  );

  // The samples are captured CLI output, committed verbatim.
  const sample = {
    terminal: (
      await readFile(path.join(ROOT, SAMPLE_FILES.terminal), 'utf8')
    ).replace(/\n+$/, ''),
    json: (
      await readFile(path.join(ROOT, SAMPLE_FILES.json), 'utf8')
    ).replace(/\n+$/, ''),
  };

  await writeFile(
    path.join(ROOT, 'index.html'),
    englishPage(catalog, sample),
    'utf8'
  );
  await writeFile(
    path.join(ROOT, 'zh/index.html'),
    chinesePage(catalog, sample),
    'utf8'
  );

  console.log('Wrote index.html and zh/index.html');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
