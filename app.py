import os, time, json, logging, re
from datetime import date
from urllib.request import Request, urlopen
from uuid import uuid4
from pdf_export import pdf
from io import BytesIO
from flask import Flask, jsonify, request, render_template, send_file
from docx import Document
from analysis_engine import SKILLS, ALIASES, analyze, extract, report, HEAD
from services import cloud, generate, tasks, URL, PK

app = Flask(__name__)
app.add_url_rule("/api/v1/pdf", view_func=pdf, methods=["POST"])
app.config["MAX_CONTENT_LENGTH"] = 4400000


@app.after_request
def secure(r):
    r.headers.update(
        {
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
            "X-Frame-Options": "DENY",
            "Referrer-Policy": "no-referrer",
            "Content-Security-Policy": "default-src 'self'; connect-src 'self' https://*.supabase.co; script-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'",
        }
    )
    return r


@app.get("/")
def index():
    return render_template(
        "index.html", url=URL, pk=PK, terms={**dict(zip(SKILLS, SKILLS)), **ALIASES}
    )


@app.get("/api/v1/health")
def health():
    try:
        ok = bool(cloud("/auth/v1/settings"))
    except Exception:
        ok = False
    return jsonify(
        web=True, supabaseAuth=ok, geminiConfigured=bool(os.getenv("GEMINI_API_KEY"))
    )


