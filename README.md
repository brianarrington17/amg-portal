# AMG Portal

Store stats and EOS scorecard portal for Arrington Management Group.
Phase 1: personal logins with access tiers, daily drive-thru stats, store boards.

Built with Next.js 16 (App Router) and Supabase (Postgres, Auth, row-level security).

## Access tiers

| Tier | Sees | Can do |
| --- | --- | --- |
| `company_admin` (Brian, Support Center) | All stores | Everything, manage people and goals |
| `multi_unit_leader` (Erin Edwards, Pat Moran) | Assigned stores | Log days; add/remove GMs and assistants at their stores |
| `general_manager`, `assistant_manager` | Their store | Log and edit days for their store |
| `maintenance` | Nothing drive-thru | (work orders, later phase) |

The database enforces these rules (see `supabase/001_initial.sql`), not just the app.

## One-time Supabase setup

1. **SQL Editor:** run `supabase/001_initial.sql`, then fill in emails and run `supabase/002_assign_people.sql` after inviting people.
2. **Authentication > Sign In / Providers:** turn off "Allow new users to sign up". Email provider stays on.
3. **Authentication > URL Configuration:** set **Site URL** to the live address (e.g. `https://amg-portal.vercel.app`) and add it, plus `http://localhost:3000`, to Redirect URLs.
4. **Authentication > Emails > Templates:** change the link in two templates so they land on this app:
   - **Invite user:** `<a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=invite">Accept the invite</a>`
   - **Reset password:** `<a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery">Reset your password</a>`
5. Invite people under **Authentication > Users > Invite user**. They click the email link, set a name and password, and land on the board.

To remove someone: `update public.profiles set active = false where lower(email) = lower('them@example.com');`
They are signed out on their next page load and the database refuses their requests.

## Deploy on Vercel

1. In Vercel, **Add New > Project**, import `amg-portal` from GitHub.
2. Add environment variables `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (values in `.env.example` / Supabase > Project Settings > API Keys).
3. Deploy, then put the Vercel address in Supabase's Site URL (step 3 above).

The app never needs the Supabase secret key.

## Local development

```bash
cp .env.example .env.local   # fill in the publishable key
npm install
npm run dev
```

## Pages

- `/` drive-thru board: company/leader/store totals for a day vs. speed goals, change vs. same day last week, missing stores, 14-day trend.
- `/entry` log or update a store's day.
- `/login`, `/auth/confirm`, `/auth/set-password` sign-in, invite and password reset.
