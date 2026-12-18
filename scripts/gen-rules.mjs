#!/usr/bin/env node
/**
 * Generate `rules.json` — the rule catalog the landing page renders.
 *
 * The rule catalog is **not** hand-written on this site. The engine's
 * registry (`RULES` in `@aeolint/core`) is the single source of truth: it
 * owns the rule ids, the families, the severities and the one-line
 * descriptions. This script reads that registry and projects it into a
 * shape the page can consume.
 *
 * Why a generated file instead of reading the SDK at page-build time:
 *
 *   - GitHub Pages serves this repo's `main` branch as static files. It
 *     cannot reach a sibling checkout, so the page must not depend on the
 *     SDK being present.
 *   - The CLI, the Rust binary and this page must never drift apart. The
 *     generated file is committed, and `scripts/check-rules.mjs` fails the
 *     build when it no longer matches the engine.
 *
 * The only thing this script adds by hand is the Chinese translation of
 * each rule description (and the per-rule grouping used for the page's
 * "rules by family" sections). Those live here because they are editorial
 * content for this page, not engine behaviour.
 *
 * Usage:
 *   node scripts/gen-rules.mjs            # write rules.json
 *   node scripts/gen-rules.mjs --check    # exit non-zero if rules.json is stale
 */

import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const OUT_FILE = path.join(ROOT, 'rules.json');

/**
 * Where the engine lives.
 *
 * Checked in order, so the script works in a checkout with the sibling
 * repos present (development) and can be pointed at an installed npm
 * package elsewhere.
 */
const SDK_CANDIDATES = [
  path.resolve(ROOT, '../sdk'),
  path.resolve(ROOT, 'node_modules/@aeolint/core'),
];

/**
 * Per-rule editorial extras: the Chinese description, the group heading and
 * the group blurb.
 *
 * `checks` (the English description) is **not** here — it comes from the
 * engine. Only what the engine does not know is.
 */
