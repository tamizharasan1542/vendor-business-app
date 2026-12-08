# Vendora

Your Business. Simplified.

A mobile-friendly vendor and customer portal built with Vite and Supabase.

## Requirements

- Node.js 22 or newer
- npm
- A Supabase project with phone OTP authentication enabled

## Setup

1. Run the full `supabase/schema.sql` in the Supabase SQL Editor. Re-run it after schema changes; it adds the required tables, columns, policies, and transaction functions, then refreshes the PostgREST schema cache. The multi-business migration keeps existing business IDs and records attached to their current business.
2. Create `.env.local` with the Supabase project URL and publishable key:

   ```dotenv
   VITE_SUPABASE_URL=https://your-project.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
   ```

   Do not put a Supabase `service_role` key in frontend environment variables.
3. Install dependencies and start Vite:

   ```bash
   npm install
   npm run dev
   ```

   Open http://localhost:3000.

## Features

- Vendor phone OTP sign-in and business profile editing.
- Multiple business workspaces per owner, with a business switcher and separate records and reports.
- Owner-managed staff invitations by verified phone. Staff must sign in with that phone to accept; invitations are not sent by SMS automatically. Staff can work with business records, while only owners can edit business settings or manage team access.
- Product and customer records, date-wise stock purchases, customer sales, and business expense tracking.
- Customer-specific product prices with the matching price automatically used when recording a sale.
- Purchase entries update stock and weighted-average product cost. Sales reduce stock and snapshot unit cost for margin reporting.
- Dashboard cards open their matching, period-filtered record screens without showing add forms; financial totals include operating expenses and net profit, with a period chart.
- Paid/unpaid bills, with a vendor-only manual confirmation action.
- Customer phone OTP portal to view linked bills, call the business, and open a UPI payment intent when the vendor has configured a UPI ID.
- Dashboard for this month by default, with a week filter, stock investment, realized product margin, and unpaid customer balance.
- Persistent light/dark theme and mobile bottom navigation.
- Profile settings include logout, theme control, business/team management, and an animated guided tour.
- Email changes require email verification; phone changes require an SMS verification code.

UPI payment intents do not verify payment. The vendor must confirm receipt in the app; automatic confirmation requires a payment provider and verified server-side callback, which is not configured.

Customer phone numbers must be stored in international format (for example, `+919876543210`) so verified phone OTP accounts can be linked to bills.
