# RESUMIND operations

## Email and access

Use the existing [authentication project](https://supabase.com/dashboard/project/bfvjocccfmpdzitnpbvx/auth/users). Keep email signups and confirmation enabled. Check that Site URL and the exact trusted return destination are https://resumind-ai-elango.vercel.app. Review both confirmation and recovery templates for the provider confirmation link. Avoid wildcard production redirects. The app supplies the site origin to Supabase and handles the password recovery event.

The hosted sender returned over_email_send_rate_limit. The browser suppresses concurrent requests and records a 60-second retry deadline shared by signup, resend and recovery. It stores no address in that timer. The server enforces Supabase Auth limits independently. A countdown ending does not replenish an hourly quota. Do not repeatedly request new messages. Check spam and the latest message first.

For production mail, open Authentication → Emails → SMTP Settings. Configure a verified sender address, sender name, SMTP host, TLS port, provider username and SMTP password in Supabase only. Verify the sending domain with the provider using its DNS records, including SPF and DKIM. Disable link rewriting for Auth mail. Test both templates with controlled addresses before raising project Auth rate limits. Monitor bounces and provider rejection logs. Avoid tokens, full email links and inbox addresses in logs. Configure CAPTCHA with supported client token handling before high-volume signup.

## Administrator provisioning

Use a confirmed owner account with a verified UUID from Authentication → Users. Only an authorized project owner should execute the following in the existing SQL editor, replacing the placeholder after verifying the identity. Never use user-editable metadata. The owner should record the approval, operator, subject and time in the operational change log.

```sql
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data,'{}'::jsonb) || '{"role":"admin"}'::jsonb
where id = '<confirmed-owner-uuid>'::uuid
  and email_confirmed_at is not null
  and not (coalesce(raw_app_meta_data,'{}'::jsonb) ? 'role')
returning id;
```

Confirm one affected row. Sign out, sign in and select Admin → Load statistics. The admin date window is UTC and includes up to 366 days. Active this week counts accounts whose last sign-in was within seven days. AI requests count reserved calls. Reported errors are application activity entries, not a complete server log. Inspect Vercel runtime errors separately. Management is scoped to pausing and restoring AI access. The admin API does not return document content. Admin views and AI setting changes write audit entries.

Revoke the specific grant with the following statement and sign out active sessions. Verify an ordinary account receives 403 and an unauthenticated request receives 401.

```sql
update auth.users set raw_app_meta_data=raw_app_meta_data-'role'
where id='<confirmed-owner-uuid>'::uuid and raw_app_meta_data->>'role'='admin'
returning id;
```

## File lifecycle and incident handling

The app uses owner tokens for database and storage access. The Flask download API accepts only a UUID, checks the user, validates the owner prefix and fetches the private object with a unique request parameter and no-store headers. It rechecks metadata before delivery. The client revokes its temporary blob URL. The application no longer issues storage download links. A previously signed capability may still be valid until expiry. Downloaded or cached bytes cannot be recalled.

On deletion, a pending marker excludes the document from normal dashboard data and the download endpoint. Retry cleanup if the object or metadata operation fails. For persistent failure compare the owner UUID, storage key and pending status in the project console. Check for orphaned objects after interrupted replacements. The database and storage operations do not form a distributed transaction.

## Deployment and regression

Use the existing Vercel project with the Flask framework override. A deployment without the override tried Next.js. Include app.py, analysis_engine.py, services.py, pdf_export.py, requirements.txt, static, templates and fonts. Do not upload .env files or test artifacts. Confirm the production alias, GET /api/v1/health, a real AI response, and a Tamil download. Preserve the previous working deployment for rollback. Migration 004 adds a field with a false default and does not require destructive rollback.

Run the README suites and pip-audit -r requirements.txt. For real identity checks use a private RESUMIND_TEST_DIR and run tests/fixtures.py, tests/storage_check.py, tests/two_users.py and tests/hosted.cjs sequentially. The two-user script creates synthetic records and removes them. Avoid parallel test jobs sharing accounts, since temporary records can interfere with browser assertions. Use only disposable identities. The hosted journey consumes Gemini quota and leaves test artifacts for inspection.

For an explicitly provisioned test administrator set RESUMIND_CHECK=admin before running node tests/hosted.cjs. The script never grants privileges. The recovery check uses RESUMIND_CHECK=recovery and sends a real Auth request to the test address. It verifies the HTTP response and cooldown, while delivery must be confirmed separately in the authorized inbox. Unset the flag to run the regular hosted workflow.

The AI service retries transient network and response-format failures within a bounded model list. A provider 429 indicates provider capacity or quota. Check Gemini usage for the server project. The application quota is separate and enforced by the database. Avoid automated repeated sends. A saved interview draft can be resumed from Interview history after capacity returns.
