# Runbook

How Chợ Mây goes on the internet, what to look at each month, and how to bring it up somewhere else. Every step here is yours; agents never deploy, never touch Vercel or Neon, and never see a value you type.

The choices behind it are in [decisions](decisions.md): a change goes live when the coordinator merges into `main` (N7), only `main` deploys (N8), and both halves run in Singapore (N12).

## The first deploy

Labels were re-checked against Vercel's and Neon's documentation on 2026-12-22, not by clicking. If a screen differs, stop and ask rather than guess.

### Neon: the database

1. Sign in at `console.neon.tech` and press **New Project**.
2. **Project name**: `cho-may`. **Region**: AWS Asia Pacific (Singapore), `aws-ap-southeast-1`. It cannot be changed later.
3. Under **Services**, leave **Postgres database** on at version 18, the default, and leave the other services off. Press **Create project**. The Free plan asks for no card.
4. Optional, so the month's free hours last longest: in the sidebar, **Postgres database**, then **Computes**, then **Edit**. Set the maximum size to the smallest, 0.25, and press **Save**.

### Vercel: the site

5. Open `vercel.com/new`. If `cho-may` is not in the list, press **Adjust GitHub App Permissions** below it, or **Configure GitHub App** when the list is empty. Under **Repository access** choose **Only select repositories**, add `cho-may` and press **Save**.
6. Select `cho-may`. Change no setting: the repository's `vercel.json` sets the build. Press **Deploy**.
7. This first build fails with "build stopped: DATABASE_URL is not set". That is expected.

### Link them

8. In the Neon Console open **Integrations** and press **Add** under Vercel, then **Install from Vercel Marketplace**.
9. On Vercel press **Install**, choose **Link Existing Neon Account**, then **Continue**. When asked which projects may use it, give it the `cho-may` project only, not **All projects**.
10. In **Integrate Neon** pick the Vercel project `cho-may` and the Neon project `cho-may`. Leave **Production branch** as it is, the default branch. Pick its database and role.
11. Leave **Create a branch for your development environment** off. Leave **Automatically delete obsolete Neon branches** on. Press **Connect**, then **Done**.
12. Check: in the Vercel project, **Settings**, then **Environment Variables** in the sidebar, lists `DATABASE_URL` and `DATABASE_URL_UNPOOLED` for Production.

### Two secrets

13. On the same page add `CRON_SECRET`: **Name** `CRON_SECRET`, **Value** a random string of at least 32 characters made on your own machine, for example with `openssl rand -base64 32`. Production only. Press **Save**.
14. Do the same for `IP_HASH_SECRET`, with a different random string. Later pull requests read both.

### Go live

15. Open **Deployments** in the sidebar. On the newest one press **⋯**, then **Redeploy**, and **Redeploy** again in the **Redeploy to Production** window.
16. When it finishes, open the address on your phone. It ends in `.vercel.app`.

### Worth knowing

- Vercel may use Hobby-plan content for model training unless you opt out: **Team Settings** (not Account Settings), then **Data Preferences**, then switch from Opt-In to Opt-Out.
- Uninstalling the Neon integration does not delete the database.

## After the first deploy

Each answers one of the checks of plan PR 6. Put your address in place of `<address>`.

- The home page loads on your phone, in Vietnamese.
- `https://<address>/api/ready` says `ready`.
- `curl -sI https://<address>/vi | grep -i x-robots-tag` prints `x-robots-tag: noindex`.
- After a push to a branch other than `main`, **Deployments** shows no deployment for it.

## Every month

Past a free-tier limit a feature stops until the next month; nothing is charged. The limits are in [design](design.md), section 10.

- Vercel: **Usage** in the dashboard sidebar. Each metric has its own chart.
- Neon: the project's **Overview**, whose **Usage** panel shows **Compute**, **Storage**, **History** and **Network transfer** since the month began, up to an hour late. **Monitoring** in the sidebar has the graphs.

## When a build fails

A failed build leaves the previous deployment serving. Open the failed deployment in **Deployments**: its log names the step that stopped.

| The log says | What it means |
|---|---|
| `build stopped: DATABASE_URL is not set` | The integration is not linked, or not for Production: steps 8 to 12 |
| `build stopped: the template has no rows in …` | The merged change emptied the template; nothing was written. Revert it |
| `build stopped:` and a database error | A migration failed; nothing after it ran. Migrations are reviewed SQL that the previous deployment's code still works with |
| An error after `template written` | `next build` failed; the database is migrated and still works with the previous deployment |

## Bringing the site up elsewhere

Vercel may remove a Hobby deployment. The repository and these steps are enough on any host with Node 26 and Postgres 18.

1. Create a Postgres 18 database and copy its connection string.
2. `git clone https://github.com/KaneNguyen03/cho-may.git && cd cho-may && npm ci`
3. `DATABASE_URL='<string>' npm run build:production` migrates, writes the template and builds. If the host gives a pooled and a direct string, put the direct one in `DATABASE_URL_UNPOOLED` as well.
4. `DATABASE_URL='<string>' npm start -- -p 3000`, behind the host's HTTPS.
5. Set `CRON_SECRET` and `IP_HASH_SECRET` as in steps 13 and 14.
