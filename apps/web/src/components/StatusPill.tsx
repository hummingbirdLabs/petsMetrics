import { useI18n } from '../i18n';

export function StatusPill({ status }: { status: string }) {
  const { t } = useI18n();
  return <span className={`pill pill-${status}`}>{t(`status.${status}`)}</span>;
}
