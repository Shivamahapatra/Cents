# Security Checklist

Goal: data stays between Sneha and [[Khanak]] only.

- [ ] Public sign-ups disabled in Supabase Auth
- [ ] Two accounts created manually; email allowlist table
- [ ] Roles stored in a database table, not user metadata
- [ ] RLS enabled on every table
- [ ] Khanak: read-only, except inserting into ca_notes
- [ ] Two-factor login on both accounts
- [ ] Private Storage bucket for receipts
- [ ] service_role key never in frontend code or Git
- [ ] Private GitHub repo; .env ignored
- [ ] No analytics or third-party trackers
- [ ] Database backups enabled
- [ ] Verified with a third account that it sees nothing
