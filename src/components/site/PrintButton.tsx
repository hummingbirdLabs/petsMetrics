'use client';

export function PrintButton({ label = 'Print this checklist' }: { label?: string }) {
  return (
    <button type="button" onClick={() => window.print()} className="btn no-print">
      {label}
    </button>
  );
}
