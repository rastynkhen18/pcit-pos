# Proactive Computer Trading POS

## Supabase setup

1. In the Supabase SQL Editor, run [`supabase_pos_schema.sql`](./supabase_pos_schema.sql). It creates the POS tables and checkout/stock functions, removes the `profiles.id` dependency on `auth.users`, seeds sample admin and cashier profiles, and asks PostgREST to reload its schema cache. Rerun this script after SQL checkout-function changes (including service price overrides), against the same Supabase project configured in `.env`. If checkout reports that `process_pos_sale` is missing, rerun the script there as well.
2. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in `.env` using the values from your Supabase project's API settings.
3. Restart the Next.js server after changing environment variables.

The sample login checks the username and password in `public.profiles`. New staff accounts and password changes are saved in that table as well. Supabase Auth is not used.

> **Sample-project warning:** This design stores plaintext passwords and disables row-level security. The publishable key can therefore access the database directly, and the client-provided profile ID is not a secure session. Use only with sample data in a controlled environment; do not deploy this authentication design for real users or sensitive POS data.

## Development

```bash
npm run dev
```

Run `npm run lint` and `npx tsc --noEmit` to check the application.
