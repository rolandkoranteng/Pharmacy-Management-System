# PharmaCare — Offline Pharmacy Management System

100% offline single-branch pharmacy POS, inventory, batch & expiry tracking, prescriptions, accounting, and reporting system built with **Next.js 16**, **React 19**, **Electron**, **Prisma**, and **SQLite**.

---

## Features

- **Counter POS & Sales (`/dashboard/sales/pos`, `/dashboard/sales`, `/dashboard/sales/returns`)**
  - Fast point-of-sale checkout with batch-aware stock deduction, discounts, tax calculation, cash/mobile money/card/insurance/bank transfer settlements, partial payments, printable receipts, and stock-restocking sales returns.
- **Inventory & Batch Expiry Control (`/dashboard/inventory/*`)**
  - Batch-level stock tracking (`MedicineBatch`), low-stock watch (`<= reorderLevel`), expired and expiring-soon alerts configurable via lead days, expired batch write-offs, stock adjustments, and complete movement audit trails (`StockMovement`).
- **Medicines & Master Data (`/dashboard/medicines/*`, `/dashboard/master-data/*`)**
  - Full medicine catalog with SKU/barcode/prescription flags plus CRUD management for Therapeutic Categories, Dosage Forms, Pack Units, and Payment Methods.
- **Purchases, Suppliers & Customers (`/dashboard/purchases/*`, `/dashboard/suppliers/*`, `/dashboard/customers/*`)**
  - Purchase orders, batch receiving into inventory, supplier payable balances, customer profiles (including allergy notes), and purchase histories.
- **Prescriptions (`/dashboard/prescriptions/*`)**
  - Prescription recording, clinical details, and dispensing workflow linked directly to POS sales.
- **Accounting & Financial Reports (`/dashboard/accounting/*`, `/dashboard/reports/*`)**
  - Income & expense ledger, receivable/payable payment settlement, Profit & Loss statement, and dedicated Sales, Inventory, Purchases, Expiry, Customer, and Financial reports.
- **Security, Audit Logs, Notifications & Settings (`/dashboard/notifications`, `/dashboard/activity-logs`, `/dashboard/settings`)**
  - First-run Admin onboarding (`/auth/login`), Argon2id password hashing, offline recovery keys and password reset (`/auth/forgot-password`, `/auth/reset-password`), persistent database sessions, RBAC (`ADMIN`, `PHARMACIST`, `CASHIER`), user activation/deactivation, sidebar Stock & Expiry Watch banner, SQLite database backup/restore, and auto-backup configuration.

---

## Tech Stack

- **Frontend:** Next.js 16.4 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS v4, shadcn/ui, Lucide Icons, Recharts, `next-themes`
- **Desktop Runtime:** Electron 45 + `electron-builder` (Windows NSIS installer / standalone `.next` bundle)
- **Backend & Database:** Shared TypeScript services (`electron/services/*.ts`), Next.js Route Handlers (`app/api/**`), Electron IPC (`electron/preload.ts`), Prisma ORM + SQLite
- **Auth & Validation:** Argon2 (`argon2`), Zod (`zod`)
- **Testing:** Vitest (`tests/pharmacare.test.ts`)

---

## Architecture Overview

PharmaCare uses a shared SQLite service layer (`electron/services/`) that powers both runtime modes:

1. **Electron Desktop Mode (`window.pharmaAPI`):** Calls IPC handlers (`electron/ipc/*.ts`) exposed securely through `electron/preload.ts`.
2. **Web / Browser Mode:** Calls Next.js App Router API routes (`app/api/**/*.ts`) using HTTP session authentication (`lib/server-auth.ts`).

On startup, `initializeDatabase()` in `electron/database/initialize.ts` automatically:
- Applies pending SQL migrations from `prisma/migrations/`.
- Seeds baseline `PharmacySettings` and starter `Category` and `MasterOption` records if those tables are empty (never overwriting existing user data).

---

## Getting Started

### Prerequisites

- **Node.js** (v20+ recommended) and **npm**
- Windows environment if packaging the desktop Windows installer (`pack:win` / `dist:win`)

### Installation

