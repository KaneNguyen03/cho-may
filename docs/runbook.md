# Runbook

How Chợ Mây goes on the internet, what to look at each month, and how to bring it up somewhere else. Every step here is yours; agents never deploy, never touch Vercel or Neon, and never see a value you type.

The choices behind it are in [decisions](decisions.md): a change goes live when the coordinator merges into `main` (N7), only `main` deploys (N8), and both halves run in Singapore (N12).

## The first deploy

Labels were re-checked against GitHub's, Vercel's and Neon's documentation on 2026-12-22, not by clicking. If a screen differs, stop and ask rather than guess.

### Neon: the database

1. Sign in at `console.neon.tech` and press **New Project**.
2. **Project name**: `cho-may`. **Region**: AWS Asia Pacific (Singapore), `aws-ap-southeast-1`. It cannot be changed later.
3. Under **Services**, leave **Postgres database** on at version 18, the default, and leave the other services off. Press **Create project**. The Free plan asks for no card.
4. Optional, so the month's free hours last longest: in the sidebar, **Postgres database**, then **Computes**, then **Edit**. Set the maximum size to the smallest, 0.25, and press **Save**.

### Vercel: the site

5. Sign in at `vercel.com`, on the free **Hobby** plan. Before anything else: **Team Settings** (not Account Settings), then **Data Preferences**, and switch from Opt-In to Opt-Out. Vercel trains models on Hobby content until you do, and cannot take back what it has used.
6. Open `vercel.com/new`. If `cho-may` is not in the list, press **Adjust GitHub App Permissions** below it, or **Configure GitHub App** when the list is empty, and add `cho-may`.
7. On GitHub, in every case, even when `cho-may` was listed: your profile picture, **Settings**, **Applications**, **Installed GitHub Apps**, then **Configure** next to Vercel.
8. Under **Repository access** choose **Only select repositories**. Leave only `cho-may` selected and press **Save**. A Vercel project of yours that deploys another repository stops deploying when you take that repository away; keeping it is your choice.
9. Back on `vercel.com/new`, select `cho-may`. Change no setting: the repository's `vercel.json` sets the build. Press **Deploy**.
10. This first build fails with "build stopped: DATABASE_URL is not set". That is expected.

### Link them

11. In the Neon Console open **Integrations** and press **Add** under Vercel, then **Install from Vercel Marketplace**.
12. On Vercel press **Install**, choose **Link Existing Neon Account**, then **Continue**. When asked which projects may use it, give it the `cho-may` project only, not **All projects**.
13. In **Integrate Neon** pick the Vercel project `cho-may` and the Neon project `cho-may`. Leave **Production branch** as it is, the default branch. Pick its database and role.
14. Leave **Create a branch for your development environment** off. Leave **Automatically delete obsolete Neon branches** on. Press **Connect**, then **Done**.
15. Check: in the Vercel project, **Settings**, then **Environment Variables** in the sidebar, lists `DATABASE_URL` and `DATABASE_URL_UNPOOLED` for Production.

### Two secrets

16. On the same page add `CRON_SECRET`: **Name** `CRON_SECRET`, **Value** a random string of at least 32 characters made on your own machine, for example with `openssl rand -base64 32`. Tick **Production**; untick **Preview** and **Development**. Press **Save**.
17. Do the same for `IP_HASH_SECRET`, with a different random string. Later pull requests read both.

### Go live

18. Open **Deployments** in the sidebar. On the newest one press **⋯**, then **Redeploy**, and **Redeploy** again in the **Redeploy to Production** window.
19. When it finishes, find the public address: **Settings**, then **Domains**. It is the project's domain, like `cho-may.vercel.app`. A longer address with a random part, as in **Deployments**, belongs to one deployment and may ask strangers to sign in to Vercel.
20. Open that domain in a private tab on your phone. The home page shows with no Vercel sign-in: that is the public site.

### Worth knowing

- **Disconnect**, in the Neon integration's **Manage**, only stops it updating Vercel's variables. Neon says the branches stay.

## After the first deploy

Each answers one of the checks of plan PR 6. Put the domain of step 19 in place of `<address>`. Use a private tab, so that being signed in to Vercel cannot make a protected address look public.

- `https://<address>` shows the home page in Vietnamese, with no Vercel sign-in.
- `https://<address>/api/ready` says `ready`.
- On a computer, not the phone: `curl -sI https://<address>/vi | grep -i x-robots-tag` prints `x-robots-tag: noindex`. It prints the same for `https://<address>/hero-cho.jpg` and `https://<address>/no-such-page`.
- After a push to a branch other than `main`, **Deployments** shows no deployment for it.

## Every month

Past a free-tier limit a feature stops until the next month; nothing is charged. The limits are in [design](design.md), section 10.

- Vercel: **Usage** in the dashboard sidebar. Each metric has its own chart.
- Neon: the project's **Overview**, whose **Usage** panel shows **Compute**, **Storage**, **History** and **Network transfer** since the month began, up to an hour late. **Monitoring** in the sidebar has the graphs.

## When a build fails

A failed build leaves the previous deployment serving. Open the failed deployment in **Deployments** and read the last lines of its log. Match the first row that fits.

| The log says | What it means |
|---|---|
| `build stopped: DATABASE_URL is not set` | The integration is not linked, or not for Production: steps 11 to 15 |
| `build stopped: the template has no rows in …` | The merged change emptied the template; nothing was written. Revert it |
| `because:` and the word `quota` | Neon's free compute or transfer for the month is used up. The change is not at fault: do not revert it. Builds stop until the month turns, and the site keeps serving its pages. Neon's **Usage** shows it |
| `because:` and `password authentication failed`, `ENOTFOUND`, `ECONNREFUSED` or `ETIMEDOUT` | The build could not reach the database. The change is not at fault. If you changed anything in Neon, undo it or do steps 11 to 15 again. Then **Redeploy** |
| `build stopped: Failed query:` and a migration's SQL, then `because:` and a Postgres error | A migration of the merged change failed, and none of its migrations was applied. Revert the change |
| `build stopped:` after `migrations applied` | Writing the template failed and was rolled back. The migrations stay, and the previous deployment works with them. The rest of the line says why |
| An error after `template written` | `next build` failed; the database is migrated and still works with the previous deployment |

A database that is only asleep is not a cause: Neon wakes it within seconds when the build connects.

## Bringing the site up elsewhere

Vercel may remove a Hobby deployment. The repository and these steps are enough on any host with Node 26 and Postgres 18.

1. Create a Postgres 18 database and copy its connection string.
2. `git clone https://github.com/KaneNguyen03/cho-may.git && cd cho-may && npm ci`
3. `read -rs DATABASE_URL && export DATABASE_URL`, then paste the string and press Enter. It stays out of the shell's history. If the host gives a pooled and a direct string, do the same for `DATABASE_URL_UNPOOLED` with the direct one.
4. `npm run build:production` migrates, writes the template and builds.
5. `npm start -- -p 3000`, behind the host's HTTPS.
6. Set `CRON_SECRET` and `IP_HASH_SECRET` as in steps 16 and 17.
