# Proactive Computer Trading POS

## Supabase setup

1. In the Supabase SQL Editor, run the schema SQL for `profiles`, `products`, `customers`, `shifts`, `sales`, `sale_items`, `expenses`, `inventory_movements`, and `company_settings`.
2. Then run [`supabase/migrations/20261212000000_pos_security_and_sales.sql`](./supabase/migrations/20261212000000_pos_security_and_sales.sql). It enables row-level security, adds role policies, and installs the transactional checkout and stock-adjustment functions.
3. Add the values from [`.env.example`](./.env.example) to your local `.env` file:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (server only; never use a `NEXT_PUBLIC_` prefix)
4. Create the first user in Supabase Auth, then insert that user's profile as an `admin` in the SQL Editor. For username `admin`, its Auth email alias is `admin@pos.proactive.local`; choose and enter the password directly in Supabase, not in source files or SQL. Then run the following SQL after replacing the username and full name:

   ```sql
   insert into public.profiles (id, username, full_name, role)
   select id, 'admin', 'Business Administrator', 'admin'
   from auth.users
   where lower(email) = 'admin@pos.proactive.local'
   on conflict (id) do nothing;
   ```

   Later staff accounts can be created from the app's Users page.
5. In Supabase Auth settings, disable public sign-ups. The app maps usernames to the internal `@pos.proactive.local` alias and does not use or store profile passwords. Administrators can set/reset staff passwords from Users.
6. Restart the Next.js server after changing environment variables.

The service-role key is required only by the server-side staff account route. It bypasses RLS, so keep it in server environment settings and never expose it to browser code.

## Development

```bash
npm run dev
```

Run `npm run lint` and `npx tsc --noEmit` to check the application.
