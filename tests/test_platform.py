import unittest, io
from unittest.mock import patch
from reportlab.pdfgen.canvas import Canvas
from app import app
from analysis_engine import report


class Platform(unittest.TestCase):
    def setUp(self):
        self.client = app.test_client()

    def test_extract_pdf(self):
        b = io.BytesIO()
        c = Canvas(b)
        c.drawString(30, 700, "Projects: Built Arduino telemetry software with Python")
        c.save()
        b.seek(0)
        r = self.client.post("/api/v1/analyze", data={"file": (b, "test.pdf")})
        self.assertIn("Arduino", r.json["parts"]["Projects"])

    def test_invalid(self):
        for name in ["bad.pdf", "bad.docx", "bad.exe"]:
            self.assertEqual(
                self.client.post(
                    "/api/v1/analyze",
                    data={"file": (io.BytesIO(b"invalid" * 20), name)},
                ).status_code,
                400,
            )

    def test_guard(self):
        for name in ["ai", "admin"]:
            self.assertEqual(
                self.client.post("/api/v1/" + name, json={}).status_code, 401
            )

    def test_quota(self):
        with patch("app.cloud", side_effect=[{"id": "test"}, False]):
            self.assertEqual(
                self.client.post(
                    "/api/v1/ai",
                    headers={"Authorization": "Bearer test"},
                    json={"task": "chat", "data": "help"},
                ).status_code,
                429,
            )

    def test_weights(self):
        d = report(
            "Skills: Learning Python\nEducation: Bachelor\nProjects: Used SQL",
            "Python SQL Bachelor",
        )
        self.assertEqual(d["score"], round(35 * 0.75 + 15 + 15 * 0.5 + 10))
        self.assertEqual(
            report("No experience with Python", "Python")["rows"][0]["value"], 0
        )
        self.assertIsNone(report("resume", "")["score"])
