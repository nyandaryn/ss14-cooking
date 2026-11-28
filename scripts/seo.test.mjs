import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
const read = file => readFileSync(new URL('../public/' + file, import.meta.url), 'utf8');
const config = JSON.parse(readFileSync(new URL('../src/seo.json', import.meta.url)));
const sitemap = read('sitemap.xml');
const Langs = ['ru', 'en'];
const prefix = lang => lang === 'ru' ? '' : '/' + lang;
const local = (path, lang) => prefix(lang) + (path === '/' ? '/' : path + '/');
const pageUrl = (path, lang) => config.origin + local(path, lang);
const fileOf = (path, lang) => local(path, lang).slice(1) + 'index.html';

for (const [path, pages] of Object.entries(config.pages)) {
  for (const lang of Langs) {
    const page = pages[lang];
    test(`SEO HTML ${lang} ${path}`, () => {
      const html = read(fileOf(path, lang));
      const embeddedIndex = JSON.parse(html.match(/<script type="application\/json" id="fork-index">([\s\S]*?)<\/script>/)[1]);
      assert.deepEqual(embeddedIndex, JSON.parse(read('data/index.json')), 'Initial catalog index must match published data');
      assert.ok(html.includes(`<html lang="${lang}"`));
      assert.equal((html.match(/<title>/g) ?? []).length, 1);
      assert.ok(html.includes(`<title>${page.title}</title>`));
      assert.ok(page.title.length <= 70, `Title is too long: ${page.title}`);
      assert.ok(page.description.length <= 180, `Description is too long: ${page.description}`);
      assert.equal((html.match(/rel="canonical"/g) ?? []).length, 1);
      assert.ok(html.includes(`rel="canonical" href="${pageUrl(path, lang)}"`));
      for (const alt of Langs) assert.ok(html.includes(`hreflang="${alt}" href="${pageUrl(path, alt)}"`), `hreflang ${alt}`);
      assert.ok(html.includes(`hreflang="x-default" href="${pageUrl(path, 'ru')}"`));
      assert.ok(html.includes('name="robots" content="index,follow'));
      assert.ok(html.includes('property="og:image:width" content="1200"'));
      assert.ok(html.includes('name="twitter:card" content="summary_large_image"'));
      assert.ok(html.includes(`<h1>${page.heading}</h1>`));
      assert.ok(html.includes(`href="${local('/medicine', lang)}"`) && html.includes(`href="${local('/botany', lang)}"`), 'Section links point at canonical addresses');
      const schema = JSON.parse(html.match(/<script type="application\/ld\+json" id="seo-schema">([\s\S]*?)<\/script>/)[1]);
      assert.equal(schema['@graph'].find(v => v['@type'] === 'CollectionPage').url, pageUrl(path, lang));
      assert.ok(sitemap.includes(`<loc>${pageUrl(path, lang)}</loc>`));
    });
  }
}

test('Cooking page targets SS14 recipe searches in Russian', () => {
  const ru = config.pages['/'].ru;
  assert.match(ru.title, /^Рецепты SS14/);
  assert.match(ru.title, /СС14/);
  assert.match(ru.heading, /Рецепты SS14/);
  assert.match(config.pages['/'].en.title, /^SS14 Recipes/);
});

test('Static catalog contains actual game data and links to item pages', () => {
  const botany = read('botany/index.html');
  assert.ok(botany.includes('plant=WheatPlants'));
  assert.ok(botany.includes('многоразовый'));
  const medicine = read('medicine/index.html');
  assert.ok(medicine.includes('href="/reagents/bicaridine/">Бикаридин</a>'));
  assert.ok(medicine.includes('/reagents/desoxyephedrine/'));
  assert.ok(medicine.includes('/reagents/foaming-agent/'));
  const cooking = read('index.html');
  assert.ok(cooking.includes('href="/recipes/food-dough/">Тесто</a>'));
  assert.ok(read('en/index.html').includes('href="/en/recipes/food-dough/">Dough</a>'));
});

