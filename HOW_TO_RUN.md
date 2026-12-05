# How to run DeliGo (Team 118) on your computer

The website is two parts: a Node.js API (`server/`) that calls the Milestone 2 procedures on
SQL Server, and the web pages (`web/`). You need **SQL Server** (Express is fine), **SSMS**,
and **Node.js 24 LTS** (<https://nodejs.org>).

## 1. Database (SSMS)

Run these in order, each as a whole file:

1. The given Milestone 2 database script.
2. The given `seed_data.sql`.
3. **`Team_118.sql`** (our read-only helpers: views and functions only, nothing in Milestone 2 is changed).
4. **`database/local_login.sql`**: first change the two values at the top (your database name and
   a password you choose), then execute. It creates the login `deligo_local`, which may only
   EXECUTE procedures/functions and SELECT.

## 2. Let Node.js reach SQL Server (one time)

Node.js connects over TCP with a SQL login, which SQL Server Express turns off by default.

1. **SQL Server Configuration Manager** → *SQL Server Network Configuration* → *Protocols for
   SQLEXPRESS* → **TCP/IP: Enabled**. Open TCP/IP → *IP Addresses* tab → at the bottom, **IPAll**:
   clear *TCP Dynamic Ports* and set **TCP Port = 1433**.
2. **SSMS** → right-click the server → *Properties* → *Security* →
   **SQL Server and Windows Authentication mode**.
3. Restart the service: Configuration Manager → *SQL Server Services* → *SQL Server (SQLEXPRESS)* → Restart.

## 3. API

In `server/`, copy `.env.example` to `.env` and set:

```
DB_SERVER=localhost
DB_PORT=1433
DB_NAME=<your database name>
DB_USER=deligo_local
DB_PASSWORD=<the password from step 1.4>
DB_ENCRYPT=false
DB_TRUST_CERT=true
DB_CLOCK=local
JWT_SECRET=<any 32+ random characters>
CORS_ORIGIN=http://localhost:5173
PORT=4000
```

Then, in a terminal in `server/`:

```
npm install
npm run dev
```

It prints `API listening on :4000`. Check <http://localhost:4000/api/health>: it should say `"db":true`.

## 4. Website

In a second terminal in `web/`:

```
npm install
npm run dev
```

Open <http://localhost:5173>.

## Accounts from seed_data.sql

| Role | Username | Password |
|---|---|---|
| Super Admin | mona.hassan | Pass@001 |
| Partner | tarek.fouad | Pass@004 |
| Rider | ali.ibrahim | Pass@012 |
| Customer | ahmed.salem | Pass@017 |

Pick the role on the sign-in page. New customers, partners and riders can also register there.

## If something goes wrong

* **The site keeps saying the server is "waking up", or health shows `"db":false`**: the API cannot reach SQL Server. Check step 2
  (TCP/IP on port 1433, mixed authentication, service restarted) and the values in `server/.env`.
* **Login failed for user `deligo_local`**: the password in `.env` differs from the one in
  `local_login.sql`, or step 2.2 was skipped.
* **Port already in use**: change `PORT` in `server/.env`, and before `npm run dev` in `web/`
  run `$env:VITE_API_URL="http://localhost:<port>"` (PowerShell).
