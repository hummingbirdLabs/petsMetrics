import { getDict, localePath, type Locale } from '@/lib/i18n';
import { SearchClient } from '@/components/site/SearchClient';

export function SearchView({ locale }: { locale: Locale }) {
  const dict = getDict(locale);

  return (
    <section className="wrap max-w-3xl pb-20 pt-14">
      <p className="eyebrow">{dict.search.eyebrow}</p>
      <h1 className="mt-3 font-display text-[42px] leading-[1.05] tracking-tight sm:text-5xl">
        {dict.search.title}
      </h1>
      <p className="mt-5 max-w-2xl text-lg leading-8 text-muted">{dict.search.body}</p>

      <div className="mt-10">
        <SearchClient
          indexUrl={locale === 'zh' ? '/search-index.zh.json' : '/search-index.json'}
          strings={dict.search}
          browse={{
            cities: localePath(locale, '/cities/'),
            season: localePath(locale, '/this-month/'),
            about: localePath(locale, '/about/'),
          }}
        />
      </div>
    </section>
  );
}
