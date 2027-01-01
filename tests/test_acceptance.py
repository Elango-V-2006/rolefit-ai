from unittest import TestCase
from unittest.mock import patch
from io import BytesIO
from pypdf import PdfReader
from app import app


class Acceptance(TestCase):
    def setUp(self):
        self.client = app.test_client()

    def test_pdf(self):
        for t in ("modern", "classic", "compact"):
            r = self.client.post(
                "/api/v1/pdf",
                json={
                    "theme": t,
                    "sections": {
                        "Personal": "Sample Candidate",
                        "Projects": "Design & test <circuits> every day.\n" * 150
                        + "Final row",
                    },
                },
            )
            pdf = PdfReader(BytesIO(r.data))
            self.assertGreater(len(pdf.pages), 2)
            self.assertIn("Final row", pdf.pages[-1].extract_text())
            self.assertIn("PROJECTS", pdf.pages[0].extract_text())
            for i, page in enumerate(pdf.pages):
                self.assertIn("Page " + str(i + 1), page.extract_text())

    def test_empty_pdf(self):
        self.assertEqual(
            self.client.post(
                "/api/v1/pdf", json={"sections": {"Skills": ""}}
            ).status_code,
            400,
        )

    def test_mime_path_size(self):
        for name, mime, b in [
            ("x.txt", "text/html", b"a" * 50),
            ("../x.txt", "text/plain", b"a" * 50),
            ("big.txt", "text/plain", b"a" * 4200000),
        ]:
            response = self.client.post(
                "/api/v1/analyze", data={"file": (BytesIO(b), name, mime)}
            )
            try:
                self.assertEqual(response.status_code, 400)
            finally:
                response.request.environ["wsgi.input"].close()
                response.close()

    def test_ordinary_admin_denied(self):
        with patch(
            "app.cloud", return_value={"id": "test", "user_metadata": {"role": "admin"}}
        ):
            self.assertEqual(
                self.client.post(
                    "/api/v1/admin", headers={"Authorization": "Bearer test"}, json={}
                ).status_code,
                403,
            )

    def test_invalid_session(self):
        with patch("app.cloud", side_effect=ValueError()):
            self.assertEqual(
                self.client.post(
                    "/api/v1/ai", headers={"Authorization": "Bearer rejected"}, json={}
                ).status_code,
                401,
            )
