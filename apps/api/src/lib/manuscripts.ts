import type {
  ArticleType,
  ManuscriptDetail,
  ManuscriptStatus,
  ManuscriptSummary,
} from '@vertex/shared';

export interface ManuscriptListRow {
  id: string;
  code: string;
  title: string;
  status: ManuscriptStatus;
  article_type: ArticleType;
  journal_id: string;
  journal_name: string;
  author_id: string;
  author_name: string;
  submitted_at: string | null;
  updated_at: string;
  published_at: string | null;
  review_count: number;
  reviews_completed: number;
}

export interface ManuscriptDetailRow extends ManuscriptListRow {
  tenant_id: string;
  abstract: string;
  keywords: string;
  cover_letter: string | null;
  doi: string | null;
  volume: string | null;
  issue: string | null;
  pages: string | null;
  journal_field: string;
  author_affiliation: string | null;
}

export const SUMMARY_COLUMNS = `
  m.id, m.code, m.title, m.status, m.article_type, m.journal_id, m.author_id,
  m.submitted_at, m.updated_at, m.published_at,
  j.name AS journal_name, u.name AS author_name,
  (SELECT COUNT(*) FROM reviews r WHERE r.manuscript_id = m.id) AS review_count,
  (SELECT COUNT(*) FROM reviews r WHERE r.manuscript_id = m.id AND r.status = 'completed') AS reviews_completed
`;

export function mapSummary(row: ManuscriptListRow): ManuscriptSummary {
  return {
    id: row.id,
    code: row.code,
    title: row.title,
    status: row.status,
    articleType: row.article_type,
    journalId: row.journal_id,
    journalName: row.journal_name,
    authorId: row.author_id,
    authorName: row.author_name,
    submittedAt: row.submitted_at,
    updatedAt: row.updated_at,
    publishedAt: row.published_at,
    reviewCount: row.review_count,
    reviewsCompleted: row.reviews_completed,
  };
}

export function mapDetail(row: ManuscriptDetailRow): ManuscriptDetail {
  return {
    ...mapSummary(row),
    abstract: row.abstract,
    keywords: row.keywords
      .split(';')
      .map((keyword) => keyword.trim())
      .filter(Boolean),
    coverLetter: row.cover_letter,
    doi: row.doi,
    volume: row.volume,
    issue: row.issue,
    pages: row.pages,
    journalField: row.journal_field,
    authorAffiliation: row.author_affiliation,
  };
}
