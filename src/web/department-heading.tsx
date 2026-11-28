import { ReactNode, useEffect, useRef } from 'react';
import { useLocation } from 'react-router';
import config from '../seo.json';
import { useLang } from './i18n';

type SeoPath = keyof typeof config.pages;

export const DepartmentHeading = ({ code, title, description }: {
  code: string; title: [string, string]; description: [string, string];
}) => {
  const { lang } = useLang();
  const { pathname } = useLocation();
  const i = lang === 'ru' ? 0 : 1;
  // Indexed sections share their heading with the pre-rendered page, so the
  // page reads the same to search engines before and after the app starts.
  const page = config.pages[(pathname.replace(/\/$/, '') || '/') as SeoPath];
  return <div className='department-heading'>
    <span className='department-kicker'>{code}</span>
    <h1>{page?.[lang].heading ?? title[i]}</h1><p>{description[i]}</p>
  </div>;
};

export const CatalogSelection = ({ id, children }: { id: string; children: ReactNode }) => {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView({ block: 'start' });
    ref.current?.focus({ preventScroll: true });
  }, [id]);
  return <section className='catalog-selected' ref={ref} tabIndex={-1}>{children}</section>;
};
