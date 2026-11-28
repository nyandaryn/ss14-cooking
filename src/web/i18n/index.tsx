import {
  ReactElement,
  ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
} from 'react';
import { setCollatorLocale } from '../helpers';
import { useSettings } from '../settings';
import { SettingsKey, useStorage } from '../storage';
import { Lang, LangLocales, isLang, langHref, pathLang } from './lang';
import { AllMessages, Messages } from './messages';

export {
  DefaultLang,
  RootLang,
  detectLang,
  langBasename,
  langHref,
  pathLang,
  Lang,
  LangLocales,
  LangNames,
  LangShortNames,
  Languages,
  isLang,
  pickLocalized,
} from './lang';
export { Messages } from './messages';
export { pluralEn, pluralRu } from './plural';

export interface LangContextValue {
  /** The current site language. */
  readonly lang: Lang;
  /** BCP 47 locale of the current language, e.g. `ru-RU`. */
  readonly locale: string;
  /** Remembers the choice and opens the same page in that language. */
  readonly setLang: (lang: Lang) => void;
  /** True when the visitor has chosen a language (as opposed to the address). */
  readonly langChosen: boolean;
  /** Translated strings for the current language. */
  readonly t: Messages;
}

const LangContext = createContext<LangContextValue>({
  lang: 'en',
  locale: LangLocales.en,
  setLang: () => {},
  langChosen: false,
  t: AllMessages.en,
});

export interface LangProviderProps {
  children: ReactNode;
}

// The address decides the language: search engines index one language per
// URL, and links shared between players open in the language they were in.
// Set the collator before anything renders, so the first sort is correct.
export const initialLang = pathLang(window.location.pathname);
setCollatorLocale(LangLocales[initialLang]);

export const LangProvider = ({ children }: LangProviderProps): ReactElement => {
  const [settings, updateSettings] = useSettings();
  const storage = useStorage<typeof settings>(SettingsKey);

  const lang: Lang = initialLang;
  const locale = LangLocales[lang];
  const langChosen = isLang(settings.language);

  // Must happen during render: children sort with this collator in useMemo.
  setCollatorLocale(locale);

  const setLang = useCallback((next: Lang) => {
    // Written synchronously: the page may be replaced before React re-renders.
    storage.write({ ...settings, language: next });
    updateSettings(draft => {
      draft.language = next;
    });
    if (next !== lang) {
      window.location.assign(langHref(next, window.location));
    }
  }, [settings, storage, updateSettings, lang]);

  const t = AllMessages[lang];

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang, t]);

  const value = useMemo<LangContextValue>(() => ({
    lang,
    locale,
    setLang,
    langChosen,
    t,
  }), [lang, locale, setLang, langChosen, t]);

  return (
    <LangContext.Provider value={value}>
      {children}
    </LangContext.Provider>
  );
};

/** Returns the current language, its locale and a setter. */
export const useLang = (): LangContextValue => useContext(LangContext);

/** Returns the translated strings for the current language. */
export const useT = (): Messages => useContext(LangContext).t;
