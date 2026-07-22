# admin (`apps/admin`)

Web-admin for CCMG — a **client-side React 19 SPA built with Vite** (React Router v7, Ant Design v6, TanStack Query,
craft.js course builder, Zustand). It is a workspace member of the Q-Broker pnpm/turbo monorepo.

> Stack note: `apps/admin` is a Vite SPA (NOT Next.js) per constitution **v3.1.0** (feature `027-admin-spa-vite`).
> Strict TypeScript (Constitution II) applies in full — this app is not the `mini-app` strict exception.

## Commands

| Command | What it does |
|---------|--------------|
| `pnpm --filter admin dev` | Vite dev server on http://localhost:3001 |
| `pnpm --filter admin build` | Production build → `apps/admin/dist/` |
| `pnpm --filter admin preview` | Serve the built `dist/` locally on 3001 |
| `pnpm --filter admin lint` | ESLint (flat config) |
| `pnpm --filter admin type-check` | `tsc --noEmit` (strict) |
| `pnpm --filter admin test` | vitest run |

## Configuration (`VITE_*`)

Configured at **runtime** via `window.__APP_CONFIG__` (see `public/env-config.js`, injected at container start by
`docker-entrypoint.sh`) with a build-time fallback via `import.meta.env.VITE_*`. Runtime values win and can change
**without rebuilding**. Keys (see `.env.example`): `VITE_API_URL`, `VITE_AWS_S3_CDN_URL`, `VITE_COURSE_ID_CO_SO`,
`VITE_COURSE_ID_CHUYEN_MON`, `VITE_SYSTEM_DOMAIN`. Resolution logic lives in `src/config/runtimeConfig.ts`.

API responses crossing the backend trust boundary are validated at runtime with `zod` at the `src/shared/api` seam
(Constitution II).

## Deployment

Multi-stage Docker → nginx serving static `dist/` with SPA-history fallback. Build context is the **repo root**:

```sh
docker build -f apps/admin/Dockerfile -t qbroker-admin .
```

`nginx.conf` applies `try_files … /index.html` (deep-link refresh works) and serves `/env-config.js` as a real file.

## Testing tooling

Uses **vitest** (Vite-native, shares the Vite transform) rather than the repo's jest (`mini-app`) / `node --test`
(`web`). This is a deliberate choice for a Vite SPA, not drift (see `specs/027-admin-spa-vite/research.md` R7).

## Re-vendoring from upstream (repeatable procedure)

This app was vendored from `tmp/ccmg-admin/ccmg-admin-page-fe` (upstream `dev`). To refresh to a newer upstream snapshot:

1. Replace `src/` and `public/` from the upstream tree; drop `*.bak`, the upstream `.git`, `package-lock.json`, and the
   upstream `.gitignore` (see `specs/027-admin-spa-vite/data-model.md` for the full file mapping).
2. Re-apply the env migration if upstream reverted it: `REACT_APP_*` → `VITE_*` in `src/config/runtimeConfig.ts` and any
   call sites (`import.meta.env.VITE_*`, keep `window.__APP_CONFIG__` precedence).
3. Reconcile `package.json` deps into pnpm (drop `react-scripts`/CRA-only; keep the workspace scripts + `zod`); run
   `pnpm install` at the root (single lockfile, `node-linker=isolated`).
4. `pnpm --filter admin type-check` — remediate strict errors (do not disable `strict`; the only sanctioned relaxation is
   `noUncheckedIndexedAccess`, tracked in `docs/tech-debt/admin-strict-followups.md`).
5. Re-add `zod` schemas for any new/changed API response shapes.
6. `pnpm run check` must exit 0 before merge.

Decisions and rationale: `specs/027-admin-spa-vite/{plan,research,data-model}.md`.