for (const [path, ru, en] of [
  ['/recipes/food-dough', 'Тесто — рецепт SS14', 'Dough — SS14 recipe'],
  ['/reagents/bicaridine', 'Бикаридин — как сделать в SS14', 'Bicaridine — how to make it in SS14'],
]) {
  test(`Item page ${path}`, () => {
    for (const [lang, heading] of [['ru', ru], ['en', en]]) {
      const html = read(fileOf(path, lang));
      assert.ok(html.includes(`<html lang="${lang}"`));
      assert.ok(html.includes(`<h1>${heading}</h1>`), `${lang} heading`);
      assert.ok(html.includes(`rel="canonical" href="${pageUrl(path, lang)}"`));
      for (const alt of Langs) assert.ok(html.includes(`hreflang="${alt}" href="${pageUrl(path, alt)}"`));
      assert.match(html, /<meta name="description" content="[^"]{60,170}">/);
      assert.ok(!html.includes('<script src'), 'Item pages are plain HTML');
      const schema = JSON.parse(html.match(/<script type="application\/ld\+json" id="seo-schema">([\s\S]*?)<\/script>/)[1]);
      assert.equal(schema['@graph'].find(v => v['@type'] === 'BreadcrumbList').itemListElement.at(-1).item, pageUrl(path, lang));
      assert.ok(sitemap.includes(`<loc>${pageUrl(path, lang)}</loc>`));
    }
  });
}

test('Every internal link on item pages resolves to a generated page', () => {
  const html = read('recipes/food-dough/index.html') + read('reagents/bicaridine/index.html');
  for (const [, href] of html.matchAll(/href="(\/(?:recipes|reagents)\/[^"]+)"/g)) {
    assert.ok(existsSync(new URL('../public' + href + 'index.html', import.meta.url)), href);
  }
});

test('Crawl controls and preview image', () => {
  assert.ok(read('robots.txt').includes(`Sitemap: ${config.origin}/sitemap.xml`));
  assert.ok(!read('robots.txt').includes('Disallow: /'));
  for (const p of ['/menu/*', '/en/menu/*', '/migrate', '/reference', '/en/reference']) {
    assert.ok(read('_headers').includes(`${p}\n  X-Robots-Tag: noindex, follow`), p);
  }
  assert.ok(!sitemap.includes('/menu') && !sitemap.includes('/migrate') && !sitemap.includes('/reference'));
  const png = readFileSync(new URL('../public' + config.image, import.meta.url));
  assert.equal(png.readUInt32BE(16), 1200);
  assert.equal(png.readUInt32BE(20), 630);
});

test('Agent discovery documents are real Markdown/JSON with existing data links', () => {
  const llms = read('llms.txt');
  assert.match(llms, /^# .+/);
  assert.match(llms, /\[[^\]]+\]\(https:\/\//);
  const manifest = JSON.parse(read('.well-known/ard.json'));
  assert.ok(manifest.entries.length >= 2);
  assert.equal(new Set(manifest.entries.map(e => e.identifier)).size, manifest.entries.length);
  for (const entry of manifest.entries) {
    assert.match(entry.identifier, /^urn:air:ss14-cooking\.pages\.dev:/);
    assert.ok(entry.displayName);
    assert.equal(entry.type, 'application/json');
    assert.ok(entry.representativeQueries.length >= 2);
    assert.equal(new URL(entry.url).origin, config.origin);
    assert.ok(JSON.parse(read(new URL(entry.url).pathname.slice(1))).recipes.length > 0);
    assert.ok(llms.includes(entry.url));
  }
  assert.ok(read('index.html').includes('rel="ard"'));
});

test('Site metadata reflects the complete reference', () => {
  assert.match(config.siteName.ru, /Справочник SS14/);
  for (const section of ['лекарства', 'химия', 'растения', 'автолаты', 'вендоматы']) assert.ok(config.pages['/'].ru.description.includes(section));
  assert.match(config.pages['/'].ru.description, /Lust Station и WizDen/);
  assert.ok(read('index.html').includes(config.image));
});
