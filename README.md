# SecondEye OMS

**SecondEye Optical Management System** is a full-featured, enterprise-grade optical retail and e-commerce platform built as a TypeScript monorepo. It powers the complete omnichannel operations of **SecondEye Opticals** — encompassing an online customer storefront with 3D Virtual Try-On, an in-store POS (Point of Sale) billing and eye checkup / lab management suite, multi-branch inventory tracking, automated shipping logistics, and AI-assisted prescription processing.

---

## Architecture Overview

SecondEye OMS is organized as an **npm workspace monorepo** consisting of three dedicated applications and five shared internal packages:

```
second-eye/
├── apps/
│   ├── web/          # Customer E-Commerce Storefront (React 19, Vite, Tailwind CSS, Three.js, MediaPipe)
│   ├── admin/        # In-Store POS, Eye Checkup & Branch Admin Portal (React 19, Vite, Recharts, dnd-kit)
│   └── api/          # Express REST API Server (Node.js, TypeScript, Supabase, Puppeteer, Sharp, glTF Transform)
├── packages/
│   ├── types/        # Shared TypeScript domain models & DTOs
│   ├── validation/   # Shared Zod validation schemas for forms and API requests
│   ├── utils/        # Shared formatting, date, currency (INR), and GST tax calculation utilities
│   ├── config/       # Shared business constants, lens pricing matrix, and environment schemas
│   └── ui/           # Shared UI component primitives
├── supabase/
│   ├── functions/    # Supabase Edge Functions (frame-recommendations, delete-orphaned-images)
│   ├── migrations/   # PostgreSQL schema, RLS policies, stored procedures & audit triggers
│   └── seed/         # Initial roles, branches, categories, brands, and catalog seeds
├── docs/
│   └── schema-decisions.md # Architecture record documenting schema resolutions and design decisions
├── latest_schema_and_policies.sql # Consolidated database schema & RLS snapshot
├── seed-staff.js     # Staff account provisioning script (Owner & Branch Managers)
└── Dockerfile        # Production multi-stage Docker build for the backend API
```

---

## Core Capabilities & Feature Modules

### 1. Customer E-Commerce Storefront (`apps/web`)
* **3D Virtual Try-On (`/virtual-try-on`) & Face Shape AI (`/face-shape-ai`)**:
  * Real-time 3D spectacle preview powered by **Three.js** / **React Three Fiber** (`@react-three/fiber`, `@react-three/drei`) and facial landmark tracking with **MediaPipe Tasks Vision** (`@mediapipe/tasks-vision`) plus ambient webcam lighting adaptation.
  * Mobile-safe camera pipeline with progressive `getUserMedia` constraint fallbacks, `playsInline` autoplay handling (`Tap to Start Camera`), a 10-second startup safety timeout, and structured burgundy-and-white error recovery UI.
  * Interactive model carousel, live color swatch switching, wishlist toggling, share links, and AI face-shape detection with personalized frame recommendations.
* **Catalog, 3D Product View & Comparison**: Product listing with search/filtering, interactive 3D frame inspection on product detail pages, and side-by-side frame comparison (`/compare`).
* **Smart Optical Lens Builder**: Multi-tier lens configuration supporting Single Vision, Zero Power, Reading, Bifocal, and Progressive lenses paired with protective coatings and transitions.
* **Prescription Upload & AI OCR**: Customers can enter prescriptions manually or upload doctor slips (including iPhone **HEIC/HEIF** conversion via `heic2any`), automatically parsed into optical parameters (`SPH`, `CYL`, `AXIS`, `ADD`, `PD`) using **Google Gemini AI**.
* **Omnichannel Checkout**: Payment processing through **Razorpay** (Cards, UPI, Net Banking) and Cash on Delivery (COD) with unified order numbering, saved address management, and pin-code serviceability checks.
* **Self-Service Customer Portal**: Order history with live milestone tracking, instant PDF tax invoice downloads, store locator (`/stores`), and digital appointment booking (`/eye-test-request`) for in-store eye exams or home visits.

