import { Seo } from './seo';
import { MouseEvent, ReactElement, ReactNode, memo, useMemo } from 'react';
import { Link, Outlet, useLocation, useMatches } from 'react-router';
import { ForkData } from '../types';
import { Dropdown, DropdownOption } from './dropdown';
import { useFork } from './fork-context';
import {
  Lang,
  LangNames,
  LangShortNames,
  Languages,
  Messages,
  detectLang,
  langHref,
  pickLocalized,
  useLang,
} from './i18n';
import { AllMessages } from './i18n/messages';
import { Notice, NoticeList } from './notices';
import { Tooltip } from './tooltip';
import { RouteHandle } from './routes';
import { SettingsButton } from './settings';
import { UrlGenerator, useUrl } from './url';

interface HeaderTab {
  readonly id: string;
  readonly target: (url: UrlGenerator) => string;
  readonly label: (t: Messages) => string;
}

const HeaderTabs: readonly HeaderTab[] = [
  {
    id: 'recipe-list',
    target: url => url.recipes,
    label: t => t.common.tabs.allRecipes,
  },
  { id: 'drinks', target: url => url.drinks, label: t => t.common.tabs.drinks },
  { id: 'medicine', target: url => url.medicine, label: t => t.common.tabs.medicine },
  { id: 'production', target: url => url.production, label: t => t.common.tabs.production },
  { id: 'cyborgs', target: url => url.cyborgs, label: t => t.common.tabs.cyborgs },
  { id: 'creatures', target: url => url.creatures, label: t => t.common.tabs.creatures },
  { id: 'items', target: url => url.items, label: t => t.common.tabs.items },
  { id: 'crafting', target: url => url.crafting, label: t => t.common.tabs.crafting },
  { id: 'laws', target: url => url.laws, label: t => t.common.tabs.laws },
  { id: 'gases', target: url => url.gases, label: t => t.common.tabs.gases },
  { id: 'botany', target: url => url.botany, label: t => t.common.tabs.botany },
  {
    id: 'food-sequence',
    target: url => url.foodSequence,
    label: t => t.common.tabs.combinations,
  },
  {
    id: 'menu-planner',
    target: url => url.menuList,
    label: t => t.common.tabs.menuPlanner,
  },
];

export const Cookbook = (): ReactElement => {
  const { fork, allForks, setFork } = useFork();
  const { t } = useLang();

  const routes = useMatches();
  const url = useUrl();

  return <>
    <Seo/>
    <NoticeList currentFork={fork}/>
    <LanguageSuggestion/>
    <header className='tabs'>
      <nav className='tabs_list' aria-label={t.common.sectionNavigation}>
        {HeaderTabs.map(tab =>
          <Tab
            key={tab.id}
            target={tab.target(url)}
            selected={routes.some(r => (r.handle as RouteHandle)?.name === tab.id)}
          >
            {tab.label(t)}
          </Tab>
        )}
      </nav>
      <div className='tabs_secondary'>
        <ForkSwitcher value={fork} allForks={allForks} onSetFork={setFork}/>
        <LanguageSwitcher/>
        <SettingsButton/>
      </div>
    </header>
    <Outlet/>
  </>;
};

interface TabProps {
  target: string;
  selected: boolean;
  children: ReactNode;
}

const Tab = memo(({
  target,
  selected,
  children,
}: TabProps): ReactElement => {
  return (
    <Link
      to={target}
      className={
        selected
          ? 'btn tabs_tab tabs_tab--current'
          : 'btn tabs_tab'
      }
      aria-current={selected ? 'page' : undefined}
      onClick={handleClickTab}
    >
      {children}
    </Link>
  );
});

const handleClickTab = (e: MouseEvent<HTMLAnchorElement>): void => {
  e.currentTarget.scrollIntoView({
    behavior: 'smooth',
    block: 'nearest',
    inline: 'nearest',
  });
};

interface ForkSwitcherProps {
  value: string;
  allForks: readonly ForkData[];
  onSetFork: (value: string) => void;
}

const ForkSwitcher = memo(({
  value,
  allForks,
  onSetFork,
}: ForkSwitcherProps): ReactElement => {
  const { lang, t } = useLang();
  const options = useMemo<DropdownOption[]>(() => {
    return allForks
      .filter(data => !data.hidden || data.id === value)
      .map(data => ({
        name: pickLocalized(data.name, lang),
        value: data.id,
        description: pickLocalized(data.description, lang),
      }));
  }, [allForks, value, lang]);

  return (
    <Dropdown
      className='tabs_fork'
      value={value}
      prefix={t.common.forkPrefix}
      options={options}
      onChange={onSetFork}
    />
  );
});

// Visitors are never redirected by browser language: crawlers report English,
// and the Russian pages at the root must stay reachable for them. Instead,
// a visitor whose browser prefers the other language gets a hint, once.
const LanguageSuggestion = (): ReactElement | null => {
  const { lang, langChosen, setLang } = useLang();
  useLocation();
  const preferred = useMemo(detectLang, []);
  if (langChosen || preferred === lang) {
    return null;
  }
  const messages = AllMessages[preferred].common.language;
  return (
    <Notice id={`language-${preferred}`}>
      <p lang={preferred}>
        {messages.available}{' '}
        <a
          href={langHref(preferred, window.location)}
          hrefLang={preferred}
          onClick={e => {
            e.preventDefault();
            setLang(preferred);
          }}
        >
          {messages.open}
        </a>
      </p>
    </Notice>
  );
};

const LanguageSwitcher = memo((): ReactElement => {
  const { lang, setLang, t } = useLang();
  // Re-render on navigation, so the links point at the current page.
  useLocation();
  return (
    <div className='tabs_lang' role='group' aria-label={t.common.language.label}>
      {Languages.map(l =>
        <LanguageButton
          key={l}
          lang={l}
          href={langHref(l, window.location)}
          current={l === lang}
          label={t.common.language.switchTo(LangNames[l])}
          onSelect={setLang}
        />
      )}
    </div>
  );
});

interface LanguageButtonProps {
  lang: Lang;
  href: string;
  current: boolean;
  label: string;
  onSelect: (lang: Lang) => void;
}

// A real link, so crawlers find the other language version of every page.
const LanguageButton = memo(({
  lang,
  href,
  current,
  label,
  onSelect,
}: LanguageButtonProps): ReactElement => {
  return (
    <Tooltip text={label} placement='below'>
      <a
        className={current ? 'btn tabs_lang-btn tabs_lang-btn--current' : 'btn tabs_lang-btn'}
        href={href}
        hrefLang={lang}
        lang={lang}
        aria-current={current ? 'page' : undefined}
        aria-label={label}
        onClick={e => {
          e.preventDefault();
          onSelect(lang);
        }}
      >
        {LangShortNames[lang]}
      </a>
    </Tooltip>
  );
});
