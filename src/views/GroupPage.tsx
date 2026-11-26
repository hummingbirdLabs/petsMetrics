import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { SpeciesGroup } from '@/lib/types';
import { getCity } from '@/lib/data';
import {
  cityName,
  groupLabel,
  languageAlternates,
  localePath,
  type Locale,
} from '@/lib/i18n';
import { GroupView } from '@/components/site/GroupView';
import { SITE_NAME } from '@/constants';

const COPY: Record<SpeciesGroup, { slug: string; enTitle: string; enDesc: string; zhTitle: string; zhDesc: string }> = {
  Birds: {
    slug: 'birds',
    enTitle: 'Birds of {city}: species, seasons and where to look',
    enDesc: 'A field guide to {count} birds recorded in {city} — what is in season, where to find them, and how to recognise them.',
    zhTitle: '{city}的鸟类：物种、季节与观察地点',
    zhDesc: '{city}记录到的 {count} 种鸟类指南——当季有哪些、去哪里找、怎么认。',
  },
  Plants: {
    slug: 'plants',
    enTitle: 'Plants of {city}: species, seasons and where to look',
    enDesc: 'A field guide to {count} plants recorded in {city} — what is in season, where to find them, and how to recognise them.',
    zhTitle: '{city}的植物：物种、季节与观察地点',
    zhDesc: '{city}记录到的 {count} 种植物指南——当季有哪些、去哪里找、怎么认。',
  },
  Insects: {
    slug: 'insects',
    enTitle: 'Insects of {city}: species, seasons and where to look',
    enDesc: 'A field guide to {count} insects recorded in {city} — what is in season, where to find them, and how to recognise them.',
    zhTitle: '{city}的昆虫：物种、季节与观察地点',
    zhDesc: '{city}记录到的 {count} 种昆虫指南——当季有哪些、去哪里找、怎么认。',
  },
  Mammals: {
    slug: 'mammals',
    enTitle: 'Mammals of {city}: species, seasons and where to look',
    enDesc: 'A field guide to {count} mammals recorded in {city} — what is in season, where to find them, and how to recognise them.',
    zhTitle: '{city}的哺乳动物：物种、季节与观察地点',
    zhDesc: '{city}记录到的 {count} 种哺乳动物指南——当季有哪些、去哪里找、怎么认。',
  },
  'Other wildlife': {
    slug: 'other-wildlife',
    enTitle: 'Other wildlife of {city}: species, seasons and where to look',
    enDesc: 'A field guide to {count} other wildlife records in {city} — what is in season, where to find them, and how to recognise them.',
    zhTitle: '{city}的其他野生动物：物种、季节与观察地点',
    zhDesc: '{city}记录到的 {count} 种其他野生动物指南——当季有哪些、去哪里找、怎么认。',
  },
};

export function groupMetadata(citySlug: string, group: SpeciesGroup, locale: Locale): Metadata {
  const city = getCity(citySlug);
  if (!city) return {};
  const copy = COPY[group];
  const count = city.species.filter((species) => species.group === group).length;
  const name = cityName(city, locale);
  const label = groupLabel(group, locale);
  const title = (locale === 'zh' ? copy.zhTitle : copy.enTitle)
    .replace('{city}', name)
    .replace('{count}', String(count));
  const description = (locale === 'zh' ? copy.zhDesc : copy.enDesc)
    .replace('{city}', name)
    .replace('{count}', String(count));
  const path = `/${city.slug}/${copy.slug}/`;

  return {
    title,
    description,
    alternates: { canonical: localePath(locale, path), languages: languageAlternates(path) },
    openGraph: {
      title: `${title} · ${locale === 'zh' ? '城市自然图鉴' : SITE_NAME}`,
      description,
      url: localePath(locale, path),
    },
    ...(count === 0 ? { robots: { index: false, follow: true } } : {}),
    ...(label ? {} : {}),
  };
}

export function GroupPage({
  citySlug,
  group,
  locale,
}: {
  citySlug: string;
  group: SpeciesGroup;
  locale: Locale;
}) {
  const city = getCity(citySlug);
  if (!city) notFound();
  return <GroupView city={city} group={group} locale={locale} />;
}