### 2. Admin & Retail POS Portal (`apps/admin`)
* **In-Store Offline POS Billing**:
  * Real-time product lookup and barcode/SKU search with instant stock verification, plus custom frame/lens entry for walk-in orders.
  * On-the-spot prescription capture and fulfillment selection: in-store pickup or automated **Shiprocket** home delivery (including COD support).
  * Dual receipt printing: **80mm Thermal POS slip** and full **A4 Tax Invoice**.
  * Flexible tender handling: Cash, Card, UPI, Advance / partial deposits, and balance-due tracking.
  * Dynamic GST tax breakdown engine supporting 0%, 2.5%, 5%, 9%, and 18% rates with split CGST/SGST/IGST display.
  * Instant paperless delivery: send receipts directly to customers via **WhatsApp** and **Resend Email**.
  * Printable dynamic QR code frame stickers with optical parameters.
* **In-Store Eye Checkup (`EyeCheckup`)**:
  * Dedicated optometrist refraction form for recording right eye (`OD`) and left eye (`OS`) measurements (`SPH`, `CYL`, `AXIS`, `ADD`, `PD`), generating printable checkup slips, and sharing prescriptions via WhatsApp or email.
* **3D Models Management (`Models3D`)**:
  * Variant-level `.glb` 3D model upload and bulk SKU-matched upload with server-side mesh compression, Cloudflare R2 storage, coverage metrics, and direct Virtual Try-On links.
* **Optical Lab & Prescriptions Queue**:
  * Dedicated optical workshop dashboard for lens edging, prescription verification, and fitting status tracking (*Active Orders*, *Pending Submission*, *Verified*, *Completed*).
* **Multi-Branch Inventory & Stock Transfers**:
  * Centralized view of live inventory counts across all physical optical branches.
  * Inter-branch stock transfer requests with status lifecycles (*Pending*, *Approved*, *In Transit*, *Received*).
  * Database-enforced atomic stock adjustments preventing negative stock and race conditions.
* **Catalog, Offers & Merchandising**:
  * Product and variant management with **dnd-kit** drag-and-drop image reordering, Excel (`.xlsx`) bulk import/export, promotional offers, review moderation, and soft-deletion/archiving preserving historical sales integrity.
* **Analytics & Business Intelligence**:
  * Visual reporting powered by **Recharts** for sales turnover, payment method distribution, and category revenue, plus date-filtered tax reporting and `.xlsx` export.
* **Role-Based Access Control (RBAC)**:
  * Strict permission boundaries between **Owner** (full multi-branch visibility, settings, staff manager control) and **Branch Manager** (scoped to assigned branch operations).