const EXTRAS = {

  'aeo/passage-self-contained': {
    zh: '答案段落在开头就点明主体，而不是指代上文 —— 答案引擎摘的是段落，不是整页。',
    group: 'Answer-engine readiness',
    groupZh: '答案引擎就绪度',
  },
  // ---- 站点级 ----
  'site/orphan-page': {
    zh: '没有任何页面链到它 —— 爬虫顺着链接走不到这一页。',
    group: 'Site structure',
    groupZh: '站点结构',
  },
  'site/unreachable-page': {
    zh: '有人链它，但它跟首页断开 —— 那一簇页面整体够不到。',
    group: 'Site structure',
    groupZh: '站点结构',
  },
  'site/deep-page': {
    zh: '离首页超过三下 —— 抓取预算到不了那么深。',
    group: 'Site structure',
    groupZh: '站点结构',
  },
  'site/hub-page': {
    zh: '站内链接最集中的一页 —— 站点的枢纽（结构提示，不是权威判断）。',
    group: 'Site structure',
    groupZh: '站点结构',
  },
  'site/sitemap-noindex': {
    zh: '列在 sitemap.xml 里，却写着不许索引 —— 两条指令互相抵消。',
    group: 'Sitemap & indexing',
    groupZh: 'Sitemap 与收录',
  },
  'site/sitemap-dead-url': {
    zh: '列在 sitemap.xml 里，但那个地址是坏的。',
    group: 'Sitemap & indexing',
    groupZh: 'Sitemap 与收录',
  },
  'site/sitemap-unlisted': {
    zh: '该收录的页面没列进 sitemap.xml。',
    group: 'Sitemap & indexing',
    groupZh: 'Sitemap 与收录',
  },
  'site/soft-404': {
    zh: '200 配一个错误页 —— 软 404。',
    group: 'Sitemap & indexing',
    groupZh: 'Sitemap 与收录',
  },
  'site/redirect-chain': {
    zh: '要跳好几跳才到 —— 链条越短越好。',
    group: 'Sitemap & indexing',
    groupZh: 'Sitemap 与收录',
  },
  'site/canonical-invalid-target': {
    zh: 'canonical 指向的页面不存在。',
    group: 'Sitemap & indexing',
    groupZh: 'Sitemap 与收录',
  },
  'site/canonical-noindex-conflict': {
    zh: '同时有 canonical 与 noindex —— 两条指令打架。',
    group: 'Sitemap & indexing',
    groupZh: 'Sitemap 与收录',
  },
  'site/hreflang-not-self-referencing': {
    zh: '多语言版本没有各自指向自己。',
    group: 'Sitemap & indexing',
    groupZh: 'Sitemap 与收录',
  },
  'site/duplicate-title': {
    zh: '多页共用同一个标题。',
    group: 'Duplicates',
    groupZh: '重复内容',
  },
  'site/duplicate-description': {
    zh: '多页共用同一条描述。',
    group: 'Duplicates',
    groupZh: '重复内容',
  },
  'site/url-variant-duplicate': {
    zh: '同一个页面挂在几个地址下 —— 信号会被拆散。',
    group: 'Duplicates',
    groupZh: '重复内容',
  },
  'site/robots-syntax': {
    zh: 'robots.txt 里有 Google 不认的指令 —— 整条被忽略，且不报错。',
    group: 'Duplicates',
    groupZh: '重复内容',
  },
  'seo/opengraph-image-svg': {
    zh: 'og:image 是 SVG —— 分享平台不渲染 SVG，卡片会没有图。',
    group: 'Media & sharing',
    groupZh: '媒体与分享',
  },
  'seo/opengraph-url-mismatch': {
    zh: 'og:image 的地址与图片本身对不上。',
    group: 'Media & sharing',
    groupZh: '媒体与分享',
  },
  'seo/twitter-card-missing': {
    zh: '页面有 twitter:card 标签。',
    group: 'Media & sharing',
    groupZh: '媒体与分享',
  },
  'aeo/answer-first-missing': {
    zh: '每个小节后面先给一句答案（≤60 词），再展开。',
    group: 'Answer-engine readiness',
    groupZh: '答案引擎就绪度',
  },
  'aeo/llms-txt-link-unreachable': {
    zh: 'llms.txt 里的链接打不开。',
    group: 'llms.txt',
    groupZh: 'llms.txt',
  },
  'aeo/llms-full-txt-missing': {
    zh: '没有 llms-full.txt（可选文件，缺了只是提示）。',
    group: 'llms.txt',
    groupZh: 'llms.txt',
  },
  'aeo/llms-full-txt-empty': {
    zh: 'llms-full.txt 在，但是空的。',
    group: 'llms.txt',
    groupZh: 'llms.txt',
  },
  'aeo/query-coverage-missing': {
    zh: '页面没有覆盖到用户问的那个问题（缺哪些词）。',
    group: 'Answer-engine readiness',
    groupZh: '答案引擎就绪度',
  },
  'seo/title-missing': {
    zh: '页面存在 <title> 元素。',
    group: 'Page metadata',
    groupZh: '页面元信息',
  },
  'seo/title-length': {
    zh: '标题说清这页是什么（太短：Warning，异常长：Info —— Google 没有字符数上限）。',
    group: 'Page metadata',
    groupZh: '页面元信息',
  },
  'seo/description-missing': {
    zh: '页面存在 meta description。',
    group: 'Page metadata',
    groupZh: '页面元信息',
  },
  'seo/description-length': {
    zh: '描述说清这页是什么（太短：Warning，异常长：Info —— Google 没有字符数上限）。',
    group: 'Page metadata',
    groupZh: '页面元信息',
  },
  'seo/h1-missing': {
    zh: '页面存在 <h1>。',
    group: 'Headings & content structure',
    groupZh: '标题与内容结构',
  },
  'seo/h1-multiple': {
    zh: '页面有一个明确的主标题（多个不会被 Google 惩罚）。',
    group: 'Headings & content structure',
    groupZh: '标题与内容结构',
  },
  'seo/heading-order': {
    zh: '标题层级不跳级（不会从 h1 直接跳到 h3）—— 是语义与读屏器的事，不影响排名。',
    group: 'Headings & content structure',
    groupZh: '标题与内容结构',
  },
  'seo/canonical-missing': {
    zh: '存在 canonical link。',
    group: 'Canonical & indexing',
    groupZh: 'Canonical 与收录',
  },
  'seo/canonical-invalid': {
    zh: 'canonical URL 存在且为绝对地址（空 href 判 Error，相对地址判 Warning）。',
    group: 'Canonical & indexing',
    groupZh: 'Canonical 与收录',
  },
  'seo/robots-missing': {
    zh: 'robots.txt 可访问，且看起来确实是 robots.txt。',
    group: 'Canonical & indexing',
    groupZh: 'Canonical 与收录',
  },
  'seo/sitemap-missing': {
    zh: 'sitemap.xml 可访问，且看起来确实是站点地图。',
    group: 'Canonical & indexing',
    groupZh: 'Canonical 与收录',
  },
  'seo/x-robots-tag': {
    zh: 'X-Robots-Tag 响应头没有 noindex / nofollow。',
    group: 'Canonical & indexing',
    groupZh: 'Canonical 与收录',
  },
  'seo/link-canonical-conflict': {
    zh: 'Link: rel=canonical 响应头与页面内 canonical 一致。',
    group: 'Canonical & indexing',
    groupZh: 'Canonical 与收录',
  },
  'seo/http-status': {
    zh: '最终响应状态码是 2xx。',
    group: 'HTTP & delivery',
    groupZh: 'HTTP 与交付',
  },
  'seo/img-alt-missing': {
    zh: '每个 <img> 都有 alt 属性。',
    group: 'Media & sharing',
    groupZh: '媒体与分享',
  },
  'seo/opengraph-missing': {
    zh: 'og:title、og:description、og:image 三者齐全。',
    group: 'Media & sharing',
    groupZh: '媒体与分享',
  },

  'aeo/ai-crawler-blocked': {
    zh: 'robots.txt 没有屏蔽 AI 爬虫（屏蔽检索型判 Error，屏蔽训练型判 Warning）。',
    group: 'AI crawler access',
    groupZh: 'AI 爬虫准入',
  },
  'aeo/ai-crawler-not-allowed': {
    zh: 'AI 爬虫有显式的 User-agent 分组。',
    group: 'AI crawler access',
    groupZh: 'AI 爬虫准入',
  },
  'aeo/ai-crawlers-robots-missing': {
    zh: '存在 robots.txt，爬虫准入情况才谈得上可验证。',
    group: 'AI crawler access',
    groupZh: 'AI 爬虫准入',
  },
  'aeo/llms-txt-missing': {
    zh: '站点根目录存在 /llms.txt（可选项，仅供参考）。',
    group: 'llms.txt',
    groupZh: 'llms.txt',
  },
  'aeo/llms-txt-empty': {
    zh: '/llms.txt 不是空的。',
    group: 'llms.txt',
    groupZh: 'llms.txt',
  },
  'aeo/llms-txt-title-missing': {
    zh: '/llms.txt 有 H1 标题。',
    group: 'llms.txt',
    groupZh: 'llms.txt',
  },
  'aeo/llms-txt-summary-missing': {
    zh: '/llms.txt 有 blockquote 摘要。',
    group: 'llms.txt',
    groupZh: 'llms.txt',
  },
  'aeo/llms-txt-links-missing': {
    zh: '/llms.txt 链接到了关键页面。',
    group: 'llms.txt',
    groupZh: 'llms.txt',
  },
  'aeo/llms-txt-link-format': {
    zh: '链接使用 `- [Title](url): description` 格式。',
    group: 'llms.txt',
    groupZh: 'llms.txt',
  },
  'aeo/jsonld-missing': {
    zh: '存在 JSON-LD 结构化数据。',
    group: 'Structured data',
    groupZh: '结构化数据',
  },
  'aeo/jsonld-invalid': {
    zh: 'JSON-LD 块是语法合法的 JSON。',
    group: 'Structured data',
    groupZh: '结构化数据',
  },
  'aeo/jsonld-type-suboptimal': {
    zh: '用了 Google 仍在支持的类型（Article、Organization、BreadcrumbList、Product 等）。',
    group: 'Structured data',
    groupZh: '结构化数据',
  },
  'aeo/content-thin': {
    zh: '正文有足够的服务端渲染文本，供爬虫读取。',
    group: 'Answer-engine readiness',
    groupZh: '答案引擎就绪度',
  },
  'aeo/question-headings-missing': {
    zh: '标题以 What / How / Why 疑问句形式撰写。',
    group: 'Answer-engine readiness',
    groupZh: '答案引擎就绪度',
  },
  'aeo/tldr-missing': {
    zh: '首段以结论开头。',
    group: 'Answer-engine readiness',
    groupZh: '答案引擎就绪度',
  },
  'seo/link-text': {
    zh: '链接文字说清链接通向哪里（不是「点击这里」）。',
    group: 'Links',
    groupZh: '链接',
  },
  'seo/crawlable-anchors': {
    zh: '爬虫跟得上的链接（没有 javascript: 或空 href）。',
    group: 'Links',
    groupZh: '链接',
  },
  'seo/is-crawlable': {
    zh: '页面自己的 robots meta 没有挡住收录。',
    group: 'Crawling & indexing',
    groupZh: '抓取与收录',
  },
  'seo/hreflang-invalid': {
    zh: 'hreflang 是语言代码，且指向绝对地址。',
    group: 'Crawling & indexing',
    groupZh: '抓取与收录',
  },
  'seo/robots-blocked': {
    zh: 'robots.txt 没有挡住这一页。',
    group: 'Crawling & indexing',
    groupZh: '抓取与收录',
  },
  'seo/charset-missing': {
    zh: '页面声明了自己的字符编码。',
    group: 'Page metadata',
    groupZh: '页面元信息',
  },
  'seo/viewport': {
    zh: '页面声明了 viewport，且带 width=device-width。',
    group: 'Mobile & rendering',
    groupZh: '移动与渲染',
  },
  'seo/img-dimensions-missing': {
    zh: '每个 <img> 都带 width 与 height。',
    group: 'Mobile & rendering',
    groupZh: '移动与渲染',
  },
};

