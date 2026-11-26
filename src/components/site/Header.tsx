import Link from 'next/link';

const links = [
  { href: '/cities/', label: 'Cities' },
  { href: '/this-month/', label: 'This month' },
  { href: '/search/', label: 'Search' },
  { href: '/about/', label: 'About' },
];

export function Header() {
  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-paper/90 backdrop-blur">
      <div className="wrap flex h-16 items-center justify-between gap-6">
        <Link href="/" className="group flex items-baseline gap-2">
          <span className="font-display text-[19px] leading-none tracking-tight text-ink">
            City Nature
          </span>
          <span className="font-display text-[19px] italic leading-none text-forest">
            Handbook
          </span>
        </Link>

        <nav aria-label="Primary" className="flex items-center gap-1 sm:gap-2">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="rounded-full px-3 py-2 text-sm text-muted transition hover:bg-sand/70 hover:text-ink"
            >
              {link.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
