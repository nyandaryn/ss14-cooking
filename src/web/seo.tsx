import { useEffect } from 'react';
import { useLocation } from 'react-router';
import config from '../seo.json';
import { Lang, Languages, RootLang, useLang } from './i18n';

type SeoPath = keyof typeof config.pages;

/** Public address of a section page in `lang`; must match generate-seo.mjs. */
const pageUrl = (path: string, lang: Lang): string =>
  config.origin + (lang === RootLang ? '' : `/${lang}`) + (path === '/' ? '/' : `${path}/`);

const Fallback: Record<Lang, { title: string; description: string }> = {
  ru: {
    title: 'Справочник SS14 — личные инструменты',
    description: 'Планировщик меню и перенос настроек справочника SS14.',
  },
  en: {
    title: 'SS14 Reference — personal tools',
    description: 'Menu planner and settings transfer for the SS14 reference.',
  },
};

/** Keep route metadata correct after client-side navigation as well as direct loads. */
export const Seo = () => {
  const { pathname } = useLocation();
  const { lang } = useLang();
  useEffect(() => {
    const path = pathname.replace(/\/$/, '') || '/';
    const page = config.pages[path as SeoPath]?.[lang];
    const canonical = page ? pageUrl(path, lang) : pageUrl('/', lang);
    const title = page?.title ?? Fallback[lang].title;
    const description = page?.description ?? Fallback[lang].description;
    const siteName = config.siteName[lang];
    document.title = title;
    const meta = (attribute: 'name' | 'property', key: string, value: string) => {
      let element = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${key}"]`);
      if (!element) {
        element = document.createElement('meta');
        element.setAttribute(attribute, key);
        document.head.append(element);
      }
      element.content = value;
    };
    meta('name', 'description', description);
    meta('name', 'robots', page ? 'index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1' : 'noindex,follow');
    meta('property', 'og:site_name', siteName);
    meta('property', 'og:title', title);
    meta('property', 'og:description', description);
    meta('property', 'og:url', canonical);
    meta('property', 'og:locale', lang === 'ru' ? 'ru_RU' : 'en_US');
    meta('name', 'twitter:title', title);
    meta('name', 'twitter:description', description);
    let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) {
      link = document.createElement('link');
      link.rel = 'canonical';
      document.head.append(link);
    }
    link.href = canonical;
    // Language alternates exist only for indexable sections.
    for (const old of document.head.querySelectorAll('link[rel="alternate"][hreflang]')) {
      old.remove();
    }
    if (page) {
      for (const [hreflang, target] of [
        ...Languages.map(l => [l, l] as const),
        ['x-default', RootLang] as const,
      ]) {
        const alternate = document.createElement('link');
        alternate.rel = 'alternate';
        alternate.hreflang = hreflang;
        alternate.href = pageUrl(path, target);
        document.head.append(alternate);
      }
    }
    let schema = document.getElementById('seo-schema');
    if (!schema) {
      schema = document.createElement('script');
      schema.setAttribute('type', 'application/ld+json');
      schema.id = 'seo-schema';
      document.head.append(schema);
    }
    const website = pageUrl('/', lang);
    schema.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@graph': [
        { '@type': 'WebSite', '@id': website + '#website', url: website, name: siteName, inLanguage: lang },
        ...(page ? [{ '@type': 'CollectionPage', '@id': canonical + '#webpage', url: canonical, name: title, description, inLanguage: lang, isPartOf: { '@id': website + '#website' }, about: { '@type': 'VideoGame', name: 'Space Station 14' } }] : []),
      ],
    });
  }, [pathname, lang]);
  return null;
};
