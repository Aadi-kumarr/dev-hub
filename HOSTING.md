# Hosting the hub and its apps for free

One public address (the hub, on Vercel) is the front door. It signs you in and quietly
forwards `/apps/fintra`, `/apps/throttle` and `/apps/nivesh` to each app. The browser sees one
site, so one login covers everything.

| Piece | Where | Free tier |
| --- | --- | --- |
| Hub + login | Vercel (`dev-hub` repo, root directory `hub`) | Vercel Hobby |
| Fintra | Vercel (`fintra` repo) | Vercel Hobby |
| Throttle | Vercel (`throttle` repo) | Vercel Hobby |
| Nivesh | Render, as a Docker web service (`Nivesh-control-room` repo) | Render free |
| Fintra, Nivesh and login data | MongoDB Atlas | M0, 512 MB |
| Throttle data | Neon Postgres | free plan |

Do the steps in this order. Each one gives you something the next one needs.
Put every secret (connection strings, `AUTH_SECRET`) into the hosts' dashboards or your own
terminal. Never into chat, git or a file in the repo.

## 0. Your shared secret

All apps and the login must use the same `AUTH_SECRET`. The one on your computer is in
`hub/server/.env`. Copy that value into each host's environment variables below.
Hosted, you can also use a different one, as long as every piece gets the same value.

## 1. MongoDB Atlas

1. Create a free cluster (M0). Pick the region closest to you (Mumbai if offered).
2. Database Access: add a user with a strong password.
3. Network Access: allow `0.0.0.0/0`. Vercel and Render use changing addresses, so a fixed
   allow-list isn't possible on free plans. The password and the user's limited rights are
   what protect the database.
4. Connect, Drivers: copy the connection string. This is `MONGO_URL`.

Atlas M0 has **no automatic backups**. See "Backups" at the end.

## 2. Neon Postgres (for Throttle)

1. Create a free project. Use the region closest to you.
2. Copy the **pooled** connection string. This is `DATABASE_URL` (it ends in `?sslmode=require`).

## 3. Move your data (before anyone signs up on the hosted site)

The `hub` database holds the accounts. If you already created your account locally, copying
`hub` moves it, so you sign in on the hosted site with the same email and password and stay the
first user. Don't sign up again there.

Do this now, so your first hosted account finds your data waiting.

MongoDB (needs the MongoDB Database Tools; run in PowerShell, with your own Atlas string):

```
mongodump --uri="mongodb://localhost:27017" --db=fintra --out=dump
mongodump --uri="mongodb://localhost:27017" --db=nivesh --out=dump
mongodump --uri="mongodb://localhost:27017" --db=hub --out=dump
mongorestore --uri="<your Atlas connection string>" dump
```

Postgres (needs the PostgreSQL client tools):

```
pg_dump --no-owner --no-privileges "<your local DATABASE_URL>" -f throttle.sql
psql "<your Neon connection string>" -f throttle.sql
```

Delete `dump/` and `throttle.sql` afterwards. They hold your data and are not in git.

## 4. Fintra on Vercel

New Project, import the `fintra` repo. Environment variables:

- `MONGO_URL` Atlas string
- `DB_NAME` `fintra`
- `AUTH_SECRET` your shared secret
- `BASE_PATH` `/apps/fintra`

Do not set `BACKUP_DIR`. Deploy, then note the project's address, for example
`fintra-yourname.vercel.app`.

## 5. Throttle on Vercel

New Project, import the `throttle` repo. Project Settings: Node.js version 22.x.
Environment variables:

- `DATABASE_URL` Neon string
- `AUTH_SECRET` your shared secret
- `BASE_PATH` `/apps/throttle`

Deploy and note the address.

## 6. Nivesh on Render

New, Blueprint (or Web Service with Docker), pick the `Nivesh-control-room` repo. It reads
`render.yaml`. Fill in the two blank values: `MONGO_URL` and `AUTH_SECRET`. Deploy and note the
address, for example `nivesh-xxxx.onrender.com`.

## 7. The hub on Vercel

1. In `hub/vercel.json`, replace the three placeholders with the addresses from steps 4 to 6,
   without `https://`:
   `REPLACE-WITH-FINTRA-HOST`, `REPLACE-WITH-THROTTLE-HOST`, `REPLACE-WITH-NIVESH-HOST`.
   Commit and push.
2. New Project, import the `dev-hub` repo, set **Root Directory** to `hub`.
   Environment variables:
   - `MONGO_URL` Atlas string (the login uses database `hub`)
   - `AUTH_SECRET` your shared secret
   - `AUTH_COOKIE_SECURE` `true`
3. Deploy. This address is the one you open and install on your phone.

If the Fintra or Throttle pages come back as a Vercel login page through the hub, open each
of those two projects: Settings, Deployment Protection, and turn it off for Production.

## 8. First sign-in

Open the hub address, click **Create account**, and sign up. The first account gets all the
data you restored in step 3. Then open each app from the hub and check it.

## 9. Keep Nivesh awake

Render's free tier puts a service to sleep after 15 idle minutes, and waking takes up to a
minute. A free UptimeRobot monitor that requests
`https://<hub address>/apps/nivesh/api/health` every 5 minutes keeps it awake. Render's
free monthly hours are enough for one always-on service.

## Backups

- **Atlas has no automatic backups on the free tier.** Every week or so, run `mongodump`
  against Atlas from your computer and keep the result somewhere safe.
- **Fintra:** Export Backup downloads a copy through the browser.
- **Nivesh:** its snapshot files live on Render's disk, which is wiped on every restart or
  deploy. Treat them as temporary. There is no download button yet, so rely on `mongodump`.
- **Throttle:** the Download CSV links export each vehicle. For a full copy use `pg_dump`.

## Known limits of free hosting

- Yahoo Finance sometimes refuses requests from cloud servers. If Nivesh prices stop
  updating, set those instruments to a manual price.
- Free tiers can change their limits. Check each provider's current terms.
- Anyone who learns `MONGO_URL` or `AUTH_SECRET` can read your data or forge logins, so
  keep both out of git and out of chat. If either leaks, change it everywhere.
