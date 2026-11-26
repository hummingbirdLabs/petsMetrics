import Link from 'next/link';

export default function NotFound() {
  return (
    <section className="wrap flex min-h-[55vh] flex-col items-start justify-center py-20">
      <p className="eyebrow">404</p>
      <h1 className="mt-3 font-display text-4xl tracking-tight sm:text-5xl">
        This trail doesn’t exist.
      </h1>
      <p className="mt-4 max-w-lg text-lg leading-8 text-muted">
        The page you were looking for has moved, or was never here. Try one of the
        city guides instead.
      </p>
      <div className="mt-7 flex flex-wrap gap-3">
        <Link href="/cities/" className="btn">Browse cities</Link>
        <Link href="/" className="btn-quiet">Go home</Link>
      </div>
    </section>
  );
}
