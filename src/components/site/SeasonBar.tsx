import { MONTHS } from '@/lib/data';

interface Props {
  values: number[];
  compact?: boolean;
}

export function SeasonBar({ values, compact = false }: Props) {
  const activeIndex = new Date().getMonth();

  return (
    <div
      className="grid grid-cols-12 items-end gap-[3px]"
      role="img"
      aria-label="Monthly activity: January to December"
    >
      {values.map((value, index) => {
        const height = Math.max(10, value);
        const isActive = index === activeIndex;

        return (
          <div key={MONTHS[index].slug} className="flex flex-col items-center gap-1">
            <div
              className={`w-full rounded-sm ${isActive ? 'bg-clay' : 'bg-forest/35'} ${
                compact ? '' : 'transition-colors'
              }`}
              style={{ height: `${compact ? Math.max(8, height * 0.22) : Math.max(14, height * 0.5)}px` }}
            />
            {!compact && (
              <span className={`font-mono text-[9px] ${isActive ? 'text-clay' : 'text-muted/70'}`}>
                {MONTHS[index].short.charAt(0)}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
