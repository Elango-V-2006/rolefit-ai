# RESUMIND AI acceptance report

Production target [resumind-ai-elango](https://resumind-ai-elango.vercel.app) · Flask on Vercel · existing Supabase project · synthetic candidate data only.

## Executed checks

| Status | Scope | Observed evidence |
|---|---|---|
| PASS | Authentication service | Two separate Gmail aliases received Supabase signup emails. Both tokens verified. Recovery mail arrived and the first account changed password, logged in and refreshed its token. Browser session persisted across reload and saved data survived logout and login. Email quota initially returned 429 and later cleared. |
| PASS | Documents | Live PDF and DOCX analysis returned HTTP 200 and scored the fixture 78. Browser saved the PDF, downloaded it, replaced it with DOCX and deleted the record and object. |
| PASS | Storage isolation | Two confirmed accounts exercised both formats. Owner bytes matched. Anonymous and second-user reads and second-user overwrites failed. Short-lived signed downloads worked and fresh requests after expiry and deletion failed. |
| PASS | Review and match | Real Gemini review, weighted match, skill gaps and report saving exercised in Chromium. Two prompt-instruction sentinel checks passed for review and chat. |
| PASS | Interview and assistant core loop | Real questions, answer evaluation, persisted conversation, dashboard and subsequent deletion of session and thread. |
| PASS | Tracker | Created and updated a synthetic role, found it after signing back in, searched, filtered, sorted and deleted it. Dashboard reflected one application, one upload and one mock interview. |
| PASS | Builder | Saved a version, downloaded a production PDF and checked extracted text. Rendered the first page of a four-page export. Local tests exercise three themes and pagination. Local DOCX round trip passed. |
| PASS | Access controls | Live unauthenticated request returned 401 and non-admin request returned 403. Hosted rollback SQL exercised role checks, admin audit, the sixth request being denied and owner isolation for private rows. Migration 003 applied. |
| PASS | Regression | 14 of 14 Python tests and 1 of 1 embedded PostgreSQL test passed. Local Chromium workflow and mobile checks passed. Hosted Chromium used a network relay to forward real browser requests. The main journey ran before the final download changes. Follow-up checks covered login, mobile width, reload, signed download, replacement, tracker controls, deletion and logout on the newer deployment. |

## Remaining coverage and limits

- PARTIAL — Email tokens were verified via Supabase API. Full mail-client click-through, resend UI and natural session expiry were not all exercised. Configure custom SMTP for higher mail volume.
- PARTIAL — One previously fetched URL returned cached bytes immediately after removal. The application requests signed downloads with a fresh nonce and no-store. Previously delivered copies cannot be recalled. Keep signed links private until expiry. Object and database mutations are separate operations.
- PARTIAL — Dashboard counts were checked on a small dataset. Exhaustive time filters, all stages, speech input, draft recovery and chat retry were not covered in the hosted run.
- PARTIAL — Admin SQL authorization was checked using transaction-local roles. No permanent admin was provisioned or signed in for a live browser test. Account controls cover AI access only.
- PARTIAL — PDF themes use Latin fonts. Check exported glyphs before submission. Security checks cover specific assertions and do not certify all input or network conditions.

## Repeat with dedicated test identities

1. Use two confirmed disposable users. Set RESUMIND_TEST_DIR to a private folder outside Git with files named 0 and 1. Each contains JSON fields email and password. Never publish these files.
2. Run python tests/fixtures.py and python tests/storage_check.py. The storage check uploads unique keys and removes them in a finally block.
3. Run node tests/hosted.cjs on a fresh account with no saved records. This creates real records, consumes provider quota and writes screenshots. Check the gallery for private information before sharing.
4. Confirm counts after reload and login. Download the synthetic file, replace it, filter and remove the test application, delete the synthetic chat, interview and upload, then sign out. Remove any remaining synthetic versions through an authorized process.
5. Run the local suites described in [README](../README.md). Use tests/isolation.sql only with permission and keep the rollback intact.