/** The group order used by the page (both languages keep the same order). */
const GROUP_ORDER = [
  'Page metadata',
  'Headings & content structure',
  'Canonical & indexing',
  'HTTP & delivery',
  'Links',
  'Crawling & indexing',
  'Mobile & rendering',
  'Media & sharing',
  'AI crawler access',
  'llms.txt',
  'Structured data',
  'Answer-engine readiness',
  'Site structure',
  'Sitemap & indexing',
  'Duplicates',
];

/**
 * Load the engine's rule registry.
 *
 * The SDK is an ESM package; `createRequire` + `import()` on its resolved
 * entry keeps this script working whether the SDK was found as a directory
 * (development checkout) or as an installed package.
 */
async function loadRules() {
  const candidates = [...SDK_CANDIDATES];
  // An installed copy in this repo's node_modules wins if present.
  candidates.unshift(path.resolve(ROOT, 'node_modules/@aeolint/core'));

  const errors = [];
  for (const dir of candidates) {
    try {
      const require = createRequire(path.join(dir, 'noop.js'));
      const pkgPath = require.resolve('@aeolint/core/package.json');
      const pkgDir = path.dirname(pkgPath);
      const mod = await import(
        require.resolve(path.join(pkgDir, 'dist/index.js'))
      );
      if (!Array.isArray(mod.RULES)) {
        throw new Error('RULES is not an array');
      }
      // 站点级规则在单独的注册表里(它们要整站输入),这里拼起来一起展示
      const siteRules = Array.isArray(mod.SITE_RULES) ? mod.SITE_RULES : [];
      return { rules: [...mod.RULES, ...siteRules], source: pkgDir };
    } catch (err) {
      errors.push(`${dir}: ${err.message}`);
    }
  }

  throw new Error(
    'Could not load @aeolint/core.\nTried:\n  ' + errors.join('\n  ') +
      '\nClone the SDK next to this repo, or run `npm install @aeolint/core`.'
  );
}

