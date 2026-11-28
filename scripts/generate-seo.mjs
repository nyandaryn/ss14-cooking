// Pre-renders everything search engines and link previews need from the
// generated game data: section pages in every site language, one static page
// per recipe and per reagent, sitemap, robots.txt, headers, discovery files
// and the social preview image.
//
// Russian pages live at the site root and English ones under /en: one
// language per address, linked with hreflang. Keep the URL scheme in sync
// with src/web/i18n/lang.ts and src/web/seo.tsx.
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import sharp from 'sharp';

const root = resolve(import.meta.dirname, '..');
const config = JSON.parse(readFileSync(resolve(root, 'src/seo.json')));
const publicDir = resolve(root, 'public');
const template = readFileSync(resolve(publicDir, 'index.html'), 'utf8');
const index = JSON.parse(readFileSync(resolve(publicDir, 'data/index.json')));
const fork = index.find(f => f.default) ?? index[0];
const Langs = ['ru', 'en'];
const RootLang = 'ru';
const lastmod = new Date(fork.meta?.date ?? Date.now()).toISOString().slice(0, 10);

const loadData = lang => {
  const dataLang = fork.hashes[lang] ? lang : Object.keys(fork.hashes)[0];
  return JSON.parse(readFileSync(resolve(publicDir, `data/data_${fork.id}.${dataLang}.${fork.hashes[dataLang]}.json`)));
};
const dataByLang = Object.fromEntries(Langs.map(lang => [lang, loadData(lang)]));
const sheet = await sharp(resolve(publicDir, 'data', dataByLang[RootLang].spriteSheet)).metadata();

// ---------------------------------------------------------------------------
// Helpers

