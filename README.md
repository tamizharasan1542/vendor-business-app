# Vendora

Your Business. Simplified.

A mobile-friendly vendor and customer portal built with Vite and Supabase.

## Requirements

- Node.js 22 or newer
- npm
- A Supabase project with phone OTP authentication enabled
- Supabase CLI to deploy the Edge Functions

## Setup

1. Run the full `supabase/schema.sql` in the Supabase SQL Editor. Re-run it after schema changes; it adds the required tables, columns, policies, and transaction functions, then refreshes the PostgREST schema cache. The multi-business migration keeps existing business IDs and records attached to their current business.
2. Create `.env.local` with the Supabase project URL and publishable key:

   ```dotenv
   VITE_SUPABASE_URL=https://your-project.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
   VITE_VAPID_PUBLIC_KEY=your-vapid-public-key
   ```

   The VAPID public key is needed for browser push. In-app notifications work without it. Never put a Supabase `service_role` key or VAPID private key in frontend environment variables.
3. Configure and deploy the payment Edge Functions. Generate the encryption key once and keep it safe; changing it later makes previously stored vendor credentials unreadable.

   ```bash
   supabase secrets set RAZORPAY_ENCRYPTION_KEY="$(openssl rand -base64 32)" --project-ref <project-ref>
   supabase functions deploy --project-ref <project-ref>
   ```

   Each business owner then opens **Profile → Razorpay setup**, enters that business's Razorpay Key ID, Key Secret and webhook secret, and configures the displayed webhook URL in Razorpay for the `payment.captured` event. Use test-mode credentials first. The webhook verifies payment signatures before marking bills paid. Never put Razorpay secrets in `.env.local` or share them in chat.
4. Configure browser push and automatic daily order generation:

   - Generate a VAPID key pair with `npx --yes web-push generate-vapid-keys`. Set the public key in `.env.local` and as the `VAPID_PUBLIC_KEY` Edge Function secret; set the private key and a subject such as `mailto:admin@example.com` as `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` secrets. Keep the private key secret. For example: `supabase secrets set VAPID_PUBLIC_KEY=<public-key> VAPID_PRIVATE_KEY=<private-key> VAPID_SUBJECT=mailto:admin@example.com --project-ref <project-ref>`.
   - Deploy `dispatch-push`. In Supabase Database Webhooks, add an HTTP `INSERT` webhook for `public.notifications` targeting `/functions/v1/dispatch-push`. Send `Authorization: Bearer <service_role_key>` and `Content-Type: application/json` headers. The service-role key belongs only in the webhook configuration.
   - Enable `pg_cron` in Supabase, then schedule daily recurring-order generation at midnight India time (18:30 UTC):

     ```sql
     select cron.schedule(
       'vendora-daily-routine-orders',
       '30 18 * * *',
       $$select public.generate_routine_orders_for_day((now() at time zone 'Asia/Kolkata')::date);$$
     );
     ```

     The schedule is idempotent: a routine will not create duplicate orders for a date. The app can also materialize orders when a customer or vendor opens the Orders page.
5. Install dependencies and start Vite:

   ```bash
   npm install
   npm run dev
   ```

   Open http://localhost:3000.

## Features

- Vendor phone OTP sign-in and business profile editing.
- One phone account can switch between its linked business workspace and customer portal without signing out; each role gets its own navigation and screens.
- Multiple business workspaces per owner, with a business switcher and separate records and reports.
- Owner-managed team invitations by verified phone. Invite Business Managers or Operations Staff; invitees must sign in with that phone to accept. Invitations are not sent by SMS automatically. Managers can access financial and historical records; Operations Staff can view stock, today's orders and sales entry, but not purchases, cost data, profit reports or older order/sale history.
- Product and customer records, date-wise stock purchases, customer sales, scheduled customer orders, GPS delivery locations, and business expense tracking.
- Customer-specific product prices with the matching price automatically used when recording a sale.
- Purchase entries update stock and weighted-average product cost. Sales reduce stock and snapshot unit cost for margin reporting.
- Dashboard cards open their matching, period-filtered record screens without showing add forms; financial totals include operating expenses and net profit, with a period chart.
- Paid/unpaid bills, with an owner/manager manual confirmation action.
- Customer phone OTP portal with a business directory, connection requests, bills, date-range bill payment, orders and saved GPS delivery locations. Customers can sign in before a vendor links their account, browse businesses and request access. Customer navigation does not include stock, purchases, sales-management or expense screens.
- Vendors can share their UPI ID and optional bank account name, account number and IFSC with linked customers from the customer payment and order screens.
- Razorpay UPI checkout for a single bill, all outstanding bills, or outstanding bills in a selected vendor/date range. Vendors configure their own Razorpay account; verified capture events update bill status automatically. Direct UPI links remain available as a manual-confirmation fallback.
- In-app notifications and optional browser push for new orders, order acceptance/delivery, customer connection requests and bill payments. Customers see a clear message when a business has not enabled online payments.
- Completing an accepted delivery creates an unpaid customer bill and deducts stock in the same database transaction. Daily routines are generated automatically by the scheduled job.
- Dashboard for this month by default, with a week filter, stock investment, realized product margin, and unpaid customer balance.
- Persistent light/dark theme and mobile bottom navigation.
- Profile settings include logout, theme control, business/team management, and an animated guided tour.
- Email changes require email verification; phone changes require an SMS verification code.

Browser geolocation requires the customer to grant permission and production to use HTTPS. Browser push requires HTTPS, VAPID secrets, the `dispatch-push` function, and the notifications database webhook. Razorpay checkout requires the Edge Functions to be deployed, the encryption key to be set, and each vendor to configure their Razorpay credentials and webhook.

Customer phone numbers must be stored in international format (for example, `+919876543210`) so verified phone OTP accounts can be linked to bills.
