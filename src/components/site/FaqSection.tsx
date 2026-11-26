import { JsonLd } from './JsonLd';

export interface FaqItem {
  question: string;
  answer: string;
}

interface Props {
  items: FaqItem[];
  title?: string;
  eyebrow?: string;
}

export function FaqSection({ items, title = 'Common questions', eyebrow = 'FAQ' }: Props) {
  if (!items.length) return null;

  return (
    <section className="mt-14 border-t border-line pt-8">
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: items.map((item) => ({
            '@type': 'Question',
            name: item.question,
            acceptedAnswer: {
              '@type': 'Answer',
              text: item.answer,
            },
          })),
        }}
      />

      <p className="eyebrow">{eyebrow}</p>
      <h2 className="mt-1 font-display text-2xl">{title}</h2>

      <dl className="mt-6 max-w-3xl space-y-6">
        {items.map((item) => (
          <div key={item.question}>
            <dt className="font-display text-lg">{item.question}</dt>
            <dd className="mt-2 text-sm leading-7 text-muted">{item.answer}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
