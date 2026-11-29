# Hosting and infrastructure

## Principle
**No manual changes in dashboards after the first setup.** Everything (build, deploy, database rules, schema) lives as files in the repository and is applied by GitHub Actions on push. The owner explicitly wants to avoid manual steps that could go wrong.

## Now: GitHub + GitHub Pages
- Code, history, issues and CI all on GitHub.
- `.github/workflows/deploy.yml`: on every push to `main` it installs, type-checks, runs the tests and the findability floors (in a parallel job), builds the Vite app into `dist/`, and deploys it to GitHub Pages. **If anything fails, nothing is deployed.** The findability table appears in each run's summary.
- One-time setup: repository → Settings → Pages → Build and deployment → Source: **GitHub Actions**.
- The Vite `base` is `/MachineGame/` (the repository name). Change it in `vite.config.ts` if the repository is renamed or a custom domain is added.
- Up to phase 3 the game needs no server: progress lives in localStorage, levels are shared through URL fragments, and machines move as exported files.

## Later (phase 4): Firebase
Chosen for **built-in authentication** (Google sign-in). Authentication is the riskiest part to build yourself.
- Firestore for progress, saved machines, published levels and likes.
- `firestore.rules` and `firestore.indexes.json` live in the repo and deploy from CI with the Firebase CLI. A service-account key goes in GitHub Secrets, never in the repo.
- The free (Spark) plan has daily read and write quotas. **Cloud Storage now requires the paid Blaze plan**, so thumbnails and GIFs need either Blaze or a different store. Re-check current pricing when this phase starts.

## Alternative considered: Cloudflare (Workers static assets + D1)
One account for hosting, an API and an SQLite database, with a generous free tier and Wrangler deploys from CI. The downside: no built-in authentication. It's a good choice if the owner prefers to keep everything in one place and cheap. Re-evaluate at phase 4.

## Rejected for now
- Vercel and Supabase: the owner has accounts with limits there and doesn't want to manage more.
- A self-hosted server (VPS, PocketBase): too much operational work for this project.
