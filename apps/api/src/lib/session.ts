import type { Bootstrap, JournalSummary, Role, TenantSummary } from '@vertex/shared';
import type { SessionUser, TenantRole } from '../types';

interface TenantRow {
  id: string;
  slug: string;
  name: string;
  tagline: string | null;
  accent: string;
}

interface JournalRow {
  id: string;
  tenant_id: string;
  slug: string;
  name: string;
  field: string;
  issn: string | null;
  frequency: string | null;
  open_access: number;
}

interface UserRow {
  id: string;
  email: string;
  name: string;
  title: string | null;
  affiliation: string | null;
  platform_admin: number;
  locale: string;
}

interface MembershipRow {
  tenant_id: string;
  journal_id: string | null;
  role: TenantRole;
}

const USER_COLUMNS = 'id, email, name, title, affiliation, platform_admin, locale';

export async function loadSessionUser(db: D1Database, userId: string): Promise<SessionUser | null> {
  const row = await db.prepare(`SELECT ${USER_COLUMNS} FROM users WHERE id = ?`).bind(userId).first<UserRow>();
  if (!row) return null;

  const memberships = await db
    .prepare('SELECT tenant_id, journal_id, role FROM memberships WHERE user_id = ?')
    .bind(userId)
    .all<MembershipRow>();

  return {
    id: row.id,
    email: row.email,
    name: row.name,
    title: row.title,
    affiliation: row.affiliation,
    platformAdmin: row.platform_admin === 1,
    locale: row.locale,
    memberships: memberships.results.map((m) => ({
      tenantId: m.tenant_id,
      journalId: m.journal_id,
      role: m.role,
    })),
  };
}

export function roleInTenant(user: SessionUser, tenantId: string): Role | null {
  if (user.platformAdmin) return 'platform_admin';
  const roles = user.memberships.filter((m) => m.tenantId === tenantId).map((m) => m.role);
  if (roles.includes('owner')) return 'owner';
  if (roles.includes('editor')) return 'editor';
  if (roles.includes('author')) return 'author';
  if (roles.includes('reviewer')) return 'reviewer';
  return null;
}

export function isEditorRole(role: Role | null): boolean {
  return role === 'editor' || role === 'owner' || role === 'platform_admin';
}

export function defaultTenantId(user: SessionUser): string | null {
  if (user.memberships.length > 0) return user.memberships[0].tenantId;
  return null;
}

function mapTenant(row: TenantRow): TenantSummary {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    tagline: row.tagline,
    accent: row.accent,
  };
}

function mapJournal(row: JournalRow): JournalSummary {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    slug: row.slug,
    name: row.name,
    field: row.field,
    issn: row.issn,
    frequency: row.frequency,
    openAccess: row.open_access === 1,
  };
}

export async function buildBootstrap(
  db: D1Database,
  user: SessionUser,
  requestedTenantId?: string | null,
): Promise<Bootstrap> {
  let tenants: TenantSummary[];

  if (user.platformAdmin) {
    const rows = await db
      .prepare('SELECT id, slug, name, tagline, accent FROM tenants ORDER BY name')
      .all<TenantRow>();
    tenants = rows.results.map(mapTenant);
  } else {
    const rows = await db
      .prepare(
        `SELECT DISTINCT t.id, t.slug, t.name, t.tagline, t.accent
         FROM tenants t
         JOIN memberships m ON m.tenant_id = t.id
         WHERE m.user_id = ?
         ORDER BY t.name`,
      )
      .bind(user.id)
      .all<TenantRow>();
    tenants = rows.results.map(mapTenant);
  }

  const activeTenant =
    tenants.find((tenant) => tenant.id === requestedTenantId) ?? tenants[0] ?? null;

  let journals: JournalSummary[] = [];
  if (activeTenant) {
    const rows = await db
      .prepare(
        'SELECT id, tenant_id, slug, name, field, issn, frequency, open_access FROM journals WHERE tenant_id = ? ORDER BY name',
      )
      .bind(activeTenant.id)
      .all<JournalRow>();
    journals = rows.results.map(mapJournal);
  }

  const role: Role = user.platformAdmin
    ? 'platform_admin'
    : activeTenant
      ? (roleInTenant(user, activeTenant.id) ?? 'author')
      : 'author';

  return {
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      title: user.title,
      affiliation: user.affiliation,
      platformAdmin: user.platformAdmin,
      locale: user.locale,
    },
    tenants,
    activeTenant,
    journals,
    role,
  };
}
