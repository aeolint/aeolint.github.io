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
  'seo/title-missing': {
    zh: '页面存在 <title> 元素。',
    group: 'Page metadata',
    groupZh: '页面元信息',
  },
  'seo/title-length': {
    zh: '标题长度在 10-60 字符之间。',
    group: 'Page metadata',
    groupZh: '页面元信息',
  },
  'seo/description-missing': {
    zh: '页面存在 meta description。',
    group: 'Page metadata',
    groupZh: '页面元信息',
  },
  'seo/description-length': {
    zh: '描述长度在 50-160 字符之间。',
    group: 'Page metadata',
    groupZh: '页面元信息',
  },
  'seo/h1-missing': {
    zh: '页面存在 <h1>。',
    group: 'Headings & content structure',
    groupZh: '标题与内容结构',
  },
  'seo/h1-multiple': {
    zh: '页面有且仅有一个 <h1>。',
    group: 'Headings & content structure',
    groupZh: '标题与内容结构',
  },
  'seo/heading-order': {
    zh: '标题层级不跳级（不会从 h1 直接跳到 h3）。',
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
    zh: '使用了高价值类型（FAQPage、HowTo、Article、Organization）。',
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
};

/** The group order used by the page (both languages keep the same order). */
const GROUP_ORDER = [
  'Page metadata',
  'Headings & content structure',
  'Canonical & indexing',
  'HTTP & delivery',
  'Media & sharing',
  'AI crawler access',
  'llms.txt',
  'Structured data',
  'Answer-engine readiness',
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
      return { rules: mod.RULES, source: pkgDir };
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

  // Group the rules, preserving the engine's execution order inside a group.
  const groups = [];
  for (const name of GROUP_ORDER) {
    const members = out.filter((r) => r.group === name);
    if (members.length === 0) continue;
    groups.push({
      name,
      nameZh: members[0].groupZh,
      rules: members.map((r) => r.id),
    });
  }

  // Any group not in GROUP_ORDER still has to show up.
  const known = new Set(GROUP_ORDER);
  for (const r of out) {
    if (known.has(r.group)) continue;
    let g = groups.find((x) => x.name === r.group);
    if (!g) {
      g = { name: r.group, nameZh: r.groupZh, rules: [] };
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
      `rules.json is up to date (${catalog.ruleCount} rules, ${catalog.seoCount} seo + ${catalog.aeoCount} aeo).`
    );
    return;
  }

  await writeFile(OUT_FILE, json, 'utf8');
  console.log(
    `Wrote rules.json — ${catalog.ruleCount} rules ` +
      `(${catalog.seoCount} SEO + ${catalog.aeoCount} AEO/GEO), ` +
      `${catalog.groups.length} groups.`
  );
  console.log(`Engine source: ${source}`);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
