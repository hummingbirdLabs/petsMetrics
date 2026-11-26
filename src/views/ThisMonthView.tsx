import Link from 'next/link';
import { cities, currentMonth } from '@/lib/data';
import {
  cityName,
  countryName,
  fmt,
  getDict,
  localePath,
  monthName,
  type Locale,
} from '@/lib/i18n';
import { SpeciesCard } from '@/components/site/SpeciesCard';

export function ThisMonthView({ locale }: { locale: Locale }) {
  const dict = getDict(locale);
  const month = currentMonth();
  const monthText = monthName(month.slug, locale);

  return (
    <>
      <section className="wrap pb-10 pt-14">
        <p className="eyebrow">{dict.thisMonth.eyebrow}</p>
        <h1 className="mt-3 max-w-3xl font-display text-[42px] leading-[1.05] tracking-tight sm:text-5xl">
          {fmt(dict.thisMonth.title, { month: monthText })}
        </h1>
        <p className="mt-5 max-w-2xl text-lg leading-8 text-muted">
          {fmt(dict.thisMonth.body, { month: monthText })}
        </p>
      </section>

      {cities.map((city) => {
        const guide = city.months.find((item) => item.slug === month.slug);
        const species = (guide?.topSpecies || [])
          .map((slug) => city.species.find((item) => item.slug === slug))
          .filter((item): item is NonNullable<typeof item> => Boolean(item))
          .slice(0, 3);
        const name = cityName(city, locale);

        return (
          <section key={city.slug} className="border-t border-line py-12">
            <div className="wrap">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="eyebrow">{countryName(city.country, locale)}</p>
                  <h2 className="mt-1 font-display text-3xl tracking-tight">
                    {name} · {monthText}
                  </h2>
                </div>
                <Link href={localePath(locale, `/${city.slug}/${month.slug}/`)} className="btn-quiet">
                  {dict.thisMonth.fullGuide}
                </Link>
              </div>

              <div className="mt-7 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {species.map((item) => (
                  <SpeciesCard key={item.slug} citySlug={city.slug} species={item} locale={locale} />
                ))}
              </div>
            </div>
          </section>
        );
      })}

      <section className="wrap py-14">
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line pt-6">
          <p className="text-sm text-muted">{dict.thisMonth.footnote}</p>
          <Link href={localePath(locale, '/cities/')} className="text-sm text-forest hover:underline">
            {dict.thisMonth.browse}
          </Link>
        </div>
      </section>
    </>
  );
}
