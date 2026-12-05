# DeliGo · Night District

Databases I, Winter 2026 · Milestone 3 · **Team 118**

A food and pharmacy delivery website on top of the DeliGo database project (Databases I, Winter 2026,
Milestone 3). Customers browse restaurants and pharmacies with photos, search, fill a bag from several
places at once, check out and track their orders. As an extra, they can also walk a 3D night city
built from the same data and step into any business. Partners, riders and admins each have their own workspace. Every screen reads from and writes to the SQL Server
database through the Milestone 2 procedures, functions and views.

```
GitHub Pages (web/)  ──HTTPS + JWT──▶  Render (server/, Node API)  ──TLS──▶  Azure SQL Database
 React site + 3D city                   calls Milestone 2 procedures         Milestone 2 schema + seed
```

* **web/**: Vite, React 19, TypeScript, Tailwind, React Three Fiber. Photos of restaurants and
  dishes are free Unsplash photos (Unsplash License), loaded from images.unsplash.com and matched
  to each business and product by its name and category (`web/src/lib/photos.ts`); the database is
  unchanged. The optional 3D city at `#/city` is generated from the database: each zone is a
  district, each business a building whose look comes from its type, cuisine and name.
* **server/**: Node 24 + Express. It is the only thing that talks to SQL. It signs in with a
  least-privilege database user that can only EXECUTE procedures/functions and SELECT views.
* **database/**: the Milestone 2 scripts prepared for Azure SQL, plus read-only helpers.

## Database changes

The Milestone 2 tables, procedures, functions, views and seed data are **unchanged**.
`01_schema_azure.sql` and `02_seed_azure.sql` are the original scripts with only the
`CREATE DATABASE` / `USE` lines removed (Azure SQL creates the database in the portal and does not
support `USE`). Two scripts are added:

| Script | What it adds | Why |
|---|---|---|
| `04_team_helpers.sql` | Read-only views/functions prefixed `t_` (city listing, menus incl. unavailable items, reviews, order items, ownership checks) | The website needs a few read shapes Milestone 2 did not expose. They only SELECT; no business logic is rewritten. Re-runnable. |
| `05_app_user.sql` | Database user `deligo_app` with EXECUTE + SELECT, and DENY INSERT/UPDATE/DELETE/ALTER | The API can only change data through the Milestone 2 procedures. |

`03_smoke_test.sql` runs a full order inside a transaction and rolls it back.

## Course rules, as implemented

* Every action calls its Milestone 2 procedure or function (`Checkout_Cart`, `Add_To_Cart`,
  `Approve_Business`, `Mark_Delivered`…). The API validates input and maps return codes to the
  friendly messages of Table 3.1; it never re-implements their logic.
* Logins use the Milestone 2 login functions as written (passwords stay as the schema defines them).
* All four roles: customer, partner, rider, admin (Super Admin / Zone Admin).
* No browser storage stands in for data. The browser keeps only the session token and display
  preferences (graphics quality, tutorial seen).

## Run it locally

**Step-by-step for graders: [HOW_TO_RUN.md](HOW_TO_RUN.md)** (given scripts → `Team_118.sql` → `database/local_login.sql` → `npm run dev`).

Requirements: Node 24, a SQL Server database loaded with scripts 01, 02, 04 and 05.

```powershell
cd server; copy .env.example .env   # then fill in the values
npm install; npm run dev            # API on http://localhost:4000
```
```powershell
cd web; npm install; npm run dev    # website on http://localhost:5173
```

`node server/test/api.test.js` runs an end-to-end test of every role (89 checks). It changes data,
so run it on a development database only and reload the seed afterwards.

Deployment: see [DEPLOYMENT.md](DEPLOYMENT.md).
