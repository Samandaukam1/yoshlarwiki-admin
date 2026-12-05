# YoshlarWiki 2.5 release checks

Production baseline: admin ddabace, public 093477e.
Source backup: /Users/mac/Documents/yoshlarwiki-admin/backups/20261205 (git bundles plus pending user diff).
Production database backup must be verified BEFORE any migration or bulk changes.
Existing photos, certificates, IDs, URLs and design must be retained.

- [x] Verified fresh database/Storage backup (33 tables, 1228 rows, 682 objects) and offline schema rehearsal
- [ ] Membership: 1 year, freeze/archive/restore, legacy account provisioning
- [ ] Independent VIP: 1/3/6 months, edit every 30 days, server authorization
- [ ] Existing login + member header + 12 cabinet sections
- [ ] Articles: submission, moderation, public numeric URLs, author profile
- [ ] Likes, unique views, statistics, saved items, notifications
- [ ] Posts section and edit controls migrated from candidates
- [ ] Unified conservative text processing, scan/fix with snapshots
- [ ] Editable questionnaire portrait prompt
- [ ] Remove manual candidate creation, dictionary UI, media UI
- [ ] Dynamic administrator Telegram and membership pricing
- [ ] Role matrix tests, build and mobile/desktop verification
- [ ] Migration dry run, production deploy and smoke tests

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
