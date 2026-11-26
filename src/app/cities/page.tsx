import type { Metadata } from 'next';
import Link from 'next/link';
import { cities, compactNumber, displayName } from '@/lib/data';
import { SITE_NAME } from '@/constants';

export const metadata: Metadata = {
  title: 'All cities',
  description:
    'Browse every city in the handbook: species lists, seasonal guides and the best parks to visit.',
  alternates: { canonical: '/cities/' },
  openGraph: {
    title: `All cities · ${SITE_NAME}`,
    description:
      'Species lists, seasonal guides and the best parks to visit.',
  },
};

export default function CitiesPage() {
  return (
    <>
      <section className="wrap pb-10 pt-14">
        <p className="eyebrow">The handbook</p>
        <h1 className="mt-3 max-w-3xl font-display text-[42px] leading-[1.05] tracking-tight sm:text-5xl">
          Pick the city you’re standing in.
        </h1>
        <p className="mt-5 max-w-2xl text-lg leading-8 text-muted">
          Each guide is built from local observation records, so the species list
          reflects what is actually recorded around you — not a continent-sized
          field guide.
        </p>
      </section>

      <section className="wrap pb-20">
        <div className="grid gap-8">
          {cities.map((city) => {
            const cover = city.species[0];
            return (
              <Link
                key={city.slug}
                href={`/${city.slug}/`}
                className="group grid overflow-hidden rounded-[26px] border border-line bg-white/60 transition hover:border-forest/40 hover:shadow-[0_24px_60px_-40px_rgba(20,61,47,0.5)] md:grid-cols-[0.9fr_1.1fr]"
              >
                <div className="aspect-[16/10] overflow-hidden bg-sand md:aspect-auto">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={cover.photo.url}
                    alt={`${displayName(cover.commonName)} in ${city.name}`}
                    width={800}
                    height={560}
                    loading="lazy"
                    className="h-full w-full object-cover transition duration-700 group-hover:scale-[1.03]"
                  />
                </div>

                <div className="flex flex-col justify-center p-7 sm:p-10">
                  <p className="eyebrow">{city.country}</p>
                  <h2 className="mt-2 font-display text-3xl tracking-tight">{city.name}</h2>
                  <p className="mt-4 max-w-lg text-sm leading-7 text-muted">{city.intro}</p>

                  <dl className="mt-6 flex flex-wrap gap-x-8 gap-y-3 border-t border-line pt-5 text-sm">
                    <div>
                      <dt className="eyebrow">Species</dt>
                      <dd className="mt-0.5 font-display text-xl">{city.stats.species}</dd>
                    </div>
                    <div>
                      <dt className="eyebrow">Records</dt>
                      <dd className="mt-0.5 font-display text-xl">
                        {compactNumber(city.stats.records)}
                      </dd>
                    </div>
                    <div>
                      <dt className="eyebrow">Parks</dt>
                      <dd className="mt-0.5 font-display text-xl">{city.stats.parks}</dd>
                    </div>
                    <div>
                      <dt className="eyebrow">Best months</dt>
                      <dd className="mt-0.5 text-sm">
                        {city.bestMonths.map((item) => item.slice(0, 3)).join(' · ')}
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
