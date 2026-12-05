# Deploying DeliGo (free tiers, works with your laptop off)

| Part | Host | Free tier notes |
|---|---|---|
| Website | GitHub Pages | Static files. Public repository. |
| API | Render, free web service | Sleeps after 15 min without visitors; the first visit after that waits about a minute. The site shows a "waking up" screen meanwhile. |
| Database | Azure SQL Database, free offer | 100,000 vCore-seconds + 32 GB per month. Pauses when idle, resumes on the next request. Choose **auto-pause when the limit is reached** so it can never bill you. |

Nothing secret goes into Git. The database password lives only in Azure and in Render's
environment settings. The website only knows the public API address.

Do the steps in order. Values you choose are written like `<this>`.

---

## 1. Azure SQL Database

1. Sign in at <https://portal.azure.com> (Azure for Students works and needs no credit card).
2. Search **Azure SQL** → **Create** → **SQL databases: Single database** → **Create**.
3. Find the blue banner **"Want to try Azure SQL Database for free?"** and click **Apply offer**.
   (If no banner appears, the free offer is not available on that subscription; stop and tell me.)
4. **Basics**
   * Resource group: create `deligo-rg`.
   * Database name: `DeliGo`.
   * Server: **Create new** → name `<deligo-yourname>` (this becomes `<deligo-yourname>.database.windows.net`),
     location **(Europe) Germany West Central** or any region near Egypt that the offer allows.
     Authentication: **Use SQL authentication**. Admin login `<sqladmin>` and a strong password.
     Keep this admin password in your password manager; it is only for loading the scripts.
   * **Behavior when free limit reached**: **Auto-pause the database until next month**.
5. **Networking**: Connectivity **Public endpoint**. Turn **Add current client IP address** to **Yes**
   (so your laptop can load the scripts). Leave "Allow Azure services" **No**.
6. **Review + create** → **Create**. Wait for "Deployment complete".

### Load the scripts (from your laptop, one time)

Open PowerShell in this project's folder. `sqlcmd` asks for the admin password itself, so it never
appears on screen or in history:

```powershell
$S = "tcp:<deligo-yourname>.database.windows.net,1433"
$U = "<sqladmin>"
```
```powershell
sqlcmd -S $S -d DeliGo -U $U -N -b -i database\01_schema_azure.sql
```
```powershell
sqlcmd -S $S -d DeliGo -U $U -N -b -i database\02_seed_azure.sql
```
```powershell
sqlcmd -S $S -d DeliGo -U $U -N -b -i database\04_team_helpers.sql
```
Optional check (it rolls itself back):
```powershell
sqlcmd -S $S -d DeliGo -U $U -N -b -i database\03_smoke_test.sql
```

Now create the API's own login. Choose a **different** strong password for `deligo_app`
(letters, digits and symbols, but no `'` quote). This prompt hides what you type:

```powershell
$sec = Read-Host "Password for deligo_app" -AsSecureString; $app = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec)); sqlcmd -S $S -d DeliGo -U $U -N -b -i database\05_app_user.sql -v APP_PASSWORD="$app"; Remove-Variable app, sec
```

Keep the `deligo_app` password for step 2. If the first command says the database is
unavailable, it is waking from pause; run it again after a few seconds.

## 2. GitHub repository

The repository holds the code only. `.gitignore` keeps `.env` files out.

1. Create a **public** repository, e.g. `deligo` (or let me create it and push for you; I'll ask first).
2. Push this project to its `main` branch.
3. Repository **Settings → Pages → Build and deployment → Source: GitHub Actions**.

## 3. Render (the API)

1. Sign up at <https://render.com> with your GitHub account (free plan, no card needed).
2. **New → Blueprint** → pick the `deligo` repository. Render reads `render.yaml`.
3. It asks for three values:
   * `DB_SERVER`: `<deligo-yourname>.database.windows.net`
   * `DB_PASSWORD`: the `deligo_app` password from step 1
   * `CORS_ORIGIN`: `https://<your-github-username>.github.io` (no path, no trailing slash)
4. **Apply**. The first build takes a few minutes. Note the URL, e.g. `https://deligo-api.onrender.com`.
5. Let Render through the Azure firewall:
   * Render: open the service → **Connect** (top right) → **Outbound** → copy the IP ranges.
   * Azure: open the SQL **server** (not the database) → **Security → Networking** → **Firewall rules**
     → **Add a firewall rule** for each range. A range written `74.220.48.0/24` means start
     `74.220.48.0`, end `74.220.48.255`; for a single address, start and end are the same. **Save**.
6. Open `https://<your-render-url>/api/health`. After up to a minute it should show
   `{"ok":true,"db":true,...}`. If `db` is false or you see "waking up", wait 30 seconds and reload;
   if it stays that way, re-check the firewall ranges and the password.

## 4. GitHub Pages (the website)

1. Repository **Settings → Secrets and variables → Actions → Variables → New repository variable**:
   name `VITE_API_URL`, value your Render URL (e.g. `https://deligo-api.onrender.com`, no trailing slash).
   It is a public address, not a secret.
2. **Actions → Deploy website to GitHub Pages → Run workflow** (it also runs on every push to `main`).
3. When it is green, the site is at `https://<your-github-username>.github.io/deligo/`.

## 5. After it is live

* The seed data contains demo accounts whose passwords are in the public seed script (for example the
  Super Admin `mona.hassan`). Anyone who reads the repository can sign in with them. If the site
  should not be open to that, sign in as each admin and change the password under **Password**.
* Azure portal → your database → **Overview** shows the remaining free vCore-seconds for the month.
* Updating: push to `main`. Render redeploys the API; the workflow republishes the website.

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| Site stays on "waking up" for over 2 minutes | Render URL in `VITE_API_URL` is wrong, or the service failed to start: check Render **Logs**. |
| `/api/health` shows `db:false` | Azure firewall is missing a Render range, or wrong `DB_SERVER` / `DB_PASSWORD`. |
| Browser console shows a CORS error | `CORS_ORIGIN` on Render must equal `https://<your-github-username>.github.io` exactly. |
| Login says the server is unreachable right after a quiet period | Normal cold start; it retries for you. |
| Orders fail with "outside opening hours" an hour or two off | Azure SQL runs on UTC, so `Checkout_Cart`'s hours check uses UTC. The seeded active businesses are open 24 hours and are not affected. |
