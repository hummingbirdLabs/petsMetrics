'use client';

import { useState } from 'react';

const FALLBACK = '/fallback-species.svg';

interface Props {
  src: string;
  alt: string;
  width: number;
  height: number;
  className?: string;
  priority?: boolean;
}

/**
 * Plain <img> with a local fallback so a removed iNaturalist photo never
 * leaves a broken image on the page.
 */
export function SpeciesImage({ src, alt, width, height, className = '', priority = false }: Props) {
  const [current, setCurrent] = useState(src);

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={current}
      alt={alt}
      width={width}
      height={height}
      loading={priority ? 'eager' : 'lazy'}
      className={className}
      onError={() => {
        if (current !== FALLBACK) setCurrent(FALLBACK);
      }}
    />
  );
}
