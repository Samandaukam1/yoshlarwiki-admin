# YoshlarWiki 2.5 release checks

Production baseline: admin ddabace, public 093477e.
Source backup: /Users/mac/Documents/yoshlarwiki-admin/backups/20261205 (git bundles plus pending user diff).
Production database backup must be verified BEFORE any migration or bulk changes.
Existing photos, certificates, IDs, URLs and design must be retained.

- [x] Verified fresh database/Storage backup (33 tables, 1228 rows, 682 objects) and offline schema rehearsal
- [x] Membership: 1 year, freeze/archive/restore, legacy account provisioning
- [x] Independent VIP: 1/3/6 months, edit every 30 days, server authorization
- [x] Existing login + member header + 12 cabinet sections
- [x] Articles: submission, moderation, public numeric URLs, author profile
- [x] Likes, unique views, statistics, saved items, notifications
- [x] Posts section and edit controls migrated from candidates
- [x] Unified conservative text processing, scan/fix with snapshots
- [x] Editable questionnaire portrait prompt
- [x] Remove manual candidate creation, dictionary UI, media UI
- [x] Dynamic administrator Telegram and membership pricing
- [x] Role matrix tests, build and mobile/desktop verification
- [x] Migration dry run, production deploy and smoke tests

Deployment configuration required (before release):
- Admin `CRON_SECRET`, also used for one-time `/api/maintenance` initialization.
- Identical private `COMMUNITY_SHARED_SECRET` in admin and user projects; signs real visitor counters.
- Install Supabase `pg_cron` job from the second migration; verify its next run.
- Provision existing published members via maintenance after migration; existing accounts are untouched.
- Fresh logical/database backup and Storage backup must precede migration.

Completed local validation:
- Admin and public production builds passed (before final rollout configuration).
- PGlite migration applies twice; lifecycle, ordinary/VIP access, cooldown, rollback, likes, moderation notifications, view deduplication and anonymous RLS passed.
- Actual backup schema/data rehearsed offline; profile IDs, URLs, photos, certificate IDs/codes and account logins/hashes preserved.
- Mobile (354px CSS viewport) and desktop (1163px) cabinet layouts checked; ordinary member edit/submission locked and VIP article editor visible.
- Temporary UI test route removed.
- Private production `CRON_SECRET` and shared counter signing secret configured; no values stored in Git.
- Persistent backup: /Users/mac/Documents/yoshlarwiki-admin/backups/20261205/full/manifest.json

Production rollout (2026-12-05):
- Core migration applied successfully in Supabase; minute cron active.
- Public release 8f9edb3 promoted to yoshlarwiki.uz.
- Admin release c114922 plus proxy correction 8b07733 deployed to yoshlarwiki-admin.vercel.app.
- Maintenance initialization returned HTTP 200 JSON {ok:true}.
- Both main branches pushed to Samandaukam1 GitHub repositories.
- Role/cooldown/atomicity checks above were isolated local tests, not impersonation of live members.
- New provisioned accounts use unrecoverable generated password hashes; use the admin one-time password reset to hand out access.