const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
const json = value => JSON.stringify(value).replace(/</g, '\\u003c');
const prefix = lang => lang === RootLang ? '' : `/${lang}`;
/** Site-relative address of a page; `path` is '/' or '/section' or '/dir/slug'. */
const local = (path, lang) => prefix(lang) + (path === '/' ? '/' : `${path}/`);
const abs = (path, lang) => config.origin + local(path, lang);
const spa = (path, lang, query) => prefix(lang) + path + (query ? `?${new URLSearchParams(query)}` : '');
const cap = (s, lang) => s ? s[0].toLocaleUpperCase(lang) + s.slice(1) : s;
const clip = (s, max = 160) => s.length <= max ? s : s.slice(0, s.lastIndexOf(' ', max - 1)).replace(/[,;:.\s—-]+$/, '') + '…';
const num = n => Number(Number(n).toFixed(2));
const slugify = id => id
  .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
  .replace(/([A-Z]+)([A-Z][a-z])/g, '$1-$2')
  .replace(/[^A-Za-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '')
  .toLowerCase();
const uniqueSlugs = ids => {
  const used = new Map();
  return new Map(ids.map(id => {
    const base = slugify(id) || 'item';
    const n = used.get(base) ?? 0;
    used.set(base, n + 1);
    return [id, n ? `${base}-${n + 1}` : base];
  }));
};

// ---------------------------------------------------------------------------
// Words

const L = {
  ru: {
    ogLocale: 'ru_RU',
    sections: 'Разделы',
    pcs: n => `${n} шт.`,
    units: n => `${num(n)} u`,
    seconds: n => `${n} сек`,
    catalyst: 'катализатор, не расходуется',
    none: 'нет',
    recipeTitle: n => `${n} — рецепт SS14 (СС14)`,
    recipeHeading: n => `${n} — рецепт SS14`,
    recipeDescription: (n, parts) => `${n} в SS14 (Space Station 14) — рецепт: ${parts}.`,
    reagentTitle: n => `${n} — рецепт SS14 (СС14)`,
    reagentHeading: n => `${n} — как сделать в SS14`,
    reagentDescription: (n, parts) => `${n} в SS14 (Space Station 14) — как сделать: ${parts}.`,
    reagentNoRecipe: n => `${n} в SS14 (Space Station 14): где взять и где используется.`,
    howToCook: 'Как приготовить',
    howToMake: 'Как сделать',
    usedIn: 'Где используется',
    foundIn: 'Содержится в растениях',
    inGame: 'Описание в игре',
    category: 'Раздел',
    build: 'Сборка',
    onlyLust: 'только Lust Station (нет в WizDen)',
    bothBuilds: 'Lust Station и WizDen',
    variant: n => `Способ ${n}`,
    ingredients: 'Ингредиенты',
    result: n => `Получится: ${n} шт.`,
    microwave: (verb, time) => `${verb}, ${time} сек`,
    mix: 'Смешать в мензурке',
    construct: 'Собрать вручную',
    methods: { cut: 'Нарезать ножом', heat: 'Обжарить на электрогриле', roll: 'Раскатать скалкой' },
    temp: (min, max) => [min ? `от ${min} K` : '', max != null ? `до ${max} K` : ''].filter(Boolean).join(' '),
    tempLine: t => `Температура: ${t}`,
    steps: {
      start: e => `Возьмите: ${e}`,
      add: (e, c) => `Добавьте: ${e}${c}`,
      addReagent: (r, c) => `Добавьте реагент: ${r}${c}`,
      end: e => `Завершите: ${e}`,
      cut: () => 'Нарежьте кухонным ножом',
      heat: t => `Нагрейте на электрогриле${t ? ` (${t})` : ''}`,
      roll: () => 'Раскатайте скалкой',
      alsoMakes: e => `Дополнительно получится: ${e}`,
      mix: r => `Смешайте: ${r}`,
      heatMixture: t => `Нагрейте смесь${t ? ` (${t})` : ''}`,
      shake: () => 'Взболтайте',
      stir: () => 'Размешайте',
    },
    anyOf: list => `любое из: ${list}`,
    count: (min, max) => min === max ? ` × ${min}` : ` × ${min}–${max}`,
    reaction: 'Реакция',
    produces: 'Результат',
    mixer: 'Нужно',
    mixers: { Electrolysis: 'электролиз', Shake: 'взболтать', Stir: 'размешать', Centrifuge: 'центрифуга' },
    otherEffects: 'У реакции есть и другие эффекты (взрыв, дым, пена и т. п.).',
    blender: 'Из блендера',
    juice: 'отжать сок',
    grind: 'измельчить',
    baseYield: n => `${num(n)} u (базовый выход)`,
    plantAmount: n => `≈ ${num(n)} u при базовой потенции`,
    noRecipe: 'Рецепта синтеза в этой сборке нет: реагент добывают другими способами.',
    openApp: 'Открыть в интерактивном справочнике',
    reagentSection: { drinks: 'Напитки', botany: 'Ботаника', medicine: 'Химия' },
    brand: 'Справочник SS14',
    homeCrumb: 'Рецепты SS14',
    otherLang: 'English version',
    footer: 'Неофициальный справочник по Space Station 14. Данные взяты из исходников игры.',
    sourceCode: 'Исходный код',
    staticIntro: {
      '/': 'Все рецепты еды Space Station 14 (СС14) по категориям: ингредиенты, микроволновка, нарезка, гриль и сборка блюд.',
    },
    plantStats: p => `Урожайность: ${p.yield}; потенция: ${p.potency}; созревание: ${p.maturation}; производство: ${p.production}; срок жизни: ${p.lifespan}.`,
    harvest: { NoRepeat: 'одноразовый, растение исчезает после сбора', Repeat: 'многоразовый, растение остаётся после сбора', SelfHarvest: 'автоматический сброс урожая' },
    harvestLine: (h, tool) => `Сбор: ${h}. ${tool ? `Инструмент: ${tool}` : 'Сбор пустой рукой с созревшего растения или грядки'}.`,
    plantProducts: 'Продукты', seeds: 'Семена', mutations: 'Мутации', chemicals: 'Состав урожая', noSeeds: 'не указаны',
    plantNote: 'Базовые параметры до мутаций и скрещивания. Время указано в циклах роста.',
    botanicalChem: 'Удобрения и ботаническая химия',
    medicalAssembler: 'Мед-о-мат',
    slots: n => `Слотов модулей: ${n}.`,
    builtIn: 'Встроенные модули', modules: 'Модули', gives: 'Даёт',
    combinationIngredients: 'Ингредиенты',
  },
  en: {
    ogLocale: 'en_US',
    sections: 'Sections',
    pcs: n => `${n}×`,
    units: n => `${num(n)}u`,
    seconds: n => `${n} sec`,
    catalyst: 'catalyst, not consumed',
    none: 'none',
    recipeTitle: n => `${n} — SS14 Recipe`,
    recipeHeading: n => `${n} — SS14 recipe`,
    recipeDescription: (n, parts) => `How to make ${n} in SS14 (Space Station 14): ${parts}.`,
    reagentTitle: n => `${n} — SS14 Recipe`,
    reagentHeading: n => `${n} — how to make it in SS14`,
    reagentDescription: (n, parts) => `How to make ${n} in SS14 (Space Station 14): ${parts}.`,
    reagentNoRecipe: n => `${n} in SS14 (Space Station 14): where to get it and what it is used for.`,
    howToCook: 'How to make it',
    howToMake: 'How to make it',
    usedIn: 'Used in',
    foundIn: 'Found in plants',
    inGame: 'In-game description',
    category: 'Category',
    build: 'Build',
    onlyLust: 'Lust Station only (not in WizDen)',
    bothBuilds: 'Lust Station and WizDen',
    variant: n => `Option ${n}`,
    ingredients: 'Ingredients',
    result: n => `Makes ${n}.`,
    microwave: (verb, time) => `${verb}, ${time} sec`,
    mix: 'Mix in a beaker',
    construct: 'Assemble by hand',
    methods: { cut: 'Cut with a knife', heat: 'Cook on an electric grill', roll: 'Roll with a rolling pin' },
    temp: (min, max) => [min ? `from ${min} K` : '', max != null ? `up to ${max} K` : ''].filter(Boolean).join(' '),
    tempLine: t => `Temperature: ${t}`,
    steps: {
      start: e => `Take ${e}`,
      add: (e, c) => `Add ${e}${c}`,
      addReagent: (r, c) => `Add reagent ${r}${c}`,
      end: e => `Finish with ${e}`,
      cut: () => 'Cut it with a kitchen knife',
      heat: t => `Heat it on an electric grill${t ? ` (${t})` : ''}`,
      roll: () => 'Roll it with a rolling pin',
      alsoMakes: e => `Also makes ${e}`,
      mix: r => `Mix ${r}`,
      heatMixture: t => `Heat the mixture${t ? ` (${t})` : ''}`,
      shake: () => 'Shake it',
      stir: () => 'Stir it',
    },
    anyOf: list => `any of: ${list}`,
    count: (min, max) => min === max ? ` × ${min}` : ` × ${min}–${max}`,
    reaction: 'Reaction',
    produces: 'Result',
    mixer: 'Requires',
    mixers: { Electrolysis: 'electrolysis', Shake: 'shaking', Stir: 'stirring', Centrifuge: 'centrifuge' },
    otherEffects: 'The reaction has other effects too (explosion, smoke, foam and so on).',
    blender: 'From a blender',
    juice: 'juice',
    grind: 'grind',
    baseYield: n => `${num(n)}u (base yield)`,
    plantAmount: n => `≈ ${num(n)}u at base potency`,
    noRecipe: 'This build has no synthesis recipe: the reagent comes from other sources.',
    openApp: 'Open in the interactive reference',
    reagentSection: { drinks: 'Drinks', botany: 'Botany', medicine: 'Chemistry' },
    brand: 'SS14 Reference',
    homeCrumb: 'SS14 Recipes',
    otherLang: 'Русская версия',
    footer: 'An unofficial Space Station 14 reference. Data comes from the game source.',
    sourceCode: 'Source code',
    staticIntro: {
      '/': 'Every Space Station 14 (SS14) food recipe by category: ingredients, microwave, cutting, grilling and assembled dishes.',
    },
    plantStats: p => `Yield: ${p.yield}; potency: ${p.potency}; maturation: ${p.maturation}; production: ${p.production}; lifespan: ${p.lifespan}.`,
    harvest: { NoRepeat: 'single harvest, the plant is removed', Repeat: 'repeat harvest, the plant stays', SelfHarvest: 'drops its harvest by itself' },
    harvestLine: (h, tool) => `Harvest: ${h}. ${tool ? `Tool: ${tool}` : 'Harvest by hand from a grown plant or tray'}.`,
    plantProducts: 'Produce', seeds: 'Seeds', mutations: 'Mutations', chemicals: 'Chemicals', noSeeds: 'not specified',
    plantNote: 'Base stats before mutation or crossbreeding. Times are growth cycles.',
    botanicalChem: 'Fertilizers and botanical chemistry',
    medicalAssembler: 'Med-O-Mat',
    slots: n => `Module slots: ${n}.`,
    builtIn: 'Built-in modules', modules: 'Modules', gives: 'Provides',
    combinationIngredients: 'Ingredients',
  },
};

// ---------------------------------------------------------------------------
// Pages of individual recipes and reagents. Slugs come from game IDs, so they
// are the same in every language.

const base = dataByLang[RootLang];
const recipeResults = [...new Set(base.recipes.map(r => r.solidResult).filter(Boolean))].sort();
const recipeSlugs = uniqueSlugs(recipeResults);
const reagentIds = base.catalog.reagents.map(r => r.id).filter(id =>
  base.catalog.reactions.some(r => r.products.some(p => p.reagent.id === id) || r.reactants.some(v => v.reagent.id === id))
  || base.catalog.extractions.some(e => e.reagent.id === id)
  || base.catalog.plants.some(p => p.chemicals.some(c => c.reagent.id === id))
  || base.recipes.some(r => r.reagents[id] || r.reagentResult === id)
).sort();
const reagentSlugs = uniqueSlugs(reagentIds);
const recipePath = id => recipeSlugs.has(id) ? `/recipes/${recipeSlugs.get(id)}` : null;
const reagentPath = id => reagentSlugs.has(id) ? `/reagents/${reagentSlugs.get(id)}` : null;

/** Everything a page renderer needs for one language. */
const context = lang => {
  const data = dataByLang[lang];
  const t = L[lang];
  const entities = new Map(data.entities.map(e => [e.id, e]));
  const items = new Map((data.catalog.encyclopedia?.items ?? []).map(i => [i.id, i]));
  const reagents = new Map([...data.reagents, ...data.catalog.reagents].map(r => [r.id, r]));
  const names = new Map([...data.entities, ...data.reagents, ...data.catalog.reagents].map(v => [v.id, v.name]));
  const name = id => names.get(id) ?? id;
  const wizdenTrait = data.specialTraits.find(s => /wizden/i.test(s.filterName))?.mask ?? 0;
  const sprite = (id, size = 32) => {
    const e = entities.get(id);
    if (!e?.sprite) return '';
    const k = size / 32;
    return `<span class="sp" style="width:${size}px;height:${size}px;background-size:${sheet.width * k}px ${sheet.height * k}px;background-position:${-e.sprite[0] * k}px ${-e.sprite[1] * k}px" aria-hidden="true"></span>`;
  };
  const swatch = id => {
    const color = reagents.get(id)?.color;
    return color ? `<span class="sw" style="background:${esc(color)}" aria-hidden="true"></span>` : '';
  };
  const reagentSectionOf = id => data.catalog.drinks.includes(id) ? 'drinks' : data.catalog.botanical.includes(id) ? 'botany' : 'medicine';
  const entityHref = id => recipePath(id) ? local(recipePath(id), lang) : spa('/reference', lang, { entity: id });
  const reagentHref = id => reagentPath(id) ? local(reagentPath(id), lang) : spa(`/${reagentSectionOf(id)}`, lang, { view: 'chemistry', reagent: id });
  const entityLink = (id, label = name(id)) => `<a href="${esc(entityHref(id))}">${esc(label)}</a>`;
  const reagentLink = (id, label = name(id)) => `<a href="${esc(reagentHref(id))}">${esc(label)}</a>`;
  return { lang, data, t, entities, items, reagents, name, wizdenTrait, sprite, swatch, reagentSectionOf, entityHref, reagentHref, entityLink, reagentLink };
};
const contexts = Object.fromEntries(Langs.map(lang => [lang, context(lang)]));

// ---------------------------------------------------------------------------
// Shared static page shell (no app script: these pages are plain HTML).

const shortHeading = (path, lang) => config.pages[path][lang].heading.split(' — ')[0];
const sectionNav = (lang) => `<nav class="sections" aria-label="${esc(L[lang].sections)}">${Object.keys(config.pages).map(path => `<a href="${local(path, lang)}">${esc(shortHeading(path, lang))}</a>`).join('')}</nav>`;

const alternates = (path, langs = Langs) => [
  ...langs.map(l => `<link rel="alternate" hreflang="${l}" href="${abs(path, l)}">`),
  `<link rel="alternate" hreflang="x-default" href="${abs(path, langs.includes(RootLang) ? RootLang : langs[0])}">`,
].join('\n');

const metaHead = ({ lang, path, title, description, schema, type = 'website' }) => {
  const canonical = abs(path, lang);
  const siteName = config.siteName[lang];
  return `<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1">
<meta name="theme-color" content="#1a1a1a">
<link rel="canonical" href="${canonical}">
${alternates(path)}
<meta property="og:type" content="${type}">
<meta property="og:site_name" content="${esc(siteName)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${canonical}">
<meta property="og:locale" content="${L[lang].ogLocale}">
<meta property="og:locale:alternate" content="${L[lang === 'ru' ? 'en' : 'ru'].ogLocale}">
<meta property="og:image" content="${config.origin + config.image}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:type" content="image/png">
<meta property="og:image:alt" content="${esc(siteName)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${config.origin + config.image}">
<meta name="twitter:image:alt" content="${esc(siteName)}">
<script type="application/ld+json" id="seo-schema">${json(schema)}</script>`;
};

const websiteNode = lang => ({'@type':'WebSite', '@id':abs('/', lang) + '#website', url:abs('/', lang), name:config.siteName[lang], inLanguage:lang});
const breadcrumbNode = (lang, path, crumbs) => ({'@type':'BreadcrumbList', '@id':abs(path, lang) + '#breadcrumbs', itemListElement:crumbs.map(([name, crumbPath], i) => ({'@type':'ListItem', position:i + 1, name, item:abs(crumbPath, lang)}))});

const staticPage = ({ lang, path, title, description, crumbs, body, appHref }) => {
  const t = L[lang];
  const other = lang === 'ru' ? 'en' : 'ru';
  const schema = {'@context':'https://schema.org', '@graph':[
    websiteNode(lang),
    {'@type':'WebPage', '@id':abs(path, lang) + '#webpage', url:abs(path, lang), name:title, description, inLanguage:lang, isPartOf:{'@id':abs('/', lang) + '#website'}, breadcrumb:{'@id':abs(path, lang) + '#breadcrumbs'}, about:{'@type':'VideoGame', name:'Space Station 14'}, dateModified:lastmod},
    breadcrumbNode(lang, path, crumbs),
  ]};
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${metaHead({ lang, path, title, description, schema, type: 'article' })}
<link rel="stylesheet" href="/pages.css">
<link rel="icon" type="image/x-icon" href="/img/favicon.ico" sizes="16x16 32x32 64x64">
<link rel="icon" type="image/png" href="/img/favicon-32.png" sizes="32x32">
<style>.sp{background-image:url(/data/${dataByLang[lang].spriteSheet})}</style>
</head>
<body>
<header class="top"><a class="brand" href="${local('/', lang)}">${esc(t.brand)}</a><a class="lang" href="${local(path, other)}" hreflang="${other}" lang="${other}">${esc(t.otherLang)}</a></header>
${sectionNav(lang)}
<main>
<nav class="crumbs" aria-label="breadcrumbs">${crumbs.map(([name, crumbPath], i) => i === crumbs.length - 1 ? `<span aria-current="page">${esc(name)}</span>` : `<a href="${local(crumbPath, lang)}">${esc(name)}</a>`).join(' › ')}</nav>
${body}
<p><a class="btn" href="${esc(appHref)}">${esc(t.openApp)} →</a></p>
</main>
<footer><p>${esc(t.footer)} <a href="https://github.com/nyandaryn/ss14-cooking">${esc(t.sourceCode)}</a></p></footer>
</body>
</html>
`;
};

// ---------------------------------------------------------------------------
// Recipe pages

const recipeMethod = (c, r) => {
  const { t, data } = c;
  if (r.method === 'microwave') {
    const verb = data.microwaveRecipeTypes?.[[r.subtype].flat()[0]]?.verb ?? t.steps.heat('');
    return t.microwave(verb, r.time);
  }
  if (r.method === 'mix') return t.mix;
  if (r.method === 'construct') return t.methods[r.mainVerb] ?? t.construct;
  return t.methods[r.method] ?? r.method;
};

const ingredientList = (c, r) => {
  const { t } = c;
  const solids = Object.entries(r.solids).map(([id, n]) => `<li>${c.sprite(id)}${c.entityLink(id)} — ${t.pcs(n)}</li>`);
  const reagents = Object.entries(r.reagents).map(([id, v]) => `<li>${c.swatch(id)}${c.reagentLink(id)} — ${t.units(v.amount)}${v.catalyst ? ` (${t.catalyst})` : ''}</li>`);
  return [...solids, ...reagents];
};

const ingredientSummary = (c, r) => [
  ...Object.entries(r.solids).map(([id, n]) => `${c.name(id)} ${c.t.pcs(n)}`),
  ...Object.entries(r.reagents).map(([id, v]) => `${c.name(id)} ${c.t.units(v.amount)}`),
].join(', ');

const stepLine = (c, s) => {
  const { t } = c;
  const entities = ids => [ids].flat().length > 1 ? t.anyOf([ids].flat().map(id => c.entityLink(id)).join(', ')) : c.entityLink([ids].flat()[0]);
  const count = s.minCount != null ? t.count(s.minCount, s.maxCount ?? s.minCount) : '';
  switch (s.type) {
    case 'start': return t.steps.start(entities(s.entity));
    case 'add': return t.steps.add(entities(s.entity), count);
    case 'addReagent': return t.steps.addReagent(c.reagentLink(s.reagent), count);
    case 'end': return t.steps.end(entities(s.entity));
    case 'alsoMakes': return t.steps.alsoMakes(entities(s.entity));
    case 'heat': return t.steps.heat(t.temp(s.minTemp, s.maxTemp));
    case 'heatMixture': return t.steps.heatMixture(t.temp(s.minTemp, s.maxTemp));
    case 'mix': return t.steps.mix(Object.entries(s.reagents).map(([id, v]) => `${c.reagentLink(id)} ${t.units(v.amount)}`).join(', '));
    default: return t.steps[s.type]?.() ?? esc(s.type);
  }
};

const recipeBlock = (c, r, n, total) => {
  const { t } = c;
  const heading = `${total > 1 ? `${esc(t.variant(n))}: ` : ''}${esc(recipeMethod(c, r))}`;
  const ingredients = ingredientList(c, r);
  const temps = r.method === 'mix' && (r.minTemp || r.maxTemp != null) ? `<p>${esc(t.tempLine(t.temp(r.minTemp, r.maxTemp)))}</p>` : '';
  const steps = r.steps?.length ? `<ol class="steps">${r.steps.map(s => `<li>${stepLine(c, s)}</li>`).join('')}</ol>` : '';
  const qty = r.resultQty > 1 ? `<p>${esc(t.result(r.resultQty))}</p>` : '';
  return `<section class="recipe"><h3>${heading}</h3>${ingredients.length && !steps ? `<ul class="items">${ingredients.join('')}</ul>` : ''}${steps}${temps}${qty}</section>`;
};

const recipePage = (lang, id) => {
  const c = contexts[lang];
  const { t, data } = c;
  const recipes = data.recipes.filter(r => r.solidResult === id);
  const nm = cap(c.name(id), lang);
  const path = recipePath(id);
  const item = c.items.get(id);
  const entity = c.entities.get(id);
  const group = data.groupNames[recipes[0].group];
  const medical = recipes.every(r => [r.subtype].flat().includes('MedicalAssembler'));
  const traits = data.specialTraits.filter(s => s.mask !== c.wizdenTrait && (entity?.traits ?? 0) & s.mask);
  const usedIn = [...new Set(data.recipes.filter(r => r.solids[id] || r.steps?.some(s => [s.entity].flat().includes(id))).map(r => r.solidResult).filter(rid => rid && rid !== id && recipePath(rid)))];
  const first = recipes[0];
  const description = clip(t.recipeDescription(nm, [ingredientSummary(c, first), recipeMethod(c, first)].filter(Boolean).join('; ')) + (item?.description ? ` ${item.description}` : ''));
  const crumbs = [[t.homeCrumb, '/'], ...(medical ? [[shortHeading('/medicine', lang), '/medicine']] : []), [nm, path]];
  const body = `<div class="hero">${c.sprite(id, 64)}<div><h1>${esc(t.recipeHeading(nm))}</h1>${item?.description ? `<p class="lead">${esc(item.description)}</p>` : ''}</div></div>
<ul class="facts">${group && !medical && recipes[0].group !== 'Other' ? `<li>${esc(t.category)}: ${esc(group)}</li>` : ''}${medical ? `<li>${esc(t.category)}: ${esc(t.medicalAssembler)}</li>` : ''}<li>${esc(t.build)}: ${esc((entity?.traits ?? 0) & c.wizdenTrait ? t.onlyLust : t.bothBuilds)}</li>${traits.map(s => `<li>${esc(s.hint)}</li>`).join('')}</ul>
<h2>${esc(t.howToCook)}</h2>
${recipes.map((r, i) => recipeBlock(c, r, i + 1, recipes.length)).join('\n')}
${usedIn.length ? `<h2>${esc(t.usedIn)}</h2><ul class="items cols">${usedIn.map(rid => `<li>${c.sprite(rid)}${c.entityLink(rid, cap(c.name(rid), lang))}</li>`).join('')}</ul>` : ''}`;
  return staticPage({ lang, path, title: t.recipeTitle(nm), description, crumbs, body, appHref: spa('/reference', lang, { entity: id }) });
};

// ---------------------------------------------------------------------------
// Reagent pages

const reactionBlock = (c, r, n, total) => {
  const { t } = c;
  const extra = [
    r.minTemp || r.maxTemp != null ? t.tempLine(t.temp(r.minTemp, r.maxTemp)) : '',
    r.mixers.length ? `${t.mixer}: ${r.mixers.map(m => t.mixers[m] ?? m).join(', ')}` : '',
  ].filter(Boolean);
  return `<section class="recipe"><h3>${total > 1 ? `${esc(t.variant(n))}: ` : ''}${esc(t.reaction)}</h3><ul class="items">${r.reactants.map(v => `<li>${c.swatch(v.reagent.id)}${c.reagentLink(v.reagent.id)} — ${t.units(v.amount)}${v.catalyst ? ` (${t.catalyst})` : ''}</li>`).join('')}</ul><p>${esc(t.produces)}: ${r.products.map(p => `${c.reagentLink(p.reagent.id)} ${t.units(p.amount)}`).join(', ')}</p>${extra.map(e => `<p>${esc(e)}</p>`).join('')}${r.hasOtherEffects ? `<p>${esc(t.otherEffects)}</p>` : ''}</section>`;
};

const reagentPage = (lang, id) => {
  const c = contexts[lang];
  const { t, data } = c;
  const reagent = c.reagents.get(id);
  const nm = cap(reagent?.name ?? id, lang);
  const path = reagentPath(id);
  const reactions = data.catalog.reactions.filter(r => r.products.some(p => p.reagent.id === id));
  const extractions = data.catalog.extractions.filter(e => e.reagent.id === id);
  const plants = data.catalog.plants.filter(p => p.chemicals.some(ch => ch.reagent.id === id));
  const usedInReactions = data.catalog.reactions.filter(r => r.reactants.some(v => v.reagent.id === id));
  const usedProducts = [...new Set(usedInReactions.flatMap(r => r.products.map(p => p.reagent.id)).filter(pid => pid !== id))];
  const usedRecipes = [...new Set(data.recipes.filter(r => r.reagents[id] || r.steps?.some(s => s.reagent === id || (s.reagents && s.reagents[id]))).map(r => r.solidResult).filter(rid => rid && recipePath(rid)))];
  const section = c.reagentSectionOf(id);
  const sectionPath = `/${section}`;
  const summary = reactions[0]
    ? reactions[0].reactants.map(v => `${v.reagent.name} ${t.units(v.amount)}`).join(' + ') + (reactions[0].minTemp ? `, ${t.temp(reactions[0].minTemp, reactions[0].maxTemp)}` : '')
    : extractions[0] ? `${t.blender}: ${extractions[0].entity.name}` : '';
  const description = clip((summary ? t.reagentDescription(nm, summary) : t.reagentNoRecipe(nm)) + (reagent?.description ? ` ${reagent.description}` : ''));
  const make = [
    ...reactions.map((r, i) => reactionBlock(c, r, i + 1, reactions.length)),
    extractions.length ? `<section class="recipe"><h3>${esc(t.blender)}</h3><ul class="items">${extractions.map(e => `<li>${c.sprite(e.entity.id)}${c.entityLink(e.entity.id, e.entity.name)} — ${esc(e.method === 'juice' ? t.juice : t.grind)}: ${esc(t.baseYield(e.amount))}</li>`).join('')}</ul></section>` : '',
  ].filter(Boolean);
  const body = `<div class="hero">${c.swatch(id).replace('class="sw"', 'class="sw big"')}<div><h1>${esc(t.reagentHeading(nm))}</h1>${reagent?.description ? `<p class="lead">${esc(reagent.description)}</p>` : ''}</div></div>
<h2>${esc(t.howToMake)}</h2>
${make.length ? make.join('\n') : `<p>${esc(t.noRecipe)}</p>`}
${plants.length ? `<h2>${esc(t.foundIn)}</h2><ul class="items cols">${plants.map(p => { const ch = p.chemicals.find(x => x.reagent.id === id); return `<li><a href="${esc(spa('/botany', lang, { plant: p.id }))}">${esc(cap(p.name, lang))}</a> — ${esc(t.plantAmount(ch.amount))}</li>`; }).join('')}</ul>` : ''}
${usedProducts.length || usedRecipes.length ? `<h2>${esc(t.usedIn)}</h2><ul class="items cols">${usedProducts.map(pid => `<li>${c.swatch(pid)}${c.reagentLink(pid, cap(c.name(pid), lang))}</li>`).join('')}${usedRecipes.map(rid => `<li>${c.sprite(rid)}${c.entityLink(rid, cap(c.name(rid), lang))}</li>`).join('')}</ul>` : ''}`;
  return staticPage({ lang, path, title: t.reagentTitle(nm), description, crumbs: [[t.homeCrumb, '/'], [shortHeading(sectionPath, lang), sectionPath], [nm, path]], body, appHref: spa(sectionPath, lang, { view: 'chemistry', reagent: id }) });
};

// ---------------------------------------------------------------------------
// Section pages: the app shell with crawlable content that the app replaces.

const isMedical = r => r.method === 'microwave' && [r.subtype].flat().includes('MedicalAssembler');

const chemistryList = (c, ids) => `<ul class="seo-list">${ids.map(id => {
  const reaction = c.data.catalog.reactions.find(r => r.products.some(p => p.reagent.id === id));
  return `<li>${c.reagentLink(id, cap(c.name(id), c.lang))}${reaction ? `: ${reaction.reactants.map(v => `${esc(v.reagent.name)} ${c.t.units(v.amount)}`).join(' + ')}` : ''}</li>`;
}).join('')}</ul>`;

const recipeListItem = (c, r) => `<li>${r.solidResult ? c.entityLink(r.solidResult, cap(c.name(r.solidResult), c.lang)) : esc(cap(c.name(r.reagentResult), c.lang))}: ${esc(ingredientSummary(c, r))}</li>`;

const sectionContent = {
  '/': c => {
    const groups = new Map();
    for (const r of c.data.recipes.filter(r => !isMedical(r) && r.solidResult)) {
      const g = c.data.groupNames[r.group] ?? r.group;
      groups.set(g, [...(groups.get(g) ?? []), r]);
    }
    return `<p>${esc(c.t.staticIntro['/'])}</p>` + [...groups].sort(([a], [b]) => a.localeCompare(b, c.lang)).map(([g, rs]) => `<section><h2>${esc(g)}</h2><ul class="seo-list">${rs.map(r => recipeListItem(c, r)).join('')}</ul></section>`).join('');
  },
  '/drinks': c => chemistryList(c, c.data.catalog.drinks),
  '/medicine': c => chemistryList(c, c.data.catalog.reagents.map(r => r.id)) + `<h2>${esc(c.t.medicalAssembler)}</h2><ul class="seo-list">${c.data.recipes.filter(isMedical).map(r => recipeListItem(c, r)).join('')}</ul>`,
  '/botany': c => `<p>${esc(c.t.plantNote)}</p>` + c.data.catalog.plants.map(p => `<article><h2><a href="${esc(spa('/botany', c.lang, { plant: p.id }))}">${esc(cap(p.name, c.lang))}</a></h2><p>${esc(c.t.plantProducts)}: ${p.products.map(v => c.entityLink(v.id, v.name)).join(', ') || c.t.none}. ${esc(c.t.seeds)}: ${esc(p.seed?.name ?? c.t.noSeeds)}.</p><p>${esc(c.t.harvestLine(c.t.harvest[p.harvest] ?? p.harvest, p.tool))}</p><p>${esc(c.t.plantStats(p))}</p><p>${esc(c.t.mutations)}: ${p.mutations.map(v => `<a href="${esc(spa('/botany', c.lang, { plant: v.id }))}">${esc(v.name)}</a>`).join(', ') || c.t.none}.</p><p>${esc(c.t.chemicals)}: ${p.chemicals.map(v => `${c.reagentLink(v.reagent.id, v.reagent.name)} ≈ ${c.t.units(v.amount)}`).join(', ') || c.t.none}.</p></article>`).join('') + `<h2>${esc(c.t.botanicalChem)}</h2>` + chemistryList(c, c.data.catalog.botanical),
  '/combinations': c => Object.entries(c.data.foodSequenceStartPoints).map(([key, ids]) => `<article><h2>${ids.map(id => c.entityLink(id, cap(c.name(id), c.lang))).join(', ')}</h2><p>${esc(c.t.combinationIngredients)}: ${(c.data.foodSequenceElements[key] ?? []).map(id => esc(c.name(id))).join(', ')}</p></article>`).join(''),
  '/production': c => (c.data.catalog.manufacturing ?? []).map(r => `<article><h2>${r.entityResult ? c.entityLink(r.result.id, r.result.name) : esc(r.result.name)}</h2><p>${r.materials.map(m => `${esc(m.material.name)}: ${m.amount}`).join(', ')}</p><p>${r.machines.map(m => `${esc(m.machine.name)} (${esc(m.access)})`).join(', ')}</p>${r.entityResult ? '' : (r.reagentResults ?? []).map(p => c.reagentLink(p.reagent.id, p.reagent.name)).join(', ')}</article>`).join(''),
  '/cyborgs': c => {
    const borgs = c.data.catalog.borgs ?? { chassis: [], modules: [] };
    const moduleName = id => esc(borgs.modules.find(m => m.id === id)?.name ?? id);
    return borgs.chassis.map(ch => `<article><h2><a href="${esc(spa('/cyborgs', c.lang, { chassis: ch.id }))}">${esc(ch.name)}</a></h2><p>${esc(ch.description)}</p>${ch.slots != null ? `<p>${esc(c.t.slots(ch.slots))}</p>` : ''}<p>${esc(c.t.builtIn)}: ${ch.defaultModules.map(moduleName).join(', ') || c.t.none}.</p><p>${esc(c.t.modules)}: ${borgs.modules.filter(m => m.tags.some(tag => ch.whitelist.includes(tag))).map(m => moduleName(m.id)).join(', ')}.</p></article>`).join('')
      + borgs.modules.map(m => `<article><h3><a href="${esc(spa('/cyborgs', c.lang, { module: m.id }))}">${esc(m.name)}</a></h3><p>${esc(m.description)}</p>${m.items.length ? `<p>${esc(c.t.gives)}: ${m.items.map(i => esc(i.name)).join(', ')}.</p>` : ''}</article>`).join('');
  },
};
for (const section of ['creatures', 'items', 'crafting', 'laws', 'gases']) {
  sectionContent['/' + section] = c => (c.data.catalog.encyclopedia?.[section] ?? []).map(row => `<article><h2><a href="${esc(spa('/' + section, c.lang, { id: row.id }))}">${esc(row.name)}</a></h2><p>${esc(row.description ?? '')}</p>${row.laws ? '<ol>' + row.laws.map(l => `<li>${esc(l.text)}</li>`).join('') + '</ol>' : ''}${row.steps ? '<ol>' + row.steps.map(s => `<li>${esc(s.name)}${s.amount !== null ? ' × ' + s.amount : ''}${s.seconds !== null ? ' · ' + c.t.seconds(s.seconds) : ''}</li>`).join('') + '</ol>' : ''}</article>`).join('')
    + (section === 'gases' ? c.data.catalog.encyclopedia.gasReactions.map(r => `<article><h2>${esc(r.name)}</h2><p>${esc(r.explanation)}</p><p>${r.requirements.map(v => `${esc(v.gas.name)} ≥ ${v.amount} mol`).join('; ')}</p><p>${r.minTemp ?? '—'} … ${r.maxTemp ?? '∞'} K</p></article>`).join('') : '');
}

const sectionPage = (lang, path) => {
  const c = contexts[lang];
  const page = config.pages[path][lang];
  const schema = {'@context':'https://schema.org', '@graph':[
    websiteNode(lang),
    {'@type':'CollectionPage', '@id':abs(path, lang) + '#webpage', url:abs(path, lang), name:page.title, description:page.description, inLanguage:lang, isPartOf:{'@id':abs('/', lang) + '#website'}, about:{'@type':'VideoGame', name:'Space Station 14'}, dateModified:lastmod, ...(path !== '/' ? {breadcrumb:{'@id':abs(path, lang) + '#breadcrumbs'}} : {})},
    ...(path !== '/' ? [breadcrumbNode(lang, path, [[L[lang].homeCrumb, '/'], [shortHeading(path, lang), path]])] : []),
  ]};
  return template.replace(/<html lang="[^"]*"/, `<html lang="${lang}"`)
    .replace(/<script type="application\/json" id="fork-index">[\s\S]*?<\/script>/, () => `<script type="application/json" id="fork-index">${json(index)}</script>`)
    .replace(/<!-- SEO:START -->[\s\S]*?<!-- SEO:END -->/, () => `<!-- SEO:START -->\n${metaHead({ lang, path, title: page.title, description: page.description, schema })}\n<!-- SEO:END -->`)
    .replace(/<div class="app-root" id="app-root">[\s\S]*?<\/div><!-- APP:END -->/, () => `<div class="app-root" id="app-root">${sectionNav(lang)}<main><h1>${esc(page.heading)}</h1><p>${esc(page.description)}</p>${sectionContent[path](c)}</main></div><!-- APP:END -->`);
};

// ---------------------------------------------------------------------------
// Write everything

const write = (file, content) => {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
};
const fileFor = (path, lang) => resolve(publicDir, local(path, lang).slice(1), 'index.html');

// Generated directories are rebuilt from scratch so removed items disappear.
for (const dir of ['recipes', 'reagents', ...Langs.filter(l => l !== RootLang)]) {
  rmSync(resolve(publicDir, dir), { recursive: true, force: true });
}

const urls = [];
for (const path of Object.keys(config.pages)) {
  for (const lang of Langs) write(fileFor(path, lang), sectionPage(lang, path));
  urls.push(path);
}
for (const id of recipeResults) {
  for (const lang of Langs) write(fileFor(recipePath(id), lang), recipePage(lang, id));
  urls.push(recipePath(id));
}
for (const id of reagentIds) {
  for (const lang of Langs) write(fileFor(reagentPath(id), lang), reagentPage(lang, id));
  urls.push(reagentPath(id));
}

write(resolve(publicDir, 'pages.css'), `:root{color-scheme:dark;--bg:#1a1a1a;--bg1:#282828;--bg2:#393939;--fg:#fff;--sub:#ffffffaa;--link:hsl(215 100% 80%);--accent:#72b98b}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
a{color:var(--link)}a:hover{color:hsl(215 100% 90%)}
.top{display:flex;justify-content:space-between;align-items:center;gap:16px;padding:12px 16px;background:var(--bg1)}
.brand{font-weight:700;color:var(--fg);text-decoration:none;border-left:4px solid var(--accent);padding-left:10px}
.sections{display:flex;flex-wrap:wrap;gap:6px 14px;padding:10px 16px;background:var(--bg1);border-top:1px solid var(--bg2);font-size:14px}
.sections a{text-decoration:none}
main{max-width:860px;margin:0 auto;padding:16px}
.crumbs{font-size:14px;color:var(--sub);margin-bottom:12px}
.hero{display:flex;gap:16px;align-items:center}.hero h1{margin:0 0 4px;font-size:1.8rem;line-height:1.2}
.lead{margin:0;color:var(--sub);font-style:italic}
.facts{list-style:none;padding:0;display:flex;flex-wrap:wrap;gap:8px;margin:16px 0}
.facts li{background:var(--bg1);border-radius:5px;padding:4px 10px;font-size:14px}
h2{margin-top:28px;border-bottom:1px solid var(--bg2);padding-bottom:4px}
.recipe{background:var(--bg1);border-radius:7px;padding:4px 16px 8px;margin:12px 0}.recipe h3{margin:12px 0 8px;font-size:1.05rem}
.items{list-style:none;padding:0;margin:0 0 8px}.items li{display:flex;align-items:center;gap:8px;min-height:36px}
.cols{columns:2 260px}.cols li{break-inside:avoid}
.steps{padding-left:22px}.steps li{margin:4px 0}
.sp{display:inline-block;flex:none;background-repeat:no-repeat;image-rendering:pixelated}
.sw{display:inline-block;flex:none;width:16px;height:16px;border-radius:50%;border:1px solid #ffffff55}.sw.big{width:48px;height:48px}
.btn{display:inline-block;margin-top:20px;padding:8px 14px;border-radius:5px;background:var(--bg2);color:var(--fg);text-decoration:none}
footer{max-width:860px;margin:24px auto;padding:0 16px;color:var(--sub);font-size:14px}
`);

const sitemapLinks = path => [...Langs, 'x-default'].map(l => `<xhtml:link rel="alternate" hreflang="${l}" href="${abs(path, l === 'x-default' ? RootLang : l)}"/>`).join('');
const sitemapUrl = path => Langs.map(lang => `<url><loc>${abs(path, lang)}</loc><lastmod>${lastmod}</lastmod>${sitemapLinks(path)}</url>`).join('\n');
write(resolve(publicDir, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.map(sitemapUrl).join('\n')}\n</urlset>\n`);
write(resolve(publicDir, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${config.origin}/sitemap.xml\n`);
// App-only routes have no static page of their own; keep them out of the index.
write(resolve(publicDir, '_headers'), Langs.flatMap(lang => ['/menu', '/menu/*', '/migrate', '/reference'].map(p => `${prefix(lang)}${p}\n  X-Robots-Tag: noindex, follow\n`)).join(''));

await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><rect width="1200" height="630" fill="#1a1a1a"/><rect x="70" y="70" width="8" height="490" fill="#72b98b"/><g font-family="sans-serif" fill="white"><text x="115" y="155" font-size="28" fill="#72b98b">LUST STATION + WIZDEN / SPACE STATION 14</text><text x="110" y="290" font-size="94" font-weight="bold">Рецепты SS14</text><text x="115" y="385" font-size="48">Игровой справочник</text><text x="115" y="470" font-size="25" fill="#dddddd">Еда · Напитки · Медицина · Химия · Ботаника · Производство</text><text x="115" y="545" font-size="24" fill="#aaaaaa">${new URL(config.origin).hostname}</text></g></svg>`)).png().toFile(resolve(publicDir, config.image.slice(1)));
console.log(`SEO: ${Object.keys(config.pages).length} sections, ${recipeResults.length} recipes, ${reagentIds.length} reagents × ${Langs.length} languages; ${urls.length * Langs.length} sitemap URLs`);

// ---------------------------------------------------------------------------
// Discovery documents from the published index, so hashed data links always
// point at the same snapshots as the application.

const href = path => config.origin + path;
const entries = index.flatMap(build => Object.entries(build.hashes).map(([language, hash]) => {
  const name = build.name[language] ?? Object.values(build.name)[0];
  return {
    identifier: `urn:air:${new URL(config.origin).hostname}:catalog:${build.id}:${language}`,
    displayName: `SS14 ${name} game catalog (${language})`,
    description: 'Read-only game data: cooking and drink recipes, medicine effects and synthesis, all chemistry, plants, mutations, harvests, manufacturing and vending. This is a JSON dataset, not a callable agent or medical advice.',
    type: 'application/json',
    url: href(`/data/data_${build.id}.${language}.${hash}.json`),
    representativeQueries: [
      `What ingredients make a recipe in SS14 ${name}?`,
      `Which plants and mutations are available in SS14 ${name}?`,
      `How are medicines synthesized in SS14 ${name}?`,
    ],
  };
}));
write(resolve(publicDir, '.well-known/ard.json'), JSON.stringify({ entries }, null, 2) + '\n');
write(resolve(publicDir, 'llms.txt'), `# SS14 Reference — Lust Station and WizDen

> A reference for Space Station 14 game recipes, medicine effects, chemistry, botany, production and vending, with separate Lust Station and WizDen catalogs.

Lust Station is the default build. Select WizDen with ?fork=wizden. Russian pages are at the site root, English pages under /en/. Official WizDen game names are English. These are game mechanics, not real-world cooking or medical instructions.

Every recipe result has a static page at /recipes/<slug>/ and every reagent at /reagents/<slug>/ (English: /en/recipes/<slug>/, /en/reagents/<slug>/); the sitemap lists them all.

The JSON datasets contain recipes, entities, reagents and a department catalog. Plant growth times are game cycles, not seconds. Plant stats describe base prototypes before mutation or crossbreeding. Never mix data from different builds. Use the index to discover current data URLs and source commits; filenames change when data changes.

## Sections

- [Cooking](${abs('/', 'en')}): Ingredients and preparation recipes.
- [Drinks](${abs('/drinks', 'en')}): Cocktails, ratios, mixing requirements and ingredient sources.
- [Medicine](${abs('/medicine', 'en')}): Medicine effects, healing amounts per metabolism cycle, overdose conditions, narcotics and all other chemical recipes.
- [Production and vending machines](${abs('/production', 'en')}): Materials, machines, unlocks, hacked recipes and item sources.
- [Cyborg modules](${abs('/cyborgs', 'en')}): Module tree by chassis type: built-in modules, exosuit fabricator recipes, research tiers and antagonist chassis.
- [Botany](${abs('/botany', 'en')}): Plants, species mutations, produce and harvest methods.
- [WizDen](${href('/en/?fork=wizden')}): Original Wizard's Den build.

## Machine-readable data

- [Build index](${href('/data/index.json')}): Current build IDs, languages, data hashes and source commits.
${entries.map(entry => `- [${entry.displayName}](${entry.url}): Complete generated catalog for this build and language.`).join('\n')}
- [ARD manifest](${href('/.well-known/ard.json')}): Discovery metadata for the JSON datasets.

## Optional

- [Sitemap](${href('/sitemap.xml')}): Every indexable page in both languages.
- [Lust Station source](https://github.com/makura-games/lust-station): Game source repository.
- [WizDen source](https://github.com/space-wizards/space-station-14): Game source repository.
`);
console.log(`Discovery: llms.txt and ARD manifest with ${entries.length} data resources`);
