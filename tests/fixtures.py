"""Create synthetic files only. A confirmed disposable account must be supplied independently."""

import os
from pathlib import Path
from docx import Document
from reportlab.pdfgen.canvas import Canvas

root = Path(os.environ["RESUMIND_TEST_DIR"])
sample = "Sample Candidate\nSummary\nEngineering student building and testing industrial sensor networks.\nEducation\nBachelor of Engineering\nSkills\nArduino, Python, SQL\nProjects\nBuilt a Python logger to collect readings from 12 Arduino devices."
document = Document()
document.add_paragraph(sample)
document.save(root / "example.docx")
canvas = Canvas(str(root / "example.pdf"))
for i, line in enumerate(sample.splitlines()):
    canvas.drawString(48, 760 - 24 * i, line)
canvas.save()
