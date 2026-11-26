import Link from 'next/link';
import type { City, SpeciesGroup } from '@/lib/types';
import { currentMonth, displayName, GROUPS, groupSlug, MONTHS } from '@/lib/data';
import {
  cityName,
  fmt,
  getDict,
  groupLabel,
  localePath,
  monthName,
  monthShort,
  speciesName,
  type Locale,
} from '@/lib/i18n';
import { SpeciesCard } from './SpeciesCard';
import { SpeciesImage } from './SpeciesImage';
import { BreadcrumbJsonLd } from './BreadcrumbJsonLd';

interface Props {
  city: City;
  group: SpeciesGroup;
  locale: Locale;
}

export function GroupView({ city, group, locale }: Props) {
  const dict = getDict(locale);
  const slug = groupSlug(group);
  const month = currentMonth();
  const monthIndex = MONTHS.findIndex((item) => item.slug === month.slug);
  const label = groupLabel(group, locale);
  const name = cityName(city, locale);
  const monthText = monthName(month.slug, locale);
  const path = localePath(locale, `/${city.slug}/${slug}/`);

  const groupSpecies = city.species
    .filter((species) => species.group === group)
    .sort((a, b) => b.records - a.records);

  if (!groupSpecies.length) {
    return (
      <section className="wrap pb-20 pt-14">
        <p className="eyebrow">{name}</p>
        <h1 className="mt-3 font-display text-4xl">
          {fmt(dict.group.noneTitle, { group: label })}
        </h1>
        <p className="mt-4 max-w-xl text-muted">
          {fmt(dict.group.noneBody, { city: name })}
        </p>
        <Link href={localePath(locale, `/${city.slug}/`)} className="btn mt-8">
          {fmt(dict.group.backTo, { city: name })}
        </Link>
      </section>
    );
  }

  const inSeason = [...groupSpecies]
    .filter((species) => species.seasonality[monthIndex] > 0)
    .sort((a, b) => b.seasonality[monthIndex] - a.seasonality[monthIndex])
    .slice(0, 6);

  const monthTotals = MONTHS.map((_, index) =>
    groupSpecies.reduce((sum, species) => sum + species.seasonality[index], 0)
  );
  const bestMonths = MONTHS.map((_, index) => index)
    .sort((a, b) => monthTotals[b] - monthTotals[a])
    .slice(0, 3)
    .map((index) => monthShort(MONTHS[index].slug, locale));

  const heroPhotos = groupSpecies.slice(0, 2);
  const otherGroups = GROUPS.filter((item) => item !== group)
    .map((item) => ({
      group: item,
      slug: groupSlug(item),
      count: city.species.filter((species) => species.group === item).length,
    }))
    .filter((item) => item.count > 0);

  return (
    <>
      <BreadcrumbJsonLd
        items={[
          { name: dict.common.home, path: localePath(locale, '/') },
          { name: dict.common.cities, path: localePath(locale, '/cities/') },
          { name, path: localePath(locale, `/${city.slug}/`) },
          { name: label, path },
        ]}
      />
      <div className="wrap pt-6 text-sm text-muted">
        <Link href={localePath(locale, '/cities/')} className="hover:text-forest">
          {dict.common.cities}
        </Link>
        <span className="mx-2 text-line">/</span>
        <Link href={localePath(locale, `/${city.slug}/`)} className="hover:text-forest">
          {name}
        </Link>
        <span className="mx-2 text-line">/</span>
        <span>{label}</span>
      </div>

      <section className="wrap grid items-center gap-10 pb-14 pt-8 lg:grid-cols-[1.1fr_0.9fr]">
        <div>
          <p className="eyebrow">
            {fmt(dict.group.eyebrow, { city: name, count: groupSpecies.length })}
          </p>
          <h1 className="mt-3 font-display text-[42px] leading-[1.03] tracking-tight sm:text-6xl">
            {fmt(dict.group.title, { group: label, city: name })}
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-8 text-muted">{dict.group.intro}</p>

          <dl className="mt-8 grid grid-cols-3 gap-4 border-t border-line pt-5">
            <div>
              <dt className="eyebrow">{dict.common.species}</dt>
              <dd className="mt-1 font-display text-2xl">{groupSpecies.length}</dd>
            </div>
            <div>
              <dt className="eyebrow">{fmt(dict.group.inMonth, { month: monthText })}</dt>
              <dd className="mt-1 font-display text-2xl">{inSeason.length}</dd>
            </div>
            <div>
              <dt className="eyebrow">{dict.common.bestMonths}</dt>
              <dd className="mt-1 text-sm leading-6">{bestMonths.join(' · ')}</dd>
            </div>
          </dl>

          <div className="mt-8 flex flex-wrap gap-3">
            <Link href={localePath(locale, `/${city.slug}/${month.slug}/`)} className="btn">
              {fmt(dict.group.monthInCity, { month: monthText, city: name })}
            </Link>
            <Link href={localePath(locale, `/${city.slug}/`)} className="btn-quiet">
              {dict.group.fullCityGuide}
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          {heroPhotos.map((species, index) => (
            <figure
              key={species.slug}
              className={`overflow-hidden rounded-[22px] bg-sand ${index % 2 === 1 ? 'mt-10' : ''}`}
            >
              <SpeciesImage
                src={species.photo.url}
                alt={`${speciesName(species, locale)} — ${name}`}
                width={640}
                height={760}
                priority={index === 0}
                className="aspect-[4/5] w-full object-cover"
              />
              <figcaption className="px-3 py-2 font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
                {speciesName(species, locale)}
              </figcaption>
            </figure>
          ))}
        </div>
      </section>

      <section className="border-y border-line bg-sand/40 py-12">
        <div className="wrap">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="eyebrow">{dict.common.inSeason}</p>
              <h2 className="mt-2 font-display text-3xl tracking-tight">
                {fmt(dict.group.seasonTitle, { group: label, month: monthText })}
              </h2>
            </div>
            <p className="max-w-md text-sm text-muted">{dict.group.ranked}</p>
          </div>

          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {inSeason.map((species) => (
              <SpeciesCard key={species.slug} citySlug={city.slug} species={species} locale={locale} />
            ))}
          </div>

          {inSeason.length === 0 && (
            <p className="mt-6 text-sm text-muted">{dict.group.quiet}</p>
          )}
        </div>
      </section>

      <section className="wrap py-14">
        <div className="flex flex-wrap items-end justify-between gap-3 border-t border-line pt-6">
          <div>
            <p className="eyebrow">{dict.group.fullList}</p>
            <h2 className="mt-2 font-display text-3xl tracking-tight">
              {fmt(dict.group.allInCity, { group: label, city: name })}
            </h2>
          </div>
          <span className="eyebrow">{fmt(dict.group.eyebrow, { city: name, count: groupSpecies.length })}</span>
        </div>

        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {groupSpecies.map((species) => (
            <SpeciesCard key={species.slug} citySlug={city.slug} species={species} locale={locale} />
          ))}
        </div>
      </section>

      <section className="wrap pb-20">
        <div className="border-t border-line pt-6">
          <p className="eyebrow">{dict.group.otherGroups}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {otherGroups.map((item) => (
              <Link
                key={item.group}
                href={localePath(locale, `/${city.slug}/${item.slug}/`)}
                className="rounded-full border border-line px-4 py-2 text-sm text-muted transition hover:border-forest hover:text-forest"
              >
                {groupLabel(item.group, locale)} <span className="ml-1 text-muted/70">{item.count}</span>
              </Link>
            ))}
          </div>

          <p className="mt-6 text-sm text-muted">
            {fmt(dict.group.currentMonthNote, {
              month: monthText,
              count: groupSpecies.length,
              city: name,
            })}
          </p>
        </div>
      </section>
    </>
  );
}