@app.post("/api/analyze")
@app.post("/api/v1/analyze")
def parse():
    legacy = request.path == "/api/analyze"
    job = request.form.get("job", "").strip()
    text = request.form.get("resume", "").strip()
    f = request.files.get("file")
    if f:
        try:
            types = {
                "pdf": "application/pdf",
                "txt": "text/plain",
                "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            }
            ext = f.filename.lower().split(".")[-1]
            if not re.fullmatch(
                r"[^/\\\x00-\x1f]+[.](pdf|txt|docx)", f.filename, re.I
            ) or f.mimetype not in (types[ext], "application/octet-stream"):
                raise ValueError()
            if f.seek(0, 2) > 4194304:
                raise ValueError()
            f.seek(0)
            text = extract(f).strip()
        except Exception:
            return (
                jsonify(
                    error="Use a valid, unlocked PDF, DOCX or UTF-8 text file up to 4 MB."
                ),
                400,
            )
    if (
        not 25 <= len(text) <= 50000
        or len(job) > 30000
        or (legacy and len(job) < 40)
        or "\0" in text
    ):
        return (
            jsonify(
                error="Check the document length. Use 25–50,000 readable characters and up to 30,000 job characters. Scans need OCR."
            ),
            400,
        )
    if request.form.get("ai") == "true":
        if not os.getenv("GEMINI_API_KEY"):
            return jsonify(error="Gemini is not configured."), 400
        return jsonify(error="Sign in and use /api/v1/ai."), 401
    return jsonify(analyze(text, job) if legacy else report(text, job))


@app.post("/api/v1/export")
def export():
    data = request.get_json(silent=True)
    if (
        not isinstance(data, dict)
        or not data
        or any(
            k not in HEAD
            or not isinstance(v, str)
            or len(v) > 50000
            or re.search(r"[\x00-\x08\x0b-\x0c\x0e-\x1f]", v)
            for k, v in data.items()
        )
    ):
        return jsonify(error="Invalid sections"), 400
    doc = Document()
    for k, v in data.items():
        if v.strip():
            if k != "Personal":
                doc.add_heading(k, 1)
            doc.add_paragraph(v)
    b = BytesIO()
    doc.save(b)
    b.seek(0)
    return send_file(b, as_attachment=True, download_name="Resume.docx")


@app.post("/api/v1/document")
def download():
    token = request.headers.get("Authorization", "")
    if not token.startswith("Bearer "):
        return jsonify(error="Sign in first."), 401
    data = request.get_json(silent=True)
    if not isinstance(data, dict) or not re.fullmatch(
        r"[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}", str(data.get("id"))
    ):
        return jsonify(error="Invalid document ID"), 400

    def owned():
        return cloud(
            "/rest/v1/resumes?select=object_path,user_id&deleting=eq.false&id=eq."
            + data["id"],
            token,
        )

    try:
        uid = cloud("/auth/v1/user", token)["id"]
    except Exception:
        return jsonify(error="Sign in again."), 401
    try:
        rows = owned()
        if not rows or rows[0]["user_id"] != uid:
            return jsonify(error="File unavailable."), 404
        path = rows[0]["object_path"] or ""
        if not re.fullmatch(re.escape(uid) + r"/[a-f0-9-]{36}[.](pdf|docx|txt)", path):
            return jsonify(error="Invalid file reference."), 404
        req = Request(
            URL
            + "/storage/v1/object/authenticated/resumes/"
            + path
            + "?request="
            + uuid4().hex,
            headers={"Authorization": token, "apikey": PK, "Cache-Control": "no-store"},
        )
        with urlopen(req, timeout=12) as r:
            raw = r.read(4194305)
        if len(raw) > 4194304 or not raw or owned() != rows:
            return jsonify(error="File changed. Refresh your dashboard."), 409
        return send_file(
            BytesIO(raw),
            as_attachment=True,
            download_name="Resume." + path.split(".")[-1],
            mimetype="application/octet-stream",
        )
    except Exception:
        return jsonify(error="File unavailable. Refresh and retry."), 503


@app.post("/api/v1/ai")
@app.post("/api/v1/admin")
def protected():
    token = request.headers.get("Authorization", "")
    try:
        user = cloud("/auth/v1/user", token) if token.startswith("Bearer ") else None
    except Exception:
        user = None
    if not user:
        return jsonify(error="Please sign in."), 401
    d = request.get_json(silent=True)
    if not isinstance(d, dict):
        return jsonify(error="Expected JSON"), 400
    if request.path.endswith("admin"):
        if user.get("app_metadata", {}).get("role") != "admin":
            return jsonify(error="Forbidden"), 403
        window = {}
        if "start" in d or "end" in d:
            try:
                start, end = date.fromisoformat(d["start"]), date.fromisoformat(
                    d["end"]
                )
                if not 0 <= (end - start).days <= 365:
                    raise ValueError
            except (ValueError, KeyError, TypeError):
                return jsonify(error="Choose up to 366 consecutive days."), 400
            window = cloud(
                "/rest/v1/rpc/admin_window",
                token,
                {"since_date": start.isoformat(), "until_date": end.isoformat()},
            )
        if "account" in d:
            if (
                not isinstance(d["account"], str)
                or not re.fullmatch("[a-f0-9-]{36}", d["account"])
                or type(d.get("paused")) != bool
            ):
                return jsonify(error="Invalid selection"), 400
            cloud(
                "/rest/v1/rpc/manage_ai",
                token,
                {"subject": d["account"], "paused": d["paused"]},
            )
        result = cloud(
            "/rest/v1/rpc/metrics",
            token,
            {"enabled": (d.get("enabled") if type(d.get("enabled")) == bool else None)},
        )
        result.update(cloud("/rest/v1/rpc/admin_summary", token, {}))
        return jsonify({**result, **window})
    task = d.get("task")
    data = d.get("data")
    if (
        not isinstance(task, str)
        or task not in tasks
        or not isinstance(data, str)
        or not 1 <= len(data) <= 35000
    ):
        return jsonify(error="Invalid or oversized request"), 400
    if not cloud("/rest/v1/rpc/reserve_call", token, {}):
        return jsonify(error="AI paused or limit reached. Try later."), 429
    provider_limited = False
    try:
        result = generate(task, data)
    except Exception as e:
        logging.warning("Provider failed: %s", type(e).__name__)
        result = {
            "error": (
                str(e)
                if type(e) == RuntimeError
                else "Gemini unavailable or response invalid."
            )
        }
        if isinstance(e, RuntimeError) and str(e) == "Gemini returned HTTP 429":
            provider_limited = True
            result = {
                "error": "Gemini has reached its provider quota. Your request was not completed. Retry later or check the project quota."
            }
    try:
        cloud(
            "/rest/v1/user_activity",
            token,
            {
                "event": "Error" if "error" in result else "AI",
                "payload": {"task": task, "tokens": result.get("tokens")},
            },
        )
    except Exception:
        logging.warning("Activity write failed")
    if provider_limited:
        return jsonify(result), 429
    return jsonify(result), 502 if "error" in result else 200


@app.errorhandler(413)
def large(e):
    return jsonify(error="4 MB maximum"), 413


@app.errorhandler(500)
def failed(e):
    return jsonify(error="Service unavailable. Retry shortly."), 500


if __name__ == "__main__":
    app.run(port=int(os.getenv("PORT", 5000)))
