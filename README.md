# SecondEye OMS

Optical Management System for SecondEye Opticals — customer e-commerce site
+ admin/manager portal, monorepo.

**Read `docs/schema-decisions.md` first.** It documents 9 fixes applied to
the original Database_Design.docx during the pre-build review — the schema
in `supabase/migrations/` doesn't match the DDD line-for-line because of
these, on purpose.

## Structure

```
apps/
  web/     — customer site (React + Vite + TS + Tailwind)
  admin/   — owner + branch manager portal (same stack)
  api/     — Node.js + Express + TS backend
packages/
  types/       — shared TypeScript types
  validation/  — shared Zod schemas (frontend forms + backend validation)
  utils/       — shared helpers (currency formatting, GST split, etc.)
  config/      — shared env schema + business constants
  ui/          — shared shadcn/ui component library (empty until you run `npx shadcn add`)
supabase/
  migrations/0001_init_schema.sql — full DB schema
  seed/0001_seed.sql              — roles, branches, brand, categories, lens options
docs/
  schema-decisions.md — the 9 fixes, and why
```

## Setup

```bash
npm install          # installs all workspaces from the root

cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
cp apps/admin/.env.example apps/admin/.env
# fill in Supabase project URL/keys, Razorpay keys, Resend key,
# WhatsApp Cloud API token + phone ID (see docs/schema-decisions.md #8)
```

### Database
```bash
supabase link --project-ref <your-project-ref>
supabase db push
psql "$SUPABASE_DB_URL" -f supabase/seed/0001_seed.sql
```
Then create the Owner account: Supabase Auth dashboard → add user → copy
the UUID → insert the matching row into `public.users` (see the comment at
the bottom of `seed/0001_seed.sql`).

### Run
```bash
npm run dev:api     # http://localhost:5000
npm run dev:web     # http://localhost:5173
npm run dev:admin   # http://localhost:5174
```

## What's actually built vs. scaffolded

This repo is a **complete skeleton**, not a finished product — per the
agreed module-by-module workflow:

- **Fully wired**: monorepo/build tooling, DB schema + triggers + RLS, auth
  (login/register/logout/forgot-password), Eye Test Request (end-to-end,
  including WhatsApp Cloud API + email notifications), rate limiting,
  error handling, route structure with role-based middleware already
  applied to every endpoint.
- **Stubbed (returns HTTP 501)**: every other module's actual business
  logic — Products, Cart, Orders, Payments, Inventory, Reviews, Reports,
  Offers, Face AI, Admin dashboard, Settings. Routes exist with the right
  auth/validation middleware already attached; the handler bodies are
  `notImplemented` placeholders in `apps/api/src/controllers/_stub.controller.ts`.
- **Frontend pages**: one file per PRD module (web + admin), routed, styled
  with the brand palette, currently placeholder content.

Next: pick a module from the build order in the project brief and I'll
implement it — backend first, then frontend, then wire them together, per
the agreed workflow.
