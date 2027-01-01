# Upgrade audit and acceptance checklist

The source baseline is main at 95c1b29 in Elango-V-2006/rolefit-ai. The branch search returned main. The original Flask application had one template, a JS client, stylesheet, dependency list, four tests and a README. It handled text, PDF and DOCX, aliases and a flat match percentage. The original Gemini path allowed unauthenticated calls and discarded the basic report on provider failure. There was no database connection, identity check, persistent editor, tracker or private workspace. The original site and dedicated RESUMIND hosting project were separate.

The existing extraction and matching helpers, legacy basic API, example, live comparison and four tests are retained. The replacement client uses Flask, the Supabase browser SDK and existing private tables. No database migrations were replayed. The two SQL snapshots correspond to the installed resumind_core and ai_quota migrations. No additional database was required.

| Area | Result | Evidence and remaining work |
| --- | --- | --- |
| Production | PASS | Vercel deployment dpl_3tPkzfQjxutWsZrFezKz3xsxBvTE returned 200 for /, /static/app.js, /static/sdk.js and /api/v1/health. |
| Provider | PARTIAL | Production returned a validated Gemini answer to a synthetic interview tip on the initial Flask deployment. The temporary check was removed and returns 404. Signed-in prompts have not been accepted end to end. |
| Analysis | PASS | Nine Python tests passed including PDF extraction, text, aliases, invalid files, score weighting, quota denial and unauthorized calls. |
| Browser | PASS | Local Chromium ran the sample, weighted match, gaps, editing, DOCX export and re-import and a 390px overflow assertion. |
| Database | PASS | Hosted rollback test verified owner reads, second-user denial for resumes and applications, non-admin rejection, five allowed requests and sixth denial. Local PGlite test passed foreign-key isolation and account cascade. |
| Storage | PARTIAL | Private bucket and UID folder policy inspected. Authenticated file upload, download and denial with two live sessions pending. |
| Auth | PARTIAL | Production health reached Supabase Auth settings. Registration, inbox verification, password recovery, persistence, logout and deletion need controlled test accounts. |
| Workspace | PARTIAL | Save, reopen, chat, interview feedback, tracker CRUD, profile and admin statistics implemented. Test these with signed-in accounts before commercial use. Browser print to PDF needs visual acceptance. |
| Monitoring | PARTIAL | Health and application activity counters available. User-owned activity records are not tamper-proof billing or monitoring data. |

## Hosted acceptance procedure

1. Use two dedicated verified test accounts. Sign in as A, refresh, upload a synthetic file, save a report and reopen it from Dashboard.
2. Compare a real role, inspect each component, save a version, restore it and compare PDF and DOCX exports.
3. Ask for a review, approve a rewrite, complete a mock interview and reopen the chat. Confirm saved history after logout and login.
4. Create an application, filter by status, update its dates and remove it. Check persistence after a refresh.
5. Sign in as B. Confirm A's private records and storage objects are inaccessible through both UI and API. Confirm admin denial. Use a separately authorized admin for aggregate metrics.
6. Exercise recovery and deletion only on disposable test identities. Verify identity, rows and files are gone.

![Mobile report](mobile.jpg)
