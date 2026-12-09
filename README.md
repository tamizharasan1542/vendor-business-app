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
   ```

   Do not put a Supabase `service_role` key in frontend environment variables.
3. Configure and deploy the payment Edge Functions. Generate the encryption key once and keep it safe; changing it later makes previously stored vendor credentials unreadable.

   ```bash
   supabase secrets set RAZORPAY_ENCRYPTION_KEY="$(openssl rand -base64 32)" --project-ref <project-ref>
   supabase functions deploy --project-ref <project-ref>
   ```

   Each business owner then opens **Profile → Razorpay setup**, enters that business's Razorpay Key ID, Key Secret and webhook secret, and configures the displayed webhook URL in Razorpay for the `payment.captured` event. Use test-mode credentials first. The webhook verifies payment signatures before marking bills paid. Never put Razorpay secrets in `.env.local` or share them in chat.
4. Install dependencies and start Vite:

   ```bash
   npm install
   npm run dev
   ```

   Open http://localhost:3000.

## Features

- Vendor phone OTP sign-in and business profile editing.
- One phone account can switch between its linked business workspace and customer portal without signing out; each role gets its own navigation and screens.
- Multiple business workspaces per owner, with a business switcher and separate records and reports.
- Owner-managed staff invitations by verified phone. Staff must sign in with that phone to accept; invitations are not sent by SMS automatically. Staff can work with business records, while only owners can edit business settings or manage team access.
- Product and customer records, date-wise stock purchases, customer sales, scheduled customer orders, GPS delivery locations, and business expense tracking.
- Customer-specific product prices with the matching price automatically used when recording a sale.
- Purchase entries update stock and weighted-average product cost. Sales reduce stock and snapshot unit cost for margin reporting.
- Dashboard cards open their matching, period-filtered record screens without showing add forms; financial totals include operating expenses and net profit, with a period chart.
- Paid/unpaid bills, with a vendor-only manual confirmation action.
- Customer phone OTP portal to view and pay bills, place orders, review order details, and save or update GPS delivery locations. Customer navigation does not include stock, purchases, sales-management or expense screens.
- Vendors can share their UPI ID and optional bank account name, account number and IFSC with linked customers from the customer payment and order screens.
- Razorpay UPI checkout for a single bill or all outstanding bills for one vendor. Vendors configure their own Razorpay account; verified capture events update bill status automatically. Direct UPI links remain available as a manual-confirmation fallback.
- Dashboard for this month by default, with a week filter, stock investment, realized product margin, and unpaid customer balance.
- Persistent light/dark theme and mobile bottom navigation.
- Profile settings include logout, theme control, business/team management, and an animated guided tour.
- Email changes require email verification; phone changes require an SMS verification code.

Browser geolocation requires the customer to grant permission and production to use HTTPS. Razorpay checkout requires the Edge Functions to be deployed, the encryption key to be set, and each vendor to configure their Razorpay credentials and webhook.

Customer phone numbers must be stored in international format (for example, `+919876543210`) so verified phone OTP accounts can be linked to bills.
