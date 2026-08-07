# Supabase — SecondEye OMS

## Structure
- `migrations/0001_init_schema.sql` — full schema (tables, indexes, triggers, views, RLS)
- `seed/0001_seed.sql` — roles, branches (placeholder addresses), brand, categories, lens options

## Local setup
```bash
supabase init          # if not already linked
supabase link --project-ref <your-project-ref>
supabase db push       # applies migrations/
psql "$SUPABASE_DB_URL" -f seed/0001_seed.sql
```

## Before you go further — read docs/schema-decisions.md
It documents 9 deviations from the original Database_Design.docx v1.0 that
were agreed on before this schema was written. If something here looks
different from the DDD, that file explains why.
