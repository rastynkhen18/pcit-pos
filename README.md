# Proactive Computer Trading POS

## Supabase setup

1. In the Supabase SQL Editor, run [`supabase_pos_schema.sql`](./supabase_pos_schema.sql). It creates the POS tables, checkout/stock/void/return functions, app settings and audit tables; removes the `profiles.id` dependency on `auth.users`; seeds sample profiles; and reloads the PostgREST schema cache. Run the complete script against the Supabase project configured in `.env`, including after schema or RPC changes.
2. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in `.env` using the values from your Supabase project's API settings.
3. Restart the Next.js server after changing environment variables.

The POS loads and saves profiles, products, shifts, sales, customers, expenses, company settings, voids, returns and backups through Supabase. Checkout, stock adjustments, voids and returns use database functions so inventory and transaction records are updated together. Supabase Auth is not used; the POS checks usernames and passwords in `public.profiles`.

> **Sample-project warning:** This design stores plaintext passwords and disables row-level security. The publishable key can therefore access the database directly, including staff credentials and Gmail recovery settings; client-provided profile IDs are not secure authorization. Use only with sample data in a controlled environment; do not deploy this authentication design for real users or sensitive POS data.

## Development

```bash
npm run dev
```

Run `npm run lint` and `npx tsc --noEmit` to check the application.
