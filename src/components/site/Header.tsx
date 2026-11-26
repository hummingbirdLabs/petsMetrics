import Link from 'next/link';
import { getDict, localePath, type Locale } from '@/lib/i18n';
import { LanguageSwitcher } from './LanguageSwitcher';

const links = [
  { path: '/cities/', key: 'cities' as const },
  { path: '/this-month/', key: 'thisMonth' as const },
  { path: '/search/', key: 'search' as const },
  { path: '/about/', key: 'about' as const },
];

export function Header({ locale }: { locale: Locale }) {
  const dict = getDict(locale);

  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-paper/90 backdrop-blur">
      <div className="wrap flex h-16 items-center justify-between gap-3 sm:gap-6">
        <Link href={localePath(locale, '/')} className="group flex items-baseline gap-2">
          {locale === 'zh' ? (
            <span className="font-display text-[18px] leading-none tracking-tight text-ink sm:text-[19px]">
              城市自然图鉴
            </span>
          ) : (
            <>
              <span className="font-display text-[19px] leading-none tracking-tight text-ink">
                City Nature
              </span>
              <span className="font-display text-[19px] italic leading-none text-forest">
                Handbook
              </span>
            </>
          )}
        </Link>

        <div className="flex items-center gap-1 sm:gap-2">
          <nav aria-label="Primary" className="flex items-center gap-0.5 sm:gap-2">
            {links.map((link) => (
              <Link
                key={link.key}
                href={localePath(locale, link.path)}
                className={`rounded-full px-2.5 py-2 text-sm text-muted transition hover:bg-sand/70 hover:text-ink sm:px-3 ${
                  link.key === 'about' ? 'hidden sm:inline-flex' : 'inline-flex'
                }`}
              >
                {dict.nav[link.key]}
              </Link>
            ))}
          </nav>
          <LanguageSwitcher locale={locale} />
        </div>
      </div>
    </header>
  );
}
