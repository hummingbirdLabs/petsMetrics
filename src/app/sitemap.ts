import type { MetadataRoute } from 'next';
import { cities, GROUPS, groupSlug } from '@/lib/data';
import { SITE_URL } from '@/constants';

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();

  const staticPaths = ['/', '/cities/', '/this-month/', '/about/', '/privacy/', '/terms/'];

  const entries: MetadataRoute.Sitemap = staticPaths.map((path) => ({
    url: `${SITE_URL}${path}`,
    lastModified: now,
    changeFrequency: path === '/' ? 'weekly' : path === '/about/' ? 'monthly' : 'yearly',
    priority: path === '/' ? 1 : path === '/cities/' ? 0.9 : 0.5,
    alternates: {
      languages: {
        en: `${SITE_URL}${path}`,
        'zh-CN': `${SITE_URL}${path === '/' ? '/zh/' : `/zh${path}`}`,
      },
    },
  }));

  const push = (
    path: string,
    priority: number,
    changeFrequency: 'weekly' | 'monthly' | 'yearly'
  ) => {
    entries.push({
      url: `${SITE_URL}${path}`,
      lastModified: now,
      changeFrequency,
      priority,
      alternates: {
        languages: {
          en: `${SITE_URL}${path}`,
          'zh-CN': `${SITE_URL}/zh${path}`,
        },
      },
    });
  };

  for (const city of cities) {
    push(`/${city.slug}/`, 0.9, 'weekly');

    for (const month of city.months) {
      push(`/${city.slug}/${month.slug}/`, 0.7, 'monthly');
    }

    for (const group of GROUPS) {
      if (!city.species.some((species) => species.group === group)) continue;
      push(`/${city.slug}/${groupSlug(group)}/`, 0.7, 'monthly');
    }

    for (const species of city.species) {
      push(`/${city.slug}/species/${species.slug}/`, 0.6, 'monthly');
    }

    for (const park of city.parks) {
      push(`/${city.slug}/parks/${park.slug}/`, 0.6, 'monthly');
    }
  }

  // Chinese URLs are listed explicitly so both language trees are discoverable.
  const chineseEntries: MetadataRoute.Sitemap = entries.map((entry) => {
    const enUrl = String(entry.url);
    const path = enUrl.slice(SITE_URL.length);
    return {
      ...entry,
      url: `${SITE_URL}${path === '/' ? '/zh/' : `/zh${path}`}`,
      alternates: {
        languages: {
          en: `${SITE_URL}${path}`,
          'zh-CN': `${SITE_URL}${path === '/' ? '/zh/' : `/zh${path}`}`,
        },
      },
    };
  });

  return [...entries, ...chineseEntries];
}
