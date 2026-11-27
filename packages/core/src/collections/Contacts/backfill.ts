import { sql } from '@payloadcms/db-postgres'

type SQL = ReturnType<typeof sql>

/** The value trimmed as `String.prototype.trim` does, and NULL when nothing is left (`clean` in `fromSubmission.ts`). */
const clean = (value: SQL): SQL => sql`NULLIF(regexp_replace(${value}, '^[[:space:]]+|[[:space:]]+$', '', 'g'), '')`

/** One form field type: its blocks with the label in `locale` (no fallback, as the hook reads the form). */
const blocksOf = (type: 'checkbox' | 'email' | 'text' | 'textarea', locale: null | string): SQL => sql`
  SELECT b._parent_id AS form_id, b._order, ${type}::text AS block_type, b.name,
    (SELECT l.label FROM ${sql.raw(`"forms_blocks_${type}_locales"`)} l
      WHERE l._parent_id = b.id AND l._locale::text = ${locale}) AS label
  FROM ${sql.raw(`"forms_blocks_${type}"`)} b
  WHERE b._path = 'fields'`

/**
 * FROZEN together with migration `20261126_164250_panel_contacts` once that migration is published: it calls this
 * function, so changing it would change what an already published migration does on the databases that have not run it
 * yet. Any new behaviour goes into a new function and a new migration.
 *
 * Opens a contact for every form submission that has none: the requests a site received before contacts existed. They
 * are taken as already handled (`status: 'contacted'`), with one history line `{ from: null, to: 'contacted' }` dated
 * when the submission arrived; the contact also takes that date as its creation date.
 *
 * Plain SQL on purpose: a migration calls it, and it must keep working whatever later versions do to the collection's
 * config. It reads only the form field types of this schema (text, email, textarea, checkbox) and applies the rules of
 * `contactFromSubmission`, which a test checks on the same data. Labels are read in `locale` (the migration passes the
 * default language, as the hook does); without one, every line is labelled with the field name.
 *
 * Idempotent: a submission that already has a contact is skipped (and `contacts.submission_id` is unique).
 */
export async function backfillContacts(
  db: { execute: (query: SQL) => Promise<unknown> },
  locale?: string,
): Promise<void> {
  const label = locale ?? null
  await db.execute(sql`
    WITH defs AS (
      ${blocksOf('text', label)}
      UNION ALL ${blocksOf('email', label)}
      UNION ALL ${blocksOf('textarea', label)}
      UNION ALL ${blocksOf('checkbox', label)}
    ),
    orphans AS (
      SELECT s.id, s.form_id, s.created_at
      FROM form_submissions s
      WHERE NOT EXISTS (SELECT 1 FROM contacts c WHERE c.submission_id = s.id)
    ),
    roles AS (
      SELECT o.id AS submission_id,
        (SELECT d.name FROM defs d WHERE d.form_id = o.form_id AND d.block_type = 'email'
          ORDER BY d._order LIMIT 1) AS email_field,
        (SELECT d.name FROM defs d WHERE d.form_id = o.form_id AND d.block_type = 'text'
          AND d.name ~* '^(tel|phone|mobil|movil)' ORDER BY d._order LIMIT 1) AS phone_field,
        (SELECT d.name FROM defs d WHERE d.form_id = o.form_id AND d.block_type = 'text'
          AND d.name !~* '^(tel|phone|mobil|movil)' ORDER BY d._order LIMIT 1) AS name_field,
        (SELECT d.name FROM defs d WHERE d.form_id = o.form_id AND d.block_type = 'textarea'
          ORDER BY d._order LIMIT 1) AS message_field
      FROM orphans o
    ),
    vals AS (
      SELECT v._parent_id AS submission_id, v._order, v.field, ${clean(sql`v.value`)} AS value
      FROM form_submissions_submission_data v
      JOIN orphans o ON o.id = v._parent_id
    ),
    drafts AS (
      SELECT o.id, o.created_at,
        (SELECT v.value FROM vals v WHERE v.submission_id = o.id AND v.field = r.name_field
          ORDER BY v._order LIMIT 1) AS name,
        (SELECT v.value FROM vals v WHERE v.submission_id = o.id AND v.field = r.email_field
          ORDER BY v._order LIMIT 1) AS email,
        (SELECT v.value FROM vals v WHERE v.submission_id = o.id AND v.field = r.phone_field
          ORDER BY v._order LIMIT 1) AS phone,
        (SELECT v.value FROM vals v WHERE v.submission_id = o.id AND v.field = r.message_field
          ORDER BY v._order LIMIT 1) AS message,
        (SELECT string_agg(COALESCE(${clean(sql`def.label`)}, v.field) || ': ' || v.value, E'\n' ORDER BY v._order)
          FROM vals v
          LEFT JOIN LATERAL (
            SELECT d.label, d.block_type FROM defs d WHERE d.form_id = o.form_id AND d.name = v.field
            ORDER BY d._order LIMIT 1
          ) def ON true
          WHERE v.submission_id = o.id
            AND v.value IS NOT NULL
            AND def.block_type IS DISTINCT FROM 'checkbox'
            AND v.field IS DISTINCT FROM r.name_field
            AND v.field IS DISTINCT FROM r.email_field
            AND v.field IS DISTINCT FROM r.phone_field
            AND v.field IS DISTINCT FROM r.message_field) AS lines
      FROM orphans o
      JOIN roles r ON r.submission_id = o.id
    ),
    created AS (
      INSERT INTO contacts (name, email, phone, channel, message, status, submission_id, created_at, updated_at)
      SELECT name, email, phone, 'form', NULLIF(concat_ws(E'\n', message, lines), ''), 'contacted', id, created_at, now()
      FROM drafts
      ORDER BY id
      RETURNING id, created_at
    )
    INSERT INTO contacts_history (_order, _parent_id, id, "from", "to", by_id, at)
    SELECT 1, id, gen_random_uuid()::text, NULL, 'contacted', NULL, created_at
    FROM created`)
}
