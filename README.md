# RESUMIND AI

**Your Resume. Your Skills. Your Next Opportunity.**

[Open the career workspace](https://resumind-ai-elango.vercel.app/) · [Audit and test results](docs/verification.md)

A job description lists requirements but rarely explains how to demonstrate them. RESUMIND connects recognized requirements to lines in a resume, shows the scoring calculation, and gives candidates a place to edit, practice and track applications.

![Landing page](docs/home.jpg)

### Try it

Choose **Analyze my resume → Try example → Compare a job**. Edit the description to see live overlap, then calculate the weighted results. Expand a category to inspect the evidence. Use the builder to edit sections, reorder them and export a Word file or download a paginated PDF.

Guests can analyze text, PDF and DOCX files. Sign in to save reports and versions, track applications, practice interview answers or chat with Gemini. The AI buttons send selected text to Google. Review all edits before applying them.

![Job comparison using a synthetic engineering resume](docs/match.jpg)

### Architecture

```mermaid
flowchart TD
  UI[Browser workspace] --> F[Flask API]
  UI --> A[Supabase Auth]
  UI --> D[PostgreSQL with RLS]
  UI -->|Upload and remove| S[Private Storage]
  F -->|Owner checked downloads| S
  F --> R[Unicode PDF and Word export]
  F --> P[PDF and DOCX extraction]
  P --> M[Evidence and scoring]
  F --> A
  F --> Q[Postgres quota and metrics]
  F --> G[Gemini]
```

- **app.py** serves the workspace, versioned API, upload, Word and PDF export. The original /api/analyze endpoint remains for basic skills comparisons.
- **analysis_engine.py** parses labeled sections and calculates coverage. Required skills have 35 points, experience 25, education 15, projects 15 and keywords 10. Introductory mentions earn half credit. Categories without targets are excluded and weights normalized. When only preferred skills are recognized they become the comparison set. A stated years requirement accounts for half the experience component. Degree matching checks labels, without inferring equivalencies. The keyword component uses up to 80 distinct longer terms.
- **services.py** validates provider output, retries selected errors and connects to Supabase with a user token. The model never sets the score.
- **templates/** and **static/** contain the responsive client and a pinned copy of Supabase JS 2.121.0 with its license. **supabase/migrations/** contains the original schema and quota definitions.
- **tests/** contains Flask tests, a browser journey and database checks.

### Local setup

Use Python 3.12 and Node 24 for the optional browser and PostgreSQL tests.

```sh
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python app.py
```

Visit http://127.0.0.1:5000. On Windows activate with .venv\\Scripts\\activate. Export variables listed in .env.example into the process before starting. Only the Supabase URL and publishable key are intended for browser use. Keep GEMINI_API_KEY in server secrets. GEMINI_MODEL is optional. No service role is required.

### Database and release

The Mumbai production database already has resumind_core, ai_quota, resumind_private_files_and_admin and resumind_current_admin_metrics_and_delete_retries. Do not replay the snapshots there. For a new isolated development database, apply 001.sql, 002.sql, 003.sql and 004.sql once. Configure the Auth site URL, allowed recovery URLs and email verification. Assign the admin role only through trusted app_metadata. Never grant it via editable profile metadata.

Deploy the repository root as Flask to the existing resumind-ai-elango project on Vercel. Preserve the production variables. Check /api/v1/health and exercise both an ordinary and admin account. This release was deployed from source files. Git auto-deployment is not assumed.

### Testing

```sh
pip install reportlab
python -m unittest discover -s tests -v
npm install --no-save @playwright/test @sparticuz/chromium @electric-sql/pglite tsx
python tests/run_browser.py
node --import tsx --test tests/db.test.ts tests/ui.test.cjs
```

The browser runner starts Flask locally and writes synthetic screenshots to docs. Set CHROME to a local Chromium binary if needed. Run tests/isolation.sql only in an authorized Supabase SQL session. It uses synthetic identities and rolls back.

### Boundaries

The readability checklist is a heuristic, not a vendor ATS result or hiring prediction. Text-based files only, up to 4 MB and 30 PDF pages. The skill vocabulary and English heading rules can miss context, negation and nonstandard formatting. Review evidence manually. Raw files go to Flask for extraction. Cloud saving is explicit. Remove personal details before AI use. Limit AI to five calls per minute and thirty per day per user. Before broader release, add perimeter limits on guest processing, sandboxed parsing, transactional multi-table saves and repeatable hosted account tests.

### Private workspace

Use **Sign-up** and confirm the message from Supabase. **Resend verification email** accepts the same address. **Forgot password** sends a recovery link to the configured site origin. Recovery opens the password editor. Supabase JS manages the persisted session and refresh token. Set the Auth site URL to https://resumind-ai-elango.vercel.app and allow the exact trusted callback origin. Leave email confirmation enabled. The built-in sender has a low quota. For higher throughput configure an authenticated SMTP host, port, username, password, verified sender and appropriate Auth limits in Supabase.

Save a report to retain the original in the private resumes bucket. The app restricts files to PDF, DOCX and TXT. Downloads POST a record ID to Flask. The API verifies the active user and queries owner-visible metadata before and after reading private bytes. It does not return a signed URL. Replacements use new object keys. Deletion marks the record as pending, removes the source, then deletes metadata and linked rows. Use Retry deletion to resume an interrupted removal. Replacement does not rewrite earlier report scores. Files already downloaded or cached may remain accessible to a recipient. Document and metadata operations span two services, so a failed write can require reconciliation.

Choose **Interview** with an analyzed resume. Specify a role, difficulty, category and optional description. Drafts save after a short pause. Resume a draft from interview history. Dictation is available on supporting browsers. Feedback is model-generated guidance. **Assistant** includes up to three recent exchanges in the selected thread. Switch, create or remove threads independently. **Tracker** records job links, resume versions and status transitions. Dashboard filters use creation dates. Use Refresh to fetch external changes. Reads use ordered pages of 500 rows. Keep the Supabase maximum at or above 500. The client loads the entire personal history, so large accounts may load slowly.

Admin APIs validate the Supabase user on the server. An administrator can view aggregate activity and pseudonymous account IDs, pause AI access globally or per account and inspect recent audit events. The account view lists the most recent 100 users. It does not grant access to resume text. The role must be assigned by an authorized operator using trusted app metadata.

### Analytics and reports

Today and rolling periods use local calendar dates including today. Custom ranges include both endpoints. Search filters by title, role, company, application stage, skill or interview question. Choose **Apply filters**, then **Export JSON** for a private report. The document library remains available across all dates. Weekly activity starts on Monday. Activity counts creations of resumes, applications, reports and scored answers. In progress covers Applied through Interview completed. Skills to review count distinct partial or absent skills across selected analyses. Historical gaps can coexist with more recent evidence.

PDF downloads use fpdf2, HarfBuzz and bundled Noto fonts under the [SIL Open Font License](fonts/LICENSE). Text.ttf is a reduced Noto Sans subset. Tamil.ttf is Noto Sans Tamil. Modern, classic and compact templates wrap paragraphs, paginate and number pages. Tested coverage includes Tamil, standard Latin, accented Latin, Greek and Cyrillic. Other glyphs may trigger an error. DOCX remains available. See the [rendered Tamil example](docs/unicode.jpg).

For SMTP, role assignment, incident handling and security checks, see the [operations guide](docs/operations.md).

### Screenshots from synthetic acceptance data

[Login](docs/auth.jpg) · [Analysis](docs/analysis.jpg) · [Matching](docs/match.jpg) · [Gaps](docs/gaps.jpg) · [Interview](docs/interview.jpg) · [Assistant](docs/assistant.jpg) · [Tracker](docs/tracker.jpg) · [Dashboard](docs/dashboard.jpg) · [PDF](docs/pdf.jpg) · [Mobile](docs/mobile.jpg) · [Admin](docs/admin.jpg) · [Tamil export](docs/unicode.jpg)

### Hosted testing

Use a fresh, confirmed QA identity only. The hosted test creates real data, makes Gemini calls, signs out and signs back in. Keep a permission-restricted directory outside the checkout in RESUMIND_TEST_DIR. In that directory place a private JSON file named 0 with email and password fields. Run python tests/fixtures.py then node tests/hosted.cjs. Review synthetic screenshots before publishing. Never put test identities or session artifacts in Git. See the [acceptance report](docs/verification.md) for observed results and limitations.