```bash
cd stackly
npm install
```

No `.env` is required. Every mode (web dev, Electron, Vitest) resolves its SQLite file at runtime in `electron/database/prisma.ts`:

- Default: `%APPDATA%PharmaCaredatabasepharmacare.db` (Windows), shared by `npm run dev` and the desktop app.
- Override with `PHARMACARE_DB_PATH` (a database file) or `PHARMACARE_APPDATA_DIR` (the whole data folder, which Vitest uses for an isolated temp database).

Never put credentials in `.env`: the packaging scripts strip `.env*` from the installer, but secrets belong in a password manager.

### Development

Run the Next.js web application:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser. On first launch with no users in SQLite, `/auth/login` guides you through creating the initial Admin account and saving its offline recovery key.

Run the full Electron + Next.js desktop app in development:

```bash
npm run dev:desktop
```

---

## Available Scripts

Run inside `stackly/`:

| Script | Description |
| --- | --- |
| `npm run dev` | Start the Next.js development server on port 3000 |
| `npm run dev:desktop` | Start Next.js dev server, compile Electron TypeScript, and launch Electron |
| `npm run build` | Run Next.js production build |
| `npm run build:next` | Build Next.js and prepare `.next/standalone` bundle |
| `npm run build:electron` | Compile `electron/` TypeScript sources (`tsconfig.electron.json`) |
| `npm run build:desktop` | Generate icons, build `.next/standalone`, and compile Electron |
| `npm run pack:win` | Create unpacked Windows desktop build via `electron-builder` |
| `npm run dist:win` | Build Windows NSIS installer into `release/` |
| `npm test` | Run Vitest offline SQLite backend integration suite (`tests/pharmacare.test.ts`) |
| `npm run lint` | Run ESLint |
| `npx tsc --noEmit` | Run full TypeScript typecheck |

---

## Releasing an Update

Installed copies check the public `pharmacare-releases` GitHub repository 30 seconds after opening and every 4 hours. They download a new version in the background and install it on "Restart to update" or when the app is closed. Versions before 1.0.1 have no updater and need one manual install.

1. Raise the version: `npm version patch --no-git-tag-version`. Devices ignore a release whose version is not higher.
2. Run `npm test`, then `npm run dist:win`.
3. Install `release/PharmaCare-Setup.exe` on a test computer and check it.
4. In `pharmacare-releases`, create a release tagged `v` plus the version (for example `v1.0.2`) and attach these files from `release/`: `PharmaCare-Setup.exe`, `PharmaCare-Setup.exe.blockmap`, `latest.yml`. All three must come from the same build.
5. Publish it as the latest release, not a draft or pre-release.

To undo a bad release, publish a fixed version with a higher number. Never edit a migration that has shipped. Before applying new migrations, the app saves a copy of the database in `%APPDATA%\PharmaCare\backups\safety`. Update activity is logged in `%APPDATA%\PharmaCare\logs\startup.log`.

---

## Project Structure

```text
stackly/
├── app/
│   ├── api/                 # Next.js REST endpoints backed by SQLite services
│   ├── auth/                # Login, initial admin setup, password recovery & reset
│   └── dashboard/           # POS, medicines, inventory, purchases, accounting, reports, settings
├── components/
│   ├── pharma/              # Shared PharmaProvider context, UI kit, views, forms
│   └── ui/                  # shadcn/ui primitives
├── electron/
│   ├── database/            # SQLite initialization, migration runner, Prisma client
│   ├── ipc/                 # Electron IPC handlers
│   ├── services/            # Core business logic (auth, sales, inventory, reports, settings, backup)
│   ├── main.ts              # Electron main process
│   └── preload.ts           # Context-isolated window.pharmaAPI bridge
├── lib/                     # Client auth helpers, shared types, formatting utilities
├── prisma/
│   ├── migrations/          # SQLite SQL migrations
│   └── schema.prisma        # Database schema
├── scripts/                 # Standalone Next.js bundling & Electron desktop helpers
├── tests/                   # Vitest SQLite integration test suite
└── types/                   # Electron IPC TypeScript declarations (pharma-api.d.ts)
```
