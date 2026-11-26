import type { MetadataRoute } from 'next';
import { cities, GROUPS, groupSlug } from '@/lib/data';
import { SITE_URL } from '@/constants';

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();

  const entries: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, lastModified: now, changeFrequency: 'weekly', priority: 1 },
    { url: `${SITE_URL}/cities/`, lastModified: now, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${SITE_URL}/this-month/`, lastModified: now, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${SITE_URL}/about/`, lastModified: now, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${SITE_URL}/privacy/`, lastModified: now, changeFrequency: 'yearly', priority: 0.2 },
    { url: `${SITE_URL}/terms/`, lastModified: now, changeFrequency: 'yearly', priority: 0.2 },
  ];

  for (const city of cities) {
    entries.push({
      url: `${SITE_URL}/${city.slug}/`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.9,
    });

    for (const month of city.months) {
      entries.push({
        url: `${SITE_URL}/${city.slug}/${month.slug}/`,
        lastModified: now,
        changeFrequency: 'monthly',
        priority: 0.7,
      });
    }

    for (const group of GROUPS) {
      if (!city.species.some((species) => species.group === group)) continue;
      entries.push({
        url: `${SITE_URL}/${city.slug}/${groupSlug(group)}/`,
        lastModified: now,
        changeFrequency: 'monthly',
        priority: 0.7,
      });
    }

    for (const species of city.species) {
      entries.push({
        url: `${SITE_URL}/${city.slug}/species/${species.slug}/`,
        lastModified: now,
        changeFrequency: 'monthly',
        priority: 0.6,
      });
    }

    for (const park of city.parks) {
      entries.push({
        url: `${SITE_URL}/${city.slug}/parks/${park.slug}/`,
        lastModified: now,
        changeFrequency: 'monthly',
        priority: 0.6,
      });
    }
  }

  return entries;
}
