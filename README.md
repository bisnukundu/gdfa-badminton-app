# GDFA Badminton Club

Mobile-friendly membership, monthly dues, and expense approval app for the Greater Dinajpur badminton group. The interface is in Bengali and uses a compact court-inspired GDFA palette.

## Run the demo

```sh
npm ci
npm run dev
```

Without Supabase credentials, the app opens on the login/register screen. Use the clearly marked demo preview link to enter **DEMO DATA** mode. Sample names and amounts are illustrative, local to this browser, and are not real club accounts.

## Connect a Supabase project

1. Create a Supabase project and open its SQL Editor.
2. Run [`supabase/migrations/202612140001_initial_schema.sql`](supabase/migrations/202612140001_initial_schema.sql), then [`supabase/migrations/202612150001_dashboard_summary.sql`](supabase/migrations/202612150001_dashboard_summary.sql).
3. Copy `.env.example` to `.env.local`; fill in the project URL and the publishable/anon key. Never put the `service_role` key in this browser app.
4. In Supabase Auth settings, configure the site's allowed redirect URLs and decide whether new accounts must confirm their email.
5. Start the app again. The header should show **LIVE DATA** and unauthenticated users will see the sign-in/register page.
6. Register the intended owner account. In Supabase SQL Editor, promote that account to the first main admin (replace the email):

   ```sql
   update public.profiles
   set role = 'main_admin', membership_status = 'active'
   where id = (select id from auth.users where email = 'owner@example.com');
   ```

7. The owner can approve member registrations, set a monthly fee and payment numbers, generate the current month's dues, review payment submissions, and approve or reject expense requests.

New accounts begin as pending members. Only the main admin can grant/revoke admin roles or activate memberships. The database migration enables row-level security and records sensitive changes in `audit_log`. Receipt files are private and capped at 5 MB.

## Build and deploy

```sh
npm run build
npm run preview
```

Deploy the generated `dist/` directory to a static web host (for example, Vercel or Netlify) and configure `VITE_SUPABASE_URL` plus `VITE_SUPABASE_ANON_KEY` as build environment variables. Supabase hosts the database, authentication, and receipt storage; it does not host this Vite frontend. SMS and WhatsApp reminders require a separate messaging provider and are not sent by the current app.

## Current app behavior

- Dashboard with live membership, dues, pending-review and fund aggregates; member directory, monthly dues, expense submissions/approvals, and club settings. Login, registration, password reset, pending membership approval, and role-based access are included.
- Supabase mode stores live records in Postgres and uploaded receipts in a private Storage bucket.
- Demo mode uses the browser's local storage and a sample main-admin view.
- Membership payments are submitted manually with a mobile-money transaction reference; the app does not charge a payment account automatically.
