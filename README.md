# RoleFit — AI Resume & Job Match Analyzer

[Open the live demo](https://rolefit-ai-elango.vercel.app/)

A responsive portfolio project that compares a resume with a job description, identifies matching and missing skills, and suggests interview questions. Basic analysis runs without an API key. Optional Gemini feedback provides a personalized review.

## Try it

Choose **Try an example**. The resume covers Python, Flask and Git. The job also asks for Docker, so the preview shows 75%. Add Docker to the sample resume and the score updates to 100%. Choose **Analyze my match** to review the gaps and practice questions.

The preview uses the same vocabulary as Flask and runs in the browser. Uploaded documents are read on submission. Gemini appears only when configured.

## Run locally

Requires Python 3.10+.

```bash
python -m venv .venv
# macOS/Linux
source .venv/bin/activate
# Windows: .venv\Scripts\activate
pip install -r requirements.txt
python app.py
```

Open http://127.0.0.1:5000. Upload a PDF, DOCX, or TXT resume (up to 4 MB), or paste resume text, then paste the job description.

## Optional AI feedback

Set `GEMINI_API_KEY` as an environment variable on the server and restart. On Windows PowerShell use `$env:GEMINI_API_KEY="your-key"`; on macOS/Linux use `export GEMINI_API_KEY="your-key"`. Never commit keys. Check the optional AI box to send resume and job text to Google Gemini. Google's terms and pricing apply. Do not use real personal data without consent.

The default score is the percentage of recognized job skills also found in the resume, using a fixed vocabulary and simple aliases. It is not an ATS score or a hiring prediction, and may miss skills or context. Suggestions must be fact-checked; never invent experience. Scanned PDFs require OCR and are not supported. The app does not persist submissions; your hosting provider or AI provider may have their own logs and retention policies.

## Test

```bash
python -m unittest discover -s tests -v
```

## Deploy

Use any Python web host with `pip install -r requirements.txt` and start command `gunicorn app:app`. Configure `GEMINI_API_KEY` privately if AI is needed. Set appropriate request limits, rate limits and privacy policies before a public launch. Do not enable debug mode in production.