### 3. Backend API & Integrations (`apps/api`)
* **Database & Security**: Built on **Supabase PostgreSQL** utilizing PostgreSQL Row Level Security (RLS), custom triggers, atomic inventory functions, Helmet, rate limiting, and JWT-authenticated session middleware.
* **Logistics Engine (Shiprocket API)**: Automatic order syncing, serviceability validation, courier allocation, COD/prepaid mapping, shipping label generation, and automated tracking webhooks.
* **Payment Gateway (Razorpay)**: Secure payment order creation, webhook verification, and automated transaction reconciliation.
* **Automated PDF & Slip Generation**: High-fidelity PDF generation via headless **Puppeteer** for tax invoices and printable HTML/PDF lab & checkup slips.
* **Media & 3D Asset Pipeline**: Image optimization via **Sharp**, 3D `.glb` optimization via **glTF Transform** (`@gltf-transform/core`, `extensions`, `functions`), and S3-compatible storage on **Cloudflare R2**.
* **Omnichannel Notifications**: Transactional emails with styled responsive HTML templates via **Resend** and instant customer/owner alerts via **Meta WhatsApp Cloud API**.
* **Optical OCR Intelligence**: Document analysis and handwritten prescription digitization utilizing **Google Gemini AI** (`@google/genai`).

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Monorepo** | npm Workspaces, TypeScript 5.5+, Node.js (`>=22.22`) |
| **Frontend Web** | React 19, Vite 6, Tailwind CSS, TanStack React Query v5, React Router v8, Lucide React, Three.js, React Three Fiber / Drei, MediaPipe (`@mediapipe/tasks-vision`, `@mediapipe/face_mesh`), `heic2any` |
| **Frontend Admin** | React 19, Vite 6, Tailwind CSS, TanStack React Query v5, React Router v8, Recharts, `@dnd-kit`, `qrcode.react`, SheetJS (`xlsx`), `@supabase/ssr` |
| **Backend API** | Node.js, Express, TypeScript, Zod, Puppeteer, Sharp, `@gltf-transform/*`, Helmet, CORS, Multer, `express-rate-limit` |
| **Database** | Supabase (PostgreSQL 15+), Row Level Security (RLS), PL/pgSQL Triggers & Functions, Deno Edge Functions |
| **Payments** | Razorpay Node SDK & Webhooks |
| **Shipping** | Shiprocket REST API |
| **AI / OCR** | Google GenAI SDK (`@google/genai`) |
| **Storage & Email** | Cloudflare R2 (`@aws-sdk/client-s3`), Resend API |
| **Messaging** | Meta WhatsApp Cloud API |

---

## Getting Started

### Prerequisites
* **Node.js**: `>= 22.22.0`
* **npm**: `>= 10.0.0`
* **Supabase CLI** (optional for local database operations) or a live Supabase project

### 1. Installation

Clone the repository and install dependencies across all workspaces from the project root:

```bash
git clone https://github.com/your-org/second-eye.git
cd second-eye
npm install
```

### 2. Environment Configuration

Copy the example environment files for each application:

```bash
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
cp apps/admin/.env.example apps/admin/.env
```

#### Key Environment Variables

* **`apps/api/.env`**:
  * `NODE_ENV` & `PORT`: Environment mode and server port (default: `5000`)
  * `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY`: Supabase project credentials
  * `JWT_SECRET` & `CORS_ORIGIN`: Token signing secret and allowed frontend origins
  * `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`: Razorpay API & webhook credentials
  * `RESEND_API_KEY`: API key for transactional email delivery
  * `WHATSAPP_CLOUD_API_TOKEN` & `WHATSAPP_CLOUD_API_PHONE_ID`: Meta Cloud API credentials
  * `OWNER_WHATSAPP_NUMBER_1` / `OWNER_WHATSAPP_NUMBER_2`: Mobile numbers for real-time order & eye test notifications
  * `SHIPROCKET_EMAIL`, `SHIPROCKET_PASSWORD`, `SHIPROCKET_PICKUP_LOCATION`, `SHIPROCKET_PICKUP_PINCODE`: Shiprocket credentials & pickup warehouse config
  * `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_PUBLIC_DOMAIN`: Cloudflare R2 object storage credentials
  * `GEMINI_API_KEY`: Google Gemini API key for prescription OCR
* **`apps/web/.env`**:
  * `VITE_API_BASE_URL`: API endpoint (e.g. `http://localhost:5000/api/v1`)
  * `VITE_SUPABASE_URL` & `VITE_SUPABASE_ANON_KEY`: Supabase client credentials
  * `VITE_RAZORPAY_KEY_ID`: Razorpay public key ID
* **`apps/admin/.env`**:
  * `VITE_API_BASE_URL`: API endpoint (e.g. `http://localhost:5000/api/v1`)
  * `VITE_WEB_URL`: Public storefront URL used for generating Virtual Try-On links (e.g. `https://secondeye.in`)
  * `VITE_SUPABASE_URL` & `VITE_SUPABASE_ANON_KEY`: Supabase client credentials
  * `VITE_RAZORPAY_KEY_ID`: Razorpay public key ID

