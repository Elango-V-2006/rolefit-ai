from io import BytesIO
from pathlib import Path
from fpdf import FPDF
from fpdf.enums import XPos, YPos
from flask import request, send_file, jsonify
from analysis_engine import HEAD

FONTS = Path(__file__).parent / "fonts"


class Resume(FPDF):
    def footer(self):
        self.set_y(-37)
        self.set_font("Helvetica", size=9)
        self.cell(0, 12, f"Page {self.page_no()}", align="R")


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
    doc = Resume(unit="pt", format="A4")
    doc.set_margins(48, 45, 48)
    doc.set_auto_page_break(True, 54)
    doc.add_font("Text", fname=FONTS / "Text.ttf")
    doc.add_font("Tamil", fname=FONTS / "Tamil.ttf")
    doc.set_fallback_fonts(["Tamil"])
    allowed = set(doc.fonts["text"].cmap) | set(doc.fonts["tamil"].cmap)
    if any(
        ord(c) not in allowed and c not in "\t\n\r"
        for v in sections.values()
        for c in v
    ):
        return (
            jsonify(
                error="Unsupported character. Use Tamil, Latin, Greek or Cyrillic text and standard punctuation."
            ),
            400,
        )
    doc.add_page()
    theme = data.get("theme")
    size = 10 if theme == "compact" else 11
    for k, v in sections.items():
        if not v.strip():
            continue
        if k != "Personal":
            if doc.will_page_break(52):
                doc.add_page()
            doc.ln(8)
            doc.set_font("Times" if theme == "classic" else "Helvetica", "B", 14)
            doc.set_text_color(*((22, 34, 59) if theme == "classic" else (19, 86, 122)))
            doc.cell(0, 22, k.upper(), new_x=XPos.LMARGIN, new_y=YPos.NEXT)
        doc.set_text_color(25, 40, 58)
        doc.set_font("Text", size=size)
        for line in v.expandtabs(4).splitlines():
            if line.strip():
                doc.set_text_shaping(not line.isascii())
                doc.multi_cell(
                    0, size + 6, line.strip(), new_x=XPos.LMARGIN, new_y=YPos.NEXT
                )
                doc.set_text_shaping(False)
                doc.ln(2)
    return send_file(
        BytesIO(doc.output()), as_attachment=True, download_name="Resume.pdf"
    )