/** Build the serializable catalog the page consumes. */
function buildCatalog(rules) {
  const missing = [];
  const out = rules.map((rule) => {
    const extra = EXTRAS[rule.id];
    if (!extra) missing.push(rule.id);
    return {
      id: rule.id,
      family: rule.family,
      severity: rule.severity,
      alsoSeverity: rule.alsoSeverity ?? null,
      checks: rule.checks,
      checksZh: extra?.zh ?? rule.checks,
      group: extra?.group ?? 'Other',
      groupZh: extra?.groupZh ?? '其他',
    };
  });

  if (missing.length > 0) {
    throw new Error(
      `No editorial entry for ${missing.length} rule(s): ${missing.join(', ')}\n` +
        'Add them to EXTRAS in scripts/gen-rules.mjs.'
    );
  }

/**
 * 每组一句"这组查什么"。
 *
 * 为什么要有：AEOLint 的 answer-first 规则要求每个标题后面先给一句答案 ——
 * 自家规则扫自家页面时响的，正是这些地方。
 */
const GROUP_ANSWERS = {
  'Page metadata': {
    en: 'Whether the page says what it is — title, description, language, viewport.',
    zh: '页面有没有说清自己是什么 —— 标题、描述、语言、视口。',
  },
  'Headings & content structure': {
    en: 'One H1, and a heading order a reader (or a crawler) can actually follow.',
    zh: '只有一个 H1，标题层级是读者（与爬虫）跟得下去的。',
  },
  'Canonical & indexing': {
    en: 'Which URL is the real one, and whether the page asks to be indexed.',
    zh: '哪个 URL 才是真的，以及页面要不要被索引。',
  },
  'HTTP & delivery': {
    en: 'Whether the response is a 2xx, and whether the headers agree with the page.',
    zh: '响应是不是 2xx，响应头与页面自己说的是不是一回事。',
  },
  'Media & sharing': {
    en: 'Whether images carry alt text, and whether the share card carries a picture.',
    zh: '图片有没有 alt，分享卡片有没有图。',
  },
  'AI crawler access': {
    en: 'Whether robots.txt lets the AI crawlers that cite pages through — and keeps the ones that train separate.',
    zh: 'robots.txt 放不放行"会引用你页面"的那类 AI 爬虫，并把"拿去训练"的那类分开。',
  },
  'llms.txt': {
    en: 'Whether /llms.txt exists, has a title and a summary, and links that resolve.',
    zh: '/llms.txt 在不在，有没有标题与摘要，里面的链接打不打得开。',
  },
  'Structured data': {
    en: 'Whether JSON-LD is present, is valid JSON, and is of a type an answer engine can lift.',
    zh: 'JSON-LD 在不在、是不是合法 JSON、类型是不是答案引擎拿得动的。',
  },
  'Answer-engine readiness': {
    en: 'Whether enough of the page is server-rendered to be read, with headings shaped like questions.',
    zh: '页面有多少是服务端渲染、读得到，标题是不是问句形状。',
  },
  'Site structure': {
    en: 'Whether crawlers can reach every page: nothing links to it, it is too deep, or it is cut off from the home page.',
    zh: '爬虫够不够得到每一页：没人链它、藏得太深、或者跟首页断开。',
  },
  'Sitemap & indexing': {
    en: 'Whether the sitemap matches the site: noindex pages listed, dead URLs listed, pages missing, soft 404s, redirect chains, contradictory canonicals.',
    zh: 'sitemap 说的和实际的对不对得上：列了却 noindex、列了却 404、该列没列、软 404、重定向链、canonical 自相矛盾。',
  },
  'Duplicates': {
    en: 'Whether the same content lives at several addresses, or several pages share one title.',
    zh: '同一个内容是不是挂在几个地址下，或者几页共用一个标题。',
  },
};

  // Group the rules, preserving the engine's execution order inside a group.
  const groups = [];
  for (const name of GROUP_ORDER) {
    const members = out.filter((r) => r.group === name);
    if (members.length === 0) continue;
    groups.push({
      name,
      nameZh: members[0].groupZh,
      answer: GROUP_ANSWERS[name]?.en ?? '',
      answerZh: GROUP_ANSWERS[name]?.zh ?? '',
      rules: members.map((r) => r.id),
    });
  }

  // Any group not in GROUP_ORDER still has to show up.
  const known = new Set(GROUP_ORDER);
  for (const r of out) {
    if (known.has(r.group)) continue;
    let g = groups.find((x) => x.name === r.group);
    if (!g) {
      g = {
        name: r.group,
        nameZh: r.groupZh,
        answer: GROUP_ANSWERS[r.group]?.en ?? '',
        answerZh: GROUP_ANSWERS[r.group]?.zh ?? '',
        rules: [],
      };
      groups.push(g);
    }
    g.rules.push(r.id);
  }

  return {
    generatedBy: 'scripts/gen-rules.mjs',
    source: '@aeolint/core',
    ruleCount: out.length,
    seoCount: out.filter((r) => r.family === 'seo').length,
    aeoCount: out.filter((r) => r.family === 'aeo').length,
    siteCount: out.filter((r) => r.family === 'site').length,
    severityCounts: {
      error: out.filter((r) => r.severity === 'error').length,
      warning: out.filter((r) => r.severity === 'warning').length,
      info: out.filter((r) => r.severity === 'info').length,
    },
    groups,
    rules: out,
  };
}

async function main() {
  const checkOnly = process.argv.includes('--check');
  const { rules, source } = await loadRules();
  const catalog = buildCatalog(rules);
  const json = JSON.stringify(catalog, null, 2) + '\n';

  if (checkOnly) {
    let current = null;
    try {
      current = await readFile(OUT_FILE, 'utf8');
    } catch {
      console.error(`rules.json is missing. Run: node scripts/gen-rules.mjs`);
      process.exit(1);
    }
    if (current !== json) {
      console.error(
        'rules.json is out of date with the engine registry.\n' +
          `Run: node scripts/gen-rules.mjs   (source: ${source})`
      );
      process.exit(1);
    }
    console.log(
      `rules.json is up to date (${catalog.ruleCount} rules, ${catalog.seoCount} seo + ${catalog.aeoCount} aeo + ${catalog.siteCount} site).`
    );
    return;
  }

  await writeFile(OUT_FILE, json, 'utf8');
  console.log(
    `Wrote rules.json — ${catalog.ruleCount} rules ` +
      `(${catalog.seoCount} SEO + ${catalog.aeoCount} AEO/GEO + ${catalog.siteCount} site), ` +
      `${catalog.groups.length} groups.`
  );
  console.log(`Engine source: ${source}`);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
