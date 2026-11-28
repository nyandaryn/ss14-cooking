/** Site languages. The first one is the fallback. */
export const Languages = ['en', 'ru'] as const;

export type Lang = typeof Languages[number];

export const DefaultLang: Lang = 'en';

/** BCP 47 locale for each language: used for collation, dates, numbers. */
export const LangLocales: Readonly<Record<Lang, string>> = {
  en: 'en-US',
  ru: 'ru-RU',
};

/** Language names, always written in that language. */
export const LangNames: Readonly<Record<Lang, string>> = {
  en: 'English',
  ru: 'Русский',
};

/** Short labels for the language switcher. */
export const LangShortNames: Readonly<Record<Lang, string>> = {
  en: 'EN',
  ru: 'RU',
};

export const isLang = (value: unknown): value is Lang =>
  typeof value === 'string' && (Languages as readonly string[]).includes(value);

/**
 * The language whose pages live at the site root. Every other language has its
 * own path prefix (`/en`), so search engines see one language per address.
 */
export const RootLang: Lang = 'ru';

// Copied into a variable: the build only substitutes a bare `BASE_PATH`,
// not `BASE_PATH.length`.
const basePath: string = BASE_PATH;

const langPrefix = (lang: Lang): string =>
  lang === RootLang ? '' : `/${lang}`;

/** Router basename for pages in `lang`. */
export const langBasename = (lang: Lang): string =>
  basePath + langPrefix(lang);

/** The language of a page address: its path prefix, or the root language. */
export const pathLang = (pathname: string): Lang => {
  const rest = pathname.startsWith(basePath)
    ? pathname.slice(basePath.length)
    : pathname;
  for (const lang of Languages) {
    const prefix = langPrefix(lang);
    if (prefix && (rest === prefix || rest.startsWith(`${prefix}/`))) {
      return lang;
    }
  }
  return RootLang;
};

/** The same page as `location`, in `lang`. Keeps the query and the hash. */
export const langHref = (
  lang: Lang,
  location: { pathname: string; search: string; hash: string }
): string => {
  const current = langBasename(pathLang(location.pathname));
  const rest = location.pathname.startsWith(current)
    ? location.pathname.slice(current.length)
    : location.pathname;
  const path = rest.startsWith('/') ? rest : `/${rest}`;
  return langBasename(lang) + path + location.search + location.hash;
};

/** Picks a language from the browser's preferences. */
export const detectLang = (): Lang => {
  const preferred = typeof navigator !== 'undefined'
    ? navigator.languages ?? [navigator.language]
    : [];
  for (const tag of preferred) {
    const base = tag?.toLowerCase().split('-')[0];
    if (isLang(base)) {
      return base;
    }
    // People who read Russian mostly have one of these set.
    if (base === 'uk' || base === 'be' || base === 'kk') {
      return 'ru';
    }
  }
  return DefaultLang;
};

/**
 * Picks the value for `lang` from a per-language record (as found in the fork
 * index), falling back to English and then to any available value.
 */
export const pickLocalized = (
  values: Readonly<Record<string, string>> | string,
  lang: Lang
): string => {
  if (typeof values === 'string') {
    return values;
  }
  return values[lang] ?? values[DefaultLang] ?? Object.values(values)[0] ?? '';
};
