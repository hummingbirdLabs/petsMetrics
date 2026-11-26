import Link from 'next/link';
import { cities } from '@/lib/data';
import {
  cityIntro,
  cityName,
  compactNumber,
  countryName,
  getDict,
  localePath,
  monthLabel,
  speciesName,
  type Locale,
} from '@/lib/i18n';

export function CitiesView({ locale }: { locale: Locale }) {
  const dict = getDict(locale);

  return (
    <>
      <section className="wrap pb-10 pt-14">
        <p className="eyebrow">{dict.cities.eyebrow}</p>
        <h1 className="mt-3 max-w-3xl font-display text-[42px] leading-[1.05] tracking-tight sm:text-5xl">
          {dict.cities.title}
        </h1>
        <p className="mt-5 max-w-2xl text-lg leading-8 text-muted">{dict.cities.body}</p>
      </section>

      <section className="wrap pb-20">
        <div className="grid gap-8">
          {cities.map((city) => {
            const cover = city.species[0];
            const name = cityName(city, locale);
            return (
              <Link
                key={city.slug}
                href={localePath(locale, `/${city.slug}/`)}
                className="group grid overflow-hidden rounded-[26px] border border-line bg-white/60 transition hover:border-forest/40 hover:shadow-[0_24px_60px_-40px_rgba(20,61,47,0.5)] md:grid-cols-[0.9fr_1.1fr]"
              >
                <div className="aspect-[16/10] overflow-hidden bg-sand md:aspect-auto">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={cover.photo.url}
                    alt={`${speciesName(cover, locale)} — ${name}`}
                    width={800}
                    height={560}
                    loading="lazy"
                    className="h-full w-full object-cover transition duration-700 group-hover:scale-[1.03]"
                  />
                </div>

                <div className="flex flex-col justify-center p-7 sm:p-10">
                  <p className="eyebrow">{countryName(city.country, locale)}</p>
                  <h2 className="mt-2 font-display text-3xl tracking-tight">{name}</h2>
                  <p className="mt-4 max-w-lg text-sm leading-7 text-muted">
                    {cityIntro(city, locale)}
                  </p>

                  <dl className="mt-6 flex flex-wrap gap-x-8 gap-y-3 border-t border-line pt-5 text-sm">
                    <div>
                      <dt className="eyebrow">{dict.common.species}</dt>
                      <dd className="mt-0.5 font-display text-xl">{city.stats.species}</dd>
                    </div>
                    <div>
                      <dt className="eyebrow">{dict.common.records}</dt>
                      <dd className="mt-0.5 font-display text-xl">
                        {compactNumber(city.stats.records, locale)}
                      </dd>
                    </div>
                    <div>
                      <dt className="eyebrow">{dict.common.parks}</dt>
                      <dd className="mt-0.5 font-display text-xl">{city.stats.parks}</dd>
                    </div>
                    <div>
                      <dt className="eyebrow">{dict.common.bestMonths}</dt>
                      <dd className="mt-0.5 text-sm">
                        {city.bestMonths
                          .map((item) => monthLabel(item, locale))
                          .join(' · ')}
                      </dd>
                    </div>
                  </dl>
                </div>
              </Link>
            );
          })}
        </div>
      </section>
    </>
  );
}
