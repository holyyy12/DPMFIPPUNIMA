# DPM FIPP UNIMA Digital Institutional Platform

Greenfield implementation based on PRD v3.0 FINAL and MIS v1.0 FINAL. This repository contains the public portal, admin management system, Supabase schema source of truth, security controls, and release evidence.

## Non-negotiable isolation

- Use only a newly created Supabase project owned by the user.
- Never request, inspect, copy, or connect to the legacy DPM Supabase/Auth/Storage/Vercel environment.
- Every remote Supabase command must pass `scripts/assert-project-ref.mjs`.
- Real secrets belong in the deployment secret manager, never in source or `NEXT_PUBLIC_*` variables.
- Non-production data must be synthetic.

## Local verification

Copy `.env.example` to `.env.local`, keep `APP_ENV=local`, and leave placeholders until a new project is provisioned. Run `pnpm check` for environment, migration, type, unit, and production-build gates.

## Notifications

Device notifications and reporter email stay hidden until they are configured. Set these in the deployment secret manager:

- `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY`, created once with `node scripts/generate-vapid-keys.mjs`. New keys disconnect every device.
- `EMAIL_PROVIDER_API_KEY` (Brevo) and `EMAIL_FROM`, a sender address verified in Brevo.
- `SUPABASE_SERVICE_ROLE_KEY` and `NEXT_PUBLIC_SITE_URL`, needed by both. Public forms also need the service role key: once migration `20261224090000` is applied the database refuses submissions without it. `/api/health` must answer `"serverKey":"ready"` before that migration is applied.

- `CRON_SECRET`, any long random value, lets the daily Vercel cron job (`/api/cron/deliver`) send the morning reminder.

Messages wait in `public.jobs` and are sent while the server handles a submission, report, or admin action. "Lupa kata sandi" uses the same email settings.

### Member accounts

Students log in at `/masuk` with Google only, and need an account only to comment. An account without a role has no admin access. Anonymous comments keep their author in `public.comments.author_profile_id`, which no API role can read. Admins register at `/daftar-akun`; a Super Admin compares the registration code before confirming.

Set these in the Supabase dashboard under Authentication:

- Email: keep "Confirm email" on, so nobody can open an account with an address that is not theirs. Set the minimum password length to 8 for admins.
- URL configuration: site URL, plus `/auth/callback` of the live site and of `http://localhost:3111` as redirect URLs.
- Google: client ID and secret from Google Cloud. Students cannot log in until this provider is on.

The database job `dpm-ddas-reminder` tells handlers at 08.00 WITA on working days which D-DAS cases still wait for an answer.

## Current release boundary

The UI is deployable as a private preview. Production data operations remain disabled until the user provisions and allowlists the new Supabase project, enables admin MFA, applies all migrations on a fresh database, and completes the release evidence in `docs/traceability/requirements.md`.