### 3. Database Initialization

Apply the database schema and initial seed data to your Supabase project:

```bash
# Link your Supabase project
supabase link --project-ref <your-supabase-project-id>

# Push all migrations
supabase db push

# (Alternative) Apply consolidated schema snapshot or base migration + seeds via psql:
psql "$SUPABASE_DB_URL" -f supabase/migrations/0001_init_schema.sql
psql "$SUPABASE_DB_URL" -f supabase/seed/0001_seed.sql
```

### 4. Seed Staff Accounts

To configure initial administrative roles (Owner, Branch Managers):

```bash
# Run the staff provisioning script
node seed-staff.js
```

### 5. Running in Development Mode

Run the individual applications concurrently or separately using the root scripts:

```bash
# Run API server (http://localhost:5000)
npm run dev:api

# Run Customer Web Storefront (http://localhost:5173)
npm run dev:web

# Run Admin & POS Portal (http://localhost:5174)
npm run dev:admin
```

---

## Workspace Scripts Reference

| Command | Action |
| :--- | :--- |
| `npm run dev:api` | Starts the Express API server with `tsx watch` for hot-reloading |
| `npm run dev:web` | Starts the Vite dev server for the customer-facing storefront |
| `npm run dev:admin` | Starts the Vite dev server for the Admin & POS dashboard |
| `npm run build` | Builds all packages and applications for production |
| `npm run lint` | Runs ESLint checks across all monorepo workspaces |

---

## Production & Docker Deployment

A multi-stage production Dockerfile is included for containerizing the API server with pre-configured headless Chromium dependencies for Puppeteer invoice generation:

```bash
# Build the Docker image
docker build -t secondeye-api:latest .

# Run the container
docker run -d \
  -p 5000:5000 \
  --env-file apps/api/.env \
  --name secondeye-api \
  secondeye-api:latest
```

The frontend applications (`apps/web` and `apps/admin`) compile to static assets (`dist/`) via `npm run build` and can be hosted on Cloudflare Pages, Vercel, Netlify, or an Nginx web server.

### Production HTTP Headers for Virtual Try-On (`/virtual-try-on`)
Because no `Permissions-Policy` or `Content-Security-Policy` headers are bundled in the frontend repository, ensure your hosting provider / CDN (e.g., Cloudflare Transform Rules, Vercel, or Nginx) does not block camera access on `apps/web`:
* **Permissions-Policy**: Set `Permissions-Policy: camera=(self), microphone=(), geolocation=()` (do **not** use `camera=()`, which blocks `getUserMedia` in production).
* **HTTPS**: Serve the storefront over HTTPS so `navigator.mediaDevices.getUserMedia` is available in browsers.
* **Content-Security-Policy** (if configured at the edge): Ensure `script-src` allows `'wasm-unsafe-eval'` and `blob:`, and `media-src` / `img-src` allow `mediastream:` and `blob:` for MediaPipe WASM and live webcam streams.

---

## Architectural Notes & Guidelines

* **Schema Decisions & Fixes**: Before making database or schema alterations, consult [`docs/schema-decisions.md`](docs/schema-decisions.md) which documents critical architectural resolutions (e.g., partial unique index soft-deletes, inventory transaction triggers, GST pre-tax pricing, and role-based policies).
* **Inventory Transactions**: All stock deductions and additions are processed through the `apply_inventory_transaction()` PostgreSQL trigger. Direct manual edits to `available_quantity` without an audit log are rejected by database constraints.
* **Pricing & Taxation**: Product MRP and selling prices are stored pre-tax. CGST, SGST, and IGST calculations are handled deterministically at order placement and in offline billing using `@secondeye/utils`.

---

## License

Proprietary software. All rights reserved by **SecondEye Opticals**.
