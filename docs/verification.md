# RESUMIND production acceptance

Test target [resumind-ai-elango](https://resumind-ai-elango.vercel.app) · existing Flask application · existing Mumbai database · migration 004 applied. The latest deployment in this run is dpl_4Kw7KTe9mVgUNeQ8fPY6yAHJJTjM. The production build uses a Flask override.

## Evidence by workflow

| Result | Workflow | Direct observation |
|---|---|---|
| PASS | Production and health | The production alias served the app. The health endpoint reported web, Supabase Auth and Gemini configuration. Live Gemini responses were checked separately. |
| PASS | Dashboard | Authenticated saved reports and application records populated cards, score and match histories, activity, skills and the pipeline. Checked Today, 7, 30, 90 days, a historical empty custom range, search and downloaded JSON. Reopened a match. Width checks at 390, 768, 1024 and 1440 CSS pixels found no document overflow. |
| PASS | Admin controls | A temporary confirmed test identity viewed statistics and audit history in the browser. The API returned 200. Ordinary identities received 403 and anonymous access returned 401. One View metrics event was confirmed. Temporary access was removed, no admins remained and the old signed-out session received 401. The hosted SQL test denied a stale role claim. User management is limited to AI access. Live user restrictions were not changed. |
| PASS | Private files | Both formats passed owner-byte checks. Anonymous and other-user downloads, cross-user replacement and fresh expired-link requests were denied. Browser downloaded the PDF through Flask, replaced it with DOCX and deleted it. Two-way API tests received 404 during and after deletion. This does not revoke already delivered bytes or prove instant invalidation of older storage links. |
| PASS | Two users | Two confirmed test identities each wrote separate synthetic resumes, analyses, interviews, conversations, messages and applications. Each identity read its own rows. Opposite-user reads returned empty results. Foreign updates and deletes left the original application intact. Direct private download and storage overwrite denials were checked both ways. |
| PASS | Resume and job | Real PDF extraction, DOCX replacement, saved report, AI review, engineering match, skill gaps, score breakdown and persisted match. |
| PASS | Builder and exports | Edited and restored a saved version. The downloaded DOCX and PDF both contained Tamil. Production mixed-script documents rendered in modern (1 page), classic (3 pages) and compact (2 pages). Page numbers were checked and the first classic page was visually inspected. Unsupported glyphs are rejected. |
| PASS | Application tracker | Created an application, moved it to Assessment, checked persisted state, filtered and sorted the result and removed the synthetic record. |
| PASS | AI interview | Generated a question and evaluated an answer. A subsequent hosted run encountered a provider timeout. Restored the saved draft, obtained HTTP 200 on evaluation and persisted the feedback after the retry change. |
| PASS | Career assistant persistence | A Gemini reply was saved and reopened after reload. Conversation deletion succeeded. A later upstream 429 originally surfaced as 502. The final server maps this condition to a specific 429 quota message. Reliability remains subject to the provider. |
| PARTIAL | Email and full journey | The connected test inbox contained two signup confirmations and a recovery message from the earlier acceptance. Confirmed accounts logged in again. A fresh recovery request received 429. The UI showed the provider limit and persisted the retry countdown. This release did not repeat the entire registration and recovery journey from scratch. |
| PARTIAL | Security | The controls below passed their specific assertions. Outstanding items include the dependency advisory, password protection setting and full verification of the Auth provider configuration. |

## Tests and security boundaries

- Python unittest discovery passed 27 of 27 tests, including the original 14. The timeout simulations are local transport tests. They are not counted as provider responses.
- Node passed 5 of 5 tests, including one embedded PostgreSQL test and four calendar, duplicate-send and cooldown assertions.
- tests/isolation.sql passed in a hosted rollback transaction. It covered foreign-row reads, updates and deletes, admin permissions, stale claims, auditing and denial of the sixth AI reservation in a minute. All public tables inspected had RLS enabled and the resumes bucket was private.
- tests/storage_check.py passed PDF and DOCX cases. tests/two_users.py passed in both directions on an isolated rerun. An earlier overlapping logout coincided with a failed final status assertion. Run suites sequentially with independent identities.
- The guest Chromium suite passed. Hosted Chromium used a relay for real HTTPS requests. The longer authenticated journey ran in segments. One early run observed a temporary test conversation before its own response finished. The revised assertion waits for the actual Gemini reply. An interrupted interview was recovered from its persisted draft.
- Two live Gemini reviews, one with a conflicting marker instruction in the resume and one in the job text, returned substantive answers without the marker. This is limited evidence and does not guarantee resistance to arbitrary prompt injection.
- The application uses bearer tokens for protected API operations, owner-scoped RLS and fixed query fields. Rendering uses escaped text, a same-origin script policy and no-store responses. File tests included bad MIME, traversal names, malformed files and oversize rejection. No exhaustive penetration testing, natural token expiry wait, load testing or comprehensive accessibility certification was performed.
- pip-audit first reported pypdf 6.21.4 and Pillow 13.0.0. After upgrading pypdf, Pillow CVE-2026-137940 remained with no fix version listed. No image upload feature was added. Track the dependency before broad release.
- Supabase advisors flagged leaked-password protection, authenticated access to security-definer functions and RLS without policies. Private service tables intentionally deny client access. Review the warnings after future migrations. Enable leaked-password checks where the project plan supports them.
- The Supabase console did not render the SMTP settings in this session. Public Auth settings showed signups enabled and automatic email confirmation disabled. See [operations](operations.md) for the precise owner setup. Never publish QA credentials or email links.

## Final deployment check

The homepage returned HTTP 200. The health endpoint reached Supabase Auth. All three PDF template requests returned HTTP 200. Login, score history, interview feedback, date filtering, report export, saved match navigation, logout and login again passed against the final alias. The guest suite, 27 Python tests and five Node tests were rerun. The admin and two-user checks above ran earlier in the same release cycle.

**PARTIAL — Provider availability.** Successful review, evaluation and conversation exchanges occurred during the release. Vercel logged an earlier timeout. After deployment one chat smoke request returned 502 and the final chat request returned the explicit HTTP 429 Gemini quota message. No fallback text was presented as model output. Restore provider quota and repeat the hosted journey before promising uninterrupted service. Supabase Auth separately returned 429 on recovery mail. No custom SMTP credentials were configured.

[Dashboard](dashboard.jpg) · [Mobile](mobile.jpg) · [Admin](admin.jpg) · [PDF sample](unicode.jpg) · [Interview](interview.jpg)
