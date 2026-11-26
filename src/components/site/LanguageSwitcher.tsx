'use client';

import { usePathname, useRouter } from 'next/navigation';
import { localePath, stripLocale, type Locale } from '@/lib/i18n';

export function LanguageSwitcher({ locale }: { locale: Locale }) {
  const pathname = usePathname() || '/';
  const router = useRouter();
  const { path } = stripLocale(pathname);

  return (
    <label className="relative inline-flex items-center">
      <span className="sr-only">Language</span>
      <select
        value={locale}
        onChange={(event) => router.push(localePath(event.target.value as Locale, path))}
        className="appearance-none rounded-full border border-line bg-transparent py-2 pl-3 pr-7 text-sm text-muted transition hover:border-forest hover:text-forest focus:border-forest focus:outline-none focus-visible:ring-2 focus-visible:ring-forest/30"
      >
        <option value="en">English</option>
        <option value="zh">中文</option>
      </select>
      <svg
        aria-hidden="true"
        viewBox="0 0 12 12"
        className="pointer-events-none absolute right-2.5 h-3 w-3 text-muted"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M2.5 4.5 6 8l3.5-3.5" />
      </svg>
    </label>
  );
}
