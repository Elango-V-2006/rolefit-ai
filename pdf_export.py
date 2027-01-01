from io import BytesIO
from xml.sax.saxutils import escape
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import SimpleDocTemplate, Paragraph
from flask import request, send_file, jsonify
from analysis_engine import HEAD


def pdf():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify(error="Invalid document"), 400
    sections = data.get("sections")
    if (
        not isinstance(sections, dict)
        or any(k not in HEAD or not isinstance(v, str) for k, v in sections.items())
        or not 1 <= sum(len(v.strip()) for v in sections.values()) <= 50000
    ):
        return jsonify(error="Enter 1–50,000 characters."), 400
    buf = BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=48,
        rightMargin=48,
        topMargin=45,
        bottomMargin=54,
        title="Resume",
    )
    theme = data.get("theme")
    font = "Times-Roman" if theme == "classic" else "Helvetica"
    size = 10 if theme == "compact" else 11
    accent = "#16223b" if theme == "classic" else "#13567a"
    normal = ParagraphStyle(
        "content",
        fontName=font,
        fontSize=size,
        leading=size + 4,
        spaceAfter=4,
        textColor="#19283a",
    )
    heading = ParagraphStyle(
        "title",
        fontName="Times-Bold" if theme == "classic" else "Helvetica-Bold",
        fontSize=14,
        leading=18,
        textColor=accent,
        spaceBefore=10,
        spaceAfter=5,
        keepWithNext=True,
    )
    story = []
    for k, v in sections.items():
        if not v.strip():
            continue
        if k != "Personal":
            story.append(Paragraph(k.upper(), heading))
        for line in v.splitlines():
            if line.strip():
                story.append(Paragraph(escape(line.strip()), normal))

    def footer(canvas, doc):
        canvas.setFont("Helvetica", 9)
        canvas.drawRightString(A4[0] - 48, 28, "Page " + str(doc.page))

    doc.build(story, onFirstPage=footer, onLaterPages=footer)
    buf.seek(0)
    return send_file(buf, as_attachment=True, download_name="Resume.pdf")
