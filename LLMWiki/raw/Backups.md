# Backups & Data Durability

This guide details the backup strategy, schedule, and recovery procedures for [[Cents Overview|Cents]].

## 1. Supabase Free Tier Caveat & Inactivity Warning

> [!CAUTION]
> **Free Tier Inactivity Pause Risk**: Supabase free projects pause automatically after 7 consecutive days of inactivity. When a project is paused, its database is stopped and API connections will fail until unpaused in the Supabase Dashboard.
>
> **Prevention Rules**:
> 1. Regular weekly manual backups via `pg_dump` actively touch the database and prevent unexpected inactivity pauses.
> 2. For production stability, consider upgrading to the Pro plan ($25/mo) which guarantees zero pausing and 7-day point-in-time recovery.

---

## 2. Weekly Manual `pg_dump` via Session Pooler

Because Cents handles sensitive multi-customer personal finance records with no third-party cloud data shipping, backups are pulled directly by Sneha and encrypted locally.

### Connection Parameters
- Use the **Session Pooler** (Port 5432) or direct database connection string from the Supabase Dashboard (**Settings -> Database -> Connection String**).
- Command format:
  ```bash
  pg_dump -h db.<PROJECT_REF>.supabase.co -p 5432 -U postgres -d postgres -F c -b -v -f cents_backup_$(date +%Y%m%d_%H%M%S).dump
  ```
- The `-F c` option creates a compressed, custom-format archive suitable for selective schema or table restoration via `pg_restore`.

### Schedule
- **Cadence:** Weekly (e.g., every Sunday evening).
- **Ad-hoc Trigger:** Immediately before applying any new schema migration or executing administrative customer removal/wipe scripts.

---

## 3. Storage & Encryption

- **Encrypted Storage:** Never store raw `.dump` or `.sql` files in plain text on unencrypted media or cloud sync folders.
- Encrypt backups immediately using standard GPG/Age encryption:
  ```bash
  gpg --symmetric --cipher-algo AES256 cents_backup_YYYYMMDD.dump
  ```
- Store the encrypted artifact in two independent locations (e.g., encrypted local workstation disk and an offline encrypted external drive).
- **Retention:** Keep rolling backups for 12 weeks.

---

## 4. Disaster Recovery & Restoration Verification

At least once per quarter, test a complete restore into a local throwaway Docker Postgres instance to guarantee archive integrity:

```bash
# 1. Spin up a clean Postgres container
docker run --name cents_restore_test -e POSTGRES_PASSWORD=secret -p 5433:5432 -d postgres:15

# 2. Test the restore
pg_restore -h localhost -p 5433 -U postgres -d postgres -v cents_backup_YYYYMMDD.dump

# 3. Teardown
docker stop cents_restore_test && docker rm cents_restore_test
```

---

## 5. Related References
- [[Security Checklist]] — Production database credentials and encryption hygiene.
- [[Removing a Customer]] — Deletion procedures and pre-deletion backup mandates.
- [[Go-Live Checklist]] — Initial pre-launch backup milestone.

